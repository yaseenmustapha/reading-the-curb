// The 2D map inside the phone. Drawn from the scenario data: no tiles, no map service.

import { memo, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  BLOCKS, CREEK, CURBS, DESTINATION, EXTENT, HOME, HOME_Y, LANDMARKS, PARK_LANE, ROAD_HALF, STREETS,
  curbName, type Curb, type Pt,
} from '../data/scenario';
import { STATE_WORD } from '../rules/describe';
import type { StreetState } from '../rules/engine';
import { between, bounds, lerp, type Poly, type Pose } from '../sim/geometry';
import { evalCurb, useSim, type Phase } from '../store/sim';
import { STATE_COLOR, StateGlyph } from './icons';

export const PHONE_W = 390;
export const PHONE_H = 844;

interface Cam {
  /** World point at the anchor. */
  cx: number;
  cy: number;
  /** Pixels per meter. */
  s: number;
  /** Screen point the world point sits at. */
  ax: number;
  ay: number;
}

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const sameCam = (a: Cam, b: Cam) => a.cx === b.cx && a.cy === b.cy && a.s === b.s && a.ax === b.ax && a.ay === b.ay;

/**
 * Eases the map toward its target view, so it follows the car and changes of
 * screen do not jump. One loop runs for the life of the map: it must not restart
 * when the target moves, or it would never get to run while the car is driving.
 */
function useSmoothCam(target: Cam): Cam {
  const [cam, setCam] = useState(target);
  const camRef = useRef(target);
  const targetRef = useRef(target);
  targetRef.current = target;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      const from = camRef.current;
      const to = targetRef.current;
      if (!sameCam(from, to)) {
        const far = Math.hypot(from.cx - to.cx, from.cy - to.cy) * to.s > 1400;
        const k = 1 - Math.exp(-dt * 12);
        const next: Cam = {
          cx: lerp(from.cx, to.cx, k),
          cy: lerp(from.cy, to.cy, k),
          s: lerp(from.s, to.s, k),
          ax: lerp(from.ax, to.ax, k),
          ay: lerp(from.ay, to.ay, k),
        };
        const close =
          Math.abs(next.cx - to.cx) * to.s < 0.4 &&
          Math.abs(next.cy - to.cy) * to.s < 0.4 &&
          Math.abs(next.s - to.s) < 0.004 &&
          Math.abs(next.ay - to.ay) < 0.4;
        camRef.current = far || close || reducedMotion() ? to : next;
        setCam(camRef.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return cam;
}

function fit(points: Pt[], top: number, bottom: number, maxScale: number): Cam {
  const b = bounds(points);
  const w = Math.max(20, b.x1 - b.x0);
  const h = Math.max(20, b.y1 - b.y0);
  const room = PHONE_H - top - bottom;
  return {
    cx: (b.x0 + b.x1) / 2,
    cy: (b.y0 + b.y1) / 2,
    s: Math.min(maxScale, (PHONE_W - 90) / w, (room - 90) / h),
    ax: PHONE_W / 2,
    ay: top + room / 2,
  };
}

function targetCam(phase: Phase, car: Pose, walker: Pose | null, route: Poly | null, spot: Pt | null): Cam {
  const mid = (top: number, bottom: number) => top + (PHONE_H - top - bottom) / 2;
  switch (phase) {
    case 'plan':
      return { cx: 32, cy: 62, s: 1.42, ax: PHONE_W / 2, ay: mid(166, 452) };
    case 'driving': {
      const ahead = 22;
      return {
        cx: car.x + Math.cos(car.heading) * ahead,
        cy: car.y + Math.sin(car.heading) * ahead,
        s: 2.5,
        ax: PHONE_W / 2,
        ay: mid(150, 110),
      };
    }
    case 'finding':
      return { cx: car.x, cy: car.y, s: 2.5, ax: PHONE_W / 2, ay: mid(60, 200) };
    case 'arriving':
    case 'passing':
      return { cx: car.x, cy: car.y, s: 2.7, ax: PHONE_W / 2, ay: mid(60, 420) };
    case 'parked':
    case 'atCar':
      return { cx: spot?.[0] ?? car.x, cy: spot?.[1] ?? car.y, s: 2.7, ax: PHONE_W / 2, ay: mid(60, 430) };
    case 'walking':
    case 'walkingBack':
      return route ? fit(route.pts, 210, 80, 3.4) : { cx: car.x, cy: car.y, s: 2.6, ax: PHONE_W / 2, ay: 420 };
    case 'atDestination': {
      const pts: Pt[] = [DESTINATION.pin, ...(spot ? [spot] : [])];
      return fit(pts, 210, 230, 3);
    }
    default:
      return { cx: walker?.x ?? car.x, cy: walker?.y ?? car.y, s: 2.6, ax: PHONE_W / 2, ay: 420 };
  }
}

// --- Static layers ---------------------------------------------------------

const Y = (y: number) => -y;
const line = (pts: Pt[]) => pts.map(([x, y]) => `${x.toFixed(2)},${Y(y).toFixed(2)}`).join(' ');

const MapBase = memo(function MapBase() {
  const suburbStreets: number[] = [];
  for (let y = -160; y > HOME_Y - 40; y -= 90) suburbStreets.push(y);
  const pad = 400;
  return (
    <g>
      <rect x={EXTENT.x0 - pad} y={Y(EXTENT.y1 + pad)} width={EXTENT.x1 - EXTENT.x0 + pad * 2} height={EXTENT.y1 - HOME_Y + pad * 2} fill="#eef0f3" />
      {/* Mill Creek */}
      <path
        d={`M ${EXTENT.x0 - pad} ${Y(CREEK.y1 - 4)} C ${-20} ${Y(CREEK.y1 + 6)}, ${80} ${Y(CREEK.y1 - 8)}, ${EXTENT.x1 + pad} ${Y(CREEK.y1)} L ${EXTENT.x1 + pad} ${Y(CREEK.y0)} C ${80} ${Y(CREEK.y0 - 8)}, ${-20} ${Y(CREEK.y0 + 6)}, ${EXTENT.x0 - pad} ${Y(CREEK.y0 - 4)} Z`}
        fill="#c3dcf2"
      />
      {/* Residential streets on the way in */}
      {suburbStreets.map((y) => (
        <line key={y} x1={-180} x2={180} y1={Y(y)} y2={Y(y)} stroke="#ffffff" strokeWidth={8} />
      ))}
      {BLOCKS.map((b) => (
        <rect
          key={b.id}
          x={b.x0}
          y={Y(b.y1)}
          width={b.x1 - b.x0}
          height={b.y1 - b.y0}
          rx={3}
          fill={b.kind === 'park' ? '#cfe6cf' : '#e1e5ea'}
        />
      ))}
      {LANDMARKS.map((l) => (
        <rect
          key={l.id}
          x={l.x0}
          y={Y(l.y1)}
          width={l.x1 - l.x0}
          height={l.y1 - l.y0}
          rx={2}
          fill={l.id === 'coffee' ? '#fbe3c4' : '#d3d9e1'}
          stroke={l.id === 'coffee' ? '#d9903a' : 'none'}
          strokeWidth={0.8}
        />
      ))}
      {/* Roads */}
      {STREETS.map((st) =>
        st.axis === 'ns' ? (
          <line key={st.id} x1={st.at} x2={st.at} y1={Y(st.from)} y2={Y(st.to + pad)} stroke="#ffffff" strokeWidth={ROAD_HALF * 2} />
        ) : (
          <line key={st.id} x1={st.from - pad} x2={st.to + pad} y1={Y(st.at)} y2={Y(st.at)} stroke="#ffffff" strokeWidth={ROAD_HALF * 2} />
        ),
      )}
      {/* Home */}
      <rect x={HOME.house.x0} y={Y(HOME.house.y1)} width={HOME.house.x1 - HOME.house.x0} height={HOME.house.y1 - HOME.house.y0} rx={2} fill="#d3d9e1" />
      <line x1={HOME.house.x0 + 8} x2={0} y1={Y(HOME_Y)} y2={Y(HOME_Y)} stroke="#ffffff" strokeWidth={5} />
    </g>
  );
});

interface LabelSpec {
  x: number;
  y: number;
  text: string;
  rotate?: number;
  kind: 'street' | 'place' | 'park' | 'water';
}

const LABELS: LabelSpec[] = [
  ...[-45, 45, 122, 160].map((y) => ({ x: 0, y, text: 'Oak St', rotate: -90, kind: 'street' as const })),
  ...[-45, 45, 160].map((y) => ({ x: 100, y, text: 'Main St', rotate: -90, kind: 'street' as const })),
  ...[-55, 50, 150].map((x) => ({ x, y: 0, text: '4th Ave', kind: 'street' as const })),
  ...[-50, 50, 155].map((x) => ({ x, y: 90, text: 'Elm St', kind: 'street' as const })),
  { x: -55, y: 140, text: 'Civic Park', kind: 'park' },
  { x: 67, y: 121, text: 'Downtown Books', kind: 'place' },
  { x: 136, y: 54, text: 'City Market', kind: 'place' },
  { x: 45, y: -77, text: 'Mill Creek', kind: 'water' },
  { x: -30, y: HOME_Y + 12, text: 'Home', kind: 'place' },
];

const LABEL_STYLE: Record<LabelSpec['kind'], { fill: string; size: number; weight: number }> = {
  street: { fill: '#7d8796', size: 10, weight: 600 },
  place: { fill: '#5b6676', size: 10, weight: 600 },
  park: { fill: '#2f6b3a', size: 10.5, weight: 600 },
  water: { fill: '#3f6f9c', size: 10, weight: 600 },
};

const MapLabels = memo(function MapLabels({ s }: { s: number }) {
  return (
    <g aria-hidden="true">
      {LABELS.map((l, i) => {
        const st = LABEL_STYLE[l.kind];
        return (
          <text
            key={i}
            transform={`translate(${l.x} ${Y(l.y)}) scale(${1 / s}) rotate(${l.rotate ?? 0})`}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={st.size}
            fontWeight={st.weight}
            fill={st.fill}
            style={{ letterSpacing: l.kind === 'street' ? 0.3 : 0 }}
          >
            {l.text}
          </text>
        );
      })}
    </g>
  );
});

// --- Curbs -----------------------------------------------------------------

/** Line pattern per state, so the streets still differ with the color taken away. */
const DASH: Record<StreetState, number[] | null> = {
  park: null,
  'short-stay': [11, 5],
  'no-parking': [2.5, 4.5],
};

/** From the middle of the parking lane out to the curb itself. */
const TO_CURB = ROAD_HALF - PARK_LANE;

/**
 * The strip that marks a curb, as an SVG path. Its long outer edge lies flat on
 * the curb. Only the two corners on the road side are rounded, so the shape
 * itself shows which side of the street it belongs to.
 *
 * `thick` and `dash` are in screen pixels. A dashed strip is cut into whole
 * pieces, so both ends always finish on a full piece with its rounded corner.
 */
function stripPath(curb: Curb, s: number, thick: number, dash: number[] | null): string {
  const [x0, y0] = curb.p0;
  const [x1, y1] = curb.p1;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const dir: Pt = [(x1 - x0) / len, (y1 - y0) / len];
  const out: Pt = [dir[1], -dir[0]]; // toward the sidewalk
  const t = thick / s;
  /** A point `u` meters along the curb and `v` meters in from it toward the road. */
  const pt = (u: number, v: number) => {
    const off = TO_CURB - v;
    return `${(x0 + dir[0] * u + out[0] * off).toFixed(2)} ${Y(y0 + dir[1] * u + out[1] * off).toFixed(2)}`;
  };

  const pieces: [number, number][] = [];
  if (!dash) pieces.push([0, len]);
  else {
    const gap = dash[1] / s;
    const count = Math.max(1, Math.round((len + gap) / (dash[0] / s + gap)));
    const period = (len + gap) / count;
    for (let i = 0; i < count; i++) pieces.push([i * period, i * period + period - gap]);
  }

  return pieces
    .map(([u0, u1], i) => {
      // About half the strip's thickness: clearly rounded, but still boxy.
      const r = Math.min(t * 0.5, (u1 - u0) / 2);
      const r0 = i === 0 ? r : 0;
      const r1 = i === pieces.length - 1 ? r : 0;
      return [
        `M ${pt(u0, 0)}`,
        `L ${pt(u1, 0)}`,
        `L ${pt(u1, t - r1)}`,
        `Q ${pt(u1, t)} ${pt(u1 - r1, t)}`,
        `L ${pt(u0 + r0, t)}`,
        `Q ${pt(u0, t)} ${pt(u0, t - r0)}`,
        'Z',
      ].join(' ');
    })
    .join(' ');
}

interface CurbMarkProps {
  curb: Curb;
  state: StreetState;
  s: number;
  selected: boolean;
  dimmed: boolean;
  /** Where along the curb the symbol sits, 0 to 1. */
  badgeT: number;
  onSelect?: (id: string) => void;
}

const CurbMark = memo(function CurbMark({ curb, state, s, selected, dimmed, badgeT, onSelect }: CurbMarkProps) {
  const color = STATE_COLOR[state];
  const [x0, y0] = curb.p0;
  const [x1, y1] = curb.p1;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const dir: Pt = [(x1 - x0) / len, (y1 - y0) / len];
  const out: Pt = [dir[1], -dir[0]]; // toward the sidewalk
  // The symbol sits on the sidewalk side, just clear of the strip.
  const badgeOff = TO_CURB + 13 / s;
  const badgeAt: Pt = [x0 + (x1 - x0) * badgeT + out[0] * badgeOff, y0 + (y1 - y0) * badgeT + out[1] * badgeOff];
  const strip = stripPath(curb, s, selected ? 9 : 7, DASH[state]);
  const label = `${curbName(curb)}: ${STATE_WORD[state]}`;
  const interactive = !!onSelect;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect?.(curb.id);
    }
  };
  return (
    <g
      className={interactive ? 'ph-curb ph-curb--tap' : 'ph-curb'}
      opacity={dimmed ? 0.55 : 1}
      role={interactive ? 'button' : 'img'}
      aria-label={label}
      aria-pressed={interactive ? selected : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={interactive ? () => onSelect(curb.id) : undefined}
      onKeyDown={interactive ? onKey : undefined}
    >
      {/* The outline is painted under the fill, so it only shows outside the strip. */}
      <path
        d={strip}
        fill={color.fill}
        stroke={selected ? '#1b2330' : '#ffffff'}
        strokeWidth={(selected ? 4.4 : 2.4) / s}
        strokeLinejoin="miter"
        paintOrder="stroke"
      />
      <g transform={`translate(${badgeAt[0]} ${Y(badgeAt[1])}) scale(${(selected ? 1.25 : 1) / s})`}>
        <circle r={12.5} fill="#ffffff" />
        {selected && <circle r={14.5} fill="none" stroke="#1b2330" strokeWidth={2} />}
        <circle r={10.5} fill={color.fill} />
        <g transform="scale(0.72) translate(-12 -12)">
          <StateGlyph state={state} ink={color.ink} />
        </g>
      </g>
      {interactive && (
        <line className="ph-curb-hit" x1={x0} y1={Y(y0)} x2={x1} y2={Y(y1)} stroke="transparent" strokeWidth={30 / s} strokeLinecap="round" />
      )}
    </g>
  );
});

// --- The map ---------------------------------------------------------------

export function MapView() {
  const { phase, car, walker, route, routeKind, routeDist, parked, selected, planned, target } = useSim(
    useShallow((s) => ({
      phase: s.phase,
      car: s.car,
      walker: s.walker,
      route: s.route,
      routeKind: s.routeKind,
      routeDist: s.routeDist,
      parked: s.parked,
      selected: s.selected,
      planned: s.planned,
      target: s.target,
    })),
  );
  // Whole minutes only, so the streets re-color when the answer can change and not every frame.
  const minute = useSim((s) => Math.floor(s.clock + 1e-6));
  const selectCurb = useSim((s) => s.selectCurb);
  const motionKind = useSim((s) => s.motion?.kind ?? null);

  const cam = useSmoothCam(targetCam(phase, car, walker, route, parked?.spot ?? null));
  const s = cam.s;

  const sim = useSim.getState();
  void minute;
  void planned;
  const states = CURBS.map((c) => evalCurb(sim, c).state);

  const showCar = phase === 'driving' || phase === 'arriving' || phase === 'finding' || phase === 'passing';
  const showPin = !!parked && !(phase === 'parked' && motionKind === 'pullin');
  const pinAt = parked?.spot ?? null;

  let routePts: Pt[] | null = null;
  if (route && routeKind === 'drive') routePts = between(route, routeDist, route.len);
  else if (route && phase === 'walking') routePts = between(route, routeDist, route.len);
  else if (route && phase === 'walkingBack') routePts = between(route, 0, routeDist);

  const focus = phase === 'plan' ? selected : (parked?.curb ?? target ?? selected);

  return (
    <svg className="ph-map" width={PHONE_W} height={PHONE_H} viewBox={`0 0 ${PHONE_W} ${PHONE_H}`} role="group" aria-label="Map of downtown streets">
      <g transform={`translate(${cam.ax - cam.cx * s} ${cam.ay + cam.cy * s}) scale(${s})`}>
        <MapBase />
        <MapLabels s={Math.round(s * 20) / 20} />

        {CURBS.map((c, i) => (
          <CurbMark
            key={c.id}
            curb={c}
            state={states[i]}
            s={s}
            selected={c.id === focus}
            dimmed={phase !== 'plan' && c.id !== focus}
            badgeT={phase !== 'plan' && c.id === focus ? 0.88 : 0.5}
            onSelect={phase === 'plan' ? selectCurb : undefined}
          />
        ))}

        {routePts && routePts.length > 1 && routeKind === 'drive' && (
          <g aria-hidden="true">
            <polyline points={line(routePts)} fill="none" stroke="#ffffff" strokeWidth={9 / s} strokeLinecap="round" strokeLinejoin="round" />
            <polyline points={line(routePts)} fill="none" stroke="#1b5fd9" strokeWidth={5.5 / s} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
        {routePts && routePts.length > 1 && routeKind === 'walk' && (
          <polyline
            aria-hidden="true"
            points={line(routePts)}
            fill="none"
            stroke="#1b5fd9"
            strokeWidth={5 / s}
            strokeLinecap="round"
            strokeDasharray={`${0.1 / s} ${9 / s}`}
          />
        )}

        {/* Destination */}
        <g transform={`translate(${DESTINATION.pin[0]} ${Y(DESTINATION.pin[1])}) scale(${1 / s})`} aria-hidden="true">
          <path d="M0 0c-1.5-6-9-11-9-18.5a9 9 0 0 1 18 0C9-11 1.5-6 0 0z" fill="#1b2330" stroke="#ffffff" strokeWidth={1.6} />
          <circle cy={-18.5} r={3.4} fill="#ffffff" />
          <g transform="translate(0 12)">
            <rect x={-46} y={-9} width={92} height={18} rx={9} fill="#1b2330" />
            <text textAnchor="middle" dominantBaseline="central" fontSize={10.5} fontWeight={700} fill="#ffffff">
              {DESTINATION.short}
            </text>
          </g>
        </g>

        {/* Saved car location */}
        {showPin && pinAt && (
          <g transform={`translate(${pinAt[0]} ${Y(pinAt[1])}) scale(${1 / s})`} role="img" aria-label="Your car, location saved">
            <rect x={-13} y={-13} width={26} height={26} rx={7} fill="#1b2330" stroke="#ffffff" strokeWidth={2} />
            <g transform="translate(-9 -9) scale(0.75)" fill="none" stroke="#ffffff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 16v-3.2l1.8-4.6A2 2 0 0 1 7.7 7h8.6a2 2 0 0 1 1.9 1.2L20 12.8V16M4 16h16M4 16v2.2M20 16v2.2" />
            </g>
            <g transform="translate(0 25)">
              <rect x={-28} y={-9} width={56} height={18} rx={9} fill="#ffffff" stroke="#c9d0da" />
              <text textAnchor="middle" dominantBaseline="central" fontSize={10.5} fontWeight={700} fill="#1b2330">
                Your car
              </text>
            </g>
          </g>
        )}

        {/* The car while driving */}
        {(showCar || (phase === 'parked' && motionKind === 'pullin')) && (
          <g transform={`translate(${car.x} ${Y(car.y)}) scale(${1 / s}) rotate(${(-car.heading * 180) / Math.PI})`} aria-hidden="true">
            <circle r={15} fill="#1b5fd9" opacity={0.18} />
            <circle r={10.5} fill="#1b5fd9" stroke="#ffffff" strokeWidth={2.5} />
            <path d="M5.5 0L-3.5 4.6L-1.6 0L-3.5-4.6Z" fill="#ffffff" />
          </g>
        )}

        {/* The driver on foot */}
        {walker && (
          <g transform={`translate(${walker.x} ${Y(walker.y)}) scale(${1 / s})`} aria-hidden="true">
            <circle r={13} fill="#1b5fd9" opacity={0.18} />
            <circle r={7.5} fill="#1b5fd9" stroke="#ffffff" strokeWidth={2.5} />
          </g>
        )}
      </g>
    </svg>
  );
}
