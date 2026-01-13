import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function Terms() {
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
        <h1 className="text-3xl font-bold text-[var(--color-charcoal)] mb-8">Terms of Service</h1>

        <div className="prose prose-stone max-w-none space-y-6 text-[var(--color-charcoal)]">
          <p className="text-lg text-[var(--color-stone)]">
            Last updated: January 13, 2025
          </p>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">1. Acceptance of Terms</h2>
            <p>
              By accessing or using SlackPipes ("the Service"), you agree to be bound by these Terms of Service.
              If you do not agree to these terms, do not use the Service.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">2. Description of Service</h2>
            <p>
              SlackPipes provides webhook routing services for Slack workspaces. The Service allows you to receive
              webhook requests and route messages to specified Slack channels using a single endpoint.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">3. Account Requirements</h2>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li>You must have a valid Slack workspace to use the Service</li>
              <li>You must have authorization to install apps in your Slack workspace</li>
              <li>You are responsible for all activity under your account</li>
              <li>You must not share your webhook URLs publicly if they could be abused</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">4. Acceptable Use</h2>
            <p>You agree not to use the Service to:</p>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li>Send spam, unsolicited messages, or harassing content</li>
              <li>Violate Slack's Terms of Service or Acceptable Use Policy</li>
              <li>Transmit malware, viruses, or malicious code</li>
              <li>Attempt to circumvent rate limits or usage quotas</li>
              <li>Interfere with or disrupt the Service or servers</li>
              <li>Impersonate others or misrepresent your affiliation</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">5. Service Plans and Billing</h2>
            <ul className="list-disc pl-6 space-y-2 mt-2">
              <li>Free tier is subject to usage limits as described on our pricing page</li>
              <li>Paid subscriptions are billed monthly in advance</li>
              <li>You may cancel your subscription at any time; access continues until the end of the billing period</li>
              <li>Refunds are provided at our discretion</li>
              <li>We reserve the right to change pricing with 30 days notice</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">6. Usage Limits</h2>
            <p>
              Each plan has defined limits on messages, webhooks, and request rates.
              Exceeding these limits may result in rejected requests (HTTP 429).
              Repeated abuse may result in account suspension.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">7. Service Availability</h2>
            <p>
              We strive to maintain high availability but do not guarantee uninterrupted service.
              The Service is provided "as is" without warranties of any kind.
              We are not liable for any damages resulting from service interruptions.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">8. Data and Privacy</h2>
            <p>
              Your use of the Service is also governed by our{' '}
              <Link to="/privacy" className="text-[var(--color-orange)] hover:underline">
                Privacy Policy
              </Link>
              . You retain ownership of all data you transmit through the Service.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">9. Intellectual Property</h2>
            <p>
              The Service, including its design, code, and branding, is owned by SlackPipes.
              You may not copy, modify, or reverse engineer any part of the Service.
              "Slack" is a trademark of Slack Technologies, Inc.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">10. Termination</h2>
            <p>
              We may suspend or terminate your access to the Service at any time for violation of these terms
              or for any other reason at our discretion. Upon termination, your right to use the Service
              ceases immediately.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">11. Limitation of Liability</h2>
            <p>
              To the maximum extent permitted by law, SlackPipes shall not be liable for any indirect,
              incidental, special, consequential, or punitive damages, or any loss of profits or revenues,
              whether incurred directly or indirectly.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">12. Changes to Terms</h2>
            <p>
              We may modify these terms at any time. Continued use of the Service after changes
              constitutes acceptance of the new terms.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mt-8 mb-4">13. Contact</h2>
            <p>
              For questions about these terms, contact us at{' '}
              <a href="mailto:support@slackpipes.com" className="text-[var(--color-orange)] hover:underline">
                support@slackpipes.com
              </a>
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
