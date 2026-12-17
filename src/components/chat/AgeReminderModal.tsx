import { BottomSheet } from '@/src/components/BottomSheet';

interface AgeReminderModalProps {
  open: boolean;
  onLeave: () => void;
  onContinue: () => void;
}

export function AgeReminderModal({ open, onLeave, onContinue }: AgeReminderModalProps) {
  return (
    <BottomSheet open={open} onClose={onContinue} title="Adults 18+ only">
      <div className="space-y-4">
        <p className="m-0 text-[15px] leading-relaxed text-ink">
          Adda Dei is strictly for adults aged 18 and older. Your message was not sent because it
          suggested you may be under 18.
        </p>
        <p className="m-0 text-sm leading-relaxed text-muted">
          If you are under 18, please leave the chat now and come back when you are old enough.
        </p>
        <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onContinue}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line bg-canvas px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas-subtle whitespace-nowrap cursor-pointer"
          >
            I am 18+ — continue
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--terracotta-solid)] px-5 py-2.5 text-sm font-semibold text-[#FFFDF8] transition-colors hover:bg-terracotta-hover whitespace-nowrap cursor-pointer"
          >
            Leave chat
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
