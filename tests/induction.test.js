import { test, assert, near } from "./harness.js";
import { MU0, COIL, fluxLinkage, fluxGradient, emfAt, geometryFactor, momentFromArea, fitOrigin, meanSE, InductionRig } from "../core/induction.js";

const coil = (o) => ({ m: 3, pole: 1, N: 400, length: COIL.length, radius: COIL.radius, ...o });
const rig = (o) => new InductionRig({ noise: false, ...o });

test("induction: the coil's flux matches a sum over its turns, peaks at the center, and is symmetric", () => {
  const c = coil();
  for (const z of [-0.12, -0.03, 0, 0.01, 0.05]) {
    // N separate loops along the coil, each with the on-axis dipole flux μ0·m·a²/(2(a²+u²)^1.5).
    let sum = 0;
    for (let i = 0; i < c.N; i++) {
      const s = -c.length / 2 + (i + 0.5) * c.length / c.N, u = z - s;
      sum += MU0 * c.m * c.radius ** 2 / (2 * Math.pow(c.radius ** 2 + u * u, 1.5));
    }
    near(fluxLinkage(z, c) / sum, 1, 1e-4, "closed form at z = " + z);
  }
  near(fluxLinkage(0.04, c), fluxLinkage(-0.04, c), 1e-15, "symmetric");
  assert(fluxLinkage(0, c) > fluxLinkage(0.01, c) && fluxLinkage(0.01, c) > fluxLinkage(0.05, c), "biggest at the center");
  near(fluxLinkage(0.02, coil({ pole: -1 })), -fluxLinkage(0.02, c), 1e-15, "flipped magnet: flux reverses");
});

test("induction: ε = −d(NΦ)/dt (the gradient times the speed)", () => {
  const c = coil(), dz = 1e-6;
  for (const z of [-0.08, -0.035, -0.01, 0.02]) {
    const fd = (fluxLinkage(z + dz, c) - fluxLinkage(z - dz, c)) / (2 * dz);
    near(fluxGradient(z, c) / fd, 1, 1e-6, "gradient at " + z);
    near(emfAt(z, 0.5, c), -fd * 0.5, 1e-6, "emf");
  }
});

test("induction: a steady pass makes two opposite pulses whose areas are ∓ the flux linkage change", () => {
  const r = rig();
  r.steadyPass(0.3);
  r.advance(3, null);
  assert(r.passes.length === 2, "in and out: " + r.passes.length);
  const [pin, pout] = r.passes;
  const d = fluxLinkage(0, r.coil()) - fluxLinkage(r.far, r.coil());
  near(pin.area, -d, Math.abs(d) * 2e-3, "in: area = −NΔΦ");
  near(pout.area, d, Math.abs(d) * 2e-3, "out: area = +NΔΦ");
  assert(pin.dir === "in" && pout.dir === "out" && pin.side === -1 && pout.side === 1, "directions and sides");
  assert(pin.peak < 0 && pout.peak > 0, "N end first, moving right: − then +");
  near(pin.vPeak, 0.3, 1e-9, "speed at the peak");
  near(-pin.area, r.m * r.N * geometryFactor(r, r.far), Math.abs(d) * 2e-3, "geometry factor");
});

test("induction: the peak grows with speed, the area doesn't", () => {
  const peaks = [], areas = [];
  for (const v of [0.1, 0.2, 0.4]) {
    const r = rig();
    r.steadyPass(v);
    r.advance(5, null);
    peaks.push(-r.passes[0].peak); areas.push(-r.passes[0].area);
  }
  near(peaks[1] / peaks[0], 2, 0.01, "twice the speed, twice the peak");
  near(peaks[2] / peaks[0], 4, 0.02, "four times");
  near(areas[2] / areas[0], 1, 2e-3, "same area");
});

test("induction: a wobbly hand still gives the same area; a pass that turns back doesn't count", () => {
  const r = rig();
  let t = 0;
  // Hand moves from far left to the center, wobbling.
  r.advance(0.5, -0.17);
  for (let i = 0; i < 800; i++) { t += 0.001; r.advance(0.001, -0.17 + 0.17 * (t / 0.8) + 0.01 * Math.sin(40 * t)); }
  r.advance(1, 0.0);
  const ins = r.passes.filter((p) => p.dir === "in");
  assert(ins.length === 1, "one in-pass: " + r.passes.length);
  const d = fluxLinkage(0, r.coil()) - fluxLinkage(r.far, r.coil());
  near(ins[0].area, -d, Math.abs(d) * 3e-3, "area = −NΔΦ");
  const b = rig();
  b.advance(0.5, -0.17); b.advance(1, -0.06); b.advance(1, -0.17);
  assert(b.passes.length === 0, "turned back before the center: no pass");
});

test("induction: Lenz — flipping the magnet flips the pulses; facing pole is reported", () => {
  const r = rig({ pole: -1 });
  r.steadyPass(0.3);
  r.advance(3, null);
  assert(r.passes[0].peak > 0 && r.passes[1].peak < 0, "S end first: + then −");
  assert(r.passes[0].facing === "S" && r.passes[1].facing === "N", "S faces the coil coming in; leaving to the right, its N end is at the coil");
  const n = rig();
  n.steadyPass(0.3); n.advance(3, null);
  assert(n.passes[0].facing === "N" && n.passes[1].facing === "S", "N first");
});

test("induction: the area grows in proportion to the turns", () => {
  const pts = [100, 200, 400, 800].map((N) => {
    const r = rig({ N });
    r.steadyPass(0.25); r.advance(4, null);
    return [N, -r.passes[0].area];
  });
  const fit = fitOrigin(pts);
  assert(fit.r2 > 0.999999, "a straight line through the origin: r² " + fit.r2);
});

test("induction: with sensor noise, the magnet's strength comes back from the areas", () => {
  const r = new InductionRig({ noise: true, m: 2.2, seed: 7 });
  const ms = [];
  for (let i = 0; i < 8; i++) {
    r.steadyPass(0.15 + 0.05 * i);
    r.advance(4, null);
    const p = r.passes[r.passes.length - 2];        // the in-pass of this trip
    ms.push(momentFromArea(p.area, r.N, r, r.far));
  }
  const s = meanSE(ms);
  near(s.mean, 2.2, 0.06, "m = " + s.mean.toFixed(3) + " ± " + s.se.toFixed(3));
  assert(s.se > 0 && s.se < 0.05, "a small, nonzero uncertainty: " + s.se);
});

test("induction: fits", () => {
  const f = fitOrigin([[1, 2.1], [2, 3.9], [3, 6.2], [4, 7.9]]);
  near(f.k, (2.1 + 7.8 + 18.6 + 31.6) / 30, 1e-12, "slope");
  assert(f.se > 0 && f.se < 0.1 && f.r2 > 0.99, "se and r²");
  const m = meanSE([2, 4, 4, 4, 5, 5, 7, 9]);
  near(m.mean, 5, 1e-12, "mean");
  near(m.sd, Math.sqrt(32 / 7), 1e-12, "sd");
  near(m.se, Math.sqrt(32 / 7) / Math.sqrt(8), 1e-12, "se");
  assert(fitOrigin([]) === null && meanSE([]) === null, "empty");
});
