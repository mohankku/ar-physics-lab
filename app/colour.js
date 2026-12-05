/* Experiment 22 in the app: colours of light. Point the camera at anything:
 * the colour under the crosshair, live, with the rainbow colour it looks
 * like (its dominant wavelength, core/colour.js). Tap to measure a colour:
 * its light wave is drawn from the spot, magnified 50,000 times, and it's
 * marked on a rainbow along the bottom. Pinks, purples and magentas land off
 * the rainbow: your brain makes them from red and blue.
 * 💡 Mix lights: three spotlights, red, green and blue, overlapping on the
 * picture; slide each one's brightness to mix any colour.
 * Three investigations, each question → prediction → method → trials →
 * graph → conclusion → lab report: is every colour in the rainbow? can red,
 * green and blue light make any colour? does mixing inks work like mixing
 * light? (two highlighters crossed on paper). */
import * as C from "../core/colour.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { startCamera, stopCamera, cameraError } from "./camera.js";
import { makeInvestigation } from "./investigate.js";
import { tracePrism, LIGHT_COLOURS, PRISM_APEX } from "../core/experiment.js";

var MAG = 50000;                          // waves drawn 50,000 times bigger
var PATCH = 9;                            // a measurement averages 9 × 9 camera pixels
var GOLD = "#fbbf24", CH = ["#ef4444", "#22c55e", "#3b82f6"], CHN = ["red", "green", "blue"];

export var INVESTIGATIONS = [
  { id: "rainbow", icon: "🌈", q: "Is every colour in the rainbow?",
    predict: [{ id: "yes", text: "Yes: every colour is somewhere in the rainbow" }, { id: "no", text: "No: some colours aren't in the rainbow" }],
    change: "the colourful thing you point at (fruit, clothes, pens, toys…)",
    measure: "its colour, and where it is in the rainbow: the wavelength of rainbow light that looks like it (in nanometres, millionths of a millimetre)",
    same: "the same light in the room, the camera held still and close, tapping the middle of each thing, not a shiny spot",
    trials: "6 things of different colours. Grey, white and black ones don't count: they have no main colour", n: 6,
    how: "Point at something colourful and tap it",
    science: "A rainbow holds every single wavelength of light, from violet (about 400 nm) to red (about 700 nm). Most colours look like one of them. But pink, purple and magenta are a mix of the two ends, red and blue, with little green: no single wavelength looks like that, so they're in no rainbow. Your eye has three kinds of colour sensor (cones); your brain makes these colours from what they tell it." },
  { id: "mix", icon: "💡", q: "Can red, green and blue light make any colour?",
    predict: [{ id: "yes", text: "Yes, any colour" }, { id: "some", text: "Only some colours" }, { id: "no", text: "No: you need more colours of light" }],
    change: "the colour you try to make: 4 real things of different colours",
    measure: "how bright you need each of the three lights, and how close your mix gets (the camera compares them)",
    same: "the same three lights, red, green and blue; the same room light; you judge by eye first, then the camera checks",
    trials: "4 things of different colours. Tap one, then slide red, green and blue until your mix looks the same, and press ✓. If you can't, press ✗", n: 4,
    how: "Tap something colourful, then mix its colour with the three lights",
    science: "Your eye has three kinds of colour sensor (cones), most sensitive to red, green and blue light. Any colour you see is just how strongly it sets off each kind, so three lights can copy almost any colour: that's how every screen works, with tiny red, green and blue dots. Thomas Young guessed the three sensors in 1802; William Wright and John Guild measured how people match colours with three lights in the 1920s, and their results became the CIE colour chart in 1931." },
  { id: "paint", icon: "🖍", q: "Does mixing inks work like mixing light?",
    predict: [{ id: "light", text: "Like light: they add up (yellow + blue → white)" }, { id: "filters", text: "Differently: each takes light away (yellow + blue → green)" }],
    change: "the two inks: highlighters or felt pens, crossed over each other on white paper",
    measure: "the colour of the paper, each ink, and where they cross; then which rule predicts the crossing: adding the two inks' light, or each ink letting through only part of the light",
    same: "the same white paper, the same light, the camera the same distance away, every patch tapped in its middle",
    trials: "2 pairs of inks (for example yellow and blue, then pink and yellow). Tap the plain paper first, then for each pair: ink 1, ink 2, the place they cross", n: 2,
    how: "Cross two highlighters on white paper",
    science: "Light adds up: red and green lights together make yellow, and all three make white. Inks and paints work the other way: each one soaks up some colours and lets the rest bounce back off the paper. Where two cross, only light that gets past both comes back, so the mix is darker. Yellow ink stops blue; blue ink stops red; together only green gets through. That's why printers use cyan, magenta and yellow, and screens use red, green and blue." }
];
function invById(id) { return INVESTIGATIONS.filter(function(d) { return d.id === id; })[0]; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function css(rgb) { return "rgb(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ")"; }
function hex(rgb) { return "#" + rgb.map(function(v) { return (v < 16 ? "0" : "") + v.toString(16); }).join(""); }

/* Everything about one measured colour. */
export function describe(rgb) {
  var d = C.dominant(rgb), name = C.colourName(rgb), grey = !d || d.purity < 0.1 || name === "white" || name === "grey" || name === "black";
  return { rgb: rgb, name: name, hex: hex(rgb), grey: grey, spectral: !grey && d.spectral, nm: !grey && d.spectral ? d.nm : null, complement: !grey && !d.spectral ? d.complement : null, purity: d ? d.purity : 0, hue: C.hsv(rgb).h };
}
function says(s) {
  if (s.grey) return s.name + ": no main colour";
  return s.spectral ? s.name + " · looks like " + Math.round(s.nm) + " nm light" : s.name + " · in no rainbow: red + blue light";
}

export var Hue = {
  settings: null, panels: null, mode: null, live: false, raf: 0, testing: false, testSource: null,
  made: null,            // a made experiment being run (investigate.js): a prism; this.inv is the lab's own investigations
  prism: { angle: 30, colour: "green", material: "crown" },
  live0: null, mark: null, free: [], inv: null, reports: [], hits: [], drag: null,
  mixer: false, levels: [0.6, 0.4, 0.2], spots: null, target: null, _ui: {}, _patch: null,

  loadSettings: function() {
    var s = store.get("colour", {});
    this.settings = { back: s.back !== false, waves: s.waves !== false };
  },
  saveSettings: function() { store.set("colour", this.settings); },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id); el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("cl-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("cl-toast");
    el.textContent = msg; el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 4200);
  },
  mirrored: function() { return !this.settings.back && !this.testSource; },

  /* ---- the investigation ---- */
  choose: function(id) {
    if (id === "look") { this.inv = null; $("cl-start").hidden = true; this.begin(); this.renderResults(); return; }
    var def = invById(id);
    if (!def) return;
    this.inv = { def: def, pred: null, why: "", stage: "predict", trials: [], notCounted: [], step: "paper", paper: null, cur: {} };
    this.showPlan("predict");
    this.renderResults();
  },
  showPlan: function(step) {
    var inv = this.inv, def = inv.def, self = this;
    $("cl-plan").hidden = false; $("cl-start").hidden = true;
    $("cl-predict").hidden = step !== "predict"; $("cl-method").hidden = step !== "method";
    this.setText("cl-plan-q", def.icon + " " + def.q);
    if (step === "predict") {
      var box = $("cl-predict-opts"); box.textContent = "";
      def.predict.forEach(function(p) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "pill-btn" + (inv.pred === p.id ? " accent" : ""); b.textContent = p.text; b.setAttribute("data-v", p.id);
        b.addEventListener("click", function() { inv.why = $("cl-why-in").value; inv.pred = p.id; self.showPlan("predict"); });
        box.appendChild(b);
      });
      $("cl-why-in").value = inv.why || "";
      $("cl-predict-next").disabled = !inv.pred;
    } else {
      var lst = $("cl-method-list"); lst.textContent = "";
      [["What you change", def.change], ["What you measure", def.measure], ["What you keep the same", def.same], ["Trials", def.trials]]
        .forEach(function(r) { var li = document.createElement("li"), b = document.createElement("b"); b.textContent = r[0] + ": "; li.appendChild(b); li.appendChild(document.createTextNode(r[1] + ".")); lst.appendChild(li); });
      var started = inv.stage !== "predict";
      $("cl-method-go").hidden = started; $("cl-method-back").hidden = started;
    }
  },
  predicted: function() { if (!this.inv || !this.inv.pred) return; this.inv.why = $("cl-why-in").value.trim(); this.showPlan("method"); },
  go: function() {
    $("cl-plan").hidden = true;
    this.inv.stage = "measure";
    this.target = null;
    this.setMixer(this.inv.def.id === "mix", true);
    this.begin();
    this.renderResults(); this.renderHud();
  },
  nextStep: function() {
    var inv = this.inv;
    if (!inv || inv.stage !== "measure") return "";
    var def = inv.def, n = inv.trials.length;
    if (def.id === "rainbow") {
      var purple = inv.trials.some(function(t) { return !t.spectral; });
      return "Tap something colourful (" + n + " of " + def.n + ")" + (n >= 3 && !purple ? ". Can you find something pink, purple or magenta?" : "");
    }
    if (def.id === "mix") return this.target ? "Slide red, green and blue until your mix looks like the " + this.target.name + " thing, then ✓ (" + n + " of " + def.n + ")" : "Tap a colourful thing to copy (" + n + " of " + def.n + ")";
    return { paper: "Tap the plain white paper", A: "Pair " + (n + 1) + ": tap ink 1", B: "Pair " + (n + 1) + ": tap ink 2", both: "Pair " + (n + 1) + ": tap where they cross" }[inv.step];
  },

  /* ---- measuring a colour from the camera ---- */
  source: function() {
    if (this.testSource) return { el: this.testSource, w: this.testSource.width, h: this.testSource.height };
    var v = $("cl-video");
    return v.videoWidth ? { el: v, w: v.videoWidth, h: v.videoHeight } : null;
  },
  layout: function() {
    var c = $("cl-canvas"), W = c.clientWidth || 800, H = c.clientHeight || 600, src = this.source(), stripH = Math.min(96, H * 0.16);
    var lay = null;
    if (src) { var k = Math.max(W / src.w, H / src.h); lay = { ox: (W - src.w * k) / 2, oy: (H - src.h * k) / 2, w: src.w * k, h: src.h * k, k: k }; }
    return { W: W, H: H, lay: lay, src: src, stripY: H - stripH - 12, stripH: stripH, reticle: { x: W / 2, y: (H - stripH) * 0.5 } };
  },
  /* The colour at a point on the screen (canvas px): the average of a small patch of the camera picture. */
  sampleAt: function(x, y) {
    var L = this.layout(), src = L.src, lay = L.lay;
    if (!src || !lay) return null;
    var xs = this.mirrored() ? L.W - x : x, sx = (xs - lay.ox) / lay.k, sy = (y - lay.oy) / lay.k;
    if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) return null;
    if (!this._patch) { var cv = document.createElement("canvas"); cv.width = PATCH; cv.height = PATCH; this._patch = cv.getContext("2d", { willReadFrequently: true }); }
    var g = this._patch, h = PATCH / 2;
    g.clearRect(0, 0, PATCH, PATCH);
    try { g.drawImage(src.el, Math.round(sx - h), Math.round(sy - h), PATCH, PATCH, 0, 0, PATCH, PATCH); } catch (e) { return null; }
    var d = g.getImageData(0, 0, PATCH, PATCH).data, lin = [0, 0, 0], n = 0;
    for (var i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; lin[0] += C.toLinear(d[i]); lin[1] += C.toLinear(d[i + 1]); lin[2] += C.toLinear(d[i + 2]); n++; }
    if (!n) return null;
    return C.srgb([lin[0] / n, lin[1] / n, lin[2] / n]);
  },
  /* A tap on the picture: measure that colour. */
  tapAt: function(x, y) {
    var rgb = this.sampleAt(x, y);
    if (!rgb) { this.toast(this.mode === "camera" ? "Tap on the camera picture" : "The camera isn't on: only 💡 Mix lights works without it", "warn"); return null; }
    var s = describe(rgb);
    this.mark = { x: x, y: y, s: s, at: performance.now() };
    return this.measured(s);
  },
  measured: function(s) {
    var inv = this.inv;
    if (!inv || inv.stage !== "measure") {
      this.free = this.free.concat([s]).slice(-30);
      this.toast(says(s), s.grey ? "info" : "ok");
      this.renderResults();
      return s;
    }
    var def = inv.def, tr = inv.trials;
    if (def.id === "rainbow" || (def.id === "mix" && !this.target)) {
      var list = def.id === "rainbow" ? tr.map(function(t) { return t; }) : tr.map(function(t) { return t.target; });
      if (s.grey) return this.reject("That's " + s.name + ": it has no main colour. Choose something colourful.");
      var like = list.filter(function(t) { return t.spectral === s.spectral && Math.abs(((t.hue - s.hue + 540) % 360) - 180) < 18; })[0];
      if (like) return this.reject("That's a lot like your " + like.name + " one: find a different colour.");
      if (def.id === "rainbow") { this.addTrial(s); return s; }
      this.target = s;
      this.toast("🎯 Copy this " + s.name + " with the three lights: slide them on the left", "info");
      this.renderHud();
      return s;
    }
    if (def.id === "mix") { this.target = s; this.renderHud(); return s; }   // tapped again: a new thing to copy
    // Inks on paper.
    if (inv.step === "paper") {
      if (s.name !== "white" && s.name !== "grey" && s.purity > 0.15) return this.reject("That doesn't look like plain paper (it's " + s.name + "): tap a white part.");
      inv.paper = s; inv.step = "A"; this.toast("📄 Paper: " + s.hex + ". Now ink 1.", "ok");
    } else if (inv.step === "A" || inv.step === "B") {
      if (C.deltaE(s.rgb, inv.paper.rgb) < 10) return this.reject("That looks like the plain paper: tap right on the ink.");
      inv.cur[inv.step] = s; inv.step = inv.step === "A" ? "B" : "both";
      this.toast("🖍 Ink " + (inv.step === "B" ? "1" : "2") + ": " + s.name, "ok");
    } else {
      var A = inv.cur.A, B = inv.cur.B, p = C.predictOverlap(A.rgb, B.rgb, inv.paper.rgb);
      var dF = C.deltaE(s.rgb, p.filters), dL = C.deltaE(s.rgb, p.light);
      inv.cur = {}; inv.step = "A";
      this.addTrial({ A: A, B: B, both: s, filters: p.filters, light: p.light, dF: dF, dL: dL, closer: dF < dL ? "filters" : "light" });
    }
    this.renderHud();
    return s;
  },
  reject: function(why) { this.inv.notCounted.push(why); this.toast("Not counted. " + why, "warn"); this.renderHud(); return null; },
  addTrial: function(t) {
    var inv = this.inv;
    t.n = inv.trials.length + 1;
    inv.trials.push(t);
    var def = inv.def;
    this.toast("✓ " + (def.id === "rainbow" ? says(t) : def.id === "mix" ? (t.matched ? "Matched the " + t.target.name + " (difference " + t.dE.toFixed(0) + ")" : "Couldn't make the " + t.target.name) : "Pair " + t.n + ": the crossing is " + t.both.name + ", closer to the " + (t.closer === "filters" ? "‘take light away’ rule" : "‘add light’ rule")), "ok");
    if (inv.trials.length >= def.n) this.complete(); else { this.renderResults(); this.renderHud(); }
  },

  /* ---- 💡 three lights ---- */
  setMixer: function(on, quiet) {
    this.mixer = !!on;
    if (on && !this.mode) this.begin();
    if (!quiet) this.toast(on ? "💡 Three lights: slide red, green and blue on the left; drag a light to move it" : "Mixer off", "info");
    this.renderHud();
  },
  mixRgb: function() { return this.levels.map(function(v) { return Math.round(255 * v); }); },
  setLevel: function(i, v) { this.levels[i] = clamp(Math.round(v * 100) / 100, 0, 1); },
  /* ✓: does your mix look like the thing? The camera checks. */
  matched: function() {
    var t = this.target, inv = this.inv;
    if (!t || !inv) return null;
    var mix = this.mixRgb(), dE = C.deltaE(mix, t.rgb);
    if (dE > 20) {
      var a = C.linear(mix), b = C.linear(t.rgb), k = [0, 1, 2].sort(function(i, j) { return Math.abs(a[j] - b[j]) - Math.abs(a[i] - b[i]); })[0];
      this.toast("Not quite (a difference of " + dE.toFixed(0) + "; 20 or less counts): the camera says your mix has too " + (a[k] > b[k] ? "much " : "little ") + CHN[k] + ".", "warn");
      return { close: false, dE: dE };
    }
    this.target = null;
    this.addTrial({ target: t, mix: mix, levels: this.levels.slice(), dE: dE, matched: true });
    return { close: true, dE: dE };
  },
  cantMatch: function() {
    var t = this.target;
    if (!t || !this.inv) return;
    this.target = null;
    this.addTrial({ target: t, mix: this.mixRgb(), levels: this.levels.slice(), dE: C.deltaE(this.mixRgb(), t.rgb), matched: false });
  },
  complete: function() {
    var inv = this.inv;
    inv.stage = "done";
    this.target = null;
    inv.report = this.report(inv);
    this.reports = this.reports.filter(function(r) { return r.id !== inv.def.id; }).concat([{ id: inv.def.id, verdict: inv.report.verdict }]);
    this.renderResults(); this.renderHud();
    var btn = document.querySelector("#screen-colour .open-results");
    if (btn) btn.click();
  },

  /* ---- the results ---- */
  report: function(inv) {
    var def = inv.def, tr = inv.trials, result, verdict, answer, fair = [];
    if (def.id === "rainbow") {
      var sp = tr.filter(function(t) { return t.spectral; }), np = tr.filter(function(t) { return !t.spectral; }), nms = sp.map(function(t) { return t.nm; });
      answer = np.length ? "no" : "yes";
      verdict = np.length ? "no: " + np.map(function(t) { return t.name; }).join(", ") + " aren't" : "all " + tr.length + " were";
      result = sp.length + " of " + tr.length + " things looked like one rainbow colour" + (sp.length ? ", from " + Math.round(Math.min.apply(null, nms)) + " nm (" + sp.filter(function(t) { return t.nm === Math.min.apply(null, nms); })[0].name + ") to " + Math.round(Math.max.apply(null, nms)) + " nm (" + sp.filter(function(t) { return t.nm === Math.max.apply(null, nms); })[0].name + ")" : "") + ". " +
        (np.length ? np.length + " (" + np.map(function(t) { return t.name; }).join(", ") + ") were in no rainbow: they're a mix of red and blue light, the two ends." : "None was off the rainbow.");
      if (!np.length) fair.push("None of your things was pink, purple or magenta, the colours to test: try one of those.");
      fair.push("A camera adjusts its colours to the room's light (white balance), so the same thing can read a little differently in another light; that's why the light is kept the same.");
    } else if (def.id === "mix") {
      var ok = tr.filter(function(t) { return t.matched; }), mean = ok.length ? ok.reduce(function(s, t) { return s + t.dE; }, 0) / ok.length : 0;
      answer = ok.length === tr.length ? "yes" : ok.length ? "some" : "no";
      verdict = ok.length + " of " + tr.length + " matched";
      result = "You copied " + ok.length + " of " + tr.length + " colours with just red, green and blue light" + (ok.length ? " (the camera's average difference: " + mean.toFixed(0) + "; under 10 is hard to tell apart)" : "") + ". " +
        ok.map(function(t) { return t.target.name + ": red " + Math.round(100 * t.levels[0]) + "%, green " + Math.round(100 * t.levels[1]) + "%, blue " + Math.round(100 * t.levels[2]) + "%"; }).join("; ") + (ok.length ? "." : "");
      fair.push("A screen can only show mixes of its own red, green and blue, and the camera sees through red, green and blue filters too, so nearly everything it sees can be copied. With real lights, the deepest cyans and violets can't be: Wright and Guild had to add red to the colour they were copying instead.");
    } else {
      var nf = tr.filter(function(t) { return t.closer === "filters"; }).length;
      answer = nf * 2 > tr.length ? "filters" : nf * 2 < tr.length ? "light" : "unclear";
      verdict = answer === "filters" ? "inks take light away" : answer === "light" ? "inks add like light" : "unclear";
      result = tr.map(function(t) { return t.A.name + " + " + t.B.name + " → " + t.both.name + ": the 'take light away' rule was " + t.dF.toFixed(0) + " off, the 'add light' rule " + t.dL.toFixed(0) + " off"; }).join(". ") + ". " +
        (answer === "filters" ? "Each time the crossing was darker, as if each ink lets only some light through." : answer === "light" ? "The crossings were closer to adding light." : "The two rules did equally well.");
      fair.push("The paper's own colour is measured first, so each ink is compared with the paper under the same light.");
      if (tr.some(function(t) { return Math.min(t.dF, t.dL) > 25; })) fair.push("Some crossings weren't close to either rule: thick felt pens hide the paper and act more like paint than filters.");
    }
    if (inv.notCounted.length) fair.push(inv.notCounted.length + " not counted: " + inv.notCounted.slice(0, 2).join(" "));
    inv.answer = answer;
    var predText = def.predict.filter(function(p) { return p.id === inv.pred; })[0].text, supported = inv.pred === answer;
    var concl = "You predicted: " + predText.charAt(0).toLowerCase() + predText.slice(1) + (inv.why ? " (because " + inv.why.replace(/\.$/, "") + ")" : "") + ". " + (supported ? "Your results support your prediction." : "Your results don't support your prediction: " + verdict + ".");
    var rows = tr.map(function(t) { return "#" + t.n + " " + (def.id === "rainbow" ? t.hex + " " + says(t) : def.id === "mix" ? t.target.hex + " → mix " + hex(t.mix) + (t.matched ? " ✓" : " ✗") : t.A.hex + " + " + t.B.hex + " → " + t.both.hex); }).join(", ");
    var text = ["Question: " + def.q, "Prediction: " + predText + (inv.why ? " (" + inv.why + ")" : ""), "What changed: " + def.change + ".", "What was measured: " + def.measure + ".", "Kept the same: " + def.same + ".",
      "Results: " + result, "Trials: " + rows, "Conclusion: " + concl, "Why: " + def.science, "Fair test: " + fair.join(" ")].join("\n");
    return { result: result, conclusion: concl, verdict: verdict, supported: supported, fair: fair, text: text };
  },
  copyReport: function() {
    var inv = this.inv, self = this;
    if (!inv || !inv.report) return;
    var text = "Colours of light investigation\n\n" + inv.report.text, ok = function() { self.toast("Report copied: paste it into your notes or a document.", "ok"); };
    var dl = function() { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = "colour-investigation.txt"; document.body.appendChild(a); a.click(); a.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, dl); else dl();
  },

  /* ---- starting ---- */
  begin: function() {
    var self = this;
    $("cl-start").hidden = true;
    if (this.mode) { this.renderHud(); return; }
    this.mode = "camera";
    if (!this.testSource) {
      this.status("Starting the camera…", "");
      startCamera($("cl-video"), this.settings.back).then(function() { self.renderHud(); }, function(err) { self.toast(cameraError(err) + " 💡 Mix lights still works.", "warn"); self.mode = "none"; self.renderHud(); });
    }
    this.run();
  },
  run: function() {
    var self = this;
    this.stop(); this.live = true; keepAwake(true);
    var loop = function(now) { if (!self.live) return; self.raf = requestAnimationFrame(loop); self.frame(now || performance.now()); };
    this.raf = requestAnimationFrame(loop);
  },
  stop: function() { this.live = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; keepAwake(false); },
  frame: function(now) {
    var L = this.layout(), rgb = this.sampleAt(L.reticle.x, L.reticle.y);
    this.live0 = rgb ? describe(rgb) : null;
    this.renderHud();
    this.draw(now);
  },
  renderHud: function() {
    if (this.made) return this.prismHud();
    var inv = this.inv, measuring = !!(inv && inv.stage === "measure"), msg, cls = "";
    $("cl-hud").hidden = !measuring || !this.mode;
    if (measuring) { this.setText("cl-hud-n", inv.def.icon + " " + inv.def.q); this.setText("cl-hud-how", this.nextStep()); }
    var mb = $("cl-mix"), showMix = !!this.mode && !(inv && inv.stage === "measure" && inv.def.id !== "mix");
    if (mb.hidden !== !showMix) mb.hidden = !showMix;
    mb.classList.toggle("accent", this.mixer);
    if (!this.mode) msg = "Choose a question to investigate, or just look.";
    else if (inv && inv.stage === "done") msg = "Finished: your results and conclusion are in Results. ⟲ for a new question.";
    else if (this.mode === "none") msg = "No camera: 💡 Mix lights still works.";
    else if (this.target) msg = "🎯 Mix the " + this.target.name + " (" + this.target.hex + "): slide red, green and blue, then ✓ when it looks the same.";
    else if (this.live0) { msg = "⊕ " + says(this.live0) + ". Tap anything to measure it."; cls = this.live0.grey ? "" : "ok"; }
    else msg = "Point the camera at something colourful, and tap it.";
    this.status(msg, cls);
  },

  /* ---- drawing ---- */
  draw: function(now) {
    var c = $("cl-canvas"), d = fit(c), g = c.getContext("2d"), L = this.layout(), W = L.W, H = L.H, self = this;
    if (!W || !H) return;
    g.setTransform(d.dpr, 0, 0, d.dpr, 0, 0);
    g.fillStyle = "#0f172a"; g.fillRect(0, 0, W, H);
    if (L.src && L.lay) { g.save(); if (this.mirrored()) { g.translate(W, 0); g.scale(-1, 1); } g.drawImage(L.src.el, L.lay.ox, L.lay.oy, L.lay.w, L.lay.h); g.restore(); }
    if (!this.mode) return;
    this.hits = [];
    if (this.made) return this.drawPrism(g, L);
    // The crosshair, with the live colour.
    var R = L.reticle, lv = this.live0;
    if (L.src) {
      g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = 2;
      g.beginPath(); g.arc(R.x, R.y, 14, 0, 2 * Math.PI); g.moveTo(R.x - 24, R.y); g.lineTo(R.x - 8, R.y); g.moveTo(R.x + 8, R.y); g.lineTo(R.x + 24, R.y); g.moveTo(R.x, R.y - 24); g.lineTo(R.x, R.y - 8); g.moveTo(R.x, R.y + 8); g.lineTo(R.x, R.y + 24); g.stroke();
      if (lv) { g.fillStyle = lv.hex; g.strokeStyle = "#fff"; roundRect(g, R.x + 30, R.y - 14, 28, 28, 6); g.fill(); g.stroke(); txt(g, lv.grey ? lv.name : lv.spectral ? lv.name + " · " + Math.round(lv.nm) + " nm" : lv.name + " · no rainbow", R.x + 64, R.y + 5, 14, "left", "#fff"); }
    }
    // The last measured colour: its wave, magnified.
    var m = this.mark;
    if (m && this.settings.waves && !(this.mixer && W < 640)) this.drawWave(g, m, W);
    if (this.mixer) this.drawMixer(g, L, now);
    this.drawStrip(g, L);
  },
  /* A measured colour's light wave, 50,000 times bigger, from where you tapped. */
  drawWave: function(g, m, W) {
    var s = m.s, dir = m.x < W * 0.6 ? 1 : -1, x0 = m.x + dir * 18, y0 = m.y;
    g.save();
    g.strokeStyle = "#fff"; g.lineWidth = 3; g.fillStyle = s.hex;
    g.beginPath(); g.arc(m.x, m.y, 12, 0, 2 * Math.PI); g.fill(); g.stroke();
    var waves = s.grey ? [] : s.spectral ? [s.nm] : [450, 650];
    waves.forEach(function(nm, i) {
      var lp = C.magnifiedPx(nm, MAG), amp = 16, n = Math.min(4, Math.floor((dir > 0 ? W - x0 - 10 : x0 - 10) / lp));
      if (n < 1) return;
      g.strokeStyle = css(C.spectrumRgb(nm)); g.lineWidth = 3; g.beginPath();
      for (var k = 0; k <= n * 40; k++) { var t = k / 40, x = x0 + dir * t * lp, y = y0 + (i ? 10 : 0) - amp * Math.sin(2 * Math.PI * t); if (k) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
      if (!i) {
        var by = y0 + 30, xe = x0 + dir * lp;
        g.strokeStyle = GOLD; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, by - 5); g.lineTo(x0, by + 5); g.moveTo(x0, by); g.lineTo(xe, by); g.moveTo(xe, by - 5); g.lineTo(xe, by + 5); g.stroke();
      }
    });
    var lab = s.grey ? s.name + ": no main colour, so no one wave" : s.spectral ? "one wave of " + s.name + " light: " + Math.round(s.nm) + " nm, drawn 50,000 × bigger" : s.name + ": red and blue waves together; no single wave";
    txt(g, lab, x0 + dir * 4, y0 + 52, 13, dir > 0 ? "left" : "right", "#fff");
    if (s.spectral) txt(g, (s.nm / 1000).toFixed(2) + " µm × 50,000 = " + (s.nm * MAG / 1e7).toFixed(1) + " cm · " + Math.round(C.frequencyTHz(s.nm)) + " million million waves a second", x0 + dir * 4, y0 + 70, 11, dir > 0 ? "left" : "right", "#cbd5e1");
    g.restore();
  },
  /* The rainbow along the bottom, with every colour measured so far. */
  drawStrip: function(g, L) {
    var x = 14, y = L.stripY, w = L.W - 28, h = L.stripH, self = this, offW = Math.min(110, w * 0.2), bw = w - offW - 16, bx = x + 8, by = y + 22, bh = Math.max(14, h - 46);
    g.fillStyle = "rgba(2,6,23,0.78)"; roundRect(g, x, y, w, h, 12); g.fill();
    txt(g, "the rainbow: wavelength of light", x + 10, y + 15, 11, "left", "#94a3b8");
    for (var i = 0; i < bw; i++) { var nm = 380 + 320 * i / bw; g.fillStyle = css(C.spectrumRgb(nm)); g.fillRect(bx + i, by, 1.5, bh); }
    var X = function(nm) { return bx + (nm - 380) / 320 * bw; };
    g.fillStyle = "#94a3b8"; g.font = "10px system-ui"; g.textAlign = "center";
    [400, 450, 500, 550, 600, 650, 700].forEach(function(nm) { g.fillText(nm + "", X(nm), by + bh + 11); });
    // Off the rainbow: purples.
    var ox = bx + bw + 10, gr = g.createLinearGradient(ox, 0, ox + offW, 0); gr.addColorStop(0, "#d01060"); gr.addColorStop(1, "#7020d0");
    g.fillStyle = gr; g.fillRect(ox, by, offW - 6, bh);
    txt(g, "not in the rainbow", ox + (offW - 6) / 2, by + bh + 12, 10, "center", "#cbd5e1");
    var list = this.inv ? (this.inv.def.id === "rainbow" ? this.inv.trials : this.inv.def.id === "mix" ? this.inv.trials.map(function(t) { return t.target; }) : []) : this.free;
    var marks = list.concat(this.live0 && !this.live0.grey ? [{ live: true, s: this.live0 }] : []);
    var k = 0;
    marks.forEach(function(e) {
      var s = e.live ? e.s : e, px = s.spectral ? X(s.nm) : ox + 10 + (k++ * 14) % Math.max(14, offW - 26);
      if (s.grey) return;
      if (e.live) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.moveTo(px, by - 6); g.lineTo(px, by + bh + 2); g.stroke(); return; }
      g.fillStyle = s.hex; g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.moveTo(px, by - 2); g.lineTo(px - 6, by - 12); g.lineTo(px + 6, by - 12); g.closePath(); g.fill(); g.stroke();
    });
  },
  /* 💡 three lights: spotlights mixing where they overlap, and their brightness sliders. */
  mixerGeom: function(L) {
    var W = L.W, narrow = W < 640, r = Math.min(L.W, L.H) * (narrow ? 0.1 : 0.11), cx = W * (narrow ? 0.7 : 0.74), cy = L.H * (narrow ? 0.47 : 0.32);
    if (!this.spots) this.spots = [[-0.55, -0.35], [0.55, -0.35], [0, 0.6]];
    var sh = Math.min(narrow ? 130 : 170, L.stripY - 190), top = L.stripY - 22 - sh;
    return { narrow: narrow, r: r, cx: cx, cy: cy, spots: this.spots.map(function(o) { return { x: cx + o[0] * r, y: cy + o[1] * r }; }), sl: [0, 1, 2].map(function(i) { return { x: 30 + i * 38, top: top, h: sh }; }), sw: { x: 30 + 3 * 38 + 34, y: top + sh - 30 } };
  },
  drawMixer: function(g, L, now) {
    var M = this.mixerGeom(L), self = this, lv = this.levels;
    // The lights, on a dark wall so they add.
    g.save();
    g.fillStyle = "rgba(0,0,0,0.82)"; g.beginPath(); g.arc(M.cx, M.cy + 0.05 * M.r, M.r * 2.1, 0, 2 * Math.PI); g.fill();
    g.globalCompositeOperation = "lighter";
    M.spots.forEach(function(s, i) {
      var col = [0, 0, 0]; col[i] = Math.round(255 * lv[i]);
      g.fillStyle = css(col); g.beginPath(); g.arc(s.x, s.y, M.r * 1.05, 0, 2 * Math.PI); g.fill();
    });
    g.restore();
    M.spots.forEach(function(s, i) { txt(g, CHN[i], s.x + (i === 2 ? 0 : (i ? 1 : -1) * M.r * 0.55), s.y + (i === 2 ? M.r * 0.6 : -M.r * 0.5), 12, "center", "#fff"); });
    txt(g, "drag a light to move it", M.cx, M.cy + M.r * 2.1 + 16, 11, "center", "#cbd5e1");
    // Sliders.
    M.sl.forEach(function(s, i) {
      g.fillStyle = "rgba(2,6,23,0.8)"; roundRect(g, s.x - 13, s.top - 8, 26, s.h + 16, 10); g.fill();
      var fy = s.top + s.h * (1 - lv[i]);
      g.fillStyle = CH[i]; g.fillRect(s.x - 6, fy, 12, s.top + s.h - fy);
      g.fillStyle = "#fff"; g.beginPath(); g.arc(s.x, fy, 9, 0, 2 * Math.PI); g.fill();
      txt(g, Math.round(100 * lv[i]) + "%", s.x, s.top - 14, 11, "center", "#fff");
      txt(g, CHN[i][0].toUpperCase(), s.x, s.top + s.h + 22, 13, "center", CH[i]);
    });
    // Your mix, and the thing to copy.
    var sw = M.sw, mix = this.mixRgb();
    g.fillStyle = css(mix); g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(sw.x, sw.y, 26, 0, 2 * Math.PI); g.fill(); g.stroke();
    txt(g, "your mix: " + C.colourName(mix), sw.x + 34, sw.y + 5, 13, "left", "#fff");
    if (this.target) {
      var ty = sw.y - 66;
      g.fillStyle = this.target.hex; g.beginPath(); g.arc(sw.x, ty, 26, 0, 2 * Math.PI); g.fill(); g.stroke();
      txt(g, "copy this " + this.target.name, sw.x + 34, ty + 5, 13, "left", "#fff");
      var bw = this.button(g, sw.x + 34, sw.y + 18, M.narrow ? "✓ Same" : "✓ Looks the same", "#16a34a", function() { self.matched(); });
      this.button(g, sw.x + 34 + bw + 8, sw.y + 18, "✗ Can't", "#475569", function() { self.cantMatch(); });
    }
  },
  /* A button drawn on the picture; tapping it calls fn. */
  button: function(g, x, y, label, bg, fn) {
    g.font = "700 13px system-ui"; var w = g.measureText(label).width + 22, h = 30;
    g.fillStyle = bg; roundRect(g, x, y, w, h, 15); g.fill();
    g.fillStyle = "#fff"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(label, x + 11, y + h / 2); g.textBaseline = "alphabetic";
    this.hits.push({ x: x, y: y, w: w, h: h, fn: fn, label: label });
    return w;
  },
  /* ---- pointer: buttons, sliders, lights; anywhere else measures a colour ---- */
  down: function(x, y) {
    if (!this.mode) return null;
    for (var i = 0; i < this.hits.length; i++) { var b = this.hits[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.fn(); return { button: b.label }; } }
    if (this.made) {
      var T = this.prismGeom(this.layout()).torch;
      if (Math.hypot(x - T.x, y - T.y) < 48) { this.drag = { torch: true }; this.move(x, y); return { spot: "torch" }; }
      return null;
    }
    if (this.mixer) {
      var M = this.mixerGeom(this.layout());
      for (var k = 0; k < 3; k++) { var s = M.sl[k]; if (Math.abs(x - s.x) < 20 && y > s.top - 14 && y < s.top + s.h + 14) { this.drag = { slider: k }; this.move(x, y); return { slider: k }; } }
      for (k = 2; k >= 0; k--) { var p = M.spots[k]; if (Math.hypot(x - p.x, y - p.y) < M.r * 0.5) { this.drag = { spot: k, dx: p.x - x, dy: p.y - y }; return { spot: k }; } }
    }
    return { sample: this.tapAt(x, y) };
  },
  move: function(x, y) {
    var dr = this.drag;
    if (!dr) return;
    if (dr.torch) return this.aimTorch(x, y);
    var M = this.mixerGeom(this.layout());
    if (dr.slider != null) { var s = M.sl[dr.slider]; this.setLevel(dr.slider, 1 - (y - s.top) / s.h); }
    else { this.spots[dr.spot] = [(x + dr.dx - M.cx) / M.r, (y + dr.dy - M.cy) / M.r].map(function(v) { return clamp(v, -1.6, 1.6); }); }
  },
  up: function() { this.drag = null; },

  /* ---------- a made experiment: the prism ---------- */
  investigate: function(desc) {
    var self = this;
    if (self.made) self.made.close();
    self.made = makeInvestigation(desc, {
      prefix: "cl",
      applyTrial: function(v) { self.applyTrial(v); },
      matches: function(v) { return self.prism.colour === v.colour && self.prism.material === v.material; },
      toast: function(m, k) { self.toast(m, k); },
      status: function(m, c) { self.status(m, c); }
    });
    this.setMixer(false, true);
    var note = $("cl-start-inv");
    note.textContent = "Your experiment: " + desc.question;
    note.hidden = false;
  },
  stopInvestigation: function() {
    if (this.made) this.made.close();
    this.made = null;
    $("cl-start-inv").hidden = true;
    this.renderHud();
  },
  /* Set up one trial: its colour and prism, the torch away from the line. */
  applyTrial: function(v) {
    this.prism.colour = v.colour; this.prism.material = v.material;
    this.prism.angle = v.angle > 60 ? v.angle - 14 : v.angle + 14;
    if (!this.mode) this.begin(); else this.renderHud();
  },
  /* The prism on the picture: point up, a little right of the middle; light goes in the left face. */
  prismGeom: function(L) {
    var side = Math.min(L.W * 0.34, L.stripY * 0.6), h = side * Math.cos(PRISM_APEX / 2 * Math.PI / 180);
    var cx = L.W * 0.6, cy = L.stripY * 0.52;
    var A = { x: cx, y: cy - h * 2 / 3 }, BL = { x: cx - side / 2, y: cy + h / 3 }, BR = { x: cx + side / 2, y: cy + h / 3 };
    var P = { x: (A.x + BL.x) / 2, y: (A.y + BL.y) / 2 }, a = (this.prism.angle - PRISM_APEX / 2) * Math.PI / 180, R = side * 0.95;
    return { side: side, A: A, BL: BL, BR: BR, P: P, R: R, a: a, torch: { x: P.x - Math.cos(a) * R, y: P.y + Math.sin(a) * R } };
  },
  /* Drag the torch round the spot where the light goes in: that sets the angle. */
  aimTorch: function(x, y) {
    var G = this.prismGeom(this.layout()), mx = x - G.P.x, my = -(y - G.P.y);
    var deg = Math.atan2(-my, -mx) * 180 / Math.PI + PRISM_APEX / 2;
    deg = clamp(deg, 0, 88);
    var t = this.made && this.made.target();
    if (t && Math.abs(deg - t.values.angle) < 1) deg = t.values.angle;   // clicks onto the line
    this.prism.angle = Math.round(deg * 10) / 10;
  },
  measurePrism: function() {
    var p = this.prism, r = tracePrism({ angle: p.angle, nm: LIGHT_COLOURS[p.colour], material: p.material });
    this.made.run({ hand: p.angle, outputs: { dev: r.dev } });
    this.madeSaid = performance.now();
  },
  prismHud: function() {
    $("cl-hud").hidden = true; $("cl-mix").hidden = true;
    if (performance.now() - (this.madeSaid || -1e9) < 3000) return;
    var t = this.made.target();
    if (!t) { this.status("Done: the answer is on the card.", "ok"); return; }
    var on = Math.abs(this.prism.angle - t.values.angle) < 0.05;
    this.status(on ? "On the line: the light goes in at " + Math.round(t.values.angle) + "°. Press 📐 Measure." :
      "Drag the torch to the dashed line (" + Math.round(t.values.angle) + "°). Now it's " + Math.round(this.prism.angle) + "°.", on ? "ok" : "");
  },
  drawPrism: function(g, L) {
    var G = this.prismGeom(L), p = this.prism, self = this, rad = Math.PI / 180;
    var r = tracePrism({ angle: p.angle, nm: LIGHT_COLOURS[p.colour], material: p.material });
    var rgb = C.spectrumRgb(LIGHT_COLOURS[p.colour]), col = "rgb(" + rgb.join(",") + ")";
    g.fillStyle = "rgba(2,6,23,0.6)"; g.fillRect(0, 0, L.W, L.H);
    // The dashed line where the torch goes, for this trial.
    var t = this.made.target();
    if (t) {
      var ta = (t.values.angle - PRISM_APEX / 2) * rad, tx = G.P.x - Math.cos(ta) * G.R * 1.15, ty = G.P.y + Math.sin(ta) * G.R * 1.15;
      g.strokeStyle = "rgba(111,227,165,0.95)"; g.lineWidth = 2; g.setLineDash([8, 6]);
      g.beginPath(); g.moveTo(G.P.x, G.P.y); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
      txt(g, "torch here: " + Math.round(t.values.angle) + "°", tx - 6, ty + 18, 13, "left", "#6fe3a5");
    }
    // The face's normal, dotted, and the angle in.
    var nx = Math.cos(PRISM_APEX / 2 * rad), ny = Math.sin(PRISM_APEX / 2 * rad);   // inward normal, canvas
    g.strokeStyle = "rgba(226,232,240,0.5)"; g.lineWidth = 1; g.setLineDash([3, 4]);
    g.beginPath(); g.moveTo(G.P.x - nx * 70, G.P.y - ny * 70); g.lineTo(G.P.x + nx * 50, G.P.y + ny * 50); g.stroke(); g.setLineDash([]);
    // The prism.
    var tint = { crown: "rgba(186,230,253,0.18)", flint: "rgba(254,240,138,0.2)", water: "rgba(56,189,248,0.25)" }[p.material];
    g.fillStyle = tint; g.strokeStyle = "rgba(226,232,240,0.9)"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(G.A.x, G.A.y); g.lineTo(G.BL.x, G.BL.y); g.lineTo(G.BR.x, G.BR.y); g.closePath(); g.fill(); g.stroke();
    txt(g, { crown: "crown glass", flint: "flint glass", water: "water" }[p.material], (G.BL.x + G.BR.x) / 2, G.BL.y + 22, 13, "center", "#e2e8f0");
    // The light: in, through, out.
    g.lineCap = "round";
    g.strokeStyle = col; g.lineWidth = 4; g.shadowColor = col; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(G.torch.x, G.torch.y); g.lineTo(G.P.x, G.P.y); g.stroke();
    if (r.inside) {
      // Where the ray inside meets the right face.
      var d = { x: r.inside[0], y: -r.inside[1] }, ex = G.BR.x - G.A.x, ey = G.BR.y - G.A.y;
      var den = d.x * ey - d.y * ex, s = ((G.A.x - G.P.x) * ey - (G.A.y - G.P.y) * ex) / den, Q = { x: G.P.x + d.x * s, y: G.P.y + d.y * s };
      var u = ((G.A.x - G.P.x) * d.y - (G.A.y - G.P.y) * d.x) / den;
      if (s > 0 && u >= 0 && u <= 1) {   // it reaches the right face: Q = A + u·(BR − A)
        g.beginPath(); g.moveTo(G.P.x, G.P.y); g.lineTo(Q.x, Q.y); g.stroke();
        if (r.out) {
          var o = { x: r.out[0], y: -r.out[1] }, far = L.W + L.H;
          g.beginPath(); g.moveTo(Q.x, Q.y); g.lineTo(Q.x + o.x * far, Q.y + o.y * far); g.stroke();
          g.shadowBlur = 0;
          // Where it would have gone, dashed, and how much it turned.
          var di = { x: Math.cos(G.a), y: -Math.sin(G.a) };
          g.strokeStyle = "rgba(226,232,240,0.55)"; g.lineWidth = 1.5; g.setLineDash([6, 6]);
          g.beginPath(); g.moveTo(G.P.x, G.P.y); g.lineTo(G.P.x + di.x * G.side * 1.6, G.P.y + di.y * G.side * 1.6); g.stroke(); g.setLineDash([]);
          txt(g, "turned " + r.dev.toFixed(1) + "°", Q.x + o.x * 90 + 8, Q.y + o.y * 90 + 4, 15, "left", "#fde68a");
        } else txt(g, "trapped: it reflects inside", Q.x + 10, Q.y, 14, "left", "#fca5a5");
      }
    }
    g.shadowBlur = 0;
    // The torch: drag it.
    g.save(); g.translate(G.torch.x, G.torch.y); g.rotate(-G.a);
    g.fillStyle = this.drag && this.drag.torch ? "#fbbf24" : "#cbd5e1"; roundRect(g, -34, -9, 34, 18, 4); g.fill();
    g.fillStyle = col; g.fillRect(-4, -9, 4, 18);
    g.restore();
    txt(g, p.colour + " light · " + Math.round(p.angle) + "° in", G.torch.x, G.torch.y - 18, 13, "center", "#fff");
    // Measure.
    if (t) this.button(g, L.W / 2 - 60, L.stripY + L.stripH - 34, "📐 Measure", "#2563eb", function() { self.measurePrism(); });
  },

  /* ---- results panel ---- */
  renderResults: function() {
    var inv = this.inv, self = this;
    this.setText("cl-head", this.reports.length + " of " + INVESTIGATIONS.length);
    this.setText("cl-count", String(inv ? inv.trials.length : this.free.length));
    this.setText("cl-summary", inv ? inv.def.icon + " " + inv.def.q + (inv.stage === "done" ? "" : " (" + inv.trials.length + " of " + inv.def.n + " so far)") : this.free.length ? "The colours you've measured, below. Choose a question to investigate." : "Choose a question to investigate, or just look.");
    var has = !!(inv && inv.trials.length);
    $("cl-graph-wrap").hidden = !has;
    if (has && this.panels && this.panels.resultsVisible()) {
      var gc = $("cl-graph"), gd = fit(gc), gx = gc.getContext("2d");
      gx.setTransform(gd.dpr, 0, 0, gd.dpr, 0, 0); gx.clearRect(0, 0, gc.clientWidth, gc.clientHeight);
      drawGraph(gx, gc.clientWidth, gc.clientHeight, inv);
      this.setText("cl-graph-key", inv.def.id === "rainbow" ? "Each thing, placed on the rainbow by the wavelength it looks like. Purples, pinks and magentas go off the end." : inv.def.id === "mix" ? "Each row: the real thing (left) and your red-green-blue mix (right), with how different the camera found them." : "Each row: ink 1, ink 2, the real crossing, then what each rule predicted, with how far off it was.");
    }
    var rep = inv && inv.stage === "done" ? inv.report : null;
    $("cl-report").hidden = !rep;
    if (rep) { this.setText("cl-rep-result", rep.result); this.setText("cl-rep-concl", rep.conclusion); this.setText("cl-rep-sci", inv.def.science); this.setText("cl-rep-fair", rep.fair.join(" ")); }
    var rows = $("cl-rows"); rows.textContent = "";
    var add = function(cells, swatch) { var tr = document.createElement("tr"); cells.forEach(function(x, i) { var td = document.createElement("td"); if (i === 0 && swatch) { var sp = document.createElement("span"); sp.className = "cl-sw"; sp.style.background = swatch; td.appendChild(sp); } td.appendChild(document.createTextNode(x)); tr.appendChild(td); }); rows.appendChild(tr); };
    if (!inv || inv.def.id === "rainbow") (inv ? inv.trials : this.free).forEach(function(s, i) { add([s.hex, s.name, s.grey ? "—" : s.spectral ? Math.round(s.nm) + " nm" : "no rainbow"], s.hex); });
    else if (inv.def.id === "mix") inv.trials.forEach(function(t) { add([t.target.hex, t.target.name, (t.matched ? "✓ " : "✗ ") + hex(t.mix) + " (" + t.dE.toFixed(0) + ")"], t.target.hex); });
    else inv.trials.forEach(function(t) { add([t.both.hex, t.A.name + " + " + t.B.name, t.closer === "filters" ? "takes away (" + t.dF.toFixed(0) + " vs " + t.dL.toFixed(0) + ")" : "adds (" + t.dL.toFixed(0) + " vs " + t.dF.toFixed(0) + ")"], t.both.hex); });
    $("cl-table").hidden = !rows.children.length;
    var ul = $("cl-checks"); ul.textContent = "";
    INVESTIGATIONS.forEach(function(d) {
      var r = self.reports.filter(function(x) { return x.id === d.id; })[0], li = document.createElement("li");
      li.className = r ? "done" : ""; li.textContent = (r ? "✓ " : "○ ") + d.icon + " " + d.q + (r ? " → " + r.verdict : "");
      ul.appendChild(li);
    });
  },

  newQuestion: function() {
    this.inv = null; this.target = null;
    $("cl-plan").hidden = true; $("cl-start").hidden = false;
    this.renderHud(); this.renderResults();
  },
  useSource: function(el) { this.testSource = el; },
  leave: function() {
    this.stop();
    stopCamera();
    this.mode = null; this.mark = null; this.target = null; this.drag = null; this.mixer = false;
    $("cl-start").hidden = false; $("cl-plan").hidden = true; $("cl-hud").hidden = true;
    this.panels.closeSheets();
    this.status("Choose a question to investigate, or just look.", "");
  },
  enter: function() { var self = this; requestAnimationFrame(function() { self.draw(performance.now()); self.renderResults(); }); },

  init: function() {
    var self = this;
    this.loadSettings();
    this.testing = /[?&]test\b/.test(location.search);
    this.panels = makePanels($("screen-colour"), "colour", function() { self.renderResults(); });
    var qs = $("cl-questions");
    INVESTIGATIONS.concat([{ id: "look", icon: "🔍", q: "Just look: point at anything" }]).forEach(function(d) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "q-question"; b.setAttribute("data-inv", d.id); b.textContent = d.icon + " " + d.q;
      b.addEventListener("click", function() { self.choose(d.id); });
      qs.appendChild(b);
    });
    $("cl-predict-next").addEventListener("click", function() { self.predicted(); });
    $("cl-method-back").addEventListener("click", function() { self.showPlan("predict"); });
    $("cl-method-go").addEventListener("click", function() { self.go(); });
    $("cl-plan-x").addEventListener("click", function() { $("cl-plan").hidden = true; if (self.inv && self.inv.stage === "predict") { self.inv = null; self.renderResults(); $("cl-start").hidden = false; } });
    $("cl-new").addEventListener("click", function() { self.newQuestion(); });
    $("cl-method-show").addEventListener("click", function() { if (self.inv) self.showPlan("method"); });
    $("cl-copy").addEventListener("click", function() { self.copyReport(); });
    $("cl-clear").addEventListener("click", function() { self.reports = []; self.free = []; self.newQuestion(); });
    $("cl-mix").addEventListener("click", function() { self.setMixer(!self.mixer); });
    var cv = $("cl-canvas"), at = function(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    $("cl-inv-x").addEventListener("click", function() { self.stopInvestigation(); });
    cv.addEventListener("pointerdown", function(e) { var p = at(e), r = self.down(p.x, p.y); if (r && (r.slider != null || r.spot != null)) { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) {} } });
    cv.addEventListener("pointermove", function(e) { if (self.drag) { var p = at(e); self.move(p.x, p.y); } });
    cv.addEventListener("pointerup", function() { self.up(); });
    cv.addEventListener("pointercancel", function() { self.up(); });
    var back = $("cl-backcam"), waves = $("cl-waves");
    back.checked = this.settings.back; waves.checked = this.settings.waves;
    back.addEventListener("change", function() { self.settings.back = back.checked; self.saveSettings(); if (self.mode === "camera" && !self.testSource) { stopCamera(); startCamera($("cl-video"), self.settings.back); } });
    waves.addEventListener("change", function() { self.settings.waves = waves.checked; self.saveSettings(); });
    window.addEventListener("resize", function() { if (!$("screen-colour").hidden && !self.live) self.draw(performance.now()); });
    if (store.get("colour-results", false) !== true) $("screen-colour").classList.remove("results-open");
    this.status("Choose a question to investigate, or just look.", "");
    this.renderResults();
  }
};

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
/* The investigation's graph, in the Results panel. */
function drawGraph(g, w, h, inv) {
  var def = inv.def, tr = inv.trials;
  g.save(); g.font = "12px system-ui"; g.textBaseline = "middle";
  if (def.id === "rainbow") {
    var bx = 10, bw = w * 0.74, by = h * 0.45, bh = 26, ox = bx + bw + 12, ow = w - ox - 10;
    for (var i = 0; i < bw; i++) { g.fillStyle = css(C.spectrumRgb(380 + 320 * i / bw)); g.fillRect(bx + i, by, 1.5, bh); }
    var gr = g.createLinearGradient(ox, 0, ox + ow, 0); gr.addColorStop(0, "#d01060"); gr.addColorStop(1, "#7020d0"); g.fillStyle = gr; g.fillRect(ox, by, ow, bh);
    g.fillStyle = "#64748b"; g.textAlign = "center";
    [400, 500, 600, 700].forEach(function(nm) { g.fillText(nm + " nm", bx + (nm - 380) / 320 * bw, by + bh + 14); });
    g.fillText("no rainbow", ox + ow / 2, by + bh + 14);
    var k = 0;
    tr.forEach(function(s, j) {
      var x = s.spectral ? bx + (s.nm - 380) / 320 * bw : ox + 12 + (k++ * 16) % Math.max(16, ow - 20), y = by - 16 - (j % 3) * 22;
      g.strokeStyle = "#94a3b8"; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y + 9); g.lineTo(x, by); g.stroke();
      g.fillStyle = s.hex; g.strokeStyle = "#334155"; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 9, 0, 2 * Math.PI); g.fill(); g.stroke();
    });
  } else {
    var rowH = Math.min(46, (h - 10) / Math.max(1, tr.length)), ncell = def.id === "mix" ? 2 : 5, pitch = Math.min(rowH + 18, (w - 150) / ncell), sz = Math.min(rowH - 12, pitch - 8);
    tr.forEach(function(t, j) {
      var y = 6 + j * rowH, cells = def.id === "mix" ? [[t.target.hex, "the thing"], [css(t.mix), "your mix"]] : [[t.A.hex, "ink 1"], [t.B.hex, "ink 2"], [t.both.hex, "real"], [css(t.filters), "− light"], [css(t.light), "+ light"]];
      cells.forEach(function(cell, i) {
        var x = 8 + i * pitch;
        g.fillStyle = cell[0]; g.strokeStyle = "#334155"; g.lineWidth = 1; roundRect(g, x, y, sz, sz, 6); g.fill(); g.stroke();
        if (!j) { g.fillStyle = "#64748b"; g.textAlign = "center"; g.font = "10px system-ui"; g.fillText(cell[1], x + sz / 2, y + sz + 7); }
      });
      g.fillStyle = "#334155"; g.textAlign = "left"; g.font = "12px system-ui";
      var lx = 8 + cells.length * pitch;
      g.fillText(def.id === "mix" ? (t.matched ? "✓ " : "✗ ") + "difference " + t.dE.toFixed(0) : (t.closer === "filters" ? "take away" : "add") + " is closer (" + Math.min(t.dF, t.dL).toFixed(0) + ")", lx, y + sz / 2);
    });
  }
  g.restore();
}
