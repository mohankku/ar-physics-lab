/* Experiment 7 in the app: electromagnetic induction, a guided lab for
 * grades 10–12. Pinch anywhere and move your hand sideways: the bar magnet
 * slides along the track and through a coil (core InductionRig: a dipole
 * on the axis of a finite coil). A data logger draws the induced EMF live,
 * and every pass of the magnet (far away → center, or center → far away)
 * is measured: peak EMF, speed at the peak, and the area under the pulse
 * (= the change in flux linkage, Faraday's law in integral form).
 *
 * Four parts, each a question with a graph, a fit and a conclusion box:
 *   A  speed: peak ∝ speed, but the area stays the same
 *   B  turns: area ∝ N
 *   C  Lenz: the sign of each pulse, and the coil's induced pole
 *   D  a mystery magnet's strength from the area, mean ± standard error
 * "Lab report" saves a printable page with the tables, graphs and answers. */
import * as AR from "../core/index.js";
import { Sounds } from "../lab/sounds.js";
import { BONES, label, inkOf } from "../lab/catchview.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { makeHandInput } from "./handinput.js";
import { makeInvestigation } from "./investigate.js";

var R = AR.render;
var TRACK_Y = 0.6;                 // the track, as a fraction of the stage height
var SCOPE = { top: 0.12, bottom: 0.36 };
var SPAN = 3;                      // seconds on the live trace
var MAG_LEN = 0.05, MAG_H = 0.016; // the bar magnet (m)
var MAX_PASSES = 80;
var TURNS = ["100", "200", "400", "800"];
var MAGNET_LOOK = { ceramic: "Ceramic bar", neodymium: "Neodymium", mystery: "Mystery magnet" };

export var PARTS = {
  A: {
    short: "A · Speed",
    title: "Part A: Does speed matter?",
    question: "How does the speed of the magnet change the induced EMF? Does it change the area under the pulse?",
    steps: ["Use 400 turns and the neodymium magnet.", "Start with the magnet past the left dashed line.",
      "Push it into the coil at least 6 times: slow, medium and fast."],
    prompt: "How does the peak EMF depend on the speed? Why does the area under the pulse stay the same? (Hint: area = N·ΔΦ.)",
    setup: { turns: "400", magnet: "neodymium" }
  },
  B: {
    short: "B · Turns",
    title: "Part B: How do the turns matter?",
    question: "How does the number of turns in the coil change the induced EMF?",
    steps: ["Push the magnet in at least twice with each coil: 100, 200, 400 and 800 turns (Settings, or the chip below).",
      "Use the steady pass if you want the same speed every time."],
    prompt: "Describe the graph of area against turns. What does its slope tell you about one turn?",
    setup: { magnet: "neodymium" }
  },
  C: {
    short: "C · Lenz",
    title: "Part C: Which way does the EMF go?",
    question: "What decides whether the pulse is positive or negative? What does the coil do to the magnet?",
    steps: ["Push the N end into the coil, then pull it back out.", "Flip the magnet and do the same with the S end.",
      "Watch the sign of each pulse and the pole the coil makes."],
    prompt: "Use Lenz's law to explain the signs. Which pole does the coil make at the end facing the magnet, coming in and going out? Why must it be that way? (Think about energy.)",
    setup: { turns: "400" }
  },
  D: {
    short: "D · Mystery",
    title: "Part D: How strong is the mystery magnet?",
    question: "Use Faraday's law to measure the strength (magnetic moment m) of a mystery magnet.",
    steps: ["The mystery magnet is in place.", "Push it into the coil at least 6 times, from past the dashed line to the center.",
      "Each pass gives m = area ÷ (N·G); the app finds the mean and its uncertainty."],
    prompt: "State m with its uncertainty. Which sources of error are random and which are systematic? How could you make the uncertainty smaller?",
    setup: { magnet: "mystery", turns: "400" }
  }
};

function mv(v) { return Math.abs(v) >= 1 ? v.toFixed(2) + " V" : (v * 1000).toFixed(Math.abs(v) < 0.01 ? 1 : 0) + " mV"; }
function niceScale(v) {
  var steps = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];
  for (var i = 0; i < steps.length; i++) if (v <= steps[i]) return steps[i];
  return steps[steps.length - 1];
}
function fmt(v, d) { return isFinite(v) ? v.toFixed(d) : "—"; }
/* "2.19 ± 0.032": the uncertainty to 2 significant figures, the value to the same decimal place. */
export function pm(mean, se) {
  if (!isFinite(mean)) return "—";
  if (!(se > 0)) return mean.toPrecision(3);
  var dec = Math.max(0, 1 - Math.floor(Math.log10(se)));
  return mean.toFixed(dec) + " ± " + se.toFixed(dec);
}
function kindOf(p) { return p.facing + " " + p.dir; }
/* The coil's pole at the face nearest the magnet: the coil is a magnet with
 * its N end to the right when the EMF is positive. */
function nearPole(p) { return (p.side > 0) === (p.peak > 0) ? "N" : "S"; }
/* Lenz: coming in, the near face matches the magnet's pole (pushes back);
 * going out, it's the opposite (pulls back). */
function opposes(p) { return p.dir === "in" ? nearPole(p) === p.facing : nearPole(p) !== p.facing; }

export var Induction = {
  rig: null, input: null, panels: null,
  gate: new AR.GestureGate(),
  live: false, raf: 0, lastNow: 0,
  hand: null, grab: null,          // grab: {offset} while pinched
  passes: [], notes: {}, mystery: 0, revealed: false, settings: null,

  loadSettings: function() {
    var s = store.get("induct", {});
    this.settings = {
      part: PARTS[s.part] ? s.part : "A",
      turns: TURNS.indexOf(s.turns) >= 0 ? s.turns : "400",
      magnet: MAGNET_LOOK[s.magnet] ? s.magnet : "neodymium",
      steady: s.steady > 0.05 && s.steady <= 1.5 ? s.steady : 0.3,
      noise: s.noise !== false,
      mirror: s.mirror !== false,
      sound: s.sound !== false,
      back: s.back === true
    };
    this.notes = store.get("induct-notes", {});
    this.mystery = store.get("induct-mystery", 0) || this.newMystery();
  },
  saveSettings: function() { store.set("induct", this.settings); },
  newMystery: function() {
    var m = Math.round((0.8 + Math.random() * 3.2) * 20) / 20;     // 0.80–4.00 A·m²
    store.set("induct-mystery", m);
    this.revealed = false;
    return m;
  },
  moment: function() {
    var k = this.settings.magnet;
    return k === "mystery" ? this.mystery : AR.MAGNETS[k].m;
  },
  applyRig: function() {
    var r = this.rig, s = this.settings;
    r.N = parseInt(s.turns, 10);
    r.m = this.moment();
    r.noise = s.noise;
  },
  status: function(msg, cls) {
    var el = $("m-status");
    el.textContent = msg;
    el.className = "status" + (cls ? " " + cls : "");
  },
  toast: function(msg, kind) {
    var el = $("m-toast");
    el.textContent = msg;
    el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 2400);
  },

  /* ---------- starting and stopping ---------- */
  startCamera: function() {
    var self = this;
    Sounds.unlock();
    $("m-cam").disabled = true;
    $("m-start-note").textContent = "Loading the hand tracker… (about 18 MB the first time, then it's saved)";
    self.status("Starting the camera…", "");
    self.input.startCamera().then(function() {
      self.run();
      self.status("Pinch 🤏 thumb and finger anywhere, then move your hand sideways: the magnet moves with it.", "ok");
    }, function(err) {
      if (err && err.aborted) return;
      self.status(err.message, "err");
      $("m-start-note").textContent = err.message;
    }).then(function() { $("m-cam").disabled = false; });
  },
  startTouch: function() {
    Sounds.unlock();
    this.input.startTouch();
    this.run();
    this.status("Press anywhere and drag sideways: the magnet moves with your finger.", "ok");
  },
  run: function() {
    var self = this;
    self.stop();
    $("m-start").hidden = true;
    self.live = true;
    self.lastNow = 0;
    keepAwake(true);
    self.raf = requestAnimationFrame(function(n) { self.loop(n); });
  },
  stop: function() {
    this.live = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    keepAwake(false);
  },
  leave: function() {
    this.stop();
    this.input.close();
    $("m-start").hidden = false;
    $("m-start-note").textContent = "The first time, the hand tracker downloads (about 18 MB). Video never leaves this device.";
    this.status("Pick camera or finger to start.", "");
    this.panels.closeSheets();
    this.drawIdle();
  },
  magnetBack: function() {
    this.rig.reset(-0.17);
    this.grab = null;
    this.gate.reset();
  },

  /* ---------- the loop ---------- */
  view: function() {
    var cv = $("m-canvas"), W = cv.clientWidth || 640, H = cv.clientHeight || 480;
    var ppm = Math.min(W / 0.44, H / 0.32);
    return { W: W, H: H, cx: W / 2, ty: TRACK_Y * H, ppm: ppm };
  },
  loop: function(now) {
    var self = this;
    if (!self.live) return;
    self.raf = requestAnimationFrame(function(n) { self.loop(n); });
    var dt = self.lastNow ? Math.min(0.1, (now - self.lastNow) / 1000) : 0;
    self.lastNow = now;
    var r = self.input.read(now);
    self.hand = r.hand;
    if (r.fresh) {
      var ev = self.hand ? self.gate.push(self.hand.open) : null;
      if (!self.hand && self.gate.closed) { self.gate.reset(); ev = "release"; }
      var v = self.view();
      var tr = self.inv && self.inv.target();
      if (ev === "grab" && tr && !self.rig.auto) {
        // A made experiment: the pinch starts a steady pass at the trial's speed.
        self.rig.steadyPass(tr.values.speed);
        Sounds.grab();
        self.status("Sliding through at " + tr.values.speed + " m/s…", "");
      } else if (ev === "grab" && !self.rig.auto) {
        self.grab = { offset: self.rig.z - (self.hand.x * v.W - v.cx) / v.ppm };
        Sounds.grab();
      } else if (ev === "release" && self.grab) {
        self.grab = null;
        Sounds.release();
      }
    }
    var target = null;
    if (self.grab && self.hand) {
      var vw = self.view();
      target = (self.hand.x * vw.W - vw.cx) / vw.ppm + self.grab.offset;
    }
    if (dt > 0) self.step(dt, target);
    self.draw();
    self.readouts();
  },
  /* Advance the rig and record finished passes. */
  step: function(dt, target) {
    var done = this.rig.advance(dt, target);
    for (var i = 0; i < done.length; i++) this.addPass(done[i]);
  },

  /* ---------- passes ---------- */
  addPass: function(p) {
    var s = this.settings;
    var rec = { n: this.passes.length + 1, part: s.part, dir: p.dir, side: p.side, facing: p.facing, pole: p.pole, N: p.N,
      magnet: s.magnet, m: p.m, area: p.area, peak: p.peak, vPeak: p.vPeak, duration: p.duration,
      samples: p.samples.filter(function(q, i) { return i % 2 === 0; }) };
    rec.nearPole = nearPole(rec);
    rec.opposes = opposes(rec);
    rec.mEst = AR.momentFromArea(rec.area, rec.N, this.rig, this.rig.far);
    this.passes.push(rec);
    if (this.passes.length > MAX_PASSES * 4) this.passes.shift();
    if (s.sound) Sounds.catchAir();
    var what = (p.dir === "in" ? "In" : "Out") + " with the " + p.facing + " end facing the coil";
    this.toast(what + ": peak " + mv(p.peak), p.peak > 0 ? "info" : "");
    this.status(this.passMessage(rec), "ok");
    this.renderResults();
    if (this.inv && p.dir === "in") this.inv.run({ hand: null, outputs: { peak: 1000 * Math.abs(p.peak), area: 1000 * Math.abs(p.area) } });
  },
  passMessage: function(p) {
    var part = this.settings.part;
    var base = "Peak " + mv(p.peak) + " at " + fmt(p.vPeak, 2) + " m/s; area under the pulse " + fmt(p.area * 1000, 2) + " mV·s.";
    if (part === "C") return base + " The coil made an " + p.nearPole + " pole facing the magnet: it " + (p.dir === "in" ? "pushes it back." : "pulls it back.");
    if (part === "D" && p.dir === "in") return base + " That gives m ≈ " + fmt(p.mEst, 2) + " A·m².";
    if (p.dir === "out") return base + " Pulling out flips the sign.";
    return base;
  },
  partPasses: function(part) {
    return this.passes.filter(function(p) { return p.part === part; });
  },
  /* What each part measures, for its graph, headline and the report. */
  analysis: function(part) {
    var ps = this.partPasses(part), ins = ps.filter(function(p) { return p.dir === "in"; });
    if (part === "A") {
      var fit = AR.fitOrigin(ins.map(function(p) { return [p.vPeak, Math.abs(p.peak)]; }));
      var area = AR.meanSE(ins.map(function(p) { return Math.abs(p.area); }));
      return { passes: ps, ins: ins, fit: fit, area: area, enough: ins.length >= 6 };
    }
    if (part === "B") {
      var fitB = AR.fitOrigin(ins.map(function(p) { return [p.N, Math.abs(p.area)]; }));
      var byN = {};
      ins.forEach(function(p) { (byN[p.N] = byN[p.N] || []).push(Math.abs(p.area)); });
      var coils = Object.keys(byN).length;
      return { passes: ps, ins: ins, fit: fitB, byN: byN, enough: coils >= 3 && ins.length >= 6 };
    }
    if (part === "C") {
      var kinds = {};
      ps.forEach(function(p) { kinds[kindOf(p)] = p; });
      return { passes: ps, kinds: kinds, enough: Object.keys(kinds).length === 4 };
    }
    var myst = ins.filter(function(p) { return p.magnet === "mystery"; });
    var st = AR.meanSE(myst.map(function(p) { return p.mEst; }));
    return { passes: ps, ins: myst, m: st, enough: myst.length >= 6 };
  },

  /* ---------- results ---------- */
  renderResults: function() {
    var s = this.settings, part = PARTS[s.part], an = this.analysis(s.part);
    $("m-count").textContent = String(an.passes.length);
    $("m-part-title").textContent = part.title;
    $("m-question").textContent = part.question;
    var ol = $("m-steps");
    ol.textContent = "";
    part.steps.forEach(function(t) { var li = document.createElement("li"); li.textContent = t; ol.appendChild(li); });
    $("m-prompt").textContent = part.prompt;
    var note = $("m-note");
    if (document.activeElement !== note) note.value = this.notes[s.part] || "";
    // Headline.
    var label_ = "", head = "—", sum = "";
    if (s.part === "A") {
      label_ = "Peak EMF per m/s";
      if (an.fit && an.ins.length >= 2) {
        head = pm(an.fit.k, an.fit.se) + " V per m/s";
        sum = "Peak = k × speed, r² = " + fmt(an.fit.r2, 3) + ". Area under the pulse: " + pm(an.area.mean * 1000, an.area.se * 1000) + " mV·s, the same at every speed.";
      } else sum = "Push the magnet in at different speeds: at least 6 passes.";
    } else if (s.part === "B") {
      label_ = "Area per turn (ΔΦ for one turn)";
      if (an.fit && an.ins.length >= 2) {
        head = pm(an.fit.k * 1e6, an.fit.se * 1e6) + " µWb";
        sum = "Area = ΔΦ × N, r² = " + fmt(an.fit.r2, 4) + ". Coils tried: " + Object.keys(an.byN).sort(function(a, b) { return a - b; }).join(", ") + " turns.";
      } else sum = "Push the magnet in with different coils: 100, 200, 400 and 800 turns.";
    } else if (s.part === "C") {
      label_ = "Kinds of pass found";
      head = Object.keys(an.kinds).length + " of 4";
      sum = "N in, N out, S in, S out. Flip the magnet to get the S end facing the coil.";
    } else {
      label_ = "Mystery magnet's strength";
      if (an.m && an.m.n >= 2) {
        head = pm(an.m.mean, an.m.se) + " A·m²";
        sum = an.m.n + " passes; ± is the standard error of the mean (for 95% confidence, double it: ± " + pm(an.m.mean, 2 * an.m.se).split(" ± ")[1] + ")." +
          (this.revealed ? " The true value is " + fmt(this.mystery, 2) + " A·m²." : "");
      } else sum = "Push the mystery magnet into the coil at least 6 times.";
    }
    $("m-head-label").textContent = label_;
    $("m-head").textContent = head;
    $("m-summary").textContent = sum;
    $("m-reveal").hidden = s.part !== "D";
    $("m-reveal").textContent = this.revealed ? "New mystery magnet" : "Reveal the true value";
    $("m-ready").hidden = !an.enough;
    // Lenz grid.
    var grid = $("m-lenz");
    grid.hidden = s.part !== "C";
    if (s.part === "C") {
      grid.textContent = "";
      ["N in", "N out", "S in", "S out"].forEach(function(k) {
        var p = an.kinds[k], div = document.createElement("div");
        div.className = "lenz-cell" + (p ? " found" : "");
        var b = document.createElement("b"); b.textContent = k.replace("in", "→ in").replace("out", "← out");
        var sp = document.createElement("span");
        sp.textContent = p ? (p.peak > 0 ? "+" : "−") + " pulse · coil makes " + p.nearPole + (p.opposes ? " ✓ opposes" : "") : "not yet";
        div.appendChild(b); div.appendChild(sp); grid.appendChild(div);
      });
    }
    // Table.
    var head_ = $("m-thead"), rows = $("m-rows");
    var cols = s.part === "A" ? ["#", "pass", "speed (m/s)", "peak (mV)", "area (mV·s)"]
      : s.part === "B" ? ["#", "turns", "speed (m/s)", "peak (mV)", "area (mV·s)"]
      : s.part === "C" ? ["#", "pass", "peak (mV)", "coil pole", "Lenz"]
      : ["#", "pass", "area (mV·s)", "m (A·m²)", ""];
    head_.textContent = "";
    var tr0 = document.createElement("tr");
    cols.forEach(function(c) { var th = document.createElement("th"); th.textContent = c; tr0.appendChild(th); });
    head_.appendChild(tr0);
    rows.textContent = "";
    var list = an.passes.slice(-30);
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i], tr = document.createElement("tr"), cells;
      if (s.part === "A") cells = [p.n, kindOf(p), fmt(p.vPeak, 2), fmt(p.peak * 1000, 0), fmt(p.area * 1000, 2)];
      else if (s.part === "B") cells = [p.n, p.N, fmt(p.vPeak, 2), fmt(p.peak * 1000, 0), fmt(p.area * 1000, 2)];
      else if (s.part === "C") cells = [p.n, kindOf(p), fmt(p.peak * 1000, 0), p.nearPole, p.opposes ? "✓" : "✗"];
      else cells = [p.n, kindOf(p) + (p.magnet === "mystery" ? "" : " (" + MAGNET_LOOK[p.magnet] + ")"), fmt(p.area * 1000, 2), p.dir === "in" ? fmt(p.mEst, 2) : "—", ""];
      if ((s.part === "A" || s.part === "B" || s.part === "D") && p.dir !== "in") tr.className = "dim";
      cells.forEach(function(text) { var td = document.createElement("td"); td.textContent = String(text); tr.appendChild(td); });
      rows.appendChild(tr);
    }
    $("m-plot-wrap").hidden = an.passes.length === 0;
    $("m-plot-note").textContent = s.part === "A" ? "Left: peak EMF against speed, with the best line through the origin. Right: the area under each pulse against speed."
      : s.part === "B" ? "The area under each pulse against the number of turns, with the best line through the origin."
      : s.part === "C" ? "The last pulse of each kind, EMF against time." : "m from each pass, with the mean and ± one standard error." +
        (this.revealed ? " The dashed line is the true value." : "");
    if (an.passes.length && this.panels && this.panels.resultsVisible()) this.plot();
  },
  plot: function() {
    var cv = $("m-plot");
    var dims = R.fitCanvas(cv), ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, dims.w, dims.h);
    this.plotPart(ctx, dims, this.settings.part, inkOf(cv));
  },
  /* One part's graph into any canvas (the Results panel or the report). */
  plotPart: function(ctx, dims, part, ink) {
    var an = this.analysis(part), d = dims.dpr;
    var dot = function(A, x, y, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(A.X(x), A.Y(y), 4 * d, 0, 2 * Math.PI); ctx.fill(); };
    var line = function(A, x0, y0, x1, y1, color, dash) {
      ctx.strokeStyle = color; ctx.lineWidth = 2 * d; ctx.setLineDash(dash ? [5 * d, 4 * d] : []);
      ctx.beginPath(); ctx.moveTo(A.X(x0), A.Y(y0)); ctx.lineTo(A.X(x1), A.Y(y1)); ctx.stroke(); ctx.setLineDash([]);
    };
    var note = function(text, x, y, color) { ctx.fillStyle = color; ctx.font = "600 " + (11 * d) + "px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.fillText(text, x, y); };
    if (part === "A") {
      var pts = an.ins, half = dims.w / 2;
      if (!pts.length) return;
      var vmax = Math.max.apply(null, pts.map(function(p) { return p.vPeak; })) * 1.15 || 1;
      var pmax = Math.max.apply(null, pts.map(function(p) { return Math.abs(p.peak) * 1000; })) * 1.15 || 1;
      var A = R.chartFrame(ctx, dims, { x: 0, y: 0, w: half - 6 * d, h: dims.h }, [0, vmax], [0, pmax], ["speed (m/s)", "peak (mV)"], ink);
      if (an.fit) { line(A, 0, 0, vmax, an.fit.k * vmax * 1000, "#1a56db"); note("peak = " + fmt(an.fit.k, 3) + "·v", A.X(vmax * 0.05), A.Y(pmax * 0.88), "#3b6fe0"); }
      pts.forEach(function(p) { dot(A, p.vPeak, Math.abs(p.peak) * 1000, "#e5484d"); });
      var amax = Math.max.apply(null, pts.map(function(p) { return Math.abs(p.area) * 1000; })) * 1.6 || 1;
      var B = R.chartFrame(ctx, dims, { x: half, y: 0, w: dims.w - half, h: dims.h }, [0, vmax], [0, amax], ["speed (m/s)", "area (mV·s)"], ink);
      if (an.area) { line(B, 0, an.area.mean * 1000, vmax, an.area.mean * 1000, "#1a56db", true); note("same area", B.X(vmax * 0.05), B.Y(an.area.mean * 1000) - 6 * d, "#3b6fe0"); }
      pts.forEach(function(p) { dot(B, p.vPeak, Math.abs(p.area) * 1000, "#e5484d"); });
    } else if (part === "B") {
      if (!an.ins.length) return;
      var amaxB = Math.max.apply(null, an.ins.map(function(p) { return Math.abs(p.area) * 1000; })) * 1.15 || 1;
      var C = R.chartFrame(ctx, dims, { x: 0, y: 0, w: dims.w, h: dims.h }, [0, 900], [0, amaxB], ["turns N", "area (mV·s)"], ink);
      if (an.fit) { line(C, 0, 0, 900, an.fit.k * 900 * 1000, "#1a56db"); note("area = ΔΦ·N", C.X(40), C.Y(amaxB * 0.88), "#3b6fe0"); }
      an.ins.forEach(function(p) { dot(C, p.N, Math.abs(p.area) * 1000, "#e5484d"); });
    } else if (part === "C") {
      var colors = { "N in": "#e5484d", "N out": "#f59e0b", "S in": "#1a56db", "S out": "#14b8a6" };
      var ks = Object.keys(an.kinds);
      if (!ks.length) return;
      var tmax = 0, emax = 0;
      ks.forEach(function(k) { an.kinds[k].samples.forEach(function(q) { tmax = Math.max(tmax, q.t); emax = Math.max(emax, Math.abs(q.emf) * 1000); }); });
      var D = R.chartFrame(ctx, dims, { x: 0, y: 0, w: dims.w, h: dims.h }, [0, tmax || 1], [-emax * 1.1 || -1, emax * 1.1 || 1], ["time in the pass (s)", "EMF (mV)"], ink);
      ks.forEach(function(k, j) {
        var sm = an.kinds[k].samples;
        ctx.strokeStyle = colors[k]; ctx.lineWidth = 2 * d; ctx.beginPath();
        sm.forEach(function(q, i) { var x = D.X(q.t), y = D.Y(q.emf * 1000); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
        ctx.stroke();
        note(k, dims.w - 60 * d, 14 * d + j * 14 * d, colors[k]);
      });
    } else {
      var ms = an.ins;
      if (!ms.length) return;
      var vals = ms.map(function(p) { return p.mEst; }).concat(this.revealed ? [this.mystery] : []);
      var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = Math.max(0.05, (hi - lo) * 0.4);
      var E = R.chartFrame(ctx, dims, { x: 0, y: 0, w: dims.w, h: dims.h }, [0, ms.length + 1], [Math.max(0, lo - pad), hi + pad], ["pass", "m (A·m²)"], ink);
      if (an.m) {
        ctx.fillStyle = "rgba(26,86,219,0.15)";
        if (an.m.n >= 2) ctx.fillRect(E.X(0), E.Y(an.m.mean + an.m.se), E.X(ms.length + 1) - E.X(0), E.Y(an.m.mean - an.m.se) - E.Y(an.m.mean + an.m.se));
        line(E, 0, an.m.mean, ms.length + 1, an.m.mean, "#1a56db");
        note("mean " + fmt(an.m.mean, 2), E.X(0.2), E.Y(an.m.mean) - 6 * d, "#3b6fe0");
      }
      if (this.revealed) line(E, 0, this.mystery, ms.length + 1, this.mystery, "#16a34a", true);
      ms.forEach(function(p, i) { dot(E, i + 1, p.mEst, "#e5484d"); });
    }
  },

  /* ---------- export ---------- */
  csv: function() {
    var head = "pass,part,direction,side,facing_pole,turns,magnet,speed_at_peak_m_s,peak_emf_V,area_V_s,duration_s,coil_pole_near_magnet,opposes_motion,m_from_area_A_m2";
    return [head].concat(this.passes.map(function(p) {
      return [p.n, p.part, p.dir, p.side < 0 ? "left" : "right", p.facing, p.N, p.magnet, p.vPeak.toFixed(4), p.peak.toFixed(5), p.area.toExponential(5),
        p.duration.toFixed(3), p.nearPole, p.opposes ? "yes" : "no", p.dir === "in" ? p.mEst.toFixed(4) : ""].join(",");
    })).join("\n") + "\n";
  },
  /* A printable page: setup, then each part with its question, data, graph, fit and answer. */
  report: function() {
    var self = this, esc = function(t) { return String(t).replace(/[&<>"]/g, function(c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
    var name = $("m-name").value.trim();
    var G = AR.geometryFactor(this.rig, this.rig.far);
    var out = ["<!doctype html><html><head><meta charset='utf-8'><title>Electromagnetic induction lab report</title>",
      "<style>body{font:15px/1.5 system-ui,sans-serif;max-width:800px;margin:24px auto;padding:0 16px;color:#111}h1{font-size:26px}h2{font-size:19px;margin-top:28px;border-bottom:1px solid #ccc}",
      "table{border-collapse:collapse;font-size:13px;margin:8px 0}td,th{border:1px solid #ccc;padding:3px 8px;text-align:right}th{background:#f3f4f6}img{max-width:100%;border:1px solid #ddd}.ans{white-space:pre-wrap;background:#f8fafc;border:1px solid #ddd;padding:8px;min-height:3em}</style></head><body>",
      "<h1>Electromagnetic induction</h1>",
      "<p><b>Name:</b> " + esc(name || "________________") + " &nbsp; <b>Date:</b> " + new Date().toLocaleDateString() + "</p>",
      "<p><b>Apparatus (simulated):</b> a coil " + this.rig.length * 100 + " cm long, radius " + this.rig.radius * 100 + " cm, 100–800 turns; a bar magnet moved by hand along the coil's axis; a voltage data logger sampling at 1 kHz" +
        (this.settings.noise ? " with realistic noise and offset drift" : "") + ". A pass starts or ends " + this.rig.far * 100 + " cm from the coil's center.</p>",
      "<p><b>Laws:</b> Faraday (1831): ε = −N·dΦ/dt, so the area under a pulse is −N·ΔΦ. Lenz (1834): the induced current opposes the change that makes it.</p>"];
    ["A", "B", "C", "D"].forEach(function(k) {
      var P = PARTS[k], an = self.analysis(k);
      out.push("<h2>" + esc(P.title) + "</h2><p><i>" + esc(P.question) + "</i></p>");
      if (!an.passes.length) { out.push("<p>Not done yet.</p>"); return; }
      var cv = document.createElement("canvas");
      cv.width = 1280; cv.height = 520;
      var ctx = cv.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
      self.plotPart(ctx, { w: 1280, h: 520, dpr: 2 }, k, "17,17,17");
      out.push("<img alt='" + esc(P.title) + " graph' src='" + cv.toDataURL("image/png") + "'>");
      if (k === "A" && an.fit) out.push("<p><b>Fit:</b> peak EMF = (" + pm(an.fit.k, an.fit.se) + ") V per m/s × speed, r² = " + fmt(an.fit.r2, 4) +
        ". <b>Area:</b> " + pm(an.area.mean * 1000, an.area.se * 1000) + " mV·s (mean ± standard error, " + an.area.n + " passes).</p>");
      if (k === "B" && an.fit) out.push("<p><b>Fit:</b> area = (" + pm(an.fit.k * 1e6, an.fit.se * 1e6) + ") µWb × N, r² = " + fmt(an.fit.r2, 5) + ".</p>");
      if (k === "D" && an.m) out.push("<p><b>Result:</b> m = " + pm(an.m.mean, an.m.se) + " A·m² (mean ± standard error, " + an.m.n +
        " passes), using m = area ÷ (N·G) with G = " + G.toExponential(4) + " Wb per A·m² per turn." + (self.revealed ? " True value: " + fmt(self.mystery, 2) + " A·m²." : "") + "</p>");
      var rows = an.passes.slice(-30).map(function(p) {
        var c = k === "C" ? [p.n, kindOf(p), fmt(p.peak * 1000, 1), p.nearPole, p.opposes ? "yes" : "no"]
          : [p.n, kindOf(p), p.N, fmt(p.vPeak, 3), fmt(p.peak * 1000, 1), fmt(p.area * 1000, 3)].concat(k === "D" ? [p.dir === "in" ? fmt(p.mEst, 3) : ""] : []);
        return "<tr>" + c.map(function(x) { return "<td>" + esc(x) + "</td>"; }).join("") + "</tr>";
      }).join("");
      var hd = k === "C" ? ["#", "pass", "peak (mV)", "coil pole facing magnet", "opposes motion"]
        : ["#", "pass", "turns", "speed (m/s)", "peak (mV)", "area (mV·s)"].concat(k === "D" ? ["m (A·m²)"] : []);
      out.push("<table><tr>" + hd.map(function(x) { return "<th>" + esc(x) + "</th>"; }).join("") + "</tr>" + rows + "</table>");
      out.push("<p><b>" + esc(P.prompt) + "</b></p><div class='ans'>" + esc(self.notes[k] || "") + "</div>");
    });
    out.push("</body></html>");
    return out.join("\n");
  },
  download: function(name, text, type) {
    if (!text) { this.toast("No passes yet", "info"); return; }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type || "text/csv" }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function() { URL.revokeObjectURL(a.href); }, 1000);
  },

  /* ---------- drawing ---------- */
  draw: function() {
    var cv = $("m-canvas");
    var dims = R.fitCanvas(cv), ctx = cv.getContext("2d"), d = dims.dpr, W = dims.w, H = dims.h;
    var v = this.view(), k = W / v.W, ppm = v.ppm * k, cx = v.cx * k, ty = v.ty * k;
    var rig = this.rig, L = rig.length * ppm, a = rig.radius * ppm;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(6,12,24,0.55)"; ctx.fillRect(0, 0, W, H);
    this.drawScope(ctx, W, H, d);
    // Track and the far lines.
    ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2 * d;
    ctx.beginPath(); ctx.moveTo(cx - rig.limit * ppm - 30 * d, ty + a + 6 * d); ctx.lineTo(cx + rig.limit * ppm + 30 * d, ty + a + 6 * d); ctx.stroke();
    ctx.setLineDash([5 * d, 5 * d]); ctx.strokeStyle = "rgba(250,204,21,0.6)";
    [-1, 1].forEach(function(sgn) {
      var x = cx + sgn * rig.far * ppm;
      ctx.beginPath(); ctx.moveTo(x, ty - a - 26 * d); ctx.lineTo(x, ty + a + 14 * d); ctx.stroke();
    });
    ctx.setLineDash([]);
    label(ctx, d, "start here", cx - rig.far * ppm, ty + a + 30 * d, "center", 11);
    label(ctx, d, "or here", cx + rig.far * ppm, ty + a + 30 * d, "center", 11);
    // Coil: back halves, magnet, front halves.
    var turnsDrawn = Math.round(8 + rig.N / 50), x0 = cx - L / 2, gap = L / (turnsDrawn - 1);
    ctx.lineWidth = Math.max(1.5 * d, gap * 0.55);
    ctx.strokeStyle = "#8a4b1c";
    for (var i = 0; i < turnsDrawn; i++) { ctx.beginPath(); ctx.ellipse(x0 + i * gap, ty, a * 0.28, a, 0, Math.PI / 2, 1.5 * Math.PI); ctx.stroke(); }
    this.drawMagnet(ctx, cx + rig.z * ppm, ty, ppm, d);
    ctx.strokeStyle = "#d9822b";
    ctx.lineWidth = Math.max(1.5 * d, gap * 0.55);
    for (var j = 0; j < turnsDrawn; j++) { ctx.beginPath(); ctx.ellipse(x0 + j * gap, ty, a * 0.28, a, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke(); }
    // Wires to the meter.
    var my = Math.min(H - 46 * d, ty + a + 78 * d);
    ctx.strokeStyle = "rgba(230,230,230,0.8)"; ctx.lineWidth = 2 * d;
    ctx.beginPath(); ctx.moveTo(x0, ty + a); ctx.lineTo(x0, my); ctx.lineTo(cx - 34 * d, my);
    ctx.moveTo(x0 + L, ty + a); ctx.lineTo(x0 + L, my); ctx.lineTo(cx + 34 * d, my); ctx.stroke();
    this.drawMeter(ctx, cx, my, d);
    label(ctx, d, rig.N + " turns", cx, ty - a - 10 * d, "center", 12);
    // Lenz: the coil's induced poles while the EMF is big enough to see.
    var scale = this.scopeScale();
    if (Math.abs(rig.emf) > 0.08 * scale && Math.abs(rig.v) > 0.01) {
      var rightN = rig.emf > 0;
      ctx.font = "800 " + (16 * d) + "px system-ui, sans-serif"; ctx.textAlign = "center";
      [[x0 - 12 * d, rightN ? "S" : "N"], [x0 + L + 12 * d, rightN ? "N" : "S"]].forEach(function(q) {
        ctx.fillStyle = q[1] === "N" ? "#ff6b6b" : "#6aa8ff";
        ctx.fillText(q[1], q[0], ty - a - 4 * d);
      });
      // Current arrows on the front of the windings.
      ctx.fillStyle = "#fde047";
      var up = rig.emf < 0;                 // a + EMF drives current down the front of each turn: right-hand rule, field to the right
      for (var m = 1; m < turnsDrawn - 1; m += 3) {
        var ax = x0 + m * gap + a * 0.28, ay = ty;
        ctx.beginPath();
        if (up) { ctx.moveTo(ax, ay - 7 * d); ctx.lineTo(ax - 4 * d, ay + 2 * d); ctx.lineTo(ax + 4 * d, ay + 2 * d); }
        else { ctx.moveTo(ax, ay + 7 * d); ctx.lineTo(ax - 4 * d, ay - 2 * d); ctx.lineTo(ax + 4 * d, ay - 2 * d); }
        ctx.fill();
      }
    }
    // Hint while nothing is held.
    if (!this.grab && !rig.auto && Math.abs(rig.v) < 0.01 && this.live) {
      label(ctx, d, this.input.source === "touch" ? "👆 press and drag sideways" : "🤏 pinch anywhere and move sideways", cx + rig.z * ppm, ty - a - 36 * d, "center", 13);
    }
    // The hand.
    var hand = this.hand;
    if (hand) {
      ctx.strokeStyle = this.gate.closed ? "rgba(245,165,36,0.95)" : "rgba(78,205,100,0.95)";
      ctx.lineWidth = 2 * d;
      if (hand.lm) {
        BONES.forEach(function(bn) {
          ctx.beginPath(); ctx.moveTo(hand.lm[bn[0]].x * W, hand.lm[bn[0]].y * H); ctx.lineTo(hand.lm[bn[1]].x * W, hand.lm[bn[1]].y * H); ctx.stroke();
        });
        ctx.lineWidth = 3 * d;
        ctx.beginPath(); ctx.moveTo(hand.lm[4].x * W, hand.lm[4].y * H); ctx.lineTo(hand.lm[8].x * W, hand.lm[8].y * H); ctx.stroke();
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath(); ctx.arc(hand.x * W, hand.y * H, (this.gate.closed ? 7 : 5) * d, 0, 2 * Math.PI); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(hand.x * W, hand.y * H, 22 * d, 0, 2 * Math.PI);
        ctx.setLineDash([4 * d, 4 * d]); ctx.stroke(); ctx.setLineDash([]);
        label(ctx, d, this.gate.closed ? "🤏" : "✋", hand.x * W, hand.y * H + 5 * d, "center", 18);
      }
    }
    this.drawTarget(ctx, d, W, cx, ty);
  },
  /* A made experiment's trial: what the lab will do. */
  drawTarget: function(ctx, d, W, cx, ty) {
    var t = this.inv && this.inv.target();
    if (!t || this.rig.auto) return;
    ctx.font = "700 " + (15 * d) + "px system-ui, sans-serif";
    ctx.fillStyle = "#6fe3a5"; ctx.textAlign = "center";
    ctx.fillText("🤏 pinch: the magnet slides through at " + t.values.speed + " m/s", cx, ty + 70 * d);
    ctx.textAlign = "left";
  },
  drawMagnet: function(ctx, x, y, ppm, d) {
    var w = MAG_LEN * ppm, h = MAG_H * ppm, right = this.rig.pole > 0;
    var left = x - w / 2;
    ctx.fillStyle = right ? "#3b82f6" : "#ef4444"; ctx.fillRect(left, y - h / 2, w / 2, h);
    ctx.fillStyle = right ? "#ef4444" : "#3b82f6"; ctx.fillRect(x, y - h / 2, w / 2, h);
    ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = d; ctx.strokeRect(left, y - h / 2, w, h);
    ctx.fillStyle = "#fff"; ctx.font = "800 " + Math.max(9 * d, h * 0.7) + "px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(right ? "S" : "N", left + w / 4, y + h * 0.27);
    ctx.fillText(right ? "N" : "S", x + w / 4, y + h * 0.27);
    if (this.settings.magnet === "mystery") label(ctx, d, "?", x, y - h / 2 - 6 * d, "center", 13);
  },
  drawMeter: function(ctx, x, y, d) {
    var r = 34 * d, scale = this.scopeScale(), e = this.rig.emf;
    ctx.fillStyle = "rgba(245,245,240,0.95)";
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI, 2 * Math.PI); ctx.lineTo(x + r, y + 8 * d); ctx.lineTo(x - r, y + 8 * d); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#333"; ctx.lineWidth = d;
    for (var i = -4; i <= 4; i++) {
      var th = -Math.PI / 2 + i * Math.PI / 10;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(th) * r * 0.78, y + Math.sin(th) * r * 0.78); ctx.lineTo(x + Math.cos(th) * r * 0.92, y + Math.sin(th) * r * 0.92); ctx.stroke();
    }
    var frac = Math.max(-1, Math.min(1, e / scale)), ang = -Math.PI / 2 + frac * 0.4 * Math.PI;
    ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 2 * d;
    ctx.beginPath(); ctx.moveTo(x, y + 2 * d); ctx.lineTo(x + Math.cos(ang) * r * 0.85, y + Math.sin(ang) * r * 0.85); ctx.stroke();
    ctx.fillStyle = "#333"; ctx.font = "700 " + (9 * d) + "px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("−   V   +", x, y + 6 * d);
  },
  /* The live data logger trace across the top. */
  scopeScale: function() {
    var rig = this.rig, peak = 0;
    for (var i = 0; i < rig.trace.length; i++) peak = Math.max(peak, Math.abs(rig.trace[i].emf));
    // At least what a 0.3 m/s pass would give with this coil and magnet.
    var nominal = Math.abs(AR.fluxGradient(-(rig.length / 2), rig.coil())) * 0.3;
    return niceScale(Math.max(peak * 1.1, nominal * 0.5));
  },
  drawScope: function(ctx, W, H, d) {
    var rig = this.rig, top = SCOPE.top * H + 20 * d, bot = SCOPE.bottom * H, mid = (top + bot) / 2;
    var left = 16 * d, right = W - 16 * d, scale = this.scopeScale();
    ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(left, top, right - left, bot - top);
    ctx.strokeStyle = "rgba(120,255,170,0.12)"; ctx.lineWidth = d;
    for (var g = 1; g < 6; g++) { var gx = left + g * (right - left) / 6; ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, bot); ctx.stroke(); }
    [-0.5, 0.5].forEach(function(f) { var gy = mid - f * (bot - top); ctx.beginPath(); ctx.moveTo(left, gy); ctx.lineTo(right, gy); ctx.stroke(); });
    ctx.strokeStyle = "rgba(120,255,170,0.35)";
    ctx.beginPath(); ctx.moveTo(left, mid); ctx.lineTo(right, mid); ctx.stroke();
    var tr = rig.trace, tEnd = rig.t;
    if (tr.length > 1) {
      ctx.strokeStyle = "#7dffb0"; ctx.lineWidth = 2 * d; ctx.beginPath();
      var first = true;
      for (var i = 0; i < tr.length; i++) {
        var q = tr[i], x = right - (tEnd - q.t) / SPAN * (right - left);
        if (x < left) continue;
        var y = mid - Math.max(-1, Math.min(1, q.emf / scale)) * (bot - top) / 2;
        if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(200,255,220,0.9)"; ctx.font = "600 " + (11 * d) + "px system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillText("EMF  ±" + mv(scale), left + 6 * d, top + 14 * d);
    ctx.textAlign = "right";
    ctx.fillText(mv(rig.emf), right - 6 * d, top + 14 * d);
    ctx.textAlign = "left";
    ctx.fillText("last " + SPAN + " s", left + 6 * d, bot - 6 * d);
  },
  drawIdle: function() { this.draw(); },
  readouts: function() {
    var rig = this.rig;
    $("m-hand").textContent = rig.auto ? "auto" : !this.hand ? "—" : this.gate.closed ? "🤏" : "✋";
    $("m-emf").textContent = mv(rig.emf);
    $("m-speed").textContent = fmt(Math.abs(rig.v), 2) + " m/s";
    $("m-turns-chip").textContent = rig.N;
  },

  /* ---------- actions (buttons and chat) ---------- */
  steadyPass: function(speed) {
    if (!this.live) this.startTouch();
    this.grab = null;
    this.rig.steadyPass(speed || this.settings.steady);
    this.status("A steady pass at " + fmt(speed || this.settings.steady, 2) + " m/s…", "");
  },
  flip: function() {
    this.rig.flip();
    this.toast((this.rig.pole > 0 ? "N" : "S") + " end now points right", "info");
    if (!this.live) this.drawIdle();
  },
  setPart: function(k) {
    var self = this, s = self.settings, P = PARTS[k];
    if (!P) return;
    s.part = k;
    Object.keys(P.setup).forEach(function(key) { s[key] = P.setup[key]; });
    self.saveSettings();
    self.markSegs();
    self.applyRig();
    self.renderResults();
    self.status(P.title + ": " + P.question, "");
    if (!self.live) self.drawIdle();
  },
  reveal: function() {
    if (this.revealed) {
      this.mystery = this.newMystery();
      this.passes = this.passes.filter(function(p) { return !(p.part === "D" && p.magnet === "mystery"); });
      if (this.settings.magnet === "mystery") this.applyRig();
      this.toast("A new mystery magnet", "info");
    } else {
      this.revealed = true;
      var an = this.analysis("D");
      this.toast("True value: " + fmt(this.mystery, 2) + " A·m²", "info");
      if (an.m && an.m.n >= 2) {
        var dev = Math.abs(an.m.mean - this.mystery) / an.m.se;
        this.status("Your " + pm(an.m.mean, an.m.se) + " vs the true " + fmt(this.mystery, 2) + ": " +
          (dev <= 2 ? "within two standard errors. Good measurement!" : "more than two standard errors off. Look for a systematic error: did every pass start past the line?"), dev <= 2 ? "ok" : "err");
      }
    }
    this.renderResults();
  },

  /* ---------- setup ---------- */
  markSegs: function() {
    var s = this.settings;
    [["m-part", "part"], ["m-turns", "turns"], ["m-magnet", "magnet"]].forEach(function(q) {
      $(q[0]).querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", b.getAttribute("data-v") === String(s[q[1]]) ? "true" : "false"); });
    });
  },
  initSettings: function() {
    var self = this, s = self.settings;
    var seg = function(id, key, after) {
      $(id).addEventListener("click", function(e) {
        var b = e.target.closest("button");
        if (!b) return;
        s[key] = b.getAttribute("data-v");
        self.saveSettings(); self.markSegs();
        if (after) after();
      });
    };
    seg("m-part", "part", function() { self.setPart(s.part); });
    seg("m-turns", "turns", function() { self.applyRig(); self.toast(s.turns + " turns", "info"); if (!self.live) self.drawIdle(); });
    seg("m-magnet", "magnet", function() { self.applyRig(); self.toast(MAGNET_LOOK[s.magnet], "info"); if (!self.live) self.drawIdle(); });
    self.markSegs();
    var steady = $("m-steady-speed");
    steady.value = s.steady;
    steady.addEventListener("change", function() {
      var v = parseFloat(steady.value);
      if (v > 0.05 && v <= 1.5) { s.steady = v; self.saveSettings(); } else steady.value = s.steady;
    });
    var toggle = function(id, key, after) {
      var el = $(id);
      el.checked = !!s[key];
      el.addEventListener("change", function() { s[key] = el.checked; self.saveSettings(); if (after) after(); });
    };
    toggle("m-noise", "noise", function() { self.applyRig(); });
    var applyMirror = function() { $("m-wrap").classList.toggle("mirrored", s.mirror); };
    toggle("m-mirror", "mirror", applyMirror);
    applyMirror();
    toggle("m-sound", "sound", function() { Sounds.enabled = s.sound; if (s.sound) { Sounds.unlock(); Sounds.grab(); } });
    toggle("m-backcam", "back", function() {
      s.mirror = !s.back; $("m-mirror").checked = s.mirror; applyMirror(); self.saveSettings();
      var wasLive = self.input.source === "camera";
      self.input.close();
      if (wasLive) self.startCamera();
    });
  },
  init: function() {
    var self = this;
    self.loadSettings();
    self.rig = new AR.InductionRig({ seed: /[?&]test\b/.test(location.search) ? 4242 : (Date.now() % 100000) + 1 });   // tests repeat
    self.applyRig();
    self.input = makeHandInput({ wrap: $("m-wrap"), video: $("m-video"), canvas: $("m-canvas") }, {
      grip: "pinch",
      mirror: function() { return self.settings.mirror; },
      back: function() { return self.settings.back; },
      status: function(msg, cls) { self.status(msg, cls); },
      quiet: function() { return !!self.rig.auto; },
      handBack: function() { self.status("I see your hand ✋. Pinch 🤏 anywhere and move sideways to move the magnet.", "ok"); }
    });
    self.panels = makePanels($("screen-induct"), "induct", function() { self.renderResults(); });
    self.initSettings();
    $("m-cam").addEventListener("click", function() { self.startCamera(); });
    $("m-touch").addEventListener("click", function() { self.startTouch(); });
    $("m-inv-x").addEventListener("click", function() { self.stopInvestigation(); });
    $("m-flip").addEventListener("click", function() { self.flip(); });
    $("m-pass").addEventListener("click", function() { self.steadyPass(); });
    $("m-reset").addEventListener("click", function() { self.magnetBack(); if (!self.live) self.drawIdle(); self.status("The magnet is back on the left, past the line.", ""); });
    $("m-reveal").addEventListener("click", function() { self.reveal(); });
    $("m-clear").addEventListener("click", function() {
      var part = self.settings.part;
      self.passes = self.passes.filter(function(p) { return p.part !== part; });
      self.renderResults();
    });
    $("m-csv").addEventListener("click", function() { self.download("induction-passes.csv", self.passes.length ? self.csv() : ""); });
    $("m-report").addEventListener("click", function() { self.download("induction-lab-report.html", self.report(), "text/html"); });
    var note = $("m-note");
    note.addEventListener("input", function() { self.notes[self.settings.part] = note.value; store.set("induct-notes", self.notes); });
    var name = $("m-name");
    name.value = store.get("induct-name", "");
    name.addEventListener("input", function() { store.set("induct-name", name.value); });
    document.addEventListener("keydown", function(e) {
      if ($("screen-induct").hidden) return;
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      if (tag === "INPUT" || tag === "BUTTON" || tag === "A" || tag === "TEXTAREA") return;
      if (e.code === "Space") { e.preventDefault(); self.steadyPass(); }
      if (e.key === "f" || e.key === "F") self.flip();
    });
    window.addEventListener("resize", function() {
      if ($("screen-induct").hidden) return;
      if (!self.live) self.drawIdle();
      self.renderResults();
    });
    self.renderResults();
  },
  /* ---------- running a made experiment ---------- */
  investigate: function(desc) {
    var self = this;
    if (self.inv) self.inv.close();
    self.inv = makeInvestigation(desc, {
      prefix: "m",
      applyTrial: function(v) { self.applyTrial(v); },
      matches: function(v) { return String(self.settings.turns) === String(v.turns) && self.settings.magnet === v.magnet; },
      toast: function(m, k) { self.toast(m, k); },
      status: function(m, c) { self.status(m, c); }
    });
    var note = $("m-start-inv");
    note.textContent = "Your experiment: " + desc.question;
    note.hidden = false;
    if (!self.live) self.drawIdle();
  },
  stopInvestigation: function() {
    if (this.inv) this.inv.close();
    this.inv = null;
    $("m-start-inv").hidden = true;
    if (!this.live) this.drawIdle();
  },
  /* Set up one trial: the coil's turns and the magnet; the magnet back at the start. */
  applyTrial: function(v) {
    var s = this.settings;
    s.turns = String(v.turns);
    s.magnet = v.magnet;
    this.saveSettings();
    this.markSegs();
    this.applyRig();
    if (!this.rig.auto) this.rig.reset(this.rig.z > 0 ? 0.17 : -0.17);
    if (!this.live) this.drawIdle();
  },
  enter: function() {
    var self = this;
    requestAnimationFrame(function() { self.drawIdle(); self.renderResults(); });
  }
};
