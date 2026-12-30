import { BookOpen, Download, FileText, Loader2, Search, Sparkles } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest } from '../../services/apiClient';
import type {
  CollegeDocument,
  KnowledgeItem,
  RetrievedChunk,
  VerificationStatus,
} from '../../types';

export function KnowledgePage() {
  const [activeTab, setActiveTab] = useState<'search' | 'documents' | 'facts'>('search');

  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [documents, setDocuments] = useState<CollegeDocument[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [chunkResults, setChunkResults] = useState<RetrievedChunk[] | null>(null);
  const [matchedFacts, setMatchedFacts] = useState<KnowledgeItem[]>([]);
  const [fallbackMsg, setFallbackMsg] = useState<string | null>(null);

  const [factFilter, setFactFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    void Promise.all([
      apiRequest<{ items: KnowledgeItem[] }>('/college/knowledge'),
      apiRequest<{ documents: CollegeDocument[] }>('/documents'),
    ])
      .then(([kData, dData]) => {
        setItems(kData.items);
        setDocuments(dData.documents);
      })
      .catch(() => {
        setItems([]);
        setDocuments([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleHybridSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError(null);
    setFallbackMsg(null);
    try {
      const res = await apiRequest<{
        chunks: RetrievedChunk[];
        knowledgeItems: KnowledgeItem[];
        noReliableAnswer: boolean;
        fallbackMessage: string | null;
      }>('/knowledge/search', {
        method: 'POST',
        body: JSON.stringify({ query: searchQuery.trim() }),
      });

      setChunkResults(res.chunks);
      setMatchedFacts(res.knowledgeItems);
      if (res.noReliableAnswer && res.fallbackMessage) {
        setFallbackMsg(res.fallbackMessage);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleDownloadDocument = async (docId: string) => {
    const res = await apiRequest<{ downloadUrl: string | null }>(`/documents/${docId}`);
    if (res.downloadUrl) {
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const filteredFacts = items.filter((item) => {
    const matchesStatus = statusFilter === 'ALL' || item.verification_status === statusFilter;
    const text = `${item.title} ${item.content} ${item.category}`.toLowerCase();
    const matchesQuery = !factFilter.trim() || text.includes(factFilter.toLowerCase());
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">College Knowledge Centre</h1>
        <p className="mt-1 text-sm text-slate-600">
          Hybrid vector + keyword search across uploaded KLE BCA Gokak documents and verified
          campus records.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('search')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
            activeTab === 'search'
              ? 'bg-indigo-600 text-white'
              : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          AI Hybrid Search
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('documents')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
            activeTab === 'documents'
              ? 'bg-indigo-600 text-white'
              : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
          }`}
        >
          <FileText className="h-4 w-4" />
          College Documents ({documents.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('facts')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
            activeTab === 'facts'
              ? 'bg-indigo-600 text-white'
              : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Policies &amp; Campus Facts ({items.length})
        </button>
      </div>

      {activeTab === 'search' && (
        <div className="space-y-5">
          <form onSubmit={(e) => void handleHybridSearch(e)} className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search uploaded PDFs, syllabus, attendance rules, dress code..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !searchQuery.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {searching && <Loader2 className="h-4 w-4 animate-spin" />}
              Search
            </button>
          </form>

          {searchError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {searchError}
            </div>
          )}

          {fallbackMsg && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
              {fallbackMsg}
            </div>
          )}

          {chunkResults && chunkResults.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                Matched Document Excerpts
              </h2>
              {chunkResults.map((chunk) => (
                <article
                  key={chunk.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {chunk.document_name}
                      </span>
                      {chunk.section_title && (
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                          Section: {chunk.section_title}
                        </span>
                      )}
                      {chunk.page_number && (
                        <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                          Page {chunk.page_number}
                        </span>
                      )}
                    </div>
                    <VerificationBadge status={chunk.verification_status} />
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {chunk.chunk_content}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span>Source: {chunk.source_reference}</span>
                    <button
                      type="button"
                      onClick={() => void handleDownloadDocument(chunk.document_id)}
                      className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" /> View Document
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {matchedFacts.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                Matching College Records
              </h2>
              {matchedFacts.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                    <VerificationBadge status={item.verification_status} />
                  </div>
                  <p className="mt-2 text-sm text-slate-700">{item.content}</p>
                  <p className="mt-2 text-xs text-slate-500">Source: {item.source_reference}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'documents' && (
        <div className="space-y-3">
          {loading ? (
            <p className="text-sm text-slate-500">Loading documents...</p>
          ) : documents.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No official college documents have been uploaded yet.
            </div>
          ) : (
            documents.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-slate-900">{doc.title}</h2>
                    <VerificationBadge status={doc.verification_status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {doc.file_name} · Category: {doc.category.replace(/_/g, ' ')} ·{' '}
                    {doc.total_chunks} indexed sections
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadDocument(doc.id)}
                  className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" />
                  Download
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'facts' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={factFilter}
              onChange={(e) => setFactFilter(e.target.value)}
              placeholder="Filter policies, hostel, transport, dress code..."
              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm"
            >
              <option value="ALL">All Statuses</option>
              <option value="VERIFIED_OFFICIAL">Verified Official</option>
              <option value="USER_REPORTED">User Reported</option>
              <option value="PENDING_VERIFICATION">Pending Verification</option>
              <option value="CONFLICTING">Conflicting</option>
            </select>
          </div>

          <div className="space-y-4">
            {filteredFacts.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                      {item.category.replace('_', ' ')}
                    </span>
                    <h2 className="mt-0.5 text-base font-bold text-slate-900">{item.title}</h2>
                  </div>
                  <VerificationBadge status={item.verification_status as VerificationStatus} />
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{item.content}</p>
                {item.conflict_note && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
                    <strong>Conflict Note:</strong> {item.conflict_note}
                  </div>
                )}
                <p className="mt-3 text-xs text-slate-500">
                  <strong>Source:</strong> {item.source_reference}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
