/* Draws the tesseract experiment's picture (app/tesseract.js: picture())
 * with three.js: glowing tube edges, corner dots, see-through faces, the
 * cube's shadow on the table and the lamp. Two ways to look:
 *  - on the screen: a dark room with a round table; drag to walk round it;
 *  - in AR (WebXR immersive-ar, Chrome on Android): tap a real table to
 *    put it there, walk round it, swipe the screen to turn it.
 * The picture is in metres on the table: x right, y up, z toward you. */
import { $ } from "./util.js";
import { loadThree } from "./mazexr.js";

var THREE = null;
var MAX_EDGES = 120, MAX_DOTS = 70, MAX_QUADS = 60;
var R_EDGE = 0.0022, R_GLOW = 0.0065, R_DOT = 0.0042;

/* ---------- the scene: pools of meshes, refreshed from the picture each frame ---------- */
function Drawing(T) {
  THREE = T;
  var g = this.group = new THREE.Group();
  var tube = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), ball = new THREE.SphereGeometry(1, 14, 10);
  this.edges = []; this.glows = []; this.dots = [];
  for (var i = 0; i < MAX_EDGES; i++) {
    var e = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    var h = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }));
    e.visible = h.visible = false; g.add(e); g.add(h); this.edges.push(e); this.glows.push(h);
  }
  for (var j = 0; j < MAX_DOTS; j++) { var d = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ color: 0xffffff })); d.visible = false; g.add(d); this.dots.push(d); }
  // See-through faces: one mesh, its triangles rewritten each frame.
  var qg = new THREE.BufferGeometry();
  qg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX_QUADS * 6 * 3), 3));
  qg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(MAX_QUADS * 6 * 4), 4));
  this.faces = new THREE.Mesh(qg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  this.faces.frustumCulled = false;
  g.add(this.faces);
  // The shadow: a dark patch and dark lines on the table.
  var sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(16 * 3 * 3), 3));
  this.shadowFill = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }));
  this.shadowFill.frustumCulled = false;
  g.add(this.shadowFill);
  this.shadowLines = [];
  for (var k = 0; k < 12; k++) { var s = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.85 })); s.visible = false; g.add(s); this.shadowLines.push(s); }
  // The lamp: a bright bulb with a glow, hanging on a cord.
  this.lamp = new THREE.Group();
  this.lamp.add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfffbeb })));
  var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfde68a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.setScalar(0.09); this.lamp.add(glow);
  var cord = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: 0x94a3b8 })); cord.scale.set(0.0012, 0.25, 0.0012); cord.position.y = 0.125 + 0.012; this.lamp.add(cord);
  g.add(this.lamp);
  // A faint ring marking the spot on the table.
  var ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.145, 64), new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.001; g.add(ring);
  this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._up = new THREE.Vector3(0, 1, 0); this._c = new THREE.Color();
}
Drawing.prototype.stick = function(m, a, b, r) {
  this._a.set(a[0], a[1], a[2]); this._b.set(b[0], b[1], b[2]);
  var len = this._a.distanceTo(this._b);
  m.position.copy(this._a).add(this._b).multiplyScalar(0.5);
  if (len > 1e-9) m.quaternion.setFromUnitVectors(this._up, this._b.sub(this._a).divideScalar(len));
  m.scale.set(r, Math.max(len, 1e-6), r);
  m.visible = true;
};
Drawing.prototype.update = function(pic) {
  var self = this;
  this.edges.forEach(function(e, i) {
    var E = pic.edges[i], h = self.glows[i];
    if (!E) { e.visible = h.visible = false; return; }
    self.stick(e, E.a, E.b, R_EDGE); self.stick(h, E.a, E.b, R_GLOW);
    e.material.color.setHex(E.col); h.material.color.setHex(E.col);
  });
  this.dots.forEach(function(d, i) {
    var D = pic.dots[i];
    if (!D) { d.visible = false; return; }
    d.visible = true; d.position.set(D.p[0], D.p[1], D.p[2]); d.scale.setScalar(R_DOT); d.material.color.setHex(D.col);
  });
  var pos = this.faces.geometry.attributes.position, col = this.faces.geometry.attributes.color, n = 0;
  pic.quads.slice(0, MAX_QUADS).forEach(function(q) {
    self._c.setHex(q.col);
    [0, 1, 2, 0, 2, 3].forEach(function(k) {
      pos.setXYZ(n, q.pts[k][0], q.pts[k][1], q.pts[k][2]);
      col.setXYZW(n, self._c.r, self._c.g, self._c.b, q.op);
      n++;
    });
  });
  this.faces.geometry.setDrawRange(0, n);
  pos.needsUpdate = col.needsUpdate = true;
  var sh = pic.shadow;
  this.shadowFill.visible = !!sh;
  this.shadowLines.forEach(function(l, i) {
    var E = sh && sh.edges[i];
    if (!E) { l.visible = false; return; }
    self.stick(l, E.a, E.b, 0.0011);
  });
  if (sh) {
    var sp = this.shadowFill.geometry.attributes.position, m = 0, H = sh.hull;
    for (var i = 1; i + 1 < H.length && m < 48; i++) [H[0], H[i], H[i + 1]].forEach(function(p) { sp.setXYZ(m++, p[0], p[1], p[2]); });
    this.shadowFill.geometry.setDrawRange(0, m);
    sp.needsUpdate = true;
  }
  this.lamp.visible = !!pic.lamp;
  if (pic.lamp) this.lamp.position.set(pic.lamp[0], pic.lamp[1], pic.lamp[2]);
};

function glowTexture() {
  var c = document.createElement("canvas"); c.width = c.height = 128;
  var ctx = c.getContext("2d"), g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,230,160,0.55)"); g.addColorStop(1, "rgba(255,210,120,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* ---------- on the screen ---------- */
function ScreenView(M, canvas) {
  this.M = M; this.canvas = canvas; this.az = 0.5; this.el = 0.42; this.dist = 0.78; this.ended = false;
}
ScreenView.prototype.start = function() {
  var self = this, c = this.canvas;
  var r = this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true });
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  r.setClearColor(0x070b16);
  this.scene = new THREE.Scene();
  this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 20);
  this.draw = new Drawing(THREE);
  this.scene.add(this.draw.group);
  var table = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 64), new THREE.MeshBasicMaterial({ color: 0x3f3a36 }));
  table.position.y = -0.0105; this.scene.add(table);
  var grid = new THREE.GridHelper(0.84, 12, 0x57534e, 0x4a4541); grid.position.y = 0.0005; this.scene.add(grid);
  this.drag = null;
  this.onDown = function(e) { self.drag = { x: e.clientX, y: e.clientY }; try { c.setPointerCapture(e.pointerId); } catch (err) {} };
  this.onMove = function(e) {
    if (!self.drag) return;
    self.az -= (e.clientX - self.drag.x) * 0.008; self.el = Math.max(0.05, Math.min(1.45, self.el + (e.clientY - self.drag.y) * 0.006));
    self.drag = { x: e.clientX, y: e.clientY };
  };
  this.onUp = function() { self.drag = null; };
  // Zoom is a pinch (ctrl + wheel); a plain scroll moves to the next experiment (reels.js).
  this.onWheel = function(e) { if (!e.ctrlKey) return; e.preventDefault(); self.dist = Math.max(0.35, Math.min(1.6, self.dist * Math.exp(Math.max(-0.1, Math.min(0.1, e.deltaY * 0.01))))); };
  c.addEventListener("pointerdown", this.onDown); c.addEventListener("pointermove", this.onMove);
  c.addEventListener("pointerup", this.onUp); c.addEventListener("pointercancel", this.onUp);
  c.addEventListener("wheel", this.onWheel, { passive: false });
  var loop = function(t) {
    if (self.ended) return;
    self.raf = requestAnimationFrame(loop);
    self.frame(t || performance.now());
  };
  this.raf = requestAnimationFrame(loop);
  return this;
};
ScreenView.prototype.frame = function(t) {
  var M = this.M, c = this.canvas, w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  if (c.width !== Math.floor(w * this.renderer.getPixelRatio()) || c.height !== Math.floor(h * this.renderer.getPixelRatio())) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  M.tick(t);
  M.readouts();
  var pic = M.picture();
  this.draw.update(pic);
  var ty = M.settings.part === "shadow" ? 0.17 : M.settings.part === "tess" ? 0.22 : (M.settings.net === 4 ? 0.2 : 0.05);
  var d = this.dist * (M.settings.part === "shadow" ? 1.15 : 1);
  this.camera.position.set(d * Math.cos(this.el) * Math.sin(this.az), ty + d * Math.sin(this.el), d * Math.cos(this.el) * Math.cos(this.az));
  this.camera.lookAt(0, ty, 0);
  this.renderer.render(this.scene, this.camera);
};
ScreenView.prototype.end = function() {
  if (this.ended) return;
  this.ended = true;
  cancelAnimationFrame(this.raf);
  var c = this.canvas;
  c.removeEventListener("pointerdown", this.onDown); c.removeEventListener("pointermove", this.onMove);
  c.removeEventListener("pointerup", this.onUp); c.removeEventListener("pointercancel", this.onUp); c.removeEventListener("wheel", this.onWheel);
  this.scene.traverse(function(o) { if (o.geometry) o.geometry.dispose(); });
  this.renderer.dispose();
  this.M.viewEnded();
};

export function startScreen(M, canvas) {
  return loadThree().then(function(T) { THREE = T; return new ScreenView(M, canvas).start(); });
}

/* ---------- in AR ---------- */
export function startRoom(M) {
  var overlay = $("x-xr");
  return loadThree().then(function(T) {
    THREE = T;
    overlay.hidden = false;
    return navigator.xr.requestSession("immersive-ar", { requiredFeatures: ["hit-test"], optionalFeatures: ["dom-overlay"], domOverlay: { root: overlay } });
  }).then(function(session) { return new RoomView(M, session, overlay).start(); })
    .catch(function(e) { overlay.hidden = true; throw e; });
}
function hitSource(session, opts) {
  return session.requestHitTestSource(Object.assign({ entityTypes: ["plane", "point"] }, opts)).catch(function() { return session.requestHitTestSource(opts); });
}
function RoomView(M, session, overlay) { this.M = M; this.session = session; this.overlay = overlay; this.ended = false; this.hit = null; this.anchor = null; }
RoomView.prototype.start = function() {
  var self = this, M = this.M, session = this.session;
  var r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setPixelRatio(window.devicePixelRatio);
  r.setSize(window.innerWidth, window.innerHeight);
  r.xr.enabled = true;
  r.xr.setReferenceSpaceType("local");
  this.scene = new THREE.Scene();
  this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 50);
  this.draw = new Drawing(THREE);
  this.draw.group.visible = false;
  this.scene.add(this.draw.group);
  this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.04, 0.055, 32), new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
  this.reticle.matrixAutoUpdate = false;
  this.scene.add(this.reticle);
  return r.xr.setSession(session).then(function() {
    self.ref = r.xr.getReferenceSpace();
    return session.requestReferenceSpace("viewer");
  }).then(function(viewer) { return hitSource(session, { space: viewer }); }).then(function(src) {
    self.src = src;
    var dock = $("x-dock");
    self.dockHome = { parent: dock.parentNode, next: dock.nextSibling };
    $("x-xr-slot").appendChild(dock);
    var toast = $("x-toast");
    self.toastHome = { parent: toast.parentNode, next: toast.nextSibling };
    self.overlay.appendChild(toast);
    self.noSelect = function(e) { e.preventDefault(); };
    [dock, $("x-xr-top")].forEach(function(el) { el.addEventListener("beforexrselect", self.noSelect); });
    // Swipe on the open screen to turn it (sideways: the 1st turn, up-down: the 2nd).
    var pad = $("x-xr-pad");
    self.onDown = function(e) { if (!M.placed) return; self.swipe = { x: e.clientX, y: e.clientY }; };
    self.onMove = function(e) { if (!self.swipe) return; M.swipe(e.clientX - self.swipe.x, e.clientY - self.swipe.y); self.swipe = { x: e.clientX, y: e.clientY }; };
    self.onUp = function() { self.swipe = null; };
    pad.addEventListener("pointerdown", self.onDown); pad.addEventListener("pointermove", self.onMove);
    pad.addEventListener("pointerup", self.onUp); pad.addEventListener("pointercancel", self.onUp);
    $("x-xr-exit").onclick = function() { self.end(); };
    session.addEventListener("select", function() { self.tap(); });
    session.addEventListener("end", function() { self.cleanup(); });
    r.setAnimationLoop(function(t, frame) { self.frame(t, frame); });
    M.toast("Move the phone slowly so it can see the table", "info");
    return self;
  });
};
RoomView.prototype.frame = function(t, frame) {
  if (!frame) return;
  var M = this.M, vp = frame.getViewerPose(this.ref);
  if (vp) { var m = vp.transform.matrix; this.fwd = [-m[8], -m[10]]; }
  var hits = this.src ? frame.getHitTestResults(this.src) : [];
  this.hit = null;
  if (hits.length) {
    var pose = hits[0].getPose(this.ref);
    if (pose) { var pm = pose.transform.matrix; this.hit = { pos: [pm[12], pm[13], pm[14]], up: pm[5] }; this.reticle.matrix.fromArray(pm); }
  }
  this.reticle.visible = !!this.hit && M.placing;
  M.tick(t);
  M.readouts();
  if (this.anchor) this.draw.update(M.picture());
  this.renderer.render(this.scene, this.camera);
};
RoomView.prototype.tap = function() {
  var M = this.M;
  if (!M.placing) return;
  if (!this.hit) { M.toast("Point at a table first (wait for the blue ring)", "warn"); return; }
  if (this.hit.up < 0.7) { M.toast("It needs a flat surface: a table or the floor", "warn"); return; }
  this.anchor = this.hit.pos.slice();
  var g = this.draw.group;
  g.position.set(this.anchor[0], this.anchor[1], this.anchor[2]);
  // Face you: the picture's +z (toward you) points back at the phone.
  var f = this.fwd || [0, -1];
  g.rotation.set(0, Math.atan2(-f[0], -f[1]), 0);
  g.visible = true;
  M.landed();
};
RoomView.prototype.end = function() { if (!this.ended) this.session.end().catch(function() {}); };
RoomView.prototype.cleanup = function() {
  if (this.ended) return;
  this.ended = true;
  var self = this, dock = $("x-dock"), pad = $("x-xr-pad");
  this.renderer.setAnimationLoop(null);
  if (this.src) this.src.cancel();
  [dock, $("x-xr-top")].forEach(function(el) { el.removeEventListener("beforexrselect", self.noSelect); });
  pad.removeEventListener("pointerdown", this.onDown); pad.removeEventListener("pointermove", this.onMove);
  pad.removeEventListener("pointerup", this.onUp); pad.removeEventListener("pointercancel", this.onUp);
  this.dockHome.parent.insertBefore(dock, this.dockHome.next);
  this.toastHome.parent.insertBefore($("x-toast"), this.toastHome.next);
  this.overlay.hidden = true;
  this.scene.traverse(function(o) { if (o.geometry) o.geometry.dispose(); });
  this.renderer.dispose();
  this.M.viewEnded();
};
