/* Experiment 13 in the app: Archimedes' tombstone. A glass cone, a glass
 * sphere and a glass cylinder, all the same size, stand on your table
 * (AR) or on the screen. Three parts:
 *  ① Cones: guess how many cones of water fill the cylinder, then fill the
 *    cone at its tap and pour, again and again: it takes exactly 3.
 *  ② Sphere: the same with the sphere: 1½ (half the second one is left).
 *  ③ Splash: fill the cylinder to the brim, lower a solid ball (the same
 *    sphere) into it, and the water it pushes out spills over. Lift it out
 *    and pour what's left into the cone: exactly one cone. So
 *    cylinder = sphere + cone, the picture on Archimedes' grave.
 * Maths: core/archimedes.js. Drawing: app/arch3d.js. */
import * as AR from "../core/index.js";
import { Sounds } from "../lab/sounds.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { makeInvestigation } from "./investigate.js";

export var SIZES = { S: 0.04, M: 0.05, L: 0.06 };   // radius (m)
var GAP = 0.05, TAP_UP = 0.075, PUDDLE_DEPTH = 0.008;
var PARTS = ["cones", "sphere", "splash"];
var TILT = { cone: 125, sphere: 155, cylinder: 118 };     // degrees, to pour it out
var GUESSES = { cones: [1, 2, 3, 4, 5], sphere: [1, 1.5, 2, 2.5, 3] };
var SPLASH_STEPS = ["fill", "drop", "lift", "pour", "again"];

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function lerp(a, b, t) { return a.map(function(x, i) { return x + (b[i] - x) * t; }); }
function ml(v) { return Math.round(AR.mL(v)); }
/* Lengths as people say them: 5 cm, 3.3 cm. */
export function cm(m) { var x = Math.round(m * 1000) / 10; return (x % 1 ? x.toFixed(1) : String(x)) + " cm"; }
/* The sizes you measure, to work the volume out from. */
export function sizeText(kind, r) { return kind === "sphere" ? "r = " + cm(r) : "r = " + cm(r) + ", h = " + cm(2 * r); }
/* Your answer (mL) against the true volume: right within 5% (π ≈ 3 is fine). */
export function checkVolume(kind, r, answer) {
  var t = AR.mL(AR.solidVolume(kind, r)), a = parseFloat(String(answer).replace(",", "."));
  if (!isFinite(a) || a <= 0) return { ok: false, empty: true, truth: t };
  return { ok: Math.abs(a - t) <= 0.05 * t, truth: t, off: a / t };
}
var HINTS = { cone: "cone = ⅓ × π r² × h", sphere: "sphere = 4⁄3 × π r³", cylinder: "cylinder = π r² × h" };

export var Arch = {
  settings: null, panels: null, mode: null, view: null, placing: false, placed: false,
  V: null, ball: null, anim: null, stream: null, spill: 0, spillT: 0, tomb: false,
  poured: { cones: 0, sphere: 0 }, guess: {}, tries: [], done: {}, step: 0, _ui: {}, lastT: 0,
  answers: {}, calc: {}, calcMsg: "", hints: false,
  made: null,            // a made experiment (investigate.js): pour until the cylinder is full, counted by the lab

  loadSettings: function() {
    var s = store.get("arch", {});
    this.settings = { part: PARTS.indexOf(s.part) >= 0 ? s.part : "cones", size: SIZES[s.size] ? s.size : "M", sound: s.sound !== false };
    Sounds.enabled = this.settings.sound;
  },
  saveSettings: function() { var s = this.settings; store.set("arch", { part: s.part, size: s.size, sound: s.sound }); },
  r: function() { return SIZES[this.settings.size]; },
  /* Where everything stands (centres, metres on the table: x right, y up, z toward you). */
  layout: function() {
    var r = this.r(), dx = 2 * r + GAP;
    var mk = function(kind, x) { return { kind: kind, home: [x, r, 0], pos: [x, r, 0], tilt: 0, vol: 0, cap: AR.solidVolume(kind, r) }; };
    this.V = { cone: mk("cone", -dx), cylinder: mk("cylinder", 0), sphere: mk("sphere", dx) };
    this.ball = { home: [dx, r, 0], pos: [dx, r, 0] };
    this.anim = null; this.stream = null; this.spill = 0; this.spillT = 0; this.tomb = false;
    this.poured = { cones: 0, sphere: 0 }; this.step = 0;
  },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id); el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("a-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("a-toast");
    el.textContent = msg; el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 4000);
  },

  /* ---- water ---- */
  level: function(v) { return AR.levelFor(v.kind, this.r(), v.vol); },
  /* The cylinder's water level with the ball in it (bottom of the ball at b, from the table). */
  cylLevel: function() {
    var c = this.V.cylinder, r = this.r(), b = this.ball.pos[1] - r, inCyl = this.settings.part === "splash" && Math.abs(this.ball.pos[0]) < 1e-6;
    if (!inCyl) return { y: this.level(c), over: 0 };
    var sub = function(y) { return AR.capVolume(r, clamp(y - b, 0, 2 * r)); };
    var lo = 0, hi = 2 * r;
    if (c.vol + sub(2 * r) >= c.cap) return { y: 2 * r, over: c.vol + sub(2 * r) - c.cap };
    for (var i = 0; i < 50; i++) { var m = (lo + hi) / 2; if (Math.PI * r * r * m - sub(m) < c.vol) lo = m; else hi = m; }
    return { y: (lo + hi) / 2, over: 0 };
  },
  /* The point the water leaves from when the vessel is tilted (its lip, toward side s). */
  lip: function(v, s) {
    var r = this.r(), L = v.kind === "sphere" ? [s * 0.24 * r, 0.97 * r] : [s * r, r], th = v.tilt * Math.PI / 180;
    return [v.pos[0] + L[0] * Math.cos(th) - L[1] * Math.sin(th), v.pos[1] + L[0] * Math.sin(th) + L[1] * Math.cos(th), v.pos[2]];
  },
  /* Where the source must be, tilted all the way, to pour into the target. */
  pourPose: function(src, dst) {
    var r = this.r(), s = dst.home[0] > src.home[0] ? 1 : -1, th = -s * TILT[src.kind], t = th * Math.PI / 180;
    var L = src.kind === "sphere" ? [s * 0.24 * r, 0.97 * r] : [s * r, r];
    var RL = [L[0] * Math.cos(t) - L[1] * Math.sin(t), L[0] * Math.sin(t) + L[1] * Math.cos(t)];
    var lipX = dst.home[0] - s * 0.35 * r, lipY = dst.home[1] + r + 0.02;
    return { pos: [lipX - RL[0], lipY - RL[1], src.home[2]], tilt: th, side: s };
  },

  /* ---- actions ---- */
  busy: function() { return !!this.anim; },
  vessel: function() { return this.settings.part === "sphere" ? this.V.sphere : this.V.cone; },
  fill: function(v) {
    v = v || this.vessel();
    if (this.busy()) return;
    if (v.vol >= v.cap * 0.999) { this.toast("It's already full. Pour it in!", "info"); return; }
    this.anim = { kind: "fill", v: v, t: 0, rate: v.cap / 1.3 };
    Sounds.grab();
  },
  pourIn: function() {
    var v = this.vessel(), part = this.settings.part;
    if (this.busy()) return;
    if (this.guess[part] == null && !this.made) { this.askGuess(); return; }
    if (v.vol < v.cap * 0.01) { this.toast("It's empty: fill it at the tap first 🚰", "warn"); return; }
    if (this.V.cylinder.vol >= this.V.cylinder.cap * 0.999) { this.toast("The cylinder is full! Press ↺ to empty it.", "info"); return; }
    this.startPour(v, this.V.cylinder);
  },
  startPour: function(src, dst) {
    var p = this.pourPose(src, dst);
    this.anim = { kind: "pour", src: src, dst: dst, t: 0, phase: "go", from: src.home.slice(), to: p.pos, tilt: p.tilt, side: p.side, rate: AR.solidVolume("cone", this.r()) / 1.3, moved: 0 };
  },
  empty: function() {
    if (this.busy()) return;
    var p = this.settings.part;
    this.V.cylinder.vol = 0; this.vessel().vol = 0;
    if (p !== "splash") this.poured[p] = 0;
    this.spill = 0; this.toast("Emptied. Start again!", "info");
  },
  askGuess: function() {
    var p = this.settings.part, pop = $("a-guess");
    if (!GUESSES[p]) return;
    $("a-guess-q").textContent = p === "cones" ? "Guess first: how many cones of water will fill the cylinder?" : "Guess first: how many spheres of water will fill the cylinder?";
    var box = $("a-guess-opts"), self = this;
    box.textContent = "";
    GUESSES[p].forEach(function(g) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "pill-btn"; b.textContent = AR.fmtPours(g);
      b.addEventListener("click", function() { self.setGuess(g); });
      box.appendChild(b);
    });
    pop.hidden = false;
  },
  setGuess: function(g) {
    var p = this.settings.part;
    this.guess[p] = g;
    $("a-guess").hidden = true;
    this.toast("You guessed " + AR.fmtPours(g) + ". Now fill and pour to find out!", "info");
  },
  /* Part ③: one button walks through the steps. */
  splashStep: function() {
    if (this.busy()) return;
    var st = SPLASH_STEPS[this.step], c = this.V.cylinder, r = this.r();
    if (st === "fill") { c.vol = 0; this.spill = 0; this.tomb = false; this.V.cone.vol = 0; this.fill(c); }
    else if (st === "drop") this.anim = { kind: "drop", t: 0, from: this.ball.home.slice(), over: [0, 2 * r + r + 0.03, 0], down: [0, r, 0] };
    else if (st === "lift") this.anim = { kind: "lift", t: 0, from: this.ball.pos.slice(), over: [0, 2 * r + r + 0.03, 0], home: this.ball.home.slice() };
    else if (st === "pour") { this.V.cone.vol = 0; this.startPour(c, this.V.cone); }
    else { this.step = 0; c.vol = 0; this.V.cone.vol = 0; this.spill = 0; this.tomb = false; this.renderControls(); return; }
  },
  nextSplash: function() { this.step = Math.min(SPLASH_STEPS.length - 1, this.step + 1); this.renderControls(); },

  /* ---- each frame ---- */
  tick: function(now) {
    var dt = (this.lastT ? Math.min(0.1, (now - this.lastT) / 1000) : 0) * (this.speed || 1);   // speed: tests run it faster
    this.lastT = now;
    this.spillT = Math.max(0, this.spillT - dt);
    var a = this.anim;
    this.stream = null;
    if (!a) return;
    a.t += dt;
    if (a.kind === "fill") this.tickFill(a, dt);
    else if (a.kind === "pour") this.tickPour(a, dt);
    else this.tickBall(a, dt);
  },
  tickFill: function(a, dt) {
    var v = a.v, r = this.r(), lv = this.level(v);
    v.vol = Math.min(v.cap, v.vol + a.rate * dt);
    this.stream = { a: [v.home[0], 2 * r + TAP_UP - 0.008, 0], b: [v.home[0], v.home[1] - r + (v.kind === "cylinder" ? this.cylLevel().y : lv), 0] };
    if (v.vol >= v.cap) {
      this.anim = null;
      Sounds.release();
      if (v.kind === "cylinder" && this.settings.part === "splash") { this.toast("Full to the brim. Now lower the ball in, slowly…", "info"); this.nextSplash(); }
    }
  },
  tickPour: function(a, dt) {
    var src = a.src, dst = a.dst, GO = 1.3, BACK = 1.2;
    if (a.phase === "go") {
      var k = smooth(a.t / GO);
      src.pos = lerp(a.from, a.to, k); src.tilt = a.tilt * k;
      if (a.t >= GO) { a.phase = "pour"; a.t = 0; }
    } else if (a.phase === "pour") {
      var dCap = dst.cap, p = AR.pourWater(Math.min(src.vol, a.rate * dt), dst.vol, dCap), lip = this.lip(src, a.side);
      src.vol -= p.moved; dst.vol = p.to; a.moved += p.moved;
      if (src.vol < src.cap * 1e-9) src.vol = 0;
      var top = dst.kind === "cylinder" ? this.cylLevel().y : this.level(dst);
      this.stream = { a: lip, b: [lip[0], dst.home[1] - this.r() + top, lip[2]] };
      if (p.full || src.vol <= 0) { a.phase = "back"; a.t = 0; this.afterPour(a, p.full); }
    } else {
      var kb = smooth(a.t / BACK);
      src.pos = lerp(a.to, a.from, kb); src.tilt = a.tilt * (1 - kb);
      if (a.t >= BACK) { src.pos = src.home.slice(); src.tilt = 0; this.anim = null; }
    }
  },
  afterPour: function(a, full) {
    var part = this.settings.part, src = a.src, dst = a.dst;
    Sounds.release();
    if (part === "splash") {
      var exact = Math.abs(dst.vol - dst.cap) < dst.cap * 1e-6 && src.vol === 0;
      if (exact) { this.done.oneCone = true; this.tomb = true; Sounds.grab(); this.toast("Exactly one cone! So the cylinder = the sphere + the cone. That's the picture on Archimedes' grave.", "ok"); }
      this.nextSplash(); this.renderResults();
      return;
    }
    this.poured[part] += a.moved / src.cap;
    if (full && this.made && this.made.target()) {
      Sounds.grab();
      this.madeSaid = performance.now();
      this.made.run({ hand: null, outputs: { pours: this.poured[part], volume: AR.mL(src.cap) } });
      return;
    }
    if (full) {
      var n = this.poured[part], g = this.guess[part], name = part === "cones" ? "cones" : "spheres";
      this.tries.push({ part: part, guess: g, took: n });
      this.done[part] = true;
      Sounds.grab();
      this.toast("Full! It took " + AR.fmtPours(n) + " " + name + (g != null ? ". You guessed " + AR.fmtPours(g) + (Math.abs(g - n) < 0.01 ? ": right! 🎉" : ".") : "."), "ok");
      this.renderResults();
    }
  },
  tickBall: function(a, dt) {
    var b = this.ball, c = this.V.cylinder;
    if (a.kind === "drop") {
      var OVER = 0.9, DOWN = 2.8;
      if (a.t < OVER) b.pos = lerp(a.from, a.over, smooth(a.t / OVER));
      else b.pos = lerp(a.over, a.down, smooth((a.t - OVER) / DOWN));
      if (a.t >= OVER) b.pos[0] = 0;
      var L = this.cylLevel();
      if (L.over > 0) { c.vol -= L.over; this.spill += L.over; this.spillT = 0.4; }
      if (a.t >= OVER + DOWN) {
        this.anim = null; this.done.splash = true; Sounds.release(); this.renderResults();
        this.toast("Splash! The water that spilled is exactly the ball's own volume. Now lift it out.", "ok");
        this.nextSplash();
      }
    } else {
      var UP = 2.2, HOME = 0.9;
      if (a.t < UP) b.pos = lerp(a.from, a.over, smooth(a.t / UP));
      else b.pos = lerp(a.over, a.home, smooth((a.t - UP) / HOME));
      if (a.t >= UP + HOME) {
        b.pos = b.home.slice(); this.anim = null;
        this.toast("What's left stands " + cm(this.cylLevel().y) + " high: a third of the cylinder. Will it fill the cone?", "info");
        this.nextSplash();
      }
    }
  },

  /* ---- what the 3D view draws ---- */
  scene: function() {
    var r = this.r(), self = this, part = this.settings.part, cl = this.cylLevel();
    var vs = ["cone", "sphere", "cylinder"].map(function(k) {
      var v = self.V[k];
      return { kind: k, homeX: v.home[0], pos: v.pos, tilt: v.tilt, level: k === "cylinder" ? cl.y : self.level(v), home: v.pos === v.home || (v.pos[0] === v.home[0] && v.pos[1] === v.home[1]),
        show: !(k === "sphere" && part === "splash"), label: k + " · " + sizeText(k, r) };
    });
    return {
      r: r, vessels: vs, stream: this.stream,
      ball: part === "splash" ? this.ball.pos : null,
      spill: { shell: this.spillT > 0, puddle: this.spill > 0 ? Math.sqrt(this.spill / PUDDLE_DEPTH / Math.PI) : 0 },
      taps: ["cone", "sphere", "cylinder"].filter(function(k) { return !(k === "sphere" && part === "splash"); }).map(function(k) { return [self.V[k].home[0], 2 * r + TAP_UP, 0]; }),
      tomb: this.tomb
    };
  },

  /* ---- words ---- */
  checks: function() {
    return [
      { id: "cones", text: "① Fill the cylinder with cones of water" },
      { id: "sphere", text: "② Fill the cylinder with spheres of water" },
      { id: "splash", text: "③ Lower the ball into the full cylinder: splash!" },
      { id: "oneCone", text: "③ Pour what's left into the cone: exactly one cone" },
      { id: "calc", text: "✎ Work out the three volumes from r and h" }
    ].map(function(c) { c.ok = !!this.done[c.id]; return c; }, this);
  },
  readouts: function() {
    var s = this.settings, part = s.part, c = this.V.cylinder, r = this.r();
    var goal = part === "cones" ? "① How many cones fill the cylinder?" : part === "sphere" ? "② How many spheres fill it?" : "③ Archimedes' splash";
    this.setText("a-goal", goal); this.setText("a-xr-goal", goal);
    if (!this.mode) { this.status("Pick how to play.", ""); this.setText("a-info", ""); return; }
    if (this.mode === "room" && !this.placed) { this.status("Point at a table, and tap to put them there.", ""); this.setText("a-info", "Move the phone slowly so it can see the table."); return; }
    var cyl = "Water in the cylinder: " + cm(this.cylLevel().y) + " high, of " + cm(2 * r);
    if (part !== "splash") {
      var v = this.vessel(), name = part === "cones" ? "cone" : "sphere", a = this.anim;
      if (this.done[part] && c.vol >= c.cap * 0.999) this.status(part === "cones" ? "Exactly 3 cones! A cone holds a third of the cylinder." : "1½ spheres, and half the sphere is still left! A sphere holds two thirds of the cylinder.", "ok");
      else if (a && a.kind === "fill") this.status("Filling the " + name + "…", "");
      else if (a && a.kind === "pour") this.status("Pouring…", "");
      else if (this.guess[part] == null) this.status("First, guess: how many " + name + "s of water will fill the cylinder? Press 🫗 Pour to guess.", "");
      else if (v.vol < v.cap * 0.01) this.status("Fill the " + name + " at its tap 🚰", "");
      else this.status("Pour it into the cylinder 🫗", "");
      this.setText("a-info", (part === "cones" ? "Cones" : "Spheres") + " poured: " + AR.fmtPours(this.poured[part]) + " · " + cyl + (this.guess[part] != null ? " · your guess: " + AR.fmtPours(this.guess[part]) : ""));
    } else {
      var st = SPLASH_STEPS[this.step];
      var say = { fill: "Fill the cylinder right to the brim.", drop: "Lower the solid ball into the full cylinder. Where will the water go?",
        lift: "The ball pushed out its own volume. Lift it out: how much water is left?", pour: "A third of the cylinder is left. Pour it into the cone…",
        again: "Cylinder = sphere + cone. Archimedes was so proud of this that he asked for it on his grave." }[st];
      if (this.anim && this.anim.kind === "drop") say = "The ball pushes the water up and over the top…";
      this.status(say, st === "again" ? "ok" : "");
      this.setText("a-info", cyl + (this.spill ? " · spilled: the ball's volume (r = " + cm(r) + ")" : ""));
    }
    var b = $("a-step");
    if (b) b.disabled = this.busy();
    if (this.made && performance.now() - (this.madeSaid || -1e9) < 3000) return;
    var mt = this.made && this.made.target();
    if (mt && this.mode && !this.busy()) {
      var vs = this.vessel(), nm = this.settings.part === "sphere" ? "sphere" : "cone";
      this.status(vs.vol < vs.cap * 0.01 ? "Fill the " + nm + " at its tap 🚰, then pour it into the cylinder. Poured so far: " + AR.fmtPours(this.poured[this.settings.part]) + "."
        : "Pour it into the cylinder 🫗 (poured so far: " + AR.fmtPours(this.poured[this.settings.part]) + ")", "");
    }
  },
  renderControls: function() {
    var s = this.settings, self = this;
    $("a-part").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === s.part)); });
    $("a-size").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === s.size)); });
    document.querySelectorAll("#screen-arch [data-part]").forEach(function(el) { el.hidden = el.getAttribute("data-part").split(" ").indexOf(s.part) < 0; });
    document.querySelectorAll("#screen-arch .room-only").forEach(function(el) { el.hidden = self.mode !== "room"; });
    var name = s.part === "sphere" ? "sphere" : "cone";
    $("a-fill").textContent = "🚰 Fill the " + name;
    $("a-step").textContent = { fill: "🚰 Fill to the brim", drop: "⬇️ Lower the ball in", lift: "⬆️ Lift it out", pour: "🫗 Pour into the cone", again: "↺ Again" }[SPLASH_STEPS[this.step]];
  },
  setPart: function(p) {
    if (PARTS.indexOf(p) < 0 || this.busy()) return;
    this.settings.part = p; this.saveSettings();
    var c = this.V.cylinder; c.vol = 0; this.V.cone.vol = 0; this.V.sphere.vol = 0; this.spill = 0; this.tomb = false; this.step = 0;
    if (p !== "splash") this.poured[p] = 0;
    $("a-guess").hidden = true;
    this.renderControls();
    if (this.mode && GUESSES[p] && this.guess[p] == null && !this.made) this.askGuess();
  },
  setSize: function(k) { if (!SIZES[k] || this.busy()) return; this.settings.size = k; this.saveSettings(); this.layout(); this.resetCalc(); this.renderControls(); this.renderResults(); },
  renderResults: function() {
    var r = this.r(), C = this.checks(), n = C.filter(function(c) { return c.ok; }).length;
    $("a-head").textContent = n + " of " + C.length;
    $("a-count").textContent = String(n);
    var ul = $("a-checks"); ul.textContent = "";
    C.forEach(function(c) { var li = document.createElement("li"); li.textContent = (c.ok ? "✓ " : "○ ") + c.text; if (c.ok) li.className = "done"; ul.appendChild(li); });
    var rows = $("a-rows"), self = this, done = this.done; rows.textContent = "";
    ["cone", "sphere", "cylinder"].forEach(function(k) {
      var tr = document.createElement("tr"), td = function(t) { var c = document.createElement("td"); if (t != null) c.textContent = t; tr.appendChild(c); return c; };
      td(k); td(sizeText(k, r));
      var cell = td(), inp = document.createElement("input");
      inp.type = "number"; inp.inputMode = "decimal"; inp.min = "0"; inp.step = "any"; inp.className = "calc-in"; inp.setAttribute("data-k", k);
      inp.setAttribute("aria-label", "Your volume for the " + k + ", in mL"); inp.placeholder = "? mL";
      inp.value = self.answers[k] || "";
      inp.addEventListener("input", function() { self.answers[k] = inp.value; });
      cell.appendChild(inp);
      var mark = document.createElement("span"); mark.className = "calc-mark";
      if (self.calc[k]) { mark.textContent = " ✓ " + ml(AR.solidVolume(k, r)) + " mL"; tr.className = "ok"; }
      cell.appendChild(mark);
      td(k === "cylinder" ? "1" : (k === "cone" ? done.cones : done.sphere) ? (k === "cone" ? "3" : "1½") : "?");
      rows.appendChild(tr);
    });
    $("a-hint").textContent = this.hints ? HINTS.cone + " · " + HINTS.sphere + " · " + HINTS.cylinder + " · use cm: 1 cm³ = 1 mL" : "";
    $("a-hint-btn").hidden = this.hints;
    this.setText("a-calc-msg", this.calcMsg);
    var tries = this.tries.map(function(t) { return (t.part === "cones" ? "cones" : "spheres") + ": guessed " + AR.fmtPours(t.guess) + ", took " + AR.fmtPours(t.took); });
    var d = this.done, found = d.cones && d.sphere;
    $("a-summary").textContent = (found ? "Cone : sphere : cylinder = 1 : 2 : 3. So 3 cones fill the cylinder, 1½ spheres do, and a sphere plus a cone fill it exactly. It works for any size: here r = " + cm(r) + "."
      : "Guess, pour and find out, then work the volumes out yourself from r and h. Here r = " + cm(r) + ".") + (tries.length ? " Your tries: " + tries.join("; ") + "." : "");
  },

  /* Check the volumes typed in Results. */
  checkCalc: function() {
    var r = this.r(), self = this, bad = [], empty = 0;
    ["cone", "sphere", "cylinder"].forEach(function(k) {
      var c = checkVolume(k, r, self.answers[k] || "");
      if (c.empty) { empty++; return; }
      self.calc[k] = c.ok;
      if (!c.ok) bad.push(k + (c.off > 1.5 || c.off < 0.67 ? " (way off: did you use cm? 1 cm³ = 1 mL)" : " (close, check your sums)"));
    });
    var all = this.calc.cone && this.calc.sphere && this.calc.cylinder;
    if (all) {
      this.done.calc = true;
      this.calcMsg = "All three right! " + ml(AR.solidVolume("cone", r)) + " : " + ml(AR.solidVolume("sphere", r)) + " : " + ml(AR.solidVolume("cylinder", r)) + " mL is 1 : 2 : 3.";
      Sounds.grab();
    } else if (empty === 3) this.calcMsg = "Type a volume in mL for each shape first.";
    else this.calcMsg = bad.length ? "Not yet: " + bad.join("; ") + "." : "So far so good. Now the others.";
    this.renderResults();
  },
  /* A new size: new sums. */
  resetCalc: function() { this.answers = {}; this.calc = {}; this.calcMsg = ""; },

  /* ---- starting and stopping ---- */
  start: function(how) {
    var self = this, btn = $(how === "room" ? "a-room" : "a-plan");
    Sounds.unlock();
    btn.disabled = true;
    $("a-ar-note").textContent = how === "room" ? "Starting AR… (the first time, the 3D library downloads, about 700 KB)" : "Loading the 3D view…";
    import("./arch3d.js").then(function(m) { return how === "room" ? m.startRoom(self) : m.startScreen(self, $("a-canvas")); }).then(function(v) {
      self.view = v; self.mode = how === "room" ? "room" : "plan"; self.placed = how !== "room"; self.placing = how === "room";
      $("a-start").hidden = true;
      $("a-wrap").classList.add("touch-play");
      keepAwake(true);
      self.renderControls();
      if (how !== "room") { self.toast("Drag to look round. Pinch to zoom.", "info"); if (GUESSES[self.settings.part] && self.guess[self.settings.part] == null && !self.made) self.askGuess(); }
    }).catch(function(err) {
      $("a-ar-note").textContent = (how === "room" ? "AR" : "The 3D view") + " couldn't start: " + ((err && err.message) || err) + ".";
    }).then(function() { btn.disabled = false; });
  },
  /* ---------- a made experiment ---------- */
  investigate: function(desc) {
    var self = this;
    if (self.made) self.made.close();
    self.made = makeInvestigation(desc, {
      prefix: "a",
      applyTrial: function(v) { self.applyTrial(v); },
      matches: function(v) { return Math.abs(self.r() - v.size) < 1e-9 && self.settings.part === (v.shape === "sphere" ? "sphere" : "cones"); },
      toast: function(m, k) { self.toast(m, k); },
      status: function(m, c) { self.status(m, c); }
    });
    var note = $("a-start-inv");
    note.textContent = "Your experiment: " + desc.question;
    note.hidden = false;
  },
  stopInvestigation: function() {
    if (this.made) this.made.close();
    this.made = null;
    $("a-start-inv").hidden = true;
  },
  /* Set up one trial: the solids at this size, the cone or sphere to pour, all empty. */
  applyTrial: function(v) {
    var key = Object.keys(SIZES).filter(function(k) { return Math.abs(SIZES[k] - v.size) < 1e-9; })[0];
    this.anim = null;
    if (key && key !== this.settings.size) { this.settings.size = key; this.saveSettings(); this.layout(); this.resetCalc(); }
    this.setPart(v.shape === "sphere" ? "sphere" : "cones");
    this.renderControls(); this.renderResults();
  },
  landed: function() {
    this.placed = true; this.placing = false;
    Sounds.grab();
    this.toast("They're on your table. Walk round them!", "ok");
    if (GUESSES[this.settings.part] && this.guess[this.settings.part] == null && !this.made) this.askGuess();
  },
  viewEnded: function() {
    this.view = null; this.mode = null; this.anim = null;
    keepAwake(false);
    $("a-start").hidden = false;
    $("a-wrap").classList.remove("touch-play");
    $("a-guess").hidden = true;
    this.renderControls();
  },
  leave: function() { if (this.view) this.view.end(); this.panels.closeSheets(); },
  enter: function() { this.renderResults(); },
  checkAR: function() {
    var btn = $("a-room"), note = $("a-ar-note");
    var no = function(why) { btn.hidden = true; note.textContent = why + " On the screen, drag to look round."; };
    if (!navigator.xr || !window.isSecureContext) { no("AR needs Chrome on an Android phone or tablet (over https or localhost)."); return; }
    navigator.xr.isSessionSupported("immersive-ar").then(function(ok) {
      if (ok) { btn.hidden = false; note.textContent = "AR: the three glass shapes stand on your real table."; }
      else no("This device can't do AR (it needs Chrome on Android with ARCore).");
    }, function() { no("AR isn't available here."); });
  },

  init: function() {
    var self = this;
    self.loadSettings();
    self.layout();
    self.panels = makePanels($("screen-arch"), "arch", function() { self.renderResults(); });
    $("a-plan").addEventListener("click", function() { self.start("plan"); });
    $("a-room").addEventListener("click", function() { self.start("room"); });
    $("a-part").addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setPart(b.getAttribute("data-v")); });
    $("a-size").addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setSize(b.getAttribute("data-v")); });
    $("a-fill").addEventListener("click", function() { self.fill(); });
    $("a-pour").addEventListener("click", function() { self.pourIn(); });
    $("a-empty").addEventListener("click", function() { self.empty(); });
    $("a-step").addEventListener("click", function() { self.splashStep(); });
    $("a-move").addEventListener("click", function() { self.placing = true; self.toast("Tap a table to move them there", "info"); });
    $("a-guess-x").addEventListener("click", function() { $("a-guess").hidden = true; });
    $("a-inv-x").addEventListener("click", function() { self.stopInvestigation(); });
    $("a-clear").addEventListener("click", function() { self.done = {}; self.tries = []; self.guess = {}; self.hints = false; self.resetCalc(); self.renderResults(); });
    $("a-calc").addEventListener("click", function() { self.checkCalc(); });
    $("a-hint-btn").addEventListener("click", function() { self.hints = true; self.renderResults(); });
    var snd = $("a-sound");
    snd.checked = self.settings.sound;
    snd.addEventListener("change", function() { self.settings.sound = snd.checked; Sounds.enabled = snd.checked; self.saveSettings(); });
    self.renderControls();
    self.readouts();
    self.renderResults();
    self.checkAR();
  }
};
