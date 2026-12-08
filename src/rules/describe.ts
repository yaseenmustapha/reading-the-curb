// Turns rules and evaluations into the words the app and the posted signs use.
// Pure, like the engine.

import type { Curb } from '../data/scenario';
import { DAY, WEEK, type Evaluation, type Rule, type RuleWindow, type StreetState } from './engine';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY_SHORT = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const mod = (n: number, m: number) => ((n % m) + m) % m;
export const dayOf = (t: number) => Math.floor(mod(t, WEEK) / DAY);
export const dayName = (t: number) => DAY_NAMES[dayOf(t)];

/** "4:37 PM" */
export function fmtTime(t: number): string {
  const minute = mod(Math.floor(t), DAY);
  const h24 = Math.floor(minute / 60);
  const m = minute % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** "7 PM", or "11:30 AM" when it is not on the hour. */
export function fmtHour(t: number): string {
  return fmtTime(t).replace(':00', '');
}

/** "1 hr 30 min", "2 hr", "20 min" */
export function fmtDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hr = Math.floor(total / 60);
  const min = total % 60;
  if (hr === 0) return `${min} min`;
  if (min === 0) return `${hr} hr`;
  return `${hr} hr ${min} min`;
}

/** A leave-by time, with the day added when it is not the same day as `now`. */
export function fmtTimeOn(t: number, now: number): string {
  return dayOf(t) === dayOf(now) && t - now < DAY ? fmtTime(t) : `${fmtTime(t)} on ${dayName(t)}`;
}

const hours = (minutes: number) =>
  minutes % 60 === 0 ? `${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}` : fmtDuration(minutes);

export const STATE_WORD: Record<StreetState, string> = {
  park: 'Park',
  'short-stay': 'Short stay',
  'no-parking': 'No parking',
};

/** What a prohibition is called in a sentence, given how its end time should read. */
function prohibitionPhrase(rule: Rule, until: string): string {
  switch (rule.kind) {
    case 'no-standing':
      return `it is a no-standing zone until ${until}`;
    case 'commercial':
      return `it is for commercial vehicles only until ${until}`;
    case 'no-parking':
      return `there is no parking until ${until}${rule.reason ? ` for ${rule.reason}` : ''}`;
    default:
      return '';
  }
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const limitAdjective = (minutes: number) => (minutes % 60 === 0 ? `${minutes / 60}-hour` : fmtDuration(minutes));

/** The short reason shown in place of "Leave by" when parking is not allowed. */
export function prohibitionHeadline(e: Evaluation): string {
  const rule = e.status.rule;
  const until = e.status.until === null ? '' : ` until ${fmtTimeOn(e.status.until, e.arrival)}`;
  switch (rule?.kind) {
    case 'no-standing':
      return `No standing${until}`;
    case 'commercial':
      return `Commercial vehicles only${until}`;
    case 'no-parking':
      return `No parking${until}`;
    default:
      return 'No parking';
  }
}

/** The minute a rule's current window closes, given a time inside it. */
const windowEnd = (w: RuleWindow, t: number) => t - mod(t, DAY) + w.end;

/** One or two plain sentences on what the rules mean for this arrival. */
export function explain(_curb: Curb, e: Evaluation): string {
  const { status, leaveBy: lb, arrival } = e;

  if (!status.allowed && status.rule) {
    const until = status.until === null ? 'further notice' : fmtTimeOn(status.until, arrival);
    return `You can't park here right now. ${capitalize(prohibitionPhrase(status.rule, until))}.`;
  }

  if (lb.time === null) {
    return 'You can park here. No time limit or restriction applies in the next 24 hours.';
  }

  if (lb.reason === 'restriction' && lb.rule) {
    const ends = windowEnd(lb.rule.window, lb.time);
    const tow = lb.rule.kind === 'no-standing' ? ', so the car would be towed' : '';
    return `You can park here until ${fmtTimeOn(lb.time, arrival)}. After that ${prohibitionPhrase(lb.rule, fmtHour(ends))}${tow}.`;
  }

  if (lb.rule?.kind === 'limit') {
    const rule = lb.rule;
    const countingNow = status.rule === rule && lb.time - arrival === rule.limit;
    if (!countingNow) {
      return `You can park here until ${fmtTimeOn(lb.time, arrival)}. The ${limitAdjective(rule.limit)} limit starts again at ${fmtHour(rule.window.start)}.`;
    }
    const ends = fmtHour(windowEnd(rule.window, arrival));
    const pay =
      rule.pay === 'meter'
        ? `The meter runs until ${ends}.`
        : rule.pay === 'phone'
          ? `You pay by phone until ${ends}.`
          : `It is free, and the limit applies until ${ends}.`;
    return `You can park here for up to ${hours(rule.limit)}. ${pay}`;
  }

  return 'You can park here.';
}

/** One line on how to pay, or null when there is nothing to pay or parking is not allowed. */
export function payLine(curb: Curb): string | null {
  if (curb.pay === 'meter') return 'Pay at meter';
  if (curb.pay === 'phone') return `Pay by phone, zone ${curb.zone}`;
  if (curb.pay === 'free') return 'Free parking';
  return null;
}

// --- Posted signs ----------------------------------------------------------

export interface SignPlate {
  tone: 'red' | 'green' | 'blue';
  lines: string[];
}

function signClock(minute: number): string {
  const h24 = Math.floor(minute / 60);
  const m = minute % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h24 < 12 ? 'AM' : 'PM'}`;
}

const signHours = (w: RuleWindow) => `${signClock(w.start)}-${signClock(w.end)}`;

function signDays(days: number[]): string | null {
  if (days.length === 7) return null;
  const sorted = [...days].sort((a, b) => a - b);
  const run = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  if (run && sorted.length > 2) return `${DAY_SHORT[sorted[0]]}-${DAY_SHORT[sorted[sorted.length - 1]]}`;
  return sorted.map((d) => DAY_SHORT[d]).join(' & ');
}

/** The stack of static signs a driver sees on the pole today, top to bottom. */
export function signPlates(curb: Curb): SignPlate[] {
  const plates: SignPlate[] = curb.rules.map((rule) => {
    const days = signDays(rule.window.days);
    const time = signHours(rule.window);
    switch (rule.kind) {
      case 'limit': {
        const title = `${rule.limit / 60} HOUR PARKING`;
        const dayLine = rule.signDays ?? days;
        return { tone: 'green', lines: [title, time, ...(dayLine ? [dayLine] : [])] };
      }
      case 'no-parking':
        return { tone: 'red', lines: ['NO PARKING', ...(days ? [days] : []), time] };
      case 'no-standing':
        return { tone: 'red', lines: ['NO STANDING', time, ...(days ? [days] : [])] };
      case 'commercial':
        return { tone: 'red', lines: ['COMMERCIAL', 'VEHICLES ONLY', `${time}${days ? ` ${days}` : ''}`] };
    }
  });
  if (curb.pay === 'phone') plates.push({ tone: 'blue', lines: ['PAY BY PHONE', `ZONE ${curb.zone}`] });
  return plates;
}

/** Days in a sentence: "Monday to Saturday", "Tuesday and Friday", "every day". */
export function daysPhrase(days: number[]): string {
  if (days.length === 7) return 'every day';
  const sorted = [...days].sort((a, b) => a - b);
  const run = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  if (run && sorted.length > 2) return `${DAY_NAMES[sorted[0]]} to ${DAY_NAMES[sorted[sorted.length - 1]]}`;
  return sorted.map((d) => DAY_NAMES[d]).join(' and ');
}
