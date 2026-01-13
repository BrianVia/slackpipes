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
  Trash2,
  CreditCard,
  Send,
  Zap,
  CheckCircle,
  XCircle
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

interface Channel {
  id: string;
  name: string;
  is_private: boolean;
  is_member: boolean;
}

export function Dashboard() {
  const { setToken } = useAuth();
  const navigate = useNavigate();
  const [webhooks, setWebhooks] = useState<WebhookData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newWebhookName, setNewWebhookName] = useState('');
  const [creating, setCreating] = useState(false);

  // Quick test state
  const [channels, setChannels] = useState<Channel[]>([]);
  const [testChannel, setTestChannel] = useState('');
  const [customChannel, setCustomChannel] = useState('');
  const [testMessage, setTestMessage] = useState('Hello from SlackPipes! 🎉');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [showQuickTest, setShowQuickTest] = useState(true);

  // Code examples language
  type CodeLang = 'curl' | 'node' | 'python';
  const [codeLang, setCodeLang] = useState<CodeLang>('curl');

  useEffect(() => {
    loadWebhooks();
    loadChannels();
  }, []);

  async function loadChannels() {
    try {
      const response = await api.get<{ success: boolean; data: Channel[] }>('/api/channels');
      setChannels(response.data);
      // Default to general if available
      const general = response.data.find(c => c.name === 'general');
      if (general) setTestChannel(general.id);
      else if (response.data.length > 0) setTestChannel(response.data[0].id);
    } catch (err) {
      console.error('Failed to load channels:', err);
      // Non-critical - channels are optional, empty list is fine
    }
  }

  async function loadWebhooks() {
    setError(null);
    try {
      const response = await api.get<{ success: boolean; data: WebhookData[] }>('/api/webhooks');
      setWebhooks(response.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load webhooks';
      console.error('Failed to load webhooks:', err);
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function sendTestMessage() {
    const channel = testChannel === '__custom__' ? customChannel.trim() : testChannel;
    if (!channel || !testMessage.trim() || webhooks.length === 0) return;

    setSendingTest(true);
    setTestResult(null);

    const webhook = webhooks.find(w => w.is_active) || webhooks[0];

    try {
      const response = await fetch(webhook.webhook_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SlackPipes-Channel': channel,
        },
        body: JSON.stringify({
          text: testMessage,
        }),
      });

      if (response.ok) {
        setTestResult({ success: true, message: 'Message sent successfully!' });
      } else {
        const data = await response.json().catch(() => ({}));
        setTestResult({ success: false, message: data.error || `Failed with status ${response.status}` });
      }
    } catch (error) {
      setTestResult({ success: false, message: error instanceof Error ? error.message : 'Network error' });
    } finally {
      setSendingTest(false);
    }
  }

  async function copyToClipboard(url: string, id: string) {
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function toggleWebhook(webhook: WebhookData) {
    setActionError(null);
    try {
      await api.patch(`/api/webhooks/${webhook.id}`, {
        is_active: !webhook.is_active,
      });
      setWebhooks(webhooks.map(w =>
        w.id === webhook.id ? { ...w, is_active: w.is_active ? 0 : 1 } : w
      ));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to toggle webhook';
      console.error('Failed to toggle webhook:', err);
      setActionError(message);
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

    setActionError(null);
    try {
      await api.delete(`/api/webhooks/${id}`);
      setWebhooks(webhooks.filter(w => w.id !== id));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete webhook';
      console.error('Failed to delete webhook:', err);
      setActionError(message);
    }
  }

  function handleLogout() {
    setToken(null);
    navigate('/');
  }

  return (
    <div className="min-h-screen bg-[var(--color-cream)]">
      {/* Header */}
      <header className="border-b border-[var(--color-border)] bg-[var(--color-warm-white)]">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-[var(--color-orange)] rounded-lg flex items-center justify-center">
                <Webhook className="w-4 h-4 text-white" />
              </div>
              <span className="font-semibold text-[var(--color-charcoal)]">SlackPipes</span>
            </div>
            <div className="flex items-center gap-4">
              <Link
                to="/billing"
                className="flex items-center gap-2 text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition"
              >
                <CreditCard className="w-4 h-4" />
                <span className="text-sm">Billing</span>
              </Link>
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition"
              >
                <LogOut className="w-4 h-4" />
                <span className="text-sm">Logout</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 py-8">
        {/* Action Error Banner */}
        {actionError && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-3">
              <XCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
              <p className="text-red-800">{actionError}</p>
            </div>
            <button
              onClick={() => setActionError(null)}
              className="text-red-600 hover:text-red-800 transition text-sm font-medium"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-[var(--color-charcoal)]">Webhooks</h1>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-[var(--color-orange)] text-white rounded-lg font-medium hover:bg-orange-700 transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Webhook
          </button>
        </div>

        {/* Quick Test Section */}
        {!loading && webhooks.length > 0 && (
          <div className="mb-8">
            <button
              onClick={() => setShowQuickTest(!showQuickTest)}
              className="flex items-center gap-2 text-sm text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition mb-3"
            >
              <Zap className="w-4 h-4" />
              <span>Quick Test</span>
              <span className={`transform transition ${showQuickTest ? 'rotate-180' : ''}`}>▾</span>
            </button>

            {showQuickTest && (
              <div className="bg-gradient-to-br from-orange-50 to-amber-50 border border-orange-200 rounded-xl p-6">
                <div className="flex items-start gap-6">
                  <div className="flex-1 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-[var(--color-charcoal)] mb-2">
                        Channel
                      </label>
                      <select
                        value={testChannel}
                        onChange={e => setTestChannel(e.target.value)}
                        className="w-full px-4 py-2 bg-white border border-[var(--color-border)] rounded-lg text-[var(--color-charcoal)] focus:outline-none focus:border-[var(--color-orange)] focus:ring-2 focus:ring-[var(--color-orange)]/20"
                      >
                        {channels.length === 0 && (
                          <option value="">Loading channels...</option>
                        )}
                        {channels.map(channel => (
                          <option key={channel.id} value={channel.id}>
                            #{channel.name} {channel.is_private ? '🔒' : ''}
                          </option>
                        ))}
                        <option value="__custom__">Enter custom channel...</option>
                      </select>
                      {testChannel === '__custom__' && (
                        <input
                          type="text"
                          value={customChannel}
                          onChange={e => setCustomChannel(e.target.value)}
                          placeholder="channel-name or C0123ABC456"
                          className="w-full mt-2 px-4 py-2 bg-white border border-[var(--color-border)] rounded-lg text-[var(--color-charcoal)] placeholder-[var(--color-stone)] focus:outline-none focus:border-[var(--color-orange)] focus:ring-2 focus:ring-[var(--color-orange)]/20"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-[var(--color-charcoal)] mb-2">
                        Message
                      </label>
                      <input
                        type="text"
                        value={testMessage}
                        onChange={e => setTestMessage(e.target.value)}
                        placeholder="Hello from SlackPipes!"
                        className="w-full px-4 py-2 bg-white border border-[var(--color-border)] rounded-lg text-[var(--color-charcoal)] placeholder-[var(--color-stone)] focus:outline-none focus:border-[var(--color-orange)] focus:ring-2 focus:ring-[var(--color-orange)]/20"
                      />
                    </div>

                    <div className="flex items-center gap-4">
                      <button
                        onClick={sendTestMessage}
                        disabled={sendingTest || !testMessage.trim() || (!testChannel || (testChannel === '__custom__' && !customChannel.trim()))}
                        className="flex items-center gap-2 px-4 py-2 bg-[var(--color-orange)] text-white rounded-lg font-medium hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {sendingTest ? (
                          <>
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            Sending...
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4" />
                            Send Test
                          </>
                        )}
                      </button>

                      {testResult && (
                        <div className={`flex items-center gap-2 text-sm ${
                          testResult.success ? 'text-emerald-600' : 'text-red-600'
                        }`}>
                          {testResult.success ? (
                            <CheckCircle className="w-4 h-4" />
                          ) : (
                            <XCircle className="w-4 h-4" />
                          )}
                          {testResult.message}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="hidden lg:block flex-1 border-l border-orange-200 pl-6">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-sm font-medium text-[var(--color-charcoal)]">Code Examples</p>
                      <div className="flex gap-1 bg-white/60 p-0.5 rounded-lg">
                        {(['curl', 'node', 'python'] as const).map(lang => (
                          <button
                            key={lang}
                            onClick={() => setCodeLang(lang)}
                            className={`px-2 py-0.5 text-xs rounded transition ${
                              codeLang === lang
                                ? 'bg-white text-[var(--color-charcoal)] shadow-sm'
                                : 'text-[var(--color-stone)] hover:text-[var(--color-charcoal)]'
                            }`}
                          >
                            {lang === 'node' ? 'Node.js' : lang === 'python' ? 'Python' : 'curl'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {webhooks.length > 0 && (
                      <div className="text-xs space-y-2">
                        {codeLang === 'curl' && (
                          <code className="text-[var(--color-charcoal)] bg-white/80 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`curl -X POST \\
  ${webhooks[0].webhook_url}/general \\
  -H "Content-Type: application/json" \\
  -d '{"text":"Hello!"}'`}
                          </code>
                        )}
                        {codeLang === 'node' && (
                          <code className="text-[var(--color-charcoal)] bg-white/80 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`await fetch("${webhooks[0].webhook_url}/general", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ text: "Hello!" })
});`}
                          </code>
                        )}
                        {codeLang === 'python' && (
                          <code className="text-[var(--color-charcoal)] bg-white/80 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`import requests

requests.post(
    "${webhooks[0].webhook_url}/general",
    json={"text": "Hello!"}
)`}
                          </code>
                        )}
                        <p className="text-[var(--color-stone)] text-xs mt-2">
                          Use channel names or IDs in path, header, or body.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-[var(--color-orange)] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : error ? (
          <div className="text-center py-20">
            <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <XCircle className="w-8 h-8 text-red-600" />
            </div>
            <h2 className="text-xl font-semibold text-[var(--color-charcoal)] mb-2">Failed to load webhooks</h2>
            <p className="text-[var(--color-stone)] mb-6">{error}</p>
            <button
              onClick={loadWebhooks}
              className="px-6 py-3 bg-[var(--color-orange)] text-white rounded-lg font-medium hover:bg-orange-700 transition shadow-sm"
            >
              Try Again
            </button>
          </div>
        ) : webhooks.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-16 h-16 bg-[var(--color-orange-light)] rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Webhook className="w-8 h-8 text-[var(--color-orange)]" />
            </div>
            <h2 className="text-xl font-semibold text-[var(--color-charcoal)] mb-2">No webhooks yet</h2>
            <p className="text-[var(--color-stone)] mb-6">Create your first webhook to start routing messages to Slack.</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-6 py-3 bg-[var(--color-orange)] text-white rounded-lg font-medium hover:bg-orange-700 transition shadow-sm"
            >
              Create Webhook
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {webhooks.map(webhook => (
              <div
                key={webhook.id}
                className="bg-[var(--color-warm-white)] border border-[var(--color-border)] rounded-xl p-6 shadow-sm hover:shadow-md transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2">
                      <Link
                        to={`/webhooks/${webhook.id}`}
                        className="text-lg font-semibold text-[var(--color-charcoal)] hover:text-[var(--color-orange)] transition"
                      >
                        {webhook.name}
                      </Link>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        webhook.is_active
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-stone-100 text-stone-500'
                      }`}>
                        {webhook.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mb-3">
                      <code className="text-sm text-[var(--color-stone)] bg-stone-100 px-3 py-1.5 rounded-lg font-mono truncate">
                        {webhook.webhook_url}
                      </code>
                      <button
                        onClick={() => copyToClipboard(webhook.webhook_url, webhook.id)}
                        className="p-1.5 text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition"
                        title="Copy URL"
                      >
                        {copiedId === webhook.id ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    {webhook.default_channel && (
                      <p className="text-sm text-[var(--color-stone)]">
                        Default channel: <code className="text-[var(--color-charcoal)] bg-stone-100 px-1.5 py-0.5 rounded">{webhook.default_channel}</code>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleWebhook(webhook)}
                      className="p-2 text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition"
                      title={webhook.is_active ? 'Disable' : 'Enable'}
                    >
                      {webhook.is_active ? (
                        <ToggleRight className="w-6 h-6 text-emerald-600" />
                      ) : (
                        <ToggleLeft className="w-6 h-6" />
                      )}
                    </button>
                    <Link
                      to={`/webhooks/${webhook.id}`}
                      className="p-2 text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition"
                      title="View details"
                    >
                      <ExternalLink className="w-5 h-5" />
                    </Link>
                    <button
                      onClick={() => deleteWebhook(webhook.id)}
                      className="p-2 text-[var(--color-stone)] hover:text-red-600 transition"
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
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-[var(--color-warm-white)] rounded-2xl p-6 w-full max-w-md border border-[var(--color-border)] shadow-xl">
            <h2 className="text-xl font-semibold text-[var(--color-charcoal)] mb-4">Create Webhook</h2>
            <div className="mb-6">
              <label className="block text-sm font-medium text-[var(--color-charcoal)] mb-2">
                Webhook Name
              </label>
              <input
                type="text"
                value={newWebhookName}
                onChange={e => setNewWebhookName(e.target.value)}
                placeholder="Production Alerts"
                className="w-full px-4 py-2 bg-[var(--color-cream)] border border-[var(--color-border)] rounded-lg text-[var(--color-charcoal)] placeholder-[var(--color-stone)] focus:outline-none focus:border-[var(--color-orange)] focus:ring-2 focus:ring-[var(--color-orange)]/20"
                autoFocus
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowCreateModal(false)}
                className="flex-1 px-4 py-2 border border-[var(--color-border)] text-[var(--color-charcoal)] rounded-lg font-medium hover:bg-stone-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={createWebhook}
                disabled={!newWebhookName.trim() || creating}
                className="flex-1 px-4 py-2 bg-[var(--color-orange)] text-white rounded-lg font-medium hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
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
