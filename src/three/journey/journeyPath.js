import * as THREE from 'three';
import { clamp, getCameraConfig } from '../formations';
import { getFinalCameraKeys } from '../CinematicCamera';

export const JOURNEY_DURATION = 66;
export const CLEARING_RADIUS = 24;

// Intermediate lotus ponds along the route. The destination pond is the existing one at the origin.
export const JOURNEY_PONDS = [
  { x: -6, z: 86, rx: 11.5, rz: 7.2, seed: 2.1, rot: 0.12 },
  { x: -30, z: 40, rx: 10.5, rz: 6.8, seed: 4.4, rot: -0.2 },
];

// The route is fixed in the world. The last point is replaced at runtime with the
// exact first keyframe of the existing final camera, so the handover has no cut.
const ROUTE_POINTS = [
  [54, 16.0, 148],
  [26, 9.2, 122],
  [-8, 5.6, 106],
  [-26, 3.0, 95],
  [-24, 3.3, 85],
  [0, 4.4, 70],
  [24, 5.4, 58],
  [30, 3.4, 46],
  [12, 2.9, 43],
  [-13, 3.4, 47],
  [-17, 4.4, 32],
  [4, 7.8, 37],
  [12, 9.2, 32],
];

const LOOK_POINTS = [
  [30, 8.0, 110],
  [10, 4.6, 96],
  [-14, 3.0, 86],
  [-10, 1.4, 86],
  [-12, 1.2, 82],
  [5, 3.8, 62],
  [30, 5.2, 52],
  [32, 2.2, 42],
  [0, 3.3, 42],
  [-30, 1.0, 40],
  [-30, 1.0, 40],
  [0, 6.8, 12],
  [0, 6.8, 3],
];

const GROUND_XZ = [
  [54, 148],
  [26, 122],
  [-8, 106],
  [-26, 95],
  [-24, 85],
  [0, 70],
  [24, 58],
  [30, 46],
  [12, 43],
  [-13, 47],
  [-17, 32],
  [4, 37],
  [12, 32],
  [-6, 25],
];

const GROUND_CURVE = new THREE.CatmullRomCurve3(
  GROUND_XZ.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  false,
  'centripetal',
  0.5,
);

const PATH_CHECK_POINTS = (() => {
  const pts = [];
  const count = 96;
  for (let i = 0; i < count; i++) {
    const p = GROUND_CURVE.getPoint(i / (count - 1));
    pts.push(p.x, p.z);
  }
  return pts;
})();

export function groundPathSamples(count = 220) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const p = GROUND_CURVE.getPoint(i / (count - 1));
    out.push({ x: p.x, z: p.z });
  }
  return out;
}

export function distanceToPathSq(x, z) {
  let best = Infinity;
  for (let i = 0; i < PATH_CHECK_POINTS.length; i += 2) {
    const dx = x - PATH_CHECK_POINTS[i];
    const dz = z - PATH_CHECK_POINTS[i + 1];
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return best;
}

export function pondAt(x, z, pad = 0) {
  for (const p of JOURNEY_PONDS) {
    const dx = x - p.x;
    const dz = z - p.z;
    const a = p.rx + pad;
    const b = p.rz + pad;
    if ((dx * dx) / (a * a) + (dz * dz) / (b * b) < 1) return p;
  }
  return null;
}

export function inClearing(x, z, pad = 0) {
  const r = CLEARING_RADIUS + pad;
  return x * x + z * z < r * r;
}

function gauss(x, c, w) {
  const t = (x - c) / w;
  return Math.exp(-t * t);
}

function waypointArcFractions(curve, pointCount, steps = 700) {
  const cum = new Float32Array(steps + 1);
  let prev = curve.getPoint(0);
  let total = 0;
  for (let i = 1; i <= steps; i++) {
    const p = curve.getPoint(i / steps);
    total += p.distanceTo(prev);
    cum[i] = total;
    prev = p;
  }
  const out = [];
  for (let i = 0; i < pointCount; i++) {
    const k = Math.round((i / (pointCount - 1)) * steps);
    out.push(cum[k] / total);
  }
  return out;
}

function buildPacing(curve, posCount) {
  const uAt = waypointArcFractions(curve, posCount);
  const span = posCount - 1;
  const uA = (uAt[Math.round(3.6)] ?? 0.34);
  const uLow = (uAt[Math.round(7.5)] ?? 0.62);
  const uB = (uAt[Math.round(9.5)] ?? 0.76);
  const uEnd = (uAt[span - 1] ?? 0.95);

  const speedAt = (u) => {
    const slow =
      1 -
      0.4 * gauss(u, uA, 0.045) -
      0.2 * gauss(u, uLow, 0.04) -
      0.4 * gauss(u, uB, 0.05) -
      0.34 * gauss(u, uEnd, 0.045) +
      0.14 * gauss(u, 0.06, 0.06);
    return Math.max(0.5, slow);
  };

  // Time is the integral of 1 / speed along the arc. Slow stretches take more time.
  const N = 256;
  const time = new Float32Array(N + 1);
  for (let i = 1; i <= N; i++) {
    const u = (i - 0.5) / N;
    time[i] = time[i - 1] + 1 / speedAt(u) / N;
  }
  const total = time[N];
  for (let i = 0; i <= N; i++) time[i] /= total;
  return time;
}

function uFromEasedTime(table, target) {
  const N = table.length - 1;
  let lo = 0;
  let hi = N;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (table[mid] <= target) lo = mid;
    else hi = mid;
  }
  const t0 = table[lo];
  const t1 = table[hi];
  const f = t1 > t0 ? (target - t0) / (t1 - t0) : 0;
  return (lo + Math.min(1, Math.max(0, f))) / N;
}

const routeCache = new Map();

export function getJourneyRoute(layoutId, aspect) {
  const key = `${layoutId}:${aspect.toFixed(3)}`;
  const cached = routeCache.get(key);
  if (cached) return cached;

  const cfg = getCameraConfig(aspect, layoutId);
  const endKey = getFinalCameraKeys(layoutId, cfg);
  const posPts = ROUTE_POINTS.map((p) => new THREE.Vector3(...p));
  posPts.push(new THREE.Vector3(...endKey.p));
  const lookPts = LOOK_POINTS.map((p) => new THREE.Vector3(...p));
  lookPts.push(new THREE.Vector3(...endKey.l));

  const pos = new THREE.CatmullRomCurve3(posPts, false, 'centripetal', 0.5);
  const look = new THREE.CatmullRomCurve3(lookPts, false, 'centripetal', 0.5);
  pos.arcLengthDivisions = 900;
  const timeTable = buildPacing(pos, posPts.length);

  const route = { pos, look, timeTable, cfg, endKey };
  routeCache.set(key, route);
  return route;
}

export function sampleJourney(route, timeNorm, outPos, outLook) {
  const tNorm = clamp(timeNorm, 0, 1);
  // Sine ease gives a soft start and a long, gentle stop.
  const eased = 0.5 - 0.5 * Math.cos(Math.PI * tNorm);
  const u = uFromEasedTime(route.timeTable, eased);
  const t = route.pos.getUtoTmapping(u, 0);
  route.pos.getPoint(t, outPos);
  route.look.getPoint(t, outLook);
  return t;
}

export function currentJourneyProgress(live) {
  const start = live?.current?.journeyStart;
  if (!start) return 0;
  const now = performance.now() / 1000;
  return clamp((now - start) / JOURNEY_DURATION, 0, 1);
}

export function journeyFadeAt(progress) {
  const t = clamp((progress - 0.9) / 0.085, 0, 1);
  return 1 - t * t * (3 - 2 * t);
}

export function journeyEase(x) {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}
