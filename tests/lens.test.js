import { test, assert, near } from "./harness.js";
import {
  NEAR_POINT, systemMatrix, traceRay, raysToEye, images, view, preset, PRESETS, checkChallenges, LENS_KINDS, lensKind
} from "../core/lens.js";

test("lens: no lenses looks the same size, upright and sharp", () => {
  const v = view([], 1);
  near(v.M, 1, 1e-12, "M"); assert(v.upright && v.sharp, "upright, sharp");
  near(v.V, -1, 1e-12, "light from 1 m away: −1 dioptre");
  assert(!view([], 0.1).sharp && view([], 0.1).reason === "tooClose", "10 cm away: too close to focus");
});

test("lens: the matrix has det 1 and a lens at the eye changes nothing about size", () => {
  const S = systemMatrix([{ x: 0.3, f: 0.1 }, { x: 0.7, f: -0.25 }], 1);
  near(S[0][0] * S[1][1] - S[0][1] * S[1][0], 1, 1e-12, "det");
  near(view([{ x: 1, f: 0.1 }], 1).M, 1, 1e-12, "a lens right at the eye: same size (only the focus changes)");
});

test("lens: the lens formula, lens by lens", () => {
  // Object 30 cm in front of a +10 cm lens: real image 15 cm behind it, half as tall, upside down.
  const im = images([{ x: 0.3, f: 0.1 }], 1)[0];
  near(im.v, 0.15, 1e-12, "v"); near(im.x, 0.45, 1e-12, "x"); near(im.m, -0.5, 1e-12, "m"); assert(im.real, "real");
  // Inside the focal length: a virtual, upright, bigger image on the object's side.
  const m2 = images([{ x: 0.08, f: 0.1 }], 1)[0];
  near(m2.v, -0.4, 1e-12, "v virtual"); near(m2.m, 5, 1e-12, "5× tall"); assert(!m2.real, "virtual");
  // At the focal point: parallel light (image at infinity), and the next lens images it at its own focus.
  const two = images([{ x: 0.1, f: 0.1 }, { x: 0.5, f: 0.2 }], 1);
  assert(two[0].inf, "at infinity"); near(two[1].x, 0.7, 1e-12, "second lens focuses it at f");
});

test("lens: the matrix agrees with the lens formula", () => {
  // The real image of the first lens, seen from the eye: the eye sees it at L − x.
  const lenses = [{ x: 0.3, f: 0.1 }], L = 1, v = view(lenses, L), im = images(lenses, L)[0];
  near(v.dist, L - im.x, 1e-9, "the image is where the formula says");
  // Apparent size = image height ÷ its distance, compared with h ÷ L.
  near(v.M, (im.m / (L - im.x)) / (1 / L), 1e-9, "M from the image");
  assert(!v.upright, "upside down");
});

test("lens: rays from the tip reach the eye where asked", () => {
  const lenses = [{ x: 0.2, f: 0.1 }, { x: 0.5, f: -0.1 }];
  raysToEye(lenses, 0.8, 1, [-0.1, 0, 0.1]).forEach((r, i) => near(r.pts[r.pts.length - 1][1], [-0.1, 0, 0.1][i], 1e-9, "ray " + i));
  const t = traceRay([{ x: 0.1, f: 0.1 }], 1, 0, 1);
  near(t.pts[1][1], 0.1, 1e-12, "at the lens"); near(t.u, 0, 1e-12, "from the focal point: parallel after");
});

test("lens: blurry when the light meets behind the eye, or the image is too close", () => {
  const behind = view([{ x: 0.5, f: 0.4 }], 1);          // real image at 2.5 m: beyond the eye
  assert(!behind.sharp && behind.reason === "behindEye", "behind: " + behind.reason);
  const close = view([{ x: 0.3, f: 0.1 }], 0.5);         // real image 5 cm in front of the eye
  assert(!close.sharp && close.reason === "tooClose", "too close: " + close.reason);
  near(close.dist, 0.05, 1e-9, "5 cm");
  assert(view([{ x: 0.3, f: 0.1 }], 0.8).sharp, "35 cm away: sharp");
  near(-1 / NEAR_POINT, -4, 1e-12, "near point 25 cm = −4 D");
});

test("lens: the magnifying glass preset", () => {
  const p = preset("magnifier"), v = view(p.lenses, p.L);
  assert(v.sharp && v.upright, "sharp and upright");
  near(v.M, 5 / 0.62 * 0.3, 1e-9, "5× tall image, 62 cm from the eye, vs 30 cm");
  assert(checkChallenges(v).indexOf("bigger") >= 0, "solves 'bigger'");
});

test("lens: Kepler's telescope: upside down, about f1/f2 = 10× ", () => {
  const p = preset("kepler"), v = view(p.lenses, p.L);
  near(v.V, 0, 1e-9, "parallel light: a relaxed eye");
  assert(v.sharp && !v.upright, "sharp, upside down");
  assert(v.M < -10 && v.M > -13, "about −11 for an object 5 m away: " + v.M);
  assert(checkChallenges(v).indexOf("ten") >= 0 && checkChallenges(v).indexOf("flip") >= 0, "10× and flipped");
});

test("lens: Galileo's telescope: upright, about 5×", () => {
  const p = preset("galileo"), v = view(p.lenses, p.L);
  near(v.V, 0, 1e-9, "parallel light");
  assert(v.sharp && v.upright && v.M > 5 && v.M < 6.5, "upright ~5×: " + v.M);
  assert(checkChallenges(v).indexOf("galileo") >= 0, "solves the two-lens upright challenge");
});

test("lens: the microscope: two convex lenses, upside down, 30×", () => {
  const p = preset("microscope"), v = view(p.lenses, p.L);
  near(images(p.lenses, p.L)[0].m, -5, 1e-9, "front lens: 5× real image");
  near(v.V, 0, 1e-9, "eyepiece holds it at its focus");
  near(v.M, -30, 1e-6, "5 × (60 cm ÷ 10 cm)");
});

test("lens: concave lenses make things look smaller; challenges need a sharp picture", () => {
  const v = view([{ x: 0.5, f: -0.1 }], 1);
  assert(v.upright && v.M < 0.7 && v.sharp, "smaller, upright: " + v.M);
  assert(checkChallenges(v).indexOf("smaller") >= 0, "solves 'smaller'");
  assert(checkChallenges(view([{ x: 0.5, f: 0.4 }], 1)).length === 0, "blurry: no challenge");
  assert(PRESETS.every((p) => preset(p.id)), "every preset is defined");
  assert(LENS_KINDS.length === 6 && lensKind("n10").f === -0.1, "six lenses in the tray");
});
