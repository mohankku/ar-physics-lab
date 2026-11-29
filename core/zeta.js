/**
 * The Riemann zeta function, its zeros, and what they say about the primes.
 *
 * ζ(s) = 1 + 1/2^s + 1/3^s + … for Re(s) > 1, continued to every s ≠ 1.
 * Here by Euler–Maclaurin summation: good to ~1e-12 for |Im s| up to a
 * few thousand, which is plenty for a landscape you walk over and for the
 * first few hundred zeros. Complex numbers are [re, im] arrays.
 *
 * The Riemann hypothesis (1859, unproved): every non-trivial zero has
 * real part ½. Computers have checked more than 10 trillion of them.
 * Riemann's explicit formula (proved by von Mangoldt, 1895) rebuilds the
 * primes from the zeros: ψ(x) = x − Σ x^ρ/ρ − ln 2π − ½·ln(1 − x⁻²).
 * @module core/zeta
 */

/* ---------- complex arithmetic ---------- */
export function cadd(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
export function csub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
export function cmul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
export function cdiv(a, b) { var d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }
export function cabs(a) { return Math.hypot(a[0], a[1]); }
export function carg(a) { return Math.atan2(a[1], a[0]); }
/** n^(−s) for a real n > 0. */
function npow(lnN, s) { var m = Math.exp(-s[0] * lnN), a = -s[1] * lnN; return [m * Math.cos(a), m * Math.sin(a)]; }

/* Bernoulli numbers B2, B4, …, B20, divided by (2k)!. */
var B = [1 / 6, -1 / 30, 1 / 42, -1 / 30, 5 / 66, -691 / 2730, 7 / 6, -3617 / 510, 43867 / 798, -174611 / 330];
var BF = B.map(function(b, k) { var f = 1; for (var i = 2; i <= 2 * (k + 1); i++) f *= i; return b / f; });
var LN = [0]; for (var i = 1; i < 4000; i++) LN.push(Math.log(i));

/**
 * ζ(s), s = [σ, t]. At the pole s = 1 it returns [Infinity, 0].
 * Euler–Maclaurin with N terms summed directly and 10 correction terms.
 */
export function zeta(s) {
  var sig = s[0], t = s[1];
  if (sig === 1 && t === 0) return [Infinity, 0];
  var N = Math.min(3999, 12 + Math.ceil(Math.hypot(sig, t) / 4));
  var re = 0, im = 0;
  for (var n = 1; n < N; n++) { var p = npow(LN[n], s); re += p[0]; im += p[1]; }
  var lnN = LN[N], pN = npow(lnN, s);                       // N^(−s)
  var tail = cdiv(cmul(pN, [N, 0]), [sig - 1, t]);          // N^(1−s) ÷ (s − 1)
  re += tail[0] + pN[0] / 2; im += tail[1] + pN[1] / 2;
  // Σ B2k/(2k)! · s(s+1)…(s+2k−2) · N^(−s−2k+1)
  var fac = [s[0], s[1]], pw = [pN[0] / N, pN[1] / N];       // s, and N^(−s−1)
  for (var k = 0; k < BF.length; k++) {
    var term = cmul(fac, pw);
    re += BF[k] * term[0]; im += BF[k] * term[1];
    fac = cmul(cmul(fac, [sig + 2 * k + 1, t]), [sig + 2 * k + 2, t]);
    pw = [pw[0] / (N * N), pw[1] / (N * N)];
  }
  return [re, im];
}

/** The Riemann–Siegel theta function θ(t) (Stirling series, t > 1). */
export function theta(t) {
  return t / 2 * Math.log(t / (2 * Math.PI)) - t / 2 - Math.PI / 8 + 1 / (48 * t) + 7 / (5760 * t * t * t);
}
/** Hardy's Z(t): real, |Z(t)| = |ζ(½ + it)|; it changes sign at each zero on the line. */
export function hardyZ(t) {
  var z = zeta([0.5, t]), th = theta(t);
  return z[0] * Math.cos(th) - z[1] * Math.sin(th);
}
/** How many zeros have height below T (Riemann–von Mangoldt, without the small wobble S(T)). */
export function zeroCountEstimate(T) { return theta(T) / Math.PI + 1; }
/** The average gap between zeros at height t. */
export function meanGap(t) { return 2 * Math.PI / Math.log(Math.max(t, 7) / (2 * Math.PI)); }

/**
 * The zeros on the line up to height tMax, found where Z(t) changes sign
 * (scanned at 1/16 of the average gap, then bisected). Heights, ascending.
 */
export function findZeros(tMax) {
  var out = [], t = 10, z = hardyZ(t);
  while (t < tMax) {
    var t2 = Math.min(tMax, t + Math.max(0.02, meanGap(t) / 16)), z2 = hardyZ(t2);
    if ((z < 0) !== (z2 < 0)) {
      var a = t, b = t2, za = z;
      for (var i = 0; i < 40; i++) { var m = (a + b) / 2, zm = hardyZ(m); if ((zm < 0) === (za < 0)) { a = m; za = zm; } else b = m; }
      out.push((a + b) / 2);
    }
    t = t2; z = z2;
  }
  return out;
}
var ZCACHE = { tMax: 0, zeros: [] };
/** The zeros up to tMax, cached (the first call to 600 takes ~0.1 s). */
export function zeros(tMax) {
  if (tMax > ZCACHE.tMax) ZCACHE = { tMax: tMax, zeros: findZeros(tMax) };
  return ZCACHE.zeros.filter(function(g) { return g <= tMax; });
}

/** Where the first few zeros are, to compare against (Odlyzko's tables). */
export var KNOWN_ZEROS = [14.134725142, 21.022039639, 25.010857580, 30.424876126, 32.935061588,
  37.586178159, 40.918719012, 43.327073281, 48.005150881, 49.773832478];

/* ---------- the primes ---------- */
/** A sieve: isPrime[n] for n ≤ max. */
export function sieve(max) {
  var c = new Uint8Array(max + 1); c[0] = c[1] = 1;
  for (var i = 2; i * i <= max; i++) if (!c[i]) for (var j = i * i; j <= max; j += i) c[j] = 1;
  var p = []; for (var k = 2; k <= max; k++) if (!c[k]) p.push(k);
  return p;
}
/** The primes up to max. */
export function primesUpTo(max) { return sieve(max); }
/** π(x): how many primes are ≤ x. */
export function primeCount(x, primes) { var n = 0; for (var i = 0; i < primes.length && primes[i] <= x; i++) n++; return n; }

/**
 * Chebyshev's ψ(x) = Σ ln p over prime powers pᵏ ≤ x: a staircase that steps
 * up by ln p at every prime and at 4, 8, 9, 16, 25, 27, … Its slope is 1 on
 * average (the prime number theorem). Returns [[x, ψ(x)]] at each step up to max.
 */
export function psiSteps(max) {
  var steps = [], primes = sieve(max);
  primes.forEach(function(p) { for (var q = p; q <= max; q *= p) steps.push([q, Math.log(p)]); });
  steps.sort(function(a, b) { return a[0] - b[0]; });
  var sum = 0;
  return steps.map(function(s) { sum += s[1]; return [s[0], sum]; });
}
/** ψ(x) from its steps (binary search). */
export function psiAt(steps, x) {
  var lo = 0, hi = steps.length;
  while (lo < hi) { var m = (lo + hi) >> 1; if (steps[m][0] <= x) lo = m + 1; else hi = m; }
  return lo ? steps[lo - 1][1] : 0;
}

/** One zero ρ = β + iγ and its mirror β − iγ together: 2·Re(x^ρ / ρ). */
export function zeroWave(x, beta, gamma) {
  var lx = Math.log(x), m = Math.exp(beta * lx), a = gamma * lx;
  var xr = [m * Math.cos(a), m * Math.sin(a)], q = cdiv(xr, [beta, gamma]);
  return 2 * q[0];
}
/**
 * Riemann's explicit formula with the first k zeros (each given as
 * {beta, gamma}; on the line beta = ½): ψ(x) ≈ x − Σ 2·Re(x^ρ/ρ) − ln 2π − ½·ln(1 − x⁻²).
 */
export function psiExplicit(x, zs) {
  var s = x - Math.log(2 * Math.PI) - 0.5 * Math.log(1 - 1 / (x * x));
  for (var i = 0; i < zs.length; i++) s -= zeroWave(x, zs[i].beta, zs[i].gamma);
  return s;
}
/** The zeros as {beta, gamma}, on the line. */
export function onLine(heights) { return heights.map(function(g) { return { beta: 0.5, gamma: g }; }); }

/**
 * "What if": the first zero at height γ moved off the line to β (with its
 * twin at 1 − β, as ζ's symmetry demands). Returns the extra error that
 * would add to ψ(x) − x: −[w(β) + w(1−β) − w(½)].
 */
export function offLineShift(x, beta, gamma) {
  if (Math.abs(beta - 0.5) < 1e-9) return 0;
  return -(zeroWave(x, beta, gamma) + zeroWave(x, 1 - beta, gamma) - zeroWave(x, 0.5, gamma));
}

/* ---------- the zeros' spacing (Montgomery 1973, Dyson; Odlyzko 1987) ---------- */
/** Gaps between neighbouring zeros, divided by the average gap there (so the mean is 1). */
export function normalizedSpacings(heights) {
  var out = [];
  for (var i = 0; i + 1 < heights.length; i++) {
    var g = heights[i], mid = (g + heights[i + 1]) / 2;
    out.push((heights[i + 1] - g) / meanGap(mid));
  }
  return out;
}
/** The Wigner–Dyson (GUE) spacing curve: energy levels of heavy nuclei and of random matrices. */
export function gueSpacing(s) { return 32 / (Math.PI * Math.PI) * s * s * Math.exp(-4 * s * s / Math.PI); }
/** Spacings of numbers scattered at random (Poisson): small gaps are the most common. */
export function poissonSpacing(s) { return Math.exp(-s); }
/** A histogram of values in [0, max) with n bins, normalized to a density. */
export function histogram(vals, max, n) {
  var h = new Array(n).fill(0), w = max / n;
  vals.forEach(function(v) { var i = Math.floor(v / w); if (i >= 0 && i < n) h[i]++; });
  return h.map(function(c) { return c / (vals.length * w); });
}

/* ---------- the landscape ---------- */
/** Height of the |ζ| landscape: 0 at a zero, rising like ln(1 + |ζ|), capped (the pole at s = 1). */
export function landscapeHeight(absZ, cap) { return Math.min(cap || 2.5, Math.log(1 + absZ)); }

/** Ordinal words for zero n (1-based): "1st", "2nd", … */
export function ordinal(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
