import { AddaDeiLogo } from '@/src/components/AddaDeiLogo';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { Link } from '@/src/lib/router';

export function SiteHeader() {
  return (
    <header className="w-full border-b border-line bg-canvas pt-safe">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="inline-flex min-h-[48px] items-center gap-2.5 rounded-lg pr-1 font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 sm:text-xl"
        >
          <AddaDeiLogo variant="badge" className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
          <span>Adda Dei</span>
        </Link>

        <ThemeToggle variant="inline" />
      </div>
    </header>
  );
}
