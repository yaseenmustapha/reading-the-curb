// Driving and walking paths, worked out from the road network in the scenario.

import {
  CURBS, DESTINATION, HOME, LANE, LINKS, NODES, PARK_LANE, ROAD_HALF, SPACE_LENGTH,
  type Curb, type Pt,
} from '../data/scenario';
import { dist, fillet, makePoly, type Poly, type Pose } from './geometry';

type Edge = [string, string];

const neighbors: Record<string, string[]> = {};
const streetOf: Record<string, string> = {};
for (const [a, b, street] of LINKS) {
  (neighbors[a] ??= []).push(b);
  (neighbors[b] ??= []).push(a);
  streetOf[`${a}>${b}`] = street;
  streetOf[`${b}>${a}`] = street;
}

const unit = (a: Pt, b: Pt): Pt => {
  const d = dist(a, b) || 1;
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
};
/** The right-hand side of a direction of travel. */
const rightOf = (d: Pt): Pt => [d[1], -d[0]];
const add = (a: Pt, b: Pt, k = 1): Pt => [a[0] + b[0] * k, a[1] + b[1] * k];

export const HOME_EDGE: Edge = ['HOME', 'O4'];

/** Fewest-turns path through the network that ends by driving along `goal`. No U-turns. */
export function nodePath(from: Edge, goal: Edge): string[] {
  if (from[0] === goal[0] && from[1] === goal[1]) return [...from];
  const key = (e: Edge) => `${e[0]}>${e[1]}`;
  const prev = new Map<string, Edge | null>([[key(from), null]]);
  const queue: Edge[] = [from];
  while (queue.length) {
    const edge = queue.shift()!;
    if (edge[0] === goal[0] && edge[1] === goal[1]) {
      const nodes = [edge[1], edge[0]];
      let back = prev.get(key(edge)) ?? null;
      while (back) {
        nodes.push(back[0]);
        back = prev.get(key(back)) ?? null;
      }
      return nodes.reverse();
    }
    for (const next of neighbors[edge[1]] ?? []) {
      if (next === edge[0]) continue;
      const e: Edge = [edge[1], next];
      if (!prev.has(key(e))) {
        prev.set(key(e), edge);
        queue.push(e);
      }
    }
  }
  return [...from];
}

/** How many streets a car drives along after the one it is on, to reach a curb. */
export const hopsTo = (from: Edge, curb: Curb) => nodePath(from, curb.edge).length - 2;

/** Curbs a car drives past, in order, on its way from one edge to a curb (the goal last). */
export function curbsAlong(from: Edge, goal: Curb): Curb[] {
  const nodes = nodePath(from, goal.edge);
  const out: Curb[] = [];
  for (let i = 1; i < nodes.length - 1; i++) {
    const hit = CURBS.find((c) => c.edge[0] === nodes[i] && c.edge[1] === nodes[i + 1]);
    if (hit) out.push(hit);
  }
  return out;
}

export function curbDirection(curb: Curb): Pt {
  return unit(curb.p0, curb.p1);
}

export function spaceCenter(curb: Curb, index: number): Pt {
  const length = dist(curb.p0, curb.p1);
  const start = (length - curb.spaces.length * SPACE_LENGTH) / 2;
  return add(curb.p0, curbDirection(curb), start + (index + 0.5) * SPACE_LENGTH);
}

/** How far before a space the car waits in the travel lane. */
const STOP_SHORT = 5.5;

/** Where the car stops in the travel lane beside a curb, and the space it would take. */
export function stopFor(curb: Curb): { lane: Pt; space: Pt | null; heading: number } {
  const dir = curbDirection(curb);
  const right = rightOf(dir);
  const index = curb.takeSpace ?? Math.floor(curb.spaces.length / 2);
  const space = spaceCenter(curb, index);
  const lane = add(add(space, right, -(PARK_LANE - LANE)), dir, -STOP_SHORT);
  const free = curb.takeSpace !== null && !curb.spaces[curb.takeSpace];
  return { lane, space: free ? space : null, heading: Math.atan2(dir[1], dir[0]) };
}

export interface Maneuver {
  /** Distance along the route where it happens. */
  at: number;
  icon: 'left' | 'right' | 'straight' | 'park';
  text: string;
}

export interface DrivePlan {
  poly: Poly;
  maneuvers: Maneuver[];
  hops: number;
}

/** A lane-level route from where the car is to the stopping point beside a curb. */
export function drivePlan(car: Pose, from: Edge, fromHome: boolean, curb: Curb): DrivePlan {
  const nodes = nodePath(from, curb.edge);
  const corners: Pt[] = [[car.x, car.y]];
  const turns: { index: number; icon: Maneuver['icon']; street: string }[] = [];

  if (fromHome) {
    corners.push([NODES.HOME[0] + LANE, HOME.car[1]]);
    turns.push({ index: 1, icon: 'left', street: streetOf[`${from[0]}>${from[1]}`] });
  }

  for (let i = 1; i < nodes.length - 1; i++) {
    const node = NODES[nodes[i]];
    const d1 = unit(NODES[nodes[i - 1]], node);
    const d2 = unit(node, NODES[nodes[i + 1]]);
    const cross = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(cross) < 0.01) continue;
    corners.push(add(add(node, rightOf(d1), LANE), rightOf(d2), LANE));
    turns.push({
      index: corners.length - 1,
      icon: cross > 0 ? 'left' : 'right',
      street: streetOf[`${nodes[i]}>${nodes[i + 1]}`],
    });
  }

  corners.push(stopFor(curb).lane);

  const sharp = makePoly(corners);
  const maneuvers: Maneuver[] = turns.map((t) => ({
    at: sharp.cum[t.index],
    icon: t.icon,
    text: `Turn ${t.icon} onto ${t.street}`,
  }));
  const poly = makePoly(fillet(corners, 5));
  maneuvers.push({ at: poly.len, icon: 'park', text: `${curb.street}, ${curb.side} side` });
  return { poly, maneuvers, hops: nodes.length - 2 };
}

/** The short curve from the travel lane into a parking space. */
export function pullInPath(car: Pose, space: Pt, heading: number): Poly {
  const dir: Pt = [Math.cos(heading), Math.sin(heading)];
  const p0: Pt = [car.x, car.y];
  const p1 = add(p0, dir, 3.2);
  const p2 = add(space, dir, -3.2);
  const pts: Pt[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * space[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * space[1],
    ]);
  }
  return makePoly(pts);
}

/** The walk from a parked car to the destination's front door, along the sidewalks. */
export function walkPath(curb: Curb, car: Pt): Poly {
  const right = rightOf(curbDirection(curb));
  const toSidewalk = ROAD_HALF + 2 - PARK_LANE;
  // If the car never left the travel lane, the sidewalk is further away.
  const lateral =
    Math.abs((car[0] - curb.p0[0]) * right[0] + (car[1] - curb.p0[1]) * right[1]) > 1
      ? toSidewalk + (PARK_LANE - LANE)
      : toSidewalk;
  const points: Pt[] = [car, add(car, right, lateral), ...curb.walkVia];
  if (dist(points[points.length - 1], DESTINATION.door) > 0.1) points.push(DESTINATION.door);
  return makePoly(fillet(points, 1.2, 3));
}
