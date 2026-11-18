/**
 * Overhead crane load sway: a load hanging on a rope from a trolley that
 * runs along a rail. Moving the trolley makes the load swing; how you move
 * it decides how much sway is left when you stop.
 *
 * Model: a point load on a rope of fixed length L (rope and hook mass
 * neglected), hanging from a trolley with acceleration a(t):
 *
 *   L·θ'' = −g·sinθ − a·cosθ − 2ζω·L·θ'      (θ from vertical, ω = √(g/L))
 *   rope tension T = m·(g·cosθ − a·sinθ + L·θ'²)
 *
 * Integrated with RK4 in small fixed steps. Moves: a time-optimal
 * trapezoid at the drive's speed and acceleration limits, and the same move
 * through a zero-vibration (ZV) input shaper (Smith's posicast, 1957;
 * Singer & Seering, 1990): two copies of the command, the second delayed
 * half a sway period, sized so their sways cancel.
 *
 * Units: SI (m, s, kg, N); angles in radians.
 * @module crane
 */

export const STEP = 1 / 500;               // integration step (s)

/** Sway period of a load on a rope of length L (s): Huygens, T = 2π√(L/g). */
export function swayPeriod(L, g) { return 2 * Math.PI * Math.sqrt(L / g); }

/**
 * Zero-vibration shaper for a sway with natural frequency √(g/L) and
 * damping ratio ζ: two impulses {amplitudes A, times t} that sum to 1.
 */
export function zvShaper(L, g, zeta = 0) {
  const z = Math.min(Math.max(zeta, 0), 0.99);
  const wd = Math.sqrt(g / L) * Math.sqrt(1 - z * z);
  const K = Math.exp(-z * Math.PI / Math.sqrt(1 - z * z));
  return { A: [1 / (1 + K), K / (1 + K)], t: [0, Math.PI / wd] };
}

/**
 * The fastest move of `dist` meters (sign = direction) within the drive's
 * limits: accelerate at amax, coast at vmax, brake at amax (a triangle when
 * there's no room to reach vmax). Returns {v(t), duration, peak}.
 */
export function trapezoidMove(dist, vmax, amax) {
  const D = Math.abs(dist), s = Math.sign(dist) || 1;
  let ta = vmax / amax, peak = vmax, tc;
  if (amax * ta * ta > D) { ta = Math.sqrt(D / amax); peak = amax * ta; tc = 0; }
  else tc = (D - amax * ta * ta) / vmax;
  const duration = 2 * ta + tc;
  const v = (t) => {
    if (t <= 0 || t >= duration) return 0;
    if (t < ta) return s * amax * t;
    if (t < ta + tc) return s * peak;
    return s * amax * (duration - t);
  };
  return { v, duration, peak, accelTime: ta };
}

/** A move through a shaper: v(t) = Σ Aᵢ·v(t − tᵢ). Same distance, same limits. */
export function shapeMove(move, shaper) {
  const v = (t) => shaper.A.reduce((sum, A, i) => sum + A * move.v(t - shaper.t[i]), 0);
  return { v, duration: move.duration + shaper.t[shaper.t.length - 1], peak: move.peak, accelTime: move.accelTime };
}

/**
 * The trolley and its load.
 *   new Crane({L, g, zeta, mass, vmax, amax, x})
 */
export class Crane {
  constructor(opts = {}) {
    this.L = opts.L ?? 5;
    this.g = opts.g ?? 9.80665;
    this.zeta = opts.zeta ?? 0;
    this.mass = opts.mass ?? 1000;
    this.vmax = opts.vmax ?? 0.5;
    this.amax = opts.amax ?? 0.3;
    this.reset(opts.x ?? 0);
  }
  /** Trolley at x, at rest, load hanging still. */
  reset(x = 0) {
    this.t = 0; this.x = x; this.v = 0; this.a = 0;
    this.th = 0; this.om = 0;
  }
  get omega() { return Math.sqrt(this.g / this.L); }

  /* θ'' for angle th, rate om, trolley acceleration a. */
  _acc(th, om, a) {
    return -(this.g * Math.sin(th) + a * Math.cos(th)) / this.L - 2 * this.zeta * this.omega * om;
  }
  /** Advance dt seconds with the trolley accelerating at a (m/s²). */
  step(dt, a) {
    const th = this.th, om = this.om;
    const k1t = om, k1o = this._acc(th, om, a);
    const k2t = om + k1o * dt / 2, k2o = this._acc(th + k1t * dt / 2, om + k1o * dt / 2, a);
    const k3t = om + k2o * dt / 2, k3o = this._acc(th + k2t * dt / 2, om + k2o * dt / 2, a);
    const k4t = om + k3o * dt, k4o = this._acc(th + k3t * dt, om + k3o * dt, a);
    this.th = th + dt * (k1t + 2 * k2t + 2 * k3t + k4t) / 6;
    this.om = om + dt * (k1o + 2 * k2o + 2 * k3o + k4o) / 6;
    this.x += this.v * dt + a * dt * dt / 2;
    this.v += a * dt;
    this.a = a;
    this.t += dt;
  }
  /**
   * Drive toward `target` (m), or stop when it's null, within the speed and
   * acceleration limits: the operator's pendant, through a drive that ramps.
   * Approaches the target as fast as it can brake, so it doesn't overshoot.
   */
  driveStep(dt, target) {
    let want = 0;
    if (target != null) {
      const e = target - this.x;
      want = Math.abs(e) < 0.002 ? 0 : Math.sign(e) * Math.min(this.vmax, Math.sqrt(2 * this.amax * Math.max(0, Math.abs(e) - 0.001)));
    }
    let a = (want - this.v) / dt;
    a = Math.max(-this.amax, Math.min(this.amax, a));
    // Never overshoot zero speed within a step.
    if (want === 0 && Math.abs(this.v) <= this.amax * dt) a = -this.v / dt;
    this.step(dt, a);
  }
  /** Follow a prescribed speed profile v(t) (t from the move's start, s). */
  followStep(dt, move, t0) {
    const a = (move.v(this.t + dt - t0) - this.v) / dt;
    this.step(dt, a);
  }
  /** Run `seconds` of time with a step function, in STEP-sized pieces. */
  advance(seconds, stepFn) {
    let left = seconds;
    while (left > 1e-9) { const dt = Math.min(STEP, left); stepFn(dt); left -= dt; }
  }

  /** Where the load is (m): across from the rail's start, and below the rail. */
  loadX() { return this.x + this.L * Math.sin(this.th); }
  loadY() { return this.L * Math.cos(this.th); }
  /** Horizontal sway of the load around the trolley (m), signed. */
  sway() { return this.L * Math.sin(this.th); }
  /**
   * Sway amplitude (m): how far the load would swing out if the trolley
   * stood still now, from the swing's energy (θ and θ' together).
   */
  swayAmplitude() {
    const w = this.omega, z = Math.min(this.zeta, 0.99), wd = w * Math.sqrt(1 - z * z);
    const th = this.th, om = this.om + z * w * th;          // damped free swing: θ = A·e^(−ζωt)·cos(ωd·t + φ)
    const A = Math.sqrt(th * th + (om / wd) * (om / wd));
    return this.L * Math.sin(Math.min(A, Math.PI / 2));
  }
  /** Rope tension (N). */
  tension() {
    return this.mass * (this.g * Math.cos(this.th) - this.a * Math.sin(this.th) + this.L * this.om * this.om);
  }
  /** Seconds for a free sway of amplitude A (m) to shrink below tol (m). */
  decayTime(A, tol) {
    if (A <= tol) return 0;
    const rate = this.zeta * this.omega;
    return rate > 0 ? Math.log(A / tol) / rate : Infinity;
  }
}

/**
 * Simulate a whole prescribed move (from rest at the trolley's position)
 * and measure it. `move` is from trapezoidMove/shapeMove.
 * opts: {swayTol (m), sampleEvery (s), tail (s of samples after the stop)}
 * Returns {samples: [{t, x, v, sway, amp}], metrics, crane (state at the end of the samples)}
 *   metrics: {moveTime, residual (m, sway amplitude when the trolley stops),
 *             peakAngle (rad), peakTension (N), dynamicFactor (peak T / m·g),
 *             settleTime (s from the start until sway < tol; Infinity if never)}
 */
export function simulateMove(crane, move, opts = {}) {
  const tol = opts.swayTol ?? 0.05, every = opts.sampleEvery ?? 1 / 60, tail = opts.tail ?? 3;
  const t0 = crane.t;
  const samples = [];
  let peakAngle = 0, peakTension = crane.tension(), nextSample = 0;
  const record = () => {
    samples.push({ t: crane.t - t0, x: crane.x, v: crane.v, sway: crane.sway(), amp: crane.swayAmplitude() });
  };
  record();
  const end = move.duration;
  while (crane.t - t0 < end + tail - 1e-9) {
    const dt = Math.min(STEP, end + tail - (crane.t - t0));
    if (crane.t - t0 < end) crane.followStep(dt, move, t0);
    else crane.step(dt, 0);
    if (crane.t - t0 >= end - 1e-9 && Math.abs(crane.v) < 1e-9) crane.v = 0;
    peakAngle = Math.max(peakAngle, Math.abs(crane.th));
    peakTension = Math.max(peakTension, crane.tension());
    if (crane.t - t0 >= nextSample + every - 1e-9) { nextSample += every; record(); }
  }
  // The residual: the sway amplitude just after the trolley stopped, read from
  // the samples (the amplitude is constant then, apart from slow damping).
  const atStop = samples.find((s) => s.t >= end) || samples[samples.length - 1];
  const residual = atStop.amp;
  let settle;
  if (residual <= tol) {
    // Settled when the sway amplitude last dropped under tol, during or after the move.
    let i = samples.length - 1;
    while (i > 0 && samples[i - 1].amp <= tol) i--;
    settle = Math.max(samples[i].t, end);
  } else {
    settle = end + crane.decayTime(residual, tol);
  }
  return {
    samples,
    crane,
    metrics: {
      moveTime: end, residual, peakAngle, peakTension,
      dynamicFactor: peakTension / (crane.mass * crane.g), settleTime: settle
    }
  };
}
