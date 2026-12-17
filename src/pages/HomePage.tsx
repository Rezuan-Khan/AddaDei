import { useState } from 'react';
import { ArrowRight, RotateCw } from 'lucide-react';
import { ClinkingCups } from '@/src/components/ClinkingCups';
import { FaqAccordion, type FaqItem } from '@/src/components/FaqAccordion';
import { SafeImage } from '@/src/components/SafeImage';
import { SiteFooter } from '@/src/components/SiteFooter';
import { SiteHeader } from '@/src/components/SiteHeader';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { Link } from '@/src/lib/router';

const HERO_IMAGE = '/src/assets/images/hero_tea_stall_1797517678175.jpg';
const SAFETY_IMAGE = '/src/assets/images/safety_evening_table_1797517678296.jpg';

const CORE_POINTS = [
  {
    title: 'No signup',
    body: 'Open the site, confirm you are 18 or older, and join a chat. No email address, phone number, password, or profile.',
  },
  {
    title: 'Temporary chats',
    body: 'Live messages stay strictly in server memory while you are connected. Ordinary chats are never written to a database or log.',
  },
  {
    title: 'Deleted when you leave',
    body: 'Tap Leave or switch to the next person and the conversation clears immediately from your screen and from active memory.',
  },
];

const STEPS = [
  {
    number: '01',
    title: 'Confirm age 18+ and pick your region',
    body: 'Accept the community rules and choose either "Only Bangladesh" or "Anyone worldwide" before joining the queue.',
  },
  {
    number: '02',
    title: 'Wait for the two cups to clink',
    body: 'We pair you one-to-one with another real person waiting in the queue. You can cancel at any second while waiting.',
  },
  {
    number: '03',
    title: 'Write in Bangla, Banglish, or English',
    body: 'Send plain text messages, react with emoji, and see when a message is read. If you are in different countries, only the flag and country name appear.',
  },
  {
    number: '04',
    title: 'Move on or leave anytime',
    body: 'Tap Next twice to confirm before switching, or leave whenever you want. Every conversation is strictly one-off with a stranger.',
  },
];

const SAFETY_TIPS = [
  {
    title: 'Personal details masked automatically',
    body: 'Phone numbers, web links, email addresses, and social handles are replaced with *** before a message is delivered.',
  },
  {
    title: 'Word filters across three languages',
    body: 'Severe or explicit words in Bangla, Banglish, and English are blocked; repeated abuse leads to cooldowns, separate matching, or bans.',
  },
  {
    title: 'Report or block with one decision',
    body: 'Reporting ends the chat, sends only the last 50 messages for human review, and matches you elsewhere. Blocking keeps a pair apart for 30 days.',
  },
  {
    title: 'Keep personal details to yourself',
    body: 'Never share your full name, home address, workplace, or financial details. You are always free to leave immediately without explaining why.',
  },
];

const RULES = [
  {
    title: 'Adults 18+ only',
    body: 'Anyone who appears to be under 18 is reminded of the age rule and that message is flagged for review.',
  },
  {
    title: 'Speak with basic respect',
    body: 'No harassment, hate speech, threats, or unwanted sexual content. Keep it like a decent evening adda.',
  },
  {
    title: 'No spam, scams, or bots',
    body: 'Repeated messages, promotions, and automated accounts trigger rate limits and escalating cooldowns.',
  },
  {
    title: 'Real support in tough moments',
    body: 'If a message suggests self-harm or suicide, a private popup shares 999 and Kaan Pete Roi right away.',
  },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'saved-messages',
    question: 'Are my chat messages saved anywhere?',
    answer:
      'Normal messages stay only in server memory while your conversation is active and are never written to a database or log. The only exceptions are when someone files a report (up to the last 50 messages are kept temporarily for human review) or when a single message triggers a safety or underage check. Expired records are deleted automatically.',
  },
  {
    id: 'no-account',
    question: 'Do I need an account or an app to use Adda Dei?',
    answer:
      'No. Adda Dei works directly in your mobile, tablet, or desktop browser. You do not need to create a profile, share an email, or install anything.',
  },
  {
    id: 'bangladesh-or-worldwide',
    question: 'Can I match only with people in Bangladesh?',
    answer:
      'Yes. Right before entering the queue, choose "Only Bangladesh" or "Anyone worldwide". When two people are in different countries, only the country flag and country name are shown—never a city, street, or IP address.',
  },
  {
    id: 'languages',
    question: 'Which languages can I type in?',
    answer:
      'Type naturally in Bangla script (বাংলা), Banglish, or English—or mix them in the same sentence. The typography is built specifically to keep both Bangla and Latin text clear on every screen.',
  },
  {
    id: 'text-only',
    question: 'Why are there no photos, voice, video, or AI bots?',
    answer:
      'Keeping Adda Dei strictly text-only makes chats calmer, safer, and fast on mobile connections. There are no cameras, microphones, image uploads, games, or AI chatbots posing as real people.',
  },
  {
    id: 'refresh-recovery',
    question: 'What happens if I refresh the page during a chat?',
    answer:
      'Your browser keeps the active conversation in temporary session storage for up to 2 minutes, and the server holds your place briefly—10 seconds after closing a tab, or up to 2 minutes after a dropped connection—so a quick signal dip does not cut off a good talk.',
  },
];

export function HomePage() {
  const [clinkKey, setClinkKey] = useState(0);

  const handleReplayClink = () => {
    setClinkKey((prev) => prev + 1);
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink">
      <SiteHeader />

      <main id="main-content" className="flex-1">
        {/* 1. Hero */}
        <section className="mx-auto max-w-6xl px-4 pt-6 pb-14 sm:px-6 sm:pt-8 lg:px-8 lg:pt-10 lg:pb-20">
          <div className="mb-5 flex items-center justify-between gap-4">
            <p className="m-0 text-sm text-muted">
              Adults 18+ <span aria-hidden="true" className="mx-1.5 text-line-strong">·</span>{' '}
              Bangla, Banglish &amp; English{' '}
              <span aria-hidden="true" className="mx-1.5 text-line-strong">·</span> Bangladesh &amp;
              worldwide
            </p>
            <ThemeToggle variant="inline" className="hidden md:inline-flex" />
          </div>

          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <h1 className="m-0 font-display text-[clamp(2.25rem,4.1vw,3.75rem)] font-bold leading-[1.06] tracking-tight text-balance text-ink">
                Talk to one stranger, like an evening at the tea stall.
              </h1>

              <p className="mt-5 max-w-[50ch] text-base leading-relaxed text-muted sm:text-lg">
                Adda Dei pairs you with one random adult for a calm, text-only conversation. Built
                for Bangladesh first and open worldwide—no accounts, no cameras, no voice, no bots.
              </p>

              <p lang="bn" className="mt-3 m-0 text-base font-medium text-ink sm:text-[17px]">
                গল্প হোক নিঃসংকোচে — কোনো অ্যাকাউন্ট ছাড়াই।
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to="/chat"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-marigold px-7 py-3 text-base font-semibold text-marigold-ink shadow-[var(--shadow-soft)] transition-colors hover:bg-marigold-hover whitespace-nowrap"
                >
                  <span>Start chatting</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
                <Link
                  to="/#how-it-works"
                  className="inline-flex min-h-[44px] items-center px-2 text-base font-semibold text-ink underline-offset-4 transition-colors hover:text-terracotta-text hover:underline whitespace-nowrap"
                >
                  See how it works
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-soft)]">
                <div className="relative aspect-[4/3] overflow-hidden bg-canvas-subtle lg:min-h-[300px] lg:flex-1 lg:aspect-auto">
                  <SafeImage
                    src={HERO_IMAGE}
                    alt="Two steaming clay cups of tea resting on a weathered wooden tea-stall bench at dusk with warm evening lights behind"
                    fallbackLabel="Evening tea-stall adda"
                    priority
                    className="h-full w-full object-cover object-center"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3.5 sm:px-5 sm:py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <ClinkingCups
                      key={clinkKey}
                      mode="once"
                      className="h-12 w-20 shrink-0 sm:h-14 sm:w-24"
                      label="Matching preview: two tea cups slide together and clink"
                    />
                    <div className="min-w-0">
                      <p className="m-0 font-display text-sm font-semibold text-ink">
                        Matching moment
                      </p>
                      <p className="m-0 text-sm text-muted">
                        Two cups clink while we find your chat.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleReplayClink}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-canvas-subtle whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCw className="h-4 w-4 shrink-0 text-terracotta-text" aria-hidden="true" />
                    <span>Replay</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Three core points */}
          <div className="mt-12 grid grid-cols-1 gap-8 border-t border-line pt-8 md:mt-16 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line lg:pt-10">
            {CORE_POINTS.map((point, index) => {
              const padClass =
                index === 0 ? 'md:pr-8' : index === 1 ? 'md:px-8' : 'md:pl-8';
              return (
                <div key={point.title} className={padClass}>
                  <h2 className="m-0 font-display text-lg font-bold text-ink">{point.title}</h2>
                  <p className="mt-2 m-0 max-w-[38ch] text-[15px] leading-relaxed text-muted">
                    {point.body}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. How it works */}
        <section
          id="how-it-works"
          className="scroll-mt-20 border-t border-line bg-canvas py-16 lg:py-24"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:px-8">
            <div className="lg:col-span-5">
              <div className="lg:sticky lg:top-24">
                <p className="m-0 text-sm font-semibold text-terracotta-text">How it works</p>
                <h2 className="mt-2 m-0 font-display text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-tight tracking-tight text-balance text-ink">
                  Four quiet steps from opening the door to saying goodnight.
                </h2>
                <p className="mt-4 max-w-[42ch] text-[15px] leading-relaxed text-muted sm:text-base">
                  Everything happens right in the browser with clear confirmations so you never lose
                  a good conversation by accident.
                </p>
                <p className="mt-6 border-t border-line pt-4 text-sm leading-relaxed text-muted">
                  On desktop, press <span className="font-semibold text-ink">Enter</span> to send,{' '}
                  <span className="font-semibold text-ink">Shift + Enter</span> for a new line, and{' '}
                  <span className="font-semibold text-ink">Esc</span> twice to move to the next
                  person.
                </p>
              </div>
            </div>

            <ol className="m-0 list-none divide-y divide-line border-y border-line p-0 lg:col-span-7">
              {STEPS.map((step) => (
                <li
                  key={step.number}
                  className="grid grid-cols-1 gap-2 py-6 sm:grid-cols-12 sm:gap-6 sm:py-7"
                >
                  <span className="font-display text-sm font-bold tabular-nums text-terracotta-text sm:col-span-2 sm:pt-1">
                    {step.number}
                  </span>
                  <div className="sm:col-span-10">
                    <h3 className="m-0 font-display text-lg font-bold text-ink sm:text-xl">
                      {step.title}
                    </h3>
                    <p className="mt-2 m-0 max-w-[54ch] text-[15px] leading-relaxed text-muted sm:text-base">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 3. Safety tips & rules */}
        <section
          id="safety"
          className="scroll-mt-20 border-y border-line bg-surface py-16 lg:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="flex flex-col justify-center lg:col-span-6">
                <p className="m-0 text-sm font-semibold text-leaf-text">Safety first</p>
                <h2 className="mt-2 m-0 font-display text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-tight tracking-tight text-balance text-ink">
                  Warm conversation works best with steady guardrails.
                </h2>
                <p className="mt-4 max-w-[48ch] text-[15px] leading-relaxed text-muted sm:text-base">
                  Every safety check is built to protect your privacy and cut down abuse on the
                  server—without turning normal, everyday chats into stored logs.
                </p>
                <div className="mt-6">
                  <Link
                    to="/safety"
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold text-leaf-text underline-offset-4 transition-colors hover:underline"
                  >
                    <span>Read full safety notes</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full overflow-hidden rounded-2xl border border-line bg-canvas-subtle">
                  <SafeImage
                    src={SAFETY_IMAGE}
                    alt="A single steaming clay tea cup on a saucer beside a warmly glowing brass lamp on a quiet wooden veranda table at dusk"
                    fallbackLabel="Calm, respectful evening space"
                    className="aspect-[4/3] h-full w-full object-cover object-center"
                  />
                </div>
              </div>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-x-10 gap-y-8 border-t border-line pt-10 sm:grid-cols-2 lg:mt-14">
              {SAFETY_TIPS.map((tip) => (
                <div key={tip.title}>
                  <h3 className="m-0 font-display text-lg font-bold text-ink">{tip.title}</h3>
                  <p className="mt-2 m-0 max-w-[50ch] text-[15px] leading-relaxed text-muted">
                    {tip.body}
                  </p>
                </div>
              ))}
            </div>

            <div
              id="rules"
              className="scroll-mt-24 mt-12 rounded-2xl border border-line bg-canvas p-6 sm:p-8 lg:mt-14"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
                <h3 className="m-0 font-display text-xl font-bold text-ink">
                  Community rules at a glance
                </h3>
                <Link
                  to="/community-rules"
                  className="inline-flex min-h-[44px] items-center text-sm font-semibold text-terracotta-text underline-offset-4 hover:underline whitespace-nowrap"
                >
                  Full community rules
                </Link>
              </div>
              <div className="mt-5 grid grid-cols-1 gap-6 border-t border-line pt-6 sm:grid-cols-2 lg:grid-cols-4">
                {RULES.map((rule) => (
                  <div key={rule.title}>
                    <h4 className="m-0 font-display text-base font-bold text-ink">{rule.title}</h4>
                    <p className="mt-1.5 m-0 text-sm leading-relaxed text-muted">{rule.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 4. FAQ */}
        <section id="faq" className="scroll-mt-20 bg-canvas py-16 lg:py-24">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:px-8">
            <div className="lg:col-span-4">
              <p className="m-0 text-sm font-semibold text-terracotta-text">Questions</p>
              <h2 className="mt-2 m-0 font-display text-[clamp(1.75rem,3vw,2.25rem)] font-bold leading-tight tracking-tight text-balance text-ink">
                Straight answers before you pull up a chair.
              </h2>
              <p className="mt-3 max-w-[36ch] text-[15px] leading-relaxed text-muted">
                Need to report an issue, suggest a feature, or ask something else? Visit our{' '}
                <Link
                  to="/support"
                  className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:text-terracotta-text hover:decoration-terracotta-text"
                >
                  support page
                </Link>
                .
              </p>
            </div>
            <div className="lg:col-span-8">
              <FaqAccordion items={FAQ_ITEMS} />
            </div>
          </div>
        </section>

        {/* 5. Closing invitation (optional lower-page ad slot will mount below in Phase 7 when configured) */}
        <section className="border-t border-line bg-canvas-subtle py-16 lg:py-20">
          <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center sm:px-6">
            <h2 className="m-0 font-display text-[clamp(1.75rem,3.2vw,2.6rem)] font-bold leading-tight tracking-tight text-balance text-ink">
              Ready for a quiet conversation?
            </h2>
            <p className="mt-3 max-w-[44ch] text-base leading-relaxed text-muted">
              Adults 18+ only. Text-only, temporary, and free to leave whenever you like.
            </p>
            <div className="mt-7">
              <Link
                to="/chat"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-marigold px-8 py-3 text-base font-semibold text-marigold-ink shadow-[var(--shadow-soft)] transition-colors hover:bg-marigold-hover whitespace-nowrap"
              >
                <span>Start chatting</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
