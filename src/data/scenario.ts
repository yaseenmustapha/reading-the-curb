// The whole prepared world. The 2D map, the 3D scene and the rule engine all read
// this file, so they cannot disagree. Everything here is made up.
//
// Coordinates are meters. x grows east, y grows north.

import { at, type Payment, type Rule } from '../rules/engine';

export type Pt = [number, number];

export const MON = 0, TUE = 1, WED = 2, THU = 3, FRI = 4, SAT = 5, SUN = 6;
const WEEKDAYS = [MON, TUE, WED, THU, FRI];
const MON_SAT = [MON, TUE, WED, THU, FRI, SAT];
const EVERY_DAY = [MON, TUE, WED, THU, FRI, SAT, SUN];
const h = (hour: number, minute = 0) => hour * 60 + minute;

// --- Street geometry -------------------------------------------------------

/** Curb to curb. Two travel lanes and a parking lane on each side. */
export const ROAD_HALF = 7;
export const SIDEWALK = 4;
/** Distance from a street's centerline to the middle of its travel lane. */
export const LANE = 2.2;
/** Distance from a street's centerline to the middle of its parking lane. */
export const PARK_LANE = 5.7;
export const SPACE_LENGTH = 6.4;

export const OAK_X = 0;
export const MAIN_X = 100;
export const FOURTH_Y = 0;
export const ELM_Y = 90;

export const EXTENT = { x0: -100, x1: 200, y0: -92, y1: 190 };
export const HOME_Y = -700;

export interface Street {
  id: string;
  name: string;
  axis: 'ns' | 'ew';
  /** x for a north-south street, y for an east-west one. */
  at: number;
  from: number;
  to: number;
}

export const STREETS: Street[] = [
  { id: 'oak', name: 'Oak St', axis: 'ns', at: OAK_X, from: HOME_Y - 60, to: EXTENT.y1 },
  { id: 'main', name: 'Main St', axis: 'ns', at: MAIN_X, from: EXTENT.y0, to: EXTENT.y1 },
  { id: 'fourth', name: '4th Ave', axis: 'ew', at: FOURTH_Y, from: EXTENT.x0, to: EXTENT.x1 },
  { id: 'elm', name: 'Elm St', axis: 'ew', at: ELM_Y, from: EXTENT.x0, to: EXTENT.x1 },
];

const EDGE = ROAD_HALF + SIDEWALK; // where the building lots begin

export interface Block {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  kind: 'buildings' | 'park';
  label?: string;
}

const COLS: [number, number][] = [
  [EXTENT.x0, OAK_X - EDGE],
  [OAK_X + EDGE, MAIN_X - EDGE],
  [MAIN_X + EDGE, EXTENT.x1],
];
const ROWS: [number, number][] = [
  [-58, FOURTH_Y - EDGE],
  [FOURTH_Y + EDGE, ELM_Y - EDGE],
  [ELM_Y + EDGE, EXTENT.y1],
];

export const BLOCKS: Block[] = [];
ROWS.forEach(([y0, y1], r) =>
  COLS.forEach(([x0, x1], c) => {
    const park = r === 2 && c === 0;
    BLOCKS.push({
      id: `b${r}${c}`,
      x0, y0, x1, y1,
      kind: park ? 'park' : 'buildings',
      label: park ? 'Civic Park' : undefined,
    });
  }),
);

export interface Landmark {
  id: string;
  name: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  height: number;
  color: string;
}

export const LANDMARKS: Landmark[] = [
  { id: 'coffee', name: 'Downtown Artisan Coffee', x0: 111, y0: 101, x1: 150, y1: 134, height: 7, color: '#c96f3b' },
  { id: 'books', name: 'Downtown Books', x0: 46, y0: 101, x1: 89, y1: 140, height: 10, color: '#6f86a8' },
  { id: 'market', name: 'City Market', x0: 111, y0: 30, x1: 160, y1: 79, height: 9, color: '#8a9a5b' },
];

export const CREEK = { name: 'Mill Creek', y0: -86, y1: -68 };

export const DESTINATION = {
  name: 'Downtown Artisan Coffee',
  short: 'Artisan Coffee',
  address: '214 N. Main St',
  /** The front door, on the Main St sidewalk. */
  door: [109, 118] as Pt,
  pin: [124, 118] as Pt,
};

export const HOME = {
  name: 'Home',
  house: { x0: -40, y0: HOME_Y + 5, x1: -20, y1: HOME_Y + 19 },
  /** Where the car waits in the driveway, pointing at the road. */
  car: [-15, HOME_Y] as Pt,
};

// --- Road network for routing ---------------------------------------------

export const NODES: Record<string, Pt> = {
  HOME: [OAK_X, HOME_Y],
  O4: [OAK_X, FOURTH_Y],
  OE: [OAK_X, ELM_Y],
  M4: [MAIN_X, FOURTH_Y],
  ME: [MAIN_X, ELM_Y],
  ON: [OAK_X, EXTENT.y1],
  MS: [MAIN_X, EXTENT.y0],
  MN: [MAIN_X, EXTENT.y1],
  W4: [EXTENT.x0, FOURTH_Y],
  E4: [EXTENT.x1, FOURTH_Y],
  WE: [EXTENT.x0, ELM_Y],
  EE: [EXTENT.x1, ELM_Y],
};

export const LINKS: [string, string, string][] = [
  ['HOME', 'O4', 'Oak St'],
  ['O4', 'OE', 'Oak St'],
  ['OE', 'ON', 'Oak St'],
  ['MS', 'M4', 'Main St'],
  ['M4', 'ME', 'Main St'],
  ['ME', 'MN', 'Main St'],
  ['W4', 'O4', '4th Ave'],
  ['O4', 'M4', '4th Ave'],
  ['M4', 'E4', '4th Ave'],
  ['WE', 'OE', 'Elm St'],
  ['OE', 'ME', 'Elm St'],
  ['ME', 'EE', 'Elm St'],
];

// --- Curbs -----------------------------------------------------------------

export type Side = 'north' | 'south' | 'east' | 'west';

export interface Curb {
  id: string;
  street: string;
  side: Side;
  /** The cross streets or landmark that bound the stretch, for wording. */
  stretch: string;
  /** Short name for buttons, like "Main St". */
  rules: Rule[];
  pay: Payment | null;
  zone?: string;
  /** Road-network edge a car drives along to have this curb on its right. */
  edge: [string, string];
  /** Middle of the parking lane, from the first space to the last in driving order. */
  p0: Pt;
  p1: Pt;
  /** Prepared drive time from home, in minutes. */
  driveMinutes: number;
  /** Prepared walk time to the destination, in minutes. */
  walkMinutes: number;
  /** Sidewalk corners a walker passes between this curb and the destination. */
  walkVia: Pt[];
  /** One entry per marked space, in driving order. True means a car is there. Scene only. */
  spaces: boolean[];
  /** Which free space the driver would take, if any. Scene only. */
  takeSpace: number | null;
  /** What is parked in the taken spaces. Scene only. */
  vehicles?: 'cars' | 'vans';
}

const SW = ROAD_HALF + 2; // middle of the sidewalk, measured from a centerline
const CORNER_NE: Pt = [MAIN_X + SW, ELM_Y + SW]; // the coffee shop's corner
const TAIL: Pt[] = [CORNER_NE, DESTINATION.door];

export const CURBS: Curb[] = [
  {
    id: 'A',
    street: 'Oak St',
    side: 'east',
    stretch: 'from 4th Ave to Elm St',
    rules: [
      { kind: 'no-parking', reason: 'street cleaning', window: { days: [TUE, FRI], start: h(8), end: h(10) } },
      { kind: 'limit', limit: 120, pay: 'meter', window: { days: MON_SAT, start: h(9), end: h(19) } },
      { kind: 'no-parking', reason: 'the farmers market', window: { days: [SAT], start: h(6), end: h(14) } },
    ],
    pay: 'meter',
    edge: ['O4', 'OE'],
    p0: [OAK_X + PARK_LANE, 14],
    p1: [OAK_X + PARK_LANE, 76],
    driveMinutes: 14,
    walkMinutes: 4,
    walkVia: [[OAK_X + SW, ELM_Y - SW], [OAK_X + SW, ELM_Y + SW], [MAIN_X - SW, ELM_Y + SW], ...TAIL],
    spaces: [true, true, true, true, true, true, true, true],
    takeSpace: null,
  },
  {
    id: 'B',
    street: 'Elm St',
    side: 'south',
    stretch: 'from Oak St to Main St',
    rules: [
      { kind: 'limit', limit: 120, pay: 'meter', window: { days: WEEKDAYS, start: h(9), end: h(17) } },
      { kind: 'no-standing', window: { days: WEEKDAYS, start: h(17), end: h(19) } },
    ],
    pay: 'meter',
    edge: ['OE', 'ME'],
    p0: [14, ELM_Y - PARK_LANE],
    p1: [86, ELM_Y - PARK_LANE],
    driveMinutes: 13,
    walkMinutes: 2,
    walkVia: [[MAIN_X - SW, ELM_Y - SW], [MAIN_X - SW, ELM_Y + SW], ...TAIL],
    spaces: [true, false, true, true, false, false, true],
    takeSpace: 4,
  },
  {
    id: 'C',
    street: 'Main St',
    side: 'west',
    stretch: 'from 4th Ave to Elm St',
    rules: [
      { kind: 'no-parking', reason: 'street cleaning', window: { days: [MON, THU], start: h(11, 30), end: h(13) } },
      { kind: 'limit', limit: 120, pay: 'phone', window: { days: MON_SAT, start: h(9), end: h(19) } },
      { kind: 'commercial', window: { days: WEEKDAYS, start: h(6), end: h(9) } },
    ],
    pay: 'phone',
    zone: '104832',
    edge: ['ME', 'M4'],
    p0: [MAIN_X - PARK_LANE, 76],
    p1: [MAIN_X - PARK_LANE, 14],
    driveMinutes: 15,
    walkMinutes: 3,
    walkVia: [[MAIN_X - SW, ELM_Y - SW], [MAIN_X - SW, ELM_Y + SW], ...TAIL],
    spaces: [true, true, false, true, true, false, true, false],
    takeSpace: 2,
  },
  {
    id: 'D',
    street: 'Main St',
    side: 'east',
    stretch: 'from 4th Ave to Elm St',
    rules: [
      { kind: 'no-parking', reason: 'street cleaning', window: { days: [TUE, FRI], start: h(11, 30), end: h(13) } },
      { kind: 'limit', limit: 120, pay: 'meter', signDays: 'EXCEPT SUNDAY', window: { days: MON_SAT, start: h(9), end: h(19) } },
      { kind: 'no-standing', window: { days: WEEKDAYS, start: h(16), end: h(19) } },
    ],
    pay: 'meter',
    edge: ['M4', 'ME'],
    p0: [MAIN_X + PARK_LANE, 14],
    p1: [MAIN_X + PARK_LANE, 76],
    driveMinutes: 14,
    walkMinutes: 2,
    walkVia: [[MAIN_X + SW, ELM_Y - SW], ...TAIL],
    spaces: [false, false, false, false, false, false, false, false],
    takeSpace: 3,
  },
  {
    id: 'E',
    street: '4th Ave',
    side: 'north',
    stretch: 'from Oak St to Main St',
    rules: [{ kind: 'commercial', window: { days: WEEKDAYS, start: h(7), end: h(18) } }],
    pay: null,
    edge: ['M4', 'O4'],
    p0: [86, FOURTH_Y + PARK_LANE],
    p1: [14, FOURTH_Y + PARK_LANE],
    driveMinutes: 14,
    walkMinutes: 5,
    walkVia: [[MAIN_X - SW, FOURTH_Y + SW], [MAIN_X - SW, ELM_Y + SW], ...TAIL],
    spaces: [false, true, false, false, true, false, false],
    takeSpace: 2,
    vehicles: 'vans',
  },
  {
    id: 'F',
    street: 'Elm St',
    side: 'north',
    stretch: 'along Civic Park',
    rules: [{ kind: 'limit', limit: 180, pay: 'free', window: { days: EVERY_DAY, start: h(8), end: h(20) } }],
    pay: 'free',
    edge: ['OE', 'WE'],
    p0: [-14, ELM_Y + PARK_LANE],
    p1: [-86, ELM_Y + PARK_LANE],
    driveMinutes: 16,
    walkMinutes: 7,
    walkVia: [[OAK_X - SW, ELM_Y + SW], [MAIN_X - SW, ELM_Y + SW], ...TAIL],
    spaces: [true, false, true, false, false, true, false],
    takeSpace: 1,
  },
];

export const curbById = (id: string): Curb => {
  const curb = CURBS.find((c) => c.id === id);
  if (!curb) throw new Error(`Unknown curb ${id}`);
  return curb;
};

export const curbName = (c: Curb) => `${c.street}, ${c.side} side`;

// --- Trip ------------------------------------------------------------------

export const TRIP = {
  /** Wednesday, 4:23 PM. */
  depart: at(WED, 16, 23),
  plannedDefault: 90,
  plannedStep: 15,
  plannedMin: 15,
  plannedMax: 240,
  /** Prepared drive time between one curb and the next street over. */
  hopMinutes: 3,
  rulesUpdated: 'today, 6:00 AM',
  rulesSource: 'city sign records (sample data)',
};
