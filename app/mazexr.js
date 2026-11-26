/* The laser maze in the real room: WebXR immersive-ar (Chrome on Android
 * with ARCore). The phone finds walls, floors and tables (hit tests, in
 * real metres); a dot shows where you're pointing. Tap to stick the laser
 * and the detector on real walls, to stand a mirror in the beam, to put
 * the tank on a real table, or to lay the fiber across the floor. The
 * beam also stops on real surfaces the phone has found: each leg of the
 * beam has its own hit test along it.
 *
 * Drawn with three.js (loaded the first time, then cached for offline).
 * The screen's dock (status, readouts, buttons) moves into the AR overlay
 * while the session runs. Physics and stages: app/maze.js, core/maze.js. */
import * as AR from "../core/index.js";
import { $ } from "./util.js";

export var THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js";
var V = AR.vec;
var THREE = null;
var SNAP_RAY = 0.25;        // pointing this close to the beam picks a spot on it (m)
var MAX_RAYS = 14;          // hit tests along the beam, at most

export function loadThree() {
  return THREE ? Promise.resolve(THREE) : import(THREE_URL).then(function(m) { THREE = m; return m; });
}

export function startRoom(M) {
  var overlay = $("z-xr");
  return loadThree().then(function() {
    overlay.hidden = false;
    return navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test"],
      optionalFeatures: ["dom-overlay"],
      domOverlay: { root: overlay }
    });
  }).then(function(session) {
    return new Room(M, session, overlay).start();
  }).catch(function(e) { overlay.hidden = true; throw e; });
}

/* A hit-test source, asking for planes and feature points where the browser can. */
function hitSource(session, opts) {
  return session.requestHitTestSource(Object.assign({ entityTypes: ["plane", "point"] }, opts))
    .catch(function() { return session.requestHitTestSource(opts); });
}
var v3 = function(p) { return new THREE.Vector3(p[0], p[1], p[2]); };
var UP = [0, 1, 0];

/* Closest approach of a ray (o + s·u, s ≥ 0) to a segment a–b. */
function rayToSeg(o, u, a, b) {
  var v = V.sub(b, a), w0 = V.sub(o, a);
  var A = V.dot(u, u), B = V.dot(u, v), C = V.dot(v, v), D = V.dot(u, w0), E = V.dot(v, w0);
  var den = A * C - B * B, s, t;
  if (den < 1e-9) { s = 0; t = C > 0 ? E / C : 0; }
  else { s = (B * E - C * D) / den; t = (A * E - B * D) / den; }
  t = Math.max(0, Math.min(1, t));
  s = Math.max(0, V.dot(V.sub(V.add(a, V.scale(v, t)), o), u) / A);
  var p = V.add(o, V.scale(u, s)), q = V.add(a, V.scale(v, t));
  return { d: V.dist(p, q), q: q, s: s, dir: V.norm(v) };
}
function rayToPoint(o, u, p) {
  var s = V.dot(V.sub(p, o), u);
  return s <= 0 ? Infinity : V.dist(V.add(o, V.scale(u, s)), p);
}

function Room(M, session, overlay) {
  this.M = M; this.session = session; this.overlay = overlay;
  this.hit = null; this.cam = null; this.fwd = null;
  this.rays = {}; this.made = 0; this.madeAt = 0;
  this.meshes = {}; this.target = null;
  this.ended = false;
}

Room.prototype.start = function() {
  var self = this, M = this.M, session = this.session;
  var r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setPixelRatio(window.devicePixelRatio);
  r.setSize(window.innerWidth, window.innerHeight);
  r.xr.enabled = true;
  r.xr.setReferenceSpaceType("local");
  this.scene = new THREE.Scene();
  this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 50);
  this.build();
  return r.xr.setSession(session).then(function() {
    self.ref = r.xr.getReferenceSpace();
    return session.requestReferenceSpace("viewer");
  }).then(function(viewer) {
    self.viewer = viewer;
    return hitSource(session, { space: viewer });
  }).then(function(src) {
    self.reticleSrc = src;
    // The dock (status, readouts, buttons) goes into the AR overlay.
    var dock = $("z-dock");
    self.dockHome = { parent: dock.parentNode, next: dock.nextSibling };
    $("z-xr-slot").appendChild(dock);
    var toast = $("z-toast");
    self.toastHome = { parent: toast.parentNode, next: toast.nextSibling };
    self.overlay.appendChild(toast);
    self.noSelect = function(e) { e.preventDefault(); };
    [dock, $("z-xr-top")].forEach(function(el) { el.addEventListener("beforexrselect", self.noSelect); });
    $("z-xr-exit").onclick = function() { self.end(); };
    session.addEventListener("select", function() { self.tap(); });
    session.addEventListener("end", function() { self.cleanup(); });
    r.setAnimationLoop(function(t, frame) { self.frame(t, frame); });
    M.toast("Move the phone slowly so it can see the room", "info");
    return self;
  });
};

Room.prototype.end = function() {
  if (!this.ended) this.session.end().catch(function() {});
};

Room.prototype.cleanup = function() {
  if (this.ended) return;
  this.ended = true;
  var self = this;
  this.renderer.setAnimationLoop(null);
  Object.keys(this.rays).forEach(function(k) { var r = self.rays[k]; if (r.src) r.src.cancel(); });
  if (this.reticleSrc) this.reticleSrc.cancel();
  var dock = $("z-dock");
  [dock, $("z-xr-top")].forEach(function(el) { el.removeEventListener("beforexrselect", self.noSelect); });
  this.dockHome.parent.insertBefore(dock, this.dockHome.next);
  this.toastHome.parent.insertBefore($("z-toast"), this.toastHome.next);
  this.overlay.hidden = true;
  this.scene.traverse(function(o) { if (o.geometry) o.geometry.dispose(); });
  this.renderer.dispose();
  this.M.roomEnded();
};

/* ---------- the beam's own hit tests (it stops on real surfaces) ---------- */
Room.prototype.realHit = function(o, d) {
  var key = o.map(function(x) { return Math.round(x * 50); }).join(",") + "|" + d.map(function(x) { return Math.round(x * 300); }).join(",");
  var r = this.rays[key], now = performance.now(), self = this;
  if (!r) {
    // Not too many at once, and not too fast while a mirror is turning.
    if (Object.keys(this.rays).length >= MAX_RAYS || now - this.madeAt < 120) return null;
    this.madeAt = now;
    r = this.rays[key] = { o: o, d: d, src: null, dist: null, used: now };
    hitSource(this.session, {
      space: this.ref,
      offsetRay: new XRRay({ x: o[0], y: o[1], z: o[2], w: 1 }, { x: d[0], y: d[1], z: d[2], w: 0 })
    }).then(function(src) {
      if (self.ended || !self.rays[key]) { src.cancel(); return; }
      r.src = src;
    }, function() { r.failed = true; });
  }
  r.used = now;
  return r.dist;
};
Room.prototype.updateRays = function(frame, now) {
  var self = this;
  Object.keys(this.rays).forEach(function(k) {
    var r = self.rays[k];
    if (now - r.used > 1500) { if (r.src) r.src.cancel(); delete self.rays[k]; return; }
    if (!r.src) return;
    var hits = frame.getHitTestResults(r.src), best = null;
    for (var i = 0; i < hits.length; i++) {
      var pose = hits[i].getPose(self.ref);
      if (!pose) continue;
      var p = pose.transform.position, t = V.dot(V.sub([p.x, p.y, p.z], r.o), r.d);
      if (t > 0.03 && (best == null || t < best)) best = t;
    }
    r.dist = best;
  });
};

/* ---------- every frame ---------- */
Room.prototype.frame = function(t, frame) {
  if (!frame) return;
  var M = this.M, now = performance.now();
  var vp = frame.getViewerPose(this.ref);
  if (vp) {
    var m = vp.transform.matrix;
    this.cam = [m[12], m[13], m[14]];
    this.fwd = V.norm([-m[8], -m[9], -m[10]]);
  }
  // Where the dot is.
  var hits = this.reticleSrc ? frame.getHitTestResults(this.reticleSrc) : [];
  this.hit = null;
  if (hits.length) {
    var pose = hits[0].getPose(this.ref);
    if (pose) {
      var pm = pose.transform.matrix;
      this.hit = { pos: [pm[12], pm[13], pm[14]], normal: V.norm([pm[4], pm[5], pm[6]]), matrix: pm };
      if (this.hit.normal[1] > 0.9 && (M.floorY == null || this.hit.pos[1] < M.floorY)) { M.floorY = this.hit.pos[1]; M.hint(); }
    }
  }
  this.updateRays(frame, now);
  var self = this;
  M.evaluate(function(o, d) { return self.realHit(o, d); });
  this.findTarget();
  this.sync();
  this.renderer.render(this.scene, this.camera);
};

/* What the middle of the screen points at: a thing already placed (to select it). */
Room.prototype.findTarget = function() {
  var w = this.M.world, best = null, bestD = 0.16, o = this.cam, u = this.fwd;
  if (!o) { this.target = null; return; }
  var test = function(kind, id, p) { var d = rayToPoint(o, u, p); if (d < bestD) { bestD = d; best = { kind: kind, id: id }; } };
  w.mirrors.forEach(function(m) { test("mirror", m.id, m.pos); });
  if (w.blockers[0]) { var b = w.blockers[0]; test("blocker", b.id, [b.center[0], b.center[1] + b.half[1], b.center[2]]); }
  if (w.tanks[0]) test("tank", "tank", w.tanks[0].center);
  if (w.fibers[0]) test("fiber", "fiber", w.fibers[0].points[0]);
  this.target = best;
};
/* The point on the beam nearest the middle of the screen. */
Room.prototype.beamAtRay = function() {
  var res = this.M.res, best = null, o = this.cam, u = this.fwd;
  if (!res || !o) return null;
  res.segments.forEach(function(s) {
    if (s.medium !== "air") return;
    var c = rayToSeg(o, u, s.a, s.b);
    if (!best || c.d < best.d) best = c;
  });
  return best && best.d < SNAP_RAY ? best : null;
};
/* Horizontal direction from p toward the phone. */
Room.prototype.towardMe = function(p) {
  var v = V.sub(this.cam || [0, 0, 0], p);
  v[1] = 0;
  return V.len(v) > 1e-6 ? V.norm(v) : [0, 0, 1];
};

/* ---------- a tap on the screen ---------- */
Room.prototype.tap = function() {
  var M = this.M, h = this.hit, step = M.step(), w = M.world;
  if (this.target && step !== "furniture") {
    M.sel = this.target; M.renderTools();
    M.toast("Selected: " + ({ mirror: "mirror", blocker: "furniture", tank: "tank", fiber: "fiber" })[this.target.kind], "info");
    return;
  }
  var onBeam = this.beamAtRay();
  if (step === "mirrors" && onBeam) {
    var mm = M.addMirror(onBeam.q, V.norm(V.add(V.scale(onBeam.dir, -1), this.towardMe(onBeam.q))));
    mm.base = h && h.normal[1] > 0.8 && h.pos[1] < onBeam.q[1] ? h.pos[1] : null;
    mm.baseXZ = mm.base != null ? [onBeam.q[0], onBeam.q[2]] : null;
    return;
  }
  if (step === "fiber" && !w.fibers[0]) {
    if (!onBeam) { M.toast("Point right at the beam to start the fiber there.", "info"); return; }
    M.setFiber([onBeam.q], false);
    return;
  }
  if (!h) { M.toast("Move the phone slowly until the dot sits on a surface.", "info"); return; }
  var n = h.normal, wall = Math.abs(n[1]) < 0.5, flat = n[1] > 0.8;
  var horiz = V.norm([n[0], 0, n[2]]);
  if (step === "laser" || step === "detector") {
    if (!wall) { M.toast("Point at a wall: the dot stands up on walls.", "info"); return; }
    if (step === "laser") M.placeLaser(V.add(h.pos, V.scale(horiz, 0.03)), horiz);
    else M.placeDetector(V.add(h.pos, V.scale(horiz, 0.02)), horiz);
    return;
  }
  var yaw = Math.atan2(this.towardMe(h.pos)[0], this.towardMe(h.pos)[2]) * 180 / Math.PI;
  if (step === "furniture") {
    if (!flat) { M.toast("Point at the flat top of the furniture.", "info"); return; }
    if (M.floorY == null || h.pos[1] - M.floorY < 0.15) { M.toast("That's the floor. Point at the top of the furniture.", "info"); return; }
    var top = h.pos[1], bottom = M.floorY;
    M.addBlocker({ center: [h.pos[0], (top + bottom) / 2, h.pos[2]], half: [0.45, (top - bottom) / 2, 0.3], yaw: yaw });
    return;
  }
  if (step === "tank") {
    if (!flat) { M.toast("Point at the flat top of a table.", "info"); return; }
    M.placeTank(h.pos, yaw, false);
    return;
  }
  if (step === "mirrors") {
    // Not on the beam: stand it on the floor or table, or hang it on the wall.
    var pos = wall ? V.add(h.pos, V.scale(horiz, 0.13)) : V.add(h.pos, [0, 0.3, 0]);
    var m2 = M.addMirror(pos, this.towardMe(pos));
    m2.base = flat ? h.pos[1] : null;
    m2.baseXZ = flat ? [pos[0], pos[2]] : null;
    M.toast("Tip: point at the beam itself to put the mirror right in it.", "info");
    return;
  }
  if (step === "fiber") {
    var f = w.fibers[0];
    if (M.fiberDone) { M.toast("The fiber is done. Undo to change its end.", "info"); return; }
    var p = V.add(h.pos, V.scale(n, 0.03));
    var tail = M.fiberEnd(p, 0.45);
    M.setFiber(tail ? f.points.concat(tail) : f.points.concat([p]), !!tail);
  }
};

/* ---------- the 3D scene ---------- */
Room.prototype.build = function() {
  var S = this.scene, mat = this.mat = {
    dark: new THREE.MeshBasicMaterial({ color: 0x2b2f3a }),
    red: new THREE.MeshBasicMaterial({ color: 0xff4d4d }),
    detOff: new THREE.MeshBasicMaterial({ color: 0x64748b }),
    detOn: new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
    cone: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }),
    coneOn: new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
    mirror: new THREE.MeshBasicMaterial({ color: 0xdde6f0, side: THREE.DoubleSide }),
    mirrorSel: new THREE.MeshBasicMaterial({ color: 0xfff1c2, side: THREE.DoubleSide }),
    frame: new THREE.MeshBasicMaterial({ color: 0x334155, side: THREE.DoubleSide }),
    stand: new THREE.MeshBasicMaterial({ color: 0x94a3b8 }),
    furn: new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.18, depthWrite: false }),
    furnEdge: new THREE.LineBasicMaterial({ color: 0xf59e0b }),
    water: new THREE.MeshBasicMaterial({ color: 0x288cff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
    waterEdge: new THREE.LineBasicMaterial({ color: 0xc8e6ff }),
    coin: new THREE.MeshBasicMaterial({ color: 0xeab308 }),
    coinOn: new THREE.MeshBasicMaterial({ color: 0xfde047 }),
    fiber: new THREE.MeshBasicMaterial({ color: 0xdce6ff, transparent: true, opacity: 0.35, depthWrite: false }),
    fiberLit: new THREE.MeshBasicMaterial({ color: 0xff5a5a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    beam: new THREE.MeshBasicMaterial({ color: 0xff4646, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }),
    normal: new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.03, gapSize: 0.02, transparent: true, opacity: 0.8 }),
    ghost: new THREE.LineDashedMaterial({ color: 0xff7878, dashSize: 0.02, gapSize: 0.02, transparent: true, opacity: 0.7 }),
    ring: new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    target: new THREE.MeshBasicMaterial({ color: 0xf5a524, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
  };
  // The dot (a ring lying on the surface).
  var ring = new THREE.RingGeometry(0.035, 0.05, 32).rotateX(-Math.PI / 2);
  this.reticle = new THREE.Mesh(ring, mat.ring);
  this.reticle.matrixAutoUpdate = false;
  S.add(this.reticle);
  // A ring round the thing you're pointing at (tap to select it).
  this.targetRing = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.19, 40), mat.target);
  S.add(this.targetRing);
  this.beams = []; this.lines = []; this.labels = [];
  this.unitCyl = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
  this.endDot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), mat.red);
  S.add(this.endDot);
};

/* Point an object's +z along dir (keeping it upright where it can). */
function face(obj, pos, dir) {
  obj.position.set(pos[0], pos[1], pos[2]);
  var q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), v3(V.norm(dir)));
  obj.quaternion.copy(q);
}

Room.prototype.get = function(key, make) {
  var m = this.meshes[key];
  if (!m) { m = this.meshes[key] = make(); m.userData.key = key; this.scene.add(m); }
  m.userData.seen = true;
  return m;
};

Room.prototype.sync = function() {
  var M = this.M, w = M.world, res = M.res, mat = this.mat, self = this;
  Object.keys(this.meshes).forEach(function(k) { self.meshes[k].userData.seen = false; });
  // The dot.
  this.reticle.visible = !!this.hit;
  if (this.hit) this.reticle.matrix.fromArray(this.hit.matrix);
  // Laser.
  if (w.laser) {
    var L = this.get("laser", function() {
      var g = new THREE.Group();
      var body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.16), mat.dark); body.position.z = -0.08; g.add(body);
      var tip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 16).rotateX(Math.PI / 2), mat.red); tip.position.z = 0.003; g.add(tip);
      return g;
    });
    face(L, w.laser.pos, w.laser.dir);
  }
  // Detector (or the coin).
  var det = w.detector;
  if (det && det.coin) {
    var C = this.get("coin", function() { return new THREE.Mesh(new THREE.CylinderGeometry(det.radius, det.radius, 0.004, 24), mat.coin); });
    C.position.set(det.pos[0], det.pos[1], det.pos[2]);
    C.material = res && res.reached ? mat.coinOn : mat.coin;
  } else if (det) {
    var D = this.get("detector", function() {
      var g = new THREE.Group();
      var box = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.03), mat.dark); box.position.z = -0.015; g.add(box);
      var faceM = new THREE.Mesh(new THREE.CircleGeometry(det.radius, 32), mat.detOff); faceM.position.z = 0.001; g.add(faceM);
      var len = 0.3, cone = new THREE.Mesh(new THREE.ConeGeometry(Math.tan(det.coneDeg * Math.PI / 180) * len, len, 32, 1, true).rotateX(-Math.PI / 2), mat.cone);
      cone.position.z = len / 2; g.add(cone);
      g.userData.face = faceM; g.userData.cone = cone;
      return g;
    });
    face(D, det.pos, det.normal);
    var lit = res && res.reached;
    D.userData.face.material = lit ? mat.detOn : mat.detOff;
    D.userData.cone.material = lit ? mat.coneOn : mat.cone;
  }
  // Mirrors, on stands.
  w.mirrors.forEach(function(m) {
    var G = self.get("mirror:" + m.id, function() {
      var g = new THREE.Group();
      var back = new THREE.Mesh(new THREE.CircleGeometry(m.radius + 0.012, 40), mat.frame); back.position.z = -0.004; g.add(back);
      var glass = new THREE.Mesh(new THREE.CircleGeometry(m.radius, 40), mat.mirror); g.add(glass);
      var stand = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 8), mat.stand);
      self.scene.add(stand);
      g.userData.glass = glass; g.userData.stand = stand;
      return g;
    });
    face(G, m.pos, m.normal);
    G.userData.glass.material = M.sel && M.sel.id === m.id ? mat.mirrorSel : mat.mirror;
    var st = G.userData.stand;
    st.visible = m.base != null && m.pos[1] - m.base > 0.02;
    if (st.visible) { var hgt = m.pos[1] - m.base - m.radius * 0.5; st.scale.set(1, Math.max(0.01, hgt), 1); st.position.set(m.pos[0], m.base + hgt / 2, m.pos[2]); }
  });
  // Furniture.
  w.blockers.forEach(function(b) {
    var B = self.get("blocker:" + b.id + ":" + b.half.join(","), function() {
      var geo = new THREE.BoxGeometry(2 * b.half[0], 2 * b.half[1], 2 * b.half[2]);
      var g = new THREE.Mesh(geo, mat.furn);
      g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), mat.furnEdge));
      return g;
    });
    B.position.set(b.center[0], b.center[1], b.center[2]);
    B.rotation.set(0, (b.yaw || 0) * Math.PI / 180, 0);
  });
  // The tank.
  w.tanks.forEach(function(tk) {
    var T = self.get("tank", function() {
      var geo = new THREE.BoxGeometry(2 * tk.half[0], 2 * tk.half[1], 2 * tk.half[2]);
      var g = new THREE.Mesh(geo, mat.water);
      g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), mat.waterEdge));
      return g;
    });
    T.position.set(tk.center[0], tk.center[1], tk.center[2]);
    T.rotation.set(0, (tk.yaw || 0) * Math.PI / 180, 0);
  });
  // The fiber: rebuilt when its points or how far it's lit change.
  var f = w.fibers[0], fe = res && res.events.filter(function(e) { return e.type === "fiber"; })[0];
  if (f && f.points.length > 1) {
    var curve = AR.fiberCurve(f.points), lit = fe ? fe.lit : 0;
    var fkey = "fiber:" + f.points.length + ":" + f.points[f.points.length - 1].map(function(x) { return x.toFixed(3); }).join(",") + ":" + lit;
    this.get(fkey, function() {
      var g = new THREE.Group(), tube = function(pts, r, m) {
        var c = new THREE.CatmullRomCurve3(pts.map(v3));
        return new THREE.Mesh(new THREE.TubeGeometry(c, Math.max(8, pts.length * 2), r, 10, false), m);
      };
      g.add(tube(curve, AR.FIBER.radius, mat.fiber));
      if (lit > 1) g.add(tube(curve.slice(0, lit + 1), AR.FIBER.radius * 0.8, mat.fiberLit));
      return g;
    });
  }
  // Drop what's gone.
  Object.keys(this.meshes).forEach(function(k) {
    var o = self.meshes[k];
    if (o.userData.seen) return;
    self.scene.remove(o);
    if (o.userData.stand) self.scene.remove(o.userData.stand);
    o.traverse(function(x) { if (x.geometry) x.geometry.dispose(); });
    delete self.meshes[k];
  });
  this.syncBeams(res);
  // The selection ring round what the middle of the screen points at.
  var tg = this.target, tp = null;
  if (tg) {
    if (tg.kind === "mirror") { var mm = w.mirrors.filter(function(m) { return m.id === tg.id; })[0]; tp = mm && mm.pos; }
    else if (tg.kind === "blocker" && w.blockers[0]) { var b0 = w.blockers[0]; tp = [b0.center[0], b0.center[1] + b0.half[1], b0.center[2]]; }
    else if (tg.kind === "tank" && w.tanks[0]) tp = w.tanks[0].center;
    else if (tg.kind === "fiber" && f) tp = f.points[0];
  }
  this.targetRing.visible = !!tp;
  if (tp) face(this.targetRing, tp, V.sub(this.cam, tp));
};

Room.prototype.syncBeams = function(res) {
  var S = this.scene, mat = this.mat, self = this, i = 0, li = 0;
  var segs = res ? res.segments.filter(function(s) { return s.medium !== "fiber"; }) : [];
  var glints = res ? res.glints.filter(function(g) { return g.power > 0.005; }).map(function(g) {
    return { a: g.a, b: V.add(g.a, V.scale(g.dir, 0.4)), power: Math.min(0.5, 0.15 + g.power * 3) };
  }) : [];
  segs.concat(glints).forEach(function(s) {
    if (!self.beams[i]) {
      var core = new THREE.Mesh(self.unitCyl, mat.beam.clone()), glow = new THREE.Mesh(self.unitCyl, mat.glow.clone());
      S.add(core); S.add(glow);
      self.beams[i] = { core: core, glow: glow };
    }
    var bm = self.beams[i++], a = s.a, b = s.b, L = V.dist(a, b), dir = V.norm(V.sub(b, a));
    var q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v3(dir));
    var mid = V.scale(V.add(a, b), 0.5), pw = Math.max(0.25, s.power);
    [[bm.core, 0.003, pw], [bm.glow, 0.011, 0.3 * pw]].forEach(function(x) {
      x[0].visible = L > 1e-4;
      x[0].position.set(mid[0], mid[1], mid[2]); x[0].quaternion.copy(q); x[0].scale.set(x[1], L, x[1]);
      x[0].material.opacity = x[2];
    });
  });
  for (; i < this.beams.length; i++) { this.beams[i].core.visible = false; this.beams[i].glow.visible = false; }
  this.endDot.visible = !!res;
  if (res) this.endDot.position.set(res.end.point[0], res.end.point[1], res.end.point[2]);
  // Dashed normals where the light bounces or bends, with the angles; and,
  // going into water, where it would have gone without the bend.
  var line = function(a, b, m) {
    if (!self.lines[li]) { self.lines[li] = new THREE.Line(new THREE.BufferGeometry(), m); S.add(self.lines[li]); }
    var ln = self.lines[li++];
    ln.material = m; ln.visible = true;
    ln.geometry.setFromPoints([v3(a), v3(b)]);
    ln.computeLineDistances();
  };
  var labels = [];
  (res ? res.events : []).forEach(function(e) {
    if (e.type === "fiber") return;
    line(V.add(e.point, V.scale(e.normal, -0.2)), V.add(e.point, V.scale(e.normal, 0.2)), mat.normal);
    labels.push({ at: V.add(e.point, V.add(V.scale(e.normal, 0.12), [0, 0.07, 0])),
      text: e.type === "mirror" ? Math.round(e.inDeg) + "° · " + Math.round(e.outDeg) + "°" : e.trapped ? "trapped" : Math.round(e.inDeg) + "° → " + Math.round(e.outDeg) + "°" });
    if (e.type === "refract" && e.n1 === 1) {
      var seg = res.segments.filter(function(s) { return V.dist(s.b, e.point) < 1e-6; })[0];
      if (seg) line(e.point, V.add(e.point, V.scale(V.norm(V.sub(seg.b, seg.a)), 0.3)), mat.ghost);
    }
  });
  for (; li < this.lines.length; li++) this.lines[li].visible = false;
  this.syncLabels(labels);
};

/* Small text tags in the room (the angles). */
Room.prototype.syncLabels = function(list) {
  var self = this;
  list.forEach(function(l, i) {
    var sp = self.labels[i];
    if (!sp) {
      var cv = document.createElement("canvas"); cv.width = 256; cv.height = 96;
      var tex = new THREE.CanvasTexture(cv);
      sp = self.labels[i] = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      sp.scale.set(0.16, 0.06, 1);
      sp.userData.cv = cv; sp.userData.text = "";
      self.scene.add(sp);
    }
    if (sp.userData.text !== l.text) {
      var c = sp.userData.cv, ctx = c.getContext("2d");
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(4, 8, 248, 80, 30) : ctx.rect(4, 8, 248, 80); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "700 52px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(l.text, 128, 50);
      sp.material.map.needsUpdate = true;
      sp.userData.text = l.text;
    }
    sp.visible = true;
    sp.position.set(l.at[0], l.at[1], l.at[2]);
  });
  for (var i = list.length; i < this.labels.length; i++) this.labels[i].visible = false;
};

/* For tests: build the scene for the current world and draw it once from
 * a fixed camera, without AR (checks that three.js loads and the scene builds). */
export function previewRoom(M, canvas) {
  return loadThree().then(function() {
    var room = new Room(M, null, null);
    room.renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    room.scene = new THREE.Scene();
    room.camera = new THREE.PerspectiveCamera(70, canvas.width / canvas.height, 0.01, 50);
    room.camera.position.set(0, 1.6, 3); room.camera.lookAt(0, 1, 0);
    room.cam = [0, 1.6, 3]; room.fwd = V.norm([0, -0.6, -3]);
    room.build();
    M.evaluate(null);
    room.findTarget();
    room.sync();
    room.renderer.render(room.scene, room.camera);
    var n = 0;
    room.scene.traverse(function(o) { if (o.isMesh && o.visible) n++; });
    room.renderer.dispose();
    return { meshes: n, beams: room.beams.filter(function(b) { return b.core.visible; }).length };
  });
}
