/**
 * Cubes in any number of dimensions, their shadows, and their nets.
 *
 * The n-cube has corners at every (±1, ±1, …, ±1). Two corners are joined
 * by an edge when they differ in one coordinate. A 4D cube (tesseract) is
 * seen the way a 2D creature would see a 3D cube: by its shadow, one
 * dimension down. A lamp at distance D on the last axis throws each point
 * p onto the rest of space, scaled by D ÷ (D − p_last): the near cube is
 * big, the far one small, joined corner to corner.
 * Points are plain arrays; matrices are arrays of rows.
 * @module core/hyper
 */

/** Binomial coefficient. */
export function choose(n, k) { var r = 1; for (var i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); }
/** How many k-dimensional pieces an n-cube has: C(n, k)·2^(n−k) (corners k = 0, edges 1, squares 2, cubes 3). */
export function faceCount(n, k) { return k > n ? 0 : choose(n, k) * Math.pow(2, n - k); }
/** Euler's count V − E + F − C + … (Schläfli): 2 for a solid's surface in 3D, 0 for the 4D cube's boundary. */
export function eulerSum(n) { var s = 0; for (var k = 0; k < n; k++) s += (k % 2 ? -1 : 1) * faceCount(n, k); return s; }

/** The corners of the n-cube (2^n of them), as ±1 arrays; corner i has bit k set ⇔ coordinate k is +1. */
export function cubeVerts(n) {
  var out = [];
  for (var i = 0; i < (1 << n); i++) { var p = []; for (var k = 0; k < n; k++) p.push(i >> k & 1 ? 1 : -1); out.push(p); }
  return out;
}
/** The edges of the n-cube: pairs of corner indices that differ in one coordinate (n·2^(n−1) of them). */
export function cubeEdges(n) {
  var out = [];
  for (var i = 0; i < (1 << n); i++) for (var k = 0; k < n; k++) { var j = i ^ (1 << k); if (i < j) out.push([i, j]); }
  return out;
}
/**
 * The (n−1)-dimensional cells of the n-cube's boundary: a square's 4 edges,
 * a cube's 6 faces, a tesseract's 8 cubes. Each is where one coordinate
 * (axis) is fixed at sign ±1. Returns {axis, sign, verts: [corner indices], edges: [[i, j]]}.
 */
export function cells(n) {
  var out = [], E = cubeEdges(n);
  for (var a = 0; a < n; a++) [-1, 1].forEach(function(s) {
    var bit = s > 0 ? 1 : 0, verts = [];
    for (var i = 0; i < (1 << n); i++) if ((i >> a & 1) === bit) verts.push(i);
    var edges = E.filter(function(e) { return (e[0] >> a & 1) === bit && (e[1] >> a & 1) === bit; });
    out.push({ axis: a, sign: s, verts: verts, edges: edges });
  });
  return out;
}

/* ---------- rotations ---------- */
export function identity(n) { var m = []; for (var i = 0; i < n; i++) { var r = []; for (var j = 0; j < n; j++) r.push(i === j ? 1 : 0); m.push(r); } return m; }
/** M ← R(i, j, θ)·M: turn by θ in the plane of axes i and j (in 4D you turn in a plane, not about an axis). */
export function rotate(M, i, j, th) {
  var c = Math.cos(th), s = Math.sin(th), n = M.length, out = M.map(function(r) { return r.slice(); });
  for (var k = 0; k < n; k++) { var a = M[i][k], b = M[j][k]; out[i][k] = c * a - s * b; out[j][k] = s * a + c * b; }
  return out;
}
export function apply(M, p) { return M.map(function(r) { var s = 0; for (var k = 0; k < p.length; k++) s += r[k] * p[k]; return s; }); }
/** Keep M a true rotation despite rounding (Gram–Schmidt on its rows). */
export function orthonormalize(M) {
  var out = [];
  M.forEach(function(r) {
    var v = r.slice();
    out.forEach(function(u) { var d = 0; for (var k = 0; k < v.length; k++) d += v[k] * u[k]; for (var q = 0; q < v.length; q++) v[q] -= d * u[q]; });
    var l = Math.hypot.apply(null, v); out.push(v.map(function(x) { return x / l; }));
  });
  return out;
}

/* ---------- shadows ---------- */
/** One dimension down, from a lamp at distance D on the last axis: drop the last coordinate, scale by D ÷ (D − last). */
export function project(p, D) {
  var n = p.length, k = D / (D - p[n - 1]);
  return { p: p.slice(0, n - 1).map(function(x) { return x * k; }), k: k, depth: p[n - 1] };
}
/** A 3D point's shadow on the floor z = 0 from a point lamp at L = [x, y, z] (z up). */
export function floorShadow(p, L) {
  var t = L[2] / (L[2] - p[2]);
  return [L[0] + (p[0] - L[0]) * t, L[1] + (p[1] - L[1]) * t];
}
/** Convex hull of 2D points (Andrew's monotone chain), counter-clockwise. */
export function hull(pts) {
  var P = pts.slice().sort(function(a, b) { return a[0] - b[0] || a[1] - b[1]; });
  var cross = function(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); };
  var lo = [], hi = [];
  P.forEach(function(p) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 1e-9) lo.pop(); lo.push(p); });
  P.slice().reverse().forEach(function(p) { while (hi.length > 1 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 1e-9) hi.pop(); hi.push(p); });
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

/* ---------- nets: unfolding into one dimension less ---------- */
/*
 * The cell on the last axis at −1 (the floor face of a cube, one cube of
 * the tesseract) stays put. The 2(n−1) cells around it hinge outward about
 * the piece they share with it, turning by up to 90° in the plane of their
 * axis and the last axis. The opposite cell (last axis +1) rides on the
 * cell at axis 1, sign −1, and turns once more about its own hinge. Fully
 * unfolded (f = 1), every cell lies flat at last = −1: a cross of 6 squares
 * for the cube; for the tesseract a 3D cross of 8 cubes, as in Dalí's
 * Corpus Hypercubus (1954).
 */
function hinge(p, a, b, ca, cb, s, th) {
  var da = p[a] - ca, db = p[b] - cb, c = Math.cos(th), sn = Math.sin(th), q = p.slice();
  q[a] = ca + da * c + s * db * sn;
  q[b] = cb + db * c - s * da * sn;
  return q;
}
/** The net at fold f (0 = the whole cube, 1 = flat). Returns the cells with their corners moved: [{axis, sign, pts: [[…]], edges}]. */
export function unfold(n, f) {
  var V = cubeVerts(n), last = n - 1, th = f * Math.PI / 2;
  return cells(n).map(function(c) {
    var pts = c.verts.map(function(i) {
      var p = V[i].slice();
      if (c.axis === last && c.sign < 0) return p;
      if (c.axis === last) {                                   // the opposite cell: its own hinge, then its carrier's
        p = hinge(p, 1, last, -1, 1, -1, th);
        return hinge(p, 1, last, -1, -1, -1, th);
      }
      return hinge(p, c.axis, last, c.sign, -1, c.sign, th);
    });
    return { axis: c.axis, sign: c.sign, pts: pts, edges: c.edges.map(function(e) { return [c.verts.indexOf(e[0]), c.verts.indexOf(e[1])]; }) };
  });
}

/** Names for the n-cube family. */
export var CUBE_NAMES = ["point", "segment", "square", "cube", "tesseract"];

/** The squares (2-faces) of the n-cube: corner-index quads in order round the square; C(n,2)·2^(n−2) of them. */
export function squares(n) {
  var out = [];
  for (var c = 0; c < n; c++) for (var d = c + 1; d < n; d++) {
    for (var base = 0; base < (1 << n); base++) {
      if (base >> c & 1 || base >> d & 1) continue;
      out.push({ axes: [c, d], quad: [base, base | 1 << c, base | 1 << c | 1 << d, base | 1 << d] });
    }
  }
  return out;
}
/** The squares on one cell (axis fixed at sign), as quads of corner indices. */
export function cellSquares(n, axis, sign) {
  var bit = sign > 0 ? 1 : 0;
  return squares(n).filter(function(s) { return s.axes.indexOf(axis) < 0 && (s.quad[0] >> axis & 1) === bit; }).map(function(s) { return s.quad; });
}
