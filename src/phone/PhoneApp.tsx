// The phone app. One component tree that renders entirely from the simulation
// store, so it can be mounted beside the scene and on the car's dashboard at once.

import { useShallow } from 'zustand/react/shallow';
import { DESTINATION, TRIP, curbById, curbName, type Curb } from '../data/scenario';
import { STATE_WORD, dayName, dayOf, fmtDuration, fmtTime, payLine, prohibitionHeadline } from '../rules/describe';
import { ENDING_SOON_MINUTES, type Evaluation, type StreetState } from '../rules/engine';
import { evalCurb, parkedStatus, useSim, type Sim } from '../store/sim';
import { Details } from './Details';
import {
  CheckIcon, ChevronRight, ClockIcon, CloseIcon, CopyIcon, InfoIcon, MeterIcon, MinusIcon, OpenIcon,
  PhonePayIcon, PlusIcon, SearchIcon, StateBadge, StraightIcon, TurnLeftIcon, TurnRightIcon, WalkIcon,
} from './icons';
import { MapView } from './MapView';
import { Button, Sheet, StatusChip, TimePill } from './parts';
import './phone.css';

const minuteOf = (s: Sim) => Math.floor(s.clock + 1e-6);

// --- Small shared pieces ---------------------------------------------------

function PayIcon({ curb }: { curb: Curb }) {
  if (curb.pay === 'phone') return <PhonePayIcon />;
  if (curb.pay === 'meter') return <MeterIcon />;
  return <CheckIcon />;
}

// --- P2: street summary ----------------------------------------------------

type SummaryMode = 'plan' | 'curb';

interface LeaveByProps {
  e: Evaluation;
  mode: SummaryMode;
}

/** "Leave by" is the largest text on the sheet, with the time left beneath it. */
function LeaveBy({ e, mode }: LeaveByProps) {
  if (e.state === 'no-parking') {
    return (
      <div className="ph-leave">
        <div className="ph-leave-none">{prohibitionHeadline(e)}</div>
      </div>
    );
  }
  const lb = e.leaveBy.time;
  if (lb === null) {
    return (
      <div className="ph-leave">
        <div className="ph-leave-label">Leave by</div>
        <div className="ph-leave-time">No limit</div>
        <div className="ph-leave-sub">Nothing applies in the next 24 hours</div>
      </div>
    );
  }
  const otherDay = dayOf(lb) !== dayOf(e.arrival);
  const span = `${fmtDuration(lb - e.arrival)} ${mode === 'plan' ? 'from arrival' : 'left'}`;
  return (
    <div className="ph-leave">
      <div className="ph-leave-label">Leave by</div>
      <div className="ph-leave-time">{fmtTime(lb)}</div>
      <div className="ph-leave-sub">{otherDay ? `${dayName(lb)}, ${span}` : span}</div>
      {e.state === 'short-stay' && (
        <div className="ph-leave-needs">
          <ClockIcon size={16} />
          Your visit needs until {fmtTime(e.visitEnds)}
        </div>
      )}
    </div>
  );
}

function Summary({ curb, mode, title }: { curb: Curb; mode: SummaryMode; title?: string }) {
  const e = useSim((s) => evalCurb(s, curb));
  const openDetails = useSim((s) => s.openDetails);
  const soon = mode === 'curb' && e.stay !== null && e.stay <= ENDING_SOON_MINUTES;
  const pay = e.state === 'no-parking' ? null : payLine(curb);
  return (
    <div className="ph-summary">
      <div className="ph-summary-head">
        <h2 className="ph-street">{title ?? curbName(curb)}</h2>
        {mode === 'plan' && <span className="ph-walk">{curb.walkMinutes} min walk</span>}
      </div>
      <StatusChip state={e.state} soon={soon} />
      <LeaveBy e={e} mode={mode} />
      <div className="ph-rows">
        {pay && (
          <div className="ph-row">
            <PayIcon curb={curb} />
            <span>{pay}</span>
          </div>
        )}
        <button type="button" className="ph-row ph-row--link" onClick={() => openDetails(curb.id)}>
          <InfoIcon />
          <span>Rule details</span>
          <ChevronRight size={18} className="ph-row-chev" />
        </button>
      </div>
    </div>
  );
}

// --- P1: plan --------------------------------------------------------------

function PlanTop() {
  const planned = useSim((s) => s.planned);
  const changePlanned = useSim((s) => s.changePlanned);
  return (
    <div className="ph-top">
      <div className="ph-card ph-plan-card">
        <div className="ph-search" role="search">
          <SearchIcon size={20} />
          <div>
            <div className="ph-search-name">{DESTINATION.name}</div>
            <div className="ph-search-sub">{DESTINATION.address}</div>
          </div>
        </div>
        <div className="ph-stepper">
          <span className="ph-stepper-label">Parked for</span>
          <div className="ph-stepper-ctl">
            <button
              type="button"
              className="ph-round"
              aria-label="Park for 15 minutes less"
              onClick={() => changePlanned(-1)}
              disabled={planned <= TRIP.plannedMin}
            >
              <MinusIcon size={18} />
            </button>
            <output className="ph-stepper-value" aria-live="polite">
              {fmtDuration(planned)}
            </output>
            <button
              type="button"
              className="ph-round"
              aria-label="Park for 15 minutes more"
              onClick={() => changePlanned(1)}
              disabled={planned >= TRIP.plannedMax}
            >
              <PlusIcon size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The arrival time sits with the legend, because the colors are for that time. */
function Legend({ arrival }: { arrival: number }) {
  const items: StreetState[] = ['park', 'short-stay', 'no-parking'];
  return (
    <div className="ph-legend">
      <span className="ph-arrive">Arrive {fmtTime(arrival)}</span>
      <ul className="ph-legend-list" aria-label="Street colors for your arrival time">
        {items.map((state) => (
          <li key={state}>
            <StateBadge state={state} size={17} />
            {STATE_WORD[state]}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlanBottom() {
  const { selected, note } = useSim(useShallow((s) => ({ selected: s.selected, note: s.note })));
  const curb = curbById(selected);
  const e = useSim((s) => evalCurb(s, curb));
  const start = useSim((s) => s.start);
  const pickBest = useSim((s) => s.pickBest);
  return (
    <div className="ph-bottom">
      <Legend arrival={e.arrival} />
      <Sheet label="Selected street">
        <Summary curb={curb} mode="plan" />
        {note && <p className="ph-note">{note}</p>}
        {e.state === 'no-parking' ? (
          <Button kind="secondary" onClick={pickBest}>
            Pick a street for me
          </Button>
        ) : (
          <Button onClick={start}>Start</Button>
        )}
      </Sheet>
    </div>
  );
}

// --- P4: driving -----------------------------------------------------------

function feet(meters: number): string {
  const ft = meters * 3.281;
  if (ft < 60) return 'Now';
  if (ft < 1000) return `${Math.round(ft / 50) * 50} ft`;
  return `${(ft / 5280).toFixed(1)} mi`;
}

function TurnBanner() {
  const view = useSim(
    useShallow((s) => {
      const next = s.maneuvers.find((m) => m.at > s.routeDist + 2) ?? s.maneuvers[s.maneuvers.length - 1];
      if (!next) return null;
      const away = next.at - s.routeDist;
      const minutes = s.arrivalClock === null ? 0 : Math.max(0, Math.ceil(s.arrivalClock - s.clock - 1e-6));
      // The fast-forwarded stretch is not to scale, so it counts minutes, not distance.
      const far = next.icon === 'park' && (s.fast || away > 170);
      return {
        icon: far ? 'straight' : next.icon,
        text: far ? `Continue to ${next.text.split(',')[0]}` : next.text,
        sub: far
          ? `${minutes} min`
          : next.icon === 'park'
            ? 'Parking is on your right'
            : feet(Math.round(away / 15) * 15),
      };
    }),
  );
  if (!view) return null;
  return (
    <div className="ph-top">
      <div className="ph-turn" role="status">
        <div className="ph-turn-icon">
          {view.icon === 'left' ? (
            <TurnLeftIcon size={34} />
          ) : view.icon === 'right' ? (
            <TurnRightIcon size={34} />
          ) : view.icon === 'park' ? (
            <StateBadge state="park" size={38} />
          ) : (
            <StraightIcon size={34} />
          )}
        </div>
        <div>
          <div className="ph-turn-text">{view.text}</div>
          <div className="ph-turn-sub">{view.sub}</div>
        </div>
      </div>
    </div>
  );
}

function DriveChip() {
  const { finalTarget, note, rerouted } = useSim(
    useShallow((s) => ({ finalTarget: s.finalTarget, note: s.note, rerouted: s.rejected.length > 0 })),
  );
  const curb = curbById(finalTarget ?? 'A');
  const e = useSim((s) => evalCurb(s, curb));
  return (
    <div className="ph-bottom">
      <div className="ph-card ph-drive-chip">
        <StateBadge state={e.state} size={40} />
        <div>
          <div className="ph-drive-street">{curbName(curb)}</div>
          <div className="ph-drive-leave">
            {e.leaveBy.time === null ? 'No time limit' : `Leave by ${fmtTime(e.leaveBy.time)}`}
          </div>
        </div>
        {rerouted && note && <p className="ph-note ph-drive-note">{note}</p>}
      </div>
    </div>
  );
}

// --- P5 and P6: at the curb ------------------------------------------------

function ArriveSheet() {
  const { target, finalTarget, phase } = useSim(
    useShallow((s) => ({ target: s.target, finalTarget: s.finalTarget, phase: s.phase })),
  );
  const confirmParked = useSim((s) => s.confirmParked);
  const noSpace = useSim((s) => s.noSpace);
  const keepGoing = useSim((s) => s.keepGoing);
  const curb = curbById(target ?? 'A');
  const passing = phase === 'passing';
  const onward = curbById(finalTarget ?? curb.id);
  return (
    <div className="ph-bottom">
      <Sheet label="At the curb">
        <Summary curb={curb} mode="curb" />
        {passing ? (
          <div className="ph-actions">
            <Button onClick={keepGoing}>Keep going to {onward.street}</Button>
            <Button kind="secondary" onClick={confirmParked}>
              Park here anyway
            </Button>
          </div>
        ) : (
          <div className="ph-actions">
            <Button onClick={confirmParked}>I've parked here</Button>
            <Button kind="secondary" onClick={noSpace}>
              No space here
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function FindingSheet() {
  return (
    <div className="ph-bottom">
      <Sheet label="Re-routing">
        <div className="ph-finding" role="status">
          <span className="ph-spinner" aria-hidden="true" />
          <p>Finding the next street that covers your visit.</p>
        </div>
      </Sheet>
    </div>
  );
}

// --- P7: parked ------------------------------------------------------------

function TimeLeftLine({ left, soon, over }: { left: number | null; soon: boolean; over: boolean }) {
  if (left === null) return <div className="ph-leave-sub">No time limit</div>;
  if (over) {
    return (
      <div className="ph-leave-sub ph-leave-sub--over">
        <StateBadge state="no-parking" size={18} /> Time is up
      </div>
    );
  }
  return (
    <div className={`ph-leave-sub${soon ? ' ph-leave-sub--soon' : ''}`}>
      {soon && <ClockIcon size={17} />}
      {fmtDuration(left)} left
    </div>
  );
}

function PayBlock({ curb }: { curb: Curb }) {
  const copyZone = useSim((s) => s.copyZone);
  const setPayApp = useSim((s) => s.setPayApp);
  const line = payLine(curb);
  if (!line) return null;
  return (
    <div className="ph-pay">
      <div className="ph-row">
        <PayIcon curb={curb} />
        <span>{line}</span>
      </div>
      {curb.pay === 'phone' && curb.zone && (
        <div className="ph-pay-actions">
          <button type="button" className="ph-mini" onClick={() => copyZone(curb.zone!)}>
            <CopyIcon size={16} /> Copy zone
          </button>
          <button type="button" className="ph-mini" onClick={() => setPayApp(true)}>
            <OpenIcon size={16} /> Open parking app
          </button>
        </div>
      )}
    </div>
  );
}

function ParkedSheet({ overlay }: { overlay: boolean }) {
  const status = useSim(useShallow((s) => parkedStatus(s)));
  const moving = useSim((s) => s.motion?.kind === 'pullin');
  const phase = useSim((s) => s.phase);
  const startWalk = useSim((s) => s.startWalk);
  const walkToCar = useSim((s) => s.walkToCar);
  const openDetails = useSim((s) => s.openDetails);
  const setParkedSheet = useSim((s) => s.setParkedSheet);
  if (!status) return null;
  const { curb, leaveBy, left, soon, over } = status;
  return (
    <div className={`ph-bottom${overlay ? ' ph-bottom--overlay' : ''}`}>
      <Sheet label="Your parking">
        {overlay && (
          <button type="button" className="ph-close" aria-label="Close" onClick={() => setParkedSheet(false)}>
            <CloseIcon size={18} />
          </button>
        )}
        <div className="ph-parked-head">
          <span className="ph-parked-tick">
            <CheckIcon size={20} />
          </span>
          <div>
            <h2 className="ph-street">Parked on {curbName(curb)}</h2>
            <p className="ph-saved">Car location saved.</p>
          </div>
        </div>
        <div className="ph-leave">
          <div className="ph-leave-label">Leave by</div>
          <div className="ph-leave-time">{leaveBy === null ? 'No limit' : fmtTime(leaveBy)}</div>
          <TimeLeftLine left={left} soon={soon} over={over} />
        </div>
        <div className="ph-rows">
          <PayBlock curb={curb} />
          <button type="button" className="ph-row ph-row--link" onClick={() => openDetails(curb.id)}>
            <InfoIcon />
            <span>Rule details</span>
            <ChevronRight size={18} className="ph-row-chev" />
          </button>
        </div>
        {phase === 'parked' && (
          <Button onClick={startWalk} disabled={moving}>
            Walk to {DESTINATION.name} ({curb.walkMinutes} min)
          </Button>
        )}
        {overlay && phase === 'atDestination' && (
          <Button kind="secondary" onClick={walkToCar}>
            <WalkIcon size={20} /> Walk to my car ({curb.walkMinutes} min)
          </Button>
        )}
      </Sheet>
    </div>
  );
}

// --- P8 and P9: on foot ----------------------------------------------------

function WalkBanner({ back }: { back: boolean }) {
  const view = useSim(
    useShallow((s) => {
      const curb = s.parked ? curbById(s.parked.curb) : null;
      const end = s.motion?.segs[s.motion.segs.length - 1].c1 ?? s.clock;
      return { curb, minutes: Math.max(0, Math.ceil(end - s.clock - 1e-6)) };
    }),
  );
  return (
    <div className="ph-walkbanner" role="status">
      <div className="ph-walk-icon">
        <WalkIcon size={28} />
      </div>
      <div>
        <div className="ph-walk-text">{back ? 'Walk to your car' : `Walk to ${DESTINATION.name}`}</div>
        <div className="ph-walk-sub">
          {view.minutes} min{back && view.curb ? `, ${curbName(view.curb)}` : `, ${DESTINATION.address}`}
        </div>
      </div>
    </div>
  );
}

function ArrivedSheet() {
  const status = useSim(useShallow((s) => parkedStatus(s)));
  const walkToCar = useSim((s) => s.walkToCar);
  if (!status) return null;
  const warn = status.soon || status.over;
  return (
    <div className="ph-bottom">
      <Sheet label="Arrived">
        <p className="ph-eyebrow">You've arrived</p>
        <h2 className="ph-street">{DESTINATION.name}</h2>
        <p className="ph-body">
          Your car is a {status.curb.walkMinutes} min walk away on {curbName(status.curb)}.
        </p>
        {!warn && (
          <Button kind="secondary" onClick={walkToCar}>
            <WalkIcon size={20} /> Walk to my car
          </Button>
        )}
      </Sheet>
    </div>
  );
}

function AtCarSheet() {
  const status = useSim(useShallow((s) => parkedStatus(s)));
  const endTrip = useSim((s) => s.endTrip);
  if (!status) return null;
  return (
    <div className="ph-bottom">
      <Sheet label="Back at your car">
        <p className="ph-eyebrow">Back at your car</p>
        <h2 className="ph-street">{curbName(status.curb)}</h2>
        <p className="ph-body">
          {status.over
            ? `You had to leave by ${fmtTime(status.leaveBy!)}.`
            : status.leaveBy === null
              ? 'No time limit applies here.'
              : `You are back with ${fmtDuration(status.left!)} to spare.`}
        </p>
        <Button onClick={endTrip}>End trip</Button>
      </Sheet>
    </div>
  );
}

// --- Overlays --------------------------------------------------------------

function PayAppSheet() {
  const curb = useSim((s) => curbById(s.ui.details ?? s.parked?.curb ?? s.selected));
  const setPayApp = useSim((s) => s.setPayApp);
  return (
    <div className="ph-modal" role="dialog" aria-label="Parking app">
      <div className="ph-modal-card">
        <span className="ph-modal-icon">
          <PhonePayIcon size={26} />
        </span>
        <h2 className="ph-street">Your parking app would open here</h2>
        <p className="ph-body">
          Zone {curb.zone} would already be filled in. This is a prototype, so no payment is made.
        </p>
        <Button onClick={() => setPayApp(false)}>Back to Maps</Button>
      </div>
    </div>
  );
}

function StatusBar() {
  const minute = useSim(minuteOf);
  return (
    <div className="ph-status" aria-hidden="true">
      <span className="ph-status-time">{fmtTime(minute)}</span>
      <span className="ph-status-right">
        <svg width="18" height="12" viewBox="0 0 18 12">
          <rect x="0" y="8" width="3" height="4" rx="1" />
          <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
          <rect x="10" y="3" width="3" height="9" rx="1" />
          <rect x="15" y="0" width="3" height="12" rx="1" />
        </svg>
        <svg width="26" height="12" viewBox="0 0 26 12">
          <rect x="0.75" y="0.75" width="21.5" height="10.5" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <rect x="3" y="3" width="15" height="6" rx="1.5" />
          <rect x="23.5" y="4" width="2" height="4" rx="1" />
        </svg>
      </span>
    </div>
  );
}

// --- The app ---------------------------------------------------------------

export function PhoneApp() {
  const { phase, details, payApp, parkedSheet, toast, hasParked } = useSim(
    useShallow((s) => ({
      phase: s.phase,
      details: s.ui.details,
      payApp: s.ui.payApp,
      parkedSheet: s.ui.parkedSheet,
      toast: s.ui.toast,
      hasParked: !!s.parked,
    })),
  );
  const onFoot = phase === 'walking' || phase === 'atDestination' || phase === 'walkingBack' || phase === 'atCar';
  // After parking, the time left is on every screen: in the parked sheet itself, or in the pill.
  const showPill = hasParked && onFoot && !details && !parkedSheet;

  return (
    <div className="ph-screen" data-phase={phase}>
      <MapView />
      <StatusBar />

      {phase === 'plan' && <PlanTop />}
      {phase === 'driving' && <TurnBanner />}
      {showPill && (
        <div className="ph-top ph-top--foot">
          <TimePill />
          {(phase === 'walking' || phase === 'walkingBack') && <WalkBanner back={phase === 'walkingBack'} />}
        </div>
      )}

      {phase === 'plan' && <PlanBottom />}
      {phase === 'driving' && <DriveChip />}
      {phase === 'finding' && <FindingSheet />}
      {(phase === 'arriving' || phase === 'passing') && <ArriveSheet />}
      {phase === 'parked' && <ParkedSheet overlay={false} />}
      {phase === 'atDestination' && <ArrivedSheet />}
      {phase === 'atCar' && <AtCarSheet />}
      {parkedSheet && onFoot && <ParkedSheet overlay />}

      {details && <Details curbId={details} showPill={hasParked} />}
      {payApp && <PayAppSheet />}
      {toast && (
        <div className="ph-toast" role="status">
          <CheckIcon size={16} /> {toast}
        </div>
      )}
      <div className="ph-home-bar" aria-hidden="true" />
    </div>
  );
}
