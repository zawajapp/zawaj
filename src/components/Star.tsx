/** Eight-pointed star (khatam): two squares, one turned 45°. */
export function Star({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect x="10" y="10" width="28" height="28" fill="currentColor" />
      <rect x="10" y="10" width="28" height="28" fill="currentColor" transform="rotate(45 24 24)" />
      <circle cx="24" cy="24" r="6" fill="var(--color-ink)" />
    </svg>
  );
}
