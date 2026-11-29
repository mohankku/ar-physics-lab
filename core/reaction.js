/**
 * Reaction time, the ruler-drop way. A ruler falls from between your finger
 * and thumb; how far it falls before you catch it tells your reaction time,
 * because falling things speed up in a fixed way (Galileo): d = ½·g·t², so
 * t = √(2d/g). 20 cm → 0.20 s.
 * Also: when a pinch closes (between camera frames), simple statistics, and
 * where the time goes: eye, nerves to the brain, the brain deciding, nerves
 * down to the hand (at about 60 m/s; Helmholtz first timed a nerve, 1850),
 * the muscle. No DOM.
 * @module core/reaction
 */

export var G = 9.81;

/* How far something falls from rest in t seconds (m). */
export function fallDistance(t, g) { return 0.5 * (g || G) * t * t; }
/* How long it takes to fall d metres from rest (s): the reaction time from where the ruler was caught. */
export function fallTime(d, g) { return Math.sqrt(2 * Math.max(0, d) / (g || G)); }

/**
 * A pinch, from how open it is (0 shut … 1 wide) frame by frame. It must be
 * open (above `open`) to be ready; it counts as shut when it drops below
 * `shut`. The moment it shut is found between the two frames by a straight
 * line through their openness at the halfway level, so it isn't stuck to
 * the frame times.
 */
export function makePinch(shut, open) {
  shut = shut == null ? 0.35 : shut; open = open == null ? 0.6 : open;
  var st = { ready: false, last: null };
  return {
    state: st,
    /* Feed one frame: openness o at time t (ms). Returns {event: "open"|"shut"|null, at}. */
    update: function(o, t) {
      var ev = null, at = t;
      if (!isFinite(o)) { st.last = null; return { event: null, at: t }; }
      if (!st.ready && o >= open) { st.ready = true; ev = "open"; }
      else if (st.ready && o <= shut) {
        st.ready = false; ev = "shut";
        var mid = (shut + open) / 2;
        if (st.last && st.last.o > o && st.last.o >= mid && t > st.last.t) at = st.last.t + (t - st.last.t) * (st.last.o - mid) / (st.last.o - o);
      }
      st.last = { o: o, t: t };
      return { event: ev, at: at };
    },
    reset: function() { st.ready = false; st.last = null; }
  };
}

/* n, average, best (smallest), worst and spread of a list of times. */
export function stats(list) {
  var n = list.length;
  if (!n) return { n: 0, mean: null, best: null, worst: null, sd: null };
  var m = list.reduce(function(a, b) { return a + b; }, 0) / n, v = list.reduce(function(a, b) { return a + (b - m) * (b - m); }, 0) / n;
  return { n: n, mean: m, best: Math.min.apply(null, list), worst: Math.max.apply(null, list), sd: Math.sqrt(v) };
}

/**
 * Where the time goes, in ms, for a reaction of `total` ms. Typical values
 * from physiology for everything except the brain, which gets the rest:
 *   sense: the eye's retina takes ~25 ms to turn light into a signal; the ear ~8 ms.
 *   to the brain: ~10 ms along the optic or hearing nerve.
 *   down to the hand: the path (brain → spinal cord → arm → fingers, about
 *     0.6 × your height) at ~60 m/s.
 *   muscle: ~30 ms from the signal arriving to the fingers moving.
 * mode: "see" | "hear" | "choice". heightCm: the person's height.
 */
export function breakdown(total, mode, heightCm) {
  var path = 0.6 * (heightCm || 140) / 100, nerve = path / 60 * 1000;
  var parts = [
    { id: "sense", name: mode === "hear" ? "Ear" : "Eye", ms: mode === "hear" ? 8 : 25 },
    { id: "up", name: "Nerve to the brain", ms: 10 },
    { id: "brain", name: mode === "choice" ? "Brain: seeing and choosing" : "Brain: noticing and deciding", ms: 0 },
    { id: "down", name: "Nerves to your hand (" + path.toFixed(1) + " m)", ms: nerve },
    { id: "muscle", name: "Muscles", ms: 30 }
  ];
  var other = parts.reduce(function(a, p) { return a + p.ms; }, 0);
  parts[2].ms = Math.max(0, total - other);
  return { parts: parts, path: path, nerveMs: nerve, brainShare: total > 0 ? parts[2].ms / total : 0 };
}

/* Donders' subtraction (1868): choosing takes (choice reaction − simple reaction). */
export function decisionTime(simpleMean, choiceMean) { return simpleMean != null && choiceMean != null ? choiceMean - simpleMean : null; }

/**
 * Two sets of times compared, as in a lab report: each one's average and
 * spread (standard deviation, from the sample), the difference (b − a),
 * and whether it's clear: bigger than twice its standard error, i.e. not
 * just the usual trial-to-trial wobble.
 */
export function compare(a, b) {
  var A = stats(a), B = stats(b);
  if (A.n < 2 || B.n < 2) return { A: A, B: B, diff: null, se: null, clear: false };
  var sa = A.sd * Math.sqrt(A.n / (A.n - 1)), sb = B.sd * Math.sqrt(B.n / (B.n - 1));
  var se = Math.sqrt(sa * sa / A.n + sb * sb / B.n), diff = B.mean - A.mean;
  return { A: A, B: B, sdA: sa, sdB: sb, diff: diff, se: se, clear: Math.abs(diff) > 2 * se };
}
/* The order of 2n trials of conditions 0 and 1 in blocks of A B B A, so practice and tiredness affect both alike. */
export function abbaOrder(n) {
  var out = [], blk = [0, 1, 1, 0];
  while (out.length < 2 * n) out.push(blk[out.length % 4]);
  return out;
}

/* A random wait before the drop (s), so it can't be guessed: between a and b, from rnd() in [0, 1). */
export function randomWait(rnd, a, b) { a = a == null ? 1.2 : a; b = b == null ? 3.5 : b; return a + (b - a) * rnd(); }
