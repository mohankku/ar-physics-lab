/* A written part with no exact formula: a ball thrown through air, where the
 * air pushes back harder the faster it goes (drag ∝ speed²). Its range and
 * height have no formula, so each is checked by a limit (no air: Galileo's
 * vacuum laws), an exact special case (thrown straight up), a bound (never
 * beyond the vacuum answer) and trends. Plain data, as an agent would write it. */
const RAD = ["mul", "angle", ["num", Math.PI / 180]];
const SPEED = ["sqrt", ["add", ["pow", "vx", 2], ["pow", "vy", 2]]];
const DRAG = ["div", "gravity", ["pow", "terminal", 2]];   // g/vt²: at the top falling speed, drag equals weight
const VACUUM_RANGE = ["div", ["mul", ["pow", "speed", 2], ["sin", ["mul", ["num", 2], RAD]]], "gravity"];
const VACUUM_HEIGHT = ["div", ["pow", ["mul", "speed", ["sin", RAD]], 2], ["mul", ["num", 2], "gravity"]];

export default {
  format: "physics-lab/part@1",
  id: "air-throw",
  name: "Throw through air", noun: "ball thrown through air",
  about: "A ball thrown from the floor, through air. The air pushes back on it, more the faster it goes.",
  area: "mechanics",
  minGrade: 7,
  action: "Aim the ball, and throw it.",
  inputs: {
    speed: { label: "throwing speed", dim: "speed", unit: "m/s", min: 3, max: 30, def: 12 },
    angle: { label: "throwing angle", dim: "none", unit: "°", min: 10, max: 80, def: 40 },
    terminal: { label: "top falling speed (less air drag, higher)", dim: "speed", unit: "m/s", min: 8, max: 60, def: 20 },
    gravity: { label: "gravity", dim: "accel", unit: "m/s²", min: 1.6, max: 25, def: 9.81 }
  },
  state: {
    x: { dim: "length", start: ["num", 0] },
    y: { dim: "length", start: ["num", 0] },
    vx: { dim: "speed", start: ["mul", "speed", ["cos", RAD]] },
    vy: { dim: "speed", start: ["mul", "speed", ["sin", RAD]] }
  },
  // Newton: weight down, and drag against the motion, g·v²/vt².
  rates: {
    x: "vx",
    y: "vy",
    vx: ["neg", ["mul", DRAG, ["mul", SPEED, "vx"]]],
    vy: ["neg", ["add", "gravity", ["mul", DRAG, ["mul", SPEED, "vy"]]]]
  },
  // Movement and height energy, per kilogram: ½v² + gy. The air only takes it away.
  energy: ["add", ["mul", ["num", 0.5], ["add", ["pow", "vx", 2], ["pow", "vy", 2]]], ["mul", "gravity", "y"]],
  energyKind: "lost",
  energyText: "the air turns some into warmth, and never gives any back",
  run: { step: 2e-4, limit: 60, stop: { when: "y" } },
  outputs: {
    range: { label: "distance to where it lands", dim: "length", unit: "m",
      measure: { kind: "at", of: "x" },
      lawText: "no exact formula: the lab works it out step by step",
      lawBy: "Newton's second law with air drag ∝ speed² (Newton, Principia Book II, 1687)",
      more: "got farther", less: "got shorter", minGrade: 9,
      tests: [
        { kind: "limit", set: { terminal: 1e5 }, law: VACUUM_RANGE, tol: 0.002,
          says: "With almost no air it lands where Galileo's vacuum law says, R = v²·sin 2θ / g" },
        { kind: "below", law: VACUUM_RANGE, says: "Air never lets it go farther than it would with no air" },
        { kind: "trend", input: "speed", way: "up", says: "Thrown faster, it goes farther" },
        { kind: "trend", input: "terminal", way: "up", says: "With less drag, it goes farther" }
      ] },
    height: { label: "highest point", dim: "length", unit: "m",
      measure: { kind: "max", of: "y" },
      lawText: "no exact formula, except straight up: H = (vt²/2g)·ln(1 + v²/vt²)",
      lawBy: "Newton's second law with air drag ∝ speed² (Newton, Principia Book II, 1687)",
      more: "got higher", less: "got lower", minGrade: 9,
      tests: [
        { kind: "case", set: { angle: 90 }, tol: 0.001,
          law: ["mul", ["div", ["pow", "terminal", 2], ["mul", ["num", 2], "gravity"]],
            ["ln", ["add", ["num", 1], ["div", ["pow", "speed", 2], ["pow", "terminal", 2]]]]],
          says: "Thrown straight up it reaches the exact height H = (vt²/2g)·ln(1 + v²/vt²)",
          cite: "J. R. Taylor, Classical Mechanics (2005), §2.4: quadratic air resistance, vertical motion" },
        { kind: "limit", set: { terminal: 1e5 }, law: VACUUM_HEIGHT, tol: 0.002,
          says: "With almost no air it rises as high as the vacuum law says, H = (v·sin θ)² / 2g" },
        { kind: "below", law: VACUUM_HEIGHT, says: "Air never lets it rise higher than it would with no air" },
        { kind: "trend", input: "speed", way: "up", says: "Thrown faster, it rises higher" },
        { kind: "trend", input: "angle", way: "up", says: "Thrown steeper, it rises higher" }
      ] }
  },
  references: [],
  sources: [
    { for: "range", cite: "Isaac Newton, Principia (1687), Book II: motion against resistance ∝ velocity²" },
    { for: "range", cite: "Projectile motion: trajectory with Newton drag", url: "https://en.wikipedia.org/wiki/Projectile_motion" },
    { for: "height", cite: "J. R. Taylor, Classical Mechanics (2005), §2.4: quadratic air resistance" },
    { for: "height", cite: "Projectile motion: trajectory with Newton drag", url: "https://en.wikipedia.org/wiki/Projectile_motion" }
  ],
  materials: ["small soft ball", "sponge ball", "beanbag", "paper ball", "tape measure", "ruler", "phone", "tablet"]
};
