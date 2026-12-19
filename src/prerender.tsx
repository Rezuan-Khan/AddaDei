import { renderToString } from 'react-dom/server';
import {
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_PATH,
  INDEXABLE_ROUTES,
  PRODUCTION_SITE_URL,
  buildJsonLd,
  resolveRouteSeo,
} from '@/shared/seo';
import { RouterProvider } from '@/src/lib/router';
import { ThemeProvider } from '@/src/lib/theme';
import { AboutPage } from '@/src/pages/AboutPage';
import { CommunityRulesPage } from '@/src/pages/CommunityRulesPage';
import { HomePage } from '@/src/pages/HomePage';
import { HowItWorksPage } from '@/src/pages/HowItWorksPage';
import { CookiesPage, PrivacyPage, TermsPage } from '@/src/pages/LegalPages';
import { NotFoundPage } from '@/src/pages/NotFoundPage';
import { SafetyPage } from '@/src/pages/SafetyPage';
import { FeedbackPage, SupportPage } from '@/src/pages/SupportFeedbackPages';

export {
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_PATH,
  INDEXABLE_ROUTES,
  PRODUCTION_SITE_URL,
  buildJsonLd,
  resolveRouteSeo,
};

function renderPage(pathname: string) {
  switch (pathname) {
    case '/':
      return <HomePage />;
    case '/about':
      return <AboutPage />;
    case '/how-it-works':
      return <HowItWorksPage />;
    case '/safety':
      return <SafetyPage />;
    case '/community-rules':
      return <CommunityRulesPage />;
    case '/privacy':
      return <PrivacyPage />;
    case '/terms':
      return <TermsPage />;
    case '/cookies':
      return <CookiesPage />;
    case '/support':
      return <SupportPage />;
    case '/feedback':
      return <FeedbackPage />;
    default:
      return <NotFoundPage />;
  }
}

export function renderRoute(pathname: string): string {
  return renderToString(
    <ThemeProvider>
      <RouterProvider initialPath={pathname}>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        {renderPage(pathname)}
      </RouterProvider>
    </ThemeProvider>,
  );
}
