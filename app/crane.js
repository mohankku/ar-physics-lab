/* Crane load sway, for engineers: an overhead crane drawn over the live
 * camera. Pinch anywhere and you're on the pendant: the trolley drives
 * toward your hand (within the drive's speed and acceleration limits) and
 * the load swings on its rope; open your fingers and it brakes to a stop.
 * Set the load down in the drop zone with the sway under tolerance. Or let
 * the crane do it: the fastest move at the limits (lots of sway), or the
 * same move through a zero-vibration input shaper (no sway). Every run is
 * measured (move time, sway at stop, time until settled, peak rope angle,
 * dynamic load factor) and the numbers come from the engineer's crane:
 * span, rope length, load, drive limits, damping, tolerances, local g.
 * Physics: core/crane.js. */
import * as AR from "../core/index.js";
import { Sounds } from "../lab/sounds.js";
import { BONES, label, inkOf } from "../lab/catchview.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { makeHandInput } from "./handinput.js";
import { Place } from "./place.js";

var R = AR.render;
var MAX_RUNS = 20;
var MAX_TRACE = 2400;
var REST_SAVE_S = 2;            // trolley at rest in the zone this long (sim s): the run is over
var RAIL_Y = 0.2;               // rail height, as a fraction of the stage
var KIND = { hand: "By hand", fast: "Fastest", shaped: "Anti-sway" };
var COLORS = ["#e5484d", "#1a56db", "#16a34a", "#d97706", "#7c3aed"];

/* Settings: [key, input id, min, max, default, input unit → SI factor]. */
var FIELDS = [
  ["span", "k-span", 2, 80, 16, 1],
  ["pick", "k-pick", 0, 80, 2, 1],
  ["drop", "k-drop", 0, 80, 14, 1],
  ["L", "k-rope", 0.5, 40, 6, 1],
  ["mass", "k-mass", 1, 200000, 2000, 1],
  ["vmax", "k-vmax", 0.05, 4, 0.6, 1],
  ["amax", "k-amax", 0.02, 3, 0.3, 1],
  ["zeta", "k-zeta", 0, 0.2, 0.01, 1],
  ["tol", "k-tol", 1, 100, 5, 0.01],          // cm
  ["posTol", "k-postol", 1, 100, 10, 0.01]    // cm
];

function fmt(v, d) { return isFinite(v) ? v.toFixed(d) : "—"; }
function cm(m) { return fmt(m * 100, m < 0.1 ? 1 : 0); }
function secs(t) { return !isFinite(t) ? "never" : t >= 600 ? Math.round(t / 60) + " min" : fmt(t, 1); }

export var CraneLab = {
  crane: null, input: null, panels: null,
  gate: new AR.GestureGate(),
  live: false, raf: 0, last: 0,
  hand: null, target: null,
  run: null,          // the run in progress
  armed: true,        // the load is at the pick point, still: the next move is a run
  auto: null,         // {kind, move, t0, result} while an automatic move plays
  runs: [],
  settings: null,
  view: null,         // last layout, for mapping the hand to the rail

  /* ---------- settings ---------- */
  loadSettings: function() {
    var s = store.get("crane", {}), out = {};
    FIELDS.forEach(function(f) { var v = s[f[0]]; out[f[0]] = typeof v === "number" && v >= f[2] * f[5] && v <= f[3] * f[5] ? v : f[4] * f[5]; });
    out.gravity = s.gravity === "here" ? "here" : "std";
    out.speed = [1, 2, 4].indexOf(s.speed) >= 0 ? s.speed : 1;
    out.mirror = s.mirror !== false;
    out.sound = s.sound !== false;
    out.back = s.back === true;
    this.settings = out;
    this.fixPositions();
  },
  saveSettings: function() { store.set("crane", this.settings); },
  /* Pick and drop inside the span, at least half a meter apart. */
  fixPositions: function() {
    var s = this.settings;
    s.pick = Math.min(Math.max(s.pick, 0), s.span);
    s.drop = Math.min(Math.max(s.drop, 0), s.span);
    if (Math.abs(s.drop - s.pick) < 0.5) s.drop = s.pick + 0.5 <= s.span ? s.pick + 0.5 : s.pick - 0.5;
  },
  g: function() { return this.settings.gravity === "here" && Place.get() ? Place.g() : AR.REFERENCE_G; },
  gText: function() { return this.settings.gravity === "here" && Place.get() ? Place.gText() : "9.807"; },
  makeCrane: function(x) {
    var s = this.settings;
    return new AR.Crane({ L: s.L, g: this.g(), zeta: s.zeta, mass: s.mass, vmax: s.vmax, amax: s.amax, x: x });
  },

  status: function(msg, cls) {
    var el = $("k-status");
    el.textContent = msg;
    el.className = "status" + (cls ? " " + cls : "");
  },
  toast: function(msg, kind) {
    var el = $("k-toast");
    el.textContent = msg;
    el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 2600);
  },

  /* ---------- starting and stopping ---------- */
  startCamera: function() {
    var self = this;
    Sounds.unlock();
    $("k-cam").disabled = true;
    $("k-start-note").textContent = "Loading the hand tracker… (about 18 MB the first time, then it's saved)";
    self.status("Starting the camera…", "");
    self.input.startCamera().then(function() {
      self.run_();
      self.status("Pinch 🤏 anywhere to take the pendant, and move your hand: the trolley follows.", "ok");
    }, function(err) {
      if (err && err.aborted) return;
      self.status(err.message, "err");
      $("k-start-note").textContent = err.message;
    }).then(function() { $("k-cam").disabled = false; });
  },
  startTouch: function() {
    Sounds.unlock();
    this.input.startTouch();
    this.run_();
    this.status("Press and drag sideways: the trolley follows. Let go and it brakes.", "ok");
  },
  run_: function() {
    var self = this;
    self.stop();
    $("k-start").hidden = true;
    self.live = true;
    self.last = 0;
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
    $("k-start").hidden = false;
    this.panels.closeSheets();
  },
  /* The load back at the pick point, hanging still: ready for a run. */
  loadBack: function() {
    this.crane = this.makeCrane(this.settings.pick);
    this.run = null; this.auto = null; this.armed = true; this.target = null;
    this.gate.reset();
    if (!this.live) this.drawIdle();
    this.readouts();
  },

  /* ---------- the loop ---------- */
  loop: function(now) {
    var self = this;
    if (!self.live) return;
    self.raf = requestAnimationFrame(function(n) { self.loop(n); });
    var dt = self.last ? Math.min(0.1, (now - self.last) / 1000) : 0;
    self.last = now;
    var r = self.input.read(now);
    self.hand = r.hand;
    if (r.fresh) {
      var ev = self.hand ? self.gate.push(self.hand.open) : null;
      if (!self.hand && self.gate.closed) { self.gate.reset(); ev = "release"; }
      if (ev === "grab" && !self.auto) { Sounds.grab(); self.status("On the pendant: move your hand and the trolley follows. Open your fingers to brake.", "ok"); }
      if (ev === "release" && !self.auto) Sounds.release();
    }
    self.target = !self.auto && self.hand && self.gate.closed && self.view ? self.railAt(self.hand.x) : null;
    self.simulate(dt * self.settings.speed);
    self.draw();
    self.readouts();
  },
  /* Rail position (m) under a stage x fraction. */
  railAt: function(fx) {
    var v = this.view;
    return Math.min(this.settings.span, Math.max(0, (fx * v.W - v.x0) / v.s));
  },
  simulate: function(dt) {
    if (dt <= 0) return;
    var c = this.crane, self = this;
    if (this.auto) {
      var a = this.auto;
      c.advance(dt, function(h) {
        if (c.t - a.t0 < a.move.duration) c.followStep(h, a.move, a.t0); else { c.v = 0; c.step(h, 0); }
      });
      if (c.t - a.t0 >= a.move.duration + 1.5) this.finishAuto();
      return;
    }
    var target = this.target;
    c.advance(dt, function(h) { c.driveStep(h, target); });
    // A run starts when the load leaves the pick point.
    if (!this.run && this.armed && Math.abs(c.v) > 1e-4) {
      this.armed = false;
      this.run = { kind: "hand", t0: c.t - dt, trace: [], peakAngle: 0, peakTension: c.tension(), restSince: null };
      this.status("Run started: set the load down in the green zone with the sway under " + cm(this.settings.tol) + " cm.", "");
    }
    if (this.run) this.trackRun();
  },
  trackRun: function() {
    var c = this.crane, run = this.run, s = this.settings;
    var t = c.t - run.t0;
    run.peakAngle = Math.max(run.peakAngle, Math.abs(c.th));
    run.peakTension = Math.max(run.peakTension, c.tension());
    if (run.trace.length < MAX_TRACE) run.trace.push({ t: t, x: c.x, v: c.v, sway: c.sway(), amp: c.swayAmplitude() });
    var still = Math.abs(c.v) < 1e-6 && this.target == null;
    var inZone = Math.abs(c.x - s.drop) <= s.posTol;
    if (!still) { run.restSince = null; return; }
    if (run.restSince == null) run.restSince = t;
    if (!inZone) return;
    var amp = c.swayAmplitude();
    if (amp <= s.tol) this.finishRun({ moveTime: run.restSince, residual: amp, settleTime: t });
    else if (t - run.restSince >= REST_SAVE_S) this.finishRun({ moveTime: run.restSince, residual: amp, settleTime: t + c.decayTime(amp, s.tol) });
  },
  finishRun: function(m) {
    var run = this.run, c = this.crane;
    this.run = null;
    this.addRun({
      kind: "hand", moveTime: m.moveTime, residual: m.residual, settleTime: m.settleTime,
      peakAngle: run.peakAngle, dynamicFactor: run.peakTension / (c.mass * c.g), trace: run.trace
    });
  },

  /* ---------- automatic moves ---------- */
  plan: function(kind) {
    var s = this.settings, g = this.g();
    var move = AR.trapezoidMove(s.drop - s.pick, s.vmax, s.amax);
    return kind === "shaped" ? AR.shapeMove(move, AR.zvShaper(s.L, g, s.zeta)) : move;
  },
  /* The run's numbers, computed ahead (the animation then plays the same move). */
  predict: function(kind) {
    return AR.simulateMove(this.makeCrane(this.settings.pick), this.plan(kind), { swayTol: this.settings.tol, sampleEvery: 1 / 30 });
  },
  autoMove: function(kind) {
    if (!this.live) this.startTouch();
    this.loadBack();
    var result = this.predict(kind);
    this.auto = { kind: kind, move: this.plan(kind), t0: this.crane.t, result: result };
    this.armed = false;
    this.status(kind === "shaped"
      ? "Anti-sway move: the same move sent twice, the second half a sway period later, so their sways cancel."
      : "Fastest move: full acceleration, top speed, full braking. Watch the sway it leaves.", "");
  },
  finishAuto: function() {
    var a = this.auto, m = a.result.metrics;
    this.auto = null;
    this.addRun({ kind: a.kind, moveTime: m.moveTime, residual: m.residual, settleTime: m.settleTime,
      peakAngle: m.peakAngle, dynamicFactor: m.dynamicFactor, trace: a.result.samples });
  },

  /* ---------- results ---------- */
  addRun: function(r) {
    var s = this.settings;
    r.n = (this.runs.length ? this.runs[this.runs.length - 1].n : 0) + 1;
    r.dist = Math.abs(s.drop - s.pick); r.L = s.L; r.mass = s.mass; r.vmax = s.vmax; r.amax = s.amax; r.zeta = s.zeta; r.tol = s.tol;
    r.ok = r.residual <= s.tol;
    this.runs.push(r);
    if (this.runs.length > MAX_RUNS) this.runs.shift();
    Sounds.catchAir();
    this.toast(KIND[r.kind] + ": " + (r.ok ? "settled in " + secs(r.settleTime) + " s" : "sway " + cm(r.residual) + " cm"), r.ok ? "" : "info");
    this.status(KIND[r.kind] + ": moved in " + fmt(r.moveTime, 1) + " s, " +
      (r.ok ? "sway " + cm(r.residual) + " cm, within tolerance. Settled in " + secs(r.settleTime) + " s."
        : "sway " + cm(r.residual) + " cm at the stop (tolerance " + cm(s.tol) + " cm). " +
          (isFinite(r.settleTime) ? "Waiting for it to die out: " + secs(r.settleTime) + " s in all." : "With no damping it never dies out.")) +
      " Load back for another run.", r.ok ? "ok" : "");
    this.renderResults();
  },
  renderResults: function() {
    var rows = $("k-rows"), s = this.settings;
    rows.textContent = "";
    for (var i = this.runs.length - 1; i >= 0; i--) {
      var r = this.runs[i], tr = document.createElement("tr");
      if (!r.ok) tr.className = "bad";
      [String(r.n), KIND[r.kind], fmt(r.moveTime, 1), cm(r.residual), secs(r.settleTime), fmt(r.peakAngle * 180 / Math.PI, 1) + "°", fmt(r.dynamicFactor, 3)].forEach(function(text) {
        var td = document.createElement("td"); td.textContent = text; tr.appendChild(td);
      });
      rows.appendChild(tr);
    }
    var n = this.runs.length;
    $("k-count").textContent = String(n);
    // The headline: the best settled cycle so far.
    var best = null;
    this.runs.forEach(function(r) { if (isFinite(r.settleTime) && (!best || r.settleTime < best.settleTime)) best = r; });
    $("k-best").textContent = best ? secs(best.settleTime) + " s" : "—";
    $("k-best-label").textContent = best ? "Best cycle to a settled load (" + KIND[best.kind].toLowerCase() + ", run " + best.n + ")" : "Best cycle to a settled load";
    var fast = this.predict("fast").metrics, shaped = this.predict("shaped").metrics;
    $("k-summary").textContent = n ? "For this crane, the fastest move takes " + fmt(fast.moveTime, 1) + " s but leaves " + cm(fast.residual) +
      " cm of sway (settled after " + secs(fast.settleTime) + " s); the anti-sway move takes " + fmt(shaped.moveTime, 1) + " s and leaves " +
      cm(shaped.residual) + " cm." : "No runs yet. Move the load by hand, or try the two automatic moves, and compare.";
    this.renderDesign();
    $("k-plots").hidden = !n;
    if (n && this.panels && this.panels.resultsVisible()) this.plot();
  },
  /* The crane's own numbers: what the settings mean for sway. */
  renderDesign: function() {
    var s = this.settings, g = this.g(), T = AR.swayPeriod(s.L, g), a0 = s.vmax / T;
    var items = [
      ["Sway period T = 2π√(L/g)", fmt(T, 2) + " s"],
      ["Anti-sway delay (T/2, damped)", fmt(AR.zvShaper(s.L, g, s.zeta).t[1], 2) + " s"],
      ["Rope lean at full acceleration", fmt(Math.atan(s.amax / g) * 180 / Math.PI, 2) + "° (" + cm(s.L * s.amax / g) + " cm)"],
      ["Static rope load m·g", fmt(s.mass * g / 1000, 2) + " kN"],
      ["Acceleration that ramps in exactly T", fmt(a0, 3) + " m/s²" + (a0 <= s.amax ? "" : " (above your limit)")],
      ["Damping time to shrink sway 10×", s.zeta > 0 ? secs(Math.log(10) / (s.zeta * Math.sqrt(g / s.L))) + " s" : "never"]
    ];
    var box = $("k-design");
    box.textContent = "";
    items.forEach(function(it) {
      var dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = it[0]; dd.textContent = it[1];
      box.appendChild(dt); box.appendChild(dd);
    });
  },
  /* Sway at the load and trolley speed against time, for the last few runs. */
  plot: function() {
    var runs = this.runs.slice(-4), s = this.settings;
    var tMax = 1;
    runs.forEach(function(r) { var tr = r.trace; if (tr.length) tMax = Math.max(tMax, tr[tr.length - 1].t); });
    var self = this;
    [["k-plot-sway", "sway at the load (cm)", function(p) { return p.sway * 100; }],
     ["k-plot-speed", "trolley speed (m/s)", function(p) { return p.v; }]].forEach(function(spec, k) {
      var cv = $(spec[0]);
      var dims = R.fitCanvas(cv), ctx = cv.getContext("2d"), d = dims.dpr, ink = inkOf(cv);
      ctx.clearRect(0, 0, dims.w, dims.h);
      var lo = 0, hi = 0;
      runs.forEach(function(r) { r.trace.forEach(function(p) { var y = spec[2](p); lo = Math.min(lo, y); hi = Math.max(hi, y); }); });
      if (k === 0) { lo = Math.min(lo, -s.tol * 150); hi = Math.max(hi, s.tol * 150); }
      var pad = (hi - lo) * 0.08 || 1;
      var A = R.chartFrame(ctx, dims, { x: 0, y: 0, w: dims.w, h: dims.h }, [0, tMax], [lo - pad, hi + pad], ["time (s)", spec[1]], ink);
      if (k === 0) {
        ctx.fillStyle = "rgba(22,163,74,0.14)";
        ctx.fillRect(A.X(0), A.Y(s.tol * 100), A.X(tMax) - A.X(0), A.Y(-s.tol * 100) - A.Y(s.tol * 100));
      }
      runs.forEach(function(r, i) {
        ctx.strokeStyle = COLORS[(r.n - 1) % COLORS.length]; ctx.lineWidth = 2 * d;
        ctx.beginPath();
        r.trace.forEach(function(p, j) { var X = A.X(p.t), Y = A.Y(spec[2](p)); if (j) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
        ctx.stroke();
        if (k === 0) {
          ctx.fillStyle = ctx.strokeStyle;
          ctx.font = "600 " + (11 * d) + "px system-ui, sans-serif";
          ctx.fillText(r.n + " " + KIND[r.kind], A.X(tMax * 0.62), A.Y(hi + pad) + (14 + 13 * i) * d);
        }
      });
    });
  },
  csvRuns: function() {
    var head = "run,how,distance_m,rope_m,mass_kg,vmax_m_s,amax_m_s2,zeta,move_s,sway_at_stop_cm,settled_s,peak_angle_deg,dynamic_factor,within_tolerance";
    return [head].concat(this.runs.map(function(r) {
      return [r.n, KIND[r.kind], r.dist, r.L, r.mass, r.vmax, r.amax, r.zeta, r.moveTime.toFixed(3), (r.residual * 100).toFixed(2),
        isFinite(r.settleTime) ? r.settleTime.toFixed(2) : "never", (r.peakAngle * 180 / Math.PI).toFixed(3), r.dynamicFactor.toFixed(4), r.ok ? "yes" : "no"].join(",");
    })).join("\n") + "\n";
  },
  csvTrace: function() {
    var r = this.runs[this.runs.length - 1];
    if (!r) return "";
    return "t_s,trolley_m,trolley_speed_m_s,sway_m,sway_amplitude_m\n" + r.trace.map(function(p) {
      return [p.t.toFixed(3), p.x.toFixed(4), p.v.toFixed(4), p.sway.toFixed(4), p.amp.toFixed(4)].join(",");
    }).join("\n") + "\n";
  },
  download: function(name, text) {
    if (!text) { this.toast("No runs yet", "info"); return; }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function() { URL.revokeObjectURL(a.href); }, 1000);
  },

  /* ---------- drawing ---------- */
  layout: function(W, H, d) {
    var s = this.settings;
    var railY = RAIL_Y * H, room = H * 0.93 - railY;
    var k = Math.min(W * 0.88 / s.span, (room - 60 * d) / (s.L + 1.2));
    // Width-limited (a tall phone): center the crane in the spare height.
    railY += Math.max(0, (room - 60 * d - (s.L + 1.2) * k) / 2);
    return { W: W, H: H, d: d, s: k, x0: (W - s.span * k) / 2, railY: railY, floorY: railY + 20 * d + (s.L + 1.1) * k };
  },
  draw: function() {
    var cv = $("k-canvas");
    var dims = R.fitCanvas(cv), ctx = cv.getContext("2d"), W = dims.w, H = dims.h, d = dims.dpr;
    ctx.clearRect(0, 0, W, H);
    var s = this.settings, c = this.crane, v = this.view = this.layout(W, H, d);
    var X = function(m) { return v.x0 + m * v.s; };
    // Floor, pick point, drop zone.
    ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = d;
    ctx.beginPath(); ctx.moveTo(X(0), v.floorY); ctx.lineTo(X(s.span), v.floorY); ctx.stroke();
    var inZone = Math.abs(c.x - s.drop) <= s.posTol;
    var zw = Math.max(2 * s.posTol * v.s, 6 * d);
    ctx.fillStyle = inZone ? "rgba(34,197,94,0.45)" : "rgba(34,197,94,0.25)";
    ctx.fillRect(X(s.drop) - zw / 2, v.floorY - 5 * d, zw, 10 * d);
    label(ctx, d, "drop ±" + cm(s.posTol) + " cm", X(s.drop), v.floorY + 40 * d, "center", 12);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.beginPath(); ctx.moveTo(X(s.pick), v.floorY - 6 * d); ctx.lineTo(X(s.pick) - 6 * d, v.floorY + 4 * d); ctx.lineTo(X(s.pick) + 6 * d, v.floorY + 4 * d); ctx.fill();
    label(ctx, d, "pick", X(s.pick), v.floorY + 40 * d, "center", 12);
    // The rail (a beam with end stops) and a scale bar.
    ctx.fillStyle = "rgba(200,206,220,0.95)";
    ctx.fillRect(X(0), v.railY - 5 * d, s.span * v.s, 6 * d);
    ctx.fillRect(X(0) - 4 * d, v.railY - 12 * d, 4 * d, 18 * d); ctx.fillRect(X(s.span), v.railY - 12 * d, 4 * d, 18 * d);
    var bar = s.span > 30 ? 10 : s.span > 8 ? 2 : 1;
    ctx.fillRect(X(0), v.railY - 26 * d, bar * v.s, 2 * d);
    label(ctx, d, bar + " m", X(0) + bar * v.s + 6 * d, v.railY - 21 * d, "left", 11);
    // Where the hand is sending the trolley.
    if (this.target != null) {
      ctx.strokeStyle = "rgba(245,165,36,0.8)"; ctx.setLineDash([5 * d, 5 * d]); ctx.lineWidth = 1.5 * d;
      ctx.beginPath(); ctx.moveTo(X(this.target), v.railY - 16 * d); ctx.lineTo(X(this.target), v.railY + 22 * d); ctx.stroke();
      ctx.setLineDash([]);
    }
    // Trolley, rope, hook, load.
    var tx = X(c.x), tw = Math.max(0.9 * v.s, 30 * d);
    ctx.fillStyle = "#f5a524";
    ctx.fillRect(tx - tw / 2, v.railY + 1 * d, tw, 10 * d);
    ctx.fillStyle = "#2b2f3a";
    [-0.3, 0.3].forEach(function(f) { ctx.beginPath(); ctx.arc(tx + f * tw, v.railY - 1 * d, 3.5 * d, 0, 2 * Math.PI); ctx.fill(); });
    var hx = tx + c.sway() * v.s, hy = v.railY + 11 * d + c.loadY() * v.s;
    ctx.strokeStyle = "rgba(240,240,240,0.95)"; ctx.lineWidth = 2 * d;
    ctx.beginPath(); ctx.moveTo(tx, v.railY + 11 * d); ctx.lineTo(hx, hy); ctx.stroke();
    var box = Math.min(Math.max(1.0 * v.s, 26 * d), 0.14 * H);
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(-c.th);
    ctx.fillStyle = "#cbd5e1"; ctx.fillRect(-3 * d, 0, 6 * d, 6 * d);
    ctx.fillStyle = "#a16207"; ctx.strokeStyle = "#fde68a"; ctx.lineWidth = 1.5 * d;
    ctx.fillRect(-box / 2, 6 * d, box, box * 0.8); ctx.strokeRect(-box / 2, 6 * d, box, box * 0.8);
    ctx.beginPath(); ctx.moveTo(-box / 2, 6 * d); ctx.lineTo(box / 2, 6 * d + box * 0.8); ctx.moveTo(box / 2, 6 * d); ctx.lineTo(-box / 2, 6 * d + box * 0.8); ctx.stroke();
    ctx.restore();
    // Sway against tolerance, on the floor under the trolley.
    var amp = c.swayAmplitude(), by = v.floorY + 14 * d;
    var tolW = Math.max(s.tol * v.s, 3 * d), ampW = amp * v.s;
    ctx.strokeStyle = "rgba(34,197,94,0.9)"; ctx.lineWidth = 1.5 * d;
    ctx.strokeRect(tx - tolW, by - 4 * d, 2 * tolW, 8 * d);
    ctx.fillStyle = amp <= s.tol ? "rgba(34,197,94,0.8)" : "rgba(245,165,36,0.85)";
    ctx.fillRect(tx - ampW, by - 2 * d, 2 * ampW, 4 * d);
    label(ctx, d, "sway " + cm(amp) + " cm", hx + box / 2 + 8 * d, hy + 6 * d + box * 0.45, "left", 12);
    if (Math.abs(c.th) > 0.005) label(ctx, d, fmt(Math.abs(c.th) * 180 / Math.PI, 1) + "°", tx + (c.th > 0 ? -10 : 10) * d, v.railY + 34 * d, c.th > 0 ? "right" : "left", 12);
    if (!this.live) label(ctx, d, "L = " + fmt(s.L, 1) + " m · T = " + fmt(AR.swayPeriod(s.L, this.g()), 2) + " s", tx + tw / 2 + 8 * d, v.railY + 24 * d, "left", 12);
    // The hand.
    var hand = this.hand;
    if (hand) {
      ctx.strokeStyle = this.gate.closed ? "rgba(245,165,36,0.95)" : "rgba(78,205,100,0.95)";
      ctx.lineWidth = 2 * d;
      if (hand.lm) {
        BONES.forEach(function(bn) {
          ctx.beginPath(); ctx.moveTo(hand.lm[bn[0]].x * W, hand.lm[bn[0]].y * H);
          ctx.lineTo(hand.lm[bn[1]].x * W, hand.lm[bn[1]].y * H); ctx.stroke();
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
  },
  drawIdle: function() { this.draw(); },
  readouts: function() {
    var c = this.crane, run = this.run, a = this.auto;
    $("k-hand").textContent = this.auto ? "auto" : !this.hand ? "—" : this.gate.closed ? "🤏" : "✋";
    $("k-v").textContent = fmt(Math.abs(c.v), 2);
    $("k-sway").textContent = cm(c.swayAmplitude());
    $("k-t").textContent = run ? fmt(c.t - run.t0, 1) : a ? fmt(c.t - a.t0, 1) : "—";
  },
  showTitle: function() {
    var s = this.settings;
    $("k-sub").textContent = fmt(s.L, 1) + " m rope · " + (s.mass >= 1000 ? fmt(s.mass / 1000, 1) + " t" : fmt(s.mass, 0) + " kg") +
      " · T = " + fmt(AR.swayPeriod(s.L, this.g()), 2) + " s";
    $("k-rope-T").textContent = fmt(AR.swayPeriod(s.L, this.g()), 2) + " s";
  },

  /* ---------- setup ---------- */
  initSettings: function() {
    var self = this, s = self.settings;
    var changed = function() {
      self.saveSettings();
      self.showTitle();
      self.loadBack();
      self.renderResults();
    };
    FIELDS.forEach(function(f) {
      var el = $(f[1]);
      el.value = +(s[f[0]] / f[5]).toPrecision(6);
      var apply = function(commit) {
        var v = parseFloat(el.value);
        if (v >= f[2] && v <= f[3]) {
          s[f[0]] = v * f[5];
          if (commit) { self.fixPositions(); ["k-pick", "k-drop"].forEach(function(id) { $(id).value = +s[id === "k-pick" ? "pick" : "drop"].toFixed(3); }); }
          changed();
        } else if (commit) {
          el.value = +(s[f[0]] / f[5]).toPrecision(6);
        }
      };
      el.addEventListener("input", function() { apply(false); });
      el.addEventListener("change", function() { apply(true); });
    });
    var gsel = $("k-gravity");
    var gOptions = function() {
      if (s.gravity === "here" && !Place.get()) s.gravity = "std";
      gsel.options[1].textContent = Place.get() ? "Where I am, " + Place.gText() + " m/s²" : "Where I am (set it in the app first)";
      gsel.options[1].disabled = !Place.get();
      gsel.value = s.gravity;
    };
    gOptions();
    gsel.addEventListener("change", function() { s.gravity = gsel.value; changed(); });
    Place.onChange(function() { gOptions(); changed(); });
    var speed = $("k-speed");
    var mark = function() { speed.querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", b.getAttribute("data-v") === String(s.speed) ? "true" : "false"); }); };
    speed.addEventListener("click", function(e) {
      var b = e.target.closest("button");
      if (!b) return;
      s.speed = +b.getAttribute("data-v"); mark(); self.saveSettings();
    });
    mark();
    var toggle = function(id, key, after) {
      var el = $(id);
      el.checked = !!s[key];
      el.addEventListener("change", function() { s[key] = el.checked; self.saveSettings(); if (after) after(); });
    };
    var applyMirror = function() { $("k-wrap").classList.toggle("mirrored", s.mirror); };
    toggle("k-mirror", "mirror", applyMirror);
    applyMirror();
    toggle("k-sound", "sound", function() { Sounds.enabled = s.sound; if (s.sound) { Sounds.unlock(); Sounds.grab(); } });
    Sounds.enabled = s.sound;
    toggle("k-backcam", "back", function() {
      s.mirror = !s.back; $("k-mirror").checked = s.mirror; applyMirror(); self.saveSettings();
      var wasLive = self.input.source === "camera";
      self.input.close();
      if (wasLive) self.startCamera();
    });
    // The rope length is in the dock too.
    $("k-rope2").value = s.L;
    $("k-rope2").addEventListener("change", function() {
      var v = parseFloat($("k-rope2").value);
      if (v >= 0.5 && v <= 40) { $("k-rope").value = v; $("k-rope").dispatchEvent(new Event("change")); }
      $("k-rope2").value = s.L;
    });
    $("k-rope").addEventListener("change", function() { $("k-rope2").value = s.L; });
  },
  init: function() {
    var self = this;
    self.loadSettings();
    self.crane = self.makeCrane(self.settings.pick);
    self.input = makeHandInput({ wrap: $("k-wrap"), video: $("k-video"), canvas: $("k-canvas") }, {
      grip: "pinch",                      // the pendant: pinch to drive, open to brake
      mirror: function() { return self.settings.mirror; },
      back: function() { return self.settings.back; },
      status: function(msg, cls) { self.status(msg, cls); },
      quiet: function() { return !!self.auto; },
      handBack: function() { self.status("I see your hand ✋. Pinch 🤏 to take the pendant.", "ok"); }
    });
    self.panels = makePanels($("screen-crane"), "crane", function() { self.renderResults(); });
    self.initSettings();
    self.showTitle();
    $("k-cam").addEventListener("click", function() { self.startCamera(); });
    $("k-touch").addEventListener("click", function() { self.startTouch(); });
    $("k-reset").addEventListener("click", function() { self.loadBack(); self.status("The load is back at the pick point, hanging still.", ""); });
    $("k-fast").addEventListener("click", function() { self.autoMove("fast"); });
    $("k-shaped").addEventListener("click", function() { self.autoMove("shaped"); });
    $("k-clear").addEventListener("click", function() { self.runs = []; self.renderResults(); });
    $("k-csv").addEventListener("click", function() { self.download("crane-runs.csv", self.runs.length ? self.csvRuns() : ""); });
    $("k-trace").addEventListener("click", function() { self.download("crane-last-run.csv", self.csvTrace()); });
    document.addEventListener("keydown", function(e) {
      if (e.code !== "Space") return;
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      if (tag === "INPUT" || tag === "BUTTON" || tag === "A" || tag === "SELECT") return;
      e.preventDefault();
      $("k-reset").click();
    });
    window.addEventListener("resize", function() { if (!self.live) self.drawIdle(); self.renderResults(); });
    self.renderResults();
  },
  enter: function() {
    var self = this;
    Place.refreshIfAllowed();
    requestAnimationFrame(function() { self.drawIdle(); self.readouts(); self.renderResults(); });
  }
};
