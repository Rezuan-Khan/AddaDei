import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/src/lib/theme';

interface ThemeToggleProps {
  variant?: 'segmented' | 'inline';
  className?: string;
}

export function ThemeToggle({ variant = 'segmented', className = '' }: ThemeToggleProps) {
  const { theme, setTheme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  if (variant === 'inline') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        aria-pressed={isDark}
        className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl px-3.5 py-2 text-base font-medium text-muted transition-colors hover:bg-canvas-subtle hover:text-ink whitespace-nowrap shrink-0 cursor-pointer ${className}`}
      >
        {isDark ? (
          <Sun className="h-5 w-5 shrink-0" aria-hidden="true" />
        ) : (
          <Moon className="h-5 w-5 shrink-0" aria-hidden="true" />
        )}
        <span>{isDark ? 'Light' : 'Dark'}</span>
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Color theme"
      className={`inline-flex items-center gap-1 rounded-xl border border-line bg-canvas-subtle p-1 ${className}`}
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-pressed={!isDark}
        className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-base font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          !isDark
            ? 'bg-surface text-ink border border-line'
            : 'text-muted hover:text-ink border border-transparent'
        }`}
      >
        <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Light</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-pressed={isDark}
        className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-base font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          isDark
            ? 'bg-surface text-ink border border-line'
            : 'text-muted hover:text-ink border border-transparent'
        }`}
      >
        <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Dark</span>
      </button>
    </div>
  );
}
