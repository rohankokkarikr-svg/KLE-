import {
  Download,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest, apiUpload } from '../../services/apiClient';
import type { CollegeDocument, RagSettings, VerificationStatus } from '../../types';

const CATEGORIES = [
  'syllabus',
  'code_of_conduct',
  'dress_code',
  'attendance',
  'academic_calendar',
  'exam_timetable',
  'announcement',
  'hostel',
  'transport',
  'department',
  'library',
  'other',
];

const VERIFICATION_OPTIONS: VerificationStatus[] = [
  'VERIFIED_OFFICIAL',
  'USER_REPORTED',
  'PENDING_VERIFICATION',
  'CONFLICTING',
  'OUTDATED',
  'ARCHIVED',
];

interface ChunkPreview {
  id: string;
  chunk_index: number;
  page_number: number | null;
  section_title: string | null;
  chunk_content: string;
  token_count: number | null;
}

export function AdminDocumentsPage() {
  const [documents, setDocuments] = useState<CollegeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('code_of_conduct');
  const [sourceType, setSourceType] = useState('OFFICIAL_DOCUMENT');
  const [sourceReference, setSourceReference] = useState('');
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus>('VERIFIED_OFFICIAL');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  const [ragSettings, setRagSettings] = useState<RagSettings>({
    chunkSize: 800,
    chunkOverlap: 150,
    topK: 6,
    minSimilarity: 0.35,
    fallbackMessage: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<{
    document: CollegeDocument;
    chunks: ChunkPreview[];
    downloadUrl: string | null;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [docsRes, settingsRes] = await Promise.all([
        apiRequest<{ documents: CollegeDocument[] }>('/documents'),
        apiRequest<{ settings: RagSettings }>('/documents/settings/rag'),
      ]);
      setDocuments(docsRes.documents);
      setRagSettings(settingsRes.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load documents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Select a PDF, DOCX, or TXT file first.');
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', title);
      formData.append('category', category);
      formData.append('source_type', sourceType);
      formData.append('source_reference', sourceReference);
      formData.append('verification_status', verificationStatus);
      if (effectiveDate) formData.append('effective_date', effectiveDate);
      if (expiryDate) formData.append('expiry_date', expiryDate);

      const res = await apiUpload<{ document: CollegeDocument; chunksIndexed: number }>(
        '/documents/upload',
        formData
      );

      setSuccessMsg(
        `Indexed "${res.document.title}" cleanly (${res.chunksIndexed} vector chunks generated).`
      );
      setFile(null);
      setTitle('');
      setSourceReference('');
      setEffectiveDate('');
      setExpiryDate('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload & indexing failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleStatusUpdate = async (docId: string, nextStatus: VerificationStatus) => {
    setError(null);
    try {
      const res = await apiRequest<{ document: CollegeDocument }>(`/documents/${docId}`, {
        method: 'PATCH',
        body: JSON.stringify({ verification_status: nextStatus }),
      });
      setDocuments((prev) => prev.map((d) => (d.id === docId ? res.document : d)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleReindex = async (docId: string) => {
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiRequest<{ document: CollegeDocument; chunksIndexed: number }>(
        `/documents/${docId}/reindex`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setDocuments((prev) => prev.map((d) => (d.id === docId ? res.document : d)));
      setSuccessMsg(`Re-indexed "${res.document.title}" (${res.chunksIndexed} chunks).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Re-index failed.');
    }
  };

  const handleDelete = async (docId: string, docTitle: string) => {
    if (!window.confirm(`Delete "${docTitle}" and all its indexed vector chunks?`)) return;
    setError(null);
    try {
      await apiRequest(`/documents/${docId}`, { method: 'DELETE' });
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handlePreview = async (docId: string) => {
    setError(null);
    try {
      const res = await apiRequest<{
        document: CollegeDocument;
        chunks: ChunkPreview[];
        downloadUrl: string | null;
      }>(`/documents/${docId}`);
      setPreviewDoc(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load document preview.');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    try {
      const res = await apiRequest<{ settings: RagSettings }>('/documents/settings/rag', {
        method: 'PUT',
        body: JSON.stringify({
          chunkSize: Number(ragSettings.chunkSize),
          chunkOverlap: Number(ragSettings.chunkOverlap),
          topK: Number(ragSettings.topK),
          minSimilarity: Number(ragSettings.minSimilarity),
        }),
      });
      setRagSettings(res.settings);
      setSuccessMsg('RAG chunking & retrieval parameters saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Document Management (RAG)</h1>
        <p className="text-sm text-slate-600">
          Upload official college PDF, DOCX, or TXT files into Supabase Storage, chunk text with
          page/section metadata, and generate 768-dim Gemini embeddings for CampusGenie RAG.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {successMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={(e) => void handleUpload(e)}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
        >
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <UploadCloud className="h-5 w-5 text-indigo-600" />
            Upload &amp; Index Official Document
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Document Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Students' Code of Conduct (KLE BCA)"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Source Type</label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="OFFICIAL_DOCUMENT">Official Document</option>
                <option value="UNIVERSITY_SYLLABUS">University Syllabus</option>
                <option value="OFFICIAL_WEBSITE">Official Website</option>
                <option value="ADMIN_ENTRY">Admin Entry</option>
                <option value="USER_REPORTED">User Reported</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Verification Status
              </label>
              <select
                value={verificationStatus}
                onChange={(e) => setVerificationStatus(e.target.value as VerificationStatus)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {VERIFICATION_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Source Reference
              </label>
              <input
                type="text"
                required
                value={sourceReference}
                onChange={(e) => setSourceReference(e.target.value)}
                placeholder="e.g. RCUB SEP BCA Circular"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Effective Date (Optional)
              </label>
              <input
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Expiry Date (Optional)
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                File (PDF / DOCX / TXT, max 20 MB)
              </label>
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Extracting &amp; Embedding...
              </>
            ) : (
              <>
                <UploadCloud className="h-4 w-4" /> Upload &amp; Index Document
              </>
            )}
          </button>
        </form>

        <form
          onSubmit={(e) => void handleSaveSettings(e)}
          className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
            RAG Pipeline Config
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Chunk Size (characters)
            </label>
            <input
              type="number"
              min={200}
              max={4000}
              value={ragSettings.chunkSize}
              onChange={(e) =>
                setRagSettings((s) => ({ ...s, chunkSize: Number(e.target.value) }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Chunk Overlap (characters)
            </label>
            <input
              type="number"
              min={0}
              max={1000}
              value={ragSettings.chunkOverlap}
              onChange={(e) =>
                setRagSettings((s) => ({ ...s, chunkOverlap: Number(e.target.value) }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Top-K Chunks</label>
              <input
                type="number"
                min={1}
                max={20}
                value={ragSettings.topK}
                onChange={(e) => setRagSettings((s) => ({ ...s, topK: Number(e.target.value) }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Min Similarity</label>
              <input
                type="number"
                step="0.05"
                min={0}
                max={0.95}
                value={ragSettings.minSimilarity}
                onChange={(e) =>
                  setRagSettings((s) => ({ ...s, minSimilarity: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="w-full rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {savingSettings ? 'Saving...' : 'Save RAG Settings'}
          </button>
        </form>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3.5">Document</th>
              <th className="px-5 py-3.5">Category</th>
              <th className="px-5 py-3.5">Chunks</th>
              <th className="px-5 py-3.5">Index State</th>
              <th className="px-5 py-3.5">Verification</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                  Loading documents...
                </td>
              </tr>
            ) : documents.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                  No documents uploaded yet. Upload your first college policy PDF, DOCX, or TXT
                  above.
                </td>
              </tr>
            ) : (
              documents.map((doc) => (
                <tr key={doc.id}>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                      <div>
                        <p className="font-semibold text-slate-900">{doc.title}</p>
                        <p className="text-xs text-slate-500">{doc.file_name}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 capitalize text-slate-600">
                    {doc.category.replace(/_/g, ' ')}
                  </td>
                  <td className="px-5 py-3.5 text-slate-700">{doc.total_chunks}</td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        doc.processing_status === 'indexed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : doc.processing_status === 'failed'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {doc.processing_status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <VerificationBadge status={doc.verification_status} />
                      <select
                        aria-label={`Change verification status for ${doc.title}`}
                        value={doc.verification_status}
                        onChange={(e) =>
                          void handleStatusUpdate(doc.id, e.target.value as VerificationStatus)
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        {VERIFICATION_OPTIONS.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handlePreview(doc.id)}
                        title="Preview chunks & download"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReindex(doc.id)}
                        title="Re-index chunks"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                      >
                        <RefreshCw className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(doc.id, doc.title)}
                        title="Delete document"
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{previewDoc.document.title}</h2>
                <p className="text-xs text-slate-500">
                  {previewDoc.document.file_name} · {previewDoc.document.total_chunks} chunks indexed
                </p>
              </div>
              <div className="flex items-center gap-2">
                {previewDoc.downloadUrl && (
                  <a
                    href={previewDoc.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-6">
              {previewDoc.chunks.map((chunk) => (
                <div key={chunk.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-indigo-700">
                      Chunk #{chunk.chunk_index + 1}
                      {chunk.section_title ? ` · ${chunk.section_title}` : ''}
                    </span>
                    <span>
                      {chunk.page_number ? `Page ${chunk.page_number}` : 'Unpaginated'} · ~
                      {chunk.token_count ?? 0} tokens
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                    {chunk.chunk_content}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
