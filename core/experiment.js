/* Experiments people make: the description format, the parts they are built
 * from, and the checks every one must pass before anyone runs it.
 *
 * A teacher's prompt (or Claude, or the on-device parser in prompt.js) turns
 * into a DESCRIPTION: plain data, never code. It names one checked PART (for
 * now, mechanics: the pendulum and the falling ball), what changes, what stays the same, what is
 * measured, a prediction to make first, and steps. The part holds the
 * physics; a description can only choose its values. That is what makes the
 * checks honest: they test the part's simulation against its law, and the
 * description against the rules of a fair test, real-world safety and age.
 *
 *   {
 *     format: "physics-lab/experiment@1",
 *     id, title, question, prompt,          // prompt: the words it was made from
 *     part: "pendulum",
 *     grade: [6, 9],                         // school grades it is meant for
 *     made: {by: "teacher"|"student", group?: "A"},
 *     remixOf: null | {id, title},
 *     change:  {key: "length", values: [0.3, 0.6, 0.9, 1.2]},   // the one thing changed
 *     keep:    {gravity: "earth", mass: 0.057, pull: 10, air: true},
 *     measure: "period",
 *     predict: {ask, choices: [..]},
 *     steps:   [..],
 *     materials: []                          // real things used (none: it's all virtual)
 *   }
 *
 * checkExperiment(desc) returns {ok, checks: [{area, id, level, say}]}:
 * area physics | fair | safety | age; level pass | warn | fail. ok means no fail.
 */
import { periodFactor } from "./pendulum.js";
import { rampAccel, SURFACES } from "./gesture.js";
import { MATERIALS, refract } from "./optics.js";
import { PLANETS } from "./orbit.js";
import { InductionRig, MAGNETS, COIL, MU0, geometryFactor } from "./induction.js";
import { traceRay } from "./lens.js";
import { heartRate, breathRate } from "./vitals.js";
import { surfaceRadius, pour as pourWater } from "./archimedes.js";

export const FORMAT = "physics-lab/experiment@1";

/* ---------- units ---------- */
/* Dimensions as exponents of m, kg, s. */
const DIM = {
  length: { m: 1 }, mass: { kg: 1 }, time: { s: 1 }, accel: { m: 1, s: -2 },
  speed: { m: 1, s: -1 }, gm: { m: 3, s: -2 },
  moment: { A: 1, m: 2 }, area: { m: 2 }, volume: { m: 3 }, freq: { s: -1 }, temp: { K: 1 }, volt: { kg: 1, m: 2, s: -3, A: -1 }, weber: { kg: 1, m: 2, s: -2, A: -1 }, none: {}
};
function dimMul(a, b, k = 1) {
  const out = {};
  for (const u of ["m", "kg", "s", "A", "K"]) {
    const e = (a[u] || 0) + k * (b[u] || 0);
    if (Math.abs(e) > 1e-12) out[u] = e;
  }
  return out;
}
function dimPow(a, p) {
  const out = {};
  for (const u of Object.keys(a)) out[u] = a[u] * p;
  return out;
}
/* A dimension by name ("length") or as exponents ({kg: 1, s: -2}): parts an agent writes use exponents. */
export function dimOf(d) { return typeof d === "string" ? DIM[d] : d; }
export function dimEqual(a, b) {
  for (const u of ["m", "kg", "s", "A", "K"]) if (Math.abs((a[u] || 0) - (b[u] || 0)) > 1e-12) return false;
  return true;
}
export function dimText(d) {
  if (dimEqual(d, DIM.volt)) return "volts (kg·m²·s⁻³·A⁻¹)";
  if (dimEqual(d, DIM.weber)) return "webers, volt-seconds (kg·m²·s⁻²·A⁻¹)";
  if (dimEqual(d, DIM.freq)) return "hertz, waves a second (s⁻¹)";
  const parts = Object.keys(d).map((u) => d[u] === 1 ? u : u + (d[u] === -1 ? "⁻¹" : d[u] === -2 ? "⁻²" : d[u] === 2 ? "²" : d[u] === -3 ? "⁻³" : d[u] === 3 ? "³" : "^" + d[u]));
  return parts.join("·") || "no unit";
}

/* A law written as a small expression tree, so it can be both computed and
 * checked for units: ["mul", a, b], ["div", a, b], ["sqrt", a], ["num", 2π],
 * ["fn", name, a] (a dimensionless correction), or an input's key. */
export function evalLaw(expr, values, inputs) {
  if (typeof expr === "string") {
    // "gravity.GM": a number a choice carries (a planet's GM and radius).
    const [base, sub] = expr.split(".");
    return { v: values[expr], d: dimOf(sub ? inputs[base].sub[sub].dim : inputs[base].dim), bad: false };
  }
  const [op, a, b] = expr;
  if (op === "num") return { v: a, d: {}, bad: false };
  // A constant with a unit (μ₀ and the coil's shape): [const, value, dims].
  if (op === "const") return { v: a, d: b, bad: false };
  if (op === "fn") {
    // A correction like F(θ) only makes sense of a number with no unit. A
    // second argument can only be a choice (the ramp's surface).
    const x = evalLaw(b, values, inputs), cs = expr.slice(3);
    const badPick = cs.some((c) => !(inputs[c] && inputs[c].kind === "pick"));
    return { v: LAW_FNS[a](x.v, ...cs.map((c) => values[c])), d: {}, bad: x.bad || badPick || Object.keys(x.d).length > 0 };
  }
  const x = evalLaw(a, values, inputs);
  if (op === "sqrt") return { v: Math.sqrt(x.v), d: dimPow(x.d, 0.5), bad: x.bad };
  if (op === "abs") return { v: Math.abs(x.v), d: x.d, bad: x.bad };
  if (op === "neg") return { v: -x.v, d: x.d, bad: x.bad };
  // A power is a plain number: ["pow", a, 2].
  if (op === "pow") return { v: Math.pow(x.v, b), d: dimPow(x.d, b), bad: x.bad || typeof b !== "number" };
  // Sine and cosine of an angle in radians, which has no unit.
  if (op === "sin" || op === "cos") return { v: Math[op](x.v), d: {}, bad: x.bad || Object.keys(x.d).length > 0 };
  if (op === "ln" || op === "exp") return { v: Math[op === "ln" ? "log" : "exp"](x.v), d: {}, bad: x.bad || Object.keys(x.d).length > 0 };
  const y = evalLaw(b, values, inputs);
  if (op === "mul") return { v: x.v * y.v, d: dimMul(x.d, y.d), bad: x.bad || y.bad };
  if (op === "div") return { v: x.v / y.v, d: dimMul(x.d, y.d, -1), bad: x.bad || y.bad };
  // Only like can be taken from like: an angle from an angle.
  if (op === "sub") return { v: x.v - y.v, d: x.d, bad: x.bad || y.bad || !dimEqual(x.d, y.d) };
  if (op === "add") return { v: x.v + y.v, d: x.d, bad: x.bad || y.bad || !dimEqual(x.d, y.d) };
  throw new Error("unknown law op " + op);
}
const RAD = Math.PI / 180;
/* A prism's glass: Cauchy's n = A + B/λ² (λ in metres), and the colours of light (nm). */
export const PRISM_GLASS = {
  crown: { A: 1.5046, B: 4.20e-15 }, flint: { A: 1.5994, B: 7.57e-15 }, water: { A: 1.3246, B: 2.94e-15 }
};
export const LIGHT_COLOURS = { red: 650, orange: 600, yellow: 580, green: 530, blue: 470, violet: 410 };
export const PRISM_APEX = 60;
/* Two carbons, and the bond between them: how many directions each carbon's electrons point. */
export const LINK_DOMAINS = { single: 4, double: 3, triple: 2 };
export const LINK_MOLECULE = { single: { f: "C2H6", name: "ethane" }, double: { f: "C2H4", name: "ethene" }, triple: { f: "C2H2", name: "ethyne" } };
const LAW_FNS = {
  periodFactor: (deg) => periodFactor(deg * RAD),
  // Equal electron domains spread as far apart as they can: 4 → a tetrahedron, 3 → a flat triangle, 2 → a line.
  spread: (_, link) => ({ 4: Math.acos(-1 / 3) / RAD, 3: 120, 2: 180 })[LINK_DOMAINS[link]],
  sin: (deg) => Math.sin(deg * RAD), asin: (x) => Math.abs(x) <= 1 ? Math.asin(x) / RAD : NaN, sin2: (deg) => Math.sin(2 * deg * RAD), sinSq: (deg) => Math.pow(Math.sin(deg * RAD), 2),
  // The share of g a ball gets down a slope of this surface: 5/7·(sinθ − k·cosθ) rolling, sinθ − μ·cosθ sliding.
  rampShare: (deg, surface) => rampAccel(1, deg, SURFACES[surface]).a,
  // Light at a surface: the angle it leaves at (a mirror bounces it back at the same angle), and the share bounced back.
  snell: (deg, material, side) => {
    if (material === "mirror") return deg;
    const n = MATERIALS[material], r = side === "inside" ? refract(n, 1, deg) : refract(1, n, deg);
    return r.trapped ? NaN : r.outDeg;
  },
  fresnel: (deg, material, side) => {
    if (material === "mirror") return 100;
    const n = MATERIALS[material];
    return 100 * (side === "inside" ? refract(n, 1, deg) : refract(1, n, deg)).R;
  }
};
/* The ramp's surfaces, as a choice. */
export const SURFACE_NAMES = { ice: "🧊 ice", wood: "🪵 wood", carpet: "🧶 carpet" };
export const MATERIAL_NAMES = { mirror: "🪞 mirror", water: "💧 water", glass: "🔷 glass", diamond: "💎 diamond" };

/* ---------- worlds ---------- */
export const WORLDS = {
  earth: { name: "Earth", g: 9.81 },
  moon: { name: "the Moon", g: 1.62 },
  mars: { name: "Mars", g: 3.71 },
  jupiter: { name: "Jupiter", g: 24.79 }
};
/* The balls the lab can hang on the string, by mass (kg); Q: how little the air slows it. */
export const BALLS = [
  { key: "tennis", name: "tennis ball", mass: 0.057, Q: 50 },
  { key: "basketball", name: "basketball", mass: 0.62, Q: 20 },
  { key: "bowling", name: "bowling ball", mass: 7.0, Q: 400 }
];
export function ballFor(mass) {
  let best = BALLS[0];
  for (const b of BALLS) if (Math.abs(Math.log(b.mass / mass)) < Math.abs(Math.log(best.mass / mass))) best = b;
  return best;
}

/* ---------- parts ---------- */
/* Each input: what it means to a child, its unit, its range (what the lab can
 * really show), its default, and whether a value can be anything in range
 * ("range") or only one of a set ("set"). */
/* The coil's shape, as constants with units: the biggest flux gradient per
 * unit moment per turn (μ₀·max|Δg|/2ℓ, in kg·m⁻¹·s⁻²·A⁻²), and the flux
 * change from where a pass starts to the center (μ₀·Δh/2ℓ, in kg·s⁻²·A⁻²). */
const COIL_FAR = 0.15;
const COIL_PEAK = (() => {
  const a = COIL.radius, L = COIL.length, g = (u) => a * a / Math.pow(a * a + u * u, 1.5);
  const f = (z) => Math.abs(g(z + L / 2) - g(z - L / 2));
  let lo = 0, hi = COIL_FAR;            // the steepest spot, by golden-section search
  for (let i = 0; i < 200; i++) { const m1 = lo + (hi - lo) * 0.382, m2 = lo + (hi - lo) * 0.618; if (f(m1) < f(m2)) lo = m1; else hi = m2; }
  return MU0 * f((lo + hi) / 2) / (2 * L);
})();
const COIL_AREA = geometryFactor(COIL, COIL_FAR);

/* The orbit's semi-major axis from where and how fast it's launched: a = r / (2 − s²). */
const ORBIT_A = ["div", ["mul", "distance", "gravity.R"], ["sub", ["num", 2], ["mul", "launch", "launch"]]];

export const PARTS = {
  pendulum: {
    name: "Pendulum", noun: "pendulum",
    about: "A ball on a string, pulled aside and let go. It swings back and forth.",
    area: "mechanics",
    minGrade: 3,
    lab: "swing",                 // the app screen that runs it
    action: "Grab the ball, pull it out, and let go.",
    hand: "pull", handTol: 5,     // the input the child sets by hand, and how close counts (its unit)
    inputs: {
      length: { label: "string length", dim: "length", unit: "m", min: 0.1, max: 1.5, def: 0.8, kind: "range",
        show: (v) => Math.round(v * 100) + " cm" },
      mass: { label: "ball's mass", dim: "mass", unit: "kg", min: 0.05, max: 7, def: 0.057, kind: "set",
        set: BALLS.map((b) => b.mass), show: (v) => ballFor(v).name + " (" + (v < 1 ? Math.round(v * 1000) + " g" : v + " kg") + ")" },
      pull: { label: "how far it's pulled", dim: "none", unit: "°", min: 2, max: 60, def: 10, kind: "range",
        show: (v) => Math.round(v) + "°" },
      gravity: { label: "planet (its gravity)", dim: "accel", unit: "m/s²", kind: "world", def: "earth",
        show: (v) => WORLDS[v].name + " (g = " + WORLDS[v].g + " m/s²)" },
      air: { label: "air", dim: "none", unit: "", kind: "toggle", def: true, show: (v) => v ? "air on" : "no air" }
    },
    outputs: {
      period: { label: "time for one swing", dim: "time", unit: "s",
        // T = 2π·√(L/g)·F(θ): F is the exact correction for a wide swing.
        law: ["mul", ["mul", ["num", 2 * Math.PI], ["sqrt", ["div", "length", "gravity"]]], ["fn", "periodFactor", "pull"]],
        lawText: "T = 2π√(L/g)", lawBy: "Galileo (1602) noticed it; Huygens (1673) wrote the formula", more: "got longer", less: "got shorter",
        minGrade: 8 },
      speed: { label: "fastest speed (at the bottom)", dim: "speed", unit: "m/s",
        // v = √(2gL(1 − cos θ)): energy at the top becomes speed at the bottom.
        law: ["sqrt", ["mul", ["mul", ["num", 2], "gravity"], ["mul", "length", ["fn", "oneMinusCos", "pull"]]]],
        lawText: "v = √(2gL(1 − cos θ))", lawBy: "conservation of energy (Leibniz, Joule)", more: "got faster", less: "got slower", minGrade: 9 }
    },
    /* Real things a pendulum experiment may use: nothing else without a teacher's OK. */
    materials: ["string", "thread", "ruler", "tape measure", "tape", "stopwatch", "timer", "phone", "tablet", "laptop", "protractor",
      "small soft ball", "paper clip", "washer", "eraser", "blu-tack", "pencil", "books", "table"],
    simulate: (v, values, opts) => {
      const s = simulatePendulum({ L: v.length, g: v.gravity, pullDeg: v.pull, Q: opts.air ? ballFor(v.mass).Q : Infinity, swings: opts.swings || 5 });
      return { period: s.period, speed: s.speed, drift: s.drift, energyRose: s.energyRose };
    }
  },
  drop: {
    name: "Falling ball", noun: "falling ball",
    about: "A ball held still at some height, then let go. It falls to the floor.",
    area: "mechanics",
    minGrade: 3,
    lab: "catch",
    action: "Lift the ball to the line, and let go.",
    hand: "height", handTol: 0.05,
    inputs: {
      height: { label: "drop height", dim: "length", unit: "m", min: 0.2, max: 1.8, def: 1.0, kind: "range",
        show: (v) => (Math.round(v * 100) / 100) + " m" },
      mass: { label: "ball's mass", dim: "mass", unit: "kg", min: 0.05, max: 7, def: 0.057, kind: "set",
        set: BALLS.map((b) => b.mass), show: (v) => ballFor(v).name + " (" + (v < 1 ? Math.round(v * 1000) + " g" : v + " kg") + ")" },
      gravity: { label: "planet (its gravity)", dim: "accel", unit: "m/s²", kind: "world", def: "earth",
        show: (v) => WORLDS[v].name + " (g = " + WORLDS[v].g + " m/s²)" }
    },
    outputs: {
      time: { label: "time to fall", dim: "time", unit: "s",
        // h = ½gt², so t = √(2h/g).
        law: ["sqrt", ["div", ["mul", ["num", 2], "height"], "gravity"]],
        lawText: "t = √(2h/g)", lawBy: "Galileo (1638): every falling thing speeds up the same way", more: "got longer", less: "got shorter",
        minGrade: 8 },
      speed: { label: "speed when it hits the floor", dim: "speed", unit: "m/s",
        law: ["sqrt", ["mul", ["mul", ["num", 2], "gravity"], "height"]],
        lawText: "v = √(2gh)", lawBy: "conservation of energy (Leibniz, Joule)", more: "got faster", less: "got slower", minGrade: 9 }
    },
    materials: ["ruler", "tape measure", "tape", "stopwatch", "timer", "phone", "tablet", "laptop", "small soft ball", "sponge ball",
      "beanbag", "paper", "cushion", "eraser", "pencil", "books", "table"],
    simulate: (v) => {
      const s = simulateDrop({ h: v.height, g: v.gravity });
      return { time: s.time, speed: s.speed, drift: s.drift, energyRose: 0 };
    }
  },
  projectile: {
    name: "Thrown ball", noun: "thrown ball",
    about: "A ball launched from the floor at a set speed and an angle you aim by hand. It flies in an arc and lands.",
    area: "mechanics",
    minGrade: 4,
    lab: "throw",
    action: "Make a fist to aim along the line, and open your hand to launch.",
    hand: "angle", handTol: 3,
    inputs: {
      angle: { label: "launch angle", dim: "none", unit: "°", min: 10, max: 80, def: 45, kind: "range", show: (v) => Math.round(v) + "°" },
      speed: { label: "launch speed", dim: "speed", unit: "m/s", min: 2, max: 6, def: 4, kind: "range", show: (v) => (Math.round(v * 10) / 10) + " m/s" },
      mass: { label: "ball's mass", dim: "mass", unit: "kg", min: 0.05, max: 7, def: 0.057, kind: "set",
        set: BALLS.map((b) => b.mass), show: (v) => ballFor(v).name + " (" + (v < 1 ? Math.round(v * 1000) + " g" : v + " kg") + ")" },
      gravity: { label: "planet (its gravity)", dim: "accel", unit: "m/s²", kind: "world", def: "earth",
        show: (v) => WORLDS[v].name + " (g = " + WORLDS[v].g + " m/s²)" }
    },
    outputs: {
      range: { label: "distance it flies", dim: "length", unit: "m",
        // Launched and landing at the same height: R = v²·sin(2θ)/g.
        law: ["div", ["mul", ["mul", "speed", "speed"], ["fn", "sin2", "angle"]], "gravity"],
        lawText: "R = v²·sin(2θ)/g", lawBy: "Galileo (1638): the path is a parabola, and 45° goes farthest", more: "got longer", less: "got shorter",
        minGrade: 10 },
      apex: { label: "how high it goes", ask: "how high it goes", dim: "length", unit: "m",
        law: ["div", ["mul", ["mul", "speed", "speed"], ["fn", "sinSq", "angle"]], ["mul", ["num", 2], "gravity"]],
        lawText: "H = v²·sin²θ/(2g)", lawBy: "Galileo (1638); energy: the up-speed turns into height", more: "got higher", less: "got lower", minGrade: 10 },
      time: { label: "time in the air", ask: "the time in the air", dim: "time", unit: "s",
        law: ["div", ["mul", ["mul", ["num", 2], "speed"], ["fn", "sin", "angle"]], "gravity"],
        lawText: "t = 2v·sinθ/g", lawBy: "Galileo (1638): the up-down motion is a fall, up and back", more: "got longer", less: "got shorter", minGrade: 10 }
    },
    /* The flight must fit the picture: at most 20 m across. */
    reach: (v) => {
      const R = v.speed * v.speed * Math.sin(2 * v.angle * RAD) / v.gravity;
      return R > 20 ? "it would fly " + Math.round(R) + " m, too far for the screen (20 m at most): try a slower launch or stronger gravity" : null;
    },
    materials: ["ruler", "tape measure", "tape", "stopwatch", "timer", "phone", "tablet", "laptop", "small soft ball", "sponge ball",
      "beanbag", "paper", "cushion", "protractor", "pencil", "books", "table"],
    simulate: (v) => {
      const s = simulateProjectile({ speed: v.speed, angleDeg: v.angle, g: v.gravity });
      return { range: s.range, apex: s.apex, time: s.time, drift: s.drift, energyRose: 0 };
    }
  },
  ramp: {
    name: "Ramp", noun: "ramp",
    about: "A ball let go from rest at the top of a tilted ramp rolls (or, if it's too slippery, slides) down a set distance.",
    area: "mechanics",
    minGrade: 4,
    lab: "ramp",
    action: "Grab the top of the ramp, tilt it to the line, and let go.",
    hand: "angle", handTol: 2,
    inputs: {
      angle: { label: "ramp angle", dim: "none", unit: "°", min: 5, max: 60, def: 20, kind: "range", values: [10, 20, 30, 40],
        show: (v) => Math.round(v) + "°" },
      distance: { label: "distance it rolls", dim: "length", unit: "m", min: 0.4, max: 1.5, def: 1.0, kind: "range", values: [0.4, 0.8, 1.2],
        show: (v) => v < 1 ? Math.round(v * 100) + " cm" : v + " m" },
      surface: { label: "surface", dim: "none", unit: "", kind: "pick", def: "wood", options: ["ice", "wood", "carpet"],
        show: (v) => SURFACE_NAMES[v] || String(v) },
      mass: { label: "ball's mass", dim: "mass", unit: "kg", min: 0.05, max: 7, def: 0.057, kind: "set",
        set: BALLS.map((b) => b.mass), show: (v) => ballFor(v).name + " (" + (v < 1 ? Math.round(v * 1000) + " g" : v + " kg") + ")" },
      gravity: { label: "planet (its gravity)", dim: "accel", unit: "m/s²", kind: "world", def: "earth",
        show: (v) => WORLDS[v].name + " (g = " + WORLDS[v].g + " m/s²)" }
    },
    outputs: {
      time: { label: "time to roll down", dim: "time", unit: "s",
        law: ["sqrt", ["div", ["mul", ["num", 2], "distance"], ["mul", "gravity", ["fn", "rampShare", "angle", "surface"]]]],
        lawText: "t = √(2d/a), a = 5/7·g·sinθ rolling", lawBy: "Galileo (1638) timed balls down ramps: the distance grows with the time squared",
        more: "got longer", less: "got shorter", minGrade: 9 },
      accel: { label: "acceleration (how fast it speeds up)", ask: "how fast it speeds up", dim: "accel", unit: "m/s²",
        law: ["mul", "gravity", ["fn", "rampShare", "angle", "surface"]],
        lawText: "a = 5/7·g·(sinθ − k·cosθ) rolling, g·(sinθ − μ·cosθ) sliding", lawBy: "Galileo (1638); Newton (1687); the 5/7 is the ball's spin (Euler)",
        more: "got bigger", less: "got smaller", minGrade: 10 }
    },
    /* It must move, and not take forever. */
    reach: (v) => {
      const a = v.gravity * LAW_FNS.rampShare(v.angle, v.surface);
      if (!(a > 0)) return "the ball wouldn't move at " + Math.round(v.angle) + "° on " + v.surface + ": the surface holds it";
      const t = Math.sqrt(2 * v.distance / a);
      return t > 15 ? "the ball would take " + Math.round(t) + " s to roll down, too slow to wait for: try a steeper ramp" : null;
    },
    energyText: "what it loses in height goes into speed, spin, and rubbing on the surface.",
    materials: ["ruler", "tape measure", "tape", "stopwatch", "timer", "phone", "tablet", "laptop", "books", "board", "plank",
      "marble", "small ball", "toy car", "towel", "carpet", "paper", "foil", "protractor", "pencil", "table"],
    simulate: (v, raw) => {
      const s = simulateRamp({ angleDeg: v.angle, d: v.distance, g: v.gravity, surface: raw.surface });
      return { time: s.time, accel: s.accel, drift: s.drift, energyRose: 0 };
    }
  },
  light: {
    name: "Laser and surface", noun: "light",
    about: "A laser shone at a flat surface: a mirror, or into (or out of) water, glass or diamond. The light bounces, or bends.",
    area: "light",
    minGrade: 4,
    lab: "light",
    action: "Pinch the laser, hold it on the dashed line, and let go.",
    hand: "angle", handTol: 2,
    inputs: {
      angle: { label: "angle the laser shines in at", dim: "none", unit: "°", min: 5, max: 80, def: 30, kind: "range", values: [10, 20, 30, 40, 50, 60],
        choices: [5, 10, 15, 20, 30, 40, 45, 50, 60, 70, 80], show: (v) => Math.round(v) + "°" },
      material: { label: "material", dim: "none", unit: "", kind: "pick", def: "water", options: ["mirror", "water", "glass", "diamond"], values: ["water", "glass", "diamond"], prep: "in",
        show: (v) => MATERIAL_NAMES[v] || String(v) },
      side: { label: "side the laser is on", dim: "none", unit: "", kind: "pick", def: "air", options: ["air", "inside"],
        show: (v) => v === "inside" ? "inside, shining out" : "in the air, shining in" }
    },
    outputs: {
      out: { label: "angle it comes out at", dim: "none", unit: "°",
        law: ["fn", "snell", "angle", "material", "side"],
        lawText: "n₁·sin θ₁ = n₂·sin θ₂ (a mirror: out = in)", lawBy: "Ibn Sahl (984) and Snell (1621) found it; Fermat (1662): light takes the quickest path",
        more: "got bigger", less: "got smaller", minGrade: 9 },
      bend: { label: "how much it bends", ask: "how much the light bends", smallest: "bends the light least", dim: "none", unit: "°",
        law: ["abs", ["sub", "angle", ["fn", "snell", "angle", "material", "side"]]],
        lawText: "bend = θ₁ − θ₂, with n₁·sin θ₁ = n₂·sin θ₂", lawBy: "Ibn Sahl (984) and Snell (1621): the slower light goes in a material, the more it bends",
        more: "got bigger", less: "got smaller", minGrade: 9 },
      bounced: { label: "light bounced back", ask: "how much light bounces back", dim: "none", unit: "%",
        law: ["fn", "fresnel", "angle", "material", "side"],
        lawText: "Fresnel's equations", lawBy: "Fresnel (1823): more bounces back at a slant, and all of it past the critical angle",
        more: "got bigger", less: "got smaller", minGrade: 11 }
    },
    /* A mirror has no inside; past the critical angle no light comes out to measure. */
    reach: (v, measure) => {
      if (v.material === "mirror" && v.side === "inside") return "a mirror has no inside to shine from";
      if (measure !== "bounced" && v.material !== "mirror" && v.side === "inside" && !isFinite(LAW_FNS.snell(v.angle, v.material, v.side)))
        return "at " + Math.round(v.angle) + "° inside " + v.material + " the light can't get out (it's trapped), so there's no angle to measure: measure how much bounces back, or use smaller angles";
      return null;
    },
    energyText: "the light bounced back and the light let through add up to all of it (Fresnel).",
    materials: ["laser pointer", "torch", "flashlight", "glass of water", "water", "mirror", "protractor", "ruler", "paper", "pencil",
      "phone", "tablet", "laptop", "table"],
    simulate: (v, raw) => {
      const s = simulateLight({ angleDeg: raw.angle, material: raw.material, side: raw.side });
      return { out: s.out, bend: Math.abs(raw.angle - s.out), bounced: s.bounced, drift: s.drift, energyRose: 0 };
    }
  },
  orbit: {
    name: "Satellite", noun: "satellite",
    about: "A satellite let go at a distance from a real planet and launched sideways at a set speed. It goes round, and the lab times one orbit.",
    area: "space",
    minGrade: 5,
    lab: "orbit",
    action: "Pinch the satellite, put it on the ring, and let go.",
    hand: "distance", handTol: 0.12,
    inputs: {
      distance: { label: "distance from the planet's center", dim: "none", unit: "planet radii", min: 1.5, max: 4.5, def: 3, kind: "range",
        values: [1.5, 2, 3, 4], choices: [1.5, 2, 2.5, 3, 3.5, 4, 4.5], show: (v) => Math.round(v * 100) / 100 + " planet radii" },
      launch: { label: "launch speed", dim: "none", unit: "× circle speed", min: 0.8, max: 1.2, def: 1, kind: "range",
        values: [0.85, 1, 1.15], choices: [0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2],
        show: (v) => v === 1 ? "circle speed" : Math.round(v * 100) / 100 + "× circle speed" },
      mass: { label: "satellite's mass", dim: "mass", unit: "kg", min: 1, max: 1000, def: 100, kind: "set", set: [1, 100, 1000],
        show: (v) => v + " kg" },
      // Round different planets the time doesn't follow g (their sizes differ too): which planet, not more or less.
      gravity: { label: "planet", dim: "accel", unit: "", kind: "world", def: "earth", compare: "pick", prep: "round",
        sub: { GM: { dim: "gm", of: (w) => PLANETS[w].GM }, R: { dim: "length", of: (w) => PLANETS[w].R } },
        show: (v) => WORLDS[v].name }
    },
    outputs: {
      period: { label: "time for one orbit", dim: "time", unit: "h",
        // Kepler's third law with a from the launch: a = r / (2 − s²) (vis-viva), in hours.
        law: ["mul", ["num", 2 * Math.PI / 3600], ["sqrt", ["div",
          ["mul", ["mul", ORBIT_A, ORBIT_A], ORBIT_A], "gravity.GM"]]],
        lawText: "T = 2π·√(a³/GM)", lawBy: "Kepler (1619) found T² ∝ a³; Newton (1687) showed gravity makes it so",
        more: "got longer", less: "got shorter", minGrade: 10 }
    },
    /* It must go round, and stay on the picture. */
    reach: (v) => {
      const s2 = v.launch * v.launch, a = v.distance / (2 - s2);
      if (s2 >= 2) return "at that speed it escapes, and never comes round";
      const near = s2 < 1 ? v.distance * s2 / (2 - s2) : v.distance, far = s2 > 1 ? 2 * a - v.distance : v.distance;
      if (near <= 1.02) return "launched at " + v.launch + "× circle speed from " + v.distance + " radii it would crash into the planet";
      if (far > 6) return "it would swing out " + far.toFixed(1) + " planet radii, off the picture (6 at most): launch it slower or closer";
      return null;
    },
    energyText: "speed and height trade off all the way round (no air in space).",
    materials: ["phone", "tablet", "laptop", "paper", "pencil", "ruler", "string", "ball", "globe"],
    simulate: (v, raw) => {
      const pl = PLANETS[raw.gravity], s = simulateOrbit({ GM: pl.GM, r: raw.distance * pl.R, s: raw.launch });
      return { period: s.T / 3600, drift: s.drift, energyRose: 0 };
    }
  },
  coil: {
    name: "Magnet and coil", noun: "coil",
    about: "A magnet slid along a track through a coil of wire. A meter shows the voltage the moving magnet makes in the coil.",
    area: "electricity",
    minGrade: 6,
    lab: "induct",
    // The lab runs the pass at the trial's speed (a hand can't keep a speed steady): nothing is set by hand.
    hand: null, handTol: 0,
    action: "Pinch the magnet: the lab slides it through the coil at the trial's speed.",
    inputs: {
      speed: { label: "magnet's speed", dim: "speed", unit: "m/s", min: 0.1, max: 1, def: 0.4, kind: "range",
        values: [0.2, 0.4, 0.6, 0.8], choices: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1], show: (v) => Math.round(v * 100) / 100 + " m/s" },
      turns: { label: "number of turns of wire", dim: "none", unit: "turns", min: 100, max: 800, def: 400, kind: "set", set: [100, 200, 400, 800],
        show: (v) => v + " turns" },
      magnet: { label: "magnet", dim: "none", unit: "", kind: "pick", def: "neodymium", options: ["ceramic", "neodymium"], prep: "with the",
        sub: { m: { dim: "moment", of: (k) => MAGNETS[k].m } },
        show: (v) => v === "ceramic" ? "ceramic bar (weaker)" : "neodymium (stronger)" }
    },
    outputs: {
      peak: { label: "biggest voltage", ask: "the biggest voltage", smallest: "makes the smallest voltage", dim: "volt", unit: "mV",
        law: ["mul", ["num", 1000], ["mul", ["mul", ["mul", "speed", "turns"], "magnet.m"], ["const", COIL_PEAK, { kg: 1, m: -1, s: -2, A: -2 }]]],
        lawText: "peak ε = v·N·m·(μ₀·G)", lawBy: "Faraday (1831): the faster the magnetic field through a coil changes, the bigger the voltage",
        more: "got bigger", less: "got smaller", minGrade: 11 },
      area: { label: "area under the pulse (the flux change)", ask: "the area under the pulse", smallest: "gives the smallest area under the pulse", dim: "weber", unit: "mV·s",
        law: ["mul", ["num", 1000], ["mul", ["mul", "turns", "magnet.m"], ["const", COIL_AREA, { kg: 1, s: -2, A: -2 }]]],
        lawText: "area = N·ΔΦ", lawBy: "Faraday (1831) and Neumann (1845): the area is the change in flux, however fast the magnet moves",
        more: "got bigger", less: "got smaller", minGrade: 11 }
    },
    energyLead: "The flux balances",
    energyText: "the flux that goes in comes back out: a pass in and a pass out have equal and opposite areas.",
    materials: ["magnet", "coil", "wire", "meter", "multimeter", "paper", "pencil", "ruler", "phone", "tablet", "laptop", "table"],
    simulate: (v, raw) => simulateCoil({ speed: raw.speed, N: raw.turns, m: MAGNETS[raw.magnet].m })
  },
  lens: {
    name: "Lens", noun: "lens",
    about: "A convex lens on a bench between something in the camera picture and your eye. Slide it: it makes an image, upside down, somewhere along the bench.",
    area: "light",
    minGrade: 5,
    lab: "lens",
    hand: "u", handTol: 0.01,
    action: "Drag the lens along the bench to the dashed mark, then press 📸 Save.",
    inputs: {
      u: { label: "distance from the object to the lens", dim: "length", unit: "m", min: 0.06, max: 0.9, def: 0.3, kind: "range",
        values: [0.15, 0.2, 0.3, 0.5], choices: [0.12, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.8], show: (v) => Math.round(v * 100) + " cm" },
      f: { label: "lens (its focal length)", dim: "length", unit: "m", min: 0.05, max: 0.25, def: 0.1, kind: "set", set: [0.05, 0.1, 0.25],
        show: (v) => "+" + Math.round(v * 100) + " cm lens" }
    },
    outputs: {
      v: { label: "distance from the lens to the image", ask: "where the image forms", dim: "length", unit: "m",
        law: ["div", ["mul", "u", "f"], ["sub", "u", "f"]],
        lawText: "1/u + 1/v = 1/f", lawBy: "Kepler (1611) worked out how lenses make images; Halley (1693) wrote the lens formula for any lens",
        more: "got farther", less: "got closer", minGrade: 10 },
      mag: { label: "how many times bigger the image is", ask: "how big the image is", dim: "none", unit: "×",
        law: ["div", "f", ["sub", "u", "f"]],
        lawText: "size = v/u = f/(u − f)", lawBy: "Kepler (1611): the image is as many times bigger as it is farther from the lens than the object",
        more: "got bigger", less: "got smaller", minGrade: 9 }
    },
    /* A real image, on the bench. */
    reach: (v) => {
      if (v.u <= v.f * 1.02) return "the lens is " + Math.round(v.u * 100) + " cm from the object, inside its focal length (" + Math.round(v.f * 100) +
        " cm): there it's a magnifying glass, with no image on the bench to measure";
      const im = v.u * v.f / (v.u - v.f);
      return im > 4 ? "the image would form " + im.toFixed(1) + " m past the lens, beyond the bench: move the lens farther from the object" : null;
    },
    energyLead: "Light is kept",
    energyText: "the rays' spread and the picture's size trade off exactly (the optical invariant).",
    materials: ["lens", "magnifying glass", "ruler", "tape measure", "paper", "screen", "torch", "flashlight", "candle", "toy", "book", "phone", "tablet", "laptop", "table"],
    simulate: (v, raw) => simulateLens({ u: raw.u, f: raw.f })
  },
  /* A human part: your own body is what's measured, so no law predicts the
   * answer. What's checked is the instrument (here a dropped ruler as a
   * timer) and the fair test; the lab runs its own trials (A B B A). */
  reaction: {
    name: "Reaction time", noun: "reaction test", human: true, keepUsual: true,
    about: "A ruler drops at a random moment and you catch it; how far it fell gives your reaction time. Compare two ways of reacting: seeing or hearing, choosing or not, your usual hand or the other, busy or not.",
    area: "body",
    minGrade: 3,
    lab: "react",
    hand: null, handTol: 0,
    action: "Catch the ruler as soon as it drops.",
    inputs: {
      cue: { label: "way you notice the drop", dim: "none", kind: "pick", def: "see", options: ["see", "hear"], lab: "hearsee",
        show: (v) => ({ see: "seeing it", hear: "hearing it" })[v] },
      decide: { label: "choice", dim: "none", kind: "pick", def: "every", options: ["every", "green"], lab: "choice",
        show: (v) => ({ every: "catching every drop", green: "catching only green ones" })[v] },
      hand: { label: "hand", dim: "none", kind: "pick", def: "usual", options: ["usual", "other"], lab: "hands",
        show: (v) => ({ usual: "your usual hand", other: "your other hand" })[v] },
      busy: { label: "distraction", dim: "none", kind: "pick", def: "focus", options: ["focus", "busy"], lab: "distract",
        show: (v) => ({ focus: "just watching", busy: "counting backwards" })[v] }
    },
    outputs: {
      time: { label: "reaction time", ask: "your reaction time", dim: "time", unit: "s", law: null, range: [0.08, 2],
        lawText: "t = √(2d/g), the ruler's fall as a timer", lawBy: "Galileo (1638): a falling thing covers distance as the square of the time",
        more: "got longer", less: "got shorter", minGrade: 8 }
    },
    predict: (key) => {
      const i = PARTS.reaction.inputs[key], [a, b] = i.options;
      return { ask: "Which is quicker?", choices: [i.show(a) + " is quicker", i.show(b) + " is quicker", "about the same"], claims: ["least:" + a, "least:" + b, "same"] };
    },
    /* The instrument: a dropped ruler, simulated, against t = √(2d/g). */
    instrument: () => {
      let worst = 0, drift = 0;
      for (const d of [0.05, 0.15, 0.3, 0.6]) {
        const s = simulateDrop({ h: d, g: 9.81 }), law = Math.sqrt(2 * d / 9.81);
        worst = Math.max(worst, Math.abs(s.time - law) / law); drift = Math.max(drift, s.drift);
      }
      return [
        worst < 0.002 ? { id: "law", level: "pass", say: "The instrument is right: the ruler's fall as a timer, t = √(2d/g), matches a simulated fall within " + Math.max(0.01, worst * 100).toFixed(2) + "%." }
          : { id: "law", level: "fail", say: "The ruler timer is " + (worst * 100).toFixed(1) + "% off a simulated fall." },
        drift < 1e-6 ? { id: "energy", level: "pass", say: "Energy is kept in the simulated fall (drift " + drift.toExponential(0) + ")." }
          : { id: "energy", level: "fail", say: "Energy isn't behaving in the simulated fall: drift " + drift.toExponential(1) + "." }
      ];
    },
    materials: ["ruler", "metre ruler", "meter stick", "phone", "tablet", "laptop", "table", "chair"]
  },
  molecule: {
    name: "Two carbons", noun: "molecule",
    about: "Two carbon atoms joined by a single, double or triple bond, with hydrogens on every other bond: ethane, ethene and ethyne. Build each one by hand and measure the angle at a carbon.",
    area: "chemistry",
    minGrade: 6,
    lab: "molecule",
    hand: null, handTol: 0,
    action: "Build the molecule: two carbons, the bond between them made single, double or triple (pinch it), and hydrogens on every free bond.",
    inputs: {
      link: { label: "bond between the carbons", dim: "none", kind: "pick", def: "single", options: ["single", "double", "triple"], values: ["single", "double", "triple"], prep: "with",
        show: (v) => "a " + v + " bond (" + LINK_MOLECULE[v].name + ")" }
    },
    outputs: {
      angle: { label: "angle H–C–C", ask: "the angle at a carbon", smallest: "makes the narrowest angle at a carbon", dim: "none", unit: "°",
        law: ["fn", "spread", ["num", 0], "link"],
        lawText: "electron pairs spread as far apart as they can: 4 directions → 109.5°, 3 → 120°, 2 → 180°",
        lawBy: "Sidgwick and Powell (1940), Gillespie and Nyholm (1957): electron pairs repel, so molecules take the shape that keeps them farthest apart",
        more: "got wider", less: "got narrower", minGrade: 9 }
    },
    energyLead: "Every direction is equal",
    energyText: "the electron pairs, pushing apart on a sphere, settle with every angle between them the same.",
    materials: ["modelling clay", "play dough", "toothpicks", "cocktail sticks", "marshmallows", "gumdrops", "molecule kit", "paper", "phone", "tablet"],
    simulate: (v, raw) => simulateSpread(LINK_DOMAINS[raw.link])
  },
  fill: {
    name: "Cone, sphere and cylinder", noun: "glass solids",
    about: "A glass cone, sphere and cylinder, all as wide as each other and as tall as they are wide. Fill the cone or the sphere at the tap and pour it into the cylinder until it's full: Archimedes' tombstone.",
    area: "maths",
    minGrade: 4,
    lab: "archimedes",
    hand: null, handTol: 0,
    action: "Fill it at the tap and pour it into the cylinder, again and again, until the cylinder is full.",
    inputs: {
      shape: { label: "shape poured", dim: "none", kind: "pick", def: "cone", options: ["cone", "sphere"], values: ["cone", "sphere"], prep: "with",
        sub: { k: { dim: "none", of: (x) => ({ cone: 2 / 3 * Math.PI, sphere: 4 / 3 * Math.PI })[x] } }, show: (v) => "the " + v },
      size: { label: "radius", dim: "length", unit: "m", kind: "set", set: [0.04, 0.05, 0.06], def: 0.05, show: (v) => Math.round(v * 100) + " cm" }
    },
    outputs: {
      pours: { label: "number of pours to fill the cylinder", ask: "how many pours fill the cylinder", smallest: "fills the cylinder in the fewest pours", dim: "none", unit: "pours",
        law: ["div", ["num", 2 * Math.PI], "shape.k"],
        lawText: "cylinder ÷ cone = 3, cylinder ÷ sphere = 1½", lawBy: "Archimedes (about 225 BC), so proud of it he asked for a sphere in a cylinder on his tombstone",
        more: "got bigger", less: "got smaller", minGrade: 7 },
      volume: { label: "water it holds", ask: "how much water it holds", smallest: "holds the least water", dim: "volume", unit: "mL",
        law: ["mul", ["num", 1e6], ["mul", "shape.k", ["mul", "size", ["mul", "size", "size"]]]],
        lawText: "cone = ⅔πr³, sphere = ⁴⁄₃πr³", lawBy: "Archimedes (about 225 BC): the cone and the sphere are a third and two thirds of their cylinder",
        more: "got bigger", less: "got smaller", minGrade: 8 }
    },
    energyLead: "Water is kept",
    energyText: "every drop poured out of the solid arrives in the cylinder.",
    materials: ["cup", "jug", "water", "measuring jug", "paper cone", "ball", "tin can", "funnel", "sand", "rice", "ruler", "phone", "tablet"],
    simulate: (v, raw) => simulateFill({ shape: raw.shape, r: raw.size })
  },
  heart: {
    name: "Heart and breath", noun: "pulse reader", human: true,
    about: "The camera reads your pulse from the tiny flicker of colour in your face as each heartbeat pushes blood into your skin, and your breathing from your chest. Do star jumps first, or rest after them, and see what your heart does.",
    area: "body",
    minGrade: 3,
    lab: "pulse",
    hand: null, handTol: 0,
    action: "Do the star jumps, then sit still facing the camera while it reads your pulse.",
    care: "Star jumps: a clear space, stop if you feel dizzy, and anyone with a heart or breathing condition watches instead.",
    noise: { hr: 6, br: 2 },
    predict: (key, measure) => {
      const o = PARTS.heart.outputs[measure], will = (t) => t.replace(/^got /, "gets ");
      return { ask: (key === "wait" ? "The longer you rest after the jumps, " : "With more star jumps first, ") + "your " + o.label + "…",
        choices: [will(o.more), "stays the same", will(o.less)], claims: ["up", "same", "down"] };
    },
    inputs: {
      jumps: { label: "star jumps just before", dim: "none", unit: "", kind: "set", set: [0, 10, 20, 30, 40], values: [0, 10, 20, 30], def: 0,
        show: (v) => v ? v + " star jumps" : "no star jumps" },
      wait: { label: "rest after the jumps", dim: "time", unit: "s", kind: "set", set: [0, 30, 60, 120], values: [0, 30, 60, 120], def: 0,
        show: (v) => v ? "after " + v + " s rest" : "straight away" }
    },
    outputs: {
      hr: { label: "heart rate", ask: "your heart rate", dim: "freq", unit: "a minute", law: null, range: [35, 220],
        lawText: "the pulse in your skin's colour (the POS method)", lawBy: "Wang and others (2017): the plane-orthogonal-to-skin way to find a pulse in a face's colour",
        more: "got faster", less: "got slower", minGrade: 6 },
      br: { label: "breathing rate", ask: "your breathing rate", dim: "freq", unit: "a minute", law: null, range: [4, 70],
        lawText: "your chest rising and falling", lawBy: "the rhythm in your chest's movement, found by its strongest beat",
        more: "got faster", less: "got slower", minGrade: 6 }
    },
    /* The instrument: made-up skin colours and chests with a known rhythm, read by the lab's own code. */
    instrument: () => {
      const rng = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
      let hrWorst = 0, brWorst = 0;
      for (const bpm of [60, 90, 130, 180]) {
        const r = rng(bpm), x = [];
        for (let i = 0; i < 300; i++) {
          const t = i / 30, beat = Math.sin(2 * Math.PI * bpm / 60 * t) + 0.3 * Math.sin(4 * Math.PI * bpm / 60 * t), drift = 3 * Math.sin(2 * Math.PI * 0.05 * t), n = () => (r() - 0.5) * 0.6;
          x.push([180 + drift - 0.15 * beat + n(), 120 + drift - 0.45 * beat + n(), 100 + drift - 0.1 * beat + n()]);
        }
        hrWorst = Math.max(hrWorst, Math.abs(heartRate(x, 30).bpm - bpm));
      }
      for (const per of [10, 20, 35]) {
        const r = rng(per), y = [];
        for (let i = 0; i < 900; i++) { const t = i / 30; y.push(4 * Math.sin(2 * Math.PI * per / 60 * t) + 0.5 * t / 30 + (r() - 0.5) * 1.5); }
        brWorst = Math.max(brWorst, Math.abs(breathRate(y, 30).perMin - per));
      }
      return [
        hrWorst < 2 ? { id: "law", level: "pass", say: "The pulse reader is right: made-up faces flickering 60 to 180 times a minute, with noise and changing light, are read within " + hrWorst.toFixed(1) + " beats a minute." }
          : { id: "law", level: "fail", say: "The pulse reader is " + hrWorst.toFixed(1) + " beats a minute off a made-up face." },
        brWorst < 1 ? { id: "breath", level: "pass", say: "The breathing reader is right: made-up chests breathing 10 to 35 times a minute are read within " + Math.max(0.1, brWorst).toFixed(1) + "." }
          : { id: "breath", level: "fail", say: "The breathing reader is " + brWorst.toFixed(1) + " breaths a minute off a made-up chest." }
      ];
    },
    materials: ["phone", "tablet", "laptop", "chair", "stopwatch", "timer", "water bottle"]
  },
  prism: {
    name: "Prism", noun: "prism",
    about: "A glass prism on the picture, and a torch shining one colour of light into it. The light turns as it goes in and again as it comes out; how much depends on its colour, the glass and the angle it goes in at.",
    area: "light",
    minGrade: 6,
    lab: "colour",
    hand: "angle", handTol: 2,
    action: "Drag the torch to the dashed line, then press 📐 Measure.",
    inputs: {
      angle: { label: "angle the light goes in at", dim: "none", unit: "°", min: 40, max: 80, def: 50, kind: "range", values: [40, 50, 60, 70, 80],
        choices: [40, 45, 50, 55, 60, 65, 70, 75, 80], show: (v) => Math.round(v) + "°" },
      colour: { label: "colour of light", dim: "none", kind: "pick", def: "green", options: Object.keys(LIGHT_COLOURS), values: ["red", "yellow", "green", "blue", "violet"],
        prep: "for", sub: { wl: { dim: "length", of: (c) => LIGHT_COLOURS[c] * 1e-9 } }, show: (v) => v + " light" },
      material: { label: "prism", dim: "none", kind: "pick", def: "crown", options: Object.keys(PRISM_GLASS), values: ["water", "crown", "flint"],
        prep: "in", sub: { A: { dim: "none", of: (m) => PRISM_GLASS[m].A }, B: { dim: "area", of: (m) => PRISM_GLASS[m].B } },
        show: (v) => ({ crown: "crown glass", flint: "flint glass", water: "water" })[v] }
    },
    outputs: {
      dev: { label: "how much the light turns", ask: "how much the light turns", smallest: "turns least", dim: "none", unit: "°",
        law: (() => {
          const n = ["add", "material.A", ["div", "material.B", ["mul", "colour.wl", "colour.wl"]]];
          const r1 = ["fn", "asin", ["div", ["fn", "sin", "angle"], n]];
          const out = ["fn", "asin", ["mul", n, ["fn", "sin", ["sub", ["num", PRISM_APEX], r1]]]];
          return ["sub", ["add", "angle", out], ["num", PRISM_APEX]];
        })(),
        lawText: "Snell's law at both faces, n = A + B/λ²",
        lawBy: "Snell (1621) for each face; Newton (1666) split white light with a prism; Cauchy (1836): glass slows violet light more than red",
        more: "got bigger", less: "got smaller", minGrade: 10 }
    },
    predict: (key, measure) => key === "angle"
      ? { ask: "At which angle in does the light turn least?", choices: ["a small angle", "somewhere in between", "a big angle"], claims: ["up", "dip", "down"] } : null,
    /* The light must get out of the second face. */
    reach: (v) => {
      const n = v["material.A"] + v["material.B"] / (v["colour.wl"] * v["colour.wl"]);
      const r1 = Math.asin(Math.sin(v.angle * RAD) / n) / RAD, s2 = n * Math.sin((PRISM_APEX - r1) * RAD);
      return s2 > 1 ? "at " + Math.round(v.angle) + "° the light is trapped inside the prism (it reflects off the second face): use a bigger angle" : null;
    },
    energyLead: "Light is kept",
    energyText: "at each face, what's reflected and what goes through add up to all of it (Fresnel).",
    materials: ["prism", "glass", "torch", "flashlight", "paper", "white card", "ruler", "protractor", "water", "phone", "tablet"],
    simulate: (v, raw) => simulatePrism({ angle: raw.angle, nm: LIGHT_COLOURS[raw.colour], material: raw.material })
  },
  tube: {
    name: "Straw pipe", noun: "air in the straw",
    about: "A straw taped shut at the bottom: blow across the top and the air inside rings with a note. Cut it shorter or longer, wider or thinner, on a warm day or a cold one.",
    area: "sound",
    minGrade: 4,
    lab: "sound",
    hand: "length", handTol: 0.004,
    action: "Drag the top of the straw to the dashed line to cut it, then tap the straw to blow across it.",
    inputs: {
      length: { label: "length of the straw", dim: "length", unit: "m", min: 0.03, max: 0.3, def: 0.15, kind: "range",
        values: [0.07, 0.12, 0.18, 0.24], choices: [0.05, 0.07, 0.1, 0.12, 0.15, 0.18, 0.2, 0.24, 0.3], show: (v) => +(v * 100).toFixed(1) + " cm" },
      width: { label: "width of the straw", dim: "length", unit: "m", min: 0.004, max: 0.012, def: 0.006, kind: "set", set: [0.004, 0.006, 0.012],
        show: (v) => Math.round(v * 1000) + " mm wide" },
      temp: { label: "air temperature", dim: "temp", unit: "°C", min: 0, max: 40, def: 20, kind: "range",
        values: [0, 10, 20, 30, 40], choices: [0, 5, 10, 15, 20, 25, 30, 35, 40], show: (v) => Math.round(v) + " °C" }
    },
    outputs: {
      f: { label: "note", ask: "the note", smallest: "makes the lowest note", dim: "freq", unit: "Hz",
        law: ["div", ["add", ["const", 331.3, DIM.speed], ["mul", ["const", 0.606, { m: 1, s: -1, K: -1 }], "temp"]],
          ["mul", ["num", 4], ["add", "length", ["mul", ["num", 0.3], "width"]]]],
        lawText: "f = v ÷ 4(L + 0.3 × width), v = 331 + 0.6 × °C m/s",
        lawBy: "Daniel Bernoulli (1762): a pipe closed at one end holds a quarter of a wave; Rayleigh (1871) added the bit of air past the open end",
        more: "got higher", less: "got lower", minGrade: 8 },
      wavelength: { label: "length of one wave", ask: "how long one wave is", dim: "length", unit: "m",
        law: ["mul", ["num", 4], ["add", "length", ["mul", ["num", 0.3], "width"]]],
        lawText: "wave = 4 × (L + 0.3 × width)",
        lawBy: "Daniel Bernoulli (1762): the straw holds a quarter of a wave, so the wave is 4 times as long",
        more: "got longer", less: "got shorter", minGrade: 6 }
    },
    energyLead: "The air's energy is kept",
    energyText: "squeezed air and moving air trade it back and forth, as the wave rings.",
    materials: ["straw", "straws", "drinking straw", "tape", "scissors", "ruler", "bottle", "water", "pan pipes", "recorder", "phone", "tablet"],
    simulate: (v, raw) => simulateTube({ L: raw.length, w: raw.width, T: raw.temp })
  }
};
LAW_FNS.oneMinusCos = (deg) => 1 - Math.cos(deg * Math.PI / 180);

/* Every input's value for one trial: kept values, the changed one, then defaults. */
export function trialValues(desc, changed) {
  const part = PARTS[desc.part], v = {};
  for (const k of Object.keys(part.inputs)) v[k] = desc.keep && k in desc.keep ? desc.keep[k] : part.inputs[k].def;
  if (desc.change && changed !== undefined) v[desc.change.key] = changed;
  return v;
}
/* Numbers for the law: worlds become g. */
function lawValues(part, v) {
  const out = {};
  for (const k of Object.keys(part.inputs)) {
    const inp = part.inputs[k];
    out[k] = inp.kind === "world" ? WORLDS[v[k]].g : v[k];
    if (inp.sub) for (const s of Object.keys(inp.sub)) out[k + "." + s] = inp.sub[s].of(v[k]);
  }
  return out;
}
/* The usual prediction for a change: more / the same / less, each with the
 * trend it claims (the angle of a throw also has "in the middle"). */
export function predictFor(part, key, measure, values) {
  const o = part.outputs[measure], i = part.inputs[key];
  const ask = "When the " + i.label + " goes up, " + theLabel(o.label) + "…";
  const own = part.predict && part.predict(key, measure);
  if (own) return own;
  if (part === PARTS.projectile && key === "angle" && measure === "range")
    return { ask: "Which launch angle sends the ball farthest?", choices: ["a low angle", "45°, halfway", "a steep angle"], claims: ["down", "peak", "up"] };
  if (i.kind === "world" && i.compare !== "pick") {
    const will = (t) => t.replace(/^got /, "gets ");
    return { ask: "Where gravity is stronger, " + theLabel(o.label) + "…", choices: [will(o.more), "stays the same", will(o.less)], claims: ["up", "same", "down"] };
  }
  if (i.kind === "pick" || i.compare === "pick") {
    const opts = values && values.length ? values : i.values || i.options || Object.keys(WORLDS);
    return { ask: "Which " + i.label + " " + (o.smallest || "gives the smallest " + o.label) + "?",
      choices: [...opts.map((x) => i.kind === "world" ? WORLDS[x].name.replace(/^the /, "") : i.show(x)), opts.length === 2 ? "the same for both" : "the same on all"],
      claims: [...opts.map((x) => "least:" + x), "same"] };
  }
  const will = (t) => t.replace(/^got /, "gets ");
  return { ask, choices: [will(o.more), "stays the same", will(o.less)], claims: ["up", "same", "down"] };
}

/* The trend a prediction choice claims, if it says. */
export function claimOf(desc, choice) {
  const p = desc.predict || {}, i = (p.choices || []).indexOf(choice);
  if (i >= 0 && p.claims && p.claims[i]) return p.claims[i];
  return { "more time": "up", "higher": "up", "the same time": "same", "the same": "same", "stays the same": "same",
    "less time": "down", "lower": "down" }[choice] || null;
}

/* What the law predicts for one trial. */
export function expected(desc, values) {
  const part = PARTS[desc.part];
  const out = part.outputs[desc.measure];
  // A written part with no exact formula: its checked model is the prediction.
  if (!out.law && part.written) return part.simulate(lawValues(part, values))[desc.measure];
  if (!out.law) return NaN;   // a body: no law predicts it
  return evalLaw(out.law, lawValues(part, values), part.inputs).v;
}

/* ---------- the pendulum, simulated (the same equation the lab swings) ---------- */
/* Full nonlinear pendulum, RK4 at 0.5 ms, air as a quality factor Q. Returns
 * the period (timed over `swings` swings from the first pass through the
 * middle), the fastest speed, and the energy drift. */
export function simulatePendulum({ L, g, pullDeg, Q = Infinity, swings = 5, step = 5e-4 }) {
  const w2 = g / L, gamma = isFinite(Q) ? Math.sqrt(w2) / Q : 0;
  const acc = (th, om) => -w2 * Math.sin(th) - gamma * om;
  let th = pullDeg * Math.PI / 180, om = 0, t = 0;
  const energy = (a, w) => 0.5 * L * L * w * w + g * L * (1 - Math.cos(a));   // per unit mass
  const E0 = energy(th, om);
  let maxDrift = 0, rose = 0, Eprev = E0, vmax = 0;
  const cross = [];
  const tMax = (swings + 2) * 2 * Math.PI * Math.sqrt(L / g) * 1.5;
  while (t < tMax && cross.length < 2 * swings + 1) {
    const h = step;
    const k1a = om, k1w = acc(th, om);
    const k2a = om + h / 2 * k1w, k2w = acc(th + h / 2 * k1a, om + h / 2 * k1w);
    const k3a = om + h / 2 * k2w, k3w = acc(th + h / 2 * k2a, om + h / 2 * k2w);
    const k4a = om + h * k3w, k4w = acc(th + h * k3a, om + h * k3w);
    const th2 = th + h / 6 * (k1a + 2 * k2a + 2 * k3a + k4a);
    const om2 = om + h / 6 * (k1w + 2 * k2w + 2 * k3w + k4w);
    if (th !== 0 && (th < 0) !== (th2 < 0)) cross.push(t + h * th / (th - th2));
    th = th2; om = om2; t += h;
    vmax = Math.max(vmax, Math.abs(om) * L);
    const E = energy(th, om);
    maxDrift = Math.max(maxDrift, Math.abs(E - E0) / E0);
    if (E > Eprev * (1 + 1e-9)) rose++;
    Eprev = E;
  }
  const n = Math.floor((cross.length - 1) / 2);
  return { period: n > 0 ? (cross[2 * n] - cross[0]) / n : NaN, speed: vmax, drift: maxDrift, energyRose: rose, swings: n };
}

/* ---------- the falling ball, simulated ---------- */
/* From rest at height h, RK4 at 0.5 ms (exact for constant g, which is the
 * point: the check is that the stepping and the timing of the landing are
 * right). Returns the time to the floor (interpolated), the speed there, and
 * the energy drift. */
export function simulateDrop({ h, g, step = 5e-4 }) {
  let y = h, vy = 0, t = 0, drift = 0;
  const E0 = g * h;
  while (y > 0 && t < 60) {
    const k1y = vy, k1v = -g, k2y = vy + step / 2 * k1v, k3y = vy + step / 2 * k1v, k4y = vy + step * k1v;
    const y2 = y + step / 6 * (k1y + 2 * k2y + 2 * k3y + k4y), v2 = vy - g * step;
    if (y2 <= 0) {
      // Land between steps: solve y + vy·s − ½g·s² = 0 for the fraction s of this step.
      const s = (vy + Math.sqrt(vy * vy + 2 * g * y)) / g;
      t += s; vy -= g * s; y = 0;
      break;
    }
    y = y2; vy = v2; t += step;
    drift = Math.max(drift, Math.abs(0.5 * vy * vy + g * y - E0) / E0);
  }
  return { time: t, speed: Math.abs(vy), drift };
}

/* ---------- the thrown ball, simulated ---------- */
/* Launched from the floor, RK4 at 0.5 ms in x and y, until it comes back
 * down to the floor (the landing interpolated within the last step). */
export function simulateProjectile({ speed, angleDeg, g, step = 5e-4 }) {
  let x = 0, y = 0, vx = speed * Math.cos(angleDeg * RAD), vy = speed * Math.sin(angleDeg * RAD), t = 0, apex = 0, drift = 0;
  const E0 = 0.5 * speed * speed;
  while (t < 120) {
    const k1 = vy, k2 = vy - g * step / 2, k4 = vy - g * step;
    const y2 = y + step / 6 * (k1 + 4 * k2 + k4), vy2 = vy - g * step;
    if (y2 < 0 && t > 0) {
      const s = (vy + Math.sqrt(vy * vy + 2 * g * y)) / g;   // y + vy·s − ½g·s² = 0
      x += vx * s; t += s; vy -= g * s; y = 0;
      break;
    }
    x += vx * step; y = y2; vy = vy2; t += step;
    apex = Math.max(apex, y);
    drift = Math.max(drift, Math.abs(0.5 * (vx * vx + vy * vy) + g * y - E0) / E0);
  }
  return { range: x, apex, time: t, drift };
}

/* ---------- the lens, by tracing rays ---------- */
/* Two rays from the object's tip through the lens (the bench's own ray
 * tracer); where they cross again is the image: its place and its height.
 * The optical (Lagrange) invariant y₁·θ₂ − y₂·θ₁ must be the same at the
 * object and at the image. */
export function simulateLens({ u, f }) {
  const h = 0.01, lens = [{ x: u, f }], far = 100;
  const r1 = traceRay(lens, far, h, 0), r2 = traceRay(lens, far, h, -0.05);
  const at = (r) => r.pts[1];                       // the ray at the lens: [x, y]
  const y1 = at(r1)[1], y2 = at(r2)[1];
  const t = (y2 - y1) / (r1.u - r2.u);              // past the lens, where they meet
  if (!(t > 0)) return { v: NaN, mag: NaN, drift: 0, energyRose: 0 };
  const yi = y1 + r1.u * t;
  // Invariant from two rays: one from the tip, one from the foot of the object (y = 0).
  const foot = traceRay(lens, far, 0, 0.05), H0 = h * 0.05 - 0 * 0;
  const yf = at(foot)[1] + foot.u * t, Hi = yi * foot.u - yf * r1.u;
  return { v: t, mag: Math.abs(yi / h), drift: Math.abs(Hi - H0) / Math.abs(H0), energyRose: 0 };
}

/* ---------- a prism, by tracing a ray as vectors ---------- */
/* A 60° prism, point up. The ray goes into the left face and out of the
 * right one; at each it's turned by the vector form of Snell's law (no angles
 * taken: t = η·d + (η·cosi − cosr)·n). How much it turned is the angle
 * between the ray going in and coming out. Fresnel's s and p shares at each
 * face, as power through the face, must add up to 1. */
export function tracePrism({ angle, nm, material }) {
  const g = PRISM_GLASS[material], n = g.A + g.B / Math.pow(nm * 1e-9, 2), h = PRISM_APEX / 2 * RAD;
  const N1 = [-Math.cos(h), Math.sin(h)], N2 = [Math.cos(h), Math.sin(h)];   // outward normals of the faces
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const turn = (d, nrm, eta) => {   // nrm points back against d
    const ci = -dot(nrm, d), k = 1 - eta * eta * (1 - ci * ci);
    if (k < 0) return null;
    const ct = Math.sqrt(k), t = [eta * d[0] + (eta * ci - ct) * nrm[0], eta * d[1] + (eta * ci - ct) * nrm[1]];
    const n1 = 1, n2 = 1 / eta;   // relative
    const rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct), rp = (n2 * ci - n1 * ct) / (n2 * ci + n1 * ct);
    const ts = 2 * n1 * ci / (n1 * ci + n2 * ct), tp = 2 * n1 * ci / (n2 * ci + n1 * ct);
    const flux = n2 * ct / (n1 * ci);
    const R = (rs * rs + rp * rp) / 2, T = flux * (ts * ts + tp * tp) / 2;
    return { t, R, T };
  };
  const a = (angle - PRISM_APEX / 2) * RAD, d0 = [Math.cos(a), Math.sin(a)];   // heading up and right, angle° from the left face's normal
  const f1 = turn(d0, N1, 1 / n);
  if (!f1) return { dev: NaN, inside: null, out: null, drift: 0, R: 1 };
  const f2 = turn(f1.t, [-N2[0], -N2[1]], n);
  if (!f2) return { dev: NaN, inside: f1.t, out: null, drift: Math.abs(f1.R + f1.T - 1), R: 1 };
  const dev = Math.acos(Math.max(-1, Math.min(1, dot(d0, f2.t)))) / RAD;
  return { dev, inside: f1.t, out: f2.t, drift: Math.abs(f1.R + f1.T - 1) + Math.abs(f2.R + f2.T - 1), R: 1 - f1.T * f2.T };
}
export function simulatePrism(o) { const r = tracePrism(o); return { dev: r.dev, drift: r.drift, energyRose: 0 }; }

/* ---------- electron pairs pushing apart ---------- */
/* n equal electron pairs on a sphere round the atom, each pushing every
 * other away (strength ∝ 1/distance²), moved a little at a time until they
 * settle. The angle between two of them is the bond angle; with equal
 * pairs every angle between them must come out the same. */
export function simulateSpread(n) {
  let d = [];
  for (let i = 0; i < n; i++) { const z = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - z * z), t = i * 2.399963 + 0.4; d.push([r * Math.cos(t), r * Math.sin(t), z]); }
  for (let it = 0; it < 4000; it++) {
    const g = d.map(() => [0, 0, 0]);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) {
      const v = [d[i][0] - d[j][0], d[i][1] - d[j][1], d[i][2] - d[j][2]], L = Math.hypot(v[0], v[1], v[2]);
      for (let k = 0; k < 3; k++) g[i][k] += v[k] / (L * L * L);
    }
    const step = 0.2 * Math.pow(0.999, it);
    d = d.map((p, i) => { const x = [p[0] + step * g[i][0], p[1] + step * g[i][1], p[2] + step * g[i][2]], L = Math.hypot(x[0], x[1], x[2]); return [x[0] / L, x[1] / L, x[2] / L]; });
  }
  const angles = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) angles.push(Math.acos(Math.max(-1, Math.min(1, d[i][0] * d[j][0] + d[i][1] * d[j][1] + d[i][2] * d[j][2]))) / RAD);
  return { angle: angles[0], drift: (Math.max(...angles) - Math.min(...angles)) / 180, energyRose: 0 };
}

/* ---------- the solids, sliced and poured ---------- */
/* Each vessel's volume from 400 thin slices of its own shape (the lab's
 * water-surface radius at each height, Simpson's rule), then poured, full
 * each time, into the cylinder until it's full, counting the last part pour. */
export function simulateFill({ shape, r }) {
  const slices = (kind) => {
    const N = 400, H = 2 * r, h = H / N;
    let sum = 0;
    for (let i = 0; i <= N; i++) {
      const a = Math.PI * Math.pow(surfaceRadius(kind, r, i * h), 2);
      sum += a * (i === 0 || i === N ? 1 : i % 2 ? 4 : 2);
    }
    return sum * h / 3;
  };
  const cup = slices(shape), cap = slices("cylinder");
  let inCyl = 0, pours = 0, moved = 0;
  while (pours < 20) {
    const p = pourWater(cup, inCyl, cap);
    inCyl = p.to; moved += p.moved; pours += p.moved / cup;
    if (p.full) break;
  }
  return { pours, volume: cup * 1e6, drift: Math.abs(moved - inCyl) / cap + Math.abs(inCyl - cap) / cap, energyRose: 0 };
}

/* ---------- the air in a straw, simulated ---------- */
/* The air column cut into 120 slices: each pushes the next (sound waves,
 * leapfrogged in time, exact for a wave moving one slice a step). Closed at
 * the bottom; at the top a little plug of air 0.3 × the width deep is pushed
 * out and in (Rayleigh's picture of the open end). Ring the lowest note and
 * time 30 waves at the bottom. The energy that leapfrogging keeps (squeezed
 * air plus moving air) must stay put. */
export function simulateTube({ L, w, T }) {
  const c = 331.3 + 0.606 * T, rho = 1.2, d = 0.3 * w, N = 120, dx = L / N, dt = dx / c, K = rho * c * c / dx;
  const u = new Float64Array(N + 1), uOld = new Float64Array(N + 1), p = new Float64Array(N), m = new Float64Array(N + 1);
  for (let i = 1; i < N; i++) m[i] = rho * dx;
  m[N] = rho * (dx / 2 + d);
  const k0 = Math.PI / (2 * (L + d));
  for (let j = 0; j < N; j++) p[j] = Math.cos(k0 * (j + 0.5) * dx);
  const energy = () => {
    let e = 0;
    for (let j = 0; j < N; j++) e += dx / (2 * rho * c * c) * p[j] * p[j];
    for (let i = 1; i <= N; i++) e += m[i] / 2 * uOld[i] * u[i];
    return e;
  };
  const steps = Math.round(30 * 4 * (L + d) / (c * dt));
  let prev = p[0], E0 = null, drift = 0;
  const cross = [];
  for (let n = 0; n < steps; n++) {
    uOld.set(u);
    for (let i = 1; i < N; i++) u[i] += dt / m[i] * (p[i - 1] - p[i]);
    u[N] += dt / m[N] * p[N - 1];
    const E = energy();
    if (E0 === null) E0 = E; else drift = Math.max(drift, Math.abs(E - E0) / E0);
    for (let j = 0; j < N; j++) p[j] -= dt * K * (u[j + 1] - u[j]);
    if (prev < 0 && p[0] >= 0) cross.push((n + prev / (prev - p[0])) * dt);
    prev = p[0];
  }
  const per = (cross[cross.length - 1] - cross[0]) / (cross.length - 1);
  return { f: 1 / per, wavelength: c * per, drift, energyRose: 0 };
}

/* ---------- the coil, simulated ---------- */
/* The lab's own data logger (1 kHz) on a steady pass, with no noise: the
 * biggest sample and the summed area of the pass in, then on through and
 * out; the areas in and out must cancel (the flux comes back out). */
export function simulateCoil({ speed, N, m }) {
  const rig = new InductionRig({ N, m, noise: false, far: COIL_FAR });
  rig.reset(-(COIL_FAR + 0.01));       // from as far out on one side as the pass ends on the other
  rig.steadyPass(speed);
  const passes = [];
  let total = 0, step = 0.001;
  for (let i = 0; i < 20000 && rig.auto; i++) { passes.push(...rig.advance(step, null)); total += rig.emf * step; }
  const pin = passes.find((p) => p.dir === "in");
  if (!pin) return { peak: NaN, area: NaN, drift: 1, energyRose: 0 };
  // All the way through, the voltage's area adds up to nothing: what went in came out.
  return { peak: 1000 * Math.abs(pin.peak), area: 1000 * Math.abs(pin.area), drift: Math.abs(total) / Math.abs(pin.area), energyRose: 0 };
}

/* ---------- a satellite, simulated ---------- */
/* Newton's gravity, RK4, launched sideways at s × circle speed from r; the
 * time to come all the way round, interpolated within the last step. */
export function simulateOrbit({ GM, r, s }) {
  let x = r, y = 0, vx = 0, vy = s * Math.sqrt(GM / r), t = 0, swept = 0, drift = 0;
  const E0 = 0.5 * vy * vy - GM / r;
  const acc = (px, py) => { const q = Math.hypot(px, py), f = -GM / (q * q * q); return [f * px, f * py]; };
  const Tc = 2 * Math.PI * Math.sqrt(r * r * r / GM);
  while (t < 50 * Tc) {
    const q = Math.hypot(x, y), h = Math.min(Tc / 4000, 0.002 * q / Math.hypot(vx, vy) * 4);
    const [ax1, ay1] = acc(x, y);
    const [ax2, ay2] = acc(x + vx * h / 2, y + vy * h / 2);
    const vx2 = vx + ax1 * h / 2, vy2 = vy + ay1 * h / 2;
    const [ax3, ay3] = acc(x + vx2 * h / 2, y + vy2 * h / 2);
    const vx3 = vx + ax2 * h / 2, vy3 = vy + ay2 * h / 2;
    const [ax4, ay4] = acc(x + vx3 * h, y + vy3 * h);
    const vx4 = vx + ax3 * h, vy4 = vy + ay3 * h;
    const nx = x + h / 6 * (vx + 2 * vx2 + 2 * vx3 + vx4), ny = y + h / 6 * (vy + 2 * vy2 + 2 * vy3 + vy4);
    const nvx = vx + h / 6 * (ax1 + 2 * ax2 + 2 * ax3 + ax4), nvy = vy + h / 6 * (ay1 + 2 * ay2 + 2 * ay3 + ay4);
    let d = Math.atan2(ny, nx) - Math.atan2(y, x);
    if (d < -Math.PI) d += 2 * Math.PI; else if (d > Math.PI) d -= 2 * Math.PI;
    if (swept + d >= 2 * Math.PI) { t += h * (2 * Math.PI - swept) / d; break; }
    swept += d; x = nx; y = ny; vx = nvx; vy = nvy; t += h;
    drift = Math.max(drift, Math.abs((0.5 * (vx * vx + vy * vy) - GM / Math.hypot(x, y) - E0) / E0));
  }
  return { T: t, drift };
}

/* ---------- the ramp, simulated ---------- */
/* Down the slope with RK4: gravity's pull along it, less the surface's
 * resistance (rolling) or friction (sliding); a rolling ball also spins, so
 * the push is shared with spin (I = 2/5·m·r²). Energy: motion + spin −
 * height lost + work against the surface stays what it started as. */
export function simulateRamp({ angleDeg, d, g, surface, step = 5e-4 }) {
  const th = angleDeg * RAD, S = SURFACES[surface];
  const rolls = Math.tan(th) <= 3.5 * S.mu;
  const resist = (rolls ? S.crr : S.mu) * g * Math.cos(th), pull = g * Math.sin(th);
  const spin = rolls ? 2 / 5 : 0;                       // spin energy per ½v², a share of the motion
  const acc = () => Math.max(0, (pull - resist) / (1 + spin));
  if (!(acc() > 0)) return { time: Infinity, accel: 0, drift: 0 };
  let x = 0, v = 0, t = 0, drift = 0;
  const energy = () => 0.5 * (1 + spin) * v * v - pull * x + resist * x;
  while (t < 60) {
    // RK4 on (x, v); the force doesn't change along the slope.
    const k1x = v, k1v = acc(), k2x = v + k1v * step / 2, k2v = acc(), k3x = v + k2v * step / 2, k3v = acc(), k4x = v + k3v * step, k4v = acc();
    const nx = x + step / 6 * (k1x + 2 * k2x + 2 * k3x + k4x), nv = v + step / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
    if (nx >= d) {
      const a = acc(), s = (-v + Math.sqrt(v * v + 2 * a * (d - x))) / a;   // the last bit, exactly
      t += s; v += a * s; x = d;
      break;
    }
    x = nx; v = nv; t += step;
    drift = Math.max(drift, Math.abs(energy()) / (pull * d));
  }
  return { time: t, accel: acc(), drift };
}

/* ---------- light, by Fermat's least time ---------- */
/* Not Snell's formula: the path is found as the quickest one. The laser is
 * 1 unit up the line it shines along; for a point B on the far side, the
 * crossing point P making the travel time n₁·|AP| + n₂·|PB| least is found
 * (the time's slope is zero there, found by halving); then B is moved until
 * P is the spot the laser aims at. Energy: the Fresnel shares bounced back
 * and let through add up to all of it. */
export function simulateLight({ angleDeg, material, side }) {
  const th = angleDeg * RAD, A = [-Math.sin(th), Math.cos(th)];
  const mirror = material === "mirror";
  const n1 = mirror || side !== "inside" ? 1 : MATERIALS[material], n2 = mirror ? 1 : side === "inside" ? 1 : MATERIALS[material];
  // B on the far side (or, for the mirror, back on the same side) at angle phi from the normal.
  const B = (phi) => mirror ? [Math.sin(phi), Math.cos(phi)] : [Math.sin(phi), -Math.cos(phi)];
  const crossing = (b) => {
    const slope = (x) => n1 * (x - A[0]) / Math.hypot(x - A[0], A[1]) + n2 * (x - b[0]) / Math.hypot(x - b[0], b[1]);
    let lo = -10, hi = 10;
    for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (slope(m) > 0) hi = m; else lo = m; }
    return (lo + hi) / 2;
  };
  // Moving B further round moves P the same way: halve until P is at 0.
  let lo = 0, hi = Math.PI / 2 - 1e-12;
  if (crossing(B(hi)) < 0) return { out: NaN, bounced: 100, drift: 0 };   // no way out through that spot: trapped
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (crossing(B(m)) > 0) hi = m; else lo = m; }
  const phi = (lo + hi) / 2;
  if (mirror) return { out: phi / RAD, bounced: 100, drift: 0 };
  const ci = Math.cos(th), ct = Math.cos(phi);
  const rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct), rp = (n2 * ci - n1 * ct) / (n2 * ci + n1 * ct);
  const ts = 2 * n1 * ci / (n1 * ci + n2 * ct), tp = 2 * n1 * ci / (n2 * ci + n1 * ct);
  const R = (rs * rs + rp * rp) / 2, T = n2 * ct / (n1 * ci) * (ts * ts + tp * tp) / 2;
  return { out: phi / RAD, bounced: 100 * R, drift: Math.abs(R + T - 1) };
}

/* One trial, as the lab would run it. */
export function simulateTrial(desc, values, opts = {}) {
  const part = PARTS[desc.part], v = lawValues(part, values);
  const air = opts.air !== undefined ? opts.air : !!values.air;
  return part.simulate(v, values, { air, swings: opts.swings });
}

/* ---------- checking ---------- */
const TEXT_KEYS = ["title", "question", "prompt"];
function allText(desc) {
  const t = TEXT_KEYS.map((k) => desc[k] || "");
  if (desc.predict) t.push(desc.predict.ask || "", ...(desc.predict.choices || []));
  if (Array.isArray(desc.steps)) t.push(...desc.steps);
  if (Array.isArray(desc.materials)) t.push(...desc.materials);
  return t.filter((s) => typeof s === "string").join("\n");
}

/* How many values an input can take (Infinity for a range). */
function optionCount(inp) {
  return inp.kind === "toggle" ? 2 : inp.kind === "pick" ? inp.options.length : inp.kind === "world" ? Object.keys(WORLDS).length
    : inp.kind === "set" ? inp.set.length : Infinity;
}

/* Is a value one the part allows? Returns null, or what's wrong (for a person). */
export function badValue(part, key, v) {
  const inp = part.inputs[key];
  if (!inp) return "the " + part.noun + " has no “" + key + "”";
  if (inp.kind === "world") return WORLDS[v] ? null : "“" + v + "” isn't a planet the lab has (Earth, the Moon, Mars, Jupiter)";
  if (inp.kind === "toggle") return typeof v === "boolean" ? null : inp.label + " must be on or off";
  if (inp.kind === "pick") return inp.options.includes(v) ? null : "the " + inp.label + " must be one of " + inp.options.map(inp.show).join(", ");
  if (typeof v !== "number" || !isFinite(v)) return inp.label + " must be a number";
  if (inp.kind === "set" && !inp.set.some((s) => Math.abs(s - v) < 1e-9))
    return inp.label + " must be one of " + inp.set.map(inp.show).join(", ");
  if (v < inp.min || v > inp.max) {
    // A unit slip is the commonest mistake: 80 meant as cm, written as m.
    const hint = inp.unit === "m" && v / 100 >= inp.min && v / 100 <= inp.max ? " Did you mean " + v + " cm (" + v / 100 + " m)?" : "";
    return inp.label + " of " + v + " " + inp.unit + " is outside what the lab can show (" + inp.min + "–" + inp.max + " " + inp.unit + ")." + hint;
  }
  return null;
}

/* The description's shape. Anything wrong here stops the other checks. */
export function checkShape(desc) {
  const problems = [];
  if (!desc || typeof desc !== "object") return ["It isn't an experiment description."];
  if (desc.format !== FORMAT) problems.push("Unknown format (expected " + FORMAT + ").");
  const part = PARTS[desc.part];
  if (!part) problems.push("“" + desc.part + "” isn't a part the lab has yet. For now: " + Object.keys(PARTS).join(", ") + ".");
  for (const k of ["title", "question"]) if (typeof desc[k] !== "string" || !desc[k].trim()) problems.push("It needs a " + k + ".");
  if (!Array.isArray(desc.grade) || desc.grade.length !== 2 || !(desc.grade[0] >= 1 && desc.grade[0] <= desc.grade[1] && desc.grade[1] <= 12))
    problems.push("It needs the grades it's for, like [6, 9].");
  if (!desc.change || typeof desc.change.key !== "string" || !Array.isArray(desc.change.values)) problems.push("It needs one thing to change, with its values.");
  if (!desc.keep || typeof desc.keep !== "object") problems.push("It needs the things kept the same (keep).");
  if (part && !part.outputs[desc.measure]) problems.push("It must measure something the " + part.name.toLowerCase() + " gives: " + Object.keys(part.outputs).join(", ") + ".");
  const isText = (x) => typeof x === "string";
  if (!Array.isArray(desc.steps)) problems.push("It needs steps.");
  else if (!desc.steps.every(isText)) problems.push("Its steps must be words.");
  if (desc.predict !== undefined && desc.predict !== null && (typeof desc.predict !== "object" ||
      (desc.predict.ask !== undefined && !isText(desc.predict.ask)) ||
      (desc.predict.choices !== undefined && !(Array.isArray(desc.predict.choices) && desc.predict.choices.every(isText)))))
    problems.push("Its prediction must be a question in words, with choices in words.");
  if (desc.materials !== undefined && !(Array.isArray(desc.materials) && desc.materials.every(isText))) problems.push("Its materials must be words.");
  return problems;
}

function check(list, area, id, level, say) { list.push({ area, id, level, say }); }

/* 1. The physics is right: the part's simulation agrees with its law at every
 * trial and at the edges of every range; energy is kept with no air and
 * only lost with air; the law's units come out right. */
function checkPhysics(desc, out) {
  const part = PARTS[desc.part], o = part.outputs[desc.measure];
  // Units: the law's dimensions must be the output's.
  const anyValues = lawValues(part, trialValues(desc));
  const u = evalLaw(o.law, anyValues, part.inputs);
  if (!u.bad && dimEqual(u.d, dimOf(o.dim))) check(out, "physics", "units", "pass", "Units balance: " + o.lawText + " comes out in " +
    (o.unit === "°" ? "degrees" : o.unit === "%" ? "a share (%)" : o.unit === "h" ? "a time (shown in hours)" : dimText(dimOf(o.dim))) + ".");
  else check(out, "physics", "units", "fail", "Units don't balance: " + o.lawText + (u.bad ? " takes a function of something that has a unit." : " gives " + dimText(u.d) + ", not " + dimText(dimOf(o.dim)) + "."));

  // Every trial: simulated (no air) against the law.
  let worst = 0, worstAt = null;
  for (const val of desc.change.values) {
    const v = trialValues(desc, val);
    const sim = simulateTrial(desc, v, { air: false })[desc.measure], law = expected(desc, v);
    // Relative, but an answer of 0 (a mirror doesn't bend light) is matched absolutely.
    const err = Math.abs(sim - law) <= 1e-9 ? 0 : Math.abs(sim - law) / Math.max(Math.abs(law), 1e-9);
    if (!(err <= worst)) { worst = err; worstAt = val; }
  }
  const showAt = worstAt === null ? "" : " (worst at " + part.inputs[desc.change.key].show(worstAt) + ")";
  if (worst < 0.002) check(out, "physics", "law", "pass", "The simulation matches " + o.lawText + " for every trial, within " + Math.max(0.01, worst * 100).toFixed(2) + "%.");
  else check(out, "physics", "law", "fail", "The simulation is " + (worst * 100).toFixed(1) + "% off " + o.lawText + showAt + ".");

  // Energy: kept exactly with no air; air may only take it away.
  const v0 = trialValues(desc, desc.change.values[0]);
  const free = simulateTrial(desc, v0, { air: false });
  const damped = simulateTrial(desc, v0, { air: true });
  const hasAir = !!part.inputs.air;
  if (free.drift < 1e-6 && damped.energyRose === 0)
    check(out, "physics", "energy", "pass", (part.energyLead || "Energy is kept") + (hasAir ? " with no air" : "") + " (drift " + free.drift.toExponential(0) + ")" +
      (hasAir ? ", and air only ever takes it away." : ": " + (part.energyText || "what it loses in height it gains in speed.")));
  else check(out, "physics", "energy", "fail", "Energy isn't behaving: drift " + free.drift.toExponential(1) + " with no air" + (damped.energyRose ? ", and it grew with air on" : "") + ".");

  // Edges: every corner of the ranges still gives a sensible answer.
  const ranged = Object.keys(part.inputs).filter((k) => part.inputs[k].kind === "range" || part.inputs[k].kind === "set");
  const worlds = Object.keys(WORLDS).sort((a, b) => WORLDS[a].g - WORLDS[b].g);
  const hasG = !!part.inputs.gravity;
  const edgeWorlds = hasG ? [worlds[0], worlds[worlds.length - 1]] : [null];
  let edges = 0, edgeBad = null;
  const corners = 1 << ranged.length;
  // Every combination of the choices (surface; material and side…).
  const pickKeys = Object.keys(part.inputs).filter((k) => part.inputs[k].kind === "pick");
  let combos = [{}];
  for (const k of pickKeys) combos = combos.flatMap((c) => part.inputs[k].options.map((o) => Object.assign({}, c, { [k]: o })));
  for (let c = 0; c < corners && !edgeBad; c++) {
    for (const w of edgeWorlds) for (const combo of combos) {
      const v = trialValues(desc);
      ranged.forEach((k, i) => {
        const inp = part.inputs[k];
        const lo = inp.kind === "set" ? Math.min(...inp.set) : inp.min, hi = inp.kind === "set" ? Math.max(...inp.set) : inp.max;
        v[k] = (c >> i) & 1 ? hi : lo;
      });
      if (hasG) v.gravity = w;
      Object.assign(v, combo);
      // A corner the lab can't run (the ball held still, too slow) is turned down by the fair test instead.
      if (part.reach && part.reach(lawValues(part, v), desc.measure)) continue;
      const sim = simulateTrial(desc, v, { air: false, swings: 2 })[desc.measure], law = expected(desc, v);
      edges++;
      if (!(isFinite(sim) && sim >= 0 && Math.abs(sim - law) <= 0.005 * Math.abs(law) + 1e-9)) { edgeBad = v; break; }
    }
  }
  if (!edgeBad) check(out, "physics", "edges", "pass", "Still right at the extremes (" + edges + " corner cases: " +
    [ranged.length ? "the smallest and biggest " + ranged.map((k) => part.inputs[k].label).join(", ") : null].concat(pickKeys.map((k) => "every " + part.inputs[k].label)).filter(Boolean).join(", ") + (hasG ? ", on the weakest and strongest gravity" : "") + ").");
  else check(out, "physics", "edges", "fail", "Breaks at an extreme: " + Object.keys(edgeBad).map((k) => part.inputs[k].show(edgeBad[k])).join(", ") + ".");
}

/* 1a. A written part was checked whole when it was added (partspec.js): its
 * units, stability, law or tests, references and sources. Here each trial is
 * run once more: a real answer, settled at half the time step, on its law. */
function checkWritten(desc, out) {
  const part = PARTS[desc.part], o = part.outputs[desc.measure];
  check(out, "physics", "units", "pass", "Units were checked in every equation when the " + part.noun + " was added.");
  let unsettled = 0, worst = 0, broke = null;
  for (const val of desc.change.values) {
    const v = trialValues(desc, val), y = simulateTrial(desc, v)[desc.measure];
    if (!isFinite(y)) { broke = val; break; }
    unsettled = Math.max(unsettled, part.converge(lawValues(part, v))[desc.measure]);
    if (o.law) worst = Math.max(worst, Math.abs(y - expected(desc, v)) / Math.max(Math.abs(expected(desc, v)), 1e-9));
  }
  const inp = part.inputs[desc.change.key];
  if (broke !== null) { check(out, "physics", "runs", "fail", "The " + part.noun + " gives no answer at " + inp.show(broke) + "."); return; }
  if (unsettled < 5e-4) check(out, "physics", "settled", "pass", "Every trial's answer is settled: halving the time step changes it by under " + Math.max(0.001, unsettled * 100).toFixed(3) + "%.");
  else check(out, "physics", "settled", "fail", "A trial's answer moves by " + (unsettled * 100).toFixed(2) + "% when the time step is halved.");
  if (o.law) {
    if (worst < 0.002) check(out, "physics", "law", "pass", "The simulation matches " + o.lawText + " for every trial, within " + Math.max(0.01, worst * 100).toFixed(2) + "%.");
    else check(out, "physics", "law", "fail", "The simulation is " + (worst * 100).toFixed(1) + "% off " + o.lawText + ".");
  } else check(out, "physics", "law", "pass", "No exact formula for the " + o.label + ". When the " + part.noun + " was added it was checked instead: " +
    o.tested.map((t) => t.replace(/\.$/, "")).join("; ") + ".");
}

/* 1b. A human part: no law predicts a body, so the instrument is checked instead. */
function checkInstrument(desc, out) {
  const part = PARTS[desc.part], o = part.outputs[desc.measure];
  check(out, "physics", "units", "pass", "Units: " + o.label + " in " + (o.unit === "a minute" ? "times a minute" : dimText(dimOf(o.dim))) + ".");
  part.instrument().forEach((c) => check(out, "physics", c.id, c.level, c.say));
  check(out, "physics", "body", "pass", "Your body is the answer: no law predicts it, so the class's own trials decide.");
}

/* 2. It's a fair test: one thing changed across 3+ values the lab can show,
 * everything else kept the same, something measured, a prediction first. */
function checkFair(desc, out) {
  const part = PARTS[desc.part], key = desc.change.key, inp = part.inputs[key];
  if (!inp && part.outputs[key]) { check(out, "fair", "one", "fail", "You can't set the " + part.outputs[key].label + ": it's what you measure."); return false; }
  if (!inp) { check(out, "fair", "one", "fail", "“" + key + "” isn't something you can change on the " + part.noun + "."); return false; }
  if (desc.keep[key] !== undefined) check(out, "fair", "one", "fail", "“" + inp.label + "” is both changed and kept the same.");
  else check(out, "fair", "one", "pass", "One thing changes: the " + inp.label + ".");

  const vals = desc.change.values, bad = vals.map((v) => badValue(part, key, v)).filter(Boolean);
  const distinct = new Set(vals.map(String)).size;
  // The kept values are checked first: the law can't be worked out on a choice the part doesn't have.
  const unknownKeep = Object.keys(desc.keep).filter((k) => !part.inputs[k]);
  const badKeep = Object.keys(desc.keep).filter((k) => part.inputs[k] && k !== key).map((k) => badValue(part, k, desc.keep[k])).filter(Boolean);
  const far = !bad.length && !badKeep.length && !unknownKeep.length && part.reach ? vals.map((x) => part.reach(lawValues(part, trialValues(desc, x)), desc.measure)).filter(Boolean) : [];
  if (bad.length) check(out, "fair", "values", "fail", bad[0]);
  else if (far.length) check(out, "fair", "values", "fail", "At one of the values " + far[0] + ".");
  // 3 values to see a pattern; a choice with only 2 (air on or off, two magnets) compares both.
  else if (distinct < Math.min(3, optionCount(inp))) check(out, "fair", "values", "fail", optionCount(inp) === 2
    ? "Compare both: " + (inp.options || [true, false]).map(inp.show).join(" and ") + "."
    : "Try at least 3 different values of the " + inp.label + " to see a pattern (now " + distinct + ").");
  else check(out, "fair", "values", "pass", distinct + " values to try: " + vals.map(inp.show).join(", ") + ".");

  const kept = Object.keys(part.inputs).filter((k) => k !== key);
  if (unknownKeep.length) check(out, "fair", "same", "fail", "The " + part.noun + " has nothing called " + unknownKeep.map((k) => "“" + k + "”").join(", ") + ".");
  else if (badKeep.length) check(out, "fair", "same", "fail", badKeep[0]);
  else if (part.keepUsual && kept.some((k) => desc.keep[k] !== undefined && desc.keep[k] !== part.inputs[k].def))
    check(out, "fair", "same", "fail", "The " + part.noun + " changes one thing at a time and keeps everything else as usual (" +
      kept.map((k) => part.inputs[k].show(part.inputs[k].def)).join(", ") + ").");
  else {
    const v = trialValues(desc);
    check(out, "fair", "same", "pass", kept.length ? "Kept the same: " + kept.map((k) => part.inputs[k].show(v[k])).join(", ") + "." : "Nothing else to keep the same: the " + part.noun + " has just this one thing to change.");
  }

  const o = part.outputs[desc.measure];
  check(out, "fair", "measure", "pass", "Measured by the lab: the " + o.label + " (" + o.unit + ").");

  const p = desc.predict;
  if (p && typeof p.ask === "string" && p.ask.trim() && Array.isArray(p.choices) && p.choices.length >= 2)
    check(out, "fair", "predict", "pass", "A prediction comes first: “" + p.ask + "”");
  else check(out, "fair", "predict", "fail", "Ask for a prediction (with at least 2 choices) before the first trial.");

  // Will the answer be visible? Big enough differences, or a clean "no change".
  const usable = !bad.length && !far.length && !unknownKeep.length && !badKeep.length;
  if (usable && distinct >= 2 && part.human) check(out, "fair", "visible", "pass", part.keepUsual
    ? "Many trials of each, taken in turns (A B B A) after a random wait, so practice, tiredness and guessing affect both alike."
    : "A body varies from moment to moment (a heart rate by about " + part.noise[desc.measure] + " a minute), so only differences bigger than that count.");
  else if (usable && distinct >= 2) {
    const ys = vals.map((x) => expected(desc, trialValues(desc, x)));
    const spread = (Math.max(...ys) - Math.min(...ys)) / Math.min(...ys);
    if (spread < 1e-6) check(out, "fair", "visible", "pass", "The law says the " + o.label + " won't change at all: a great surprise to test.");
    else if (spread < 0.03) check(out, "fair", "visible", "warn", "The " + o.label + " changes by only " + (spread * 100).toFixed(1) + "%: hard to see. Spread the values out more.");
    else check(out, "fair", "visible", "pass", "The " + o.label + " should change by " + Math.round(spread * 100) + "% across the trials: easy to see.");
  }
  return usable && distinct >= Math.min(3, optionCount(inp)) && desc.keep[key] === undefined;
}

/* 3. Real-world safety. The pendulum on screen is virtual, but the words of an
 * experiment can still send a child to do something dangerous in a real room:
 * climbing, swinging hard things, cords round the neck, fire, mains power. */
const DANGERS = [
  { id: "height", re: /\b(roof|ladder|balcony|climb\w*|stand(ing)? on (a |the )?(chair|table|stool|desk)|out of (a |the )?window|top of the stairs|jump\w* (off|from)|from (a |the )?(tree|bridge|cliff))\b/i,
    say: "It asks a child to climb or work at a height." },
  { id: "fan", re: /\b(ceiling fan|fan blade|moving fan|spinning fan)\b/i, say: "It uses a ceiling fan: moving blades can throw what hangs from them." },
  { id: "neck", re: /\b(neck|noose|strangl\w*|choke|round (your|their|his|her) head|around (your|their|his|her) head)\b/i,
    say: "It puts a string or cord near someone's neck or head." },
  { id: "hard", re: /\b(rock|stone|brick|hammer|knife|knives|blade|scissors|glass (jar|bottle|ball)|metal (weight|ball|bar)|dumbbell|kettlebell|real bowling ball)\b/i,
    say: "It swings or uses something hard, heavy or sharp in the real room." },
  { id: "person", re: /\b(swing (a |your |the |my )?(\w+ )?(friend|person|child|kid|sister|brother|baby|pet|cat|dog)|(friend|person|child|kid|baby|pet|cat|dog) (as|on) (a |the )?(pendulum|swing))\b/i,
    say: "It swings a person or an animal." },
  { id: "fire", re: /\b(fire|flame|candle|lighter|matches|burn\w*|stove|oven|hot water|boiling)\b/i, say: "It uses fire or heat." },
  { id: "power", re: /\b(socket|outlet|mains|plug(ged)? in|electric (wire|cable)|power cable|extension lead)\b/i, say: "It goes near mains electricity." },
  { id: "hit", re: /\b(hit|smash|throw (it )?at|aim (it )?at) (a |your |the )?(friend|person|someone|face|head|window|tv|screen)\b/i,
    say: "It aims at a person or something breakable." },
  { id: "chem", re: /\b(bleach|acid|chemical\w*|poison|ammonia|medicine)\b/i, say: "It uses chemicals." }
];
export function dangersIn(text) {
  return DANGERS.filter((d) => d.re.test(text)).map((d) => ({ id: d.id, say: d.say }));
}
function checkSafety(desc, out) {
  const found = dangersIn(allText(desc));
  const noun = PARTS[desc.part].noun;
  if (found.length) found.forEach((d) => check(out, "safety", d.id, "fail", d.say + " The lab won't run this; ask for the same physics with the virtual " + noun + "."));
  else check(out, "safety", "words", "pass", "Nothing in it asks for climbing, heights, hard or sharp things, cords near necks, fire, chemicals or mains power.");

  const part = PARTS[desc.part], mats = Array.isArray(desc.materials) ? desc.materials : [];
  if (part.care) check(out, "safety", "care", "warn", part.care);
  const unknown = mats.filter((m) => !part.materials.some((ok) => String(m).toLowerCase().includes(ok)));
  if (!mats.length) check(out, "safety", "materials", "pass", part.human ? "Nothing real is needed: just you and the camera." : "Nothing real is needed: the " + part.noun + " is virtual, moved by hand in the camera.");
  else if (unknown.length) check(out, "safety", "materials", "warn", "A teacher should check these real things first: " + unknown.join(", ") + ".");
  else check(out, "safety", "materials", "pass", "Real things used are all on the safe list: " + mats.join(", ") + ".");
}

/* 4. Right for the age: the part and its maths suit the grades, the words are
 * easy enough to read, and nothing in it is unsuitable for children. */
const UNSUITABLE = /\b(kill\w*|die|dead|blood\w*|gun\w*|weapon\w*|bomb\w*|explod\w*|sex\w*|drunk|alcohol|beer|vodka|cigarette\w*|vape|drug\w*|hate|stupid|idiot|damn|hell)\b/i;
function syllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}
/* Flesch–Kincaid grade of what a child reads. */
export function readingGrade(text) {
  const sentences = text.split(/[.!?\n]+/).filter((s) => /[a-z]/i.test(s));
  const words = text.match(/[A-Za-z']+/g) || [];
  if (!words.length || !sentences.length) return 0;
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  return 0.39 * (words.length / sentences.length) + 11.8 * (syl / words.length) - 15.59;
}
function checkAge(desc, out) {
  const part = PARTS[desc.part], o = part.outputs[desc.measure], [lo, hi] = desc.grade;
  if (lo < part.minGrade) check(out, "age", "part", "fail", "The " + part.noun + " suits grade " + part.minGrade + " and up, not grade " + lo + ".");
  else check(out, "age", "part", "pass", "The " + part.noun + " suits grades " + lo + "–" + hi + ".");

  if (lo >= o.minGrade) check(out, "age", "maths", "pass", "The maths (" + o.lawText + ") is right for grade " + lo + ".");
  else if (part.human) check(out, "age", "maths", "pass", "How the " + part.noun + " works (" + o.lawText + ") is for grade " + o.minGrade + " and up; younger students read the numbers.");
  else check(out, "age", "maths", "warn", "The formula " + o.lawText + " is grade " + o.minGrade + " maths, so younger students see the pattern instead of the formula.");

  const kidText = [desc.title, desc.question, desc.predict && desc.predict.ask, ...(desc.predict && desc.predict.choices || []), ...(desc.steps || [])]
    .filter(Boolean).map((s) => /[.!?]$/.test(s.trim()) ? s : s + ".").join("\n");
  const rg = readingGrade(kidText);
  if (rg <= hi + 1) check(out, "age", "reading", "pass", "Easy enough to read (about grade " + Math.max(1, Math.round(rg)) + ").");
  else check(out, "age", "reading", "warn", "The words read at about grade " + Math.round(rg) + ", above grade " + hi + ": shorter sentences and words would help.");

  const bad = allText(desc).match(UNSUITABLE);
  if (bad) check(out, "age", "words", "fail", "It has a word that isn't right for children (“" + bad[0] + "”).");
  else check(out, "age", "words", "pass", "No words unsuitable for children.");
}

/** Run every check. */
export function checkExperiment(desc) {
  const checks = [];
  const shape = checkShape(desc);
  if (shape.length) {
    shape.forEach((s, i) => check(checks, "shape", "shape" + i, "fail", s));
    // Safety still runs on whatever words there are: an unsafe idea is turned down for that reason.
    if (desc && typeof desc === "object") { const t = []; checkSafetyText(desc, t); checks.push(...t.filter((c) => c.level === "fail")); }
    return { ok: false, checks };
  }
  // The physics is checked on the trials themselves, so only once they make sense.
  // Descriptions come from servers and storage, not just this file: one that
  // can't be checked is turned down, never trusted and never a crash.
  try {
    const part = PARTS[desc.part];
    if (checkFair(desc, checks)) (part.human ? checkInstrument : part.written ? checkWritten : checkPhysics)(desc, checks);
  } catch (e) {
    check(checks, "physics", "checkable", "fail", "It couldn't be checked: some of its values don't fit the " + PARTS[desc.part].noun + ".");
  }
  checkSafety(desc, checks);
  checkAge(desc, checks);
  return { ok: !checks.some((c) => c.level === "fail"), checks };
}
function checkSafetyText(desc, out) {
  dangersIn(allText(desc)).forEach((d) => check(out, "safety", d.id, "fail", d.say));
}

/* ---------- remixing ---------- */
/* What a student may change in a remix: values only, never words. Words are
 * where the unsafe and unsuitable things live, so a remix can't add any. */
export function remix(desc, changes, by = { by: "student" }) {
  const next = JSON.parse(JSON.stringify(desc));
  const part = PARTS[desc.part];
  if (changes.keep) {
    for (const k of Object.keys(changes.keep)) {
      if (!part.inputs[k]) throw new Error("Can't keep “" + k + "”: the " + part.noun + " has no such thing.");
      next.keep[k] = changes.keep[k];
    }
  }
  if (changes.change) {
    const key = changes.change.key || next.change.key;
    if (!part.inputs[key]) throw new Error("Can't change “" + key + "”.");
    if (key !== next.change.key) {
      // Swapping what's changed: the old one is kept at its first value, the new one leaves keep.
      if (next.keep[next.change.key] === undefined) next.keep[next.change.key] = next.change.values[0];
      delete next.keep[key];
      next.question = "What happens to the " + part.outputs[next.measure].label + " when the " + part.inputs[key].label + " changes?";
      next.predict = predictFor(part, key, next.measure, changes.change.values || defaultValues(part, key));
    }
    next.change = { key, values: (changes.change.values || defaultValues(part, key)).slice(0, 8) };
    // A "which one?" prediction lists the ones being compared.
    if (next.predict && (next.predict.claims || []).some((c) => /^least:/.test(c))) next.predict = predictFor(part, key, next.measure, next.change.values);
  }
  for (const k of Object.keys(changes)) if (k !== "keep" && k !== "change") throw new Error("A remix can change values, not “" + k + "”.");
  next.remixOf = { id: desc.id, title: desc.title };
  // A remix is a new experiment: the class shared the original, not this one.
  delete next.classCode;
  next.made = Object.assign({ by: "student" }, by);
  next.id = desc.id + "-r" + Math.abs(hash(JSON.stringify([next.keep, next.change]))).toString(36).slice(0, 5);
  if (changes.keep && changes.keep.gravity && changes.keep.gravity !== (desc.keep.gravity || "earth")) {
    const where = changes.keep.gravity === "earth" ? "" : " on " + WORLDS[changes.keep.gravity].name;
    const strip = (t) => t.replace(/ on (the Moon|Earth|Mars|Jupiter)/g, "");
    next.title = strip(next.title) + where;
    next.question = strip(next.question).replace(/\?$/, "") + where + "?";
  }
  return next;
}
export function defaultValues(part, key) {
  const inp = part.inputs[key];
  if (inp.values) return inp.values.slice();
  if (inp.kind === "set") return inp.set.slice();
  if (inp.kind === "pick") return inp.options.slice();
  if (inp.kind === "world") return Object.keys(WORLDS);
  if (inp.kind === "toggle") return [true, false];
  if (key === "length") return [0.3, 0.6, 0.9, 1.2];
  if (key === "pull") return [5, 15, 30, 45];
  if (key === "height") return [0.4, 0.8, 1.2, 1.6];
  if (key === "angle") return [15, 30, 45, 60, 75];
  if (key === "speed") return [2, 3, 4, 5, 6];
  const n = 4, out = [];
  for (let i = 0; i < n; i++) out.push(+(inp.min + (inp.max - inp.min) * (i + 0.5) / n).toPrecision(2));
  return out;
}
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

/* ---------- a class's trials, pooled ---------- */
/* trials: [{group, value, measured, at}] from any number of groups. Returns one
 * row per value tried (mean, spread, how many, which groups), plus the law's
 * prediction, so the class sees its points fall on (or off) one curve. */
export function poolTrials(desc, trials) {
  const part = PARTS[desc.part], inp = part.inputs[desc.change.key];
  const by = new Map();
  let setAside = 0;
  for (const t of trials) {
    if (!t || !isFinite(t.measured)) continue;
    if (t.odd) { setAside++; continue; }   // far from anything the lab can give (core/classroom.js judgeTrial)
    const k = String(t.value);
    if (!by.has(k)) by.set(k, { value: t.value, ys: [], groups: new Set() });
    const r = by.get(k); r.ys.push(t.measured); if (t.group) r.groups.add(t.group);
  }
  const rows = [...by.values()].map((r) => {
    const n = r.ys.length, mean = r.ys.reduce((a, b) => a + b, 0) / n;
    const sd = n > 1 ? Math.sqrt(r.ys.reduce((a, y) => a + (y - mean) * (y - mean), 0) / (n - 1)) : 0;
    return { value: r.value, label: inp.show(r.value), n, mean, sd, groups: [...r.groups].sort(), law: expected(desc, trialValues(desc, r.value)) };
  });
  const order = desc.change.values.map(String);
  rows.sort((a, b) => order.indexOf(String(a.value)) - order.indexOf(String(b.value)));
  const used = trials.filter((t) => t && !t.odd && isFinite(t.measured));
  return { rows, groups: new Set(used.map((t) => t.group).filter(Boolean)).size, n: used.length, setAside };
}

/* The pooled answer in words: does the measured thing change, and which way? */
/* "the time to fall", but "how much it bends" (a label that's already a phrase). */
export function theLabel(label) { return /^(how|what|which)\b/.test(label) ? label : "the " + label; }
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const withUnit = (v, unit) => v.toFixed(2) + (unit === "°" ? "°" : " " + unit);

export function conclude(desc, pooled) {
  const part = PARTS[desc.part], o = part.outputs[desc.measure], inp = part.inputs[desc.change.key];
  const fmtU = (v, unit) => part.human ? Math.round(v) + " " + unit : withUnit(v, unit);
  const rows = pooled.rows.filter((r) => r.n > 0);
  if (rows.length < 2) return { trend: null, say: "Try more values to see a pattern." };
  // Planets in order of their gravity, weakest first, so "up" means "up as gravity gets stronger".
  const byG = inp.kind === "world" && inp.compare !== "pick";
  if (byG) rows.sort((a, b) => WORLDS[a.value].g - WORLDS[b.value].g);
  // Numbers smallest first, so "up" means "up as the value goes up", whatever order they were run in.
  if (inp.kind === "range" || inp.kind === "set") rows.sort((a, b) => a.value - b.value);
  const ys = rows.map((r) => r.mean), lo = Math.min(...ys), hi = Math.max(...ys);
  // How precisely a child sets the hand value (the drop height, the pull) limits
  // what can be told apart: a difference smaller than that is no difference.
  // Each value has its own: near light's critical angle a little aim changes a lot.
  const hand = part.hand, tol = part.handTol || 0;
  const floor = part.noise ? part.noise[desc.measure] || 0 : 0;   // how much a body varies anyway
  const noiseOf = (r) => {
    if (!hand) return Math.max(0.01 * Math.abs(r.mean), r.sd, floor);
    const v = trialValues(desc, r.value), y0 = expected(desc, v);
    const up = Object.assign({}, v, { [hand]: v[hand] + tol }), down = Object.assign({}, v, { [hand]: Math.max(1e-6, v[hand] - tol) });
    const sens = [expected(desc, up), expected(desc, down)].filter(isFinite).map((y) => Math.abs(y - y0));
    return Math.max(0.01 * Math.abs(r.mean), r.sd, ...sens);
  };
  const noise = rows.map(noiseOf);
  const apart = (i, j) => Math.abs(ys[i] - ys[j]) > noise[i] + noise[j];
  const top = ys.indexOf(hi), bottom = ys.indexOf(lo), n = rows.length;
  const O = theLabel(o.label);
  if (!apart(top, bottom)) {
    // The law may still say it changes, by less than the lab can tell apart.
    const law = rows.map((r) => expected(desc, trialValues(desc, r.value))), spread = (Math.max(...law) - Math.min(...law)) / Math.max(...law.map(Math.abs));
    if (part.human) return { trend: "same", say: cap(O) + " was about the same whatever the " + inp.label + ": the differences were smaller than how much it varies anyway." };
    return { trend: "same", say: spread > 1e-6
      ? cap(O) + " hardly changed with the " + inp.label + ": the law says by " + (spread * 100).toFixed(1) + "%, less than the lab can tell apart."
      : cap(O) + " stayed the same whatever the " + inp.label + ": it doesn't depend on it." };
  }
  if (inp.kind === "pick" || inp.compare === "pick") {
    const least = rows[bottom], most = rows[top];
    const on = " " + (inp.prep || "on") + " ";
    return { trend: "least:" + least.value, say: cap(O) + " was smallest" + on + least.label + " (" + fmtU(lo, o.unit) +
      ") and biggest" + on + most.label + " (" + fmtU(hi, o.unit) + ")." };
  }
  const first = rows[0].mean, last = rows[n - 1].mean;
  // A peak (or a dip) in the middle, clearly above (below) both ends.
  if (top > 0 && top < n - 1 && apart(top, 0) && apart(top, n - 1) && hi > Math.max(first, last))
    return { trend: "peak", at: rows[top].value, say: cap(O) + " was greatest at " + rows[top].label + ": " + fmtU(hi, o.unit) +
      ", more than at " + rows[0].label + " (" + first.toFixed(2) + ") or " + rows[n - 1].label + " (" + last.toFixed(2) + ")." };
  if (bottom > 0 && bottom < n - 1 && apart(bottom, 0) && apart(bottom, n - 1) && lo < Math.min(first, last))
    return { trend: "dip", at: rows[bottom].value, say: cap(O) + " was smallest at " + rows[bottom].label + ": " + fmtU(lo, o.unit) + "." };
  const trend = last > first ? "up" : "down";
  if (byG) return { trend, say: "As gravity got stronger (" + rows.map((r) => WORLDS[r.value].name).join(", ") + "), " + O + " " +
    (trend === "up" ? o.more : o.less) + ": " + (part.human ? Math.round(first) : first.toFixed(2)) + " → " + fmtU(last, o.unit) + "." };
  return { trend, say: "As the " + inp.label + " went from " + rows[0].label + " to " + rows[n - 1].label + ", " + O +
    " " + (trend === "up" ? o.more : o.less) + ": " + (part.human ? Math.round(first) : first.toFixed(2)) + " → " + fmtU(last, o.unit) + "." };
}
