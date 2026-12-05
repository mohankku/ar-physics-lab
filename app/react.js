/* Experiment 17 in the app: reaction time, investigated. A virtual metre
 * ruler hangs between your finger and thumb; at a random moment it drops and
 * you catch it (pinch, with the camera and hand tracker; or tap). How far it
 * fell gives your reaction time (core/reaction.js: d = ½gt²).
 * It's run as an investigation: choose a question (is hearing faster than
 * seeing? does choosing slow you down? …), predict, read the method (what
 * changes, what's measured, what's kept the same), practise, then measure
 * 10 trials of each condition in A B B A order. The results: every trial on
 * a graph, the averages and spread, whether the difference is clear, and a
 * conclusion written from your data, to copy as a lab report. */
import * as R from "../core/reaction.js";
import * as AR from "../core/index.js";
import { PARTS } from "../core/experiment.js";
import { Sounds } from "../lab/sounds.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { startCamera, stopCamera, cameraError } from "./camera.js";

var RULER_M = 1;                         // a metre ruler
var TMAX = R.fallTime(RULER_M);          // it has fallen right through by then (0.45 s)
var SHOW_MS = 1500;                      // how long a trial's result stays up
var PRACTICE = 3;
var COLORS = ["#38bdf8", "#f472b6"];     // condition A, condition B
var SAME = "the same ruler, the same way of catching, a random wait before each drop (so you can't guess), and the conditions taken in turns (A B B A) so practice and tiredness affect both alike";
export var INVESTIGATIONS = [
  { id: "hearsee", icon: "👂", q: "Is hearing faster than seeing?",
    conds: [{ id: "see", label: "Seeing", how: "👁 Watch the ruler: catch it as soon as it moves", mode: "see" },
            { id: "hear", label: "Hearing", how: "👂 The ruler is hidden: catch it as soon as you hear the click", mode: "hear" }],
    change: "how you find out it has dropped: seeing it move, or hearing a click",
    same: "the same hand, " + SAME,
    science: "Your ear's hair cells turn sound into a nerve signal in a few thousandths of a second, while your eye's retina needs chemical changes that take about 20 to 40 ms. So for most people hearing is a little faster: sprint races start with a gun, not a light." },
  { id: "choice", icon: "🚦", q: "Does choosing slow you down?",
    conds: [{ id: "simple", label: "Catch every drop", how: "👁 Catch every drop", mode: "see" },
            { id: "choice", label: "Green only", how: "🚦 Catch it only if it turns GREEN; let red ones fall", mode: "choice" }],
    change: "whether you have to choose (catch every drop, or only green ones)",
    same: "the same hand, " + SAME + ". Only green catches are timed; red drops are there to make you choose",
    science: "With a choice, your brain must see the colour and decide before it tells your hand to move. Franciscus Donders (1868) took the simple reaction away from the choice reaction to time a decision: one of the first measurements of a thought." },
  { id: "hands", icon: "🤚", q: "Is your usual hand faster?",
    conds: [{ id: "usual", label: "Usual hand", how: "✋ Use the hand you write with", mode: "see" },
            { id: "other", label: "Other hand", how: "🤚 Use your OTHER hand", mode: "see" }],
    change: "which hand catches",
    same: "seeing the ruler drop, " + SAME,
    science: "Your usual hand gets much more practice, so its movements are often a little quicker and steadier. But most of a reaction is your brain noticing and deciding, which is the same for both hands, so the difference is often small." },
  { id: "distract", icon: "🔢", q: "Does thinking about something else slow you down?",
    conds: [{ id: "focus", label: "Just watching", how: "👁 Just watch the ruler", mode: "see" },
            { id: "busy", label: "Counting back", how: "🔢 Count backwards in 3s from 100, out loud, while you watch", mode: "see" }],
    change: "whether your brain is busy with something else (counting backwards out loud)",
    same: "the same hand, " + SAME,
    science: "Your attention is limited. When part of your brain is busy counting, noticing the drop and deciding to move take longer. That's why using a phone while crossing a road or driving is dangerous." }
];
var PREDICT = [{ id: "A", text: function(d) { return d.conds[0].label + " will be faster"; } }, { id: "B", text: function(d) { return d.conds[1].label + " will be faster"; } }, { id: "same", text: function() { return "They'll be about the same"; } }];

function ms(t) { return Math.round(t * 1000); }
function invById(id) { return INVESTIGATIONS.filter(function(d) { return d.id === id; })[0]; }

export var Reflex = {
  settings: null, panels: null, mode: null, live: false, raf: 0, tracker: null, loading: false, failed: false,
  phase: "idle", phaseAt: 0, dropAt: 0, dropColor: null, waitUntil: 0, result: null, lm: null, lmAt: 0,
  pinch: null, openFor: 0, inv: null, reports: [], audio: null, rvfc: null,
  testSource: null, testHand: null, rnd: Math.random, _ui: {},

  loadSettings: function() {
    var s = store.get("react", {});
    this.settings = { by: s.by === "pinch" ? "pinch" : "tap", height: s.height > 80 && s.height < 230 ? s.height : 140, trials: [5, 10, 15].indexOf(s.trials) >= 0 ? s.trials : 10, back: s.back === true, sound: s.sound !== false };
    Sounds.enabled = this.settings.sound;
  },
  saveSettings: function() { store.set("react", this.settings); },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id); el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("q-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("q-toast");
    el.textContent = msg; el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 4000);
  },
  usesCamera: function() { return this.mode === "camera"; },
  mirrored: function() { return !this.settings.back && !this.testSource; },

  /* ---- the investigation: question → prediction → method → practice → measure → results ---- */
  choose: function(id) {
    var def = invById(id);
    if (!def) return;
    this.inv = { def: def, pred: null, why: "", n: this.settings.trials, order: R.abbaOrder(this.settings.trials), k: 0, trials: [], practiceLeft: PRACTICE, stage: "predict",
      notCounted: { early: 0, missed: 0 }, red: { letFall: 0, caught: 0 } };
    this.showPlan("predict");
    this.renderResults();
  },
  showPlan: function(step) {
    var inv = this.inv, def = inv.def, self = this;
    $("q-plan").hidden = false; $("q-start").hidden = true;
    $("q-predict").hidden = step !== "predict"; $("q-method").hidden = step !== "method";
    var mine = this.made && PARTS.reaction.inputs[this.made.change.key] && PARTS.reaction.inputs[this.made.change.key].lab === def.id;
    this.setText("q-plan-q", def.icon + " " + (mine ? this.made.question + " (your teacher's experiment)" : def.q));
    if (step === "predict") {
      var box = $("q-predict-opts"); box.textContent = "";
      PREDICT.forEach(function(p) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "pill-btn" + (inv.pred === p.id ? " accent" : ""); b.textContent = p.text(def); b.setAttribute("data-v", p.id);
        b.addEventListener("click", function() { inv.why = $("q-why-in").value; inv.pred = p.id; self.showPlan("predict"); });
        box.appendChild(b);
      });
      $("q-why-in").value = inv.why || "";
      $("q-predict-next").disabled = !inv.pred;
    } else {
      var lst = $("q-method-list"); lst.textContent = "";
      [["What you change", def.change], ["What you measure", "your reaction time: how far the ruler falls before you catch it (time = √(2 × distance ÷ 9.81))"], ["What you keep the same", def.same], ["Trials", PRACTICE + " practice drops (not counted), then " + inv.n + " of each: " + def.conds[0].label + " (A) and " + def.conds[1].label + " (B), in the order A B B A…"]]
        .forEach(function(r) { var li = document.createElement("li"), b = document.createElement("b"); b.textContent = r[0] + ": "; li.appendChild(b); li.appendChild(document.createTextNode(r[1])); lst.appendChild(li); });
      var started = inv.stage !== "predict";
      $("q-method-go").hidden = started; $("q-method-back").hidden = started; $("q-trials-row").hidden = started;
    }
  },
  predicted: function() {
    if (!this.inv || !this.inv.pred) return;
    this.inv.why = $("q-why-in").value.trim();
    this.showPlan("method");
  },
  /* Start measuring: by tap, or with the camera first. */
  go: function() {
    $("q-plan").hidden = true;
    this.inv.stage = "practice";
    if (this.settings.by === "pinch" && this.mode !== "camera") this.startCamera();
    else if (!this.mode) this.begin("tap");
    else this.again();
    this.renderResults();
  },
  /* Which condition this drop is. */
  cond: function() {
    var inv = this.inv;
    if (!inv) return INVESTIGATIONS[0].conds[0];
    if (inv.stage === "practice") return inv.def.conds[(PRACTICE - inv.practiceLeft) % 2];
    return inv.def.conds[inv.order[Math.min(inv.k, inv.order.length - 1)]];
  },
  condIndex: function() { return this.inv ? this.inv.def.conds.indexOf(this.cond()) : 0; },

  /* ---- the hand ---- */
  ensureTracker: function() {
    if (this.tracker || this.loading || this.failed || this.testSource) return;
    var self = this;
    this.loading = true;
    import("../lab/handtrack.js").then(function(m) { return m.loadHandTracker().then(function(l) { self.tracker = new m.HandTracker(l); }); })
      .catch(function() { self.failed = true; self.mode = "tap"; self.toast("The hand tracker couldn't load (offline?). Tap the screen to catch instead.", "warn"); })
      .then(function() { self.loading = false; });
  },
  /* The time a video frame was taken (when the browser tells us), so the camera's own delay isn't counted. */
  watchFrames: function() {
    var v = $("q-video"), self = this;
    if (!v.requestVideoFrameCallback) return;
    var cb = function(now, meta) { self.rvfc = meta && meta.captureTime ? meta.captureTime : null; if (self.live) v.requestVideoFrameCallback(cb); };
    v.requestVideoFrameCallback(cb);
  },
  track: function(now) {
    var lm = null, t = now;
    if (this.testHand) lm = this.testHand;
    else if (this.tracker) {
      try { lm = this.tracker.detect($("q-video"), now); } catch (e) { lm = null; }
      if (this.rvfc && now - this.rvfc > 0 && now - this.rvfc < 250) t = this.rvfc;
    }
    if (lm) { this.lm = lm; this.lmAt = now; } else if (now - this.lmAt > 400) this.lm = null;
    if (!this.lm || !this.pinch) return null;
    return this.pinch.update(AR.pinchOpenness(this.lm, 4 / 3), t);
  },

  /* ---- one drop: ready → wait → fall → result ---- */
  measuring: function() { return !!this.inv && (this.inv.stage === "practice" || this.inv.stage === "measure"); },
  again: function() {
    this.phase = this.measuring() ? "ready" : "idle"; this.phaseAt = performance.now(); this.openFor = 0; this.result = null;
    if (this.pinch) this.pinch.reset();
  },
  arm: function(now) { this.phase = "wait"; this.phaseAt = now; this.waitUntil = now + R.randomWait(this.rnd) * 1000; },
  drop: function(now) {
    this.phase = "fall";
    var c = this.cond();
    this.dropColor = c.mode === "choice" ? (this.rnd() < 0.5 ? "green" : "red") : null;
    this.dropAt = c.mode === "hear" ? this.click(now) : now;
  },
  /* A click, now. Returns when it actually reaches the ears (allowing for the sound system's delay). */
  click: function(now) {
    try {
      if (!this.audio) { var AC = window.AudioContext || window.webkitAudioContext; this.audio = new AC(); }
      var a = this.audio;
      if (a.state === "suspended") a.resume();
      var t0 = a.currentTime + 0.03, o = a.createOscillator(), g = a.createGain();
      o.type = "square"; o.frequency.value = 1800; g.gain.setValueAtTime(0.35, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.05);
      o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + 0.06);
      var lag = ((a.outputLatency || 0) + (a.baseLatency || 0)) * 1000, ts = a.getOutputTimestamp ? a.getOutputTimestamp() : null;
      if (ts && ts.performanceTime) return ts.performanceTime + (t0 - ts.contextTime) * 1000 + lag;
      return now + 30 + lag;
    } catch (e) { return now; }
  },
  /* A catch at time `at` (ms): a pinch or a tap. */
  catchAt: function(at, how) {
    if (!this.measuring()) return;
    if (this.phase === "wait") { this.finish({ kind: "early" }); return; }
    if (this.phase === "ready" && how === "tap" && !this.usesCamera()) { this.arm(performance.now()); return; }
    if (this.phase !== "fall") return;
    var t = (at - this.dropAt) / 1000;
    if (t < 0.06) { this.finish({ kind: "early" }); return; }    // faster than any human: a guess
    if (this.dropColor === "red") { this.finish({ kind: "red", caught: true, t: t }); return; }
    if (t > TMAX) { this.finish({ kind: "missed" }); return; }
    this.finish({ kind: "caught", t: t, d: R.fallDistance(t), how: how });
  },
  finish: function(res) {
    var inv = this.inv, ci = this.condIndex();
    this.phase = "result"; this.phaseAt = performance.now(); this.result = res;
    if (!inv) return;
    var practice = inv.stage === "practice";
    if (res.kind === "caught") {
      Sounds.release();
      if (practice) inv.practiceLeft--;
      else { inv.trials.push({ n: inv.trials.length + 1, cond: ci, t: res.t, d: res.d, how: res.how }); inv.k++; }
    } else if (res.kind === "red") {
      if (!practice) inv.red[res.caught ? "caught" : "letFall"]++;
      this.toast(res.caught ? "That one was red: let red ones fall. (Not timed; noted as a mistake.)" : "Red, let fall: right.", res.caught ? "warn" : "info");
    } else if (res.kind === "early") { if (!practice) inv.notCounted.early++; this.toast("Too soon: it hadn't dropped yet. Not counted; this one again.", "warn"); }
    else if (res.kind === "missed") { if (!practice) inv.notCounted.missed++; this.toast("It fell right through. Not counted; this one again.", "warn"); }
    if (practice && inv.practiceLeft <= 0) { inv.stage = "measure"; this.toast("Practice done. Now the real trials: " + inv.order.length + " to go.", "info"); }
    if (inv.stage === "measure" && inv.k >= inv.order.length) this.complete();
    this.renderResults();
  },
  complete: function() {
    var inv = this.inv;
    inv.stage = "done";
    Sounds.grab();
    inv.report = this.report(inv);
    this.reports = this.reports.filter(function(r) { return r.id !== inv.def.id; }).concat([{ id: inv.def.id, verdict: inv.report.verdict }]);
    this.renderResults();
    var btn = document.querySelector("#screen-react .open-results");
    if (btn) btn.click();
  },

  /* ---- the results: numbers, whether the difference is clear, a conclusion ---- */
  report: function(inv) {
    var def = inv.def, A = def.conds[0], B = def.conds[1];
    var ta = inv.trials.filter(function(t) { return t.cond === 0; }).map(function(t) { return t.t; }), tb = inv.trials.filter(function(t) { return t.cond === 1; }).map(function(t) { return t.t; });
    var c = R.compare(ta, tb);
    var faster = c.diff == null ? null : c.diff > 0 ? A : B, d = c.diff == null ? 0 : Math.abs(ms(c.diff));
    var result = c.diff == null ? "Not enough trials to compare." :
      A.label + ": average " + c.A.mean.toFixed(3) + " s (spread ±" + c.sdA.toFixed(3) + " s). " + B.label + ": average " + c.B.mean.toFixed(3) + " s (spread ±" + c.sdB.toFixed(3) + " s). " +
      (c.clear ? faster.label + " was faster by " + d + " ms: a clear difference, more than twice its uncertainty (±" + ms(c.se) + " ms)."
               : faster.label + " was " + d + " ms faster, but that's within the uncertainty (±" + ms(2 * c.se) + " ms): too close to call. More trials could tell.");
    var verdict, supported;
    if (c.diff == null) { verdict = "—"; supported = null; }
    else if (inv.pred === "same") { supported = !c.clear; verdict = c.clear ? faster.label + " faster" : "about the same"; }
    else { supported = c.clear && faster === (inv.pred === "A" ? A : B); verdict = c.clear ? faster.label + " faster" : "too close to call"; }
    var predText = PREDICT.filter(function(p) { return p.id === inv.pred; })[0].text(def);
    var concl = c.diff == null ? "" : "You predicted: " + predText.toLowerCase() + (inv.why ? " (because " + inv.why.replace(/\.$/, "") + ")" : "") + ". " +
      (supported ? "Your results support your prediction." : c.clear ? "Your results don't support your prediction: " + faster.label.toLowerCase() + " was clearly faster." : "Your results can't show it either way: the difference was within the uncertainty.");
    var fair = [];
    if (inv.notCounted.early || inv.notCounted.missed) fair.push("Not counted and done again: " + inv.notCounted.early + " too soon, " + inv.notCounted.missed + " fell through.");
    if (def.id === "choice") fair.push("Red drops: " + inv.red.letFall + " let fall correctly, " + inv.red.caught + " caught by mistake.");
    fair.push("Your reaction time wobbles from try to try, which is why we take " + inv.n + " of each and compare averages.");
    if (this.mode === "camera") fair.push("The camera and hand tracker add a small delay, but the same to both conditions, so the difference between them is still fair.");
    if (def.id === "hands" || def.id === "distract") fair.push("The app can't check " + (def.id === "hands" ? "which hand you used" : "that you were counting") + ": it trusts you to follow each instruction.");
    var text = ["Question: " + def.q, "Prediction: " + predText + (inv.why ? " (" + inv.why + ")" : ""), "What changed: " + def.change + ".",
      "What was measured: reaction time, from how far the ruler fell (t = √(2d ÷ 9.81)).", "Kept the same: " + def.same + ".",
      "Results: " + result, "Trials (A = " + A.label + ", B = " + B.label + "): " + inv.trials.map(function(t) { return (t.cond ? "B " : "A ") + t.t.toFixed(3) + " s"; }).join(", "),
      "Conclusion: " + concl, "Why: " + def.science, "Fair test: " + fair.join(" ")].join("\n");
    return { cmp: c, result: result, conclusion: concl, verdict: verdict, supported: supported, fair: fair, text: text };
  },
  copyReport: function() {
    var inv = this.inv, self = this;
    if (!inv || !inv.report) return;
    var text = "Reaction time investigation\n\n" + inv.report.text;
    var ok = function() { self.toast("Report copied: paste it into your notes or a document.", "ok"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, function() { self.downloadReport(text); });
    else this.downloadReport(text);
  },
  downloadReport: function(text) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = "reaction-investigation.txt";
    document.body.appendChild(a); a.click(); a.remove();
  },

  /* ---- each frame ---- */
  frame: function(now) {
    var ev = this.usesCamera() ? this.track(now) : null;
    if (this.phase === "ready" && this.usesCamera()) {
      var o = this.lm ? AR.pinchOpenness(this.lm, 4 / 3) : NaN;
      this.openFor = o > 0.6 ? this.openFor + 1 : 0;
      if (this.openFor > 8) this.arm(now);
    } else if (this.phase === "ready" && now - this.phaseAt > 700) this.arm(now);
    else if (this.phase === "wait") {
      if (ev && ev.event === "shut") this.catchAt(ev.at, "pinch");
      else if (now >= this.waitUntil) this.drop(now);
    } else if (this.phase === "fall") {
      if (ev && ev.event === "shut") this.catchAt(ev.at, "pinch");
      else if ((now - this.dropAt) / 1000 > TMAX + 0.05) this.finish(this.dropColor === "red" ? { kind: "red", caught: false } : { kind: "missed" });
    } else if (this.phase === "result" && now - this.phaseAt > SHOW_MS) this.again();
    this.readouts();
    this.draw(now);
  },
  readouts: function() {
    var inv = this.inv, c = this.cond(), msg = "", cls = "";
    $("q-hud").hidden = !this.measuring();
    if (this.measuring()) {
      this.setText("q-hud-n", inv.stage === "practice" ? "Practice " + (PRACTICE - inv.practiceLeft + 1) + " of " + PRACTICE + " (not counted)" : "Trial " + (inv.k + 1) + " of " + inv.order.length + " · " + (this.condIndex() ? "B" : "A"));
      this.setText("q-hud-how", c.how);
      $("q-hud").className = "react-hud cond-" + this.condIndex();
    }
    if (!this.mode) msg = "Choose a question to investigate.";
    else if (inv && inv.stage === "done") msg = "Finished: your results and conclusion are in Results. ⟲ for a new question.";
    else if (!this.measuring()) msg = "Make your prediction, then start.";
    else if (this.phase === "ready") msg = !this.usesCamera() ? "Get ready…" : !this.lm ? (this.loading ? "Loading the hand tracker… (the first time takes a moment)" : "Hold your hand up to the camera, finger and thumb apart, round the bottom of the ruler.") : "Open your finger and thumb wide…";
    else if (this.phase === "wait") { msg = c.how.replace(/^\S+ /, "") + "…"; cls = "ok"; }
    else if (this.phase === "fall") { msg = this.dropColor === "red" ? "Red: let it fall!" : "Catch it!"; cls = "ok"; }
    else if (this.result && this.result.kind === "caught") msg = (inv.stage === "practice" || (inv.stage === "measure" && !inv.trials.length) ? "Practice: " : "Recorded: ") + this.result.t.toFixed(3) + " s (" + (this.result.d * 100).toFixed(1) + " cm).";
    else msg = "Next drop coming…";
    this.status(msg, cls);
  },

  /* ---- drawing ---- */
  draw: function(now) {
    var c = $("q-canvas"), d = fit(c), ctx = c.getContext("2d"), W = c.clientWidth, H = c.clientHeight;
    ctx.setTransform(d.dpr, 0, 0, d.dpr, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#0f172a"); g.addColorStop(1, "#1e293b");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var src = this.testSource || ($("q-video").videoWidth ? $("q-video") : null), lay = null;
    if (this.usesCamera() && src) {
      var sw = src.videoWidth || src.width, sh = src.videoHeight || src.height, k = Math.max(W / sw, H / sh);
      lay = { ox: (W - sw * k) / 2, oy: (H - sh * k) / 2, w: sw * k, h: sh * k };
      ctx.save();
      if (this.mirrored()) { ctx.translate(W, 0); ctx.scale(-1, 1); }
      ctx.globalAlpha = 0.85; ctx.drawImage(src, lay.ox, lay.oy, lay.w, lay.h);
      ctx.restore();
    }
    if (this.measuring()) {
      // The fingers (the ruler's 0 cm mark sits between them), held still while it drops.
      var gap = [W * 0.42, H * 0.5];
      if (this.usesCamera() && lay && this.lm) { var pp = AR.pinchPoint(this.lm); gap = [lay.ox + (this.mirrored() ? 1 - pp.x : pp.x) * lay.w, lay.oy + pp.y * lay.h]; }
      if (this.phase === "wait" || this.phase === "fall" || this.phase === "result") this._gapFixed = this._gapFixed || gap; else this._gapFixed = null;
      var at = this._gapFixed || gap, pxPerM = Math.min(H * 0.82, 900), fallen = 0, cond = this.cond();
      if (this.phase === "fall") fallen = Math.min(RULER_M, R.fallDistance(Math.max(0, (now - this.dropAt) / 1000)));
      else if (this.phase === "result" && this.result) fallen = this.result.kind === "caught" ? this.result.d : this.result.kind === "early" ? 0 : RULER_M;
      var hidden = cond.mode === "hear" && (this.phase === "fall" || this.phase === "wait");
      var color = cond.mode === "choice" && (this.phase === "fall" || this.phase === "result") ? this.dropColor : null;
      if (!hidden) drawRuler(ctx, at[0], at[1] + fallen * pxPerM, pxPerM, color);
      else { ctx.save(); ctx.fillStyle = "rgba(51,65,85,0.95)"; ctx.fillRect(at[0] - 40, 0, 80, at[1] + 30); ctx.fillStyle = "#e2e8f0"; ctx.font = "700 34px system-ui"; ctx.textAlign = "center"; ctx.fillText("👂", at[0], at[1] - 50); ctx.restore(); }
      ctx.save();
      var shut = this.phase === "result" && this.result && this.result.kind === "caught", gw = shut ? 24 : 40;
      ctx.strokeStyle = shut ? "#4ade80" : "#fde68a"; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(at[0] - gw, at[1] - 8); ctx.lineTo(at[0] - gw, at[1] + 8); ctx.moveTo(at[0] + gw, at[1] - 8); ctx.lineTo(at[0] + gw, at[1] + 8); ctx.stroke();
      if (shut) { ctx.fillStyle = "#fff"; ctx.font = "800 30px system-ui"; ctx.textBaseline = "middle"; ctx.fillText(this.result.t.toFixed(3) + " s", at[0] + 56, at[1]); ctx.font = "600 15px system-ui"; ctx.fillStyle = "#cbd5e1"; ctx.fillText((this.result.d * 100).toFixed(1) + " cm", at[0] + 58, at[1] + 26); }
      ctx.restore();
    }
    // The data so far, on a small graph.
    if (this.inv && this.inv.trials.length) { var gw2 = Math.min(260, W * 0.36); drawGraph(ctx, W - gw2 - 12, 70, gw2, 180, this.inv, true); }
  },

  /* ---- results panel ---- */
  renderResults: function() {
    var inv = this.inv, self = this;
    $("q-head").textContent = this.reports.length + " of " + INVESTIGATIONS.length;
    $("q-count").textContent = String(inv ? inv.trials.length : 0);
    $("q-summary").textContent = inv ? inv.def.icon + " " + inv.def.q + (inv.stage === "done" ? "" : " (" + inv.trials.length + " of " + inv.order.length + " trials so far)") : "Choose a question to investigate.";
    var has = !!(inv && inv.trials.length);
    $("q-graph-wrap").hidden = !has;
    if (has) {
      var gc = $("q-graph"), gd = fit(gc), gx = gc.getContext("2d");
      gx.setTransform(gd.dpr, 0, 0, gd.dpr, 0, 0); gx.clearRect(0, 0, gc.clientWidth, gc.clientHeight);
      drawGraph(gx, 0, 0, gc.clientWidth, gc.clientHeight, inv, false);
    }
    var rep = inv && inv.stage === "done" ? inv.report : null;
    $("q-report").hidden = !rep;
    if (rep) {
      this.setText("q-rep-result", rep.result);
      this.setText("q-rep-concl", rep.conclusion);
      this.setText("q-rep-sci", inv.def.science);
      this.setText("q-rep-fair", rep.fair.join(" "));
      var bars = $("q-rep-bars"); bars.textContent = "";
      [0, 1].forEach(function(i) {
        var m = i ? rep.cmp.B.mean : rep.cmp.A.mean, c = inv.def.conds[i];
        if (m == null) return;
        var b = R.breakdown(m * 1000, c.mode, self.settings.height), row = document.createElement("div"), lab = document.createElement("small"), bar = document.createElement("div");
        row.className = "why-row"; lab.textContent = (i ? "B " : "A ") + c.label + ": " + ms(m) + " ms"; bar.className = "why-bar";
        b.parts.forEach(function(p) { var seg = document.createElement("span"); seg.className = "seg-" + p.id; seg.style.width = (100 * p.ms / (m * 1000)).toFixed(1) + "%"; seg.title = p.name + ": " + Math.round(p.ms) + " ms"; bar.appendChild(seg); });
        row.appendChild(lab); row.appendChild(bar); bars.appendChild(row);
      });
    }
    var rows = $("q-rows"); rows.textContent = "";
    (inv ? inv.trials : []).forEach(function(t) {
      var tr = document.createElement("tr");
      [String(t.n), (t.cond ? "B " : "A ") + inv.def.conds[t.cond].label, (t.d * 100).toFixed(1), t.t.toFixed(3)].forEach(function(x) { var td = document.createElement("td"); td.textContent = x; tr.appendChild(td); });
      rows.appendChild(tr);
    });
    $("q-table").hidden = !has;
    var ul = $("q-checks"); ul.textContent = "";
    INVESTIGATIONS.forEach(function(d) {
      var r = self.reports.filter(function(x) { return x.id === d.id; })[0], li = document.createElement("li");
      li.className = r ? "done" : ""; li.textContent = (r ? "✓ " : "○ ") + d.icon + " " + d.q + (r ? " → " + r.verdict : "");
      ul.appendChild(li);
    });
  },

  /* ---- starting and stopping ---- */
  startCamera: function() {
    var self = this;
    this.unlockAudio();
    this.status("Starting the camera…", "");
    startCamera($("q-video"), this.settings.back).then(function() { self.begin("camera"); }, function(err) {
      self.toast(cameraError(err) + " Tap the screen to catch instead.", "warn"); self.begin("tap");
    });
  },
  unlockAudio: function() { Sounds.unlock(); try { if (!this.audio) { var AC = window.AudioContext || window.webkitAudioContext; this.audio = new AC(); } if (this.audio.state === "suspended") this.audio.resume(); } catch (e) {} },
  begin: function(how) {
    this.mode = how;
    this.unlockAudio();
    $("q-start").hidden = true;
    this.pinch = R.makePinch(0.35, 0.6);
    if (how === "camera") { this.ensureTracker(); this.watchFrames(); }
    this.setText("q-goal", how === "camera" ? "Pinch to catch" : "Tap or press space to catch");
    this.again();
    this.run();
  },
  /* ---------- a made experiment: one of this lab's own investigations, checked ---------- */
  investigate: function(desc) {
    var inp = PARTS.reaction.inputs[desc.change.key];
    this.made = desc;
    var note = $("q-start-inv");
    note.textContent = "Your experiment: " + desc.question;
    note.hidden = false;
    if (inp && inp.lab) this.choose(inp.lab);
  },
  newQuestion: function() {
    this.inv = null; this.phase = "idle";
    $("q-plan").hidden = true; $("q-hud").hidden = true; $("q-start").hidden = false;
    this.renderResults();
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
  leave: function() {
    this.stop();
    stopCamera();
    this.mode = null; this.phase = "idle";
    $("q-start").hidden = false; $("q-plan").hidden = true; $("q-hud").hidden = true;
    this.panels.closeSheets();
    this.status("Choose a question to investigate.", "");
  },
  enter: function() { var self = this; requestAnimationFrame(function() { self.renderResults(); }); },

  init: function() {
    var self = this;
    this.loadSettings();
    this.panels = makePanels($("screen-react"), "react", function() { self.renderResults(); });
    var qs = $("q-questions");
    INVESTIGATIONS.forEach(function(d) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "q-question"; b.setAttribute("data-inv", d.id);
      b.textContent = d.icon + " " + d.q;
      b.addEventListener("click", function() { self.choose(d.id); });
      qs.appendChild(b);
    });
    $("q-by").addEventListener("click", function(e) { var b = e.target.closest("button"); if (!b) return; self.settings.by = b.getAttribute("data-v"); self.saveSettings(); self.renderBy(); });
    this.renderBy();
    $("q-predict-next").addEventListener("click", function() { self.predicted(); });
    $("q-method-back").addEventListener("click", function() { self.showPlan("predict"); });
    $("q-method-go").addEventListener("click", function() { self.go(); });
    $("q-plan-x").addEventListener("click", function() { $("q-plan").hidden = true; if (self.inv && self.inv.stage === "predict") { self.inv = null; self.renderResults(); $("q-start").hidden = false; } });
    $("q-trials").value = String(this.settings.trials);
    $("q-trials").addEventListener("change", function() { var n = +$("q-trials").value; self.settings.trials = n; self.saveSettings(); if (self.inv && self.inv.stage === "predict") { self.inv.n = n; self.inv.order = R.abbaOrder(n); self.showPlan("method"); } });
    $("q-new").addEventListener("click", function() { self.newQuestion(); });
    $("q-method-show").addEventListener("click", function() { if (self.inv) self.showPlan("method"); });
    $("q-copy").addEventListener("click", function() { self.copyReport(); });
    // Tap or space to catch (the event's own time: as exact as the screen allows).
    $("q-canvas").addEventListener("pointerdown", function(e) { if (self.mode) self.catchAt(e.timeStamp || performance.now(), "tap"); });
    document.addEventListener("keydown", function(e) {
      if (e.code !== "Space" || !self.mode || $("screen-react").hidden || /INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName || "")) return;
      e.preventDefault(); self.catchAt(e.timeStamp || performance.now(), "tap");
    });
    $("q-height").value = String(this.settings.height);
    $("q-height").addEventListener("change", function() { var v = +$("q-height").value; if (v > 80 && v < 230) { self.settings.height = v; self.saveSettings(); self.renderResults(); } });
    $("q-clear").addEventListener("click", function() { self.reports = []; self.newQuestion(); });
    var back = $("q-backcam"), snd = $("q-sound");
    back.checked = this.settings.back; snd.checked = this.settings.sound;
    back.addEventListener("change", function() { self.settings.back = back.checked; self.saveSettings(); if (self.mode === "camera" && !self.testSource) { stopCamera(); self.startCamera(); } });
    snd.addEventListener("change", function() { self.settings.sound = snd.checked; Sounds.enabled = snd.checked; self.saveSettings(); });
    this.status("Choose a question to investigate.", "");
    this.renderResults();
  },
  renderBy: function() { var by = this.settings.by; $("q-by").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === by)); }); }
};

/* Every trial as a dot, in two columns (A and B), with each one's average (a white line) and spread (a bar, ±1 standard deviation). */
function drawGraph(ctx, x, y, w, h, inv, mini) {
  var def = inv.def, tr = inv.trials, all = tr.map(function(t) { return t.t; });
  var hi = Math.max(0.35, Math.ceil((Math.max.apply(null, all) + 0.02) * 20) / 20);
  var padL = 38, padB = 26, padT = mini ? 24 : 10, gx = x + padL, gw = w - padL - 8, gy = y + padT, gh = h - padT - padB;
  ctx.save();
  if (mini) { ctx.fillStyle = "rgba(2,6,23,0.8)"; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, 12); else ctx.rect(x, y, w, h); ctx.fill(); ctx.fillStyle = "#e2e8f0"; ctx.font = "600 11px system-ui"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText("Your data: reaction time (s)", x + 10, y + 16); }
  var Y = function(t) { return gy + gh - t / hi * gh; };
  ctx.strokeStyle = "rgba(148,163,184,0.35)"; ctx.fillStyle = "#94a3b8"; ctx.font = "11px system-ui"; ctx.lineWidth = 1; ctx.textAlign = "right"; ctx.textBaseline = "middle";
  for (var v = 0; v <= hi + 1e-9; v += 0.1) { ctx.beginPath(); ctx.moveTo(gx, Y(v)); ctx.lineTo(gx + gw, Y(v)); ctx.stroke(); ctx.fillText(v.toFixed(1), gx - 5, Y(v)); }
  [0, 1].forEach(function(ci) {
    var cx = gx + gw * (ci ? 0.72 : 0.28), pts = tr.filter(function(t) { return t.cond === ci; }), st = R.stats(pts.map(function(t) { return t.t; }));
    ctx.fillStyle = COLORS[ci];
    pts.forEach(function(t, i) { var jx = ((i * 37) % 11 - 5) * (gw / 70); ctx.beginPath(); ctx.arc(cx + jx, Y(t.t), mini ? 3.5 : 5, 0, Math.PI * 2); ctx.fill(); });
    if (st.n >= 2) {
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx - gw * 0.14, Y(st.mean)); ctx.lineTo(cx + gw * 0.14, Y(st.mean)); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx + gw * 0.17, Y(st.mean - st.sd)); ctx.lineTo(cx + gw * 0.17, Y(st.mean + st.sd)); ctx.stroke();
    }
    ctx.fillStyle = COLORS[ci]; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.font = (mini ? "600 10px" : "600 12px") + " system-ui";
    ctx.fillText((ci ? "B " : "A ") + def.conds[ci].label + (st.n ? " (" + st.n + ")" : ""), cx, gy + gh + 6);
  });
  ctx.restore();
}
/* A wooden metre ruler, its 0 cm mark at (x, y0), going up, pxPerM pixels a metre. */
function drawRuler(ctx, x, y0, pxPerM, color) {
  var w = 46, top = y0 - pxPerM;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 12;
  ctx.fillStyle = color === "green" ? "#4ade80" : color === "red" ? "#f87171" : "#f5d48b";
  ctx.fillRect(x - w / 2, top, w, pxPerM);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#3f2a12"; ctx.fillStyle = "#3f2a12"; ctx.lineWidth = 1; ctx.font = "600 11px system-ui"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  var step = pxPerM / 100;
  for (var cm = 0; cm <= 100; cm++) {
    var y = y0 - cm * step, L = cm % 10 === 0 ? 18 : cm % 5 === 0 ? 12 : 7;
    if (step < 3 && cm % 5) continue;
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w / 2 + L, y); ctx.stroke();
    if (cm % 10 === 0) ctx.fillText(String(cm), x - w / 2 + 21, y);
  }
  ctx.restore();
}
function fit(c) {
  var dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return { w: w, h: h, dpr: dpr };
}
