import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Ban,
  BarChart3,
  BookOpen,
  ClipboardList,
  Flag,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Scale,
  type LucideIcon,
} from 'lucide-react';
import { AddaDeiLogo } from '@/src/components/AddaDeiLogo';
import { BottomSheet } from '@/src/components/BottomSheet';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { adminFetch } from '@/src/lib/admin-api';
import { Link, useRouter } from '@/src/lib/router';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  matchPrefix?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/reports', label: 'Reports', icon: Flag, matchPrefix: true },
  { to: '/admin/flagged', label: 'Flagged messages', icon: AlertTriangle },
  { to: '/admin/bans', label: 'Bans', icon: Ban },
  { to: '/admin/appeals', label: 'Appeals', icon: Scale },
  { to: '/admin/inbox', label: 'Inbox', icon: Inbox },
  { to: '/admin/words', label: 'Word filter', icon: BookOpen },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/log', label: 'Action log', icon: ClipboardList },
  { to: '/admin/password', label: 'Change password', icon: KeyRound },
];

export function useNoIndexMeta() {
  useEffect(() => {
    let tag = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const created = !tag;
    const prevContent = tag?.getAttribute('content') ?? null;
    if (!tag) {
      tag = document.createElement('meta');
      tag.setAttribute('name', 'robots');
      document.head.appendChild(tag);
    }
    tag.setAttribute('content', 'noindex, nofollow');
    return () => {
      if (!tag) return;
      if (created) {
        tag.remove();
      } else if (prevContent !== null) {
        tag.setAttribute('content', prevContent);
      } else {
        tag.removeAttribute('content');
      }
    };
  }, []);
}

interface AdminLayoutProps {
  username: string;
  children: ReactNode;
  onLoggedOut: () => void;
}

export function AdminLayout({ username, children, onLoggedOut }: AdminLayoutProps) {
  useNoIndexMeta();
  const { pathname, navigate } = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isActive = (item: NavItem) => {
    if (item.to === '/admin/analytics' && pathname === '/admin/stats') {
      return true;
    }
    if (item.matchPrefix) {
      return pathname === item.to || pathname.startsWith(`${item.to}/`);
    }
    return pathname === item.to;
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await adminFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local route even if cookie already expired.
    } finally {
      setLoggingOut(false);
      onLoggedOut();
      navigate('/admin/login', { replace: true });
    }
  };

  const renderNav = (onSelect?: () => void) => (
    <nav aria-label="Admin sections" className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(item);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onSelect}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              active
                ? 'bg-marigold text-marigold-ink'
                : 'text-ink hover:bg-surface-hover'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      {/* Mobile / tablet header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2.5 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <AddaDeiLogo className="h-8 w-8 shrink-0" />
          <div className="min-w-0">
            <p className="m-0 truncate font-display text-base font-bold leading-tight text-ink">
              Adda Dei Admin
            </p>
            <p className="m-0 truncate text-xs text-muted">{username}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open admin navigation"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-canvas text-ink hover:bg-canvas-subtle cursor-pointer"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px] flex-col lg:min-h-dvh lg:flex-row">
        {/* Desktop sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-surface p-5 lg:sticky lg:top-0 lg:flex lg:h-dvh">
          <Link to="/admin" className="flex items-center gap-2.5 pb-5">
            <AddaDeiLogo className="h-9 w-9 shrink-0" />
            <div className="min-w-0">
              <p className="m-0 font-display text-base font-bold leading-tight text-ink">
                Adda Dei
              </p>
              <p className="m-0 text-xs font-medium text-muted">Moderation console</p>
            </div>
          </Link>

          <div className="min-h-0 flex-1 overflow-y-auto pr-1">{renderNav()}</div>

          <div className="mt-4 space-y-3 border-t border-line pt-4">
            <p className="m-0 text-xs leading-relaxed text-muted">
              Live chats stay in server memory. Only counts, saved reports, and flagged messages appear here.
            </p>
            <ThemeToggle variant="segmented" className="w-full justify-between" />
            <div className="space-y-2 pt-1">
              <p className="m-0 truncate text-xs font-medium text-muted" title={username}>
                Signed in as <span className="font-semibold text-ink">{username}</span>
              </p>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-terracotta-text hover:bg-terracotta-soft cursor-pointer disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{loggingOut ? 'Signing out…' : 'Logout'}</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main workspace */}
        <main id="main-content" className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-5xl">{children}</div>
        </main>
      </div>

      {/* Mobile navigation sheet */}
      <BottomSheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Admin menu">
        <div className="space-y-5">
          {renderNav(() => setMenuOpen(false))}
          <div className="space-y-3 border-t border-line pt-4">
            <ThemeToggle variant="segmented" />
            <p className="m-0 text-xs leading-relaxed text-muted">
              Live chats are never visible here. Signed in as <strong className="text-ink">{username}</strong>.
            </p>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-line bg-canvas px-4 text-sm font-semibold text-terracotta-text hover:bg-terracotta-soft cursor-pointer disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{loggingOut ? 'Signing out…' : 'Logout'}</span>
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
