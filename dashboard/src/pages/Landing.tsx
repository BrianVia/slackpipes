import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../App';
import { ArrowRight, Check, Terminal, RotateCcw, Gauge, Hash } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'https://api.slackpipes.com';

type CodeLang = 'curl' | 'node' | 'python';

export function Landing() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [codeLang, setCodeLang] = useState<CodeLang>('curl');

  if (isAuthenticated) {
    navigate('/dashboard');
  }

  const handleAddToSlack = () => {
    window.location.href = `${API_URL}/auth/slack`;
  };

  return (
    <div className="min-h-screen grid-bg">
      {/* Header */}
      <header className="border-b border-stone-200">
        <div className="max-w-6xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-stone-900 rounded flex items-center justify-center">
                <span className="text-white font-mono text-sm font-semibold">//</span>
              </div>
              <span className="font-semibold text-stone-900 tracking-tight">SlackPipes</span>
            </div>
            <nav className="hidden md:flex items-center gap-8 text-sm text-stone-600">
              <a href="#features" className="hover:text-stone-900 transition">Features</a>
              <a href="#pricing" className="hover:text-stone-900 transition">Pricing</a>
            </nav>
            <button
              onClick={handleAddToSlack}
              className="px-4 py-2 bg-stone-900 text-white text-sm font-medium rounded hover:bg-stone-800 transition"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main>
        <section className="max-w-6xl mx-auto px-6 pt-20 pb-32">
          <div className="grid lg:grid-cols-2 gap-16 items-start">
            {/* Left: Copy */}
            <div className="lg:pt-8">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-orange-50 border border-orange-200 rounded-full text-sm text-orange-700 font-medium mb-6">
                <span className="w-1.5 h-1.5 bg-orange-500 rounded-full" />
                Now in public beta
              </div>

              <h1 className="text-4xl md:text-5xl font-bold text-stone-900 tracking-tight leading-[1.1] mb-6">
                One webhook.
                <br />
                <span className="text-orange-600">Any channel.</span>
              </h1>

              <p className="text-lg text-stone-600 leading-relaxed mb-8 max-w-lg">
                Slack limits you to one webhook URL per channel. SlackPipes gives you a single endpoint that routes messages anywhere in your workspace.
              </p>

              <div className="flex flex-col sm:flex-row gap-3 mb-12">
                <button
                  onClick={handleAddToSlack}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-orange-600 text-white font-semibold rounded hover:bg-orange-700 transition group"
                >
                  Add to Slack
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </button>
                <a
                  href="#features"
                  className="inline-flex items-center justify-center px-6 py-3 border border-stone-300 text-stone-700 font-semibold rounded hover:border-stone-400 hover:bg-stone-50 transition"
                >
                  See how it works
                </a>
              </div>

              {/* Quick benefits */}
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-stone-600">
                <span className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-green-600" />
                  Use channel names or IDs
                </span>
                <span className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-green-600" />
                  5-minute setup
                </span>
                <span className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-green-600" />
                  Free tier available
                </span>
              </div>
            </div>

            {/* Right: Code example */}
            <div className="relative">
              <div className="absolute -inset-4 bg-gradient-to-br from-orange-100/50 to-transparent rounded-2xl -z-10" />
              <div className="bg-stone-900 rounded-lg overflow-hidden shadow-2xl shadow-stone-900/10">
                <div className="flex items-center justify-between px-4 py-3 bg-stone-800 border-b border-stone-700">
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1.5">
                      <div className="w-3 h-3 rounded-full bg-stone-600" />
                      <div className="w-3 h-3 rounded-full bg-stone-600" />
                      <div className="w-3 h-3 rounded-full bg-stone-600" />
                    </div>
                  </div>
                  <div className="flex gap-1 text-xs font-mono">
                    <button
                      onClick={() => setCodeLang('curl')}
                      className={`px-3 py-1 rounded transition ${codeLang === 'curl' ? 'bg-stone-700 text-white' : 'text-stone-400 hover:text-stone-300'}`}
                    >
                      curl
                    </button>
                    <button
                      onClick={() => setCodeLang('node')}
                      className={`px-3 py-1 rounded transition ${codeLang === 'node' ? 'bg-stone-700 text-white' : 'text-stone-400 hover:text-stone-300'}`}
                    >
                      Node.js
                    </button>
                    <button
                      onClick={() => setCodeLang('python')}
                      className={`px-3 py-1 rounded transition ${codeLang === 'python' ? 'bg-stone-700 text-white' : 'text-stone-400 hover:text-stone-300'}`}
                    >
                      Python
                    </button>
                  </div>
                </div>
                <div className="p-5 overflow-x-auto">
                  {codeLang === 'curl' && (
                    <pre className="text-sm leading-relaxed">
                      <code>
                        <span className="text-stone-500"># Just use the channel name!</span>{'\n'}
                        <span className="text-stone-300">curl </span>
                        <span className="text-orange-400">-X POST </span>
                        <span className="text-blue-400">api.slackpipes.com/hook/abc123</span>
                        <span className="text-emerald-400">/alerts</span>
                        <span className="text-stone-300"> \</span>{'\n'}
                        <span className="text-stone-300">  -H </span>
                        <span className="text-amber-300">"Content-Type: application/json"</span>
                        <span className="text-stone-300"> \</span>{'\n'}
                        <span className="text-stone-300">  -d </span>
                        <span className="text-amber-300">'{"{"}"text": "Deploy complete!"{"}"}'</span>
                        {'\n\n'}
                        <span className="text-stone-500"># Or use a header for the channel</span>{'\n'}
                        <span className="text-stone-300">curl </span>
                        <span className="text-orange-400">-X POST </span>
                        <span className="text-blue-400">api.slackpipes.com/hook/abc123</span>
                        <span className="text-stone-300"> \</span>{'\n'}
                        <span className="text-stone-300">  -H </span>
                        <span className="text-amber-300">"Content-Type: application/json"</span>
                        <span className="text-stone-300"> \</span>{'\n'}
                        <span className="text-stone-300">  -H </span>
                        <span className="text-amber-300">"X-SlackPipes-Channel: </span>
                        <span className="text-emerald-400">engineering</span>
                        <span className="text-amber-300">"</span>
                        <span className="text-stone-300"> \</span>{'\n'}
                        <span className="text-stone-300">  -d </span>
                        <span className="text-amber-300">'{"{"}"text": "Build passed"{"}"}'</span>
                      </code>
                    </pre>
                  )}
                  {codeLang === 'node' && (
                    <pre className="text-sm leading-relaxed">
                      <code>
                        <span className="text-stone-500">// Using fetch (Node 18+)</span>{'\n'}
                        <span className="text-purple-400">await </span>
                        <span className="text-blue-400">fetch</span>
                        <span className="text-stone-300">(</span>
                        <span className="text-amber-300">'https://api.slackpipes.com/hook/abc123/</span>
                        <span className="text-emerald-400">alerts</span>
                        <span className="text-amber-300">'</span>
                        <span className="text-stone-300">, {'{'}</span>{'\n'}
                        <span className="text-stone-300">  method: </span>
                        <span className="text-amber-300">'POST'</span>
                        <span className="text-stone-300">,</span>{'\n'}
                        <span className="text-stone-300">  headers: {'{'} </span>
                        <span className="text-amber-300">'Content-Type'</span>
                        <span className="text-stone-300">: </span>
                        <span className="text-amber-300">'application/json'</span>
                        <span className="text-stone-300"> {'}'},</span>{'\n'}
                        <span className="text-stone-300">  body: </span>
                        <span className="text-blue-400">JSON</span>
                        <span className="text-stone-300">.stringify({'{'}</span>{'\n'}
                        <span className="text-stone-300">    text: </span>
                        <span className="text-amber-300">'Deploy complete!'</span>{'\n'}
                        <span className="text-stone-300">  {'}'})</span>{'\n'}
                        <span className="text-stone-300">{'}'});</span>
                        {'\n\n'}
                        <span className="text-stone-500">// Or specify channel in body</span>{'\n'}
                        <span className="text-purple-400">await </span>
                        <span className="text-blue-400">fetch</span>
                        <span className="text-stone-300">(</span>
                        <span className="text-amber-300">'https://api.slackpipes.com/hook/abc123'</span>
                        <span className="text-stone-300">, {'{'}</span>{'\n'}
                        <span className="text-stone-300">  method: </span>
                        <span className="text-amber-300">'POST'</span>
                        <span className="text-stone-300">,</span>{'\n'}
                        <span className="text-stone-300">  headers: {'{'} </span>
                        <span className="text-amber-300">'Content-Type'</span>
                        <span className="text-stone-300">: </span>
                        <span className="text-amber-300">'application/json'</span>
                        <span className="text-stone-300"> {'}'},</span>{'\n'}
                        <span className="text-stone-300">  body: </span>
                        <span className="text-blue-400">JSON</span>
                        <span className="text-stone-300">.stringify({'{'}</span>{'\n'}
                        <span className="text-stone-300">    text: </span>
                        <span className="text-amber-300">'Build passed'</span>
                        <span className="text-stone-300">,</span>{'\n'}
                        <span className="text-stone-300">    channel: </span>
                        <span className="text-amber-300">'</span>
                        <span className="text-emerald-400">engineering</span>
                        <span className="text-amber-300">'</span>{'\n'}
                        <span className="text-stone-300">  {'}'})</span>{'\n'}
                        <span className="text-stone-300">{'}'});</span>
                      </code>
                    </pre>
                  )}
                  {codeLang === 'python' && (
                    <pre className="text-sm leading-relaxed">
                      <code>
                        <span className="text-purple-400">import </span>
                        <span className="text-stone-300">requests</span>
                        {'\n\n'}
                        <span className="text-stone-500"># Channel in URL path</span>{'\n'}
                        <span className="text-stone-300">requests.</span>
                        <span className="text-blue-400">post</span>
                        <span className="text-stone-300">(</span>{'\n'}
                        <span className="text-stone-300">    </span>
                        <span className="text-amber-300">"https://api.slackpipes.com/hook/abc123/</span>
                        <span className="text-emerald-400">alerts</span>
                        <span className="text-amber-300">"</span>
                        <span className="text-stone-300">,</span>{'\n'}
                        <span className="text-stone-300">    json={'{'}</span>
                        <span className="text-amber-300">"text"</span>
                        <span className="text-stone-300">: </span>
                        <span className="text-amber-300">"Deploy complete!"</span>
                        <span className="text-stone-300">{'}'},</span>{'\n'}
                        <span className="text-stone-300">)</span>
                        {'\n\n'}
                        <span className="text-stone-500"># Or channel in body</span>{'\n'}
                        <span className="text-stone-300">requests.</span>
                        <span className="text-blue-400">post</span>
                        <span className="text-stone-300">(</span>{'\n'}
                        <span className="text-stone-300">    </span>
                        <span className="text-amber-300">"https://api.slackpipes.com/hook/abc123"</span>
                        <span className="text-stone-300">,</span>{'\n'}
                        <span className="text-stone-300">    json={'{'}</span>{'\n'}
                        <span className="text-stone-300">        </span>
                        <span className="text-amber-300">"text"</span>
                        <span className="text-stone-300">: </span>
                        <span className="text-amber-300">"Build passed"</span>
                        <span className="text-stone-300">,</span>{'\n'}
                        <span className="text-stone-300">        </span>
                        <span className="text-amber-300">"channel"</span>
                        <span className="text-stone-300">: </span>
                        <span className="text-amber-300">"</span>
                        <span className="text-emerald-400">engineering</span>
                        <span className="text-amber-300">"</span>
                        <span className="text-stone-300">,</span>{'\n'}
                        <span className="text-stone-300">    {'}'},</span>{'\n'}
                        <span className="text-stone-300">)</span>
                      </code>
                    </pre>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-t border-stone-200 bg-white">
          <div className="max-w-6xl mx-auto px-6 py-24">
            <div className="max-w-2xl mb-16">
              <h2 className="text-3xl font-bold text-stone-900 tracking-tight mb-4">
                Built for developers
              </h2>
              <p className="text-lg text-stone-600">
                Everything you need to route Slack messages reliably, without fighting rate limits or managing multiple webhooks.
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
              <div className="group">
                <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-orange-200 transition">
                  <Hash className="w-6 h-6 text-orange-600" />
                </div>
                <h3 className="text-lg font-semibold text-stone-900 mb-2">Channel names work</h3>
                <p className="text-stone-600 leading-relaxed">
                  Use <code className="text-orange-600 bg-orange-50 px-1 rounded">#alerts</code> or <code className="text-orange-600 bg-orange-50 px-1 rounded">general</code> directly. No need to look up channel IDs.
                </p>
              </div>

              <div className="group">
                <div className="w-12 h-12 bg-stone-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-orange-50 transition">
                  <Terminal className="w-6 h-6 text-stone-600 group-hover:text-orange-600 transition" />
                </div>
                <h3 className="text-lg font-semibold text-stone-900 mb-2">Flexible routing</h3>
                <p className="text-stone-600 leading-relaxed">
                  Route via URL path, header, or body. Set a default channel as fallback.
                </p>
              </div>

              <div className="group">
                <div className="w-12 h-12 bg-stone-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-orange-50 transition">
                  <RotateCcw className="w-6 h-6 text-stone-600 group-hover:text-orange-600 transition" />
                </div>
                <h3 className="text-lg font-semibold text-stone-900 mb-2">Request logging</h3>
                <p className="text-stone-600 leading-relaxed">
                  Full visibility into every request. Status, timing, errors. Content never stored.
                </p>
              </div>

              <div className="group">
                <div className="w-12 h-12 bg-stone-100 rounded-lg flex items-center justify-center mb-4 group-hover:bg-orange-50 transition">
                  <Gauge className="w-6 h-6 text-stone-600 group-hover:text-orange-600 transition" />
                </div>
                <h3 className="text-lg font-semibold text-stone-900 mb-2">Rate limit handling</h3>
                <p className="text-stone-600 leading-relaxed">
                  Built-in queuing with exponential backoff. Never lose a message.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="border-t border-stone-200">
          <div className="max-w-6xl mx-auto px-6 py-24">
            <div className="max-w-2xl mb-16">
              <h2 className="text-3xl font-bold text-stone-900 tracking-tight mb-4">
                Simple, honest pricing
              </h2>
              <p className="text-lg text-stone-600">
                Pay for what you use. No hidden fees, no artificial limits on webhooks.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {/* Free */}
              <div className="bg-white border border-stone-200 rounded-lg p-8">
                <div className="mb-6">
                  <h3 className="font-semibold text-stone-900 mb-1">Free</h3>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-bold text-stone-900">$0</span>
                  </div>
                </div>
                <ul className="space-y-3 mb-8">
                  <li className="flex items-center gap-3 text-stone-600">
                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    1,000 messages/month
                  </li>
                  <li className="flex items-center gap-3 text-stone-600">
                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    1 webhook
                  </li>
                  <li className="flex items-center gap-3 text-stone-600">
                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    24-hour log retention
                  </li>
                </ul>
                <button
                  onClick={handleAddToSlack}
                  className="w-full py-2.5 border border-stone-300 text-stone-700 font-medium rounded hover:bg-stone-50 transition"
                >
                  Get started
                </button>
              </div>

              {/* Pro */}
              <div className="bg-white border-2 border-orange-600 rounded-lg p-8 relative">
                <div className="absolute -top-3 left-6 px-3 py-1 bg-orange-600 text-white text-xs font-semibold rounded">
                  Popular
                </div>
                <div className="mb-6">
                  <h3 className="font-semibold text-stone-900 mb-1">Pro</h3>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-bold text-stone-900">$19</span>
                    <span className="text-stone-500">/mo</span>
                  </div>
                </div>
                <ul className="space-y-3 mb-8">
                  <li className="flex items-center gap-3 text-stone-600">
                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    50,000 messages/month
                  </li>
                  <li className="flex items-center gap-3 text-stone-600">
                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    10 webhooks
                  </li>
                  <li className="flex items-center gap-3 text-stone-600">
                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    30-day log retention
                  </li>
                  <li className="flex items-center gap-3 text-stone-600">
                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    Custom webhook slugs
                  </li>
                </ul>
                <button
                  onClick={handleAddToSlack}
                  className="w-full py-2.5 bg-orange-600 text-white font-medium rounded hover:bg-orange-700 transition"
                >
                  Get started
                </button>
              </div>

              {/* Enterprise */}
              <div className="bg-white border border-stone-200 rounded-lg p-8">
                <div className="mb-6">
                  <h3 className="font-semibold text-stone-900 mb-1">Enterprise</h3>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-bold text-stone-900">$99</span>
                    <span className="text-stone-500">/mo</span>
                  </div>
                </div>
                <ul className="space-y-3 mb-8">
                  <li className="flex items-center gap-3 text-stone-600">
                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    500,000 messages/month
                  </li>
                  <li className="flex items-center gap-3 text-stone-600">
                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    100 webhooks
                  </li>
                  <li className="flex items-center gap-3 text-stone-600">
                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    90-day log retention
                  </li>
                  <li className="flex items-center gap-3 text-stone-600">
                    <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    Priority support
                  </li>
                </ul>
                <button
                  onClick={handleAddToSlack}
                  className="w-full py-2.5 border border-stone-300 text-stone-700 font-medium rounded hover:bg-stone-50 transition"
                >
                  Get started
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-stone-200 bg-stone-900">
          <div className="max-w-6xl mx-auto px-6 py-20 text-center">
            <h2 className="text-3xl font-bold text-white tracking-tight mb-4">
              Ready to simplify your Slack integrations?
            </h2>
            <p className="text-lg text-stone-400 mb-8 max-w-xl mx-auto">
              Set up in 5 minutes. No credit card required.
            </p>
            <button
              onClick={handleAddToSlack}
              className="inline-flex items-center gap-2 px-8 py-4 bg-white text-stone-900 font-semibold rounded hover:bg-stone-100 transition group"
            >
              Add to Slack
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-stone-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 bg-stone-900 rounded flex items-center justify-center">
                <span className="text-white font-mono text-xs font-semibold">//</span>
              </div>
              <span className="text-sm text-stone-600">SlackPipes</span>
            </div>
            <div className="flex gap-6 text-sm text-stone-500">
              <a href="/privacy" className="hover:text-stone-900 transition">Privacy</a>
              <a href="/terms" className="hover:text-stone-900 transition">Terms</a>
              <a href="/support" className="hover:text-stone-900 transition">Support</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
