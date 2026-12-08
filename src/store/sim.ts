// The one simulation store. The phone beside the scene, the phone on the
// dashboard and the 3D scene all render from it. The clock is simulated and only
// moves when a motion or the director moves it. Nothing reads the real time.

import { create } from 'zustand';
import { CURBS, HOME, TRIP, curbById, curbName, type Curb, type Pt } from '../data/scenario';
import { STEPS, type StoryActions } from '../director/story';
import { fmtTime } from '../rules/describe';
import { ENDING_SOON_MINUTES, evaluate, type Evaluation } from '../rules/engine';
import { lerp, makePoly, poseAt, smoothstep, type Poly, type Pose } from '../sim/geometry';
import {
  HOME_EDGE, curbsAlong, drivePlan, hopsTo, pullInPath, stopFor, walkPath, type Maneuver,
} from '../sim/route';

export type Phase =
  | 'plan'
  | 'driving'
  | 'arriving'
  | 'finding'
  | 'passing'
  | 'parked'
  | 'walking'
  | 'atDestination'
  | 'walkingBack'
  | 'atCar';

export type Camera = 'overview' | 'behind' | 'driver';
export type Mode = 'story' | 'explore';

type Ease = 'in' | 'out' | 'inout' | 'linear';

interface Seg {
  d0: number;
  d1: number;
  c0: number;
  c1: number;
  secs: number;
  ease: Ease;
  /** A fast-forwarded stretch, where the clock runs much faster than the picture. */
  fast?: boolean;
}

export interface Motion {
  kind: 'drive' | 'pullin' | 'walk' | 'walkBack' | 'skip';
  poly: Poly | null;
  segs: Seg[];
  elapsed: number;
  total: number;
}

export interface Parked {
  curb: string;
  at: number;
  leaveBy: number | null;
  spot: Pt;
}

interface Ui {
  /** Curb whose rule details are open, if any. */
  details: string | null;
  payApp: boolean;
  parkedSheet: boolean;
  toast: string | null;
  toastLeft: number;
}

export interface Sim {
  clock: number;
  phase: Phase;
  planned: number;
  /** The curb whose summary is on screen. */
  selected: string;
  /** True while the app, not the driver, is picking the street. */
  autoSelect: boolean;
  /** The curb the car is driving to right now. */
  target: string | null;
  /** The curb the route ends at. Differs from `target` when the car pauses at a street on the way. */
  finalTarget: string | null;
  rejected: string[];
  note: string | null;

  car: Pose;
  carEdge: [string, string];
  atHome: boolean;
  walker: Pose | null;
  route: Poly | null;
  routeKind: 'drive' | 'walk' | null;
  routeDist: number;
  maneuvers: Maneuver[];
  /** When the current drive will reach its target. */
  arrivalClock: number | null;
  motion: Motion | null;
  fast: boolean;
  /** Real seconds left on the "finding the next street" pause. */
  finding: number;
  parked: Parked | null;
  ui: Ui;

  mode: Mode;
  playing: boolean;
  step: number;
  beat: number;
  wait: number;
  storyDirty: boolean;
  ended: boolean;
  camera: Camera;
  recording: boolean;
}

export interface Actions {
  tick(dt: number): void;
  // Driver actions, from taps in the phone.
  changePlanned(delta: number): void;
  selectCurb(id: string): void;
  pickBest(): void;
  start(): void;
  noSpace(): void;
  keepGoing(): void;
  confirmParked(): void;
  startWalk(): void;
  walkToCar(): void;
  endTrip(): void;
  // Taps that only change what the phone shows.
  openDetails(id?: string): void;
  closeDetails(): void;
  setPayApp(open: boolean): void;
  setParkedSheet(open: boolean): void;
  copyZone(zone: string): void;
  // Director.
  play(): void;
  pause(): void;
  jumpTo(step: number): void;
  restart(): void;
  setExplore(on: boolean): void;
  setClock(t: number): void;
  setCamera(c: Camera): void;
  setRecording(on: boolean): void;
}

const HOME_POSE: Pose = { x: HOME.car[0], y: HOME.car[1], heading: 0 };

function fresh(): Sim {
  return {
    clock: TRIP.depart,
    phase: 'plan',
    planned: TRIP.plannedDefault,
    selected: 'A',
    autoSelect: true,
    target: null,
    finalTarget: null,
    rejected: [],
    note: null,
    car: HOME_POSE,
    carEdge: HOME_EDGE,
    atHome: true,
    walker: null,
    route: null,
    routeKind: null,
    routeDist: 0,
    maneuvers: [],
    arrivalClock: null,
    motion: null,
    fast: false,
    finding: 0,
    parked: null,
    ui: { details: null, payApp: false, parkedSheet: false, toast: null, toastLeft: 0 },
    mode: 'story',
    playing: false,
    step: 1,
    beat: 0,
    wait: 0,
    storyDirty: false,
    ended: false,
    camera: 'behind',
    recording: false,
  };
}

// --- Reading the state -----------------------------------------------------

const now = (s: Sim) => Math.floor(s.clock + 1e-6);

/** Prepared drive time from where the car is to a curb. */
function driveMinutes(s: Sim, curb: Curb): number {
  return s.atHome ? curb.driveMinutes : hopsTo(s.carEdge, curb) * TRIP.hopMinutes;
}

/** The arrival time a curb is judged against at this point in the trip. */
export function arrivalFor(s: Sim, curb: Curb): number {
  if (s.phase === 'plan') return now(s) + curb.driveMinutes;
  if (s.phase === 'driving' && s.arrivalClock !== null) {
    if (curb.id === s.finalTarget && s.finalTarget !== s.target) {
      return s.arrivalClock + hopsTo(curbById(s.target!).edge, curb) * TRIP.hopMinutes;
    }
    return s.arrivalClock;
  }
  if (s.parked && s.parked.curb === curb.id) return s.parked.at;
  return now(s);
}

export const evalCurb = (s: Sim, curb: Curb): Evaluation => evaluate(curb, arrivalFor(s, curb), s.planned);

export interface ParkedStatus {
  curb: Curb;
  leaveBy: number | null;
  left: number | null;
  soon: boolean;
  over: boolean;
}

export function parkedStatus(s: Sim): ParkedStatus | null {
  if (!s.parked) return null;
  const { leaveBy } = s.parked;
  const left = leaveBy === null ? null : leaveBy - now(s);
  return {
    curb: curbById(s.parked.curb),
    leaveBy,
    left,
    soon: left !== null && left <= ENDING_SOON_MINUTES && left > 0,
    over: left !== null && left <= 0,
  };
}

interface Choice {
  curb: Curb;
  note: string | null;
}

/** The nearest street that covers the visit, and a line on any closer one it skipped. */
function choose(s: Sim): Choice | null {
  const t = now(s);
  const options = CURBS.filter((c) => !s.rejected.includes(c.id))
    .map((curb) => {
      const drive = driveMinutes(s, curb);
      const e = evaluate(curb, t + drive, s.planned);
      return { curb, e, drive, cost: drive + curb.walkMinutes };
    })
    .filter((o) => o.e.state !== 'no-parking')
    .sort((a, b) => a.cost - b.cost || a.drive - b.drive);
  if (!options.length) return null;

  const covering = options.filter((o) => o.e.state === 'park');
  if (!covering.length) {
    const longest = [...options].sort((a, b) => (b.e.stay ?? Infinity) - (a.e.stay ?? Infinity))[0];
    return { curb: longest.curb, note: 'No street nearby covers your whole visit. This one lasts longest.' };
  }
  const best = covering[0];
  const closer = options.find((o) => o.e.state === 'short-stay' && o.cost < best.cost);
  let note: string | null = null;
  if (closer && closer.e.leaveBy.time !== null) {
    const name = closer.curb.street === best.curb.street ? curbName(closer.curb) : closer.curb.street;
    note = `${name} is closer, but parking ends at ${fmtTime(closer.e.leaveBy.time)}.`;
  }
  return { curb: best.curb, note };
}

// --- Changing the state ----------------------------------------------------
// Each function below edits a draft copy of the state. Nested objects are
// replaced, never edited in place.

const EASE: Record<Ease, (t: number) => number> = {
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  inout: smoothstep,
  linear: (t) => t,
};

function setMotion(d: Sim, kind: Motion['kind'], poly: Poly | null, segs: Seg[]) {
  d.motion = { kind, poly, segs, elapsed: 0, total: segs.reduce((sum, seg) => sum + seg.secs, 0) };
  applyMotion(d);
}

function applyMotion(d: Sim) {
  const m = d.motion;
  if (!m) return;
  let t = m.elapsed;
  let seg = m.segs[0];
  for (let i = 0; i < m.segs.length; i++) {
    seg = m.segs[i];
    if (t <= seg.secs || i === m.segs.length - 1) break;
    t -= seg.secs;
  }
  const u = EASE[seg.ease](seg.secs > 0 ? Math.min(1, t / seg.secs) : 1);
  d.clock = lerp(seg.c0, seg.c1, u);
  d.fast = !!seg.fast && m.elapsed < m.total;
  if (!m.poly) return;
  const along = lerp(seg.d0, seg.d1, u);
  const pose = poseAt(m.poly, along);
  if (m.kind === 'drive' || m.kind === 'pullin') d.car = pose;
  else d.walker = pose;
  if (m.kind !== 'pullin') d.routeDist = m.kind === 'walkBack' ? m.poly.len - along : along;
}

function completeMotion(d: Sim) {
  const m = d.motion;
  if (!m) return;
  const last = m.segs[m.segs.length - 1];
  d.clock = last.c1;
  d.motion = null;
  d.fast = false;
  switch (m.kind) {
    case 'drive': {
      const curb = curbById(d.target!);
      d.car = { ...d.car, heading: stopFor(curb).heading };
      d.carEdge = curb.edge;
      d.atHome = false;
      d.selected = curb.id;
      d.phase = d.target === d.finalTarget ? 'arriving' : 'passing';
      d.route = null;
      d.routeKind = null;
      d.maneuvers = [];
      d.arrivalClock = null;
      break;
    }
    case 'pullin':
      if (d.parked) d.car = { ...d.car, heading: stopFor(curbById(d.parked.curb)).heading };
      break;
    case 'walk':
      d.phase = 'atDestination';
      d.route = null;
      d.routeKind = null;
      break;
    case 'walkBack':
      d.phase = 'atCar';
      d.walker = null;
      d.route = null;
      d.routeKind = null;
      break;
    case 'skip':
      break;
  }
}

/** Finish whatever is moving, at once. Used when jumping between story steps. */
function settle(d: Sim) {
  for (let i = 0; i < 8; i++) {
    if (d.finding > 0) beginReroute(d);
    else if (d.motion) {
      d.motion = { ...d.motion, elapsed: d.motion.total };
      applyMotion(d);
      completeMotion(d);
    } else break;
  }
}

function replan(d: Sim) {
  if (d.phase !== 'plan' || !d.autoSelect) return;
  const choice = choose(d);
  if (choice) {
    d.selected = choice.curb.id;
    d.note = choice.note;
  }
}

function changePlanned(d: Sim, delta: number) {
  if (d.phase !== 'plan') return;
  const next = d.planned + delta * TRIP.plannedStep;
  d.planned = Math.max(TRIP.plannedMin, Math.min(TRIP.plannedMax, next));
  replan(d);
}

function driveTo(d: Sim, curb: Curb, minutes: number) {
  const plan = drivePlan(d.car, d.carEdge, d.atHome, curb);
  const c0 = now(d);
  const c1 = c0 + minutes;
  const L = plan.poly.len;
  let segs: Seg[];
  if (d.atHome) {
    // Pull out of the driveway, fast-forward the drive, then slow down in town.
    const pull = 32;
    const town = Math.max(pull + 1, L - 150);
    segs = [
      { d0: 0, d1: pull, c0, c1: c0 + 0.4, secs: 2.8, ease: 'in' },
      { d0: pull, d1: town, c0: c0 + 0.4, c1: c1 - 0.8, secs: 4.6, ease: 'linear', fast: true },
      { d0: town, d1: L, c0: c1 - 0.8, c1, secs: 9, ease: 'out' },
    ];
  } else {
    segs = [{ d0: 0, d1: L, c0, c1, secs: Math.max(4, L / 11), ease: 'inout' }];
  }
  d.target = curb.id;
  d.route = plan.poly;
  d.routeKind = 'drive';
  d.routeDist = 0;
  d.maneuvers = plan.maneuvers;
  d.arrivalClock = c1;
  d.phase = 'driving';
  d.ui = { ...d.ui, details: null, payApp: false };
  setMotion(d, 'drive', plan.poly, segs);
}

function start(d: Sim) {
  if (d.phase !== 'plan') return;
  const curb = curbById(d.selected);
  if (evalCurb(d, curb).state === 'no-parking') return;
  d.finalTarget = curb.id;
  driveTo(d, curb, curb.driveMinutes);
}

function noSpace(d: Sim) {
  if (d.phase !== 'arriving' || !d.target) return;
  d.rejected = [...d.rejected, d.target];
  d.phase = 'finding';
  d.finding = 1.8;
  d.ui = { ...d.ui, details: null };
}

function beginReroute(d: Sim) {
  d.finding = 0;
  const choice = choose(d);
  if (!choice) {
    // Nothing left to try in this small sample area: start the search over.
    d.rejected = d.target ? [d.target] : [];
    d.phase = 'arriving';
    d.ui = { ...d.ui, toast: 'No other street nearby is open to park on right now.', toastLeft: 4 };
    return;
  }
  const t = now(d);
  d.finalTarget = choice.curb.id;
  d.note = choice.note;
  d.selected = choice.curb.id;
  // If the route passes a street where parking is allowed but too short, pause there
  // so the driver can decide for themselves.
  const onTheWay = curbsAlong(d.carEdge, choice.curb).find((c) => {
    if (c.id === choice.curb.id || d.rejected.includes(c.id)) return false;
    return evaluate(c, t + hopsTo(d.carEdge, c) * TRIP.hopMinutes, d.planned).state === 'short-stay';
  });
  const next = onTheWay ?? choice.curb;
  driveTo(d, next, hopsTo(d.carEdge, next) * TRIP.hopMinutes);
}

function keepGoing(d: Sim) {
  if (d.phase !== 'passing' || !d.target || !d.finalTarget) return;
  d.rejected = [...d.rejected, d.target];
  const curb = curbById(d.finalTarget);
  d.selected = curb.id;
  d.ui = { ...d.ui, details: null };
  driveTo(d, curb, hopsTo(d.carEdge, curb) * TRIP.hopMinutes);
}

function confirmParked(d: Sim) {
  if ((d.phase !== 'arriving' && d.phase !== 'passing') || !d.target) return;
  const curb = curbById(d.target);
  const t = now(d);
  const stop = stopFor(curb);
  d.parked = {
    curb: curb.id,
    at: t,
    leaveBy: evaluate(curb, t, d.planned).leaveBy.time,
    spot: stop.space ?? [d.car.x, d.car.y],
  };
  d.finalTarget = curb.id;
  d.selected = curb.id;
  d.phase = 'parked';
  d.note = null;
  d.ui = { ...d.ui, details: null };
  if (stop.space) {
    const path = pullInPath(d.car, stop.space, stop.heading);
    setMotion(d, 'pullin', path, [{ d0: 0, d1: path.len, c0: t, c1: t, secs: 2.4, ease: 'inout' }]);
  }
}

function startWalk(d: Sim) {
  if (d.phase !== 'parked' || !d.parked) return;
  settle(d);
  const curb = curbById(d.parked.curb);
  const path = walkPath(curb, d.parked.spot);
  const c0 = now(d);
  d.route = path;
  d.routeKind = 'walk';
  d.routeDist = 0;
  d.phase = 'walking';
  d.ui = { ...d.ui, details: null, payApp: false, parkedSheet: false };
  setMotion(d, 'walk', path, [
    { d0: 0, d1: path.len, c0, c1: c0 + curb.walkMinutes, secs: Math.max(6, path.len / 9), ease: 'inout' },
  ]);
}

function walkToCar(d: Sim) {
  if (d.phase !== 'atDestination' || !d.parked) return;
  settle(d);
  const curb = curbById(d.parked.curb);
  const path = walkPath(curb, d.parked.spot);
  const back = makePoly([...path.pts].reverse());
  const c0 = now(d);
  d.route = path;
  d.routeKind = 'walk';
  d.routeDist = path.len;
  d.phase = 'walkingBack';
  d.ui = { ...d.ui, details: null, payApp: false, parkedSheet: false };
  setMotion(d, 'walkBack', back, [
    { d0: 0, d1: back.len, c0, c1: c0 + curb.walkMinutes, secs: Math.max(6, back.len / 9), ease: 'inout' },
  ]);
}

function skipToWarning(d: Sim) {
  if (!d.parked || d.parked.leaveBy === null) return;
  settle(d);
  const to = d.parked.leaveBy - ENDING_SOON_MINUTES;
  const c0 = now(d);
  if (to <= c0) return;
  d.ui = { ...d.ui, details: null, payApp: false, parkedSheet: false };
  setMotion(d, 'skip', null, [{ d0: 0, d1: 0, c0, c1: to, secs: 3.2, ease: 'inout', fast: true }]);
}

function openDetails(d: Sim, id?: string) {
  d.ui = { ...d.ui, details: id ?? d.parked?.curb ?? d.selected, parkedSheet: false };
}

const storyApi = (d: Sim): StoryActions => ({
  changePlanned: (delta) => changePlanned(d, delta),
  openDetails: () => openDetails(d),
  closeDetails: () => {
    d.ui = { ...d.ui, details: null };
  },
  start: () => start(d),
  noSpace: () => noSpace(d),
  keepGoing: () => keepGoing(d),
  confirmParked: () => confirmParked(d),
  startWalk: () => startWalk(d),
  skipToWarning: () => skipToWarning(d),
});

function jumpTo(d: Sim, step: number) {
  const n = Math.max(1, Math.min(STEPS.length, Math.round(step)));
  const keep = { camera: d.camera, recording: d.recording, playing: d.playing };
  Object.assign(d, fresh(), keep);
  replan(d);
  const api = storyApi(d);
  for (let k = 1; k <= n; k++) {
    const s = STEPS[k - 1];
    for (const beat of s.enter) if ('do' in beat) beat.do(api);
    if (k < n) {
      settle(d);
      for (const beat of s.play) {
        if ('do' in beat) beat.do(api);
        else if ('idle' in beat) settle(d);
      }
      settle(d);
    } else if (!s.enterMoving) settle(d);
  }
  d.step = n;
}

function runStory(d: Sim, dt: number) {
  let budget = dt;
  for (let guard = 0; guard < 40; guard++) {
    const s = STEPS[d.step - 1];
    if (d.beat >= s.play.length) {
      if (d.step >= STEPS.length) {
        d.playing = false;
        d.ended = true;
        return;
      }
      d.step += 1;
      d.beat = 0;
      d.wait = 0;
      for (const beat of STEPS[d.step - 1].enter) if ('do' in beat) beat.do(storyApi(d));
      continue;
    }
    const beat = s.play[d.beat];
    if ('do' in beat) {
      beat.do(storyApi(d));
      d.beat += 1;
    } else if ('wait' in beat) {
      if (d.wait <= 0) d.wait = beat.wait;
      d.wait -= budget;
      budget = 0;
      if (d.wait > 0) return;
      d.wait = 0;
      d.beat += 1;
    } else {
      if (d.motion || d.finding > 0) return;
      d.beat += 1;
    }
  }
}

// --- The store -------------------------------------------------------------

export const useSim = create<Sim & Actions>()((set, get) => {
  /** Run an edit on a draft and publish it. */
  const edit = (fn: (d: Sim) => void) => {
    const d = { ...get() } as Sim;
    fn(d);
    set(d);
  };
  /** An edit that comes from the driver tapping the phone: the story steps aside. */
  const drive = (fn: (d: Sim) => void) =>
    edit((d) => {
      if (d.mode === 'story') {
        d.mode = 'explore';
        d.playing = false;
        d.storyDirty = true;
      }
      fn(d);
    });

  const initial = fresh();
  replan(initial);

  return {
    ...initial,

    tick(dt) {
      const s = get();
      const running = s.mode === 'explore' || s.playing;
      const busy = running && (s.motion || s.finding > 0 || s.playing);
      if (!busy && s.ui.toastLeft <= 0) return;
      edit((d) => {
        if (d.ui.toastLeft > 0) {
          const left = d.ui.toastLeft - dt;
          d.ui = { ...d.ui, toastLeft: left, toast: left > 0 ? d.ui.toast : null };
        }
        if (!running) return;
        if (d.finding > 0) {
          d.finding -= dt;
          if (d.finding <= 0) beginReroute(d);
        } else if (d.motion) {
          d.motion = { ...d.motion, elapsed: d.motion.elapsed + dt };
          applyMotion(d);
          if (d.motion && d.motion.elapsed >= d.motion.total) completeMotion(d);
        }
        if (d.mode === 'story' && d.playing) runStory(d, dt);
      });
    },

    changePlanned: (delta) => drive((d) => changePlanned(d, delta)),
    selectCurb: (id) =>
      drive((d) => {
        if (d.phase !== 'plan') return;
        d.selected = id;
        d.autoSelect = false;
        d.note = null;
      }),
    pickBest: () =>
      drive((d) => {
        d.autoSelect = true;
        replan(d);
      }),
    start: () => drive(start),
    noSpace: () => drive(noSpace),
    keepGoing: () => drive(keepGoing),
    confirmParked: () => drive(confirmParked),
    startWalk: () => drive(startWalk),
    walkToCar: () => drive(walkToCar),
    endTrip: () =>
      drive((d) => {
        const keep = { camera: d.camera, recording: d.recording, mode: d.mode, storyDirty: true, step: d.step };
        Object.assign(d, fresh(), keep);
        replan(d);
      }),

    openDetails: (id) => edit((d) => openDetails(d, id)),
    closeDetails: () => edit((d) => void (d.ui = { ...d.ui, details: null })),
    setPayApp: (open) => edit((d) => void (d.ui = { ...d.ui, payApp: open })),
    setParkedSheet: (open) =>
      edit((d) => void (d.ui = { ...d.ui, parkedSheet: open, details: open ? null : d.ui.details })),
    copyZone: (zone) => {
      try {
        void navigator.clipboard?.writeText(zone).catch(() => {});
      } catch {
        // The clipboard is not available here. The toast still confirms the tap.
      }
      edit((d) => void (d.ui = { ...d.ui, toast: `Zone ${zone} copied`, toastLeft: 2.4 }));
    },

    play: () =>
      edit((d) => {
        if (d.ended) jumpTo(d, 1);
        else if (d.mode === 'explore' && d.storyDirty) jumpTo(d, d.step);
        d.mode = 'story';
        d.storyDirty = false;
        d.ended = false;
        d.playing = true;
      }),
    pause: () => edit((d) => void (d.playing = false)),
    jumpTo: (step) =>
      edit((d) => {
        jumpTo(d, step);
        d.mode = 'story';
        d.storyDirty = false;
        d.ended = false;
      }),
    restart: () =>
      edit((d) => {
        d.playing = false;
        jumpTo(d, 1);
        d.mode = 'story';
        d.storyDirty = false;
        d.ended = false;
      }),
    setExplore: (on) =>
      edit((d) => {
        d.mode = on ? 'explore' : 'story';
        d.playing = false;
        if (!on && d.storyDirty) {
          jumpTo(d, d.step);
          d.storyDirty = false;
        }
      }),
    setClock: (t) =>
      edit((d) => {
        if (d.motion || d.finding > 0) return;
        if (d.mode === 'story') {
          d.playing = false;
          d.storyDirty = true;
        }
        d.clock = Math.round(t);
        replan(d);
      }),
    setCamera: (camera) => set({ camera }),
    setRecording: (recording) => set({ recording }),
  };
});

export const TOTAL_STEPS = STEPS.length;
