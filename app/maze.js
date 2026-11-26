/* Experiment 8: the laser maze, Part 1 (steering light). The room is the
 * puzzle: a laser stuck on a real wall, a detector somewhere it can't see,
 * and the child routes the beam with mirrors (law of reflection), over
 * real furniture with a periscope, into a tank of water on a real table
 * (Snell's law), and around a corner in an optical fiber (total internal
 * reflection).
 *
 * Two ways to play, one set of stages and one physics core (core/maze.js):
 * - In my room (AR): WebXR on Android Chrome (app/mazexr.js). Walls and
 *   tables come from the phone's hit tests, in real metres, and the beam
 *   stops on real surfaces the phone has found.
 * - Side view: any camera (iPad, laptop). The camera looks at the room
 *   from the side; the child boxes the real furniture on the picture, and
 *   everything happens in that upright plane (about 2 m top to bottom). */
import * as AR from "../core/index.js";
import { Sounds } from "../lab/sounds.js";
import { label } from "../lab/catchview.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { startCamera, stopCamera, cameraError } from "./camera.js";

var V = AR.vec;
var PIC_H = 2;                       // side view: metres from the bottom of the picture to the top
var DET_R = 0.06, CONE = 20, MIRROR_R = 0.12, COIN_R = 0.035;
var TANK_HALF = [0.25, 0.13, 0.18];
var SNAP = 0.6;                      // room: how near the beam a tap snaps onto it (m)
var SNAP_SIDE = 0.15;

export var STAGES = [
  { id: "reflect", icon: "🪞", name: "Mirror", steps: ["laser", "detector", "mirrors"],
    goal: "Bounce the laser off a mirror into the detector." },
  { id: "periscope", icon: "🛋️", name: "Periscope", steps: ["furniture", "laser", "detector", "mirrors"],
    goal: "Real furniture is in the way. Lift the beam over it with two mirrors, like a periscope." },
  { id: "refract", icon: "💧", name: "Water", steps: ["tank", "laser", "mirrors"],
    goal: "Hit the coin at the bottom of the tank. Careful: water bends light!" },
  { id: "fiber", icon: "🧵", name: "Fiber", steps: ["laser", "detector", "fiber"],
    goal: "No mirrors this time: carry the light to the detector inside an optical fiber." }
];

var WHY = {
  away: "The beam goes past everything. Put a mirror where the beam is.",
  real: "The beam hits a real wall. Put a mirror in its way to turn it.",
  blocked: "The furniture stops the beam.",
  lost: "The light is going round in circles. Turn a mirror.",
  direct: "Use a mirror to get there.",
  oneMirror: "Use two mirrors, like a periscope.",
  notBlocked: "Put the laser where the furniture is in its way.",
  noWater: "The light has to go through the water to the coin.",
  straightDown: "Straight down, light hardly bends. Move the mirror to the side so the light goes into the water at a slant (20° or more).",
  noFiber: "The light has to go through the fiber.",
  noMirrors: "No mirrors in this stage: use the fiber.",
  leak: "The light leaks out of the fiber."
};

function rotY(v, deg) { var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]]; }
function rotZ(v, deg) { var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]]; }
/* Closest point to p on segment a–b, and its distance. */
function closestOnSeg(p, a, b) {
  var ab = V.sub(b, a), L2 = V.dot(ab, ab) || 1e-12;
  var t = Math.max(0, Math.min(1, V.dot(V.sub(p, a), ab) / L2));
  var q = V.add(a, V.scale(ab, t));
  return { q: q, d: V.dist(p, q), dir: V.norm(ab) };
}
/* Douglas–Peucker: fewer points along a hand-drawn line. */
function simplify(pts, tol) {
  if (pts.length < 3) return pts.slice();
  var a = pts[0], b = pts[pts.length - 1], far = -1, idx = 0;
  for (var i = 1; i < pts.length - 1; i++) {
    var d = closestOnSeg(pts[i], a, b).d;
    if (d > far) { far = d; idx = i; }
  }
  if (far <= tol) return [a, b];
  return simplify(pts.slice(0, idx + 1), tol).slice(0, -1).concat(simplify(pts.slice(idx), tol));
}
function boxTop(b) { return b.center[1] + b.half[1]; }
function sinD(a) { return Math.sin(a * Math.PI / 180); }

export var Maze = {
  mode: null,                    // "room" | "side" | null
  stageIx: 0, stepIx: 0,
  world: null, version: 0,
  res: null, check: null, doneNow: false,
  sel: null, blockedDirect: false,
  records: [], solved: {},
  settings: null, panels: null,
  live: false, raf: 0, frozen: false,
  drag: null, room: null,
  floorY: null,                  // room: the lowest flat surface seen
  _ui: {},

  stage: function() { return STAGES[this.stageIx]; },
  step: function() { return this.stage().steps[this.stepIx] || "mirrors"; },
  status: function(msg, cls) { this.setText("z-status", msg, "status" + (cls ? " " + cls : "")); },
  setText: function(id, text, cls) {
    var key = id + "|" + text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id);
    el.textContent = text;
    if (cls != null) el.className = cls;
  },
  toast: function(msg, kind) {
    var el = $("z-toast");
    el.textContent = msg;
    el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 2600);
  },
  loadSettings: function() {
    var s = store.get("maze", {});
    this.settings = { back: s.back !== false, sound: s.sound !== false };
    Sounds.enabled = this.settings.sound;
  },
  saveSettings: function() { store.set("maze", this.settings); },

  /* ---------- the stage and its world ---------- */
  setStage: function(ix) {
    this.stageIx = Math.max(0, Math.min(STAGES.length - 1, ix));
    this.resetStage();
    var self = this;
    $("z-stage").querySelectorAll("button").forEach(function(b) {
      b.setAttribute("aria-checked", Number(b.getAttribute("data-v")) === self.stageIx ? "true" : "false");
    });
    $("z-goal").textContent = this.stage().icon + " " + this.stage().goal;
  },
  resetStage: function() {
    this.world = { laser: null, detector: null, mirrors: [], blockers: [], tanks: [], fibers: [] };
    this.stepIx = 0; this.sel = null; this.doneNow = false; this.blockedDirect = false;
    this.res = null; this.check = null; this.fiberDone = false;
    this.changed();
    this.hint();
  },
  changed: function() { this.version++; this.renderTools(); },
  nextStep: function() {
    this.stepIx = Math.min(this.stage().steps.length - 1, this.stepIx + 1);
    this.hint();
  },
  /* The instruction for what to do now. */
  hint: function() {
    var st = this.stage().id, step = this.step(), room = this.mode === "room", w = this.world;
    var t;
    if (step === "laser") {
      t = room ? "Point the dot at a wall and tap to stick the laser on it." : "Tap the picture where the laser goes (on a wall or a shelf): it shines sideways.";
      if (st === "periscope") t = room ? "Point at a wall facing the furniture, lower than its top, and tap: the laser goes there." : "Tap on one side of the furniture, lower than its top: the laser goes there.";
      if (st === "refract") t = room ? "Point at a wall near the tank, higher than its top, and tap to stick the laser there." : "Tap beside the tank, higher than its top, for the laser.";
    } else if (step === "detector") {
      t = room ? "Now tap a wall to the side, not straight across from the laser, for the detector 🎯." : "Tap above or below the beam for the detector 🎯 (it can't be in line with the laser).";
      if (st === "periscope") t = room ? "Tap a wall on the far side of the furniture, higher than its top, for the detector 🎯." : "Tap beyond the furniture, higher than its top, for the detector 🎯.";
      if (st === "fiber") t = room ? "Put the detector 🎯 where the laser can't reach: around a corner, or behind you. Tap a wall." : "Tap somewhere the laser can't reach for the detector 🎯.";
    } else if (step === "furniture") {
      t = room ? (this.floorY == null ? "First point the dot at the floor for a moment, so the phone finds it." : "Now point at the top of a real piece of furniture (a table, a sofa, a box) and tap.")
        : "Drag a box over a real piece of furniture in the picture: a chair, a sofa, a pile of books.";
    } else if (step === "tank") {
      t = room ? "Point at a real table and tap: a tank of water goes on it." : "Tap the top of a real table or shelf in the picture: the tank of water stands there.";
    } else if (step === "mirrors") {
      t = room ? "Point at the beam (or the floor under it) and tap to put a mirror there. Turn it with the buttons." : "Tap on the beam to put a mirror there. Drag its round handle to turn it.";
      if (st === "refract") t = room ? "Put a mirror in the beam and tilt it down into the water. Find the coin!" : "Put a mirror on the beam and turn it to send the light down into the water, onto the coin.";
      if (w.mirrors.length && this.check && this.check.why === "slant") {
        t = this.res.end.angleDeg > 90 ? "The light hits the back of the detector. Send it round to the front."
          : "Close! The light reaches the " + (st === "refract" ? "coin" : "detector") + " " + Math.round(this.res.end.angleDeg) + "° off straight, but it only sees light within " + CONE + "°. Turn the mirror a little.";
      } else if (w.mirrors.length && this.check && this.check.why && WHY[this.check.why]) t = WHY[this.check.why];
    } else if (step === "fiber") {
      var f = w.fibers[0];
      t = room ? (!f ? "Tap on the beam to start the fiber there. Light only gets in within 31° of the fiber's direction." :
        "Tap the floor or a table to lay the fiber on toward the detector. Bend it gently!")
        : "Draw the fiber with your finger, from the beam to the detector. Bend it gently!";
      if (f && this.check && this.check.why && this.fiberDone) t = this.fiberText(this.res) || WHY[this.check.why] || t;
    }
    if (this.doneNow) t = "🎉 You did it! " + this.solvedLine();
    this.status(t, this.doneNow ? "ok" : "");
  },

  /* ---------- placing things (metres; the views convert) ---------- */
  placeLaser: function(pos, dir) {
    var st = this.stage().id, w = this.world;
    dir = V.norm([dir[0], 0, dir[2]]);
    if (!isFinite(dir[0]) || V.len(dir) < 0.5) dir = [1, 0, 0];
    var laser = { pos: pos, dir: dir };
    if (st === "periscope") {
      var b = w.blockers[0];
      if (pos[1] > boxTop(b) - 0.05) { this.toast("Lower than the furniture's top!", "warn"); return false; }
      var r = AR.traceMaze({ laser: laser, blockers: w.blockers });
      if (r.end.type !== "blocked") { this.toast("Aim at the furniture: it must be in the beam's way.", "warn"); return false; }
      this.blockedDirect = true;
    }
    if (st === "refract") {
      var tk = w.tanks[0];
      if (pos[1] < boxTop(tk) + 0.12) { this.toast("Higher than the tank!", "warn"); return false; }
    }
    w.laser = laser;
    this.sel = { kind: "laser" };
    Sounds.grab();
    this.changed(); this.nextStep();
    return true;
  },
  placeDetector: function(pos, normal) {
    var st = this.stage().id, w = this.world;
    var det = { pos: pos, normal: V.norm(normal), radius: DET_R, coneDeg: CONE };
    var direct = AR.traceMaze({ laser: w.laser, detector: det, blockers: w.blockers });
    if (direct.reached) { this.toast("The laser can already see it! Put it somewhere harder.", "warn"); return false; }
    if (st === "periscope") {
      var b = w.blockers[0];
      if (pos[1] < boxTop(b) + 0.1) { this.toast("Higher than the furniture's top!", "warn"); return false; }
      if (V.dot(V.sub(pos, w.laser.pos), w.laser.dir) < V.dot(V.sub(b.center, w.laser.pos), w.laser.dir)) {
        this.toast("On the far side of the furniture!", "warn"); return false;
      }
    }
    if (V.dist(pos, w.laser.pos) < 0.3) { this.toast("A bit farther from the laser.", "warn"); return false; }
    w.detector = det;
    this.sel = { kind: "detector" };
    Sounds.grab();
    this.changed(); this.nextStep();
    return true;
  },
  addBlocker: function(box) {
    this.world.blockers = [Object.assign({ id: "furniture" }, box)];
    this.sel = { kind: "blocker", id: "furniture" };
    Sounds.release();
    this.changed(); this.nextStep();
    return true;
  },
  /* The tank stands on a table: bottom centre `at`, turned by yaw. A coin hides somewhere on its bottom. */
  placeTank: function(at, yaw, flat) {
    var half = flat ? [TANK_HALF[0], TANK_HALF[1], 1] : TANK_HALF.slice();
    var tk = { id: "tank", center: [at[0], at[1] + half[1], at[2]], half: half, yaw: yaw || 0, n: AR.MATERIALS.water };
    this.world.tanks = [tk];
    // The coin: off-centre, so aiming straight at it misses.
    var u = (Math.random() < 0.5 ? -1 : 1) * (0.08 + Math.random() * 0.1), v = flat ? 0 : (Math.random() - 0.5) * 0.16;
    var off = rotY([u, 0, v], yaw || 0);
    this.world.detector = { pos: [at[0] + off[0], at[1] + 0.003, at[2] + off[2]], normal: [0, 1, 0], radius: COIN_R, coneDeg: 89, coin: true };
    this.sel = { kind: "tank", id: "tank" };
    Sounds.release();
    this.changed(); this.nextStep();
    return true;
  },
  addMirror: function(pos, normal) {
    var id = "m" + (++this._mirrorN || (this._mirrorN = 1));
    this.world.mirrors.push({ id: id, pos: pos, normal: V.norm(normal), radius: MIRROR_R, base: null });
    this.sel = { kind: "mirror", id: id };
    Sounds.grab();
    this.changed(); this.hint();
    return this.world.mirrors[this.world.mirrors.length - 1];
  },
  /* The fiber's points (it starts where it meets the beam). done: it reaches the detector. */
  setFiber: function(points, done) {
    this.world.fibers = points.length ? [{ id: "fiber", points: points, capture: 0.05, plugged: !!done }] : [];
    this.fiberDone = !!done;
    this.sel = points.length ? { kind: "fiber", id: "fiber" } : null;
    this.changed(); this.hint();
  },
  /* If p is near the detector, the fiber ends there, plugged into it (whichever way it comes in). */
  fiberEnd: function(p, near) {
    var det = this.world.detector;
    if (!det || V.dist(p, det.pos) > near) return null;
    return [det.pos.slice()];
  },
  /* The beam (in air) nearest a point: {q, d, dir} or null. */
  nearBeam: function(p) {
    var best = null;
    (this.res ? this.res.segments : []).forEach(function(s) {
      if (s.medium !== "air") return;
      var c = closestOnSeg(p, s.a, s.b);
      if (!best || c.d < best.d) best = c;
    });
    return best;
  },

  /* ---------- changing the selected thing ---------- */
  selected: function() {
    var s = this.sel, w = this.world;
    if (!s) return null;
    if (s.kind === "mirror") return w.mirrors.filter(function(m) { return m.id === s.id; })[0] || null;
    if (s.kind === "blocker") return w.blockers[0] || null;
    if (s.kind === "tank") return w.tanks[0] || null;
    if (s.kind === "fiber") return w.fibers[0] || null;
    return w[s.kind] || null;
  },
  turn: function(deg) {
    var m = this.selected(), k = this.sel && this.sel.kind;
    if (!m) return;
    if (k === "mirror") m.normal = this.mode === "room" ? rotY(m.normal, deg) : rotZ(m.normal, deg);
    else if (k === "tank" || k === "blocker") this.turnBox(m, deg);
    this.version++;
  },
  turnBox: function(b, deg) {
    b.yaw = (b.yaw || 0) + deg;
    if (b.id === "tank" && this.world.detector && this.world.detector.coin) {
      var bottom = [b.center[0], b.center[1] - b.half[1], b.center[2]];
      var rel = rotY(V.sub(this.world.detector.pos, bottom), deg);
      this.world.detector.pos = V.add(bottom, rel);
    }
  },
  tilt: function(deg) {
    var m = this.selected();
    if (!m || this.sel.kind !== "mirror") return;
    var a = AR.anglesFromDir(m.normal);
    m.normal = AR.dirFromAngles(a.yaw, Math.max(-88, Math.min(88, a.pitch + deg)));
    this.version++;
  },
  raise: function(dm) {
    var m = this.selected();
    if (!m || this.sel.kind !== "mirror") return;
    m.pos = [m.pos[0], Math.max(m.base != null ? m.base + 0.05 : -10, m.pos[1] + dm), m.pos[2]];
    this.version++;
  },
  widen: function(dm) {
    var b = this.selected();
    if (!b || this.sel.kind !== "blocker") return;
    b.half = [Math.max(0.1, b.half[0] + dm), b.half[1], b.half[2]];
    this.version++;
  },
  remove: function() {
    var s = this.sel, w = this.world;
    if (!s) return;
    if (s.kind === "mirror") w.mirrors = w.mirrors.filter(function(m) { return m.id !== s.id; });
    else if (s.kind === "fiber") { w.fibers = []; this.fiberDone = false; }
    else { this.resetStage(); return; }       // laser, detector, furniture, tank: start the stage again
    this.sel = null;
    Sounds.release();
    this.changed(); this.hint();
  },
  undo: function() {
    var w = this.world, f = w.fibers[0];
    if (this.step() === "fiber" && f) {
      var pts = f.points.slice(0, -1);
      this.setFiber(pts.length ? pts : [], false);
      return;
    }
    if (w.mirrors.length) { this.sel = { kind: "mirror", id: w.mirrors[w.mirrors.length - 1].id }; this.remove(); return; }
    this.resetStage();
  },

  /* ---------- the beam, every frame ---------- */
  evaluate: function(realHit) {
    var w = this.world;
    if (!w.laser) { this.res = null; this.check = null; return null; }
    this.res = AR.traceMaze(w, { realHit: realHit });
    var ready = w.detector && (this.step() === "mirrors" || this.step() === "fiber");
    this.check = ready ? AR.checkStage(this.stage().id, w, this.res, this.blockedDirect) : null;
    var done = !!(this.check && this.check.done);
    if (done && !this.doneNow) this.onSolved();
    if (done !== this.doneNow) { this.doneNow = done; this.renderTools(); this._hintT = 0; }
    if (!this._hintT || performance.now() - this._hintT > 250) { this._hintT = performance.now(); this.hint(); }
    this.readouts();
    return this.res;
  },
  onSolved: function() {
    var st = this.stage(), rec = { stage: st.id, mode: this.mode, at: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) };
    var ev = this.res.events;
    rec.mirrors = ev.filter(function(e) { return e.type === "mirror"; }).map(function(e) { return { inDeg: e.inDeg, outDeg: e.outDeg }; });
    var rf = ev.filter(function(e) { return e.type === "refract" && e.n1 === 1; })[0];
    if (rf) {
      rec.refract = { inDeg: rf.inDeg, outDeg: rf.outDeg, n: sinD(rf.inDeg) / sinD(rf.outDeg) };
      var miss = this.straightMiss(rf);
      if (miss != null) rec.refract.missCm = miss * 100;
    }
    var fe = ev.filter(function(e) { return e.type === "fiber"; })[0];
    if (fe) rec.fiber = { entryDeg: fe.entryDeg, acceptDeg: fe.acceptDeg, wallDeg: fe.bendWallDeg, criticalDeg: fe.criticalDeg, minR: fe.minR, needR: fe.needR };
    this.records.push(rec);
    var first = !this.solved[st.id];
    this.solved[st.id] = true;
    Sounds.land(0.9);
    this.toast(first ? "🎉 Stage " + (this.stageIx + 1) + " solved!" : "🎉 Solved again!", "");
    this.renderResults();
    this.renderStages();
  },
  /* Where the light would have landed without the water bending it, from the coin (m). */
  straightMiss: function(rf) {
    var det = this.world.detector, seg = null;
    this.res.segments.forEach(function(s) { if (!seg && V.dist(s.b, rf.point) < 1e-6) seg = s; });
    if (!seg || !det) return null;
    var d = V.norm(V.sub(seg.b, seg.a));
    if (Math.abs(d[1]) < 1e-6) return null;
    var t = (det.pos[1] - rf.point[1]) / d[1];
    return V.dist(V.add(rf.point, V.scale(d, t)), det.pos);
  },
  solvedLine: function() {
    var r = this.records[this.records.length - 1];
    if (!r) return "";
    if (r.refract) return "Into the water at " + Math.round(r.refract.inDeg) + "°, bent to " + Math.round(r.refract.outDeg) + "°: n = " + r.refract.n.toFixed(2) + ".";
    if (r.fiber) return "Even at the tightest bend the light hit the wall at " + Math.round(r.fiber.wallDeg) + "°, more than the critical " + Math.round(r.fiber.criticalDeg) + "°: trapped all the way.";
    if (r.mirrors.length) return r.mirrors.map(function(m) { return Math.round(m.inDeg) + "° in, " + Math.round(m.outDeg) + "° out"; }).join("; ") + ".";
    return "";
  },
  fiberText: function(res) {
    var fe = res && res.events.filter(function(e) { return e.type === "fiber"; })[0];
    if (!fe) return "The light isn't getting into the fiber: start it right on the beam.";
    if (fe.reason === "angle") return "The light goes in " + Math.round(fe.entryDeg) + "° off the fiber's direction: more than " + fe.acceptDeg.toFixed(0) + "°, so it leaks straight out. Start the fiber along the beam.";
    if (fe.reason === "bend") return "At the sharp bend the light hits the wall at " + Math.round(fe.bendWallDeg) + "°, less than the critical " + Math.round(fe.criticalDeg) + "°, so it escapes. Make that bend wider than " +
      Math.round(fe.needR * 100) + " cm" + (fe.entryDeg > 4 ? " (or start the fiber straighter along the beam: then bends can be tighter)." : ".");
    return "";
  },
  readouts: function() {
    var res = this.res, ev = res ? res.events : [];
    var e = ev.filter(function(x) { return x.type !== "fiber"; }).slice(-1)[0];
    var sel = this.sel && this.sel.kind === "mirror" ? this.sel.id : null;
    if (sel) e = ev.filter(function(x) { return x.id === sel; })[0] || e;
    var beam = !res ? "—" : res.reached ? "🎯 in!" : res.end.type === "slant" ? Math.round(res.end.angleDeg) + "° off" :
      res.end.type === "blocked" ? "blocked" : res.end.type === "real" ? "on a wall" : res.end.type === "leak" ? "leaks out" : "misses";
    this.setText("z-beam", beam);
    this.setText("z-in", e ? Math.round(e.inDeg) + "°" : "—");
    this.setText("z-out", e ? (e.trapped ? "trapped" : Math.round(e.outDeg) + "°") : "—");
    var fe = ev.filter(function(x) { return x.type === "fiber"; })[0], st = this.stage().id;
    if (st === "fiber") {
      this.setText("z-x-label", "Fiber");
      this.setText("z-x", !fe ? "—" : fe.guided ? "carries ✓" : fe.reason === "angle" ? "too steep" : "bend leaks");
    } else if (st === "refract") {
      var rf = ev.filter(function(x) { return x.type === "refract" && x.n1 === 1; })[0];
      this.setText("z-x-label", "n of water");
      this.setText("z-x", rf && rf.outDeg > 0.5 ? (sinD(rf.inDeg) / sinD(rf.outDeg)).toFixed(2) : "—");
    } else {
      this.setText("z-x-label", "Mirrors");
      this.setText("z-x", String(this.world.mirrors.length));
    }
  },

  /* ---------- buttons for the selected thing ---------- */
  renderTools: function() {
    var box = $("z-tools"), self = this, k = this.sel && this.selected() ? this.sel.kind : null, room = this.mode === "room";
    var key = [k, this.sel && this.sel.id, room, this.step(), this.doneNow, this.stageIx].join("|");
    if (this._toolsKey === key) return;
    this._toolsKey = key;
    box.textContent = "";
    var add = function(text, title, fn, hold) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "pill-btn tool"; b.textContent = text; b.title = title; b.setAttribute("aria-label", title);
      if (hold) holdRepeat(b, fn); else b.addEventListener("click", fn);
      box.appendChild(b);
    };
    if (k === "mirror") {
      add("⟲", "Turn left", function(n) { self.turn(n > 5 ? 2 : 1); }, true);
      add("⟳", "Turn right", function(n) { self.turn(n > 5 ? -2 : -1); }, true);
      if (room) {
        add("⤒", "Tilt up", function(n) { self.tilt(n > 5 ? 2 : 1); }, true);
        add("⤓", "Tilt down", function(n) { self.tilt(n > 5 ? -2 : -1); }, true);
        add("▲", "Higher", function(n) { self.raise(n > 5 ? 0.02 : 0.01); }, true);
        add("▼", "Lower", function(n) { self.raise(n > 5 ? -0.02 : -0.01); }, true);
      }
      add("🗑", "Remove the mirror", function() { self.remove(); });
    } else if (k === "blocker" && room) {
      add("↔+", "Wider", function() { self.widen(0.05); }, true);
      add("↔−", "Narrower", function() { self.widen(-0.05); }, true);
      add("⟲", "Turn", function(n) { self.turn(n > 5 ? 2 : 1); }, true);
    } else if (k === "tank" && room) {
      add("⟲", "Turn the tank", function(n) { self.turn(n > 5 ? 2 : 1); }, true);
    } else if (k === "fiber") {
      add("🗑", "Remove the fiber", function() { self.remove(); });
    }
    $("z-next").hidden = !this.doneNow || this.stageIx >= STAGES.length - 1;
  },

  /* ---------- results ---------- */
  renderStages: function() {
    var self = this;
    $("z-stage").querySelectorAll("button").forEach(function(b) {
      var st = STAGES[Number(b.getAttribute("data-v"))];
      b.classList.toggle("solved", !!self.solved[st.id]);
    });
  },
  renderResults: function() {
    var self = this, n = STAGES.filter(function(s) { return self.solved[s.id]; }).length;
    $("z-head").textContent = n + " of " + STAGES.length;
    $("z-count").textContent = String(this.records.length);
    var mirrorEv = [];
    this.records.forEach(function(r) { mirrorEv = mirrorEv.concat(r.mirrors); });
    var lines = [];
    if (mirrorEv.length) {
      var worst = Math.max.apply(null, mirrorEv.map(function(m) { return Math.abs(m.inDeg - m.outDeg); }));
      lines.push("Every mirror (" + mirrorEv.length + " bounces) sent the light out at the same angle it came in" + (worst < 0.5 ? "" : " (within " + worst.toFixed(1) + "°)") + ": the law of reflection.");
    }
    var rfs = this.records.filter(function(r) { return r.refract; });
    if (rfs.length) {
      var ns = rfs.map(function(r) { return r.refract.n; });
      lines.push("Water bent the light toward the normal; from your angles n = " + AR.mean(ns).toFixed(2) + " (sin in ÷ sin out)." +
        (rfs[rfs.length - 1].refract.missCm != null ? " Aiming straight at the coin would have missed by " + Math.round(rfs[rfs.length - 1].refract.missCm) + " cm." : ""));
    }
    var fbs = this.records.filter(function(r) { return r.fiber; });
    if (fbs.length) {
      var fb = fbs[fbs.length - 1].fiber;
      lines.push("In the fiber the light met the wall at " + Math.round(fb.wallDeg) + "°, past the critical angle " + fb.criticalDeg.toFixed(0) +
        "°, so it was trapped and carried round. It only gets in within " + fb.acceptDeg.toFixed(0) + "° of the fiber's direction, and bends must stay wider than " + Math.round(fb.needR * 100) + " cm.");
    }
    $("z-summary").textContent = lines.length ? lines.join(" ") : "Solve a stage to see what the light did.";
    var rows = $("z-rows");
    rows.textContent = "";
    for (var i = this.records.length - 1; i >= 0; i--) {
      var r = this.records[i], st = STAGES.filter(function(s) { return s.id === r.stage; })[0];
      var what = r.refract ? Math.round(r.refract.inDeg) + "° → " + Math.round(r.refract.outDeg) + "° in water"
        : r.fiber ? "in at " + Math.round(r.fiber.entryDeg) + "°, wall " + Math.round(r.fiber.wallDeg) + "°"
        : r.mirrors.map(function(m) { return Math.round(m.inDeg) + "°/" + Math.round(m.outDeg) + "°"; }).join(", ");
      var extra = r.refract ? "n " + r.refract.n.toFixed(2) : r.fiber ? "bend ≥ " + Math.round(r.fiber.minR * 100) + " cm" : r.mirrors.length + " mirror" + (r.mirrors.length > 1 ? "s" : "");
      var tr = document.createElement("tr");
      [String(i + 1), st.icon + " " + st.name, what, extra, r.mode === "room" ? "🏠" : "📷"].forEach(function(t) {
        var td = document.createElement("td"); td.textContent = t; tr.appendChild(td);
      });
      rows.appendChild(tr);
    }
  },

  /* ---------- starting and stopping ---------- */
  startRoom: function() {
    var self = this;
    Sounds.unlock();
    $("z-room").disabled = true;
    $("z-ar-note").textContent = "Starting AR… (the first time, the 3D library downloads, about 700 KB)";
    import("./mazexr.js").then(function(m) { return m.startRoom(self); }).then(function(room) {
      self.room = room;
      self.mode = "room";
      self.floorY = null;
      $("z-start").hidden = true;
      keepAwake(true);
      self.setStage(self.stageIx);
    }).catch(function(err) {
      $("z-ar-note").textContent = "AR couldn't start: " + ((err && err.message) || err) + ". Try the side view.";
    }).then(function() { $("z-room").disabled = false; });
  },
  /* Called by the room view when the AR session ends. */
  roomEnded: function() {
    this.room = null;
    this.mode = null;
    keepAwake(false);
    $("z-start").hidden = false;
    $("z-ar-note").textContent = "AR stopped. Start again, or try the side view.";
    this.renderTools();
  },
  startSide: function() {
    var self = this;
    Sounds.unlock();
    $("z-side").disabled = true;
    self.status("Starting the camera…", "");
    startCamera($("z-video"), self.settings.back).then(function() {
      self.mode = "side";
      $("z-start").hidden = true;
      $("z-wrap").classList.add("touch-play");
      self.frozen = false;
      self.setStage(self.stageIx);
      self.run();
    }, function(err) {
      self.status(cameraError(err), "err");
      $("z-ar-note").textContent = cameraError(err);
    }).then(function() { $("z-side").disabled = false; });
  },
  run: function() {
    var self = this;
    self.stop();
    self.live = true;
    keepAwake(true);
    var loop = function() {
      if (!self.live) return;
      self.raf = requestAnimationFrame(loop);
      self.evaluate(null);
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
    if (this.room) this.room.end();
    stopCamera();
    this.mode = null;
    $("z-start").hidden = false;
    $("z-wrap").classList.remove("touch-play");
    this.panels.closeSheets();
    this.status("Pick how to play.", "");
    this.drawIdle();
  },
  freeze: function(on) {
    var v = $("z-video");
    this.frozen = on == null ? !this.frozen : on;
    if (this.frozen) v.pause(); else v.play().catch(function() {});
    $("z-freeze").textContent = this.frozen ? "▶ Live picture" : "⏸ Freeze picture";
  },

  /* ---------- side view: metres ↔ the picture ---------- */
  sideScale: function() { var c = $("z-canvas"); return PIC_H / Math.max(1, c.clientHeight); },   // m per CSS px
  toWorld: function(x, y) { var s = this.sideScale(), H = $("z-canvas").clientHeight; return [x * s, (H - y) * s, 0]; },
  toPx: function(p, d) { var s = this.sideScale(), H = $("z-canvas").clientHeight; return { x: p[0] / s * d, y: (H - p[1] / s) * d }; },
  pointer: function(e) {
    var r = $("z-canvas").getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  },
  sideDown: function(e) {
    if (this.mode !== "side") return;
    var p = this.pointer(e), w = this.world, step = this.step(), s = this.sideScale(), P = this.toWorld(p.x, p.y);
    var self = this, hitR = 22 * s;
    e.preventDefault();
    try { $("z-canvas").setPointerCapture(e.pointerId); } catch (err) {}
    // Grab an existing mirror (its handle turns it, its middle moves it).
    for (var i = w.mirrors.length - 1; i >= 0; i--) {
      var m = w.mirrors[i], knob = V.add(m.pos, V.scale(m.normal, 0.2));
      if (V.dist(P, knob) < hitR) { this.sel = { kind: "mirror", id: m.id }; this.drag = { kind: "turn", m: m }; this.renderTools(); return; }
      var along = rotZ(m.normal, 90);
      var c = closestOnSeg(P, V.sub(m.pos, V.scale(along, m.radius)), V.add(m.pos, V.scale(along, m.radius)));
      if (c.d < hitR) { this.sel = { kind: "mirror", id: m.id }; this.drag = { kind: "move", m: m, off: V.sub(m.pos, P) }; this.renderTools(); return; }
    }
    if (w.fibers[0] && step === "fiber" && closestToPath(P, w.fibers[0].points) < hitR && this.fiberDone) { this.sel = { kind: "fiber" }; this.renderTools(); return; }
    if (step === "furniture") { this.drag = { kind: "box", from: P, to: P }; return; }
    if (step === "fiber") { this.drag = { kind: "fiber", pts: [P] }; return; }
    if (step === "laser") { var lz = this.sideLaser(P); if (lz.moved) this.toast(lz.moved, "info"); this.placeLaser(lz.pos, lz.dir); return; }
    if (step === "detector") {
      var st = this.stage().id;
      var nrm = st === "periscope" ? V.scale(w.laser.dir, -1) : (P[1] < w.laser.pos[1] ? [0, 1, 0] : [0, -1, 0]);
      this.placeDetector(P, nrm);
      return;
    }
    if (step === "tank") { this.placeTank(P, 0, true); return; }
    if (step === "mirrors") {
      var nb = this.nearBeam(P);
      if (!nb || nb.d > SNAP_SIDE) { this.toast("Tap right on the beam to put a mirror there.", "info"); return; }
      var toward = w.detector && w.detector.pos[1] > nb.q[1] ? 1 : -1;
      var mm = this.addMirror(nb.q, rotZ(V.scale(nb.dir, -1), -35 * toward * (nb.dir[0] >= 0 ? 1 : -1)));
      this.drag = { kind: "move", m: mm, off: [0, 0, 0], fresh: true };
      self.hint();
    }
  },
  /* Side view: where a laser tapped at P goes, and which way it shines. In
   * the periscope stage it shines at the furniture and is kept low enough
   * to hit it; in the water stage it shines toward the tank, above it. */
  sideLaser: function(P) {
    var st = this.stage().id, w = this.world, pos = P.slice(), moved = "";
    var W = $("z-canvas").clientWidth * this.sideScale();
    var dir = [P[0] < W / 2 ? 1 : -1, 0, 0];
    var b = st === "periscope" ? w.blockers[0] : st === "refract" ? w.tanks[0] : null;
    if (b) {
      var left = b.center[0] - b.half[0], right = b.center[0] + b.half[0];
      if (pos[0] > left - 0.15 && pos[0] < right + 0.15) {          // not on top of it: to the nearer side
        pos[0] = pos[0] < b.center[0] ? left - 0.25 : right + 0.25;
        moved = "Moved the laser beside the " + (st === "refract" ? "tank." : "furniture.");
      }
      dir = [pos[0] < b.center[0] ? 1 : -1, 0, 0];
      var top = boxTop(b), bottom = b.center[1] - b.half[1];
      if (st === "periscope" && (pos[1] > top - 0.08 || pos[1] < bottom + 0.05)) {
        pos[1] = Math.max(bottom + 0.05, Math.min(top - 0.08, pos[1]));
        moved = "Moved the laser down so the furniture is in its way.";
      }
      if (st === "refract" && pos[1] < top + 0.15) { pos[1] = top + 0.15; moved = "Moved the laser up, higher than the tank."; }
    }
    return { pos: pos, dir: dir, moved: moved };
  },
  sideMove: function(e) {
    var p0 = this.pointer(e);
    this.hover = this.mode === "side" ? this.toWorld(p0.x, p0.y) : null;
    if (!this.drag) return;
    var p = p0, P = this.hover, dr = this.drag;
    if (dr.kind === "turn") {
      var v = V.sub(P, dr.m.pos);
      if (V.len(v) > 0.02) { dr.m.normal = V.norm(v); this.version++; }
    } else if (dr.kind === "move") {
      if (dr.fresh && V.dist(V.add(P, dr.off), dr.m.pos) < 0.01) return;
      dr.fresh = false;
      dr.m.pos = V.add(P, dr.off); this.version++;
    } else if (dr.kind === "box") dr.to = P;
    else if (dr.kind === "fiber") { if (V.dist(P, dr.pts[dr.pts.length - 1]) > 0.01) dr.pts.push(P); }
  },
  sideUp: function() {
    var dr = this.drag;
    this.drag = null;
    if (!dr) return;
    if (dr.kind === "box") {
      var x0 = Math.min(dr.from[0], dr.to[0]), x1 = Math.max(dr.from[0], dr.to[0]);
      var y0 = Math.min(dr.from[1], dr.to[1]), y1 = Math.max(dr.from[1], dr.to[1]);
      if (x1 - x0 < 0.1 || y1 - y0 < 0.1) { this.toast("First drag a box over the furniture: press, pull, let go.", "info"); return; }
      this.addBlocker({ center: [(x0 + x1) / 2, (y0 + y1) / 2, 0], half: [(x1 - x0) / 2, (y1 - y0) / 2, 1] });
    } else if (dr.kind === "fiber") {
      var pts = simplify(dr.pts, 0.03);
      var nb = this.nearBeam(pts[0]);
      if (!nb || nb.d > SNAP_SIDE * 1.5) { this.toast("Start the fiber right on the beam.", "info"); return; }
      pts[0] = nb.q;
      var tail = this.fiberEnd(pts[pts.length - 1], 0.3);
      if (tail) { pts = pts.slice(0, -1).filter(function(q, i) { return i === 0 || V.dist(q, tail[0]) > 0.1; }).concat(tail); }
      if (pts.length < 2) return;
      this.setFiber(pts, !!tail);
      if (!tail) this.toast("End the fiber on the detector 🎯 to plug it in.", "info");
    }
  },

  /* ---------- side view: drawing ---------- */
  drawIdle: function() { var c = $("z-canvas"), dims = AR.render.fitCanvas(c); c.getContext("2d").clearRect(0, 0, dims.w, dims.h); },
  draw: function() {
    var cv = $("z-canvas"), dims = AR.render.fitCanvas(cv), ctx = cv.getContext("2d"), d = dims.dpr, self = this;
    var W = dims.w, H = dims.h, w = this.world, res = this.res;
    var P = function(p) { return self.toPx(p, d); };
    ctx.clearRect(0, 0, W, H);
    // Furniture.
    w.blockers.forEach(function(b) {
      var a = P([b.center[0] - b.half[0], b.center[1] + b.half[1], 0]), c = P([b.center[0] + b.half[0], b.center[1] - b.half[1], 0]);
      ctx.fillStyle = "rgba(245,158,11,0.22)"; ctx.fillRect(a.x, a.y, c.x - a.x, c.y - a.y);
      ctx.strokeStyle = "rgba(245,158,11,0.95)"; ctx.lineWidth = 2 * d; ctx.setLineDash([8 * d, 5 * d]);
      ctx.strokeRect(a.x, a.y, c.x - a.x, c.y - a.y); ctx.setLineDash([]);
      label(ctx, d, "🛋️ furniture", a.x + 6 * d, a.y + 18 * d, "left", 13);
    });
    if (this.drag && this.drag.kind === "box") {
      var a0 = P(this.drag.from), a1 = P(this.drag.to);
      ctx.strokeStyle = "rgba(245,158,11,0.95)"; ctx.lineWidth = 2 * d; ctx.setLineDash([8 * d, 5 * d]);
      ctx.strokeRect(a0.x, a0.y, a1.x - a0.x, a1.y - a0.y); ctx.setLineDash([]);
    }
    // The tank and its coin.
    w.tanks.forEach(function(tk) {
      var a = P([tk.center[0] - tk.half[0], tk.center[1] + tk.half[1], 0]), c = P([tk.center[0] + tk.half[0], tk.center[1] - tk.half[1], 0]);
      ctx.fillStyle = "rgba(40,140,255,0.30)"; ctx.fillRect(a.x, a.y, c.x - a.x, c.y - a.y);
      ctx.strokeStyle = "rgba(200,230,255,0.9)"; ctx.lineWidth = 2.5 * d;
      ctx.beginPath(); ctx.moveTo(a.x, a.y - 10 * d); ctx.lineTo(a.x, c.y); ctx.lineTo(c.x, c.y); ctx.lineTo(c.x, a.y - 10 * d); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 1.5 * d;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, a.y); ctx.stroke();
      label(ctx, d, "water n = 1.33", a.x + 6 * d, c.y - 8 * d, "left", 12);
    });
    var det = w.detector;
    if (det && det.coin) {
      var cp = P(det.pos), rr = det.radius / this.sideScale() * d;
      ctx.fillStyle = res && res.reached ? "#fde047" : "#eab308"; ctx.strokeStyle = "#a16207"; ctx.lineWidth = 2 * d;
      ctx.beginPath(); ctx.ellipse(cp.x, cp.y - 3 * d, rr, 5 * d, 0, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      label(ctx, d, "🪙", cp.x, cp.y - 12 * d, "center", 14);
    }
    // The fiber.
    w.fibers.forEach(function(f) { self.drawFiber(ctx, d, P, f); });
    if (this.drag && this.drag.kind === "fiber") {
      ctx.strokeStyle = "rgba(220,230,255,0.6)"; ctx.lineWidth = 2 * AR.FIBER.radius / this.sideScale() * d; ctx.lineCap = "round";
      ctx.beginPath(); this.drag.pts.forEach(function(q, i) { var pp = P(q); if (i) ctx.lineTo(pp.x, pp.y); else ctx.moveTo(pp.x, pp.y); }); ctx.stroke();
    }
    // The beam.
    if (res) {
      res.glints.forEach(function(g) {
        if (g.power < 0.005) return;
        self.beam(ctx, d, P(g.a), P(V.add(g.a, V.scale(g.dir, 0.4))), Math.min(0.5, 0.15 + g.power * 3));
      });
      var fev = res.events.filter(function(e) { return e.type === "fiber"; })[0], afterFiber = false;
      res.segments.forEach(function(s) {
        if (s.medium === "fiber") { afterFiber = true; return; }
        var b = s.b;
        // Light leaking out of the fiber: a short burst, not a beam across the room.
        if (afterFiber && fev && !fev.guided) b = V.add(s.a, V.scale(V.norm(V.sub(s.b, s.a)), Math.min(0.35, V.dist(s.a, s.b))));
        self.beam(ctx, d, P(s.a), P(b), afterFiber && fev && !fev.guided ? 0.35 : Math.max(0.3, s.power));
      });
      // Where it would go without the water: dashed.
      res.events.forEach(function(e) {
        if (e.type !== "refract" || e.n1 !== 1) return;
        var seg = res.segments.filter(function(s) { return V.dist(s.b, e.point) < 1e-6; })[0];
        if (!seg) return;
        var dir = V.norm(V.sub(seg.b, seg.a)), tk = w.tanks[0], t = (e.point[1] - (tk.center[1] - tk.half[1])) / Math.max(1e-6, -dir[1]);
        var a = P(e.point), b = P(V.add(e.point, V.scale(dir, Math.min(1, t))));
        ctx.strokeStyle = "rgba(255,120,120,0.55)"; ctx.lineWidth = 1.5 * d; ctx.setLineDash([5 * d, 5 * d]);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
        label(ctx, d, "without water", b.x + 6 * d, b.y, "left", 11);
      });
      if (!(fev && !fev.guided)) {
        var endP = P(res.end.point);
        ctx.fillStyle = "rgba(255,80,80,0.95)";
        ctx.beginPath(); ctx.arc(endP.x, endP.y, 4 * d, 0, 2 * Math.PI); ctx.fill();
      }
      // Angle labels from the normals.
      res.events.forEach(function(e) {
        if (e.type === "fiber") return;
        var q = P(e.point), nn = { x: e.normal[0], y: -e.normal[1] };
        ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = 1.2 * d; ctx.setLineDash([5 * d, 4 * d]);
        ctx.beginPath(); ctx.moveTo(q.x - nn.x * 40 * d, q.y - nn.y * 40 * d); ctx.lineTo(q.x + nn.x * 40 * d, q.y + nn.y * 40 * d); ctx.stroke(); ctx.setLineDash([]);
        var txt = e.type === "mirror" ? Math.round(e.inDeg) + "° · " + Math.round(e.outDeg) + "°" : e.trapped ? "trapped" : Math.round(e.inDeg) + "° → " + Math.round(e.outDeg) + "°";
        // Mirrors: on the side away from the turning handle.
        var mo = e.type === "mirror" ? w.mirrors.filter(function(x) { return x.id === e.id; })[0] : null;
        var ln = mo ? { x: -mo.normal[0], y: mo.normal[1] } : nn, k = mo ? 40 : 52;
        label(ctx, d, txt, q.x + ln.x * k * d, q.y + ln.y * k * d + 4 * d, "center", 13);
      });
    }
    // Mirrors.
    w.mirrors.forEach(function(m) {
      var along = rotZ(m.normal, 90), a = P(V.sub(m.pos, V.scale(along, m.radius))), b = P(V.add(m.pos, V.scale(along, m.radius)));
      var on = self.sel && self.sel.id === m.id;
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(40,48,64,0.9)"; ctx.lineWidth = 9 * d;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = on ? "#e0f2fe" : "#cbd5e1"; ctx.lineWidth = 5 * d;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      var c = P(m.pos), k = P(V.add(m.pos, V.scale(m.normal, 0.2)));
      ctx.strokeStyle = on ? "rgba(245,165,36,0.95)" : "rgba(255,255,255,0.5)"; ctx.lineWidth = 2 * d;
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(k.x, k.y); ctx.stroke();
      ctx.fillStyle = on ? "rgba(245,165,36,0.95)" : "rgba(255,255,255,0.75)";
      ctx.beginPath(); ctx.arc(k.x, k.y, 9 * d, 0, 2 * Math.PI); ctx.fill();
    });
    // Before the laser is placed: a faint laser under the mouse, and where its beam would go.
    if (this.step() === "laser" && this.hover && !this.drag) {
      var gz = this.sideLaser(this.hover), gr = AR.traceMaze({ laser: { pos: gz.pos, dir: gz.dir }, blockers: w.blockers, tanks: w.tanks });
      ctx.save(); ctx.globalAlpha = 0.45;
      gr.segments.forEach(function(sg) { self.beam(ctx, d, P(sg.a), P(sg.b), 0.6); });
      var G = P(gz.pos);
      ctx.translate(G.x, G.y); ctx.rotate(gz.dir[0] > 0 ? 0 : Math.PI);
      ctx.fillStyle = "#2b2f3a"; ctx.strokeStyle = "#9aa3b5"; ctx.lineWidth = 1.5 * d;
      ctx.beginPath(); ctx.rect(-54 * d, -8 * d, 54 * d, 16 * d); ctx.fill(); ctx.stroke();
      ctx.restore();
      label(ctx, d, "click to put the laser here", G.x, G.y - 16 * d, "center", 12);
    }
    if (this.stage().id === "fiber") this.drawInside(ctx, d, res);
    // The laser and the detector.
    if (w.laser) {
      var L = P(w.laser.pos), ang = Math.atan2(-w.laser.dir[1], w.laser.dir[0]);
      ctx.save(); ctx.translate(L.x, L.y); ctx.rotate(ang);
      ctx.fillStyle = "#2b2f3a"; ctx.strokeStyle = "#9aa3b5"; ctx.lineWidth = 1.5 * d;
      ctx.beginPath(); ctx.rect(-54 * d, -8 * d, 54 * d, 16 * d); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ff4d4d"; ctx.fillRect(-14 * d, -3 * d, 6 * d, 6 * d);
      ctx.restore();
    }
    if (det && !det.coin) {
      var D = P(det.pos), lit = res && res.reached, nx = det.normal[0], ny = -det.normal[1];
      ctx.save(); ctx.translate(D.x, D.y); ctx.rotate(Math.atan2(ny, nx));
      // The cone it can see light from.
      ctx.fillStyle = lit ? "rgba(74,222,128,0.18)" : "rgba(255,255,255,0.08)";
      var cl = 70 * d, cw = Math.tan(CONE * Math.PI / 180) * cl;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cl, -cw); ctx.lineTo(cl, cw); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#1f2937"; ctx.fillRect(-14 * d, -16 * d, 14 * d, 32 * d);
      ctx.fillStyle = lit ? "#4ade80" : "#64748b"; ctx.fillRect(-3 * d, -13 * d, 5 * d, 26 * d);
      ctx.restore();
      label(ctx, d, lit ? "🎯 lit!" : "🎯", D.x, D.y - 24 * d, "center", 14);
    }
  },
  drawFiber: function(ctx, d, P, f) {
    var curve = AR.fiberCurve(f.points), res = this.res, fe = res && res.events.filter(function(e) { return e.type === "fiber"; })[0];
    var lit = fe ? fe.lit : -1, wpx = 2 * AR.FIBER.radius / this.sideScale() * d;
    var path = function(from, to) {
      ctx.beginPath();
      for (var i = from; i <= to && i < curve.length; i++) { var p = P(curve[i]); if (i === from) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); }
    };
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(220,230,255,0.45)"; ctx.lineWidth = wpx + 4 * d; path(0, curve.length - 1); ctx.stroke();
    if (lit > 0) {
      ctx.save(); ctx.shadowColor = "rgba(255,40,40,0.9)"; ctx.shadowBlur = 16 * d;
      ctx.strokeStyle = "rgba(255,90,90,0.9)"; ctx.lineWidth = wpx; path(0, lit); ctx.stroke(); ctx.restore();
      if (fe && !fe.guided) {
        var q = P(curve[lit]);
        label(ctx, d, fe.reason === "bend" ? "💥 leaks at the bend" : "💥 leaks: went in too steeply", q.x + 10 * d, q.y - 10 * d, "left", 13);
      }
    }
  },
  /* A magnified look inside the fiber: the core between two walls, and the
   * light zig-zagging along it at the angle it meets the wall at the
   * tightest bend (straight in and no bends: it hardly touches the wall). */
  drawInside: function(ctx, d, res) {
    var fe = res && res.events.filter(function(e) { return e.type === "fiber"; })[0];
    var x0 = 14 * d, y0 = 64 * d, bw = 300 * d, bh = 128 * d;
    ctx.save();
    ctx.fillStyle = "rgba(8,12,22,0.82)"; ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 1 * d;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, bw, bh, 12 * d) : ctx.rect(x0, y0, bw, bh); ctx.fill(); ctx.stroke();
    label(ctx, d, "🔍 Inside the fiber", x0 + 10 * d, y0 + 18 * d, "left", 12);
    var cy = y0 + 58 * d, h = 18 * d, L = x0 + 10 * d, Rr = x0 + bw - 10 * d;
    ctx.fillStyle = "rgba(160,170,190,0.35)";                        // cladding
    ctx.fillRect(L, cy - h - 8 * d, Rr - L, 8 * d); ctx.fillRect(L, cy + h, Rr - L, 8 * d);
    ctx.fillStyle = "rgba(120,170,255,0.16)"; ctx.fillRect(L, cy - h, Rr - L, 2 * h);   // core
    var text;
    if (!fe) {
      text = "Draw the fiber from the beam to the detector.";
    } else {
      var wall = fe.reason === "angle" ? fe.wallDeg : fe.bendWallDeg, crit = fe.criticalDeg;
      var phi = (90 - wall) * Math.PI / 180, out = wall < crit;
      // The ray: from the middle, bouncing off the walls (or getting out through one).
      ctx.save(); ctx.shadowColor = "rgba(255,40,40,0.9)"; ctx.shadowBlur = 8 * d;
      ctx.strokeStyle = "rgba(255,90,90,0.95)"; ctx.lineWidth = 2.5 * d;
      ctx.beginPath(); ctx.moveTo(L, cy);
      var x = L, y = cy, dir = -1, first = null;
      for (var k = 0; k < 12 && x < Rr; k++) {
        var wy = cy + dir * h, dx = Math.abs(wy - y) / Math.max(0.02, Math.tan(phi));
        if (x + dx > Rr) { ctx.lineTo(Rr, y + (wy - y) * (Rr - x) / dx); x = Rr; break; }
        x += dx; y = wy; ctx.lineTo(x, y);
        if (!first) first = { x: x, y: y, dir: dir };
        if (out) { ctx.lineTo(x + 14 * d / Math.tan(phi), y + dir * 14 * d); break; }
        dir = -dir;
      }
      ctx.stroke(); ctx.restore();
      if (first) {                                                       // the normal and the angle at the first bounce
        ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 1 * d; ctx.setLineDash([3 * d, 3 * d]);
        ctx.beginPath(); ctx.moveTo(first.x, first.y); ctx.lineTo(first.x, first.y - first.dir * 26 * d); ctx.stroke(); ctx.setLineDash([]);
        label(ctx, d, Math.round(wall) + "°", first.x + 6 * d, first.y - first.dir * 14 * d + 4 * d, "left", 12);
      }
      text = out
        ? (fe.reason === "angle" ? "Hits the wall at " + Math.round(wall) + "°: less than " + Math.round(crit) + "°, so it gets out." :
          "At the sharp bend: " + Math.round(wall) + "°, less than " + Math.round(crit) + "°: it gets out.")
        : "Hits the wall at " + Math.round(wall) + "°, more than " + Math.round(crit) + "°: it can't get out. Trapped ✓";
    }
    label(ctx, d, text, x0 + 10 * d, y0 + bh - 14 * d, "left", 11);
    ctx.restore();
  },
  /* A glowing red beam. */
  beam: function(ctx, d, a, b, alpha) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.shadowColor = "rgba(255,40,40," + (0.9 * alpha).toFixed(3) + ")";
    ctx.shadowBlur = 14 * d;
    ctx.strokeStyle = "rgba(255,70,70," + alpha.toFixed(3) + ")";
    ctx.lineWidth = 3.5 * d;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255,230,230," + (0.8 * alpha).toFixed(3) + ")";
    ctx.lineWidth = 1.2 * d;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.restore();
  },

  /* ---------- setup ---------- */
  init: function() {
    var self = this;
    self.loadSettings();
    self.panels = makePanels($("screen-maze"), "maze", function() { self.renderResults(); });
    $("z-room").addEventListener("click", function() { self.startRoom(); });
    $("z-side").addEventListener("click", function() { self.startSide(); });
    $("z-stage").addEventListener("click", function(e) {
      var b = e.target.closest("button");
      if (b) { self.setStage(Number(b.getAttribute("data-v"))); self.toast(self.stage().icon + " " + self.stage().name, "info"); }
    });
    $("z-undo").addEventListener("click", function() { self.undo(); });
    $("z-redo").addEventListener("click", function() { self.resetStage(); });
    $("z-next").addEventListener("click", function() { self.setStage(self.stageIx + 1); });
    $("z-freeze").addEventListener("click", function() { self.freeze(); });
    $("z-clear").addEventListener("click", function() { self.records = []; self.solved = {}; self.renderResults(); self.renderStages(); });
    var cv = $("z-canvas");
    cv.addEventListener("pointerdown", function(e) { self.sideDown(e); });
    cv.addEventListener("pointermove", function(e) { self.sideMove(e); });
    cv.addEventListener("pointerup", function(e) { self.sideUp(e); });
    cv.addEventListener("pointercancel", function() { self.drag = null; });
    cv.addEventListener("pointerleave", function() { if (!self.drag) self.hover = null; });
    var back = $("z-backcam"), snd = $("z-sound");
    back.checked = self.settings.back; snd.checked = self.settings.sound;
    back.addEventListener("change", function() {
      self.settings.back = back.checked; self.saveSettings();
      if (self.mode === "side") { stopCamera(); self.stop(); self.mode = null; self.startSide(); }
    });
    snd.addEventListener("change", function() { self.settings.sound = snd.checked; Sounds.enabled = snd.checked; self.saveSettings(); });
    self.setStage(0);
    self.renderResults();
    self.checkAR();
  },
  /* Can this device do room-scale AR? */
  checkAR: function() {
    var btn = $("z-room"), note = $("z-ar-note");
    var no = function(why) {
      btn.hidden = true;
      note.textContent = why + " The side view works here: point the camera at the room from the side.";
    };
    if (!navigator.xr || !window.isSecureContext) { no("Room AR needs Chrome on an Android phone or tablet (over https)."); return; }
    navigator.xr.isSessionSupported("immersive-ar").then(function(ok) {
      if (ok) { btn.hidden = false; note.textContent = "Room AR: walk around and stick things on your real walls and tables."; }
      else no("This device can't do room AR (it needs Chrome on an Android phone or tablet with ARCore).");
    }, function() { no("Room AR isn't available here."); });
  },
  enter: function() {
    var self = this;
    requestAnimationFrame(function() { self.drawIdle(); self.renderResults(); });
  }
};

/* Distance from p to a polyline. */
function closestToPath(p, pts) {
  var best = Infinity;
  for (var i = 1; i < pts.length; i++) best = Math.min(best, closestOnSeg(p, pts[i - 1], pts[i]).d);
  return best;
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
