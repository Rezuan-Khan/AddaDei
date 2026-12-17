interface AddaDeiLogoProps {
  className?: string;
  variant?: 'mark' | 'badge';
  decorative?: boolean;
}

export function AddaDeiLogo({
  className = 'w-9 h-9',
  variant = 'mark',
  decorative = true,
}: AddaDeiLogoProps) {
  const isBadge = variant === 'badge';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      aria-hidden={decorative ? 'true' : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'Adda Dei logo'}
    >
      {isBadge && <rect width="64" height="64" rx="15" fill="#2E1D14" />}

      {/* Left speech bubble tapering smoothly into rising steam */}
      <path
        d="M14.2 13H24.8C28.22 13 31 15.8 31 19.25C31 22.7 28.22 25.5 24.8 25.5H23C20.5 28.3 23.1 31.3 20.8 34.8C20.6 31.7 16.9 29.0 17.6 25.5H14.2C10.78 25.5 8 22.7 8 19.25C8 15.8 10.78 13 14.2 13Z"
        className={isBadge ? 'fill-[#FBF4E8]' : 'fill-surface stroke-ink'}
        strokeWidth={isBadge ? 0 : 2.1}
        strokeLinejoin="round"
      />
      <path
        d="M14.2 18.1H23.6M14.2 21.1H20.0"
        stroke="#C94F32"
        strokeWidth="1.9"
        strokeLinecap="round"
      />

      {/* Right speech bubble tapering smoothly into rising steam */}
      <path
        d="M39.2 8.5H49.8C53.22 8.5 56 11.3 56 14.75C56 18.2 53.22 21 49.8 21H46.4C47.0 25.4 42.6 28.7 43.2 34.6C39.9 28.9 43.5 25.0 40.8 21H39.2C35.78 21 33 18.2 33 14.75C33 11.3 35.78 8.5 39.2 8.5Z"
        fill="#F4A62A"
        className={isBadge ? undefined : 'stroke-ink'}
        strokeWidth={isBadge ? 0 : 2.1}
        strokeLinejoin="round"
      />
      <path
        d="M39.2 13.6H48.8M39.2 16.6H45.2"
        stroke="#2E1D14"
        strokeWidth="1.9"
        strokeLinecap="round"
      />

      {/* Left terracotta tea cup */}
      <path
        d="M13 41.5C8.8 41.5 8.6 48 13.8 48.2"
        fill="none"
        stroke="#C94F32"
        strokeWidth="2.7"
        strokeLinecap="round"
      />
      <path
        d="M12.5 39.5C12.5 38.4 13.4 37.5 14.5 37.5H27.5C28.6 37.5 29.5 38.4 29.5 39.5L28.2 48.4C27.8 50.9 25.7 52.7 23.2 52.7H18.8C16.3 52.7 14.2 50.9 13.8 48.4L12.5 39.5Z"
        fill="#C94F32"
      />
      <path d="M15.2 40.1H26.8" stroke="#F9D2C4" strokeWidth="1.6" strokeLinecap="round" />

      {/* Right marigold tea cup */}
      <path
        d="M51 41.5C55.2 41.5 55.4 48 50.2 48.2"
        fill="none"
        stroke="#F4A62A"
        strokeWidth="2.7"
        strokeLinecap="round"
      />
      <path
        d="M34.5 39.5C34.5 38.4 35.4 37.5 36.5 37.5H49.5C50.6 37.5 51.5 38.4 51.5 39.5L50.2 48.4C49.8 50.9 47.7 52.7 45.2 52.7H40.8C38.3 52.7 36.2 50.9 35.8 48.4L34.5 39.5Z"
        fill="#F4A62A"
      />
      <path d="M37.2 40.1H48.8" stroke="#FDE8BE" strokeWidth="1.6" strokeLinecap="round" />

      {/* Shared warm shelf line */}
      <path
        d="M13 55.8H51"
        className={isBadge ? 'stroke-[#D8C2A6]/75' : 'stroke-line-strong'}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
