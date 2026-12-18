interface OverlappingCupsMarkProps {
  className?: string;
}

/** Small original mark of two overlapping clay tea cups for the slim chat top bar. */
export function OverlappingCupsMark({ className = 'h-7 w-9' }: OverlappingCupsMarkProps) {
  return (
    <svg
      viewBox="0 0 40 30"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Back cup (marigold tint) */}
      <path
        d="M27.5 14h2.2a2.8 2.8 0 0 1 0 5.6h-2.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-muted"
      />
      <path
        d="M16.5 11.5h11.5l-1.3 10.6a3.4 3.4 0 0 1-3.4 2.9h-2.1a3.4 3.4 0 0 1-3.4-2.9l-1.3-10.6Z"
        className="fill-marigold/30 stroke-ink"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <ellipse
        cx="22.25"
        cy="11.5"
        rx="5.75"
        ry="1.75"
        className="fill-surface stroke-ink"
        strokeWidth="1.5"
      />

      {/* Front overlapping cup (warm surface fill so overlap reads cleanly) */}
      <path
        d="M9.5 15.8H7.4a2.7 2.7 0 0 0 0 5.4h2.4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-ink"
      />
      <path
        d="M9.5 13.5h11.5l-1.3 10.6A3.4 3.4 0 0 1 16.3 27h-2.1a3.4 3.4 0 0 1-3.4-2.9L9.5 13.5Z"
        className="fill-surface stroke-ink"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M10.4 17h9.7l-.9 6.6a2.4 2.4 0 0 1-2.4 2.1h-3.1a2.4 2.4 0 0 1-2.4-2.1l-.9-6.6Z"
        className="fill-marigold/75"
      />
      <ellipse
        cx="15.25"
        cy="13.5"
        rx="5.75"
        ry="1.75"
        className="fill-surface stroke-ink"
        strokeWidth="1.5"
      />

      {/* Subtle steam strokes */}
      <path
        d="M14.2 9.4c-.6-.9.6-1.8 0-2.8"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        className="text-terracotta"
      />
      <path
        d="M22.4 7.8c.6-.9-.6-1.8 0-2.8"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        className="text-muted"
      />
    </svg>
  );
}
