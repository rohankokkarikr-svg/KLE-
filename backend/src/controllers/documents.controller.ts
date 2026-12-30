import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { chunkExtractedSegments } from '../rag/chunker.js';
import { generateChunkEmbeddings } from '../rag/embeddings.js';
import { extractDocumentSegments, validateUploadedFile } from '../rag/extractor.js';
import { getRagSettings, invalidateRagCache } from '../rag/retriever.js';
import type { VerificationStatus } from '../types/auth.js';
import { AppError, sendSuccess } from '../utils/http.js';

const STORAGE_BUCKET = 'college-documents';

export async function uploadDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const auth = req.auth!;
  let createdDocId: string | null = null;
  let uploadedStoragePath: string | null = null;

  try {
    const { kind, safeFileName } = validateUploadedFile(req.file);
    const file = req.file!;

    const body = req.body as {
      title: string;
      category: string;
      source_type: string;
      source_reference: string;
      verification_status: VerificationStatus;
      effective_date?: string | null;
      expiry_date?: string | null;
      academic_year_id?: string | null;
      chunk_size?: number;
      chunk_overlap?: number;
    };

    const settings = await getRagSettings(auth.supabase);
    const chunkSize = body.chunk_size ?? settings.chunkSize;
    const chunkOverlap = body.chunk_overlap ?? settings.chunkOverlap;

    if (chunkOverlap >= chunkSize) {
      throw new AppError(
        400,
        'INVALID_CHUNK_CONFIG',
        'chunk_overlap must be smaller than chunk_size.'
      );
    }

    // 1. Extract & chunk text first so invalid/unreadable PDFs fail before storage upload
    const segments = await extractDocumentSegments(file.buffer, kind);
    const chunks = chunkExtractedSegments(segments, chunkSize, chunkOverlap);

    if (chunks.length === 0) {
      throw new AppError(422, 'NO_CHUNKS_GENERATED', 'No text chunks could be created from file.');
    }

    // 2. Upload binary file to private Supabase Storage bucket
    const storagePath = `${body.category}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeFileName}`;
    const { error: uploadError } = await auth.supabase.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });

    if (uploadError) {
      throw new AppError(500, 'STORAGE_UPLOAD_FAILED', uploadError.message);
    }
    uploadedStoragePath = storagePath;

    // 3. Register information source + document row
    const { data: sourceRow } = await auth.supabase
      .from('information_sources')
      .insert({
        source_name: body.title.trim(),
        source_type: body.source_type,
        source_url_or_ref: body.source_reference.trim(),
        collected_by: auth.userId,
      })
      .select('id')
      .single();

    const { data: docRow, error: docError } = await auth.supabase
      .from('documents')
      .insert({
        source_id: sourceRow?.id ?? null,
        file_name: safeFileName,
        title: body.title.trim(),
        storage_path: storagePath,
        mime_type: file.mimetype,
        file_size_bytes: file.size,
        category: body.category,
        academic_year_id: body.academic_year_id || null,
        chunk_size: chunkSize,
        chunk_overlap: chunkOverlap,
        total_chunks: 0,
        processing_status: 'processing',
        uploaded_by: auth.userId,
        is_active: true,
        source_type: body.source_type,
        source_reference: body.source_reference.trim(),
        verification_status: body.verification_status,
        effective_date: body.effective_date || null,
        expiry_date: body.expiry_date || null,
        verified_by: body.verification_status === 'VERIFIED_OFFICIAL' ? auth.userId : null,
        verified_at:
          body.verification_status === 'VERIFIED_OFFICIAL' ? new Date().toISOString() : null,
      })
      .select('*')
      .single();

    if (docError || !docRow) {
      throw new AppError(500, 'DOCUMENT_SAVE_FAILED', docError?.message ?? 'Failed to save document metadata.');
    }
    createdDocId = docRow.id;

    // 4. Generate 768-dim Gemini embeddings & insert document chunks
    const embedStartedAt = Date.now();
    const embeddings = await generateChunkEmbeddings(chunks.map((c) => c.chunkContent));

    const chunkRows = chunks.map((chunk, idx) => ({
      document_id: docRow.id,
      chunk_index: chunk.chunkIndex,
      document_name: docRow.title,
      category: docRow.category,
      page_number: chunk.pageNumber,
      section_title: chunk.sectionTitle,
      chunk_content: chunk.chunkContent,
      token_count: chunk.tokenCount,
      embedding: embeddings[idx]!,
      verification_status: docRow.verification_status,
      effective_date: docRow.effective_date,
      expiry_date: docRow.expiry_date,
    }));

    for (let i = 0; i < chunkRows.length; i += 50) {
      const batch = chunkRows.slice(i, i + 50);
      const { error: chunkInsertErr } = await auth.supabase.from('document_chunks').insert(batch);
      if (chunkInsertErr) {
        throw new AppError(500, 'CHUNK_INSERT_FAILED', chunkInsertErr.message);
      }
    }

    const { data: finalizedDoc, error: finalizeErr } = await auth.supabase
      .from('documents')
      .update({
        processing_status: 'indexed',
        total_chunks: chunkRows.length,
        error_message: null,
      })
      .eq('id', docRow.id)
      .select('*')
      .single();

    if (finalizeErr) {
      throw new AppError(500, 'DOCUMENT_FINALIZE_FAILED', finalizeErr.message);
    }

    await Promise.all([
      auth.supabase.from('ai_usage_logs').insert({
        user_id: auth.userId,
        feature: 'embedding',
        model_name: env.GEMINI_EMBEDDING_MODEL,
        latency_ms: Date.now() - embedStartedAt,
        status: 'success',
      }),
      auth.supabase.from('admin_activity_logs').insert({
        admin_id: auth.userId,
        action: 'UPLOAD',
        entity_type: 'documents',
        entity_id: docRow.id,
        summary: `Uploaded and indexed "${docRow.title}" (${chunkRows.length} chunks, ${docRow.verification_status})`,
        after_state: {
          title: docRow.title,
          category: docRow.category,
          total_chunks: chunkRows.length,
          verification_status: docRow.verification_status,
        },
      }),
    ]);

    invalidateRagCache();

    sendSuccess(
      res,
      {
        document: finalizedDoc,
        chunksIndexed: chunkRows.length,
      },
      201
    );
  } catch (error) {
    if (createdDocId) {
      const msg = error instanceof Error ? error.message : 'Indexing failed';
      await auth.supabase
        .from('documents')
        .update({ processing_status: 'failed', error_message: msg })
        .eq('id', createdDocId);
    } else if (uploadedStoragePath) {
      await auth.supabase.storage.from(STORAGE_BUCKET).remove([uploadedStoragePath]);
    }
    next(error);
  }
}

export async function listDocuments(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const status = typeof req.query.verification_status === 'string' ? req.query.verification_status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

    let query = auth.supabase
      .from('documents')
      .select(
        'id, file_name, title, mime_type, file_size_bytes, category, academic_year_id, chunk_size, chunk_overlap, total_chunks, processing_status, error_message, is_active, source_type, source_reference, verification_status, effective_date, expiry_date, date_collected, last_updated_date, created_at'
      )
      .order('created_at', { ascending: false });

    if (category) query = query.eq('category', category);
    if (status) query = query.eq('verification_status', status);
    if (search) query = query.or(`title.ilike.%${search}%,file_name.ilike.%${search}%`);

    const { data, error } = await query;
    if (error) {
      throw new AppError(500, 'DOCUMENTS_FETCH_FAILED', error.message);
    }

    sendSuccess(res, { documents: data ?? [] });
  } catch (error) {
    next(error);
  }
}

export async function getDocumentDetails(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };

    const { data: document, error } = await auth.supabase
      .from('documents')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !document) {
      throw new AppError(404, 'NOT_FOUND', 'Document not found.');
    }

    const [{ data: chunks }, { data: signed }] = await Promise.all([
      auth.supabase
        .from('document_chunks')
        .select('id, chunk_index, page_number, section_title, chunk_content, token_count, verification_status')
        .eq('document_id', id)
        .order('chunk_index', { ascending: true })
        .limit(40),
      auth.supabase.storage.from(STORAGE_BUCKET).createSignedUrl(document.storage_path, 600),
    ]);

    sendSuccess(res, {
      document,
      chunks: chunks ?? [],
      downloadUrl: signed?.signedUrl ?? null,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const updates = req.body as {
      title?: string;
      category?: string;
      verification_status?: VerificationStatus;
      effective_date?: string | null;
      expiry_date?: string | null;
      is_active?: boolean;
      source_reference?: string;
    };

    const { data: before } = await auth.supabase.from('documents').select('*').eq('id', id).single();
    if (!before) {
      throw new AppError(404, 'NOT_FOUND', 'Document not found.');
    }

    const patchPayload: Record<string, unknown> = {
      ...updates,
      last_updated_date: new Date().toISOString(),
    };

    if (updates.verification_status === 'VERIFIED_OFFICIAL') {
      patchPayload.verified_by = auth.userId;
      patchPayload.verified_at = new Date().toISOString();
    }

    const { data: updated, error } = await auth.supabase
      .from('documents')
      .update(patchPayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !updated) {
      throw new AppError(400, 'DOCUMENT_UPDATE_FAILED', error?.message ?? 'Unable to update document.');
    }

    // Keep chunk metadata synchronized for instant RAG status & expiry enforcement
    const chunkUpdates: Record<string, unknown> = {};
    if (updates.title) chunkUpdates.document_name = updates.title;
    if (updates.category) chunkUpdates.category = updates.category;
    if (updates.verification_status) chunkUpdates.verification_status = updates.verification_status;
    if (updates.effective_date !== undefined) chunkUpdates.effective_date = updates.effective_date;
    if (updates.expiry_date !== undefined) chunkUpdates.expiry_date = updates.expiry_date;

    if (Object.keys(chunkUpdates).length > 0) {
      await auth.supabase.from('document_chunks').update(chunkUpdates).eq('document_id', id);
    }

    await auth.supabase.from('admin_activity_logs').insert({
      admin_id: auth.userId,
      action: updates.verification_status === 'ARCHIVED' ? 'ARCHIVE' : 'UPDATE',
      entity_type: 'documents',
      entity_id: id,
      summary: `Updated document "${updated.title}" (${updated.verification_status})`,
      before_state: {
        verification_status: before.verification_status,
        is_active: before.is_active,
      },
      after_state: updates,
    });

    invalidateRagCache();
    sendSuccess(res, { document: updated });
  } catch (error) {
    next(error);
  }
}

export async function reindexDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const body = req.body as { chunk_size?: number; chunk_overlap?: number };

    const { data: doc, error } = await auth.supabase
      .from('documents')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !doc) {
      throw new AppError(404, 'NOT_FOUND', 'Document not found.');
    }

    const { data: blob, error: dlError } = await auth.supabase.storage
      .from(STORAGE_BUCKET)
      .download(doc.storage_path);

    if (dlError || !blob) {
      throw new AppError(500, 'STORAGE_DOWNLOAD_FAILED', dlError?.message ?? 'Unable to download stored file.');
    }

    const buffer = Buffer.from(await blob.arrayBuffer());
    const ext = doc.file_name.split('.').pop()?.toLowerCase();
    const kind: 'pdf' | 'docx' | 'txt' =
      ext === 'pdf' ? 'pdf' : ext === 'docx' ? 'docx' : 'txt';

    const settings = await getRagSettings(auth.supabase);
    const chunkSize = body.chunk_size ?? doc.chunk_size ?? settings.chunkSize;
    const chunkOverlap = body.chunk_overlap ?? doc.chunk_overlap ?? settings.chunkOverlap;

    const segments = await extractDocumentSegments(buffer, kind);
    const chunks = chunkExtractedSegments(segments, chunkSize, chunkOverlap);
    const embeddings = await generateChunkEmbeddings(chunks.map((c) => c.chunkContent));

    await auth.supabase.from('document_chunks').delete().eq('document_id', id);

    const chunkRows = chunks.map((chunk, idx) => ({
      document_id: id,
      chunk_index: chunk.chunkIndex,
      document_name: doc.title,
      category: doc.category,
      page_number: chunk.pageNumber,
      section_title: chunk.sectionTitle,
      chunk_content: chunk.chunkContent,
      token_count: chunk.tokenCount,
      embedding: embeddings[idx]!,
      verification_status: doc.verification_status,
      effective_date: doc.effective_date,
      expiry_date: doc.expiry_date,
    }));

    for (let i = 0; i < chunkRows.length; i += 50) {
      const { error: insErr } = await auth.supabase
        .from('document_chunks')
        .insert(chunkRows.slice(i, i + 50));
      if (insErr) {
        throw new AppError(500, 'CHUNK_INSERT_FAILED', insErr.message);
      }
    }

    const { data: updated } = await auth.supabase
      .from('documents')
      .update({
        chunk_size: chunkSize,
        chunk_overlap: chunkOverlap,
        total_chunks: chunkRows.length,
        processing_status: 'indexed',
        error_message: null,
      })
      .eq('id', id)
      .select('*')
      .single();

    invalidateRagCache();
    sendSuccess(res, { document: updated, chunksIndexed: chunkRows.length });
  } catch (error) {
    next(error);
  }
}

export async function deleteDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };

    const { data: doc, error } = await auth.supabase
      .from('documents')
      .select('id, title, storage_path')
      .eq('id', id)
      .single();

    if (error || !doc) {
      throw new AppError(404, 'NOT_FOUND', 'Document not found.');
    }

    await auth.supabase.storage.from(STORAGE_BUCKET).remove([doc.storage_path]);
    const { error: delErr } = await auth.supabase.from('documents').delete().eq('id', id);
    if (delErr) {
      throw new AppError(500, 'DOCUMENT_DELETE_FAILED', delErr.message);
    }

    await auth.supabase.from('admin_activity_logs').insert({
      admin_id: auth.userId,
      action: 'DELETE',
      entity_type: 'documents',
      entity_id: id,
      summary: `Deleted document "${doc.title}" and its indexed chunks`,
      before_state: doc,
    });

    invalidateRagCache();
    sendSuccess(res, { deletedId: id });
  } catch (error) {
    next(error);
  }
}

export async function getRagConfiguration(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const settings = await getRagSettings(req.auth!.supabase);
    sendSuccess(res, { settings });
  } catch (error) {
    next(error);
  }
}

export async function updateRagConfiguration(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const body = req.body as {
      chunkSize?: number;
      chunkOverlap?: number;
      topK?: number;
      minSimilarity?: number;
    };

    const rows: Array<{ key: string; value: number; updated_by: string }> = [];
    if (body.chunkSize !== undefined) rows.push({ key: 'rag_chunk_size', value: body.chunkSize, updated_by: auth.userId });
    if (body.chunkOverlap !== undefined) rows.push({ key: 'rag_chunk_overlap', value: body.chunkOverlap, updated_by: auth.userId });
    if (body.topK !== undefined) rows.push({ key: 'rag_top_k', value: body.topK, updated_by: auth.userId });
    if (body.minSimilarity !== undefined) rows.push({ key: 'rag_min_similarity', value: body.minSimilarity, updated_by: auth.userId });

    for (const row of rows) {
      const { error } = await auth.supabase
        .from('system_settings')
        .upsert(row, { onConflict: 'key' });
      if (error) {
        throw new AppError(400, 'SETTINGS_UPDATE_FAILED', error.message);
      }
    }

    invalidateRagCache();
    const updated = await getRagSettings(auth.supabase);
    sendSuccess(res, { settings: updated });
  } catch (error) {
    next(error);
  }
}
