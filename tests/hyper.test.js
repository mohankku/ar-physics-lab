import { test, assert, near } from "./harness.js";
import {
  choose, faceCount, eulerSum, cubeVerts, cubeEdges, cells, identity, rotate, apply, orthonormalize, project, floorShadow, hull, unfold
} from "../core/hyper.js";

const dist = (a, b) => Math.hypot.apply(null, a.map((x, i) => x - b[i]));

test("hyper: counting the pieces of n-cubes", () => {
  assert(choose(4, 2) === 6, "C(4,2) = 6");
  // corners, edges, squares, cubes
  [[0, [1]], [1, [2, 1]], [2, [4, 4, 1]], [3, [8, 12, 6, 1]], [4, [16, 32, 24, 8, 1]]].forEach(([n, want]) =>
    want.forEach((w, k) => assert(faceCount(n, k) === w, n + "-cube has " + w + " pieces of dimension " + k)));
  assert(eulerSum(3) === 2, "V − E + F = 2 for the cube (Euler)");
  assert(eulerSum(4) === 0, "V − E + F − C = 0 for the tesseract (Schläfli)");
  for (let n = 1; n <= 4; n++) assert(faceCount(n, 1) === 2 * faceCount(n - 1, 1) + faceCount(n - 1, 0), "edges: twice the old ones, plus one per old corner (n = " + n + ")");
});

test("hyper: corners, edges and cells", () => {
  const V = cubeVerts(4), E = cubeEdges(4), C = cells(4);
  assert(V.length === 16 && E.length === 32 && C.length === 8, "tesseract: 16 corners, 32 edges, 8 cubes");
  E.forEach(([i, j]) => near(dist(V[i], V[j]), 2, 1e-12, "every edge is 2 long"));
  C.forEach((c) => assert(c.verts.length === 8 && c.edges.length === 12, "each cell is a cube: 8 corners, 12 edges"));
  assert(cells(3).every((c) => c.verts.length === 4 && c.edges.length === 4), "a cube's cells are 6 squares");
  // Each edge belongs to 3 of the tesseract's cubes.
  E.forEach((e) => assert(C.filter((c) => c.edges.some((f) => f[0] === e[0] && f[1] === e[1])).length === 3, "edge in 3 cubes"));
});

test("hyper: turning in a plane keeps lengths; 90° in XW swaps inner and outer", () => {
  let M = identity(4);
  for (let i = 0; i < 100; i++) { M = rotate(M, 0, 3, 0.013); M = rotate(M, 1, 2, 0.021); }
  M = orthonormalize(M);
  const V = cubeVerts(4);
  cubeEdges(4).forEach(([i, j]) => near(dist(apply(M, V[i]), apply(M, V[j])), 2, 1e-9, "edge length kept"));
  const R = rotate(identity(4), 0, 3, Math.PI / 2), D = 3;
  const inner = project([1, 1, 1, -1], D).k, outer = project([1, 1, 1, 1], D).k;
  assert(outer > inner, "the cube nearer the 4D lamp looks bigger: " + outer.toFixed(2) + " vs " + inner.toFixed(2));
  near(project(apply(R, [1, 1, 1, -1]), D).k, outer, 1e-12, "after 90° in XW, an inner corner is outer");
  near(project([0.5, 0, 0, 0], D).p[0], 0.5, 1e-12, "at w = 0 the shadow is true size");
});

test("hyper: a cube's shadow from a lamp above", () => {
  const L = [0, 0, 8], V = cubeVerts(3).map((p) => [p[0], p[1], p[2] + 4]);
  const sh = V.map((p) => floorShadow(p, L)), h = hull(sh);
  assert(h.length === 4, "face-on: the outline is a square");
  near(Math.abs(sh[7][0] / sh[3][0]), (8 / 3) / (8 / 5), 1e-12, "the near face's shadow is bigger: a square inside a square");
  // Corner up: the outline is a hexagon.
  const corner = rotate(rotate(identity(3), 0, 1, -Math.PI / 4), 0, 2, Math.atan(Math.SQRT2));
  const top = apply(corner, [1, 1, 1]);
  near(top[0], 0, 1e-12, "the body diagonal points up (x)"); near(top[1], 0, 1e-12, "(y)");
  const h6 = hull(cubeVerts(3).map((p) => { const q = apply(corner, p); return floorShadow([q[0], q[1], q[2] + 4], L); }));
  assert(h6.length === 6, "corner-up: the outline is a hexagon (" + h6.length + ")");
});

test("hyper: nets fold into the cube and unfold flat (Dalí's cross)", () => {
  [3, 4].forEach((n) => {
    const folded = unfold(n, 0), V = cubeVerts(n), C = cells(n);
    folded.forEach((c, i) => c.pts.forEach((p, j) => near(dist(p, V[C[i].verts[j]]), 0, 1e-12, "f = 0 is the " + n + "-cube")));
    const flat = unfold(n, 1);
    flat.forEach((c) => c.pts.forEach((p) => near(p[n - 1], -1, 1e-12, "f = 1: everything lies at last = −1")));
    flat.forEach((c) => c.edges.forEach(([a, b]) => near(dist(c.pts[a], c.pts[b]), 2, 1e-12, "cells keep their shape")));
    [0.3, 0.7].forEach((f) => unfold(n, f).forEach((c) => c.edges.forEach(([a, b]) => near(dist(c.pts[a], c.pts[b]), 2, 1e-12, "rigid while folding"))));
    // Flat cells don't overlap: their centres are 2 apart at least.
    const ctr = flat.map((c) => c.pts[0].map((_, k) => c.pts.reduce((s, p) => s + p[k], 0) / c.pts.length));
    for (let i = 0; i < ctr.length; i++) for (let j = i + 1; j < ctr.length; j++) assert(dist(ctr[i], ctr[j]) > 1.99, "cells apart in the net");
  });
  // The tesseract's net is Dalí's cross: a column of 4 cubes along y, and 4 more round the second.
  const ys = unfold(4, 1).map((c) => Math.round(c.pts.reduce((s, p) => s + p[1], 0) / 8)).sort((a, b) => a - b);
  assert(JSON.stringify(ys) === JSON.stringify([-4, -2, 0, 0, 0, 0, 0, 2]), "column along y: " + ys.join(","));
});

test("hyper: squares", async () => {
  const { squares, cellSquares, cubeVerts } = await import("../core/hyper.js");
  assert(squares(4).length === 24 && squares(3).length === 6, "24 squares in a tesseract, 6 in a cube");
  const V = cubeVerts(4);
  squares(4).forEach((s) => { for (let i = 0; i < 4; i++) near(dist(V[s.quad[i]], V[s.quad[(i + 1) % 4]]), 2, 1e-12, "quads go round the square"); });
  assert(cellSquares(4, 3, -1).length === 6, "a cell of the tesseract has 6 squares");
});
