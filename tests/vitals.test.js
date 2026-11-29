import { test, assert, near } from "./harness.js";
import { resample, pos, rhythm, heartRate, breathRate, skinPatches, patchColour, chestPatch, patchShift, countJumps } from "../core/vitals.js";

// A random generator that repeats.
const rng = (s) => () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };

/* A face's colour over time: skin, a pulse in the green (blood soaks up green), light flicker and noise. */
function skin(bpm, secs, fs, opts = {}) {
  const R = rng(5), out = [];
  for (let i = 0; i < secs * fs; i++) {
    const t = i / fs, pulse = Math.sin(2 * Math.PI * bpm / 60 * t) + 0.3 * Math.sin(4 * Math.PI * bpm / 60 * t);
    const light = 1 + (opts.flicker || 0) * Math.sin(2 * Math.PI * 0.3 * t) + 0.02 * t / secs;     // the room light changing
    const a = opts.amp == null ? 0.004 : opts.amp;
    out.push([180 * light * (1 - a * 0.3 * pulse), 130 * light * (1 - a * pulse), 110 * light * (1 - a * 0.5 * pulse)].map((v) => v + (R() - 0.5) * (opts.noise || 0.4)));
  }
  return out;
}

test("vitals: resampling uneven frames", () => {
  const s = [{ t: 0, v: 0 }, { t: 0.04, v: 4 }, { t: 0.1, v: 10 }, { t: 0.2, v: 20 }];
  const r = resample(s, 20, 0, 0.2);
  assert(r.length === 5, "5 samples");
  r.forEach((v, i) => near(v, i * 5, 1e-9, "a straight line through them"));
  near(resample([{ t: 0, v: [0, 2] }, { t: 1, v: [10, 4] }], 2, 0, 1)[1][0], 5, 1e-9, "colours too");
});

test("vitals: the heart rate from a face's colour", () => {
  [55, 72, 96, 130].forEach((bpm) => {
    const r = heartRate(skin(bpm, 12, 30), 30);
    near(r.bpm, bpm, 3, bpm + " bpm");
    assert(r.quality > 0.4, bpm + " bpm: a clear rhythm (" + r.quality.toFixed(2) + ")");
  });
  const f = heartRate(skin(80, 12, 30, { flicker: 0.05 }), 30);
  near(f.bpm, 80, 3, "with the room light wobbling 5%: still 80");
  const none = heartRate(skin(80, 12, 30, { amp: 0, noise: 2 }), 30);
  assert(none.quality < 0.3, "no pulse, only noise: not a clear rhythm (" + none.quality.toFixed(2) + ")");
});

test("vitals: the breathing rate from the chest moving", () => {
  [8, 15, 24].forEach((per) => {
    const R = rng(3), y = Array.from({ length: 30 * 30 }, (_, i) => 1.5 * Math.sin(2 * Math.PI * per / 60 * i / 30) + i * 0.002 + (R() - 0.5) * 0.8);
    const r = breathRate(y, 30);
    near(r.perMin, per, 1, per + " breaths a minute");
    assert(r.quality > 0.4, "clear (" + r.quality.toFixed(2) + ")");
  });
});

test("vitals: where the skin and chest are", () => {
  const lm = []; lm[0] = { x: 100, y: 120 }; lm[2] = { x: 120, y: 100 }; lm[5] = { x: 80, y: 100 }; lm[11] = { x: 160, y: 220 }; lm[12] = { x: 40, y: 220 };
  const p = skinPatches(lm);
  assert(p.length === 3 && p[0].y + p[0].h < 100 && p[1].y > 100 && p[2].y > 100, "forehead above the eyes, cheeks below");
  const c = chestPatch(lm);
  assert(c.y < 220 && c.y + c.h > 260 && Math.abs(c.x + c.w / 2 - 100) < 1, "the chest below the shoulders, in the middle");
  // The average colour of a patch.
  const w = 50, h = 50, img = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { img[i * 4] = 200; img[i * 4 + 1] = 150; img[i * 4 + 2] = 120; img[i * 4 + 3] = 255; }
  const pc = patchColour(img, w, h, [{ x: 10, y: 10, w: 10, h: 10 }]);
  assert(pc.n === 100 && pc.rgb[0] === 200 && pc.rgb[1] === 150, "skin colour");
});

test("vitals: following the chest move", () => {
  const w = 120, h = 100, R = rng(7), a = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = 128 + 60 * Math.sin(x * 0.35 + Math.sin(y * 0.2) * 2) * Math.cos(y * 0.3);
  const b = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 0; x < w; x++) b[y * w + x] = a[y * w + x] * 0.7 + a[(y - 1) * w + x] * 0.3;     // moved down 0.3 px
  const s = patchShift(a, b, w, h, { x: 10, y: 10, w: 90, h: 70 });
  near(s.dy, 0.3, 0.06, "down 0.3 px"); near(s.dx, 0, 0.05, "not sideways");
  assert(patchShift(new Float32Array(w * h).fill(100), new Float32Array(w * h).fill(100), w, h, { x: 10, y: 10, w: 50, h: 50 }) === null, "a plain shirt: can't tell");
});

test("vitals: counting star jumps", () => {
  const pose = (up) => { const lm = []; lm[2] = { x: 110, y: 100 }; lm[5] = { x: 90, y: 100 }; lm[11] = { x: 140, y: 160 }; lm[12] = { x: 60, y: 160 }; lm[15] = { x: 180, y: up ? 60 : 260 }; lm[16] = { x: 20, y: up ? 60 : 260 }; return lm; };
  let s = null;
  for (let i = 0; i < 5; i++) { s = countJumps(s, pose(true)); s = countJumps(s, pose(true)); s = countJumps(s, pose(false)); }
  assert(s.count === 5, "5 jumps, got " + s.count);
  s = countJumps(s, pose(false));
  assert(s.count === 5, "standing still doesn't count");
});
