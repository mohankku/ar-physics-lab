/* Electromagnetic induction: a bar magnet moved along the axis of a coil.
 *
 * The magnet is a magnetic dipole (moment m, A·m²) on the coil's axis; the
 * coil has N turns spread evenly over its length ℓ, radius a. By reciprocity
 * the flux of a dipole through one loop is m times the loop's own field on
 * its axis per amp, μ0·a²/(2(a²+u²)^{3/2}), and summing the turns over the
 * length has a closed form:
 *
 *   N·Φ(z) = μ0·m·N/(2ℓ) · [ h(z+ℓ/2) − h(z−ℓ/2) ],   h(u) = u/√(a²+u²)
 *
 * where z is the magnet's distance from the coil's center. Faraday's law
 * gives the EMF, ε = −d(NΦ)/dt = −(d(NΦ)/dz)·v. Flux is positive along +x
 * (to the right); `pole` +1 means the magnet's N end points right.
 *
 * InductionRig moves the magnet (following the hand, or a steady pass),
 * samples ε like a data logger (1 kHz, optional sensor noise and offset
 * drift), and cuts the motion into passes: "in" from far away (|z| ≥ far)
 * to the center, and "out" from the center to far away. The area under one
 * pass's pulse is the change in flux linkage (−NΔΦ), whatever the speed. */

export const MU0 = 4e-7 * Math.PI;
export const SAMPLE_DT = 0.001;          // the data logger: 1 kHz
const CENTER = 0.002;                    // within 2 mm of the center counts as there

/** Default coil: 6 cm long, 2 cm radius. */
export const COIL = Object.freeze({ length: 0.06, radius: 0.02 });
/** Magnets: dipole moments in A·m² (a ceramic bar, a neodymium cylinder). */
export const MAGNETS = Object.freeze({
  ceramic: { name: "Ceramic bar magnet", m: 1.5 },
  neodymium: { name: "Neodymium magnet", m: 3.0 }
});

function h(u, a) { return u / Math.sqrt(a * a + u * u); }
function g(u, a) { return a * a / Math.pow(a * a + u * u, 1.5); }

/** Flux linkage N·Φ (Wb-turns) with the magnet's center at z (m). */
export function fluxLinkage(z, { m, pole = 1, N, length, radius }) {
  return MU0 * m * pole * N / (2 * length) * (h(z + length / 2, radius) - h(z - length / 2, radius));
}
/** d(NΦ)/dz (Wb-turns per m): the EMF per unit speed is minus this. */
export function fluxGradient(z, { m, pole = 1, N, length, radius }) {
  return MU0 * m * pole * N / (2 * length) * (g(z + length / 2, radius) - g(z - length / 2, radius));
}
/** EMF (V) at position z, moving at v (m/s). */
export function emfAt(z, v, coil) { return -fluxGradient(z, coil) * v; }

/** The change in flux linkage from `far` to the center, per unit moment
 * per turn: |area of an in-pass| = m·N·geometryFactor(coil, far). */
export function geometryFactor({ length, radius }, far) {
  const k = MU0 / (2 * length);
  return k * ((h(length / 2, radius) - h(-length / 2, radius)) - (h(far + length / 2, radius) - h(far - length / 2, radius)));
}
/** Magnet strength (A·m²) from a measured pulse area (V·s). */
export function momentFromArea(area, N, coil, far) { return Math.abs(area) / (N * geometryFactor(coil, far)); }

/* ---------- fits for the investigation ---------- */

/** Least squares y = k·x through the origin, with the slope's standard error. */
export function fitOrigin(pts) {
  const n = pts.length;
  if (n < 1) return null;
  let sxx = 0, sxy = 0, syy = 0;
  for (const [x, y] of pts) { sxx += x * x; sxy += x * y; syy += y * y; }
  if (!(sxx > 0)) return null;
  const k = sxy / sxx;
  let ss = 0;
  for (const [x, y] of pts) ss += (y - k * x) ** 2;
  const se = n > 1 ? Math.sqrt(ss / (n - 1) / sxx) : NaN;
  const r2 = syy > 0 ? 1 - ss / syy : 1;
  return { k, se, r2, n };
}
/** Mean, sample standard deviation and standard error of the mean. */
export function meanSE(values) {
  const n = values.length;
  if (!n) return null;
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const sd = n > 1 ? Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : NaN;
  return { mean, sd, se: sd / Math.sqrt(n), n };
}

/* ---------- the rig ---------- */

/* Small seeded random numbers, so tests and replays repeat. */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export class InductionRig {
  /**
   * @param {{N?: number, m?: number, pole?: number, length?: number, radius?: number,
   *   far?: number, limit?: number, noise?: boolean, seed?: number, follow?: number}} [o]
   *   far: where a pass starts and ends (m from the center); limit: the track's ends;
   *   follow: how quickly the magnet follows the hand (1/s).
   */
  constructor(o = {}) {
    this.N = o.N ?? 400;
    this.m = o.m ?? MAGNETS.neodymium.m;
    this.pole = o.pole ?? 1;
    this.length = o.length ?? COIL.length;
    this.radius = o.radius ?? COIL.radius;
    this.far = o.far ?? 0.15;
    this.limit = o.limit ?? 0.19;
    this.noise = o.noise ?? true;
    this.follow = o.follow ?? 40;
    this.noiseRms = 0.0015;            // V: sensor noise, each sample
    this.driftRms = 0.0006;            // V: how far the sensor's offset wanders
    this.wobbleRms = 0.012;            // a hand-held magnet tilts and drifts off the axis: flux ×(1 ± ~1%)
    this.wobble = 0;
    this._rand = rng(o.seed ?? 12345);
    this.trace = [];                   // [{t, z, emf}] every 4 ms, last few seconds
    this.traceSpan = 4;
    this.passes = [];
    this.reset(-0.17);
  }

  coil() { return { m: this.m, pole: this.pole, N: this.N, length: this.length, radius: this.radius }; }

  /** Magnet at rest at z (m). */
  reset(z = -0.17) {
    this.t = this.t || 0;
    this.z = z; this.v = 0;
    this.emf = 0;
    this.offset = 0;
    this.wobble = 0;
    this.auto = null;
    this._acc = 0;
    this._phase = Math.abs(z) >= this.far ? { kind: "outside", side: Math.sign(z) || -1 } : { kind: "lost" };
    this._last = this.t;
  }

  /** Flip the magnet end for end. */
  flip() { this.pole = -this.pole; }

  /** A steady pass: constant speed to the far zone on the other side. */
  steadyPass(speed) {
    const side = this.z <= 0 ? -1 : 1;
    if (Math.abs(this.z) < this.far + 0.005) this.z = side * (this.far + 0.01);
    this.v = 0;
    this.auto = { v: -side * Math.abs(speed), end: -side * (this.far + 0.01) };
    this._phase = { kind: "outside", side };
  }

  /**
   * Advance by dt seconds. target: where the hand wants the magnet (m), or
   * null when nobody holds it (it stops where it is). Returns the passes
   * finished during this step.
   */
  advance(dt, target) {
    const done = [];
    let left = dt;
    while (left > 1e-12) {
      const step = Math.min(SAMPLE_DT, left);
      left -= step;
      const z0 = this.z, flux0 = fluxLinkage(z0, this.coil()) * (1 + this.wobble);
      if (this.auto) {
        this.z += this.auto.v * step;
        this.v = this.auto.v;
        if ((this.auto.v > 0 && this.z >= this.auto.end) || (this.auto.v < 0 && this.z <= this.auto.end)) {
          this.z = this.auto.end; this.v = 0; this.auto = null;
        }
      } else if (target != null) {
        // Critically damped: smooth like a real hand, never overshooting much.
        const w = this.follow, x = Math.max(-this.limit, Math.min(this.limit, target));
        const acc = w * w * (x - this.z) - 2 * w * this.v;
        this.v += acc * step;
        this.z += this.v * step;
      } else {
        this.v *= Math.exp(-step * 25);       // let go: it slides to a stop
        this.z += this.v * step;
      }
      if (this.z > this.limit) { this.z = this.limit; this.v = 0; }
      if (this.z < -this.limit) { this.z = -this.limit; this.v = 0; }
      this.t += step;
      if (this.noise && !this.auto) {      // only by hand: a steady pass runs on a guide rail
        this.wobble += this.wobbleRms * Math.sqrt(2 * step / 1.5) * this._gauss();
        this.wobble *= Math.exp(-step / 1.5);
      } else this.wobble *= Math.exp(-step / 0.2);
      const flux1 = fluxLinkage(this.z, this.coil()) * (1 + this.wobble);
      let e = -(flux1 - flux0) / step;           // exact: the area is −Δ(NΦ)
      if (this.noise) {
        this.offset += this.driftRms * Math.sqrt(step) * this._gauss();   // wanders over ~2 s (sd driftRms)
        this.offset *= Math.exp(-step / 2);
        e += this.offset + this.noiseRms * this._gauss();
      }
      this.emf = e;
      const p = this._track(e, step, z0);
      if (p) done.push(p);
      if (this.t - this._last >= 0.004 - 1e-9) {
        this._last = this.t;
        this.trace.push({ t: this.t, z: this.z, emf: e });
        while (this.trace.length && this.trace[0].t < this.t - this.traceSpan) this.trace.shift();
      }
    }
    return done;
  }

  _gauss() {
    const u = Math.max(1e-12, this._rand()), v = this._rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* Cut the motion into passes. */
  _track(e, step, z0) {
    const P = this._phase, s = Math.abs(this.z), far = this.far;
    const begin = (kind, side) => {
      this._phase = { kind, side, t0: this.t, area: 0, peak: 0, vPeak: 0, zPeak: 0, samples: [] };
    };
    const add = () => {
      const q = this._phase;
      q.area += e * step;
      if (Math.abs(e) > Math.abs(q.peak)) { q.peak = e; q.vPeak = Math.abs(this.v); q.zPeak = this.z; }
      if (q.samples.length < 2000 && (q.samples.length === 0 || this.t - q.samples[q.samples.length - 1].t >= 0.002 - 1e-9)) q.samples.push({ t: this.t - q.t0, emf: e });
    };
    const finish = (dir) => {
      const q = this._phase;
      const facing = (q.side < 0) === (this.pole > 0) ? "N" : "S";
      const pass = { dir, side: q.side, facing, pole: this.pole, N: this.N, m: this.m, area: q.area, peak: q.peak, vPeak: q.vPeak,
        duration: this.t - q.t0, speed: (far) / Math.max(1e-6, this.t - q.t0), samples: q.samples, t: this.t };
      this.passes.push(pass);
      return pass;
    };
    if (P.kind === "outside") {
      if (s < far) { begin("in", P.side); add(); }
      else P.side = Math.sign(this.z) || P.side;
      return null;
    }
    if (P.kind === "in") {
      if (s >= far) { this._phase = { kind: "outside", side: Math.sign(this.z) }; return null; }   // went back out
      add();
      if (s < CENTER || Math.sign(this.z) === -P.side) {
        const pass = finish("in");
        begin("out", Math.sign(this.z) || -P.side);
        return pass;
      }
      return null;
    }
    if (P.kind === "out") {
      if (s < CENTER || (Math.sign(this.z) !== Math.sign(z0) && Math.sign(z0) !== 0)) {   // back at the center: start again
        begin("out", Math.sign(this.z) || P.side);
      }
      add();
      if (s >= far) {
        this._phase.side = Math.sign(this.z);
        const pass = finish("out");
        this._phase = { kind: "outside", side: Math.sign(this.z) };
        return pass;
      }
      return null;
    }
    // "lost": started inside; wait until it's far away.
    if (s >= far) this._phase = { kind: "outside", side: Math.sign(this.z) };
    return null;
  }
}
