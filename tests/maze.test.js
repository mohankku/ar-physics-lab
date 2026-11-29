import { test, assert, near } from "./harness.js";
import {
  vec, dirFromAngles, anglesFromDir, reflectDir, refractDir, FIBER, acceptanceAngle, minBendRadius,
  fiberCurve, bendRadii, fiberGuide, trace, checkStage
} from "../core/maze.js";

const nearV = (a, b, tol, what) => { for (let i = 0; i < 3; i++) near(a[i], b[i], tol, what + "[" + i + "]"); };
const S = Math.SQRT1_2;

test("maze: directions from yaw and pitch, and back", () => {
  nearV(dirFromAngles(0, 0), [0, 0, 1], 1e-12, "yaw 0");
  nearV(dirFromAngles(90, 0), [1, 0, 0], 1e-12, "yaw 90");
  nearV(dirFromAngles(0, 90), [0, 1, 0], 1e-12, "straight up");
  const a = anglesFromDir(dirFromAngles(-37, 22));
  near(a.yaw, -37, 1e-9, "yaw back"); near(a.pitch, 22, 1e-9, "pitch back");
});

test("maze: reflection and Snell's law in 3D", () => {
  nearV(reflectDir([1, 0, 0], [-S, 0, S]), [0, 0, 1], 1e-12, "45° mirror turns the beam 90°");
  const d = vec.norm([Math.sin(40 * Math.PI / 180), -Math.cos(40 * Math.PI / 180), 0]);
  const t = refractDir(d, [0, 1, 0], 1, 1.33);
  near(Math.sin(40 * Math.PI / 180), 1.33 * Math.sin(vec.angle(t, [0, -1, 0]) * Math.PI / 180), 1e-9, "n1 sin i = n2 sin r");
  assert(refractDir(vec.norm([Math.sin(1), Math.cos(1), 0]), [0, -1, 0], 1.33, 1) === null, "57° from inside water: trapped");
});

test("maze: one mirror sends the beam round a corner to the detector", () => {
  const world = {
    laser: { pos: [0, 1, 0], dir: [1, 0, 0] },
    mirrors: [{ id: "m1", pos: [2, 1, 0], normal: [-S, 0, S] }],
    detector: { pos: [2, 1, 1.5], normal: [0, 0, -1] }
  };
  const r = trace(world);
  assert(r.reached, "reached: " + r.end.type);
  near(r.events[0].inDeg, 45, 1e-9, "in 45°"); near(r.events[0].outDeg, 45, 1e-9, "out 45°");
  near(r.segments[0].b[0], 2, 1e-9, "first leg ends at the mirror");
  assert(checkStage("reflect", world, r).done, "stage 1 done");
  // Turn the mirror 15° more: the light arrives 30° off straight, outside the 20° cone.
  world.mirrors[0].normal = dirFromAngles(-45 - 15, 0);
  const r2 = trace(world, {});
  assert(!r2.reached, "not reached when turned");
  assert(["slant", "away"].includes(r2.end.type), "slant or misses: " + r2.end.type);
  // Without the mirror the beam goes straight on.
  const r3 = trace({ laser: world.laser, detector: world.detector });
  assert(r3.end.type === "away" && checkStage("reflect", world, r3).why === "away", "misses");
});

test("maze: furniture stops the beam; a real wall stops it too", () => {
  const world = { laser: { pos: [0, 0.3, 0], dir: [1, 0, 0] }, blockers: [{ id: "sofa", center: [2, 0.4, 0], half: [0.4, 0.4, 1] }] };
  const r = trace(world);
  assert(r.end.type === "blocked" && r.end.id === "sofa", "blocked");
  near(r.end.point[0], 1.6, 1e-9, "at the sofa's front");
  const r2 = trace({ laser: world.laser }, { realHit: () => 1.2 });
  assert(r2.end.type === "real", "a real surface"); near(r2.end.point[0], 1.2, 1e-9, "at 1.2 m");
  // A detector right at the real wall still counts.
  const r3 = trace({ laser: world.laser, detector: { pos: [1.2, 0.3, 0], normal: [-1, 0, 0] } }, { realHit: () => 1.2 });
  assert(r3.reached, "virtual detector on the real wall wins");
});

test("maze: a periscope lifts the beam over the furniture", () => {
  const blockers = [{ id: "sofa", center: [2, 0.4, 0], half: [0.3, 0.4, 1] }];
  const det = { pos: [4, 1.4, 0], normal: [-1, 0, 0] };
  const laser = { pos: [0, 0.3, 0], dir: [1, 0, 0] };
  const direct = trace({ laser, blockers, detector: det });
  assert(direct.end.type === "blocked", "the sofa is in the way");
  const world = { laser, blockers, detector: det, mirrors: [
    { id: "low", pos: [1, 0.3, 0], normal: vec.norm([-1, 1, 0]) },
    { id: "high", pos: [1, 1.4, 0], normal: vec.norm([1, -1, 0]) }] };
  const r = trace(world);
  assert(r.reached, "over the top: " + r.end.type);
  assert(checkStage("periscope", world, r, true).done, "stage 2 done");
  assert(checkStage("periscope", world, r, false).why === "notBlocked", "needs the furniture in the way");
});

test("maze: into a tank of water the beam bends by Snell's law", () => {
  const tank = { id: "tank", center: [0, 0.15, 0], half: [0.3, 0.15, 0.2], n: 1.33 };
  const inDeg = 40, a = inDeg * Math.PI / 180;
  const start = [-0.5 * Math.tan(a), 0.8, 0];
  const r = trace({ laser: { pos: start, dir: [Math.sin(a), -Math.cos(a), 0] }, tanks: [tank] });
  const e = r.events.find((x) => x.type === "refract");
  assert(e, "refracted");
  near(e.inDeg, 40, 1e-6, "in 40°");
  near(Math.sin(e.inDeg * Math.PI / 180) / Math.sin(e.outDeg * Math.PI / 180), 1.33, 1e-6, "n from the angles");
  assert(r.segments.some((s) => s.medium === "water"), "a leg inside the water");
  assert(r.glints.length && r.glints[0].power > 0.01 && r.glints[0].power < 0.1, "a few % reflects (Fresnel)");
  // A coin at the bottom: hit only where the bent ray goes, not where the straight one would.
  const bent = r.segments.find((s) => s.medium === "water");
  const tBottom = (bent.a[1] - 0.0) / (bent.a[1] - bent.b[1]);
  const xb = bent.a[0] + (bent.b[0] - bent.a[0]) * tBottom;
  const coin = { pos: [xb, 0.001, 0], normal: [0, 1, 0], radius: 0.03, coneDeg: 89 };
  const world = { laser: { pos: start, dir: [Math.sin(a), -Math.cos(a), 0] }, tanks: [tank], detector: coin };
  const rc = trace(world);
  assert(rc.reached, "hits the coin");
  assert(checkStage("refract", world, rc).done, "stage 3 done");
  // Straight down onto the coin doesn't count: it hardly bends.
  const down = { laser: { pos: [coin.pos[0], 0.8, 0], dir: [0, -1, 0] }, tanks: [tank], detector: coin };
  const rd = trace(down);
  assert(rd.reached && checkStage("refract", down, rd).why === "straightDown", "straight down: reached but not a slant");
  const straightX = start[0] + Math.tan(a) * 0.8;
  assert(Math.abs(straightX - xb) > 0.05, "aiming straight at it would miss by " + Math.abs(straightX - xb).toFixed(3));
});

test("maze: from inside the water, past the critical angle, it's trapped", () => {
  const tank = { id: "t", center: [0, 0.5, 0], half: [2, 0.5, 2], n: 1.33 };
  const a = 60 * Math.PI / 180;
  const r = trace({ laser: { pos: [0, 0.5, 0], dir: [Math.sin(a), Math.cos(a), 0] }, tanks: [tank] }, { maxSteps: 3 });
  assert(r.events[0].type === "reflectInside", "total internal reflection");
  near(r.events[0].inDeg, 60, 1e-6, "at 60°");
});

test("maze: the fiber's acceptance angle and tightest bend", () => {
  near(acceptanceAngle(FIBER.n1, FIBER.n2), 30.66, 0.01, "NA 0.51 → 30.7°");
  near(minBendRadius(0.015, 1.49, 1.40, 0), 0.015 * (1.40 / 1.49) / (1 - 1.40 / 1.49), 1e-12, "R = a·k/(1−k)");
  near(minBendRadius(0.015, 1.49, 1.40, 0), 0.233, 0.001, "≈ 23 cm for a 3 cm fiber");
  assert(minBendRadius(0.015, 1.49, 1.40, 15) > minBendRadius(0.015, 1.49, 1.40, 0), "a slanted ray needs a gentler bend");
  assert(minBendRadius(0.015, 1.49, 1.40, 25) === Infinity, "past 20° inside: not even straight");
});

test("maze: the fiber's curve goes through its points; bends measured", () => {
  const pts = [[0, 0, 0], [1, 0, 0], [1, 0, 1]];
  const c = fiberCurve(pts, 0.02);
  nearV(c[0], pts[0], 1e-9, "start"); nearV(c[c.length - 1], pts[2], 1e-9, "end");
  assert(c.some((p) => vec.dist(p, pts[1]) < 1e-9), "through the corner point");
  const radii = bendRadii(c, 0.05);
  assert(Math.min(...radii) < 0.5, "a corner bends: " + Math.min(...radii).toFixed(3));
  const straight = bendRadii(fiberCurve([[0, 0, 0], [1, 0, 0], [2, 0, 0]]), 0.05);
  assert(Math.min(...straight) > 1e3, "a straight fiber doesn't bend");
  // A wide quarter circle (radius 1 m) measures about 1 m.
  const arc = [];
  for (let i = 0; i <= 8; i++) arc.push([Math.cos(i * Math.PI / 16), 0, Math.sin(i * Math.PI / 16)]);
  const rr = bendRadii(fiberCurve(arc), 0.05).filter(isFinite);
  near(rr[Math.floor(rr.length / 2)], 1, 0.03, "an arc of radius 1 m");
});

test("maze: light in a fiber: carried round a gentle bend, lost at a sharp one or a steep entry", () => {
  const arc = (R) => { const p = [[-1, 1, 0], [0, 1, 0]]; for (let i = 1; i <= 8; i++) p.push([R * Math.sin(i * Math.PI / 16), 1, R - R * Math.cos(i * Math.PI / 16)]); p.push([R, 1, R + 1]); return p; };
  const gentle = fiberCurve(arc(0.6));
  const g = fiberGuide(gentle, 5);
  assert(g.guided, "60 cm bend carries it (needs " + g.needR.toFixed(2) + ", min " + g.minR.toFixed(2) + ")");
  assert(g.wallDeg > g.criticalDeg, "hits the wall past the critical angle");
  const sharp = fiberGuide(fiberCurve([[-1, 1, 0], [0, 1, 0], [0, 1, 1]]), 0);
  assert(!sharp.guided && sharp.reason === "bend", "a sharp corner leaks");
  const steep = fiberGuide(gentle, 40);
  assert(!steep.guided && steep.reason === "angle", "40° entry is outside the 30.7° cone");
  // In the tracer: the beam enters the fiber and comes out of the far end to the detector.
  const pts = arc(0.6);
  const world = {
    laser: { pos: [-2, 1, 0], dir: [1, 0, 0] },
    fibers: [{ id: "f", points: pts }],
    detector: { pos: [0.6, 1, 2.2], normal: [0, 0, -1] }
  };
  const r = trace(world);
  assert(r.reached, "through the fiber to the detector: " + r.end.type);
  assert(r.segments.some((s) => s.medium === "fiber"), "fiber legs");
  assert(checkStage("fiber", world, r).done, "stage 4 done");
  assert(g.bendWallDeg < g.wallDeg && g.bendWallDeg > g.criticalDeg, "the bend meets the wall more steeply, still trapped: " + g.bendWallDeg.toFixed(1));
  assert(sharp.bendWallDeg < sharp.criticalDeg, "the sharp corner: below the critical angle, so it leaks");
  // Plugged into the detector: the light gets in whichever way the detector faces.
  const plugged = { laser: world.laser, detector: { pos: [0.6, 1, 2.2], normal: [0, -1, 0] },
    fibers: [{ id: "f", points: pts.slice(0, -1).concat([[0.6, 1, 2.2]]), plugged: true }] };
  const rp = trace(plugged);
  assert(rp.reached && rp.end.viaFiber, "plugged in: reached");
  plugged.fibers[0].plugged = false;
  assert(!trace(plugged).reached, "not plugged: the detector faces the other way");
  const leaky = trace({ laser: world.laser, fibers: [{ id: "f", points: [[-1, 1, 0], [0, 1, 0], [0, 1, 1]] }], detector: world.detector });
  assert(leaky.end.type === "leak", "light leaking at a sharp corner ends the beam there: " + leaky.end.type);
  world.mirrors = [{ id: "m", pos: [-1.5, 3, 0], normal: [0, -1, 0] }];
  assert(checkStage("fiber", world, trace(world)).done, "a mirror the light never touches doesn't count");
  world.mirrors = [{ id: "m", pos: [-1.5, 1, 0], normal: dirFromAngles(-90, 0) }];
  assert(checkStage("fiber", world, trace(world)).why === "noMirrors", "but no mirrors in the beam");
});
