import { useEffect } from 'react';
import { pruneExpiredBlocks } from '@/src/lib/blocked-users';
import { RouterProvider, useRouter } from '@/src/lib/router';
import { pruneExpiredSavedChats } from '@/src/lib/saved-chats';
import { applyClientSeo } from '@/src/lib/seo';
import { ThemeProvider } from '@/src/lib/theme';
import { AboutPage } from '@/src/pages/AboutPage';
import { BannedPage } from '@/src/pages/BannedPage';
import { ChatPage } from '@/src/pages/ChatPage';
import { CommunityRulesPage } from '@/src/pages/CommunityRulesPage';
import { HomePage } from '@/src/pages/HomePage';
import { HowItWorksPage } from '@/src/pages/HowItWorksPage';
import { CookiesPage, PrivacyPage, TermsPage } from '@/src/pages/LegalPages';
import { NotFoundPage } from '@/src/pages/NotFoundPage';
import { SafetyPage } from '@/src/pages/SafetyPage';
import { FeedbackPage, SupportPage } from '@/src/pages/SupportFeedbackPages';

function AppRoutes() {
  const { pathname } = useRouter();

  useEffect(() => {
    applyClientSeo(pathname);
  }, [pathname]);

  if (pathname === '/') {
    return <HomePage />;
  }

  if (pathname === '/chat') {
    return <ChatPage />;
  }

  if (pathname === '/banned') {
    return <BannedPage />;
  }

  if (pathname === '/about') {
    return <AboutPage />;
  }

  if (pathname === '/how-it-works') {
    return <HowItWorksPage />;
  }

  if (pathname === '/safety') {
    return <SafetyPage />;
  }

  if (pathname === '/community-rules') {
    return <CommunityRulesPage />;
  }

  if (pathname === '/privacy') {
    return <PrivacyPage />;
  }

  if (pathname === '/terms') {
    return <TermsPage />;
  }

  if (pathname === '/cookies') {
    return <CookiesPage />;
  }

  if (pathname === '/support') {
    return <SupportPage />;
  }

  if (pathname === '/feedback') {
    return <FeedbackPage />;
  }

  return <NotFoundPage />;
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
