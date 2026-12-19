import { useEffect, useRef } from 'react';
import {
  Ban,
  Bell,
  Bookmark,
  Flag,
  FolderOpen,
  LogOut,
  Moon,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BottomSheet } from '@/src/components/BottomSheet';
import type { ChatSettings, NotificationSupport } from '@/src/lib/settings';
import { useTheme } from '@/src/lib/theme';

interface ChatMenuProps {
  open: boolean;
  isDesktop: boolean;
  anchorRef: React.RefObject<HTMLButtonElement | null>;
  showChatActions: boolean;
  showModerationActions: boolean;
  savedCount: number;
  settings: ChatSettings;
  notificationSupport: NotificationSupport;
  onClose: () => void;
  onEndChat: () => void;
  onReport: () => void;
  onBlock: () => void;
  onSaveChat: () => void;
  onOpenSavedChats: () => void;
  onToggleSound: (enabled: boolean) => void;
  onToggleAlerts: (enabled: boolean) => void;
}

interface MenuItemsProps {
  showChatActions: boolean;
  showModerationActions: boolean;
  savedCount: number;
  settings: ChatSettings;
  notificationSupport: NotificationSupport;
  onEndChat: () => void;
  onReport: () => void;
  onBlock: () => void;
  onSaveChat: () => void;
  onOpenSavedChats: () => void;
  onToggleSound: (enabled: boolean) => void;
  onToggleAlerts: (enabled: boolean) => void;
  onClose: () => void;
}

function MenuItems({
  showChatActions,
  showModerationActions,
  savedCount,
  settings,
  notificationSupport,
  onEndChat,
  onReport,
  onBlock,
  onSaveChat,
  onOpenSavedChats,
  onToggleSound,
  onToggleAlerts,
  onClose,
}: MenuItemsProps) {
  const { theme, toggleTheme } = useTheme();
  const alertsDisabled = notificationSupport === 'unsupported' || notificationSupport === 'denied';
  const alertsLabel =
    notificationSupport === 'unsupported'
      ? 'Not supported'
      : notificationSupport === 'denied'
        ? 'Blocked'
        : settings.alertsEnabled
          ? 'On'
          : 'Off';

  return (
    <div className="space-y-1">
      {showChatActions && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onEndChat();
          }}
          className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <span>End chat</span>
        </button>
      )}

      {showModerationActions && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onReport();
            }}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-medium text-terracotta-text transition-colors hover:bg-terracotta-soft cursor-pointer"
          >
            <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Report stranger</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onBlock();
            }}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-medium text-terracotta-text transition-colors hover:bg-terracotta-soft cursor-pointer"
          >
            <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Block stranger</span>
          </button>
        </>
      )}

      {showChatActions && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onSaveChat();
          }}
          className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
        >
          <Bookmark className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <span>Save chat on this phone</span>
        </button>
      )}

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onOpenSavedChats();
        }}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
      >
        <span className="flex items-center gap-3">
          <FolderOpen className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <span>Saved chats</span>
        </span>
        <span className="text-xs font-semibold tabular-nums text-muted">{savedCount}</span>
      </button>

      <div className="my-1.5 border-t border-line" role="separator" />

      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={settings.soundEnabled}
        onClick={() => onToggleSound(!settings.soundEnabled)}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
      >
        <span className="flex items-center gap-3">
          {settings.soundEnabled ? (
            <Volume2 className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          )}
          <span>Sound: {settings.soundEnabled ? 'on' : 'off'}</span>
        </span>
        <TogglePill checked={settings.soundEnabled} />
      </button>

      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={theme === 'dark'}
        onClick={toggleTheme}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
      >
        <span className="flex items-center gap-3">
          {theme === 'dark' ? (
            <Moon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          )}
          <span>Dark mode</span>
        </span>
        <TogglePill checked={theme === 'dark'} />
      </button>

      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={settings.alertsEnabled && !alertsDisabled}
        disabled={alertsDisabled}
        onClick={() => onToggleAlerts(!settings.alertsEnabled)}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className="flex items-center gap-3">
          <Bell className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <span>Message alerts</span>
        </span>
        {alertsDisabled ? (
          <span className="text-xs font-medium text-muted">{alertsLabel}</span>
        ) : (
          <TogglePill checked={settings.alertsEnabled} />
        )}
      </button>
    </div>
  );
}

function TogglePill({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full border transition-colors ${
        checked ? 'border-marigold bg-marigold' : 'border-line-strong bg-canvas-subtle'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
          checked
            ? 'translate-x-5 bg-marigold-ink'
            : 'translate-x-1 bg-muted'
        }`}
      />
    </span>
  );
}

export function ChatMenu({
  open,
  isDesktop,
  anchorRef,
  showChatActions,
  showModerationActions,
  savedCount,
  settings,
  notificationSupport,
  onClose,
  onEndChat,
  onReport,
  onBlock,
  onSaveChat,
  onOpenSavedChats,
  onToggleSound,
  onToggleAlerts,
}: ChatMenuProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || !isDesktop) {
      return;
    }

    const getItems = () =>
      Array.from(
        popoverRef.current?.querySelectorAll<HTMLButtonElement>(
          '[role="menuitem"]:not([disabled]), [role="menuitemcheckbox"]:not([disabled])',
        ) ?? [],
      );

    const focusTimer = window.setTimeout(() => {
      getItems()[0]?.focus();
    }, 0);

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) {
        return;
      }
      if (popoverRef.current?.contains(target) || anchorRef.current?.contains(target)) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        anchorRef.current?.focus();
        return;
      }
      if (
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'Home' ||
        event.key === 'End'
      ) {
        const items = getItems();
        if (items.length === 0) {
          return;
        }
        event.preventDefault();
        const activeIndex = items.indexOf(document.activeElement as HTMLButtonElement);
        let nextIndex = 0;
        if (event.key === 'ArrowDown') {
          nextIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % items.length;
        } else if (event.key === 'ArrowUp') {
          nextIndex = activeIndex <= 0 ? items.length - 1 : activeIndex - 1;
        } else if (event.key === 'End') {
          nextIndex = items.length - 1;
        }
        items[nextIndex]?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, isDesktop, anchorRef, onClose]);

  if (!isDesktop) {
    return (
      <BottomSheet open={open} onClose={onClose} title="Chat menu">
        <MenuItems
          showChatActions={showChatActions}
          showModerationActions={showModerationActions}
          savedCount={savedCount}
          settings={settings}
          notificationSupport={notificationSupport}
          onEndChat={onEndChat}
          onReport={onReport}
          onBlock={onBlock}
          onSaveChat={onSaveChat}
          onOpenSavedChats={onOpenSavedChats}
          onToggleSound={onToggleSound}
          onToggleAlerts={onToggleAlerts}
          onClose={onClose}
        />
      </BottomSheet>
    );
  }

  if (!open) {
    return null;
  }

  return (
    <div
      ref={popoverRef}
      role="menu"
      aria-label="Chat menu"
      className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow-soft)]"
    >
      <MenuItems
        showChatActions={showChatActions}
        showModerationActions={showModerationActions}
        savedCount={savedCount}
        settings={settings}
        notificationSupport={notificationSupport}
        onEndChat={onEndChat}
        onReport={onReport}
        onBlock={onBlock}
        onSaveChat={onSaveChat}
        onOpenSavedChats={onOpenSavedChats}
        onToggleSound={onToggleSound}
        onToggleAlerts={onToggleAlerts}
        onClose={onClose}
      />
    </div>
  );
}
