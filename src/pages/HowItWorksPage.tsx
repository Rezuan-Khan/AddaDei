import { ArrowRight } from 'lucide-react';
import { PageShell } from '@/src/components/PageShell';
import { Link } from '@/src/lib/router';

const STEPS = [
  {
    number: '01',
    title: 'Confirm you are 18+ and accept the rules',
    body: 'Before joining the queue, confirm that you are an adult aged 18 or older and agree to follow the community rules. No email, phone number, or account is required.',
  },
  {
    number: '02',
    title: 'Pick your matching region',
    body: 'Choose "Only Bangladesh" to meet people connecting from Bangladesh, or "Anyone worldwide" to meet adults anywhere. You can also adjust your preference while waiting.',
  },
  {
    number: '03',
    title: 'Wait for a live match',
    body: 'While waiting, two tea cups clink gently (respecting your device’s reduced-motion setting). As soon as another compatible adult is ready, the server pairs you one-to-one. You can cancel anytime.',
  },
  {
    number: '04',
    title: 'Chat in Bangla, Banglish, or English',
    body: 'Send plain text messages up to 1,000 characters, add quick emoji reactions, and see when the other person has read your message. If you are in different countries, only the country flag and country name are shown.',
  },
  {
    number: '05',
    title: 'Switch safely or leave whenever you want',
    body: 'Tap Next twice to confirm before moving to someone new, so you never skip a great conversation by mistake. Use Report or Block inside the chat menu if anything feels uncomfortable.',
  },
];

const CONTROLS = [
  {
    action: 'Send message',
    detail: 'Press Enter on desktop or tap the send button on mobile.',
  },
  {
    action: 'New line',
    detail: 'Press Shift + Enter to add a line break inside a message.',
  },
  {
    action: 'Next stranger',
    detail: 'Tap Next twice (or press Esc twice on desktop) to confirm and match again.',
  },
  {
    action: 'Emoji reaction',
    detail: 'Hover or tap a message to react with 👍, ❤️, 😂, 😮, 🙏, or ☕.',
  },
  {
    action: 'Report or block',
    detail: 'Open the chat menu to report (ends the chat and logs up to the last 50 messages for review) or block (keeps you apart in server memory while active).',
  },
];

export function HowItWorksPage() {
  return (
    <PageShell
      eyebrow="How it works"
      title="Simple from the first tap to the last goodbye."
      lead="Adda Dei runs directly in your browser with no app download and no login. Here is everything that happens during a chat."
    >
      <div className="space-y-12">
        <section>
          <ol className="m-0 list-none divide-y divide-line border-y border-line p-0">
            {STEPS.map((step) => (
              <li
                key={step.number}
                className="grid grid-cols-1 gap-2 py-6 sm:grid-cols-12 sm:gap-6 sm:py-7"
              >
                <span className="font-display text-sm font-bold tabular-nums text-terracotta-text sm:col-span-2 sm:pt-1">
                  {step.number}
                </span>
                <div className="sm:col-span-10">
                  <h2 className="m-0 font-display text-xl font-bold text-ink">{step.title}</h2>
                  <p className="mt-2 m-0 text-base leading-relaxed text-muted">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <h2 className="m-0 font-display text-xl font-bold text-ink">
            Chat controls &amp; shortcuts
          </h2>
          <dl className="mt-5 m-0 divide-y divide-line border-t border-line">
            {CONTROLS.map((item) => (
              <div
                key={item.action}
                className="grid grid-cols-1 gap-1 py-4 sm:grid-cols-12 sm:gap-4"
              >
                <dt className="font-display text-base font-bold text-ink sm:col-span-4">
                  {item.action}
                </dt>
                <dd className="m-0 text-base leading-relaxed text-muted sm:col-span-8">
                  {item.detail}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="space-y-4">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Reconnects &amp; brief signal drops
          </h2>
          <p className="m-0 text-base leading-relaxed text-muted">
            Mobile networks drop for a few seconds all the time. If you refresh or briefly lose
            signal during a chat, your browser keeps the active conversation in temporary session
            storage for up to 2 minutes, and the server holds your seat so you can reconnect
            without starting over:
          </p>
          <ul className="m-0 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted">
            <li>
              <strong className="text-ink">Dropped connection:</strong> up to 2 minutes to come
              back before the room closes automatically.
            </li>
            <li>
              <strong className="text-ink">Closed tab or reloaded page:</strong> 10-second grace
              window so a quick refresh can resume the chat.
            </li>
            <li>
              <strong className="text-ink">Tap Leave or Next:</strong> ends immediately and clears
              the active chat from memory.
            </li>
          </ul>
          <p className="m-0 text-base leading-relaxed text-muted">
            Your chat partner sees a gentle notice when you are temporarily reconnecting, and the
            conversation ends cleanly if the timer runs out.
          </p>
        </section>

        <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-6">
          <Link
            to="/safety"
            className="inline-flex min-h-[48px] items-center gap-1.5 text-base font-semibold text-leaf-text underline-offset-4 hover:underline"
          >
            <span>Explore safety protections</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
          <Link
            to="/community-rules"
            className="inline-flex min-h-[48px] items-center gap-1.5 text-base font-semibold text-ink underline-offset-4 hover:text-terracotta-text hover:underline"
          >
            <span>Read community rules</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
