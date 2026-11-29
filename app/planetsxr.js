/* The solar system walk in the real room or garden: WebXR immersive-ar
 * (Chrome on Android with ARCore). Tap a real table or the floor to put
 * the Sun there; the planets line up away from you (or sit where they are
 * today) at their true distances, lit by the Sun, each with a tall thin
 * beacon and a label so you can find them across a garden. Walk to them:
 * the phone's own position is "you". The dock moves into the AR overlay.
 * Physics and visits: app/planets.js, core/solar.js. */
import * as AR from "../core/index.js";
import { $ } from "./util.js";
import { loadThree } from "./mazexr.js";

var THREE = null;
var BEACON_H = 1.0;          // m: the beacons stand this far above each planet

export function startRoom(M) {
  var overlay = $("w-xr");
  return loadThree().then(function(T) {
    THREE = T;
    overlay.hidden = false;
    return navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test"],
      optionalFeatures: ["dom-overlay"],
      domOverlay: { root: overlay }
    });
  }).then(function(session) {
    return new Walk(M, session, overlay).start();
  }).catch(function(e) { overlay.hidden = true; throw e; });
}

function hitSource(session, opts) {
  return session.requestHitTestSource(Object.assign({ entityTypes: ["plane", "point"] }, opts))
    .catch(function() { return session.requestHitTestSource(opts); });
}

function Walk(M, session, overlay) {
  this.M = M; this.session = session; this.overlay = overlay;
  this.sun = null; this.cam = null; this.fwd = null; this.hit = null;
  this.ended = false; this.labels = {}; this.orbitKey = "";
}

Walk.prototype.start = function() {
  var self = this, M = this.M, session = this.session;
  var r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setPixelRatio(window.devicePixelRatio);
  r.setSize(window.innerWidth, window.innerHeight);
  r.xr.enabled = true;
  r.xr.setReferenceSpaceType("local");
  this.scene = new THREE.Scene();
  this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.005, 800);
  this.build();
  return r.xr.setSession(session).then(function() {
    self.ref = r.xr.getReferenceSpace();
    return session.requestReferenceSpace("viewer");
  }).then(function(viewer) {
    return hitSource(session, { space: viewer });
  }).then(function(src) {
    self.reticleSrc = src;
    var dock = $("w-dock");
    self.dockHome = { parent: dock.parentNode, next: dock.nextSibling };
    $("w-xr-slot").appendChild(dock);
    self.moved = ["w-toast", "w-fact"].map(function(id) {
      var el = $(id), home = { el: el, parent: el.parentNode, next: el.nextSibling };
      self.overlay.appendChild(el);
      return home;
    });
    self.noSelect = function(e) { e.preventDefault(); };
    [dock, $("w-xr-top"), $("w-fact")].forEach(function(el) { el.addEventListener("beforexrselect", self.noSelect); });
    $("w-xr-exit").onclick = function() { self.end(); };
    session.addEventListener("select", function() { self.tap(); });
    session.addEventListener("end", function() { self.cleanup(); });
    r.setAnimationLoop(function(t, frame) { self.frame(t, frame); });
    M.toast("Move the phone slowly so it can see the room", "info");
    return self;
  });
};

Walk.prototype.end = function() { if (!this.ended) this.session.end().catch(function() {}); };

Walk.prototype.cleanup = function() {
  if (this.ended) return;
  this.ended = true;
  var self = this, dock = $("w-dock");
  this.renderer.setAnimationLoop(null);
  if (this.reticleSrc) this.reticleSrc.cancel();
  [dock, $("w-xr-top"), $("w-fact")].forEach(function(el) { el.removeEventListener("beforexrselect", self.noSelect); });
  this.dockHome.parent.insertBefore(dock, this.dockHome.next);
  this.moved.forEach(function(h) { h.parent.insertBefore(h.el, h.next); });
  this.overlay.hidden = true;
  this.scene.traverse(function(o) { if (o.geometry) o.geometry.dispose(); });
  this.renderer.dispose();
  this.M.roomEnded();
};

/* ---------- the scene ---------- */
Walk.prototype.build = function() {
  var S = this.scene, self = this;
  S.add(new THREE.AmbientLight(0xffffff, 0.35));
  this.light = new THREE.PointLight(0xfff4d6, 2.2, 0, 0);
  S.add(this.light);
  var unit = new THREE.SphereGeometry(1, 32, 16);
  this.sunMesh = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ color: 0xfde047 }));
  this.sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfbbf24, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  S.add(this.sunMesh); S.add(this.sunGlow);
  this.planets = {};
  AR.SOLAR_PLANETS.forEach(function(p) {
    var g = new THREE.Group();
    var ball = new THREE.Mesh(unit, new THREE.MeshLambertMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.12 }));
    g.add(ball);
    if (p.id === "saturn") {
      var ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.3, 48), new THREE.MeshBasicMaterial({ color: 0xfde68a, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
      ring.rotation.x = -Math.PI / 2 + 0.47;
      ball.add(ring);
    }
    var beacon = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.45, depthWrite: false }));
    S.add(g); S.add(beacon);
    self.planets[p.id] = { group: g, ball: ball, beacon: beacon };
  });
  this.visitRing = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48), new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
  this.visitRing.rotation.x = -Math.PI / 2;
  S.add(this.visitRing);
  this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.04, 0.055, 32), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
  this.reticle.matrixAutoUpdate = false;
  S.add(this.reticle);
  this.orbits = new THREE.Group();
  S.add(this.orbits);
  [this.sunMesh, this.sunGlow, this.visitRing, this.orbits].forEach(function(o) { o.visible = false; });
  AR.SOLAR_PLANETS.forEach(function(p) { self.planets[p.id].group.visible = false; self.planets[p.id].beacon.visible = false; });
};

/* Orbit circles (Today) or the line of the walk (In a line), on the Sun's level. */
Walk.prototype.syncOrbits = function() {
  var M = this.M, sc = M.scale(), key = [sc.id, M.settings.layout, Math.round(M.dirDeg), this.sun.join(",")].join("|");
  if (key === this.orbitKey) return;
  this.orbitKey = key;
  var G = this.orbits, sun = this.sun;
  G.children.slice().forEach(function(c) { G.remove(c); c.geometry.dispose(); });
  var mat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 });
  if (M.settings.layout === "today") {
    AR.SOLAR_PLANETS.forEach(function(p) {
      var pts = [], r = p.a * sc.auM;
      for (var i = 0; i <= 128; i++) { var a = i / 128 * Math.PI * 2; pts.push(new THREE.Vector3(sun[0] + r * Math.cos(a), sun[1], sun[2] + r * Math.sin(a))); }
      G.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
    });
  } else {
    var far = AR.SOLAR_PLANETS[7].a * sc.auM, d = M.dirDeg * Math.PI / 180;
    G.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(sun[0], sun[1], sun[2]),
      new THREE.Vector3(sun[0] + far * Math.cos(d), sun[1], sun[2] + far * Math.sin(d))]), mat));
  }
};

Walk.prototype.sync = function() {
  var M = this.M, sun = this.sun, self = this, cam = this.cam, on = !!sun;
  [this.sunMesh, this.sunGlow, this.orbits].forEach(function(o) { o.visible = on; });
  if (!on) return;
  var sr = M.sunDrawR();
  this.sunMesh.position.set(sun[0], sun[1], sun[2]); this.sunMesh.scale.setScalar(sr);
  this.sunGlow.position.copy(this.sunMesh.position); this.sunGlow.scale.setScalar(Math.max(0.05, sr * 6));
  this.light.position.copy(this.sunMesh.position);
  this.syncOrbits();
  var next = M.next(), labels = [];
  M.points.forEach(function(q) {
    var P = self.planets[q.id], r = M.drawR(q.id), p = [sun[0] + q.pos[0], sun[1], sun[2] + q.pos[1]];
    var dist = cam ? Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]) : 1;
    P.group.visible = true; P.beacon.visible = true;
    P.group.position.set(p[0], p[1], p[2]); P.ball.scale.setScalar(Math.max(r, 0.0005));
    var bw = 0.003 * Math.max(1, dist / 1.5);          // stays visible far away
    P.beacon.position.set(p[0], p[1] + r + BEACON_H / 2, p[2]); P.beacon.scale.set(bw, BEACON_H, bw);
    var pl = AR.solarPlanet(q.id);
    labels.push({ id: q.id, at: [p[0], p[1] + r + BEACON_H + 0.04 * Math.max(1, dist / 1.5), p[2]], dist: dist,
      text: (M.visited[q.id] ? "✓ " : "") + pl.name + " · " + (dist < 1 ? Math.round(dist * 100) + " cm" : dist.toFixed(1) + " m"), hot: next && next.id === q.id });
  });
  if (next) {
    var q = M.points.filter(function(x) { return x.id === next.id; })[0], vr = AR.visitRadius(M.scale(), next.id);
    this.visitRing.visible = true;
    this.visitRing.position.set(sun[0] + q.pos[0], (M.floorY != null ? M.floorY : sun[1]) + 0.005, sun[2] + q.pos[1]);
    this.visitRing.scale.setScalar(vr);
  } else this.visitRing.visible = false;
  this.syncLabels(labels);
};

Walk.prototype.syncLabels = function(list) {
  var self = this;
  list.forEach(function(l) {
    var sp = self.labels[l.id];
    if (!sp) {
      var cv = document.createElement("canvas"); cv.width = 512; cv.height = 112;
      sp = self.labels[l.id] = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true }));
      sp.userData.cv = cv; sp.userData.text = "";
      self.scene.add(sp);
    }
    var key = l.text + (l.hot ? "*" : "");
    if (sp.userData.text !== key) {
      var c = sp.userData.cv, ctx = c.getContext("2d");
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = l.hot ? "rgba(22,101,52,0.85)" : "rgba(0,0,0,0.6)";
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(4, 8, 504, 96, 40); else ctx.rect(4, 8, 504, 96); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "700 50px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(l.text, 256, 58);
      sp.material.map.needsUpdate = true;
      sp.userData.text = key;
    }
    var s = 0.05 * Math.max(0.6, l.dist / 1.2);          // about the same size on screen, near or far
    sp.scale.set(s * 4.57, s, 1);
    sp.position.set(l.at[0], l.at[1], l.at[2]);
    sp.visible = true;
  });
};

/* ---------- every frame ---------- */
Walk.prototype.frame = function(t, frame) {
  if (!frame) return;
  var M = this.M;
  var vp = frame.getViewerPose(this.ref);
  if (vp) {
    var m = vp.transform.matrix;
    this.cam = [m[12], m[13], m[14]];
    var f = [-m[8], -m[10]], fl = Math.hypot(f[0], f[1]) || 1;
    this.fwd = [f[0] / fl, f[1] / fl];
  }
  var hits = this.reticleSrc ? frame.getHitTestResults(this.reticleSrc) : [];
  this.hit = null;
  if (hits.length) {
    var pose = hits[0].getPose(this.ref);
    if (pose) {
      var pm = pose.transform.matrix;
      this.hit = { pos: [pm[12], pm[13], pm[14]], up: pm[5] };
      this.reticle.matrix.fromArray(pm);
      if (pm[5] > 0.9 && (M.floorY == null || pm[13] < M.floorY)) M.floorY = pm[13];
    }
  }
  this.reticle.visible = !!this.hit && M.placing;
  var you = this.sun && this.cam ? [this.cam[0] - this.sun[0], this.cam[2] - this.sun[2]] : null;
  M.tick(t, you);
  M.readouts(this.fwd);
  this.sync();
  this.renderer.render(this.scene, this.camera);
};

Walk.prototype.tap = function() {
  var M = this.M;
  if (!M.placing) return;
  if (!this.hit) { M.toast("Point at a table or the floor first (wait for the yellow ring)", "warn"); return; }
  if (this.hit.up < 0.7) { M.toast("The Sun needs a flat surface: a table or the floor", "warn"); return; }
  var sr = M.sunDrawR();
  this.sun = [this.hit.pos[0], this.hit.pos[1] + sr, this.hit.pos[2]];
  this.orbitKey = "";
  M.placeSun(this.fwd || [1, 0]);
};

/* A soft round glow for the Sun. */
function glowTexture() {
  var c = document.createElement("canvas"); c.width = c.height = 128;
  var ctx = c.getContext("2d"), g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,220,120,0.6)"); g.addColorStop(1, "rgba(255,200,80,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* For tests: build the scene with the Sun at the origin and draw it once from a fixed camera, without AR. */
export function previewWalk(M, canvas) {
  return loadThree().then(function(T) {
    THREE = T;
    var w = new Walk(M, null, null);
    w.renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    w.camera = new THREE.PerspectiveCamera(70, canvas.width / canvas.height, 0.005, 800);
    w.camera.position.set(-0.6, 1.4, 1.2); w.camera.lookAt(1, 0.75, 0);
    w.scene = new THREE.Scene();
    w.build();
    w.sun = [0, 0.75, 0]; w.cam = [-0.6, 1.4, 1.2];
    M.tick(performance.now(), [w.cam[0], w.cam[2]]);
    w.sync();
    w.renderer.render(w.scene, w.camera);
    var n = 0, labels = 0;
    w.scene.traverse(function(o) { if (o.isMesh && o.visible) n++; if (o.isSprite && o.visible && o.userData.cv) labels++; });
    w.renderer.dispose();
    return { meshes: n, labels: labels };
  });
}
