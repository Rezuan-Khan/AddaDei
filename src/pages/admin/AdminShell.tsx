import { useCallback, useEffect, useState } from 'react';
import { AdminLayout, useNoIndexMeta } from '@/src/components/admin/AdminLayout';
import { adminFetch, type AdminAuthStatus } from '@/src/lib/admin-api';
import { useRouter } from '@/src/lib/router';
import { AdminAppealsPage } from '@/src/pages/admin/AdminAppealsPage';
import { AdminBansPage } from '@/src/pages/admin/AdminBansPage';
import { AdminDashboardPage } from '@/src/pages/admin/AdminDashboardPage';
import { AdminFlaggedPage } from '@/src/pages/admin/AdminFlaggedPage';
import { AdminInboxPage } from '@/src/pages/admin/AdminInboxPage';
import { AdminLogPage } from '@/src/pages/admin/AdminLogPage';
import { AdminPasswordPage } from '@/src/pages/admin/AdminPasswordPage';
import { AdminReportDetailPage, AdminReportsPage } from '@/src/pages/admin/AdminReportsPage';
import { AdminAnalyticsPage } from '@/src/pages/admin/AdminAnalyticsPage';
import { AdminWordsPage } from '@/src/pages/admin/AdminWordsPage';

export function AdminShell() {
  useNoIndexMeta();
  const { pathname, navigate } = useRouter();
  const [username, setUsername] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  const handleUnauthorized = useCallback(() => {
    setUsername(null);
    navigate('/admin/login', { replace: true });
  }, [navigate]);

  useEffect(() => {
    let active = true;
    adminFetch<AdminAuthStatus>('/auth/status')
      .then((status) => {
        if (!active) return;
        if (!status.authenticated || !status.username) {
          navigate('/admin/login', { replace: true });
          return;
        }
        setUsername(status.username);
        setChecking(false);
      })
      .catch(() => {
        if (!active) return;
        navigate('/admin/login', { replace: true });
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  if (checking || !username) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 text-sm text-muted">
        Checking admin session…
      </div>
    );
  }

  let content = <AdminDashboardPage onUnauthorized={handleUnauthorized} />;
  if (pathname === '/admin/reports') {
    content = <AdminReportsPage onUnauthorized={handleUnauthorized} />;
  } else if (pathname.startsWith('/admin/reports/')) {
    const rawId = pathname.slice('/admin/reports/'.length);
    let decodedId = rawId;
    try {
      decodedId = decodeURIComponent(rawId);
    } catch {
      decodedId = rawId;
    }
    content = <AdminReportDetailPage reportId={decodedId} onUnauthorized={handleUnauthorized} />;
  } else if (pathname === '/admin/flagged') {
    content = <AdminFlaggedPage onUnauthorized={handleUnauthorized} />;
  } else if (pathname === '/admin/bans') {
    content = <AdminBansPage onUnauthorized={handleUnauthorized} />;
  } else if (pathname === '/admin/appeals') {
    content = <AdminAppealsPage onUnauthorized={handleUnauthorized} />;
  } else if (pathname === '/admin/inbox') {
    content = <AdminInboxPage onUnauthorized={handleUnauthorized} />;
  } else if (pathname === '/admin/words') {
    content = <AdminWordsPage onUnauthorized={handleUnauthorized} />;
  } else if (pathname === '/admin/analytics' || pathname === '/admin/stats') {
    content = <AdminAnalyticsPage onUnauthorized={handleUnauthorized} />;
  } else if (pathname === '/admin/log') {
    content = <AdminLogPage onUnauthorized={handleUnauthorized} />;
  } else if (pathname === '/admin/password') {
    content = <AdminPasswordPage onUnauthorized={handleUnauthorized} />;
  } else if (pathname !== '/admin') {
    content = <AdminDashboardPage onUnauthorized={handleUnauthorized} />;
  }

  return (
    <AdminLayout username={username} onLoggedOut={() => setUsername(null)}>
      {content}
    </AdminLayout>
  );
}
