import {
  Check,
  Copy,
  Database,
  Edit3,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import remarkGfm from 'remark-gfm';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest, streamSseRequest } from '../../services/apiClient';
import type {
  ChatConversation,
  ChatMessage,
  KnowledgeCitation,
  ToolCallRecord,
} from '../../types';

const SUGGESTED_STARTERS = [
  'What upcoming college events are happening?',
  'What is the minimum attendance required?',
  'What is the college dress code?',
  'Is campus Wi-Fi available for students?',
];

export function ChatPage() {
  const { id: routeConversationId } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(routeConversationId ?? null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const data = await apiRequest<{ conversations: ChatConversation[] }>('/chat/conversations');
      setConversations(data.conversations);
    } catch {
      // Ignore quietly if not connected yet
    }
  }, []);

  const loadConversationMessages = useCallback(async (convId: string) => {
    try {
      const data = await apiRequest<{ conversation: ChatConversation; messages: ChatMessage[] }>(
        `/chat/conversations/${convId}`
      );
      setMessages(data.messages);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load conversation.');
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    setActiveId(routeConversationId ?? null);
    if (routeConversationId) {
      void loadConversationMessages(routeConversationId);
    } else {
      setMessages([]);
    }
  }, [routeConversationId, loadConversationMessages]);

  useEffect(() => {
    const initial = (location.state as { initialPrompt?: string } | null)?.initialPrompt;
    if (initial) {
      setInput(initial);
    }
  }, [location.state]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || streaming) return;

    setError(null);
    setInput('');
    setStreaming(true);
    setStatusLabel('Connecting to CampusGenie AI...');

    const tempUserId = `temp-user-${Date.now()}`;
    const tempAssistantId = `temp-assistant-${Date.now()}`;

    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        role: 'user',
        content: text,
        citations: [],
        suggested_prompts: [],
        created_at: new Date().toISOString(),
      },
      {
        id: tempAssistantId,
        role: 'assistant',
        content: '',
        citations: [],
        tool_calls: [],
        suggested_prompts: [],
        created_at: new Date().toISOString(),
      },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;

    let resolvedConvId = activeId;

    try {
      await streamSseRequest(
        '/chat/stream',
        { conversationId: activeId, message: text },
        (event, payload) => {
          const data = payload as Record<string, unknown>;
          if (event === 'session' && typeof data.conversationId === 'string') {
            resolvedConvId = data.conversationId;
            if (!activeId) {
              setActiveId(data.conversationId);
              navigate(`/student/chat/${data.conversationId}`, { replace: true });
            }
          } else if (event === 'status' && typeof data.detail === 'string') {
            setStatusLabel(data.detail);
          } else if (event === 'tool_call' && typeof data.name === 'string') {
            const toolEntry: ToolCallRecord = {
              name: data.name,
              args: (data.args as Record<string, unknown>) ?? {},
              ok: typeof data.ok === 'boolean' ? data.ok : true,
              resultCount: typeof data.resultCount === 'number' ? data.resultCount : 0,
            };
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, tool_calls: [...(m.tool_calls ?? []), toolEntry] }
                  : m
              )
            );
          } else if (event === 'token' && typeof data.text === 'string') {
            setStatusLabel(null);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: m.content + data.text } : m
              )
            );
          } else if (event === 'citations' && Array.isArray(data.citations)) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, citations: data.citations as KnowledgeCitation[] }
                  : m
              )
            );
          } else if (event === 'followups' && Array.isArray(data.prompts)) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, suggested_prompts: data.prompts as string[] } : m
              )
            );
          } else if (event === 'error') {
            setError(typeof data.message === 'string' ? data.message : 'Streaming error occurred.');
          }
        },
        controller.signal
      );

      await loadConversations();
      if (resolvedConvId) {
        await loadConversationMessages(resolvedConvId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stream response.');
    } finally {
      setStreaming(false);
      setStatusLabel(null);
      abortRef.current = null;
    }
  };

  const handleRegenerate = async () => {
    if (!activeId || streaming) return;
    setError(null);
    setStreaming(true);
    setStatusLabel('Regenerating response...');

    const tempAssistantId = `regen-${Date.now()}`;
    setMessages((prev) => {
      const trimmed =
        prev.length > 0 && prev[prev.length - 1]?.role === 'assistant' ? prev.slice(0, -1) : prev;
      return [
        ...trimmed,
        {
          id: tempAssistantId,
          role: 'assistant',
          content: '',
          citations: [],
          tool_calls: [],
          suggested_prompts: [],
          created_at: new Date().toISOString(),
        },
      ];
    });

    try {
      await streamSseRequest(`/chat/conversations/${activeId}/regenerate`, {}, (event, payload) => {
        const data = payload as Record<string, unknown>;
        if (event === 'status' && typeof data.detail === 'string') {
          setStatusLabel(data.detail);
        } else if (event === 'tool_call' && typeof data.name === 'string') {
          const toolEntry: ToolCallRecord = {
            name: data.name,
            args: (data.args as Record<string, unknown>) ?? {},
            ok: typeof data.ok === 'boolean' ? data.ok : true,
            resultCount: typeof data.resultCount === 'number' ? data.resultCount : 0,
          };
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? { ...m, tool_calls: [...(m.tool_calls ?? []), toolEntry] }
                : m
            )
          );
        } else if (event === 'token' && typeof data.text === 'string') {
          setStatusLabel(null);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, content: m.content + data.text } : m
            )
          );
        } else if (event === 'citations' && Array.isArray(data.citations)) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? { ...m, citations: data.citations as KnowledgeCitation[] }
                : m
            )
          );
        } else if (event === 'followups' && Array.isArray(data.prompts)) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, suggested_prompts: data.prompts as string[] } : m
            )
          );
        } else if (event === 'error') {
          setError(typeof data.message === 'string' ? data.message : 'Regeneration failed.');
        }
      });
      await loadConversationMessages(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Regeneration failed.');
    } finally {
      setStreaming(false);
      setStatusLabel(null);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await apiRequest(`/chat/conversations/${id}`, { method: 'DELETE' });
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeId === id) {
        setActiveId(null);
        setMessages([]);
        navigate('/student/chat', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete conversation.');
    }
  };

  const handleRenameSubmit = async (id: string) => {
    if (!renameValue.trim()) {
      setRenamingId(null);
      return;
    }
    try {
      const data = await apiRequest<{ conversation: ChatConversation }>(
        `/chat/conversations/${id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ title: renameValue.trim() }),
        }
      );
      setConversations((prev) => prev.map((c) => (c.id === id ? data.conversation : c)));
    } finally {
      setRenamingId(null);
    }
  };

  const handleCopy = async (id: string, content: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleSend();
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-8rem)] max-w-7xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <aside className="hidden w-72 flex-col border-r border-slate-200 bg-slate-50/70 md:flex">
        <div className="p-3">
          <Link
            to="/student/chat"
            onClick={() => {
              setActiveId(null);
              setMessages([]);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <MessageSquarePlus className="h-4 w-4" />
            New Chat
          </Link>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-4">
          {conversations.map((conv) => (
            <div
              key={conv.id}
              className={`group flex items-center justify-between rounded-xl px-3 py-2 text-sm ${
                activeId === conv.id
                  ? 'bg-indigo-50 font-semibold text-indigo-700'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {renamingId === conv.id ? (
                <input
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={() => void handleRenameSubmit(conv.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleRenameSubmit(conv.id);
                  }}
                  autoFocus
                  className="w-full rounded border border-indigo-300 bg-white px-2 py-0.5 text-xs text-slate-900"
                />
              ) : (
                <>
                  <Link to={`/student/chat/${conv.id}`} className="min-w-0 flex-1 truncate">
                    {conv.title}
                  </Link>
                  <div className="ml-2 hidden items-center gap-1 group-hover:flex">
                    <button
                      type="button"
                      title="Rename"
                      onClick={() => {
                        setRenamingId(conv.id);
                        setRenameValue(conv.title);
                      }}
                      className="rounded p-1 text-slate-400 hover:text-slate-700"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Delete"
                      onClick={() => void handleDeleteConversation(conv.id)}
                      className="rounded p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h1 className="text-base font-bold text-slate-900">CampusGenie AI</h1>
            <p className="text-xs text-slate-500">
              Official campus assistant for KLE Society&apos;s College of BCA, Gokak
            </p>
          </div>
          {activeId && messages.length > 0 && (
            <button
              type="button"
              disabled={streaming}
              onClick={() => void handleRegenerate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Regenerate
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center">
              <h2 className="text-xl font-bold text-slate-900">
                Ask me anything about KLE BCA Gokak
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                I prioritize verified college policies and highlight user-reported or conflicting
                notices clearly.
              </p>
              <div className="mt-6 grid w-full gap-2.5 sm:grid-cols-2">
                {SUGGESTED_STARTERS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => void handleSend(starter)}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    {msg.role === 'assistant' ? (
                      <>
                        {msg.tool_calls && msg.tool_calls.length > 0 && (
                          <div className="mb-2.5 flex flex-wrap gap-1.5">
                            {msg.tool_calls.map((tc, idx) => (
                              <span
                                key={`${tc.name}-${idx}`}
                                className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200"
                              >
                                <Database className="h-3 w-3" />
                                Live DB: {tc.name}
                                {typeof tc.resultCount === 'number'
                                  ? ` (${tc.resultCount} found)`
                                  : ''}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="prose prose-sm max-w-none prose-slate">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.content || (streaming ? '...' : '')}
                          </ReactMarkdown>
                        </div>

                        {msg.citations?.length > 0 && (
                          <div className="mt-3 border-t border-slate-200 pt-2.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              Sources Referenced
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-2">
                              {msg.citations.map((cite, idx) => (
                                <div
                                  key={`${cite.title}-${cite.page_number ?? idx}-${idx}`}
                                  className="flex flex-wrap items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-[11px] ring-1 ring-slate-200"
                                >
                                  <span className="font-semibold text-slate-800">
                                    {cite.document_name ?? cite.title}
                                  </span>
                                  {cite.section_title && (
                                    <span className="text-slate-500">
                                      · {cite.section_title}
                                    </span>
                                  )}
                                  {cite.page_number && (
                                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-medium text-indigo-700">
                                      p.{cite.page_number}
                                    </span>
                                  )}
                                  <VerificationBadge status={cite.verification_status} />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {msg.content && (
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" /> Copy
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        {msg.suggested_prompts?.length > 0 && !streaming && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {msg.suggested_prompts.map((fp) => (
                              <button
                                key={fp}
                                type="button"
                                onClick={() => void handleSend(fp)}
                                className="rounded-full border border-indigo-200 bg-white px-3 py-1 text-xs text-indigo-700 hover:bg-indigo-50"
                              >
                                {fp}
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    )}
                  </div>
                </div>
              ))}

              {statusLabel && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                  {statusLabel}
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <form onSubmit={handleFormSubmit} className="border-t border-slate-200 bg-white p-4">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about attendance, dress code, library, hostel, bus, or BCA syllabus..."
              className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="submit"
              disabled={!input.trim() || streaming}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {streaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
