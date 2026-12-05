/* Experiment 21 in the app: see your sound. The microphone hears you; the
 * camera finds your mouth (the body tracker). Your sound comes out of your
 * mouth as rings one real wavelength apart, life-size (scaled from the width
 * of your head), slowed down so you can watch them. Along the bottom, the
 * wave itself, like an oscilloscope: taller when louder, more waves when
 * higher. Hold a steady note and it's measured (core/sound.js).
 * Three investigations, each question → prediction → method → trials →
 * graph → conclusion → lab report: does a louder sound change the pitch?
 * (tap a glass soft and hard); does a higher note make shorter waves? (sing
 * or whistle); does a shorter tube make a higher note? (straws, which also
 * gives the speed of sound). */
import * as SD from "../core/sound.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { startCamera, stopCamera, cameraError } from "./camera.js";
import { makeInvestigation } from "./investigate.js";

var N = 2048;                // samples looked at each frame (43 ms at 48 kHz)
var TRACE_MS = 20;           // the trace along the bottom shows 20 ms
var GAIN = 3;                // how tall the trace is drawn (fixed, so louder really is taller)
var SLOW = 0.35;             // the rings move at 35 cm/s: sound slowed down about 1000 times
var LEVEL_NAMES = { quiet: "softly", medium: "medium", loud: "hard" };
var LEVEL_COL = { quiet: "#38bdf8", medium: "#a78bfa", loud: "#f472b6" };
var GOLD = "#fbbf24";
var SIM = { r: 0.003, min: 3, max: 30, dur: 1100 };   // simulated straws: 6 mm wide, 3 to 30 cm, blown for 1.1 s

export var INVESTIGATIONS = [
  { id: "loud", icon: "🔊", q: "Does a louder sound change the pitch?",
    predict: [{ id: "higher", text: "Louder makes it higher" }, { id: "lower", text: "Louder makes it lower" }, { id: "same", text: "The pitch stays the same" }],
    change: "how hard you tap (or pluck): softly, medium, hard",
    measure: "the pitch (waves a second, in hertz) and how tall the waves are",
    same: "the same glass, mug or string, tapped in the same spot with the same spoon, the same distance from the microphone",
    trials: "6 notes, in the order soft, medium, hard, hard, medium, soft, so getting used to it affects every loudness alike. A note is caught when it rings clearly for a quarter of a second",
    order: ["quiet", "medium", "loud", "loud", "medium", "quiet"], need: 0.25,
    how: "Tap a glass or mug with a spoon (or pluck a guitar string)",
    science: "How loud a sound is depends on how far the air is pushed back and forth: the height of the wave. Its pitch depends on how many times a second it's pushed: the frequency. They're separate. A glass rings at a note set by its size, its shape and the water in it, however hard you tap it; a piano key gives the same note pressed softly or hard." },
  { id: "pitch", icon: "🎵", q: "Does a higher note make shorter waves?",
    predict: [{ id: "shorter", text: "Higher notes make shorter waves" }, { id: "longer", text: "Higher notes make longer waves" }, { id: "same", text: "The waves are the same length" }],
    change: "how high you sing, hum or whistle",
    measure: "the pitch (waves a second) and the time one wave takes. Its length in the air is how far sound goes in that time (343 m/s at 20 °C)",
    same: "the same voice (or whistle), the same distance from the microphone",
    trials: "at least 5 different notes, held steady for half a second each, the lowest and highest at least 8 semitones apart (do to la)", need: 0.5, min: 5, span: 8,
    how: "Sing, hum or whistle a steady note",
    science: "Every sound goes through the air at the same speed, about 343 m/s at 20 °C, high or low (otherwise music from far away would arrive jumbled). A higher note sends more waves each second, so each one must be shorter: wavelength = speed ÷ frequency. A man's low voice (110 Hz) makes waves about 3 m long; a whistle (2000 Hz) about 17 cm." },
  { id: "tube", icon: "🥤", q: "Does a shorter tube make a higher note?",
    predict: [{ id: "higher", text: "Shorter tubes make higher notes" }, { id: "lower", text: "Shorter tubes make lower notes" }, { id: "same", text: "The length makes no difference" }],
    change: "the length of the tube (cut drinking straws to different lengths, or put different amounts of water in a bottle)",
    measure: "the note (hertz) and the length of air in the tube, with a ruler (cm)",
    same: "tubes of the same width, closed at the bottom (tape, or a fingertip), blown gently across the top the same way",
    trials: "at least 4 lengths, the longest at least 1.5 times the shortest (for example straws of 20, 15, 10 and 7 cm). After each note, type its length. No straws? 🧪 Simulated straws: cut them on the screen and tap to blow", need: 0.35, min: 4,
    how: "Blow gently across the top of a straw closed at the bottom",
    science: "Blowing across the tube makes the air inside bounce up and down. A tube closed at the bottom fits a quarter of a wave (Daniel Bernoulli, 1762), so the wave is about 4 times as long as the tube, plus a little at the open top (Rayleigh's end correction). A shorter tube gives a shorter wave, so a higher note: speed of sound = frequency × 4 × length. That's how pan pipes, organ pipes and a bottle with water work." }
];
function invById(id) { return INVESTIGATIONS.filter(function(d) { return d.id === id; })[0]; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function fmtLen(m) { return m >= 1 ? m.toFixed(2) + " m" : (m * 100).toFixed(m < 0.1 ? 1 : 0) + " cm"; }
function hz(f) { return f >= 1000 ? (f / 1000).toFixed(2) + " kHz" : Math.round(f) + " Hz"; }

export var Wave = {
  settings: null, panels: null, mode: null, live: false, raf: 0, testing: false,
  audio: null, analyser: null, stream: null, abuf: null, sr: 48000, micOK: false,
  tracker: null, loading: false, failed: false, lm: null, lmAt: 0,
  hold: null, progress: 0, cur: null, shown: [], ringPhase: 0, lastNow: 0, flash: null,
  inv: null, reports: [], free: [], pending: null,
  testSignal: null, testPose: null, testPhase: 0, _ui: {},
  made: null,            // a made experiment being run (investigate.js); this.inv is the lab's own investigations
  simW: 0.006,           // the simulated straws' width (m)
  sim: false, straws: [24, 18, 14, 10, 7], blowing: null, simSignal: null, drag: null, out: null,

  loadSettings: function() {
    var s = store.get("sound", {});
    this.settings = { by: s.by === "mic" ? "mic" : "camera", back: s.back === true, temp: s.temp > -30 && s.temp < 50 ? s.temp : 20, head: s.head > 8 && s.head < 25 ? s.head : 15, rings: s.rings !== false };
  },
  saveSettings: function() { store.set("sound", this.settings); },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id); el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("sd-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("sd-toast");
    el.textContent = msg; el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 4000);
  },
  v: function() { return SD.speedOfSound(this.settings.temp); },
  mirrored: function() { return !this.settings.back; },

  /* ---- the investigation ---- */
  choose: function(id) {
    if (id === "listen") { this.inv = null; $("sd-start").hidden = true; this.begin(); this.renderResults(); return; }
    var def = invById(id);
    if (!def) return;
    this.inv = { def: def, pred: null, why: "", stage: "predict", trials: [], notCounted: [] };
    this.showPlan("predict");
    this.renderResults();
  },
  showPlan: function(step) {
    var inv = this.inv, def = inv.def, self = this;
    $("sd-plan").hidden = false; $("sd-start").hidden = true;
    $("sd-predict").hidden = step !== "predict"; $("sd-method").hidden = step !== "method";
    this.setText("sd-plan-q", def.icon + " " + def.q);
    if (step === "predict") {
      var box = $("sd-predict-opts"); box.textContent = "";
      def.predict.forEach(function(p) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "pill-btn" + (inv.pred === p.id ? " accent" : ""); b.textContent = p.text; b.setAttribute("data-v", p.id);
        b.addEventListener("click", function() { inv.why = $("sd-why-in").value; inv.pred = p.id; self.showPlan("predict"); });
        box.appendChild(b);
      });
      $("sd-why-in").value = inv.why || "";
      $("sd-predict-next").disabled = !inv.pred;
    } else {
      var lst = $("sd-method-list"); lst.textContent = "";
      [["What you change", def.change], ["What you measure", def.measure], ["What you keep the same", def.same], ["Trials", def.trials]]
        .forEach(function(r) { var li = document.createElement("li"), b = document.createElement("b"); b.textContent = r[0] + ": "; li.appendChild(b); li.appendChild(document.createTextNode(r[1] + ".")); lst.appendChild(li); });
      var started = inv.stage !== "predict";
      $("sd-method-go").hidden = started; $("sd-method-back").hidden = started;
    }
  },
  predicted: function() { if (!this.inv || !this.inv.pred) return; this.inv.why = $("sd-why-in").value.trim(); this.showPlan("method"); },
  go: function() {
    $("sd-plan").hidden = true;
    this.inv.stage = "measure";
    this.hold.setNeed(this.inv.def.need);
    this.hold.reset();
    this.begin();
    this.renderResults();
  },
  /* What to do next, for the HUD and the status line. */
  nextStep: function() {
    var inv = this.inv;
    if (!inv || inv.stage !== "measure") return "";
    var def = inv.def, tr = inv.trials;
    if (def.id === "loud") { var lv = def.order[tr.length]; return "Tap it " + LEVEL_NAMES[lv].toUpperCase() + (tr.length ? " (the same glass, the same spot)" : ""); }
    if (def.id === "pitch") {
      var fs = tr.map(function(t) { return t.f; }), span = fs.length > 1 ? SD.semitones(Math.min.apply(null, fs), Math.max.apply(null, fs)) : 0;
      if (tr.length < def.min) return (tr.length ? "Another note, higher or lower" : "Start with a low note") + " (" + tr.length + " of " + def.min + ")";
      return "Notes so far are " + Math.round(span) + " semitones apart: go lower or higher (" + def.span + " needed)";
    }
    if (this.pending) return "Type the length of that tube";
    if (this.sim && !tr.length) return "🧪 Tap a straw to blow across it. Drag its top to cut it";
    var Ls = tr.map(function(t) { return t.L; }), n = distinct(Ls, 0.005);
    if (n < def.min) return (tr.length ? "Now a different length" : "Start with your longest tube") + " (" + n + " of " + def.min + " lengths)";
    return "Lengths so far go from " + (Math.min.apply(null, Ls) * 100).toFixed(1) + " to " + (Math.max.apply(null, Ls) * 100).toFixed(1) + " cm: try a much shorter or longer one";
  },
  /* A steady note was heard. */
  captured: function(note) {
    var v = this.v(), t = { f: note.f, amp: note.amp, db: SD.dbfs(note.amp), lambda: v / note.f, note: SD.noteName(note.f).name };
    this.flash = { at: performance.now(), f: note.f };
    var b = this.blowing;
    if (b && performance.now() - b.at < SIM.dur + 400) { t.L = b.L / 100; t.sim = true; }
    if (this.made && this.made.target()) {
      if (!t.sim) { this.toast("That was a sound from the microphone: for this experiment, tap the straw to blow across it.", "info"); return null; }
      this.made.run({ hand: t.L, outputs: { f: t.f, wavelength: t.lambda } });
      this.blowing = null;
      this.madeSaid = performance.now();   // keep what the experiment said (counted, or why not) on the status line a while
      return t;
    }
    var inv = this.inv;
    if (!inv || inv.stage !== "measure") {
      this.free = this.free.concat([t]).slice(-30);
      this.toast("♪ " + hz(t.f) + " (" + t.note + ")" + (t.sim ? " from a " + (t.L * 100).toFixed(1) + " cm straw" : "") + ": one wave is " + fmtLen(t.lambda) + " long", "ok");
      this.renderResults();
      return t;
    }
    var def = inv.def, tr = inv.trials, self = this;
    if (def.id === "loud") {
      var lv = def.order[tr.length];
      if (tr.length && Math.abs(SD.semitones(tr[0].f, t.f)) > 1.5) return this.reject(t, "That's a different note from your first (" + tr[0].note + " vs " + t.note + "): use the same glass and tap the same spot.");
      var order = ["quiet", "medium", "loud"], li = order.indexOf(lv), mean = function(l) { var a = tr.filter(function(x) { return x.level === l; }); return a.length ? a.reduce(function(s, x) { return s + x.amp; }, 0) / a.length : null; };
      for (var j = 0; j < 3; j++) {
        var m = mean(order[j]);
        if (m == null || j === li) continue;
        if (j < li && t.amp < m * 1.2) return this.reject(t, "That wasn't louder than your " + LEVEL_NAMES[order[j]] + " taps: tap " + LEVEL_NAMES[lv] + ".");
        if (j > li && t.amp > m / 1.2) return this.reject(t, "That wasn't quieter than your " + LEVEL_NAMES[order[j]] + " taps: tap " + LEVEL_NAMES[lv] + ".");
      }
      t.level = lv;
    } else if (def.id === "pitch") {
      var near = tr.filter(function(x) { return Math.abs(SD.semitones(x.f, t.f)) < 0.7; })[0];
      if (near) return this.reject(t, "You've done that note (" + near.note + ") already: try a higher or lower one.");
    } else if (def.id === "tube" && t.sim && tr.some(function(x) { return x.sim && Math.abs(x.L - t.L) < 0.001; })) {
      this.toast("You've blown the " + (t.L * 100).toFixed(1) + " cm straw already: a simulation gives exactly the same note every time. Cut it to a new length.", "info");
      return null;
    } else if (def.id === "tube" && !t.sim) {
      this.pending = t;
      this.askLength(t);
      this.renderHud();
      return t;
    }
    this.addTrial(t);
    return t;
  },
  reject: function(t, why) {
    this.inv.notCounted.push(why);
    this.toast("Not counted. " + why, "warn");
    return null;
  },
  addTrial: function(t) {
    var inv = this.inv;
    t.n = inv.trials.length + 1;
    inv.trials.push(t);
    this.toast("✓ Trial " + t.n + ": " + hz(t.f) + (t.level ? ", tapped " + LEVEL_NAMES[t.level] : "") + (t.L ? ", " + (t.L * 100).toFixed(1) + " cm" + (t.sim ? " (simulated)" : "") : ""), "ok");
    if (this.isDone()) this.complete(); else this.renderResults();
    this.renderHud();
  },
  isDone: function() {
    var inv = this.inv, def = inv.def, tr = inv.trials;
    if (def.id === "loud") return tr.length >= def.order.length;
    if (def.id === "pitch") { if (tr.length < def.min) return false; var fs = tr.map(function(t) { return t.f; }); return SD.semitones(Math.min.apply(null, fs), Math.max.apply(null, fs)) >= def.span; }
    var Ls = tr.map(function(t) { return t.L; });
    return distinct(Ls, 0.005) >= def.min && Math.max.apply(null, Ls) >= 1.5 * Math.min.apply(null, Ls);
  },
  /* The tube question: how long was that tube? */
  askLength: function(t) {
    $("sd-len").hidden = false;
    this.setText("sd-len-q", "♪ " + hz(t.f) + ". How long is the air in this tube?");
    var inp = $("sd-len-in"); inp.value = "";
    if (!this.testing) setTimeout(function() { inp.focus(); }, 50);
  },
  saveLength: function(cm) {
    var t = this.pending;
    if (!t) return null;
    cm = +cm;
    if (!(cm >= 1 && cm <= 200)) { this.toast("Type the length in centimetres (1 to 200)", "warn"); return null; }
    t.L = cm / 100;
    this.pending = null; $("sd-len").hidden = true;
    this.hold.reset();
    this.addTrial(t);
    return t;
  },
  skipLength: function() { this.pending = null; $("sd-len").hidden = true; this.hold.reset(); this.renderHud(); },
  complete: function() {
    var inv = this.inv;
    inv.stage = "done";
    inv.report = this.report(inv);
    this.reports = this.reports.filter(function(r) { return r.id !== inv.def.id; }).concat([{ id: inv.def.id, verdict: inv.report.verdict }]);
    this.renderResults(); this.renderHud();
    var btn = document.querySelector("#screen-sound .open-results");
    if (btn) btn.click();
  },

  /* ---- the results, a conclusion, and a lab report ---- */
  report: function(inv) {
    var def = inv.def, tr = inv.trials, v = this.v(), result, verdict, fair = [];
    var mean = function(a) { return a.reduce(function(s, x) { return s + x; }, 0) / a.length; };
    if (def.id === "loud") {
      var by = function(l, k) { return mean(tr.filter(function(t) { return t.level === l; }).map(function(t) { return t[k]; })); };
      var fq = by("quiet", "f"), fl = by("loud", "f"), aq = by("quiet", "amp"), al = by("loud", "amp"), dp = 100 * (fl - fq) / fq, cents = Math.round(100 * SD.semitones(fq, fl));
      var same = Math.abs(dp) < 2;
      verdict = same ? "the same pitch" : dp > 0 ? "louder was higher" : "louder was lower";
      result = "Soft taps: " + fq.toFixed(1) + " Hz on average. Hard taps: " + fl.toFixed(1) + " Hz, with waves " + (al / aq).toFixed(1) + " times taller (" + Math.round(SD.dbfs(al) - SD.dbfs(aq)) + " dB louder). The pitch changed by " + Math.abs(dp).toFixed(1) + "% (" + Math.abs(cents) + " cents; 100 cents is one semitone): " + (same ? "too small to hear, the same note." : "a real change.");
      inv.answer = same ? "same" : dp > 0 ? "higher" : "lower";
      if (al / aq < 2) fair.push("Your hard taps were less than twice as tall as your soft ones: a bigger difference would test it better.");
    } else if (def.id === "pitch") {
      var s = tr.slice().sort(function(a, b) { return a.f - b.f; }), lo = s[0], hi = s[s.length - 1];
      verdict = "higher notes, shorter waves"; inv.answer = "shorter";
      result = "Lowest: " + hz(lo.f) + " (" + lo.note + "): one wave took " + (1000 / lo.f).toFixed(1) + " ms, and is " + fmtLen(lo.lambda) + " long. Highest: " + hz(hi.f) + " (" + hi.note + "): " + (1000 / hi.f).toFixed(1) + " ms, " + fmtLen(hi.lambda) + ". " + (hi.f / lo.f).toFixed(1) + " times the pitch, " + (hi.f / lo.f).toFixed(1) + " times shorter waves: pitch × wavelength is " + Math.round(v) + " m/s for every note, the speed of sound.";
      fair.push("The app measures the time of one wave; its length in the air comes from the speed of sound (" + Math.round(v) + " m/s at " + this.settings.temp + " °C), which is the same for every note. 🥤 The tube question measures that speed for yourself.");
    } else {
      var pts = tr.map(function(t) { return { L: t.L, f: t.f }; }), fit = SD.tubeSpeed(pts), sL = pts.slice().sort(function(a, b) { return a.L - b.L; });
      var ratio = sL[0].f / sL[sL.length - 1].f;
      inv.answer = ratio > 1.1 ? "higher" : ratio < 0.9 ? "lower" : "same";
      verdict = inv.answer === "higher" ? "shorter, higher" : inv.answer === "lower" ? "shorter, lower" : "no clear difference";
      result = tr.length + " tubes from " + (sL[0].L * 100).toFixed(1) + " to " + (sL[sL.length - 1].L * 100).toFixed(1) + " cm: " + hz(sL[0].f) + " down to " + hz(sL[sL.length - 1].f) + ". ";
      if (fit) {
        inv.speed = fit;
        result += "Your speed of sound: " + Math.round(fit.v) + " m/s (the real value at " + this.settings.temp + " °C: " + Math.round(v) + " m/s, so " + Math.abs(100 * (fit.v - v) / v).toFixed(0) + "% off). The extra length at the open end: " + (fit.e * 1000).toFixed(0) + " mm.";
        if (fit.r2 < 0.95) fair.push("Your points don't sit very close to the line (r² = " + fit.r2.toFixed(2) + "): check each length, and blow the same gentle way.");
        if (fit.e < -0.005 || fit.e > 0.03) fair.push("The end correction came out odd (" + (fit.e * 1000).toFixed(0) + " mm; about 0.6 × the tube's radius is usual), so one or two lengths may be off.");
      }
      var nsim = tr.filter(function(t) { return t.sim; }).length;
      if (nsim) fair.push((nsim === tr.length ? "All" : nsim + " of " + tr.length) + " of these straws were simulated. The simulation is built on the rule f = v ÷ 4(L + 0.6 × radius), with v = " + Math.round(v) + " m/s, so it gives that speed straight back: it shows what the rule predicts, but only real straws can test whether the rule is true.");
      if (nsim < tr.length) fair.push("Bottles have narrow necks, so they don't follow the rule as closely as straight tubes.");
    }
    if (inv.notCounted.length) fair.push(inv.notCounted.length + " note" + (inv.notCounted.length > 1 ? "s" : "") + " not counted: " + inv.notCounted.slice(0, 3).join(" "));
    var predText = def.predict.filter(function(p) { return p.id === inv.pred; })[0].text, supported = inv.pred === inv.answer;
    var concl = "You predicted: " + predText.toLowerCase() + (inv.why ? " (because " + inv.why.replace(/\.$/, "") + ")" : "") + ". " + (supported ? "Your results support your prediction." : "Your results don't support your prediction: " + verdict + ".");
    var rows = tr.map(function(t) { return "#" + t.n + " " + t.f.toFixed(1) + " Hz" + (t.level ? " " + LEVEL_NAMES[t.level] : "") + (t.L ? " " + (t.L * 100).toFixed(1) + " cm" : "") + " (" + t.db.toFixed(0) + " dB)"; }).join(", ");
    var text = ["Question: " + def.q, "Prediction: " + predText + (inv.why ? " (" + inv.why + ")" : ""), "What changed: " + def.change + ".", "What was measured: " + def.measure + ".", "Kept the same: " + def.same + ".",
      "Results: " + result, "Trials: " + rows, "Conclusion: " + concl, "Why: " + def.science, "Fair test: " + fair.join(" ")].join("\n");
    return { result: result, conclusion: concl, verdict: verdict, supported: supported, fair: fair, text: text };
  },
  copyReport: function() {
    var inv = this.inv, self = this;
    if (!inv || !inv.report) return;
    var text = "Sound investigation\n\n" + inv.report.text, ok = function() { self.toast("Report copied: paste it into your notes or a document.", "ok"); };
    var dl = function() { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = "sound-investigation.txt"; document.body.appendChild(a); a.click(); a.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, dl); else dl();
  },

  /* ---- the microphone and the camera ---- */
  begin: function() {
    var self = this;
    $("sd-start").hidden = true;
    if (this.mode) { this.renderHud(); return; }
    this.mode = this.settings.by;
    if (this.testing || this.made) { this.micOK = true; this.sr = this.sr || 48000; this.run(); this.renderHud(); return; }
    this.status("Starting the microphone" + (this.mode === "camera" ? " and the camera" : "") + "…", "");
    var mic = navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }) : Promise.reject(new Error("no microphone"));
    mic.then(function(stream) {
      var AC = window.AudioContext || window.webkitAudioContext;
      self.stream = stream; self.audio = new AC();
      if (self.audio.state === "suspended") self.audio.resume();
      self.analyser = self.audio.createAnalyser(); self.analyser.fftSize = N;
      self.audio.createMediaStreamSource(stream).connect(self.analyser);
      self.sr = self.audio.sampleRate; self.abuf = new Float32Array(N); self.micOK = true;
    }, function() { self.micOK = false; self.toast("This needs the microphone: allow it for this site in the browser, then come back in.", "warn"); });
    if (this.mode === "camera") {
      startCamera($("sd-video"), this.settings.back).then(function() { self.ensureTracker(); }, function(err) { self.toast(cameraError(err) + " Carrying on with the microphone only.", "warn"); self.mode = "mic"; });
    }
    this.run();
  },
  ensureTracker: function() {
    if (this.tracker || this.loading || this.failed) return;
    var self = this;
    this.loading = true;
    import("../lab/posetrack.js").then(function(m) { return m.loadPoseTracker().then(function(l) { self.tracker = new m.PoseTracker(l); }); })
      .catch(function() { self.failed = true; })
      .then(function() { self.loading = false; });
  },
  /* This moment's sound: the latest N samples. */
  readAudio: function(now) {
    var sg = this.simSignal;
    if (sg && now < sg.until) {
      var dts = Math.max(0, (now - (this.lastNow || now)) / 1000);
      this.testPhase = (this.testPhase + 2 * Math.PI * sg.f * dts) % (2 * Math.PI);
      return SD.synth(sg.f, sg.amp, this.sr, N, { phase: this.testPhase, harmonics: [1, 0, 0.12] });
    }
    if (sg) { this.simSignal = null; }
    if (this.testing) {
      var s = this.testSignal;
      if (!s) return new Float32Array(N);
      var dt = Math.max(0, (now - (this.lastNow || now)) / 1000);
      this.testPhase = (this.testPhase + 2 * Math.PI * s.f * dt) % (2 * Math.PI);
      return SD.synth(s.f, s.amp, this.sr, N, { phase: this.testPhase, harmonics: s.harmonics });
    }
    if (!this.analyser) return null;
    this.analyser.getFloatTimeDomainData(this.abuf);
    return this.abuf;
  },
  /* Where your mouth is, and how many pixels make a metre (from the width of your head). */
  face: function(now, lay) {
    var lm = null;
    if (this.testPose) lm = this.testPose;
    else if (this.tracker && this.mode === "camera") { try { lm = this.tracker.detect($("sd-video"), now); } catch (e) { lm = null; } }
    if (lm && lm.length > 10) { this.lm = lm; this.lmAt = now; } else if (now - this.lmAt > 600) this.lm = null;
    if (!this.lm || !lay) return null;
    var self = this, P = function(i) { var p = self.lm[i]; return { x: lay.ox + (self.mirrored() ? 1 - p.x : p.x) * lay.w, y: lay.oy + p.y * lay.h }; };
    var mL = P(9), mR = P(10), eL = P(7), eR = P(8), head = Math.hypot(eL.x - eR.x, eL.y - eR.y);
    if (head < 20) return null;
    return { x: (mL.x + mR.x) / 2, y: (mL.y + mR.y) / 2, pxPerM: head / (this.settings.head / 100), head: head };
  },

  /* ---- each frame ---- */
  run: function() {
    var self = this;
    this.stop(); this.live = true; keepAwake(true);
    if (!this.hold) this.hold = SD.makeHold({ need: 0.5 });
    var loop = function(now) { if (!self.live) return; self.raf = requestAnimationFrame(loop); self.frame(now || performance.now()); };
    this.raf = requestAnimationFrame(loop);
  },
  stop: function() { this.live = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; keepAwake(false); },
  frame: function(now) {
    var buf = this.readAudio(now), dt = this.lastNow ? Math.min(0.1, (now - this.lastNow) / 1000) : 0;
    this.lastNow = now;
    var amp = buf ? SD.rms(buf) : 0, p = buf ? SD.pitch(buf, this.sr) : null;
    if (p && p.clarity < 0.7) p = null;
    // The pitch shown: the middle of the last few, so it doesn't flicker.
    this.shown = this.shown.concat([p ? p.f : 0]).slice(-5);
    var fs = this.shown.filter(Boolean).sort(function(a, b) { return a - b; });
    this.cur = { buf: buf, amp: amp, p: p, f: fs.length >= 3 ? fs[fs.length >> 1] : p ? p.f : 0 };
    this.ringPhase += dt * SLOW;
    if (!this.pending) {
      var r = this.hold.push(now / 1000, p, amp);
      this.progress = r.progress; this.held = !!r.held;
      if (r.note) this.captured(r.note);
    } else { this.progress = 0; this.held = false; }
    this.renderHud();
    this.draw(now);
  },
  renderHud: function() {
    var inv = this.inv, msg, cls = "";
    var measuring = !!(inv && inv.stage === "measure");
    $("sd-hud").hidden = !measuring || !this.mode;
    if (measuring) {
      var def = inv.def;
      this.setText("sd-hud-n", def.icon + " " + (def.id === "loud" ? "Trial " + Math.min(inv.trials.length + 1, def.order.length) + " of " + def.order.length : inv.trials.length + " trial" + (inv.trials.length === 1 ? "" : "s") + " so far"));
      this.setText("sd-hud-how", this.nextStep());
      $("sd-hud").className = "react-hud sd-hud" + (def.id === "loud" ? " lv-" + def.order[Math.min(inv.trials.length, 5)] : "");
    }
    var sb = $("sd-sim"), showSim = !!this.mode && (!inv || inv.def.id === "tube") && !(inv && inv.stage === "done");
    if (sb.hidden !== !showSim) sb.hidden = !showSim;
    sb.classList.toggle("accent", this.sim);
    var mt = this.made && this.made.target();
    if (this.made && performance.now() - (this.madeSaid || -1e9) < 3000) return;
    if (mt && !(this.sim && this.blowing && performance.now() - this.blowing.at < SIM.dur)) {
      var want = Math.round(mt.values.length * 1000) / 10, now = this.straws[0];
      msg = Math.abs(now - want) < 0.01 ? "✂ Cut at " + want.toFixed(1).replace(/\.0$/, "") + " cm. Tap the straw to blow across it." : "Drag the top of the straw to the dashed line (" + want.toFixed(1).replace(/\.0$/, "") + " cm) to cut it. Now it's " + now.toFixed(1).replace(/\.0$/, "") + " cm.";
      cls = Math.abs(now - want) < 0.01 ? "ok" : "";
      this.status(msg, cls);
      return;
    }
    if (!this.mode) msg = "Choose a question to investigate, or just listen.";
    else if (!this.micOK && !this.testing) msg = this.audio ? "Starting the microphone…" : "Waiting for the microphone… (allow it when the browser asks)";
    else if (inv && inv.stage === "done") msg = "Finished: your results and conclusion are in Results. ⟲ for a new question.";
    else if (this.pending) msg = "Measure the air in that tube with a ruler (from the bottom to the open top), and type it.";
    else if (this.sim && this.blowing && performance.now() - this.blowing.at < SIM.dur) { msg = "💨 Blowing across the " + this.blowing.L.toFixed(1) + " cm straw: " + hz(this.blowing.f) + ". The air inside swings most at the open top, not at all at the taped bottom: a quarter of a wave."; cls = "ok"; }
    else if (this.cur && this.cur.f) { var nn = SD.noteName(this.cur.f); msg = "♪ " + hz(this.cur.f) + " (" + nn.name + "): " + (this.held ? "measured ✓. Stop, then " + (measuring ? "the next one" : "another note") : this.progress > 0 ? "hold it steady…" : "keep it steady to measure it"); cls = "ok"; }
    else if (this.sim) msg = "🧪 Simulated straws: tap one to blow across it; drag its top up or down to cut it (3 to 30 cm).";
    else msg = (measuring ? inv.def.how : "Sing, hum or whistle a steady note, or tap a glass") + ". The rings show your sound wave, life-size.";
    this.status(msg, cls);
  },

  /* ---- drawing ---- */
  draw: function(now) {
    var c = $("sd-canvas"), d = fit(c), g = c.getContext("2d"), W = c.clientWidth, H = c.clientHeight;
    if (!W || !H) return;
    g.setTransform(d.dpr, 0, 0, d.dpr, 0, 0);
    var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#0f172a"); bg.addColorStop(1, "#1e293b");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    var v = $("sd-video"), lay = null;
    if (this.mode === "camera" && v.videoWidth) {
      var k = Math.max(W / v.videoWidth, H / v.videoHeight);
      lay = { ox: (W - v.videoWidth * k) / 2, oy: (H - v.videoHeight * k) / 2, w: v.videoWidth * k, h: v.videoHeight * k };
      g.save(); if (this.mirrored()) { g.translate(W, 0); g.scale(-1, 1); }
      g.globalAlpha = 0.8; g.drawImage(v, lay.ox, lay.oy, lay.w, lay.h); g.restore();
    } else if (this.testPose) lay = { ox: 0, oy: 0, w: W, h: H };
    if (!this.mode) return;
    var traceH = Math.min(130, H * 0.2), traceY = H - traceH - 14;
    var f = this.face(now, lay), anchor = f || { x: W * 0.3, y: H * 0.42, pxPerM: Math.max(W, 700) / 1.2, guess: true };
    var cur = this.cur || { amp: 0, f: 0 }, geo = this.sim ? this.strawGeom() : null, bl = this.blowing && now - this.blowing.at < SIM.dur ? this.blowing : null;
    if (geo) this.drawStraws(g, geo, bl, now);
    // A blown straw: its rings, to the same scale as the straws (the wave is 4 times the straw).
    if (geo && bl) { var st = geo.list[bl.i], tallest = Math.min.apply(null, geo.list.map(function(q) { return q.top; })); anchor = { x: st.x, y: st.top - 6, pxPerM: geo.pxcm * 100, straw: true, bracketY: tallest - 44 }; f = null; }
    if (this.settings.rings && !this.pending) this.drawRings(g, anchor, cur, W, traceY);
    if (f) { g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 1.5; g.beginPath(); g.arc(anchor.x, anchor.y, 6, 0, 2 * Math.PI); g.stroke(); }
    // Holding a note: a ring fills round your mouth.
    if (this.progress > 0) { g.strokeStyle = GOLD; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.arc(anchor.x, anchor.y, 26, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * this.progress); g.stroke(); g.lineCap = "butt"; }
    if (this.flash && now - this.flash.at < 900 && !anchor.straw) { var a = 1 - (now - this.flash.at) / 900; g.strokeStyle = "rgba(74,222,128," + a + ")"; g.lineWidth = 4; g.beginPath(); g.arc(anchor.x, anchor.y, 26 + 40 * (1 - a), 0, 2 * Math.PI); g.stroke(); txt(g, "✓ " + hz(this.flash.f), anchor.x, anchor.y - 44, 20, "center", "rgba(74,222,128," + a + ")"); }
    if (anchor.guess && this.mode === "camera" && !this.sim) txt(g, this.loading ? "finding your face…" : "face the camera to see the wave come from your mouth", anchor.x, anchor.y + 46, 13, "center", "#cbd5e1");
    this.drawTrace(g, cur, 16, traceY, W - 32, traceH);
    if (this.inv && this.inv.trials.length && !(geo && W < 640)) { var gw = Math.min(250, W * 0.34); drawGraph(g, W - gw - 12, W < 640 ? 150 : 74, gw, 170, this.inv, true, this.v()); }
  },
  /* ---- simulated straws: a pan pipe on the screen ---- */
  layout: function() { var c = $("sd-canvas"), W = c.clientWidth || 800, H = c.clientHeight || 600, traceH = Math.min(130, H * 0.2); return { W: W, H: H, traceY: H - traceH - 14 }; },
  strawGeom: function() {
    var L = this.layout(), W = L.W, n = this.straws.length, graph = this.inv && this.inv.trials.length && W >= 640;
    var top = graph ? 262 : W < 640 ? 180 : 96, bottom = L.traceY - 30, pxcm = Math.max(4, (bottom - top) / SIM.max);
    var gap = Math.min(70, W * 0.4 / n), x1 = W - 34, x0 = x1 - gap * (n - 1), w = Math.max(14, Math.min(26, gap * 0.5));
    // A made experiment's one straw: right of the middle (clear of its card), drawn as wide as it is (4 to 12 mm).
    if (this.made) { x0 = Math.max(W * 0.6, 420); gap = 70; w = Math.round(6 + this.simW * 2000); }
    return { pxcm: pxcm, bottom: bottom, gap: gap, w: w, rulerX: x0 - gap * 0.75, list: this.straws.map(function(cm, i) { return { i: i, L: cm, x: x0 + gap * i, top: bottom - cm * pxcm }; }) };
  },
  strawFreq: function(cm) { return SD.tubeFreq(cm / 100, this.v(), 0.3 * this.simW); },
  setSim: function(on) {
    this.sim = !!on; this.drag = null;
    if (on && !this.mode) this.begin();
    this.toast(on ? "🧪 Simulated straws, 6 mm wide, taped at the bottom. Tap one to blow; drag its top to cut it." : "🥤 Back to real sounds from the microphone", "info");
    this.renderHud();
  },
  /* Blow across straw i: you hear its note, and the app measures it like a real one. */
  blow: function(i) {
    var cm = this.straws[i];
    if (cm == null || this.pending) return null;
    var f0 = this.strawFreq(cm), t = performance.now();
    this.blowing = { i: i, L: cm, f: f0, at: t };
    this.simSignal = { f: f0, amp: 0.16, until: t + SIM.dur };
    this.hold.reset();
    if (!this.testing) this.playStraw(f0);
    return f0;
  },
  setStraw: function(i, cm) {
    var t = this.made && this.made.target();
    // Running an experiment: the straw is cut exactly at the dashed line when it's close.
    var want = t && Math.round(t.values.length * 1000) / 10;
    if (t && Math.abs(cm - want) < 0.4) cm = want;
    else cm = Math.round(cm * 2) / 2;
    this.straws[i] = clamp(cm, SIM.min, SIM.max);
    return this.straws[i];
  },
  /* Pointer on the stage: tap a straw to blow it; drag its top to cut it. x, y in canvas px. */
  simDown: function(x, y) {
    if (!this.sim || !this.mode) return null;
    var geo = this.strawGeom(), hitW = Math.max(geo.w, Math.min(40, geo.gap * 0.9)) / 2 + 4;
    for (var k = 0; k < geo.list.length; k++) {
      var st = geo.list[k];
      if (Math.abs(x - st.x) > hitW) continue;
      if (Math.abs(y - st.top) < 20) { this.drag = { i: k }; return { drag: k }; }
      if (y > st.top && y < geo.bottom + 10) { this.blow(k); return { blow: k }; }
    }
    return null;
  },
  simMove: function(x, y) {
    if (!this.drag) return;
    var geo = this.strawGeom();
    this.setStraw(this.drag.i, (geo.bottom - y) / geo.pxcm);
  },
  simUp: function() {
    if (!this.drag) return;
    var cm = this.straws[this.drag.i];
    this.drag = null;
    this.status("✂ Straw cut to " + cm.toFixed(1) + " cm: it should sing about " + hz(this.strawFreq(cm)) + ". Tap it to blow.", "");
  },
  /* A breathy note through the speaker: a tone, plus air hiss tuned to it. */
  playStraw: function(fr) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!this.out) this.out = this.audio || new AC();
      var a = this.out, t0 = a.currentTime + 0.01, d = SIM.dur / 1000;
      if (a.state === "suspended") a.resume();
      var o = a.createOscillator(), og = a.createGain();
      o.type = "sine"; o.frequency.value = fr;
      og.gain.setValueAtTime(0, t0); og.gain.linearRampToValueAtTime(0.22, t0 + 0.08); og.gain.setValueAtTime(0.22, t0 + d - 0.25); og.gain.linearRampToValueAtTime(0, t0 + d);
      o.connect(og).connect(a.destination); o.start(t0); o.stop(t0 + d + 0.05);
      var nb = a.createBuffer(1, Math.round(a.sampleRate * d), a.sampleRate), ch = nb.getChannelData(0);
      for (var i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      var ns = a.createBufferSource(), bp = a.createBiquadFilter(), ng = a.createGain();
      ns.buffer = nb; bp.type = "bandpass"; bp.frequency.value = fr; bp.Q.value = 6;
      ng.gain.setValueAtTime(0, t0); ng.gain.linearRampToValueAtTime(0.35, t0 + 0.05); ng.gain.linearRampToValueAtTime(0, t0 + d);
      ns.connect(bp).connect(ng).connect(a.destination); ns.start(t0);
    } catch (e) {}
  },
  drawStraws: function(g, geo, bl, now) {
    var self = this, P = geo.pxcm;
    g.save();
    // A ruler beside them, in cm.
    var rx = geo.rulerX;
    g.fillStyle = "rgba(245,212,139,0.9)"; g.fillRect(rx - 9, geo.bottom - SIM.max * P - 4, 18, SIM.max * P + 8);
    g.strokeStyle = "#3f2a12"; g.fillStyle = "#3f2a12"; g.lineWidth = 1; g.font = "600 10px system-ui"; g.textAlign = "left"; g.textBaseline = "middle";
    for (var cm = 0; cm <= SIM.max; cm++) {
      var y = geo.bottom - cm * P, l = cm % 5 === 0 ? 9 : 4;
      g.beginPath(); g.moveTo(rx - 9, y); g.lineTo(rx - 9 + l, y); g.stroke();
      if (cm % 5 === 0 && cm) g.fillText(String(cm), rx - 1, y);
    }
    txt(g, "cm", rx, geo.bottom + 18, 11, "center", "#cbd5e1");
    geo.list.forEach(function(st) {
      var w = geo.w, x = st.x - w / 2, h = st.L * P, blowing = bl && bl.i === st.i;
      // The straw: see-through plastic with a stripe, taped shut at the bottom.
      g.fillStyle = blowing ? "rgba(125,211,252,0.28)" : "rgba(255,255,255,0.16)"; g.fillRect(x, st.top, w, h);
      g.save(); g.beginPath(); g.rect(x, st.top, w, h); g.clip();
      g.strokeStyle = "rgba(244,114,182,0.55)"; g.lineWidth = 3;
      for (var yy = st.top - w; yy < geo.bottom + w; yy += 14) { g.beginPath(); g.moveTo(x, yy + w); g.lineTo(x + w, yy); g.stroke(); }
      g.restore();
      g.strokeStyle = blowing ? "#7dd3fc" : "rgba(226,232,240,0.85)"; g.lineWidth = 2; g.strokeRect(x, st.top, w, h);
      g.fillStyle = "#94a3b8"; g.fillRect(x - 3, geo.bottom - 4, w + 6, 8);
      if (blowing) {
        // The air inside: still at the taped bottom, swinging most at the open top. A quarter of a wave.
        var Le = st.L + 0.3 * self.simW * 100, ph = Math.sin(2 * Math.PI * (now - bl.at) / 700), m = Math.max(6, Math.round(h / 9));
        g.strokeStyle = "rgba(255,255,255,0.85)"; g.lineWidth = 1.5;
        for (var k = 0; k < m; k++) {
          var hk = (k + 0.5) / m * st.L, d = 6 * Math.sin(Math.PI / 2 * hk / Le) * ph, yk = geo.bottom - hk * P + d;
          g.beginPath(); g.moveTo(x + 2, yk); g.lineTo(x + w - 2, yk); g.stroke();
        }
        g.strokeStyle = GOLD; g.lineWidth = 2; g.beginPath();
        for (var j = 0; j <= 30; j++) { var hj = j / 30 * st.L, xj = x + w + 5 + 12 * Math.sin(Math.PI / 2 * hj / Le), yj = geo.bottom - hj * P; if (j) g.lineTo(xj, yj); else g.moveTo(xj, yj); }
        g.stroke();
        txt(g, "¼ wave", x + w + 8, geo.bottom - h * 0.35, 11, "left", GOLD);
        txt(g, "💨", st.x - w - 8, st.top + 8, 18, "center", "#fff");
      }
      // The top: drag to cut.
      var dragging = self.drag && self.drag.i === st.i;
      g.fillStyle = dragging ? GOLD : "rgba(255,255,255,0.9)"; g.beginPath(); g.arc(st.x, st.top, dragging ? 7 : 5, 0, 2 * Math.PI); g.fill();
      txt(g, st.L.toFixed(st.L % 1 ? 1 : 0) + " cm", st.x, st.top - 14, 12, "center", dragging ? GOLD : "#e2e8f0");
    });
    var mt = this.made && this.made.target();
    if (mt && geo.list[0]) {   // where to cut this trial's straw
      var ty = geo.bottom - mt.values.length * 100 * P, sx = geo.list[0].x;
      g.strokeStyle = "rgba(111,227,165,0.95)"; g.lineWidth = 2; g.setLineDash([7, 5]);
      g.beginPath(); g.moveTo(sx - 40, ty); g.lineTo(sx + 40, ty); g.stroke(); g.setLineDash([]);
      txt(g, "cut here: " + +(mt.values.length * 100).toFixed(1) + " cm", sx + 46, ty, 13, "left", "#6fe3a5");
    }
    g.restore();
  },
  /* The rings: one wavelength apart, life-size, moving outward (slowed down). */
  drawRings: function(g, A, cur, W, bottom) {
    if (!cur.f) return;
    var lam = this.v() / cur.f, lpx = lam * A.pxPerM, dir = A.x < W / 2 ? 1 : -1, reach = dir > 0 ? W - A.x : A.x;
    var strength = clamp(cur.amp * GAIN * 4, 0.25, 1), spread = 0.6;
    var ph = (this.ringPhase * (A.straw ? 0.25 : 1) / lam) % 1;
    g.save();
    g.lineCap = "round";
    for (var k = 0; k < 80; k++) {
      var r = (k + ph) * lpx;
      if (r > reach * 1.15) break;
      if (r < 8) continue;
      var fade = 1 - r / (reach * 1.15);
      g.strokeStyle = "rgba(125,211,252," + (strength * fade).toFixed(3) + ")"; g.lineWidth = 2 + 5 * strength;
      g.beginPath(); if (dir > 0) g.arc(A.x, A.y, r, -spread, spread); else g.arc(A.x, A.y, r, Math.PI - spread, Math.PI + spread); g.stroke();
    }
    // One wave, measured: a bracket between two rings (or off the screen).
    var y = A.bracketY != null ? A.bracketY : Math.min(bottom - 30, A.y + Math.min(reach, lpx) * Math.sin(spread) + 26), x0 = A.x + dir * 10;
    g.strokeStyle = GOLD; g.fillStyle = GOLD; g.lineWidth = 2;
    if (lpx < reach - 20) {
      var x1 = x0 + dir * lpx;
      g.beginPath(); g.moveTo(x0, y - 7); g.lineTo(x0, y + 7); g.moveTo(x0, y); g.lineTo(x1, y); g.moveTo(x1, y - 7); g.lineTo(x1, y + 7); g.stroke();
      txt(g, "one wave: " + fmtLen(lam) + " (life-size)", (x0 + x1) / 2, y + 22, 14, "center", GOLD);
    } else {
      var xe = dir > 0 ? W - 14 : 14;
      g.beginPath(); g.moveTo(x0, y - 7); g.lineTo(x0, y + 7); g.moveTo(x0, y); g.lineTo(xe, y); g.lineTo(xe - dir * 10, y - 6); g.moveTo(xe, y); g.lineTo(xe - dir * 10, y + 6); g.stroke();
      txt(g, (dir < 0 ? "← " : "") + "one wave: " + fmtLen(lam) + ", longer than the screen" + (dir > 0 ? " →" : ""), (x0 + xe) / 2, y + 22, 14, "center", GOLD);
    }
    var nn = SD.noteName(cur.f);
    if (A.straw) txt(g, hz(cur.f) + " · " + nn.name + " · the wave is 4 × the straw", (x0 + (dir > 0 ? Math.min(W - 14, x0 + lpx) : Math.max(14, x0 - lpx))) / 2, y - 12, 15, "center", "#fff");
    else txt(g, hz(cur.f) + " · " + nn.name, A.x, A.y - 40, 22, "center", "#fff");
    g.restore();
  },
  /* The wave itself: 20 ms of it, starting where it rises through zero so it stands still. */
  drawTrace: function(g, cur, x, y, w, h) {
    g.fillStyle = "rgba(2,6,23,0.72)"; roundRect(g, x, y, w, h, 12); g.fill();
    var mid = y + h / 2, buf = cur.buf, sr = this.sr, n = Math.round(sr * TRACE_MS / 1000);
    g.strokeStyle = "rgba(148,163,184,0.3)"; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 8, mid); g.lineTo(x + w - 8, mid); g.stroke();
    txt(g, "the wave: " + TRACE_MS + " ms", x + 12, y + 16, 11, "left", "#94a3b8");
    txt(g, "louder → taller · higher → more waves", x + w - 12, y + 16, 11, "right", "#94a3b8");
    if (!buf) return;
    var start = cur.p ? SD.trigger(buf, 1, Math.min(buf.length - n, Math.ceil(sr / cur.p.f) + 2)) : 0;
    if (start + n > buf.length) start = Math.max(0, buf.length - n);
    g.strokeStyle = "#7dd3fc"; g.lineWidth = 2; g.beginPath();
    for (var i = 0; i < n; i++) {
      var s = buf[start + i] || 0, px = x + 8 + (w - 16) * i / (n - 1), py = mid - clamp(s * GAIN, -1, 1) * (h / 2 - 12);
      if (i) g.lineTo(px, py); else g.moveTo(px, py);
    }
    g.stroke();
    if (cur.p) {
      var pw = (w - 16) * (1000 / cur.p.f) / TRACE_MS;
      if (pw > 18 && pw < w - 16) {
        var bx = x + 8, by = y + h - 10;
        g.strokeStyle = GOLD; g.lineWidth = 2; g.beginPath(); g.moveTo(bx, by - 5); g.lineTo(bx, by + 3); g.moveTo(bx, by); g.lineTo(bx + pw, by); g.moveTo(bx + pw, by - 5); g.lineTo(bx + pw, by + 3); g.stroke();
        txt(g, "one wave: " + (1000 / cur.p.f).toFixed(1) + " ms", bx + pw + 6, by + 4, 12, "left", GOLD);
      }
    }
  },

  /* ---- results panel ---- */
  renderResults: function() {
    var inv = this.inv, self = this;
    this.setText("sd-head", this.reports.length + " of " + INVESTIGATIONS.length);
    this.setText("sd-count", String(inv ? inv.trials.length : this.free.length));
    this.setText("sd-summary", inv ? inv.def.icon + " " + inv.def.q + (inv.stage === "done" ? "" : " (" + inv.trials.length + " trial" + (inv.trials.length === 1 ? "" : "s") + " so far)") : this.free.length ? "The notes you've held, below. Choose a question to investigate." : "Choose a question to investigate, or just listen.");
    var has = !!(inv && inv.trials.length);
    $("sd-graph-wrap").hidden = !has;
    if (has && this.panels && this.panels.resultsVisible()) {
      var gc = $("sd-graph"), gd = fit(gc), gx = gc.getContext("2d");
      gx.setTransform(gd.dpr, 0, 0, gd.dpr, 0, 0); gx.clearRect(0, 0, gc.clientWidth, gc.clientHeight);
      drawGraph(gx, 0, 0, gc.clientWidth, gc.clientHeight, inv, false, this.v());
      this.setText("sd-graph-key", inv.def.id === "loud" ? "Each dot is a note: how tall its waves were (across) and its pitch (up). Blue soft, purple medium, pink hard." : inv.def.id === "pitch" ? "Each dot is a note. Gold curve: wavelength = speed of sound ÷ pitch." : "Each dot is a tube. Gold curve: the best fit, f = v ÷ 4(L + e), which gives your speed of sound.");
    }
    var rep = inv && inv.stage === "done" ? inv.report : null;
    $("sd-report").hidden = !rep;
    if (rep) { this.setText("sd-rep-result", rep.result); this.setText("sd-rep-concl", rep.conclusion); this.setText("sd-rep-sci", inv.def.science); this.setText("sd-rep-fair", rep.fair.join(" ")); }
    var rows = $("sd-rows"); rows.textContent = "";
    (inv ? inv.trials : this.free).forEach(function(t, i) {
      var tr = document.createElement("tr");
      [String(t.n || i + 1), t.note, t.f.toFixed(1), fmtLen(t.lambda), t.db.toFixed(0), t.level ? LEVEL_NAMES[t.level] : t.L ? (t.L * 100).toFixed(1) + " cm" + (t.sim ? " 🧪" : "") : ""].forEach(function(x) { var td = document.createElement("td"); td.textContent = x; tr.appendChild(td); });
      rows.appendChild(tr);
    });
    $("sd-table").hidden = !rows.children.length;
    var ul = $("sd-checks"); ul.textContent = "";
    INVESTIGATIONS.forEach(function(d) {
      var r = self.reports.filter(function(x) { return x.id === d.id; })[0], li = document.createElement("li");
      li.className = r ? "done" : ""; li.textContent = (r ? "✓ " : "○ ") + d.icon + " " + d.q + (r ? " → " + r.verdict : "");
      ul.appendChild(li);
    });
  },

  /* ---- coming and going ---- */
  newQuestion: function() {
    this.inv = null; this.pending = null;
    $("sd-plan").hidden = true; $("sd-len").hidden = true; $("sd-start").hidden = false;
    if (this.hold) { this.hold.setNeed(0.5); this.hold.reset(); }
    this.renderHud(); this.renderResults();
  },
  leave: function() {
    this.stop();
    stopCamera();
    if (this.stream) this.stream.getTracks().forEach(function(t) { t.stop(); });
    if (this.audio) try { this.audio.close(); } catch (e) {}
    this.stream = null; this.audio = null; this.analyser = null; this.micOK = false;
    if (this.out && this.out !== this.audio) try { this.out.close(); } catch (e) {}
    this.out = null; this.blowing = null; this.simSignal = null; this.drag = null;
    this.mode = null; this.lm = null; this.pending = null;
    $("sd-start").hidden = false; $("sd-plan").hidden = true; $("sd-hud").hidden = true; $("sd-len").hidden = true;
    this.panels.closeSheets();
    this.status("Choose a question to investigate, or just listen.", "");
  },
  enter: function() { var self = this; requestAnimationFrame(function() { self.draw(performance.now()); self.renderResults(); }); },

  /* ---------- running a made experiment ---------- */
  investigate: function(desc) {
    var self = this;
    if (self.made) self.made.close();
    self.made = makeInvestigation(desc, {
      prefix: "sd",
      applyTrial: function(v) { self.applyTrial(v); },
      matches: function(v) { return self.matches(v); },
      toast: function(m, k) { self.toast(m, k); },
      status: function(m, c) { self.status(m, c); }
    });
    var note = $("sd-start-inv");
    note.textContent = "Your experiment: " + desc.question;
    note.hidden = false;
  },
  stopInvestigation: function() {
    if (this.made) this.made.close();
    this.made = null;
    this.simW = 0.006;
    this.straws = [24, 18, 14, 10, 7];
    $("sd-start-inv").hidden = true;
    this.renderHud();
  },
  /* One simulated straw, the trial's width, in air at the trial's temperature. */
  matches: function(v) {
    return this.sim && this.straws.length === 1 && Math.abs(this.simW - v.width) < 1e-9 && Math.abs(this.settings.temp - v.temp) < 1e-9;
  },
  /* Set up one trial: a straw of the trial's width, not yet cut to length; the air's temperature. */
  applyTrial: function(v) {
    this.settings.temp = v.temp;
    var ti = $("sd-temp"); if (ti) ti.value = v.temp;
    this.saveSettings();
    this.simW = v.width;
    var want = v.length * 100;
    this.straws = [want > 20 ? want - 8 : Math.min(SIM.max, want + 8)];
    this.blowing = null; this.simSignal = null;
    if (!this.sim) { this.sim = true; this.drag = null; }
    if (!this.mode) this.begin(); else this.renderHud();
    if (this.hold) this.hold.reset();
  },

  init: function() {
    var self = this;
    this.loadSettings();
    this.testing = /[?&]test\b/.test(location.search);
    this.hold = SD.makeHold({ need: 0.5 });
    this.panels = makePanels($("screen-sound"), "sound", function() { self.renderResults(); });
    var qs = $("sd-questions");
    INVESTIGATIONS.concat([{ id: "listen", icon: "🎤", q: "Just listen: see any sound" }]).forEach(function(d) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "q-question"; b.setAttribute("data-inv", d.id); b.textContent = d.icon + " " + d.q;
      b.addEventListener("click", function() { self.choose(d.id); });
      qs.appendChild(b);
    });
    var by = $("sd-by"), markBy = function() { by.querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === self.settings.by)); }); };
    by.addEventListener("click", function(e) { var b = e.target.closest("button"); if (!b) return; self.settings.by = b.getAttribute("data-v"); self.saveSettings(); markBy(); });
    markBy();
    $("sd-predict-next").addEventListener("click", function() { self.predicted(); });
    $("sd-method-back").addEventListener("click", function() { self.showPlan("predict"); });
    $("sd-method-go").addEventListener("click", function() { self.go(); });
    $("sd-plan-x").addEventListener("click", function() { $("sd-plan").hidden = true; if (self.inv && self.inv.stage === "predict") { self.inv = null; self.renderResults(); $("sd-start").hidden = false; } });
    $("sd-new").addEventListener("click", function() { self.newQuestion(); });
    $("sd-method-show").addEventListener("click", function() { if (self.inv) self.showPlan("method"); });
    $("sd-copy").addEventListener("click", function() { self.copyReport(); });
    $("sd-clear").addEventListener("click", function() { self.reports = []; self.free = []; self.newQuestion(); });
    $("sd-len-ok").addEventListener("click", function() { self.saveLength($("sd-len-in").value); });
    $("sd-len-in").addEventListener("keydown", function(e) { if (e.key === "Enter") { e.preventDefault(); self.saveLength($("sd-len-in").value); } });
    $("sd-len-skip").addEventListener("click", function() { self.skipLength(); });
    $("sd-sim").addEventListener("click", function() { self.setSim(!self.sim); });
    $("sd-inv-x").addEventListener("click", function() { self.stopInvestigation(); });
    var cv = $("sd-canvas"), at = function(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener("pointerdown", function(e) { var p = at(e); if (self.simDown(p.x, p.y)) { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) {} } });
    cv.addEventListener("pointermove", function(e) { if (self.drag) { var p = at(e); self.simMove(p.x, p.y); } });
    cv.addEventListener("pointerup", function() { self.simUp(); });
    cv.addEventListener("pointercancel", function() { self.simUp(); });
    var num = function(id, key, lo, hi) { var el = $(id); el.value = String(self.settings[key]); el.addEventListener("change", function() { var x = +el.value; if (x > lo && x < hi) { self.settings[key] = x; self.saveSettings(); self.renderResults(); } }); };
    num("sd-temp", "temp", -30, 50); num("sd-head-cm", "head", 8, 25);
    var back = $("sd-backcam"), rings = $("sd-rings");
    back.checked = this.settings.back; rings.checked = this.settings.rings;
    back.addEventListener("change", function() { self.settings.back = back.checked; self.saveSettings(); if (self.mode === "camera" && !self.testing) { stopCamera(); startCamera($("sd-video"), self.settings.back); } });
    rings.addEventListener("change", function() { self.settings.rings = rings.checked; self.saveSettings(); });
    window.addEventListener("resize", function() { if (!$("screen-sound").hidden && !self.live) self.draw(performance.now()); });
    if (store.get("sound-results", false) !== true) $("screen-sound").classList.remove("results-open");
    this.status("Choose a question to investigate, or just listen.", "");
    this.renderResults();
  }
};

/* How many different values, at least `tol` apart. */
function distinct(xs, tol) { var s = xs.slice().sort(function(a, b) { return a - b; }), n = 0, last = -Infinity; s.forEach(function(x) { if (x - last >= tol) { n++; last = x; } }); return n; }
function txt(g, s, x, y, size, align, color) {
  g.save(); g.font = "700 " + size + "px system-ui"; g.textAlign = align; g.textBaseline = "alphabetic";
  g.lineWidth = 4; g.lineJoin = "round"; g.strokeStyle = "rgba(2,6,23,0.85)"; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); g.restore();
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function fit(c) {
  var dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return { w: w, h: h, dpr: dpr };
}
/* The investigation's graph: loudness vs pitch, pitch vs wavelength, or tube length vs pitch. */
function drawGraph(g, x, y, w, h, inv, mini, v) {
  var def = inv.def, tr = inv.trials, pts, xl, yl, curve = null;
  if (def.id === "loud") { pts = tr.map(function(t) { return { x: t.amp, y: t.f, c: LEVEL_COL[t.level] }; }); xl = "wave height"; yl = "pitch (Hz)"; }
  else if (def.id === "pitch") { pts = tr.map(function(t) { return { x: t.f, y: t.lambda, c: "#c4b5fd" }; }); xl = "pitch (Hz)"; yl = "one wave (m)"; curve = function(f) { return v / f; }; }
  else { pts = tr.map(function(t) { return { x: t.L * 100, y: t.f, c: "#c4b5fd" }; }); xl = "tube (cm)"; yl = "pitch (Hz)"; if (inv.speed) curve = function(cm) { return SD.tubeFreq(cm / 100, inv.speed.v, inv.speed.e); }; }
  var xs = pts.map(function(p) { return p.x; }), ys = pts.map(function(p) { return p.y; });
  var x0 = 0, x1 = Math.max.apply(null, xs) * 1.15 || 1, y0 = 0, y1 = Math.max.apply(null, ys) * 1.2 || 1;
  if (def.id === "loud") { var m = ys.reduce(function(s, a) { return s + a; }, 0) / ys.length; y0 = m * 0.85; y1 = m * 1.15; }
  if (def.id === "pitch") { x0 = 0; x1 = Math.max(x1, 500); }
  var padL = 44, padB = 26, padT = mini ? 22 : 10, gx = x + padL, gw = w - padL - 10, gy = y + padT, gh = h - padT - padB;
  var X = function(a) { return gx + (a - x0) / (x1 - x0) * gw; }, Y = function(b) { return gy + gh - clamp((b - y0) / (y1 - y0), 0, 1) * gh; };
  g.save();
  if (mini) { g.fillStyle = "rgba(2,6,23,0.8)"; roundRect(g, x, y, w, h, 12); g.fill(); g.fillStyle = "#e2e8f0"; g.font = "600 11px system-ui"; g.textAlign = "left"; g.fillText("Your data", x + 10, y + 15); }
  g.strokeStyle = "rgba(148,163,184,0.5)"; g.lineWidth = 1; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx, gy + gh); g.lineTo(gx + gw, gy + gh); g.stroke();
  g.fillStyle = "#94a3b8"; g.font = "11px system-ui"; g.textAlign = "right"; g.textBaseline = "middle";
  [y0, (y0 + y1) / 2, y1].forEach(function(b) { g.fillText(b === 0 ? "0" : b >= 100 ? Math.round(b) : b.toFixed(b >= 1 ? 1 : 2), gx - 4, Y(b)); });
  g.textAlign = "center"; g.textBaseline = "top"; g.fillText(xl, gx + gw / 2, gy + gh + 8);
  if (def.id !== "loud") { var top = x1 * 0.9, step = Math.pow(10, Math.floor(Math.log10(top))); top = Math.floor(top / step) * step; g.fillText("0", X(0), gy + gh + 8); g.fillText(String(top), X(top), gy + gh + 8); }
  g.save(); g.translate(x + 10, gy + gh / 2); g.rotate(-Math.PI / 2); g.textBaseline = "middle"; g.fillText(yl, 0, 0); g.restore();
  if (def.id === "loud" && pts.length) { g.setLineDash([5, 4]); g.strokeStyle = GOLD; g.beginPath(); g.moveTo(gx, Y(pts[0].y)); g.lineTo(gx + gw, Y(pts[0].y)); g.stroke(); g.setLineDash([]); }
  if (curve) {
    g.strokeStyle = GOLD; g.lineWidth = 2; g.beginPath();
    var lo = def.id === "pitch" ? 60 : Math.max(0.5, x1 * 0.05);
    var pen = false;
    for (var i = 0; i <= 80; i++) { var a = lo + (x1 - lo) * i / 80, b = curve(a); if (b > y1 || b < y0) { pen = false; continue; } if (pen) g.lineTo(X(a), Y(b)); else g.moveTo(X(a), Y(b)); pen = true; }
    g.stroke();
  }
  pts.forEach(function(p) { g.fillStyle = p.c; g.beginPath(); g.arc(X(p.x), Y(p.y), mini ? 4 : 5.5, 0, 2 * Math.PI); g.fill(); });
  g.restore();
}
