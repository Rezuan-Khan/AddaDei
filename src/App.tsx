import { Suspense, lazy, useEffect } from 'react';
import { pruneExpiredBlocks } from '@/src/lib/blocked-users';
import { RouterProvider, useRouter } from '@/src/lib/router';
import { pruneExpiredSavedChats } from '@/src/lib/saved-chats';
import { applyClientSeo } from '@/src/lib/seo';
import { ThemeProvider } from '@/src/lib/theme';
import { HomePage } from '@/src/pages/HomePage';

const AboutPage = lazy(() =>
  import('@/src/pages/AboutPage').then((m) => ({ default: m.AboutPage })),
);
const BannedPage = lazy(() =>
  import('@/src/pages/BannedPage').then((m) => ({ default: m.BannedPage })),
);
const ChatPage = lazy(() =>
  import('@/src/pages/ChatPage').then((m) => ({ default: m.ChatPage })),
);
const CommunityRulesPage = lazy(() =>
  import('@/src/pages/CommunityRulesPage').then((m) => ({ default: m.CommunityRulesPage })),
);
const HowItWorksPage = lazy(() =>
  import('@/src/pages/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage })),
);
const CookiesPage = lazy(() =>
  import('@/src/pages/LegalPages').then((m) => ({ default: m.CookiesPage })),
);
const PrivacyPage = lazy(() =>
  import('@/src/pages/LegalPages').then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = lazy(() =>
  import('@/src/pages/LegalPages').then((m) => ({ default: m.TermsPage })),
);
const NotFoundPage = lazy(() =>
  import('@/src/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const SafetyPage = lazy(() =>
  import('@/src/pages/SafetyPage').then((m) => ({ default: m.SafetyPage })),
);
const FeedbackPage = lazy(() =>
  import('@/src/pages/SupportFeedbackPages').then((m) => ({ default: m.FeedbackPage })),
);
const SupportPage = lazy(() =>
  import('@/src/pages/SupportFeedbackPages').then((m) => ({ default: m.SupportPage })),
);

function RouteFallback() {
  return <div className="min-h-[100dvh] bg-canvas" aria-busy="true" />;
}

function AppRoutes() {
  const { pathname } = useRouter();

  useEffect(() => {
    applyClientSeo(pathname);
  }, [pathname]);

  if (pathname === '/') {
    return <HomePage />;
  }

  let page = <NotFoundPage />;
  if (pathname === '/chat') {
    page = <ChatPage />;
  } else if (pathname === '/banned') {
    page = <BannedPage />;
  } else if (pathname === '/about') {
    page = <AboutPage />;
  } else if (pathname === '/how-it-works') {
    page = <HowItWorksPage />;
  } else if (pathname === '/safety') {
    page = <SafetyPage />;
  } else if (pathname === '/community-rules') {
    page = <CommunityRulesPage />;
  } else if (pathname === '/privacy') {
    page = <PrivacyPage />;
  } else if (pathname === '/terms') {
    page = <TermsPage />;
  } else if (pathname === '/cookies') {
    page = <CookiesPage />;
  } else if (pathname === '/support') {
    page = <SupportPage />;
  } else if (pathname === '/feedback') {
    page = <FeedbackPage />;
  }

  return <Suspense fallback={<RouteFallback />}>{page}</Suspense>;
}

export default function App() {
  useEffect(() => {
    pruneExpiredSavedChats();
    pruneExpiredBlocks();
  }, []);

  return (
    <ThemeProvider>
      <RouterProvider>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <AppRoutes />
      </RouterProvider>
    </ThemeProvider>
  );
}
