import { ArrowRight } from 'lucide-react';
import { PageShell } from '@/src/components/PageShell';
import { Link } from '@/src/lib/router';

const MUST_FOLLOW = [
  {
    title: '1. Adults 18+ only',
    body: 'You must be at least 18 years old to use Adda Dei. Do not misrepresent your age, encourage minors to join, or engage in any conversation involving underage safety risks. If someone states they are under 18, end the chat immediately and submit a report.',
  },
  {
    title: '2. Treat strangers with basic respect',
    body: 'No harassment, bullying, threats, hate speech, slurs, or unwanted sexual messages. Healthy disagreement about cricket, films, or everyday life is welcome during an adda; cruelty, intimidation, and abuse are never allowed.',
  },
  {
    title: '3. No scams, spam, or promotions',
    body: 'Do not advertise products, promote channels, send repeated copy-paste messages, solicit money or mobile banking transfers, share phishing links, or impersonate staff, friends, or public figures.',
  },
  {
    title: '4. No bots or automated scripts',
    body: 'Do not connect bots, scrapers, AI auto-responders, or bulk-messaging tools to Adda Dei. Repeated automated behavior triggers server rate limits, message delays, cooldowns, and bans.',
  },
  {
    title: '5. Protect privacy—yours and theirs',
    body: 'Do not share anyone’s personal details, phone numbers, email addresses, home or campus addresses, or private information. Respect someone’s boundary immediately if they prefer not to discuss a personal topic or choose to leave.',
  },
  {
    title: '6. Nothing illegal or harmful',
    body: 'Do not use Adda Dei to plan or promote illegal activity, violence, blackmail, fraud, self-harm encouragement, or non-consensual content. Serious threats and safety violations are logged upon report for review.',
  },
];

const OUTCOMES = [
  {
    level: 'Warning',
    detail: 'Shown inside the chat for early rule slips or multiple reports before stronger limits apply.',
  },
  {
    level: 'Restricted matching',
    detail: 'Repeated reports or blocked language can temporarily match an offender only with other restricted sessions, keeping the main queue calm.',
  },
  {
    level: 'Temporary cooldown or ban',
    detail: 'Escalating limits from 15 minutes or 1 hour up to 24 hours, 7 days, or 30 days depending on severity and recent activity.',
  },
  {
    level: 'Permanent ban',
    detail: 'Reserved for severe safety violations such as underage risks, persistent harassment, threats, or repeated attempts to evade active restrictions.',
  },
];

export function CommunityRulesPage() {
  return (
    <PageShell
      eyebrow="Community rules"
      title="Keep it like a decent evening adda."
      lead="These rules apply to every conversation on Adda Dei. Confirming you are 18+ and pressing Start chatting means you agree to follow them."
    >
      <div className="space-y-12">
        <section>
          <ol className="m-0 list-none divide-y divide-line border-y border-line p-0">
            {MUST_FOLLOW.map((rule) => (
              <li key={rule.title} className="py-5 sm:py-6">
                <h2 className="m-0 font-display text-xl font-bold text-ink">{rule.title}</h2>
                <p className="mt-2 m-0 text-base leading-relaxed text-muted">{rule.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="space-y-4">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            When to walk away or report
          </h2>
          <p className="m-0 text-base leading-relaxed text-muted">
            You never owe a stranger an explanation or a long goodbye. If a chat feels pushy,
            uncomfortable, repetitive, or simply dull, tap Next twice to switch immediately or press
            Leave to step out. Reserve the Report button for real rule violations such as underage
            safety risks, harassment, threats, spam, scams, or automated bots so safety signals stay
            meaningful and clear.
          </p>
          <p className="m-0 text-base leading-relaxed text-muted">
            If someone appears to be in distress or mentions self-harm, Adda Dei privately shows
            999 and Kaan Pete Roi crisis support resources to help them reach real people right
            away without treating a cry for help as ordinary abuse.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <h2 className="m-0 font-display text-xl font-bold text-ink">
            What happens when rules are broken
          </h2>
          <p className="mt-2 m-0 text-base leading-relaxed text-muted">
            Enforcement uses automatic in-memory safety checks, contact masking, rate limits, and
            logged reports of up to the last 50 messages for review.
          </p>
          <dl className="mt-5 m-0 divide-y divide-line border-t border-line">
            {OUTCOMES.map((item) => (
              <div
                key={item.level}
                className="grid grid-cols-1 gap-1 py-4 sm:grid-cols-12 sm:gap-4"
              >
                <dt className="font-display text-base font-bold text-ink sm:col-span-4">
                  {item.level}
                </dt>
                <dd className="m-0 text-base leading-relaxed text-muted sm:col-span-8">
                  {item.detail}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="rounded-2xl border border-line bg-canvas-subtle p-6 sm:p-8">
          <h2 className="m-0 font-display text-xl font-bold text-ink">
            Think a restriction was a mistake?
          </h2>
          <p className="mt-2 m-0 text-base leading-relaxed text-muted">
            Every active ban or cooldown comes with a Ban ID (for example,{' '}
            <span className="font-mono text-base text-ink">AD-1A2B3-4C5D6</span>). You can submit
            one appeal per Ban ID from the access-paused page while the temporary restriction record
            is active in server memory.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
            <Link
              to="/banned"
              className="inline-flex min-h-[48px] items-center gap-1.5 text-base font-semibold text-terracotta-text underline-offset-4 hover:underline"
            >
              <span>Go to ban status &amp; appeal</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
            <Link
              to="/terms"
              className="inline-flex min-h-[48px] items-center gap-1.5 text-base font-semibold text-ink underline-offset-4 hover:text-terracotta-text hover:underline"
            >
              <span>Read terms of service</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
