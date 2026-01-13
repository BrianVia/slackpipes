import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, useAuth } from '../App';
import { 
  Webhook, 
  Plus, 
  Copy, 
  Check, 
  ExternalLink, 
  ToggleLeft, 
  ToggleRight,
  LogOut,
  Trash2
} from 'lucide-react';

interface WebhookData {
  id: string;
  name: string;
  slug: string | null;
  default_channel: string | null;
  is_active: number;
  webhook_url: string;
  created_at: string;
}

export function Dashboard() {
  const { setToken } = useAuth();
  const navigate = useNavigate();
  const [webhooks, setWebhooks] = useState<WebhookData[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newWebhookName, setNewWebhookName] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    loadWebhooks();
  }, []);

  async function loadWebhooks() {
    try {
      const response = await api.get<{ success: boolean; data: WebhookData[] }>('/api/webhooks');
      setWebhooks(response.data);
    } catch (error) {
      console.error('Failed to load webhooks:', error);
    } finally {
      setLoading(false);
    }
  }

  async function copyToClipboard(url: string, id: string) {
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function toggleWebhook(webhook: WebhookData) {
    try {
      await api.patch(`/api/webhooks/${webhook.id}`, {
        is_active: !webhook.is_active,
      });
      setWebhooks(webhooks.map(w => 
        w.id === webhook.id ? { ...w, is_active: w.is_active ? 0 : 1 } : w
      ));
    } catch (error) {
      console.error('Failed to toggle webhook:', error);
    }
  }

  async function createWebhook() {
    if (!newWebhookName.trim()) return;
    
    setCreating(true);
    try {
      const response = await api.post<{ success: boolean; data: WebhookData }>('/api/webhooks', {
        name: newWebhookName,
      });
      setWebhooks([response.data, ...webhooks]);
      setShowCreateModal(false);
      setNewWebhookName('');
    } catch (error) {
      console.error('Failed to create webhook:', error);
      alert(error instanceof Error ? error.message : 'Failed to create webhook');
    } finally {
      setCreating(false);
    }
  }

  async function deleteWebhook(id: string) {
    if (!confirm('Are you sure you want to delete this webhook? This cannot be undone.')) {
      return;
    }
    
    try {
      await api.delete(`/api/webhooks/${id}`);
      setWebhooks(webhooks.filter(w => w.id !== id));
    } catch (error) {
      console.error('Failed to delete webhook:', error);
    }
  }

  function handleLogout() {
    setToken(null);
    navigate('/');
  }

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <header className="border-b border-slate-800">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-purple-500 rounded-lg flex items-center justify-center">
                <Webhook className="w-4 h-4 text-white" />
              </div>
              <span className="font-semibold text-white">SlackPipes</span>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 text-slate-400 hover:text-white transition"
            >
              <LogOut className="w-4 h-4" />
              <span className="text-sm">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-white">Webhooks</h1>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-purple-500 text-white rounded-lg font-medium hover:bg-purple-600 transition"
          >
            <Plus className="w-4 h-4" />
            New Webhook
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : webhooks.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Webhook className="w-8 h-8 text-slate-600" />
            </div>
            <h2 className="text-xl font-semibold text-white mb-2">No webhooks yet</h2>
            <p className="text-slate-400 mb-6">Create your first webhook to start routing messages to Slack.</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-6 py-3 bg-purple-500 text-white rounded-lg font-medium hover:bg-purple-600 transition"
            >
              Create Webhook
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {webhooks.map(webhook => (
              <div
                key={webhook.id}
                className="bg-slate-800/50 border border-slate-700 rounded-xl p-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2">
                      <Link
                        to={`/webhooks/${webhook.id}`}
                        className="text-lg font-semibold text-white hover:text-purple-400 transition"
                      >
                        {webhook.name}
                      </Link>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        webhook.is_active 
                          ? 'bg-green-500/20 text-green-400'
                          : 'bg-slate-600/50 text-slate-400'
                      }`}>
                        {webhook.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                    
                    <div className="flex items-center gap-2 mb-3">
                      <code className="text-sm text-slate-400 bg-slate-900 px-3 py-1.5 rounded-lg font-mono truncate">
                        {webhook.webhook_url}
                      </code>
                      <button
                        onClick={() => copyToClipboard(webhook.webhook_url, webhook.id)}
                        className="p-1.5 text-slate-400 hover:text-white transition"
                        title="Copy URL"
                      >
                        {copiedId === webhook.id ? (
                          <Check className="w-4 h-4 text-green-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    {webhook.default_channel && (
                      <p className="text-sm text-slate-500">
                        Default channel: <code className="text-slate-400">{webhook.default_channel}</code>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleWebhook(webhook)}
                      className="p-2 text-slate-400 hover:text-white transition"
                      title={webhook.is_active ? 'Disable' : 'Enable'}
                    >
                      {webhook.is_active ? (
                        <ToggleRight className="w-6 h-6 text-green-400" />
                      ) : (
                        <ToggleLeft className="w-6 h-6" />
                      )}
                    </button>
                    <Link
                      to={`/webhooks/${webhook.id}`}
                      className="p-2 text-slate-400 hover:text-white transition"
                      title="View details"
                    >
                      <ExternalLink className="w-5 h-5" />
                    </Link>
                    <button
                      onClick={() => deleteWebhook(webhook.id)}
                      className="p-2 text-slate-400 hover:text-red-400 transition"
                      title="Delete"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-800 rounded-2xl p-6 w-full max-w-md border border-slate-700">
            <h2 className="text-xl font-semibold text-white mb-4">Create Webhook</h2>
            <div className="mb-6">
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Webhook Name
              </label>
              <input
                type="text"
                value={newWebhookName}
                onChange={e => setNewWebhookName(e.target.value)}
                placeholder="Production Alerts"
                className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                autoFocus
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowCreateModal(false)}
                className="flex-1 px-4 py-2 border border-slate-600 text-white rounded-lg font-medium hover:bg-slate-700 transition"
              >
                Cancel
              </button>
              <button
                onClick={createWebhook}
                disabled={!newWebhookName.trim() || creating}
                className="flex-1 px-4 py-2 bg-purple-500 text-white rounded-lg font-medium hover:bg-purple-600 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {creating ? 'Creating...' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
