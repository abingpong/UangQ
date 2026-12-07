interface LogoMarkProps {
  size?: number;
  color?: string;
  ground?: string;
  coinInk?: string;
}

export function LogoMark({
  size = 36,
  color = 'var(--brand-primary)',
  ground = '#ffffff',
  coinInk = '#ffffff',
}: LogoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx={44} cy={44} r={31} stroke={color} strokeWidth={14} fill="none" />
      <circle
        cx={44}
        cy={44}
        r={20.5}
        stroke={color}
        strokeWidth={1.6}
        fill="none"
        strokeDasharray="0.1 3.2"
        strokeLinecap="round"
      />
      <g>
        <circle cx={74} cy={74} r={22} fill={ground} />
        <circle cx={74} cy={74} r={17} fill={color} />
        <circle
          cx={74}
          cy={74}
          r={13.2}
          stroke={coinInk}
          strokeWidth={1.1}
          fill="none"
          opacity={0.7}
        />
        <text
          x={74}
          y={78.6}
          fontSize={12.5}
          fontWeight={800}
          fill={coinInk}
          textAnchor="middle"
          fontFamily="Plus Jakarta Sans, Arial, sans-serif"
        >
          Rp
        </text>
      </g>
    </svg>
  );
}
