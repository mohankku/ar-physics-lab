/* Draws Archimedes' tombstone experiment (app/archimedes.js: scene()) with
 * three.js: glass cone, sphere and cylinder with water at its true level,
 * taps, the pouring stream, the solid ball, the spill and its puddle, and
 * at the end the tombstone with the sphere-in-cylinder carved on it.
 * On the screen (drag to look round, pinch or ctrl + scroll to zoom) or in AR on a real
 * table (WebXR immersive-ar, Chrome on Android). Metres: x right, y up,
 * z toward you. */
import { $ } from "./util.js";
import { loadThree } from "./mazexr.js";
import * as AR from "../core/index.js";

var THREE = null;

/* Glass: faintly tinted, and bright at its outline where the surface turns
 * away from you, as real glass catches the light there. Without the edge
 * glow it disappears against a real table in AR. */
function glassMat() {
  var m = new THREE.MeshStandardMaterial({ color: 0xcdeeff, emissive: 0x0b3954, transparent: true, opacity: 0.26, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
  m.onBeforeCompile = function(sh) {
    sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>",
      "float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);\n" +
      "gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.9, 0.97, 1.0), fres * 0.9);\n" +
      "gl_FragColor.a = max(gl_FragColor.a, min(0.9, fres * 1.15));\n#include <dithering_fragment>");
  };
  return m;
}
function rimMat() { return new THREE.MeshStandardMaterial({ color: 0xf0fbff, emissive: 0x9adcff, emissiveIntensity: 0.55, roughness: 0.2 }); }
function dimMat() { return new THREE.MeshBasicMaterial({ color: 0xfbbf24 }); }
function waterMat(side) { return new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, roughness: 0.15, metalness: 0, side: side || THREE.FrontSide }); }

function Scene3(T) {
  THREE = T;
  this.group = new THREE.Group();
  this.r = 0; this.parts = {}; this.levels = {};
  var g = this.group;
  g.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.2));
  var sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(0.4, 1, 0.6); g.add(sun);
  var tube = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
  this.streamMesh = new THREE.Mesh(tube, waterMat()); this.streamMesh.visible = false; g.add(this.streamMesh);
  this.shell = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), waterMat(THREE.DoubleSide)); this.shell.visible = false; g.add(this.shell);
  this.puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5, roughness: 0.1 }));
  this.puddle.rotation.x = -Math.PI / 2; this.puddle.position.y = 0.0008; this.puddle.visible = false; g.add(this.puddle);
  this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._up = new THREE.Vector3(0, 1, 0);
}
/* Build the vessels, ball, taps, labels and tombstone for radius r. */
Scene3.prototype.build = function(s) {
  var r = s.r, self = this, g = this.group;
  Object.keys(this.parts).forEach(function(k) { g.remove(self.parts[k]); self.parts[k].traverse(function(o) { if (o.geometry) o.geometry.dispose(); }); });
  this.parts = {}; this.levels = {}; this.r = r;
  s.vessels.forEach(function(v) {
    var grp = new THREE.Group(), body;
    if (v.kind === "cone") { body = new THREE.Mesh(new THREE.ConeGeometry(r, 2 * r, 48, 1, true), glassMat()); body.rotation.x = Math.PI; }
    else if (v.kind === "sphere") body = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32, 0, Math.PI * 2, 0.24, Math.PI - 0.24), glassMat());
    else {
      body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 2 * r, 48, 1, true), glassMat());
      var floor = new THREE.Mesh(new THREE.CircleGeometry(r, 48), glassMat()); floor.rotation.x = -Math.PI / 2; floor.position.y = -r; grp.add(floor);
    }
    grp.add(body);
    var rimR = v.kind === "sphere" ? r * Math.sin(0.24) : r, rimY = v.kind === "sphere" ? r * Math.cos(0.24) : r;
    var rim = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.0018, 8, 48), rimMat());
    rim.rotation.x = Math.PI / 2; rim.position.y = rimY; grp.add(rim);
    if (v.kind === "cylinder") { var base = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0018, 8, 48), rimMat()); base.rotation.x = Math.PI / 2; base.position.y = -r; grp.add(base); }
    var dims = measures(v.kind, r); grp.add(dims);
    var water = new THREE.Mesh(new THREE.BufferGeometry(), waterMat()); water.position.y = -r; grp.add(water);
    grp.userData = { water: water, kind: v.kind, dims: dims };
    g.add(grp); self.parts[v.kind] = grp;
    // A stand: the cone rests in a ring on three legs; the sphere in a little ring.
    var stand = new THREE.Group(), metal = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.35 });
    if (v.kind !== "cylinder") {
      var ry = v.kind === "cone" ? r : 0.12 * r, rr = v.kind === "cone" ? r / 2 + 0.002 : Math.sqrt(ry * (2 * r - ry)) + 0.002;
      var ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.0018, 8, 40), metal); ring.rotation.x = Math.PI / 2; ring.position.y = ry; stand.add(ring);
      if (v.kind === "cone") for (var i = 0; i < 3; i++) {
        var a = i * Math.PI * 2 / 3, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, ry, 6), metal);
        leg.position.set(rr * Math.cos(a), ry / 2, rr * Math.sin(a)); stand.add(leg);
      }
      stand.position.set(v.homeX, 0, 0);
      g.add(stand); self.parts[v.kind + "-stand"] = stand;
    }
    var lab = label(v.label);
    lab.scale.set(0.024 * lab.userData.aspect, 0.024, 1); lab.position.set(v.homeX, 0.012, r + 0.05);
    lab.material.depthTest = true;
    g.add(lab); self.parts[v.kind + "-label"] = lab;
  });
  // Taps: a post at the back, an arm over each vessel, a nozzle.
  var taps = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.25 });
  s.vessels.forEach(function(v) {
    var top = 2 * r + 0.075, back = -r - 0.035;
    var post = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, top + 0.01, 10), steel); post.position.set(v.homeX, (top + 0.01) / 2, back); taps.add(post);
    var arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, -back, 10), steel); arm.rotation.x = Math.PI / 2; arm.position.set(v.homeX, top + 0.006, back / 2); taps.add(arm);
    var noz = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.003, 0.014, 10), steel); noz.position.set(v.homeX, top - 0.002, 0); taps.add(noz);
    taps.userData[v.kind] = [post, arm, noz];
  });
  g.add(taps); this.parts.taps = taps;
  var ball = new THREE.Mesh(new THREE.SphereGeometry(r * 0.97, 48, 32), new THREE.MeshStandardMaterial({ color: 0xd6b77a, roughness: 0.55, metalness: 0.05 }));
  ball.visible = false; g.add(ball); this.parts.ball = ball;
  var tomb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.235, 0.025), [stone(), stone(), stone(), stone(), new THREE.MeshStandardMaterial({ map: tombTexture(), roughness: 0.9 }), stone()]);
  tomb.position.set(0, 0.1175, -r - 0.08); tomb.visible = false; g.add(tomb); this.parts.tomb = tomb;
};
Scene3.prototype.stick = function(m, a, b, rad) {
  this._a.set(a[0], a[1], a[2]); this._b.set(b[0], b[1], b[2]);
  var len = this._a.distanceTo(this._b);
  m.position.copy(this._a).add(this._b).multiplyScalar(0.5);
  if (len > 1e-9) m.quaternion.setFromUnitVectors(this._up, this._b.sub(this._a).divideScalar(len));
  m.scale.set(rad, Math.max(len, 1e-6), rad); m.visible = true;
};
/* The water inside a vessel up to height y, as a solid of revolution. */
function waterGeometry(kind, r, y) {
  var pts = [new THREE.Vector2(0, 0)], n = 24, k = 0.985;
  for (var i = 0; i <= n; i++) { var h = y * i / n; pts.push(new THREE.Vector2(Math.max(1e-5, AR.surfaceRadius(kind, r, kind === "cone" ? h : h) * k), h)); }
  pts.push(new THREE.Vector2(0, y));
  return new THREE.LatheGeometry(pts, 48);
}
Scene3.prototype.update = function(s) {
  if (s.r !== this.r) this.build(s);
  var self = this, r = s.r;
  s.vessels.forEach(function(v) {
    var grp = self.parts[v.kind], w = grp.userData.water;
    grp.visible = v.show;
    var st = self.parts[v.kind + "-stand"], lb = self.parts[v.kind + "-label"];
    if (st) st.visible = v.show; if (lb) lb.visible = v.show;
    (self.parts.taps.userData[v.kind] || []).forEach(function(m) { m.visible = v.show; });
    grp.position.set(v.pos[0], v.pos[1], v.pos[2]);
    grp.rotation.z = v.tilt * Math.PI / 180;
    grp.userData.dims.visible = Math.abs(v.tilt) < 1 && !s.tomb;
    var key = Math.round(v.level * 2000);
    if (self.levels[v.kind] !== key) {
      self.levels[v.kind] = key;
      w.geometry.dispose();
      w.geometry = v.level > 0.0004 ? waterGeometry(v.kind, r, v.level) : new THREE.BufferGeometry();
    }
    w.visible = Math.abs(v.tilt) < 30;
  });
  if (s.stream) this.stick(this.streamMesh, s.stream.a, s.stream.b, 0.0028); else this.streamMesh.visible = false;
  var ball = this.parts.ball;
  ball.visible = !!s.ball;
  if (s.ball) ball.position.set(s.ball[0], s.ball[1], s.ball[2]);
  this.shell.visible = s.spill.shell;
  if (s.spill.shell) { this.shell.scale.set(r + 0.0025, 2 * r, r + 0.0025); this.shell.position.set(0, r, 0); }
  this.puddle.visible = s.spill.puddle > 0;
  if (s.spill.puddle > 0) this.puddle.scale.setScalar(Math.min(0.16, s.spill.puddle + r));
  this.parts.tomb.visible = s.tomb;
};

function stone() { return new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.95 }); }
function tombTexture() {
  var c = document.createElement("canvas"); c.width = 400; c.height = 520;
  var ctx = c.getContext("2d"), g = ctx.createLinearGradient(0, 0, 400, 520);
  g.addColorStop(0, "#b8bcc2"); g.addColorStop(1, "#8b9098");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 400, 520);
  for (var i = 0; i < 900; i++) { ctx.fillStyle = "rgba(0,0,0," + (Math.random() * 0.08) + ")"; ctx.fillRect(Math.random() * 400, Math.random() * 520, 2, 2); }
  ctx.strokeStyle = "#3f444c"; ctx.lineWidth = 7;
  ctx.fillStyle = "#30343a"; ctx.textAlign = "center";
  ctx.font = "700 40px Georgia, serif"; ctx.fillText("ΑΡΧΙΜΗΔΗΣ", 200, 62);
  ctx.font = "italic 20px Georgia, serif"; ctx.fillText("c. 287 – 212 BC", 200, 94);
  ctx.font = "26px Georgia, serif"; ctx.fillText("cylinder = sphere + cone", 200, 140);
  ctx.font = "22px Georgia, serif"; ctx.fillText("sphere = ⅔ cylinder", 200, 174);
  ctx.strokeRect(130, 210, 140, 140);
  ctx.beginPath(); ctx.arc(200, 280, 68, 0, Math.PI * 2); ctx.stroke();
  var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function label(text) {
  var cv = document.createElement("canvas"), ctx = cv.getContext("2d"), font = "700 50px system-ui, sans-serif";
  ctx.font = font;
  cv.width = Math.max(160, Math.ceil(ctx.measureText(text).width) + 80); cv.height = 112;
  ctx = cv.getContext("2d");
  ctx.fillStyle = "rgba(15,23,42,0.75)";
  ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(4, 8, cv.width - 8, 96, 40); else ctx.rect(4, 8, cv.width - 8, 96); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = font; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, cv.width / 2, 58);
  var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
  sp.userData.cv = cv; sp.userData.aspect = cv.width / cv.height;
  return sp;
}
/* A small round yellow tag ("r", "h") for the measuring marks. */
function tag(text) {
  var cv = document.createElement("canvas"); cv.width = cv.height = 96;
  var ctx = cv.getContext("2d");
  ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(48, 48, 44, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#1f2937"; ctx.font = "italic 700 60px Georgia, serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, 48, 50);
  var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  sp.scale.set(0.014, 0.014, 1); sp.renderOrder = 5;
  return sp;
}
/* Yellow measuring marks on a vessel (centred on it): the radius r across
 * the top (the sphere: across its middle) and the height h up the side, so
 * you can work out the volumes yourself. */
function measures(kind, r) {
  var g = new THREE.Group(), m = dimMat(), w = 0.0011;
  var bar = function(a, b) {
    var len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), c = new THREE.Mesh(new THREE.CylinderGeometry(w, w, len, 6), m);
    c.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    if (Math.abs(a[1] - b[1]) < 1e-9) c.rotation.z = Math.PI / 2;
    c.renderOrder = 4; g.add(c);
  };
  var yR = kind === "sphere" ? 0 : r, z = 0.001;
  bar([0, yR, z], [r, yR, z]); bar([r, yR - 0.004, z], [r, yR + 0.004, z]);
  var dot = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 10, 8), m); dot.position.set(0, yR, z); g.add(dot);
  var tr = tag("r"); tr.position.set(r / 2, yR + 0.009, z); g.add(tr);
  if (kind !== "sphere") {
    var x = -r - 0.012;
    bar([x, -r, 0], [x, r, 0]); bar([x - 0.004, -r, 0], [x + 0.004, -r, 0]); bar([x - 0.004, r, 0], [x + 0.004, r, 0]);
    var th = tag("h"); th.position.set(x - 0.009, 0, 0); g.add(th);
  }
  return g;
}

/* ---------- on the screen ---------- */
function ScreenView(M, canvas) { this.M = M; this.canvas = canvas; this.az = 0.35; this.el = 0.42; this.dist = 0.62; this.ended = false; }
ScreenView.prototype.start = function() {
  var self = this, c = this.canvas;
  var r = this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true });
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  r.setClearColor(0x0b1220);
  this.scene = new THREE.Scene();
  this.camera = new THREE.PerspectiveCamera(42, 1, 0.01, 20);
  this.draw = new Scene3(THREE);
  this.scene.add(this.draw.group);
  var table = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.02, 64), new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.8 }));
  table.position.y = -0.0105; this.scene.add(table);
  this.onDown = function(e) { self.drag = { x: e.clientX, y: e.clientY }; try { c.setPointerCapture(e.pointerId); } catch (err) {} };
  this.onMove = function(e) { if (!self.drag) return; self.az -= (e.clientX - self.drag.x) * 0.008; self.el = Math.max(0.05, Math.min(1.4, self.el + (e.clientY - self.drag.y) * 0.006)); self.drag = { x: e.clientX, y: e.clientY }; };
  this.onUp = function() { self.drag = null; };
  // Zoom is a pinch (ctrl + wheel); a plain scroll moves to the next experiment (reels.js).
  this.onWheel = function(e) { if (!e.ctrlKey) return; e.preventDefault(); self.dist = Math.max(0.3, Math.min(1.4, self.dist * Math.exp(Math.max(-0.1, Math.min(0.1, e.deltaY * 0.01))))); };
  c.addEventListener("pointerdown", this.onDown); c.addEventListener("pointermove", this.onMove);
  c.addEventListener("pointerup", this.onUp); c.addEventListener("pointercancel", this.onUp);
  c.addEventListener("wheel", this.onWheel, { passive: false });
  var loop = function(t) { if (self.ended) return; self.raf = requestAnimationFrame(loop); self.frame(t || performance.now()); };
  this.raf = requestAnimationFrame(loop);
  return this;
};
ScreenView.prototype.frame = function(t) {
  var M = this.M, c = this.canvas, w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  var pr = this.renderer.getPixelRatio();
  if (c.width !== Math.floor(w * pr) || c.height !== Math.floor(h * pr)) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  M.tick(t); M.readouts();
  var s = M.scene();
  this.draw.update(s);
  var ty = s.r * 1.1, d = this.dist * (s.r / 0.05);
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
export function startScreen(M, canvas) { return loadThree().then(function(T) { THREE = T; return new ScreenView(M, canvas).start(); }); }

/* ---------- in AR ---------- */
export function startRoom(M) {
  var overlay = $("a-xr");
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
function RoomView(M, session, overlay) { this.M = M; this.session = session; this.overlay = overlay; this.ended = false; this.anchor = null; }
RoomView.prototype.start = function() {
  var self = this, M = this.M, session = this.session;
  var r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setPixelRatio(window.devicePixelRatio);
  r.setSize(window.innerWidth, window.innerHeight);
  r.xr.enabled = true;
  r.xr.setReferenceSpaceType("local");
  this.scene = new THREE.Scene();
  this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 50);
  this.draw = new Scene3(THREE);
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
    var dock = $("a-dock");
    self.homes = ["a-dock", "a-toast", "a-guess"].map(function(id) { var el = $(id); return { el: el, parent: el.parentNode, next: el.nextSibling }; });
    $("a-xr-slot").appendChild(dock);
    self.overlay.appendChild($("a-toast")); self.overlay.appendChild($("a-guess"));
    self.noSelect = function(e) { e.preventDefault(); };
    [dock, $("a-xr-top"), $("a-guess")].forEach(function(el) { el.addEventListener("beforexrselect", self.noSelect); });
    $("a-xr-exit").onclick = function() { self.end(); };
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
  M.tick(t); M.readouts();
  if (this.anchor) this.draw.update(M.scene());
  this.renderer.render(this.scene, this.camera);
};
RoomView.prototype.tap = function() {
  var M = this.M;
  if (!M.placing) return;
  if (!this.hit) { M.toast("Point at a table first (wait for the blue ring)", "warn"); return; }
  if (this.hit.up < 0.7) { M.toast("They need a flat surface: a table or the floor", "warn"); return; }
  this.anchor = this.hit.pos.slice();
  var g = this.draw.group, f = this.fwd || [0, -1];
  g.position.set(this.anchor[0], this.anchor[1], this.anchor[2]);
  g.rotation.set(0, Math.atan2(-f[0], -f[1]), 0);
  g.visible = true;
  M.landed();
};
RoomView.prototype.end = function() { if (!this.ended) this.session.end().catch(function() {}); };
RoomView.prototype.cleanup = function() {
  if (this.ended) return;
  this.ended = true;
  var self = this;
  this.renderer.setAnimationLoop(null);
  if (this.src) this.src.cancel();
  [$("a-dock"), $("a-xr-top"), $("a-guess")].forEach(function(el) { el.removeEventListener("beforexrselect", self.noSelect); });
  this.homes.forEach(function(h) { h.parent.insertBefore(h.el, h.next); });
  this.overlay.hidden = true;
  this.scene.traverse(function(o) { if (o.geometry) o.geometry.dispose(); });
  this.renderer.dispose();
  this.M.viewEnded();
};
