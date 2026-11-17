/**
 * Drop and impact testing for packaged products: the fall (with air drag,
 * core/models simulateFall), then the shock when the product meets its
 * cushion, the cushion modeled as a spring and damper that can only push
 * (it lets go when the product rebounds) and stiffens sharply when it is
 * crushed through (bottoming out). Plus fitting that model to a measured
 * shock pulse, and sweeps for what-if studies. Pure: no DOM. SI units;
 * accelerations reported in G (multiples of standard gravity).
 * @module core/impact
 */
import { simulateFall } from "./models.js";

export const G0 = 9.80665;                 // standard gravity, for "G"
const BOTTOM_START = 0.9;                  // crushed past 90% of its thickness…
const BOTTOM_STIFFEN = 40;                 // …it gets this many times stiffer

/**
 * Cushion starting points for a ~5 kg product on a typical bearing area.
 * k: effective stiffness (N/m), zeta: damping ratio, t: thickness (m).
 * Real cushions vary a lot: fit your own drop data for real numbers.
 */
export const CUSHIONS = Object.freeze({
  "soft PE foam, 50 mm":   Object.freeze({ k: 40e3,  zeta: 0.20, t: 0.050 }),
  "EPS foam, 50 mm":       Object.freeze({ k: 90e3,  zeta: 0.15, t: 0.050 }),
  "corrugated pads, 15 mm": Object.freeze({ k: 400e3, zeta: 0.25, t: 0.015 }),
  "no cushion (concrete)": Object.freeze({ k: 2e7,   zeta: 0.05, t: 0.002 })
});

/**
 * ISTA 1A free-fall drop height by packaged weight (m), as commonly
 * tabulated; check the edition of the standard you test to.
 */
export function istaDropHeight(kg) {
  if (!(kg > 0)) return NaN;
  if (kg < 21) return 0.76;
  if (kg < 41) return 0.61;
  if (kg < 68) return 0.46;
  return NaN;
}

/**
 * @typedef {Object} ImpactParams
 * @property {number} m      product mass, kg
 * @property {number} v0     speed at contact, m/s (downward)
 * @property {number} k      cushion stiffness, N/m
 * @property {number} zeta   damping ratio (0 = bouncy spring, 1 = critically damped)
 * @property {number} t      cushion thickness, m
 * @property {number} [g=G0] gravity during the impact, m/s²
 *
 * @typedef {Object} ImpactResult
 * @property {number[]} time   s from first contact
 * @property {number[]} accelG deceleration from the cushion, G (what a
 *   product-mounted accelerometer reads, less 1 G of gravity)
 * @property {number[]} x      cushion compression, m
 * @property {number} peakG
 * @property {number} duration      contact time, s
 * @property {number} maxCompression m
 * @property {boolean} bottomedOut  crushed past 90% of its thickness
 * @property {number} reboundSpeed  m/s upward when it leaves (0 if it stays)
 * @property {number} e             restitution, reboundSpeed / v0
 * @property {number} deltaV        velocity change, v0 + reboundSpeed (m/s)
 */

/**
 * The shock: a mass landing at v0 on a spring-damper cushion. Force
 * k·x + c·ẋ (c = 2ζ√(km)), never pulling (the product just lifts off),
 * and BOTTOM_STIFFEN× stiffer past 90% of the thickness. RK4, ~2000 steps
 * per natural period.
 * @param {ImpactParams} p
 * @returns {ImpactResult}
 */
export function simulateImpact(p) {
  const m = p.m, k = p.k, g = p.g ?? G0, v0 = p.v0, t = p.t;
  for (const [name, v] of [["m", m], ["k", k], ["t", t]]) {
    if (!(v > 0) || !isFinite(v)) throw new RangeError("simulateImpact: " + name + " must be a positive number");
  }
  if (!(v0 >= 0) || !(p.zeta >= 0)) throw new RangeError("simulateImpact: v0 and zeta must be ≥ 0");
  const c = 2 * p.zeta * Math.sqrt(k * m), xb = BOTTOM_START * t;
  const spring = (x) => x <= xb ? k * x : k * xb + BOTTOM_STIFFEN * k * (x - xb);
  const force = (x, v) => x <= 0 ? 0 : Math.max(0, spring(x) + c * v);   // cushion on the product, upward
  const acc = (x, v) => g - force(x, v) / m;                              // downward
  const w = Math.sqrt(BOTTOM_STIFFEN * k / m), dt = Math.min(2 * Math.PI / w / 2000, 1e-4);
  const out = { time: [0], accelG: [0], x: [0] };
  let x = 0, v = v0, time = 0, peak = 0, xMax = 0, end = NaN, rebound = 0;
  for (let i = 1; i < 2e6; i++) {
    const k1x = v, k1v = acc(x, v);
    const k2x = v + dt / 2 * k1v, k2v = acc(x + dt / 2 * k1x, v + dt / 2 * k1v);
    const k3x = v + dt / 2 * k2v, k3v = acc(x + dt / 2 * k2x, v + dt / 2 * k2v);
    const k4x = v + dt * k3v, k4v = acc(x + dt * k3x, v + dt * k3v);
    const x2 = x + dt / 6 * (k1x + 2 * k2x + 2 * k3x + k4x);
    const v2 = v + dt / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
    time += dt;
    const F = force(Math.max(0, x2), v2), aG = F / m / G0;
    peak = Math.max(peak, aG);
    xMax = Math.max(xMax, x2);
    // Contact ends when the cushion stops pushing while moving back up.
    if (i > 2 && v2 < 0 && (x2 <= 0 || F <= 0)) {
      end = time; rebound = Math.max(0, -v2);
      out.time.push(time); out.accelG.push(0); out.x.push(Math.max(0, x2));
      break;
    }
    // Damped to rest on the cushion (no rebound).
    if (i > 2 && Math.abs(v2) < 1e-4 && Math.abs(acc(x2, v2)) < 1e-3) {
      end = time; rebound = 0;
      out.time.push(time); out.accelG.push(aG); out.x.push(x2);
      break;
    }
    x = x2; v = v2;
    if (i % 4 === 0) { out.time.push(time); out.accelG.push(aG); out.x.push(Math.max(0, x)); }
  }
  return {
    ...out, peakG: peak, duration: end, maxCompression: xMax, bottomedOut: xMax > xb,
    reboundSpeed: rebound, e: v0 > 0 ? rebound / v0 : 0, deltaV: v0 + rebound
  };
}

/**
 * A whole drop test: the fall (with air drag) and the shock.
 * @param {{m: number, h: number, g?: number, cd?: number, areaM2?: number,
 *   k: number, zeta: number, t: number, fragilityG?: number}} p
 */
export function dropTest(p) {
  const g = p.g ?? G0;
  const fall = simulateFall({ h: p.h, m: p.m, g, cd: p.cd || 0, areaM2: p.areaM2 || 0 });
  const shock = simulateImpact({ m: p.m, v0: fall.impactSpeed, k: p.k, zeta: p.zeta, t: p.t, g });
  const pass = p.fragilityG > 0 ? shock.peakG <= p.fragilityG : null;
  return {
    fall, shock, pass,
    margin: p.fragilityG > 0 ? 1 - shock.peakG / p.fragilityG : NaN,
    reboundHeight: shock.reboundSpeed * shock.reboundSpeed / (2 * g),
    // Undamped spring check: peak = v·√(k/m), half-sine duration π·√(m/k).
    springPeakG: fall.impactSpeed * Math.sqrt(p.k / p.m) / G0,
    springDuration: Math.PI * Math.sqrt(p.m / p.k)
  };
}

/**
 * Peak G (and more) as one input varies, everything else fixed.
 * @param {Object} base   dropTest params
 * @param {string} key    which param to vary ("h", "m", "k", "zeta", "t")
 * @param {number[]} values
 * @returns {{value: number, peakG: number, pass: boolean|null, deltaV: number, maxCompression: number, bottomedOut: boolean}[]}
 */
export function sweep(base, key, values) {
  return values.map((value) => {
    const r = dropTest({ ...base, [key]: value });
    return { value, peakG: r.shock.peakG, pass: r.pass, deltaV: r.shock.deltaV,
      maxCompression: r.shock.maxCompression, bottomedOut: r.shock.bottomedOut, duration: r.shock.duration };
  });
}

/**
 * The largest value of `key` (between lo and hi) that keeps the peak at or
 * under fragilityG, by bisection; peak G must grow with the value (true for
 * drop height and stiffness). NaN if even lo fails; hi if hi passes.
 */
export function maxSafe(base, key, lo, hi, fragilityG) {
  const peak = (v) => dropTest({ ...base, [key]: v }).shock.peakG;
  if (peak(lo) > fragilityG) return NaN;
  if (peak(hi) <= fragilityG) return hi;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (peak(mid) <= fragilityG) lo = mid; else hi = mid;
  }
  return lo;
}

/**
 * Read a shock trace from CSV text: two numeric columns, time and
 * acceleration, an optional header row, commas / semicolons / tabs.
 * Time in s, or ms (when the header says ms, or with no header when the
 * times span more than 5); acceleration in G, or m/s² when the header says
 * so. A pulse recorded as negative is flipped.
 * @returns {{time: number[], accelG: number[], note: string}}
 */
export function parseShockCsv(text) {
  const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new Error("The file is empty.");
  const split = (l) => l.split(/[,;\t]/).map((c) => c.trim());
  let header = null;
  if (split(lines[0]).some((c) => c && isNaN(parseFloat(c)))) header = split(lines.shift()).join(" ").toLowerCase();
  const rows = lines.map(split).map((c) => [parseFloat(c[0]), parseFloat(c[1])]).filter((r) => isFinite(r[0]) && isFinite(r[1]));
  if (rows.length < 10) throw new Error("Need at least 10 rows of two numbers: time and acceleration.");
  rows.sort((a, b) => a[0] - b[0]);
  let time = rows.map((r) => r[0]), acc = rows.map((r) => r[1]);
  const notes = [];
  const span = time[time.length - 1] - time[0];
  if ((header && /(^|[^a-z])ms\b|msec|millis/.test(header)) || (!header && span > 5)) {
    time = time.map((t) => t / 1000); notes.push("time in ms");
  } else notes.push("time in s");
  if (header && /m\/s|m s-2|mps/.test(header)) { acc = acc.map((a) => a / G0); notes.push("acceleration in m/s²"); }
  else notes.push("acceleration in G");
  const lo = Math.min(...acc), hi = Math.max(...acc);
  if (-lo > hi) { acc = acc.map((a) => -a); notes.push("sign flipped"); }
  return { time, accelG: acc, note: notes.join(", ") };
}

/**
 * The pulse part of a trace: from where it first rises past 5% of its
 * peak to where it falls back below, with time restarted at 0.
 */
export function extractPulse(trace) {
  const a = trace.accelG, t = trace.time, peak = Math.max(...a), thr = 0.05 * peak;
  let i0 = a.findIndex((v) => v > thr);
  let i1 = a.length - 1;
  for (let i = a.indexOf(peak); i < a.length; i++) if (a[i] < thr) { i1 = i; break; }
  i0 = Math.max(0, i0 - 1);
  return { time: t.slice(i0, i1 + 1).map((x) => x - t[i0]), accelG: a.slice(i0, i1 + 1) };
}

/* Simplex search (Nelder–Mead) for a minimum of f over n numbers. */
function nelderMead(f, x0, steps, iters) {
  const n = x0.length;
  let pts = [x0.slice()];
  for (let i = 0; i < n; i++) { const p = x0.slice(); p[i] += steps[i]; pts.push(p); }
  let vals = pts.map(f);
  for (let it = 0; it < iters; it++) {
    const order = vals.map((v, i) => i).sort((a, b) => vals[a] - vals[b]);
    pts = order.map((i) => pts[i]); vals = order.map((i) => vals[i]);
    const c = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += pts[i][j] / n;
    const at = (s) => c.map((cj, j) => cj + s * (pts[n][j] - cj));
    const r = at(-1), fr = f(r);
    if (fr < vals[0]) {
      const e = at(-2), fe = f(e);
      if (fe < fr) { pts[n] = e; vals[n] = fe; } else { pts[n] = r; vals[n] = fr; }
    } else if (fr < vals[n - 1]) { pts[n] = r; vals[n] = fr; }
    else {
      const k = at(0.5), fk = f(k);
      if (fk < vals[n]) { pts[n] = k; vals[n] = fk; }
      else for (let i = 1; i <= n; i++) { pts[i] = pts[i].map((v, j) => pts[0][j] + 0.5 * (v - pts[0][j])); vals[i] = f(pts[i]); }
    }
  }
  const best = vals.indexOf(Math.min(...vals));
  return { x: pts[best], f: vals[best] };
}

/**
 * Fit the cushion model to a measured shock pulse: the stiffness k, the
 * damping ratio ζ, the contact speed v0 and a small time shift, for a
 * product of known mass. Starts from the half-sine estimate (duration →
 * k, peak → v0) and refines by least squares.
 * @param {{time: number[], accelG: number[]}} pulse  from extractPulse
 * @param {{m: number, t: number}} p  mass (kg) and cushion thickness (m)
 * @returns {{k: number, zeta: number, v0: number, dropHeight: number, rmsG: number, r2: number,
 *   model: ImpactResult}}
 */
export function fitImpact(pulse, p) {
  const T = pulse.time, A = pulse.accelG;
  if (!(T.length >= 5) || !T.every(isFinite) || !A.every(isFinite)) throw new Error("The pulse needs at least 5 numeric points.");
  const peak = Math.max(...A);
  const dur = T[T.length - 1] - T[0];
  const w0 = Math.PI / Math.max(1e-4, dur), k0 = p.m * w0 * w0, v00 = peak * G0 / w0;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const model = (x) => {
    // Searched as logs (and a logit for ζ), kept within physical bounds.
    const k = Math.exp(clamp(x[0], Math.log(100), Math.log(1e9)));
    const zeta = 1 / (1 + Math.exp(-clamp(x[1], -12, 12)));
    const v0 = Math.exp(clamp(x[2], Math.log(0.05), Math.log(30)));
    const shift = clamp(x[3], -50, 50) / 1000;
    return { k, zeta, v0, shift, r: simulateImpact({ m: p.m, v0, k, zeta, t: p.t }) };
  };
  const at = (r, t) => {               // the model's G at time t (0 outside contact)
    if (t <= 0 || t >= r.duration) return 0;
    let lo = 0, hi = r.time.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (r.time[mid] <= t) lo = mid; else hi = mid; }
    const f = (t - r.time[lo]) / Math.max(1e-12, r.time[hi] - r.time[lo]);
    return r.accelG[lo] + f * (r.accelG[hi] - r.accelG[lo]);
  };
  const sse = (x) => {
    if (!x.every(isFinite)) return Infinity;
    const m = model(x);
    let s = 0;
    for (let i = 0; i < T.length; i++) { const d = A[i] - at(m.r, T[i] - m.shift); s += d * d; }
    return s;
  };
  const x0 = [Math.log(k0), Math.log(0.1 / 0.9), Math.log(v00), 0];
  let best = nelderMead(sse, x0, [0.3, 1, 0.2, dur * 50], 250);
  best = nelderMead(sse, best.x, [0.05, 0.3, 0.05, dur * 10], 200);
  const m = model(best.x);
  const mean = A.reduce((s, v) => s + v, 0) / A.length;
  const sst = A.reduce((s, v) => s + (v - mean) * (v - mean), 0);
  return { k: m.k, zeta: m.zeta, v0: m.v0, shift: m.shift, dropHeight: m.v0 * m.v0 / (2 * G0),
    rmsG: Math.sqrt(best.f / A.length), r2: 1 - best.f / sst, model: m.r };
}
