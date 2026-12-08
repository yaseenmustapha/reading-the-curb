// Original icons, drawn for this prototype.

import type { ReactNode } from 'react';
import type { StreetState } from '../rules/engine';

export const STATE_COLOR: Record<StreetState, { fill: string; ink: string }> = {
  park: { fill: '#1f9d55', ink: '#ffffff' },
  'short-stay': { fill: '#f6c21c', ink: '#1a1300' },
  'no-parking': { fill: '#d64545', ink: '#ffffff' },
};

interface IconProps {
  size?: number;
  className?: string;
}

function Svg({ size = 20, className, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** The glyph for a street state, drawn inside a 24-unit box centered on 12,12. */
export function StateGlyph({ state, ink }: { state: StreetState; ink: string }) {
  if (state === 'park') {
    return (
      <path
        d="M9 18V6.5h4.2a3.6 3.6 0 0 1 0 7.2H9"
        fill="none"
        stroke={ink}
        strokeWidth={2.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  if (state === 'short-stay') {
    return (
      <g fill="none" stroke={ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        <circle cx={12} cy={12} r={7.2} />
        <path d="M12 7.8V12l3 2" />
      </g>
    );
  }
  return (
    <g fill="none" stroke={ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.6 17.5V7h3.4a3.1 3.1 0 0 1 0 6.2H9.6" />
      <path d="M5 5l14 14" strokeWidth={2.8} />
    </g>
  );
}

/** A round badge with the state's symbol. The symbol carries the meaning without the color. */
export function StateBadge({ state, size = 24 }: { state: StreetState; size?: number }) {
  const c = STATE_COLOR[state];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx={12} cy={12} r={12} fill={c.fill} />
      <g transform="translate(12 12) scale(0.82) translate(-12 -12)">
        <StateGlyph state={state} ink={c.ink} />
      </g>
    </svg>
  );
}

export const SearchIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={11} cy={11} r={6.5} />
    <path d="M16 16l4.5 4.5" />
  </Svg>
);
export const MinusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 12h12" />
  </Svg>
);
export const PlusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 12h12M12 6v12" />
  </Svg>
);
export const ChevronRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 5l7 7-7 7" />
  </Svg>
);
export const ChevronLeft = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
);
export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);
export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);
export const ClockIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={12} cy={12} r={8.5} />
    <path d="M12 7v5l3.2 2" />
  </Svg>
);
export const InfoIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={12} cy={12} r={8.5} />
    <path d="M12 11v5.5M12 7.6v.2" />
  </Svg>
);
export const MeterIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={7} y={3} width={10} height={11} rx={5} />
    <path d="M12 14v7M9.5 8.5h5" />
  </Svg>
);
export const PhonePayIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={7} y={2.5} width={10} height={19} rx={2.5} />
    <path d="M11 18h2" />
  </Svg>
);
export const CopyIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={8.5} y={8.5} width={11} height={11} rx={2} />
    <path d="M15.5 5.5v-1a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h1" />
  </Svg>
);
export const OpenIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M13 5h6v6M19 5l-8.5 8.5M10 6H6a1.5 1.5 0 0 0-1.5 1.5V18A1.5 1.5 0 0 0 6 19.5h10.5A1.5 1.5 0 0 0 18 18v-4" />
  </Svg>
);
export const WalkIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx={13} cy={4.5} r={1.8} fill="currentColor" stroke="none" />
    <path d="M9 21l2.2-6-2-2.4 1.3-5 3.2 1.2 1.8 2.6 2.8.9M13.4 14.5l1.8 2.6.6 3.9M10.5 7.6L7.6 9l-.9 3" />
  </Svg>
);
export const CarIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 16v-3.2l1.8-4.6A2 2 0 0 1 7.7 7h8.6a2 2 0 0 1 1.9 1.2L20 12.8V16M4 16h16M4 16v2.2M20 16v2.2M7.5 13h.2M16.3 13h.2" />
  </Svg>
);
export const TurnLeftIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M17 20v-8a3 3 0 0 0-3-3H6M10 5L6 9l4 4" />
  </Svg>
);
export const TurnRightIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 20v-8a3 3 0 0 1 3-3h8M14 5l4 4-4 4" />
  </Svg>
);
export const StraightIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 20V5M7 10l5-5 5 5" />
  </Svg>
);
export const PinIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11z" />
    <circle cx={12} cy={10} r={2.2} />
  </Svg>
);
export const SignIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={5} y={3} width={14} height={10} rx={2} />
    <path d="M12 13v8M9 8h6" />
  </Svg>
);
