import { test, assert } from "./harness.js";
import { dominant, chroma, lab, deltaE, hsv, colourName, mixLight, mixFilters, predictOverlap, spectrumRgb, toLinear, toSrgb, magnifiedPx, frequencyTHz, LOCUS } from "../core/colour.js";

const near = (a, b, tol) => Math.abs(a - b) <= tol;

test("colour: the rainbow colour each screen colour looks like", () => {
  const want = [[[255, 0, 0], 611, 4], [[255, 128, 0], 594, 4], [[255, 255, 0], 571, 3], [[0, 255, 0], 549, 4], [[0, 255, 255], 491, 3], [[0, 0, 255], 465, 4]];
  want.forEach(([rgb, nm, tol]) => {
    const d = dominant(rgb);
    assert(d.spectral && near(d.nm, nm, tol), rgb + " → " + (d.nm && d.nm.toFixed(1)) + " nm, expected about " + nm);
  });
  assert(dominant([255, 0, 0]).purity > 0.9, "screen red is nearly pure");
  const pastel = dominant([255, 200, 200]);
  assert(pastel.purity < 0.35, "pale pink is mostly white: purity " + pastel.purity.toFixed(2));
});

test("colour: purples and pinks are in no rainbow", () => {
  [[255, 0, 255], [160, 32, 240], [255, 105, 180]].forEach((rgb) => {
    const d = dominant(rgb);
    assert(d && !d.spectral, rgb + ": not in the rainbow");
    assert(d.complement > 490 && d.complement < 570, rgb + ": its opposite is a green, " + (d.complement && d.complement.toFixed(0)));
  });
  assert(dominant([0, 0, 0]) === null, "black: no colour at all");
  const g = dominant([128, 128, 128]);
  assert(g.purity < 0.01, "grey: no main colour");
});

test("colour: numbers and names", () => {
  assert(near(toLinear(toSrgb(0.5) ), 0.5, 0.003) && toSrgb(1) === 255 && toSrgb(0) === 0, "sRGB there and back");
  const w = chroma([255, 255, 255]);
  assert(near(w.x, 0.3127, 0.001) && near(w.y, 0.329, 0.001), "white is daylight white");
  assert(near(lab([255, 255, 255])[0], 100, 0.1) && near(lab([0, 0, 0])[0], 0, 0.1), "white L* 100, black 0");
  assert(deltaE([200, 30, 30], [200, 30, 30]) === 0 && deltaE([200, 30, 30], [30, 200, 30]) > 100, "ΔE");
  assert(near(hsv([255, 255, 0]).h, 60, 0.01) && hsv([0, 0, 255]).h === 240, "hues");
  const names = { "255,0,0": "red", "255,140,0": "orange", "255,230,0": "yellow", "20,180,40": "green", "0,200,220": "cyan", "20,40,230": "blue", "150,40,200": "purple", "255,0,255": "magenta", "255,150,170": "pink", "120,70,30": "brown", "250,250,250": "white", "128,128,128": "grey", "10,10,10": "black" };
  Object.keys(names).forEach((k) => { const n = colourName(k.split(",").map(Number)); assert(n === names[k], k + " is " + names[k] + ", not " + n); });
});

test("colour: lights add, filters take away", () => {
  assert(mixLight([255, 0, 0], [0, 255, 0]).join() === "255,255,0", "red + green light = yellow");
  assert(mixLight(mixLight([255, 0, 0], [0, 255, 0]), [0, 0, 255]).join() === "255,255,255", "red + green + blue light = white");
  assert(mixLight([255, 255, 0], [0, 0, 255]).join() === "255,255,255", "yellow + blue light = white");
  assert(mixFilters([255, 255, 0], [0, 255, 255]).join() === "0,255,0", "yellow × cyan filters = green");
  assert(mixFilters([255, 255, 0], [0, 0, 255]).join() === "0,0,0", "yellow × blue filters = black");
  // Highlighters on slightly grey paper, as a camera sees them.
  const paper = [230, 230, 230], yellow = [230, 225, 60], cyan = [60, 200, 225];
  const p = predictOverlap(yellow, cyan, paper);
  assert(p.filters[1] > 150 && p.filters[1] > p.filters[0] + 100 && p.filters[1] > p.filters[2] + 100 && colourName(p.filters) === "green", "yellow over cyan ink: green " + p.filters);
  assert(p.light.every((v) => v > 200), "as lights they'd add up to near white: " + p.light);
});

test("colour: drawing the rainbow and its waves", () => {
  assert(spectrumRgb(650)[0] === 255 && spectrumRgb(650)[2] === 0, "650 nm is red");
  assert(spectrumRgb(530)[1] === 255, "530 nm is green");
  assert(spectrumRgb(450)[2] === 255 && spectrumRgb(450)[0] === 0, "450 nm is blue");
  assert(near(magnifiedPx(650, 50000), 122.85, 0.01), "650 nm × 50 000 = 3.25 cm = 123 px");
  assert(near(frequencyTHz(500), 599.6, 0.1), "500 nm light: 600 THz");
  for (let i = 1; i < LOCUS.length; i++) assert(LOCUS[i][0] > LOCUS[i - 1][0], "the rainbow's in order");
});
