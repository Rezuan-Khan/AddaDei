import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { SiteFooter } from '@/src/components/SiteFooter';
import { SiteHeader } from '@/src/components/SiteHeader';
import { Link } from '@/src/lib/router';

interface PageJumpLink {
  href: string;
  label: string;
}

interface PageShellProps {
  eyebrow: string;
  title: string;
  lead: string;
  meta?: string;
  jumpLinks?: PageJumpLink[];
  showCta?: boolean;
  ctaTitle?: string;
  ctaBody?: string;
  children: ReactNode;
}

export function PageShell({
  eyebrow,
  title,
  lead,
  meta,
  jumpLinks,
  showCta = true,
  ctaTitle = 'Ready for a quiet conversation?',
  ctaBody = 'Adults 18+ only. Text-only, temporary, and free to leave whenever you like.',
  children,
}: PageShellProps) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink">
      <SiteHeader />

      <main id="main-content" className="flex-1">
        <section className="border-b border-line bg-surface">
          <div className="mx-auto max-w-[720px] px-5 pt-10 pb-10 sm:px-6 sm:pt-14 sm:pb-12">
            <p className="m-0 text-base font-semibold text-terracotta-text">{eyebrow}</p>
            <h1 className="mt-2 m-0 font-display text-[clamp(2rem,4vw,2.75rem)] font-bold leading-[1.1] tracking-tight text-balance text-ink">
              {title}
            </h1>
            <p className="mt-4 m-0 text-base leading-relaxed text-muted sm:text-lg">{lead}</p>
            {meta ? <p className="mt-4 m-0 text-base font-medium text-muted">{meta}</p> : null}

            {jumpLinks && jumpLinks.length > 0 ? (
              <nav
                aria-label="On this page"
                className="mt-7 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-4"
              >
                {jumpLinks.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className="inline-flex min-h-[48px] min-w-[44px] items-center justify-center text-base font-semibold text-ink underline-offset-4 transition-colors hover:text-terracotta-text hover:underline"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            ) : null}
          </div>
        </section>

        <div className="mx-auto max-w-[720px] px-5 py-12 text-base leading-relaxed sm:px-6 sm:py-16">
          {children}
        </div>

        {showCta ? (
          <section className="border-t border-line bg-canvas-subtle py-14 sm:py-16">
            <div className="mx-auto flex max-w-[720px] flex-col items-center px-5 text-center sm:px-6">
              <h2 className="m-0 font-display text-[clamp(1.6rem,3vw,2.2rem)] font-bold leading-tight tracking-tight text-balance text-ink">
                {ctaTitle}
              </h2>
              <p className="mt-3 max-w-[46ch] text-base leading-relaxed text-muted">{ctaBody}</p>
              <div className="mt-7">
                <Link
                  to="/chat"
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-marigold px-8 py-3 text-base font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap"
                >
                  <span>Start chatting</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        ) : null}
      </main>

      <SiteFooter />
    </div>
  );
}
