import { Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';

export function Support() {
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
        <h1 className="text-3xl font-bold text-[var(--color-charcoal)] mb-8">Support</h1>

        <div className="bg-[var(--color-warm-white)] border border-[var(--color-border)] rounded-xl p-8 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center flex-shrink-0">
              <Mail className="w-6 h-6 text-orange-600" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-[var(--color-charcoal)] mb-2">Get in touch</h2>
              <p className="text-[var(--color-stone)] mb-4">
                Have a question, found a bug, or need help with your integration? We're here to help.
              </p>
              <a
                href="mailto:support@slackpipes.com"
                className="inline-flex items-center gap-2 text-lg text-[var(--color-orange)] hover:underline font-medium"
              >
                support@slackpipes.com
              </a>
            </div>
          </div>
        </div>

        <p className="mt-6 text-sm text-[var(--color-stone)]">
          We typically respond within 24 hours on business days.
        </p>
      </main>
    </div>
  );
}
