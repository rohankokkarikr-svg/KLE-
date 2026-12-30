import { MessageSquareText, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/apiClient';
import type { ChatConversation } from '../../types';

export function ChatHistoryPage() {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void apiRequest<{ conversations: ChatConversation[] }>('/chat/conversations')
      .then((data) => setConversations(data.conversations))
      .catch(() => setConversations([]))
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = async (id: string) => {
    await apiRequest(`/chat/conversations/${id}`, { method: 'DELETE' });
    setConversations((prev) => prev.filter((c) => c.id !== id));
  };

  const filtered = conversations.filter((c) =>
    c.title.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Chat History</h1>
          <p className="text-sm text-slate-600">
            Private to your account via Supabase Row Level Security.
          </p>
        </div>
        <Link
          to="/student/chat"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <MessageSquareText className="h-4 w-4" />
          New Chat
        </Link>
      </div>

      <div className="relative">
        <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search conversations..."
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-500"
        />
      </div>

      <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Loading chat history...</p>
        ) : filtered.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No matching conversations found.</p>
        ) : (
          filtered.map((conv) => (
            <div key={conv.id} className="flex items-center justify-between px-5 py-4">
              <Link to={`/student/chat/${conv.id}`} className="min-w-0 flex-1">
                <p className="truncate font-semibold text-slate-900 hover:text-indigo-600">
                  {conv.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Last active {new Date(conv.last_message_at).toLocaleString()}
                </p>
              </Link>
              <button
                type="button"
                onClick={() => void handleDelete(conv.id)}
                className="ml-4 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                title="Delete conversation"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
