import { useId } from 'react';

/**
 * Zawaj mark: two interlaced gold rings crowned by a small heart.
 * The left ring passes over the right one at the top and under it at the bottom.
 * `animate` plays the drawing sequence (rings, heart, glint); give the component a
 * `key` that changes (e.g. the locale) to replay it.
 */
export function LogoMark({ className = '', animate = true }: { className?: string; animate?: boolean }) {
  const id = useId().replace(/:/g, '');
  const gold = `gold-${id}`;
  const shine = `shine-${id}`;
  const clip = `clip-${id}`;
  return (
    <svg viewBox="0 0 108 96" className={`${className} ${animate ? 'logo-anim' : ''}`} aria-hidden="true">
      <defs>
        <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6dd96" />
          <stop offset="0.45" stopColor="#d4a537" />
          <stop offset="0.7" stopColor="#f1cf72" />
          <stop offset="1" stopColor="#9a6e1e" />
        </linearGradient>
        <linearGradient id={shine} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={clip}>
          <circle cx="40" cy="60" r="29.5" />
          <circle cx="68" cy="60" r="29.5" />
        </clipPath>
      </defs>
      <g fill="none" stroke={`url(#${gold})`} strokeWidth="6.5" strokeLinecap="round">
        <circle className="ring ring-a" cx="40" cy="60" r="26" pathLength="100" />
        <circle className="ring ring-b" cx="68" cy="60" r="26" pathLength="100" />
        {/* The left ring crosses back over the right one at the top: the interlace. */}
        <path className="ring-over" d="M46.73 34.89 A26 26 0 0 1 59.92 43.29" />
      </g>
      <g clipPath={`url(#${clip})`}>
        <rect className="glint" x="-30" y="20" width="22" height="80" fill={`url(#${shine})`} transform="skewX(-20)" />
      </g>
      <path
        className="heart"
        d="M54 30 C 47 25, 44.5 18.5, 49 16 C 51.5 14.6, 53.6 16, 54 18 C 54.4 16, 56.5 14.6, 59 16 C 63.5 18.5, 61 25, 54 30 Z"
        fill={`url(#${gold})`}
      />
    </svg>
  );
}

/** The full logo: the mark above the ZAWAJ wordmark (and the Arabic name in Arabic). */
export function Logo({ locale, size = 'lg' }: { locale: string; size?: 'lg' | 'sm' }) {
  const lg = size === 'lg';
  return (
    <div key={locale} className="logo flex flex-col items-center" role="img" aria-label="Zawaj">
      <LogoMark className={lg ? 'h-20 w-[5.6rem]' : 'h-9 w-10'} />
      <span className={`wordmark ${lg ? 'mt-2 text-[1.9rem]' : 'text-base'}`} dir="ltr" aria-hidden="true">
        {'ZAWAJ'.split('').map((ch, i) => (
          <span key={i} className="wordmark-letter" style={{ ['--i' as string]: i }}>
            {ch}
          </span>
        ))}
      </span>
      {lg && locale === 'ar' && (
        <span className="wordmark-ar mt-0.5 font-display text-base" aria-hidden="true">
          زواج
        </span>
      )}
    </div>
  );
}
