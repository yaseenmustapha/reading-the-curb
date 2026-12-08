// Rule engine. Pure functions, no UI and no clock of its own.
//
// Time is a whole number of minutes counted from Monday 00:00, so
// Wednesday 4:37 PM is 2 * 1440 + 16 * 60 + 37. Days are 0 (Monday) to 6 (Sunday).

export const DAY = 1440;
export const WEEK = 7 * DAY;
export const ENDING_SOON_MINUTES = 30;

/** Minutes since Monday 00:00 for a day index and a 24-hour clock time. */
export const at = (day: number, hour: number, minute = 0) => day * DAY + hour * 60 + minute;

export interface RuleWindow {
  /** Days the rule applies, 0 = Monday. */
  days: number[];
  /** Minute of the day the rule starts (inclusive). */
  start: number;
  /** Minute of the day the rule ends (exclusive). */
  end: number;
}

export type Payment = 'meter' | 'phone' | 'free';

export type Rule =
  | { kind: 'limit'; limit: number; window: RuleWindow; pay: Payment; signDays?: string }
  | { kind: 'no-parking'; window: RuleWindow; reason?: string }
  | { kind: 'no-standing'; window: RuleWindow }
  | { kind: 'commercial'; window: RuleWindow };

export type Prohibition = Exclude<Rule, { kind: 'limit' }>;
export type LimitRule = Extract<Rule, { kind: 'limit' }>;

export interface HasRules {
  id: string;
  rules: Rule[];
}

export type StreetState = 'park' | 'short-stay' | 'no-parking';

const mod = (n: number, m: number) => ((n % m) + m) % m;

export function inWindow(w: RuleWindow, t: number): boolean {
  const day = Math.floor(mod(t, WEEK) / DAY);
  const minute = mod(t, DAY);
  return w.days.includes(day) && minute >= w.start && minute < w.end;
}

// When two prohibitions overlap, the stricter one is the one a driver is told about.
const STRICTNESS: Record<Prohibition['kind'], number> = {
  'no-standing': 0,
  'no-parking': 1,
  commercial: 2,
};

/** The rule that stops a passenger car parking at time t, if any. */
export function prohibitionAt(curb: HasRules, t: number): Prohibition | null {
  let found: Prohibition | null = null;
  for (const rule of curb.rules) {
    if (rule.kind === 'limit' || !inWindow(rule.window, t)) continue;
    if (!found || STRICTNESS[rule.kind] < STRICTNESS[found.kind]) found = rule;
  }
  return found;
}

/** The time-limit rule in effect at time t, if any. The shortest limit wins. */
export function limitAt(curb: HasRules, t: number): LimitRule | null {
  let found: LimitRule | null = null;
  for (const rule of curb.rules) {
    if (rule.kind !== 'limit' || !inWindow(rule.window, t)) continue;
    if (!found || rule.limit < found.limit) found = rule;
  }
  return found;
}

export interface Status {
  allowed: boolean;
  /** The rule that decides the answer: the prohibition, or the time limit in effect. */
  rule: Rule | null;
  /** When parking is not allowed: the first minute it is allowed again (null if not within a week). */
  until: number | null;
}

/** Whether a passenger car may park at time t, and which rule decides it. */
export function statusAt(curb: HasRules, t: number): Status {
  const stop = prohibitionAt(curb, t);
  if (!stop) return { allowed: true, rule: limitAt(curb, t), until: null };
  for (let m = t + 1; m <= t + WEEK; m++) {
    if (!prohibitionAt(curb, m)) return { allowed: false, rule: stop, until: m };
  }
  return { allowed: false, rule: stop, until: null };
}

export interface LeaveBy {
  /** The minute the car has to be gone. Null when nothing applies within 24 hours. */
  time: number | null;
  /** What sets that time. */
  reason: 'limit' | 'restriction' | null;
  rule: Rule | null;
}

/**
 * The earlier of (a) the moment the time limit runs out and (b) the start of the
 * next period when parking is not allowed. Looks 24 hours ahead.
 *
 * A time limit only counts while its rule is in effect. If the rule's hours end
 * before the limit is used up, the count starts again from zero when they next begin.
 */
export function leaveBy(curb: HasRules, arrival: number): LeaveBy {
  let used = 0;
  for (let m = arrival; m <= arrival + DAY; m++) {
    const stop = prohibitionAt(curb, m);
    if (stop) return { time: m, reason: 'restriction', rule: stop };
    const limit = limitAt(curb, m);
    if (!limit) {
      used = 0;
      continue;
    }
    if (used >= limit.limit) return { time: m, reason: 'limit', rule: limit };
    used++;
  }
  return { time: null, reason: null, rule: null };
}

export function coversVisit(curb: HasRules, arrival: number, plannedMinutes: number): boolean {
  const lb = leaveBy(curb, arrival).time;
  return lb === null || lb >= arrival + plannedMinutes;
}

export function streetState(curb: HasRules, arrival: number, plannedMinutes: number): StreetState {
  if (!statusAt(curb, arrival).allowed) return 'no-parking';
  return coversVisit(curb, arrival, plannedMinutes) ? 'park' : 'short-stay';
}

/** Whole minutes until the leave-by time. Negative once it has passed. */
export const timeLeft = (leaveByTime: number, now: number) => leaveByTime - Math.floor(now);

export function isEndingSoon(leaveByTime: number | null, now: number): boolean {
  if (leaveByTime === null) return false;
  return timeLeft(leaveByTime, now) <= ENDING_SOON_MINUTES;
}

export interface Evaluation {
  arrival: number;
  planned: number;
  state: StreetState;
  status: Status;
  leaveBy: LeaveBy;
  /** Minutes from arrival to the leave-by time, or null when there is none. */
  stay: number | null;
  /** When the planned visit would end. */
  visitEnds: number;
}

const cache = new Map<string, Evaluation>();

/** Everything the app shows about one curb for one arrival time and planned visit. */
export function evaluate(curb: HasRules, arrivalTime: number, planned: number): Evaluation {
  const arrival = Math.floor(arrivalTime);
  const key = `${curb.id}|${arrival}|${planned}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const status = statusAt(curb, arrival);
  const lb: LeaveBy = status.allowed ? leaveBy(curb, arrival) : { time: null, reason: null, rule: null };
  const result: Evaluation = {
    arrival,
    planned,
    state: streetState(curb, arrival, planned),
    status,
    leaveBy: lb,
    stay: lb.time === null ? null : lb.time - arrival,
    visitEnds: arrival + planned,
  };
  if (cache.size > 4000) cache.clear();
  cache.set(key, result);
  return result;
}
