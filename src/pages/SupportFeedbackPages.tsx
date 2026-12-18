import { Flag, LifeBuoy, MessageSquareHeart, ShieldAlert } from 'lucide-react';
import { SUPPORT_FAQ } from '@/shared/seo';
import { FaqAccordion } from '@/src/components/FaqAccordion';
import { PageShell } from '@/src/components/PageShell';
import { SubmissionForm } from '@/src/components/SubmissionForm';
import { Link } from '@/src/lib/router';

export function SupportPage() {
  return (
    <PageShell
      eyebrow="Support & FAQ"
      title="How can we help?"
      lead="Find quick answers below, send a support message or feature request, report a safety issue, or appeal a ban if your access was paused."
      jumpLinks={[
        { href: '#faq', label: 'FAQ' },
        { href: '#contact', label: 'Contact form' },
        { href: '#report', label: 'Report an issue' },
        { href: '#appeals', label: 'Ban appeals' },
      ]}
    >
      <div className="space-y-14">
        <section id="faq" className="scroll-mt-24 space-y-5">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Frequently asked questions
          </h2>
          <FaqAccordion items={SUPPORT_FAQ} />
        </section>

        <section id="contact" className="scroll-mt-24 space-y-4">
          <div className="flex items-center gap-2.5">
            <LifeBuoy className="h-5 w-5 shrink-0 text-terracotta-text" aria-hidden="true" />
            <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
              Contact us
            </h2>
          </div>
          <p className="m-0 text-base leading-relaxed text-muted">
            Tell us about a technical bug, connection problem, question, or feature idea for Adda
            Dei. Never paste private passwords or sensitive personal details into this form.
          </p>
          <SubmissionForm
            idPrefix="support"
            defaultType="support"
            allowedTypes={['support', 'feature_request', 'feedback']}
            heading="Contact the Adda Dei team"
            description="Submissions are held temporarily in server memory and may reset when the server restarts."
          />
          <p className="m-0 text-base text-muted">
            Direct email: <strong className="text-ink">[CONTACT EMAIL]</strong>
          </p>
        </section>

        <section id="report" className="scroll-mt-24 space-y-4">
          <div className="flex items-center gap-2.5">
            <Flag className="h-5 w-5 shrink-0 text-terracotta-text" aria-hidden="true" />
            <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
              Report a safety issue
            </h2>
          </div>
          <p className="m-0 text-base leading-relaxed text-muted">
            For abuse during a live conversation, always use the Report button inside the chat menu
            so up to the last 50 messages are attached automatically and you are matched elsewhere
            right away. Use the form below to report a recurring scam pattern, underage concern,
            harassment issue, or broken safety filter outside an active chat.
          </p>
          <SubmissionForm
            idPrefix="report"
            defaultType="support"
            allowedTypes={['support']}
            heading="Submit a safety report"
            description="Share the time, approximate details, and what happened. Do not include your own phone number or home address."
          />
        </section>

        <section
          id="appeals"
          className="scroll-mt-24 rounded-2xl border border-line bg-surface p-6 sm:p-7"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="mt-1 h-5 w-5 shrink-0 text-terracotta-text"
              aria-hidden="true"
            />
            <div className="space-y-3">
              <h2 className="m-0 font-display text-xl font-bold text-ink">
                Was your access paused or banned?
              </h2>
              <p className="m-0 text-base leading-relaxed text-muted">
                Please do not send ban appeals through the general contact form. Open the Access
                paused page so your appeal attaches cleanly to your Ban ID.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  to="/banned"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-line-strong bg-canvas px-5 py-2.5 text-base font-semibold text-ink transition-colors hover:bg-canvas-subtle"
                >
                  Open ban appeal page
                </Link>
                <Link
                  to="/safety"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl px-3 py-2.5 text-base font-semibold text-terracotta-text underline-offset-4 hover:underline"
                >
                  Safety &amp; crisis help
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PageShell>
  );
}

export function FeedbackPage() {
  return (
    <PageShell
      eyebrow="Feedback"
      title="Share how Adda Dei feels"
      lead="Your notes help keep this quiet tea-stall chat warm, fast on mobile, and comfortable for Bangla, Banglish, and English speakers."
      showCta={false}
    >
      <div className="space-y-8">
        <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-5">
          <MessageSquareHeart
            className="mt-1 h-5 w-5 shrink-0 text-terracotta-text"
            aria-hidden="true"
          />
          <p className="m-0 text-base leading-relaxed text-muted">
            Ratings are completely optional and held only in temporary server memory alongside your
            message. You do not need to share your email unless you want a follow-up.
          </p>
        </div>

        <SubmissionForm
          idPrefix="feedback"
          defaultType="feedback"
          allowedTypes={['feedback']}
          heading="Send feedback"
          description="Tell us what you enjoyed or what we should improve next."
        />

        <p className="m-0 text-base text-muted">
          Running into a technical problem or have a feature request? Visit{' '}
          <Link
            to="/support"
            className="inline-flex min-h-[48px] items-center font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text"
          >
            Support &amp; FAQ
          </Link>
          . If your access is restricted, use the{' '}
          <Link
            to="/banned"
            className="inline-flex min-h-[48px] items-center font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text"
          >
            Access paused page
          </Link>
          .
        </p>
      </div>
    </PageShell>
  );
}
