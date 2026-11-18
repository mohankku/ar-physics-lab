import { test, assert, near } from "./harness.js";
import { Crane, swayPeriod, zvShaper, trapezoidMove, shapeMove, simulateMove } from "../core/crane.js";

const G = 9.80665;
const crane = (o) => new Crane({ L: 6, g: G, zeta: 0, mass: 2000, vmax: 0.6, amax: 0.3, ...o });

test("crane: the sway period is Huygens' 2π√(L/g), whatever the load", () => {
  near(swayPeriod(6, G), 4.914, 0.001, "6 m rope: about 4.9 s");
  for (const mass of [10, 2000, 50000]) {
    const c = crane({ mass });
    c.th = 0.02;                                // a small swing, trolley still
    let crossings = 0, first = null, last = null, prev = c.th;
    c.advance(30, (dt) => {
      c.step(dt, 0);
      if (prev > 0 && c.th <= 0) { crossings++; if (first == null) first = c.t; last = c.t; }
      prev = c.th;
    });
    near((last - first) / (crossings - 1), swayPeriod(6, G), 0.002, "measured period, " + mass + " kg");
  }
});

test("crane: hanging still, the rope holds m·g; accelerating, it leans back by atan(a/g)", () => {
  const c = crane({ zeta: 0.3 });
  near(c.tension(), 2000 * G, 1e-6, "tension at rest");
  // Steady acceleration: with damping, the load settles at the lean angle.
  c.advance(30, (dt) => c.step(dt, 0.3));
  near(c.th, -Math.atan(0.3 / G), 1e-4, "leans back (against the motion)");
  near(c.tension(), 2000 * Math.hypot(G, 0.3), 1, "tension: m·√(g² + a²)");
});

test("crane: a trapezoid move stays within the drive's limits and travels the distance", () => {
  const m = trapezoidMove(10, 0.6, 0.3);
  near(m.accelTime, 2, 1e-9, "0.6 m/s at 0.3 m/s²: 2 s ramps");
  near(m.duration, 2 * 2 + (10 - 1.2) / 0.6, 1e-9, "duration");
  let x = 0;
  for (let t = 0; t < m.duration; t += 0.001) x += m.v(t + 0.0005) * 0.001;
  near(x, 10, 0.002, "distance");
  const tri = trapezoidMove(-0.6, 0.6, 0.3);
  near(tri.peak, Math.sqrt(0.6 * 0.3), 1e-9, "short move: a triangle that never reaches top speed");
  assert(tri.v(tri.duration / 2) < 0, "negative distance moves backward");
});

test("crane: the fastest move leaves the sway the theory predicts", () => {
  // Accel ramp of length ta leaves an amplitude (a/g)·L·|2·sin(ω·ta/2)|; the
  // braking ramp adds its own, shifted by the time between them.
  const c = crane();
  const move = trapezoidMove(10, 0.6, 0.3);
  const r = simulateMove(c, move, { swayTol: 0.05 });
  const w = Math.sqrt(G / 6), ta = move.accelTime, tb = move.duration - ta;     // braking starts at tb
  // Small-angle superposition: θ(t) responses to the four steps in acceleration.
  const steps = [[0, 1], [ta, -1], [tb, -1], [move.duration, 1]];
  const re = steps.reduce((s, [t, k]) => s + k * Math.cos(w * t), 0), im = steps.reduce((s, [t, k]) => s + k * Math.sin(w * t), 0);
  const expected = 6 * (0.3 / G) * Math.hypot(re, im);
  near(r.metrics.residual / expected, 1, 0.01, "residual sway, within 1% of the small-angle theory");
  assert(r.metrics.residual > 0.1, "a lot of sway: " + r.metrics.residual.toFixed(3) + " m");
  assert(r.metrics.settleTime === Infinity, "no damping: it never settles by itself");
  near(c.x, 10, 0.001, "the trolley ends at the drop point");
});

test("crane: the ZV-shaped move cancels the sway, for a slightly longer move", () => {
  for (const zeta of [0, 0.02, 0.1]) {
    const c = crane({ zeta });
    const plain = trapezoidMove(10, 0.6, 0.3);
    const shaper = zvShaper(6, G, zeta);
    near(shaper.A[0] + shaper.A[1], 1, 1e-12, "the shaper keeps the distance");
    const move = shapeMove(plain, shaper);
    const r = simulateMove(c, move, { swayTol: 0.05 });
    assert(r.metrics.residual < 0.005, "ζ " + zeta + ": residual " + r.metrics.residual.toFixed(4) + " m");
    near(move.duration - plain.duration, shaper.t[1], 1e-12, "longer by half a period");
    near(c.x, 10, 0.001, "same distance");
    assert(r.metrics.settleTime <= move.duration + 1e-9, "settled when the trolley stops");
    let vmax = 0;
    for (let t = 0; t < move.duration; t += 0.01) vmax = Math.max(vmax, Math.abs(move.v(t)));
    assert(vmax <= 0.6 + 1e-12, "within the speed limit");
  }
});

test("crane: accelerating for exactly one sway period leaves no sway", () => {
  const T = swayPeriod(6, G);
  const c = crane({ amax: 0.6 / T });
  const r = simulateMove(c, trapezoidMove(10, 0.6, 0.6 / T), { swayTol: 0.05 });
  assert(r.metrics.residual < 0.003, "residual " + r.metrics.residual.toFixed(4));
});

test("crane: damping shrinks the sway at the rate ζω, and decayTime predicts it", () => {
  const c = crane({ zeta: 0.02 });
  c.th = 0.05;
  const A0 = c.swayAmplitude();
  near(A0, 6 * Math.sin(0.05), 1e-3, "amplitude from the angle");
  c.advance(20, (dt) => c.step(dt, 0));
  near(c.swayAmplitude() / A0, Math.exp(-0.02 * c.omega * 20), 0.003, "decays e^(−ζωt)");
  near(c.decayTime(0.3, 0.05), Math.log(6) / (0.02 * c.omega), 1e-9, "time to settle");
  assert(crane().decayTime(0.3, 0.05) === Infinity, "no damping: forever");
});

test("crane: the drive reaches a target without overshooting, within its limits", () => {
  const c = crane();
  let vmax = 0, amax = 0, xmax = 0;
  c.advance(40, (dt) => {
    c.driveStep(dt, 8);
    vmax = Math.max(vmax, Math.abs(c.v)); amax = Math.max(amax, Math.abs(c.a)); xmax = Math.max(xmax, c.x);
  });
  near(c.x, 8, 0.003, "at the target");
  assert(xmax < 8.003, "no overshoot: " + xmax);
  assert(vmax <= 0.6 + 1e-9 && amax <= 0.3 + 1e-9, "limits: " + vmax + " m/s, " + amax + " m/s²");
  // Let go mid-move: it brakes at the limit and stops.
  const d = crane();
  d.advance(5, (dt) => d.driveStep(dt, 8));
  const v = d.v;
  d.advance(v / 0.3 + 0.1, (dt) => d.driveStep(dt, null));
  near(d.v, 0, 1e-9, "stopped");
});
