import { PageShell } from '@/src/components/PageShell';
import { Link } from '@/src/lib/router';

const LAST_UPDATED = 'Last updated: December 2026';

interface RetentionRow {
  data: string;
  where: string;
  period: string;
}

const RETENTION_ROWS: RetentionRow[] = [
  {
    data: 'Normal live chat messages',
    where: 'Supabase Realtime broadcast only',
    period: 'Never written to a database; gone when you leave',
  },
  {
    data: 'Waiting list entry (anonymous ID, scope, country code)',
    where: 'Supabase waiting table',
    period: 'Removed on match, cancel, or after 15 seconds inactive',
  },
  {
    data: 'Match record (paired room ID & claim status)',
    where: 'Supabase matches table',
    period: 'Cleaned up automatically after 1 day',
  },
  {
    data: 'Reported chat context (up to the last 50 messages)',
    where: 'Supabase reports table',
    period: 'Saved for safety review when a user submits a report',
  },
  {
    data: 'Blocked stranger IDs & optionally saved chats',
    where: 'Your browser localStorage only',
    period: 'Blocks expire after 30 days; saved chats after 24 hours',
  },
];

export function PrivacyPage() {
  return (
    <PageShell
      eyebrow="Privacy Policy"
      title="Privacy on Adda Dei"
      lead="Adda Dei is built so ordinary conversations travel through Supabase Realtime without being stored. Only a reported chat (last 50 messages) is saved for safety review."
      meta={`${LAST_UPDATED} · Operated by [OPERATOR NAME]`}
      showCta={false}
      jumpLinks={[
        { href: '#not-collected', label: 'What we never collect' },
        { href: '#ephemeral-chats', label: 'Live chats' },
        { href: '#memory-and-reports', label: 'Matching & reports' },
        { href: '#security', label: 'Safety & location' },
        { href: '#third-parties', label: 'Hosting & ads' },
        { href: '#contact', label: 'Contact' },
      ]}
    >
      <div className="space-y-12 text-base leading-relaxed text-muted">
        <section id="not-collected" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            What we do not collect
          </h2>
          <p className="m-0">
            Regular visitors do not create accounts or passwords. When you press Start chatting,
            Supabase issues an anonymous session ID behind the scenes. We never ask for your name,
            phone number, email address, date of birth, profile photo, contacts, voice audio, video,
            or GPS coordinates.
          </p>
          <p className="m-0">
            If you choose to leave an optional reply email on the{' '}
            <Link to="/support" className="font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text">
              Support
            </Link>{' '}
            or{' '}
            <Link to="/feedback" className="font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text">
              Feedback
            </Link>{' '}
            form, it is used only to respond to that message and is never linked to any chat.
          </p>
        </section>

        <section id="ephemeral-chats" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Live chats travel over Supabase Realtime
          </h2>
          <p className="m-0">
            Normal text messages travel directly through Supabase Realtime broadcast channels while
            your 1-to-1 room is open and are never stored in a database. When either person presses
            Leave or Next, or disconnects, the conversation ends and messages are cleared from the
            screen.
          </p>
          <p className="m-0">
            The only time chat messages are saved is when a participant submits a report — in which
            case up to the last 50 messages of that chat (plus the chosen reason) are stored in
            our Supabase reports table for safety review.
          </p>
          <p className="m-0">
            If you tap &ldquo;Save chat on this phone&rdquo;, that copy stays only in your
            browser&rsquo;s local storage (up to 5 saves per day), is never uploaded anywhere, and
            is deleted automatically after 24 hours.
          </p>
        </section>

        <section id="memory-and-reports" className="scroll-mt-24 space-y-4">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Temporary waiting list and saved reports
          </h2>
          <p className="m-0">
            Matching uses a temporary waiting list in Supabase containing only your anonymous
            session ID, region preference (world or Bangladesh), optional two-letter country code,
            and timestamps. Stale waiting rows are deleted after 15 seconds, and match rows are
            cleaned up after 1 day. Normal messages are never written to any table.
          </p>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-canvas-subtle">
                  <th scope="col" className="px-4 py-3 font-semibold text-ink">
                    Record type
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-ink">
                    Where it lives
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-ink">
                    Lifecycle
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {RETENTION_ROWS.map((row) => (
                  <tr key={row.data}>
                    <td className="px-4 py-3 font-medium text-ink">{row.data}</td>
                    <td className="px-4 py-3 text-muted">{row.where}</td>
                    <td className="px-4 py-3 text-muted">{row.period}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="security" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Anonymous sessions, safety filters, and country display
          </h2>
          <ul className="m-0 list-disc space-y-2 pl-5">
            <li>
              <strong className="text-ink">Row-level security:</strong> Clients have no direct read
              or write access to the waiting list or matches tables. Pairing happens inside a
              restricted database function, and authenticated anonymous users can only insert their
              own reports.
            </li>
            <li>
              <strong className="text-ink">Send and receive safety checks:</strong> Phone numbers,
              links, email addresses, and social handles are masked automatically, severe wording is
              blocked in Bangla, Banglish, and English, and message rate limits slow spam on both
              sides of the chat.
            </li>
            <li>
              <strong className="text-ink">Country code only:</strong> A lightweight country
              endpoint reads only the two-letter country header (such as <code>BD</code>) provided
              by the hosting network. We do not store cities, street addresses, or exact locations.
            </li>
          </ul>
        </section>

        <section id="third-parties" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Hosting and advertising
          </h2>
          <p className="m-0">
            Adda Dei is hosted as a static site on Vercel and uses Supabase for anonymous sign-in,
            the temporary waiting list, Realtime message delivery, and saved reports (up to the
            last 50 messages when a user submits a report).
          </p>
          <p className="m-0">
            Third-party advertising scripts are not currently loaded on Adda Dei. If Google
            advertising is enabled on public pages in the future, Google may use cookies to serve
            and measure ads in accordance with its own privacy policy, and ads will never appear
            inside active chats.
          </p>
        </section>

        <section id="contact" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Questions and privacy requests
          </h2>
          <p className="m-0">
            Adda Dei is operated by <strong className="text-ink">[OPERATOR NAME]</strong>. Because
            we do not create accounts or tie normal chats to identities, we generally cannot look up
            past conversations. For privacy questions, data removal inquiries regarding a support
            email you sent, or ban appeals, contact{' '}
            <strong className="text-ink">[CONTACT EMAIL]</strong> or use the{' '}
            <Link to="/support" className="font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text">
              Support page
            </Link>
            . For bans, please use the appeal form on the{' '}
            <Link to="/banned" className="font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text">
              Access paused page
            </Link>
            .
          </p>
          <p className="m-0 text-sm">
            See also our{' '}
            <Link to="/cookies" className="font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text">
              Cookie &amp; Storage Policy
            </Link>{' '}
            and{' '}
            <Link to="/terms" className="font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text">
              Terms of Use
            </Link>
            .
          </p>
        </section>
      </div>
    </PageShell>
  );
}

export function TermsPage() {
  return (
    <PageShell
      eyebrow="Terms of Use"
      title="Terms for using Adda Dei"
      lead="These terms govern your use of Adda Dei. By entering a chat or using this site, you confirm that you are at least 18 years old and agree to follow these rules."
      meta={`${LAST_UPDATED} · Operated by [OPERATOR NAME]`}
      showCta={false}
      jumpLinks={[
        { href: '#eligibility', label: 'Eligibility' },
        { href: '#service', label: 'The service' },
        { href: '#conduct', label: 'Prohibited conduct' },
        { href: '#moderation', label: 'Moderation & bans' },
        { href: '#liability', label: 'Disclaimers & liability' },
        { href: '#law', label: 'Governing law' },
      ]}
    >
      <div className="space-y-12 text-base leading-relaxed text-muted">
        <section id="eligibility" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            1. Eligibility (18+ only)
          </h2>
          <p className="m-0">
            Adda Dei is strictly for adults aged 18 or older. If you are under 18, you must leave
            immediately and may not use the matching service. You may not misrepresent your age.
          </p>
        </section>

        <section id="service" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            2. Anonymous, text-only service
          </h2>
          <p className="m-0">
            Adda Dei pairs two random adults for a temporary, text-only conversation. There are no
            accounts, friend lists, voice calls, video streams, file transfers, or image uploads.
            Conversations are not recorded for normal users and cannot be recovered once ended.
          </p>
        </section>

        <section id="conduct" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            3. Prohibited conduct
          </h2>
          <p className="m-0">
            When using Adda Dei, you must follow our{' '}
            <Link
              to="/community-rules"
              className="font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text"
            >
              Community Rules
            </Link>{' '}
            and applicable laws. You agree not to:
          </p>
          <ul className="m-0 list-disc space-y-2 pl-5">
            <li>Use the service if you are under 18 or ask anyone under 18 to chat.</li>
            <li>Harass, threaten, impersonate, extort, or engage in hate speech against anyone.</li>
            <li>Share sexually explicit harassment, illegal content, or self-harm encouragement.</li>
            <li>Post or solicit phone numbers, passwords, payment details, or private addresses.</li>
            <li>Send spam, scams, phishing links, unsolicited advertisements, or run bots/AI scripts.</li>
            <li>Attempt to bypass bans, rate limits, or word filters.</li>
            <li>Disrupt, scrape, reverse engineer, or overload the hosting or Realtime service.</li>
          </ul>
        </section>

        <section id="moderation" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            4. Safety limits, reports, and blocking
          </h2>
          <p className="m-0">
            To protect users, Adda Dei runs automated safety filters, contact masking, rate limits,
            and spam cooldowns on both send and receive. When a chat is reported, up to the last 50
            messages are saved for safety review. Blocking keeps a stranger&rsquo;s anonymous ID in
            your browser&rsquo;s local storage for 30 days so you are not matched again.
          </p>
          <p className="m-0">
            If you need help or believe a safety decision should be reviewed, contact us from the{' '}
            <Link to="/support" className="font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text">
              Support page
            </Link>
            .
          </p>
        </section>

        <section id="ip" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            5. Intellectual property
          </h2>
          <p className="m-0">
            The Adda Dei name, tea-cup speech-bubble logo, illustrations, layout, and original code
            belong to <strong className="text-ink">[OPERATOR NAME]</strong>. You may not copy,
            republish, or claim them as your own without written permission.
          </p>
        </section>

        <section id="liability" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            6. Availability, disclaimers, and limitation of liability
          </h2>
          <p className="m-0">
            Adda Dei is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without
            warranties of uptime, uninterrupted matching, or accuracy. Strangers speak only for
            themselves; we cannot verify who a stranger is or guarantee what they type.
          </p>
          <p className="m-0">
            To the fullest extent permitted by law, <strong className="text-ink">[OPERATOR NAME]</strong>{' '}
            is not liable for indirect, incidental, or consequential damages arising from your use of
            the service or interactions with other users.
          </p>
        </section>

        <section id="law" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            7. Changes and governing law
          </h2>
          <p className="m-0">
            We may update these terms as Adda Dei evolves. The latest version and date will always
            be posted here; continuing to use the service after an update means you accept the
            revised terms.
          </p>
          <p className="m-0">
            These terms are governed by the laws of Bangladesh, without regard to conflict-of-law
            principles. For questions, contact <strong className="text-ink">[CONTACT EMAIL]</strong>{' '}
            or visit the{' '}
            <Link to="/support" className="font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text">
              Support page
            </Link>
            .
          </p>
        </section>
      </div>
    </PageShell>
  );
}

interface StorageRow {
  name: string;
  kind: string;
  purpose: string;
  duration: string;
}

const BROWSER_STORAGE_ROWS: StorageRow[] = [
  {
    name: 'adda_dei_theme',
    kind: 'localStorage',
    purpose: 'Remembers your light or dark theme preference.',
    duration: 'Until you clear browser data',
  },
  {
    name: 'adda_dei_settings',
    kind: 'localStorage',
    purpose: 'Saves chat display preferences such as sound, message alerts, and typing indicator.',
    duration: 'Until you clear browser data',
  },
  {
    name: 'adda_dei_saved_chats',
    kind: 'localStorage',
    purpose: 'Stores chats you explicitly tap "Save chat on this phone" on (max 5 per day).',
    duration: 'Deleted automatically after 24 hours',
  },
  {
    name: 'adda_dei_blocked_users',
    kind: 'localStorage',
    purpose: 'Stores anonymous IDs of strangers you blocked so matching skips them.',
    duration: 'Deleted automatically after 30 days',
  },
  {
    name: 'sb-*-auth-token',
    kind: 'localStorage',
    purpose: 'Keeps your anonymous Supabase session active between visits without an account.',
    duration: 'Until you clear browser data',
  },
  {
    name: 'adda_dei_gate_pref',
    kind: 'sessionStorage',
    purpose: 'Remembers your 18+ confirmation and region choice for the current tab.',
    duration: 'Current browser tab only',
  },
];

export function CookiesPage() {
  return (
    <PageShell
      eyebrow="Cookies & Storage"
      title="Cookies and browser storage"
      lead="Adda Dei sets no login or tracking cookies. We rely on minimal browser storage so your theme, settings, and temporary connections work smoothly."
      meta={LAST_UPDATED}
      showCta={false}
      jumpLinks={[
        { href: '#browser-storage', label: 'Browser storage' },
        { href: '#cookies', label: 'Cookies' },
        { href: '#ads-choice', label: 'Advertising choice' },
        { href: '#manage', label: 'How to clear data' },
      ]}
    >
      <div className="space-y-12 text-base leading-relaxed text-muted">
        <section id="browser-storage" className="scroll-mt-24 space-y-4">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Browser storage (localStorage &amp; sessionStorage)
          </h2>
          <p className="m-0">
            Unlike cookies, these values stay on your device unless your browser sends them during a
            chat session or safety check. None of them store your name, email, or chat history from
            previous conversations.
          </p>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full min-w-[580px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-canvas-subtle">
                  <th scope="col" className="px-4 py-3 font-semibold text-ink">
                    Key
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-ink">
                    Type
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-ink">
                    Purpose
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-ink">
                    Duration
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {BROWSER_STORAGE_ROWS.map((row) => (
                  <tr key={row.name}>
                    <td className="px-4 py-3 font-mono text-xs font-medium text-ink">
                      {row.name}
                    </td>
                    <td className="px-4 py-3 text-muted whitespace-nowrap">{row.kind}</td>
                    <td className="px-4 py-3 text-muted">{row.purpose}</td>
                    <td className="px-4 py-3 text-muted whitespace-nowrap">{row.duration}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="cookies" className="scroll-mt-24 space-y-4">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            First-party cookies
          </h2>
          <p className="m-0">
            Adda Dei does not set any first-party login, session, analytics, or cross-site tracking
            cookies. Because there are no user accounts, friend lists, or persistent profiles, there
            is no reason for us to drop tracking cookies on your browser when you read a page or
            join a chat.
          </p>
          <p className="m-0">
            When you start chatting, your anonymous Supabase session is stored locally in your
            browser&apos;s <code>localStorage</code> rather than a tracking cookie. No password,
            email address, or personal profile is attached to it.
          </p>
          <p className="m-0">
            We also avoid embedding social-media share widgets, third-party fonts loaded from
            external CDNs, or cross-site tracking scripts. Fonts are served directly with the
            app so your browser does not contact unrelated tracking networks just to read a page.
          </p>
        </section>

        <section id="ads-choice" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Advertising cookies
          </h2>
          <p className="m-0">
            Advertising is currently disabled by default when no AdSense client ID is configured in
            the app. No ad scripts or advertising cookies are loaded on the home page or inside
            active chats.
          </p>
          <p className="m-0">
            If Google advertising is enabled on public informational pages in the future, Google may
            use cookies or similar browser technologies to serve, cap, and measure ads in accordance
            with Google&apos;s own privacy policy. You can manage or limit ad personalization directly
            through your Google Account ad settings or your browser&apos;s cookie controls.
          </p>
        </section>

        <section id="manage" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Managing or clearing browser storage
          </h2>
          <p className="m-0">
            Every modern mobile and desktop browser lets you inspect or delete site data for Adda
            Dei at any time inside its Privacy, History, or Site Settings menu. Clearing{' '}
            <code>sessionStorage</code> immediately removes your tab&apos;s 18+ confirmation
            preference. Clearing <code>localStorage</code> resets your theme, chat settings, saved
            chats, blocked stranger list, and anonymous session ID.
          </p>
          <p className="m-0">
            If you prefer not to keep any preferences between visits, you can open Adda Dei in a
            private or incognito browser window. In private mode, your browser discards all local
            storage automatically as soon as you close the window.
          </p>
          <p className="m-0 text-base">
            Read more in our{' '}
            <Link to="/privacy" className="inline-flex min-h-[48px] items-center font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text">
              Privacy Policy
            </Link>{' '}
            or reach out via{' '}
            <Link to="/support" className="inline-flex min-h-[48px] items-center font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text">
              Support
            </Link>
            .
          </p>
        </section>
      </div>
    </PageShell>
  );
}
