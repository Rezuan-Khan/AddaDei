import { Bell, Volume2, VolumeX } from 'lucide-react';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import type { ChatSettings, NotificationSupport } from '@/src/lib/settings';

interface SettingsPanelProps {
  settings: ChatSettings;
  notificationSupport: NotificationSupport;
  onToggleSound: (enabled: boolean) => void;
  onToggleAlerts: (enabled: boolean) => void;
}

export function SettingsPanel({
  settings,
  notificationSupport,
  onToggleSound,
  onToggleAlerts,
}: SettingsPanelProps) {
  const alertsDisabled = notificationSupport === 'unsupported' || notificationSupport === 'denied';
  const alertsHint =
    notificationSupport === 'unsupported'
      ? 'Not supported in this browser.'
      : notificationSupport === 'denied'
        ? 'Blocked in your browser settings.'
        : 'Only when this tab is hidden. Never shows message text.';

  return (
    <div className="space-y-4">
      <div>
        <h2 className="m-0 font-display text-sm font-bold text-ink">Settings</h2>
        <div className="mt-2.5">
          <p className="mb-2 m-0 text-xs font-medium text-muted">Appearance</p>
          <ThemeToggle variant="segmented" />
        </div>
      </div>

      <div className="space-y-1.5 border-t border-line pt-3.5">
        <button
          type="button"
          role="switch"
          aria-checked={settings.soundEnabled}
          onClick={() => onToggleSound(!settings.soundEnabled)}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-canvas cursor-pointer"
        >
          <span className="flex min-w-0 items-start gap-2.5">
            {settings.soundEnabled ? (
              <Volume2 className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
            ) : (
              <VolumeX className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            )}
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">Sound</span>
              <span className="block text-xs leading-snug text-muted">
                Soft chime for matches and replies.
              </span>
            </span>
          </span>
          <span
            aria-hidden="true"
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
              settings.soundEnabled
                ? 'border-leaf bg-leaf'
                : 'border-line-strong bg-canvas-subtle'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-[#FFFDF8] transition-transform ${
                settings.soundEnabled ? 'translate-x-5.5' : 'translate-x-1'
              }`}
            />
          </span>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={settings.alertsEnabled && !alertsDisabled}
          disabled={alertsDisabled}
          onClick={() => onToggleAlerts(!settings.alertsEnabled)}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-canvas cursor-pointer disabled:cursor-not-allowed disabled:opacity-65"
        >
          <span className="flex min-w-0 items-start gap-2.5">
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">Browser alerts</span>
              <span className="block text-xs leading-snug text-muted">{alertsHint}</span>
            </span>
          </span>
          <span
            aria-hidden="true"
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
              settings.alertsEnabled && !alertsDisabled
                ? 'border-leaf bg-leaf'
                : 'border-line-strong bg-canvas-subtle'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-[#FFFDF8] transition-transform ${
                settings.alertsEnabled && !alertsDisabled ? 'translate-x-5.5' : 'translate-x-1'
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  );
}
