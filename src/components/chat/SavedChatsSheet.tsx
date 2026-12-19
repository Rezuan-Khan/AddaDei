import { useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { BottomSheet } from '@/src/components/BottomSheet';
import {
  MAX_SAVED_CHATS_PER_DAY,
  type SavedChatRecord,
} from '@/src/lib/saved-chats';

function formatSavedDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

function formatMessageTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

interface SaveChatConfirmSheetProps {
  open: boolean;
  remainingToday: number;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function SaveChatConfirmSheet({
  open,
  remainingToday,
  error,
  onClose,
  onConfirm,
}: SaveChatConfirmSheetProps) {
  const limitReached = remainingToday <= 0;

  return (
    <BottomSheet open={open} onClose={onClose} title="Save chat on this phone">
      <p className="m-0 text-[15px] leading-relaxed text-muted">
        Saved only on this phone, never on our server. Deleted automatically after 24 hours. The
        stranger is not told.
      </p>
      <p className="mt-2.5 m-0 text-sm text-muted">
        {limitReached
          ? `Daily limit reached (${MAX_SAVED_CHATS_PER_DAY} per day). Try again tomorrow.`
          : `You have ${remainingToday} of ${MAX_SAVED_CHATS_PER_DAY} saves left today.`}
      </p>

      {error && (
        <p
          role="alert"
          className="mt-3 m-0 rounded-xl border border-terracotta/40 bg-terracotta-soft px-3.5 py-2.5 text-sm font-medium text-terracotta-text"
        >
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line bg-canvas px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas-subtle whitespace-nowrap cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={limitReached}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-marigold px-5 py-2.5 text-sm font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        >
          Save chat
        </button>
      </div>
    </BottomSheet>
  );
}

interface SavedChatsSheetProps {
  open: boolean;
  chats: SavedChatRecord[];
  storageError: string | null;
  onClose: () => void;
  onDelete: (id: string) => void;
  onDeleteAll: () => void;
}

export function SavedChatsSheet({
  open,
  chats,
  storageError,
  onClose,
  onDelete,
  onDeleteAll,
}: SavedChatsSheetProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selectedChat = selectedId ? chats.find((c) => c.id === selectedId) ?? null : null;

  const handleClose = () => {
    setSelectedId(null);
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title={selectedChat ? 'Saved chat' : 'Saved chats'}
    >
      {selectedChat ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-hover cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Back to list</span>
            </button>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted">{formatSavedDate(selectedChat.savedAt)}</span>
              <button
                type="button"
                onClick={() => {
                  onDelete(selectedChat.id);
                  setSelectedId(null);
                }}
                aria-label="Delete saved chat"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-semibold text-terracotta-text transition-colors hover:bg-terracotta-soft cursor-pointer"
              >
                <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Delete</span>
              </button>
            </div>
          </div>

          <p className="m-0 text-center text-xs text-muted">
            Read-only copy saved on this phone. Deletes automatically 24 hours after saving.
          </p>

          <div className="flex flex-col space-y-2 rounded-2xl bg-canvas p-3">
            {selectedChat.messages.map((msg) => {
              const isMine = msg.sender === 'me';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-[15px] leading-relaxed whitespace-pre-wrap break-words ${
                      isMine
                        ? 'rounded-br-md bg-marigold text-marigold-ink'
                        : 'rounded-bl-md border border-line bg-surface text-ink'
                    }`}
                  >
                    {msg.replyTo && (
                      <div
                        className={`mb-1.5 rounded-lg border-l-2 px-2.5 py-1 text-xs leading-snug ${
                          isMine
                            ? 'border-marigold-ink/60 bg-marigold-ink/10 text-marigold-ink/85'
                            : 'border-marigold bg-canvas-subtle text-muted'
                        }`}
                      >
                        <p
                          className={`m-0 font-semibold ${
                            isMine ? 'text-marigold-ink' : 'text-ink'
                          }`}
                        >
                          {msg.replyTo.from === 'me' ? 'You' : 'Stranger'}
                        </p>
                        <p className="m-0 line-clamp-2 break-words">{msg.replyTo.snippet}</p>
                      </div>
                    )}
                    {msg.text}
                  </div>
                  <span className="mt-0.5 px-1 text-[11px] text-muted">
                    {formatMessageTime(msg.sentAt)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="m-0 text-sm leading-relaxed text-muted">
            Saved only on this phone. Each one is deleted 24 hours after you save it.
          </p>

          {storageError && (
            <p
              role="alert"
              className="m-0 rounded-xl border border-terracotta/40 bg-terracotta-soft px-3.5 py-2.5 text-sm font-medium text-terracotta-text"
            >
              {storageError}
            </p>
          )}

          {chats.length === 0 ? (
            <p className="m-0 rounded-2xl border border-line bg-canvas px-4 py-8 text-center text-sm text-muted">
              No saved chats on this phone.
            </p>
          ) : (
            <>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(null);
                    onDeleteAll();
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line px-3.5 text-sm font-semibold text-terracotta-text transition-colors hover:bg-terracotta-soft cursor-pointer"
                >
                  Delete all
                </button>
              </div>

              <ul className="m-0 list-none space-y-2.5 p-0">
                {chats.map((chat) => {
                  const firstMessage =
                    chat.messages[0]?.text ?? 'Conversation';
                  return (
                    <li
                      key={chat.id}
                      className="rounded-2xl border border-line bg-canvas p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="m-0 text-xs font-medium text-muted">
                            {formatSavedDate(chat.savedAt)}
                            <span aria-hidden="true" className="mx-1.5 text-line-strong">
                              ·
                            </span>
                            {chat.messages.length}{' '}
                            {chat.messages.length === 1 ? 'message' : 'messages'}
                          </p>
                          <p className="mt-1 m-0 truncate text-[15px] font-medium text-ink">
                            {firstMessage}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedId(chat.id)}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-surface px-4 text-sm font-semibold text-ink border border-line transition-colors hover:bg-surface-hover cursor-pointer"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(chat.id)}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line px-4 text-sm font-semibold text-terracotta-text transition-colors hover:bg-terracotta-soft cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
