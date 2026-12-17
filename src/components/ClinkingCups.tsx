interface ClinkingCupsProps {
  mode?: 'loop' | 'once' | 'idle';
  className?: string;
  label?: string;
}

export function ClinkingCups({
  mode = 'loop',
  className = 'w-40 h-24',
  label = 'Two tea cups sliding together and clinking while steam forms speech bubbles',
}: ClinkingCupsProps) {
  const modeClass =
    mode === 'loop'
      ? 'adda-clink-loop'
      : mode === 'once'
        ? 'adda-clink-once'
        : 'adda-clink-idle';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 160 100"
      className={`${modeClass} ${className} overflow-visible`}
      role="img"
      aria-label={label}
    >
      {/* Clink spark ticks above the meeting rims */}
      <g className="adda-clink-spark">
        <path d="M80 35V26" stroke="#C94F32" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M71.5 39L65.5 33" stroke="#F4A62A" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M88.5 39L94.5 33" stroke="#2F6B4F" strokeWidth="2.6" strokeLinecap="round" />
      </g>

      {/* Left rising steam speech bubble */}
      <g className="adda-steam-left">
        <path
          d="M36 16H55C60.52 16 65 20.03 65 25C65 29.97 60.52 34 55 34H51.4C49 36.9 49.2 39.2 50.4 41.2C46.2 39.6 44.5 37.2 45 34H36C30.48 34 26 29.97 26 25C26 20.03 30.48 16 36 16Z"
          className="fill-surface stroke-ink"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M36 23.2H52.5M36 27.6H46.8" stroke="#C94F32" strokeWidth="2.2" strokeLinecap="round" />
      </g>

      {/* Right rising steam speech bubble */}
      <g className="adda-steam-right">
        <path
          d="M105 11H124C129.52 11 134 15.03 134 20C134 24.97 129.52 29 124 29H115C115.5 32.2 113.8 34.6 109.6 36.2C110.8 34.2 111 31.9 108.6 29H105C99.48 29 95 24.97 95 20C95 15.03 99.48 11 105 11Z"
          fill="#F4A62A"
          className="stroke-ink"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M105 18.2H121.5M105 22.6H116.2" stroke="#2E1D14" strokeWidth="2.2" strokeLinecap="round" />
      </g>

      {/* Left terracotta cup */}
      <g className="adda-cup-left">
        <path
          d="M44 59C35.8 59 35.4 72.2 45.6 72.6"
          fill="none"
          stroke="#C94F32"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <path
          d="M43 54.5C43 52.57 44.57 51 46.5 51H71.5C73.43 51 75 52.57 75 54.5L72.6 74.6C71.9 79.4 67.8 83 62.9 83H55.1C50.2 83 46.1 79.4 45.4 74.6L43 54.5Z"
          fill="#C94F32"
        />
        <path d="M48 56H70" stroke="#FAD7CA" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M59 47.5C57.2 45.8 60.4 44.2 59 42.5" fill="none" className="stroke-ink/75" strokeWidth="2.2" strokeLinecap="round" />
      </g>

      {/* Right marigold cup */}
      <g className="adda-cup-right">
        <path
          d="M116 59C124.2 59 124.6 72.2 114.4 72.6"
          fill="none"
          stroke="#F4A62A"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
        <path
          d="M85 54.5C85 52.57 86.57 51 88.5 51H113.5C115.43 51 117 52.57 117 54.5L114.6 74.6C113.9 79.4 109.8 83 104.9 83H97.1C92.2 83 88.1 79.4 87.4 74.6L85 54.5Z"
          fill="#F4A62A"
        />
        <path d="M90 56H112" stroke="#FDEBC4" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M101 47.5C99.2 45.2 102.8 42.8 101 39.8" fill="none" className="stroke-ink/75" strokeWidth="2.2" strokeLinecap="round" />
      </g>

      {/* Quiet wooden bench baseline */}
      <path d="M24 89H136" className="stroke-line-strong" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
