/* Experiment 10 in the app: the solar system walk. The Sun sits on a real
 * table (room AR) or in the middle of a map (no AR), and the planets are
 * at their true distances for the chosen scale: Room (Earth 50 cm away),
 * Garden (2 m) or Park (10 m). You walk to each one; at each, a card says
 * how far it really is, how long its year is and how small it would be to
 * scale. Layouts: in a line (a planet walk) or where they are today; time
 * can run fast so the inner planets race round and the outer ones crawl.
 * Results: the planets visited, with Kepler's third law (T² ÷ a³ = 1).
 * Physics: core/solar.js. Room AR: app/planetsxr.js. */
import * as AR from "../core/index.js";
import { Sounds } from "../lab/sounds.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";

var SPEEDS = [
  { yps: 0, label: "⏸ Still" },
  { yps: 1 / 60, label: "▶ 1 year/min" },
  { yps: 1 / 10, label: "⏩ 1 year/10 s" },
  { yps: 1, label: "⏭ 1 year/s" }
];
var EARTH_DRAWN = { room: 0.012, garden: 0.03, park: 0.08 };   // m across, when "Bigger" is on
var YEAR_MS = 365.25 * 86400000;

function fmtM(m) { return m < 0.995 ? Math.round(m * 100) + " cm" : m < 9.95 ? m.toFixed(1).replace(/\.0$/, "") + " m" : Math.round(m) + " m"; }
function fmtYear(T) { return T < 1.5 ? Math.round(T * 365.25) + " days" : (T < 20 ? T.toFixed(1) : Math.round(T)) + " years"; }
function fmtSize(m) { var mm = m * 1000; return mm < 1 ? mm.toFixed(2) + " mm" : mm < 10 ? mm.toFixed(1) + " mm" : Math.round(mm) + " mm"; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export var Planets = {
  settings: null, panels: null,
  mode: null, live: false, raf: 0, room: null,
  you: [0, 0], walked: 0, trail: [], dirDeg: 0,
  simMs: Date.now(), lastT: 0,
  points: [], near: null, visited: {}, records: [],
  placing: false, sunPlaced: false,
  view: null, drag: null, _ui: {},

  loadSettings: function() {
    var s = store.get("planets", {});
    this.settings = {
      scale: AR.SOLAR_SCALES.some(function(x) { return x.id === s.scale; }) ? s.scale : "garden",
      layout: s.layout === "today" ? "today" : "line",
      big: s.big !== false,
      speed: 0,
      sound: s.sound !== false
    };
    Sounds.enabled = this.settings.sound;
  },
  saveSettings: function() { store.set("planets", { scale: this.settings.scale, layout: this.settings.layout, big: this.settings.big, sound: this.settings.sound }); },
  scale: function() { return AR.solarScale(this.settings.scale); },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id);
    el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("w-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("w-toast");
    el.textContent = msg;
    el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 3000);
  },

  /* ---- drawn sizes: to scale, or "Bigger" ---- */
  boost: function() { return this.settings.big ? AR.sizeBoost(this.scale(), EARTH_DRAWN[this.settings.scale]) : 1; },
  drawR: function(id) { return AR.modelRadius(AR.solarPlanet(id), this.scale()) * this.boost(); },
  sunDrawR: function() {
    var sc = this.scale(), t = AR.sunRadius(sc);
    return this.settings.big ? Math.max(t, Math.min(t * this.boost(), 0.3 * AR.SOLAR_PLANETS[0].a * sc.auM)) : t;
  },
  sizeNote: function() {
    if (!this.settings.big) return "Planets and the Sun at their true sizes (most are too small to see).";
    return "Planets drawn " + Math.round(this.boost()) + "× bigger than to scale, the Sun " + Math.max(1, Math.round(this.sunDrawR() / AR.sunRadius(this.scale()))) + "× (or they'd be invisible).";
  },

  /* ---- settings ---- */
  setScale: function(id, quiet) {
    var old = this.scale(), sc = AR.solarScale(id), k = sc.auM / old.auM;
    this.settings.scale = sc.id;
    this.saveSettings();
    if (this.mode === "plan") { this.you = [this.you[0] * k, this.you[1] * k]; this.trail = []; }
    this.renderControls();
    if (!quiet) this.toast(sc.name + ": " + sc.note, "info");
  },
  setLayout: function(v, quiet) {
    this.settings.layout = v === "today" ? "today" : "line";
    if (this.settings.layout === "line") { this.settings.speed = 0; this.simMs = Date.now(); }
    this.saveSettings();
    this.renderControls();
    if (!quiet) this.toast(v === "today" ? "Where the planets really are today, round the Sun" : "All in a line, like a planet walk", "info");
  },
  cycleTime: function() {
    this.settings.speed = (this.settings.speed + 1) % SPEEDS.length;
    if (this.settings.speed && this.settings.layout !== "today") { this.setLayout("today", true); this.toast("Time only moves with the planets where they really are: switched to Today", "info"); }
    if (!this.settings.speed) this.simMs = Date.now();
    this.renderControls();
  },
  toggleBig: function() { this.settings.big = !this.settings.big; this.saveSettings(); this.renderControls(); this.toast(this.sizeNote(), "info"); },
  turn: function(deg) { this.dirDeg = (this.dirDeg + deg + 360) % 360; },
  renderControls: function() {
    var st = this.settings;
    $("w-scale").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === st.scale)); });
    $("w-layout").querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === st.layout)); });
    $("w-time").textContent = SPEEDS[st.speed].label;
    $("w-big").setAttribute("aria-pressed", String(st.big));
    $("w-big").classList.toggle("accent", st.big);
    $("w-scale-note").textContent = this.scale().name + ": " + this.scale().note + ". " + this.sizeNote();
    document.querySelectorAll("#screen-planets .room-only").forEach(function(b) { b.hidden = this.mode !== "room"; }, this);
  },

  /* ---- every frame: time, where you are, visits ---- */
  tick: function(now, you) {
    var dt = this.lastT ? Math.min(0.1, (now - this.lastT) / 1000) : 0;
    this.lastT = now;
    var sp = SPEEDS[this.settings.speed].yps;
    this.simMs = sp ? this.simMs + dt * sp * YEAR_MS : Date.now();
    if (you) {
      var last = this.trail[this.trail.length - 1];
      if (!last || Math.hypot(you[0] - last[0], you[1] - last[1]) > 0.05) {
        if (last) this.walked += Math.hypot(you[0] - last[0], you[1] - last[1]);
        this.trail.push([you[0], you[1]]);
        if (this.trail.length > 600) this.trail.shift();
      }
      this.you = you;
    }
    this.points = AR.solarLayout(this.scale(), this.settings.layout, this.simMs, this.dirDeg);
    if (!this.sunPlaced) { this.near = null; return; }
    var n = AR.nearestPlanet(this.points, this.you);
    this.near = n;
    if (n.id && n.d <= AR.visitRadius(this.scale(), n.id)) this.visit(n.id);
  },
  visit: function(id) {
    if (this.visited[id]) { this.atPlanet = id; return; }
    var p = AR.solarPlanet(id), sc = this.scale(), q = this.points.filter(function(x) { return x.id === id; })[0];
    this.visited[id] = true;
    this.atPlanet = id;
    this.records.push({ id: id, scale: sc.id, r: q.r, walked: this.walked });
    Sounds.grab();
    this.showFact(id);
    this.renderResults();
  },
  showFact: function(id) {
    var p = AR.solarPlanet(id), sc = this.scale(), q = this.points.filter(function(x) { return x.id === id; })[0], el = $("w-fact");
    var trueD = 2 * AR.modelRadius(p, sc);
    el.textContent = "";
    var h = document.createElement("b"); h.textContent = p.icon + " " + p.name; el.appendChild(h);
    [fmtM(q.r) + " from the Sun here = " + AR.fmtKm(AR.realKm(q.r, sc)) + " really. Sunlight takes " + AR.fmtDuration(AR.lightSeconds(q.r, sc)) + " to get here.",
      "Its year: " + fmtYear(p.T) + ". It goes round at " + AR.orbitSpeed(p).toFixed(1) + " km/s.",
      "To scale it's " + fmtSize(trueD) + " across: " + AR.sizeLike(trueD) + ".",
      p.fact].forEach(function(t) { var x = document.createElement("p"); x.textContent = t; el.appendChild(x); });
    var close = document.createElement("button");
    close.type = "button"; close.className = "pill-btn"; close.textContent = "OK";
    close.addEventListener("click", function() { el.hidden = true; });
    el.appendChild(close);
    el.hidden = false;
    clearTimeout(this._factT);
    this._factT = setTimeout(function() { el.hidden = true; }, 12000);
  },
  next: function() { var v = this.visited; return AR.SOLAR_PLANETS.filter(function(p) { return !v[p.id]; })[0] || null; },
  readouts: function(fwd) {
    var sc = this.scale(), nv = AR.SOLAR_PLANETS.filter(function(p) { return this.visited[p.id]; }, this).length;
    var next = this.next();
    var goal = next ? "Visit all 8 planets: " + nv + " done. Next: " + next.icon + " " + next.name : "All 8 planets visited! 🎉";
    this.setText("w-goal", goal);
    this.setText("w-xr-goal", goal);
    if (!this.mode) { this.status("Pick how to play.", ""); this.setText("w-info", ""); return; }
    if (this.placing || !this.sunPlaced) { this.status("☀️ Point at a table or the floor, and tap to put the Sun there.", ""); this.setText("w-info", "Move the phone slowly so it can see the surfaces."); return; }
    var n = this.near, at = n && n.id && n.d <= AR.visitRadius(sc, n.id) ? AR.solarPlanet(n.id) : null;
    if (at) this.status("You're at " + at.icon + " " + at.name + "!", "ok");
    else if (next) {
      var q = this.points.filter(function(x) { return x.id === next.id; })[0], d = Math.hypot(q.pos[0] - this.you[0], q.pos[1] - this.you[1]);
      this.status("Walk to " + next.icon + " " + next.name + ": " + fmtM(d) + (fwd ? " " + this.whichWay(q.pos, fwd) : " away") + ".", "");
    } else this.status(this.settings.layout === "today" ? (this.settings.speed ? "Watch the inner planets race round while Neptune crawls." : "You've been to every planet. Make time go faster and watch them go round.")
      : "You've been to every planet. Try Today, and make time go faster.", "ok");
    var r = Math.hypot(this.you[0], this.you[1]);
    var date = this.settings.speed ? " · " + new Date(this.simMs).toISOString().slice(0, 10) : "";
    this.setText("w-info", "You: " + fmtM(r) + " from the Sun = " + AR.fmtKm(AR.realKm(r, sc)) + "; sunlight takes " + AR.fmtDuration(AR.lightSeconds(r, sc)) + " to reach you" + date);
  },
  /* Ahead / left / right / behind, for the planet at pos with the phone facing fwd ([x, z]). */
  whichWay: function(pos, fwd) {
    var dx = pos[0] - this.you[0], dz = pos[1] - this.you[1];
    var a = (Math.atan2(dz, dx) - Math.atan2(fwd[1], fwd[0])) * 180 / Math.PI;
    a = ((a + 540) % 360) - 180;
    return Math.abs(a) < 35 ? "ahead" : Math.abs(a) > 145 ? "behind you" : a > 0 ? "to your right" : "to your left";
  },
  renderResults: function() {
    var self = this, sc = this.scale(), n = AR.SOLAR_PLANETS.filter(function(p) { return self.visited[p.id]; }).length;
    $("w-head").textContent = n + " of 8";
    $("w-count").textContent = String(n);
    var rows = $("w-rows");
    rows.textContent = "";
    AR.SOLAR_PLANETS.forEach(function(p) {
      if (!self.visited[p.id]) return;
      var rec = self.records.filter(function(r) { return r.id === p.id; })[0], s = AR.solarScale(rec.scale);
      var tr = document.createElement("tr");
      [p.icon + " " + p.name, fmtM(rec.r), AR.fmtKm(AR.realKm(rec.r, s)), fmtYear(p.T), AR.keplerRatio(p).toFixed(2)].forEach(function(t) {
        var td = document.createElement("td"); td.textContent = t; tr.appendChild(td);
      });
      rows.appendChild(tr);
    });
    var lines = [];
    if (n) {
      lines.push("You walked " + fmtM(this.walked) + ". In the real solar system that's " + AR.fmtKm(AR.realKm(this.walked, sc)) + ": light would take " + AR.fmtDuration(AR.lightSeconds(this.walked, sc)) + ".");
      lines.push("For every planet, its year squared ÷ its distance cubed (in years and Earth distances) is 1: Kepler's third law. Further out, the year is much longer.");
      lines.push("To scale in the " + sc.name + " model the Sun is " + fmtSize(2 * AR.sunRadius(sc)) + " across (" + AR.sizeLike(2 * AR.sunRadius(sc)) + ") and Earth " + fmtSize(2 * AR.modelRadius(AR.solarPlanet("earth"), sc)) + " (" + AR.sizeLike(2 * AR.modelRadius(AR.solarPlanet("earth"), sc)) + "). Space is almost all empty.");
    }
    $("w-summary").textContent = lines.length ? lines.join(" ") : "Walk to a planet to visit it.";
  },

  /* ---- starting and stopping ---- */
  startPlan: function() {
    Sounds.unlock();
    this.mode = "plan";
    this.sunPlaced = true; this.placing = false;
    this.you = [-0.15 * this.scale().auM, 0.1 * this.scale().auM]; this.trail = []; this.dirDeg = 0;
    this.view = null;
    $("w-start").hidden = true;
    $("w-wrap").classList.add("touch-play");
    this.renderControls();
    this.toast("🚶 Drag to walk. The Sun is in the middle.", "info");
    this.run();
  },
  run: function() {
    var self = this;
    self.stop();
    self.live = true;
    keepAwake(true);
    var loop = function(t) {
      if (!self.live) return;
      self.raf = requestAnimationFrame(loop);
      self.tick(t || performance.now(), self.you.slice());
      self.readouts(null);
      self.drawPlan();
    };
    self.raf = requestAnimationFrame(loop);
  },
  stop: function() {
    this.live = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.lastT = 0;
    keepAwake(false);
  },
  startRoom: function() {
    var self = this;
    Sounds.unlock();
    $("w-room").disabled = true;
    $("w-ar-note").textContent = "Starting AR… (the first time, the 3D library downloads, about 700 KB)";
    self.stop();
    import("./planetsxr.js").then(function(m) { return m.startRoom(self); }).then(function(room) {
      self.room = room;
      self.mode = "room";
      self.sunPlaced = false; self.placing = true;
      self.you = [0, 0]; self.trail = []; self.walked = self.walked || 0;
      $("w-start").hidden = true;
      keepAwake(true);
      self.renderControls();
    }).catch(function(err) {
      $("w-ar-note").textContent = "AR couldn't start: " + ((err && err.message) || err) + ". Try the map from above.";
    }).then(function() { $("w-room").disabled = false; });
  },
  /* Room AR: the Sun goes where you tapped; the line of planets points away from you. */
  placeSun: function(fwd) {
    this.sunPlaced = true; this.placing = false;
    this.dirDeg = Math.atan2(fwd[1], fwd[0]) * 180 / Math.PI;
    this.trail = [];
    Sounds.grab();
    this.toast("☀️ The Sun is here. Now walk out to the planets!", "ok");
  },
  roomEnded: function() {
    this.room = null;
    this.mode = null;
    keepAwake(false);
    $("w-start").hidden = false;
    $("w-ar-note").textContent = "AR stopped. Start again, or try the map from above.";
    this.renderControls();
    this.drawIdle();
  },
  leave: function() {
    this.stop();
    if (this.room) this.room.end();
    this.mode = null;
    this.drag = null;
    $("w-start").hidden = false;
    $("w-wrap").classList.remove("touch-play");
    $("w-fact").hidden = true;
    this.panels.closeSheets();
    this.status("Pick how to play.", "");
    this.drawIdle();
  },
  enter: function() {
    var self = this;
    requestAnimationFrame(function() { self.drawIdle(); self.renderResults(); });
  },
  checkAR: function() {
    var btn = $("w-room"), note = $("w-ar-note");
    var no = function(why) { btn.hidden = true; note.textContent = why + " The map from above works here: drag to walk."; };
    if (!navigator.xr || !window.isSecureContext) { no("Walking with AR needs Chrome on an Android phone or tablet (over https or localhost)."); return; }
    navigator.xr.isSessionSupported("immersive-ar").then(function(ok) {
      if (ok) { btn.hidden = false; note.textContent = "AR: put the Sun on a real table and walk to the planets."; }
      else no("This device can't do AR (it needs Chrome on an Android phone or tablet with ARCore).");
    }, function() { no("AR isn't available here."); });
  },

  /* ---- the map from above: drag to walk ---- */
  pointer: function(e) { var r = $("w-canvas").getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; },
  down: function(e) {
    if (this.mode !== "plan") return;
    try { $("w-canvas").setPointerCapture(e.pointerId); } catch (err) {}
    this.drag = this.pointer(e);
  },
  move: function(e) {
    if (!this.drag || !this.view) return;
    var p = this.pointer(e), k = 1 / this.view.ppm;
    this.walkBy((p.x - this.drag.x) * k, (p.y - this.drag.y) * k);
    this.drag = p;
  },
  up: function() { this.drag = null; },
  walkBy: function(dx, dz) {
    var lim = 1.15 * AR.SOLAR_PLANETS[7].a * this.scale().auM;
    this.you = [clamp(this.you[0] + dx, -lim, lim), clamp(this.you[1] + dz, -lim, lim)];
  },
  key: function(e) {
    if (this.mode !== "plan" || $("screen-planets").hidden || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    var s = 0.08 * this.scale().auM * (e.shiftKey ? 5 : 1), m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
    if (m) { e.preventDefault(); this.walkBy(m[0], m[1]); }
  },
  drawIdle: function() { var c = $("w-canvas"), dims = AR.render.fitCanvas(c); c.getContext("2d").clearRect(0, 0, dims.w, dims.h); },
  drawPlan: function() {
    var c = $("w-canvas"), dims = AR.render.fitCanvas(c), ctx = c.getContext("2d"), d = dims.dpr, W = c.clientWidth, H = c.clientHeight;
    var self = this, sc = this.scale(), you = this.you, next = this.next();
    // Zoom so the Sun and the next planet both show, centred on you (held still while dragging).
    var tgt = next ? this.points.filter(function(q) { return q.id === next.id; })[0].pos : [0, 0];
    var R = Math.max(Math.hypot(you[0], you[1]), Math.hypot(tgt[0] - you[0], tgt[1] - you[1])) * 1.2 + 0.25 * sc.auM;
    var want = Math.min(W, H - 60) * 0.45 / R;
    if (!this.view) this.view = { ppm: want };
    else if (!this.drag) this.view.ppm += (want - this.view.ppm) * 0.08;
    var ppm = this.view.ppm, cx = W / 2, cy = (H + 40) / 2;
    var X = function(x) { return cx + (x - you[0]) * ppm; }, Y = function(z) { return cy + (z - you[1]) * ppm; };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, dims.w, dims.h);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.fillStyle = "#050813"; ctx.fillRect(0, 0, W, H);
    // A grid in metres, and a scale bar.
    var step = [0.05, 0.1, 0.5, 1, 5, 10, 50, 100].filter(function(s) { return s * ppm >= 50; })[0] || 100;
    ctx.strokeStyle = "rgba(148,163,184,0.10)"; ctx.lineWidth = 1;
    for (var gx = Math.floor((you[0] - cx / ppm) / step) * step; X(gx) < W; gx += step) { ctx.beginPath(); ctx.moveTo(X(gx), 0); ctx.lineTo(X(gx), H); ctx.stroke(); }
    for (var gz = Math.floor((you[1] - cy / ppm) / step) * step; Y(gz) < H; gz += step) { ctx.beginPath(); ctx.moveTo(0, Y(gz)); ctx.lineTo(W, Y(gz)); ctx.stroke(); }
    ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(16, H - 18); ctx.lineTo(16 + step * ppm, H - 18); ctx.stroke();
    ctx.fillStyle = "#e2e8f0"; ctx.font = "12px system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillText(fmtM(step) + " = " + AR.fmtKm(AR.realKm(step, sc)), 16, H - 26);
    ctx.textAlign = "right"; ctx.fillStyle = "rgba(226,232,240,0.7)";
    ctx.fillText(this.sizeNote(), W - 12, H - 12);
    // Orbits.
    AR.SOLAR_PLANETS.forEach(function(p) {
      ctx.strokeStyle = "rgba(148,163,184,0.25)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(X(0), Y(0), p.a * sc.auM * ppm, 0, Math.PI * 2); ctx.stroke();
    });
    // Your trail.
    if (this.trail.length > 1) {
      ctx.strokeStyle = "rgba(56,189,248,0.45)"; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
      ctx.beginPath(); this.trail.forEach(function(t, i) { if (i) ctx.lineTo(X(t[0]), Y(t[1])); else ctx.moveTo(X(t[0]), Y(t[1])); });
      ctx.lineTo(X(you[0]), Y(you[1])); ctx.stroke(); ctx.setLineDash([]);
    }
    // The Sun.
    var sr = Math.max(5, this.sunDrawR() * ppm), g = ctx.createRadialGradient(X(0), Y(0), 0, X(0), Y(0), sr * 3);
    g.addColorStop(0, "rgba(253,224,71,0.9)"); g.addColorStop(0.33, "rgba(251,191,36,0.6)"); g.addColorStop(1, "rgba(251,191,36,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(0), Y(0), sr * 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fde047"; ctx.beginPath(); ctx.arc(X(0), Y(0), sr, 0, Math.PI * 2); ctx.fill();
    // Planets, the next one with its visiting ring.
    this.points.forEach(function(q) {
      var p = AR.solarPlanet(q.id), px = X(q.pos[0]), py = Y(q.pos[1]), r = Math.max(3, self.drawR(q.id) * ppm);
      if (next && q.id === next.id) {
        ctx.strokeStyle = "rgba(74,222,128,0.8)"; ctx.setLineDash([5, 4]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(px, py, Math.max(r + 4, AR.visitRadius(sc, q.id) * ppm), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      if (q.id === "saturn") { ctx.strokeStyle = "rgba(253,230,138,0.8)"; ctx.lineWidth = Math.max(1, r * 0.25); ctx.beginPath(); ctx.ellipse(px, py, r * 2.2, r * 0.7, -0.4, 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = self.visited[q.id] ? "#86efac" : "#e2e8f0"; ctx.textAlign = "center"; ctx.font = "12px system-ui, sans-serif";
      if (px > -40 && px < W + 40 && py > -20 && py < H + 20) ctx.fillText((self.visited[q.id] ? "✓ " : "") + p.name, px, py - r - 5);
    });
    // You.
    ctx.font = "26px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("🚶", cx, cy);
    ctx.textBaseline = "alphabetic";
    // Where the next planet is, when it's off the map.
    if (next) {
      var t = this.points.filter(function(q) { return q.id === next.id; })[0], tx = X(t.pos[0]), ty = Y(t.pos[1]);
      if (tx < 0 || tx > W || ty < 60 || ty > H) {
        var a = Math.atan2(ty - cy, tx - cx), ex = cx + Math.cos(a) * Math.min(W / 2 - 30, 160), ey = cy + Math.sin(a) * Math.min(H / 2 - 40, 120);
        ctx.fillStyle = "#4ade80"; ctx.font = "13px system-ui, sans-serif";
        ctx.fillText("→ " + next.name, ex, ey);
      }
    }
  },

  init: function() {
    var self = this;
    self.loadSettings();
    self.panels = makePanels($("screen-planets"), "planets", function() { self.renderResults(); });
    $("w-plan").addEventListener("click", function() { self.startPlan(); });
    $("w-room").addEventListener("click", function() { self.startRoom(); });
    $("w-scale").addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setScale(b.getAttribute("data-v")); });
    $("w-layout").addEventListener("click", function(e) { var b = e.target.closest("button"); if (b) self.setLayout(b.getAttribute("data-v")); });
    $("w-time").addEventListener("click", function() { self.cycleTime(); });
    $("w-big").addEventListener("click", function() { self.toggleBig(); });
    $("w-moveSun").addEventListener("click", function() { self.placing = true; self.toast("☀️ Tap a table or the floor for the Sun", "info"); });
    $("w-turn").addEventListener("click", function() { self.turn(15); });
    $("w-clear").addEventListener("click", function() { self.visited = {}; self.records = []; self.walked = 0; self.renderResults(); });
    var cv = $("w-canvas");
    cv.addEventListener("pointerdown", function(e) { self.down(e); });
    cv.addEventListener("pointermove", function(e) { self.move(e); });
    cv.addEventListener("pointerup", function(e) { self.up(e); });
    cv.addEventListener("pointercancel", function() { self.drag = null; });
    document.addEventListener("keydown", function(e) { self.key(e); });
    var snd = $("w-sound");
    snd.checked = self.settings.sound;
    snd.addEventListener("change", function() { self.settings.sound = snd.checked; Sounds.enabled = snd.checked; self.saveSettings(); });
    self.renderControls();
    self.points = AR.solarLayout(self.scale(), self.settings.layout, self.simMs, 0);
    self.readouts(null);
    self.renderResults();
    self.checkAR();
  }
};
