import { ArrowRight, ExternalLink, Phone } from 'lucide-react';
import { PageShell } from '@/src/components/PageShell';
import { Link } from '@/src/lib/router';

const AUTOMATED_GUARDS = [
  {
    title: 'Automatic contact masking',
    body: 'Phone numbers (9–15 digits, including +880/01 formats), web links, email addresses, and social media handles are automatically replaced with *** before delivery. Short numbers like ages, years, and emergency 999 stay readable.',
  },
  {
    title: 'Three-language word filters',
    body: 'Our server checks messages in Bangla, Banglish, and English. Severe or explicit language is blocked before delivery and triggers warnings, cooldowns, or bans on repeat offenses. Milder offensive wording is tracked for safety scoring.',
  },
  {
    title: 'Spam & bot protection',
    body: 'Per-connection and per-IP rate limits, a short wait before the first message in a new chat, and hidden honeypot fields slow automated flooding. Sending the same flagged message across 5 different chats leads to escalating cooldowns (1 hour, 1 hour, 6 hours, 12 hours).',
  },
  {
    title: '18+ underage reminders',
    body: 'If a message suggests someone may be under 18, the sender receives a clear age reminder, the message is not delivered, and only that single flagged message is held temporarily in server memory.',
  },
];

const USER_CONTROLS = [
  {
    title: 'Report a chat',
    body: 'Pick a reason—Underage or unsafe, Abuse or harassment, Spam or scam, or Bot or AI. Reporting immediately ends the chat, logs up to the last 50 messages for review, and finds you someone else. You also have 60 seconds after a partner leaves to report that recent chat.',
  },
  {
    title: 'Block a stranger',
    body: 'Blocking ends the conversation right away and keeps that pair apart in server memory using a one-way SHA-256 hashed pair identifier.',
  },
  {
    title: 'Separate matching for repeat offenders',
    body: 'Sessions receiving multiple reports from distinct people or repeated blocked messages are temporarily restricted so they are only matched with other restricted sessions, not the general queue.',
  },
];

const STAY_SAFE_TIPS = [
  'Never share your full name, phone number, home address, school, workplace, or banking details with a stranger.',
  'Be cautious if someone asks you to move to another app or pushes for personal photos—Adda Dei masks contact details for a reason.',
  'Remember that you never owe anyone an explanation. Tap Next twice or Leave at any second if a conversation feels off.',
  'If something feels seriously unsafe, report it right away so the last 50 messages are logged for review.',
];

export function SafetyPage() {
  return (
    <PageShell
      eyebrow="Safety"
      title="Built for calm, respectful conversations."
      lead="Safety checks run quietly on the server to reduce spam, harassment, and privacy leaks—without saving ordinary chats as permanent logs."
      jumpLinks={[
        { href: '#protections', label: 'Automated guards' },
        { href: '#report-block', label: 'Reporting & blocking' },
        { href: '#crisis-help', label: 'Crisis support' },
        { href: '#tips', label: 'Staying safe' },
      ]}
    >
      <div className="space-y-12">
        <section id="protections" className="scroll-mt-24">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            What happens automatically
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-8 border-t border-line pt-6 sm:grid-cols-2">
            {AUTOMATED_GUARDS.map((item) => (
              <div key={item.title}>
                <h3 className="m-0 font-display text-lg font-bold text-ink">{item.title}</h3>
                <p className="mt-2 m-0 text-base leading-relaxed text-muted">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section
          id="report-block"
          className="scroll-mt-24 rounded-2xl border border-line bg-surface p-6 sm:p-8"
        >
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Reporting &amp; blocking
          </h2>
          <p className="mt-2 m-0 text-base leading-relaxed text-muted">
            Normal live chats stay strictly in server memory and are deleted when you leave. The
            only time chat text is recorded is when a user submits a report (logging up to the last
            50 messages for review) or when a safety rule flags a single risky message in server
            memory.
          </p>
          <div className="mt-6 space-y-5 border-t border-line pt-6">
            {USER_CONTROLS.map((item) => (
              <div key={item.title}>
                <h3 className="m-0 font-display text-base font-bold text-ink">{item.title}</h3>
                <p className="mt-1.5 m-0 text-base leading-relaxed text-muted">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section
          id="crisis-help"
          className="scroll-mt-24 rounded-2xl border border-leaf/35 bg-leaf-soft p-6 sm:p-8"
        >
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Real help in tough moments
          </h2>
          <p className="mt-2 m-0 text-base leading-relaxed text-ink">
            If a message mentions self-harm or suicide, Adda Dei holds it privately instead of
            sending it and shows a support popup immediately—without punishing the sender as abuse.
          </p>

          <div className="mt-5 divide-y divide-leaf/25 rounded-xl border border-leaf/25 bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
              <div className="min-w-0">
                <p className="m-0 font-display text-base font-bold text-ink">
                  Emergency services (999)
                </p>
                <p className="m-0 text-base text-muted">
                  Bangladesh national emergency helpline, available 24/7.
                </p>
              </div>
              <a
                href="tel:999"
                className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl bg-leaf px-5 py-2.5 text-base font-semibold text-[#FFFDF8] transition-opacity hover:opacity-90 whitespace-nowrap"
              >
                <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Call 999</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
              <div className="min-w-0">
                <p className="m-0 font-display text-base font-bold text-ink">Kaan Pete Roi</p>
                <p className="m-0 text-base text-muted">
                  Free, confidential emotional support helpline in Bangladesh.
                </p>
              </div>
              <a
                href="https://kaanpeteroi.org"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl border border-line bg-canvas px-5 py-2.5 text-base font-semibold text-ink transition-colors hover:bg-canvas-subtle whitespace-nowrap"
              >
                <span>kaanpeteroi.org</span>
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            </div>

            <div className="px-4 py-4">
              <p className="m-0 font-display text-base font-bold text-ink">Outside Bangladesh?</p>
              <p className="mt-0.5 m-0 text-base leading-relaxed text-muted">
                Please contact your local emergency number, a trusted doctor, or someone close to
                you who can stay with you.
              </p>
            </div>
          </div>
        </section>

        <section id="tips" className="scroll-mt-24">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Practical tips for staying safe
          </h2>
          <ul className="mt-4 m-0 list-disc space-y-2.5 pl-5 text-base leading-relaxed text-muted">
            {STAY_SAFE_TIPS.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-5">
            <Link
              to="/community-rules"
              className="inline-flex min-h-[48px] items-center gap-1.5 text-base font-semibold text-ink underline-offset-4 hover:text-terracotta-text hover:underline"
            >
              <span>Read community rules</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
            <Link
              to="/privacy"
              className="inline-flex min-h-[48px] items-center gap-1.5 text-base font-semibold text-ink underline-offset-4 hover:text-terracotta-text hover:underline"
            >
              <span>Read privacy policy</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
