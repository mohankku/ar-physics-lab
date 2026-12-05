/* Experiment 16 in the app: your heart and breath. The camera sees your face
 * and chest. Each heartbeat pushes blood into your skin, which then soaks up
 * a little more green light: averaged over your forehead and cheeks, that
 * tiny flicker is your pulse (core/vitals.js). Breathing lifts your chest:
 * followed frame to frame, it's your breathing. Your heart beats on your
 * chest at your own rate and your lungs fill as you breathe (core/anatomy.js),
 * with a live trace like a hospital monitor. Then do 20 star jumps and watch
 * your heart speed up, and slow down again. */
import * as V from "../core/vitals.js";
import * as AN from "../core/anatomy.js";
import { Sounds } from "../lab/sounds.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { startCamera, stopCamera, cameraError } from "./camera.js";
import { makeInvestigation } from "./investigate.js";

var PW = 640;                          // frames are measured at this width
var FS = 30;                           // signals are resampled to 30 a second
var HR_WIN = 10, HR_MIN = 6;           // seconds of face colour used for the heart rate (at least 6)
var BR_WIN = 30, BR_MIN = 15;          // seconds of chest movement for the breathing rate
var HR_OK = 0.33, BR_OK = 0.33;        // how clear a rhythm must be to show it
var JUMPS = 20, FINGER_S = 15;
var CHALLENGES = [
  { id: "rest", icon: "❤️", text: "Measure your resting heart rate" },
  { id: "breath", icon: "🫁", text: "Measure your breathing rate" },
  { id: "finger", icon: "☝️", text: "Check it by feeling your pulse" },
  { id: "jumps", icon: "⭐", text: "Do " + JUMPS + " star jumps" },
  { id: "up", icon: "📈", text: "See your heart speed up after exercise" },
  { id: "recover", icon: "📉", text: "Watch it slow down again" }
];

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export var Pulse = {
  settings: null, panels: null, mode: null, live: false, raf: 0, tracker: null, loading: false, failed: false,
  lm: null, lmAt: 0, skin: [], chest: [], cumY: 0, chestMode: null, prevGray: null, hrSince: 0, lastCalc: 0,
  hr: null, br: null, shownHr: null, phase: 0, lastT: 0, jumps: null, jumpsAt: 0, restHr: null, peak: null, upAt: 0,
  okFor: { hr: 0, br: 0 }, done: {}, rows: [], finger: null, light: null, still: true,
  testSource: null, testPose: null, _ui: {}, _bufs: null,
  made: null, trial: null,   // a made experiment (investigate.js) and where this trial is: jump → rest → measure

  loadSettings: function() {
    var s = store.get("pulse", {});
    this.settings = { back: s.back === true, sound: s.sound !== false, organs: s.organs !== false };
    Sounds.enabled = this.settings.sound;
  },
  saveSettings: function() { store.set("pulse", this.settings); },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id); el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("p-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("p-toast");
    el.textContent = msg; el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 5000);
  },
  mirrored: function() { return !this.settings.back && !this.testSource; },

  /* ---- tracking ---- */
  ensureTracker: function() {
    if (this.tracker || this.loading || this.failed || this.testSource) return;
    var self = this;
    this.loading = true;
    import("../lab/posetrack.js").then(function(m) { return m.loadPoseTracker().then(function(l) { self.tracker = new m.PoseTracker(l); }); })
      .catch(function() { self.failed = true; self.toast("The body tracker couldn't load (offline?).", "warn"); })
      .then(function() { self.loading = false; });
  },
  source: function() {
    if (this.testSource) return { el: this.testSource, w: this.testSource.width, h: this.testSource.height };
    var v = $("p-video");
    return { el: v.videoWidth ? v : null, w: v.videoWidth || 640, h: v.videoHeight || 480 };
  },
  /* Landmarks as fractions of the frame (from the tracker, or the test). */
  landmarks: function(now) {
    if (this.testPose) return this.testPose;
    if (!this.tracker) return null;
    var res = null;
    try { res = this.tracker.detect($("p-video"), now); } catch (e) { res = null; }
    return res;
  },

  /* ---- measuring, every frame ---- */
  measure: function(now) {
    var src = this.source();
    if (!src.el) return;
    var t = now / 1000, ph = Math.round(PW * src.h / src.w), b = this._bufs;
    if (!b || b.h !== ph) {
      var c = document.createElement("canvas"); c.width = PW; c.height = ph;
      b = this._bufs = { c: c, g: c.getContext("2d", { willReadFrequently: true }), h: ph, gray: new Float32Array(PW * ph) };
      this.prevGray = null;
    }
    b.g.drawImage(src.el, 0, 0, PW, ph);
    var raw = this.landmarks(now);
    if (raw && raw.length >= 17) {
      var lm = raw.map(function(p) { return { x: p.x * PW, y: p.y * ph, v: p.visibility == null ? (p.v == null ? 1 : p.v) : p.visibility }; });
      // Moving your head spoils the colour: start the heart measurement again after big moves.
      if (this.lm) {
        var d = Math.hypot(lm[2].x - lm[5].x, lm[2].y - lm[5].y) || 1, mv = Math.hypot(lm[0].x - this.lm[0].x, lm[0].y - this.lm[0].y) / d;
        this.still = mv < 0.12;
        if (mv > 0.25) this.hrSince = t;
      }
      this.lm = lm; this.lmAt = now;
      this.jumps = V.countJumps(this.jumps, lm);
      if (this.jumps.count && this.jumps.count !== this._lastJump) { this._lastJump = this.jumps.count; this.hrSince = t; this.jumpsAt = t; }
    } else if (now - this.lmAt > 700) this.lm = null;
    if (!this.lm) { this.prevGray = null; return; }
    var img = b.g.getImageData(0, 0, PW, ph).data;
    // The skin's colour.
    var pc = V.patchColour(img, PW, ph, V.skinPatches(this.lm));
    if (pc) { this.skin.push({ t: t, v: pc.rgb }); this.light = (pc.rgb[0] + pc.rgb[1] + pc.rgb[2]) / 3; }
    // The chest: how far it moved up or down since the last frame (or, on a plain shirt, the shoulders' height).
    var gray = b.gray;
    for (var i = 0, j = 0; i < PW * ph; i++, j += 4) gray[i] = 0.299 * img[j] + 0.587 * img[j + 1] + 0.114 * img[j + 2];
    var cp = V.chestPatch(this.lm), sh = null;
    if (cp && this.prevGray) sh = V.patchShift(this.prevGray, gray, PW, ph, cp);
    var mode = sh ? "flow" : "shoulders";
    if (mode !== this.chestMode) { this.chestMode = mode; this.chest = []; this.cumY = 0; }
    if (sh) { this.cumY += clamp(sh.dy, -3, 3); this.chest.push({ t: t, v: this.cumY }); }
    else this.chest.push({ t: t, v: (this.lm[11].y + this.lm[12].y) / 2 });
    if (!this.prevGray || this.prevGray.length !== gray.length) this.prevGray = new Float32Array(gray.length);
    this.prevGray.set(gray);
    // Keep the last 40 s.
    while (this.skin.length && this.skin[0].t < t - 40) this.skin.shift();
    while (this.chest.length && this.chest[0].t < t - 40) this.chest.shift();
    if (t - this.lastCalc >= 0.5) { this.lastCalc = t; this.calc(t); }
  },
  /* The rates, from the last few seconds. */
  calc: function(t) {
    var from = Math.max(t - HR_WIN, this.hrSince), sk = this.skin.filter(function(s) { return s.t >= from - 0.1; });
    this.hrSpan = sk.length > 1 ? sk[sk.length - 1].t - sk[0].t : 0;
    if (this.hrSpan >= HR_MIN) {
      var r = V.heartRate(V.resample(sk, FS, sk[0].t, sk[sk.length - 1].t), FS);
      r.ok = r.quality >= HR_OK && this.still;
      this.hr = r;
      if (r.ok) this.shownHr = this.shownHr == null || Math.abs(this.shownHr - r.bpm) > 25 ? r.bpm : this.shownHr + (r.bpm - this.shownHr) * 0.35;
    } else this.hr = null;
    var ch = this.chest.filter(function(s) { return s.t >= t - BR_WIN; });
    this.brSpan = ch.length > 1 ? ch[ch.length - 1].t - ch[0].t : 0;
    if (this.brSpan >= BR_MIN) {
      var b = V.breathRate(V.resample(ch, FS, ch[0].t, ch[ch.length - 1].t), FS);
      b.ok = b.quality >= BR_OK;
      this.br = b;
    } else this.br = null;
  },

  /* ---- the challenges ---- */
  check: function(t, dt) {
    var hr = this.hr, br = this.br, self = this, bpm = this.shownHr;
    this.okFor.hr = hr && hr.ok ? this.okFor.hr + dt : 0;
    this.okFor.br = br && br.ok ? this.okFor.br + dt : 0;
    var exercised = this.jumpsAt && t - this.jumpsAt < 120;
    if (this.okFor.hr > 3 && !exercised && !this.done.rest) {
      this.restHr = Math.round(bpm);
      this.log("Resting");
      this.achieve("rest", "Your resting heart rate: " + this.restHr + " beats a minute. Most children: 70 to 110; adults: 60 to 100.");
    }
    if (this.okFor.br > 3 && !this.done.breath) {
      this.log("Breathing");
      this.achieve("breath", "You breathe " + Math.round(br.perMin) + " times a minute. Each breath, your diaphragm pulls down and your lungs fill.");
    }
    var n = this.jumps ? this.jumps.count : 0;
    if (n >= JUMPS && !this.done.jumps) { this.achieve("jumps", JUMPS + " star jumps! Now stand still, facing the camera, and watch your heart rate."); }
    if (this.done.jumps && !this.done.up && this.okFor.hr > 2) {
      var base = this.restHr || 85;
      if (bpm >= base + 10) {
        this.peak = Math.round(bpm); this.upAt = t;
        this.log("After " + JUMPS + " star jumps");
        this.achieve("up", "Up to " + this.peak + " a minute" + (this.restHr ? " (from " + this.restHr + ")" : "") + ": your muscles need more oxygen, so your heart pumps faster, and you breathe faster too.");
      }
    }
    if (this.done.up && !this.done.recover && this.okFor.hr > 2) {
      if (bpm > this.peak) this.peak = Math.round(bpm);
      if (bpm <= this.peak - 10) {
        this.log(Math.round(t - this.upAt) + " s later");
        this.achieve("recover", "Down to " + Math.round(bpm) + " after " + Math.round(t - this.upAt) + " seconds. The fitter you are, the faster it comes back down.");
      }
    }
    if (this.finger && this.finger.phase === "count" && t >= this.finger.until) {
      this.finger.phase = "ask"; Sounds.grab();
      $("p-finger-count").hidden = true; $("p-finger-ask").hidden = false;
      setTimeout(function() { var inp = $("p-finger-n"); inp.value = ""; try { inp.focus(); } catch (e) {} }, 0);
      self.finger.cam = hr && hr.ok ? Math.round(bpm) : null;
    }
  },
  log: function(when) {
    this.rows.push({ when: when, hr: this.shownHr != null && this.hr && this.hr.ok ? Math.round(this.shownHr) : null, br: this.br && this.br.ok ? Math.round(this.br.perMin) : null });
    this.renderResults();
  },
  achieve: function(id, msg) {
    if (this.done[id]) return;
    this.done[id] = true;
    Sounds.grab();
    this.toast("✓ " + msg, "ok");
    this.renderResults();
  },

  /* ---------- a made experiment: star jumps, a rest, then the pulse ---------- */
  investigate: function(desc) {
    var self = this;
    if (self.made) self.made.close();
    self.madeDesc = desc;
    self.made = makeInvestigation(desc, {
      prefix: "p",
      applyTrial: function(v) { self.applyTrial(v); },
      matches: function() { return true; },
      toast: function(m, k) { self.toast(m, k); },
      status: function(m, c) { self.status(m, c); }
    });
    var note = $("p-start-inv");
    note.textContent = "Your experiment: " + desc.question;
    note.hidden = false;
  },
  stopInvestigation: function() {
    if (this.made) this.made.close();
    this.made = null; this.trial = null;
    $("p-start-inv").hidden = true;
  },
  applyTrial: function(v) {
    var now = (this.lastT || performance.now() / 1000);
    this.trial = { jumps: v.jumps, wait: v.wait, phase: v.jumps ? "jump" : "rest", base: this.jumps ? this.jumps.count : 0, until: now + (v.jumps ? 0 : v.wait > 0 ? v.wait : 5) };
    // With no jumps the rest still lasts the trial's wait (5 s to settle when it has none).
  },
  /* Move the trial along: the jumps counted, the rest timed, then a fresh reading. */
  trialStep: function(t) {
    var tr = this.trial, m = this.made && this.made.state && this.made.target();
    if (!tr || !m) return;
    var measure = this.made && this.madeMeasure();
    if (tr.phase === "jump") {
      if ((this.jumps ? this.jumps.count : 0) - tr.base >= tr.jumps) { tr.phase = "rest"; tr.until = t + tr.wait; Sounds.grab(); }
    } else if (tr.phase === "rest") {
      if (t >= tr.until) { tr.phase = "measure"; tr.from = t; this.hrSince = t; this.chest = []; this.okFor.hr = 0; this.okFor.br = 0; }
    } else if (tr.phase === "measure") {
      var hr = this.hr, br = this.br;
      var ready = measure === "br" ? this.okFor.br > 3 && br && br.ok : this.okFor.hr > 3 && hr && hr.ok;
      if (ready) {
        this.trial = null;
        this.madeSaid = t;
        this.made.run({ hand: null, outputs: { hr: hr && hr.ok ? hr.bpm : NaN, br: br && br.ok ? br.perMin : NaN } });
      }
    }
  },
  madeMeasure: function() { var d = this.made && this.madeDesc; return d ? d.measure : "hr"; },
  trialText: function(t) {
    var tr = this.trial;
    if (!tr || !this.made) return null;
    if (tr.phase === "jump") { var n = Math.max(0, (this.jumps ? this.jumps.count : 0) - tr.base); return { msg: "⭐ Do " + tr.jumps + " star jumps, facing the camera: " + n + " so far.", cls: "" }; }
    if (tr.phase === "rest") return { msg: tr.jumps ? "Now sit still and rest: measuring in " + Math.max(0, Math.ceil(tr.until - t)) + " s." : "Sit still and breathe normally: measuring in " + Math.max(0, Math.ceil(tr.until - t)) + " s.", cls: "" };
    return { msg: "Measuring your " + (this.madeMeasure() === "br" ? "breathing" : "pulse") + ": keep still, facing the camera, with light on your face…", cls: "ok" };
  },

  /* ---- feel your own pulse ---- */
  fingerStart: function() {
    $("p-finger").hidden = false; $("p-finger-intro").hidden = false; $("p-finger-count").hidden = true; $("p-finger-ask").hidden = true;
    this.finger = { phase: "intro" };
  },
  fingerGo: function() {
    this.finger = { phase: "count", until: performance.now() / 1000 + FINGER_S };
    $("p-finger-intro").hidden = true; $("p-finger-count").hidden = false;
    Sounds.grab();
  },
  fingerAnswer: function(n) {
    n = Math.round(+n);
    if (!(n > 3 && n < 80)) { this.toast("Type how many beats you counted in the 15 seconds.", "warn"); return; }
    var f = this.finger || {}, byFinger = n * 60 / FINGER_S, cam = f.cam != null ? f.cam : (this.hr && this.hr.ok ? Math.round(this.shownHr) : null);
    $("p-finger").hidden = true; this.finger = null;
    this.rows.push({ when: "Your finger: " + n + " beats in 15 s", hr: byFinger, br: null, cam: cam });
    var msg = n + " beats in 15 s × 4 = " + byFinger + " a minute.";
    if (cam != null) msg += Math.abs(cam - byFinger) <= 12 ? " The camera said " + cam + ": close! Both measure the same heartbeat." : " The camera said " + cam + ". Counting is tricky: try again, or keep very still for the camera.";
    else msg += " Keep still facing the camera so it can measure too.";
    if (this.done.finger) this.toast("✓ " + msg, "ok"); else this.achieve("finger", msg);
    this.renderResults();
  },
  fingerCancel: function() { $("p-finger").hidden = true; this.finger = null; },

  /* ---- each frame ---- */
  frame: function(now) {
    var t = now / 1000, dt = this.lastT ? clamp(t - this.lastT, 0, 0.2) : 0;
    this.lastT = t;
    this.measure(now);
    if (this.hr && this.hr.ok) this.phase += dt * this.shownHr / 60;
    this.check(t, dt);
    this.trialStep(t);
    this.readouts(t);
    this.draw(t);
  },
  readouts: function(t) {
    if (!this.mode) { this.status("Start the camera.", ""); return; }
    var hr = this.hr, br = this.br, n = this.jumps ? this.jumps.count : 0;
    this.setText("p-hr-n", hr && hr.ok ? String(Math.round(this.shownHr)) : "…");
    this.setText("p-hr-sub", hr && hr.ok ? "beats a minute" : this.lm ? "measuring " + Math.min(HR_MIN, Math.floor(this.hrSpan || 0)) + " of " + HR_MIN + " s" : "find your face");
    this.setText("p-br-n", br && br.ok ? String(Math.round(br.perMin)) : "…");
    this.setText("p-br-sub", br && br.ok ? "breaths a minute" : this.lm ? "measuring " + Math.min(BR_MIN, Math.floor(this.brSpan || 0)) + " of " + BR_MIN + " s" : "");
    $("p-jumps").hidden = !n; this.setText("p-jumps-n", String(n));
    var msg, cls = "";
    if (!this.lm) {
      if (this.loading) msg = "Loading the body tracker… (the first time takes a moment)";
      else if (this.failed) msg = "The body tracker couldn't load. Check the internet connection and try again.";
      else msg = "Sit facing the camera, about an arm's length away, with your face and shoulders in view.";
    } else if (this.light != null && this.light < 55) { msg = "Too dark to see your pulse: face a window or a lamp."; cls = "warn"; }
    else if (!this.still) { msg = "Keep your head still for a few seconds…"; cls = "warn"; }
    else if (!hr) msg = "Measuring your heartbeat: keep still and breathe normally…";
    else if (!hr.ok) msg = "Still measuring… keep still, with light on your face.";
    else { msg = "Your heart: " + Math.round(this.shownHr) + " a minute" + (br && br.ok ? " · breathing: " + Math.round(br.perMin) + " a minute" : "") + (this.done.jumps ? "" : ". Now try " + JUMPS + " star jumps!"); cls = "ok"; }
    if (n && t - this.jumpsAt < 1.5 && n < JUMPS) { msg = "⭐ " + n + " of " + JUMPS + " star jumps"; cls = "ok"; }
    var tm = this.trialText(t);
    if (tm) { msg = tm.msg; cls = tm.cls; }
    if (this.made && t - (this.madeSaid || -1e9) < 3) return;
    this.status(msg, cls);
  },

  /* ---- drawing ---- */
  toScreen: function(lay, p) { return [lay.ox + (this.mirrored() ? PW - p.x : p.x) * lay.k, lay.oy + p.y * lay.k]; },
  draw: function(t) {
    var c = $("p-canvas"), d = fit(c), ctx = c.getContext("2d"), b = this._bufs, self = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#020617"; ctx.fillRect(0, 0, d.w, d.h);
    if (!b) return;
    ctx.setTransform(d.dpr, 0, 0, d.dpr, 0, 0);
    var W = c.clientWidth, H = c.clientHeight, k = Math.max(W / PW, H / b.h), lay = { k: k, ox: (W - PW * k) / 2, oy: (H - b.h * k) / 2 };
    ctx.save();
    if (this.mirrored()) { ctx.translate(W, 0); ctx.scale(-1, 1); ctx.drawImage(b.c, W - lay.ox - PW * k, lay.oy, PW * k, b.h * k); }
    else ctx.drawImage(b.c, lay.ox, lay.oy, PW * k, b.h * k);
    ctx.restore();
    if (this.lm) {
      var lm = this.lm.map(function(p) { var q = self.toScreen(lay, p); return { x: q[0], y: q[1], v: p.v }; });
      // Where it looks: the skin patches.
      ctx.save(); ctx.strokeStyle = "rgba(74,222,128,0.7)"; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
      V.skinPatches(this.lm).forEach(function(p) { var a = self.toScreen(lay, { x: p.x, y: p.y }), z = self.toScreen(lay, { x: p.x + p.w, y: p.y + p.h }); ctx.strokeRect(Math.min(a[0], z[0]), a[1], Math.abs(z[0] - a[0]), z[1] - a[1]); });
      ctx.restore();
      // The heart, beating with yours, and the lungs, breathing with you.
      if (this.settings.organs) {
        var ph = this.phase % 1, beat = this.hr && this.hr.ok ? Math.pow(Math.max(0, Math.cos(ph * 2 * Math.PI)), 6) : 0;
        var breath = 0;
        if (this.br && this.br.wave && this.br.wave.length) {
          var wv = this.br.wave, sd = V.std(wv) || 1, last = wv[wv.length - 1] / sd;
          breath = clamp(this.chestMode === "flow" ? -last : -last, -1, 1);
        }
        this.breath = breath; this.beat = beat;
        var items = AN.bodyShapes("chest", "organs", lm, null, { beat: beat, breath: breath }).filter(function(it) { return it.group === "heart" || it.group === "lungs" || it.id === "trachea" || it.id === "diaphragm"; });
        ctx.save();
        var reg = AN.region("chest", lm, null);
        if (typeof ctx.filter === "string") ctx.filter = "blur(16px)";
        ctx.fillStyle = "rgba(10,6,20,0.45)"; reg.forEach(function(r) { path(ctx, r); ctx.fill(); });
        ctx.restore();
        items.forEach(function(it) { drawItem(ctx, it); });
      }
    }
    this.drawTrace(ctx, W, H);
  },
  /* The monitor: the last 6 s of pulse (green) and 20 s of breathing (blue). */
  drawTrace: function(ctx, W, H) {
    var w = Math.min(560, W - 24), h = 74, x = (W - w) / 2, y = H - h - 10;
    ctx.save();
    ctx.fillStyle = "rgba(2,6,23,0.72)"; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, 12); else ctx.rect(x, y, w, h); ctx.fill();
    var plot = function(wave, secs, color, top, hh) {
      if (!wave || wave.length < 4) return;
      var n = Math.min(wave.length, Math.round(secs * FS)), seg = wave.slice(wave.length - n), sd = V.std(seg) || 1, m = V.mean(seg);
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
      seg.forEach(function(v, i) { var px = x + 10 + (w - 20) * i / (n - 1), py = top + hh / 2 - clamp((v - m) / sd, -2.2, 2.2) / 2.2 * hh / 2; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      ctx.stroke();
    };
    ctx.font = "600 11px system-ui, sans-serif"; ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText("pulse", x + 10, y + 13); ctx.fillText("breathing", x + 10, y + h - 6);
    // The pulse, smoothed for the eye (a 5-sample average, slow drift taken away): the measuring uses the raw signal.
    if (this.hr && this.hr.wave) {
      var raw = V.detrend(this.hr.wave, Math.round(FS * 1.5)), sm = raw.map(function(v, i) { var s0 = 0, n0 = 0; for (var k = Math.max(0, i - 2); k <= Math.min(raw.length - 1, i + 2); k++) { s0 += raw[k]; n0++; } return s0 / n0; });
      plot(sm.map(function(v) { return -v; }), 6, this.hr.ok ? "#4ade80" : "rgba(74,222,128,0.4)", y + 6, 36);
    }
    if (this.br && this.br.wave) { var bw = this.br.wave.map(function(v) { return -v; }); plot(bw, 20, this.br.ok ? "#60a5fa" : "rgba(96,165,250,0.4)", y + 42, 26); }
    ctx.restore();
  },

  /* ---- results ---- */
  renderResults: function() {
    var self = this, n = CHALLENGES.filter(function(c) { return self.done[c.id]; }).length;
    $("p-head").textContent = n + " of " + CHALLENGES.length;
    $("p-count").textContent = String(this.rows.length);
    var ul = $("p-checks"); ul.textContent = "";
    CHALLENGES.forEach(function(c) {
      var li = document.createElement("li"), ok = !!self.done[c.id];
      li.className = ok ? "done" : ""; li.textContent = (ok ? "✓ " : "○ ") + c.icon + " " + c.text;
      ul.appendChild(li);
    });
    var rows = $("p-rows"); rows.textContent = "";
    this.rows.forEach(function(r) {
      var tr = document.createElement("tr");
      [r.when, r.hr != null ? r.hr + (r.cam != null ? " (camera " + r.cam + ")" : "") : "–", r.br != null ? String(r.br) : "–"].forEach(function(t) { var td = document.createElement("td"); td.textContent = t; tr.appendChild(td); });
      rows.appendChild(tr);
    });
    $("p-summary").textContent = this.restHr ? "Resting heart rate: " + this.restHr + " a minute." + (this.peak ? " After exercise: " + this.peak + "." : "")
      : "Sit facing the camera in good light and keep still: your heart rate shows in about 10 seconds.";
  },

  /* ---- starting and stopping ---- */
  start: function() {
    var self = this;
    Sounds.unlock();
    $("p-go").disabled = true;
    this.status("Starting the camera…", "");
    startCamera($("p-video"), this.settings.back).then(function() { self.begin(); }, function(err) {
      self.status(cameraError(err), "err"); $("p-note").textContent = cameraError(err);
    }).then(function() { $("p-go").disabled = false; });
  },
  begin: function() {
    this.mode = "live";
    $("p-start").hidden = true;
    $("p-hud").hidden = false;
    this.reset();
    this.ensureTracker();
    this.toast("Sit facing the camera, keep still and breathe normally.", "info");
    this.run();
  },
  reset: function() { this.skin = []; this.chest = []; this.cumY = 0; this.chestMode = null; this.prevGray = null; this.hr = null; this.br = null; this.shownHr = null; this.hrSince = 0; this.lastCalc = 0; this.lm = null; this._bufs = null; },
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
  leave: function() {
    this.stop();
    stopCamera();
    this.mode = null;
    $("p-start").hidden = false; $("p-hud").hidden = true; $("p-finger").hidden = true;
    this.panels.closeSheets();
    this.status("Start the camera.", "");
    var c = $("p-canvas"), d = fit(c); c.getContext("2d").clearRect(0, 0, d.w, d.h);
  },
  enter: function() { var self = this; requestAnimationFrame(function() { self.renderResults(); }); },

  init: function() {
    var self = this;
    this.loadSettings();
    this.panels = makePanels($("screen-pulse"), "pulse", function() { self.renderResults(); });
    $("p-inv-x").addEventListener("click", function() { self.stopInvestigation(); });
    $("p-go").addEventListener("click", function() { self.start(); });
    $("p-finger-btn").addEventListener("click", function() { self.fingerStart(); });
    $("p-finger-go").addEventListener("click", function() { self.fingerGo(); });
    $("p-finger-ok").addEventListener("click", function() { self.fingerAnswer($("p-finger-n").value); });
    $("p-finger-n").addEventListener("keydown", function(e) { if (e.key === "Enter") self.fingerAnswer($("p-finger-n").value); });
    $("p-finger-x").addEventListener("click", function() { self.fingerCancel(); });
    $("p-organs").addEventListener("click", function() { self.settings.organs = !self.settings.organs; self.saveSettings(); $("p-organs").setAttribute("aria-pressed", String(self.settings.organs)); $("p-organs").classList.toggle("accent", self.settings.organs); });
    $("p-organs").setAttribute("aria-pressed", String(this.settings.organs)); $("p-organs").classList.toggle("accent", this.settings.organs);
    $("p-clear").addEventListener("click", function() { self.done = {}; self.rows = []; self.restHr = null; self.peak = null; self.jumps = null; self.jumpsAt = 0; self._lastJump = 0; self.renderResults(); });
    var back = $("p-backcam"), snd = $("p-sound");
    back.checked = this.settings.back; snd.checked = this.settings.sound;
    back.addEventListener("change", function() {
      self.settings.back = back.checked; self.saveSettings();
      if (self.mode && !self.testSource) { self.stop(); stopCamera(); self.start(); }
    });
    snd.addEventListener("change", function() { self.settings.sound = snd.checked; Sounds.enabled = snd.checked; self.saveSettings(); });
    // The finger countdown.
    setInterval(function() { if (self.finger && self.finger.phase === "count") $("p-finger-left").textContent = String(Math.max(0, Math.ceil(self.finger.until - performance.now() / 1000))); }, 200);
    this.status("Start the camera.", "");
    this.renderResults();
  }
};

/* ---- canvas helpers ---- */
function fit(c) {
  var dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return { w: w, h: h, dpr: dpr };
}
function path(ctx, pts) { ctx.beginPath(); pts.forEach(function(p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); }
function line(ctx, pts) { ctx.beginPath(); pts.forEach(function(p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); }
function drawItem(ctx, it) {
  ctx.save();
  ctx.globalAlpha = it.alpha; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.fillStyle = it.fill;
  it.polys.forEach(function(p) { path(ctx, p); ctx.fill(); });
  ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1.2;
  it.polys.forEach(function(p) { path(ctx, p); ctx.stroke(); });
  it.lines.forEach(function(l) { ctx.strokeStyle = l.color || it.fill; ctx.lineWidth = Math.max(1, l.w); line(ctx, l.pts); ctx.stroke(); });
  ctx.restore();
}
