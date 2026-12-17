import { useState } from 'react';
import { Menu } from 'lucide-react';
import { AddaDeiLogo } from '@/src/components/AddaDeiLogo';
import { BottomSheet } from '@/src/components/BottomSheet';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { Link } from '@/src/lib/router';

const NAV_LINKS = [
  { label: 'How it works', to: '/#how-it-works' },
  { label: 'Safety', to: '/#safety' },
  { label: 'Rules', to: '/#rules' },
  { label: 'FAQ', to: '/#faq' },
];

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-canvas pt-safe">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 md:gap-8 lg:px-8">
          {/* Zone 1: Brand mark and single-line wordmark */}
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg pr-1 font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 sm:text-xl"
          >
            <AddaDeiLogo variant="badge" className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
            <span>Adda Dei</span>
          </Link>

          {/* Zone 2: Primary navigation links (desktop) */}
          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-[15px] font-medium text-muted md:flex"
          >
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="inline-flex min-h-[44px] items-center rounded-md px-1 underline-offset-4 transition-colors hover:text-ink hover:underline whitespace-nowrap shrink-0"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Zone 3: Primary action (+ mobile bottom-sheet menu trigger) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              to="/chat"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-marigold px-3.5 py-2 text-sm font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap shrink-0 sm:px-5 sm:text-[15px]"
            >
              Start chatting
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={menuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface text-ink transition-colors hover:bg-surface-hover md:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <BottomSheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
        <nav aria-label="Mobile navigation" className="flex flex-col divide-y divide-line">
          <Link
            to="/"
            onClick={() => setMenuOpen(false)}
            className="flex min-h-[48px] items-center text-base font-medium text-ink transition-colors hover:text-terracotta-text"
          >
            Home
          </Link>
          {NAV_LINKS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMenuOpen(false)}
              className="flex min-h-[48px] items-center text-base font-medium text-ink transition-colors hover:text-terracotta-text"
            >
              {item.label}
            </Link>
          ))}
          <Link
            to="/support"
            onClick={() => setMenuOpen(false)}
            className="flex min-h-[48px] items-center text-base font-medium text-ink transition-colors hover:text-terracotta-text"
          >
            Support
          </Link>
        </nav>

        <div className="mt-5 flex items-center justify-between gap-4 border-t border-line pt-4">
          <span className="text-sm font-medium text-muted">Appearance</span>
          <ThemeToggle variant="segmented" />
        </div>

        <div className="mt-5">
          <Link
            to="/chat"
            onClick={() => setMenuOpen(false)}
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-marigold px-5 py-3 text-base font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover"
          >
            Start chatting
          </Link>
        </div>
      </BottomSheet>
    </>
  );
}
