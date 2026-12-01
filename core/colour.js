/**
 * Colours of light. A camera, like your eye, has three kinds of sensor: red,
 * green and blue. From how much each sees (sRGB), the colour's place on the
 * CIE 1931 chart (Wright and Guild's colour matching), and from there its
 * dominant wavelength: the rainbow colour it looks like, found by drawing a
 * line from white through the colour to the edge of the chart (the rainbow).
 * Some colours land on the straight edge between red and violet instead:
 * purples, pinks and magentas are in no rainbow; your brain makes them from
 * red and blue together.
 * Mixing: lights add (red + green = yellow); paints, inks and filters each
 * take some light away, so their mix keeps only what both let through
 * (yellow × cyan = green). No DOM.
 * @module core/colour
 */

/* The rainbow on the CIE 1931 chart: wavelength (nm) → chromaticity x, y. */
export var LOCUS = [
  [380, 0.1741, 0.0050], [400, 0.1733, 0.0048], [420, 0.1714, 0.0051], [440, 0.1644, 0.0109], [450, 0.1566, 0.0177],
  [460, 0.1440, 0.0297], [470, 0.1241, 0.0578], [475, 0.1096, 0.0868], [480, 0.0913, 0.1327], [485, 0.0687, 0.2007],
  [490, 0.0454, 0.2950], [495, 0.0235, 0.4127], [500, 0.0082, 0.5384], [505, 0.0039, 0.6548], [510, 0.0139, 0.7502],
  [515, 0.0389, 0.8120], [520, 0.0743, 0.8338], [525, 0.1142, 0.8262], [530, 0.1547, 0.8059], [535, 0.1929, 0.7816],
  [540, 0.2296, 0.7543], [545, 0.2658, 0.7243], [550, 0.3016, 0.6923], [555, 0.3373, 0.6589], [560, 0.3731, 0.6245],
  [565, 0.4087, 0.5896], [570, 0.4441, 0.5547], [575, 0.4788, 0.5202], [580, 0.5125, 0.4866], [585, 0.5448, 0.4544],
  [590, 0.5752, 0.4242], [595, 0.6029, 0.3965], [600, 0.6270, 0.3725], [605, 0.6482, 0.3514], [610, 0.6658, 0.3340],
  [620, 0.6915, 0.3083], [630, 0.7079, 0.2920], [640, 0.7190, 0.2809], [650, 0.7260, 0.2740], [660, 0.7300, 0.2700],
  [680, 0.7334, 0.2666], [700, 0.7347, 0.2653]
];
export var WHITE = { x: 0.3127, y: 0.3290 };       // daylight white (D65), the white of screens and cameras

/* sRGB (0…255) ⇄ linear light (0…1). */
export function toLinear(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
export function toSrgb(l) { l = Math.max(0, Math.min(1, l)); return Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * Math.pow(l, 1 / 2.4) - 0.055)); }
export function linear(rgb) { return [toLinear(rgb[0]), toLinear(rgb[1]), toLinear(rgb[2])]; }
export function srgb(lin) { return [toSrgb(lin[0]), toSrgb(lin[1]), toSrgb(lin[2])]; }

/* sRGB → CIE XYZ (D65), and → chromaticity x, y. */
export function xyz(rgb) {
  var l = linear(rgb);
  return [0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2], 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2], 0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]];
}
export function chroma(rgb) { var X = xyz(rgb), s = X[0] + X[1] + X[2]; return s > 0 ? { x: X[0] / s, y: X[1] / s, Y: X[1] } : { x: WHITE.x, y: WHITE.y, Y: 0 }; }

/* CIE L*a*b*, and how different two colours look (ΔE 1976: about 2 is just noticeable). */
export function lab(rgb) {
  var X = xyz(rgb), w = [0.95047, 1, 1.08883], f = function(t) { return t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116; };
  var fx = f(X[0] / w[0]), fy = f(X[1] / w[1]), fz = f(X[2] / w[2]);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
export function deltaE(a, b) { var p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }

/* Hue (0…360°), saturation and value (0…1). */
export function hsv(rgb) {
  var r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h: h, s: mx ? d / mx : 0, v: mx };
}

/* Where the ray from (px, py) in direction (dx, dy) crosses segment a–b: {t, u} or null. */
function cross(px, py, dx, dy, ax, ay, bx, by) {
  var ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-12) return null;
  var t = ((ax - px) * ey - (ay - py) * ex) / den, u = ((ax - px) * dy - (ay - py) * dx) / den;
  return t > 0 && u >= 0 && u <= 1 ? { t: t, u: u } : null;
}
/* The rainbow colour along a ray from white: {nm, t} or {purple: true, t}. */
function hitEdge(dx, dy) {
  for (var i = 0; i < LOCUS.length - 1; i++) {
    var a = LOCUS[i], b = LOCUS[i + 1], h = cross(WHITE.x, WHITE.y, dx, dy, a[1], a[2], b[1], b[2]);
    if (h) return { nm: a[0] + h.u * (b[0] - a[0]), t: h.t };
  }
  var r = LOCUS[LOCUS.length - 1], v = LOCUS[0], hp = cross(WHITE.x, WHITE.y, dx, dy, r[1], r[2], v[1], v[2]);
  return hp ? { purple: true, t: hp.t, u: hp.u } : null;
}

/**
 * The rainbow colour a colour looks like: {spectral: true, nm, purity} or,
 * for purples, {spectral: false, complement (nm), purity}. purity: 0 for
 * white or grey, 1 for pure rainbow light. Null for black.
 */
export function dominant(rgb) {
  var c = chroma(rgb);
  if (c.Y < 0.002) return null;
  var dx = c.x - WHITE.x, dy = c.y - WHITE.y, d = Math.hypot(dx, dy);
  if (d < 1e-6) return { spectral: true, nm: null, purity: 0 };
  var e = hitEdge(dx, dy);
  if (!e) return { spectral: true, nm: null, purity: 0 };
  if (!e.purple) return { spectral: true, nm: e.nm, purity: Math.min(1, 1 / e.t) };
  var comp = hitEdge(-dx, -dy);
  return { spectral: false, complement: comp && !comp.purple ? comp.nm : null, purity: Math.min(1, 1 / e.t) };
}

/* A rainbow colour as sRGB, to draw it (Dan Bruton's approximation, dimmer at the ends where the eye is weak). */
export function spectrumRgb(nm) {
  var r = 0, g = 0, b = 0;
  if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else if (nm <= 780) r = 1;
  var k = nm < 420 ? 0.3 + 0.7 * (nm - 380) / 40 : nm > 700 ? 0.3 + 0.7 * (780 - nm) / 80 : 1;
  return [r, g, b].map(function(v) { return Math.round(255 * Math.pow(Math.max(0, v * k), 0.8)); });
}

/* A plain name for a colour. */
export function colourName(rgb) {
  var s = hsv(rgb), h = s.h, l = lab(rgb)[0];
  if (s.v < 0.16 || l < 12) return "black";
  if (s.s < 0.16) return l > 85 ? "white" : "grey";
  if (h >= 15 && h < 45 && s.v < 0.62) return "brown";
  var names = [[10, "red"], [40, "orange"], [65, "yellow"], [80, "yellow-green"], [160, "green"], [195, "cyan"], [250, "blue"], [280, "violet"], [320, "purple"], [345, "pink"], [360, "red"]];
  for (var i = 0; i < names.length; i++) if (h < names[i][0]) {
    var n = names[i][1];
    if ((n === "pink" || n === "purple") && h >= 290 && s.s > 0.7 && s.v > 0.7) return "magenta";
    if (n === "red" && s.s < 0.45 && s.v > 0.7) return "pink";
    return n;
  }
  return "red";
}

/* Mixing two colours. Lights add their light; filters (inks, paints, highlighters) multiply what each lets through. */
export function mixLight(a, b) { var p = linear(a), q = linear(b); return srgb([p[0] + q[0], p[1] + q[1], p[2] + q[2]]); }
export function mixFilters(a, b) { var p = linear(a), q = linear(b); return srgb([p[0] * q[0], p[1] * q[1], p[2] * q[2]]); }
/*
 * On paper: inks a and b and the plain paper w, as the camera saw them. Each
 * ink lets through a fraction of each colour (a ÷ w); both together, the
 * product. Returns what the overlap should look like if inks act as filters,
 * and if they acted like lights (adding what each adds to black).
 */
export function predictOverlap(a, b, w) {
  var A = linear(a), B = linear(b), Wp = linear(w), filt = [], light = [];
  for (var i = 0; i < 3; i++) {
    var wi = Math.max(1e-4, Wp[i]);
    filt.push(wi * (A[i] / wi) * (B[i] / wi));
    light.push(A[i] + B[i]);
  }
  return { filters: srgb(filt), light: srgb(light) };
}

/* A wave's length drawn magnified: pixels for a wavelength (nm) at a magnification, with 37.8 px to a cm. */
export function magnifiedPx(nm, times) { return nm * 1e-9 * times * 100 * 37.8; }
/* The frequency of light (THz) of a wavelength (nm): c = f × λ. */
export function frequencyTHz(nm) { return 299792.458 / nm; }
