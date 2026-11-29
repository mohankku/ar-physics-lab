import { test, assert, near } from "./harness.js";
import { setupCheck, dotPattern, paintDots, blur3, warp, flowGrid, removeGlobal, noiseModel, addNoise, thresholds, airStats, refractivity, airDensity, rng } from "../core/schlieren.js";

const W = 160, H = 120, B = 12;
const base = () => blur3(paintDots(W, H, dotPattern(W, H, 2.2, 3)), W, H);

test("schlieren: measures a known sub-pixel shift of the dots", () => {
  const ref = base();
  [[0.3, 0], [0, -0.4], [0.25, 0.2]].forEach(([sx, sy]) => {
    const cur = warp(ref, W, H, () => [sx, sy]), g = flowGrid(ref, cur, W, H, B);
    let mx = 0, my = 0, n = 0;
    for (let k = 0; k < g.dx.length; k++) if (!g.weak[k]) { mx += g.dx[k]; my += g.dy[k]; n++; }
    assert(n > g.dx.length * 0.8, "most blocks have enough dots: " + n);
    near(mx / n, sx, 0.06, "dx " + sx); near(my / n, sy, 0.06, "dy " + sy);
  });
});

test("schlieren: the camera wobbling is taken away; a patch of 'air' stays", () => {
  const ref = base();
  // The whole picture moved by (0.2, 0.1), and a warm patch in the middle moved 0.5 px more, upward.
  const cur = warp(ref, W, H, (x, y) => { const d = Math.hypot(x - 80, y - 60); return [0.2, 0.1 - (d < 25 ? 0.5 : 0)]; });
  const g = flowGrid(ref, cur, W, H, B), glob = removeGlobal(g);
  near(glob.dx, 0.2, 0.06, "global dx"); near(glob.dy, 0.1, 0.08, "global dy");
  const thr = new Float32Array(g.dx.length).fill(0.15), s = airStats(g, thr);
  assert(s.area > 0.08 && s.area < 0.4, "the patch is part of the view: " + s.area.toFixed(2));
  near(s.cx, 0.5, 0.1, "centred across"); near(s.cy, 0.5, 0.12, "centred up and down");
  near(s.peak, 0.5, 0.15, "the patch moved about 0.5 px");
});

test("schlieren: noise sets the threshold; nothing there → no air", () => {
  const ref = base(), R = rng(9), model = noiseModel(Math.floor((W - 2) / B) * Math.floor((H - 2) / B));
  const raw = paintDots(W, H, dotPattern(W, H, 2.2, 3)), noisy = () => blur3(raw.map((v) => v + (R() - 0.5) * 6), W, H);
  let g;
  for (let i = 0; i < 8; i++) { g = flowGrid(ref, noisy(), W, H, B, g); removeGlobal(g); addNoise(model, g); }
  const thr = thresholds(model, 3, 0.03);
  assert(thr.every((t) => t >= 0.0299 && t < 0.3), "thresholds small but above zero: up to " + Math.max(...thr).toFixed(3));
  g = flowGrid(ref, noisy(), W, H, B, g); removeGlobal(g);
  assert(airStats(g, thr).area < 0.03, "plain noise isn't air");
});

test("schlieren: warm air is thinner and bends light less", () => {
  near(refractivity(0), 2.926e-4, 1e-7, "n − 1 at 0 °C");
  near(refractivity(30) / refractivity(0), 273.15 / 303.15, 1e-9, "30 °C warmer: about 10% less");
  near(airDensity(20), 1.204, 0.002, "air at 20 °C: 1.2 kg/m³");
  assert(airDensity(50) < airDensity(20), "warmer air is lighter, so it rises");
});

test("schlieren: the setup check: dots, sharp, still", () => {
  const ref = base(), g1 = flowGrid(ref, warp(ref, W, H, () => [0.05, 0]), W, H, B), c1 = setupCheck(g1, removeGlobal(g1));
  assert(c1.dots && c1.sharp && c1.still, "a sharp, still pattern passes: sharpness " + c1.sharpness.toFixed(0));
  const g2 = flowGrid(ref, warp(ref, W, H, () => [0.6, 0.3]), W, H, B), c2 = setupCheck(g2, removeGlobal(g2));
  assert(c2.dots && !c2.still, "the camera moving: not still (" + c2.motion.toFixed(2) + " px)");
  let soft = ref; for (let i = 0; i < 6; i++) soft = blur3(soft, W, H);
  const soft2 = soft.map((v) => 128 + (v - 128) * 0.25), g3 = flowGrid(soft2, soft2, W, H, B), c3 = setupCheck(g3, removeGlobal(g3));
  assert(!c3.sharp, "blurry, faint dots: not sharp (" + c3.sharpness.toFixed(0) + ")");
  const blank = new Float32Array(W * H).fill(200), g4 = flowGrid(blank, blank, W, H, B), c4 = setupCheck(g4, removeGlobal(g4));
  assert(!c4.dots && !c4.sharp, "a blank wall: no dots");
});
