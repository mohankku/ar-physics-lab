/**
 * The laser maze: a laser beam traced through a room, in 3D (metres, y up).
 * Flat mirrors bounce it (angle in = angle out), furniture stops it, a
 * water tank bends it (Snell's law, with Fresnel's share reflected, and
 * total internal reflection from inside), and an optical fiber carries it
 * around corners by total internal reflection, as long as the light goes
 * in within the fiber's acceptance angle and no bend is too tight.
 * A detector only sees light that comes in nearly straight at it.
 *
 * Pure: no DOM, no WebXR. The room view passes `realHit(origin, dir)` so
 * the beam can also stop on real walls and furniture the phone has found;
 * the side view works in the plane z = 0. Vectors are [x, y, z] arrays.
 * @module core/maze
 */
import { refract } from "./optics.js";

/* ---------- small vector helpers ---------- */
export const vec = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  /** angle between two directions, degrees */
  angle: (a, b) => {
    const c = vec.dot(vec.norm(a), vec.norm(b));
    return Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI;
  }
};
const { add, sub, scale, dot, cross, len, norm, dist } = vec;
const DEG = Math.PI / 180;

/** A direction from a turn about the vertical (yaw, 0 = +z, 90 = +x) and a tilt up (pitch), in degrees. */
export function dirFromAngles(yawDeg, pitchDeg) {
  const y = yawDeg * DEG, p = pitchDeg * DEG;
  return [Math.cos(p) * Math.sin(y), Math.sin(p), Math.cos(p) * Math.cos(y)];
}
/** The inverse of dirFromAngles. */
export function anglesFromDir(d) {
  const n = norm(d);
  return { yaw: Math.atan2(n[0], n[2]) / DEG, pitch: Math.asin(Math.max(-1, Math.min(1, n[1]))) / DEG };
}

/** Mirror: d − 2(d·n)n. */
export function reflectDir(d, n) {
  return norm(sub(d, scale(n, 2 * dot(d, n))));
}
/**
 * Snell's law in 3D. n: the surface normal on the side the light comes
 * from (n·d < 0). Returns the bent direction, or null when the light is
 * trapped (total internal reflection).
 */
export function refractDir(d, n, n1, n2) {
  const eta = n1 / n2, cosi = -dot(n, d);
  const k = 1 - eta * eta * (1 - cosi * cosi);
  if (k < 0) return null;
  return norm(add(scale(d, eta), scale(n, eta * cosi - Math.sqrt(k))));
}

/* ---------- the optical fiber ---------- */

/**
 * A plastic optical fiber (PMMA core n 1.49, fluorinated cladding n 1.40:
 * the kind sold for lighting and short data links, numerical aperture 0.5).
 * Thick (3 cm across) so it can be seen across a room.
 */
export const FIBER = Object.freeze({ n1: 1.49, n2: 1.40, radius: 0.015 });

/** Largest angle (deg) from the fiber's axis at which light from the air still gets carried. */
export function acceptanceAngle(n1, n2) {
  const na = Math.sqrt(Math.max(0, n1 * n1 - n2 * n2));
  return na >= 1 ? 90 : Math.asin(na) / DEG;
}

/**
 * The tightest bend (radius of the fiber's centre line, same unit as a)
 * that still traps light travelling `insideDeg` from the axis inside a
 * fiber of radius a. A ray in a bend keeps r·cos(angle) constant, so at
 * the outer wall it meets the wall more steeply; it stays trapped while
 *   R·cos(θ) ≥ (R + a)·n2/n1.
 * Infinity when even a straight fiber can't hold it.
 */
export function minBendRadius(a, n1, n2, insideDeg = 0) {
  const c = Math.cos(insideDeg * DEG), k = n2 / n1;
  return c <= k ? Infinity : a * k / (c - k);
}

/**
 * A smooth centre line through the fiber's points (centripetal
 * Catmull-Rom), sampled about every `step` metres.
 * @returns {number[][]} points
 */
export function fiberCurve(points, step = 0.02) {
  const P = points.filter((p, i) => i === 0 || dist(p, points[i - 1]) > 1e-6);
  if (P.length < 2) return P.slice();
  const out = [P[0]];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || sub(scale(P[0], 2), P[1]);
    const p1 = P[i], p2 = P[i + 1];
    const p3 = P[i + 2] || sub(scale(P[P.length - 1], 2), P[P.length - 2]);
    const n = Math.max(1, Math.ceil(dist(p1, p2) / step));
    // Centripetal parameterisation (no loops or cusps at sharp corners).
    const t0 = 0, t1 = t0 + Math.sqrt(dist(p0, p1)) || 1e-4;
    const t2 = t1 + (Math.sqrt(dist(p1, p2)) || 1e-4), t3 = t2 + (Math.sqrt(dist(p2, p3)) || 1e-4);
    const lerp = (a, b, ta, tb, t) => add(scale(a, (tb - t) / (tb - ta)), scale(b, (t - ta) / (tb - ta)));
    for (let j = 1; j <= n; j++) {
      const t = t1 + (t2 - t1) * j / n;
      const A1 = lerp(p0, p1, t0, t1, t), A2 = lerp(p1, p2, t1, t2, t), A3 = lerp(p2, p3, t2, t3, t);
      const B1 = lerp(A1, A2, t0, t2, t), B2 = lerp(A2, A3, t1, t3, t);
      out.push(lerp(B1, B2, t1, t2, t));
    }
  }
  return out;
}

/** Radius of the circle through three points (Infinity if they're in a line). */
function circumradius(a, b, c) {
  const ab = dist(a, b), bc = dist(b, c), ca = dist(c, a);
  const area2 = len(cross(sub(b, a), sub(c, a)));      // twice the triangle's area
  return area2 < 1e-12 ? Infinity : ab * bc * ca / (2 * area2);
}

/**
 * How tightly the fiber bends along its curve: the radius at each sample,
 * measured over about `span` metres either side (so small wiggles of a
 * hand-drawn path don't count as bends).
 * @returns {number[]} radius at each sample (Infinity at the ends)
 */
export function bendRadii(curve, span) {
  const n = curve.length, out = new Array(n).fill(Infinity);
  if (n < 3) return out;
  let total = 0;
  for (let i = 1; i < n; i++) total += dist(curve[i], curve[i - 1]);
  const k = Math.max(1, Math.round(span / Math.max(1e-6, total / (n - 1))));
  for (let i = k; i < n - k; i++) out[i] = circumradius(curve[i - k], curve[i], curve[i + k]);
  return out;
}

/**
 * What happens to light entering a fiber at `entryDeg` from its axis.
 * @returns {{acceptDeg, insideDeg, wallDeg, bendWallDeg, bendIndex, criticalDeg, needR, minR, guided, leakIndex, reason}}
 *   wallDeg: the angle (from the wall's normal) at which the light hits the
 *   fiber's wall in a straight part; bendWallDeg: the same at the outer wall
 *   of the tightest bend (steeper: cos(90° − it) = R·cos θ/(R + a)). The light
 *   is trapped while these stay above criticalDeg. bendIndex: that bend's sample.
 *   leakIndex: the curve sample where the light escapes (−1 if it doesn't).
 */
export function fiberGuide(curve, entryDeg, fiber = FIBER) {
  const { n1, n2, radius: a } = fiber;
  const acceptDeg = acceptanceAngle(n1, n2), criticalDeg = Math.asin(n2 / n1) / DEG;
  const sIn = Math.sin(Math.min(89.99, entryDeg) * DEG) / n1;
  const insideDeg = Math.asin(Math.min(1, sIn)) / DEG;
  const wallDeg = 90 - insideDeg;
  const needR = minBendRadius(a, n1, n2, insideDeg);
  const radii = bendRadii(curve, Math.max(0.05, 3 * a));
  const minR = Math.min(...radii), bendIndex = radii.indexOf(minR);
  const c = isFinite(minR) ? Math.min(1, minR * Math.cos(insideDeg * DEG) / (minR + a)) : Math.cos(insideDeg * DEG);
  const bendWallDeg = 90 - Math.acos(c) / DEG;
  const res = { acceptDeg, insideDeg, wallDeg, bendWallDeg, bendIndex, criticalDeg, needR, minR, guided: true, leakIndex: -1, reason: "" };
  if (entryDeg > acceptDeg) {
    res.guided = false; res.reason = "angle";
    res.leakIndex = Math.min(curve.length - 1, Math.max(1, Math.round(0.08 / 0.02)));
    return res;
  }
  for (let i = 0; i < radii.length; i++) {
    if (radii[i] < needR) { res.guided = false; res.reason = "bend"; res.leakIndex = i; return res; }
  }
  return res;
}

/* ---------- ray hits ---------- */
const EPS = 1e-5;

/** A ray against a disc (centre c, normal n, radius r). Returns t or null. */
function hitDisc(o, d, c, n, r) {
  const den = dot(d, n);
  if (Math.abs(den) < 1e-9) return null;
  const t = dot(sub(c, o), n) / den;
  if (t <= EPS) return null;
  return dist(add(o, scale(d, t)), c) <= r ? t : null;
}

/** World → box frame (turned by yaw about the vertical). */
function toLocal(p, box) {
  const q = sub(p, box.center), y = -(box.yaw || 0) * DEG, c = Math.cos(y), s = Math.sin(y);
  return [c * q[0] + s * q[2], q[1], -s * q[0] + c * q[2]];
}
function dirToLocal(d, box) {
  const y = -(box.yaw || 0) * DEG, c = Math.cos(y), s = Math.sin(y);
  return [c * d[0] + s * d[2], d[1], -s * d[0] + c * d[2]];
}
function dirToWorld(d, box) {
  const y = (box.yaw || 0) * DEG, c = Math.cos(y), s = Math.sin(y);
  return [c * d[0] + s * d[2], d[1], -s * d[0] + c * d[2]];
}
/** Is a point inside a box? */
export function insideBox(p, box) {
  const q = toLocal(p, box), h = box.half;
  return Math.abs(q[0]) <= h[0] && Math.abs(q[1]) <= h[1] && Math.abs(q[2]) <= h[2];
}
/**
 * A ray against a box (centre, half sizes, yaw). Returns the first
 * crossing of its surface: {t, normal (outward, world), entering}, or null.
 */
function hitBox(o, d, box) {
  const lo = toLocal(o, box), ld = dirToLocal(d, box), h = box.half;
  let tmin = -Infinity, tmax = Infinity, nMin = null, nMax = null;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-12) {
      if (Math.abs(lo[i]) > h[i]) return null;
      continue;
    }
    let t1 = (-h[i] - lo[i]) / ld[i], t2 = (h[i] - lo[i]) / ld[i];
    let s1 = -1, s2 = 1;
    if (t1 > t2) { [t1, t2] = [t2, t1]; [s1, s2] = [s2, s1]; }
    if (t1 > tmin) { tmin = t1; nMin = [0, 0, 0]; nMin[i] = s1; }
    if (t2 < tmax) { tmax = t2; nMax = [0, 0, 0]; nMax[i] = s2; }
    if (tmin > tmax) return null;
  }
  if (tmin > EPS && nMin) return { t: tmin, normal: dirToWorld(nMin, box), entering: true };
  if (tmax > EPS && nMax) return { t: tmax, normal: dirToWorld(nMax, box), entering: false };
  return null;
}

/* ---------- tracing ---------- */

/**
 * Follow the laser beam through the room.
 * @param {object} world
 *   laser: {pos, dir}
 *   detector?: {pos, normal, radius?, coneDeg?}   sees light within coneDeg of straight on
 *   mirrors?: [{id, pos, normal, radius?}]         both sides shiny
 *   blockers?: [{id, center, half, yaw?}]          furniture: stops light
 *   tanks?: [{id, center, half, yaw?, n}]          water (or any clear material)
 *   fibers?: [{id, points, capture?, plugged?}]    light goes in at points[0]; plugged:
 *                                                  its far end is plugged into the detector
 * @param {{realHit?: (o: number[], d: number[]) => number|null, maxLen?: number, maxSteps?: number}} [opts]
 * @returns {{segments, events, glints, end, reached}}
 *   segments: [{a, b, medium: "air"|"water"|"fiber", power}]
 *   events: [{type: "mirror"|"refract"|"reflectInside"|"fiber", ...}] in order
 *   end: {type: "detector"|"slant"|"blocked"|"real"|"away"|"leak"|"lost", point, id?, angleDeg?}
 */
export function trace(world, opts = {}) {
  const maxLen = opts.maxLen ?? 30, maxSteps = opts.maxSteps ?? 24;
  const segments = [], events = [], glints = [];
  const det = world.detector;
  const detR = det ? det.radius ?? 0.06 : 0, cone = det ? det.coneDeg ?? 20 : 0;
  let o = world.laser.pos.slice(), d = norm(world.laser.dir), power = 1, travelled = 0;
  let inTank = (world.tanks || []).find((tk) => insideBox(o, tk)) || null;
  let end = null;

  for (let step = 0; step < maxSteps && !end; step++) {
    const left = maxLen - travelled;
    let best = { t: left, kind: "away" };
    const consider = (t, kind, extra) => { if (t != null && t > EPS && t < best.t) best = Object.assign({ t, kind }, extra); };

    if (det) {
      const t = hitDisc(o, d, det.pos, norm(det.normal), detR);
      if (t != null) consider(t, "detector");
    }
    if (!inTank) {
      for (const m of world.mirrors || []) consider(hitDisc(o, d, m.pos, norm(m.normal), m.radius ?? 0.12), "mirror", { m });
      for (const b of world.blockers || []) { const h = hitBox(o, d, b); if (h) consider(h.t, "blocker", { b }); }
      for (const f of world.fibers || []) {
        if (!f.points || f.points.length < 2) continue;
        const curve = fiberCurve(f.points), axis = norm(sub(curve[1], curve[0]));
        const t = hitDisc(o, d, curve[0], axis, f.capture ?? 0.04);
        if (t != null && dot(d, axis) > 0) consider(t, "fiber", { f, axis, curve });
      }
    }
    for (const tk of world.tanks || []) {
      if (inTank && tk !== inTank) continue;
      const h = hitBox(o, d, tk);
      if (h && (inTank ? !h.entering : h.entering)) consider(h.t, "tank", { tk, h });
    }
    // A real wall or piece of furniture the phone has found (virtual things right at it win).
    if (opts.realHit && !inTank) {
      const t = opts.realHit(o, d);
      if (t != null && t > 0.02 && t + 0.04 < best.t) best = { t, kind: "real" };
    }

    const p = add(o, scale(d, best.t));
    segments.push({ a: o, b: p, medium: inTank ? "water" : "air", power });
    travelled += best.t;

    switch (best.kind) {
      case "away": end = { type: "away", point: p }; break;
      case "real": end = { type: "real", point: p }; break;
      case "blocker": end = { type: "blocked", point: p, id: best.b.id }; break;
      case "detector": {
        const a = vec.angle(scale(d, -1), det.normal);
        end = { type: a <= cone ? "detector" : "slant", point: p, angleDeg: a };
        break;
      }
      case "mirror": {
        let n = norm(best.m.normal);
        if (dot(n, d) > 0) n = scale(n, -1);             // the side the light hits
        const inDeg = vec.angle(scale(d, -1), n);
        d = reflectDir(d, n);
        events.push({ type: "mirror", id: best.m.id, point: p, normal: n, inDeg, outDeg: vec.angle(d, n) });
        o = add(p, scale(d, 1e-4));
        break;
      }
      case "tank": {
        const out = !best.h.entering, n1 = out ? best.tk.n : 1, n2 = out ? 1 : best.tk.n;
        const n = out ? scale(best.h.normal, -1) : best.h.normal;   // faces the incoming light
        const inDeg = vec.angle(scale(d, -1), n);
        const r = refract(n1, n2, inDeg);
        const refl = reflectDir(d, n);
        if (r.trapped) {
          events.push({ type: "reflectInside", id: best.tk.id, point: p, normal: n, n1, n2, inDeg, trapped: true, R: 1 });
          d = refl;
          o = add(p, scale(d, 1e-4));
        } else {
          const nd = refractDir(d, n, n1, n2);
          events.push({ type: "refract", id: best.tk.id, point: p, normal: n, n1, n2, inDeg, outDeg: r.outDeg, R: r.R, trapped: false });
          glints.push({ a: p, dir: refl, power: power * r.R });
          power *= 1 - r.R;
          d = nd;
          o = add(p, scale(d, 1e-4));
          inTank = out ? null : best.tk;
        }
        break;
      }
      case "fiber": {
        const f = best.f, entryDeg = vec.angle(d, best.axis), curve = best.curve;
        const g = fiberGuide(curve, entryDeg, Object.assign({}, FIBER, f.fiber || {}));
        const stop = g.guided ? curve.length - 1 : g.leakIndex;
        segments.push({ a: p, b: curve[0], medium: "fiber", power });
        for (let i = 1; i <= stop; i++) segments.push({ a: curve[i - 1], b: curve[i], medium: "fiber", power });
        events.push(Object.assign({ type: "fiber", id: f.id, point: p, entryDeg, curve, lit: stop }, g));
        if (g.guided && f.plugged && det) { end = { type: "detector", point: curve[curve.length - 1], angleDeg: 0, viaFiber: true }; break; }
        if (!g.guided) {
          // It escapes through the wall: a short burst of light, and that's the end of the beam.
          const dl = norm(sub(curve[stop], curve[Math.max(0, stop - 1)]));
          segments.push({ a: curve[stop], b: add(curve[stop], scale(dl, 0.3)), medium: "air", power: power * 0.5 });
          end = { type: "leak", point: curve[stop], id: f.id };
          break;
        }
        // Out of the far end (or out through the wall where it leaks), straight on.
        d = norm(sub(curve[stop], curve[Math.max(0, stop - 1)]));
        o = add(curve[stop], scale(d, 1e-3));
        if (!g.guided) power *= 0.5;
        break;
      }
    }
    if (!end && travelled >= maxLen - 1e-9) end = { type: "away", point: o };
  }
  if (!end) end = { type: "lost", point: o };
  return { segments, events, glints, end, reached: end.type === "detector" };
}

/* ---------- the four stages of Part 1 ---------- */

/** Stage 3: the light must go into the water at least this slanted (straight down, it hardly bends). */
export const REFRACT_MIN_DEG = 20;

export const MAZE_STAGES = Object.freeze([
  { id: "reflect", mirrorsMin: 1 },
  { id: "periscope", mirrorsMin: 2 },
  { id: "refract" },
  { id: "fiber" }
]);

/**
 * Is the stage solved? `res` is trace(world). `blockedDirect`: the beam
 * with no mirrors would hit furniture (periscope stage).
 * @returns {{done: boolean, why: string}} why: a key for the hint to show
 */
export function checkStage(id, world, res, blockedDirect) {
  const mirrorsUsed = new Set(res.events.filter((e) => e.type === "mirror").map((e) => e.id)).size;
  const into = res.events.filter((e) => e.type === "refract" && e.n1 < e.n2);
  const refracted = into.length > 0, slanted = into.some((e) => e.inDeg >= REFRACT_MIN_DEG);
  const fiber = res.events.find((e) => e.type === "fiber");
  if (id === "fiber" && mirrorsUsed) return { done: false, why: "noMirrors" };
  if (!res.reached) return { done: false, why: res.end.type };
  if (id === "reflect" && mirrorsUsed < 1) return { done: false, why: "direct" };
  if (id === "periscope" && (mirrorsUsed < 2 || !blockedDirect)) return { done: false, why: !blockedDirect ? "notBlocked" : "oneMirror" };
  if (id === "refract" && !refracted) return { done: false, why: "noWater" };
  if (id === "refract" && !slanted) return { done: false, why: "straightDown" };
  if (id === "fiber" && !(fiber && fiber.guided)) return { done: false, why: "noFiber" };
  return { done: true, why: "" };
}
