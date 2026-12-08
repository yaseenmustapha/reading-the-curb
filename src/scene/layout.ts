// Everything the 3D scene places, worked out from the scenario data.
// World (x, y) in meters maps to three.js (x, height, -y).

import {
  BLOCKS, CREEK, CURBS, ELM_Y, EXTENT, FOURTH_Y, HOME, HOME_Y, LANDMARKS, MAIN_X, OAK_X, PARK_LANE,
  ROAD_HALF, SIDEWALK, SPACE_LENGTH, type Curb, type Pt,
} from '../data/scenario';
import { signPlates, type SignPlate } from '../rules/describe';
import { curbDirection, spaceCenter } from '../sim/route';

export type V3 = [number, number, number];
export const T = (x: number, y: number, h = 0): V3 => [x, h, -y];

export interface Item {
  p: V3;
  s: V3;
  /** Rotation about the vertical axis, radians. */
  r?: number;
  c: string;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A flat slab covering a rectangle of ground, with its top at `top`. */
function slab(x0: number, y0: number, x1: number, y1: number, top: number, thick: number, c: string): Item {
  return { p: T((x0 + x1) / 2, (y0 + y1) / 2, top - thick / 2), s: [x1 - x0, thick, y1 - y0], c };
}

const ASPHALT = '#565c66';
const SIDEWALK_C = '#d6d1c7';

// --- Ground ----------------------------------------------------------------

export const ground: Item[] = [
  slab(EXTENT.x0, -62, EXTENT.x1, EXTENT.y1, 0, 0.2, ASPHALT),
  slab(OAK_X - ROAD_HALF, HOME_Y - 90, OAK_X + ROAD_HALF, -62, 0, 0.2, ASPHALT),
  slab(MAIN_X - ROAD_HALF, -170, MAIN_X + ROAD_HALF, -62, 0, 0.2, ASPHALT),
  slab(-500, CREEK.y0, 600, CREEK.y1, -0.06, 0.1, '#7fb3da'),
  // Home lot
  slab(-48, HOME_Y - 14, -ROAD_HALF, HOME_Y + 26, 0.05, 0.2, '#a8cf8c'),
  slab(-32, HOME_Y - 2.6, -ROAD_HALF, HOME_Y + 2.6, 0.08, 0.2, '#c4beb3'),
];

for (const b of BLOCKS) {
  ground.push(slab(b.x0 - SIDEWALK, b.y0 - SIDEWALK, b.x1 + SIDEWALK, b.y1 + SIDEWALK, 0.16, 0.36, SIDEWALK_C));
  if (b.kind === 'park') ground.push(slab(b.x0, b.y0, b.x1, b.y1, 0.22, 0.2, '#9cc78a'));
}

// --- Road markings ---------------------------------------------------------

export const markings: Item[] = [];
const MARK_H = 0.012;
const LINE = '#f1efe6';
const CENTER = '#ecd98a';

function dashes(axis: 'ns' | 'ew', at: number, from: number, to: number) {
  for (let d = from + 2; d < to - 2; d += 8) {
    markings.push(
      axis === 'ns'
        ? { p: T(at, d + 1.5, MARK_H), s: [0.24, 0.02, 3], c: CENTER }
        : { p: T(d + 1.5, at, MARK_H), s: [3, 0.02, 0.24], c: CENTER },
    );
  }
}
const GAP = ROAD_HALF + 3.5;
dashes('ns', OAK_X, HOME_Y - 80, FOURTH_Y - GAP);
dashes('ns', OAK_X, FOURTH_Y + GAP, ELM_Y - GAP);
dashes('ns', OAK_X, ELM_Y + GAP, EXTENT.y1);
dashes('ns', MAIN_X, -160, FOURTH_Y - GAP);
dashes('ns', MAIN_X, FOURTH_Y + GAP, ELM_Y - GAP);
dashes('ns', MAIN_X, ELM_Y + GAP, EXTENT.y1);
for (const y of [FOURTH_Y, ELM_Y]) {
  dashes('ew', y, EXTENT.x0, OAK_X - GAP);
  dashes('ew', y, OAK_X + GAP, MAIN_X - GAP);
  dashes('ew', y, MAIN_X + GAP, EXTENT.x1);
}

// Crosswalks on all four sides of each intersection.
for (const cx of [OAK_X, MAIN_X]) {
  for (const cy of [FOURTH_Y, ELM_Y]) {
    for (const side of [-1, 1]) {
      for (let k = -3; k <= 3; k++) {
        markings.push({ p: T(cx + k * 1.8, cy + side * (ROAD_HALF + 2), MARK_H), s: [0.7, 0.02, 2.6], c: LINE });
        markings.push({ p: T(cx + side * (ROAD_HALF + 2), cy + k * 1.8, MARK_H), s: [2.6, 0.02, 0.7], c: LINE });
      }
    }
  }
}

// Marked parking spaces.
for (const curb of CURBS) {
  const dir = curbDirection(curb);
  const right: Pt = [dir[1], -dir[0]];
  const heading = Math.atan2(dir[1], dir[0]);
  const n = curb.spaces.length;
  const first = spaceCenter(curb, 0);
  const last = spaceCenter(curb, n - 1);
  const mid: Pt = [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2];
  const inner = -(PARK_LANE - (ROAD_HALF - 2.5));
  markings.push({
    p: T(mid[0] + right[0] * inner, mid[1] + right[1] * inner, MARK_H),
    s: [n * SPACE_LENGTH, 0.02, 0.14],
    r: heading,
    c: LINE,
  });
  for (let i = 0; i <= n; i++) {
    const along = (i - n / 2) * SPACE_LENGTH;
    markings.push({
      p: T(mid[0] + dir[0] * along, mid[1] + dir[1] * along, MARK_H),
      s: [0.14, 0.02, 2.5],
      r: heading,
      c: LINE,
    });
  }
}

// --- Buildings -------------------------------------------------------------

export const buildings: Item[] = [];
const WALLS = ['#e6d6bf', '#d8c2ad', '#c8d1d9', '#e2cea6', '#c9b9a8', '#bcc6b6', '#d9cfc4', '#b8c0cc'];
const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('')}`;
};

{
  const rand = rng(7);
  for (const b of BLOCKS) {
    if (b.kind !== 'buildings') continue;
    const w = b.x1 - b.x0;
    const h = b.y1 - b.y0;
    const nx = Math.max(1, Math.round(w / 27));
    const ny = Math.max(1, Math.round(h / 27));
    const south = b.y1 < 0;
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        const x0 = b.x0 + (w / nx) * i + 1.2;
        const x1 = b.x0 + (w / nx) * (i + 1) - 1.2;
        const y0 = b.y0 + (h / ny) * j + 1.2;
        const y1 = b.y0 + (h / ny) * (j + 1) - 1.2;
        const height = south ? 6 + rand() * 4 : 9 + rand() * 13;
        const wall = WALLS[Math.floor(rand() * WALLS.length)];
        const skip = rand() < 0.08;
        const hitsLandmark = LANDMARKS.some((l) => x0 < l.x1 + 1 && x1 > l.x0 - 1 && y0 < l.y1 + 1 && y1 > l.y0 - 1);
        if (skip || hitsLandmark) continue;
        const cx = (x0 + x1) / 2;
        const cy = (y0 + y1) / 2;
        buildings.push({ p: T(cx, cy, 0.16 + 1.7), s: [x1 - x0, 3.4, y1 - y0], c: shade(wall, 0.78) });
        buildings.push({ p: T(cx, cy, 0.16 + 3.4 + (height - 3.4) / 2), s: [x1 - x0 - 0.8, height - 3.4, y1 - y0 - 0.8], c: wall });
        buildings.push({ p: T(cx, cy, 0.16 + height + 0.25), s: [x1 - x0 - 0.2, 0.5, y1 - y0 - 0.2], c: shade(wall, 0.9) });
      }
    }
  }
  for (const l of LANDMARKS) {
    const cx = (l.x0 + l.x1) / 2;
    const cy = (l.y0 + l.y1) / 2;
    buildings.push({ p: T(cx, cy, 0.16 + l.height / 2), s: [l.x1 - l.x0, l.height, l.y1 - l.y0], c: l.color });
    buildings.push({ p: T(cx, cy, 0.16 + l.height + 0.3), s: [l.x1 - l.x0 + 0.6, 0.6, l.y1 - l.y0 + 0.6], c: shade(l.color, 0.75) });
  }
  // The house at home.
  const hs = HOME.house;
  buildings.push({ p: T((hs.x0 + hs.x1) / 2, (hs.y0 + hs.y1) / 2, 2.6), s: [hs.x1 - hs.x0, 5.2, hs.y1 - hs.y0], c: '#f0e7d6' });
  buildings.push({ p: T(hs.x1 - 5, hs.y0 - 0.06, 1.5), s: [6.4, 2.9, 0.14], c: '#fbfaf6' }); // garage door
  buildings.push({ p: T(hs.x0 + 4.5, hs.y0 - 0.06, 1.15), s: [1.3, 2.3, 0.14], c: '#7a4b36' }); // front door
  buildings.push({ p: T(hs.x0 + 8.6, hs.y0 - 0.06, 1.9), s: [2.4, 1.5, 0.12], c: '#9fc3de' }); // window
  buildings.push({ p: T(-9.4, HOME_Y + 4.2, 0.6), s: [0.12, 1.1, 0.12], c: '#5d6570' }); // mailbox post
  buildings.push({ p: T(-9.4, HOME_Y + 4.2, 1.25), s: [0.34, 0.3, 0.6], c: '#3d5a80' });
}

// --- Houses and trees ------------------------------------------------------

export const houses: Item[] = [];
/** Pyramid roofs, as [position, scale, yaw, color]. */
export const roofs: Item[] = [];
export const trunks: Item[] = [];
export const crowns: Item[] = [];

function tree(x: number, y: number, size: number, c: string, base = 0) {
  trunks.push({ p: T(x, y, base + size * 0.5), s: [0.5, size, 0.5], c: '#7b5a41' });
  crowns.push({ p: T(x, y, base + size + size * 0.9), s: [size * 1.15, size * 2, size * 1.15], c });
}

{
  const rand = rng(21);
  const HOUSE = ['#efe3cf', '#dfe6ea', '#e9d5c0', '#d5dccb', '#e8dfd6'];
  const ROOF = ['#8c5442', '#6f7480', '#7b6a55', '#93543c'];
  const GREEN = ['#5f9a5a', '#6fa860', '#4f8a57', '#7fb46a'];
  for (let y = HOME_Y - 70; y < -150; y += 34) {
    for (const side of [-1, 1]) {
      const ownLot = side === -1 && y > HOME_Y - 28 && y < HOME_Y + 38;
      if (!ownLot) {
        const w = 10 + rand() * 3;
        const d = 8 + rand() * 2;
        const x = side * (25 + rand() * 4);
        houses.push({ p: T(x, y, 2.1), s: [w, 4.2, d], c: HOUSE[Math.floor(rand() * HOUSE.length)] });
        roofs.push({ p: T(x, y, 4.2 + 1.5), s: [w * 1.12, 3, d * 1.12], c: ROOF[Math.floor(rand() * ROOF.length)] });
      }
      tree(side * (12 + rand() * 4), y + 14 + rand() * 6, 1.6 + rand() * 0.8, GREEN[Math.floor(rand() * GREEN.length)]);
      if (rand() < 0.6) tree(side * (38 + rand() * 12), y + rand() * 20, 2 + rand(), GREEN[Math.floor(rand() * GREEN.length)]);
    }
  }
  // Home roof and garden.
  const hs = HOME.house;
  roofs.push({ p: T((hs.x0 + hs.x1) / 2, (hs.y0 + hs.y1) / 2, 5.2 + 1.9), s: [(hs.x1 - hs.x0) * 1.1, 3.8, (hs.y1 - hs.y0) * 1.1], c: '#8c5442' });
  tree(-43, HOME_Y - 8, 2.4, '#5f9a5a');
  tree(-12, HOME_Y + 16, 1.9, '#6fa860');
  tree(-44, HOME_Y + 22, 2.8, '#4f8a57');
  // Civic Park.
  const park = BLOCKS.find((b) => b.kind === 'park')!;
  for (let i = 0; i < 26; i++) {
    const x = park.x0 + 5 + rand() * (park.x1 - park.x0 - 10);
    const y = park.y0 + 7 + rand() * (park.y1 - park.y0 - 12);
    tree(x, y, 1.8 + rand() * 1.4, GREEN[Math.floor(rand() * GREEN.length)], 0.2);
  }
  // A few trees along the creek.
  for (let x = -90; x < 190; x += 23) {
    if (Math.abs(x - OAK_X) < 14 || Math.abs(x - MAIN_X) < 14) continue;
    tree(x + rand() * 8, CREEK.y1 + 3 + rand() * 2, 1.7 + rand(), GREEN[Math.floor(rand() * GREEN.length)]);
  }
}

// --- Vehicles --------------------------------------------------------------

export interface VehicleParts {
  boxes: Item[];
  wheels: Item[];
}

/** Low-poly vehicle parts at a pose. Local +x is forward. */
export function vehicle(x: number, y: number, heading: number, color: string, kind: 'car' | 'van' = 'car'): VehicleParts & { upper: Item[] } {
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  // Local (forward, up, right) to world.
  const at = (f: number, u: number, r: number): V3 => T(x + cos * f + sin * r, y + sin * f - cos * r, u);
  const box = (f: number, u: number, r: number, s: V3, c: string): Item => ({ p: at(f, u, r), s, r: heading, c });
  const boxes: Item[] = [];
  const upper: Item[] = [];
  const wheels: Item[] = [];
  if (kind === 'van') {
    boxes.push(box(-0.5, 1.45, 0, [4.2, 2.1, 2.05], color));
    boxes.push(box(2.15, 1.0, 0, [1.3, 1.2, 2.0], color));
    upper.push(box(2.2, 1.75, 0, [0.9, 0.6, 1.9], '#27313d'));
    for (const f of [-1.7, 1.9]) for (const r of [-0.95, 0.95]) wheels.push({ p: at(f, 0.4, r), s: [0.8, 0.8, 0.28], r: heading, c: '#1c1f24' });
  } else {
    boxes.push(box(0, 0.56, 0, [4.3, 0.62, 1.78], color));
    boxes.push(box(2.16, 0.62, 0.6, [0.06, 0.16, 0.34], '#fff3c4'));
    boxes.push(box(2.16, 0.62, -0.6, [0.06, 0.16, 0.34], '#fff3c4'));
    boxes.push(box(-2.16, 0.64, 0.62, [0.06, 0.16, 0.3], '#c43434'));
    boxes.push(box(-2.16, 0.64, -0.62, [0.06, 0.16, 0.3], '#c43434'));
    upper.push(box(-0.25, 1.13, 0, [2.3, 0.54, 1.58], color));
    upper.push(box(-0.25, 1.14, 0, [2.36, 0.34, 1.64], '#27313d'));
    upper.push(box(-0.25, 1.14, 0, [0.12, 0.36, 1.66], color));
    for (const f of [-1.35, 1.35]) for (const r of [-0.86, 0.86]) wheels.push({ p: at(f, 0.34, r), s: [0.68, 0.68, 0.24], r: heading, c: '#1c1f24' });
  }
  return { boxes, upper, wheels };
}

export const parkedBoxes: Item[] = [];
export const parkedWheels: Item[] = [];
{
  const rand = rng(99);
  const PAINT = ['#c9ccd1', '#3d424a', '#a23e3e', '#ebe6da', '#55745a', '#8b6c4c', '#73839c', '#d8b24a', '#7d5a86'];
  for (const curb of CURBS) {
    const dir = curbDirection(curb);
    const heading = Math.atan2(dir[1], dir[0]);
    curb.spaces.forEach((taken, i) => {
      if (!taken) return;
      const [x, y] = spaceCenter(curb, i);
      const van = curb.vehicles === 'vans';
      const v = vehicle(x + (rand() - 0.5) * 0.3, y + (rand() - 0.5) * 0.3, heading, van ? '#f1f1ee' : PAINT[Math.floor(rand() * PAINT.length)], van ? 'van' : 'car');
      parkedBoxes.push(...v.boxes, ...v.upper);
      parkedWheels.push(...v.wheels);
    });
  }
}

// --- Curbside furniture ----------------------------------------------------

export const meters: Item[] = [];
for (const curb of CURBS) {
  if (curb.pay !== 'meter') continue;
  const dir = curbDirection(curb);
  const right: Pt = [dir[1], -dir[0]];
  const out = ROAD_HALF + 0.7 - PARK_LANE;
  for (let i = 0; i < curb.spaces.length; i++) {
    const [x, y] = spaceCenter(curb, i);
    const px = x + right[0] * out + dir[0] * 2.6;
    const py = y + right[1] * out + dir[1] * 2.6;
    meters.push({ p: T(px, py, 0.16 + 0.55), s: [0.09, 1.1, 0.09], c: '#6a727e' });
    meters.push({ p: T(px, py, 0.16 + 1.25), s: [0.24, 0.36, 0.18], r: Math.atan2(dir[1], dir[0]), c: '#3f4650' });
  }
}

export interface SignPost {
  id: string;
  /** Base of the pole. */
  p: V3;
  /** Yaw that points the plates at drivers coming along the curb. */
  yaw: number;
  plates: SignPlate[];
}

export function signPosts(curb: Curb): SignPost[] {
  const dir = curbDirection(curb);
  const right: Pt = [dir[1], -dir[0]];
  const out = ROAD_HALF + 1.0 - PARK_LANE;
  // Face back along the street and a little toward the roadway.
  const nx = -dir[0] * 0.78 - right[0] * 0.62;
  const ny = -dir[1] * 0.78 - right[1] * 0.62;
  const yaw = Math.atan2(nx, -ny);
  const n = curb.spaces.length;
  return [0.5, Math.ceil(n / 2) + 0.5].map((slot, i) => {
    const [x, y] = spaceCenter(curb, 0);
    const along = (slot - 0.5) * SPACE_LENGTH - SPACE_LENGTH / 2 + 0.4;
    return {
      id: `${curb.id}${i}`,
      p: T(x + dir[0] * along + right[0] * out, y + dir[1] * along + right[1] * out, 0.16),
      yaw,
      plates: signPlates(curb),
    };
  });
}

export const allSignPosts: SignPost[] = CURBS.flatMap(signPosts);
