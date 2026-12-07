import type { ScreenId } from '../data/screens';

interface IllustrationProps {
  className?: string;
}

/**
 * Custom editorial duotone SVG illustrations for the 4 core UangQ tools.
 * Uniform 72x72 viewBox, consistent 1.75 stroke weight, grounded in UangQ DESIGN.md tokens.
 */
export function VoiceIllustration({ className = 'h-16 w-16' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 72 72" fill="none" aria-hidden="true" className={className}>
      {/* Soft lavender backdrop disc */}
      <rect x="6" y="10" width="52" height="52" rx="18" fill="#ECE9FD" />
      {/* Acoustic wave arcs */}
      <path
        d="M52 25C55.5 28.5 57.5 32.2 57.5 36C57.5 39.8 55.5 43.5 52 47"
        stroke="#5B47E0"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M57.5 19.5C62.5 24 65 29.8 65 36C65 42.2 62.5 48 57.5 52.5"
        stroke="#5B47E0"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.22"
      />
      {/* Microphone capsule */}
      <rect
        x="23"
        y="17"
        width="18"
        height="27"
        rx="9"
        fill="#5B47E0"
      />
      <path d="M28.5 25H35.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
      <path d="M28.5 30H35.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
      {/* Cradle & stand */}
      <path
        d="M17.5 35.5C17.5 43.5 24 50 32 50C40 50 46.5 43.5 46.5 35.5"
        stroke="#16162E"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path d="M32 50V57" stroke="#16162E" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M24.5 57H39.5" stroke="#16162E" strokeWidth="2.2" strokeLinecap="round" />
      {/* Floating quick nominal chip */}
      <rect x="39" y="8" width="27" height="16" rx="8" fill="#FFFFFF" stroke="#D9D5F7" strokeWidth="1.5" />
      <circle cx="46.5" cy="16" r="2.8" fill="#F97316" />
      <path d="M52 16H60" stroke="#16162E" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function ReceiptIllustration({ className = 'h-16 w-16' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 72 72" fill="none" aria-hidden="true" className={className}>
      <rect x="8" y="8" width="52" height="52" rx="18" fill="#E6F6F0" />
      {/* Viewfinder scanner brackets */}
      <path d="M14 21V15.5C14 14.1 15.1 13 16.5 13H22" stroke="#047857" strokeWidth="2" strokeLinecap="round" />
      <path d="M54 21V15.5C54 14.1 52.9 13 51.5 13H46" stroke="#047857" strokeWidth="2" strokeLinecap="round" />
      <path d="M14 47V52.5C14 53.9 15.1 55 16.5 55H22" stroke="#047857" strokeWidth="2" strokeLinecap="round" />
      {/* Paper receipt with serrated bottom */}
      <path
        d="M21 18.5C21 17.1 22.1 16 23.5 16H44.5C45.9 16 47 17.1 47 18.5V52L43 49L39 52L34 49L29 52L25 49L21 52V18.5Z"
        fill="#FFFFFF"
        stroke="#16162E"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* Receipt lines */}
      <path d="M27 25H41" stroke="#16162E" strokeWidth="2" strokeLinecap="round" />
      <path d="M27 31.5H36" stroke="#9B9AB2" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M27 37.5H39" stroke="#9B9AB2" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M27 43.5H34" stroke="#5B47E0" strokeWidth="2" strokeLinecap="round" />
      {/* Emerald "Terbaca" check badge */}
      <circle cx="52" cy="50" r="11" fill="#047857" stroke="#FFFFFF" strokeWidth="2.5" />
      <path
        d="M47.5 50.2L50.5 53.2L56.8 47"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function WalletsIllustration({ className = 'h-16 w-16' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 72 72" fill="none" aria-hidden="true" className={className}>
      <rect x="6" y="10" width="52" height="52" rx="18" fill="#ECE9FD" />
      {/* Back card (Bank / E-Wallet layer) */}
      <rect
        x="18"
        y="15"
        width="38"
        height="24"
        rx="6"
        transform="rotate(-7 18 15)"
        fill="#C9C1FA"
        stroke="#5B47E0"
        strokeWidth="1.6"
      />
      {/* Primary wallet body */}
      <rect
        x="14"
        y="24"
        width="44"
        height="31"
        rx="8"
        fill="#5B47E0"
      />
      {/* Subtle inner stitched accent */}
      <path d="M20 31H36" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.55" />
      {/* Wallet clasp pocket */}
      <rect
        x="43"
        y="34"
        width="17"
        height="12"
        rx="6"
        fill="#FFFFFF"
        stroke="#16162E"
        strokeWidth="1.8"
      />
      <circle cx="49" cy="40" r="2.2" fill="#5B47E0" />
      {/* Rupiah coin seal */}
      <circle cx="56" cy="20" r="9.5" fill="#FFFFFF" stroke="#5B47E0" strokeWidth="1.8" />
      <text
        x="56"
        y="23.2"
        textAnchor="middle"
        fill="#5B47E0"
        fontSize="8.5"
        fontWeight="800"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        Rp
      </text>
    </svg>
  );
}

export function ReportIllustration({ className = 'h-16 w-16' }: IllustrationProps) {
  return (
    <svg viewBox="0 0 72 72" fill="none" aria-hidden="true" className={className}>
      <rect x="8" y="10" width="52" height="52" rx="18" fill="#EAEFFC" />
      {/* Analytics card surface */}
      <rect
        x="14"
        y="16"
        width="44"
        height="42"
        rx="10"
        fill="#FFFFFF"
        stroke="#16162E"
        strokeWidth="1.9"
      />
      {/* Donut ring segments */}
      <circle cx="31" cy="36" r="10.5" stroke="#ECE9FD" strokeWidth="5.5" />
      <path
        d="M31 25.5A10.5 10.5 0 0 1 41.5 36"
        stroke="#5B47E0"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <path
        d="M41.5 36A10.5 10.5 0 0 1 31 46.5"
        stroke="#F97316"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <path
        d="M31 46.5A10.5 10.5 0 0 1 21.8 41.2"
        stroke="#047857"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      {/* Side legend bars */}
      <rect x="45.5" y="27" width="7.5" height="3.2" rx="1.6" fill="#5B47E0" />
      <rect x="45.5" y="34" width="6" height="3.2" rx="1.6" fill="#F97316" />
      <rect x="45.5" y="41" width="7.5" height="3.2" rx="1.6" fill="#047857" />
      {/* Top-right rising trend badge */}
      <circle cx="56" cy="18" r="8.5" fill="#5B47E0" stroke="#FFFFFF" strokeWidth="2" />
      <path
        d="M52.5 20.5L55 18L56.8 19.6L59.5 16.2"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FeatureIllustration({ id, className }: { id: ScreenId; className?: string }) {
  if (id === 'voice') return <VoiceIllustration className={className} />;
  if (id === 'receipt') return <ReceiptIllustration className={className} />;
  if (id === 'wallets') return <WalletsIllustration className={className} />;
  return <ReportIllustration className={className} />;
}
