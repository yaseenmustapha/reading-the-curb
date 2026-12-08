// P3: rule details. One tap from the summary.

import { LINKS, NODES, TRIP, curbById, curbName, type Curb } from '../data/scenario';
import { explain, signPlates } from '../rules/describe';
import type { StreetState } from '../rules/engine';
import { evalCurb, parkedStatus, useSim } from '../store/sim';
import {
  CheckIcon, ChevronLeft, CopyIcon, MeterIcon, OpenIcon, PhonePayIcon, PinIcon, SignIcon, STATE_COLOR,
} from './icons';
import { StatusChip, TimePill } from './parts';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The street that crosses at a node, if there is one. */
function crossStreet(node: string, street: string): string | null {
  const hit = LINKS.find(([a, b, name]) => (a === node || b === node) && name !== street);
  return hit ? hit[2] : null;
}

const STRIP = 9;

/**
 * The covered stretch, drawn the same way as on the map: flat against the curb,
 * with only the two road-side corners rounded.
 *
 * `edge` is the curb's position across the street, `inward` (1 or -1) points
 * from the curb toward the middle of the road, and `a0` to `a1` is the stretch
 * along the street.
 */
function stripPath(axis: 'vertical' | 'horizontal', edge: number, inward: number, a0: number, a1: number): string {
  const inner = edge + inward * STRIP;
  const r = STRIP * 0.5;
  const turn = edge + inward * (STRIP - r);
  // Written for a vertical street as (across, along), and flipped for a horizontal one.
  const p = (across: number, along: number) => (axis === 'vertical' ? `${across} ${along}` : `${along} ${across}`);
  return [
    `M ${p(edge, a0)}`,
    `L ${p(edge, a1)}`,
    `L ${p(turn, a1)}`,
    `Q ${p(inner, a1)} ${p(inner, a1 - r)}`,
    `L ${p(inner, a0 + r)}`,
    `Q ${p(inner, a0)} ${p(turn, a0)}`,
    'Z',
  ].join(' ');
}

/** A small picture of the block: which side is covered, and between which streets. */
function BlockDiagram({ curb, state }: { curb: Curb; state: StreetState }) {
  const color = STATE_COLOR[state].fill;
  const [a, b] = curb.edge;
  const vertical = NODES[a][0] === NODES[b][0];
  // Order the two ends south to north, or west to east, to match the map.
  const axis = vertical ? 1 : 0;
  const [lo, hi] = NODES[a][axis] < NODES[b][axis] ? [a, b] : [b, a];
  const loName = crossStreet(lo, curb.street);
  const hiName = crossStreet(hi, curb.street);
  const W = 318;
  const H = 168;
  const road = 34;
  const cross = 26;
  const label = { fontSize: 11.5, fontWeight: 600, fill: '#5b6676' } as const;
  const far = curb.side === 'east' || curb.side === 'north';
  const opposite = { east: 'west', west: 'east', north: 'south', south: 'north' }[curb.side];

  if (vertical) {
    const cx = W / 2;
    const top = 24;
    const bottom = H - 24;
    const edgeX = far ? cx + road / 2 : cx - road / 2;
    return (
      <svg className="ph-diagram" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${capital(curb.side)} side of ${curb.street}, ${curb.stretch}`}>
        <rect width={W} height={H} rx={12} fill="#e6eaf0" />
        <rect x={cx - road / 2} y={0} width={road} height={H} fill="#ffffff" />
        {hiName && <rect x={0} y={top - cross / 2} width={W} height={cross} fill="#ffffff" />}
        {loName && <rect x={0} y={bottom - cross / 2} width={W} height={cross} fill="#ffffff" />}
        {hiName && <text x={14} y={top + 4} {...label}>{hiName}</text>}
        {loName && <text x={14} y={bottom + 4} {...label}>{loName}</text>}
        <text x={cx} y={H / 2} {...label} textAnchor="middle" transform={`rotate(-90 ${cx} ${H / 2})`} dominantBaseline="central">
          {curb.street}
        </text>
        <path
          d={stripPath('vertical', edgeX, far ? -1 : 1, hiName ? top + cross / 2 + 4 : 8, loName ? bottom - cross / 2 - 4 : H - 8)}
          fill={color}
        />
        <text x={far ? edgeX + 14 : edgeX - 14} y={H / 2 - 2} fontSize={14} fontWeight={800} fill="#1b2330" textAnchor={far ? 'start' : 'end'}>
          {capital(curb.side)} side
        </text>
        <text x={far ? edgeX + 14 : edgeX - 14} y={H / 2 + 15} fontSize={11.5} fontWeight={600} fill="#5b6676" textAnchor={far ? 'start' : 'end'}>
          This rule
        </text>
        <text x={far ? cx - road / 2 - 14 : cx + road / 2 + 14} y={H / 2 + 4} fontSize={11.5} fontWeight={600} fill="#8a93a1" textAnchor={far ? 'end' : 'start'}>
          {capital(opposite)} side
        </text>
        <NorthMark x={W - 22} y={H / 2} />
      </svg>
    );
  }

  const cy = H / 2;
  const left = 46;
  const right = W - 46;
  const edgeY = far ? cy - road / 2 : cy + road / 2;
  return (
    <svg className="ph-diagram" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${capital(curb.side)} side of ${curb.street}, ${curb.stretch}`}>
      <rect width={W} height={H} rx={12} fill="#e6eaf0" />
      <rect x={0} y={cy - road / 2} width={W} height={road} fill="#ffffff" />
      {loName && <rect x={left - cross / 2} y={0} width={cross} height={H} fill="#ffffff" />}
      {hiName && <rect x={right - cross / 2} y={0} width={cross} height={H} fill="#ffffff" />}
      {loName && (
        <text x={left} y={H - 30} {...label} textAnchor="middle" dominantBaseline="central" transform={`rotate(-90 ${left} ${H - 30})`}>
          {loName}
        </text>
      )}
      {hiName && (
        <text x={right} y={H - 30} {...label} textAnchor="middle" dominantBaseline="central" transform={`rotate(-90 ${right} ${H - 30})`}>
          {hiName}
        </text>
      )}
      <text x={W / 2} y={cy + 4} {...label} textAnchor="middle">
        {curb.street}
      </text>
      <path
        d={stripPath('horizontal', edgeY, far ? 1 : -1, loName ? left + cross / 2 + 4 : 8, hiName ? right - cross / 2 - 4 : W - 8)}
        fill={color}
      />
      <text x={W / 2} y={far ? edgeY - 26 : edgeY + 24} fontSize={14} fontWeight={800} fill="#1b2330" textAnchor="middle">
        {capital(curb.side)} side
      </text>
      <text x={W / 2} y={far ? edgeY - 11 : edgeY + 39} fontSize={11.5} fontWeight={600} fill="#5b6676" textAnchor="middle">
        This rule
      </text>
      <text x={W / 2} y={far ? cy + road / 2 + 20 : cy - road / 2 - 12} fontSize={11.5} fontWeight={600} fill="#8a93a1" textAnchor="middle">
        {capital(opposite)} side
      </text>
      <NorthMark x={W - 16} y={22} />
    </svg>
  );
}

function NorthMark({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true" fill="#5b6676">
      <path d="M0 -12l4.5 8h-9z" />
      <text y={9} fontSize={10.5} fontWeight={700} textAnchor="middle">
        N
      </text>
    </g>
  );
}

const TONE = {
  red: '#c93636',
  green: '#177a43',
  blue: '#1b4fa8',
} as const;

/** The stack of static signs on the pole, so the driver can check the source. */
export function PostedSigns({ curb }: { curb: Curb }) {
  return (
    <div className="ph-signs" role="img" aria-label={`Posted signs: ${signPlates(curb).map((p) => p.lines.join(' ')).join('. ')}`}>
      <div className="ph-signs-pole" aria-hidden="true" />
      {signPlates(curb).map((plate, i) => (
        <div key={i} className="ph-sign" style={{ borderColor: TONE[plate.tone], color: TONE[plate.tone] }}>
          {plate.lines.map((l, j) => (
            <div key={j}>{l}</div>
          ))}
          {plate.tone !== 'blue' && <div className="ph-sign-arrow" aria-hidden="true">⟷</div>}
        </div>
      ))}
    </div>
  );
}

export function Details({ curbId }: { curbId: string }) {
  const curb = curbById(curbId);
  // The page stays about the rule. The time left only appears here once it is a warning.
  const warn = useSim((s) => {
    const p = parkedStatus(s);
    return !!p && (p.soon || p.over);
  });
  const e = useSim((s) => evalCurb(s, curb));
  const closeDetails = useSim((s) => s.closeDetails);
  const copyZone = useSim((s) => s.copyZone);
  const setPayApp = useSim((s) => s.setPayApp);
  const canPark = e.state !== 'no-parking';

  return (
    <div className="ph-details" role="dialog" aria-label={`Rule details for ${curbName(curb)}`}>
      {warn && (
        <div className="ph-details-pill">
          <TimePill compact />
        </div>
      )}
      <header className="ph-details-head">
        <button type="button" className="ph-back" onClick={closeDetails} aria-label="Back">
          <ChevronLeft size={22} />
        </button>
        <div>
          <div className="ph-eyebrow">Rule details</div>
          <h2 className="ph-street">{curbName(curb)}</h2>
        </div>
      </header>

      <div className="ph-details-body">
        <section
          className="ph-dcard ph-dcard--answer"
          aria-label="What the rules mean for you"
          style={{ borderLeftColor: STATE_COLOR[e.state].fill }}
        >
          <StatusChip state={e.state} small />
          <p className="ph-plain">{explain(curb, e)}</p>
          <p className="ph-updated">
            <CheckIcon size={15} />
            <span>
              Rules updated {TRIP.rulesUpdated}. Source: {TRIP.rulesSource}.
            </span>
          </p>
        </section>

        <section className="ph-dcard">
          <h3 className="ph-h3">
            <span className="ph-h3-icon"><PinIcon size={17} /></span>
            Where it applies
          </h3>
          <BlockDiagram curb={curb} state={e.state} />
          <p className="ph-caption">
            {capital(curb.side)} side, {curb.stretch}
          </p>
        </section>

        {canPark && curb.pay && (
          <section className="ph-dcard">
            <h3 className="ph-h3">
            <span className="ph-h3-icon">{curb.pay === 'phone' ? <PhonePayIcon size={17} /> : <MeterIcon size={17} />}</span>
            How to pay
          </h3>
            {curb.pay === 'meter' && <p className="ph-body">Pay at the meter beside your space.</p>}
            {curb.pay === 'free' && <p className="ph-body">Free. There is nothing to pay.</p>}
            {curb.pay === 'phone' && curb.zone && (
              <>
                <p className="ph-body">
                  Pay by phone, zone <strong className="ph-zone">{curb.zone}</strong>
                </p>
                <div className="ph-pay-actions">
                  <button type="button" className="ph-mini" onClick={() => copyZone(curb.zone!)}>
                    <CopyIcon size={16} /> Copy zone
                  </button>
                  <button type="button" className="ph-mini" onClick={() => setPayApp(true)}>
                    <OpenIcon size={16} /> Open parking app
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        <section className="ph-dcard">
          <h3 className="ph-h3">
            <span className="ph-h3-icon"><SignIcon size={17} /></span>
            Posted signs
          </h3>
          <div className="ph-signs-bed">
            <PostedSigns curb={curb} />
          </div>
        </section>
      </div>
    </div>
  );
}
