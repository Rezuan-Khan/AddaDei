import { ExternalLink, Phone } from 'lucide-react';
import { BottomSheet } from '@/src/components/BottomSheet';

interface SupportPopupProps {
  open: boolean;
  onEndChat: () => void;
  onStay: () => void;
}

export function SupportPopup({ open, onEndChat, onStay }: SupportPopupProps) {
  return (
    <BottomSheet open={open} onClose={onStay} title="You are not alone">
      <div className="space-y-4">
        <p className="m-0 text-[15px] leading-relaxed text-ink">
          It sounds like you might be going through a difficult time. This notice is shown only to
          you—your message was not sent to the other person.
        </p>

        <div className="divide-y divide-line rounded-xl border border-line bg-canvas">
          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="m-0 font-display text-[15px] font-bold text-ink">
                Emergency services (999)
              </p>
              <p className="m-0 text-sm text-muted">
                Bangladesh national emergency helpline, 24/7.
              </p>
            </div>
            <a
              href="tel:999"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-leaf px-3.5 py-2 text-sm font-semibold text-[#FFFDF8] transition-opacity hover:opacity-90 whitespace-nowrap"
            >
              <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Call 999</span>
            </a>
          </div>

          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="m-0 font-display text-[15px] font-bold text-ink">Kaan Pete Roi</p>
              <p className="m-0 text-sm text-muted">
                Free, confidential emotional support helpline in Bangladesh.
              </p>
            </div>
            <a
              href="https://kaanpeteroi.org"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-hover whitespace-nowrap"
            >
              <span>kaanpeteroi.org</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          </div>

          <div className="px-4 py-3.5">
            <p className="m-0 font-display text-[15px] font-bold text-ink">
              Talk to someone you trust
            </p>
            <p className="m-0 text-sm leading-relaxed text-muted">
              Reach out to a close friend, family member, teacher, or doctor. If you are outside
              Bangladesh, please call your local emergency number.
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onEndChat}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line bg-canvas px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas-subtle whitespace-nowrap cursor-pointer"
          >
            End chat
          </button>
          <button
            type="button"
            onClick={onStay}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-marigold px-5 py-2.5 text-sm font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap cursor-pointer"
          >
            I&apos;m OK
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
