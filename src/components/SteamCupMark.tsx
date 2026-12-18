interface SteamCupMarkProps {
  className?: string;
}

export function SteamCupMark({ className = 'h-16 w-16' }: SteamCupMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Three subtle rising steam strokes */}
      <path
        className="adda-steam-line adda-steam-line-1"
        d="M23 23C21.2 19.6 24.4 16.6 22.8 12.6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        className="adda-steam-line adda-steam-line-2"
        d="M31 22C29.2 18 32.8 14.5 31 10"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        className="adda-steam-line adda-steam-line-3"
        d="M39 23C37.4 19.8 40.4 16.8 38.8 13"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Minimal line-style tea cup */}
      <path
        d="M17 29.5H45L42.8 44.5C42.2 48.2 39 51 35.2 51H26.8C23 51 19.8 48.2 19.2 44.5L17 29.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* Cup handle */}
      <path
        d="M44.6 33.5C48.6 33.5 50.8 36 50.8 39.2C50.8 42.4 48.3 44.6 43.4 44.6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      {/* Quiet saucer line */}
      <path
        d="M14 55.5H48"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        opacity="0.65"
      />
    </svg>
  );
}
