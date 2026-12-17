import { AddaDeiLogo } from '@/src/components/AddaDeiLogo';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { Link } from '@/src/lib/router';

const FOOTER_GROUPS = [
  {
    heading: 'Explore',
    links: [
      { label: 'Home', to: '/' },
      { label: 'Start chatting', to: '/chat' },
      { label: 'About', to: '/about' },
      { label: 'How it works', to: '/how-it-works' },
      { label: 'Safety', to: '/safety' },
    ],
  },
  {
    heading: 'Community',
    links: [
      { label: 'Community rules', to: '/community-rules' },
      { label: 'Support', to: '/support' },
      { label: 'Feedback', to: '/feedback' },
    ],
  },
  {
    heading: 'Legal',
    links: [
      { label: 'Privacy policy', to: '/privacy' },
      { label: 'Terms of service', to: '/terms' },
      { label: 'Cookie policy', to: '/cookies' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface pb-safe">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 lg:gap-12">
          <div className="md:col-span-5">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg pr-1 font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap"
            >
              <AddaDeiLogo variant="badge" className="h-8 w-8 shrink-0" />
              <span>Adda Dei</span>
            </Link>
            <p className="mt-3 max-w-[36ch] text-[15px] leading-relaxed text-muted">
              Anonymous, text-only one-to-one chats for adults. Built for Bangladesh first, open
              worldwide.
            </p>
            <div className="mt-5">
              <ThemeToggle variant="segmented" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            {FOOTER_GROUPS.map((group) => (
              <div key={group.heading}>
                <h2 className="m-0 font-display text-sm font-semibold text-ink">
                  {group.heading}
                </h2>
                <ul className="mt-3 space-y-1 p-0 list-none">
                  {group.links.map((link) => (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        className="inline-flex min-h-[40px] items-center text-[15px] text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-line pt-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <p className="m-0">© 2026 [OPERATOR NAME] · Adda Dei</p>
          <p className="m-0">Adults 18+ only · Text-only · No accounts required</p>
        </div>
      </div>
    </footer>
  );
}
