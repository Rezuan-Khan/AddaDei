import { ArrowRight } from 'lucide-react';
import { ClinkingCups } from '@/src/components/ClinkingCups';
import { PageShell } from '@/src/components/PageShell';
import { Link } from '@/src/lib/router';

const VALUES = [
  {
    title: 'Built for Bangladesh first',
    body: 'Most anonymous chat sites treat Bangla as an afterthought. Adda Dei pairs Bricolage Grotesque with Hind Siliguri so বাংলা, Banglish, and English all read clearly on phones with everyday mobile data.',
  },
  {
    title: 'Strictly text-only',
    body: 'No cameras, no microphones, no image uploads, and no voice notes. Plain text keeps conversations lighter, calmer, faster to load on mobile networks, and far harder to abuse.',
  },
  {
    title: 'Stranger stays stranger',
    body: 'There are no user accounts, no public profiles, no friend lists, and no invite links. Every chat starts fresh, carries no social pressure, and disappears from active memory when you leave.',
  },
  {
    title: 'No bots pretending to be people',
    body: 'If nobody else is waiting in the queue right now, we let you keep waiting or cancel. We never pad online counts, publish fake testimonials, or slip AI chatbots into the queue.',
  },
];

const NEVER_INCLUDES = [
  'Accounts, usernames, phone numbers, or passwords for chatters',
  'Friends lists, follow systems, or permanent chat histories',
  'Voice calls, video streams, or photo and file uploads',
  'AI chatbots or fake profiles pretending to be real strangers',
  'Games, coins, tips, or paid chat upgrades',
];

export function AboutPage() {
  return (
    <PageShell
      eyebrow="About"
      title="A quiet corner for an evening adda."
      lead="Adda Dei is an anonymous, text-only one-to-one chat web app for adults 18 and older. Built with Bangladesh in mind and open to anyone worldwide."
    >
      <div className="space-y-12">
        <section className="space-y-4">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Why we built Adda Dei
          </h2>
          <p className="m-0 text-base leading-relaxed text-muted">
            Sometimes you simply want to talk through an evening thought with someone new—without
            creating a profile, scrolling a crowded feed, or performing for followers. In Bangladesh,
            that kind of easy, unplanned conversation happens at a neighborhood tea stall: pull up a
            wooden bench, talk for five minutes or an hour, laugh at a small observation, and head
            home when the cup is empty.
          </p>
          <p lang="bn" className="m-0 text-base font-medium leading-relaxed text-ink">
            সন্ধ্যার চায়ের দোকানের আড্ডার মতোই সহজ, পরিচ্ছন্ন আর ব্যক্তিগত একটা আলাপের জায়গা।
          </p>
          <p className="m-0 text-base leading-relaxed text-muted">
            We designed Adda Dei around that exact feeling. Warm surfaces instead of harsh neon,
            generous typography that renders Bangla naturally alongside English, steady automated
            guardrails on both send and receive, and live chats that travel through Supabase Realtime
            and vanish the moment a conversation ends. There is nothing to install, nothing to
            customize for strangers, and no algorithm trying to keep you hooked longer than you want
            to stay.
          </p>
        </section>

        <section className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:gap-8">
          <ClinkingCups
            mode="idle"
            className="h-20 w-32 shrink-0"
            label="Two steaming clay tea cups facing each other"
          />
          <div className="min-w-0">
            <h2 className="m-0 font-display text-lg font-bold text-ink">Two cups, one chat</h2>
            <p className="mt-1.5 m-0 text-base leading-relaxed text-muted">
              Our logo is two clay tea cups whose rising steam forms two speech bubbles. While you
              wait for a match, the cups slide together and clink—quietly signaling that another
              real adult has sat down at the table.
            </p>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Privacy by restraint
          </h2>
          <p className="m-0 text-base leading-relaxed text-muted">
            The simplest way to protect private conversations is not to collect them in the first
            place. Normal live messages travel through Supabase Realtime while both people are
            connected and are never stored in a database. Matching uses only a temporary waiting
            list that clears stale entries after 15 seconds. There is no signup form and no hidden
            archive of ordinary chats. Only when someone explicitly reports a conversation are up to
            the last 50 messages saved for safety review.
          </p>
          <p className="m-0 text-base leading-relaxed text-muted">
            Whether you choose to match only within Bangladesh or open your chat to adults around
            the world, the only location detail another person may ever see is a country name and
            flag when you are in different countries—never your city, street, or IP address.
          </p>
        </section>

        <section>
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            What guides every decision
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-8 border-t border-line pt-6 sm:grid-cols-2">
            {VALUES.map((item) => (
              <div key={item.title}>
                <h3 className="m-0 font-display text-lg font-bold text-ink">{item.title}</h3>
                <p className="mt-2 m-0 text-base leading-relaxed text-muted">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-canvas-subtle p-6 sm:p-8">
          <h2 className="m-0 font-display text-xl font-bold text-ink">
            What Adda Dei deliberately leaves out
          </h2>
          <ul className="mt-4 m-0 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted">
            {NEVER_INCLUDES.map((entry) => (
              <li key={entry}>{entry}</li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4">
            <Link
              to="/how-it-works"
              className="inline-flex min-h-[48px] items-center gap-1.5 text-base font-semibold text-ink underline-offset-4 hover:text-terracotta-text hover:underline"
            >
              <span>See how it works</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
            <Link
              to="/safety"
              className="inline-flex min-h-[48px] items-center gap-1.5 text-base font-semibold text-leaf-text underline-offset-4 hover:underline"
            >
              <span>Read how safety works</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
            <Link
              to="/privacy"
              className="inline-flex min-h-[48px] items-center gap-1.5 text-base font-semibold text-ink underline-offset-4 hover:text-terracotta-text hover:underline"
            >
              <span>Read the privacy policy</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
