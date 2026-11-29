/**
 * See the invisible air: background-oriented schlieren (BOS).
 *
 * The camera looks at a still, detailed background: anything busy (a
 * bookshelf, a patterned rug, small print), or a printed page of random dots.
 * Warm (or cold, or
 * moving) air between them bends the light a tiny bit, because warm air is
 * thinner and thinner air bends light less (Gladstone–Dale: n − 1 = K·ρ).
 * So the dots seem to shift, by a fraction of a pixel. We keep a still
 * "reference" picture, and for every new frame measure how far each little
 * block of dots has shifted (Lucas–Kanade: the shift that best explains the
 * change in brightness, from the brightness slopes). Shifts above the
 * camera's own noise are the air.
 *
 * Pictures are Float32Array greyscale, w × h, row by row. No DOM.
 * @module core/schlieren
 */

/* ---------- pictures ---------- */
/* RGBA bytes → greyscale (0–255). */
export function gray(rgba, w, h, out) {
  out = out || new Float32Array(w * h);
  for (var i = 0, j = 0; i < w * h; i++, j += 4) out[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  return out;
}
/* A 3 × 3 box blur (smooths camera noise and makes each dot a gentle hill, which the slopes need). */
export function blur3(src, w, h, out, tmp) {
  out = out || new Float32Array(w * h); tmp = tmp || new Float32Array(w * h);
  for (var y = 0; y < h; y++) {
    var r = y * w;
    tmp[r] = (src[r] * 2 + src[r + 1]) / 3;
    for (var x = 1; x < w - 1; x++) tmp[r + x] = (src[r + x - 1] + src[r + x] + src[r + x + 1]) / 3;
    tmp[r + w - 1] = (src[r + w - 2] + src[r + w - 1] * 2) / 3;
  }
  for (var x2 = 0; x2 < w; x2++) {
    out[x2] = (tmp[x2] * 2 + tmp[x2 + w]) / 3;
    for (var y2 = 1; y2 < h - 1; y2++) { var i = y2 * w + x2; out[i] = (tmp[i - w] + tmp[i] + tmp[i + w]) / 3; }
    var last = (h - 1) * w + x2;
    out[last] = (tmp[last - w] + tmp[last] * 2) / 3;
  }
  return out;
}
export function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }

/* A repeatable random-number generator (so a pattern looks the same every time). */
export function rng(seed) {
  var s = (seed >>> 0) || 1;
  return function() { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
/* Random dots for a w × h background: [x, y, r] each, about a third of the area dark. dot = radius in px. */
export function dotPattern(w, h, dot, seed) {
  var R = rng(seed || 7), n = Math.round(w * h / (Math.PI * dot * dot) * 0.45), out = [];
  for (var i = 0; i < n; i++) out.push([R() * w, R() * h, dot * (0.75 + 0.5 * R())]);
  return out;
}

/* ---------- how far each block of dots moved ---------- */
/**
 * The shift of every B × B block between the reference `ref` and the frame
 * `cur` (both blurred greyscale), by Lucas–Kanade: for small shifts,
 * cur − ref ≈ −(dx·∂ref/∂x + dy·∂ref/∂y), solved for (dx, dy) by least
 * squares over each block. Good for shifts under about a pixel, which is
 * what air makes. Blocks with too little texture are marked weak.
 * Returns {cols, rows, B, dx, dy, weak, tex}; tex = the block's weaker
 * brightness slope squared, per pixel (high for sharp dots, low when blurry).
 */
export function flowGrid(ref, cur, w, h, B, grid) {
  var cols = Math.floor((w - 2) / B), rows = Math.floor((h - 2) / B), n = cols * rows;
  if (!grid || grid.dx.length !== n) grid = { cols: cols, rows: rows, B: B, dx: new Float32Array(n), dy: new Float32Array(n), weak: new Uint8Array(n), tex: new Float32Array(n) };
  for (var by = 0; by < rows; by++) for (var bx = 0; bx < cols; bx++) {
    var sxx = 0, syy = 0, sxy = 0, sxt = 0, syt = 0, y0 = 1 + by * B, x0 = 1 + bx * B;
    for (var y = y0; y < y0 + B; y++) {
      var r = y * w;
      for (var x = x0; x < x0 + B; x++) {
        var i = r + x, ix = (ref[i + 1] - ref[i - 1]) / 2, iy = (ref[i + w] - ref[i - w]) / 2, it = cur[i] - ref[i];
        sxx += ix * ix; syy += iy * iy; sxy += ix * iy; sxt += ix * it; syt += iy * it;
      }
    }
    var k = by * cols + bx, det = sxx * syy - sxy * sxy;
    grid.tex[k] = Math.min(sxx, syy) / (B * B);           // how much texture (sharp dots) the block has
    if (det < 1e-6 || Math.min(sxx, syy) < B * B * 4) { grid.dx[k] = 0; grid.dy[k] = 0; grid.weak[k] = 1; continue; }
    grid.weak[k] = 0;
    grid.dx[k] = (-syy * sxt + sxy * syt) / det;
    grid.dy[k] = (sxy * sxt - sxx * syt) / det;
  }
  return grid;
}
function median(arr) { var a = Array.prototype.slice.call(arr).sort(function(p, q) { return p - q; }); return a.length ? a[a.length >> 1] : 0; }
/* Take away the shift the whole picture shares (the camera wobbling), leaving the air's. Returns that shift. */
export function removeGlobal(grid) {
  var xs = [], ys = [];
  for (var k = 0; k < grid.dx.length; k++) if (!grid.weak[k]) { xs.push(grid.dx[k]); ys.push(grid.dy[k]); }
  var mx = median(xs), my = median(ys);
  for (var j = 0; j < grid.dx.length; j++) if (!grid.weak[j]) { grid.dx[j] -= mx; grid.dy[j] -= my; }
  return { dx: mx, dy: my, size: Math.hypot(mx, my) };
}

/* ---------- is the camera set up right? ---------- */
/* From the shift between two frames in a row (after removeGlobal): is there enough detail (dots, print,
 * books, a patterned rug…) across at least half the view, is it sharp, and is the camera still? Thresholds suit a 640-wide frame blurred by blur3. */
export function setupCheck(grid, glob) {
  var n = grid.dx.length, good = 0, tex = [];
  for (var k = 0; k < n; k++) if (!grid.weak[k]) { good++; tex.push(grid.tex[k]); }
  tex.sort(function(a, b) { return a - b; });
  var sharpness = tex.length ? tex[tex.length >> 1] : 0, fill = good / n;
  return { fill: fill, dots: fill >= 0.5, sharpness: sharpness, sharp: fill >= 0.25 && sharpness >= 60, motion: glob.size, still: glob.size < 0.25 };
}

/* ---------- noise, and what counts as air ---------- */
/* A running record of how much each block jitters with nothing there (camera noise), to set its threshold. */
export function noiseModel(n) { return { n: 0, sum: new Float32Array(n), sum2: new Float32Array(n) }; }
export function addNoise(model, grid) {
  model.n++;
  for (var k = 0; k < grid.dx.length; k++) { var m = Math.hypot(grid.dx[k], grid.dy[k]); model.sum[k] += m; model.sum2[k] += m * m; }
}
/* Per block: mean + z·spread of the still jitter, at least `floor` px. */
export function thresholds(model, z, floor) {
  var out = new Float32Array(model.sum.length), N = Math.max(1, model.n);
  for (var k = 0; k < out.length; k++) {
    var m = model.sum[k] / N, v = Math.max(0, model.sum2[k] / N - m * m);
    out[k] = Math.max(floor, m + z * Math.sqrt(v));
  }
  return out;
}
/* How much of the view shows moving air, and how strongly. excess[k] = shift beyond the block's threshold (px). */
export function airStats(grid, thr, excess) {
  var n = grid.dx.length, hits = 0, used = 0, peak = 0, sx = 0, sy = 0, sw = 0, total = 0;
  excess = excess || new Float32Array(n);
  for (var k = 0; k < n; k++) {
    if (grid.weak[k]) { excess[k] = 0; continue; }
    used++;
    var m = Math.hypot(grid.dx[k], grid.dy[k]), e = Math.max(0, m - thr[k]);
    excess[k] = e;
    if (e > 0) { hits++; total += e; sx += (k % grid.cols) * e; sy += Math.floor(k / grid.cols) * e; sw += e; peak = Math.max(peak, m); }
  }
  return { area: used ? hits / used : 0, peak: peak, total: total, cx: sw ? sx / sw / grid.cols : null, cy: sw ? sy / sw / grid.rows : null, used: used / n, excess: excess };
}
/* Smooth a grid over time: g ← g + k·(new − g). */
export function smoothGrid(prev, next, k) {
  if (!prev || prev.dx.length !== next.dx.length) return { cols: next.cols, rows: next.rows, B: next.B, dx: Float32Array.from(next.dx), dy: Float32Array.from(next.dy), weak: Uint8Array.from(next.weak), tex: Float32Array.from(next.tex) };
  for (var i = 0; i < next.dx.length; i++) { prev.dx[i] += (next.dx[i] - prev.dx[i]) * k; prev.dy[i] += (next.dy[i] - prev.dy[i]) * k; prev.weak[i] = next.weak[i]; }
  return prev;
}

/* ---------- the physics ---------- */
/* How much air bends light: n − 1 for dry air at temperature tC (°C) and normal pressure.
 * Gladstone–Dale (n − 1 = K·ρ) with the gas law (ρ ∝ 1/T): 0.000293 at 0 °C... thinner when warmer. */
export function refractivity(tC) { return 2.926e-4 * 273.15 / (273.15 + tC); }
/* The density of dry air (kg/m³) at tC °C and sea-level pressure. */
export function airDensity(tC) { return 101325 / (287.05 * (273.15 + tC)); }

/* ---------- a test picture: shift part of an image ---------- */
/* Sample img at (x, y) with bilinear interpolation. */
export function sample(img, w, h, x, y) {
  x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y));
  var x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = y0 * w + x0;
  return img[i] * (1 - fx) * (1 - fy) + img[i + 1] * fx * (1 - fy) + img[i + w] * (1 - fx) * fy + img[i + w + 1] * fx * fy;
}
/* A copy of img where each pixel is taken from (x − d.x, y − d.y), d = field(x, y): the picture moved by the field. */
export function warp(img, w, h, field) {
  var out = new Float32Array(w * h);
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var d = field(x, y); out[y * w + x] = d ? sample(img, w, h, x - d[0], y - d[1]) : img[y * w + x]; }
  return out;
}
/* Paint dots into a greyscale picture (white background, dark dots), anti-aliased. */
export function paintDots(w, h, dots) {
  var img = new Float32Array(w * h).fill(235);
  dots.forEach(function(d) {
    var r = d[2], x0 = Math.max(0, Math.floor(d[0] - r - 1)), x1 = Math.min(w - 1, Math.ceil(d[0] + r + 1)), y0 = Math.max(0, Math.floor(d[1] - r - 1)), y1 = Math.min(h - 1, Math.ceil(d[1] + r + 1));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var c = Math.max(0, Math.min(1, r + 0.5 - Math.hypot(x - d[0], y - d[1])));
      img[y * w + x] = Math.min(img[y * w + x], 235 - 215 * c);
    }
  });
  return img;
}
