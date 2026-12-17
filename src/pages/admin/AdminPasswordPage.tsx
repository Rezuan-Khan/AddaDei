import { useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { AdminApiError, AdminUnauthorizedError, adminFetch } from '@/src/lib/admin-api';

export function AdminPasswordPage({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    if (newPassword.length < 10) {
      setError('New password must be at least 10 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      await adminFetch<{ ok: boolean }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Password updated. Any older admin sessions have been signed out.');
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof AdminApiError ? err.message : 'Could not update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-4">
        <h1 className="m-0 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Change password
        </h1>
        <p className="mt-1 m-0 text-sm text-muted">
          Stored strictly as a bcrypt hash. Updating your password signs out older admin sessions.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="max-w-md space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <div>
          <label htmlFor="pw-current" className="mb-1.5 block text-sm font-semibold text-ink">
            Current password
          </label>
          <input
            id="pw-current"
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            disabled={submitting}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 text-sm text-ink"
          />
        </div>

        <div>
          <label htmlFor="pw-new" className="mb-1.5 block text-sm font-semibold text-ink">
            New password (10–72 bytes)
          </label>
          <input
            id="pw-new"
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={submitting}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 text-sm text-ink"
          />
        </div>

        <div>
          <label htmlFor="pw-confirm" className="mb-1.5 block text-sm font-semibold text-ink">
            Confirm new password
          </label>
          <input
            id="pw-confirm"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={submitting}
            className="min-h-[44px] w-full rounded-xl border border-line-strong bg-canvas px-3.5 text-sm text-ink"
          />
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-terracotta/30 bg-terracotta-soft px-3.5 py-2.5 text-sm text-terracotta-text">
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="rounded-xl border border-leaf/30 bg-leaf-soft px-3.5 py-2.5 text-sm text-leaf-text">
            {success}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !currentPassword || !newPassword || !confirmPassword}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-marigold px-5 text-sm font-semibold text-marigold-ink hover:bg-marigold-hover cursor-pointer disabled:opacity-60"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? 'Updating…' : 'Update password'}</span>
        </button>
      </form>
    </div>
  );
}
