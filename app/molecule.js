/* Experiment 19: Build a molecule. Pinch an atom out of the tray (thumb and
 * finger, on the camera; or a finger or the mouse), bring it to another atom
 * and let go: if both have room, they bond. Each kind of atom makes its own
 * number of bonds (H 1, O 2, N 3, C 4, Cl 1); a finished molecule gets its
 * name and its real 3D shape, from electron pairs pushing apart (VSEPR).
 * Pinch a bond to make it double or triple; pull an end atom away to break
 * it off; pinch empty space near a molecule and move to turn it.
 * Run as an investigation: a question, a prediction, the molecules to build,
 * a graph of what you found against what chemists measured, a conclusion.
 * Chemistry: core/molecule.js. */
import * as AR from "../core/index.js";
import * as M from "../core/molecule.js";
import { Sounds } from "../lab/sounds.js";
import { BONES, label } from "../lab/catchview.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { makeHandInput } from "./handinput.js";
import { makeInvestigation } from "./investigate.js";
import { LINK_MOLECULE } from "../core/experiment.js";

var E = M.ELEMENTS, V = M.vec;
var TRAY_X = 0.075, TRAY_Y0 = 0.25, TRAY_DY = 0.115;
var BIN = { x: 0.93, y: 0.84 };
var SPIN = 0.45;                         // rad/s, finished molecules turning slowly
var COLORS = { model: "#a78bfa", real: "#fbbf24" };

var lib = function(name) { return M.byName(name); };
export var INVESTIGATIONS = [
  { id: "lone", icon: "💧", q: "Do lone pairs squeeze the bonds?",
    intro: "In methane, ammonia and water the middle atom has 4 pairs of electrons around it. In methane all 4 are bonds. Ammonia's nitrogen has 1 lone pair (two electrons not in a bond); water's oxygen has 2.",
    needs: [{ key: "CH4", label: "CH₄ methane" }, { key: "H3N", label: "NH₃ ammonia" }, { key: "H2O", label: "H₂O water" }],
    predict: [{ id: "same", text: "The angle will be the same in all three" }, { id: "smaller", text: "More lone pairs → a smaller angle" }, { id: "bigger", text: "More lone pairs → a bigger angle" }],
    answer: "smaller",
    change: "the lone pairs on the middle atom: 0 (carbon, in methane), 1 (nitrogen, in ammonia), 2 (oxygen, in water)",
    measure: "the angle between two hydrogens at the middle atom (H–X–H), on your model, then compared with the angle chemists measured in the real molecule",
    same: "4 electron pairs around the middle atom every time, the same outer atom (hydrogen), and middle atoms from the same row of the periodic table",
    x: function(r) { return r.lp; }, xs: [0, 1, 2], xName: "lone pairs on the middle atom", xTick: function(v) { return String(v); },
    science: "Electron pairs repel each other, so they spread out as far as they can: 4 pairs point to the corners of a tetrahedron, 109.5° apart. A lone pair is held by only one atom, so it's fatter and pushes harder: it squeezes the bonds together. One lone pair: about 107°; two: 104.5°. That's why water is bent, which makes its molecules lopsided and sticky: why water climbs up paper, makes drops, and dissolves so much." },
  { id: "double", icon: "🔗", q: "Do double and triple bonds change the shape?",
    intro: "Join two carbons, then pinch the bond between them to make it double or triple, and fill every carbon up with hydrogens.",
    needs: [{ key: "C2H6", label: "C₂H₆ ethane (single)" }, { key: "C2H4", label: "C₂H₄ ethene (double)" }, { key: "C2H2", label: "C₂H₂ ethyne (triple)" }],
    predict: [{ id: "same", text: "No change: the same angles" }, { id: "wider", text: "More bonds between the carbons → wider angles" }, { id: "narrower", text: "More bonds between the carbons → narrower angles" }],
    answer: "wider",
    change: "the bond between the two carbons: single, double, then triple",
    measure: "the angle H–C–C at a carbon, on your model and in the real molecule",
    same: "two carbons, with hydrogens filling every other bond",
    x: function(r) { return r.cc; }, xs: [1, 2, 3], xName: "bonds between the carbons", xTick: function(v) { return ["", "single", "double", "triple"][v]; },
    science: "The electrons of a double or triple bond all sit between the same two atoms, so they count as one direction. Ethane's carbons have 4 directions each: tetrahedral, 109.5°. Ethene's have 3: a flat triangle, 120° (that's why ethene is flat and can't twist). Ethyne's have 2: a straight line, 180°. Fewer directions, more room each: wider angles." },
  { id: "valence", icon: "🔢", q: "How many bonds does each kind of atom make?",
    intro: "Finish molecules with each kind of atom in the tray: hydrogen, carbon, nitrogen, oxygen and chlorine. Try giving an atom one more bond than it wants.",
    needs: [{ key: "H", label: "H", el: true }, { key: "C", label: "C", el: true }, { key: "N", label: "N", el: true }, { key: "O", label: "O", el: true }, { key: "Cl", label: "Cl", el: true }],
    predict: [{ id: "same", text: "Every kind of atom makes the same number" }, { id: "pattern", text: "It depends on the atom, with a pattern" }, { id: "random", text: "It depends on the atom, with no pattern" }],
    answer: "pattern",
    change: "the kind of atom",
    measure: "how many bonds each atom has when it won't take any more, against how many electrons it has in its outer shell (its column in the periodic table)",
    same: "only single, double and triple bonds between pairs of atoms; finished molecules only",
    xs: [1, 4, 5, 6, 7], xName: "electrons in the outer shell", xTick: function(v) { return v + " (" + { 1: "H", 4: "C", 5: "N", 6: "O", 7: "Cl" }[v] + ")"; },
    science: "An atom bonds until its outer shell is full: 8 electrons (just 2 for hydrogen). Each bond shares one more electron with it. Oxygen has 6 outer electrons, so it needs 2: 2 bonds. Nitrogen has 5: 3 bonds. Carbon has 4: 4 bonds. Chlorine has 7: 1 bond. So bonds = 8 − outer electrons: the column of the periodic table tells you how an atom bonds. Gilbert Lewis drew it as dots in 1916." }
];
var LIB_BY_F = {}; M.LIBRARY.forEach(function(e) { if (!LIB_BY_F[e.f]) LIB_BY_F[e.f] = e; });
function invById(id) { return INVESTIGATIONS.filter(function(d) { return d.id === id; })[0]; }

/* 3×3 rotations. */
function rx(a) { var c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; }
function ry(a) { var c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; }
function mm(A, B) { var C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) C[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]; return C; }
function mv(A, v) { return [A[0][0] * v[0] + A[0][1] * v[1] + A[0][2] * v[2], A[1][0] * v[0] + A[1][1] * v[1] + A[1][2] * v[2], A[2][0] * v[0] + A[2][1] * v[1] + A[2][2] * v[2]]; }

export var Mol = {
  frags: [], nextId: 1, held: null, hand: null, live: false, raf: 0, mode: null,
  built: [], inv: null, reports: [],
  settings: null,

  loadSettings: function() {
    var s = store.get("molecule", {});
    this.settings = { mirror: s.mirror !== false, back: s.back === true, sound: s.sound !== false, lone: s.lone !== false, spin: s.spin !== false, by: s.by === "touch" ? "touch" : "camera" };
  },
  saveSettings: function() { store.set("molecule", this.settings); },
  setText: function(id, t) { var el = $(id); if (el) el.textContent = t; },
  status: function(msg, cls) { var el = $("mol-status"); el.textContent = msg; el.className = "status" + (cls ? " " + cls : ""); },
  toast: function(msg, kind) {
    var el = $("mol-toast");
    el.textContent = msg; el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 3200);
  },

  /* ---- the bench: molecules lying about, each with a place and a turn ---- */
  dims: function() { var c = $("mol-canvas"); return { W: c.clientWidth || 800, H: c.clientHeight || 600 }; },
  scale: function() { var d = this.dims(); return Math.max(44, Math.min(d.W, d.H) * 0.085); },   // px per Å
  add: function(mol, x, y, rot) {
    var f = { id: this.nextId++, mol: mol, x: x, y: y, rot: rot || mm(rx(-0.35), ry(0.5)), L: M.layout(mol), done: null, touchedAt: 0 };
    this.frags.push(f);
    return f;
  },
  setMol: function(f, mol) { f.mol = mol; f.L = M.layout(mol); this.checkDone(f); },
  snapshot: function() {
    this.undo = (this.undo || []).concat([this.frags.map(function(f) { return { mol: { atoms: f.mol.atoms.slice(), bonds: f.mol.bonds.map(function(b) { return { a: b.a, b: b.b, order: b.order }; }) }, x: f.x, y: f.y, rot: f.rot }; })]).slice(-30);
    $("mol-undo").disabled = false;
  },
  undoLast: function() {
    var last = this.undo && this.undo.pop(), self = this;
    if (!last) return;
    this.held = null;
    this.frags = [];
    last.forEach(function(s) { var f = self.add(s.mol, s.x, s.y, s.rot); if (M.complete(f.mol)) { var e = M.identify(f.mol); f.done = { e: e, a: M.keyAngle(f.mol, f.L.pos), key: M.formula(f.mol) }; } });
    $("mol-undo").disabled = !this.undo.length;
    Sounds.release();
    this.toast("↶ Undone", "info");
    if (!this.live) this.draw();
  },
  remove: function(f) { this.frags = this.frags.filter(function(g) { return g !== f; }); },
  clear: function() { if (this.frags.length) this.snapshot(); this.frags = []; this.held = null; this.status(this.hint(), ""); },
  /* Where atom i of f is on the screen (px), and how deep. */
  proj: function(f, p) { var d = this.dims(), S = this.scale(), q = mv(f.rot, p); return { x: f.x * d.W + q[0] * S, y: f.y * d.H + q[1] * S, z: q[2] }; },
  atomAt: function(f, i) {
    if (this.held && this.held.kind === "leaf" && this.held.f === f && this.held.atom === i && this.held.at) return { x: this.held.at.x, y: this.held.at.y, z: 1 };
    return this.proj(f, f.L.pos[i]);
  },
  atomR: function(el) { return E[el].size * this.scale() * 0.42; },
  trayAt: function(k) { var d = this.dims(); return { x: TRAY_X * d.W, y: (TRAY_Y0 + k * TRAY_DY) * d.H }; },
  binAt: function() { var d = this.dims(); return { x: BIN.x * d.W, y: BIN.y * d.H }; },

  /* What's under a point (px): a tray atom, an atom, a bond, or near a molecule. */
  hit: function(x, y) {
    var self = this, best = null;
    for (var k = 0; k < M.TRAY.length; k++) { var t = this.trayAt(k); if (Math.hypot(t.x - x, t.y - y) < 32) return { kind: "tray", el: M.TRAY[k] }; }
    this.frags.forEach(function(f) {
      f.mol.atoms.forEach(function(el, i) {
        var p = self.atomAt(f, i), dd = Math.hypot(p.x - x, p.y - y);
        if (dd < Math.max(18, self.atomR(el)) + 6 && (!best || dd < best.d - 3 || (Math.abs(dd - best.d) <= 3 && p.z > best.z))) best = { kind: "atom", f: f, atom: i, d: dd, z: p.z };
      });
    });
    if (best) return best;
    this.frags.forEach(function(f) {
      f.mol.bonds.forEach(function(b, k) {
        var a = self.atomAt(f, b.a), c = self.atomAt(f, b.b), mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2, dd = Math.hypot(mx - x, my - y);
        if (dd < 16 && (!best || dd < best.d)) best = { kind: "bond", f: f, bond: k, d: dd };
      });
    });
    if (best) return best;
    var S = this.scale(), near = null;
    this.frags.forEach(function(f) { var d = self.dims(), dd = Math.hypot(f.x * d.W - x, f.y * d.H - y); if (dd < S * 3.2 && (!near || dd < near.d)) near = { kind: "turn", f: f, d: dd }; });
    return near;
  },

  /* ---- the hand: pinch to pick up, move, let go ---- */
  grabAt: function(x, y, now) {
    var h = this.hit(x, y), d = this.dims();
    now = now || performance.now();
    if (!h) { this.held = null; return null; }
    Sounds.grab();
    if (h.kind === "tray") {
      var f = this.add(M.single(h.el), x / d.W, y / d.H);
      this.held = { kind: "frag", f: f, atom: 0, dx: 0, dy: 0 };
      this.status("🤏 Holding " + E[h.el].name + " (makes " + E[h.el].bonds + " bond" + (E[h.el].bonds > 1 ? "s" : "") + "). Bring it to another atom and let go.", "");
    } else if (h.kind === "bond") {
      var b = h.f.mol.bonds[h.bond], next = M.cycleBond(h.f.mol, h.bond);
      if (next) { this.snapshot(); this.setMol(h.f, next); var o = next.bonds[h.bond].order; this.toast(["", "Single bond", "Double bond", "Triple bond"][o] + ": " + h.f.mol.atoms[b.a] + ["", "–", "=", "≡"][o] + h.f.mol.atoms[b.b], "info"); }
      else this.toast("No room for a double bond: " + this.fullWhy(h.f.mol, M.free(h.f.mol, b.a) ? b.b : b.a), "warn");
      this.held = { kind: "tap" };
    } else if (h.kind === "atom") {
      var leaf = h.f.mol.atoms.length > 1 && M.neighbors(h.f.mol, h.atom).length === 1, p = this.atomAt(h.f, h.atom);
      if (leaf) this.held = { kind: "leaf", f: h.f, atom: h.atom, from: { x: p.x, y: p.y }, at: { x: x, y: y } };
      else this.held = { kind: "frag", f: h.f, atom: h.atom, dx: h.f.x * d.W - x, dy: h.f.y * d.H - y };
      // Bring it to the top.
      this.frags = this.frags.filter(function(g) { return g !== h.f; }).concat([h.f]);
    } else this.held = { kind: "turn", f: h.f, last: { x: x, y: y } };
    if (this.held.f) this.held.f.touchedAt = now;
    return this.held;
  },
  moveHand: function(x, y, now) {
    var h = this.held, d = this.dims();
    if (!h) return;
    now = now || performance.now();
    if (h.kind === "frag") { h.f.x = Math.max(0.03, Math.min(0.97, (x + h.dx) / d.W)); h.f.y = Math.max(0.05, Math.min(0.97, (y + h.dy) / d.H)); h.f.touchedAt = now; }
    else if (h.kind === "leaf") {
      h.at = { x: x, y: y };
      // Pulled far enough: the bond breaks, and the atom comes away in the hand.
      if (Math.hypot(x - h.from.x, y - h.from.y) > this.scale() * 2.1) {
        var r = M.detach(h.f.mol, h.atom), el = h.f.mol.atoms[h.atom];
        if (r) { this.snapshot();
          h.f.done = null; this.setMol(h.f, r.rest);
          var nf = this.add(r.atom, x / d.W, y / d.H, h.f.rot);
          this.held = { kind: "frag", f: nf, atom: 0, dx: 0, dy: 0 };
          Sounds.release();
          this.toast("✂ Pulled the " + E[el].name + " off: the bond broke", "info");
        }
      }
    } else if (h.kind === "turn") {
      var dx = x - h.last.x, dy = y - h.last.y;
      h.f.rot = mm(mm(ry(dx * 0.012), rx(-dy * 0.012)), h.f.rot);
      h.last = { x: x, y: y }; h.f.touchedAt = now;
    }
  },
  release: function() {
    var h = this.held;
    this.held = null;
    if (!h) return null;
    if (h.kind === "leaf") { h.f.touchedAt = performance.now(); return null; }    // not pulled far: it snaps back
    if (h.kind !== "frag") return null;
    var f = h.f, me = this.atomAt(f, h.atom), bin = this.binAt();
    if (Math.hypot(me.x - bin.x, me.y - bin.y) < 44) { this.snapshot(); this.remove(f); Sounds.release(); this.toast("🗑 Put away", "info"); return { binned: true }; }
    var t = this.target(f, h.atom);
    if (!t) { Sounds.release(); this.status(this.hint(), ""); return null; }
    var a = M.free(f.mol, h.atom), b = M.free(t.f.mol, t.atom);
    if (a < 1 || b < 1) {
      Sounds.bounce && Sounds.bounce(0.4);
      // Bounce it off, so it doesn't sit on top of the full atom.
      var tp = this.atomAt(t.f, t.atom), d2 = this.dims(), ux = me.x - tp.x, uy = me.y - tp.y, ul = Math.hypot(ux, uy);
      if (ul < 1) { ux = 1; uy = -0.4; ul = Math.hypot(ux, uy); }
      f.x = Math.max(0.15, Math.min(0.85, f.x + ux / ul * this.scale() * 1.8 / d2.W)); f.y = Math.max(0.12, Math.min(0.8, f.y + uy / ul * this.scale() * 1.8 / d2.H));
      this.toast("No bond: " + this.fullWhy(a < 1 ? f.mol : t.f.mol, a < 1 ? h.atom : t.atom), "warn");
      this.status("Each kind of atom makes only so many bonds. Look for an atom with an empty slot (the dashed stubs).", "warn");
      return { full: true };
    }
    var j = M.join(t.f.mol, t.atom, f.mol, h.atom);
    this.snapshot();
    this.remove(f);
    t.f.done = null;
    this.setMol(t.f, j.mol);
    t.f.touchedAt = performance.now();
    Sounds.grab();
    if (!t.f.done) this.status(this.progress(t.f.mol), "");
    return { joined: t.f };
  },
  /* The atom to bond to: the nearest atom of another molecule, close to the held one. */
  target: function(f, i) {
    var self = this, me = this.atomAt(f, i), S = this.scale(), free = null, full = null, mine = M.free(f.mol, i) > 0;
    this.frags.forEach(function(g) {
      if (g === f) return;
      g.mol.atoms.forEach(function(el, k) {
        var p = self.atomAt(g, k), dd = Math.hypot(p.x - me.x, p.y - me.y), slot = null;
        // The nearest empty slot counts as being at the atom: drop it on the stub and it bonds.
        (M.free(g.mol, k) > 0 ? g.L.slots[k] : []).forEach(function(v) {
          var q = mv(g.rot, v), sx = p.x + q[0] * S * 0.9, sy = p.y + q[1] * S * 0.9, ds = Math.hypot(sx - me.x, sy - me.y);
          if (ds < dd) { dd = ds; slot = { x: sx, y: sy }; }
        });
        var c = { f: g, atom: k, d: dd, slot: slot };
        if (M.free(g.mol, k) > 0 && mine) { if (dd < S * 1.8 && (!free || dd < free.d)) free = c; }
        else if (dd < S * 1.1 && (!full || dd < full.d)) full = c;
      });
    });
    return free || full;
  },
  freeOf: function(m, i) { return M.free(m, i); },
  fullWhy: function(m, i) { var el = m.atoms[i]; return E[el].name + " is full: it makes only " + E[el].bonds + " bond" + (E[el].bonds > 1 ? "s" : "") + "."; },
  progress: function(m) {
    var left = m.atoms.reduce(function(s, _, i) { return s + M.free(m, i); }, 0);
    return "Bonded! " + M.subscript(M.formula(m)) + " so far: " + left + " empty slot" + (left === 1 ? "" : "s") + " left (the dashed stubs). Pinch a bond to make it double.";
  },
  hint: function() {
    return this.mode === "camera" ? "🤏 Pinch an atom in the tray (left) with thumb and finger, bring it to another atom, and open your fingers to bond them." : "Press on an atom in the tray (left), drag it to another atom and let go to bond them.";
  },

  /* ---- a finished molecule: its name and shape, and what it tells the investigation ---- */
  checkDone: function(f) {
    if (!M.complete(f.mol)) { f.done = null; return; }
    if (f.done) return;
    var m = f.mol, e = M.identify(m), a = M.keyAngle(m, f.L.pos), key = M.formula(m);
    f.done = { e: e, a: a, key: key };
    var rec = { key: key, name: e ? e.name : null, show: e ? M.subscript(e.show) : M.subscript(key), icon: e ? e.icon : "⚗️", note: e ? e.note : "",
      shape: a ? a.shape.name : m.atoms.length === 2 ? "linear (two atoms)" : "", lp: a ? a.shape.lp : 0, model: a ? a.model : null, real: a ? a.real : null, angleName: M.angleName(m, a), cc: M.ccOrder(m),
      els: Object.keys(M.counts(m)) };
    if (!this.built.some(function(r) { return r.key === rec.key && r.name === rec.name; })) this.built.push(rec);
    Sounds.release();
    var msg = "✓ " + rec.icon + " " + rec.show + (rec.name ? ", " + rec.name : ": a finished molecule (not one I know the name of)") + (a ? ": " + a.shape.name + ", " + rec.angleName + " " + a.model.toFixed(1) + "°" : "");
    this.toast(msg, "ok");
    this.status(msg + (rec.note ? " " + rec.note : ""), "ok");
    if (this.madeFound(rec)) return;
    this.found(rec);
    this.renderResults();
  },
  /* ---------- a made experiment: build each molecule, the lab measures its angle ---------- */
  investigate: function(desc) {
    var self = this;
    if (self.made) self.made.close();
    self.made = makeInvestigation(desc, {
      prefix: "mol",
      applyTrial: function(v) { self.applyTrial(v); },
      matches: function() { return true; },
      toast: function(m, k) { self.toast(m, k); },
      status: function(m, c) { self.status(m, c); }
    });
    var note = $("mol-start-inv");
    note.textContent = "Your experiment: " + desc.question;
    note.hidden = false;
  },
  stopInvestigation: function() {
    if (this.made) this.made.close();
    this.made = null;
    $("mol-start-inv").hidden = true;
  },
  applyTrial: function(v) {
    var want = LINK_MOLECULE[v.link], e = M.byName(want.name);
    this.frags = []; this.held = null;
    if (!this.mode) this.begin();
    this.status("Build " + (e ? M.subscript(e.show) + " " : "") + want.name + ": two carbons joined by a " + v.link + " bond" + (v.link !== "single" ? " (pinch the bond between them to make it " + v.link + ")" : "") + ", then a hydrogen on every free bond.", "");
  },
  /* A finished molecule during a trial: the one it needs is measured; another isn't. */
  madeFound: function(rec) {
    var t = this.made && this.made.target();
    if (!t) return false;
    var want = LINK_MOLECULE[t.values.link];
    if (rec.key !== want.f) { this.status("✓ " + rec.show + " is finished, but this trial needs " + want.name + " (" + M.subscript(want.f) + "). Take it apart (pull atoms off) or ✕ clear, and build " + want.name + ".", "warn"); return true; }
    this.made.run({ hand: null, outputs: { angle: rec.model } });
    return true;
  },
  found: function(rec) {
    var inv = this.inv;
    if (!inv || inv.stage !== "build") return;
    inv.def.needs.forEach(function(n) {
      if (inv.got[n.key]) return;
      if (n.el ? rec.els.indexOf(n.key) >= 0 : rec.key === n.key) inv.got[n.key] = rec;
    });
    var used = inv.def.needs.some(function(n) { return inv.got[n.key] === rec; });
    if (!used && !inv.def.needs.some(function(n) { return !n.el && n.key === rec.key; })) this.status("✓ " + rec.show + (rec.name ? " (" + rec.name + ")" : "") + " is finished, but it isn't one this question needs. " + this.nextHint(), "");
    this.renderHud();
    if (inv.def.needs.every(function(n) { return inv.got[n.key]; })) this.complete();
  },

  /* ---- the investigation ---- */
  choose: function(id) {
    var def = invById(id);
    if (!def) { this.inv = null; this.begin(); return; }      // free building
    this.inv = { def: def, pred: null, why: "", stage: "predict", got: {} };
    this.showPlan("predict");
    this.renderResults();
  },
  showPlan: function(step) {
    var inv = this.inv, def = inv.def, self = this;
    $("mol-plan").hidden = false; $("mol-start").hidden = true;
    $("mol-predict").hidden = step !== "predict"; $("mol-method").hidden = step !== "method";
    this.setText("mol-plan-q", def.icon + " " + def.q);
    this.setText("mol-plan-intro", def.intro);
    if (step === "predict") {
      var box = $("mol-predict-opts"); box.textContent = "";
      def.predict.forEach(function(p) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "pill-btn" + (inv.pred === p.id ? " accent" : ""); b.textContent = p.text; b.setAttribute("data-v", p.id);
        b.addEventListener("click", function() { inv.why = $("mol-why-in").value; inv.pred = p.id; self.showPlan("predict"); });
        box.appendChild(b);
      });
      $("mol-why-in").value = inv.why || "";
      $("mol-predict-next").disabled = !inv.pred;
    } else {
      var lst = $("mol-method-list"); lst.textContent = "";
      [["What you change", def.change], ["What you measure", def.measure], ["What you keep the same", def.same], ["Build", def.needs.map(function(n) { return n.label; }).join(", ") + (def.id === "valence" ? ": finished molecules containing each" : "")]]
        .forEach(function(r) { var li = document.createElement("li"), b = document.createElement("b"); b.textContent = r[0] + ": "; li.appendChild(b); li.appendChild(document.createTextNode(r[1])); lst.appendChild(li); });
      $("mol-method-go").hidden = inv.stage !== "predict"; $("mol-method-back").hidden = inv.stage !== "predict";
    }
  },
  predicted: function() { if (!this.inv || !this.inv.pred) return; this.inv.why = $("mol-why-in").value.trim(); this.showPlan("method"); },
  go: function() {
    $("mol-plan").hidden = true;
    this.inv.stage = "build";
    // Molecules already on the bench count too.
    var self = this;
    this.built.forEach(function(r) { self.found(r); });
    if (this.inv.stage === "build") this.begin();
    this.renderHud(); this.renderResults();
  },
  complete: function() {
    var inv = this.inv;
    inv.stage = "done";
    inv.report = this.report(inv);
    this.reports = this.reports.filter(function(r) { return r.id !== inv.def.id; }).concat([{ id: inv.def.id, verdict: inv.report.verdict }]);
    this.renderHud();
    this.renderResults();
    Sounds.grab();
    this.toast("✓ Investigation done: see your results", "ok");
    var btn = document.querySelector("#screen-molecule .open-results");
    if (btn) btn.click();
  },
  /* The points for the graph: [{x, model, real, label}]. */
  points: function(inv) {
    var def = inv.def;
    if (def.id === "valence") return def.needs.filter(function(n) { return inv.got[n.key]; }).map(function(n) { return { x: E[n.key].outer, model: E[n.key].bonds, real: E[n.key].bonds, label: n.key }; });
    return def.needs.filter(function(n) { return inv.got[n.key]; }).map(function(n) { var r = inv.got[n.key]; return { x: def.x(r), model: r.model, real: r.real, label: r.show }; });
  },
  report: function(inv) {
    var def = inv.def, pts = this.points(inv), result;
    if (def.id === "valence") result = pts.map(function(p) { return p.label + " (" + p.x + " outer electron" + (p.x > 1 ? "s" : "") + "): " + p.model + " bond" + (p.model > 1 ? "s" : ""); }).join("; ") + ". For C, N, O and Cl, bonds = 8 − outer electrons; hydrogen fills up at 2, so 1 bond.";
    else result = pts.map(function(p) { return p.label + ": " + p.model.toFixed(1) + "° on your model, " + p.real + "° measured in the real molecule"; }).join("; ") + ".";
    var predText = def.predict.filter(function(p) { return p.id === inv.pred; })[0].text, supported = inv.pred === def.answer;
    var answerText = def.predict.filter(function(p) { return p.id === def.answer; })[0].text;
    var concl = "You predicted: " + predText.toLowerCase() + (inv.why ? " (because " + inv.why.replace(/\.$/, "") + ")" : "") + ". " +
      (supported ? "Your results support your prediction." : "Your results don't support it: " + answerText.charAt(0).toLowerCase() + answerText.slice(1) + ".");
    var fair = ["The model follows one rule, electron pairs spreading out as far as they can (VSEPR); it was checked against angles chemists measured in the real molecules (by microwave spectroscopy and electron diffraction), which agree to within a few degrees."];
    if (def.id === "lone") fair.push("Only the number of lone pairs changed: each middle atom had 4 electron pairs and hydrogens around it, and C, N and O are neighbours in the periodic table, about the same size.");
    if (def.id === "double") fair.push("Only the bond between the carbons changed; the real angles differ a little from the model's (121° not 120° in ethene) because a double bond is fatter than a single one.");
    if (def.id === "valence") fair.push("The app stops an atom taking more bonds than it can: try it, and see which atom says it's full. Real chemistry has exceptions (charged ions, big atoms like sulfur and phosphorus), but not for these five.");
    var verdict = def.id === "valence" ? "bonds = 8 − outer electrons" : def.id === "lone" ? "more lone pairs, smaller angle" : "more bonds, wider angles";
    var text = ["Question: " + def.q, "Prediction: " + predText + (inv.why ? " (" + inv.why + ")" : ""), "What changed: " + def.change + ".", "What was measured: " + def.measure + ".", "Kept the same: " + def.same + ".",
      "Results: " + result, "Conclusion: " + concl, "Why: " + def.science, "Fair test: " + fair.join(" ")].join("\n");
    return { result: result, conclusion: concl, supported: supported, verdict: verdict, fair: fair, text: text, pts: pts };
  },
  copyReport: function() {
    var inv = this.inv, self = this;
    if (!inv || !inv.report) return;
    var text = "Build a molecule: an investigation\n\n" + inv.report.text;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function() { self.toast("Report copied: paste it into your notes.", "ok"); }, function() {});
  },
  newQuestion: function() {
    this.inv = null;
    $("mol-plan").hidden = true; $("mol-start").hidden = false;
    this.renderHud(); this.renderResults();
  },

  /* ---- starting and stopping ---- */
  begin: function() {
    var self = this;
    $("mol-start").hidden = true;
    Sounds.unlock();
    if (this.mode) { this.renderHud(); this.status(this.hint(), "ok"); return; }
    if (this.settings.by === "camera" && !this.testing) {
      this.status("Starting the camera and the hand tracker… (about 18 MB the first time)", "");
      this.input.startCamera().then(function() { self.mode = "camera"; self.run(); self.status(self.hint(), "ok"); }, function(err) {
        if (err && err.aborted) return;
        self.toast(err.message, "warn");
        self.input.startTouch(); self.mode = "touch"; self.run(); self.status(self.hint(), "ok");
      });
    } else { this.input.startTouch(); this.mode = "touch"; this.run(); this.status(this.hint(), "ok"); }
    this.renderHud();
  },
  run: function() {
    var self = this;
    this.stop(); this.live = true; keepAwake(true);
    this.gate = new AR.GestureGate({ closeBelow: 0.35, openAbove: 0.6, frames: 2 });
    var loop = function(now) { if (!self.live) return; self.raf = requestAnimationFrame(loop); self.frame(now || performance.now()); };
    this.raf = requestAnimationFrame(loop);
  },
  stop: function() { this.live = false; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; keepAwake(false); },
  frame: function(now) {
    var r = this.testHand !== undefined ? { hand: this.testHand, fresh: true } : this.input.read(now), d = this.dims();
    this.hand = r.hand;
    if (r.fresh) {
      if (this.hand) {
        var x = this.hand.x * d.W, y = this.hand.y * d.H, ev = this.gate.push(this.hand.open);
        this.hover = !this.held && !this.gate.closed ? this.hit(x, y) : null;
        if (ev === "grab") { this.hover = null; this.grabAt(x, y, now); }
        else if (ev === "release") this.release();
        else if (this.gate.closed) this.moveHand(x, y, now);
      } else { this.hover = null; if (this.held) this.release(); }
    }
    // Finished molecules turn slowly, so you can see they're 3D.
    var dt = this._last ? Math.min(0.1, (now - this._last) / 1000) : 0, self = this;
    this._last = now;
    if (this.settings.spin) this.frags.forEach(function(f) { if (f.done && (!self.held || self.held.f !== f) && now - f.touchedAt > 2500) f.rot = mm(ry(SPIN * dt), f.rot); });
    this.draw();
  },
  leave: function() {
    this.stop();
    this.input.close();
    this.mode = null; this.held = null;
    $("mol-start").hidden = false; $("mol-plan").hidden = true;
    this.panels.closeSheets();
    this.renderHud();
    this.status("Choose a question to investigate, or just build.", "");
    this.draw();
  },
  enter: function() { var self = this; requestAnimationFrame(function() { self.draw(); self.renderResults(); }); },

  /* ---- drawing ---- */
  draw: function() {
    var cv = $("mol-canvas"), dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var g = cv.getContext("2d"), self = this, S = this.scale();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!this.mode || this.mode === "touch") { g.fillStyle = "rgba(15,23,42,0.9)"; g.fillRect(0, 0, W, H); }
    // The tray and the bin.
    g.fillStyle = "rgba(15,23,42,0.75)";
    var t0 = this.trayAt(0), t4 = this.trayAt(M.TRAY.length - 1);
    roundRect(g, t0.x - 34, t0.y - 44, 68, t4.y - t0.y + 88, 18); g.fill();
    label(g, 1, "atoms", t0.x, t0.y - 30, "center", 11);
    M.TRAY.forEach(function(el, k) { var p = self.trayAt(k); ball(g, p.x, p.y, 22, E[el]); g.fillStyle = "#cbd5e1"; g.font = "600 10px system-ui"; g.textAlign = "center"; g.fillText(E[el].bonds + " bond" + (E[el].bonds > 1 ? "s" : ""), p.x + 0, p.y + 34); });
    var bin = this.binAt();
    g.fillStyle = this.held && this.held.kind === "frag" ? "rgba(229,72,77,0.35)" : "rgba(15,23,42,0.6)";
    g.beginPath(); g.arc(bin.x, bin.y, 30, 0, 2 * Math.PI); g.fill();
    g.font = "22px system-ui"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("🗑", bin.x, bin.y); g.textBaseline = "alphabetic";
    // Where the held atom would bond.
    var tg = this.held && this.held.kind === "frag" ? this.target(this.held.f, this.held.atom) : null;
    // Every molecule: bonds, then atoms, back to front.
    this.frags.forEach(function(f) { self.drawFrag(g, f, S, tg && tg.f === f ? tg : null); });
    if (tg) {
      var p = this.atomAt(tg.f, tg.atom), ok = M.free(tg.f.mol, tg.atom) > 0 && M.free(this.held.f.mol, this.held.atom) > 0;
      g.strokeStyle = ok ? "#4ade80" : "#f87171"; g.lineWidth = 3; g.setLineDash([5, 4]);
      g.beginPath(); g.arc(p.x, p.y, this.atomR(tg.f.mol.atoms[tg.atom]) + 9, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]);
      label(g, 1, ok ? "let go to bond" : "full!", p.x, p.y - this.atomR(tg.f.mol.atoms[tg.atom]) - 16, "center", 12);
      // A preview of the bond, from the atom to the one in your hand.
      if (ok) {
        var me = this.atomAt(this.held.f, this.held.atom);
        g.strokeStyle = "rgba(74,222,128,0.8)"; g.lineWidth = 4; g.setLineDash([2, 6]); g.lineCap = "round";
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(me.x, me.y); g.stroke(); g.setLineDash([]);
      }
    }
    // What a pinch would grab, before you pinch.
    var hv = this.hover;
    if (hv && !this.held) {
      g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = 2.5; g.setLineDash([]);
      if (hv.kind === "tray") {
        var k = M.TRAY.indexOf(hv.el), tp = this.trayAt(k), te = E[hv.el];
        g.beginPath(); g.arc(tp.x, tp.y, 28, 0, 2 * Math.PI); g.stroke();
        label(g, 1, te.name + ": " + te.outer + " outer electron" + (te.outer > 1 ? "s" : "") + " → " + te.bonds + " bond" + (te.bonds > 1 ? "s" : ""), tp.x + 40, tp.y + 5, "left", 13);
      } else if (hv.kind === "atom") {
        var ap = this.atomAt(hv.f, hv.atom), el = hv.f.mol.atoms[hv.atom], leaf = hv.f.mol.atoms.length > 1 && M.neighbors(hv.f.mol, hv.atom).length === 1;
        g.beginPath(); g.arc(ap.x, ap.y, this.atomR(el) + 6, 0, 2 * Math.PI); g.stroke();
        label(g, 1, leaf ? "pinch: move it, or pull it off" : "pinch: move the molecule", ap.x, ap.y + this.atomR(el) + 20, "center", 12);
      } else if (hv.kind === "bond") {
        var bd = hv.f.mol.bonds[hv.bond], A = this.atomAt(hv.f, bd.a), B = this.atomAt(hv.f, bd.b), can = M.cycleBond(hv.f.mol, hv.bond);
        g.beginPath(); g.arc((A.x + B.x) / 2, (A.y + B.y) / 2, 12, 0, 2 * Math.PI); g.stroke();
        label(g, 1, can ? (can.bonds[hv.bond].order > bd.order ? "pinch: make it " + ["", "", "double", "triple"][can.bonds[hv.bond].order] : "pinch: back to single") : "no room for a double bond", (A.x + B.x) / 2, Math.min(A.y, B.y) - this.atomR("O") - 12, "center", 12);
      } else if (hv.kind === "turn") {
        var dd = this.dims();
        g.strokeStyle = "rgba(255,255,255,0.35)"; g.setLineDash([6, 6]);
        g.beginPath(); g.arc(hv.f.x * dd.W, hv.f.y * dd.H, S * 2.4, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]);
        label(g, 1, "↻ pinch and move to turn", hv.f.x * dd.W, hv.f.y * dd.H + S * 2.4 + 16, "center", 12);
      }
    }
    // The hand.
    var hand = this.hand;
    if (hand) {
      var closed = this.gate && this.gate.closed;
      g.strokeStyle = closed ? "rgba(245,165,36,0.95)" : "rgba(78,205,100,0.95)"; g.lineWidth = 2;
      if (hand.lm) BONES.forEach(function(bn) { g.beginPath(); g.moveTo(hand.lm[bn[0]].x * W, hand.lm[bn[0]].y * H); g.lineTo(hand.lm[bn[1]].x * W, hand.lm[bn[1]].y * H); g.stroke(); });
      g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(hand.x * W, hand.y * H, closed ? 7 : 5, 0, 2 * Math.PI); g.fill();
    }
    if (!this.frags.length && this.mode) label(g, 1, this.mode === "camera" ? "🤏 pinch an atom from the tray" : "drag an atom from the tray", t0.x + 60, t0.y + 4, "left", 14);
  },
  drawFrag: function(g, f, S, tg) {
    var self = this, m = f.mol, P = m.atoms.map(function(_, i) { return self.atomAt(f, i); });
    // Bonds (behind the atoms in the middle of them; sorted by depth with the atoms is overkill for small molecules).
    var items = [];
    m.bonds.forEach(function(b, k) { items.push({ z: (P[b.a].z + P[b.b].z) / 2 - 0.3, bond: b }); });
    m.atoms.forEach(function(el, i) { items.push({ z: P[i].z, atom: i }); });
    items.sort(function(a, b) { return a.z - b.z; });
    var showStubs = !f.done;
    items.forEach(function(it) {
      if (it.bond) {
        var b = it.bond, A = P[b.a], B = P[b.b], dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
        var offs = b.order === 1 ? [0] : b.order === 2 ? [-4, 4] : [-6, 0, 6];
        g.lineCap = "round";
        offs.forEach(function(o) {
          g.strokeStyle = "rgba(15,23,42,0.85)"; g.lineWidth = 7; g.beginPath(); g.moveTo(A.x + nx * o, A.y + ny * o); g.lineTo(B.x + nx * o, B.y + ny * o); g.stroke();
          g.strokeStyle = "#e2e8f0"; g.lineWidth = 4; g.beginPath(); g.moveTo(A.x + nx * o, A.y + ny * o); g.lineTo(B.x + nx * o, B.y + ny * o); g.stroke();
        });
        return;
      }
      var i = it.atom, el = m.atoms[i], p = P[i], r = self.atomR(el) * (1 + p.z * 0.04);
      // Empty bond slots: where the next atom would go.
      if (showStubs) (f.L.slots[i] || []).forEach(function(v) {
        var q = mv(f.rot, v), ex = p.x + q[0] * S * 0.9, ey = p.y + q[1] * S * 0.9;
        g.strokeStyle = "rgba(255,255,255,0.75)"; g.lineWidth = 2; g.setLineDash([4, 3]);
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
        g.fillStyle = "rgba(74,222,128,0.85)"; g.beginPath(); g.arc(ex, ey, 4, 0, 2 * Math.PI); g.fill();
      });
      // Lone pairs: two dots each.
      if (self.settings.lone) (f.L.lps[i] || []).forEach(function(v) {
        var q = mv(f.rot, v), cx = p.x + q[0] * S * 0.72, cy = p.y + q[1] * S * 0.72, l = Math.hypot(q[0], q[1]) || 1, px = -q[1] / l * 4, py = q[0] / l * 4;
        g.fillStyle = q[2] < 0 ? "rgba(196,181,253,0.55)" : "rgba(196,181,253,0.95)";
        g.beginPath(); g.arc(cx + px, cy + py, 3, 0, 2 * Math.PI); g.arc(cx - px, cy - py, 3, 0, 2 * Math.PI); g.fill();
      });
      ball(g, p.x, p.y, r, E[el]);
    });
    // A finished molecule: its key angle and its name.
    if (f.done) {
      var a = f.done.a;
      if (a) {
        var C = P[a.i], J = P[a.j], K = P[a.k], a1 = Math.atan2(J.y - C.y, J.x - C.x), a2 = Math.atan2(K.y - C.y, K.x - C.x), da = a2 - a1;
        while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        var rr = Math.max(26, self.atomR(m.atoms[a.i]) + 12);
        g.strokeStyle = "#fbbf24"; g.lineWidth = 3; g.beginPath(); g.arc(C.x, C.y, rr, a1, a1 + da, da < 0); g.stroke();
        var mid = a1 + da / 2;
        label(g, 1, a.model.toFixed(1) + "°", C.x + Math.cos(mid) * (rr + 22), C.y + Math.sin(mid) * (rr + 22) + 4, "center", 14);
      }
      var top = Math.min.apply(null, P.map(function(p) { return p.y; })) - S * 0.9, cx = P.reduce(function(s, p) { return s + p.x; }, 0) / P.length;
      var e = f.done.e;
      label(g, 1, (e ? e.icon + " " + M.subscript(e.show) + " · " + e.name : "⚗️ " + M.subscript(f.done.key)), cx, top, "center", 15);
      if (a) label(g, 1, a.shape.name, cx, top + 18, "center", 12);
    }
  },

  /* ---- the HUD and the results ---- */
  renderHud: function() {
    var inv = this.inv, hud = $("mol-hud");
    hud.hidden = !(inv && inv.stage !== "predict" && this.mode);
    if (hud.hidden) return;
    this.setText("mol-hud-q", inv.def.icon + " " + inv.def.q);
    var box = $("mol-hud-needs"); box.textContent = "";
    inv.def.needs.forEach(function(n) { var s = document.createElement("span"); s.className = inv.got[n.key] ? "got" : ""; s.textContent = (inv.got[n.key] ? "✓ " : "○ ") + n.label; box.appendChild(s); });
    this.setText("mol-hud-next", inv.stage === "build" ? this.nextHint() : "");
  },
  /* What to build next for the question, and from what. */
  nextHint: function() {
    var inv = this.inv;
    if (!inv) return "";
    var n = inv.def.needs.filter(function(x) { return !inv.got[x.key]; })[0];
    if (!n) return "";
    var e = n.el ? M.byName({ H: "H2", C: "CH4", N: "NH3", O: "H2O", Cl: "HCl" }[n.key]) : LIB_BY_F[n.key];
    var c = M.counts(e.make), recipe = Object.keys(c).sort(function(a, b) { return a === "H" ? 1 : b === "H" ? -1 : 0; }).map(function(k) { return c[k] + " " + k; }).join(" + ");
    var dbl = e.make.bonds.filter(function(b) { return b.order > 1; })[0];
    return "Next: " + (n.el ? "a finished molecule with " + E[n.key].name + ", e.g. " : "") + M.subscript(e.show) + " " + e.name + ": " + recipe + (dbl ? " (pinch the bond between " + e.make.atoms[dbl.a] + " and " + e.make.atoms[dbl.b] + " to make it " + ["", "", "double", "triple"][dbl.order] + ")" : "") + ".";
  },
  renderResults: function() {
    var inv = this.inv, self = this;
    this.setText("mol-head", this.reports.length + " of " + INVESTIGATIONS.length);
    this.setText("mol-count", String(this.built.length));
    this.setText("mol-summary", inv ? inv.def.icon + " " + inv.def.q + (inv.stage === "done" ? "" : " (" + Object.keys(inv.got).length + " of " + inv.def.needs.length + " built)") : this.built.length ? "Molecules you've built are below. Choose a question to investigate." : "Choose a question to investigate, or just build.");
    var pts = inv ? this.points(inv) : [];
    $("mol-graph-wrap").hidden = !pts.length;
    if (pts.length && this.panels && this.panels.resultsVisible()) drawGraph($("mol-graph"), inv.def, pts);
    var rep = inv && inv.stage === "done" ? inv.report : null;
    $("mol-report").hidden = !rep;
    if (rep) { this.setText("mol-rep-result", rep.result); this.setText("mol-rep-concl", rep.conclusion); this.setText("mol-rep-sci", inv.def.science); this.setText("mol-rep-fair", rep.fair.join(" ")); }
    var rows = $("mol-rows"); rows.textContent = "";
    this.built.forEach(function(r) {
      var tr = document.createElement("tr");
      [r.icon + " " + r.show, r.name || "?", r.shape || "—", r.model != null ? r.angleName + " " + r.model.toFixed(1) + "°" : "—", r.real != null ? r.real + "°" : "—"].forEach(function(x) { var td = document.createElement("td"); td.textContent = x; tr.appendChild(td); });
      rows.appendChild(tr);
    });
    $("mol-table").hidden = !this.built.length;
    var ul = $("mol-checks"); ul.textContent = "";
    INVESTIGATIONS.forEach(function(d) {
      var r = self.reports.filter(function(x) { return x.id === d.id; })[0], li = document.createElement("li");
      li.className = r ? "done" : ""; li.textContent = (r ? "✓ " : "○ ") + d.icon + " " + d.q + (r ? " → " + r.verdict : "");
      ul.appendChild(li);
    });
  },

  /* ---- chat and tests: build a known molecule on the bench ---- */
  made: null,
  build: function(name, x, y) {
    var e = M.byName(name);
    if (!e) return null;
    if (!this.mode) this.begin();
    var f = this.add({ atoms: e.make.atoms.slice(), bonds: e.make.bonds.map(function(b) { return { a: b.a, b: b.b, order: b.order }; }) }, x == null ? 0.5 : x, y == null ? 0.5 : y);
    this.checkDone(f);
    return f;
  },

  init: function() {
    var self = this;
    this.loadSettings();
    this.testing = /[?&]test\b/.test(location.search);
    this.input = makeHandInput({ wrap: $("mol-wrap"), video: $("mol-video"), canvas: $("mol-canvas") }, {
      grip: "pinch",
      mirror: function() { return self.settings.mirror; },
      back: function() { return self.settings.back; },
      status: function(msg, cls) { self.status(msg, cls); },
      handBack: function() { self.status("I see your hand ✋. " + self.hint(), "ok"); },
      quiet: function() { return false; }
    });
    this.panels = makePanels($("screen-molecule"), "molecule", function() { self.renderResults(); });
    var qs = $("mol-questions");
    INVESTIGATIONS.concat([{ id: "free", icon: "🧪", q: "Just build: make any molecule you like" }]).forEach(function(d) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "q-question"; b.setAttribute("data-inv", d.id); b.textContent = d.icon + " " + d.q;
      b.addEventListener("click", function() { self.choose(d.id); });
      qs.appendChild(b);
    });
    var by = $("mol-by"), markBy = function() { by.querySelectorAll("button").forEach(function(b) { b.setAttribute("aria-checked", String(b.getAttribute("data-v") === self.settings.by)); }); };
    by.addEventListener("click", function(e) { var b = e.target.closest("button"); if (!b) return; self.settings.by = b.getAttribute("data-v"); self.saveSettings(); markBy(); });
    markBy();
    $("mol-predict-next").addEventListener("click", function() { self.predicted(); });
    $("mol-inv-x").addEventListener("click", function() { self.stopInvestigation(); });
    $("mol-method-back").addEventListener("click", function() { self.showPlan("predict"); });
    $("mol-method-go").addEventListener("click", function() { self.go(); });
    $("mol-plan-x").addEventListener("click", function() { $("mol-plan").hidden = true; if (self.inv && self.inv.stage === "predict") { self.inv = null; self.renderResults(); $("mol-start").hidden = false; } });
    $("mol-new").addEventListener("click", function() { self.newQuestion(); });
    $("mol-method-show").addEventListener("click", function() { if (self.inv) self.showPlan("method"); });
    $("mol-clear").addEventListener("click", function() { self.clear(); });
    $("mol-undo").addEventListener("click", function() { self.undoLast(); });
    document.addEventListener("keydown", function(e) {
      if ($("screen-molecule").hidden || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || /INPUT|TEXTAREA/.test(e.target.tagName || "")) return;
      e.preventDefault(); self.undoLast();
    });
    // The bench is the experiment: Results starts closed (remembered once you open it).
    if (store.get("molecule-results", false) !== true) $("screen-molecule").classList.remove("results-open");
    $("mol-copy").addEventListener("click", function() { self.copyReport(); });
    $("mol-forget").addEventListener("click", function() { self.built = []; self.reports = []; self.newQuestion(); });
    var applyMirror = function() { $("mol-wrap").classList.toggle("mirrored", self.settings.mirror); };
    [["mol-mirror", "mirror", applyMirror], ["mol-sound", "sound", function() { Sounds.enabled = self.settings.sound; }], ["mol-lone", "lone"], ["mol-spin", "spin"],
      ["mol-backcam", "back", function() { self.settings.mirror = !self.settings.back; $("mol-mirror").checked = self.settings.mirror; applyMirror(); self.saveSettings(); if (self.mode === "camera") { self.input.close(); self.mode = null; self.begin(); } }]].forEach(function(t) {
      var el = $(t[0]); el.checked = !!self.settings[t[1]];
      el.addEventListener("change", function() { self.settings[t[1]] = el.checked; self.saveSettings(); if (t[2]) t[2](); if (!self.live) self.draw(); });
    });
    applyMirror();
    window.addEventListener("resize", function() { if (!$("screen-molecule").hidden && !self.live) self.draw(); });
    this.status("Choose a question to investigate, or just build.", "");
    this.renderResults();
  }
};

function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
/* A shaded ball with the element's symbol. */
function ball(g, x, y, r, e) {
  var gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
  gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.25, e.color); gr.addColorStop(1, shade(e.color));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill();
  g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 1; g.stroke();
  g.fillStyle = e.ink; g.font = "700 " + Math.round(Math.max(10, r * 0.8)) + "px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(e.sym, x, y + 1); g.textBaseline = "alphabetic";
}
function shade(hex) { var n = parseInt(hex.slice(1), 16), k = 0.45; return "rgb(" + Math.round((n >> 16) * k) + "," + Math.round((n >> 8 & 255) * k) + "," + Math.round((n & 255) * k) + ")"; }

/* The graph: your model's values (purple dots) and the real measured ones (gold rings) against what changed. */
function drawGraph(c, def, pts) {
  var dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth || 320, h = c.clientHeight || 200;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  var g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  var L = 44, R = 12, T = 12, B = 34, val = def.id === "valence";
  var y0 = val ? 0 : 95, y1 = val ? 5 : 185;
  var xs = def.xs, X = function(v) { var k = xs.indexOf(v); return L + (k + 0.5) * (w - L - R) / xs.length; }, Y = function(v) { return T + (y1 - v) / (y1 - y0) * (h - T - B); };
  g.strokeStyle = "#475569"; g.lineWidth = 1; g.font = "11px system-ui"; g.fillStyle = "#94a3b8";
  var ticks = val ? [0, 1, 2, 3, 4, 5] : [100, 120, 140, 160, 180];
  ticks.forEach(function(t) { g.beginPath(); g.moveTo(L, Y(t)); g.lineTo(w - R, Y(t)); g.globalAlpha = 0.35; g.stroke(); g.globalAlpha = 1; g.textAlign = "right"; g.fillText(t + (val ? "" : "°"), L - 5, Y(t) + 4); });
  g.textAlign = "center";
  xs.forEach(function(v) { g.fillText(def.xTick(v), X(v), h - B + 15); });
  g.fillText(def.xName, (L + w - R) / 2, h - 4);
  g.save(); g.translate(11, (T + h - B) / 2); g.rotate(-Math.PI / 2); g.fillText(val ? "bonds it makes" : "angle", 0, 0); g.restore();
  if (val) {
    // The rule: bonds = 8 − outer electrons (H: 2 − 1).
    g.strokeStyle = "rgba(251,191,36,0.6)"; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(X(4), Y(4)); g.lineTo(X(7), Y(1)); g.stroke(); g.setLineDash([]);
    g.fillStyle = "#fbbf24"; g.textAlign = "left"; g.fillText("8 − outer electrons", X(5) + 8, Y(3.3));
    pts.forEach(function(p) { var bw = (w - L - R) / xs.length * 0.5; g.fillStyle = COLORS.model; g.fillRect(X(p.x) - bw / 2, Y(p.model), bw, Y(0) - Y(p.model)); g.fillStyle = "#fff"; g.textAlign = "center"; g.fillText(String(p.model), X(p.x), Y(p.model) - 4); });
    return;
  }
  var sorted = pts.slice().sort(function(a, b) { return xs.indexOf(a.x) - xs.indexOf(b.x); });
  [["model", COLORS.model], ["real", COLORS.real]].forEach(function(s) {
    g.strokeStyle = s[1]; g.lineWidth = 1.5; g.beginPath();
    sorted.forEach(function(p, i) { var py = Y(p[s[0]]); if (i) g.lineTo(X(p.x), py); else g.moveTo(X(p.x), py); });
    g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1;
  });
  sorted.forEach(function(p) {
    g.fillStyle = COLORS.model; g.beginPath(); g.arc(X(p.x), Y(p.model), 5, 0, 2 * Math.PI); g.fill();
    g.strokeStyle = COLORS.real; g.lineWidth = 2; g.beginPath(); g.arc(X(p.x), Y(p.real), 8, 0, 2 * Math.PI); g.stroke();
    g.fillStyle = "#e2e8f0"; g.textAlign = "center"; g.fillText(p.label + " " + p.real + "°", X(p.x), Math.min(Y(p.model), Y(p.real)) - 12);
  });
}
