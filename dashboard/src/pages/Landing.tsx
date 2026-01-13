import { useNavigate } from 'react-router-dom';
import { useAuth } from '../App';
import { Webhook, Zap, Shield, ArrowRight } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787';

export function Landing() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  if (isAuthenticated) {
    navigate('/dashboard');
  }

  const handleAddToSlack = () => {
    window.location.href = `${API_URL}/auth/slack`;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      {/* Header */}
      <header className="container mx-auto px-6 py-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-purple-500 rounded-lg flex items-center justify-center">
              <Webhook className="w-6 h-6 text-white" />
            </div>
            <span className="text-xl font-bold text-white">SlackPipes</span>
          </div>
          <button
            onClick={handleAddToSlack}
            className="px-4 py-2 bg-white text-slate-900 rounded-lg font-medium hover:bg-slate-100 transition"
          >
            Get Started
          </button>
        </div>
      </header>

      {/* Hero */}
      <main className="container mx-auto px-6 py-20">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-5xl md:text-6xl font-bold text-white mb-6">
            One webhook URL.
            <br />
            <span className="text-purple-400">Any Slack channel.</span>
          </h1>
          <p className="text-xl text-slate-300 mb-10 max-w-2xl mx-auto">
            Stop creating a new Slack webhook for every channel. SlackPipes gives you a single 
            endpoint that routes messages anywhere in your workspace.
          </p>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-16">
            <button
              onClick={handleAddToSlack}
              className="px-8 py-4 bg-purple-500 text-white rounded-xl font-semibold text-lg hover:bg-purple-600 transition flex items-center justify-center gap-2"
            >
              Add to Slack
              <ArrowRight className="w-5 h-5" />
            </button>
            <a
              href="#how-it-works"
              className="px-8 py-4 border border-slate-600 text-white rounded-xl font-semibold text-lg hover:bg-slate-800 transition"
            >
              See How It Works
            </a>
          </div>

          {/* Code example */}
          <div className="bg-slate-800/50 rounded-2xl p-6 text-left max-w-2xl mx-auto border border-slate-700">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-3 h-3 rounded-full bg-red-500" />
              <div className="w-3 h-3 rounded-full bg-yellow-500" />
              <div className="w-3 h-3 rounded-full bg-green-500" />
            </div>
            <pre className="text-sm text-slate-300 overflow-x-auto">
              <code>{`# Send to #alerts channel
curl -X POST https://api.slackpipe.dev/webhook/abc123 \\
  -H "Content-Type: application/json" \\
  -d '{"text": "Deploy complete!", "channel": "C0123ALERTS"}'

# Or specify channel in the URL
curl -X POST https://api.slackpipe.dev/webhook/abc123/C0123ALERTS \\
  -d '{"text": "Server is down!"}'

# Or use a header
curl -X POST https://api.slackpipe.dev/webhook/abc123 \\
  -H "X-SlackPipes-Channel: C0123ALERTS" \\
  -d '{"text": "Backup complete"}'`}</code>
            </pre>
          </div>
        </div>

        {/* Features */}
        <div id="how-it-works" className="mt-32 grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          <div className="bg-slate-800/30 rounded-2xl p-8 border border-slate-700">
            <div className="w-12 h-12 bg-purple-500/20 rounded-xl flex items-center justify-center mb-4">
              <Webhook className="w-6 h-6 text-purple-400" />
            </div>
            <h3 className="text-xl font-semibold text-white mb-2">Dynamic Routing</h3>
            <p className="text-slate-400">
              Route messages to any channel via URL path, query param, header, or body field. 
              Set a default channel as fallback.
            </p>
          </div>

          <div className="bg-slate-800/30 rounded-2xl p-8 border border-slate-700">
            <div className="w-12 h-12 bg-green-500/20 rounded-xl flex items-center justify-center mb-4">
              <Zap className="w-6 h-6 text-green-400" />
            </div>
            <h3 className="text-xl font-semibold text-white mb-2">Request Logging</h3>
            <p className="text-slate-400">
              Full visibility into every request. See payloads, delivery status, and Slack 
              responses. Replay failed messages with one click.
            </p>
          </div>

          <div className="bg-slate-800/30 rounded-2xl p-8 border border-slate-700">
            <div className="w-12 h-12 bg-blue-500/20 rounded-xl flex items-center justify-center mb-4">
              <Shield className="w-6 h-6 text-blue-400" />
            </div>
            <h3 className="text-xl font-semibold text-white mb-2">Rate Limit Handling</h3>
            <p className="text-slate-400">
              Built-in queuing and retry logic. Never lose a message to Slack's rate limits. 
              We buffer and deliver reliably.
            </p>
          </div>
        </div>

        {/* Pricing */}
        <div className="mt-32 max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-12">Simple Pricing</h2>
          
          <div className="grid md:grid-cols-3 gap-6">
            <div className="bg-slate-800/30 rounded-2xl p-8 border border-slate-700">
              <h3 className="text-lg font-semibold text-white mb-1">Free</h3>
              <div className="text-3xl font-bold text-white mb-4">$0</div>
              <ul className="space-y-2 text-slate-400 text-sm">
                <li>• 1 webhook</li>
                <li>• 1,000 messages/month</li>
                <li>• 24-hour log retention</li>
              </ul>
            </div>

            <div className="bg-purple-500/20 rounded-2xl p-8 border border-purple-500 relative">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-purple-500 text-white text-xs font-semibold px-3 py-1 rounded-full">
                Popular
              </div>
              <h3 className="text-lg font-semibold text-white mb-1">Pro</h3>
              <div className="text-3xl font-bold text-white mb-4">$15<span className="text-lg font-normal text-slate-400">/mo</span></div>
              <ul className="space-y-2 text-slate-300 text-sm">
                <li>• 10 webhooks</li>
                <li>• 50,000 messages/month</li>
                <li>• 30-day log retention</li>
                <li>• Message templates</li>
                <li>• Request replay</li>
              </ul>
            </div>

            <div className="bg-slate-800/30 rounded-2xl p-8 border border-slate-700">
              <h3 className="text-lg font-semibold text-white mb-1">Enterprise</h3>
              <div className="text-3xl font-bold text-white mb-4">$49<span className="text-lg font-normal text-slate-400">/mo</span></div>
              <ul className="space-y-2 text-slate-400 text-sm">
                <li>• Unlimited webhooks</li>
                <li>• 500,000 messages/month</li>
                <li>• 90-day log retention</li>
                <li>• Custom domains</li>
                <li>• Priority support</li>
              </ul>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="container mx-auto px-6 py-12 mt-20 border-t border-slate-800">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-purple-500 rounded-lg flex items-center justify-center">
              <Webhook className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-white">SlackPipes</span>
          </div>
          <div className="flex gap-6 text-sm text-slate-400">
            <a href="/privacy" className="hover:text-white transition">Privacy</a>
            <a href="/terms" className="hover:text-white transition">Terms</a>
            <a href="mailto:support@slackpipe.dev" className="hover:text-white transition">Support</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
