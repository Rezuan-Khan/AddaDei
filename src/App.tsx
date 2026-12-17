import { useEffect } from 'react';
import { RouterProvider, useRouter } from '@/src/lib/router';
import { ThemeProvider } from '@/src/lib/theme';
import { recordAnonymousVisitOnce } from '@/src/lib/visit-tracker';
import { AdminLoginPage } from '@/src/pages/admin/AdminLoginPage';
import { AdminShell } from '@/src/pages/admin/AdminShell';
import { BannedPage } from '@/src/pages/BannedPage';
import { ChatPage } from '@/src/pages/ChatPage';
import { HomePage } from '@/src/pages/HomePage';
import { NotFoundPage } from '@/src/pages/NotFoundPage';
import { UPCOMING_ROUTES, UpcomingPage } from '@/src/pages/UpcomingPage';

function AppRoutes() {
  const { pathname } = useRouter();
  const upcoming = UPCOMING_ROUTES[pathname];

  useEffect(() => {
    recordAnonymousVisitOnce();
  }, []);

  useEffect(() => {
    if (pathname === '/') {
      document.title = 'Adda Dei — Anonymous 1-to-1 Text Chat for Adults';
    } else if (pathname === '/chat') {
      document.title = 'Chat — Adda Dei';
    } else if (pathname === '/banned') {
      document.title = 'Access paused — Adda Dei';
    } else if (pathname === '/admin/login') {
      document.title = 'Admin sign in — Adda Dei';
    } else if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      document.title = 'Admin — Adda Dei';
    } else if (upcoming) {
      document.title = `${upcoming.title} — Adda Dei`;
    } else {
      document.title = 'Page not found — Adda Dei';
    }
  }, [pathname, upcoming]);

  if (pathname === '/') {
    return <HomePage />;
  }

  if (pathname === '/chat') {
    return <ChatPage />;
  }

  if (pathname === '/banned') {
    return <BannedPage />;
  }

  if (pathname === '/admin/login') {
    return <AdminLoginPage />;
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return <AdminShell />;
  }

  if (upcoming) {
    return <UpcomingPage info={upcoming} />;
  }

  return <NotFoundPage />;
}

export default function App() {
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
