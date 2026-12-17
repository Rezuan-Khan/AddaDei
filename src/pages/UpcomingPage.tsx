import { ArrowLeft } from 'lucide-react';
import { SiteFooter } from '@/src/components/SiteFooter';
import { SiteHeader } from '@/src/components/SiteHeader';
import { Link } from '@/src/lib/router';

export interface UpcomingRouteInfo {
  title: string;
  phase: string;
  summary: string;
  anchorTo?: string;
  anchorLabel?: string;
}

export const UPCOMING_ROUTES: Record<string, UpcomingRouteInfo> = {
  '/about': {
    title: 'About Adda Dei',
    phase: 'Phase 6',
    summary:
      'Our story, design values, and why Adda Dei stays anonymous and text-only will be published here.',
  },
  '/how-it-works': {
    title: 'How it works',
    phase: 'Phase 6',
    summary: 'The dedicated walkthrough covering matching, reconnects, and chat controls arrives here.',
    anchorTo: '/#how-it-works',
    anchorLabel: 'View steps on the home page',
  },
  '/safety': {
    title: 'Safety',
    phase: 'Phase 6',
    summary:
      'Detailed documentation of message masking, reporting, blocking, and crisis support resources arrives here.',
    anchorTo: '/#safety',
    anchorLabel: 'View safety summary on the home page',
  },
  '/community-rules': {
    title: 'Community rules',
    phase: 'Phase 6',
    summary: 'The full code of conduct, moderation outcomes, and appeal process will be added here.',
    anchorTo: '/#rules',
    anchorLabel: 'View rules at a glance',
  },
  '/privacy': {
    title: 'Privacy policy',
    phase: 'Phase 6',
    summary:
      'The complete privacy policy covering retention windows (including up to the last 50 messages kept temporarily on submitted reports), hosting, Cloudflare, and advertising choices will be added here.',
  },
  '/terms': {
    title: 'Terms of service',
    phase: 'Phase 6',
    summary:
      'The full 18+ terms of service, prohibited behaviour, moderation terms, and Bangladesh governing law notice will be added here.',
  },
  '/cookies': {
    title: 'Cookie policy',
    phase: 'Phase 6',
    summary:
      'Clear details on browser storage, security cookies, and optional ad consent settings will be added here.',
  },
  '/support': {
    title: 'Support',
    phase: 'Phase 6',
    summary:
      'The full FAQ along with contact, feature request, and report forms will be published here.',
    anchorTo: '/#faq',
    anchorLabel: 'Read FAQ on the home page',
  },
  '/feedback': {
    title: 'Feedback',
    phase: 'Phase 6',
    summary: 'The feedback form for sharing ideas and bug reports arrives here.',
  },
};

export function UpcomingPage({ info }: { info: UpcomingRouteInfo }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink">
      <SiteHeader />
      <main
        id="main-content"
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-16 sm:px-6 lg:py-24"
      >
        <p className="m-0 text-sm font-semibold text-terracotta-text">Scheduled for {info.phase}</p>
        <h1 className="mt-2 m-0 font-display text-3xl font-bold tracking-tight text-balance text-ink sm:text-4xl">
          {info.title}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted">{info.summary}</p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-marigold px-5 py-2.5 text-sm font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
          {info.anchorTo && info.anchorLabel && (
            <Link
              to={info.anchorTo}
              className="inline-flex min-h-[44px] items-center px-2 text-sm font-semibold text-ink underline-offset-4 hover:text-terracotta-text hover:underline"
            >
              {info.anchorLabel}
            </Link>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
