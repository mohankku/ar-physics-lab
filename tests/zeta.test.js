import { test, assert, near } from "./harness.js";
import {
  zeta, cabs, theta, hardyZ, zeros, KNOWN_ZEROS, zeroCountEstimate, sieve, primeCount, psiSteps, psiAt,
  psiExplicit, onLine, offLineShift, zeroWave, normalizedSpacings, gueSpacing, poissonSpacing, histogram, landscapeHeight, ordinal
} from "../core/zeta.js";

test("zeta: known values (Euler's ζ(2) = π²/6, ζ(0) = −½, ζ(−1) = −1/12)", () => {
  near(zeta([2, 0])[0], Math.PI * Math.PI / 6, 1e-12, "ζ(2)");
  near(zeta([4, 0])[0], Math.pow(Math.PI, 4) / 90, 1e-12, "ζ(4)");
  near(zeta([0, 0])[0], -0.5, 1e-12, "ζ(0)");
  near(zeta([-1, 0])[0], -1 / 12, 1e-12, "ζ(−1)");
  near(zeta([0.5, 0])[0], -1.4603545088, 1e-9, "ζ(½)");
  near(cabs(zeta([-2, 0])), 0, 1e-12, "a trivial zero at −2");
  assert(zeta([1, 0])[0] === Infinity, "the pole at s = 1");
  // Away from the real line: ζ(s) and ζ(conj s) are conjugates.
  const a = zeta([0.3, 27.1]), b = zeta([0.3, -27.1]);
  near(a[0], b[0], 1e-12, "conjugate: real"); near(a[1], -b[1], 1e-12, "conjugate: imaginary");
});

test("zeta: the zeros on the line match Odlyzko's tables", () => {
  const zs = zeros(100);
  KNOWN_ZEROS.forEach((g, i) => near(zs[i], g, 1e-8, ordinal(i + 1) + " zero"));
  assert(zs.length === 29, "29 zeros below height 100: " + zs.length);
  KNOWN_ZEROS.forEach((g) => assert(cabs(zeta([0.5, g])) < 1e-7, "ζ is 0 at ½ + " + g + "i"));
  near(hardyZ(20), Math.abs(cabs(zeta([0.5, 20]))) * Math.sign(hardyZ(20)), 1e-12, "|Z(t)| = |ζ(½ + it)|");
  KNOWN_ZEROS.forEach((g, i) => near(zeroCountEstimate(g), i + 0.5, 0.35, "the smooth count is n − ½ at the nth zero"));
  const big = zeros(600);
  assert(Math.abs(big.length - zeroCountEstimate(600)) < 2, "the count up to 600 matches Riemann–von Mangoldt: " + big.length);
});

test("zeta: off the line there are no zeros (in the strip, up to height 50)", () => {
  // |ζ| on a vertical line at σ = 0.8 never gets near 0, while on σ = ½ it does.
  let minOff = Infinity, minOn = Infinity;
  for (let t = 10; t < 50; t += 0.01) { minOff = Math.min(minOff, cabs(zeta([0.8, t]))); minOn = Math.min(minOn, cabs(zeta([0.5, t]))); }
  assert(minOff > 0.1, "σ = 0.8 stays away from 0: " + minOff.toFixed(3));
  assert(minOn < 0.01, "σ = ½ touches 0: " + minOn.toFixed(4));
  near(landscapeHeight(0), 0, 1e-12, "the landscape touches the floor at a zero");
  assert(landscapeHeight(1e9) === 2.5, "the pole is capped");
});

test("zeta: the primes and Chebyshev's ψ", () => {
  const p = sieve(100);
  assert(p.length === 25 && p[0] === 2 && p[24] === 97, "25 primes below 100");
  assert(primeCount(50, p) === 15, "15 primes up to 50");
  const st = psiSteps(100);
  near(psiAt(st, 100), 94.0453112, 1e-6, "ψ(100)");
  near(psiAt(st, 10), Math.log(2 * 3 * 2 * 5 * 7 * 2 * 3), 1e-12, "ψ(10) = ln(lcm(1..10)) = ln 2520");
  near(psiAt(st, 1.5), 0, 0, "nothing below 2");
});

test("zeta: Riemann's explicit formula rebuilds the staircase from the zeros", () => {
  const st = psiSteps(100), zs = onLine(zeros(600));
  // Mid-step (between prime powers) the formula with 300+ zeros is close; with none it's the smooth line x.
  [10.5, 20.5, 50.5, 90.5].forEach((x) => near(psiExplicit(x, zs), psiAt(st, x), 0.15, "ψ(" + x + ")"));
  const err0 = Math.abs(psiExplicit(20.5, []) - psiAt(st, 20.5)), err = Math.abs(psiExplicit(20.5, zs) - psiAt(st, 20.5));
  assert(err < err0 / 5, "the zeros fix the smooth guess: " + err0.toFixed(2) + " → " + err.toFixed(3));
  near(offLineShift(1000, 0.5, 14.13), 0, 1e-12, "on the line: no change");
  const shift = Math.abs(offLineShift(1e6, 0.9, 14.13)) / 1000;
  assert(shift > 5, "a zero at 0.9 would make a big error by a million: " + shift.toFixed(1) + " × √x");
  near(Math.abs(zeroWave(1e4, 0.5, 14.13)), 0, 2 * 100 / Math.hypot(0.5, 14.13) + 1e-9, "each on-line wave is at most 2√x/|ρ|");
});

test("zeta: the zeros are spaced like the energy levels of heavy nuclei", () => {
  const sp = normalizedSpacings(zeros(600));
  near(sp.reduce((a, b) => a + b, 0) / sp.length, 1, 0.02, "the mean spacing is 1");
  const h = histogram(sp, 3, 15);
  assert(h[0] < 0.1, "almost no tiny gaps (the zeros repel): " + h[0].toFixed(2));
  near(h.reduce((a, b) => a + b, 0) * 0.2, 1, 0.02, "the histogram is a density");
  assert(gueSpacing(0.1) < 0.05 && poissonSpacing(0.1) > 0.9, "GUE repels, Poisson doesn't");
  let area = 0; for (let s = 0; s < 6; s += 0.001) area += gueSpacing(s) * 0.001;
  near(area, 1, 1e-3, "the GUE curve is a density");
});
