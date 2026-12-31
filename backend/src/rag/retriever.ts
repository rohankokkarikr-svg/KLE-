import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import type { VerificationStatus } from '../types/auth.js';
import { generateEmbedding } from './embeddings.js';

export const DEFAULT_FALLBACK_MESSAGE =
  "I couldn't find verified information about this in the available college records. Please contact the college office for confirmation.";

export interface RagSettings {
  chunkSize: number;
  chunkOverlap: number;
  topK: number;
  minSimilarity: number;
  fallbackMessage: string;
}

export interface HybridChunkRow {
  id: string;
  document_id: string;
  document_name: string;
  category: string;
  page_number: number | null;
  section_title: string | null;
  chunk_content: string;
  verification_status: VerificationStatus;
  effective_date: string | null;
  expiry_date: string | null;
  source_reference: string;
  similarity_score: number;
  combined_score: number;
}

export interface RagCitation {
  source_kind: 'document' | 'knowledge_item';
  document_id?: string;
  title: string;
  document_name?: string;
  category: string;
  section_title?: string | null;
  page_number?: number | null;
  source_reference: string;
  verification_status: VerificationStatus;
  effective_date?: string | null;
  similarity_score?: number;
}

interface KnowledgeRow {
  id: string;
  title: string;
  category: string;
  content: string;
  tags: string[];
  source_type: string;
  source_reference: string;
  verification_status: VerificationStatus;
  effective_date: string | null;
  conflict_note: string | null;
}

interface FacultyRow {
  id: string;
  full_name: string;
  designation: string;
  qualification: string | null;
  special_roles: unknown;
  verification_status: VerificationStatus;
  source_reference: string;
  content: string;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'was', 'were', 'what', 'when', 'where', 'which', 'who',
  'how', 'can', 'does', 'did', 'will', 'with', 'about', 'from', 'that', 'this', 'there',
  'their', 'have', 'has', 'had', 'tell', 'give', 'please', 'explain', 'college', 'bca',
  'kle', 'gokak', 'info', 'information', 'details', 'student', 'students',
]);

export function extractQueryTokens(query: string): string[] {
  const normalized = query
    .toLowerCase()
    .replace(/\bma['’]?am\b/g, 'madam')
    .replace(/\b([1-6])(?:st|nd|rd|th)?\s*(?:sem|semester)\b/g, (_, num: string) => {
      const ordinals: Record<string, string> = {
        '1': '1st',
        '2': '2nd',
        '3': '3rd',
        '4': '4th',
        '5': '5th',
        '6': '6th',
      };
      return `${ordinals[num] ?? num} semester`;
    });

  return Array.from(
    new Set(
      normalized
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 3 && !STOPWORDS.has(t))
    )
  );
}

const SETTINGS_CACHE_TTL_MS = 60_000;
const DOCS_CACHE_TTL_MS = 20_000;
let cachedSettings: { value: RagSettings; expiresAt: number } | null = null;
let cachedHasDocs: { value: boolean; expiresAt: number } | null = null;

export function invalidateRagCache(): void {
  cachedHasDocs = null;
  cachedSettings = null;
}

export async function getRagSettings(supabase: SupabaseClient): Promise<RagSettings> {
  if (env.NODE_ENV !== 'test' && cachedSettings && cachedSettings.expiresAt > Date.now()) {
    return cachedSettings.value;
  }

  const defaults: RagSettings = {
    chunkSize: 800,
    chunkOverlap: 150,
    topK: 6,
    minSimilarity: 0.35,
    fallbackMessage: DEFAULT_FALLBACK_MESSAGE,
  };

  try {
    const { data } = await supabase
      .from('system_settings')
      .select('key, value')
      .in('key', [
        'rag_chunk_size',
        'rag_chunk_overlap',
        'rag_top_k',
        'rag_min_similarity',
        'rag_fallback_message',
      ]);

    if (!data) return defaults;
    for (const row of data) {
      if (row.key === 'rag_chunk_size' && typeof row.value === 'number') {
        defaults.chunkSize = row.value;
      } else if (row.key === 'rag_chunk_overlap' && typeof row.value === 'number') {
        defaults.chunkOverlap = row.value;
      } else if (row.key === 'rag_top_k' && typeof row.value === 'number') {
        defaults.topK = row.value;
      } else if (row.key === 'rag_min_similarity' && typeof row.value === 'number') {
        defaults.minSimilarity = row.value;
      } else if (row.key === 'rag_fallback_message' && typeof row.value === 'string') {
        defaults.fallbackMessage = row.value;
      }
    }
    if (env.NODE_ENV !== 'test') {
      cachedSettings = { value: defaults, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
    }
  } catch {
    // Fallback cleanly if settings table is not seeded yet
  }

  return defaults;
}

async function hasIndexedDocuments(supabase: SupabaseClient): Promise<boolean> {
  if (env.NODE_ENV !== 'test' && cachedHasDocs && cachedHasDocs.expiresAt > Date.now()) {
    return cachedHasDocs.value;
  }
  try {
    const query = supabase
      .from('documents')
      .select('id', { count: 'exact', head: true }) as unknown as {
      eq?: (col: string, val: string) => PromiseLike<{ count: number | null; error: unknown }>;
    };
    if (typeof query.eq !== 'function') {
      return true;
    }
    const { count, error } = await query.eq('processing_status', 'indexed');
    if (error || count === null) return true;
    const hasDocs = count > 0;
    if (env.NODE_ENV !== 'test') {
      cachedHasDocs = { value: hasDocs, expiresAt: Date.now() + DOCS_CACHE_TTL_MS };
    }
    return hasDocs;
  } catch {
    return true;
  }
}

async function fetchActiveFaculty(supabase: SupabaseClient): Promise<FacultyRow[]> {
  try {
    const query = supabase
      .from('faculty')
      .select(
        'id, full_name, designation, qualification, special_roles, verification_status, source_reference, content'
      ) as unknown as {
      eq?: (col: string, val: boolean) => {
        limit?: (n: number) => PromiseLike<{ data: FacultyRow[] | null; error: unknown }>;
      };
    };
    if (typeof query.eq !== 'function') return [];
    const eqRes = query.eq('is_active', true);
    if (!eqRes || typeof eqRes.limit !== 'function') return [];
    const { data, error } = await eqRes.limit(50);
    return !error && Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function searchCollegeKnowledge(
  supabase: SupabaseClient,
  query: string,
  options: {
    category?: string;
    includeUnverified?: boolean;
    includeOutdated?: boolean;
    topK?: number;
  } = {}
): Promise<{
  chunks: HybridChunkRow[];
  knowledgeItems: KnowledgeRow[];
  citations: RagCitation[];
  contextText: string;
  noReliableAnswer: boolean;
  fallbackMessage: string;
}> {
  const tokens = extractQueryTokens(query);

  // If docs presence is cached as true (or uncached), check concurrently and skip wasted embeddings when 0 docs exist
  const docsKnownEmpty =
    env.NODE_ENV !== 'test' &&
    cachedHasDocs !== null &&
    cachedHasDocs.expiresAt > Date.now() &&
    cachedHasDocs.value === false;

  const earlyEmbeddingPromise =
    env.isGeminiConfigured && !docsKnownEmpty
      ? generateEmbedding(query).catch(() => null)
      : Promise.resolve(null);

  // 1. Fetch settings, College Profile, Structured Knowledge Items, Faculty & indexed-doc presence concurrently
  const [settings, { data: profileRow }, { data: rawItems }, rawFaculty, docsExist, precomputedEmbedding] =
    await Promise.all([
      getRagSettings(supabase),
      supabase
        .from('college_profile')
        .select(
          'college_name, address, website_url, university_name, principal_name, principal_qualification, working_hours, office_hours, verification_status, source_reference'
        )
        .limit(1)
        .maybeSingle(),
      supabase
        .from('knowledge_items')
        .select(
          'id, title, category, content, tags, source_type, source_reference, verification_status, effective_date, conflict_note'
        )
        .eq('is_active', true)
        .not('verification_status', 'in', '("OUTDATED","ARCHIVED")')
        .limit(40)
        .returns<KnowledgeRow[]>(),
      fetchActiveFaculty(supabase),
      docsKnownEmpty ? Promise.resolve(false) : hasIndexedDocuments(supabase),
      earlyEmbeddingPromise,
    ]);

  const topK = options.topK ?? settings.topK;

  const matchedItems = (rawItems ?? [])
    .filter((item) => !options.category || item.category === options.category)
    .filter((item) => options.includeUnverified !== false || item.verification_status === 'VERIFIED_OFFICIAL')
    .map((item) => {
      const titleTags = `${item.category} ${item.title} ${(item.tags ?? []).join(' ')}`.toLowerCase();
      const body = item.content.toLowerCase();
      let score = 0;
      let matchedCount = 0;
      for (const token of tokens) {
        if (titleTags.includes(token)) {
          score += 3;
          matchedCount += 1;
        } else if (body.includes(token)) {
          score += 1.5;
          matchedCount += 1;
        }
      }
      if (matchedCount > 0 && item.verification_status === 'VERIFIED_OFFICIAL') {
        score += 0.5;
      }
      const requiredMatches = tokens.length <= 2 ? tokens.length : Math.max(2, Math.ceil(tokens.length * 0.35));
      return { item, score, matched: matchedCount >= requiredMatches && matchedCount > 0 };
    })
    .filter((entry) => entry.matched && entry.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((e) => e.item);

  const matchedFaculty = rawFaculty
    .filter(() => !options.category || options.category === 'faculty')
    .filter((fac) => !['OUTDATED', 'ARCHIVED'].includes(fac.verification_status))
    .filter((fac) => options.includeUnverified !== false || fac.verification_status === 'VERIFIED_OFFICIAL')
    .map((fac) => {
      const rolesText = Array.isArray(fac.special_roles) ? fac.special_roles.join(' ') : '';
      const nameParts = fac.full_name
        .toLowerCase()
        .split(/[^a-z]+/)
        .filter((p) => p.length >= 4 && !['prof', 'mrs', 'miss'].includes(p));
      const directNameHit = nameParts.some((part) => tokens.includes(part));
      const hay = `${fac.full_name} ${fac.designation} ${fac.qualification ?? ''} ${rolesText} ${fac.content}`.toLowerCase();

      let score = directNameHit ? 5 : 0;
      let matchedCount = 0;
      for (const token of tokens) {
        if (hay.includes(token)) {
          score += 2;
          matchedCount += 1;
        }
      }
      if (fac.verification_status === 'VERIFIED_OFFICIAL' && matchedCount > 0) {
        score += 0.5;
      }
      return {
        fac,
        score,
        matched: directNameHit || matchedCount >= Math.min(2, Math.max(1, tokens.length)),
      };
    })
    .filter((entry) => entry.matched && entry.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((e) => e.fac);

  // 2. Hybrid Vector + Full-Text Search over Document Chunks (skip embedding call if 0 indexed docs)
  let matchedChunks: HybridChunkRow[] = [];
  if (env.isGeminiConfigured && docsExist) {
    try {
      const queryEmbedding = precomputedEmbedding ?? (await generateEmbedding(query));
      const { data: rpcRows, error: rpcError } = await supabase.rpc('hybrid_search_chunks', {
        query_text: query,
        query_embedding: queryEmbedding,
        match_count: topK,
        include_unverified: options.includeUnverified ?? true,
        include_outdated: options.includeOutdated ?? false,
        filter_category: options.category ?? null,
      });

      if (!rpcError && Array.isArray(rpcRows)) {
        matchedChunks = (rpcRows as HybridChunkRow[]).filter((chunk) => {
          const hay = `${chunk.document_name} ${chunk.section_title ?? ''} ${chunk.chunk_content}`.toLowerCase();
          const hasKeywordHit = tokens.some((t) => hay.includes(t));
          return chunk.similarity_score >= settings.minSimilarity || hasKeywordHit;
        });
      }
    } catch (err) {
      console.warn('Vector RAG search skipped/failed:', err instanceof Error ? err.message : err);
    }
  }

  // 3. Build Grounded Citations (never hallucinated)
  const citations: RagCitation[] = [
    ...matchedChunks.map((c) => ({
      source_kind: 'document' as const,
      document_id: c.document_id,
      title: c.document_name,
      document_name: c.document_name,
      category: c.category,
      section_title: c.section_title,
      page_number: c.page_number,
      source_reference: c.source_reference,
      verification_status: c.verification_status,
      effective_date: c.effective_date,
      similarity_score: Number(c.similarity_score.toFixed(3)),
    })),
    ...matchedItems.map((item) => ({
      source_kind: 'knowledge_item' as const,
      title: item.title,
      category: item.category,
      source_reference: item.source_reference,
      verification_status: item.verification_status,
      effective_date: item.effective_date,
    })),
    ...matchedFaculty.map((fac) => ({
      source_kind: 'knowledge_item' as const,
      title: `${fac.full_name} — ${fac.designation}`,
      category: 'faculty',
      source_reference: fac.source_reference,
      verification_status: fac.verification_status,
      effective_date: null,
    })),
  ];

  // 4. Assemble Prompt Context
  const contextSections: string[] = [];
  if (profileRow) {
    contextSections.push(
      `COLLEGE PROFILE [${profileRow.verification_status} | Source: ${profileRow.source_reference}]:
- Name: ${profileRow.college_name}
- Address: ${profileRow.address}
- Website: ${profileRow.website_url}
- University: ${profileRow.university_name}
- Principal: ${profileRow.principal_name} (${profileRow.principal_qualification ?? ''})
- Working Hours: ${JSON.stringify(profileRow.working_hours)}
- Office Hours: ${JSON.stringify(profileRow.office_hours)}`
    );
  }

  if (matchedChunks.length > 0) {
    contextSections.push(
      'RETRIEVED OFFICIAL/COLLEGE DOCUMENT CHUNKS:\n' +
        matchedChunks
          .map(
            (chunk, idx) =>
              `[DocChunk ${idx + 1}] Document: ${chunk.document_name} | Category: ${chunk.category} | Section: ${chunk.section_title ?? 'N/A'} | Page: ${chunk.page_number ?? 'N/A'} | Status: ${chunk.verification_status} | Effective Date: ${chunk.effective_date ?? 'N/A'} | Source: ${chunk.source_reference}
Excerpt: ${chunk.chunk_content}`
          )
          .join('\n\n')
    );
  }

  if (matchedItems.length > 0) {
    contextSections.push(
      'MATCHING STRUCTURED COLLEGE KNOWLEDGE RECORDS:\n' +
        matchedItems
          .map(
            (item, idx) =>
              `[Knowledge ${idx + 1}] Title: ${item.title} | Category: ${item.category} | Status: ${item.verification_status} | Source: ${item.source_reference}
Content: ${item.content}${item.conflict_note ? `\nConflict Note: ${item.conflict_note}` : ''}`
          )
          .join('\n\n')
    );
  }

  if (matchedFaculty.length > 0) {
    contextSections.push(
      'MATCHING VERIFIED FACULTY RECORDS:\n' +
        matchedFaculty
          .map((fac, idx) => {
            const roles = Array.isArray(fac.special_roles) && fac.special_roles.length > 0
              ? fac.special_roles.join(', ')
              : 'General Faculty';
            return `[Faculty ${idx + 1}] Name: ${fac.full_name} | Designation: ${fac.designation} | Qualification: ${fac.qualification ?? 'N/A'} | Special Roles: ${roles} | Status: ${fac.verification_status} | Source: ${fac.source_reference}
Details: ${fac.content}`;
          })
          .join('\n\n')
    );
  }

  const profileHit =
    tokens.some((t) =>
      ['principal', 'kivati', 'website', 'address', 'byalikata', 'timing', 'timings', 'hours', 'office', 'holiday', 'break', 'university', 'rcub', 'affiliated'].includes(t)
    ) && Boolean(profileRow);

  const noReliableAnswer =
    matchedChunks.length === 0 &&
    matchedItems.length === 0 &&
    matchedFaculty.length === 0 &&
    !profileHit;

  return {
    chunks: matchedChunks,
    knowledgeItems: matchedItems,
    citations,
    contextText: contextSections.join('\n\n'),
    noReliableAnswer,
    fallbackMessage: settings.fallbackMessage,
  };
}
