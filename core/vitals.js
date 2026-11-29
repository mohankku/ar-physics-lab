/**
 * Your heart and breath, from a camera.
 *
 * Heart: every heartbeat pushes a little more blood into the skin, and blood
 * soaks up green light, so the face gets a tiny bit darker (about 0.1–1%) at
 * each beat. We average the colour of the forehead and cheeks in every frame
 * and pull the pulse out of it with POS ("plane orthogonal to skin", Wang,
 * den Brinker, Stuijk & de Haan, 2017), which cancels most changes of light
 * and small movements; then the strongest rhythm between 42 and 210 per
 * minute is the heart rate.
 * Breath: breathing lifts the chest and shoulders a little. We follow how far
 * the chest moves up and down, frame to frame, and find its rhythm between 6
 * and 40 breaths a minute.
 * Also: counting star jumps from body landmarks. No DOM.
 * @module core/vitals
 */

/* ---------- time series ---------- */
/* Samples {t (s), v (number or array)} → evenly spaced at fs Hz from t0 to t1, by straight lines between. */
export function resample(samples, fs, t0, t1) {
  var out = [], j = 0, n = Math.floor((t1 - t0) * fs) + 1;
  if (samples.length < 2) return out;
  for (var i = 0; i < n; i++) {
    var t = t0 + i / fs;
    while (j < samples.length - 2 && samples[j + 1].t < t) j++;
    var a = samples[j], b = samples[j + 1], k = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0;
    out.push(Array.isArray(a.v) ? a.v.map(function(x, c) { return x + (b.v[c] - x) * k; }) : a.v + (b.v - a.v) * k);
  }
  return out;
}
export function mean(x) { var s = 0; for (var i = 0; i < x.length; i++) s += x[i]; return x.length ? s / x.length : 0; }
export function std(x) { var m = mean(x), s = 0; for (var i = 0; i < x.length; i++) s += (x[i] - m) * (x[i] - m); return x.length ? Math.sqrt(s / x.length) : 0; }
/* Take away slow drift: subtract a moving average about `win` samples wide. */
export function detrend(x, win) {
  var h = Math.max(1, Math.floor(win / 2)), out = new Array(x.length), pre = [0];
  for (var i = 0; i < x.length; i++) pre.push(pre[i] + x[i]);
  for (var j = 0; j < x.length; j++) { var a = Math.max(0, j - h), b = Math.min(x.length, j + h + 1); out[j] = x[j] - (pre[b] - pre[a]) / (b - a); }
  return out;
}

/* ---------- the pulse from skin colour ---------- */
/**
 * POS: rgb = [[r, g, b], …] evenly sampled at fs. In each 1.6 s window, the
 * colours are divided by their average (so brightness doesn't matter), then
 * projected onto two directions that cancel the skin's own colour; mixing
 * the two by their spreads cancels most of the light flicker and movement.
 * The windows overlap and add up into one pulse signal.
 */
export function pos(rgb, fs) {
  var N = rgb.length, L = Math.max(4, Math.round(1.6 * fs)), H = new Array(N).fill(0);
  for (var n = 0; n + L <= N; n++) {
    var m = [0, 0, 0];
    for (var i = n; i < n + L; i++) for (var c = 0; c < 3; c++) m[c] += rgb[i][c] / L;
    if (!(m[0] > 0 && m[1] > 0 && m[2] > 0)) continue;
    var s1 = [], s2 = [];
    for (var k = n; k < n + L; k++) {
      var r = rgb[k][0] / m[0], g = rgb[k][1] / m[1], b = rgb[k][2] / m[2];
      s1.push(g - b); s2.push(-2 * r + g + b);
    }
    var a = std(s1) / (std(s2) || 1e-9), h = s1.map(function(v, q) { return v + a * s2[q]; }), hm = mean(h);
    for (var p = 0; p < L; p++) H[n + p] += h[p] - hm;
  }
  return H;
}

/* ---------- finding a rhythm ---------- */
/**
 * The strongest rhythm in x (sampled at fs) between fmin and fmax Hz, from
 * its power spectrum (Hann-windowed, checked every `step` Hz). Returns
 * {f (Hz), perMin, power, quality}: quality = the share of the band's power
 * near the peak (and its first overtone), 0 to 1. Noise ≈ 0.1; a clear rhythm 0.4 and up.
 */
export function rhythm(x, fs, fmin, fmax, step) {
  var N = x.length, w = new Array(N), m = mean(x);
  for (var i = 0; i < N; i++) w[i] = (x[i] - m) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / Math.max(1, N - 1)));
  var fs2 = [], P = [];
  for (var f = fmin; f <= fmax + 1e-9; f += step) {
    var re = 0, im = 0, wf = 2 * Math.PI * f / fs;
    for (var n = 0; n < N; n++) { re += w[n] * Math.cos(wf * n); im -= w[n] * Math.sin(wf * n); }
    fs2.push(f); P.push(re * re + im * im);
  }
  var best = 0;
  for (var j = 1; j < P.length; j++) if (P[j] > P[best]) best = j;
  // A finer peak: fit a parabola through the top three.
  var fpk = fs2[best];
  if (best > 0 && best < P.length - 1) { var a = P[best - 1], b = P[best], c = P[best + 1], d = a - 2 * b + c; if (d < 0) fpk += 0.5 * (a - c) / d * step; }
  var total = 0, near = 0, wid = Math.max(step * 1.5, 1.5 * fs / N);       // the peak's width: about 1.5 ÷ the window's length
  for (var k = 0; k < P.length; k++) { total += P[k]; if (Math.abs(fs2[k] - fpk) <= wid || Math.abs(fs2[k] - 2 * fpk) <= wid) near += P[k]; }
  return { f: fpk, perMin: fpk * 60, power: P[best], quality: total ? near / total : 0 };
}
/* Heart rate from evenly sampled skin colours: {bpm, quality, wave} (wave: the pulse signal, for drawing). */
export function heartRate(rgb, fs) {
  var h = pos(rgb, fs), r = rhythm(h, fs, 0.7, 3.5, 0.02);
  return { bpm: r.perMin, quality: r.quality, wave: h };
}
/* Breathing rate from an evenly sampled up-and-down position: {perMin, quality, wave}. */
export function breathRate(y, fs) {
  var d = detrend(y, Math.round(fs * 12)), r = rhythm(d, fs, 0.1, 0.67, 0.005);
  return { perMin: r.perMin, quality: r.quality, wave: d };
}

/* ---------- where to look ---------- */
/**
 * Skin patches on the face, from pose landmarks in pixels (nose 0, eyes 2
 * and 5): the forehead and both cheeks, as rectangles {x, y, w, h}. Eye
 * distance sets the size, so it works near or far.
 */
export function skinPatches(lm) {
  var eL = lm[2], eR = lm[5], nose = lm[0];
  if (!eL || !eR || !nose) return [];
  var ex = (eL.x + eR.x) / 2, ey = (eL.y + eR.y) / 2, d = Math.hypot(eL.x - eR.x, eL.y - eR.y);
  if (d < 8) return [];
  var down = Math.max(d * 0.3, nose.y - ey);
  return [
    { x: ex - d * 0.45, y: ey - d * 0.95, w: d * 0.9, h: d * 0.4, name: "forehead" },
    { x: eL.x - d * 0.2, y: ey + down * 0.9, w: d * 0.38, h: d * 0.32, name: "cheek" },
    { x: eR.x - d * 0.18, y: ey + down * 0.9, w: d * 0.38, h: d * 0.32, name: "cheek" }
  ];
}
/* The average colour of the patches in an RGBA image (w × h), skipping too dark or too bright pixels. */
export function patchColour(rgba, w, h, patches) {
  var s = [0, 0, 0], n = 0;
  patches.forEach(function(p) {
    var x0 = Math.max(0, Math.floor(p.x)), y0 = Math.max(0, Math.floor(p.y)), x1 = Math.min(w, Math.ceil(p.x + p.w)), y1 = Math.min(h, Math.ceil(p.y + p.h));
    for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) {
      var i = (y * w + x) * 4, r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      if (r + g + b < 60 || r > 250 || g > 250) continue;
      s[0] += r; s[1] += g; s[2] += b; n++;
    }
  });
  return n ? { rgb: [s[0] / n, s[1] / n, s[2] / n], n: n } : null;
}
/* The chest, below the shoulders (pose landmarks 11 and 12), as a rectangle: where breathing shows. */
export function chestPatch(lm) {
  var L = lm[11], R = lm[12];
  if (!L || !R) return null;
  var sw = Math.hypot(L.x - R.x, L.y - R.y), cx = (L.x + R.x) / 2, cy = (L.y + R.y) / 2;
  return { x: cx - sw * 0.45, y: cy - sw * 0.12, w: sw * 0.9, h: sw * 0.5 };
}
/* How far the picture inside rectangle p moved from greyscale frame a to b (w wide), by Lucas–Kanade over the whole patch. */
export function patchShift(a, b, w, h, p) {
  var x0 = Math.max(1, Math.floor(p.x)), y0 = Math.max(1, Math.floor(p.y)), x1 = Math.min(w - 2, Math.ceil(p.x + p.w)), y1 = Math.min(h - 2, Math.ceil(p.y + p.h));
  var sxx = 0, syy = 0, sxy = 0, sxt = 0, syt = 0, n = 0;
  for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
    var i = y * w + x, ix = (a[i + 1] - a[i - 1]) / 2, iy = (a[i + w] - a[i - w]) / 2, it = b[i] - a[i];
    sxx += ix * ix; syy += iy * iy; sxy += ix * iy; sxt += ix * it; syt += iy * it; n++;
  }
  var det = sxx * syy - sxy * sxy;
  if (!n || det < 1e-6 || Math.min(sxx, syy) / n < 2) return null;     // too plain to follow
  return { dx: (-syy * sxt + sxy * syt) / det, dy: (sxy * sxt - sxx * syt) / det };
}

/* ---------- star jumps ---------- */
/**
 * Counts star jumps from pose landmarks: hands up above the eyes, then down
 * below the shoulders, is one. state = {up, count}; returns the new state.
 */
export function countJumps(state, lm) {
  state = state || { up: false, count: 0 };
  var wl = lm && lm[15], wr = lm && lm[16], eL = lm && lm[2], eR = lm && lm[5], sl = lm && lm[11], sr = lm && lm[12];
  if (!wl || !wr || !eL || !eR || !sl || !sr) return state;
  var eye = Math.min(eL.y, eR.y), sh = Math.max(sl.y, sr.y);
  if (!state.up && wl.y < eye && wr.y < eye) return { up: true, count: state.count };
  if (state.up && wl.y > sh && wr.y > sh) return { up: false, count: state.count + 1 };
  return state;
}
