/**
 * Sound, from a microphone. How high a note is (its pitch) is how many waves
 * a second reach you: the frequency, in hertz. Found here by McLeod's method
 * (2005): compare the sound with itself shifted a little later; the shortest
 * shift at which it matches itself well is one wave (the period).
 * How loud is how tall the waves are (their RMS height).
 * Every note travels at the same speed (343 m/s in air at 20 °C), so in the
 * time of one wave the sound goes one wavelength: λ = v ÷ f.
 * A tube closed at one end sings a wave four times its length (Bernoulli,
 * 1762), plus a little at the open end (Rayleigh's end correction):
 * f = v ÷ 4(L + e). From notes and lengths, the speed of sound. No DOM.
 * @module core/sound
 */

export var V20 = 343;                     // the speed of sound in air at 20 °C (m/s)

/* The speed of sound in air at a temperature (°C). */
export function speedOfSound(tC) { return 331.3 + 0.606 * (tC == null ? 20 : tC); }
/* One wave's length in the air (m), for a frequency (Hz). */
export function wavelength(f, v) { return (v || V20) / f; }

/* The waves' height: root mean square, and in decibels below the loudest a microphone gives (dBFS). */
export function rms(buf) { var s = 0; for (var i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / (buf.length || 1)); }
export function dbfs(r) { return r > 0 ? 20 * Math.log10(r) : -Infinity; }

/**
 * The pitch of a sound (McLeod's normalised square difference). Returns
 * {f (Hz), period (s), clarity (0…1: how well one wave matches the next)}
 * or null for silence or noise. fmin/fmax bound the search (70 Hz to 3 kHz).
 */
export function pitch(buf, sr, opts) {
  opts = opts || {};
  var fmin = opts.fmin || 70, fmax = opts.fmax || 3000, quiet = opts.quiet == null ? 0.004 : opts.quiet;
  var n = buf.length, mean = 0, i;
  for (i = 0; i < n; i++) mean += buf[i];
  mean /= n;
  var x = new Float32Array(n);
  for (i = 0; i < n; i++) x[i] = buf[i] - mean;
  if (rms(x) < quiet) return null;
  var maxLag = Math.min(Math.ceil(sr / fmin), Math.floor(n / 2)), minLag = Math.max(2, Math.floor(sr / fmax));
  var nsdf = new Float32Array(maxLag + 2);
  for (var tau = 0; tau <= maxLag + 1; tau++) {
    var acf = 0, m = 0;
    for (i = 0; i < n - tau; i++) { acf += x[i] * x[i + tau]; m += x[i] * x[i] + x[i + tau] * x[i + tau]; }
    nsdf[tau] = m > 0 ? 2 * acf / m : 0;
  }
  // The peaks after it first dips below zero; the first that's nearly as high as the highest.
  var peaks = [], t = 1;
  while (t <= maxLag && nsdf[t] > 0) t++;
  while (t <= maxLag) {
    while (t <= maxLag && nsdf[t] <= 0) t++;
    var best = -1;
    while (t <= maxLag && nsdf[t] > 0) { if (best < 0 || nsdf[t] > nsdf[best]) best = t; t++; }
    if (best > 0) peaks.push(best);
  }
  peaks = peaks.filter(function(p) { return p >= minLag; });
  if (!peaks.length) return null;
  var top = Math.max.apply(null, peaks.map(function(p) { return nsdf[p]; }));
  var k = peaks.filter(function(p) { return nsdf[p] >= 0.9 * top; })[0];
  // Between samples: a parabola through the peak and its neighbours.
  var a = nsdf[k - 1], b = nsdf[k], c = nsdf[k + 1], den = a - 2 * b + c, shift = den ? 0.5 * (a - c) / den : 0;
  var lag = k + Math.max(-0.5, Math.min(0.5, shift));
  var f = sr / lag;
  if (f < fmin || f > fmax) return null;
  return { f: f, period: lag / sr, clarity: Math.min(1, b - 0.25 * (a - c) * shift) };
}

var NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
/* The nearest note on a piano (A4 = 440 Hz), and how far off it is in cents (100 to a semitone). */
export function noteName(f) {
  var m = 69 + 12 * Math.log2(f / 440), r = Math.round(m);
  return { name: NAMES[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1), cents: Math.round(100 * (m - r)), midi: r };
}
/* How far apart two notes are, in semitones. */
export function semitones(f1, f2) { return 12 * Math.log2(f2 / f1); }

/**
 * A held note. Feed it each moment's pitch; when the pitch has stayed within
 * `tol` (a fraction: 0.03 = 3%) for `need` seconds, it gives back the note
 * {f, amp, period, clarity} once. Then it waits for silence or a new note.
 */
export function makeHold(o) {
  o = o || {};
  var need = o.need || 0.5, tol = o.tol || 0.03, clar = o.clarity || 0.8;
  var run = [], waiting = false, lockF = 0;
  var med = function(a) { var s = a.slice().sort(function(p, q) { return p - q; }); return s[s.length >> 1]; };
  return {
    setNeed: function(s) { need = s; },
    reset: function() { run = []; waiting = false; },
    /* t in seconds; p from pitch() or null; amp the RMS. Returns {progress, note?}. */
    push: function(t, p, amp) {
      var ok = p && p.clarity >= clar;
      if (waiting) {
        if (!ok || Math.abs(Math.log(p.f / lockF)) > 2 * tol) waiting = false;
        else return { progress: 0, held: true };
      }
      if (!ok) { run = []; return { progress: 0 }; }
      if (run.length && Math.abs(Math.log(p.f / med(run.map(function(r) { return r.f; })))) > tol) run = [];
      run.push({ t: t, f: p.f, amp: amp, clarity: p.clarity });
      var progress = Math.min(1, (t - run[0].t) / need);
      if (progress < 1 || run.length < 3) return { progress: progress };
      var f = med(run.map(function(r) { return r.f; }));
      var note = { f: f, period: 1 / f, amp: med(run.map(function(r) { return r.amp; })), clarity: med(run.map(function(r) { return r.clarity; })), n: run.length };
      run = []; waiting = true; lockF = f;
      return { progress: 1, note: note };
    }
  };
}

/* A straight line through points: y = a + b·x, and how well it fits (r², 1 = perfectly). */
export function linfit(xs, ys) {
  var n = xs.length, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
  for (var i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]; syy += ys[i] * ys[i]; }
  var d = n * sxx - sx * sx;
  if (n < 2 || !d) return null;
  var b = (n * sxy - sx * sy) / d, a = (sy - b * sx) / n;
  var vy = n * syy - sy * sy, r2 = vy ? Math.pow(n * sxy - sx * sy, 2) / (d * vy) : 1;
  return { a: a, b: b, r2: r2 };
}

/* The note a tube closed at one end sings: L its length (m), e the end correction (m). */
export function tubeFreq(L, v, e) { return (v || V20) / (4 * (L + (e || 0))); }
/**
 * The speed of sound from tubes: points {L (m), f (Hz)}. Since
 * 1/f = 4L/v + 4e/v, a straight line through (L, 1/f) has slope 4/v.
 * Returns {v (m/s), e (m), r2} or null.
 */
export function tubeSpeed(points) {
  if (points.length < 2) return null;
  var fit = linfit(points.map(function(p) { return p.L; }), points.map(function(p) { return 1 / p.f; }));
  if (!fit || fit.b <= 0) return null;
  var v = 4 / fit.b;
  return { v: v, e: fit.a * v / 4, r2: fit.r2 };
}

/* A test sound: a note of frequency f, height amp (peak), with a few overtones like a voice. */
export function synth(f, amp, sr, n, opts) {
  opts = opts || {};
  var out = new Float32Array(n), ph = opts.phase || 0, harm = opts.harmonics || [1, 0.5, 0.25], noise = opts.noise || 0, seed = 7;
  var rnd = function() { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  var tot = harm.reduce(function(s, h) { return s + h; }, 0);
  for (var i = 0; i < n; i++) {
    var t = i / sr, s = 0;
    for (var h = 0; h < harm.length; h++) s += harm[h] * Math.sin(2 * Math.PI * f * (h + 1) * t + ph * (h + 1));
    out[i] = amp * s / tot + noise * rnd();
  }
  return out;
}

/* Where a rising zero crossing is, near the start: so a live trace stands still. */
export function trigger(buf, from, to) {
  for (var i = Math.max(1, from || 1); i < Math.min(buf.length, to || buf.length); i++) if (buf[i - 1] < 0 && buf[i] >= 0) return i;
  return 0;
}
