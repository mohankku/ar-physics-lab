import { test, assert, near } from "./harness.js";
import { fallDistance, fallTime, makePinch, stats, breakdown, decisionTime, randomWait, compare, abbaOrder } from "../core/reaction.js";

test("reaction: a falling ruler times you", () => {
  near(fallTime(0.2), 0.2019, 0.0005, "20 cm → 0.20 s");
  near(fallTime(0.05), 0.101, 0.001, "5 cm → 0.10 s");
  near(fallDistance(fallTime(0.37)), 0.37, 1e-12, "the two undo each other");
  near(fallTime(1), 0.4515, 0.0005, "a whole metre: under half a second");
  assert(fallTime(-1) === 0, "no negative falls");
});

test("reaction: when a pinch shuts, between frames", () => {
  const p = makePinch(0.35, 0.6);
  assert(p.update(0.2, 0).event === null, "shut to start with: not ready");
  assert(p.update(0.9, 33).event === "open", "opens: ready");
  assert(p.update(0.85, 66).event === null, "stays open");
  const r = p.update(0.15, 100);
  assert(r.event === "shut", "shuts");
  near(r.at, 66 + 34 * (0.85 - 0.475) / (0.85 - 0.15), 1e-9, "the moment it passed halfway, between the frames");
  assert(p.update(0.1, 133).event === null, "staying shut isn't another pinch");
  assert(p.update(NaN, 166).event === null, "no hand: nothing");
});

test("reaction: averages and where the time goes", () => {
  const s = stats([0.2, 0.25, 0.15]);
  near(s.mean, 0.2, 1e-12, "average"); near(s.best, 0.15, 1e-12, "best"); assert(s.n === 3, "three");
  assert(stats([]).mean === null, "none yet");
  const b = breakdown(200, "see", 150);
  near(b.parts.reduce((a, p) => a + p.ms, 0), 200, 1e-9, "the parts add up");
  near(b.nerveMs, 15, 1e-9, "0.9 m of nerve at 60 m/s: 15 ms");
  assert(b.brainShare > 0.5, "most of it is the brain");
  assert(breakdown(150, "hear", 150).parts[0].ms < b.parts[0].ms, "the ear is quicker than the eye");
  assert(breakdown(50, "see", 150).parts[2].ms === 0, "never a negative brain");
  near(decisionTime(210, 320), 110, 1e-9, "choosing took 110 ms");
  const w = randomWait(() => 0.5, 1, 3); near(w, 2, 1e-12, "a random wait in range");
});

test("reaction: comparing two conditions fairly", () => {
  const o = abbaOrder(10);
  assert(o.length === 20 && o.filter((x) => x === 0).length === 10, "10 of each");
  assert(o.slice(0, 8).join("") === "01100110", "A B B A blocks");
  const a = [0.20, 0.22, 0.21, 0.19, 0.23, 0.20, 0.21, 0.22, 0.20, 0.21], b = a.map((x) => x - 0.03);
  const c = compare(a, b);
  near(c.diff, -0.03, 1e-12, "B 30 ms faster"); assert(c.clear, "a clear difference (" + (c.diff / c.se).toFixed(1) + " standard errors)");
  const noisy = [0.15, 0.30, 0.18, 0.27, 0.21, 0.25, 0.16, 0.29, 0.20, 0.24], c2 = compare(noisy, noisy.map((x) => x - 0.01));
  assert(!c2.clear, "10 ms in a lot of wobble: too close to call");
  assert(compare([0.2], [0.3]).diff === null, "one trial each: can't tell");
});
