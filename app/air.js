/* Experiment 15 in the app: see the invisible air. One camera looks at
 * something still and detailed (a bookshelf, a patterned rug, small print, or
 * a printed page of dots). Warm, cold or moving air in between bends the
 * light a tiny bit, so the detail seems to shift by a fraction of a pixel.
 * First a checklist helps aim it (enough detail, sharp, still); then the app
 * learns the still picture,
 * measures how far each patch of dots has moved in every frame
 * (core/schlieren.js) and paints the shifts: the air you can't see, glowing.
 * This is background-oriented schlieren, a technique used in real
 * wind-tunnel and engine labs. */
import * as SC from "../core/schlieren.js";
import { Sounds } from "../lab/sounds.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { startCamera, stopCamera, cameraError } from "./camera.js";

var PW = 640;                  // the width frames are measured at
var B = 12;                    // block size (px) of the shift grid
var CAL_REF = 8, CAL_NOISE = 14;
var SEEN_AREA = 0.02, SEEN_S = 1.5;   // air counts when it covers 2% of the view for 1.5 s
var AIM_OK = 15;              // frames in a row that pass the setup checklist before learning
var SENS = { low: 1.6, normal: 1, high: 0.65 };
var SOURCES = [
  { id: "hand", icon: "✋", name: "Your hand" },
  { id: "breath", icon: "😮‍💨", name: "Your breath" },
  { id: "drink", icon: "☕", name: "A hot drink" },
  { id: "candle", icon: "🕯️", name: "A candle (with a grown-up)" },
  { id: "cold", icon: "🧊", name: "Something cold" },
  { id: "dryer", icon: "💨", name: "A hair dryer or fan" }
];
var CHALLENGES = [
  { id: "see", icon: "👀", text: "Make invisible air visible" },
  { id: "hand", icon: "✋", text: "See the warm air rising from your hand" },
  { id: "breath", icon: "😮‍💨", text: "See your breath" },
  { id: "drink", icon: "☕", text: "Watch hot air rise from a hot drink" },
  { id: "cold", icon: "🧊", text: "Find cold air sinking from something cold" },
  { id: "compare", icon: "⚖️", text: "Compare three things: which bends light most?" }
];
var SAID = {
  hand: "Your hand warms the air next to it. Warm air is thinner, so it floats up, like a bubble in water.",
  breath: "Your breath is warm and wet: it comes out at about 35 °C.",
  drink: "A hot drink heats the air above it, which rises in a wobbly plume.",
  candle: "A candle flame heats air to hundreds of degrees: a fast, strong plume.",
  cold: "Cold air is denser than the air round it, so it sinks, flowing down off the cold thing.",
  dryer: "A hair dryer blows a jet of hot air: see how it spreads and swirls."
};

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function srcInfo(id) { return SOURCES.filter(function(s) { return s.id === id; })[0]; }

export var Air = {
  settings: null, panels: null, mode: null, live: false, raf: 0, frozen: false,
  phase: null, refAcc: null, refN: 0, ref: null, refMean: 0, model: null, thr: null, grid: null, smooth: null, stats: null,
  moved: 0, heldFor: 0, lastT: 0, best: {}, done: {}, testSource: null, _ui: {}, _bufs: null,

  loadSettings: function() {
    var s = store.get("air", {});
    this.settings = {
      view: ["glow", "schlieren", "camera"].indexOf(s.view) >= 0 ? s.view : "glow",
      source: srcInfo(s.source) ? s.source : "hand",
      sens: SENS[s.sens] ? s.sens : "normal",
      back: s.back !== false, sound: s.sound !== false
    };
    Sounds.enabled = this.settings.sound;
  },
  saveSettings: function() { store.set("air", this.settings); },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id); el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("v-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("v-toast");
    el.textContent = msg; el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 4500);
  },

  /* ---- choosing ---- */
  setView: function(v) {
    if (["glow", "schlieren", "camera"].indexOf(v) < 0) return;
    this.settings.view = v; this.saveSettings(); this.renderControls();
  },
  setSource: function(id) {
    if (!srcInfo(id)) return;
    this.settings.source = id; this.saveSettings();
    this.heldFor = 0;
    this.pop(false); this.renderControls();
  },
  setSens: function(v) { if (!SENS[v]) return; this.settings.sens = v; this.saveSettings(); this.renderControls(); },
  pop: function(on) { $("v-sources").hidden = !on; $("v-source").setAttribute("aria-expanded", String(!!on)); },
  renderControls: function() {
    var s = this.settings, src = srcInfo(s.source);
    $("v-source").textContent = src.icon + " " + src.name.replace(/ \(.*\)$/, "") + " ▾";
    $("v-view").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === s.view)); });
    $("v-sources").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-current", String(b.getAttribute("data-v") === s.source)); });
    $("v-sens").value = s.sens;
    this.setText("v-goal", { glow: "Glowing air", schlieren: "Schlieren picture", camera: "The camera picture" }[s.view]);
  },

  /* ---- a printed background, for a plain wall ---- */
  /* An A4 page of dots (about 1 mm each) to print and stand behind things. */
  printPattern: function() {
    var c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = 1240; c.height = 1754;                               // A4 at 150 dpi
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#000";
    SC.dotPattern(c.width, c.height, 3.5, 11).forEach(function(d) { g.beginPath(); g.arc(d[0], d[1], d[2], 0, Math.PI * 2); g.fill(); });
    var win = window.open("", "_blank");
    if (!win) { this.toast("Allow pop-ups to print the dots, or point the camera at a bookshelf or a patterned rug instead.", "warn"); return; }
    win.document.write('<!doctype html><title>Dot pattern</title><style>@page{size:A4;margin:0}html,body{margin:0}img{width:100%;display:block}</style><img src="' + c.toDataURL("image/png") + '" onload="setTimeout(function(){print()},200)">');
    win.document.close();
  },

  /* ---- measuring ---- */
  source: function() {
    if (this.testSource) return { el: this.testSource, w: this.testSource.width, h: this.testSource.height };
    var v = $("v-video");
    return { el: v.videoWidth ? v : null, w: v.videoWidth || 640, h: v.videoHeight || 480 };
  },
  recalibrate: function(msg) {
    this.phase = "aim"; this.prev = null; this.aimOk = 0; this.check0 = null; this.refAcc = null; this.refN = 0; this.ref = null; this.model = null; this.thr = null; this.smooth = null; this.stats = null; this.moved = 0; this.heldFor = 0;
    if (msg) this.toast(msg, "info");
  },
  /* Grab the frame, greyscale and blurred, measured at PW wide. */
  grab: function(src) {
    var ph = Math.round(PW * src.h / src.w), bufs = this._bufs;
    if (!bufs || bufs.h !== ph) {
      var c = document.createElement("canvas"); c.width = PW; c.height = ph;
      bufs = this._bufs = { c: c, g: c.getContext("2d", { willReadFrequently: true }), h: ph, raw: new Float32Array(PW * ph), cur: new Float32Array(PW * ph), tmp: new Float32Array(PW * ph) };
      this.recalibrate();
    }
    bufs.g.drawImage(src.el, 0, 0, PW, ph);
    SC.gray(bufs.g.getImageData(0, 0, PW, ph).data, PW, ph, bufs.raw);
    SC.blur3(bufs.raw, PW, ph, bufs.cur, bufs.tmp);
    return bufs;
  },
  measure: function(now) {
    var src = this.source();
    if (!src.el) return;
    var b = this.grab(src), cur = b.cur, n = PW * b.h;
    if (this.phase === "aim") {
      // Compare with the frame before: enough detail? sharp? still? All three for a moment, then learn.
      if (this.prev) {
        this.grid = SC.flowGrid(this.prev, cur, PW, b.h, B, this.grid);
        this.check0 = SC.setupCheck(this.grid, SC.removeGlobal(this.grid));
        this.aimOk = this.check0.dots && this.check0.sharp && this.check0.still ? this.aimOk + 1 : 0;
        if (this.aimOk >= AIM_OK) { this.phase = "ref"; this.refN = 0; Sounds.grab(); }
      } else this.prev = new Float32Array(n);
      this.prev.set(cur);
      return;
    }
    if (this.phase === "ref") {
      if (!this.refAcc) this.refAcc = new Float32Array(n);
      for (var i = 0; i < n; i++) this.refAcc[i] += cur[i];
      if (++this.refN >= CAL_REF) {
        this.ref = new Float32Array(n);
        for (var j = 0; j < n; j++) this.ref[j] = this.refAcc[j] / CAL_REF;
        this.refMean = SC.mean(this.ref);
        this.phase = "noise"; this.refN = 0;
      }
      return;
    }
    // Same overall brightness as the still picture (the camera's exposure drifts).
    var k = this.refMean / (SC.mean(cur) || 1);
    if (Math.abs(k - 1) > 0.002) for (var q = 0; q < n; q++) cur[q] *= k;
    this.grid = SC.flowGrid(this.ref, cur, PW, b.h, B, this.grid);
    var glob = SC.removeGlobal(this.grid);
    if (this.phase === "noise") {
      if (!this.model) this.model = SC.noiseModel(this.grid.dx.length);
      SC.addNoise(this.model, this.grid);
      if (++this.refN >= CAL_NOISE) { this.thr = SC.thresholds(this.model, 3.5, 0.035); this.phase = "run"; Sounds.grab(); this.toast("Ready! Now hold something warm in front of the camera: your hand, a hot drink, your breath…", "ok"); }
      return;
    }
    // The camera itself moved: learn the still picture again.
    this.moved = glob.size > 0.8 ? this.moved + 1 : 0;
    if (this.moved > 12) { this.recalibrate("The camera moved. Keep it still: checking the picture again…"); return; }
    this.smooth = SC.smoothGrid(this.smooth, this.grid, 0.5);
    var f = SENS[this.settings.sens], thr = this._thr && this._thrF === f ? this._thr : (this._thr = this.thr.map(function(t) { return t * f; }), this._thrF = f, this._thr);
    this.stats = SC.airStats(this.smooth, thr, this.stats && this.stats.excess);
    this.check(now);
  },
  check: function(now) {
    var dt = this.lastT ? clamp((now - this.lastT) / 1000, 0, 0.2) : 0, st = this.stats, s = this.settings;
    this.lastT = now;
    if (st.area >= SEEN_AREA) this.heldFor += dt; else this.heldFor = Math.max(0, this.heldFor - dt * 2);
    if (st.area >= SEEN_AREA) {
      var b = this.best[s.source] || (this.best[s.source] = { area: 0, peak: 0 });
      if (this.heldFor >= SEEN_S && (st.area > b.area || st.peak > b.peak)) { b.area = Math.max(b.area, st.area); b.peak = Math.max(b.peak, st.peak); this._dirty = true; }
    }
    if (this.heldFor >= SEEN_S) {
      this.achieve("see", "You made invisible air visible! The light bent by " + st.peak.toFixed(2) + " pixels.");
      if (CHALLENGES.some(function(c) { return c.id === s.source; })) this.achieve(s.source, SAID[s.source]);
      else if (!this._said || this._said !== s.source) { this._said = s.source; this.toast("✓ " + SAID[s.source], "ok"); }
      if (Object.keys(this.best).length >= 3) {
        var self = this, rank = Object.keys(this.best).sort(function(a, c) { return self.best[c].peak - self.best[a].peak; });
        this.achieve("compare", srcInfo(rank[0]).name + " bent the light most (" + this.best[rank[0]].peak.toFixed(2) + " px): the hotter the air, the thinner it is, and the more it bends light.");
      }
    }
    if (this._dirty && (!this._renderedAt || now - this._renderedAt > 500)) { this._dirty = false; this._renderedAt = now; this.renderResults(); }
  },
  achieve: function(id, msg) {
    if (this.done[id]) return;
    this.done[id] = true;
    Sounds.grab();
    this.toast("✓ " + msg, "ok");
    this.renderResults();
  },
  /* The setup checklist on the picture: shown while aiming and learning. */
  showChecks: function() {
    var c = this.check0, aim = this.phase === "aim", on = aim || this.phase === "ref" || this.phase === "noise";
    $("v-check").hidden = !on || !this.mode;
    if (!on) return;
    var tick = function(id, ok, yes, no) { var el = $(id); el.className = ok ? "ok" : "no"; el.textContent = (ok ? "✓ " : "○ ") + (ok ? yes : no); };
    if (aim) {
      this.setText("v-check-title", "Step 1: aim the camera");
      tick("v-ck-dots", c && c.dots, "Lots of detail in the picture", "Point it at something busy: books, a patterned rug, small print");
      tick("v-ck-sharp", c && c.sharp, "Sharp", "Make it sharp: move a bit further away, or add light");
      tick("v-ck-still", c && c.still, "Still", "Keep it still: lean it on something, and nothing moving in view");
    } else {
      var p = this.phase === "ref" ? this.refN : CAL_REF + this.refN;
      this.setText("v-check-title", "Step 2: learning the still air… " + Math.round(100 * p / (CAL_REF + CAL_NOISE)) + "%");
      tick("v-ck-dots", true, "Lots of detail in the picture", "");
      tick("v-ck-sharp", true, "Sharp", "");
      tick("v-ck-still", true, "Still: keep it that way, and keep your hands out of view", "");
    }
  },
  readouts: function() {
    if (!this.mode) { this.status("Start the camera.", ""); return; }
    var st = this.stats;
    this.showChecks();
    if (this.phase === "aim") { this.status("Aim the camera at something detailed and keep it still.", ""); return; }
    if (this.phase === "ref" || this.phase === "noise") { this.status("Keep still: learning what the still air looks like…", ""); return; }
    if (!st) return;
    if (st.used < 0.25) { this.status("Not enough detail in the picture: point the camera at something busy, like books or a patterned rug.", "warn"); return; }
    if (this.frozen) { this.status("Frozen. Moving air: " + Math.round(st.area * 100) + "% of the view.", ""); return; }
    if (st.area >= 0.005) this.status("Moving air: " + Math.round(st.area * 100) + "% of the view · light bent up to " + st.peak.toFixed(2) + " px", "ok");
    else this.status("Step 3: hold " + srcInfo(this.settings.source).name.toLowerCase().replace(/ \(.*\)$/, "") + " in front of the camera, between it and the background.", "");
  },

  /* ---- drawing ---- */
  draw: function() {
    var c = $("v-canvas"), d = fit(c), ctx = c.getContext("2d"), b = this._bufs, s = this.settings;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#020617"; ctx.fillRect(0, 0, d.w, d.h);
    if (!b) return;
    ctx.setTransform(d.dpr, 0, 0, d.dpr, 0, 0);
    var W = c.clientWidth, H = c.clientHeight, k = Math.max(W / PW, H / b.h), ox = (W - PW * k) / 2, oy = (H - b.h * k) / 2;
    var ready = this.phase === "run" && this.smooth && this.stats;
    if (s.view === "camera" || !ready) { ctx.drawImage(b.c, ox, oy, PW * k, b.h * k); return; }
    var g = this.smooth, cols = g.cols, rows = g.rows, img = this.heatImage(cols, rows);
    if (s.view === "glow") {
      ctx.save();
      if (typeof ctx.filter === "string") ctx.filter = "grayscale(1)";
      ctx.globalAlpha = 0.4; ctx.drawImage(b.c, ox, oy, PW * k, b.h * k);
      ctx.restore();
      var ex = this.stats.excess;
      for (var i = 0; i < cols * rows; i++) {
        var t = clamp(ex[i] / 0.45, 0, 1), j = i * 4, col = heat(t);
        img.data[j] = col[0]; img.data[j + 1] = col[1]; img.data[j + 2] = col[2]; img.data[j + 3] = Math.round(255 * clamp(t * 1.6, 0, 1));
      }
    } else {
      // The classic schlieren look: grey, lighter or darker where the light was bent up or down.
      for (var q = 0; q < cols * rows; q++) {
        var v = g.weak[q] ? 128 : clamp(128 - g.dy[q] * 260 / SENS[s.sens], 0, 255), jj = q * 4;
        img.data[jj] = img.data[jj + 1] = img.data[jj + 2] = v; img.data[jj + 3] = 255;
      }
    }
    var hc = this._heat;
    hc.getContext("2d").putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    if (s.view === "glow") ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(hc, ox + k, oy + k, cols * B * k, rows * B * k);
    ctx.restore();
  },
  heatImage: function(cols, rows) {
    if (!this._heat || this._heat.width !== cols || this._heat.height !== rows) {
      this._heat = document.createElement("canvas"); this._heat.width = cols; this._heat.height = rows;
      this._img = this._heat.getContext("2d").createImageData(cols, rows);
    }
    return this._img;
  },
  frame: function(now) {
    if (!this.frozen) this.measure(now);
    this.readouts();
    this.draw();
  },

  /* ---- results ---- */
  renderResults: function() {
    var self = this, n = CHALLENGES.filter(function(c) { return self.done[c.id]; }).length;
    $("v-head").textContent = n + " of " + CHALLENGES.length;
    var keys = Object.keys(this.best).sort(function(a, b) { return self.best[b].peak - self.best[a].peak; });
    $("v-count").textContent = String(keys.length);
    var ul = $("v-checks"); ul.textContent = "";
    CHALLENGES.forEach(function(c) {
      var li = document.createElement("li"), ok = !!self.done[c.id];
      li.className = ok ? "done" : ""; li.textContent = (ok ? "✓ " : "○ ") + c.icon + " " + c.text;
      ul.appendChild(li);
    });
    var rows = $("v-rows"); rows.textContent = "";
    keys.forEach(function(id) {
      var tr = document.createElement("tr"), sI = srcInfo(id), r = self.best[id];
      [sI.icon + " " + sI.name.replace(/ \(.*\)$/, ""), Math.round(r.area * 100) + "%", r.peak.toFixed(2) + " px"].forEach(function(t) { var td = document.createElement("td"); td.textContent = t; tr.appendChild(td); });
      rows.appendChild(tr);
    });
    $("v-summary").textContent = keys.length ? "Strongest so far: " + srcInfo(keys[0]).name.replace(/ \(.*\)$/, "").toLowerCase() + ". Hotter air is thinner, and thinner air bends light less, so things seen through it seem to wobble."
      : "Point the camera at something detailed, keep it still, then hold warm things in front of it.";
  },

  /* ---- starting and stopping ---- */
  start: function() {
    var self = this;
    Sounds.unlock();
    $("v-go").disabled = true;
    this.status("Starting the camera…", "");
    startCamera($("v-video"), this.settings.back).then(function() { self.begin(); }, function(err) {
      self.status(cameraError(err), "err"); $("v-note").textContent = cameraError(err);
    }).then(function() { $("v-go").disabled = false; });
  },
  begin: function() {
    this.mode = "live";
    $("v-start").hidden = true;
    this._bufs = null;
    this.recalibrate();
    this.freeze(false);
    this.renderControls();
    this.toast("Point the camera at something detailed, like a bookshelf, and lean it on something so it stays still.", "info");
    this.run();
  },
  useSource: function(el) { this.testSource = el; },
  run: function() {
    var self = this;
    this.stop();
    this.live = true;
    keepAwake(true);
    var loop = function(now) { if (!self.live) return; self.raf = requestAnimationFrame(loop); self.frame(now || performance.now()); };
    this.raf = requestAnimationFrame(loop);
  },
  stop: function() { this.live = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; keepAwake(false); },
  freeze: function(on) {
    var v = $("v-video");
    this.frozen = on == null ? !this.frozen : on;
    if (this.frozen) v.pause(); else if (v.srcObject) v.play().catch(function() {});
    $("v-freeze").textContent = this.frozen ? "▶" : "⏸";
    $("v-freeze").title = this.frozen ? "Back to the live picture" : "Freeze the picture";
  },
  leave: function() {
    this.stop();
    stopCamera();
    this.mode = null;
    $("v-start").hidden = false;
    $("v-check").hidden = true;
    this.pop(false);
    this.panels.closeSheets();
    this.status("Start the camera.", "");
    var c = $("v-canvas"), d = fit(c); c.getContext("2d").clearRect(0, 0, d.w, d.h);
  },
  enter: function() { var self = this; requestAnimationFrame(function() { self.renderResults(); }); },

  init: function() {
    var self = this;
    this.loadSettings();
    this.panels = makePanels($("screen-air"), "air", function() { self.renderResults(); });
    var pop = $("v-sources");
    SOURCES.forEach(function(s) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "pill-btn"; b.setAttribute("data-v", s.id); b.textContent = s.icon + " " + s.name;
      pop.appendChild(b);
    });
    pop.addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setSource(b.getAttribute("data-v")); });
    $("v-source").addEventListener("click", function() { self.pop($("v-sources").hidden); });
    $("v-view").addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setView(b.getAttribute("data-v")); });
    $("v-reset").addEventListener("click", function() { if (self.mode) self.recalibrate("Starting again: keep the camera still…"); });
    $("v-freeze").addEventListener("click", function() { self.freeze(); });
    $("v-go").addEventListener("click", function() { self.start(); });
    $("v-print").addEventListener("click", function() { self.printPattern(); });
    $("v-sens").addEventListener("change", function() { self.setSens($("v-sens").value); });
    $("v-clear").addEventListener("click", function() { self.done = {}; self.best = {}; self.renderResults(); });
    var back = $("v-backcam"), snd = $("v-sound");
    back.checked = this.settings.back; snd.checked = this.settings.sound;
    back.addEventListener("change", function() {
      self.settings.back = back.checked; self.saveSettings();
      if (self.mode && !self.testSource) { self.stop(); stopCamera(); self.start(); }
    });
    snd.addEventListener("change", function() { self.settings.sound = snd.checked; Sounds.enabled = snd.checked; self.saveSettings(); });
    this.renderControls();
    this.status("Start the camera.", "");
    this.renderResults();
  }
};

/* Black → red → orange → yellow → white, for 0…1. */
function heat(t) {
  var stops = [[0, [60, 0, 20]], [0.3, [220, 38, 38]], [0.6, [251, 146, 60]], [0.85, [253, 224, 71]], [1, [255, 255, 240]]];
  for (var i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
    var a = stops[i - 1], b = stops[i], f = (t - a[0]) / (b[0] - a[0]);
    return [0, 1, 2].map(function(c) { return Math.round(a[1][c] + (b[1][c] - a[1][c]) * f); });
  }
  return stops[stops.length - 1][1];
}
function fit(c) {
  var dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return { w: w, h: h, dpr: dpr };
}
