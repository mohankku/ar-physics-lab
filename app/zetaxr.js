/* The ζ landscape on a real table or floor: WebXR immersive-ar (Chrome on
 * Android with ARCore). Tap a flat surface: the landscape grows from there,
 * away from you. Across: the real part σ from −1 to 2; along: the height t
 * from 0 to 50; up: ln(1 + |ζ|), coloured by ζ's angle. The zeros are pits
 * that touch the surface, the pole at s = 1 a spike, the critical line
 * Re(s) = ½ a white tube along the valley floor. Point the phone at the
 * terrain: where the centre of the view lands is the probe.
 * Sizes: Table (1 m long, 24 cm wide) or Floor (3 m: walk along it).
 * Maths and the hunt: app/zeta.js, core/zeta.js. */
import * as AR from "../core/index.js";
import { $ } from "./util.js";
import { loadThree } from "./mazexr.js";
import { REGION, HUNT, domainColor } from "./zeta.js";

var THREE = null;
/* Metres per unit: across (σ), along (t), up (ln(1 + |ζ|)). */
export var SIZES = { table: { s: 0.08, t: 0.02, h: 0.025 }, floor: { s: 0.3, t: 0.06, h: 0.09 } };
var NS = 49, NT = 401, CAP = 2.5;

export function startRoom(M) {
  var overlay = $("h-xr");
  return loadThree().then(function(T) {
    THREE = T;
    overlay.hidden = false;
    return navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test"],
      optionalFeatures: ["dom-overlay"],
      domOverlay: { root: overlay }
    });
  }).then(function(session) {
    return new Land(M, session, overlay).start();
  }).catch(function(e) { overlay.hidden = true; throw e; });
}

function hitSource(session, opts) {
  return session.requestHitTestSource(Object.assign({ entityTypes: ["plane", "point"] }, opts))
    .catch(function() { return session.requestHitTestSource(opts); });
}

function Land(M, session, overlay) {
  this.M = M; this.session = session; this.overlay = overlay;
  this.origin = null; this.along = null; this.cam = null; this.dir = null; this.fwd = null; this.hit = null;
  this.ended = false; this.key = ""; this.labels = [];
}

Land.prototype.start = function() {
  var self = this, M = this.M, session = this.session;
  var r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setPixelRatio(window.devicePixelRatio);
  r.setSize(window.innerWidth, window.innerHeight);
  r.xr.enabled = true;
  r.xr.setReferenceSpaceType("local");
  this.scene = new THREE.Scene();
  this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 100);
  this.build();
  return r.xr.setSession(session).then(function() {
    self.ref = r.xr.getReferenceSpace();
    return session.requestReferenceSpace("viewer");
  }).then(function(viewer) {
    return hitSource(session, { space: viewer });
  }).then(function(src) {
    self.reticleSrc = src;
    var dock = $("h-dock");
    self.dockHome = { parent: dock.parentNode, next: dock.nextSibling };
    $("h-xr-slot").appendChild(dock);
    self.moved = ["h-toast", "h-chartpop"].map(function(id) {
      var el = $(id), home = { el: el, parent: el.parentNode, next: el.nextSibling };
      self.overlay.appendChild(el);
      return home;
    });
    self.noSelect = function(e) { e.preventDefault(); };
    [dock, $("h-xr-top"), $("h-chartpop")].forEach(function(el) { el.addEventListener("beforexrselect", self.noSelect); });
    $("h-xr-exit").onclick = function() { self.end(); };
    session.addEventListener("select", function() { self.tap(); });
    session.addEventListener("end", function() { self.cleanup(); });
    r.setAnimationLoop(function(t, frame) { self.frame(t, frame); });
    M.toast("Move the phone slowly so it can see the room", "info");
    return self;
  });
};

Land.prototype.end = function() { if (!this.ended) this.session.end().catch(function() {}); };

Land.prototype.cleanup = function() {
  if (this.ended) return;
  this.ended = true;
  var self = this, dock = $("h-dock");
  this.renderer.setAnimationLoop(null);
  if (this.reticleSrc) this.reticleSrc.cancel();
  [dock, $("h-xr-top"), $("h-chartpop")].forEach(function(el) { el.removeEventListener("beforexrselect", self.noSelect); });
  this.dockHome.parent.insertBefore(dock, this.dockHome.next);
  this.moved.forEach(function(h) { h.parent.insertBefore(h.el, h.next); });
  this.overlay.hidden = true;
  this.scene.traverse(function(o) { if (o.geometry) o.geometry.dispose(); });
  this.renderer.dispose();
  this.M.roomEnded();
};

/* ---------- the scene ---------- */
/* The terrain, in units: x = σ − ½, y = ln(1 + |ζ|), z = −t. The group's scale turns units into metres. */
export function terrainGeometry() {
  var pos = new Float32Array(NS * NT * 3), col = new Float32Array(NS * NT * 3), c = new THREE.Color(), R = REGION;
  for (var j = 0; j < NT; j++) for (var i = 0; i < NS; i++) {
    var s = R.s0 + (R.s1 - R.s0) * i / (NS - 1), t = R.t0 + (R.t1 - R.t0) * j / (NT - 1);
    var z = AR.zeta([s, t]), o = (j * NS + i) * 3, rgb = domainColor(z);
    pos[o] = s - 0.5; pos[o + 1] = AR.landscapeHeight(AR.cabs(z), CAP); pos[o + 2] = -t;
    c.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
    col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
  }
  var idx = [];
  for (var jj = 0; jj < NT - 1; jj++) for (var ii = 0; ii < NS - 1; ii++) {
    var a = jj * NS + ii, b = a + 1, d = a + NS, e = d + 1;
    idx.push(a, d, b, b, d, e);
  }
  var g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

Land.prototype.build = function() {
  var S = this.scene;
  S.add(new THREE.AmbientLight(0xffffff, 0.75));
  var sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(0.4, 1, 0.3); S.add(sun);
  this.group = new THREE.Group();
  this.terrain = new THREE.Mesh(terrainGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  this.group.add(this.terrain);
  var base = new THREE.Mesh(new THREE.PlaneGeometry(REGION.s1 - REGION.s0, REGION.t1 - REGION.t0),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  base.rotation.x = -Math.PI / 2;
  base.position.set((REGION.s0 + REGION.s1) / 2 - 0.5, 0.001, -(REGION.t0 + REGION.t1) / 2);
  this.group.add(base);
  S.add(this.group);
  this.line = null;                                   // the critical line, a tube in metres (rebuilt on resize)
  this.pins = HUNT.map(function() {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
    m.visible = false; S.add(m); return m;
  });
  this.probeMesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.18, 8, 32), new THREE.MeshBasicMaterial({ color: 0xfde047, depthTest: false }));
  this.probeMesh.rotation.x = -Math.PI / 2; this.probeMesh.renderOrder = 2;
  S.add(this.probeMesh);
  this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.04, 0.055, 32), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
  this.reticle.matrixAutoUpdate = false;
  S.add(this.reticle);
  this.raycaster = new THREE.Raycaster();
  [this.group, this.probeMesh].forEach(function(o) { o.visible = false; });
};

/* Local units → world metres. */
Land.prototype.world = function(s, t, h) { return this.group.localToWorld(new THREE.Vector3(s - 0.5, h, -t)); };

/* Place, size and orient the landscape; rebuild what's drawn in metres. */
Land.prototype.layout = function() {
  var M = this.M, sz = SIZES[M.settings.size], key = M.settings.size + "|" + (this.origin ? this.origin.join(",") + this.along.join(",") : "");
  if (key === this.key || !this.origin) return;
  this.key = key;
  var g = this.group, up = new THREE.Vector3(0, 1, 0), along = new THREE.Vector3(this.along[0], 0, this.along[1]);
  var across = new THREE.Vector3(-along.z, 0, along.x), back = along.clone().negate();
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, up, back));
  g.position.set(this.origin[0], this.origin[1], this.origin[2]);
  g.scale.set(sz.s, sz.h, sz.t);
  g.visible = true;
  g.updateMatrixWorld(true);
  var self = this, pts = [];
  for (var t = 0; t <= REGION.t1; t += 0.125) pts.push(this.world(0.5, t, AR.landscapeHeight(AR.cabs(AR.zeta([0.5, t])), CAP)).add(new THREE.Vector3(0, 0.002, 0)));
  if (this.line) { this.scene.remove(this.line); this.line.geometry.dispose(); }
  this.line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, sz.t * 0.14, 6, false), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  this.scene.add(this.line);
  // Labels: heights along the side, the line, and the pole.
  this.labels.forEach(function(l) { self.scene.remove(l); l.material.map.dispose(); l.material.dispose(); });
  this.labels = [];
  for (var tt = 0; tt <= 50; tt += 10) this.addLabel("t = " + tt, this.world(REGION.s0 - 0.25, tt, 0.2), sz.t * 1.8);
  this.addLabel("Re(s) = ½", this.world(0.5, -1.5, 0.4), sz.t * 3);
  this.addLabel("pole s = 1", this.world(1, 0, CAP + 0.5), sz.t * 2.6);
  this.addLabel("σ = −1", this.world(-1, -1.5, 0.2), sz.t * 2.2);
  this.addLabel("σ = 2", this.world(2, -1.5, 0.2), sz.t * 2.2);
};
Land.prototype.addLabel = function(text, at, h, color) {
  var cv = document.createElement("canvas"); cv.width = 512; cv.height = 112;
  var ctx = cv.getContext("2d");
  ctx.fillStyle = color || "rgba(0,0,0,0.6)";
  ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(4, 8, 504, 96, 40); else ctx.rect(4, 8, 504, 96); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "700 54px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 58);
  var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
  sp.userData.cv = cv;
  sp.scale.set(h * 4.57, h, 1);
  sp.position.copy(at);
  this.scene.add(sp);
  this.labels.push(sp);
  return sp;
};

/* Pins on the zeros found so far, each with its name. */
Land.prototype.syncPins = function() {
  var M = this.M, sz = SIZES[M.settings.size], self = this, key = Object.keys(M.found).join(",") + "|" + this.key;
  if (key === this.pinKey) return;
  this.pinKey = key;
  (this.pinLabels || []).forEach(function(l) { self.scene.remove(l); l.material.map.dispose(); var i = self.labels.indexOf(l); if (i >= 0) self.labels.splice(i, 1); });
  this.pinLabels = [];
  HUNT.forEach(function(g, i) {
    var pin = self.pins[i], on = !!M.found[i];
    pin.visible = on;
    if (!on) return;
    var hgt = sz.h * 1.6, foot = self.world(0.5, g, 0);
    pin.position.copy(foot).add(new THREE.Vector3(0, hgt / 2, 0));
    pin.scale.set(sz.t * 0.12, hgt, sz.t * 0.12);
    self.pinLabels.push(self.addLabel(AR.ordinal(i + 1) + " zero · " + g.toFixed(2), foot.clone().add(new THREE.Vector3(0, hgt + sz.t * 1.0, 0)), sz.t * 1.6, "rgba(22,101,52,0.9)"));
  });
};

/* Where the centre of the view lands on the terrain: that's the probe. */
Land.prototype.aim = function() {
  if (!this.origin || !this.cam || !this.dir) { this.probeMesh.visible = false; return null; }
  this.raycaster.set(new THREE.Vector3(this.cam[0], this.cam[1], this.cam[2]), new THREE.Vector3(this.dir[0], this.dir[1], this.dir[2]));
  var hits = this.raycaster.intersectObject(this.terrain, false);
  if (!hits.length) { this.probeMesh.visible = false; return null; }
  var p = hits[0].point, loc = this.group.worldToLocal(p.clone()), sz = SIZES[this.M.settings.size];
  this.probeMesh.visible = true;
  this.probeMesh.position.copy(p).add(new THREE.Vector3(0, 0.003, 0));
  this.probeMesh.scale.setScalar(sz.t * 0.9);
  return [loc.x + 0.5, -loc.z];
};

/* ---------- every frame ---------- */
Land.prototype.frame = function(t, frame) {
  if (!frame) return;
  var M = this.M, vp = frame.getViewerPose(this.ref);
  if (vp) {
    var m = vp.transform.matrix;
    this.cam = [m[12], m[13], m[14]];
    this.dir = [-m[8], -m[9], -m[10]];
    var fl = Math.hypot(m[8], m[10]) || 1;
    this.fwd = [-m[8] / fl, -m[10] / fl];
  }
  var hits = this.reticleSrc ? frame.getHitTestResults(this.reticleSrc) : [];
  this.hit = null;
  if (hits.length) {
    var pose = hits[0].getPose(this.ref);
    if (pose) { var pm = pose.transform.matrix; this.hit = { pos: [pm[12], pm[13], pm[14]], up: pm[5] }; this.reticle.matrix.fromArray(pm); }
  }
  this.reticle.visible = !!this.hit && M.placing;
  this.layout();
  if (this.origin && M.settings.part === "hunt") { var q = this.aim(); if (q) M.setProbe(q[0], q[1]); }
  else this.probeMesh.visible = false;
  this.syncPins();
  M.readouts();
  M.draw();
  this.renderer.render(this.scene, this.camera);
};

Land.prototype.tap = function() {
  var M = this.M;
  if (!M.placing) return;
  if (!this.hit) { M.toast("Point at a table or the floor first (wait for the yellow ring)", "warn"); return; }
  if (this.hit.up < 0.7) { M.toast("The landscape needs a flat surface: a table or the floor", "warn"); return; }
  this.origin = this.hit.pos.slice();
  this.along = (this.fwd || [0, -1]).slice();
  this.key = ""; this.pinKey = "";
  M.landed();
};

/* For tests: build the landscape on a "table" at the origin, aim a fixed camera at the first zero, draw once, without AR. */
export function previewLand(M, canvas) {
  return loadThree().then(function(T) {
    THREE = T;
    var L = new Land(M, null, null);
    L.renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    L.camera = new THREE.PerspectiveCamera(60, canvas.width / canvas.height, 0.01, 100);
    L.scene = new THREE.Scene();
    L.build();
    L.origin = [0, 0.75, 0]; L.along = [0, -1];
    L.layout();
    var target = L.world(0.5, HUNT[0], 0), eye = L.world(0.6, HUNT[0] - 6, 0).toArray(); eye[1] += 0.3;   // looking down at the 1st zero
    L.camera.position.set(eye[0], eye[1], eye[2]); L.camera.lookAt(target);
    var dir = target.clone().sub(L.camera.position).normalize();
    L.cam = eye; L.dir = [dir.x, dir.y, dir.z];
    var q = L.aim();
    if (q) M.setProbe(q[0], q[1]);
    L.syncPins();
    L.renderer.render(L.scene, L.camera);
    var meshes = 0, labels = 0;
    L.scene.traverse(function(o) { if (o.isMesh && o.visible) meshes++; if (o.isSprite && o.visible && o.userData.cv) labels++; });
    var px = new Uint8Array(4), gl = L.renderer.getContext();
    gl.readPixels(canvas.width >> 1, canvas.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    L.renderer.dispose();
    return { meshes: meshes, labels: labels, probe: q, centre: Array.from(px) };
  });
}
