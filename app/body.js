/* Experiment 14 in the app: inside your body. Turn on the camera, choose a
 * part of the body (head, chest, belly, arm, hand or leg) and see either
 * the organs inside it or its skeleton, drawn on you and moving with you.
 * The body tracker (MediaPipe Pose; for the hand, MediaPipe Hands) finds
 * your joints in the picture on this device; core/anatomy.js places each
 * organ and bone between them. Tap anything to learn what it is.
 * Without a tracker (offline, or before it loads) an outline shows where to
 * stand, with the body drawn on the outline. */
import * as A from "../core/anatomy.js";
import { Sounds } from "../lab/sounds.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { startCamera, stopCamera, cameraError } from "./camera.js";

var VIEWS = ["organs", "skeleton"];
var GUESSES = [5, 14, 19, 27, 35];
var COUNT_MS = 110;            // one more bone counted every …
var KIND = { organ: "Organ", bone: "Bone", muscle: "Muscle", vessel: "Blood vessel", nerve: "Nerve", tendon: "Tendon", gland: "Gland" };
var CHALLENGES = [
  { id: "heart", icon: "🫀", text: "Find your heart" },
  { id: "head", icon: "🧠", text: "See your brain, then your skull" },
  { id: "count", icon: "✋", text: "Guess, then count the bones in your hand" },
  { id: "biceps", icon: "💪", text: "Bend your arm and watch your biceps bulge" },
  { id: "femur", icon: "🦵", text: "Find the longest bone in your body" },
  { id: "explore", icon: "🔎", text: "Tap 10 different things to learn about them" }
];
var LABEL_FONT = "600 13px system-ui, sans-serif";

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export var Body = {
  settings: null, panels: null, mode: null, live: false, raf: 0, frozen: false,
  pose: null, hand: null, poseAt: 0, handAt: 0, trackers: {}, loading: {}, failed: {},
  items: [], sel: null, tapped: {}, found: {}, done: {}, seen: {}, guess: null, countAt: 0, armStraight: false,
  testSource: null, testPose: null, testHand: null, noTrack: false, guided: true, _ui: {}, t0: 0,

  loadSettings: function() {
    var s = store.get("body", {});
    this.settings = {
      part: A.PARTS.some(function(p) { return p.id === s.part; }) ? s.part : "chest",
      view: VIEWS.indexOf(s.view) >= 0 ? s.view : "organs",
      back: s.back === true, names: s.names !== false, sound: s.sound !== false
    };
    Sounds.enabled = this.settings.sound;
  },
  saveSettings: function() { store.set("body", this.settings); },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id); el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("b-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("b-toast");
    el.textContent = msg; el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 4500);
  },
  partInfo: function(id) { return A.PARTS.filter(function(p) { return p.id === (id || this.settings.part); }, this)[0]; },
  mirrored: function() { return !this.settings.back; },

  /* ---- choosing ---- */
  setPart: function(id) {
    if (!this.partInfo(id)) return;
    this.settings.part = id; this.saveSettings();
    this.sel = null; $("b-info").hidden = true;
    this.pop(false);
    this.renderControls();
    if (this.mode) { this.ensureTracker(); this.maybeAskCount(); }
  },
  setView: function(v) {
    if (VIEWS.indexOf(v) < 0) return;
    this.settings.view = v; this.saveSettings();
    this.sel = null; $("b-info").hidden = true;
    this.renderControls();
    if (this.mode) this.maybeAskCount();
  },
  toggleNames: function() { this.settings.names = !this.settings.names; this.saveSettings(); this.renderControls(); },
  pop: function(on) { $("b-parts").hidden = !on; $("b-part").setAttribute("aria-expanded", String(!!on)); },
  renderControls: function() {
    var s = this.settings, p = this.partInfo();
    $("b-part").textContent = p.icon + " " + p.name + " ▾";
    $("b-view").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === s.view)); });
    var word = s.part === "arm" || s.part === "leg" ? "Muscles" : s.part === "hand" ? "Tendons" : "Organs", ob = $("b-view").querySelector('[data-v="organs"]');
    ob.querySelector(".lbl").textContent = " " + word; ob.setAttribute("aria-label", word);
    $("b-names").setAttribute("aria-pressed", String(s.names));
    $("b-names").classList.toggle("accent", s.names);
    $("b-parts").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-current", String(b.getAttribute("data-v") === s.part)); });
    var goal = p.name + ": " + (s.view === "skeleton" ? "the skeleton" : A.INSIDE[s.part]);
    this.setText("b-goal", goal);
  },

  /* ---- the hand-bone count ---- */
  maybeAskCount: function() {
    if (this.settings.part !== "hand" || this.settings.view !== "skeleton") { $("b-guess").hidden = true; return; }
    if (this.guess != null) return;
    var box = $("b-guess-opts"), self = this;
    box.textContent = "";
    GUESSES.forEach(function(g) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "pill-btn"; b.textContent = String(g);
      b.addEventListener("click", function() { self.setGuess(g); });
      box.appendChild(b);
    });
    $("b-guess").hidden = false;
  },
  setGuess: function(g) {
    this.guess = g; $("b-guess").hidden = true;
    this.countAt = performance.now();
    this.toast("You guessed " + g + ". Let's count them…", "info");
  },
  counted: function(now) { return this.countAt ? clamp(Math.floor((now - this.countAt) / COUNT_MS) + 1, 1, 27) : 0; },

  /* ---- trackers ---- */
  ensureTracker: function() {
    if (this.noTrack || this.testSource) return;
    var kind = this.settings.part === "hand" ? "hand" : "pose", self = this;
    if (this.trackers[kind] || this.loading[kind] || this.failed[kind]) return;
    this.loading[kind] = true;
    var load = kind === "hand" ? import("../lab/handtrack.js").then(function(m) { return m.loadHandTracker().then(function(l) { return new m.HandTracker(l); }); })
      : import("../lab/posetrack.js").then(function(m) { return m.loadPoseTracker().then(function(l) { return new m.PoseTracker(l); }); });
    load.then(function(t) { self.trackers[kind] = t; }, function() { self.failed[kind] = true; self.toast("The " + (kind === "hand" ? "hand" : "body") + " tracker couldn't load (offline?). Line yourself up with the outline instead.", "warn"); })
      .then(function() { self.loading[kind] = false; });
  },
  source: function() {
    if (this.testSource) return { el: this.testSource, w: this.testSource.width, h: this.testSource.height };
    var v = $("b-video");
    return { el: v.videoWidth ? v : null, w: v.videoWidth || 640, h: v.videoHeight || 480 };
  },
  layout: function() {
    var c = $("b-canvas"), W = c.clientWidth, H = c.clientHeight, src = this.source(), k = Math.max(W / src.w, H / src.h);
    return { W: W, H: H, src: src, k: k, ox: (W - src.w * k) / 2, oy: (H - src.h * k) / 2 };
  },
  /* Tracker landmarks (fractions of the frame) → screen px, flipped for the selfie view. */
  toPx: function(lay, pts) {
    var m = this.mirrored() && !this.testSource, sw = lay.src.w * lay.k, sh = lay.src.h * lay.k;
    return pts.map(function(p) { return { x: lay.ox + (m ? 1 - p.x : p.x) * sw, y: lay.oy + p.y * sh, v: p.visibility == null ? 1 : p.visibility }; });
  },
  track: function(now, lay) {
    if (this.testPose) { this.pose = this.testPose; this.poseAt = now; }
    if (this.testHand) { this.hand = this.testHand; this.handAt = now; }
    if (this.frozen || this.testSource) return;
    var v = $("b-video"), kind = this.settings.part === "hand" ? "hand" : "pose", t = this.trackers[kind];
    if (!t) return;
    var res = null;
    try { res = t.detect(v, now); } catch (e) { res = null; }
    if (!res) return;
    var px = this.toPx(lay, res);
    if (kind === "hand") { this.hand = A.smoothLandmarks(now - this.handAt < 300 ? this.hand : null, px, 0.55); this.handAt = now; }
    else { this.pose = A.smoothLandmarks(now - this.poseAt < 300 ? this.pose : null, px, 0.5); this.poseAt = now; }
  },

  /* ---- each frame ---- */
  frame: function(now) {
    var s = this.settings, lay = this.layout(), part = s.part;
    this.track(now, lay);
    var fresh = part === "hand" ? this.hand && now - this.handAt < 600 : this.pose && now - this.poseAt < 600;
    var pose = this.pose && now - this.poseAt < 600 ? this.pose : null, hand = this.hand && now - this.handAt < 600 ? this.hand : null;
    var miss = A.missing(part, pose, hand);
    this.guided = !fresh || !!miss;
    if (this.guided) { pose = A.guidePose(lay.W, lay.H, this.mirrored()); hand = A.guideHand(lay.W, lay.H); }
    this.items = A.bodyShapes(part, s.view, pose, hand, { t: (now - this.t0) / 1000 });
    this.view = { pose: pose, hand: hand, lay: lay, now: now };
    this.check(now, pose);
    this.readouts(miss, fresh);
    this.draw();
  },
  check: function(now, pose) {
    var s = this.settings, real = !this.guided;
    if (real && s.part === "head") { this.seen[s.view] = true; if (this.seen.organs && this.seen.skeleton) this.achieve("head", "Brain and skull: the skull is a helmet of 22 bones round your brain."); }
    if (s.part === "arm" && s.view === "organs" && real) {
      var a = A.elbowAngles(pose), ang = [a.left, a.right].filter(function(x) { return x != null; });
      if (ang.some(function(x) { return x > 150; })) this.armStraight = true;
      if (this.armStraight && ang.some(function(x) { return x < 75; })) this.achieve("biceps", "Your biceps got shorter and fatter as it pulled your forearm up. Muscles can only pull!");
      this.elbow = ang.length ? Math.round(Math.min.apply(null, ang)) : null;
    } else this.elbow = null;
    if (this.countAt && this.counted(now) >= 27 && !this.done.count) {
      var g = this.guess;
      this.achieve("count", "27 bones: 8 in your wrist, 5 in your palm and 14 in your fingers. You guessed " + g + (g === 27 ? ": right! 🎉" : "."));
    }
  },
  achieve: function(id, msg) {
    if (this.done[id]) return;
    this.done[id] = true;
    Sounds.grab();
    this.toast("✓ " + msg, "ok");
    this.renderResults();
  },
  readouts: function(miss, fresh) {
    var s = this.settings, p = this.partInfo();
    if (!this.mode) { this.status("Start the camera.", ""); return; }
    var kind = s.part === "hand" ? "hand" : "pose";
    var msg;
    if (this.guided) {
      if (this.loading[kind]) msg = "Loading the " + (kind === "hand" ? "hand" : "body") + " tracker… (the first time takes a moment)";
      else if (this.failed[kind] || !this.trackers[kind] && !this.testSource) msg = "No tracker: line yourself up with the outline.";
      else msg = miss || (s.part === "hand" ? "Hold one hand up to the camera." : "Stand back so the camera can see you.");
    } else if (s.part === "arm" && s.view === "organs" && this.elbow != null) msg = "Elbow " + this.elbow + "°: bend it and watch the biceps. Tap anything to learn about it.";
    else if (s.part === "hand" && s.view === "skeleton" && this.countAt) msg = this.counted(this.view.now) + " bones counted" + (this.counted(this.view.now) >= 27 ? ": 8 wrist, 5 palm, 14 finger bones." : "…");
    else msg = p.name + ": tap anything to learn what it is" + (this.items.some(function(it) { return it.group; }) ? ", and to see an organ's parts." : ".");
    this.status(msg, this.guided ? "" : "ok");
  },

  /* The organ (group) the selected part belongs to: its parts are all named, the rest dimmed. */
  focus: function() {
    var self = this, it = this.items.filter(function(x) { return x.id === self.sel; })[0];
    return it && it.group ? it.group : null;
  },

  /* ---- drawing ---- */
  drawIdle: function() { var c = $("b-canvas"), d = fit(c); c.getContext("2d").clearRect(0, 0, d.w, d.h); },
  draw: function() {
    var c = $("b-canvas"), d = fit(c), ctx = c.getContext("2d"), V = this.view, s = this.settings, skel = s.view === "skeleton", self = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, d.w, d.h);
    ctx.setTransform(d.dpr, 0, 0, d.dpr, 0, 0);
    if (this.testSource) ctx.drawImage(this.testSource, V.lay.ox, V.lay.oy, V.lay.src.w * V.lay.k, V.lay.src.h * V.lay.k);
    if (this.guided) this.drawGuide(ctx, V);
    // Darken round the part, like an X-ray.
    var reg = A.region(s.part, V.pose, V.hand);
    ctx.save();
    if (typeof ctx.filter === "string") ctx.filter = "blur(18px)";
    ctx.fillStyle = skel ? "rgba(2,10,30,0.72)" : "rgba(10,6,20,0.55)";
    reg.forEach(function(r) { path(ctx, r); ctx.fill(); });
    ctx.restore();
    // The organs or bones, back to front.
    var focus = this.focus();
    this.items.forEach(function(it) { self.drawItem(ctx, it, skel, it.id === self.sel, focus && it.group !== focus); });
    if (s.part === "hand" && skel && this.countAt) this.drawCount(ctx, V.now);
    if (s.names) this.drawNames(ctx);
  },
  drawItem: function(ctx, it, skel, sel, dim) {
    ctx.save();
    var alpha = dim ? it.alpha * 0.35 : it.alpha;
    ctx.globalAlpha = alpha;
    if (skel && it.kind === "bone") { ctx.shadowColor = "rgba(147,197,253,0.9)"; ctx.shadowBlur = 12; }
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    it.lines.forEach(function(l) { if (l.under) { ctx.strokeStyle = l.color || it.fill; ctx.lineWidth = Math.max(1, l.w); line(ctx, l.pts); ctx.stroke(); } });
    ctx.fillStyle = it.fill;
    it.polys.forEach(function(p) { path(ctx, p); ctx.fill(); });
    ctx.shadowBlur = 0;
    if (!skel && it.polys.length) { ctx.globalAlpha = Math.min(1, alpha + 0.1); ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1.2; it.polys.forEach(function(p) { path(ctx, p); ctx.stroke(); }); }
    ctx.globalAlpha = alpha;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (skel && it.kind === "bone") { ctx.shadowColor = "rgba(147,197,253,0.8)"; ctx.shadowBlur = 8; }
    it.lines.forEach(function(l) { if (l.under) return; ctx.strokeStyle = l.color || it.fill; ctx.lineWidth = Math.max(1, l.w); line(ctx, l.pts); ctx.stroke(); });
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.85; ctx.fillStyle = "rgba(2,6,23,0.9)";
    it.holes.forEach(function(p) { path(ctx, p); ctx.fill(); });
    if (sel) {
      ctx.globalAlpha = 1; ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.shadowColor = "rgba(255,255,255,0.9)"; ctx.shadowBlur = 10;
      it.polys.forEach(function(p) { path(ctx, p); ctx.stroke(); });
      it.lines.forEach(function(l) { ctx.lineWidth = Math.max(2, l.w * 0.35); line(ctx, l.pts); ctx.stroke(); });
    }
    ctx.restore();
  },
  drawGuide: function(ctx, V) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 3; ctx.setLineDash([8, 7]); ctx.lineCap = "round";
    if (this.settings.part === "hand") {
      var h = V.hand, chains = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]];
      chains.forEach(function(ch) { line(ctx, ch.map(function(i) { return [h[i].x, h[i].y]; })); ctx.stroke(); });
    } else {
      var p = V.pose, q = function(i) { return [p[i].x, p[i].y]; };
      [[11, 12, 24, 23, 11], [11, 13, 15], [12, 14, 16], [23, 25, 27, 31], [24, 26, 28, 32]].forEach(function(ch) { line(ctx, ch.map(q)); ctx.stroke(); });
      var ear = Math.hypot(p[7].x - p[8].x, p[7].y - p[8].y);
      ctx.beginPath(); ctx.ellipse((p[7].x + p[8].x) / 2, (p[7].y + p[8].y) / 2 - ear * 0.15, ear * 0.62, ear * 0.85, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  },
  /* Names at the sides, like an anatomy chart, each with a line to its organ or bone.
   * An organ made of parts shows one name until it's tapped; then each of its parts is named. */
  drawNames: function(ctx) {
    var s = this.settings, self = this, tags = [], seen = {}, focus = this.focus();
    if (s.part === "hand" && s.view === "skeleton") {
      // 27 bones: name the three groups instead.
      ["carpals", "metacarpals", "phalanges"].forEach(function(g) {
        var its = self.items.filter(function(it) { return it.info === g; });
        if (its.length) tags.push({ a: A.anchor(its[g === "phalanges" ? 4 : Math.floor(its.length / 2)]), text: { carpals: "wrist bones (8)", metacarpals: "palm bones (5)", phalanges: "finger bones (14)" }[g] });
      });
    } else {
      var byKey = {};
      this.items.forEach(function(it) {
        if (it.faint) return;
        var whole = it.group && it.group !== focus, key = whole ? "group:" + it.group : it.info;
        if (byKey[key] && !(whole && it.lead)) return;
        byKey[key] = { it: it, whole: whole };
      });
      Object.keys(byKey).forEach(function(k) {
        var e = byKey[k], a = A.tapPoint(self.items, e.it);
        if (seen[k] || !a) return;
        seen[k] = true;
        tags.push({ a: a, text: e.whole ? shortName({ name: A.INFO[e.it.group].name }) + " ▸" : shortName(e.it), sel: !e.whole && e.it.id === self.sel, part: !e.whole && !!e.it.group });
      });
    }
    if (!tags.length) return;
    var x0 = Infinity, x1 = -Infinity;
    this.items.forEach(function(it) { it.polys.forEach(function(p) { p.forEach(function(q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); }); }); it.lines.forEach(function(l) { l.pts.forEach(function(q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); }); }); });
    var cx = (x0 + x1) / 2, lay = this.view.lay;
    ctx.save();
    ctx.font = LABEL_FONT;
    [-1, 1].forEach(function(side) {
      var list = tags.filter(function(t) { return side < 0 ? t.a[0] < cx : t.a[0] >= cx; }).sort(function(a, b) { return a.a[1] - b.a[1]; });
      var h = 22, gap = 4, y = -Infinity;
      list.forEach(function(t) { t.w = ctx.measureText(t.text).width + 14; t.y = Math.max(t.a[1], y + h + gap); y = t.y; });
      var over = list.length ? list[list.length - 1].y + h / 2 - (lay.H - 8) : 0;
      if (over > 0) list.forEach(function(t) { t.y -= over; });
      list.forEach(function(t) {
        var x = side < 0 ? Math.max(4, x0 - 16 - t.w) : Math.min(lay.W - 4 - t.w, x1 + 16), y = Math.max(h / 2 + 64, t.y);
        var ex = side < 0 ? x + t.w : x;
        ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(ex, y); ctx.lineTo(t.a[0], t.a[1]); ctx.stroke();
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(t.a[0], t.a[1], 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = t.sel ? "rgba(37,99,235,0.95)" : t.part ? "rgba(30,41,59,0.9)" : "rgba(15,23,42,0.82)";
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y - h / 2, t.w, h, 11); else ctx.rect(x, y - h / 2, t.w, h); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(t.text, x + t.w / 2, y + 0.5);
      });
    });
    ctx.restore();
  },
  drawCount: function(ctx, now) {
    var n = this.counted(now), bones = this.items.filter(function(it) { return it.count; });
    var order = ["carpals", "metacarpals", "phalanges"];
    bones.sort(function(a, b) { return order.indexOf(a.info) - order.indexOf(b.info); });
    ctx.save();
    ctx.font = "700 12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    bones.slice(0, n).forEach(function(b, i) {
      var a = A.anchor(b);
      ctx.fillStyle = i === n - 1 && n < 27 ? "#fbbf24" : "rgba(37,99,235,0.92)";
      ctx.beginPath(); ctx.arc(a[0], a[1], 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillText(String(i + 1), a[0], a[1] + 0.5);
    });
    ctx.restore();
  },

  /* ---- tapping ---- */
  tap: function(e) {
    if (!this.mode) return;
    var r = $("b-canvas").getBoundingClientRect(), p = [e.clientX - r.left, e.clientY - r.top];
    this.pop(false);
    this.tapAt(p);
  },
  tapAt: function(p) {
    var hit = A.hitTest(this.items, p);
    if (!hit) { this.sel = null; $("b-info").hidden = true; return null; }
    return this.pick(hit);
  },
  /* Select a part (tapped, or chosen from the card's list of an organ's parts). */
  pick: function(hit) {
    this.sel = hit.id;
    this.showInfo(hit);
    Sounds.grab();
    var first = !this.tapped[hit.info];
    this.tapped[hit.info] = true;
    var part = this.settings.part;
    (this.found[part] = this.found[part] || {})[fullName(hit)] = true;
    if (hit.group === "heart" && hit.kind !== "vessel") this.achieve("heart", "That's your heart, a bit left of the middle of your chest.");
    if (hit.info === "femur") this.achieve("femur", "The femur: the longest and strongest bone in your body, about a quarter of your height.");
    if (Object.keys(this.tapped).length >= 10) this.achieve("explore", "10 things found! You know your way round the inside of your body.");
    if (first) this.renderResults();
    return hit;
  },
  showInfo: function(it) {
    var I = A.INFO[it.info] || {}, el = $("b-info-body");
    el.textContent = "";
    var b = document.createElement("b"); b.textContent = it.name; el.appendChild(b);
    var k = document.createElement("small"); k.className = "kind kind-" + it.kind; k.textContent = KIND[it.kind] || it.kind; el.appendChild(k);
    [I.what, I.fact ? "💡 " + I.fact : null].forEach(function(t) { if (!t) return; var p = document.createElement("p"); p.textContent = t; el.appendChild(p); });
    if (it.group) {
      var self = this, parts = [], seen = {};
      this.items.forEach(function(x) { if (x.group === it.group && !seen[x.info]) { seen[x.info] = true; parts.push(x); } });
      parts.sort(function(a, b) { return a.n - b.n; });
      var box = document.createElement("div"); box.className = "parts";
      var h = document.createElement("small"); h.textContent = "Parts of the " + A.INFO[it.group].name.toLowerCase() + ":"; box.appendChild(h);
      parts.forEach(function(x) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "pill-btn" + (x.info === it.info ? " accent" : ""); b.textContent = shortName(x);
        b.setAttribute("data-info", x.info);
        b.addEventListener("click", function() { self.pick(x); });
        box.appendChild(b);
      });
      el.appendChild(box);
    }
    // Keep the card clear of what was tapped: at the bottom when it's in the top half, else at the top.
    var at = A.anchor(it), lay = this.view && this.view.lay;
    $("b-info").classList.toggle("low", !!(at && lay && at[1] < lay.H * 0.5));
    $("b-info").hidden = false;
    var on = el.querySelector(".parts .accent");
    if (on) { var box = on.parentNode, x = on.offsetLeft - box.offsetLeft; if (x + on.offsetWidth > box.clientWidth) box.scrollLeft = x - 40; }
  },

  /* ---- results ---- */
  renderResults: function() {
    var self = this, n = CHALLENGES.filter(function(c) { return self.done[c.id]; }).length;
    $("b-head").textContent = n + " of " + CHALLENGES.length;
    var total = Object.keys(this.tapped).length;
    $("b-count").textContent = String(total);
    var ul = $("b-checks"); ul.textContent = "";
    CHALLENGES.forEach(function(c) {
      var li = document.createElement("li"), ok = !!self.done[c.id];
      li.className = ok ? "done" : ""; li.textContent = (ok ? "✓ " : "○ ") + c.icon + " " + c.text;
      ul.appendChild(li);
    });
    var rows = $("b-rows"); rows.textContent = "";
    A.PARTS.forEach(function(p) {
      var names = Object.keys(self.found[p.id] || {});
      if (!names.length) return;
      var tr = document.createElement("tr");
      [p.icon + " " + p.name, names.join(", ")].forEach(function(t) { var td = document.createElement("td"); td.textContent = t; tr.appendChild(td); });
      rows.appendChild(tr);
    });
    $("b-summary").textContent = total ? "You've found " + total + " different things inside your body. An adult has 206 bones and more than 70 organs; more than half the bones are in the hands and feet."
      : "Choose a part of your body and tap the organs and bones to learn about them.";
  },

  /* ---- starting and stopping ---- */
  start: function() {
    var self = this;
    Sounds.unlock();
    $("b-go").disabled = true;
    this.status("Starting the camera…", "");
    startCamera($("b-video"), this.settings.back).then(function() { self.begin(); }, function(err) {
      self.status(cameraError(err), "err"); $("b-note").textContent = cameraError(err);
    }).then(function() { $("b-go").disabled = false; });
  },
  /* After the camera starts (the smoke test calls it with a test picture instead). */
  begin: function() {
    this.mode = "live";
    this.t0 = performance.now();
    $("b-start").hidden = true;
    $("b-wrap").classList.add("touch-play");
    $("b-wrap").classList.toggle("mirrored", this.mirrored() && !this.testSource);
    this.freeze(false);
    this.ensureTracker();
    this.renderControls();
    this.toast(this.settings.part === "hand" ? "Hold your hand up to the camera." : "Stand back so the camera sees you, then tap anything.", "info");
    this.maybeAskCount();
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
    var v = $("b-video");
    this.frozen = on == null ? !this.frozen : on;
    if (this.frozen) v.pause(); else if (v.srcObject) v.play().catch(function() {});
    $("b-freeze").textContent = this.frozen ? "▶" : "⏸";
    $("b-freeze").title = this.frozen ? "Back to the live picture" : "Freeze the picture";
  },
  leave: function() {
    this.stop();
    stopCamera();
    this.mode = null; this.sel = null;
    $("b-start").hidden = false;
    $("b-wrap").classList.remove("touch-play");
    ["b-info", "b-guess"].forEach(function(id) { $(id).hidden = true; });
    this.pop(false);
    this.panels.closeSheets();
    this.status("Start the camera.", "");
    this.drawIdle();
  },
  enter: function() { var self = this; requestAnimationFrame(function() { self.drawIdle(); self.renderResults(); }); },

  init: function() {
    var self = this;
    this.loadSettings();
    this.panels = makePanels($("screen-body"), "body", function() { self.renderResults(); });
    var parts = $("b-parts");
    A.PARTS.forEach(function(p) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "pill-btn"; b.setAttribute("data-v", p.id); b.textContent = p.icon + " " + p.name;
      parts.appendChild(b);
    });
    parts.addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setPart(b.getAttribute("data-v")); });
    $("b-part").addEventListener("click", function() { self.pop($("b-parts").hidden); });
    $("b-view").addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setView(b.getAttribute("data-v")); });
    $("b-names").addEventListener("click", function() { self.toggleNames(); });
    $("b-freeze").addEventListener("click", function() { self.freeze(); });
    $("b-go").addEventListener("click", function() { self.start(); });
    $("b-info-x").addEventListener("click", function() { $("b-info").hidden = true; self.sel = null; });
    $("b-guess-x").addEventListener("click", function() { $("b-guess").hidden = true; });
    $("b-clear").addEventListener("click", function() { self.done = {}; self.tapped = {}; self.found = {}; self.seen = {}; self.guess = null; self.countAt = 0; self.armStraight = false; self.renderResults(); });
    $("b-canvas").addEventListener("pointerdown", function(e) { self.tap(e); });
    var back = $("b-backcam"), snd = $("b-sound");
    back.checked = this.settings.back; snd.checked = this.settings.sound;
    back.addEventListener("change", function() {
      self.settings.back = back.checked; self.saveSettings();
      if (self.mode && !self.testSource) { self.stop(); stopCamera(); self.pose = null; self.hand = null; self.start(); }
    });
    snd.addEventListener("change", function() { self.settings.sound = snd.checked; Sounds.enabled = snd.checked; self.saveSettings(); });
    this.renderControls();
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
function fullName(it) { return it.name.replace(/ \(.*\)$/, ""); }
/* The name on a tag or button: the short form where there is one (the organ is clear from the picture). */
function shortName(it) { var I = it.info && A.INFO[it.info]; return I && I.short && it.name === I.name ? I.short : fullName(it); }
