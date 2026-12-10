/* Parts an agent writes, and the checks a new part must pass before any
 * experiment can be built from it.
 *
 * A hand-built part (experiment.js PARTS) carries its own simulation code. A
 * written part carries none: it is plain data, and the lab does the running.
 * It says what you can set (inputs), what moves (state, with where it starts
 * and how fast each thing changes), how each result is read off the motion
 * (measure), the law that should predict it, numbers to check it against, and
 * where the law comes from. So:
 *   - no code an agent wrote ever runs on a child's tablet;
 *   - a result is always measured from the simulated motion, so a part can't
 *     pass by copying its law into its simulation;
 *   - the units of every equation can be checked, not just the law's.
 *
 *   {
 *     format: "physics-lab/part@1", id: "spring", name, noun, about, area, minGrade, action,
 *     inputs:  {mass: {label, dim: "mass" | {kg: 1, s: -2}, unit, min, max, def}},   // ranges
 *     state:   {x: {dim: "length", start: "pull"}, v: {dim: "speed", start: ["num", 0]}},
 *     rates:   {x: "v", v: ["neg", ["mul", ["div", "stiffness", "mass"], "x"]]},     // d/dt of each
 *     energy:  expression that should stay the same (optional, but checked when given),
 *     energyKind: "kept" (the default) | "lost": with friction or air it may only go down,
 *     run:     {step: 2e-4 | expr, limit: 60 | expr, stop: {crossings: "x", count: 5} | {when: expr}},
 *     outputs: {period: {label, dim, unit, measure: {kind: "period", of: "x"} | {kind: "max", of: expr}
 *                 | {kind: "time"} | {kind: "at", of: expr}, law, lawText, lawBy, minGrade, more, less,
 *                 tests: [..]}},   // with no exact law: limits, special cases, bounds, trends (see testShape)
 *     references: [{values: {...}, output, value, tol, kind: "published"|"measured"|"worked", cite}],
 *     sources: [{for: outputKey, cite, url}],
 *     materials: [..]
 *   }
 *
 * Expressions are the same small trees as a hand-built part's law: names,
 * ["num", n], ["const", n, dims], mul, div, add, sub, neg, ["pow", a, n],
 * sqrt, abs, sin, cos (of radians), ln and exp (of a plain number).
 *
 * Every part is also checked by scaling: measured in other units, every
 * answer must change just as its units say.
 *
 * checkPart(spec) → {ok, checks: [{area, id, level, say}]}, areas shape | units
 * | stability | law | reference | sources | safety. registerPart(spec) adds a
 * part that passes to PARTS, where experiments are built and checked as usual.
 */
import { PARTS, dimOf, dimEqual, dimText, dangersIn, readingGrade } from "./experiment.js";

export const PART_FORMAT = "physics-lab/part@1";
const ARITY = { num: 1, const: 2, mul: 2, div: 2, add: 2, sub: 2, neg: 1, pow: 2, sqrt: 1, abs: 1, sin: 1, cos: 1, ln: 1, exp: 1 };
const DIM_NAMES = ["length", "mass", "time", "accel", "speed", "gm", "area", "volume", "freq", "none"];
const UNITS = ["m", "kg", "s", "A", "K"];
const MAX_STEPS = 400000;
const LAW_TOL = 0.002, STABLE_TOL = 5e-4, DRIFT_TOL = 1e-6;

/* ---------- expressions ---------- */
function names(expr, out = new Set()) {
  if (typeof expr === "string") out.add(expr);
  else if (Array.isArray(expr) && expr[0] !== "num" && expr[0] !== "const") expr.slice(1).forEach((e) => typeof e !== "number" && names(e, out));
  return out;
}
/* What's wrong with an expression's shape (or null). */
function badExpr(expr, known) {
  if (typeof expr === "string") return known.has(expr) ? null : "“" + expr + "” isn't an input or something that moves";
  if (!Array.isArray(expr) || !(expr[0] in ARITY)) return "“" + JSON.stringify(expr) + "” isn't an expression the lab knows";
  const [op, a, b] = expr;
  if (expr.length !== ARITY[op] + 1) return op + " takes " + ARITY[op] + " argument" + (ARITY[op] > 1 ? "s" : "");
  if (op === "num") return typeof a === "number" && isFinite(a) ? null : "a number must be a number";
  if (op === "const") return typeof a === "number" && isFinite(a) && goodDim(b) ? null : "a constant needs a number and its units";
  if (op === "pow") return typeof b === "number" && isFinite(b) ? badExpr(a, known) : "a power must be a plain number";
  return badExpr(a, known) || (ARITY[op] === 2 ? badExpr(b, known) : null);
}
function goodDim(d) {
  if (typeof d === "string") return DIM_NAMES.includes(d);
  return !!d && typeof d === "object" && !Array.isArray(d) && Object.keys(d).every((u) => UNITS.includes(u) && typeof d[u] === "number" && isFinite(d[u]));
}
function mulD(a, b, k = 1) {
  const o = {};
  for (const u of UNITS) { const e = (a[u] || 0) + k * (b[u] || 0); if (Math.abs(e) > 1e-12) o[u] = e; }
  return o;
}
const powD = (a, p) => mulD({}, a, p);
/* An expression's units, and whether it does something units forbid (adds unlike things, takes sin of metres). */
function dimsOf(expr, table) {
  if (typeof expr === "string") return { d: table[expr], bad: false };
  const [op, a, b] = expr;
  if (op === "num") return { d: {}, bad: false };
  if (op === "const") return { d: dimOf(b), bad: false };
  const x = dimsOf(a, table);
  if (op === "neg" || op === "abs") return x;
  if (op === "sqrt") return { d: powD(x.d, 0.5), bad: x.bad };
  if (op === "pow") return { d: powD(x.d, b), bad: x.bad };
  if (op === "sin" || op === "cos" || op === "ln" || op === "exp") return { d: {}, bad: x.bad || Object.keys(x.d).length > 0 };
  const y = dimsOf(b, table);
  if (op === "mul") return { d: mulD(x.d, y.d), bad: x.bad || y.bad };
  if (op === "div") return { d: mulD(x.d, y.d, -1), bad: x.bad || y.bad };
  return { d: x.d, bad: x.bad || y.bad || !dimEqual(x.d, y.d) };   // add, sub
}
/* An expression as a fast function of an environment of numbers. */
function compile(expr) {
  if (typeof expr === "string") return (e) => e[expr];
  const [op, a, b] = expr;
  if (op === "num" || op === "const") return () => a;
  const f = compile(a);
  if (op === "neg") return (e) => -f(e);
  if (op === "abs") return (e) => Math.abs(f(e));
  if (op === "sqrt") return (e) => Math.sqrt(f(e));
  if (op === "sin") return (e) => Math.sin(f(e));
  if (op === "cos") return (e) => Math.cos(f(e));
  if (op === "ln") return (e) => Math.log(f(e));
  if (op === "exp") return (e) => Math.exp(f(e));
  if (op === "pow") return (e) => Math.pow(f(e), b);
  const g = compile(b);
  if (op === "mul") return (e) => f(e) * g(e);
  if (op === "div") return (e) => f(e) / g(e);
  if (op === "add") return (e) => f(e) + g(e);
  return (e) => f(e) - g(e);
}

/* ---------- running a part ---------- */
/* RK4 at the part's step until its stop, reading each output off the motion.
 * Returns {outs, drift, rose, finished, blew, steps, still}: still lists outputs whose
 * measured quantity never changed (set at the start, not found by moving). */
let memo = null;   // while checkPart runs: the same run is asked for many times
export function runPart(spec, values, stepK = 1, limitK = 1) {
  // The step and the time limit: a number of seconds, or a formula of the inputs
  // (RC/2000), so a part whose time scale spans decades still steps finely enough.
  const at = (x, d) => x === undefined ? d : typeof x === "number" ? x : compile(x)(values);
  const step = at(spec.run.step) * stepK, limit = at(spec.run.limit, 60) * limitK;
  if (!(step > 0 && limit > 0 && isFinite(step) && isFinite(limit)))
    return { outs: Object.fromEntries(Object.keys(spec.outputs).map((k) => [k, NaN])), drift: 0, rose: 0, finished: false, blew: true, steps: 0, still: [] };
  if (memo) {
    const key = JSON.stringify([values, step, limit]);
    if (!memo.has(key)) memo.set(key, runOnce(spec, values, step, limit));
    return memo.get(key);
  }
  return runOnce(spec, values, step, limit);
}
function runOnce(spec, values, step, limit) {
  const keys = Object.keys(spec.state), n = keys.length;
  const rate = keys.map((k) => compile(spec.rates[k]));
  const env = Object.assign({}, values);
  let y = keys.map((k) => compile(spec.state[k].start)(env));
  const put = (s) => { for (let i = 0; i < n; i++) env[keys[i]] = s[i]; };
  const deriv = (s) => { put(s); return rate.map((f) => f(env)); };
  const energy = spec.energy ? compile(spec.energy) : null;
  const stop = spec.run.stop, lossy = spec.energyKind === "lost";
  const when = stop.when ? compile(stop.when) : null;
  const outKeys = Object.keys(spec.outputs);
  const ms = outKeys.map((k) => spec.outputs[k].measure);
  const of = ms.map((m) => m.of && m.kind !== "period" ? compile(m.of) : null);
  const crossVar = (name) => keys.indexOf(name);
  const cross = ms.map(() => []);
  const watch = new Set(ms.filter((m) => m.kind === "period").map((m) => m.of));
  if (stop.crossings) watch.add(stop.crossings);
  const crossings = {};
  for (const w of watch) crossings[w] = [];
  put(y);
  const E0 = energy ? energy(env) : 0;
  const lo = of.map((f) => f ? f(env) : NaN), hi = lo.slice(), max = of.map((f) => f ? Math.abs(f(env)) : 0);
  let t = 0, steps = 0, drift = 0, rose = 0, finished = false, blew = false, at = null, tEnd = NaN, Eprev = E0;
  let gPrev = when ? when(env) : 0;
  while (t < limit && steps < MAX_STEPS) {
    const h = step;
    const k1 = deriv(y);
    const k2 = deriv(y.map((v, i) => v + h / 2 * k1[i]));
    const k3 = deriv(y.map((v, i) => v + h / 2 * k2[i]));
    const k4 = deriv(y.map((v, i) => v + h * k3[i]));
    const y2 = y.map((v, i) => v + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    steps++;
    if (y2.some((v) => !isFinite(v))) { blew = true; break; }
    for (const w of watch) {
      const i = crossVar(w), a = y[i], b = y2[i];
      if (a !== 0 && (a < 0) !== (b < 0)) crossings[w].push(t + h * a / (a - b));
    }
    put(y2);
    if (when) {
      const g = when(env);
      if (gPrev > 0 && g <= 0) {
        // The stop falls inside this step: go back to the moment it crossed.
        const f = gPrev / (gPrev - g);
        y = y.map((v, i) => v + f * (y2[i] - v)); put(y);
        t += f * h; tEnd = t; finished = true;
        of.forEach((fn, j) => { if (fn) { const v = fn(env); lo[j] = Math.min(lo[j], v); hi[j] = Math.max(hi[j], v); max[j] = Math.max(max[j], Math.abs(v)); } });
        at = of.map((fn) => fn ? fn(env) : NaN);
        break;
      }
      gPrev = g;
    }
    y = y2; t += h;
    of.forEach((fn, j) => { if (fn) { const v = fn(env); if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; const m = Math.abs(v); if (m > max[j]) max[j] = m; } });
    if (energy) {
      const E = energy(env);
      drift = Math.max(drift, Math.abs(E - E0) / Math.max(Math.abs(E0), 1e-300));
      if (E > Eprev + 1e-12 * Math.abs(E0)) rose++;
      Eprev = E;
    }
    if (stop.crossings && crossings[stop.crossings].length >= 2 * stop.count + 1) { finished = true; tEnd = t; at = of.map((fn) => fn ? fn(env) : NaN); break; }
  }
  const outs = {}, still = [];
  outKeys.forEach((k, j) => {
    const m = ms[j];
    if (!finished) { outs[k] = NaN; return; }
    if (m.kind === "period") {
      const c = crossings[m.of], p = Math.floor((c.length - 1) / 2);
      outs[k] = p > 0 ? (c[2 * p] - c[0]) / p : NaN;
    } else if (m.kind === "time") outs[k] = tEnd;
    else if (m.kind === "max") outs[k] = max[j];
    else outs[k] = at[j];
    if (of[j] && !(hi[j] - lo[j] > 1e-12 * Math.max(1, Math.abs(hi[j])))) still.push(k);
  });
  return { outs, drift, rose, lossy, finished, blew, steps, still };
}

/* ---------- the shape ---------- */
/* Plain data only: no functions, no NaN or Infinity, nothing JSON can't carry. */
function notData(x, path) {
  if (x === null || typeof x === "string" || typeof x === "boolean") return null;
  if (typeof x === "number") return isFinite(x) ? null : path + " isn't a finite number";
  if (typeof x === "object") {
    for (const k of Object.keys(x)) { const p = notData(x[k], path + "." + k); if (p) return p; }
    return null;
  }
  return path + " is " + typeof x + ", and a part must be plain data (no code)";
}
export function partShape(spec) {
  const out = [];
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return ["It isn't a part."];
  const nd = notData(spec, "part");
  if (nd) return [nd.replace(/^part\./, "") + "."];
  if (spec.format !== PART_FORMAT) out.push("Unknown format (expected " + PART_FORMAT + ").");
  if (typeof spec.id !== "string" || !/^[a-z][a-z0-9-]{1,30}$/.test(spec.id)) out.push("It needs a short id in lowercase letters, like “spring”.");
  for (const k of ["name", "noun", "about", "action"]) if (typeof spec[k] !== "string" || !spec[k].trim()) out.push("It needs “" + k + "” in words.");
  if (!(Number.isInteger(spec.minGrade) && spec.minGrade >= 1 && spec.minGrade <= 12)) out.push("It needs the youngest grade it suits (1–12).");
  const isObj = (o) => o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length > 0;
  if (!isObj(spec.inputs)) out.push("It needs inputs: things a student can set.");
  if (!isObj(spec.state)) out.push("It needs a state: the things that move.");
  if (!isObj(spec.rates)) out.push("It needs rates: how fast each moving thing changes.");
  if (!isObj(spec.outputs)) out.push("It needs outputs: what the lab measures.");
  if (!spec.run || !((typeof spec.run.step === "number" && spec.run.step > 0) || Array.isArray(spec.run.step) || typeof spec.run.step === "string") || !spec.run.stop)
    out.push("It needs a run: a time step (seconds, or a formula of the inputs), and when to stop.");
  if (out.length) return out;

  const inputs = Object.keys(spec.inputs), state = Object.keys(spec.state);
  const clash = inputs.filter((k) => state.includes(k));
  if (clash.length) out.push("“" + clash[0] + "” is both an input and something that moves.");
  for (const k of inputs) {
    const i = spec.inputs[k];
    if (typeof i.label !== "string" || !goodDim(i.dim) || typeof i.unit !== "string") out.push("Input “" + k + "” needs a label, units and a unit to show.");
    else if (!(i.min < i.max && i.min <= i.def && i.def <= i.max)) out.push("Input “" + k + "” needs min < max with its usual value between them.");
  }
  const known = new Set(inputs.concat(state));
  for (const k of state) {
    const s = spec.state[k];
    if (!goodDim(s && s.dim)) { out.push("“" + k + "” needs its units."); continue; }
    const bad = badExpr(s.start, new Set(inputs));
    if (bad) out.push("Where “" + k + "” starts: " + bad + ".");
    if (!(k in spec.rates)) out.push("It doesn't say how fast “" + k + "” changes.");
  }
  for (const k of Object.keys(spec.rates)) {
    if (!state.includes(k)) { out.push("A rate for “" + k + "”, which isn't something that moves."); continue; }
    const bad = badExpr(spec.rates[k], known);
    if (bad) out.push("How “" + k + "” changes: " + bad + ".");
  }
  if (spec.energy !== undefined) { const bad = badExpr(spec.energy, known); if (bad) out.push("Its energy: " + bad + "."); }
  if (spec.energyKind !== undefined && !["kept", "lost"].includes(spec.energyKind)) out.push("Its energy is either kept or lost.");
  const stop = spec.run.stop;
  for (const w of ["step", "limit"]) {
    const x = spec.run[w];
    if (x !== undefined && typeof x !== "number") { const bad = badExpr(x, new Set(inputs)); if (bad) out.push("Its time " + w + ": " + bad + "."); }
    else if (w === "limit" && x !== undefined && !(x > 0)) out.push("Its time limit must be more than 0 seconds.");
  }
  if (stop.crossings !== undefined) { if (!state.includes(stop.crossings) || !(Number.isInteger(stop.count) && stop.count >= 1 && stop.count <= 50)) out.push("To stop after crossings it needs something that moves and a count (1–50)."); }
  else if (stop.when !== undefined) { const bad = badExpr(stop.when, known); if (bad) out.push("When it stops: " + bad + "."); }
  else out.push("It needs to say when it stops: after crossings, or when something reaches zero.");
  for (const k of Object.keys(spec.outputs)) {
    const o = spec.outputs[k], m = o.measure || {};
    if (typeof o.label !== "string" || !goodDim(o.dim) || typeof o.unit !== "string") { out.push("Output “" + k + "” needs a label, units and a unit to show."); continue; }
    if (m.kind === "period") { if (!state.includes(m.of)) out.push("Output “" + k + "”: a period is timed on something that moves."); }
    else if (m.kind === "time") { if (!stop.when) out.push("Output “" + k + "”: a time needs a stop “when” something reaches zero."); }
    else if (m.kind === "max" || m.kind === "at") {
      const bad = badExpr(m.of, known);
      if (bad) out.push("Output “" + k + "”: " + bad + ".");
      // Read off the motion, never worked out from the inputs alone: that would be the law again.
      else if (![...names(m.of)].some((x) => state.includes(x))) out.push("Output “" + k + "” must be measured from the motion, not worked out from the inputs.");
    } else out.push("Output “" + k + "” needs a measure: period, time, max or at.");
    // An output needs an exact law, or tests that pin it down without one.
    const ins = new Set(inputs);
    if (o.law !== undefined) { const bad = badExpr(o.law, ins); if (bad) out.push("Output “" + k + "”'s law: " + bad + "."); }
    if (o.tests !== undefined) out.push(...testShape(k, o.tests, spec.inputs));
    if (o.law === undefined && !(Array.isArray(o.tests) && o.tests.some((t) => t && (t.kind === "limit" || t.kind === "case"))))
      out.push("Output “" + k + "” has no law, so it needs a limit or an exact special case to check it against.");
    for (const w of ["lawText", "lawBy", "more", "less"]) if (typeof o[w] !== "string" || !o[w].trim()) out.push("Output “" + k + "” needs “" + w + "” in words.");
    if (!(Number.isInteger(o.minGrade) && o.minGrade >= 1 && o.minGrade <= 12)) out.push("Output “" + k + "” needs the grade its maths suits.");
  }
  if (!Array.isArray(spec.references)) out.push("It needs references: numbers from somewhere else to check against.");
  if (!Array.isArray(spec.sources)) out.push("It needs sources for its laws.");
  if (spec.materials !== undefined && !(Array.isArray(spec.materials) && spec.materials.every((m) => typeof m === "string"))) out.push("Its materials must be words.");
  return out;
}

/* The tests an output without a law is checked by:
 *   {kind: "limit", set: {terminal: 1e5}, law, tol, says}   near a limit it obeys a known law
 *   {kind: "case",  set: {angle: 90},     law, tol, says, cite}  at a special setting, an exact law
 *   {kind: "below" | "above", law, says}  never more (less) than a law, anywhere
 *   {kind: "trend", input, way: "up" | "down" | "same", says}  rises (falls, stays within 0.1%) as one input goes up
 * A set value may lie outside the input's range: a limit is checked where students can't go. */
function testShape(k, tests, inputs) {
  if (!Array.isArray(tests)) return ["Output “" + k + "”'s tests must be a list."];
  const out = [], ins = new Set(Object.keys(inputs));
  tests.forEach((t, i) => {
    const at = "Output “" + k + "”, test " + (i + 1) + ": ";
    if (!t || typeof t !== "object" || typeof t.says !== "string" || !t.says.trim()) { out.push(at + "it needs “says”, in words."); return; }
    if (t.kind === "limit" || t.kind === "case" || t.kind === "below" || t.kind === "above") {
      const bad = badExpr(t.law, ins);
      if (bad) out.push(at + bad + ".");
    }
    if (t.kind === "limit" || t.kind === "case") {
      if (!t.set || typeof t.set !== "object" || !Object.keys(t.set).length || Object.keys(t.set).some((x) => !ins.has(x) || typeof t.set[x] !== "number"))
        out.push(at + "it needs “set”: inputs and the numbers they're set to.");
      if (!(t.tol > 0 && t.tol < 0.1)) out.push(at + "it needs a tolerance (tol) under 10%.");
    } else if (t.kind === "trend") {
      if (!ins.has(t.input) || !["up", "down", "same"].includes(t.way)) out.push(at + "a trend needs an input and a way (up, down or same).");
    } else if (t.kind !== "below" && t.kind !== "above") out.push(at + "kind must be limit, case, below, above or trend.");
  });
  return out;
}

/* ---------- the checks ---------- */
function say(list, area, id, level, text) { list.push({ area, id, level, say: text }); }
const rel = (a, b) => Math.abs(a - b) <= 1e-12 ? 0 : Math.abs(a - b) / Math.max(Math.abs(b), 1e-12);
const fmt = (v) => Math.abs(v) >= 100 ? String(Math.round(v)) : String(+v.toPrecision(3));

/* Where to try a part: its usual values, every corner of its ranges, and a
 * spread of points in between (the same ones every time). */
export function testPoints(spec) {
  const keys = Object.keys(spec.inputs), base = {};
  keys.forEach((k) => { base[k] = spec.inputs[k].def; });
  const pts = [Object.assign({}, base)];
  const n = Math.min(keys.length, 6);
  for (let c = 0; c < 1 << n; c++) {
    const p = Object.assign({}, base);
    keys.slice(0, n).forEach((k, i) => { p[k] = (c >> i) & 1 ? spec.inputs[k].max : spec.inputs[k].min; });
    pts.push(p);
  }
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let j = 0; j < 12; j++) {
    const p = {};
    keys.forEach((k) => { const i = spec.inputs[k]; p[k] = i.min + rnd() * (i.max - i.min); });
    pts.push(p);
  }
  return pts;
}
const showPoint = (spec, p) => Object.keys(p).map((k) => spec.inputs[k].label + " " + fmt(p[k]) + " " + spec.inputs[k].unit).join(", ");

function checkUnits(spec, out) {
  const table = {};
  for (const k of Object.keys(spec.inputs)) table[k] = dimOf(spec.inputs[k].dim);
  for (const k of Object.keys(spec.state)) table[k] = dimOf(spec.state[k].dim);
  const problems = [];
  for (const w of ["step", "limit"]) {
    const x = spec.run[w];
    if (x !== undefined && typeof x !== "number") { const d = dimsOf(x, table); if (d.bad || !dimEqual(d.d, { s: 1 })) problems.push("its time " + w + " comes out in " + (d.bad ? "a mix of units" : dimText(d.d)) + ", not seconds"); }
  }
  for (const k of Object.keys(spec.state)) {
    // Starting at zero fits any unit: at rest, at the middle.
    const st = spec.state[k].start, zero = Array.isArray(st) && st[0] === "num" && st[1] === 0;
    const s = zero ? { d: table[k], bad: false } : dimsOf(st, table);
    if (s.bad || !dimEqual(s.d, table[k])) problems.push("“" + k + "” starts in " + dimText(s.d) + ", not " + dimText(table[k]));
    const r = dimsOf(spec.rates[k], table), want = mulD(table[k], { s: 1 }, -1);
    if (r.bad || !dimEqual(r.d, want)) problems.push("how fast “" + k + "” changes comes out in " + (r.bad ? "a mix of units" : dimText(r.d)) + ", not " + dimText(want));
  }
  if (spec.energy && dimsOf(spec.energy, table).bad) problems.push("its energy adds things with different units");
  for (const k of Object.keys(spec.outputs)) {
    const o = spec.outputs[k], want = dimOf(o.dim);
    // The law, and every law a test compares it with, must come out in the output's units.
    const laws = (o.law !== undefined ? [[o.lawText, o.law]] : []).concat((o.tests || []).filter((t) => t.law !== undefined).map((t) => [t.says, t.law]));
    for (const [name, expr] of laws) {
      const law = dimsOf(expr, table);
      if (law.bad || !dimEqual(law.d, want)) problems.push((name.length > 40 ? "a law for the " + o.label : name) + " comes out in " + (law.bad ? "a mix of units" : dimText(law.d)) + ", not " + dimText(want));
    }
    const m = o.measure;
    if ((m.kind === "period" || m.kind === "time") && !dimEqual(want, { s: 1 })) problems.push("the " + o.label + " is timed, so it must be a time");
    if (m.kind === "max" || m.kind === "at") {
      const d = dimsOf(m.of, table);
      if (d.bad || !dimEqual(d.d, want)) problems.push("the " + o.label + " is measured in " + (d.bad ? "a mix of units" : dimText(d.d)) + ", not " + dimText(want));
    }
  }
  if (problems.length) say(out, "units", "units", "fail", "Units don't balance: " + problems[0] + ".");
  else say(out, "units", "units", "pass", "Units balance in every equation: where each thing starts, how fast it changes, " + (spec.energy ? "the energy, " : "") + "and every law.");
  return !problems.length;
}

/* Stable: the answers don't change when the time step is halved, never blow
 * up, and energy (when the part says what it is) stays put. */
function checkStability(spec, pts, out) {
  let worst = 0, worstAt = null, broke = null, drift = 0, rose = 0, still = null;
  for (const p of pts.slice(0, 1 + (1 << Math.min(Object.keys(spec.inputs).length, 6)))) {
    const a = runPart(spec, p), b = runPart(spec, p, 0.5);
    if (!a.finished || Object.values(a.outs).some((v) => !isFinite(v))) { broke = { p, a }; break; }
    if (a.still.length && !still) still = a.still[0];
    drift = Math.max(drift, a.drift);
    rose += a.rose;
    for (const k of Object.keys(a.outs)) {
      const e = rel(a.outs[k], b.outs[k]);
      if (!(e <= worst)) { worst = e; worstAt = p; }
    }
  }
  if (broke) {
    const why = broke.a.blew ? "its numbers blew up" : !broke.a.finished ? "it never reached its stop" : "an answer came out as nothing";
    say(out, "stability", "runs", "fail", "It doesn't run at " + showPoint(spec, broke.p) + ": " + why + ".");
    return false;
  }
  say(out, "stability", "runs", "pass", "It runs to its stop everywhere it was tried, with no numbers blowing up.");
  if (worst < STABLE_TOL) say(out, "stability", "step", "pass", "Halving the time step changes the answers by under " + Math.max(0.001, worst * 100).toFixed(3) + "%: the step is fine enough.");
  else say(out, "stability", "step", "fail", "Halving the time step changes an answer by " + (worst * 100).toFixed(2) + "% (at " + showPoint(spec, worstAt) + "): the step is too coarse.");
  if (spec.energy && spec.energyKind === "lost") {
    if (!rose) say(out, "stability", "energy", "pass", "Energy only ever goes down as it moves: " + (spec.energyText || "nothing gives it energy for free") + ".");
    else say(out, "stability", "energy", "fail", "Energy went up " + rose + " time" + (rose > 1 ? "s" : "") + " as it moved, with nothing to give it any.");
  } else if (spec.energy) {
    if (drift < DRIFT_TOL) say(out, "stability", "energy", "pass", "Energy stays the same as it moves (drift " + drift.toExponential(0) + ").");
    else say(out, "stability", "energy", "fail", "Energy drifts by " + drift.toExponential(1) + " as it moves.");
  } else say(out, "stability", "energy", "warn", "It doesn't say what energy it keeps, so that couldn't be checked.");
  if (still) say(out, "stability", "moves", "fail", "The " + spec.outputs[still].label + " never changes as it moves: it must be found from the motion, not set at the start.");
  return worst < STABLE_TOL && !still && !(spec.energy && (spec.energyKind === "lost" ? rose : drift >= DRIFT_TOL));
}

/* The law: the motion agrees with each output's law everywhere. */
function checkLaw(spec, pts, out) {
  let ok = true;
  for (const k of Object.keys(spec.outputs)) {
    const o = spec.outputs[k];
    if (o.tests) ok = checkTests(spec, k, pts, out) && ok;
    if (o.law === undefined) continue;
    const law = compile(o.law);
    let worst = 0, worstAt = null;
    for (const p of pts) {
      const e = rel(runPart(spec, p).outs[k], law(p));
      if (!(e <= worst)) { worst = e; worstAt = p; }
    }
    if (worst < LAW_TOL) say(out, "law", k, "pass", "The motion matches " + o.lawText + " at " + pts.length + " points, the corners included, within " + Math.max(0.01, worst * 100).toFixed(2) + "%.");
    else { ok = false; say(out, "law", k, "fail", "The motion is " + (worst * 100).toFixed(1) + "% off " + o.lawText + " (at " + showPoint(spec, worstAt) + ")."); }
  }
  return ok;
}

/* An output's tests, one check each. */
function checkTests(spec, k, pts, out) {
  let ok = true;
  spec.outputs[k].tests.forEach((t, n) => {
    const id = k + "-" + t.kind + (n + 1), r = runTest(spec, k, t, pts);
    if (r.pass) say(out, "law", id, "pass", t.says + (t.kind === "below" || t.kind === "above" ? " (at all " + pts.length + " points)" : "") + ".");
    else { ok = false; say(out, "law", id, "fail", t.says + ", but " + r.why + "."); }
  });
  return ok;
}

/** One test of one output: {pass, why}. The part's own tests run here, and so
 * do checks it never saw (the benchmark's hidden ones), which may also be
 *   {kind: "value", set, value, tol}   a number from a source, at a setting
 * and may give a trend its own span: {kind: "trend", input, way, from, to}. */
export function runTest(spec, k, t, pts = testPoints(spec)) {
  const o = spec.outputs[k], base = {};
  Object.keys(spec.inputs).forEach((i) => { base[i] = spec.inputs[i].def; });
  if (t.kind === "limit" || t.kind === "case" || t.kind === "value") {
    const p = Object.assign({}, base, t.set), sim = runPart(spec, p).outs[k];
    const want = t.kind === "value" ? t.value : compile(t.law)(p);
    return { pass: isFinite(sim) && rel(sim, want) <= t.tol,
      why: "it gives " + fmt(sim) + " " + o.unit + ", " + (t.kind === "value" ? "the source " : "the law ") + fmt(want) + " at " + showPoint(spec, t.set) };
  }
  if (t.kind === "below" || t.kind === "above") {
    const f = compile(t.law), sign = t.kind === "below" ? 1 : -1;
    const bad = pts.find((p) => !(sign * (runPart(spec, p).outs[k] - f(p)) <= 1e-9 * Math.abs(f(p))));
    return { pass: !bad, why: bad ? "it isn't, at " + showPoint(spec, bad) : "" };
  }
  const i = spec.inputs[t.input], lo = t.from !== undefined ? t.from : i.min, hi = t.to !== undefined ? t.to : i.max, ys = [];
  for (let j = 0; j < 6; j++) ys.push(runPart(spec, Object.assign({}, base, { [t.input]: lo + j / 5 * (hi - lo) })).outs[k]);
  if (t.way === "same") {
    const at = ys.findIndex((y) => !(rel(y, ys[0]) <= 1e-3));
    return { pass: at < 0, why: "it changes by " + (at < 0 ? 0 : (rel(ys[at], ys[0]) * 100).toFixed(2)) + "% between " + fmt(lo) + " and " + fmt(lo + at / 5 * (hi - lo)) + " " + i.unit };
  }
  const sign = t.way === "up" ? 1 : -1, at = ys.findIndex((y, j) => j > 0 && !(sign * (y - ys[j - 1]) > 1e-9 * Math.abs(y)));
  return { pass: at < 0, why: "it doesn't, between " + fmt(lo + (at - 1) / 5 * (hi - lo)) + " and " + fmt(lo + at / 5 * (hi - lo)) + " " + i.unit };
}

/* Scaling: measure in other units (every length doubled, or every time, or
 * every mass) and every answer must change just as its units say. It needs no
 * law, so it checks outputs that have none, and catches a hidden constant. */
function checkScaling(spec, out) {
  const consts = JSON.stringify([spec.state, spec.rates, spec.energy || null]).match(/"const"/);
  if (consts) { say(out, "units", "scaling", "warn", "It has constants with units, so the scaling check was skipped."); return true; }
  const base = {};
  Object.keys(spec.inputs).forEach((i) => { base[i] = spec.inputs[i].def; });
  const ref = runPart(spec, base).outs;
  // A part that doesn't run can't be scaled: the stability check says why.
  if (Object.values(ref).some((v) => !isFinite(v))) return true;
  const factor = (dim, u, lam) => Math.pow(lam, dimOf(dim)[u] || 0);
  for (const u of ["m", "kg", "s"]) {
    const p = {};
    Object.keys(base).forEach((i) => { p[i] = base[i] * factor(spec.inputs[i].dim, u, 2); });
    // A step or limit given as a formula scales with the inputs already; a number of seconds is scaled here.
    const time = u === "s" ? 2 : 1, num = (x) => x === undefined || typeof x === "number";
    const r = runPart(spec, p, num(spec.run.step) ? time : 1, num(spec.run.limit) ? time : 1).outs;
    for (const k of Object.keys(ref)) {
      const want = ref[k] * factor(spec.outputs[k].dim, u, 2);
      if (!(rel(r[k], want) < 1e-6)) {
        say(out, "units", "scaling", "fail", "Measured with every " + { m: "length", kg: "mass", s: "time" }[u] + " doubled, the " + spec.outputs[k].label +
          " should be " + fmt(want) + " " + spec.outputs[k].unit + " but is " + fmt(r[k]) + ": something in it has a hidden unit.");
        return false;
      }
    }
  }
  say(out, "units", "scaling", "pass", "Measured in other units (every length, mass or time doubled), every answer changes just as its units say.");
  return true;
}

/* References: numbers from elsewhere that the law and the motion must both hit. */
function checkReferences(spec, out) {
  const outs = Object.keys(spec.outputs);
  for (const k of outs) {
    const refs = spec.references.filter((r) => r && r.output === k);
    const tests = spec.outputs[k].tests || [], cases = tests.filter((t) => t.kind === "case" && t.cite);
    if (!refs.length && cases.length) { say(out, "reference", k, "warn", "The " + spec.outputs[k].label + " has no reference number; its exact case (" + cases.map((t) => t.cite).join("; ") + ") stands in."); continue; }
    if (!refs.length && spec.outputs[k].law === undefined && tests.some((t) => t.kind === "limit")) { say(out, "reference", k, "warn", "The " + spec.outputs[k].label + " has no reference number; only its limit pins it to a known law. A published or measured number would check more."); continue; }
    if (!refs.length) { say(out, "reference", k, "fail", "Nothing to check the " + spec.outputs[k].label + " against: it needs a reference number."); continue; }
    let bad = null;
    for (const r of refs) {
      const p = {};
      Object.keys(spec.inputs).forEach((i) => { p[i] = r.values && i in r.values ? r.values[i] : spec.inputs[i].def; });
      const tol = r.tol > 0 ? r.tol : 0.01, sim = runPart(spec, p).outs[k];
      const law = spec.outputs[k].law !== undefined ? compile(spec.outputs[k].law)(p) : sim;
      if (!(typeof r.value === "number" && rel(law, r.value) <= tol && rel(sim, r.value) <= tol)) { bad = { r, law, sim }; break; }
    }
    const kinds = new Set(refs.map((r) => r.kind));
    if (bad) say(out, "reference", k, "fail", "The " + spec.outputs[k].label + " should be " + bad.r.value + " " + spec.outputs[k].unit + " (" + (bad.r.cite || "no source") + "), but " + (spec.outputs[k].law !== undefined ? "the law gives " + fmt(bad.law) + " and " : "") + "the motion " + fmt(bad.sim) + ".");
    else if (kinds.has("published") || kinds.has("measured"))
      say(out, "reference", k, "pass", "The " + spec.outputs[k].label + " hits " + refs.length + " reference number" + (refs.length > 1 ? "s" : "") + " from " + refs.map((r) => r.cite).join("; ") + ".");
    else say(out, "reference", k, "warn", "The " + spec.outputs[k].label + " hits its reference, but it was worked out by hand from the same law: a published or measured number would check more.");
  }
}

/* Sources: every law says where it comes from. Reading the sources to confirm
 * them is a later check, so for now this says so. */
function checkSources(spec, out) {
  for (const k of Object.keys(spec.outputs)) {
    const src = spec.sources.filter((s) => s && s.for === k && typeof s.cite === "string" && s.cite.trim());
    const badUrl = src.find((s) => s.url !== undefined && !/^https:\/\/[^\s]+$/.test(s.url));
    const what = spec.outputs[k].law !== undefined ? spec.outputs[k].lawText : "The " + spec.outputs[k].label;
    if (!src.length) say(out, "sources", k, "fail", what + " needs a source.");
    else if (badUrl) say(out, "sources", k, "fail", "A source for " + what.replace(/^The/, "the") + " has a link that isn't a plain https address.");
    else say(out, "sources", k, "warn", what + " (" + spec.outputs[k].lawBy + ") cites " + src.map((s) => s.cite).join("; ") + ". Not yet read against the source.");
  }
}

function checkPartSafety(spec, out) {
  const words = [spec.name, spec.noun, spec.about, spec.action, ...Object.values(spec.inputs).map((i) => i.label),
    ...Object.values(spec.outputs).map((o) => o.label), ...(spec.materials || [])].join("\n");
  const found = dangersIn(words);
  if (found.length) found.forEach((d) => say(out, "safety", d.id, "fail", d.say));
  else say(out, "safety", "words", "pass", "Nothing in it asks for heights, hard or sharp things, cords near necks, fire, chemicals or mains power.");
  const rg = readingGrade([spec.about, spec.action].map((s) => /[.!?]$/.test(s.trim()) ? s : s + ".").join("\n"));
  if (rg <= spec.minGrade + 2) say(out, "safety", "reading", "pass", "What it says reads at about grade " + Math.max(1, Math.round(rg)) + ".");
  else say(out, "safety", "reading", "warn", "What it says reads at about grade " + Math.round(rg) + ", above grade " + spec.minGrade + ".");
}

/** Every check a new part must pass. */
export function checkPart(spec) {
  const checks = [];
  const shape = partShape(spec);
  if (shape.length) { shape.forEach((s, i) => say(checks, "shape", "shape" + i, "fail", s)); return { ok: false, checks }; }
  say(checks, "shape", "data", "pass", "It is plain data: the lab runs it, nothing it carries is code.");
  memo = new Map();
  try {
    if (checkUnits(spec, checks) && checkScaling(spec, checks)) {
      const pts = testPoints(spec);
      if (checkStability(spec, pts, checks)) checkLaw(spec, pts, checks);
      checkReferences(spec, checks);
    }
  } catch (e) {
    say(checks, "stability", "checkable", "fail", "It couldn't be run: " + (e && e.message || e) + ".");
  } finally { memo = null; }
  checkSources(spec, checks);
  checkPartSafety(spec, checks);
  return { ok: !checks.some((c) => c.level === "fail"), checks };
}

/* ---------- into the lab ---------- */
/* A checked part as the lab uses one: experiments are built from it and
 * checked exactly like a hand-built part's. It has no AR screen yet (lab: null). */
export function compilePart(spec) {
  const inputs = {}, outputs = {};
  for (const k of Object.keys(spec.inputs)) {
    const i = spec.inputs[k];
    inputs[k] = { label: i.label, dim: i.dim, unit: i.unit, min: i.min, max: i.max, def: i.def, kind: "range", show: (v) => fmt(v) + " " + i.unit };
  }
  for (const k of Object.keys(spec.outputs)) {
    const o = spec.outputs[k];
    outputs[k] = { label: o.label, dim: o.dim, unit: o.unit, law: o.law, lawText: o.lawText, lawBy: o.lawBy, more: o.more, less: o.less, minGrade: o.minGrade,
      tested: (o.tests || []).map((t) => t.says) };
  }
  return {
    name: spec.name, noun: spec.noun, about: spec.about, area: spec.area || "mechanics", minGrade: spec.minGrade,
    action: spec.action, lab: null, written: { id: spec.id, sources: spec.sources }, hand: null, handTol: 0,
    inputs, outputs, materials: spec.materials || [],
    energyText: spec.energyText,
    simulate: (v) => { const r = runPart(spec, v); return Object.assign({}, r.outs, { drift: r.drift, energyRose: r.rose }); },
    // The same trial at half the time step: how settled its answers are.
    converge: (v) => { const a = runPart(spec, v).outs, b = runPart(spec, v, 0.5).outs, d = {};
      for (const k of Object.keys(a)) d[k] = rel(a[k], b[k]);
      return d; }
  };
}

/** Add a part that passes every check. Hand-built parts can't be replaced. */
export function registerPart(spec) {
  const r = checkPart(spec);
  if (!r.ok) throw new Error("The part didn't pass its checks: " + r.checks.find((c) => c.level === "fail").say);
  if (PARTS[spec.id] && !PARTS[spec.id].written) throw new Error("“" + spec.id + "” is a hand-built part already.");
  PARTS[spec.id] = compilePart(spec);
  return r;
}
