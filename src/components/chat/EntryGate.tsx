import { useState, type FormEvent } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import type { RegionPreference } from '@/shared/chat-types';
import { AddaDeiLogo } from '@/src/components/AddaDeiLogo';
import { TurnstileWidget } from '@/src/components/chat/TurnstileWidget';
import { Link } from '@/src/lib/router';

interface EntryGateProps {
  region: RegionPreference;
  ageConfirmed: boolean;
  rulesAccepted: boolean;
  detectedCountry: string | null;
  countryChecked: boolean;
  submitting: boolean;
  turnstileSiteKey: string | null;
  turnstileToken: string | null;
  turnstileResetKey: number;
  notice: string | null;
  error: string | null;
  onRegionChange: (region: RegionPreference) => void;
  onAgeChange: (checked: boolean) => void;
  onRulesChange: (checked: boolean) => void;
  onTurnstileVerify: (token: string) => void;
  onTurnstileExpire: () => void;
  onTurnstileError: () => void;
  onSubmit: () => void;
}

const REGION_OPTIONS: Array<{ value: RegionPreference; label: string; detail: string }> = [
  {
    value: 'worldwide',
    label: 'Anyone worldwide',
    detail: 'Match with adults anywhere',
  },
  {
    value: 'bd',
    label: 'Only Bangladesh',
    detail: 'Match with adults in Bangladesh',
  },
];

export function EntryGate({
  region,
  ageConfirmed,
  rulesAccepted,
  detectedCountry,
  countryChecked,
  submitting,
  turnstileSiteKey,
  turnstileToken,
  turnstileResetKey,
  notice,
  error,
  onRegionChange,
  onAgeChange,
  onRulesChange,
  onTurnstileVerify,
  onTurnstileExpire,
  onTurnstileError,
  onSubmit,
}: EntryGateProps) {
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!ageConfirmed || !rulesAccepted) {
      setValidationError('Please confirm that you are 18+ and agree to the community rules.');
      return;
    }
    if (turnstileSiteKey && !turnstileToken) {
      setValidationError('Please complete the quick human check before starting.');
      return;
    }
    setValidationError(null);
    onSubmit();
  };

  const showCountryHint = region === 'bd' && countryChecked && detectedCountry !== 'BD';
  const combinedError = validationError || error;

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-8 sm:px-8">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full max-w-md space-y-6"
      >
        <div>
          <AddaDeiLogo variant="badge" className="h-12 w-12" />
          <h2 className="mt-4 m-0 font-display text-2xl font-bold tracking-tight text-balance text-ink sm:text-3xl">
            Pull up a chair
          </h2>
          <p className="mt-2 m-0 text-[15px] leading-relaxed text-muted sm:text-base">
            Text-only, temporary, and anonymous. No signup required.
          </p>
        </div>

        {notice && (
          <div
            role="status"
            className="rounded-xl border border-line bg-canvas px-4 py-3 text-sm leading-relaxed text-ink"
          >
            {notice}
          </div>
        )}

        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2.5 block font-display text-sm font-bold text-ink">
            Who would you like to meet?
          </legend>
          <div role="radiogroup" aria-label="Match region" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {REGION_OPTIONS.map((option) => {
              const selected = region === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onRegionChange(option.value)}
                  className={`flex min-h-[64px] flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-marigold bg-canvas ring-1 ring-marigold'
                      : 'border-line bg-surface hover:bg-surface-hover'
                  }`}
                >
                  <span className="font-display text-[15px] font-bold text-ink">
                    {option.label}
                  </span>
                  <span className="mt-0.5 text-sm text-muted">{option.detail}</span>
                </button>
              );
            })}
          </div>
          {showCountryHint && (
            <p className="mt-2.5 m-0 text-sm leading-relaxed text-muted">
              {detectedCountry
                ? 'Your connection appears outside Bangladesh. You can still match with people in Bangladesh who chose Anyone worldwide.'
                : 'Your connection did not share a country location, so Only Bangladesh matches with adults whose connection resolves to Bangladesh and accepts anyone worldwide.'}
            </p>
          )}
        </fieldset>

        <div className="space-y-1 border-t border-line pt-4">
          <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-1 py-2 text-[15px] text-ink select-none">
            <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
              <input
                type="checkbox"
                checked={ageConfirmed}
                onChange={(e) => {
                  onAgeChange(e.target.checked);
                  if (
                    validationError &&
                    e.target.checked &&
                    rulesAccepted &&
                    (!turnstileSiteKey || turnstileToken)
                  ) {
                    setValidationError(null);
                  }
                }}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus-ring)] ${
                  ageConfirmed
                    ? 'border-leaf bg-leaf text-[#FFFDF8]'
                    : 'border-line-strong bg-canvas'
                }`}
              >
                {ageConfirmed && <Check className="h-3.5 w-3.5 stroke-[3]" />}
              </span>
            </span>
            <span>I confirm I am 18 years old or older.</span>
          </label>

          <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-1 py-2 text-[15px] text-ink select-none">
            <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
              <input
                type="checkbox"
                checked={rulesAccepted}
                onChange={(e) => {
                  onRulesChange(e.target.checked);
                  if (
                    validationError &&
                    ageConfirmed &&
                    e.target.checked &&
                    (!turnstileSiteKey || turnstileToken)
                  ) {
                    setValidationError(null);
                  }
                }}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus-ring)] ${
                  rulesAccepted
                    ? 'border-leaf bg-leaf text-[#FFFDF8]'
                    : 'border-line-strong bg-canvas'
                }`}
              >
                {rulesAccepted && <Check className="h-3.5 w-3.5 stroke-[3]" />}
              </span>
            </span>
            <span>
              I accept the{' '}
              <Link
                to="/community-rules"
                onClick={(e) => e.stopPropagation()}
                className="font-semibold text-terracotta-text underline-offset-4 hover:underline"
              >
                community rules
              </Link>
              .
            </span>
          </label>
        </div>

        {turnstileSiteKey && (
          <div className="pt-1">
            <TurnstileWidget
              siteKey={turnstileSiteKey}
              resetKey={turnstileResetKey}
              onVerify={(token) => {
                setValidationError(null);
                onTurnstileVerify(token);
              }}
              onExpire={onTurnstileExpire}
              onError={onTurnstileError}
            />
          </div>
        )}

        {combinedError && (
          <p
            role="alert"
            className="m-0 rounded-xl border border-terracotta/40 bg-terracotta-soft px-4 py-3 text-sm font-medium text-terracotta-text"
          >
            {combinedError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-marigold px-6 py-3 text-base font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover disabled:opacity-60 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
        >
          <span>{submitting ? 'Connecting…' : 'Start chatting'}</span>
          {!submitting && <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />}
        </button>
      </form>
    </div>
  );
}
