import { AddaDeiLogo } from '@/src/components/AddaDeiLogo';
import { Link, useRouter } from '@/src/lib/router';

const FOOTER_COLUMNS = [
  {
    heading: 'Adda Dei',
    links: [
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
  const { pathname } = useRouter();
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-line bg-surface pb-safe">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-12">
          {FOOTER_COLUMNS.map((column) => (
            <div key={column.heading}>
              <h2 className="m-0 font-display text-base font-bold text-ink">{column.heading}</h2>
              <ul className="mt-3 m-0 flex list-none flex-col p-0">
                {column.links.map((link) => {
                  const isCurrent = pathname === link.to;
                  return (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={`inline-flex min-h-[48px] min-w-[44px] items-center text-base underline-offset-4 transition-colors ${
                          isCurrent
                            ? 'font-semibold text-terracotta-text underline decoration-terracotta-text'
                            : 'text-muted hover:text-ink hover:underline'
                        }`}
                      >
                        {link.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          <div>
            <Link
              to="/"
              aria-current={pathname === '/' ? 'page' : undefined}
              className="inline-flex min-h-[48px] items-center gap-2.5 rounded-lg pr-1 font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap"
            >
              <AddaDeiLogo variant="badge" className="h-8 w-8 shrink-0" />
              <span>Adda Dei</span>
            </Link>
            <p className="mt-3 m-0 max-w-[30ch] text-base leading-relaxed text-muted">
              Calm, anonymous text-only chats for adults.
            </p>
            <p className="mt-2 m-0 text-base text-muted">Only for people 18+</p>
            <p className="mt-2 m-0 text-base text-muted">© {currentYear} Adda Dei</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
