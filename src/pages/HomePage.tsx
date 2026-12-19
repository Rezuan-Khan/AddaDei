import { ArrowRight } from 'lucide-react';
import { SiteFooter } from '@/src/components/SiteFooter';
import { SiteHeader } from '@/src/components/SiteHeader';
import { SteamCupMark } from '@/src/components/SteamCupMark';
import { Link } from '@/src/lib/router';

export function HomePage() {
  return (
    <div className="bg-canvas text-ink">
      {/* First screen: calm, centred, single focus */}
      <div className="flex min-h-[100dvh] flex-col">
        <SiteHeader />

        <main
          id="main-content"
          className="flex flex-1 flex-col items-center justify-center px-5 py-12 text-center sm:px-8"
        >
          <div className="adda-hero-fade flex w-full max-w-[680px] flex-col items-center">
            <SteamCupMark className="h-14 w-14 text-muted sm:h-16 sm:w-16" />

            <h1
              lang="bn"
              className="mt-6 m-0 font-display text-[clamp(2.1rem,6vw,3.85rem)] font-bold leading-[1.18] tracking-tight text-balance text-ink"
            >
              একজন অচেনা মানুষের সাথে আড্ডা দাও
            </h1>

            <p className="mt-4 m-0 text-base font-medium text-muted sm:text-lg">
              Text only. No signup.
            </p>

            <div className="mt-9">
              <Link
                to="/chat"
                className="inline-flex min-h-[54px] items-center justify-center gap-2.5 rounded-2xl bg-marigold px-9 py-3.5 text-lg font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap"
              >
                <span>Start chatting</span>
                <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
              </Link>
            </div>

            <ul className="mt-10 m-0 flex list-none flex-col items-center gap-2 p-0 text-base text-ink sm:flex-row sm:gap-5">
              <li>No signup</li>
              <li aria-hidden="true" className="hidden text-line-strong sm:inline">
                ·
              </li>
              <li>Temporary chats</li>
              <li aria-hidden="true" className="hidden text-line-strong sm:inline">
                ·
              </li>
              <li>18+ only</li>
            </ul>

            <p className="mt-6 m-0 max-w-[50ch] text-base leading-relaxed text-muted">
              Chats are deleted when you both leave. Only a reported chat is kept, for safety
              review.
            </p>

            <p className="mt-4 m-0 text-base leading-relaxed text-muted">
              By continuing you agree to our{' '}
              <Link
                to="/terms"
                className="inline-flex min-h-[48px] min-w-[44px] items-center justify-center font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-terracotta-text hover:decoration-terracotta-text"
              >
                Terms
              </Link>{' '}
              and{' '}
              <Link
                to="/privacy"
                className="inline-flex min-h-[48px] items-center font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-terracotta-text hover:decoration-terracotta-text"
              >
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </main>
      </div>

      {/* Footer sits calmly below the first screen */}
      <SiteFooter />
    </div>
  );
}
