import { test, assert, near, rng, gaussian } from "./harness.js";
import { G0, simulateImpact, dropTest, sweep, maxSafe, parseShockCsv, extractPulse, fitImpact, istaDropHeight } from "../core/impact.js";

test("simulateImpact: an undamped cushion matches the exact spring solution (with gravity)", () => {
  const m = 5, k = 60e3, v = 3.86, g = G0, w = Math.sqrt(k / m);
  const r = simulateImpact({ m, v0: v, k, zeta: 0, t: 1, g });   // thick: never bottoms out
  const A = Math.hypot(m * g / k, v / w);                         // swing about the resting point
  near(r.peakG, k * (m * g / k + A) / m / G0, 1e-3, "peak G");
  near(r.maxCompression, m * g / k + A, 1e-6, "deepest crush");
  near(r.duration, (Math.PI + 2 * Math.asin(m * g / (k * A))) / w, 1e-5, "contact time");
  near(r.e, 1, 1e-3, "no damping: bounces back at full speed");
  near(r.peakG, 1 + v * Math.sqrt(k / m) / G0, 0.02, "≈ 1 G + v·√(k/m)/g");
  assert(!r.bottomedOut, "didn't bottom out");
});

test("simulateImpact: damping softens the bounce; a thin cushion bottoms out", () => {
  const base = { m: 5, v0: 3.86, k: 60e3, t: 0.2 };
  let lastE = 2;
  for (const zeta of [0, 0.1, 0.3, 0.6]) {
    const r = simulateImpact({ ...base, zeta });
    assert(r.e < lastE + 1e-9, "more damping, less rebound (ζ " + zeta + ": e " + r.e.toFixed(3) + ")");
    near(r.deltaV, base.v0 * (1 + r.e), 1e-9, "Δv = v_in + v_out");
    lastE = r.e;
  }
  const thick = simulateImpact({ ...base, zeta: 0.15 }), thin = simulateImpact({ ...base, zeta: 0.15, t: 0.03 });
  assert(!thick.bottomedOut && thin.bottomedOut, "30 mm is too thin here");
  assert(thin.peakG > 2 * thick.peakG, "bottoming out spikes the shock: " + thin.peakG.toFixed(0) + " vs " + thick.peakG.toFixed(0) + " G");
});

test("dropTest: fall then shock; pass/fail; the safe height; ISTA heights", () => {
  const p = { m: 5, h: 0.76, k: 60e3, zeta: 0.15, t: 0.05, fragilityG: 60 };
  const r = dropTest(p);
  near(r.fall.impactSpeed, Math.sqrt(2 * G0 * 0.76), 1e-6, "no air: v = √(2gh)");
  assert(r.pass === (r.shock.peakG <= 60), "verdict");
  const hSafe = maxSafe(p, "h", 0.05, 3, 60);
  near(dropTest({ ...p, h: hSafe }).shock.peakG, 60, 0.05, "at the safe height the peak is the limit");
  const s = sweep(p, "h", [0.2, 0.5, 1, 1.5]);
  assert(s.every((q, i) => i === 0 || q.peakG > s[i - 1].peakG), "higher drop, bigger shock");
  const drag = dropTest({ ...p, cd: 1.05, areaM2: 0.09 });
  assert(drag.fall.impactSpeed < r.fall.impactSpeed, "air drag slows it a little");
  assert(istaDropHeight(10) === 0.76 && istaDropHeight(30) === 0.61 && istaDropHeight(50) === 0.46, "ISTA 1A table");
});

test("parseShockCsv and extractPulse: ms, a header, a negative pulse", () => {
  const rows = ["time_ms,accel_g"];
  for (let i = 0; i <= 200; i++) { const t = i * 0.25; rows.push(t + "," + (t > 10 && t < 30 ? -40 * Math.sin(Math.PI * (t - 10) / 20) : 0)); }
  const tr = parseShockCsv(rows.join("\n"));
  assert(/ms/.test(tr.note) && /flipped/.test(tr.note), tr.note);
  near(Math.max(...tr.accelG), 40, 1e-9, "peak 40 G, positive");
  const pulse = extractPulse(tr);
  near(pulse.time[pulse.time.length - 1], 0.020, 0.0015, "about 20 ms long");
  let threw = false;
  try { parseShockCsv("a,b\n1,2"); } catch (e) { threw = true; }
  assert(threw, "too short");
});

test("fitImpact: recovers a known cushion from a noisy measured pulse", () => {
  const truth = { m: 5, v0: 3.5, k: 70e3, zeta: 0.18, t: 0.05 };
  const r = simulateImpact(truth);
  const R = rng(11), time = [], accelG = [];
  for (let t = -0.004; t < r.duration + 0.006; t += 0.0002) {   // a 5 kHz recorder, with a little before and after
    let a = 0;
    if (t > 0 && t < r.duration) { const i = r.time.findIndex((x) => x >= t); a = r.accelG[i]; }
    time.push(t); accelG.push(a + gaussian(R, 0.4));
  }
  const fit = fitImpact(extractPulse({ time, accelG }), { m: 5, t: 0.05 });
  near(fit.k / truth.k, 1, 0.04, "stiffness");
  near(fit.zeta, truth.zeta, 0.03, "damping");
  near(fit.v0 / truth.v0, 1, 0.03, "impact speed");
  assert(fit.r2 > 0.98, "fits well: R² " + fit.r2.toFixed(3));
});
