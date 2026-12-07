interface AccentProps {
  className?: string;
}

export function SparkBurst({ className = 'h-6 w-6 text-[var(--brand-primary)]' }: AccentProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <path d="M8 22L13 10" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M15 24L25 14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M18 28L28 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.65" />
    </svg>
  );
}

export function CurvedArrow({ className = 'h-7 w-12 text-[var(--brand-primary)]' }: AccentProps) {
  return (
    <svg viewBox="0 0 56 32" fill="none" aria-hidden="true" className={className}>
      <path
        d="M3 22C16 26 33 23 49 10"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M41 9L50 9.5L47.5 18"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
