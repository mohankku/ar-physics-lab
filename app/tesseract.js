/* Experiment 12 in the app: a shadow from the 4th dimension (the tesseract).
 * Three parts, each a glowing 3D thing on your real table (AR) or on the
 * screen (drag to walk round it):
 *  ① Shadow: a cube floats under a lamp and throws its shadow on the table.
 *    Turn it until the shadow is a square inside a square: that's how a
 *    flat creature would see a cube (Abbott's Flatland, 1884).
 *  ② Tesseract: one dimension up. The 4D cube's shadow in our space is a
 *    cube inside a cube; turning it through the 4th dimension turns it
 *    inside out. Light up its 8 cubes one by one.
 *  ③ Unfold: a cube opens into a cross of 6 squares; the tesseract into a
 *    3D cross of 8 cubes (Dalí's Corpus Hypercubus, 1954).
 * Maths: core/hyper.js. Drawing (screen and AR): app/tess3d.js. */
import * as AR from "../core/index.js";
import { Sounds } from "../lab/sounds.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";

export var UNIT = 0.05;           // metres per unit: the cube is 10 cm across
var FLOAT = 4.4;                  // units: how high the cube / tesseract floats above the table (22 cm)
var LAMP = 9;                     // units: the lamp's height (45 cm)
var D4 = 3;                       // the 4D lamp's distance, for the tesseract's shadow
var SPEED = 0.9;                  // rad/s while a turn button is held
var PARTS = ["shadow", "tess", "unfold"];
var CELL_COLORS = [0x22d3ee, 0xa78bfa, 0xf472b6, 0xfb923c, 0x4ade80, 0xfacc15, 0x60a5fa, 0xf87171];

/* The turn buttons for each part: [label, axis i, axis j]. */
export var TURNS = {
  shadow: [["↔ Turn", 0, 1], ["↕ Tilt", 1, 2], ["⤢ Roll", 0, 2]],
  tess: [["XW", 0, 3], ["YW", 1, 3], ["ZW", 2, 3], ["↔ Turn", 0, 1]]
};

function mix(a, b, t) {
  var ar = a >> 16 & 255, ag = a >> 8 & 255, ab = a & 255, br = b >> 16 & 255, bg = b >> 8 & 255, bb = b & 255;
  return Math.round(ar + (br - ar) * t) << 16 | Math.round(ag + (bg - ag) * t) << 8 | Math.round(ab + (bb - ab) * t);
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export var Tess = {
  settings: null, panels: null, mode: null, view: null, placing: false, placed: false,
  M3: null, M4: null, cell: -1, lit: {}, fold: 0, foldDir: 0, wTurn: 0, turned: false,
  held: null, done: {}, _ui: {}, lastT: 0,

  loadSettings: function() {
    var s = store.get("tess", {});
    this.settings = { part: PARTS.indexOf(s.part) >= 0 ? s.part : "shadow", net: s.net === 3 ? 3 : 4, spin: !!s.spin, sound: s.sound !== false };
    Sounds.enabled = this.settings.sound;
  },
  saveSettings: function() { var s = this.settings; store.set("tess", { part: s.part, net: s.net, spin: s.spin, sound: s.sound }); },
  reset: function() {
    this.M3 = AR.hyperRotate(AR.hyperRotate(AR.hyperIdentity(3), 1, 2, 0.55), 0, 1, 0.65);   // tilted: the shadow starts lopsided
    this.M4 = AR.hyperRotate(AR.hyperRotate(AR.hyperIdentity(4), 0, 1, 0.5), 1, 2, 0.35);
    this.turned = false;
  },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id); el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("x-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("x-toast");
    el.textContent = msg; el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 3500);
  },

  /* ---- turning ---- */
  turn: function(i, j, th) {
    if (this.settings.part === "shadow") this.M3 = AR.hyperRotate(this.M3, i, j, th);
    else {
      this.M4 = AR.hyperRotate(this.M4, i, j, th);
      if (j === 3) this.wTurn += Math.abs(th);
    }
    this.turned = true;
  },
  hold: function(i, j, dir) { this.held = { i: i, j: j, dir: dir || 1 }; },
  release: function() { this.held = null; },
  /* A swipe (AR, or the turn pad): sideways turns through the 1st plane, up-down through the 2nd. */
  swipe: function(dx, dy) {
    var T = TURNS[this.settings.part];
    if (!T) return;
    if (dx) this.turn(T[0][1], T[0][2], dx * 0.012);
    if (dy) this.turn(T[1][1], T[1][2], dy * 0.012);
  },
  nextCell: function() {
    this.cell = (this.cell + 1) % 8;
    this.lit[this.cell] = true;
    var c = AR.hyperCells(4)[this.cell], name = "xyzw"[c.axis] + " = " + (c.sign > 0 ? "+1" : "−1");
    this.toast("Cube " + (this.cell + 1) + " of 8 (where " + name + ")" + (Object.keys(this.lit).length === 8 ? ": all 8 seen 🎉" : ""), "info");
    this.check();
  },

  /* ---- each frame ---- */
  tick: function(now) {
    var dt = this.lastT ? Math.min(0.1, (now - this.lastT) / 1000) : 0;
    this.lastT = now;
    var s = this.settings;
    if (this.held && s.part !== "unfold") this.turn(this.held.i, this.held.j, this.held.dir * SPEED * dt);
    if (s.spin && s.part === "shadow") { this.M3 = AR.hyperRotate(this.M3, 0, 1, 0.35 * dt); this.M3 = AR.hyperRotate(this.M3, 1, 2, 0.21 * dt); }
    if (s.spin && s.part === "tess") { this.turn(0, 3, 0.45 * dt); this.M4 = AR.hyperRotate(this.M4, 1, 2, 0.3 * dt); }
    if (this.foldDir) {
      this.fold = clamp(this.fold + this.foldDir * dt / 2.5, 0, 1);
      if (this.fold === 0 || this.fold === 1) this.foldDir = 0;
      $("x-fold").value = String(Math.round(this.fold * 100));
    }
    if (Math.random() < 0.02) { this.M3 = AR.hyperOrthonormalize(this.M3); this.M4 = AR.hyperOrthonormalize(this.M4); }
    this.check();
  },

  /* What the cube's shadow looks like now. */
  shadowShape: function() {
    var M = this.M3, L = [0, 0, LAMP];
    var pts = AR.hyperCubeVerts(3).map(function(v) { var p = AR.hyperApply(M, v); p[2] += FLOAT; return p; });
    var sh = pts.map(function(p) { return AR.floorShadow(p, L); });
    var faceUp = Math.max(Math.abs(M[2][0]), Math.abs(M[2][1]), Math.abs(M[2][2]));   // how straight one face points at the lamp
    var cornerUp = 0;
    [[1, 1, 1], [1, 1, -1], [1, -1, 1], [-1, 1, 1]].forEach(function(d) { cornerUp = Math.max(cornerUp, Math.abs(AR.hyperApply(M, d)[2]) / Math.sqrt(3)); });
    return { pts: pts, shadow: sh, hull: AR.hull(sh), squareInSquare: faceUp > 0.996, hexagon: cornerUp > 0.995 };
  },

  checks: function() {
    return [
      { id: "square", text: "① Make the shadow a square inside a square" },
      { id: "hexagon", text: "① Make the shadow a hexagon (a corner at the lamp)" },
      { id: "inside", text: "② Turn the tesseract inside out (90° through the 4th dimension)" },
      { id: "cells", text: "② Light up all 8 of its cubes" },
      { id: "dali", text: "③ Unfold the tesseract into Dalí's cross" }
    ].map(function(c) { c.ok = !!this.done[c.id]; return c; }, this);
  },
  check: function() {
    var s = this.settings, d = this.done, was = Object.keys(d).length;
    if (s.part === "shadow" && this.turned) { var sh = this.shadowShape(); if (sh.squareInSquare) d.square = true; if (sh.hexagon) d.hexagon = true; }
    if (this.wTurn >= Math.PI / 2 - 1e-6) d.inside = true;
    if (Object.keys(this.lit).length === 8) d.cells = true;
    if (s.part === "unfold" && s.net === 4 && this.fold >= 0.99) d.dali = true;
    if (Object.keys(d).length !== was) { Sounds.grab(); this.renderResults(); }
  },

  /* ---- the picture, in metres on the table (x right, y up, z toward you) ---- */
  /* Core coordinates → table metres; `up` is the core axis that points up. */
  w: function(p, up, base) {
    var o = up === 1 ? [p[0], p[2]] : [p[0], p[1]];
    return [o[0] * UNIT, p[up] * UNIT + (base || 0), -o[1] * UNIT];
  },
  picture: function() {
    var s = this.settings, self = this, pic = { edges: [], dots: [], quads: [], shadow: null, lamp: null };
    if (s.part === "shadow") {
      var sh = this.shadowShape(), E = AR.hyperCubeEdges(3);
      E.forEach(function(e) { pic.edges.push({ a: self.w(sh.pts[e[0]], 2), b: self.w(sh.pts[e[1]], 2), col: 0x7dd3fc }); });
      sh.pts.forEach(function(p) { pic.dots.push({ p: self.w(p, 2), col: 0xe0f2fe }); });
      AR.hyperSquares(3).forEach(function(q) { pic.quads.push({ pts: q.quad.map(function(i) { return self.w(sh.pts[i], 2); }), col: 0x38bdf8, op: 0.12 }); });
      var g = function(p) { return [p[0] * UNIT, 0.002, -p[1] * UNIT]; };
      pic.shadow = { hull: sh.hull.map(g), edges: E.map(function(e) { return { a: g(sh.shadow[e[0]]), b: g(sh.shadow[e[1]]) }; }) };
      pic.lamp = [0, LAMP * UNIT, 0];
    } else if (s.part === "tess") {
      var M = this.M4, V = AR.hyperCubeVerts(4).map(function(v) { return AR.hyperProject(AR.hyperApply(M, v), D4); });
      var col = function(depth) { return mix(0x22d3ee, 0xf0abfc, (depth + 1.2) / 2.4); };
      AR.hyperCubeEdges(4).forEach(function(e) {
        var a = V[e[0]], b = V[e[1]];
        pic.edges.push({ a: self.w(a.p, 2, FLOAT * UNIT), b: self.w(b.p, 2, FLOAT * UNIT), col: col((a.depth + b.depth) / 2) });
      });
      V.forEach(function(v) { pic.dots.push({ p: self.w(v.p, 2, FLOAT * UNIT), col: col(v.depth) }); });
      if (this.cell >= 0) {
        var c = AR.hyperCells(4)[this.cell];
        AR.hyperCellSquares(4, c.axis, c.sign).forEach(function(q) { pic.quads.push({ pts: q.map(function(i) { return self.w(V[i].p, 2, FLOAT * UNIT); }), col: CELL_COLORS[self.cell], op: 0.35 }); });
      }
    } else {
      var n = s.net, cells = AR.hyperUnfold(n, this.fold);
      cells.forEach(function(c, ci) {
        var pts = n === 4 ? c.pts.map(function(p) { return AR.hyperProject(p, D4).p; }) : c.pts;
        // The cube sits on the table (its floor face at z = −1); Dalí's cross stands up (its column along y).
        var P = pts.map(function(p) { return n === 4 ? self.w(p, 1, 3.8 * UNIT) : self.w(p, 2, 1 * UNIT + 0.001); });
        var colr = CELL_COLORS[ci % 8];
        c.edges.forEach(function(e) { pic.edges.push({ a: P[e[0]], b: P[e[1]], col: colr }); });
        if (n === 3) pic.quads.push({ pts: [P[0], P[1], P[3], P[2]], col: colr, op: 0.3 });
        else AR.hyperCellSquares(4, c.axis, c.sign).forEach(function(q) { pic.quads.push({ pts: q.map(function(i) { return P[AR.hyperCells(4)[ci].verts.indexOf(i)]; }), col: colr, op: 0.13 }); });
      });
    }
    return pic;
  },

  /* ---- words ---- */
  readouts: function() {
    var s = this.settings;
    var goal = s.part === "shadow" ? "① A cube's shadow" : s.part === "tess" ? "② The tesseract's shadow" : "③ Unfold it";
    this.setText("x-goal", goal); this.setText("x-xr-goal", goal);
    if (!this.mode) { this.status("Pick how to play.", ""); this.setText("x-info", ""); return; }
    if (this.mode === "room" && !this.placed) { this.status("Point at a table, and tap to put it there.", ""); this.setText("x-info", "Move the phone slowly so it can see the table."); return; }
    var walk = this.mode === "room" ? "Walk round it. " : "Drag to look round it. ";
    if (s.part === "shadow") {
      var sh = this.shadowShape();
      if (sh.squareInSquare) this.status("A square inside a square! A flat creature on the table would see two squares joined at the corners. It's one cube. Remember this shape.", "ok");
      else if (sh.hexagon) this.status("A hexagon: a corner points at the lamp.", "ok");
      else this.status("The lamp throws the cube's shadow on the table. Turn the cube (hold a button, or swipe) until its shadow is a square inside a square.", "");
      this.setText("x-info", walk + "Shadow outline: " + sh.hull.length + " corners. The cube: 8 corners, 12 edges, 6 squares.");
    } else if (s.part === "tess") {
      var moving = this.held && this.held.j === 3 || s.spin;
      this.status(moving ? "Turning through the 4th dimension: the inside cube comes out and the outside one goes in. Nothing bends: it's the shadow that changes."
        : "The shadow of a 4D cube: a cube inside a cube, joined corner to corner, just like the cube's shadow was a square inside a square. Hold XW, YW or ZW to turn it through the 4th dimension.", moving ? "ok" : "");
      this.setText("x-info", walk + "16 corners, 32 edges, 24 squares, 8 cubes. Lit up: " + Object.keys(this.lit).length + " of 8. Blue is further away in 4D, pink nearer.");
    } else {
      var pc = Math.round(this.fold * 100);
      this.status(s.net === 3 ? (pc > 98 ? "Flat: 6 squares in a cross. Fold it back and it closes into the cube." : "The cube opens out into 6 squares, flat on the table. Slide to unfold.")
        : (pc > 98 ? "8 cubes in a 3D cross: the tesseract's net. Salvador Dalí painted this in 1954 (Corpus Hypercubus)." : "Each of the 8 cubes swings out through the 4th dimension into our space. Slide to unfold."), pc > 98 ? "ok" : "");
      this.setText("x-info", walk + "Unfolded " + pc + "%. " + (s.net === 3 ? "A cube folds up from 6 squares in 3D." : "A tesseract folds up from 8 cubes in 4D. We can only fold it in our heads."));
    }
  },

  renderControls: function() {
    var s = this.settings, self = this;
    $("x-part").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === s.part)); });
    $("x-net").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(Number(b.getAttribute("data-v")) === s.net)); });
    document.querySelectorAll("#screen-tess [data-part]").forEach(function(el) { el.hidden = el.getAttribute("data-part").split(" ").indexOf(s.part) < 0; });
    document.querySelectorAll("#screen-tess .room-only").forEach(function(el) { el.hidden = self.mode !== "room"; });
    var T = TURNS[s.part] || [], box = $("x-turns");
    box.textContent = "";
    T.forEach(function(t) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "pill-btn turn-btn"; b.textContent = t[0];
      b.title = t[2] === 3 ? "Hold: turn through the 4th dimension (" + t[0] + " plane)" : "Hold to turn";
      var on = function(e) { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) {} self.hold(t[1], t[2], 1); b.classList.add("accent"); };
      var off = function() { self.release(); b.classList.remove("accent"); };
      b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); b.addEventListener("lostpointercapture", off);
      box.appendChild(b);
    });
    $("x-spin").setAttribute("aria-pressed", String(s.spin)); $("x-spin").classList.toggle("accent", s.spin);
    $("x-fold").value = String(Math.round(this.fold * 100));
  },
  setPart: function(p) { if (PARTS.indexOf(p) < 0) return; this.settings.part = p; this.held = null; this.saveSettings(); this.renderControls(); this.check(); },
  setNet: function(n) { this.settings.net = n === 3 ? 3 : 4; this.saveSettings(); this.renderControls(); this.check(); },
  setFold: function(f) { this.fold = clamp(f, 0, 1); this.foldDir = 0; this.check(); },
  playFold: function() { this.foldDir = this.fold > 0.5 ? -1 : 1; },
  toggleSpin: function() { this.settings.spin = !this.settings.spin; this.saveSettings(); this.renderControls(); },

  renderResults: function() {
    var C = this.checks(), n = C.filter(function(c) { return c.ok; }).length;
    $("x-head").textContent = n + " of 5";
    $("x-count").textContent = String(n);
    var ul = $("x-checks"); ul.textContent = "";
    C.forEach(function(c) { var li = document.createElement("li"); li.textContent = (c.ok ? "✓ " : "○ ") + c.text; if (c.ok) li.className = "done"; ul.appendChild(li); });
    var rows = $("x-rows"); rows.textContent = "";
    for (var d = 0; d <= 4; d++) {
      var tr = document.createElement("tr");
      [d + "D", AR.CUBE_NAMES[d], AR.faceCount(d, 0), d >= 1 ? AR.faceCount(d, 1) : "", d >= 2 ? AR.faceCount(d, 2) : "", d >= 3 ? AR.faceCount(d, 3) : ""].forEach(function(t) {
        var td = document.createElement("td"); td.textContent = String(t); tr.appendChild(td);
      });
      if (d === 4) tr.className = "hl";
      rows.appendChild(tr);
    }
    $("x-summary").textContent = "Each step up a dimension, you take two copies and join their corners: the corners double, and the edges are twice the old ones plus one new edge per corner. " +
      "That's how you can know a tesseract has 16 corners, 32 edges, 24 squares and 8 cubes without ever seeing one.";
  },

  /* ---- starting and stopping ---- */
  startScreen: function() {
    var self = this;
    Sounds.unlock();
    $("x-plan").disabled = true;
    $("x-ar-note").textContent = "Loading the 3D view… (the first time, about 700 KB)";
    import("./tess3d.js").then(function(m) { return m.startScreen(self, $("x-canvas")); }).then(function(v) {
      self.view = v; self.mode = "plan"; self.placed = true;
      $("x-start").hidden = true;
      $("x-wrap").classList.add("touch-play");
      keepAwake(true);
      self.renderControls();
      self.toast("Drag to look round it. Hold a turn button to turn it.", "info");
    }).catch(function(err) {
      $("x-ar-note").textContent = "The 3D view couldn't start: " + ((err && err.message) || err);
    }).then(function() { $("x-plan").disabled = false; });
  },
  startRoom: function() {
    var self = this;
    Sounds.unlock();
    $("x-room").disabled = true;
    $("x-ar-note").textContent = "Starting AR… (the first time, the 3D library downloads, about 700 KB)";
    import("./tess3d.js").then(function(m) { return m.startRoom(self); }).then(function(v) {
      self.view = v; self.mode = "room"; self.placed = false; self.placing = true;
      $("x-start").hidden = true;
      keepAwake(true);
      self.renderControls();
    }).catch(function(err) {
      $("x-ar-note").textContent = "AR couldn't start: " + ((err && err.message) || err) + ". Try it on the screen.";
    }).then(function() { $("x-room").disabled = false; });
  },
  landed: function() {
    this.placed = true; this.placing = false;
    Sounds.grab();
    this.toast("It's on the table. Walk round it, and hold a button to turn it.", "ok");
  },
  viewEnded: function() {
    this.view = null; this.mode = null;
    keepAwake(false);
    $("x-start").hidden = false;
    $("x-wrap").classList.remove("touch-play");
    $("x-ar-note").textContent = "Start again, on the screen or in AR.";
    this.renderControls();
  },
  leave: function() {
    if (this.view) this.view.end();
    this.held = null;
    this.panels.closeSheets();
    this.status("Pick how to play.", "");
  },
  enter: function() { this.renderResults(); },
  checkAR: function() {
    var btn = $("x-room"), note = $("x-ar-note");
    var no = function(why) { btn.hidden = true; note.textContent = why + " On the screen, drag to look round it."; };
    if (!navigator.xr || !window.isSecureContext) { no("AR needs Chrome on an Android phone or tablet (over https or localhost)."); return; }
    navigator.xr.isSessionSupported("immersive-ar").then(function(ok) {
      if (ok) { btn.hidden = false; note.textContent = "AR: it floats over your real table; walk round it."; }
      else no("This device can't do AR (it needs Chrome on Android with ARCore).");
    }, function() { no("AR isn't available here."); });
  },

  init: function() {
    var self = this;
    self.loadSettings();
    self.reset();
    self.panels = makePanels($("screen-tess"), "tess", function() { self.renderResults(); });
    $("x-plan").addEventListener("click", function() { self.startScreen(); });
    $("x-room").addEventListener("click", function() { self.startRoom(); });
    $("x-part").addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setPart(b.getAttribute("data-v")); });
    $("x-net").addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setNet(Number(b.getAttribute("data-v"))); });
    $("x-fold").addEventListener("input", function() { self.setFold(Number($("x-fold").value) / 100); });
    $("x-play").addEventListener("click", function() { self.playFold(); });
    $("x-spin").addEventListener("click", function() { self.toggleSpin(); });
    $("x-cell").addEventListener("click", function() { self.nextCell(); });
    $("x-reset").addEventListener("click", function() { self.reset(); self.wTurn = 0; });
    $("x-move").addEventListener("click", function() { self.placing = true; self.toast("Tap a table to move it there", "info"); });
    $("x-clear").addEventListener("click", function() { self.done = {}; self.lit = {}; self.cell = -1; self.wTurn = 0; self.renderResults(); });
    var snd = $("x-sound");
    snd.checked = self.settings.sound;
    snd.addEventListener("change", function() { self.settings.sound = snd.checked; Sounds.enabled = snd.checked; self.saveSettings(); });
    self.renderControls();
    self.readouts();
    self.renderResults();
    self.checkAR();
  }
};
