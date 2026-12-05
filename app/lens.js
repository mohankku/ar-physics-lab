/* Experiment 9 in the app: the lens bench. Box something in the camera
 * picture: that's the object. Put up to four lenses (convex or concave) on
 * a straight bench between it and your eye, and slide them. A round view on
 * the picture shows what your eye would see: the real picture zoomed by the
 * magnification, turned upside down when the image is, and blurred when
 * your eye couldn't focus on it. The strip at the bottom shows the bench
 * from the side: the object, the lenses with their focal points, the rays
 * from the object's tip to your eye, and the images the lenses make.
 * Presets: a magnifying glass, a microscope, Kepler's and Galileo's
 * telescopes. Physics: core/lens.js. */
import * as AR from "../core/index.js";
import { Sounds } from "../lab/sounds.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { startCamera, stopCamera, cameraError } from "./camera.js";
import { makeInvestigation } from "./investigate.js";

var CAM_FOV = 0.8;             // rad: about how tall the camera's view is (for how blurry things look)
var MAX_ZOOM = 60;
var PILL_FONT = "600 15px system-ui, sans-serif";

function fmtLen(m) {
  if (!isFinite(m)) return "far away";
  var a = Math.abs(m);
  return a < 0.995 ? Math.round(a * 100) + " cm" : (a < 9.95 ? a.toFixed(1).replace(/\.0$/, "") : Math.round(a)) + " m";
}
function fmtMag(M) {
  if (!isFinite(M) || Math.abs(M) > 999) return "huge";
  var a = Math.abs(M);
  return "×" + (a >= 10 ? Math.round(a) : a >= 0.995 ? a.toFixed(1) : a.toFixed(2));
}
function fLabel(f) { return (f > 0 ? "+" : "−") + Math.round(Math.abs(f) * 100); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export var Lenses = {
  settings: null, panels: null,
  mode: null, live: false, raf: 0, frozen: false,
  lenses: [], nextId: 1, sel: null,
  box: null, picking: true, drag: null,
  v: null, solved: {}, records: [], fromPreset: false,
  testSource: null, _ui: {}, _toolsKey: "",
  inv: null,             // a made experiment being run (investigate.js)

  loadSettings: function() {
    var s = store.get("lens", {});
    this.settings = {
      L: AR.BENCH_LENGTHS.indexOf(s.L) >= 0 ? s.L : 1,
      sound: s.sound !== false,
      back: s.back !== false
    };
    Sounds.enabled = this.settings.sound;
  },
  saveSettings: function() { store.set("lens", this.settings); },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id);
    el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("g-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("g-toast");
    el.textContent = msg;
    el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 3200);
  },

  /* ---- the bench ---- */
  L: function() { return this.settings.L; },
  selected: function() { var id = this.sel; return this.lenses.filter(function(l) { return l.id === id; })[0] || null; },
  touched: function() { this.fromPreset = false; },
  setDistance: function(L, quiet) {
    var old = this.settings.L;
    L = Number(L);
    if (AR.BENCH_LENGTHS.indexOf(L) < 0) return;
    this.lenses.forEach(function(l) {
      var fromEye = old - l.x;
      l.x = fromEye < L - 0.005 ? L - fromEye : l.x * L / old;   // keep eyepieces where they are
    });
    this.settings.L = L;
    this.saveSettings();
    this.renderDist();
    if (!quiet) { this.touched(); this.toast("The object is now " + fmtLen(L) + " from your eye.", "info"); }
  },
  addLens: function(key) {
    var k = AR.lensKind(key), L = this.L();
    if (!k) return null;
    if (this.lenses.length >= AR.MAX_LENSES) { this.toast("Four lenses is the most. Remove one first (select it, then 🗑).", "warn"); return null; }
    // Into the middle of the biggest free gap on the bench.
    var xs = [0].concat(AR.sortLenses(this.lenses).map(function(l) { return l.x; })).concat([L]), best = 0, at = L / 2;
    for (var i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > best) { best = xs[i] - xs[i - 1]; at = (xs[i] + xs[i - 1]) / 2; }
    var lens = { id: "g" + this.nextId++, key: k.key, f: k.f, x: Math.round(at * 1000) / 1000 };
    this.lenses.push(lens);
    this.sel = lens.id;
    this.touched();
    Sounds.grab();
    this.toast("Lens " + k.label + " (" + k.note + "). Slide it along the bench.", "info");
    return lens;
  },
  moveLens: function(lens, x) {
    var t = this.inv && this.inv.target();
    // Running an experiment: the lens clicks onto the mark when it's close (like a ruler's notch).
    if (t && Math.abs(x - t.values.u) < Math.max(0.006, this.L() * 0.006)) x = t.values.u;
    lens.x = clamp(Math.round(x * 1000) / 1000, 0.005, this.L() - 0.002);
    this.touched();
  },
  nudge: function(dm) { var l = this.selected(); if (l) this.moveLens(l, l.x + dm); },
  removeLens: function() {
    var id = this.sel;
    this.lenses = this.lenses.filter(function(l) { return l.id !== id; });
    this.sel = null;
    this.touched();
    Sounds.release();
  },
  clearLenses: function() { this.lenses = []; this.sel = null; this.touched(); },
  applyPreset: function(id) {
    var p = AR.lensPreset(id), info = AR.LENS_PRESETS.filter(function(q) { return q.id === id; })[0], self = this;
    if (!p) return;
    this.setDistance(p.L, true);
    this.lenses = p.lenses.map(function(l) { return { id: "g" + self.nextId++, key: l.key, f: l.f, x: l.x }; });
    this.sel = null;
    this.touched();
    this.fromPreset = true;
    var lines = {
      magnifier: "A +10 cm lens just inside its focal length from the object: a bigger, upright image.",
      microscope: "A strong +5 cm lens near the object makes a big upside-down image; a +10 cm eyepiece magnifies it again.",
      kepler: "A weak +50 cm front lens and a strong +5 cm eyepiece: about 10× bigger, upside down.",
      galileo: "A +50 cm front lens and a −10 cm concave eyepiece: about 5× bigger, the right way up."
    };
    this.toast(info.icon + " " + info.name + " (" + info.who + "). " + lines[id], "info");
  },

  /* ---- what the eye sees ---- */
  evaluate: function() {
    var v = AR.lensView(this.lenses, this.L());
    this.v = v;
    var ids = AR.lensChallenges(v), self = this;
    if (!this.fromPreset && !this.picking) ids.forEach(function(id) {
      if (self.solved[id]) return;
      self.solved[id] = true;
      var c = AR.LENS_CHALLENGES.filter(function(q) { return q.id === id; })[0];
      self.save(id);
      self.toast("✓ Challenge done: " + c.text + "!", "ok");
      Sounds.grab();
    });
    return v;
  },
  describe: function(v) {
    if (this.picking) return { msg: "🎯 Drag a box around something in the picture (or tap it).", cls: "" };
    var t = this.inv && this.inv.target();
    if (t && this.lenses.length === 1) {   // a trial: where's the lens, and where's its image on the bench
      var l = this.lenses[0], im = v.final, at = Math.abs(l.x - t.values.u) < 0.0005;
      var img = im && im.real && isFinite(im.x) && im.x > l.x ? "Its image is " + fmtLen(im.x - l.x) + " past the lens, " + fmtMag(Math.abs(im.m)).slice(1) + "× the size, upside down." : "It makes no image on the bench here.";
      return at ? { msg: "On the mark. " + img + " Press 📸 Save.", cls: "ok" }
        : { msg: "The lens is " + fmtLen(l.x) + " from the object: drag it to the dashed mark (" + fmtLen(t.values.u) + "). " + img, cls: "" };
    }
    if (!this.lenses.length) return { msg: "No lenses: this is how big it looks from " + fmtLen(this.L()) + " away. Add a lens.", cls: "" };
    if (v.reason === "behindEye") return { msg: "Blurry: the lenses bring the light to a point behind your eye, and your eye can't focus that. Slide a lens toward the object, or use a weaker one.", cls: "warn" };
    if (v.reason === "atEye") return { msg: "Blurry: the image lands right in your eye. Slide a lens.", cls: "warn" };
    if (!v.sharp) return { msg: "Blurry: the image is only " + fmtLen(v.dist) + " from your eye, and your eye can't focus closer than 25 cm. Slide a lens until it's sharp.", cls: "warn" };
    var way = v.upright ? "the right way up" : "upside down";
    var size = Math.abs(v.M) >= 1.05 ? fmtMag(v.M).slice(1) + "× bigger" : Math.abs(v.M) <= 0.95 ? fmtMag(v.M).slice(1) + "× the size (smaller)" : "about the same size";
    var where;
    if (!isFinite(v.dist) || v.dist > 50) where = "The light comes out parallel: your eye sees the image relaxed, as if it were far away.";
    else {
      var fin = v.final, real = fin && fin.real && fin.x <= this.L();
      where = "Your eye sees " + (real ? "a real image, floating " : "a virtual image, ") + fmtLen(v.dist) + " in front of it.";
    }
    return { msg: "Looks " + size + ", " + way + ". " + where, cls: "ok" };
  },
  readouts: function() {
    var v = this.v;
    var d = this.describe(v);
    this.status(d.msg, d.cls);
    var self = this, next = AR.LENS_CHALLENGES.filter(function(c) { return !self.solved[c.id]; })[0];
    this.setText("g-goal", next ? "Challenge: " + next.icon + " " + next.text : "All challenges done! ⭐");
    this.renderTools();
  },
  save: function(challenge) {
    var v = this.v || this.evaluate();
    if (this.inv && !challenge && this.inv.target()) return this.saveTrial(v);
    this.records.push({
      lenses: AR.sortLenses(this.lenses).map(function(l) { return { f: l.f, x: l.x }; }),
      L: this.L(), M: v.M, upright: v.upright, sharp: v.sharp, challenge: challenge || null
    });
    this.renderResults();
    if (!challenge) { this.toast("📸 Saved: " + fmtMag(v.M) + (v.upright ? "" : ", upside down") + (v.sharp ? "" : ", blurry") + ".", "ok"); Sounds.release(); }
  },

  /* ---------- running a made experiment ---------- */
  investigate: function(desc) {
    var self = this;
    if (self.inv) self.inv.close();
    self.inv = makeInvestigation(desc, {
      prefix: "g",
      applyTrial: function(v) { self.applyTrial(v); },
      matches: function(v) { return self.matches(v); },
      toast: function(m, k) { self.toast(m, k); },
      status: function(m, c) { self.status(m, c); }
    });
    var note = $("g-start-inv");
    note.textContent = "Your experiment: " + desc.question;
    note.hidden = false;
  },
  stopInvestigation: function() {
    if (this.inv) this.inv.close();
    this.inv = null;
    $("g-start-inv").hidden = true;
  },
  /* One lens on the bench, the trial's one. */
  matches: function(v) {
    return this.lenses.length === 1 && Math.abs(this.lenses[0].f - v.f) < 1e-9;
  },
  /* Set up one trial: just the trial's lens, away from the mark, and a bench long enough for the image. */
  applyTrial: function(v) {
    var k = AR.LENS_KINDS.filter(function(q) { return Math.abs(q.f - v.f) < 1e-9; })[0], im = v.u * v.f / (v.u - v.f);
    var L = AR.BENCH_LENGTHS.filter(function(b) { return b >= v.u + (isFinite(im) && im > 0 ? im : 0) + 0.05; })[0] || AR.BENCH_LENGTHS[AR.BENCH_LENGTHS.length - 1];
    this.lenses = [];
    this.setDistance(L, true);
    var lens = k && this.addLens(k.key);
    if (lens) this.moveLens(lens, v.u < L / 2 ? Math.min(L * 0.85, v.u + L * 0.3) : Math.max(0.02, v.u - L * 0.3));
    this.fromPreset = false;
  },
  /* 📸 Save during a trial: where the lens is, and where the image is and how big. */
  saveTrial: function(v) {
    var lens = this.lenses[0], im = v.final;
    if (this.lenses.length !== 1) { this.inv.run({ hand: NaN, outputs: { v: NaN, mag: NaN } }); return; }
    var real = im && im.real && isFinite(im.x) && im.x > lens.x;
    this.inv.run({ hand: lens.x, outputs: { v: real ? im.x - lens.x : NaN, mag: real ? Math.abs(im.m) : NaN } });
    Sounds.release();
  },
  /* The dashed mark on the bench where this trial's lens goes. */
  drawTarget: function(ctx, lay) {
    var t = this.inv && this.inv.target();
    if (!t) return;
    var x = this.benchX(lay, t.values.u), y0 = lay.picH;
    ctx.save();
    ctx.strokeStyle = "rgba(111, 227, 165, 0.95)"; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(x, y0 + 4); ctx.lineTo(x, y0 + lay.stripH - 22); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = "700 13px system-ui, sans-serif"; ctx.fillStyle = "#6fe3a5"; ctx.textAlign = x > lay.W * 0.7 ? "right" : "left";
    ctx.fillText("lens here: " + Math.round(t.values.u * 100) + " cm", x + (x > lay.W * 0.7 ? -6 : 6), y0 + 16);
    ctx.restore();
  },

  /* ---- controls ---- */
  renderDist: function() {
    var L = this.L();
    $("g-dist").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(Number(b.getAttribute("data-v")) === L)); });
  },
  renderTray: function() {
    var box = $("g-tray"), self = this;
    box.textContent = "";
    var h = document.createElement("p"); h.className = "pop-head"; h.textContent = "Convex ones make things bigger; concave ones smaller"; box.appendChild(h);
    AR.LENS_KINDS.forEach(function(k) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "pill-btn lens-add " + (k.f > 0 ? "convex" : "concave");
      b.title = "Add a " + (k.f > 0 ? "convex" : "concave") + " lens, focal length " + k.label + " (" + k.note + ")";
      b.setAttribute("aria-label", b.title);
      b.setAttribute("data-key", k.key);
      b.innerHTML = '<svg class="lens-ic" viewBox="0 0 14 24" aria-hidden="true"><path d="' +
        (k.f > 0 ? "M7 1Q13 12 7 23Q1 12 7 1Z" : "M2 1H12Q8 12 12 23H2Q6 12 2 1Z") + '"/></svg>';
      b.appendChild(document.createTextNode(k.label));
      b.addEventListener("click", function() { self.addLens(k.key); self.pop(null); });
      box.appendChild(b);
    });
    var pre = $("g-presets");
    pre.textContent = "";
    var t = document.createElement("p"); t.className = "pop-head"; t.textContent = "Famous setups (they don't count as challenges)"; pre.appendChild(t);
    AR.LENS_PRESETS.forEach(function(p) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "pill-btn"; b.setAttribute("data-preset", p.id);
      b.textContent = p.icon + " " + p.name;
      b.addEventListener("click", function() { self.applyPreset(p.id); self.pop(null); });
      pre.appendChild(b);
    });
  },
  renderTools: function() {
    var l = this.selected(), box = $("g-tools"), self = this;
    var k = l && AR.lensKind(l.key), text = l ? "Lens " + k.label + " (" + Math.round(AR.lensPower(l.f)) + " D): " + fmtLen(l.x) + " from the object, " + fmtLen(this.L() - l.x) + " from your eye" : "";
    var key = l ? l.id + "|" + this.L() : "";
    if (this._toolsKey === key) { if (this._info && this._info.textContent !== text) this._info.textContent = text; return; }
    this._toolsKey = key;
    box.textContent = "";
    this._info = null;
    box.hidden = !l;
    if (!l) return;
    var step = function(n) { return n > 40 ? 0.02 : n > 12 ? 0.005 : 0.001; };   // 1 mm, faster while held
    var info = this._info = document.createElement("span");
    info.className = "row-label";
    info.textContent = text;
    box.appendChild(info);
    var add = function(text, title, fn, hold) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "pill-btn tool"; b.textContent = text; b.title = title; b.setAttribute("aria-label", title);
      if (hold) holdRepeat(b, fn); else b.addEventListener("click", fn);
      box.appendChild(b);
    };
    add("◀", "Slide toward the object", function(n) { self.nudge(-step(n)); }, true);
    add("▶", "Slide toward your eye", function(n) { self.nudge(step(n)); }, true);
    add("🗑", "Remove this lens", function() { self.removeLens(); });
  },
  renderResults: function() {
    var self = this, n = AR.LENS_CHALLENGES.filter(function(c) { return self.solved[c.id]; }).length;
    $("g-head").textContent = n + " of " + AR.LENS_CHALLENGES.length;
    $("g-count").textContent = String(this.records.length);
    var ul = $("g-challenges");
    ul.textContent = "";
    AR.LENS_CHALLENGES.forEach(function(c) {
      var li = document.createElement("li");
      li.className = self.solved[c.id] ? "done" : "";
      li.textContent = (self.solved[c.id] ? "✓ " : "○ ") + c.icon + " " + c.text;
      ul.appendChild(li);
    });
    var lines = [], sharp = this.records.filter(function(r) { return r.sharp && isFinite(r.M); });
    if (sharp.length) {
      var best = sharp.reduce(function(a, b) { return Math.abs(b.M) > Math.abs(a.M) ? b : a; });
      lines.push("Biggest sharp view: " + fmtMag(best.M) + (best.upright ? ", upright" : ", upside down") + ", with " + best.lenses.length + " lens" + (best.lenses.length === 1 ? "" : "es") + ".");
    }
    if (this.solved.bigger) lines.push("One convex lens closer to the object than its focal length makes a bigger, upright image: a magnifying glass.");
    if (this.solved.flip) lines.push("Further away than its focal length, a convex lens makes a real image, upside down.");
    if (this.solved.smaller) lines.push("A concave lens spreads the light out: things look smaller.");
    if (this.solved.galileo || this.solved.ten) lines.push("Two lenses multiply: the second one magnifies the first one's image. That's how telescopes and microscopes work.");
    $("g-summary").textContent = lines.length ? lines.join(" ") : "Add a lens and slide it until the picture is sharp.";
    var rows = $("g-rows");
    rows.textContent = "";
    for (var i = this.records.length - 1; i >= 0; i--) {
      var r = this.records[i];
      var tr = document.createElement("tr");
      [String(i + 1), r.lenses.length ? r.lenses.map(function(l) { return fLabel(l.f); }).join(" · ") + " cm" : "none", fmtLen(r.L),
        fmtMag(r.M) + (r.upright ? "" : " 🙃"), r.challenge ? "✓" : r.sharp ? "sharp" : "blurry"].forEach(function(t) {
        var td = document.createElement("td"); td.textContent = t; tr.appendChild(td);
      });
      rows.appendChild(tr);
    }
  },

  /* ---- the camera and the loop ---- */
  start: function() {
    var self = this;
    Sounds.unlock();
    $("g-go").disabled = true;
    self.status("Starting the camera…", "");
    startCamera($("g-video"), self.settings.back).then(function() { self.begin(); }, function(err) {
      self.status(cameraError(err), "err");
      $("g-note").textContent = cameraError(err);
    }).then(function() { $("g-go").disabled = false; });
  },
  /* After the camera starts (the smoke test calls it with a test picture instead). */
  begin: function() {
    this.mode = "live";
    $("g-start").hidden = true;
    $("g-wrap").classList.add("touch-play");
    this.freeze(false);
    if (!this.box) { this.picking = true; this.toast("🎯 Drag a box around something in the picture.", "info"); }
    this.run();
  },
  useSource: function(el) { this.testSource = el; },
  run: function() {
    var self = this;
    self.stop();
    self.live = true;
    keepAwake(true);
    var loop = function() {
      if (!self.live) return;
      self.raf = requestAnimationFrame(loop);
      self.evaluate();
      self.readouts();
      self.draw();
    };
    self.raf = requestAnimationFrame(loop);
  },
  stop: function() {
    this.live = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    keepAwake(false);
  },
  leave: function() {
    this.stop();
    stopCamera();
    this.mode = null;
    this.drag = null;
    $("g-start").hidden = false;
    $("g-wrap").classList.remove("touch-play");
    this.panels.closeSheets();
    this.pop(null);
    this.status("Start the camera.", "");
    this.drawIdle();
  },
  enter: function() {
    var self = this;
    requestAnimationFrame(function() { self.drawIdle(); self.renderResults(); });
  },
  freeze: function(on) {
    var v = $("g-video");
    this.frozen = on == null ? !this.frozen : on;
    if (this.frozen) v.pause(); else if (v.srcObject) v.play().catch(function() {});
    $("g-freeze").textContent = this.frozen ? "▶" : "⏸";
    $("g-freeze").title = this.frozen ? "Back to the live picture" : "Freeze the picture";
  },
  /* Open one pop-up ("tray" or "presets") over the picture, or close them (null). */
  pop: function(which) {
    ["tray", "presets"].forEach(function(w) {
      var on = w === which;
      $("g-" + w).hidden = !on;
      $(w === "tray" ? "g-add" : "g-try").setAttribute("aria-expanded", String(on));
    });
  },
  pick: function() {
    this.picking = true;
    this.toast("🎯 Drag a box around something in the picture.", "info");
  },

  /* ---- layout: the picture (cover-fitted, like the video) and the bench strip ---- */
  source: function() {
    if (this.testSource) return { el: this.testSource, w: this.testSource.width, h: this.testSource.height };
    var v = $("g-video");
    return { el: v.videoWidth ? v : null, w: v.videoWidth || 640, h: v.videoHeight || 480 };
  },
  layout: function() {
    var c = $("g-canvas"), W = c.clientWidth, H = c.clientHeight, src = this.source();
    var k = Math.max(W / src.w, H / src.h);
    var stripH = clamp(Math.round(H * 0.26), 100, 170);
    var lay = { W: W, H: H, src: src, k: k, ox: (W - src.w * k) / 2, oy: (H - src.h * k) / 2, picH: H - stripH, stripH: stripH };
    lay.xl = 40; lay.xr = W - 52;
    lay.ya = lay.picH + stripH * 0.6;
    lay.hpx = stripH * 0.27;
    return lay;
  },
  benchX: function(lay, x) { return lay.xl + x / this.L() * (lay.xr - lay.xl); },
  /* A box in the picture (css px) → source fractions, and back. */
  toSrc: function(lay, x, y) { return { u: (x - lay.ox) / (lay.k * lay.src.w), v: (y - lay.oy) / (lay.k * lay.src.h) }; },
  boxPx: function(lay, b) {
    return { x: lay.ox + b.u0 * lay.src.w * lay.k, y: lay.oy + b.v0 * lay.src.h * lay.k,
      w: (b.u1 - b.u0) * lay.src.w * lay.k, h: (b.v1 - b.v0) * lay.src.h * lay.k };
  },
  setBox: function(lay, x0, y0, x1, y1) {
    var a = this.toSrc(lay, Math.min(x0, x1), Math.min(y0, y1)), b = this.toSrc(lay, Math.max(x0, x1), Math.max(y0, y1));
    this.box = { u0: clamp(a.u, 0, 1), v0: clamp(a.v, 0, 1), u1: clamp(b.u, 0, 1), v1: clamp(b.v, 0, 1) };
    this.picking = false;
    Sounds.grab();
    if (!this.lenses.length) this.toast("Got it. Now add a lens from the tray, or try a famous setup.", "info");
  },

  /* ---- pointer ---- */
  pointer: function(e) { var r = $("g-canvas").getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; },
  down: function(e) {
    if (!this.mode) return;
    var p = this.pointer(e), lay = this.layout(), self = this;
    try { $("g-canvas").setPointerCapture(e.pointerId); } catch (err) {}
    if (p.y >= lay.picH) {
      var hit = null, bestD = 26;
      this.lenses.forEach(function(l) { var d = Math.abs(self.benchX(lay, l.x) - p.x); if (d < bestD) { bestD = d; hit = l; } });
      if (hit) { this.sel = hit.id; this.drag = { kind: "lens", lens: hit, dx: this.benchX(lay, hit.x) - p.x }; Sounds.grab(); }
      else { this.sel = null; this.drag = null; }
      return;
    }
    this.drag = { kind: "box", x0: p.x, y0: p.y, x1: p.x, y1: p.y };
  },
  move: function(e) {
    if (!this.drag) return;
    var p = this.pointer(e), lay = this.layout();
    if (this.drag.kind === "lens") {
      var x = (p.x + this.drag.dx - lay.xl) / (lay.xr - lay.xl) * this.L();
      this.moveLens(this.drag.lens, x);
    } else { this.drag.x1 = p.x; this.drag.y1 = clamp(p.y, 0, lay.picH); }
  },
  up: function() {
    var d = this.drag, lay = this.layout();
    this.drag = null;
    if (!d) return;
    if (d.kind === "lens") { Sounds.release(); return; }
    var big = Math.abs(d.x1 - d.x0) > 24 && Math.abs(d.y1 - d.y0) > 24;
    if (big) this.setBox(lay, d.x0, d.y0, d.x1, d.y1);
    else if (this.picking) { var s = clamp(lay.picH * 0.12, 30, 90); this.setBox(lay, d.x0 - s, d.y0 - s, d.x0 + s, d.y0 + s); }
  },

  /* ---- drawing ---- */
  drawIdle: function() { var c = $("g-canvas"), dims = AR.render.fitCanvas(c); c.getContext("2d").clearRect(0, 0, dims.w, dims.h); },
  draw: function() {
    var c = $("g-canvas"), dims = AR.render.fitCanvas(c), ctx = c.getContext("2d"), lay = this.layout(), d = dims.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, dims.w, dims.h);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (this.testSource) ctx.drawImage(this.testSource, lay.ox, lay.oy, lay.src.w * lay.k, lay.src.h * lay.k);   // the test picture stands in for the video
    if (this.drag && this.drag.kind === "box") this.drawBox(ctx, { x: Math.min(this.drag.x0, this.drag.x1), y: Math.min(this.drag.y0, this.drag.y1), w: Math.abs(this.drag.x1 - this.drag.x0), h: Math.abs(this.drag.y1 - this.drag.y0) }, true);
    else if (this.picking || !this.box) { if (this.box) this.drawBox(ctx, this.boxPx(lay, this.box), false); }
    else this.drawEyeView(ctx, lay, d);
    this.drawBench(ctx, lay);
  },
  drawBox: function(ctx, b, live) {
    ctx.save();
    ctx.strokeStyle = "#fde047"; ctx.lineWidth = 3; ctx.setLineDash(live ? [8, 6] : []);
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.restore();
  },
  /* The round view: the picture zoomed about the object by M, flipped when upside down, blurred when out of focus. */
  drawEyeView: function(ctx, lay, dpr) {
    var v = this.v, bp = this.boxPx(lay, this.box), src = lay.src;
    var R = Math.max(60, Math.min(lay.picH * 0.46, lay.W * 0.3));
    var bx = bp.x + bp.w / 2, by = bp.y + bp.h / 2;
    var cx = clamp(bx, R + 8, lay.W - R - 8), cy = clamp(by, Math.min(R + 8, lay.picH / 2), Math.max(lay.picH / 2, lay.picH - R - 6));
    this.viewC = { x: cx, y: cy, R: R };
    var Z = isFinite(v.M) ? clamp(Math.abs(v.M), 0.05, MAX_ZOOM) : MAX_ZOOM;
    var blurPx = isFinite(v.blurRad) ? clamp(v.blurRad * src.h * lay.k / CAM_FOV, 0, 22) : 22;
    // Dim the rest of the picture.
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, lay.W, lay.picH); ctx.arc(cx, cy, R, 0, Math.PI * 2, true);
    ctx.fillStyle = "rgba(6,10,20,0.55)"; ctx.fill();
    ctx.restore();
    // The zoomed picture, in source px around the object's centre.
    var s = lay.k * Z, sxC = (bx - lay.ox) / lay.k, syC = (by - lay.oy) / lay.k;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "#1b2433"; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    if (src.el) {
      var target = ctx, ox = 0, q = 1;
      var useFilter = typeof ctx.filter === "string";
      if (blurPx > 0.6 && !useFilter) {        // no canvas filter (older Safari): draw small, then scale up
        q = 1 / (1 + blurPx / 1.5);
        this.off = this.off || document.createElement("canvas");
        var n = Math.max(8, Math.round(2 * R * dpr * q));
        this.off.width = n; this.off.height = n;
        target = this.off.getContext("2d");
        target.setTransform(n / (2 * R), 0, 0, n / (2 * R), 0, 0);
        target.translate(R - cx, R - cy);
        ox = 1;
      }
      target.save();
      if (useFilter && blurPx > 0.6) target.filter = "blur(" + blurPx.toFixed(1) + "px)";
      if (v.M < 0) { target.translate(cx, cy); target.rotate(Math.PI); target.translate(-cx, -cy); }
      drawClipped(target, src.el, sxC - R / s, syC - R / s, 2 * R / s, 2 * R / s, cx - R, cy - R, 2 * R, 2 * R, src.w, src.h);
      target.restore();
      if (ox) ctx.drawImage(this.off, cx - R, cy - R, 2 * R, 2 * R);
    }
    // The object's outline: dashed at its size without lenses, solid as it looks now.
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]); ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.strokeRect(cx - bp.w / 2, cy - bp.h / 2, bp.w, bp.h);
    ctx.setLineDash([]); ctx.strokeStyle = v.sharp ? "rgba(253,224,71,0.9)" : "rgba(253,224,71,0.45)";
    ctx.strokeRect(cx - bp.w * Z / 2, cy - bp.h * Z / 2, bp.w * Z, bp.h * Z);
    ctx.restore();
    // The rim of the lens view.
    ctx.save();
    ctx.lineWidth = 6; ctx.strokeStyle = "rgba(186,230,253,0.85)";
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    var label = this.lenses.length ? fmtMag(v.M) + (Math.abs(v.M) >= 1.05 ? " bigger" : Math.abs(v.M) <= 0.95 ? " smaller" : "") + " · " + (v.upright ? "upright" : "upside down") + " · " + (v.sharp ? "sharp ✓" : "blurry")
      : "No lenses yet: how it looks from " + fmtLen(this.L());
    // The label: above the view, else below, else beside it, else inside at the bottom (clear of the top bar).
    ctx.save(); ctx.font = PILL_FONT; var pw = ctx.measureText(label).width + 24; ctx.restore();
    var lx = cx, ly = cy - R - 20;
    if (ly < 76) {
      ly = cy + R + 20;
      if (ly > lay.picH - 16) {
        ly = cy;
        if (cx + R + 12 + pw <= lay.W - 8) lx = cx + R + 12 + pw / 2;
        else if (cx - R - 12 - pw >= 8) lx = cx - R - 12 - pw / 2;
        else { ly = cy + R - 38; }
      }
    }
    pill(ctx, lx, ly, label, v.sharp || !this.lenses.length ? "#0f172a" : "#7c2d12");
    ctx.save();
    ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.textAlign = "center";
    ctx.fillText("dashed: its size without lenses", cx, cy + R - 12);
    ctx.restore();
  },
  /* The bench from the side. */
  drawBench: function(ctx, lay) {
    var self = this, L = this.L(), y0 = lay.picH, v = this.v, X = function(x) { return self.benchX(lay, x); }, Y = function(y) { return lay.ya - y * lay.hpx; };
    ctx.save();
    ctx.fillStyle = "rgba(8,12,24,0.86)";
    ctx.fillRect(0, y0, lay.W, lay.stripH);
    ctx.beginPath(); ctx.rect(0, y0, lay.W, lay.stripH); ctx.clip();
    // Axis and scale.
    ctx.strokeStyle = "rgba(148,163,184,0.7)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(8, lay.ya); ctx.lineTo(lay.W - 8, lay.ya); ctx.stroke();
    ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "rgba(226,232,240,0.85)"; ctx.textAlign = "center";
    ctx.fillText("← " + fmtLen(L) + " from the object to your eye →", (lay.xl + lay.xr) / 2, y0 + lay.stripH - 8);
    // Lenses, with focal points for the selected one.
    AR.sortLenses(this.lenses).forEach(function(l) { lensShape(ctx, X(l.x), lay.ya, lay.stripH * 0.36, l.f, l.id === self.sel); });
    var sl = this.selected();
    if (sl) [-1, 1].forEach(function(s) {
      var fx = X(sl.x + s * sl.f);
      ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.arc(fx, lay.ya, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillText("F", fx, lay.ya + 16);
    });
    // Rays from the object's tip to the eye.
    var rays = AR.raysToEye(this.lenses, L, 1, [-0.12, 0, 0.12]);
    var fin = v.final, lastX = this.lenses.length ? AR.sortLenses(this.lenses).slice(-1)[0].x : 0;
    rays.forEach(function(r) {
      ctx.strokeStyle = "rgba(253,224,71,0.85)"; ctx.lineWidth = 1.6; ctx.setLineDash([]);
      ctx.beginPath();
      r.pts.forEach(function(p, i) { if (i) ctx.lineTo(X(p[0]), Y(p[1])); else ctx.moveTo(X(p[0]), Y(p[1])); });
      ctx.stroke();
      if (fin && isFinite(fin.x) && fin.x < lastX && self.lenses.length) {   // trace a virtual image back
        var p = r.pts[r.pts.length - 2], yb = p[1] + r.u * (fin.x - p[0]);
        ctx.strokeStyle = "rgba(253,224,71,0.45)"; ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.moveTo(X(p[0]), Y(p[1])); ctx.lineTo(X(fin.x), Y(yb)); ctx.stroke();
      }
    });
    ctx.setLineDash([]);
    // The images the lenses make.
    v.images.forEach(function(im, i) {
      if (!isFinite(im.x) || !isFinite(im.m) || Math.abs(im.m) > 40) return;
      var last = i === v.images.length - 1;
      arrow(ctx, X(im.x), lay.ya, Y(im.m), last ? "#fb923c" : "rgba(251,146,60,0.6)", !im.real);
      ctx.fillStyle = last ? "#fdba74" : "rgba(253,186,116,0.7)"; ctx.textAlign = "center";
      ctx.fillText((last ? "image" : "image " + (i + 1)) + (im.real ? "" : " (virtual)"), X(im.x), im.m > 0 ? Y(im.m) - 6 : Y(im.m) + 14);
    });
    // The object and the eye.
    arrow(ctx, X(0), lay.ya, Y(1), "#4ade80", false);
    ctx.fillStyle = "#86efac"; ctx.textAlign = "left";
    ctx.fillText("object", X(0) - 30, Y(1) - 8);
    ctx.font = "24px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("👁", X(L) + 18, lay.ya + 8);
    ctx.restore();
    this.drawTarget(ctx, lay);
  },

  init: function() {
    var self = this;
    self.loadSettings();
    self.panels = makePanels($("screen-lens"), "lens", function() { self.renderResults(); });
    $("g-go").addEventListener("click", function() { self.start(); });
    $("g-dist").addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setDistance(b.getAttribute("data-v")); });
    $("g-pick").addEventListener("click", function() { self.pick(); });
    $("g-add").addEventListener("click", function() { self.pop($("g-tray").hidden ? "tray" : null); });
    $("g-try").addEventListener("click", function() { self.pop($("g-presets").hidden ? "presets" : null); });
    document.addEventListener("pointerdown", function(e) {
      if (!e.target.closest || e.target.closest(".pop, #g-add, #g-try")) return;
      self.pop(null);
    });
    $("g-clearlens").addEventListener("click", function() { self.clearLenses(); });
    $("g-freeze").addEventListener("click", function() { self.freeze(); });
    $("g-save").addEventListener("click", function() { self.save(); });
    $("g-clear").addEventListener("click", function() { self.records = []; self.solved = {}; self.renderResults(); });
    $("g-inv-x").addEventListener("click", function() { self.stopInvestigation(); });
    var cv = $("g-canvas");
    cv.addEventListener("pointerdown", function(e) { self.down(e); });
    cv.addEventListener("pointermove", function(e) { self.move(e); });
    cv.addEventListener("pointerup", function(e) { self.up(e); });
    cv.addEventListener("pointercancel", function() { self.drag = null; });
    var back = $("g-backcam"), snd = $("g-sound");
    back.checked = self.settings.back; snd.checked = self.settings.sound;
    back.addEventListener("change", function() {
      self.settings.back = back.checked; self.saveSettings();
      if (self.mode && !self.testSource) { stopCamera(); self.stop(); self.start(); }
    });
    snd.addEventListener("change", function() { self.settings.sound = snd.checked; Sounds.enabled = snd.checked; self.saveSettings(); });
    self.renderTray();
    self.renderDist();
    self.v = AR.lensView([], self.L());
    self.readouts();
    self.status("Start the camera.", "");
    self.renderResults();
  }
};

/* drawImage with a source rect that may stick out of the picture (clipped by hand: older Safari draws nothing otherwise). */
function drawClipped(ctx, el, sx, sy, sw, sh, dx, dy, dw, dh, W, H) {
  var x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(W, sx + sw), y1 = Math.min(H, sy + sh);
  if (x1 - x0 < 0.5 || y1 - y0 < 0.5) return;
  var kx = dw / sw, ky = dh / sh;
  ctx.drawImage(el, x0, y0, x1 - x0, y1 - y0, dx + (x0 - sx) * kx, dy + (y0 - sy) * ky, (x1 - x0) * kx, (y1 - y0) * ky);
}
function lensShape(ctx, x, y, h, f, sel) {
  var t = 4 + 10 * Math.min(1, 0.05 / Math.abs(f));
  ctx.save();
  ctx.beginPath();
  if (f > 0) {
    ctx.moveTo(x, y - h); ctx.quadraticCurveTo(x + t, y, x, y + h); ctx.quadraticCurveTo(x - t, y, x, y - h);
  } else {
    var w = t / 2 + 3;
    ctx.moveTo(x - w, y - h); ctx.lineTo(x + w, y - h); ctx.quadraticCurveTo(x + 1.5, y, x + w, y + h);
    ctx.lineTo(x - w, y + h); ctx.quadraticCurveTo(x - 1.5, y, x - w, y - h);
  }
  ctx.closePath();
  ctx.fillStyle = sel ? "rgba(125,211,252,0.6)" : "rgba(125,211,252,0.32)"; ctx.fill();
  ctx.lineWidth = sel ? 2.5 : 1.5; ctx.strokeStyle = sel ? "#fff" : "#bae6fd"; ctx.stroke();
  ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "#e0f2fe"; ctx.textAlign = "center";
  ctx.fillText(fLabel(f), x, y - h - 5);
  ctx.restore();
}
function arrow(ctx, x, ya, yt, color, dashed) {
  var dir = yt < ya ? -1 : 1;
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3; ctx.setLineDash(dashed ? [5, 4] : []);
  ctx.beginPath(); ctx.moveTo(x, ya); ctx.lineTo(x, yt - dir * 8); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(x - 7, yt - dir * 10); ctx.lineTo(x, yt); ctx.lineTo(x + 7, yt - dir * 10); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function pill(ctx, x, y, text, bg) {
  ctx.save();
  ctx.font = PILL_FONT;
  var w = ctx.measureText(text).width + 24;
  ctx.fillStyle = bg; ctx.globalAlpha = 0.9;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x - w / 2, y - 15, w, 30, 15); else ctx.rect(x - w / 2, y - 15, w, 30);
  ctx.fill();
  ctx.globalAlpha = 1; ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + 1);
  ctx.restore();
}
/* A button that repeats while held: fn(n) with n = 1, 2, 3… */
function holdRepeat(btn, fn) {
  var timer = 0, n = 0;
  var stop = function() { clearTimeout(timer); timer = 0; };
  var tick = function() { n++; fn(n); timer = setTimeout(tick, n === 1 ? 350 : 60); };
  btn.addEventListener("pointerdown", function(e) { e.preventDefault(); stop(); n = 0; tick(); });
  ["pointerup", "pointerleave", "pointercancel"].forEach(function(t) { btn.addEventListener(t, stop); });
  btn.addEventListener("keydown", function(e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(1); } });
}
