import { test, assert, near } from "./harness.js";
import { volume, levelFor, volumeAt, surfaceRadius, pour, displaced, leftAfterSplash, surface, mL, fmtPours } from "../core/archimedes.js";

const r = 0.05;

test("archimedes: cone : sphere : cylinder = 1 : 2 : 3", () => {
  near(mL(volume("cone", r)), 261.8, 0.1, "cone 262 mL");
  near(mL(volume("sphere", r)), 523.6, 0.1, "sphere 524 mL");
  near(mL(volume("cylinder", r)), 785.4, 0.1, "cylinder 785 mL");
  near(volume("cylinder", r) / volume("cone", r), 3, 1e-12, "3 cones fill the cylinder");
  near(volume("cylinder", r) / volume("sphere", r), 1.5, 1e-12, "1½ spheres fill it");
  near(volume("sphere", r) + volume("cone", r), volume("cylinder", r), 1e-15, "sphere + cone = cylinder");
  near(surface("sphere", r) / surface("cylinder", r), 2 / 3, 1e-12, "the sphere's skin is 2/3 of the cylinder's too");
});

test("archimedes: water levels", () => {
  ["cone", "sphere", "cylinder"].forEach((k) => {
    near(levelFor(k, r, 0), 0, 1e-12, k + " empty");
    near(levelFor(k, r, volume(k, r)), 2 * r, 1e-6, k + " full to the brim (to a micrometre)");
    [0.1, 0.37, 0.5, 0.9].forEach((f) => near(volumeAt(k, r, levelFor(k, r, f * volume(k, r))), f * volume(k, r), 1e-12, k + " level ↔ volume at " + f));
  });
  near(levelFor("sphere", r, volume("sphere", r) / 2), r, 1e-9, "a half-full sphere is filled to its middle");
  near(levelFor("cylinder", r, volume("cone", r)), 2 * r / 3, 1e-12, "one cone fills a third of the cylinder");
  near(levelFor("cone", r, volume("cone", r) / 8), r, 1e-9, "half the cone's height holds only 1/8 of it");
  near(surfaceRadius("sphere", r, r), r, 1e-12, "widest in the middle");
  near(surfaceRadius("cone", r, 2 * r), r, 1e-12, "the cone's rim");
});

test("archimedes: pouring, 3 cones and 1½ spheres", () => {
  const cyl = volume("cylinder", r);
  let w = 0, n = 0;
  while (w < cyl * (1 - 1e-9)) { const p = pour(volume("cone", r), w, cyl); w = p.to; n += p.moved / volume("cone", r); }
  near(n, 3, 1e-9, "three cone-fuls");
  w = 0; n = 0; let left = 0;
  for (let i = 0; i < 2; i++) { const p = pour(volume("sphere", r), w, cyl); w = p.to; n += p.moved / volume("sphere", r); left = p.from; }
  near(n, 1.5, 1e-9, "one and a half spheres");
  near(left, volume("sphere", r) / 2, 1e-15, "half the second sphere is left");
  assert(pour(1, 0.5, 1).full && !pour(0.2, 0.5, 1).full, "full when it's full");
  assert(fmtPours(3) === "3" && fmtPours(1.5) === "1½" && fmtPours(0.5) === "½", "friendly numbers");
});

test("archimedes: the splash leaves exactly one cone", () => {
  near(displaced(r, 2 * r), volume("sphere", r), 1e-15, "the whole ball pushes out its own volume");
  near(displaced(r, r), volume("sphere", r) / 2, 1e-15, "halfway in: half");
  near(leftAfterSplash(r), volume("cone", r), 1e-15, "what's left is a cone's worth");
  near(levelFor("cylinder", r, leftAfterSplash(r)), 2 * r / 3, 1e-12, "a third of the way up");
});
