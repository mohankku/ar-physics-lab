/* Experiment 20: Build an adder. Pinch logic gates out of the tray (thumb and
 * finger, on the camera; or a finger or the mouse) and wire them on the bench:
 * pinch a pin and draw the wire to another. Pinch a switch to flip it; the
 * signal flows through the wires one gate delay at a time, so you can watch
 * it (and a carry ripple). Each lamp fills in its own truth table as you try
 * the switches. Run as investigations: can gates add? does a longer adder take
 * longer? can NAND make all the others? Logic: core/logic.js. */
import * as AR from "../core/index.js";
import * as G from "../core/logic.js";
import { Sounds } from "../lab/sounds.js";
import { BONES, label } from "../lab/catchview.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { makeHandInput } from "./handinput.js";

var K = G.KINDS;
var BIN = { x: 0.93, y: 0.86 };
var MAX_BITS = 4;
var COL = { on: "#fbbf24", off: "#64748b", ok: "#4ade80", bad: "#f87171", model: "#a78bfa", real: "#fbbf24" };
var TRAY_TIP = { BIT: "one bit of an adder: two switches, a full adder and a lamp. Drop it on the bench to add a bit" };

export var INVESTIGATIONS = [
  { id: "adder", icon: "➕", q: "Can switches and gates add numbers?",
    intro: "A switch is 1 (on) or 0 (off): a one-digit binary number, a bit. Can gates add bits? 0 + 0 = 0 and 0 + 1 = 1, but 1 + 1 = 2, and 2 in binary is 10.",
    tray: ["IN", "OUT", "NOT", "AND", "OR", "XOR"],
    needs: [{ key: "half", label: "half adder: A + B" }, { key: "full", label: "full adder: A + B + C" }],
    predict: [{ id: "no", text: "No: a gate only says on or off, it can't count" }, { id: "carry", text: "Yes, but 1 + 1 needs a second lamp: a carry" }, { id: "one", text: "Yes, with just one lamp" }],
    answer: "carry",
    change: "which switches are on: every combination (4 for two switches, 8 for three)",
    measure: "which lamps light, read as a binary number (carry, then sum), against the real sum of the switches",
    same: "the same gates and wires for every row; each row read only once the lamps have stopped changing",
    science: "In binary every digit is 1 or 0, so a switch is one digit. Two bits add up to 0, 1 or 2, and 2 is 10 in binary: two digits. So you need two lamps: the sum (the ones digit) and the carry (the twos digit). The sum is on when exactly one switch is on: XOR. The carry is on only when both are: AND. That's a half adder. A full adder also takes a carry coming in, so adders can be chained to add long numbers: sum = A XOR B XOR C, carry = on when 2 or more are on. Every computer adds like this, billions of times a second." },
  { id: "ripple", icon: "🌊", q: "Does adding longer numbers take longer?",
    intro: "Each full adder adds one bit and passes its carry to the next bit, like carrying the 1 in a written sum. Every gate takes a moment to answer: a gate delay. Build 1, 2, 3 and 4-bit adders and time the longest carry.",
    tray: ["BIT"],
    needs: [{ key: "1", label: "1 bit" }, { key: "2", label: "2 bits" }, { key: "3", label: "3 bits" }, { key: "4", label: "4 bits" }],
    predict: [{ id: "same", text: "No: all the bits are worked out at once" }, { id: "steady", text: "Yes: a little longer for every bit" }, { id: "double", text: "Yes: twice as long for every extra bit" }],
    answer: "steady",
    change: "how many bits the adder has: 1, 2, 3, 4",
    measure: "how many gate delays until every lamp stops changing, after the longest carry (every A on, every B off, then flip B0 on)",
    same: "the same full adder for every bit (5 gates), every gate taking one gate delay, and the same test: the carry that has to go through every bit",
    science: "A full adder can't finish until its carry comes in, so the carry ripples along one bit at a time, like a row of dominoes: 2 gate delays for every bit (an AND, then an OR). 4 bits take 8 delays; a 64-bit adder built this way would take 128. A real gate answers in about 10 trillionths of a second, but computers add billions of times a second, so real chips use carry-lookahead (Weinberger and Smith, 1958): extra gates that work out all the carries at once." },
  { id: "nand", icon: "🧱", q: "Can one kind of gate do the job of all the others?",
    intro: "This time the tray has only NAND gates (NOT AND: off only when both inputs are on). Can you make a NOT, an AND and an OR out of them? One output can feed as many inputs as you like.",
    tray: ["IN", "OUT", "NAND"],
    needs: [{ key: "NOT", label: "NOT" }, { key: "AND", label: "AND" }, { key: "OR", label: "OR" }],
    predict: [{ id: "no", text: "No: you need different kinds of gate" }, { id: "yes", text: "Yes: one kind can make all the others" }, { id: "some", text: "Only some of them" }],
    answer: "yes",
    change: "which gate you're making: NOT, AND, then OR",
    measure: "each lamp's truth table (try every combination of its switches), and how many NAND gates it took",
    same: "only NAND gates; a lamp counts once every row of its truth table has been tried",
    science: "A NAND with both inputs joined is a NOT (1 NAND). A NAND then a NOT is an AND (2). NOT each input, then NAND them, and you get OR (3): that's De Morgan's law, A OR B = NOT (NOT A AND NOT B). Henry Sheffer proved in 1913 that NAND alone can make any logic at all (Charles Peirce had found it in 1880). Chips are built mostly from NAND gates, and the memory in your phone is called NAND flash, because one kind of gate is easy to make by the billion." }
];
function invById(id) { return INVESTIGATIONS.filter(function(d) { return d.id === id; })[0]; }
var ALL_TRAY = ["IN", "OUT", "NOT", "AND", "OR", "XOR", "NAND", "FA"];

export var Logic = {
  c: G.empty(), vals: {}, prev: {}, net: { nodes: [] }, settled: true, timing: null, lastTicks: null, lastTick: 0,
  held: null, hover: null, hand: null, live: false, raf: 0, mode: null,
  inv: null, reports: [], made: [], seen: {}, undo: [],
  settings: null,

  loadSettings: function() {
    var s = store.get("logic", {});
    this.settings = { mirror: s.mirror !== false, back: s.back === true, sound: s.sound !== false, slow: s.slow !== false, tables: s.tables !== false, by: s.by === "touch" ? "touch" : "camera" };
  },
  saveSettings: function() { store.set("logic", this.settings); },
  setText: function(id, t) { var el = $(id); if (el) el.textContent = t; },
  status: function(msg, cls) { var el = $("lg-status"); el.textContent = msg; el.className = "status" + (cls ? " " + cls : ""); },
  toast: function(msg, kind) {
    var el = $("lg-toast");
    el.textContent = msg; el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 3400);
  },

  /* ---- sizes and places, in px ---- */
  dims: function() { var c = $("lg-canvas"); return { W: c.clientWidth || 800, H: c.clientHeight || 600 }; },
  scale: function() { var d = this.dims(); return Math.max(36, Math.min(d.W, d.H) * 0.078); },
  size: function(kind) {
    var S = this.scale();
    return { IN: { w: 1.15 * S, h: 0.78 * S }, OUT: { w: 0.84 * S, h: 0.84 * S }, NOT: { w: 1.2 * S, h: 0.9 * S }, FA: { w: 1.75 * S, h: 1.5 * S } }[kind] || { w: 1.5 * S, h: 1.1 * S };
  },
  center: function(p) { var d = this.dims(); return { x: p.x * d.W, y: p.y * d.H }; },
  pins: function(p) {
    var c = this.center(p), s = this.size(p.kind), w = s.w, h = s.h, x0 = c.x - w / 2, x1 = c.x + w / 2;
    var P = function(x, y, dx, dy, name) { return { x: x, y: y, dx: dx, dy: dy, name: name || "" }; };
    switch (p.kind) {
      case "IN": return { ins: [], outs: [P(x1 + 4, c.y, 1, 0)] };
      case "OUT": return { ins: [P(c.x - w / 2 - 4, c.y, -1, 0)], outs: [] };
      case "NOT": return { ins: [P(x0, c.y, -1, 0)], outs: [P(x1 + 2, c.y, 1, 0)] };
      case "FA": return { ins: [P(c.x - w * 0.25, c.y - h / 2, 0, -1, "A"), P(c.x + w * 0.25, c.y - h / 2, 0, -1, "B"), P(x1, c.y, 1, 0, "carry in")],
        outs: [P(c.x, c.y + h / 2, 0, 1, "sum"), P(x0, c.y, -1, 0, "carry out")] };
      default: return { ins: [P(x0, c.y - h * 0.27, -1, 0), P(x0, c.y + h * 0.27, -1, 0)], outs: [P(x1 + (p.kind === "NAND" ? 2 : 0), c.y, 1, 0)] };
    }
  },
  trayKinds: function() { return this.inv && this.inv.stage !== "predict" ? this.inv.def.tray : ALL_TRAY; },
  trayLayout: function() {
    var d = this.dims(), n = this.trayKinds().length, top = Math.max(76, d.H * 0.15), room = d.H * 0.84 - top;
    var cols = room / n < 58 ? 2 : 1, rows = Math.ceil(n / cols), dy = Math.min(78, room / rows);
    return { cols: cols, rows: rows, dy: dy, top: top, right: 14 + cols * 64 };
  },
  trayAt: function(k) { var L = this.trayLayout(), col = L.cols === 2 ? k % 2 : 0, row = L.cols === 2 ? Math.floor(k / 2) : k; return { x: 46 + col * 64, y: L.top + (row + 0.5) * L.dy }; },
  binAt: function() { var d = this.dims(); return d.W < 640 ? { x: d.W - 34, y: d.H * 0.95 } : { x: BIN.x * d.W, y: BIN.y * d.H }; },

  /* What's under a point: a tray item, a pin, or a part. */
  hit: function(x, y) {
    var self = this, kinds = this.trayKinds();
    for (var k = 0; k < kinds.length; k++) { var t = this.trayAt(k); if (Math.abs(t.x - x) < 30 && Math.abs(t.y - y) < 28) return { kind: "tray", what: kinds[k] }; }
    var pr = Math.max(14, this.scale() * 0.3) * (this.mode === "camera" ? 1.35 : 1), best = null;
    // Well inside a part's body, that part's own pins only count right on the pin.
    var inside = function(p) { var c = self.center(p), s = self.size(p.kind); return Math.abs(c.x - x) < s.w / 2 - 10 && Math.abs(c.y - y) < s.h / 2 - 6; };
    this.c.parts.forEach(function(p) {
      var P = self.pins(p), pr0 = pr;
      if (inside(p)) pr = 8;
      P.outs.forEach(function(q, op) { var dd = Math.hypot(q.x - x, q.y - y); if (dd < pr && (!best || dd < best.d)) best = { kind: "out", p: p, op: op, d: dd }; });
      P.ins.forEach(function(q, ip) { var dd = Math.hypot(q.x - x, q.y - y); if (dd < pr && (!best || dd < best.d)) best = { kind: "in", p: p, ip: ip, d: dd, wire: G.wireInto(self.c, p.id, ip) }; });
      pr = pr0;
    });
    if (best) return best;
    for (var i = this.c.parts.length - 1; i >= 0; i--) {
      var p = this.c.parts[i], c = this.center(p), s = this.size(p.kind);
      if (Math.abs(c.x - x) < s.w / 2 + 6 && Math.abs(c.y - y) < s.h / 2 + 6) return { kind: "part", p: p };
    }
    return null;
  },

  /* ---- changes, and undo ---- */
  snapshot: function() {
    this.undo = this.undo.concat([G.copy(this.c)]).slice(-30);
    $("lg-undo").disabled = false;
  },
  undoLast: function() {
    var last = this.undo.pop();
    if (!last) return;
    this.counting = null;
    this.held = null;
    this.c = last;
    this.rewired();
    $("lg-undo").disabled = !this.undo.length;
    Sounds.release();
    this.toast("↶ Undone", "info");
    if (!this.live) this.draw();
  },
  /* The wiring changed: work the signals out again (no timing: that's for flips). */
  rewired: function() { this.net = G.compile(this.c); this.settled = false; this.timing = null; this.lastTicks = null; },
  clear: function() { this.counting = null; if (this.c.parts.length) this.snapshot(); this.c = G.empty(); this.vals = {}; this.prev = {}; this.seen = {}; this.held = null; this.rewired(); this.status(this.hint(), ""); },
  flip: function(p) {
    p.on = p.on ? 0 : 1;
    Sounds.grab();
    this.settled = false;
    this.timing = { ticks: 0 };
    this.lastTicks = null;
  },

  /* ---- the hand: pinch to pick up, move, let go ---- */
  grabAt: function(x, y) {
    var h = this.hit(x, y), d = this.dims();
    if (!h) { this.held = null; return null; }
    if (this.counting) { this.stopCounting(); this.status("🔢 Stopped trying rows: your hand took over.", ""); }
    Sounds.grab();
    if (h.kind === "tray") {
      if (h.what === "BIT") { this.held = { kind: "bit", at: { x: x, y: y } }; this.status("🤏 Holding one bit of an adder. Let go on the bench.", ""); return this.held; }
      this.snapshot();
      var p = G.addPart(this.c, h.what, x / d.W, y / d.H);
      this.rewired();
      this.held = { kind: "part", p: p, dx: 0, dy: 0, from: { x: x, y: y }, fresh: true };
      this.status("🤏 Holding " + this.nameOf(p) + ": " + K[h.what].tip + ". Let go on the bench.", "");
    } else if (h.kind === "out") {
      this.held = { kind: "wire", from: { p: h.p, op: h.op }, at: { x: x, y: y } };
      this.status("🤏 Pulling a wire. Bring it to an input (a pin on the left of a gate, or a lamp) and let go.", "");
    } else if (h.kind === "in") {
      if (h.wire) {
        this.snapshot();
        G.disconnect(this.c, h.p.id, h.ip);
        this.rewired();
        this.held = { kind: "wire", from: { p: G.part(this.c, h.wire.from), op: h.wire.op }, at: { x: x, y: y }, was: h.wire };
        this.status("✂ Wire off. Let go on another input to move it, or anywhere else to drop it.", "");
      } else {
        this.held = { kind: "wire", to: { p: h.p, ip: h.ip }, at: { x: x, y: y } };
        this.status("🤏 Pulling a wire back from an input. Bring it to an output (a pin on the right of a switch or gate).", "");
      }
    } else {
      var c = this.center(h.p);
      this.held = { kind: "part", p: h.p, dx: c.x - x, dy: c.y - y, from: { x: x, y: y }, moved: false };
      if (h.p.kind === "IN") this.status("🤏 Open your fingers to flip switch " + h.p.label + ", or carry it to move it.", "");
      this.c.parts = this.c.parts.filter(function(q) { return q !== h.p; }).concat([h.p]);
    }
    return this.held;
  },
  moveHand: function(x, y) {
    var h = this.held, d = this.dims();
    if (!h) return;
    if (h.kind === "part") {
      // A hand jitters, and the pinch point shifts as the fingers open: a switch
      // stays put (and flips when you let go) until the hand clearly carries it.
      if (!h.moved && Math.hypot(x - h.from.x, y - h.from.y) > (h.p.kind === "IN" && !h.fresh ? this.tapRadius() : 8)) h.moved = true;
      if (h.moved || h.fresh) { h.p.x = Math.max(0.03, Math.min(0.97, (x + h.dx) / d.W)); h.p.y = Math.max(0.08, Math.min(0.95, (y + h.dy) / d.H)); }
    } else h.at = { x: x, y: y };
  },
  release: function() {
    var h = this.held, d = this.dims();
    this.held = null;
    if (!h) return null;
    if (h.kind === "bit") { var bin0 = this.binAt(); if (Math.hypot(h.at.x - bin0.x, h.at.y - bin0.y) < 44 || h.at.x < this.trayLayout().right) { Sounds.release(); return null; } return this.addBit(); }
    if (h.kind === "part") {
      var p = h.p, c = this.center(p), bin = this.binAt();
      if (Math.hypot(c.x - bin.x, c.y - bin.y) < 46) {
        if (!h.fresh) this.snapshot(); else this.undo.pop();
        G.removePart(this.c, p.id); delete this.seen[p.id]; this.rewired();
        $("lg-undo").disabled = !this.undo.length;
        Sounds.release(); this.toast("🗑 Put away", "info"); return { binned: true };
      }
      // Keep it off the tray.
      var minX = (this.trayLayout().right + this.size(p.kind).w / 2 + 6) / d.W;
      if (p.x < minX) p.x = minX;
      if (!h.moved && !h.fresh && p.kind === "IN") { this.flip(p); return { flipped: p }; }
      if (h.fresh) this.status(this.wireHint(p), "");
      return { placed: p };
    }
    // A wire: to the nearest pin of the other sort.
    var t = this.wireTarget(h);
    if (!t) { Sounds.release(); if (h.was) this.toast("✂ Wire removed", "info"); this.status(this.hint(), ""); return null; }
    var from = h.from ? h.from : { p: t.p, op: t.op }, to = h.from ? { p: t.p, ip: t.ip } : h.to;
    if (!h.was) this.snapshot();
    var r = G.connect(this.c, from.p.id, from.op, to.p.id, to.ip);
    if (!r.ok) {
      if (!h.was) this.undo.pop();
      Sounds.bounce && Sounds.bounce(0.4);
      this.toast(r.why === "loop" ? "No wire: that would make a loop, with a signal chasing its own tail." : "A gate can't feed itself.", "warn");
      return { refused: r.why };
    }
    this.rewired();
    Sounds.grab();
    this.status("🔌 Wired " + this.nameOf(from.p) + " → " + this.nameOf(to.p) + (K[to.p.kind].ins > 1 ? " (" + (to.p.kind === "FA" ? K.FA.pins.ins[to.ip] : "input " + (to.ip + 1)) + ")" : "") + ". " + (this.c.parts.some(function(q) { return q.kind === "IN"; }) ? "Pinch a switch to flip it." : ""), "ok");
    return { wired: r.wire };
  },
  /* The pin a held wire would join: the nearest one of the right sort. */
  wireTarget: function(h) {
    var self = this, S = this.scale(), best = null, skip = (h.from || h.to).p.id;
    this.c.parts.forEach(function(p) {
      if (p.id === skip) return;
      var P = self.pins(p), list = h.from ? P.ins : P.outs;
      list.forEach(function(q, i) {
        var taken = h.from && !!G.wireInto(self.c, p.id, i), dd = Math.hypot(q.x - h.at.x, q.y - h.at.y) + (taken ? S * 0.4 : 0);
        if (dd < S * 1.3 && (!best || dd < best.d)) best = { p: p, ip: h.from ? i : undefined, op: h.from ? undefined : i, x: q.x, y: q.y, d: dd, taken: taken };
      });
    });
    if (best) best.loop = h.from ? G.reaches(this.c, best.p.id, h.from.p.id) : G.reaches(this.c, h.to.p.id, best.p.id);
    return best;
  },
  /* How far a pinch on a switch can wander and still be a flip, not a move. */
  tapRadius: function() { return Math.max(44, this.scale() * 0.9) * (this.mode === "camera" ? 1.4 : 1); },
  nameOf: function(p) { return p.kind === "IN" ? "switch " + p.label : p.kind === "OUT" ? "lamp " + p.label : p.kind === "FA" ? "full adder" + (p.stage != null ? " (bit " + p.stage + ")" : "") : p.kind; },
  wireHint: function(p) {
    if (p.kind === "IN") return "Switch " + p.label + " is on the bench. Pinch its pin (right) and pull a wire to a gate. Pinch the switch to flip it.";
    if (p.kind === "OUT") return "A lamp. Wire a gate's output (right pin) to the lamp's pin (left).";
    return K[p.kind].tip.charAt(0).toUpperCase() + K[p.kind].tip.slice(1) + ". Wire switches into its left pins, and its right pin to a lamp.";
  },
  hint: function() {
    var how = this.mode === "camera" ? "🤏 Pinch" : "Press on";
    return how + " a part in the tray (left) and drop it on the bench. Pinch a pin and pull to make a wire; pinch a switch to flip it.";
  },

  /* ---- an adder, one bit at a time ---- */
  addBit: function() {
    var k = this.c.parts.filter(function(p) { return p.kind === "FA"; }).length;
    if (k >= MAX_BITS) { this.toast("There's room for " + MAX_BITS + " bits on this bench", "warn"); return null; }
    this.snapshot();
    var at = this.stageAt(k), c = this.c;
    var a = G.addPart(c, "IN", at.ax, at.ay, "A" + k), b = G.addPart(c, "IN", at.bx, at.by, "B" + k), fa = G.addPart(c, "FA", at.x, at.fy, ""), s = G.addPart(c, "OUT", at.x, at.ly, "S" + k);
    [a, b, fa, s].forEach(function(p) { p.stage = k; });
    G.connect(c, a.id, 0, fa.id, 0); G.connect(c, b.id, 0, fa.id, 1); G.connect(c, fa.id, 0, s.id, 0);
    // The answer's top digit: a lamp on the newest bit's carry out (1 + 1 = 10 needs it).
    var cl = c.parts.filter(function(p) { return p.carry; })[0], cp = this.carryAt(k + 1);
    if (!cl) { cl = G.addPart(c, "OUT", cp.x, cp.y, ""); cl.carry = true; }
    cl.x = cp.x; cl.y = cp.y; cl.stage = k + 1; cl.label = "S" + (k + 1);
    G.connect(c, fa.id, 1, cl.id, 0);
    this.rewired();
    Sounds.grab();
    this.status(k ? "Bit " + k + " added. Now wire the carry: pinch bit " + (k - 1) + "'s carry out (its left pin) and pull it to bit " + k + "'s carry in (right pin)." : "Bit 0 (the ones). " + this.nextHint(), "ok");
    return { bit: k };
  },
  /* Where bit k goes: right to left, like a written number. On a narrow
   * screen the bits sit closer and lower, with A above B. */
  stageAt: function(k) {
    var d = this.dims(), sw = this.size("IN").w;
    if (d.W >= 640) return { x: 0.8 - k * 0.155, ax: 0.8 - k * 0.155 - 0.042, bx: 0.8 - k * 0.155 + 0.042, ay: 0.33, by: 0.33, fy: 0.56, ly: 0.8 };
    var dx = Math.min(d.W * 0.155, (d.W - this.trayLayout().right - 24) / MAX_BITS), xp = d.W - 12 - dx * (k + 0.5), x = xp / d.W;
    if (dx > sw * 2.3) return { x: x, ax: (xp - sw * 0.6) / d.W, bx: (xp + sw * 0.6) / d.W, ay: 0.42, by: 0.42, fy: 0.62, ly: 0.82 };
    return { x: x, ax: x, bx: x, ay: 0.4, by: 0.49, fy: 0.64, ly: 0.82 };
  },
  /* The carry lamp: where bit n's sum lamp would go, kept clear of the tray. */
  carryAt: function(n) {
    var d = this.dims(), at = this.stageAt(n), r = this.size("OUT").w / 2, min = this.trayLayout().right + r + 10;
    if (at.x * d.W >= min) return { x: at.x, y: at.ly };
    var fa = this.stageAt(n - 1);
    return { x: min / d.W, y: (fa.fy + at.ly) / 2 + 0.03 };
  },
  longestCarry: function() {
    var ch = G.chain(this.c), self = this;
    if (!ch.length) { this.toast("Put an adder on the bench first", "warn"); return; }
    ch.forEach(function(id) {
      [0, 1].forEach(function(ip) { var w = G.wireInto(self.c, id, ip), p = w && G.part(self.c, w.from); if (p && p.kind === "IN") p.on = ip === 0 ? 1 : 0; });
    });
    this.net = G.compile(this.c); G.settle(this.net, this.vals); this.prev = Object.assign({}, this.vals);
    var w0 = G.wireInto(this.c, ch[0], 1), b0 = w0 && G.part(this.c, w0.from);
    if (b0 && b0.kind === "IN") this.flip(b0);
    this.status("⚡ Every A on, every B off, then B0 flipped on: watch the carry ripple through.", "");
  },

  /* ---- try every row: the switches count in binary, one row at a time ---- */
  countIns: function() { return this.c.parts.filter(function(p) { return p.kind === "IN" && p.stage == null; }).sort(function(a, b) { return a.label < b.label ? -1 : a.label > b.label ? 1 : 0; }); },
  countAll: function() {
    var ins = this.countIns(), n = ins.length;
    if (!this.mode) this.begin();
    if (!n) { this.toast("Put a switch on the bench first", "warn"); return null; }
    if (n > 3) { this.toast(n + " switches make " + (1 << n) + " rows: too many to try one by one here. Use up to 3.", "warn"); return null; }
    this.counting = { ins: ins, row: 0 }; this.countAt = 0;
    this.setRow(0);
    this.status("🔢 Trying every row, counting in binary: " + ins.map(function(p) { return p.label; }).join("") + " = " + G.binary(0, n) + ", " + G.binary(1, n) + "… Watch the truth tables fill in.", "");
    return this.counting;
  },
  setRow: function(r) {
    var ct = this.counting, bits = G.rowBits(r, ct.ins.length);
    ct.ins.forEach(function(p, i) { p.on = bits[i]; });
    Sounds.grab();
    this.settled = false; this.timing = { ticks: 0 }; this.lastTicks = null;
  },
  /* The next row, once the last one has settled. False when every row is done. */
  countStep: function() {
    var ct = this.counting;
    if (!ct) return false;
    if (++ct.row >= 1 << ct.ins.length) { this.counting = null; this.status("🔢 Every row tried: " + (1 << ct.ins.length) + " rows. " + (this.inv ? this.nextHint() : ""), "ok"); return false; }
    this.setRow(ct.row);
    return true;
  },
  stopCounting: function() { this.counting = null; },

  /* ---- the signals, one gate delay at a time ---- */
  tick: function() {
    this.prev = Object.assign({}, this.vals);
    var n = G.step(this.net, this.vals);
    if (n) { if (this.timing) this.timing.ticks++; return n; }
    this.onSettle();
    return 0;
  },
  settleNow: function() { var g = 0; while (!this.settled && g++ < 500) this.tick(); },
  onSettle: function() {
    var self = this, c = this.c;
    this.settled = true;
    var t = this.timing;
    this.timing = null;
    if (t) this.lastTicks = t.ticks;
    // Each lamp writes down the row it's on.
    c.parts.forEach(function(l) {
      if (l.kind !== "OUT") return;
      var sig = G.expr(c, l.id), ins = G.inputsOf(c, l.id), s = self.seen[l.id];
      if (!s || s.sig !== sig) s = self.seen[l.id] = { sig: sig, ins: ins.map(function(p) { return p.label; }), rows: {}, done: false };
      if (!ins.length || ins.length > 3) return;
      s.rows[G.rowOf(ins)] = G.inValue(c, self.vals, l.id, 0);
      if (!s.done && Object.keys(s.rows).length === 1 << ins.length) { s.done = true; self.lampDone(l, s); }
    });
    if (t && this.inv && this.inv.def.id === "ripple" && this.inv.stage === "build") this.measure(t.ticks);
    this.renderHud();
  },
  bitsOf: function(s) { var b = "", k = s.ins.length; for (var r = 0; r < 1 << k; r++) b += s.rows[r]; return b; },
  lampDone: function(l, s) {
    var k = s.ins.length, bits = this.bitsOf(s), fn = G.fnName(k, bits), gates = G.gatesOf(this.c, l.id);
    s.fn = fn; s.bits = bits; s.gates = gates;
    var rec = { lamp: l.label, ins: s.ins, expr: s.sig, bits: bits, fn: fn ? fn.name : null, says: fn ? fn.says : "", gates: gates };
    this.made = this.made.filter(function(m) { return !(m.lamp === rec.lamp && m.expr === rec.expr); }).concat([rec]);
    Sounds.release();
    var msg = "💡 Lamp " + l.label + "'s truth table is complete: " + (fn ? fn.name + " of " + s.ins.join(", ") + ": " + fn.says : "a mix no one has a name for");
    this.toast(msg, "ok");
    this.status(msg + ". (" + s.sig + ")", "ok");
    this.found();
    this.renderResults();
  },
  /* Does the bench now answer the question's next step? */
  found: function() {
    var inv = this.inv, self = this;
    if (!inv || inv.stage !== "build") return;
    var done = this.c.parts.filter(function(p) { return p.kind === "OUT" && self.seen[p.id] && self.seen[p.id].done; }).map(function(p) { return self.seen[p.id]; });
    var pair = function(k, a, b) {
      for (var i = 0; i < done.length; i++) for (var j = 0; j < done.length; j++) {
        var s = done[i], t = done[j];
        if (s.ins.length === k && s.fn && t.fn && s.fn.name === a && t.fn.name === b && s.ins.join() === t.ins.join()) return { sum: s, carry: t };
      }
      return null;
    };
    var rowsOf = function(p, k) { var out = []; for (var r = 0; r < 1 << k; r++) { var on = G.rowBits(r, k).reduce(function(a, b) { return a + b; }, 0); out.push({ x: on, y: 2 * +p.carry.bits[r] + +p.sum.bits[r], row: G.binary(r, k) }); } return out; };
    if (inv.def.id === "adder") {
      var h = pair(2, "XOR", "AND"), f = pair(3, "sum", "carry");
      if (h && !inv.got.half) { inv.got.half = { rows: rowsOf(h, 2) }; this.toast("✓ A half adder: 1 + 1 = 10 (carry 1, sum 0)", "ok"); }
      if (f && !inv.got.full) { inv.got.full = { rows: rowsOf(f, 3) }; this.toast("✓ A full adder: 1 + 1 + 1 = 11", "ok"); }
    } else if (inv.def.id === "nand") {
      done.forEach(function(s) {
        if (!s.fn || ["NOT", "AND", "OR"].indexOf(s.fn.name) < 0) return;
        var only = Object.keys(s.gates).every(function(g) { return g === "NAND"; }), n = s.gates.NAND || 0;
        if (!only || !n) { self.status("✓ That's " + s.fn.name + ", but this question is about NAND gates only.", "warn"); return; }
        var have = inv.got[s.fn.name];
        if (!have || n < have.n) inv.got[s.fn.name] = { n: n, expr: s.sig };
      });
    }
    this.renderHud();
    if (inv.def.needs.every(function(n) { return inv.got[n.key]; })) this.complete();
  },
  /* The ripple question: a carry that went all the way through the chain. */
  measure: function(ticks) {
    var inv = this.inv, ch = G.chain(this.c), fas = this.c.parts.filter(function(p) { return p.kind === "FA"; }).length;
    if (!ch.length) return;
    if (ch.length < fas) { this.status("⏱ " + ticks + " gate delays, but the carry isn't connected all the way: wire each bit's carry out (left pin) to the next bit's carry in (right pin).", "warn"); return; }
    var n = ch.length, worst = G.rippleWorst(n);
    inv.trials.push({ n: n, ticks: ticks });
    if (ticks >= worst) {
      var had = inv.got[String(n)];
      if (!had || ticks > had.ticks) inv.got[String(n)] = { n: n, ticks: ticks };
      this.toast("⏱ " + n + " bit" + (n > 1 ? "s" : "") + ": settled after " + ticks + " gate delays", "ok");
      this.status("⏱ " + n + "-bit adder, the longest carry: " + ticks + " gate delays. " + this.nextHint(), "ok");
      this.renderResults();
      if (inv.def.needs.every(function(q) { return inv.got[q.key]; })) this.complete(); else this.renderHud();
    } else this.status("⏱ " + ticks + " gate delay" + (ticks === 1 ? "" : "s") + ". That carry didn't go all the way: set every A on and every B off, then flip B0 on (or ⚡ Longest carry).", "");
  },

  /* ---- the investigation ---- */
  choose: function(id) {
    var def = invById(id);
    if (!def) { this.inv = null; this.begin(); return; }
    this.inv = { def: def, pred: null, why: "", stage: "predict", got: {}, trials: [] };
    this.showPlan("predict");
    this.renderResults();
  },
  showPlan: function(step) {
    var inv = this.inv, def = inv.def, self = this;
    $("lg-plan").hidden = false; $("lg-start").hidden = true;
    $("lg-predict").hidden = step !== "predict"; $("lg-method").hidden = step !== "method";
    this.setText("lg-plan-q", def.icon + " " + def.q);
    this.setText("lg-plan-intro", def.intro);
    if (step === "predict") {
      var box = $("lg-predict-opts"); box.textContent = "";
      def.predict.forEach(function(p) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "pill-btn" + (inv.pred === p.id ? " accent" : ""); b.textContent = p.text; b.setAttribute("data-v", p.id);
        b.addEventListener("click", function() { inv.why = $("lg-why-in").value; inv.pred = p.id; self.showPlan("predict"); });
        box.appendChild(b);
      });
      $("lg-why-in").value = inv.why || "";
      $("lg-predict-next").disabled = !inv.pred;
    } else {
      var lst = $("lg-method-list"); lst.textContent = "";
      [["What you change", def.change], ["What you measure", def.measure], ["What you keep the same", def.same], ["Build", def.needs.map(function(n) { return n.label; }).join(", ")]]
        .forEach(function(r) { var li = document.createElement("li"), b = document.createElement("b"); b.textContent = r[0] + ": "; li.appendChild(b); li.appendChild(document.createTextNode(r[1])); lst.appendChild(li); });
      $("lg-method-go").hidden = inv.stage !== "predict"; $("lg-method-back").hidden = inv.stage !== "predict";
    }
  },
  predicted: function() { if (!this.inv || !this.inv.pred) return; this.inv.why = $("lg-why-in").value.trim(); this.showPlan("method"); },
  go: function() {
    $("lg-plan").hidden = true;
    this.inv.stage = "build";
    // A fresh bench for the question (↶ Undo brings the old one back).
    if (this.c.parts.length) { this.clear(); this.toast("A fresh bench for this question (↶ Undo brings the old one back)", "info"); }
    this.begin();
    this.renderHud(); this.renderResults();
    this.status(this.nextHint(), "ok");
  },
  complete: function() {
    var inv = this.inv;
    inv.stage = "done";
    inv.report = this.report(inv);
    this.reports = this.reports.filter(function(r) { return r.id !== inv.def.id; }).concat([{ id: inv.def.id, verdict: inv.report.verdict }]);
    this.renderHud();
    this.renderResults();
    Sounds.grab();
    this.toast("✓ Investigation done: see your results", "ok");
    var btn = document.querySelector("#screen-logic .open-results");
    if (btn) btn.click();
  },
  points: function(inv) {
    var id = inv.def.id, got = inv.got;
    if (id === "adder") return [].concat(got.half ? got.half.rows.map(function(r) { return { x: r.x, y: r.y, set: "half", row: r.row }; }) : [], got.full ? got.full.rows.map(function(r) { return { x: r.x, y: r.y, set: "full", row: r.row }; }) : []);
    if (id === "ripple") return inv.def.needs.filter(function(n) { return got[n.key]; }).map(function(n) { return { x: got[n.key].n, y: got[n.key].ticks }; });
    return inv.def.needs.filter(function(n) { return got[n.key]; }).map(function(n) { return { x: n.key, y: got[n.key].n }; });
  },
  report: function(inv) {
    var def = inv.def, got = inv.got, pts = this.points(inv), result;
    if (def.id === "adder") {
      var ok = function(rows) { return rows.filter(function(r) { return r.x === r.y; }).length; };
      result = "Half adder (sum = XOR, carry = AND): " + ok(got.half.rows) + " of 4 rows gave the right answer, and 1 + 1 lit the carry lamp, not the sum: 10 in binary, which is 2. Full adder: " + ok(got.full.rows) + " of 8 rows right, and 1 + 1 + 1 lit both: 11, which is 3.";
    } else if (def.id === "ripple") {
      result = pts.map(function(p) { return p.x + " bit" + (p.x > 1 ? "s" : "") + ": " + p.y + " gate delays"; }).join("; ") + ". Every extra bit added " + (pts.length > 1 ? Math.round((pts[pts.length - 1].y - pts[0].y) / (pts[pts.length - 1].x - pts[0].x) * 10) / 10 : 2) + " gate delays.";
    } else result = pts.map(function(p) { return p.x + " from " + p.y + " NAND" + (p.y > 1 ? "s" : "") + " (" + got[p.x].expr + ")"; }).join("; ") + ".";
    var predText = def.predict.filter(function(p) { return p.id === inv.pred; })[0].text, supported = inv.pred === def.answer;
    var answerText = def.predict.filter(function(p) { return p.id === def.answer; })[0].text;
    var concl = "You predicted: " + predText.toLowerCase() + (inv.why ? " (because " + inv.why.replace(/\.$/, "") + ")" : "") + ". " +
      (supported ? "Your results support your prediction." : "Your results don't support it: " + answerText.charAt(0).toLowerCase() + answerText.slice(1) + ".");
    var fair = [];
    if (def.id === "adder") fair.push("Every combination of the switches was tried, and each row was read only after the lamps had stopped changing. The gates here are perfect; real ones are built from transistors, which switch the same way.");
    if (def.id === "ripple") fair.push("Every bit used the same full adder, and each gate took exactly one gate delay. The test was the same every time: the carry that has to travel through every bit, the slowest one there is. Real gates differ a little in speed, so a real chip is timed for its slowest path.");
    if (def.id === "nand") fair.push("Only NAND gates were used, and each lamp counted only once its whole truth table had been tried, so it really does the job, not just in one row. Fewer NANDs may be possible for some jobs; these are the smallest that are known.");
    var verdict = def.id === "adder" ? "1 + 1 = 10: a sum and a carry" : def.id === "ripple" ? "2 gate delays more for every bit" : "NAND can make them all";
    var text = ["Question: " + def.q, "Prediction: " + predText + (inv.why ? " (" + inv.why + ")" : ""), "What changed: " + def.change + ".", "What was measured: " + def.measure + ".", "Kept the same: " + def.same + ".",
      "Results: " + result, "Conclusion: " + concl, "Why: " + def.science, "Fair test: " + fair.join(" ")].join("\n");
    return { result: result, conclusion: concl, supported: supported, verdict: verdict, fair: fair, text: text, pts: pts };
  },
  copyReport: function() {
    var inv = this.inv, self = this;
    if (!inv || !inv.report) return;
    var text = "Build an adder: an investigation\n\n" + inv.report.text;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function() { self.toast("Report copied: paste it into your notes.", "ok"); }, function() {});
  },
  newQuestion: function() {
    this.inv = null;
    $("lg-plan").hidden = true; $("lg-start").hidden = false;
    this.renderHud(); this.renderResults();
    if (!this.live) this.draw();
  },
  /* What to do next for the question. */
  nextHint: function() {
    var inv = this.inv;
    if (!inv || inv.stage !== "build") return "";
    var got = inv.got, id = inv.def.id;
    if (id === "adder") {
      if (!got.half) return "Next: a half adder. 2 switches → XOR → a lamp (the sum), and the same 2 switches → AND → another lamp (the carry). Then flip the switches through all 4 rows.";
      if (!got.full) return "Next: a full adder, adding 3 bits (A + B + C). Sum: (A XOR B) XOR C. Carry: (A AND B) OR ((A XOR B) AND C). Then try all 8 rows.";
      return "";
    }
    if (id === "nand") {
      if (!got.NOT) return "Next: a NOT from NANDs only. Tip: wire one switch into both inputs of a NAND. Then flip it both ways.";
      if (!got.AND) return "Next: an AND. Tip: a NAND, then the NOT you just made.";
      if (!got.OR) return "Next: an OR. Tip: NOT each switch first (a NAND each), then NAND the two together.";
      return "";
    }
    var n = this.c.parts.filter(function(p) { return p.kind === "FA"; }).length, ch = G.chain(this.c);
    var want = inv.def.needs.filter(function(q) { return !got[q.key]; })[0];
    if (!want) return "";
    if (n < +want.key) return "Next: " + (n ? "pinch another bit from the tray and drop it on the bench (bit " + n + ")." : "pinch a bit from the tray and drop it on the bench.");
    if (ch.length < n) return "Next: wire the carry: from bit " + (ch.length - 1) + "'s carry out (left pin) to bit " + ch.length + "'s carry in (right pin).";
    return "Next: time the longest carry for " + n + " bit" + (n > 1 ? "s" : "") + ": every A on, every B off, then flip B0 on (or ⚡ Longest carry).";
  },

  /* ---- starting and stopping ---- */
  begin: function() {
    var self = this;
    $("lg-start").hidden = true;
    Sounds.unlock();
    if (this.mode) { this.renderHud(); this.status(this.inv ? this.nextHint() || this.hint() : this.hint(), "ok"); return; }
    if (this.settings.by === "camera" && !this.testing) {
      this.status("Starting the camera and the hand tracker… (about 18 MB the first time)", "");
      this.input.startCamera().then(function() { self.mode = "camera"; self.run(); self.status(self.hint(), "ok"); self.renderHud(); }, function(err) {
        if (err && err.aborted) return;
        self.toast(err.message, "warn");
        self.input.startTouch(); self.mode = "touch"; self.run(); self.status(self.hint(), "ok"); self.renderHud();
      });
    } else { this.input.startTouch(); this.mode = "touch"; this.run(); this.status(this.hint(), "ok"); }
    this.renderHud();
  },
  run: function() {
    var self = this;
    this.stop(); this.live = true; keepAwake(true);
    this.gate = new AR.GestureGate({ closeBelow: 0.35, openAbove: 0.6, frames: 2 });
    var loop = function(now) { if (!self.live) return; self.raf = requestAnimationFrame(loop); self.frame(now || performance.now()); };
    this.raf = requestAnimationFrame(loop);
  },
  stop: function() { this.live = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; keepAwake(false); },
  tickMs: function() { return this.settings.slow ? 320 : 45; },
  frame: function(now) {
    var r = this.testHand !== undefined ? { hand: this.testHand, fresh: true } : this.input.read(now), d = this.dims();
    this.hand = r.hand;
    if (r.fresh) {
      if (this.hand) {
        var x = this.hand.x * d.W, y = this.hand.y * d.H, ev = this.gate.push(this.hand.open);
        this.hover = !this.held && !this.gate.closed ? this.hit(x, y) : null;
        if (ev === "grab") { this.hover = null; this.grabAt(x, y); }
        else if (ev === "release") this.release();
        else if (this.gate.closed) this.moveHand(x, y);
      } else { this.hover = null; if (this.held) this.release(); }
    }
    if (!this.settled && now - this.lastTick >= this.tickMs()) { this.lastTick = now; this.tick(); }
    if (this.counting && this.settled) {
      if (!this.countAt) this.countAt = now + (this.settings.slow ? 700 : 300);
      else if (now >= this.countAt) { this.countAt = 0; this.countStep(); }
    }
    this.phase = Math.min(1, (now - this.lastTick) / this.tickMs());
    this.draw();
  },
  leave: function() {
    this.stop();
    this.input.close();
    this.mode = null; this.held = null; this.counting = null;
    $("lg-start").hidden = false; $("lg-plan").hidden = true;
    this.panels.closeSheets();
    this.renderHud();
    this.status("Choose a question to investigate, or just build.", "");
    this.draw();
  },
  enter: function() { var self = this; requestAnimationFrame(function() { self.draw(); self.renderResults(); }); },

  /* ---- drawing ---- */
  draw: function() {
    var cv = $("lg-canvas"), dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var g = cv.getContext("2d"), self = this, S = this.scale(), c = this.c;
    var cb = $("lg-every"), hideCount = !this.mode || !this.countIns().length;
    if (cb.hidden !== hideCount) cb.hidden = hideCount;
    cb.classList.toggle("on", !!this.counting);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!this.mode || this.mode === "touch") { g.fillStyle = "rgba(15,23,42,0.92)"; g.fillRect(0, 0, W, H); }
    // The tray and the bin.
    var kinds = this.trayKinds(), L = this.trayLayout();
    g.fillStyle = "rgba(15,23,42,0.78)";
    roundRect(g, 10, L.top - 30, L.right - 6, L.rows * L.dy + 40, 16); g.fill();
    label(g, 1, "parts", (10 + L.right + 4) / 2, L.top - 12, "center", 11);
    kinds.forEach(function(k, i) { var t = self.trayAt(i); trayIcon(g, k, t.x, t.y, Math.min(26, L.dy * 0.36)); });
    var bin = this.binAt();
    g.fillStyle = this.held && this.held.kind === "part" ? "rgba(229,72,77,0.35)" : "rgba(15,23,42,0.6)";
    g.beginPath(); g.arc(bin.x, bin.y, 30, 0, 2 * Math.PI); g.fill();
    g.font = "22px system-ui"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("🗑", bin.x, bin.y); g.textBaseline = "alphabetic";
    // Wires, under the parts.
    c.wires.forEach(function(w) {
      var A = G.part(c, w.from), B = G.part(c, w.to);
      if (!A || !B) return;
      var p0 = self.pins(A).outs[w.op], p1 = self.pins(B).ins[w.ip], k = w.from + ":" + w.op, on = self.vals[k] || 0, was = self.prev[k] || 0;
      drawWire(g, p0, p1, on, !self.settled && on !== was ? self.phase : null);
    });
    // The wire in your hand.
    var h = this.held, tg = null;
    if (h && h.kind === "wire") {
      tg = this.wireTarget(h);
      var end = tg ? { x: tg.x, y: tg.y, dx: h.from ? -1 : 1, dy: 0 } : { x: h.at.x, y: h.at.y, dx: h.from ? -1 : 1, dy: 0 };
      var start = h.from ? this.pins(h.from.p).outs[h.from.op] : this.pins(h.to.p).ins[h.to.ip];
      g.setLineDash([6, 5]); drawWire(g, h.from ? start : end, h.from ? end : start, h.from ? (this.vals[h.from.p.id + ":" + h.from.op] || 0) : 0, null, tg && !tg.loop ? COL.ok : null); g.setLineDash([]);
    }
    // The parts.
    c.parts.forEach(function(p) { self.drawPart(g, p, S); });
    if (tg) {
      g.strokeStyle = tg.loop ? COL.bad : COL.ok; g.lineWidth = 3; g.setLineDash([4, 3]);
      g.beginPath(); g.arc(tg.x, tg.y, 12, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]);
      label(g, 1, tg.loop ? "a loop!" : tg.taken ? "let go: replace that wire" : "let go to connect", tg.x, tg.y - 20, "center", 12);
    }
    if (h && h.kind === "bit") {
      g.globalAlpha = 0.7; trayIcon(g, "BIT", h.at.x, h.at.y, 30); g.globalAlpha = 1;
      label(g, 1, "let go: bit " + c.parts.filter(function(p) { return p.kind === "FA"; }).length, h.at.x, h.at.y - 36, "center", 12);
    }
    // Truth tables, next to the lamps.
    if (this.settings.tables) c.parts.forEach(function(p) { if (p.kind === "OUT") self.drawTable(g, p, W); });
    this.drawReadout(g, W);
    this.drawHover(g, S);
    // The hand.
    var hand = this.hand;
    if (hand) {
      var closed = this.gate && this.gate.closed;
      g.strokeStyle = closed ? "rgba(245,165,36,0.95)" : "rgba(78,205,100,0.95)"; g.lineWidth = 2;
      if (hand.lm) BONES.forEach(function(bn) { g.beginPath(); g.moveTo(hand.lm[bn[0]].x * W, hand.lm[bn[0]].y * H); g.lineTo(hand.lm[bn[1]].x * W, hand.lm[bn[1]].y * H); g.stroke(); });
      g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(hand.x * W, hand.y * H, closed ? 7 : 5, 0, 2 * Math.PI); g.fill();
    }
    if (!c.parts.length && this.mode) label(g, 1, (this.mode === "camera" ? "🤏 pinch " : "drag ") + (kinds[0] === "BIT" ? "a bit" : "a switch, a gate and a lamp") + " from the tray", L.right + 20, this.trayAt(0).y + 4, "left", 14);
  },
  drawHover: function(g, S) {
    var hv = this.hover, self = this;
    if (!hv || this.held) return;
    g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = 2.5;
    if (hv.kind === "tray") {
      var i = this.trayKinds().indexOf(hv.what), t = this.trayAt(i);
      roundRect(g, t.x - 30, t.y - 27, 60, 54, 10); g.stroke();
      var tip = hv.what === "BIT" ? TRAY_TIP.BIT : K[hv.what].tip;
      label(g, 1, tip, this.trayLayout().right + 12, t.y + 5, "left", 13);
    } else if (hv.kind === "out" || hv.kind === "in") {
      var q = this.pins(hv.p)[hv.kind === "out" ? "outs" : "ins"][hv.kind === "out" ? hv.op : hv.ip];
      g.beginPath(); g.arc(q.x, q.y, 11, 0, 2 * Math.PI); g.stroke();
      label(g, 1, hv.kind === "out" ? "pinch: pull a wire from here" + (q.name ? " (" + q.name + ")" : "") : hv.wire ? "pinch: pull this wire off" : "pinch: wire this input" + (q.name ? " (" + q.name + ")" : ""), q.x, q.y - 18, "center", 12);
    } else if (hv.kind === "part") {
      var c = this.center(hv.p), s = this.size(hv.p.kind);
      roundRect(g, c.x - s.w / 2 - 6, c.y - s.h / 2 - 6, s.w + 12, s.h + 12, 10); g.stroke();
      label(g, 1, hv.p.kind === "IN" ? "pinch: flip it (or pinch and move)" : "pinch: move it · drop on 🗑 to put away", c.x, c.y + s.h / 2 + 22, "center", 12);
    }
  },
  drawPart: function(g, p, S) {
    var c = this.center(p), s = this.size(p.kind), self = this, vals = this.vals, P = this.pins(p);
    var out = function(op) { return vals[p.id + ":" + (op || 0)] || 0; };
    if (p.kind === "IN") {
      roundRect(g, c.x - s.w / 2, c.y - s.h / 2, s.w, s.h, s.h / 2); g.fillStyle = p.on ? "#166534" : "#334155"; g.fill();
      g.strokeStyle = p.on ? COL.ok : "#94a3b8"; g.lineWidth = 2; g.stroke();
      var kx = p.on ? c.x + s.w / 2 - s.h * 0.42 : c.x - s.w / 2 + s.h * 0.42;
      g.fillStyle = "#f8fafc"; g.beginPath(); g.arc(kx, c.y, s.h * 0.3, 0, 2 * Math.PI); g.fill();
      g.fillStyle = p.on ? "#bbf7d0" : "#cbd5e1"; g.font = "700 " + Math.round(s.h * 0.42) + "px system-ui"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(p.on ? "1" : "0", p.on ? c.x - s.w * 0.2 : c.x + s.w * 0.2, c.y + 1); g.textBaseline = "alphabetic";
      label(g, 1, p.label, c.x, c.y - s.h / 2 - 8, "center", 14);
    } else if (p.kind === "OUT") {
      var lit = G.inValue(this.c, vals, p.id, 0), r = s.w / 2;
      if (lit) { var gr = g.createRadialGradient(c.x, c.y, r * 0.2, c.x, c.y, r * 2.2); gr.addColorStop(0, "rgba(253,224,71,0.55)"); gr.addColorStop(1, "rgba(253,224,71,0)"); g.fillStyle = gr; g.beginPath(); g.arc(c.x, c.y, r * 2.2, 0, 2 * Math.PI); g.fill(); }
      var gb = g.createRadialGradient(c.x - r * 0.3, c.y - r * 0.35, r * 0.1, c.x, c.y, r);
      gb.addColorStop(0, lit ? "#fffbeb" : "#cbd5e1"); gb.addColorStop(1, lit ? "#f59e0b" : "#334155");
      g.fillStyle = gb; g.beginPath(); g.arc(c.x, c.y, r, 0, 2 * Math.PI); g.fill();
      g.strokeStyle = lit ? "#fde68a" : "#94a3b8"; g.lineWidth = 2; g.stroke();
      label(g, 1, (p.stage != null ? "" : "lamp ") + p.label, c.x, c.y + r + 16, "center", 13);
      if (p.stage != null) {
        // What this lamp is worth: 1, 2, 4, 8, 16. Lit lamps add up to the answer.
        g.font = "600 12px system-ui"; g.textAlign = "center"; g.fillStyle = lit ? COL.on : "#94a3b8";
        g.fillText((this.dims().W < 640 ? "" : "worth ") + (1 << p.stage), c.x, c.y + r + 31);
      }
    } else if (p.kind === "FA") {
      roundRect(g, c.x - s.w / 2, c.y - s.h / 2, s.w, s.h, 10); g.fillStyle = "#1e1b4b"; g.fill();
      g.strokeStyle = out(0) || out(1) ? COL.on : "#a5b4fc"; g.lineWidth = 2.5; g.stroke();
      g.fillStyle = "#e0e7ff"; g.textAlign = "center"; g.font = "700 " + Math.round(S * 0.24) + "px system-ui"; g.fillText("full", c.x, c.y - 2); g.fillText("adder", c.x, c.y + S * 0.24);
      g.font = "600 " + Math.round(S * 0.17) + "px system-ui"; g.fillStyle = "#a5b4fc";
      g.fillText("A", c.x - s.w * 0.25, c.y - s.h / 2 + S * 0.24); g.fillText("B", c.x + s.w * 0.25, c.y - s.h / 2 + S * 0.24);
      g.fillText("sum", c.x, c.y + s.h / 2 - S * 0.1); g.textAlign = "right"; g.fillText("c in", c.x + s.w / 2 - 6, c.y - S * 0.32); g.textAlign = "left"; g.fillText("c out", c.x - s.w / 2 + 6, c.y - S * 0.32);
      if (p.stage != null && this.dims().W >= 640) label(g, 1, "bit " + p.stage, c.x, c.y - s.h / 2 - 44, "center", 12);
    } else drawGate(g, p.kind, c.x, c.y, s.w, s.h, out(0));
    // Pins.
    P.ins.forEach(function(q, ip) { var v = G.inValue(self.c, vals, p.id, ip), wired = !!G.wireInto(self.c, p.id, ip); g.fillStyle = wired ? (v ? COL.on : "#0f172a") : "#0f172a"; g.strokeStyle = v ? COL.on : "#e2e8f0"; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y, 5, 0, 2 * Math.PI); g.fill(); g.stroke(); });
    P.outs.forEach(function(q, op) { var v = out(op); g.fillStyle = v ? COL.on : "#94a3b8"; g.beginPath(); g.arc(q.x, q.y, 6, 0, 2 * Math.PI); g.fill(); g.strokeStyle = "#0f172a"; g.lineWidth = 1.5; g.stroke(); });
  },
  /* A lamp's truth table, filling in as the switches are tried. */
  drawTable: function(g, p, W) {
    var s = this.seen[p.id], ins = G.inputsOf(this.c, p.id), k = ins.length;
    if (!k || k > 3 || p.stage != null) return;
    var c = this.center(p), r = this.size("OUT").w / 2, cw = 16, rh = 14, w = (k + 1) * cw + 14, hgt = ((1 << k) + 1) * rh + 10 + (s && s.done ? rh + 2 : 0);
    var x = c.x + r + 14; if (x + w > W - 8) x = c.x - r - 14 - w;
    var y = c.y - hgt / 2, cur = G.rowOf(ins), rows = s && s.sig === G.expr(this.c, p.id) ? s.rows : {};
    g.fillStyle = "rgba(15,23,42,0.85)"; roundRect(g, x, y, w, hgt, 8); g.fill();
    g.strokeStyle = s && s.done ? "rgba(74,222,128,0.7)" : "rgba(148,163,184,0.5)"; g.lineWidth = 1; g.stroke();
    g.font = "600 11px ui-monospace, monospace"; g.textAlign = "center";
    ins.forEach(function(q, i) { g.fillStyle = "#cbd5e1"; g.fillText(q.label.slice(0, 2), x + 7 + cw * (i + 0.5), y + 5 + rh * 0.8); });
    g.fillStyle = "#fde68a"; g.fillText("💡", x + 7 + cw * (k + 0.5), y + 5 + rh * 0.8);
    for (var row = 0; row < 1 << k; row++) {
      var yy = y + 5 + rh * (row + 1), bits = G.rowBits(row, k);
      if (row === cur) { g.fillStyle = "rgba(251,191,36,0.22)"; g.fillRect(x + 3, yy + 1, w - 6, rh); }
      bits.forEach(function(b, i) { g.fillStyle = b ? "#bbf7d0" : "#64748b"; g.fillText(String(b), x + 7 + cw * (i + 0.5), yy + rh * 0.8); });
      var v = rows[row];
      g.fillStyle = v == null ? "#475569" : v ? COL.on : "#94a3b8";
      g.fillText(v == null ? "·" : String(v), x + 7 + cw * (k + 0.5), yy + rh * 0.8);
    }
    if (s && s.done) { g.fillStyle = COL.ok; g.font = "700 11px system-ui"; g.fillText(s.fn ? "= " + s.fn.name : "✓", x + w / 2, y + hgt - 6); }
  },
  /* For a chain of adders: the numbers, and the time. */
  drawReadout: function(g, W) {
    var ch = G.chain(this.c), fas = this.c.parts.filter(function(p) { return p.kind === "FA"; }).length, y = 84, lines = [];
    if (ch.length) {
      var r = G.readChain(this.c, this.vals, ch), n = r.n;
      if (r.ok) lines.push("A " + G.binary(r.A, n) + " (" + r.A + ") + B " + G.binary(r.B, n) + " (" + r.B + ") = " + G.binary(r.S, n + 1) + " (" + r.S + ")" + (!this.settled ? " …" : ch.length < fas ? "  ✗ the carry isn't connected" : r.S === r.A + r.B ? "  ✓" : "  ✗"));
    }
    if (this.timing) lines.push("⏱ " + this.timing.ticks + " gate delay" + (this.timing.ticks === 1 ? "" : "s") + "…");
    else if (this.lastTicks != null) lines.push("⏱ settled after " + this.lastTicks + " gate delay" + (this.lastTicks === 1 ? "" : "s"));
    var self = this, narrow = W < 640, H = this.dims().H;
    if (narrow) { lines = lines.map(function(t) { return t.replace(/ \(\d+\)/g, ""); }); y = H - 12 - (lines.length - 1) * 18; }
    lines.forEach(function(t, i) { label(g, 1, t, narrow ? W * 0.45 : (self.trayLayout().right + W * 0.72) / 2, y + i * (narrow ? 18 : 22), "center", narrow ? 13 : 15); });
  },

  /* ---- the HUD and the results ---- */
  renderHud: function() {
    var inv = this.inv, hud = $("lg-hud");
    hud.hidden = !(inv && inv.stage !== "predict" && this.mode);
    $("lg-carry").hidden = !(this.mode && (this.c.parts.some(function(p) { return p.kind === "FA"; }) || (inv && inv.def.id === "ripple")));
    if (hud.hidden) return;
    this.setText("lg-hud-q", inv.def.icon + " " + inv.def.q);
    var box = $("lg-hud-needs"); box.textContent = "";
    inv.def.needs.forEach(function(n) { var s = document.createElement("span"), g = inv.got[n.key]; s.className = g ? "got" : ""; s.textContent = (g ? "✓ " : "○ ") + n.label + (g && g.ticks != null ? ": " + g.ticks : g && g.n != null && inv.def.id === "nand" ? ": " + g.n + " NAND" : ""); box.appendChild(s); });
    this.setText("lg-hud-next", this.nextHint());
  },
  renderResults: function() {
    var inv = this.inv, self = this;
    this.setText("lg-head", this.reports.length + " of " + INVESTIGATIONS.length);
    this.setText("lg-count", String(this.made.length + (inv ? inv.trials.length : 0)));
    this.setText("lg-summary", inv ? inv.def.icon + " " + inv.def.q + (inv.stage === "done" ? "" : " (" + Object.keys(inv.got).length + " of " + inv.def.needs.length + " done)") : this.made.length ? "What your lamps do is below. Choose a question to investigate." : "Choose a question to investigate, or just build.");
    var pts = inv ? this.points(inv) : [];
    $("lg-graph-wrap").hidden = !pts.length;
    if (pts.length) this.setText("lg-graph-key", inv.def.id === "adder" ? "Purple: your lamps, read as a binary number. Gold line: the right answer." : inv.def.id === "ripple" ? "Purple: gate delays you measured. Gold line: 2 per bit." : "Purple: NAND gates you used. Gold rings: the fewest possible.");
    if (pts.length && this.panels && this.panels.resultsVisible()) drawGraph($("lg-graph"), inv.def, pts);
    var rep = inv && inv.stage === "done" ? inv.report : null;
    $("lg-report").hidden = !rep;
    if (rep) { this.setText("lg-rep-result", rep.result); this.setText("lg-rep-concl", rep.conclusion); this.setText("lg-rep-sci", inv.def.science); this.setText("lg-rep-fair", rep.fair.join(" ")); }
    var rows = $("lg-rows"); rows.textContent = "";
    var add = function(cells) { var tr = document.createElement("tr"); cells.forEach(function(x) { var td = document.createElement("td"); td.textContent = x; tr.appendChild(td); }); rows.appendChild(tr); };
    this.made.forEach(function(m) { add(["💡 " + m.lamp, m.expr, m.bits, m.fn || "?", Object.keys(m.gates).map(function(k) { return m.gates[k] + " " + k; }).join(", ") || "none"]); });
    if (inv) inv.trials.forEach(function(t) { add(["⏱ " + t.n + "-bit adder", "a carry", "", t.ticks + " gate delays", t.n + " full adder" + (t.n > 1 ? "s" : "")]); });
    $("lg-table").hidden = !rows.children.length;
    var ul = $("lg-checks"); ul.textContent = "";
    INVESTIGATIONS.forEach(function(d) {
      var r = self.reports.filter(function(x) { return x.id === d.id; })[0], li = document.createElement("li");
      li.className = r ? "done" : ""; li.textContent = (r ? "✓ " : "○ ") + d.icon + " " + d.q + (r ? " → " + r.verdict : "");
      ul.appendChild(li);
    });
  },

  /* ---- chat and tests: ready-made circuits ---- */
  build: function(name) {
    var q = String(name || "").toLowerCase(), c, self = this;
    if (!this.mode) this.begin();
    var at = function(kind, x, y, lab) { return G.addPart(self.c, kind, x, y, lab); }, wire = function(a, b, ip, op) { G.connect(self.c, a.id, op || 0, b.id, ip || 0); };
    var m = q.match(/\b(\d)[ -]?bit/), gate = (q.match(/\b(and|or|xor|not|nand)\b/) || [])[1];
    this.snapshot();
    if (/ripple|\d[ -]?bit|adder.*\d/.test(q) && m) {
      var n = Math.max(1, Math.min(MAX_BITS, +m[1]));
      this.c = G.empty(); this.seen = {};
      for (var k = 0; k < n; k++) { this.addBit(); this.undo.pop(); }
      var fas = this.c.parts.filter(function(p) { return p.kind === "FA"; });
      for (k = 1; k < n; k++) G.connect(this.c, fas[k - 1].id, 1, fas[k].id, 2);
    } else if (/full adder/.test(q)) {
      var A = at("IN", 0.22, 0.34), B = at("IN", 0.22, 0.52), C = at("IN", 0.22, 0.72);
      var x1 = at("XOR", 0.38, 0.4), n1 = at("AND", 0.38, 0.58), x2 = at("XOR", 0.54, 0.44), n2 = at("AND", 0.54, 0.7), o = at("OR", 0.68, 0.64), s = at("OUT", 0.7, 0.42), cy = at("OUT", 0.8, 0.64);
      wire(A, x1, 0); wire(B, x1, 1); wire(A, n1, 0); wire(B, n1, 1); wire(x1, x2, 0); wire(C, x2, 1); wire(x1, n2, 0); wire(C, n2, 1); wire(n1, o, 0); wire(n2, o, 1); wire(x2, s); wire(o, cy);
    } else if (/half adder|adder/.test(q)) {
      var a = at("IN", 0.3, 0.38), b = at("IN", 0.3, 0.62), x = at("XOR", 0.5, 0.38), an = at("AND", 0.5, 0.62), ls = at("OUT", 0.7, 0.38), lc = at("OUT", 0.7, 0.62);
      wire(a, x, 0); wire(b, x, 1); wire(a, an, 0); wire(b, an, 1); wire(x, ls); wire(an, lc);
    } else if (gate) {
      var G1 = gate.toUpperCase(), sa = at("IN", 0.32, 0.4), sb = G1 === "NOT" ? null : at("IN", 0.32, 0.62), gg = at(G1, 0.52, 0.5), lm = at("OUT", 0.72, 0.5);
      wire(sa, gg, 0); if (sb) wire(sb, gg, 1); wire(gg, lm);
    } else { this.undo.pop(); return null; }
    this.rewired();
    $("lg-undo").disabled = !this.undo.length;
    this.status("Built. Pinch the switches to try every row (or 🔢 Try every row): each lamp fills in its truth table.", "ok");
    if (!this.live) this.draw();
    return this.c;
  },

  init: function() {
    var self = this;
    this.loadSettings();
    this.testing = /[?&]test\b/.test(location.search);
    this.input = makeHandInput({ wrap: $("lg-wrap"), video: $("lg-video"), canvas: $("lg-canvas") }, {
      grip: "pinch",
      mirror: function() { return self.settings.mirror; },
      back: function() { return self.settings.back; },
      status: function(msg, cls) { self.status(msg, cls); },
      handBack: function() { self.status("I see your hand ✋. " + self.hint(), "ok"); },
      quiet: function() { return false; }
    });
    this.panels = makePanels($("screen-logic"), "logic", function() { self.renderResults(); });
    var qs = $("lg-questions");
    INVESTIGATIONS.concat([{ id: "free", icon: "🔌", q: "Just build: wire up anything you like" }]).forEach(function(d) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "q-question"; b.setAttribute("data-inv", d.id); b.textContent = d.icon + " " + d.q;
      b.addEventListener("click", function() { self.choose(d.id); });
      qs.appendChild(b);
    });
    var by = $("lg-by"), markBy = function() { by.querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === self.settings.by)); }); };
    by.addEventListener("click", function(e) { var b = e.target.closest("button"); if (!b) return; self.settings.by = b.getAttribute("data-v"); self.saveSettings(); markBy(); });
    markBy();
    $("lg-predict-next").addEventListener("click", function() { self.predicted(); });
    $("lg-method-back").addEventListener("click", function() { self.showPlan("predict"); });
    $("lg-method-go").addEventListener("click", function() { self.go(); });
    $("lg-plan-x").addEventListener("click", function() { $("lg-plan").hidden = true; if (self.inv && self.inv.stage === "predict") { self.inv = null; self.renderResults(); $("lg-start").hidden = false; } });
    $("lg-new").addEventListener("click", function() { self.newQuestion(); });
    $("lg-method-show").addEventListener("click", function() { if (self.inv) self.showPlan("method"); });
    $("lg-clear").addEventListener("click", function() { self.clear(); if (!self.live) self.draw(); });
    $("lg-undo").addEventListener("click", function() { self.undoLast(); });
    $("lg-carry").addEventListener("click", function() { self.longestCarry(); });
    $("lg-every").addEventListener("click", function() { if (self.counting) { self.stopCounting(); self.status("🔢 Stopped.", ""); } else self.countAll(); });
    document.addEventListener("keydown", function(e) {
      if ($("screen-logic").hidden || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || /INPUT|TEXTAREA/.test(e.target.tagName || "")) return;
      e.preventDefault(); self.undoLast();
    });
    if (store.get("logic-results", false) !== true) $("screen-logic").classList.remove("results-open");
    $("lg-copy").addEventListener("click", function() { self.copyReport(); });
    $("lg-forget").addEventListener("click", function() { self.made = []; self.reports = []; self.newQuestion(); });
    var applyMirror = function() { $("lg-wrap").classList.toggle("mirrored", self.settings.mirror); };
    [["lg-mirror", "mirror", applyMirror], ["lg-sound", "sound", function() { Sounds.enabled = self.settings.sound; }], ["lg-slow", "slow"], ["lg-tables", "tables"],
      ["lg-backcam", "back", function() { self.settings.mirror = !self.settings.back; $("lg-mirror").checked = self.settings.mirror; applyMirror(); self.saveSettings(); if (self.mode === "camera") { self.input.close(); self.mode = null; self.begin(); } }]].forEach(function(t) {
      var el = $(t[0]); el.checked = !!self.settings[t[1]];
      el.addEventListener("change", function() { self.settings[t[1]] = el.checked; self.saveSettings(); if (t[2]) t[2](); if (!self.live) self.draw(); });
    });
    applyMirror();
    window.addEventListener("resize", function() { if (!$("screen-logic").hidden && !self.live) self.draw(); });
    this.rewired();
    this.status("Choose a question to investigate, or just build.", "");
    this.renderResults();
  }
};

function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
/* A wire: a curve leaving each pin the way the pin faces. pulse = how far a change has travelled (0–1). */
function drawWire(g, p0, p1, on, pulse, color) {
  var L = Math.max(30, Math.hypot(p1.x - p0.x, p1.y - p0.y) * 0.45);
  var c1 = { x: p0.x + p0.dx * L, y: p0.y + p0.dy * L }, c2 = { x: p1.x + p1.dx * L, y: p1.y + p1.dy * L };
  var path = function() { g.beginPath(); g.moveTo(p0.x, p0.y); g.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, p1.x, p1.y); };
  g.lineCap = "round";
  path(); g.strokeStyle = "rgba(2,6,23,0.85)"; g.lineWidth = 7; g.stroke();
  path(); g.strokeStyle = color || (on ? COL.on : COL.off); g.lineWidth = on ? 4 : 3; g.stroke();
  if (pulse != null) {
    var t = pulse, u = 1 - t, x = u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p1.x, y = u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p1.y;
    g.fillStyle = on ? "#fff7d6" : "#cbd5e1"; g.beginPath(); g.arc(x, y, 6, 0, 2 * Math.PI); g.fill();
  }
}
/* The usual gate symbols, with the name inside. */
function drawGate(g, kind, cx, cy, w, h, on) {
  var x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, bub = kind === "NAND" || kind === "NOT" ? 7 : 0, xr = x1 - bub;
  g.beginPath();
  if (kind === "AND" || kind === "NAND") { g.moveTo(x0, y0); g.lineTo(xr - h / 2, y0); g.arc(xr - h / 2, cy, h / 2, -Math.PI / 2, Math.PI / 2); g.lineTo(x0, y1); g.closePath(); }
  else if (kind === "OR" || kind === "XOR") { g.moveTo(x0, y0); g.quadraticCurveTo(x0 + w * 0.6, y0, xr, cy); g.quadraticCurveTo(x0 + w * 0.6, y1, x0, y1); g.quadraticCurveTo(x0 + w * 0.22, cy, x0, y0); g.closePath(); }
  else { g.moveTo(x0, y0); g.lineTo(xr, cy); g.lineTo(x0, y1); g.closePath(); }
  g.fillStyle = "#1e293b"; g.fill();
  g.strokeStyle = on ? COL.on : "#e2e8f0"; g.lineWidth = 2.5; g.stroke();
  if (kind === "XOR") { g.beginPath(); g.moveTo(x0 - 7, y0); g.quadraticCurveTo(x0 - 7 + w * 0.22, cy, x0 - 7, y1); g.stroke(); }
  if (bub) { g.beginPath(); g.arc(x1 - bub / 2 - 1, cy, bub / 2, 0, 2 * Math.PI); g.fillStyle = "#1e293b"; g.fill(); g.stroke(); }
  g.fillStyle = "#e2e8f0"; g.font = "700 " + Math.round(Math.max(10, h * 0.22)) + "px system-ui"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(kind, kind === "NOT" ? x0 + w * 0.32 : cx - w * 0.06, cy + 1); g.textBaseline = "alphabetic";
}
function trayIcon(g, k, x, y, r) {
  var w = r * 2.1, h = r * 1.5;
  if (k === "IN") { roundRect(g, x - w / 2, y - h / 2.6, w, h / 1.3, h / 2.6); g.fillStyle = "#334155"; g.fill(); g.strokeStyle = "#94a3b8"; g.lineWidth = 2; g.stroke(); g.fillStyle = "#f8fafc"; g.beginPath(); g.arc(x - w / 2 + h / 2.6, y, h / 3.6, 0, 2 * Math.PI); g.fill(); }
  else if (k === "OUT") { var gb = g.createRadialGradient(x - r * 0.2, y - r * 0.3, 2, x, y, r * 0.7); gb.addColorStop(0, "#fffbeb"); gb.addColorStop(1, "#f59e0b"); g.fillStyle = gb; g.beginPath(); g.arc(x, y, r * 0.7, 0, 2 * Math.PI); g.fill(); }
  else if (k === "FA" || k === "BIT") { roundRect(g, x - w / 2, y - h / 2, w, h, 6); g.fillStyle = "#1e1b4b"; g.fill(); g.strokeStyle = "#a5b4fc"; g.lineWidth = 2; g.stroke(); g.fillStyle = "#e0e7ff"; g.font = "700 " + Math.round(r * 0.55) + "px system-ui"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(k === "BIT" ? "+1 bit" : "adder", x, y + 1); g.textBaseline = "alphabetic"; }
  else drawGate(g, k, x, y, w, h, 0);
  g.fillStyle = "#cbd5e1"; g.font = "600 10px system-ui"; g.textAlign = "center";
  g.fillText(k === "IN" ? "switch" : k === "OUT" ? "lamp" : k === "FA" ? "full adder" : k === "BIT" ? "" : "", x, y + h / 2 + 12);
}

/* The graph for each question. */
function drawGraph(c, def, pts) {
  var dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth || 320, h = c.clientHeight || 200;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  var g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  var L = 44, R = 12, T = 12, B = 34, id = def.id;
  g.font = "11px system-ui"; g.strokeStyle = "#475569"; g.lineWidth = 1; g.fillStyle = "#94a3b8";
  var axes = function(xs, xTick, xName, ys, yName, X, Y) {
    ys.forEach(function(t) { g.beginPath(); g.moveTo(L, Y(t)); g.lineTo(w - R, Y(t)); g.globalAlpha = 0.35; g.stroke(); g.globalAlpha = 1; g.textAlign = "right"; g.fillStyle = "#94a3b8"; g.fillText(String(t), L - 5, Y(t) + 4); });
    g.textAlign = "center";
    xs.forEach(function(v) { g.fillText(xTick(v), X(v), h - B + 15); });
    g.fillText(xName, (L + w - R) / 2, h - 4);
    g.save(); g.translate(11, (T + h - B) / 2); g.rotate(-Math.PI / 2); g.fillText(yName, 0, 0); g.restore();
  };
  if (id === "adder") {
    var xs = [0, 1, 2, 3], X = function(v) { return L + (v + 0.5) * (w - L - R) / 4; }, Y = function(v) { return T + (3.4 - v) / 3.8 * (h - T - B); };
    axes(xs, function(v) { return String(v); }, "the real sum (how many switches on)", [0, 1, 2, 3], "your lamps (binary)", X, Y);
    g.strokeStyle = "rgba(251,191,36,0.7)"; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(3), Y(3)); g.stroke(); g.setLineDash([]);
    pts.forEach(function(p) {
      var dx = p.set === "half" ? -8 : 8;
      g.fillStyle = COL.model; g.beginPath();
      if (p.set === "half") g.arc(X(p.x) + dx, Y(p.y), 5, 0, 2 * Math.PI); else g.rect(X(p.x) + dx - 4.5, Y(p.y) - 4.5, 9, 9);
      g.fill();
    });
    g.fillStyle = "#e2e8f0"; g.textAlign = "left"; g.fillText("● half adder  ■ full adder", L + 6, T + 10);
    return;
  }
  if (id === "ripple") {
    var xr = [1, 2, 3, 4], Xr = function(v) { return L + (v - 0.5) * (w - L - R) / 4; }, Yr = function(v) { return T + (10 - v) / 10 * (h - T - B); };
    axes(xr, function(v) { return v + " bit" + (v > 1 ? "s" : ""); }, "how many bits", [0, 2, 4, 6, 8, 10], "gate delays", Xr, Yr);
    g.strokeStyle = "rgba(251,191,36,0.7)"; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(Xr(1), Yr(2)); g.lineTo(Xr(4), Yr(8)); g.stroke(); g.setLineDash([]);
    pts.forEach(function(p) { g.fillStyle = COL.model; g.beginPath(); g.arc(Xr(p.x), Yr(p.y), 6, 0, 2 * Math.PI); g.fill(); g.fillStyle = "#e2e8f0"; g.textAlign = "center"; g.fillText(String(p.y), Xr(p.x), Yr(p.y) - 10); });
    return;
  }
  var names = ["NOT", "AND", "OR"], best = { NOT: 1, AND: 2, OR: 3 }, Xn = function(v) { return L + (names.indexOf(v) + 0.5) * (w - L - R) / 3; }, Yn = function(v) { return T + (5 - v) / 5 * (h - T - B); };
  axes(names, function(v) { return v; }, "the gate you made", [0, 1, 2, 3, 4, 5], "NAND gates", Xn, Yn);
  var bw = (w - L - R) / 3 * 0.4;
  pts.forEach(function(p) { g.fillStyle = COL.model; g.fillRect(Xn(p.x) - bw / 2, Yn(p.y), bw, Yn(0) - Yn(p.y)); g.fillStyle = "#fff"; g.textAlign = "center"; g.fillText(String(p.y), Xn(p.x), Yn(p.y) - 4); });
  names.forEach(function(n) { g.strokeStyle = COL.real; g.lineWidth = 2; g.beginPath(); g.arc(Xn(n), Yn(best[n]), 7, 0, 2 * Math.PI); g.stroke(); });
}
