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
  AlertCircle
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
  payload: string | null;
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
  const [replaying, setReplaying] = useState<string | null>(null);

  // Editable fields
  const [name, setName] = useState('');
  const [defaultChannel, setDefaultChannel] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    try {
      const [webhookRes, logsRes, channelsRes] = await Promise.all([
        api.get<{ data: WebhookData }>(`/api/webhooks/${id}`),
        api.get<{ data: RequestLog[] }>(`/api/webhooks/${id}/logs`),
        api.get<{ data: Channel[] }>('/api/channels').catch(() => ({ data: [] })),
      ]);
      
      setWebhook(webhookRes.data);
      setName(webhookRes.data.name);
      setDefaultChannel(webhookRes.data.default_channel || '');
      setLogs(logsRes.data);
      setChannels(channelsRes.data);
    } catch (error) {
      console.error('Failed to load webhook:', error);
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
    try {
      await api.patch(`/api/webhooks/${id}`, {
        name,
        default_channel: defaultChannel || null,
      });
      setWebhook({ ...webhook, name, default_channel: defaultChannel || null });
    } catch (error) {
      console.error('Failed to save:', error);
    } finally {
      setSaving(false);
    }
  }

  async function replayLog(logId: string) {
    setReplaying(logId);
    try {
      await api.post(`/api/webhooks/${id}/logs/${logId}/replay`);
      // Refresh logs
      const logsRes = await api.get<{ data: RequestLog[] }>(`/api/webhooks/${id}/logs`);
      setLogs(logsRes.data);
    } catch (error) {
      console.error('Failed to replay:', error);
      alert(error instanceof Error ? error.message : 'Failed to replay');
    } finally {
      setReplaying(null);
    }
  }

  function getStatusIcon(status: string) {
    switch (status) {
      case 'delivered':
        return <CheckCircle className="w-4 h-4 text-green-400" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-red-400" />;
      case 'rate_limited':
        return <AlertCircle className="w-4 h-4 text-yellow-400" />;
      default:
        return <Clock className="w-4 h-4 text-slate-400" />;
    }
  }

  function getStatusColor(status: string) {
    switch (status) {
      case 'delivered':
        return 'text-green-400';
      case 'failed':
        return 'text-red-400';
      case 'rate_limited':
        return 'text-yellow-400';
      default:
        return 'text-slate-400';
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!webhook) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-xl font-semibold text-white mb-2">Webhook not found</h1>
          <Link to="/dashboard" className="text-purple-400 hover:underline">
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900">
      <header className="border-b border-slate-800">
        <div className="container mx-auto px-6 py-4">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 text-slate-400 hover:text-white transition"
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
            <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
              <h2 className="text-lg font-semibold text-white mb-6">Settings</h2>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Default Channel
                  </label>
                  <select
                    value={defaultChannel}
                    onChange={e => setDefaultChannel(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-purple-500"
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
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Webhook URL
                  </label>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-sm text-slate-400 bg-slate-900 px-3 py-2 rounded-lg font-mono truncate">
                      {webhook.webhook_url}
                    </code>
                    <button
                      onClick={copyUrl}
                      className="p-2 text-slate-400 hover:text-white transition"
                    >
                      {copiedUrl ? (
                        <Check className="w-4 h-4 text-green-400" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  onClick={saveChanges}
                  disabled={saving}
                  className="w-full px-4 py-2 bg-purple-500 text-white rounded-lg font-medium hover:bg-purple-600 transition disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>

              {/* Usage Examples */}
              <div className="mt-8 pt-6 border-t border-slate-700">
                <h3 className="text-sm font-medium text-slate-300 mb-3">Quick Examples</h3>
                <div className="space-y-3">
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Simple message:</p>
                    <code className="text-xs text-slate-400 bg-slate-900 px-2 py-1 rounded block overflow-x-auto">
                      curl -X POST {webhook.webhook_url} -d '{`{"text":"Hello!"}`}'
                    </code>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1">With channel:</p>
                    <code className="text-xs text-slate-400 bg-slate-900 px-2 py-1 rounded block overflow-x-auto">
                      curl -X POST {webhook.webhook_url}/C0123 -d '{`{"text":"Hi"}`}'
                    </code>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Request Logs */}
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">Request Logs</h2>
              <button
                onClick={loadData}
                className="p-2 text-slate-400 hover:text-white transition"
                title="Refresh"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {logs.length === 0 ? (
              <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-12 text-center">
                <p className="text-slate-400">No requests yet. Send your first webhook!</p>
              </div>
            ) : (
              <div className="space-y-2">
                {logs.map(log => (
                  <div
                    key={log.id}
                    className="bg-slate-800/50 border border-slate-700 rounded-lg p-4 hover:border-slate-600 transition cursor-pointer"
                    onClick={() => setSelectedLog(log)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {getStatusIcon(log.status)}
                        <span className={`text-sm font-medium ${getStatusColor(log.status)}`}>
                          {log.status}
                        </span>
                        {log.channel && (
                          <span className="text-sm text-slate-500">
                            → {log.channel}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4">
                        {log.duration_ms && (
                          <span className="text-xs text-slate-500">
                            {log.duration_ms}ms
                          </span>
                        )}
                        <span className="text-xs text-slate-500">
                          {formatDistanceToNow(new Date(log.timestamp), { addSuffix: true })}
                        </span>
                        {(log.status === 'failed' || log.status === 'rate_limited') && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              replayLog(log.id);
                            }}
                            disabled={replaying === log.id}
                            className="px-2 py-1 text-xs bg-slate-700 text-slate-300 rounded hover:bg-slate-600 transition disabled:opacity-50"
                          >
                            {replaying === log.id ? 'Replaying...' : 'Replay'}
                          </button>
                        )}
                      </div>
                    </div>
                    {log.error && (
                      <p className="mt-2 text-sm text-red-400">{log.error}</p>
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
          className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
          onClick={() => setSelectedLog(null)}
        >
          <div 
            className="bg-slate-800 rounded-2xl p-6 w-full max-w-2xl border border-slate-700 max-h-[80vh] overflow-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">Request Details</h2>
              <button
                onClick={() => setSelectedLog(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-slate-500">Status:</span>
                  <span className={`ml-2 ${getStatusColor(selectedLog.status)}`}>
                    {selectedLog.status}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Channel:</span>
                  <span className="ml-2 text-white">{selectedLog.channel || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Duration:</span>
                  <span className="ml-2 text-white">{selectedLog.duration_ms || 0}ms</span>
                </div>
                <div>
                  <span className="text-slate-500">Time:</span>
                  <span className="ml-2 text-white">
                    {new Date(selectedLog.timestamp).toLocaleString()}
                  </span>
                </div>
              </div>

              {selectedLog.error && (
                <div>
                  <h3 className="text-sm font-medium text-slate-300 mb-2">Error</h3>
                  <pre className="text-sm text-red-400 bg-slate-900 p-4 rounded-lg overflow-x-auto">
                    {selectedLog.error}
                  </pre>
                </div>
              )}

              {selectedLog.payload && (
                <div>
                  <h3 className="text-sm font-medium text-slate-300 mb-2">Payload</h3>
                  <pre className="text-sm text-slate-300 bg-slate-900 p-4 rounded-lg overflow-x-auto">
                    {JSON.stringify(JSON.parse(selectedLog.payload), null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
