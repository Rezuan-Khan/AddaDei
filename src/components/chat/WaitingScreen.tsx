import { useEffect, useState } from 'react';
import type { RegionPreference } from '@/shared/chat-types';
import { ClinkingCups } from '@/src/components/ClinkingCups';

interface WaitingScreenProps {
  region: RegionPreference;
  reconnecting: boolean;
  notice?: string | null;
  onCancel: () => void;
  onSwitchWorldwide: () => void;
}

export function WaitingScreen({
  region,
  reconnecting,
  notice = null,
  onCancel,
  onSwitchWorldwide,
}: WaitingScreenProps) {
  const [waitedLong, setWaitedLong] = useState(false);
  const [stillLooking, setStillLooking] = useState(false);

  useEffect(() => {
    setWaitedLong(false);
    setStillLooking(false);
    const hintTimer = window.setTimeout(() => setWaitedLong(true), 12_000);
    const stillTimer = window.setTimeout(() => setStillLooking(true), 60_000);
    return () => {
      window.clearTimeout(hintTimer);
      window.clearTimeout(stillTimer);
    };
  }, [region]);

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-10 text-center sm:px-8">
      <ClinkingCups
        mode="loop"
        className="h-28 w-44 sm:h-32 sm:w-52"
        label="Looking for a match: two tea cups sliding together and clinking"
      />
      <h2
        aria-live="polite"
        className="mt-5 m-0 font-display text-2xl font-bold tracking-tight text-balance text-ink sm:text-[26px]"
      >
        {reconnecting ? 'Reconnecting…' : stillLooking ? 'Still looking...' : 'Finding someone…'}
      </h2>
      <p className="mt-2 m-0 text-sm text-muted">
        {region === 'bd' ? 'Only Bangladesh' : 'Anyone worldwide'}
      </p>

      {notice && !reconnecting && (
        <p
          role="status"
          className="mt-3 max-w-[40ch] rounded-xl border border-line bg-canvas px-4 py-2 text-sm font-medium text-ink"
        >
          {notice}
        </p>
      )}

      {waitedLong && !reconnecting && (
        <p className="mt-4 max-w-[40ch] text-sm leading-relaxed text-muted">
          {region === 'bd'
            ? 'No one else is waiting in the Bangladesh queue right now. Stay here a moment, or switch to Anyone worldwide.'
            : 'No one else is waiting right now. Keep this tab open and you will be paired as soon as someone joins.'}
        </p>
      )}

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        {region === 'bd' && waitedLong && !reconnecting && (
          <button
            type="button"
            onClick={onSwitchWorldwide}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-marigold px-5 py-2.5 text-sm font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap cursor-pointer"
          >
            Switch to Anyone worldwide
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line bg-canvas px-6 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas-subtle whitespace-nowrap cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
