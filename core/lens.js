/**
 * Lens bench: thin lenses on a line between an object and an eye.
 *
 * Positions x are in metres along the bench: the object at x = 0, the eye
 * at x = L. Lenses are thin, with focal length f (+ convex, − concave).
 * Rays are (y, u): height and slope. A gap d is [[1, d], [0, 1]] and a lens
 * [[1, 0], [−1/f, 1]]; the whole bench is one matrix [[A, B], [C, D]] from
 * the object to the eye.
 *
 * - How big it looks: the ray from the object's tip that goes into the
 *   middle of the eye arrives at slope −h/B (the matrix has det 1), and
 *   without lenses at −h/L. So the object looks M = L / B times as big;
 *   M < 0 means upside down.
 * - Sharp or blurry: light from one point of the object reaches the eye
 *   as if it came from a point B/D in front of it: vergence V = −D/B
 *   dioptres. A relaxed eye takes V = 0 (parallel light), and it can focus
 *   up to V = −4 (a point 25 cm away). Outside that it is blurry, by about
 *   pupil × |ΔV| radians.
 * - The images along the way come from the lens formula, lens by lens
 *   (Halley, 1693): 1/v − 1/u = 1/f, with u and v measured from the lens
 *   (negative to its left), and each image is v/u as tall.
 *
 * @module core/lens
 */

export const NEAR_POINT = 0.25;      // m: the nearest an eye can focus (the usual textbook value)
export const PUPIL = 0.004;          // m: pupil diameter, for how blurry it looks
export const MAX_LENSES = 4;
export const BENCH_LENGTHS = [0.3, 0.6, 1, 5];   // m, object to eye

/* The lenses in the tray. */
export const LENS_KINDS = [
  { key: "p5", f: 0.05, label: "+5 cm", note: "strong convex: an eyepiece, or a microscope's front lens" },
  { key: "p10", f: 0.10, label: "+10 cm", note: "convex: a magnifying glass" },
  { key: "p25", f: 0.25, label: "+25 cm", note: "weak convex: reading glasses" },
  { key: "p50", f: 0.50, label: "+50 cm", note: "very weak convex: a telescope's front lens" },
  { key: "n10", f: -0.10, label: "−10 cm", note: "concave: Galileo's eyepiece" },
  { key: "n25", f: -0.25, label: "−25 cm", note: "concave: glasses for short sight" }
];
export function lensKind(key) { return LENS_KINDS.filter(function(k) { return k.key === key; })[0] || null; }
export function power(f) { return 1 / f; }   // dioptres

function mul(P, Q) {
  return [[P[0][0] * Q[0][0] + P[0][1] * Q[1][0], P[0][0] * Q[0][1] + P[0][1] * Q[1][1]],
          [P[1][0] * Q[0][0] + P[1][1] * Q[1][0], P[1][0] * Q[0][1] + P[1][1] * Q[1][1]]];
}
function gap(d) { return [[1, d], [0, 1]]; }
function thin(f) { return [[1, 0], [-1 / f, 1]]; }
export function sortLenses(lenses) { return lenses.slice().sort(function(a, b) { return a.x - b.x; }); }

/** The bench's matrix from the object (x = 0) to the eye (x = L). */
export function systemMatrix(lenses, L) {
  var M = [[1, 0], [0, 1]], at = 0;
  sortLenses(lenses).forEach(function(l) { M = mul(thin(l.f), mul(gap(l.x - at), M)); at = l.x; });
  return mul(gap(L - at), M);
}

/** Follow one ray (y0, u0) from the object: [[x, y], …] at the object, each lens and the eye. */
export function traceRay(lenses, L, y0, u0) {
  var y = y0, u = u0, at = 0, pts = [[0, y0]];
  sortLenses(lenses).forEach(function(l) {
    y += u * (l.x - at); at = l.x;
    pts.push([at, y]);
    u -= y / l.f;
  });
  pts.push([L, y + u * (L - at)]);
  return { pts: pts, u: u };
}

/** Rays from the object's tip (height h) that reach the eye at heights ys. */
export function raysToEye(lenses, L, h, ys) {
  var S = systemMatrix(lenses, L), A = S[0][0], B = S[0][1];
  if (Math.abs(B) < 1e-9) return [];
  return ys.map(function(ye) { return traceRay(lenses, L, h, (ye - A * h) / B); });
}

/** The images lens by lens: [{x, v, m, real, inf}], x the image's place on the bench (±Infinity: parallel light). */
export function images(lenses, L) {
  var xo = 0, m = 1, out = [];
  sortLenses(lenses).forEach(function(l) {
    var u = xo - l.x, v, xi;
    if (!isFinite(u)) { v = l.f; xi = l.x + v; m = NaN; }
    else if (Math.abs(u + l.f) < 1e-9) { v = Infinity; xi = u + l.f >= 0 ? Infinity : -Infinity; m = NaN; }
    else { v = u * l.f / (u + l.f); xi = l.x + v; m *= v / u; }
    out.push({ x: xi, v: v, m: m, real: isFinite(v) && v > 0, inf: !isFinite(xi), lensX: l.x, f: l.f, objU: u });
    xo = xi;
  });
  return out;
}

/** Everything about what the eye sees. */
export function view(lenses, L, opts) {
  opts = opts || {};
  var near = opts.near || NEAR_POINT, pupil = opts.pupil || PUPIL;
  var S = systemMatrix(lenses, L), B = S[0][1], D = S[1][1];
  var atEye = Math.abs(B) < 1e-6;
  var M = atEye ? Infinity : L / B;
  var V = atEye ? -Infinity : -D / B;             // dioptres at the eye
  var dist = atEye ? 0 : Math.abs(D) < 1e-9 ? Infinity : B / D;   // where the image seems to be, m in front of the eye (< 0: behind it)
  var dV = 0, reason = "ok";
  if (atEye) { dV = Infinity; reason = "atEye"; }
  else if (V > 1e-6) { dV = V; reason = "behindEye"; }
  else if (V < -1 / near) { dV = -1 / near - V; reason = "tooClose"; }
  var imgs = images(lenses, L);
  return {
    M: M, upright: M > 0, B: B, D: D, V: V, dist: dist, dV: dV,
    sharp: dV <= 0.25,                          // a quarter dioptre: hardly noticeable
    blurRad: pupil * dV,                         // angular blur
    reason: reason, images: imgs, final: imgs.length ? imgs[imgs.length - 1] : null,
    count: lenses.length
  };
}

/* Famous setups, worked out for this bench. */
export const PRESETS = [
  { id: "magnifier", icon: "🔍", name: "Magnifying glass", who: "Roger Bacon, 1267" },
  { id: "microscope", icon: "🔬", name: "Microscope", who: "Robert Hooke, 1665" },
  { id: "kepler", icon: "🔭", name: "Kepler's telescope", who: "Johannes Kepler, 1611" },
  { id: "galileo", icon: "🔭", name: "Galileo's telescope", who: "Galileo Galilei, 1609" }
];
/* Where the front lens (f1) goes so that its image sits at P: x² − P·x + P·f1 = 0, the root nearer P. */
function objectiveAt(P, f1) { return (P + Math.sqrt(P * P - 4 * P * f1)) / 2; }
export function preset(id) {
  if (id === "magnifier") return { L: 0.3, lenses: [{ key: "p10", f: 0.10, x: 0.08 }] };
  if (id === "microscope") return { L: 0.6, lenses: [{ key: "p5", f: 0.05, x: 0.06 }, { key: "p10", f: 0.10, x: 0.46 }] };
  if (id === "kepler" || id === "galileo") {
    var L = 5, eye = id === "kepler" ? { key: "p5", f: 0.05 } : { key: "n10", f: -0.10 }, x2 = L - 0.02;
    eye.x = x2;
    return { L: L, lenses: [{ key: "p50", f: 0.5, x: objectiveAt(x2 - eye.f, 0.5) }, eye] };
  }
  return null;
}

/* Challenges: each needs a sharp picture. */
export const CHALLENGES = [
  { id: "bigger", icon: "🔍", text: "Make it look bigger with one lens",
    test: function(v) { return v.count === 1 && v.M >= 1.5; } },
  { id: "flip", icon: "🙃", text: "Make it look upside down",
    test: function(v) { return v.M < 0; } },
  { id: "smaller", icon: "🔽", text: "Make it look smaller",
    test: function(v) { return v.count >= 1 && Math.abs(v.M) <= 0.7; } },
  { id: "galileo", icon: "🔭", text: "Bigger and the right way up, with two lenses",
    test: function(v) { return v.count === 2 && v.M >= 2; } },
  { id: "ten", icon: "🚀", text: "Make it look 10 times bigger or more",
    test: function(v) { return Math.abs(v.M) >= 10; } }
];
export function checkChallenges(v) {
  if (!v.sharp || !isFinite(v.M)) return [];
  return CHALLENGES.filter(function(c) { return c.test(v); }).map(function(c) { return c.id; });
}
