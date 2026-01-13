import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../App';
import {
  ArrowLeft,
  CreditCard,
  Check,
  AlertTriangle,
  ExternalLink,
  Zap,
  RefreshCw
} from 'lucide-react';

interface BillingData {
  plan: string;
  subscription_status: string;
  subscription_period_end: string | null;
  auth_status: string;
  auth_error: string | null;
  limits: {
    webhooks: number;
    messagesPerMonth: number;
    requestsPerMinute: number;
    logRetentionDays: number;
    templates: number;
    customSlug: boolean;
    replay: boolean;
  };
  usage: {
    messages: number;
    webhooks: number;
  };
}

export function Billing() {
  const [searchParams] = useSearchParams();
  const [billing, setBilling] = useState<BillingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [upgrading, setUpgrading] = useState(false);

  const success = searchParams.get('success');
  const canceled = searchParams.get('canceled');

  useEffect(() => {
    loadBilling();
  }, []);

  async function loadBilling() {
    try {
      const response = await api.get<{ success: boolean; data: BillingData }>('/api/billing/subscription');
      setBilling(response.data);
    } catch (error) {
      console.error('Failed to load billing:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleUpgrade(plan: 'pro' | 'enterprise') {
    setUpgrading(true);
    try {
      const response = await api.post<{ success: boolean; data: { url: string } }>('/api/billing/checkout', { plan });
      window.location.href = response.data.url;
    } catch (error) {
      console.error('Failed to create checkout session:', error);
      alert('Failed to start checkout. Please try again.');
    } finally {
      setUpgrading(false);
    }
  }

  async function handleManageBilling() {
    try {
      const response = await api.post<{ success: boolean; data: { url: string } }>('/api/billing/portal');
      window.location.href = response.data.url;
    } catch (error) {
      console.error('Failed to open billing portal:', error);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--color-cream)] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[var(--color-orange)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!billing) {
    return (
      <div className="min-h-screen bg-[var(--color-cream)] flex items-center justify-center">
        <div className="text-center">
          <p className="text-[var(--color-stone)]">Failed to load billing information</p>
          <button onClick={loadBilling} className="mt-4 text-[var(--color-orange)] hover:underline">
            Try again
          </button>
        </div>
      </div>
    );
  }

  const usagePercent = Math.round((billing.usage.messages / billing.limits.messagesPerMonth) * 100);

  return (
    <div className="min-h-screen bg-[var(--color-cream)]">
      <header className="border-b border-[var(--color-border)] bg-[var(--color-warm-white)]">
        <div className="container mx-auto px-6 py-4">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to dashboard
          </Link>
        </div>
      </header>

      <main className="container mx-auto px-6 py-8 max-w-4xl">
        <h1 className="text-2xl font-bold text-[var(--color-charcoal)] mb-8">Billing & Usage</h1>

        {/* Success/Cancel Messages */}
        {success && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 mb-6 flex items-start gap-3">
            <Check className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-emerald-800">Subscription activated!</p>
              <p className="text-sm text-emerald-700 mt-1">
                Your plan has been upgraded. New limits are now active.
              </p>
            </div>
          </div>
        )}

        {canceled && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-amber-800">Checkout canceled</p>
              <p className="text-sm text-amber-700 mt-1">
                No changes were made to your subscription.
              </p>
            </div>
          </div>
        )}

        {/* Auth Warning */}
        {billing.auth_status === 'needs_reauth' && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-red-800">Slack authentication required</p>
              <p className="text-sm text-red-700 mt-1">
                Your Slack connection needs to be renewed. Messages cannot be delivered until you reconnect.
                {billing.auth_error && <span className="block mt-1">Error: {billing.auth_error}</span>}
              </p>
              <a
                href="/auth/slack"
                className="inline-flex items-center gap-1 text-sm text-red-800 font-medium underline mt-2"
              >
                <RefreshCw className="w-3 h-3" />
                Reconnect Slack
              </a>
            </div>
          </div>
        )}

        {/* Current Plan */}
        <div className="bg-[var(--color-warm-white)] border border-[var(--color-border)] rounded-xl p-6 mb-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold text-lg text-[var(--color-charcoal)] capitalize">
                {billing.plan} Plan
              </h2>
              <p className="text-sm text-[var(--color-stone)]">
                {billing.subscription_status === 'active'
                  ? 'Active subscription'
                  : billing.subscription_status === 'past_due'
                    ? 'Payment past due'
                    : 'Free tier'}
              </p>
            </div>
            {billing.plan !== 'free' && (
              <button
                onClick={handleManageBilling}
                className="flex items-center gap-2 text-sm text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition"
              >
                <CreditCard className="w-4 h-4" />
                Manage Billing
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Usage Bar */}
          <div className="mb-4">
            <div className="flex justify-between text-sm mb-1">
              <span className="text-[var(--color-stone)]">Messages this month</span>
              <span className="text-[var(--color-charcoal)] font-medium">
                {billing.usage.messages.toLocaleString()} / {billing.limits.messagesPerMonth.toLocaleString()}
              </span>
            </div>
            <div className="h-2 bg-stone-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  usagePercent >= 90
                    ? 'bg-red-500'
                    : usagePercent >= 70
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(usagePercent, 100)}%` }}
              />
            </div>
            {usagePercent >= 80 && (
              <p className="text-xs text-amber-600 mt-1">
                {usagePercent >= 100 ? 'Quota exceeded. Upgrade to continue sending messages.' : 'Approaching quota limit.'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-[var(--color-stone)]">Webhooks</span>
              <p className="font-medium text-[var(--color-charcoal)]">
                {billing.usage.webhooks} / {billing.limits.webhooks}
              </p>
            </div>
            <div>
              <span className="text-[var(--color-stone)]">Rate Limit</span>
              <p className="font-medium text-[var(--color-charcoal)]">
                {billing.limits.requestsPerMinute}/min
              </p>
            </div>
            <div>
              <span className="text-[var(--color-stone)]">Log Retention</span>
              <p className="font-medium text-[var(--color-charcoal)]">
                {billing.limits.logRetentionDays} days
              </p>
            </div>
            <div>
              <span className="text-[var(--color-stone)]">Message Replay</span>
              <p className="font-medium text-[var(--color-charcoal)]">
                {billing.limits.replay ? 'Yes' : 'No'}
              </p>
            </div>
          </div>
        </div>

        {/* Upgrade Options */}
        {billing.plan === 'free' && (
          <div className="grid md:grid-cols-2 gap-6">
            {/* Pro Plan */}
            <div className="bg-[var(--color-warm-white)] border border-[var(--color-border)] rounded-xl p-6 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <Zap className="w-5 h-5 text-[var(--color-orange)]" />
                <h3 className="font-semibold text-lg text-[var(--color-charcoal)]">Pro</h3>
              </div>
              <p className="text-2xl font-bold text-[var(--color-charcoal)] mb-4">
                $19<span className="text-sm font-normal text-[var(--color-stone)]">/month</span>
              </p>
              <ul className="space-y-2 mb-6 text-sm">
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> 50,000 messages/month
                </li>
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> 10 webhooks
                </li>
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> 1,000 requests/min rate limit
                </li>
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> 30 day log retention
                </li>
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> Message replay
                </li>
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> Custom webhook slugs
                </li>
              </ul>
              <button
                onClick={() => handleUpgrade('pro')}
                disabled={upgrading}
                className="w-full py-2.5 bg-[var(--color-orange)] text-white rounded-lg font-medium hover:bg-orange-700 disabled:opacity-50 transition shadow-sm"
              >
                {upgrading ? 'Loading...' : 'Upgrade to Pro'}
              </button>
            </div>

            {/* Enterprise Plan */}
            <div className="bg-[var(--color-warm-white)] border border-[var(--color-border)] rounded-xl p-6 shadow-sm">
              <div className="flex items-center gap-2 mb-2">
                <Zap className="w-5 h-5 text-[var(--color-charcoal)]" />
                <h3 className="font-semibold text-lg text-[var(--color-charcoal)]">Enterprise</h3>
              </div>
              <p className="text-2xl font-bold text-[var(--color-charcoal)] mb-4">
                $99<span className="text-sm font-normal text-[var(--color-stone)]">/month</span>
              </p>
              <ul className="space-y-2 mb-6 text-sm">
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> 500,000 messages/month
                </li>
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> 100 webhooks
                </li>
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> 10,000 requests/min rate limit
                </li>
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> 90 day log retention
                </li>
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> Message templates
                </li>
                <li className="flex items-center gap-2 text-[var(--color-charcoal)]">
                  <Check className="w-4 h-4 text-emerald-500" /> Priority support
                </li>
              </ul>
              <button
                onClick={() => handleUpgrade('enterprise')}
                disabled={upgrading}
                className="w-full py-2.5 border border-[var(--color-orange)] text-[var(--color-orange)] rounded-lg font-medium hover:bg-[var(--color-orange-light)] disabled:opacity-50 transition"
              >
                {upgrading ? 'Loading...' : 'Upgrade to Enterprise'}
              </button>
            </div>
          </div>
        )}

        {/* Already subscribed */}
        {billing.plan !== 'free' && (
          <div className="text-center py-8">
            <p className="text-[var(--color-stone)]">
              Need to change plans or cancel? Use the "Manage Billing" button above.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
