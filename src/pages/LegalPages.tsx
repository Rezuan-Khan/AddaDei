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
    where: 'Server memory only',
    period: 'Deleted immediately when the chat ends',
  },
  {
    data: 'Reported chat context (up to the last 50 messages)',
    where: 'Server log line & temporary server memory',
    period: 'Logged for review; in-memory copy expires on TTL, cap, or restart',
  },
  {
    data: 'Rate limits, spam trackers & single flagged messages',
    where: 'Server memory only',
    period: 'Cleared automatically on TTL expiry, size cap, or restart',
  },
  {
    data: 'Blocks (SHA-256 hashed device pair) & safety records',
    where: 'Server memory only',
    period: 'Temporary TTL in memory; resets when the server restarts',
  },
  {
    data: 'Bans, appeals, feedback, support & feature requests',
    where: 'Server memory only',
    period: 'Temporary TTL in memory; resets when the server restarts',
  },
];

export function PrivacyPage() {
  return (
    <PageShell
      eyebrow="Privacy Policy"
      title="Privacy on Adda Dei"
      lead="Adda Dei is built so ordinary conversations stay strictly in server memory and disappear when you leave. There are no user accounts and no external database."
      meta={`${LAST_UPDATED} · Operated by [OPERATOR NAME]`}
      showCta={false}
      jumpLinks={[
        { href: '#not-collected', label: 'What we never collect' },
        { href: '#ephemeral-chats', label: 'Live chats' },
        { href: '#memory-and-reports', label: 'Memory & reports' },
        { href: '#security', label: 'Hashing & location' },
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
            Regular visitors do not create accounts. We do not ask for or collect your name, phone
            number, email address, password, date of birth, profile photo, contacts, voice audio,
            video, or GPS coordinates.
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
            Live chats stay in server memory
          </h2>
          <p className="m-0">
            Normal text messages stay only in active server memory while your 1-to-1 room is open.
            When either person presses Leave or Next, or when a reconnect window expires, the room
            and its messages are removed from memory. Normal chats are never written to a database
            or log file.
          </p>
          <p className="m-0">
            The only time chat messages are logged is when a participant files a report — in which
            case up to the last 50 messages of that chat are written as a structured log entry for
            review — or held briefly in memory if an automated safety rule flags a single message.
          </p>
          <p className="m-0">
            If you tap &ldquo;Save chat on this phone&rdquo;, that copy stays only in your
            browser&rsquo;s local storage (up to 5 saves per day), is never sent to our server, and
            is deleted automatically after 24 hours.
          </p>
        </section>

        <section id="memory-and-reports" className="scroll-mt-24 space-y-4">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Temporary server memory and logged reports
          </h2>
          <p className="m-0">
            Adda Dei runs without an external database. Blocks, bans, cooldowns, appeals, and form
            submissions are held only in server memory with automatic expiry and size caps, and may
            reset whenever the server restarts.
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
            Hashing, bot protection, and country display
          </h2>
          <ul className="m-0 list-disc space-y-2 pl-5">
            <li>
              <strong className="text-ink">One-way SHA-256 hashing:</strong> Device IDs and IP
              addresses used for in-memory rate limits, blocks, bans, or logged reports are hashed
              with SHA-256 before use. Raw IP addresses are never logged.
            </li>
            <li>
              <strong className="text-ink">Lightweight spam limits:</strong> Per-connection and
              per-IP rate limits, a brief delay before the first message in a new chat, hidden
              honeypot fields, and cooldowns slow down automated spam without invasive checks.
            </li>
            <li>
              <strong className="text-ink">Country code only:</strong> When matching people in
              different countries, we inspect request headers (such as <code>CF-IPCountry</code>)
              or a local IP-to-country lookup only to read a two-letter country code (for example{' '}
              <code>BD</code>). We do not store cities, street addresses, or exact locations.
            </li>
          </ul>
        </section>

        <section id="third-parties" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            Hosting and advertising
          </h2>
          <p className="m-0">
            Adda Dei runs on cloud hosting infrastructure that processes standard HTTP and WebSocket
            traffic to deliver the service. Hosting logs may temporarily record reported chats
            (up to the last 50 messages) for safety review.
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
            <li>Disrupt, scrape, reverse engineer, or overload the server or socket gateway.</li>
          </ul>
        </section>

        <section id="moderation" className="scroll-mt-24 space-y-3">
          <h2 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
            4. Safety limits, bans, and appeals
          </h2>
          <p className="m-0">
            To protect users, we apply automated filters, rate limits, cooldowns, and logged reports
            (up to the last 50 messages) for review. We may warn a user, restrict matching, end a
            flagged chat, or apply a temporary or permanent restriction in server memory.
          </p>
          <p className="m-0">
            If you believe a ban was issued by mistake, you may submit an appeal from the{' '}
            <Link to="/banned" className="font-semibold text-ink underline underline-offset-4 hover:text-terracotta-text">
              Access paused page
            </Link>{' '}
            while the restriction is active in memory.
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
    purpose: 'Saves chat display preferences such as sound, typing indicator, and country badge.',
    duration: 'Until you clear browser data',
  },
  {
    name: 'adda_dei_device_id',
    kind: 'localStorage',
    purpose: 'Random ID hashed with SHA-256 on the server for in-memory blocks and bans.',
    duration: 'Until you clear browser data',
  },
  {
    name: 'adda_dei_session_token',
    kind: 'sessionStorage',
    purpose: 'Allows your current tab to reconnect cleanly after a brief network drop.',
    duration: 'Current browser tab only',
  },
  {
    name: 'adda_dei_active_chat',
    kind: 'sessionStorage',
    purpose: 'Temporary snapshot of an active chat to restore it smoothly on quick page refresh.',
    duration: 'Up to 2 minutes / current tab',
  },
  {
    name: 'adda_dei_gate_pref',
    kind: 'sessionStorage',
    purpose: 'Remembers your 18+ confirmation and region choice for the current tab.',
    duration: 'Current browser tab only',
  },
  {
    name: 'adda_dei_cached_ban',
    kind: 'sessionStorage',
    purpose: 'Caches your restriction notice so /banned renders cleanly without extra requests.',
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
            When you chat with a stranger, the temporary connection uses a short-lived token kept
            inside your browser tab&apos;s <code>sessionStorage</code> rather than a cookie. Closing
            that tab removes the session token automatically without leaving a trail across other
            tabs or websites you visit later.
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
            <code>sessionStorage</code> immediately removes any temporary chat recovery snapshot
            and your tab&apos;s 18+ confirmation preference. Clearing <code>localStorage</code>{' '}
            resets your light or dark theme preference, chat display settings, and random device
            identifier.
          </p>
          <p className="m-0">
            If you prefer not to keep any preferences between visits, you can open Adda Dei in a
            private or incognito browser window. In private mode, your browser discards all local
            storage automatically as soon as you close the window. Please note that clearing site
            data does not bypass an active server-side ban or rate limit while it remains in server
            memory.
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
