// Pieces shared by the phone's screens.

import type { ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { STATE_WORD, fmtDuration, fmtTime } from '../rules/describe';
import type { StreetState } from '../rules/engine';
import { parkedStatus, useSim } from '../store/sim';
import { ChevronRight, ClockIcon, STATE_COLOR, StateBadge, StateGlyph, WalkIcon } from './icons';

/** The state's symbol on a white disc, for use on top of the state's own color. */
export function DiscBadge({ state, size = 24 }: { state: StreetState; size?: number }) {
  const ink = state === 'short-stay' ? STATE_COLOR[state].ink : STATE_COLOR[state].fill;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx={12} cy={12} r={12} fill="#ffffff" />
      <g transform="translate(12 12) scale(0.8) translate(-12 -12)">
        <StateGlyph state={state} ink={ink} />
      </g>
    </svg>
  );
}

/** Status as a symbol, a word and a color together. Never color alone. */
export function StatusChip({ state, soon = false, small = false }: { state: StreetState; soon?: boolean; small?: boolean }) {
  const c = STATE_COLOR[state];
  const word = state === 'short-stay' && soon ? 'Park, ends soon' : STATE_WORD[state];
  return (
    <span className={`ph-chip${small ? ' ph-chip--small' : ''}`} style={{ background: c.fill, color: c.ink }}>
      <DiscBadge state={state} size={small ? 22 : 26} />
      {word}
    </span>
  );
}

export function Button({
  kind = 'primary',
  onClick,
  children,
  disabled,
}: {
  kind?: 'primary' | 'secondary' | 'dark';
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button type="button" className={`ph-btn ph-btn--${kind}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function Sheet({ children, label }: { children: ReactNode; label: string }) {
  return (
    <section className="ph-sheet" aria-label={label}>
      <div className="ph-grabber" aria-hidden="true" />
      {children}
    </section>
  );
}

/**
 * Stays on every screen after parking. With 30 minutes left it turns into a
 * warning that uses a symbol and words as well as color.
 */
export function TimePill({ compact = false }: { compact?: boolean }) {
  const status = useSim(useShallow((s) => parkedStatus(s)));
  const phase = useSim((s) => s.phase);
  const setParkedSheet = useSim((s) => s.setParkedSheet);
  const closeDetails = useSim((s) => s.closeDetails);
  const walkToCar = useSim((s) => s.walkToCar);
  if (!status) return null;
  const { curb, leaveBy, left, soon, over } = status;

  if ((soon || over) && leaveBy !== null && left !== null) {
    const away = phase === 'atDestination' || phase === 'walking';
    return (
      <div className={`ph-warning${over ? ' ph-warning--over' : ''}${compact ? ' ph-warning--compact' : ''}`} role="alert">
        <div className="ph-warning-head">
          {over ? <DiscBadge state="no-parking" size={compact ? 28 : 36} /> : <ClockIcon size={compact ? 28 : 36} />}
          <div>
            <div className="ph-warning-title">{over ? 'Time is up' : `${fmtDuration(left)} left`}</div>
            <div className="ph-warning-sub">
              {over ? `You had to leave by ${fmtTime(leaveBy)}.` : `Leave by ${fmtTime(leaveBy)}.`}
              {away ? ` ${curb.walkMinutes} min walk to your car.` : ''}
            </div>
          </div>
        </div>
        {phase === 'atDestination' && !compact && (
          <Button kind="dark" onClick={walkToCar}>
            <WalkIcon size={20} /> Walk to my car
          </Button>
        )}
      </div>
    );
  }

  const open = () => (phase === 'parked' ? closeDetails() : setParkedSheet(true));
  return (
    <button type="button" className="ph-pill" onClick={open} aria-label="Your parking: open details">
      <StateBadge state="park" size={26} />
      <span className="ph-pill-main">{leaveBy === null ? 'No time limit' : `Leave by ${fmtTime(leaveBy)}`}</span>
      {left !== null && <span className="ph-pill-left">{fmtDuration(left)} left</span>}
      <ChevronRight size={16} />
    </button>
  );
}
