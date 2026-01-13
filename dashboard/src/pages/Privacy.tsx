import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function Privacy() {
  return (
    <div className="min-h-screen bg-[var(--color-cream)]">
      <header className="border-b border-[var(--color-border)] bg-[var(--color-warm-white)]">
        <div className="max-w-4xl mx-auto px-6 py-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-[var(--color-stone)] hover:text-[var(--color-charcoal)] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to home
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-bold text-[var(--color-charcoal)] mb-8">Privacy Policy</h1>

        <div className="prose prose-stone max-w-none space-y-6 text-[var(--color-charcoal)]">
          <p className="text-lg text-[var(--color-stone)]">
            Last updated: January 13, 2025
          </p>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">1. Information We Collect</h2>
            <p>When you use SlackPipes, we collect:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li><strong>Slack Workspace Information:</strong> Your workspace ID, name, and the OAuth access token needed to send messages on your behalf.</li>
              <li><strong>Webhook Data:</strong> The webhook configurations you create, including names, default channels, and message templates.</li>
              <li><strong>Request Metadata:</strong> Delivery status, target channel, timing, and error messages. <strong>We do not store message content or payloads.</strong></li>
              <li><strong>Usage Metrics:</strong> Message counts and webhook usage for billing purposes.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">2. How We Use Your Information</h2>
            <p>We use the collected information to:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li>Route your webhook messages to the correct Slack channels</li>
              <li>Provide request logging and debugging capabilities</li>
              <li>Enforce usage quotas and rate limits based on your plan</li>
              <li>Process payments and manage your subscription</li>
              <li>Improve and maintain the service</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">3. Data Storage and Security</h2>
            <p>
              Your data is stored on Cloudflare's global edge network using their D1 database, KV storage, and R2 object storage services.
              All Slack OAuth tokens are encrypted at rest using AES-256-GCM encryption.
              All data transmission occurs over HTTPS/TLS.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">4. Data Retention</h2>
            <p>We retain your data as follows:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li><strong>Webhook configurations:</strong> Retained until you delete them or close your account</li>
              <li><strong>Request logs:</strong> Retained based on your plan (Free: 1 day, Pro: 30 days, Enterprise: 90 days)</li>
              <li><strong>Usage data:</strong> Retained for 12 months for billing purposes</li>
              <li><strong>Account data:</strong> Retained until you request deletion</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">5. Third-Party Services</h2>
            <p>We use the following third-party services:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li><strong>Cloudflare:</strong> Infrastructure, hosting, and data storage</li>
              <li><strong>Stripe:</strong> Payment processing (we do not store your payment card details)</li>
              <li><strong>Slack:</strong> Message delivery via their API</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">6. Data Sharing</h2>
            <p>
              We do not sell, rent, or share your personal information with third parties for marketing purposes.
              We may share data only when required by law or to protect our rights.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">7. Your Rights</h2>
            <p>You have the right to:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li>Access your data through the dashboard</li>
              <li>Delete your webhooks and request logs</li>
              <li>Revoke our access to your Slack workspace at any time</li>
              <li>Request complete deletion of your account and data</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">8. Contact</h2>
            <p>
              For privacy-related questions or data deletion requests, contact us at{' '}
              <a href="mailto:support@slackpipes.com" className="text-[var(--color-orange)] hover:underline">
                support@slackpipes.com
              </a>
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">9. Changes to This Policy</h2>
            <p>
              We may update this privacy policy from time to time. We will notify you of significant changes
              by posting a notice on our website or sending you an email.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
