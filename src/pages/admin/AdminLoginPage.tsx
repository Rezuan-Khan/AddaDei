import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import { AddaDeiLogo } from '@/src/components/AddaDeiLogo';
import { useNoIndexMeta } from '@/src/components/admin/AdminLayout';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { AdminApiError, adminFetch, type AdminAuthStatus } from '@/src/lib/admin-api';
import { Link, useRouter } from '@/src/lib/router';

export function AdminLoginPage() {
  useNoIndexMeta();
  const { navigate } = useRouter();
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    adminFetch<AdminAuthStatus>('/auth/status')
      .then((status) => {
        if (!active) return;
        if (status.authenticated) {
          navigate('/admin', { replace: true });
          return;
        }
        setSetupRequired(status.setupRequired);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
        setError('Could not reach the server. Please reload and try again.');
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (setupRequired) {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (password.length < 10) {
        setError('Password must be at least 10 characters long.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = setupRequired ? '/auth/setup' : '/auth/login';
      await adminFetch<{ ok: boolean; username: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      setPassword('');
      setConfirmPassword('');
      navigate('/admin', { replace: true });
    } catch (err) {
      if (err instanceof AdminApiError) {
        setError(err.message);
      } else {
        setError('Wrong username or password');
      }
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas px-4 py-6 text-ink">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-2 text-sm font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Adda Dei</span>
        </Link>
        <ThemeToggle variant="inline" />
      </header>

      <main id="main-content" className="flex flex-1 items-center justify-center py-10">
        <section className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-soft)] sm:p-8">
          <div className="flex items-center gap-3">
            <AddaDeiLogo className="h-10 w-10 shrink-0" />
            <div>
              <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-ink">
                {setupRequired ? 'Create admin account' : 'Admin sign in'}
              </h1>
              <p className="m-0 text-sm text-muted">Adda Dei moderation desk</p>
            </div>
          </div>

          {loading ? (
            <p className="mt-6 text-sm text-muted">Checking session…</p>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              {setupRequired && (
                <p className="m-0 rounded-xl border border-marigold/45 bg-marigold/15 px-3.5 py-2.5 text-sm leading-relaxed text-ink">
                  No admin account is set yet. Choose a username and strong password (10+ characters).
                  This one-time form locks permanently once saved.
                </p>
              )}

              <div>
                <label htmlFor="admin-username" className="mb-1.5 block text-sm font-semibold text-ink">
                  Username
                </label>
                <input
                  id="admin-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={submitting}
                  className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 py-2 text-[15px] text-ink placeholder:text-muted/70 focus:border-terracotta focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="mb-1.5 block text-sm font-semibold text-ink">
                  Password
                </label>
                <input
                  id="admin-password"
                  name="password"
                  type="password"
                  autoComplete={setupRequired ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 py-2 text-[15px] text-ink placeholder:text-muted/70 focus:border-terracotta focus:outline-none disabled:opacity-60"
                />
              </div>

              {setupRequired && (
                <div>
                  <label
                    htmlFor="admin-password-confirm"
                    className="mb-1.5 block text-sm font-semibold text-ink"
                  >
                    Confirm password
                  </label>
                  <input
                    id="admin-password-confirm"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={submitting}
                    className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 py-2 text-[15px] text-ink placeholder:text-muted/70 focus:border-terracotta focus:outline-none disabled:opacity-60"
                  />
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-terracotta/35 bg-terracotta-soft px-3.5 py-2.5 text-sm font-medium text-terracotta-text"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !username.trim() || !password}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-marigold px-5 py-2.5 text-[15px] font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>
                  {submitting
                    ? setupRequired
                      ? 'Saving…'
                      : 'Signing in…'
                    : setupRequired
                      ? 'Save & sign in'
                      : 'Sign in'}
                </span>
              </button>

              <p className="m-0 pt-1 text-center text-xs leading-relaxed text-muted">
                Open this page in its own browser tab (not inside a preview frame). Sessions last 8 hours.
              </p>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
