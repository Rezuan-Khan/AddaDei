import { ArrowLeft } from 'lucide-react';
import { AddaDeiLogo } from '@/src/components/AddaDeiLogo';
import { SiteFooter } from '@/src/components/SiteFooter';
import { SiteHeader } from '@/src/components/SiteHeader';
import { Link } from '@/src/lib/router';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink">
      <SiteHeader />
      <main
        id="main-content"
        className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-16 text-center sm:px-6 lg:py-24"
      >
        <AddaDeiLogo variant="badge" className="h-16 w-16" />
        <p className="mt-6 m-0 font-display text-sm font-bold tabular-nums text-terracotta-text">
          404
        </p>
        <h1 className="mt-2 m-0 font-display text-3xl font-bold tracking-tight text-balance text-ink sm:text-4xl">
          This table is empty.
        </h1>
        <p className="mt-3 max-w-[38ch] text-base leading-relaxed text-muted">
          The page you asked for does not exist or has moved. Head back to the front bench to start
          a fresh chat.
        </p>
        <div className="mt-8">
          <Link
            to="/"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-marigold px-6 py-3 text-base font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
