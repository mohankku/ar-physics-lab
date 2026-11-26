/* Experiment 11 in the app: the music of the primes (the Riemann hypothesis).
 * Four parts:
 *  ① Zeros: the |ζ| landscape over the complex plane, as a coloured map
 *    (no AR) or a 3D terrain on a real table or floor (AR). Move the probe
 *    (drag, or point the phone) to hunt the zeros: every colour meets at a
 *    zero, where the terrain touches the floor. All ten up to height 50 lie
 *    on the line Re(s) = ½: the Riemann hypothesis says all of them do.
 *  ② Primes: Riemann's explicit formula rebuilds the prime staircase ψ(x)
 *    from waves, one per zero; add zeros and the steps sharpen.
 *  ③ What if: push the first zero off the line, and the error in counting
 *    primes grows past what the hypothesis allows.
 *  ④ Atoms: the gaps between zeros match the energy levels of heavy
 *    nuclei (random matrices), not random numbers.
 * The hypothesis is unproved; this shows the evidence and why it matters.
 * Maths: core/zeta.js. AR: app/zetaxr.js. */
import * as AR from "../core/index.js";
import { Sounds } from "../lab/sounds.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";

export var REGION = { s0: -1, s1: 2, t0: 0, t1: 50 };
export var HUNT = AR.KNOWN_ZEROS;                 // the 10 zeros up to height 50
var KS = [0, 1, 2, 3, 5, 10, 30, 100, 300];
var FOUND = { plan: [0.45, 0.15], room: [0.8, 0.25] };   // how close (in t, σ) the probe must be to count a zero as found; aiming a phone is coarser
var X_PRIMES = 100;                                // the staircase runs to x = 100
var PART_IDS = ["hunt", "primes", "break", "atoms"];

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function f2(v) { return (Math.round(v * 100) / 100).toFixed(2); }
function sOf(sig, t) { return f2(sig) + (t >= 0 ? " + " : " − ") + f2(Math.abs(t)) + "i"; }

/* Domain colouring: hue = the angle of ζ, brightness = its size (black at a zero), with contour bands. */
export function domainColor(z) {
  var mag = Math.hypot(z[0], z[1]);
  if (!isFinite(mag)) return [255, 255, 255];
  var hue = (Math.atan2(z[1], z[0]) / (2 * Math.PI) + 1) % 1, m = Math.pow(mag, 0.6);
  var L = 0.06 + 0.78 * m / (1 + m), band = mag > 0 ? ((Math.log2(mag) % 1) + 1) % 1 : 0;
  L *= 0.8 + 0.2 * band;
  return hsl(hue, 0.85, L);
}
function hsl(h, s, l) {
  var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  var f = function(t) { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
}
/* A small fixed random generator, so "random numbers" look the same each time. */
function rng(seed) { return function() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

export var Riemann = {
  settings: null, panels: null,
  mode: null, live: false, raf: 0, room: null, placing: false, placed: false,
  probe: [0.9, 6], probeZ: [0, 0], found: {}, done: {},
  heat: null, map: null, drag: false, _ui: {},
  data: null,

  loadSettings: function() {
    var s = store.get("zeta", {});
    this.settings = {
      part: PART_IDS.indexOf(s.part) >= 0 ? s.part : "hunt",
      maths: !!s.maths,
      size: s.size === "floor" ? "floor" : "table",
      k: KS.indexOf(s.k) >= 0 ? s.k : 5,
      beta: typeof s.beta === "number" ? clamp(s.beta, 0.5, 0.95) : 0.5,
      random: !!s.random,
      sound: s.sound !== false
    };
    Sounds.enabled = this.settings.sound;
  },
  saveSettings: function() { var s = this.settings; store.set("zeta", { part: s.part, maths: s.maths, size: s.size, k: s.k, beta: s.beta, random: s.random, sound: s.sound }); },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id);
    el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("h-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("h-toast");
    el.textContent = msg;
    el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 3500);
  },

  /* ---- the maths, worked out once ---- */
  ensureData: function(which) {
    var d = this.data || (this.data = {});
    if (!d.zeros) d.zeros = AR.zetaZeros(600);
    if (which === "primes" && !d.steps) d.steps = AR.psiSteps(X_PRIMES);
    if (which === "break" && !d.err) {
      var st = AR.psiSteps(1000000), xs = [], real = [];
      for (var i = 0; i <= 600; i++) { var x = Math.pow(10, 1 + 5 * i / 600); xs.push(x); real.push((AR.psiAt(st, x) - x) / Math.sqrt(x)); }
      d.err = { xs: xs, real: real };
    }
    if (which === "atoms" && !d.spacings) {
      d.spacings = AR.normalizedSpacings(d.zeros);
      var r = rng(7), pts = [];
      for (var j = 0; j <= d.spacings.length; j++) pts.push(r() * d.spacings.length);
      pts.sort(function(a, b) { return a - b; });
      d.randomGaps = []; for (var k = 0; k + 1 < pts.length; k++) d.randomGaps.push(pts[k + 1] - pts[k]);
    }
    return d;
  },

  /* ---- the probe and the zeros it finds ---- */
  setProbe: function(sig, t) {
    sig = clamp(sig, REGION.s0, REGION.s1); t = clamp(t, REGION.t0, REGION.t1);
    this.probe = [sig, t];
    this.probeZ = AR.zeta([sig, t]);
    var self = this, tol = this.tol();
    HUNT.forEach(function(g, i) {
      if (!self.found[i] && Math.abs(t - g) < tol[0] && Math.abs(sig - 0.5) < tol[1]) self.foundZero(i);
    });
  },
  tol: function() { return this.mode === "room" ? FOUND.room : FOUND.plan; },
  nearZero: function() {
    var p = this.probe, tol = this.tol();
    for (var i = 0; i < HUNT.length; i++) if (Math.abs(p[1] - HUNT[i]) < tol[0] && Math.abs(p[0] - 0.5) < tol[1]) return i;
    return -1;
  },
  foundZero: function(i) {
    this.found[i] = { at: this.probe.slice(), absZ: AR.cabs(this.probeZ) };
    Sounds.grab();
    var n = Object.keys(this.found).length;
    this.toast("Found the " + AR.ordinal(i + 1) + " zero, at s = ½ + " + f2(HUNT[i]) + "i. On the line!" + (n === HUNT.length ? " That's all 10 🎉" : ""), "ok");
    this.renderResults();
  },
  nextZero: function() { for (var i = 0; i < HUNT.length; i++) if (!this.found[i]) return i; return -1; },
  hint: function() {
    var i = this.nextZero();
    if (i < 0) { this.toast("You've found all 10. The next ones go on up the line, forever (Hardy, 1914).", "info"); return; }
    var lo = Math.floor(HUNT[i] / 5) * 5;
    this.toast("💡 The " + AR.ordinal(i + 1) + " zero is on the dashed line, between height " + lo + " and " + (lo + 5) + ".", "info");
  },

  /* ---- settings ---- */
  setPart: function(p) {
    if (PART_IDS.indexOf(p) < 0) return;
    this.settings.part = p;
    this.saveSettings();
    this.ensureData(p);
    this.markDone();
    this.renderControls();
  },
  stepK: function(dir) {
    var i = clamp(KS.indexOf(this.settings.k) + dir, 0, KS.length - 1);
    this.settings.k = KS[i];
    this.saveSettings(); this.markDone(); this.renderControls();
  },
  setK: function(k) {
    var best = KS.reduce(function(a, b) { return Math.abs(b - k) < Math.abs(a - k) ? b : a; }, KS[0]);
    this.settings.k = best; this.saveSettings(); this.markDone(); this.renderControls();
  },
  setBeta: function(b) { this.settings.beta = clamp(b, 0.5, 0.95); this.saveSettings(); this.markDone(); this.renderControls(); },
  toggleRandom: function() { this.settings.random = !this.settings.random; this.saveSettings(); this.markDone(); this.renderControls(); },
  toggleMaths: function() { this.settings.maths = !this.settings.maths; this.saveSettings(); this.renderControls(); },
  setSize: function(v) { this.settings.size = v === "floor" ? "floor" : "table"; this.saveSettings(); this.renderControls(); },
  markDone: function() {
    var s = this.settings, was = JSON.stringify(this.done);
    if (s.part === "primes" && s.k >= 100) this.done.primes = true;
    if (s.part === "break" && s.beta >= 0.8) this.done.break = true;
    if (s.part === "atoms" && s.random) this.done.atoms = true;
    if (JSON.stringify(this.done) !== was) { Sounds.grab(); this.renderResults(); }
  },
  renderControls: function() {
    var s = this.settings, self = this;
    $("h-part").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === s.part)); });
    $("h-size").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === s.size)); });
    document.querySelectorAll("#screen-zeta [data-part]").forEach(function(el) { el.hidden = el.getAttribute("data-part") !== s.part; });
    document.querySelectorAll("#screen-zeta .room-only").forEach(function(el) { el.hidden = self.mode !== "room"; });
    $("h-k").textContent = s.k + (s.k === 1 ? " zero" : " zeros");
    $("h-beta").value = String(s.beta);
    $("h-beta-v").textContent = s.beta.toFixed(2);
    $("h-random").setAttribute("aria-pressed", String(s.random)); $("h-random").classList.toggle("accent", s.random);
    $("h-maths").setAttribute("aria-pressed", String(s.maths)); $("h-maths").classList.toggle("accent", s.maths);
    $("h-chartpop").hidden = !(this.mode === "room" && s.part !== "hunt");
  },

  /* ---- what the dock says ---- */
  readouts: function() {
    var s = this.settings, n = Object.keys(this.found).length;
    var goal = s.part === "hunt" ? (n < HUNT.length ? "Find the zeros: " + n + " of 10" : "All 10 zeros found, all on the line 🎉")
      : s.part === "primes" ? "Rebuild the primes from the zeros" : s.part === "break" ? "What if a zero were off the line?" : "Zeros and atoms";
    this.setText("h-goal", goal);
    this.setText("h-xr-goal", goal);
    if (!this.mode) { this.status("Pick how to play.", ""); this.setText("h-info", ""); return; }
    if (this.mode === "room" && !this.placed) { this.status("Point at a table or the floor, and tap to put the landscape there.", ""); this.setText("h-info", "Move the phone slowly so it can see the surfaces."); return; }
    if (s.part === "hunt") return this.readHunt();
    if (s.part === "primes") return this.readPrimes();
    if (s.part === "break") return this.readBreak();
    return this.readAtoms();
  },
  readHunt: function() {
    var z = this.probeZ, a = AR.cabs(z), p = this.probe, near = this.nearZero(), n = Object.keys(this.found).length, room = this.mode === "room";
    if (near >= 0) this.status("You're at the " + AR.ordinal(near + 1) + " zero: ζ = 0 here, and it's on the line.", "ok");
    else if (p[0] < 1.1 && p[0] > 0.9 && p[1] < 2) this.status("That's the pole at s = 1: ζ shoots up to infinity here.", "warn");
    else this.status((room ? "Point at the terrain. " : "") + "|ζ| = " + f2(a) + " here. Zeros are where every colour meets" + (room ? " and the ground touches the floor." : " (black)."), "");
    var info = "Found " + n + " of 10" + (n ? ", all on the line Re(s) = ½" : "") + ".";
    if (this.settings.maths) info += "  s = " + sOf(p[0], p[1]) + ",  ζ(s) = " + sOf(z[0], z[1]).replace(/i$/, "i") + ",  |ζ| = " + f2(a);
    else info += "  You're at height " + f2(p[1]) + ", " + (Math.abs(p[0] - 0.5) < this.tol()[1] ? "on the line." : p[0] < 0.5 ? "left of the line." : "right of the line.");
    this.setText("h-info", info);
  },
  readPrimes: function() {
    var k = this.settings.k;
    this.status(k === 0 ? "With no zeros you get a smooth line: the primes' average. Add zeros (+)." :
      k < 10 ? "Each zero adds one wave. With " + k + ", the first steps start to show. Add more." :
      k < 100 ? "With " + k + " zeros the small primes are sharp steps; further out it's still blurred. Add more." :
      "With " + k + " zeros the waves pile up into the steps: each one is a prime (or a prime power like 4, 8, 9)." + (k < 300 ? " More zeros, sharper still." : ""), k >= 100 ? "ok" : "");
    this.setText("h-info", this.settings.maths ? "ψ(x) = x − Σρ x^ρ/ρ − ln 2π − ½·ln(1 − x⁻²), summed over the first " + k + " zeros and their mirrors."
      : "Riemann's idea: the primes are a chord of waves, one wave per zero.");
  },
  readBreak: function() {
    var b = this.settings.beta;
    this.status(b === 0.5 ? "The zeros on the line: the error stays inside the band. Slide the first zero off the line →" :
      b < 0.8 ? "Off the line, its wave grows like x^" + b.toFixed(2) + " and the error starts to swell." :
      "The error grows out of the band: if one zero were here, the Riemann hypothesis would be false and the primes far less regular.", b >= 0.8 ? "warn" : "");
    this.setText("h-info", this.settings.maths ? "error = (ψ(x) − x) ÷ √x. RH ⇔ |ψ(x) − x| < √x·ln²x ÷ 8π for x ≥ 73 (Schoenfeld 1976). A zero at β adds ~ 2x^β ÷ |ρ|."
      : "Blue: the real primes, up to a million. Red: what they'd have to be if the first zero sat at " + b.toFixed(2) + " instead of ½.");
  },
  readAtoms: function() {
    this.status(this.settings.random ? "Random numbers (grey) often sit close together. The zeros (pink) almost never do: they push each other apart, like energy levels in a nucleus." :
      "Pink bars: gaps between the first 340 zeros. The curve: energy levels of heavy nuclei. Compare with random numbers →", this.settings.random ? "ok" : "");
    this.setText("h-info", this.settings.maths ? "Normalized gaps (γₙ₊₁ − γₙ)·ln(γ/2π)/2π. GUE (Wigner–Dyson): p(s) = (32/π²)s²e^(−4s²/π); Poisson: e^(−s)."
      : "Montgomery and Dyson spotted it over tea in 1972: number theory and nuclear physics, the same pattern.");
  },

  /* ---- results ---- */
  checks: function() {
    var n = Object.keys(this.found).length;
    return [
      { text: "① Find the first 3 zeros", ok: !!(this.found[0] && this.found[1] && this.found[2]) },
      { text: "① Find all 10 zeros up to height 50", ok: n === HUNT.length },
      { text: "② Rebuild the primes with 100 zeros", ok: !!this.done.primes },
      { text: "③ Push a zero off the line (to 0.8 or more)", ok: !!this.done.break },
      { text: "④ Compare the zeros' gaps with random numbers", ok: !!this.done.atoms }
    ];
  },
  renderResults: function() {
    var self = this, n = Object.keys(this.found).length;
    $("h-head").textContent = n + " of 10";
    $("h-count").textContent = String(n);
    var ul = $("h-checks"); ul.textContent = "";
    this.checks().forEach(function(c) { var li = document.createElement("li"); li.textContent = (c.ok ? "✓ " : "○ ") + c.text; if (c.ok) li.className = "done"; ul.appendChild(li); });
    var rows = $("h-rows"); rows.textContent = "";
    HUNT.forEach(function(g, i) {
      var fz = self.found[i];
      if (!fz) return;
      var tr = document.createElement("tr");
      [AR.ordinal(i + 1), "½ + " + g.toFixed(3) + "i", f2(fz.at[0]) + " + " + f2(fz.at[1]) + "i", "0.500"].forEach(function(t) { var td = document.createElement("td"); td.textContent = t; tr.appendChild(td); });
      rows.appendChild(tr);
    });
    $("h-summary").textContent = n ? "Every zero you found has real part exactly ½: it sits on the critical line. Riemann guessed in 1859 that all of them do. Computers have checked more than 10 trillion; nobody has proved it, and the Clay Institute offers $1 million for a proof."
      : "Move the probe to where every colour meets.";
  },

  /* ---- starting and stopping ---- */
  startPlan: function() {
    Sounds.unlock();
    this.mode = "plan"; this.placed = true;
    $("h-start").hidden = true;
    $("h-wrap").classList.add("touch-play");
    this.ensureData(this.settings.part);
    this.setProbe(this.probe[0], this.probe[1]);
    this.renderControls();
    this.toast(this.settings.part === "hunt" ? "Drag to move the probe. Find where all the colours meet." : "Pick a part below.", "info");
    this.run();
  },
  run: function() {
    var self = this;
    self.stop();
    self.live = true;
    var loop = function() {
      if (!self.live) return;
      self.raf = requestAnimationFrame(loop);
      self.readouts();
      self.draw();
    };
    self.raf = requestAnimationFrame(loop);
  },
  stop: function() { this.live = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; },
  startRoom: function() {
    var self = this;
    Sounds.unlock();
    $("h-room").disabled = true;
    $("h-ar-note").textContent = "Starting AR… (the first time, the 3D library downloads, about 700 KB)";
    self.stop();
    self.ensureData(self.settings.part);
    import("./zetaxr.js").then(function(m) { return m.startRoom(self); }).then(function(room) {
      self.room = room;
      self.mode = "room"; self.placed = false; self.placing = true;
      $("h-start").hidden = true;
      keepAwake(true);
      self.renderControls();
    }).catch(function(err) {
      $("h-ar-note").textContent = "AR couldn't start: " + ((err && err.message) || err) + ". Try it on the screen.";
    }).then(function() { $("h-room").disabled = false; });
  },
  landed: function() {
    this.placed = true; this.placing = false;
    Sounds.grab();
    this.toast(this.settings.size === "table" ? "The landscape is on the table. Point the phone at it to move the probe." : "The landscape is on the floor. Walk along the dashed line and point at the dips.", "ok");
  },
  roomEnded: function() {
    this.room = null; this.mode = null;
    keepAwake(false);
    $("h-start").hidden = false;
    $("h-ar-note").textContent = "AR stopped. Start again, or play on the screen.";
    this.renderControls();
    this.drawIdle();
  },
  leave: function() {
    this.stop();
    if (this.room) this.room.end();
    this.mode = null; this.drag = false;
    $("h-start").hidden = false;
    $("h-wrap").classList.remove("touch-play");
    this.panels.closeSheets();
    this.renderControls();
    this.status("Pick how to play.", "");
    this.drawIdle();
  },
  enter: function() { var self = this; requestAnimationFrame(function() { self.drawIdle(); self.renderResults(); }); },
  checkAR: function() {
    var btn = $("h-room"), note = $("h-ar-note");
    var no = function(why) { btn.hidden = true; note.textContent = why + " On the screen it works anywhere: drag the probe."; };
    if (!navigator.xr || !window.isSecureContext) { no("The 3D landscape in AR needs Chrome on an Android phone or tablet (over https or localhost)."); return; }
    navigator.xr.isSessionSupported("immersive-ar").then(function(ok) {
      if (ok) { btn.hidden = false; note.textContent = "AR: the ζ landscape on your real table or floor."; }
      else no("This device can't do AR (it needs Chrome on Android with ARCore).");
    }, function() { no("AR isn't available here."); });
  },

  /* ---- input on the screen ---- */
  pointer: function(e) { var r = $("h-canvas").getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; },
  down: function(e) {
    if (this.mode !== "plan" || this.settings.part !== "hunt" || !this.map) return;
    try { $("h-canvas").setPointerCapture(e.pointerId); } catch (err) {}
    this.drag = true; this.move(e);
  },
  move: function(e) {
    if (!this.drag || !this.map) return;
    var p = this.pointer(e), q = this.map.from(p.x, p.y);
    this.setProbe(q[0], q[1]);
  },
  up: function() { this.drag = false; },
  key: function(e) {
    if (this.mode !== "plan" || $("screen-zeta").hidden || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    var s = this.settings;
    if (s.part === "hunt") {
      // Arrows move across the map as drawn: t runs along the longer side.
      var st = e.shiftKey ? 1 : 0.1, horiz = this.map && this.map.horiz;
      var m = (horiz ? { ArrowLeft: [0, -st], ArrowRight: [0, st], ArrowUp: [st / 4, 0], ArrowDown: [-st / 4, 0] }
        : { ArrowLeft: [-st / 4, 0], ArrowRight: [st / 4, 0], ArrowUp: [0, st], ArrowDown: [0, -st] })[e.key];
      if (m) { e.preventDefault(); this.setProbe(this.probe[0] + m[0], this.probe[1] + m[1]); }
    } else if (s.part === "primes" && (e.key === "+" || e.key === "-")) { e.preventDefault(); this.stepK(e.key === "+" ? 1 : -1); }
  },

  /* ---- drawing ---- */
  drawIdle: function() { var c = $("h-canvas"), dims = AR.render.fitCanvas(c); c.getContext("2d").clearRect(0, 0, dims.w, dims.h); },
  draw: function() {
    if (this.mode === "room") { if (this.settings.part !== "hunt") this.drawChartPop(); return; }
    var c = $("h-canvas"), dims = AR.render.fitCanvas(c), ctx = c.getContext("2d"), d = dims.dpr, W = c.clientWidth, H = c.clientHeight;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, dims.w, dims.h); ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.fillStyle = "#070b16"; ctx.fillRect(0, 0, W, H);
    var box = { x: 12, y: 70, w: W - 24, h: H - 82 };
    var p = this.settings.part;
    if (p === "hunt") this.drawHunt(ctx, box);
    else this.drawChart(ctx, box);
  },
  drawChartPop: function() {
    var c = $("h-chartcv"), dims = AR.render.fitCanvas(c), ctx = c.getContext("2d"), d = dims.dpr, W = c.clientWidth, H = c.clientHeight;
    if (!W || !H) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, dims.w, dims.h); ctx.setTransform(d, 0, 0, d, 0, 0);
    this.drawChart(ctx, { x: 4, y: 4, w: W - 8, h: H - 8 });
  },
  drawChart: function(ctx, box) {
    var p = this.settings.part;
    if (p === "primes") this.drawPrimes(ctx, box);
    else if (p === "break") this.drawBreak(ctx, box);
    else this.drawAtoms(ctx, box);
  },

  /* The map of the landscape. t runs along the longer side. */
  makeMap: function(box) {
    var horiz = box.w >= box.h, R = REGION, pad = 34;
    var r = { x: box.x + pad, y: box.y + 6, w: box.w - pad - 6, h: box.h - pad - 6 };
    if (horiz && box.h > 300) r.h -= 96;          // room for the Z(t) strip below
    var to = horiz ? function(s, t) { return [r.x + (t - R.t0) / (R.t1 - R.t0) * r.w, r.y + (R.s1 - s) / (R.s1 - R.s0) * r.h]; }
      : function(s, t) { return [r.x + (s - R.s0) / (R.s1 - R.s0) * r.w, r.y + (R.t1 - t) / (R.t1 - R.t0) * r.h]; };
    var from = horiz ? function(x, y) { return [R.s1 - (y - r.y) / r.h * (R.s1 - R.s0), R.t0 + (x - r.x) / r.w * (R.t1 - R.t0)]; }
      : function(x, y) { return [R.s0 + (x - r.x) / r.w * (R.s1 - R.s0), R.t1 - (y - r.y) / r.h * (R.t1 - R.t0)]; };
    return { horiz: horiz, r: r, to: to, from: from, strip: horiz && box.h > 300 ? { x: r.x, y: r.y + r.h + 30, w: r.w, h: 60 } : null };
  },
  heatImage: function(map) {
    var nt = 500, ns = 72, key = map.horiz + "|" + nt;
    if (this.heat && this.heat.key === key) return this.heat.cv;
    var cv = document.createElement("canvas"), R = REGION;
    cv.width = map.horiz ? nt : ns; cv.height = map.horiz ? ns : nt;
    var ctx = cv.getContext("2d"), img = ctx.createImageData(cv.width, cv.height);
    for (var j = 0; j < cv.height; j++) for (var i = 0; i < cv.width; i++) {
      var u = (i + 0.5) / cv.width, v = (j + 0.5) / cv.height;
      var s = map.horiz ? R.s1 - v * (R.s1 - R.s0) : R.s0 + u * (R.s1 - R.s0), t = map.horiz ? R.t0 + u * (R.t1 - R.t0) : R.t1 - v * (R.t1 - R.t0);
      var c = domainColor(AR.zeta([s, t])), o = (j * cv.width + i) * 4;
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    this.heat = { key: key, cv: cv };
    return cv;
  },
  drawHunt: function(ctx, box) {
    var map = this.map = this.makeMap(box), r = map.r, self = this, to = map.to;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.heatImage(map), r.x, r.y, r.w, r.h);
    // The critical strip's edges, and the critical line.
    ctx.lineWidth = 1; ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.setLineDash([2, 4]);
    [0, 1].forEach(function(s) { var a = to(s, REGION.t0), b = to(s, REGION.t1); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
    var a = to(0.5, REGION.t0), b = to(0.5, REGION.t1); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.setLineDash([]);
    // Axes.
    ctx.fillStyle = "rgba(226,232,240,0.85)"; ctx.font = "12px system-ui, sans-serif";
    for (var t = 0; t <= 50; t += 10) { var q = to(REGION.s0, t); ctx.textAlign = map.horiz ? "center" : "right"; ctx.fillText(String(t), map.horiz ? q[0] : r.x - 6, map.horiz ? r.y + r.h + 14 : q[1] + 4); }
    [-1, 0, 0.5, 1, 2].forEach(function(s) { var q = to(s, 0); ctx.textAlign = map.horiz ? "right" : "center"; ctx.fillText(s === 0.5 ? "½" : String(s), map.horiz ? r.x - 6 : q[0], map.horiz ? q[1] + 4 : r.y + r.h + 14); });
    ctx.textAlign = "left"; ctx.fillStyle = "#fff"; ctx.font = "600 12px system-ui, sans-serif";
    var lab = to(0.5, map.horiz ? 1 : 49); ctx.fillText("Re(s) = ½", lab[0] + 6, lab[1] + (map.horiz ? -6 : 12));
    var pole = to(1, 0.6); ctx.fillText("pole", pole[0] + 6, pole[1] - 4);
    ctx.font = "11px system-ui, sans-serif"; ctx.fillStyle = "rgba(226,232,240,0.75)";
    ctx.fillText(map.horiz ? "height t →" : "↑ height t", map.horiz ? r.x + r.w - 70 : r.x + 4, map.horiz ? r.y + r.h + 28 : r.y + 12);
    // Found zeros.
    HUNT.forEach(function(g, i) {
      if (!self.found[i]) return;
      var q = to(0.5, g);
      ctx.strokeStyle = "#4ade80"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(q[0], q[1], 9, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#4ade80"; ctx.font = "600 11px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillText(AR.ordinal(i + 1), map.horiz ? q[0] : q[0] + 24, map.horiz ? q[1] - 14 : q[1] + 4);
    });
    // The probe.
    var pp = to(this.probe[0], this.probe[1]);
    ctx.strokeStyle = "#fde047"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(pp[0], pp[1], 13, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(pp[0] - 20, pp[1]); ctx.lineTo(pp[0] - 8, pp[1]); ctx.moveTo(pp[0] + 8, pp[1]); ctx.lineTo(pp[0] + 20, pp[1]);
    ctx.moveTo(pp[0], pp[1] - 20); ctx.lineTo(pp[0], pp[1] - 8); ctx.moveTo(pp[0], pp[1] + 8); ctx.lineTo(pp[0], pp[1] + 20); ctx.stroke();
    if (map.strip) this.drawStrip(ctx, map.strip);
  },
  /* Hardy's Z(t) along the line: it crosses 0 at each zero. */
  drawStrip: function(ctx, s) {
    var self = this;
    if (!this._zt) { this._zt = []; for (var i = 0; i <= 500; i++) { var t = 0.1 + i * 0.1; this._zt.push([t, AR.hardyZ(Math.max(1, t))]); } }
    var X = function(t) { return s.x + t / 50 * s.w; }, Y = function(z) { return s.y + s.h / 2 - clamp(z, -4, 4) / 4 * (s.h / 2); };
    ctx.fillStyle = "rgba(15,23,42,0.9)"; ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.strokeStyle = "rgba(148,163,184,0.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(s.x, Y(0)); ctx.lineTo(s.x + s.w, Y(0)); ctx.stroke();
    ctx.strokeStyle = "#f9a8d4"; ctx.lineWidth = 1.6; ctx.beginPath();
    this._zt.forEach(function(p, i) { if (p[0] < 2) return; if (i && p[0] >= 2.05) ctx.lineTo(X(p[0]), Y(p[1])); else ctx.moveTo(X(p[0]), Y(p[1])); });
    ctx.stroke();
    HUNT.forEach(function(g, i) { if (!self.found[i]) return; ctx.fillStyle = "#4ade80"; ctx.beginPath(); ctx.arc(X(g), Y(0), 4, 0, Math.PI * 2); ctx.fill(); });
    ctx.strokeStyle = "#fde047"; ctx.beginPath(); ctx.moveTo(X(this.probe[1]), s.y); ctx.lineTo(X(this.probe[1]), s.y + s.h); ctx.stroke();
    ctx.fillStyle = "rgba(226,232,240,0.85)"; ctx.font = "11px system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillText(this.settings.maths ? "Hardy's Z(t) = e^(iθ(t))·ζ(½ + it): real, |Z| = |ζ|; it crosses 0 at each zero" : "Walking along the dashed line, ζ goes up and down like a wave. Each crossing is a zero.", s.x + 4, s.y - 6);
  },

  /* A generic chart frame. */
  frame: function(ctx, box, title) {
    ctx.fillStyle = "rgba(10,15,30,0.92)"; ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = "#e2e8f0"; ctx.font = "600 13px system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillText(title, box.x + 10, box.y + 18);
    return { x: box.x + 40, y: box.y + 30, w: box.w - 54, h: box.h - 58 };
  },
  axes: function(ctx, r, xt, yt, X, Y, xl, yl) {
    ctx.strokeStyle = "rgba(148,163,184,0.25)"; ctx.lineWidth = 1; ctx.fillStyle = "rgba(226,232,240,0.8)"; ctx.font = "11px system-ui, sans-serif";
    xt.forEach(function(v) { ctx.beginPath(); ctx.moveTo(X(v), r.y); ctx.lineTo(X(v), r.y + r.h); ctx.stroke(); ctx.textAlign = "center"; ctx.fillText(xl ? xl(v) : String(v), X(v), r.y + r.h + 14); });
    yt.forEach(function(v) { ctx.beginPath(); ctx.moveTo(r.x, Y(v)); ctx.lineTo(r.x + r.w, Y(v)); ctx.stroke(); ctx.textAlign = "right"; ctx.fillText(yl ? yl(v) : String(v), r.x - 5, Y(v) + 4); });
  },
  drawPrimes: function(ctx, box) {
    var d = this.ensureData("primes"), k = this.settings.k, zs = AR.onLine(d.zeros.slice(0, k));
    var r = this.frame(ctx, box, this.settings.maths ? "ψ(x) and Riemann's formula with " + k + " zeros" : "The prime staircase (white), rebuilt from " + k + (k === 1 ? " wave" : " waves") + " (orange)");
    var X = function(x) { return r.x + x / X_PRIMES * r.w; }, Y = function(y) { return r.y + r.h - y / 105 * r.h; };
    this.axes(ctx, r, [0, 20, 40, 60, 80, 100], [0, 25, 50, 75, 100], X, Y);
    // The true staircase.
    ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(0), Y(0));
    var prev = 0; d.steps.forEach(function(s) { ctx.lineTo(X(s[0]), Y(prev)); ctx.lineTo(X(s[0]), Y(s[1])); prev = s[1]; });
    ctx.lineTo(X(X_PRIMES), Y(prev)); ctx.stroke();
    // The primes, marked along the bottom.
    ctx.fillStyle = "#93c5fd"; AR.primesUpTo(X_PRIMES).forEach(function(p) { ctx.fillRect(X(p) - 1, r.y + r.h - 6, 2, 6); });
    // Riemann's formula with k zeros.
    var key = k + "|" + r.w;
    if (!this._pc || this._pc.key !== key) {
      var pts = [], n = Math.max(200, Math.round(r.w * 1.5));
      for (var i = 0; i <= n; i++) { var x = 2 + (X_PRIMES - 2) * i / n; pts.push([x, AR.psiExplicit(x, zs)]); }
      this._pc = { key: key, pts: pts };
    }
    ctx.strokeStyle = "#fb923c"; ctx.lineWidth = 2; ctx.beginPath();
    this._pc.pts.forEach(function(p, i) { if (i) ctx.lineTo(X(p[0]), Y(p[1])); else ctx.moveTo(X(p[0]), Y(p[1])); });
    ctx.stroke();
    ctx.fillStyle = "rgba(226,232,240,0.8)"; ctx.textAlign = "right"; ctx.font = "11px system-ui, sans-serif";
    ctx.fillText("x →   (blue ticks: the primes)", r.x + r.w, r.y + r.h + 28);
  },
  breakCurve: function() {
    var d = this.ensureData("break"), b = this.settings.beta, g = HUNT[0];
    return d.err.xs.map(function(x, i) { return [x, d.err.real[i] + AR.offLineShift(x, b, g) / Math.sqrt(x)]; });
  },
  drawBreak: function(ctx, box) {
    var d = this.ensureData("break"), b = this.settings.beta;
    var r = this.frame(ctx, box, this.settings.maths ? "(ψ(x) − x) ÷ √x, with the first zero at β = " + b.toFixed(2) : "How far the primes stray from their average (the error), up to a million");
    var lx = function(x) { return Math.log10(x); }, X = function(x) { return r.x + (lx(x) - 1) / 5 * r.w; }, Y = function(y) { return r.y + r.h / 2 - clamp(y, -12, 12) / 12 * (r.h / 2); };
    this.axes(ctx, r, [10, 100, 1000, 1e4, 1e5, 1e6], [-10, -5, 0, 5, 10], X, Y, function(v) { return v >= 1e4 ? "10^" + Math.round(lx(v)) : String(v); });
    // The band the Riemann hypothesis allows (Schoenfeld 1976).
    ctx.fillStyle = "rgba(74,222,128,0.12)"; ctx.beginPath();
    var xs = d.err.xs.filter(function(x) { return x >= 73.2; });
    xs.forEach(function(x, i) { var y = Math.log(x) * Math.log(x) / (8 * Math.PI); if (i) ctx.lineTo(X(x), Y(y)); else ctx.moveTo(X(x), Y(y)); });
    xs.slice().reverse().forEach(function(x) { ctx.lineTo(X(x), Y(-Math.log(x) * Math.log(x) / (8 * Math.PI))); });
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#86efac"; ctx.font = "11px system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillText(this.settings.maths ? "allowed if RH is true: ±ln²x ÷ 8π" : "allowed if the hypothesis is true", X(2e3), Y(7.5));
    var line = function(pts, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(function(p, i) { if (i) ctx.lineTo(X(p[0]), Y(p[1])); else ctx.moveTo(X(p[0]), Y(p[1])); }); ctx.stroke(); };
    if (b > 0.5) line(this.breakCurve(), "#f87171", 2);
    line(d.err.xs.map(function(x, i) { return [x, d.err.real[i]]; }), "#60a5fa", 1.6);
    ctx.fillStyle = "rgba(226,232,240,0.8)"; ctx.textAlign = "right";
    ctx.fillText("x →  (log scale)", r.x + r.w, r.y + r.h + 28);
  },
  drawAtoms: function(ctx, box) {
    var d = this.ensureData("atoms"), n = 15, max = 3, w = max / n;
    var r = this.frame(ctx, box, this.settings.maths ? "Normalized zero spacings (" + d.spacings.length + ") vs GUE and Poisson" : "How far apart neighbouring zeros are (bars), against nuclear energy levels (curve)");
    var X = function(s) { return r.x + s / max * r.w; }, Y = function(p) { return r.y + r.h - Math.min(p, 1.25) / 1.25 * r.h; };
    this.axes(ctx, r, [0, 0.5, 1, 1.5, 2, 2.5, 3], [0, 0.5, 1], X, Y);
    var bar = function(h, col, off) { ctx.fillStyle = col; h.forEach(function(v, i) { ctx.fillRect(X(i * w) + 1 + off, Y(v), r.w / n / 2 - 2, Y(0) - Y(v)); }); };
    var hz = AR.histogram(d.spacings, max, n);
    if (this.settings.random) { bar(hz, "rgba(244,114,182,0.85)", 0); bar(AR.histogram(d.randomGaps, max, n), "rgba(148,163,184,0.7)", r.w / n / 2); }
    else { ctx.fillStyle = "rgba(244,114,182,0.85)"; hz.forEach(function(v, i) { ctx.fillRect(X(i * w) + 1, Y(v), r.w / n - 2, Y(0) - Y(v)); }); }
    var curve = function(fn, col, dash) { ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.setLineDash(dash || []); ctx.beginPath(); for (var i = 0; i <= 150; i++) { var s = max * i / 150; if (i) ctx.lineTo(X(s), Y(fn(s))); else ctx.moveTo(X(s), Y(fn(s))); } ctx.stroke(); ctx.setLineDash([]); };
    curve(AR.gueSpacing, "#fde047");
    if (this.settings.random) curve(AR.poissonSpacing, "#cbd5e1", [6, 4]);
    ctx.font = "11px system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillStyle = "#fde047"; ctx.fillText(this.settings.maths ? "GUE (Wigner–Dyson)" : "energy levels of heavy nuclei", X(1.55), Y(0.85));
    if (this.settings.random) { ctx.fillStyle = "#cbd5e1"; ctx.fillText(this.settings.maths ? "Poisson e^(−s)" : "random numbers", X(0.12), Y(1.02)); }
    ctx.fillStyle = "rgba(226,232,240,0.8)"; ctx.textAlign = "right";
    ctx.fillText("gap ÷ average gap →", r.x + r.w, r.y + r.h + 28);
  },

  init: function() {
    var self = this;
    self.loadSettings();
    self.panels = makePanels($("screen-zeta"), "zeta", function() { self.renderResults(); });
    $("h-plan").addEventListener("click", function() { self.startPlan(); });
    $("h-room").addEventListener("click", function() { self.startRoom(); });
    $("h-part").addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setPart(b.getAttribute("data-v")); });
    $("h-size").addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setSize(b.getAttribute("data-v")); });
    $("h-hint").addEventListener("click", function() { self.hint(); });
    $("h-kless").addEventListener("click", function() { self.stepK(-1); });
    $("h-kmore").addEventListener("click", function() { self.stepK(1); });
    $("h-beta").addEventListener("input", function() { self.setBeta(Number($("h-beta").value)); });
    $("h-random").addEventListener("click", function() { self.toggleRandom(); });
    $("h-maths").addEventListener("click", function() { self.toggleMaths(); });
    $("h-move").addEventListener("click", function() { self.placing = true; self.toast("Tap a table or the floor for the landscape", "info"); });
    $("h-clear").addEventListener("click", function() { self.found = {}; self.done = {}; self.renderResults(); });
    var cv = $("h-canvas");
    cv.addEventListener("pointerdown", function(e) { self.down(e); });
    cv.addEventListener("pointermove", function(e) { self.move(e); });
    cv.addEventListener("pointerup", function(e) { self.up(e); });
    cv.addEventListener("pointercancel", function() { self.drag = false; });
    document.addEventListener("keydown", function(e) { self.key(e); });
    var snd = $("h-sound");
    snd.checked = self.settings.sound;
    snd.addEventListener("change", function() { self.settings.sound = snd.checked; Sounds.enabled = snd.checked; self.saveSettings(); });
    self.renderControls();
    self.readouts();
    self.renderResults();
    self.checkAR();
  }
};
