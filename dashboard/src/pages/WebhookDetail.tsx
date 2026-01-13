import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../App';
import {
  ArrowLeft,
  Copy,
  Check,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Send
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

interface WebhookData {
  id: string;
  name: string;
  slug: string | null;
  default_channel: string | null;
  is_active: number;
  webhook_url: string;
  created_at: string;
}

interface RequestLog {
  id: string;
  timestamp: string;
  method: string;
  channel: string | null;
  status: 'pending' | 'queued' | 'delivered' | 'failed' | 'rate_limited';
  duration_ms: number | null;
  error: string | null;
}

interface Channel {
  id: string;
  name: string;
  is_private: boolean;
  is_member: boolean;
}

export function WebhookDetail() {
  const { id } = useParams<{ id: string }>();
  const [webhook, setWebhook] = useState<WebhookData | null>(null);
  const [logs, setLogs] = useState<RequestLog[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [selectedLog, setSelectedLog] = useState<RequestLog | null>(null);

  // Editable fields
  const [name, setName] = useState('');
  const [defaultChannel, setDefaultChannel] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Quick test
  const [testChannel, setTestChannel] = useState('');
  const [testMessage, setTestMessage] = useState('Hello from SlackPipes!');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Code examples language
  type CodeLang = 'curl' | 'node' | 'python';
  const [codeLang, setCodeLang] = useState<CodeLang>('curl');

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    try {
      // Use Promise.allSettled to identify which specific request failed
      const [webhookResult, logsResult, channelsResult] = await Promise.allSettled([
        api.get<{ data: WebhookData }>(`/api/webhooks/${id}`),
        api.get<{ data: RequestLog[] }>(`/api/webhooks/${id}/logs`),
        api.get<{ data: Channel[] }>('/api/channels'),
      ]);

      // Webhook is required - if it fails, we can't continue
      if (webhookResult.status === 'rejected') {
        console.error('Failed to load webhook details:', webhookResult.reason);
        return;
      }
      setWebhook(webhookResult.value.data);
      setName(webhookResult.value.data.name);
      setDefaultChannel(webhookResult.value.data.default_channel || '');

      // Logs - show error but continue
      if (logsResult.status === 'fulfilled') {
        setLogs(logsResult.value.data);
      } else {
        console.error('Failed to load logs:', logsResult.reason);
        setLogs([]);
      }

      // Channels - optional, just log error
      if (channelsResult.status === 'fulfilled') {
        setChannels(channelsResult.value.data);
      } else {
        console.error('Failed to load channels:', channelsResult.reason);
        setChannels([]);
      }
    } catch (error) {
      console.error('Unexpected error loading webhook:', error);
    } finally {
      setLoading(false);
    }
  }

  async function copyUrl() {
    if (!webhook) return;
    await navigator.clipboard.writeText(webhook.webhook_url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  }

  async function saveChanges() {
    if (!webhook) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.patch(`/api/webhooks/${id}`, {
        name,
        default_channel: defaultChannel || null,
      });
      setWebhook({ ...webhook, name, default_channel: defaultChannel || null });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save changes';
      console.error('Failed to save:', err);
      setSaveError(message);
    } finally {
      setSaving(false);
    }
  }

  async function sendTestMessage() {
    if (!webhook || !testMessage.trim()) return;

    // Need either a test channel or a default channel
    const channel = testChannel.trim() || defaultChannel;
    if (!channel) {
      setTestResult({ success: false, message: 'Enter a channel or set a default channel' });
      return;
    }

    setSendingTest(true);
    setTestResult(null);

    try {
      const response = await fetch(webhook.webhook_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SlackPipes-Channel': channel,
        },
        body: JSON.stringify({ text: testMessage }),
      });

      if (response.ok) {
        setTestResult({ success: true, message: 'Message sent!' });
        // Refresh logs after a short delay
        setTimeout(loadData, 1000);
      } else {
        const data = await response.json().catch(() => ({}));
        setTestResult({ success: false, message: data.error || `Failed (${response.status})` });
      }
    } catch (error) {
      setTestResult({ success: false, message: error instanceof Error ? error.message : 'Network error' });
    } finally {
      setSendingTest(false);
    }
  }

  function getStatusIcon(status: string) {
    switch (status) {
      case 'delivered':
        return <CheckCircle className="w-4 h-4 text-emerald-600" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-red-600" />;
      case 'rate_limited':
        return <AlertCircle className="w-4 h-4 text-amber-600" />;
      default:
        return <Clock className="w-4 h-4 text-[var(--color-stone)]" />;
    }
  }

  function getStatusColor(status: string) {
    switch (status) {
      case 'delivered':
        return 'text-emerald-700';
      case 'failed':
        return 'text-red-700';
      case 'rate_limited':
        return 'text-amber-700';
      default:
        return 'text-[var(--color-stone)]';
    }
  }

  function getStatusBg(status: string) {
    switch (status) {
      case 'delivered':
        return 'bg-emerald-50';
      case 'failed':
        return 'bg-red-50';
      case 'rate_limited':
        return 'bg-amber-50';
      default:
        return 'bg-stone-50';
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--color-cream)] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[var(--color-orange)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!webhook) {
    return (
      <div className="min-h-screen bg-[var(--color-cream)] flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-xl font-semibold text-[var(--color-charcoal)] mb-2">Webhook not found</h1>
          <Link to="/dashboard" className="text-[var(--color-orange)] hover:underline">
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-cream)]">
      <header className="border-b border-[var(--color-border)] bg-[var(--color-warm-white)]">
        <div className="container mx-auto px-6 py-4">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to webhooks
          </Link>
        </div>
      </header>

      <main className="container mx-auto px-6 py-8">
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Settings Panel */}
          <div className="lg:col-span-1">
            <div className="bg-[var(--color-warm-white)] border border-[var(--color-border)] rounded-xl p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-[var(--color-charcoal)] mb-6">Settings</h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-charcoal)] mb-2">
                    Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full px-4 py-2 bg-[var(--color-cream)] border border-[var(--color-border)] rounded-lg text-[var(--color-charcoal)] focus:outline-none focus:border-[var(--color-orange)] focus:ring-2 focus:ring-[var(--color-orange)]/20"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[var(--color-charcoal)] mb-2">
                    Default Channel
                  </label>
                  <select
                    value={defaultChannel}
                    onChange={e => setDefaultChannel(e.target.value)}
                    className="w-full px-4 py-2 bg-[var(--color-cream)] border border-[var(--color-border)] rounded-lg text-[var(--color-charcoal)] focus:outline-none focus:border-[var(--color-orange)] focus:ring-2 focus:ring-[var(--color-orange)]/20"
                  >
                    <option value="">No default</option>
                    {channels.map(channel => (
                      <option key={channel.id} value={channel.id}>
                        #{channel.name} {channel.is_private && '🔒'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[var(--color-charcoal)] mb-2">
                    Webhook URL
                  </label>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-sm text-[var(--color-stone)] bg-stone-100 px-3 py-2 rounded-lg font-mono truncate">
                      {webhook.webhook_url}
                    </code>
                    <button
                      onClick={copyUrl}
                      className="p-2 text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition"
                    >
                      {copiedUrl ? (
                        <Check className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  onClick={saveChanges}
                  disabled={saving}
                  className="w-full px-4 py-2 bg-[var(--color-orange)] text-white rounded-lg font-medium hover:bg-orange-700 transition disabled:opacity-50 shadow-sm"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
                {saveError && (
                  <p className="mt-2 text-sm text-red-600 flex items-center gap-1">
                    <XCircle className="w-4 h-4" />
                    {saveError}
                  </p>
                )}
              </div>

              {/* Quick Test */}
              <div className="mt-8 pt-6 border-t border-[var(--color-border)]">
                <h3 className="text-sm font-medium text-[var(--color-charcoal)] mb-3">Quick Test</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-[var(--color-stone)] mb-1">
                      Channel {defaultChannel && <span className="text-[var(--color-stone)]">(leave empty for default)</span>}
                    </label>
                    <input
                      type="text"
                      value={testChannel}
                      onChange={e => setTestChannel(e.target.value)}
                      placeholder={defaultChannel || "general or C0123ABC"}
                      className="w-full px-3 py-2 text-sm bg-[var(--color-cream)] border border-[var(--color-border)] rounded-lg text-[var(--color-charcoal)] placeholder-[var(--color-stone)] focus:outline-none focus:border-[var(--color-orange)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--color-stone)] mb-1">Message</label>
                    <input
                      type="text"
                      value={testMessage}
                      onChange={e => setTestMessage(e.target.value)}
                      placeholder="Hello from SlackPipes!"
                      className="w-full px-3 py-2 text-sm bg-[var(--color-cream)] border border-[var(--color-border)] rounded-lg text-[var(--color-charcoal)] placeholder-[var(--color-stone)] focus:outline-none focus:border-[var(--color-orange)]"
                    />
                  </div>
                  <button
                    onClick={sendTestMessage}
                    disabled={sendingTest || !testMessage.trim()}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-[var(--color-orange)] text-white text-sm rounded-lg font-medium hover:bg-orange-700 transition disabled:opacity-50"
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
                    <div className={`flex items-center gap-2 text-sm ${testResult.success ? 'text-emerald-600' : 'text-red-600'}`}>
                      {testResult.success ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                      {testResult.message}
                    </div>
                  )}
                </div>
              </div>

              {/* Usage Examples */}
              <div className="mt-6 pt-6 border-t border-[var(--color-border)]">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-medium text-[var(--color-charcoal)]">Code Examples</h3>
                  <div className="flex gap-1 bg-stone-100 p-0.5 rounded-lg">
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
                <div className="space-y-4 text-xs">
                  {codeLang === 'curl' && (
                    <>
                      <div>
                        <p className="text-[var(--color-stone)] mb-1 font-medium">Channel in URL path:</p>
                        <code className="text-[var(--color-charcoal)] bg-stone-100 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`curl -X POST \\
  ${webhook.webhook_url}/general \\
  -H "Content-Type: application/json" \\
  -d '{"text":"Hello!"}'`}
                        </code>
                      </div>
                      <div>
                        <p className="text-[var(--color-stone)] mb-1 font-medium">Channel in header:</p>
                        <code className="text-[var(--color-charcoal)] bg-stone-100 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`curl -X POST \\
  ${webhook.webhook_url} \\
  -H "Content-Type: application/json" \\
  -H "X-SlackPipes-Channel: general" \\
  -d '{"text":"Hello!"}'`}
                        </code>
                      </div>
                      <div>
                        <p className="text-[var(--color-stone)] mb-1 font-medium">Channel in body:</p>
                        <code className="text-[var(--color-charcoal)] bg-stone-100 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`curl -X POST \\
  ${webhook.webhook_url} \\
  -H "Content-Type: application/json" \\
  -d '{"text":"Hello!", "channel":"general"}'`}
                        </code>
                      </div>
                    </>
                  )}
                  {codeLang === 'node' && (
                    <>
                      <div>
                        <p className="text-[var(--color-stone)] mb-1 font-medium">Channel in URL path:</p>
                        <code className="text-[var(--color-charcoal)] bg-stone-100 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`await fetch("${webhook.webhook_url}/general", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ text: "Hello!" })
});`}
                        </code>
                      </div>
                      <div>
                        <p className="text-[var(--color-stone)] mb-1 font-medium">Channel in header:</p>
                        <code className="text-[var(--color-charcoal)] bg-stone-100 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`await fetch("${webhook.webhook_url}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-SlackPipes-Channel": "general"
  },
  body: JSON.stringify({ text: "Hello!" })
});`}
                        </code>
                      </div>
                      <div>
                        <p className="text-[var(--color-stone)] mb-1 font-medium">Channel in body:</p>
                        <code className="text-[var(--color-charcoal)] bg-stone-100 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`await fetch("${webhook.webhook_url}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    text: "Hello!",
    channel: "general"
  })
});`}
                        </code>
                      </div>
                    </>
                  )}
                  {codeLang === 'python' && (
                    <>
                      <div>
                        <p className="text-[var(--color-stone)] mb-1 font-medium">Channel in URL path:</p>
                        <code className="text-[var(--color-charcoal)] bg-stone-100 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`import requests

requests.post(
    "${webhook.webhook_url}/general",
    json={"text": "Hello!"}
)`}
                        </code>
                      </div>
                      <div>
                        <p className="text-[var(--color-stone)] mb-1 font-medium">Channel in header:</p>
                        <code className="text-[var(--color-charcoal)] bg-stone-100 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`import requests

requests.post(
    "${webhook.webhook_url}",
    headers={"X-SlackPipes-Channel": "general"},
    json={"text": "Hello!"}
)`}
                        </code>
                      </div>
                      <div>
                        <p className="text-[var(--color-stone)] mb-1 font-medium">Channel in body:</p>
                        <code className="text-[var(--color-charcoal)] bg-stone-100 px-2 py-1.5 rounded block overflow-x-auto font-mono whitespace-pre">
{`import requests

requests.post(
    "${webhook.webhook_url}",
    json={"text": "Hello!", "channel": "general"}
)`}
                        </code>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Request Logs */}
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[var(--color-charcoal)]">Request Logs</h2>
              <button
                onClick={loadData}
                className="p-2 text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition"
                title="Refresh"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {logs.length === 0 ? (
              <div className="bg-[var(--color-warm-white)] border border-[var(--color-border)] rounded-xl p-12 text-center shadow-sm">
                <p className="text-[var(--color-stone)]">No requests yet. Send your first webhook!</p>
              </div>
            ) : (
              <div className="space-y-2">
                {logs.map(log => (
                  <div
                    key={log.id}
                    className={`${getStatusBg(log.status)} border border-[var(--color-border)] rounded-lg p-4 hover:shadow-sm transition cursor-pointer`}
                    onClick={() => setSelectedLog(log)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {getStatusIcon(log.status)}
                        <span className={`text-sm font-medium ${getStatusColor(log.status)}`}>
                          {log.status}
                        </span>
                        {log.channel && (
                          <span className="text-sm text-[var(--color-stone)]">
                            → {log.channel}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4">
                        {log.duration_ms && (
                          <span className="text-xs text-[var(--color-stone)]">
                            {log.duration_ms}ms
                          </span>
                        )}
                        <span className="text-xs text-[var(--color-stone)]">
                          {formatDistanceToNow(new Date(log.timestamp), { addSuffix: true })}
                        </span>
                      </div>
                    </div>
                    {log.error && (
                      <p className="mt-2 text-sm text-red-700">{log.error}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Log Detail Modal */}
      {selectedLog && (
        <div
          className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="bg-[var(--color-warm-white)] rounded-2xl p-6 w-full max-w-2xl border border-[var(--color-border)] max-h-[80vh] overflow-auto shadow-xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[var(--color-charcoal)]">Request Details</h2>
              <button
                onClick={() => setSelectedLog(null)}
                className="text-[var(--color-stone)] hover:text-[var(--color-charcoal)]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-[var(--color-stone)]">Status:</span>
                  <span className={`ml-2 font-medium ${getStatusColor(selectedLog.status)}`}>
                    {selectedLog.status}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--color-stone)]">Channel:</span>
                  <span className="ml-2 text-[var(--color-charcoal)]">{selectedLog.channel || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[var(--color-stone)]">Duration:</span>
                  <span className="ml-2 text-[var(--color-charcoal)]">{selectedLog.duration_ms || 0}ms</span>
                </div>
                <div>
                  <span className="text-[var(--color-stone)]">Time:</span>
                  <span className="ml-2 text-[var(--color-charcoal)]">
                    {new Date(selectedLog.timestamp).toLocaleString()}
                  </span>
                </div>
              </div>

              {selectedLog.error && (
                <div>
                  <h3 className="text-sm font-medium text-[var(--color-charcoal)] mb-2">Error</h3>
                  <pre className="text-sm text-red-700 bg-red-50 p-4 rounded-lg overflow-x-auto border border-red-100">
                    {selectedLog.error}
                  </pre>
                </div>
              )}

              <p className="text-xs text-[var(--color-stone)] italic">
                Message content is not stored for privacy.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
