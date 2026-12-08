import type { Pt } from '../data/scenario';

export interface Pose {
  x: number;
  y: number;
  /** Radians, measured counterclockwise from east. */
  heading: number;
}

export interface Poly {
  pts: Pt[];
  /** Distance along the line at each point. */
  cum: number[];
  len: number;
}

export const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export function makePoly(points: Pt[]): Poly {
  const pts: Pt[] = [];
  for (const p of points) {
    const last = pts[pts.length - 1];
    if (!last || dist(last, p) > 1e-6) pts.push(p);
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  return { pts, cum, len: cum[cum.length - 1] };
}

function segmentAt(poly: Poly, d: number): number {
  let i = 1;
  while (i < poly.pts.length - 1 && poly.cum[i] < d) i++;
  return i;
}

export function poseAt(poly: Poly, d: number): Pose {
  if (poly.pts.length === 1) return { x: poly.pts[0][0], y: poly.pts[0][1], heading: 0 };
  const clamped = Math.max(0, Math.min(poly.len, d));
  const i = segmentAt(poly, clamped);
  const a = poly.pts[i - 1];
  const b = poly.pts[i];
  const span = poly.cum[i] - poly.cum[i - 1] || 1;
  const t = (clamped - poly.cum[i - 1]) / span;
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    heading: Math.atan2(b[1] - a[1], b[0] - a[0]),
  };
}

/** The part of the line from distance d to its end. */
export function remaining(poly: Poly, d: number): Pt[] {
  const clamped = Math.max(0, Math.min(poly.len, d));
  const i = segmentAt(poly, clamped);
  const p = poseAt(poly, clamped);
  return [[p.x, p.y], ...poly.pts.slice(i)];
}

/** Replaces each sharp corner with a short arc so headings change smoothly. */
export function fillet(points: Pt[], radius: number, steps = 6): Pt[] {
  if (points.length < 3) return points;
  const out: Pt[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const a = points[i - 1];
    const b = points[i + 1];
    const r = Math.min(radius, dist(a, p) / 2, dist(p, b) / 2);
    const ua: Pt = [(a[0] - p[0]) / dist(a, p), (a[1] - p[1]) / dist(a, p)];
    const ub: Pt = [(b[0] - p[0]) / dist(p, b), (b[1] - p[1]) / dist(p, b)];
    const start: Pt = [p[0] + ua[0] * r, p[1] + ua[1] * r];
    const end: Pt = [p[0] + ub[0] * r, p[1] + ub[1] * r];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      // Quadratic curve through the corner: close enough to an arc at this size.
      const u = 1 - t;
      out.push([
        u * u * start[0] + 2 * u * t * p[0] + t * t * end[0],
        u * u * start[1] + 2 * u * t * p[1] + t * t * end[1],
      ]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

export const smoothstep = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Shortest signed turn from heading a to heading b. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function bounds(points: Pt[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

/** The part of the line between two distances along it. */
export function between(poly: Poly, d0: number, d1: number): Pt[] {
  const a = Math.max(0, Math.min(poly.len, d0));
  const b = Math.max(a, Math.min(poly.len, d1));
  const pa = poseAt(poly, a);
  const pb = poseAt(poly, b);
  const inner = poly.pts.filter((_, i) => poly.cum[i] > a && poly.cum[i] < b);
  return [[pa.x, pa.y], ...inner, [pb.x, pb.y]];
}
