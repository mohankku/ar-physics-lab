import { test, assert, near } from "./harness.js";
import { checkPart, partShape, runPart, registerPart, PART_FORMAT } from "../core/partspec.js";
import { PARTS, FORMAT, checkExperiment } from "../core/experiment.js";
import spring from "../core/parts/spring.js";

const copy = () => JSON.parse(JSON.stringify(spring));
const fails = (r) => r.checks.filter((c) => c.level === "fail");
const find = (r, area, id) => r.checks.find((c) => c.area === area && c.id === id);

test("partspec: the spring is plain data", () => {
  assert(spring.format === PART_FORMAT);
  assert(JSON.stringify(copy()) === JSON.stringify(spring), "nothing lost in JSON: no code in it");
  assert(partShape(spring).length === 0, partShape(spring).join(" "));
});

test("partspec: the spring passes every check", () => {
  const r = checkPart(spring);
  assert(r.ok, fails(r).map((c) => c.say).join(" | "));
  for (const [a, id] of [["units", "units"], ["stability", "runs"], ["stability", "step"], ["stability", "energy"], ["law", "period"], ["law", "speed"]])
    assert(find(r, a, id).level === "pass", a + "/" + id + ": " + find(r, a, id).say);
  // Honest about what isn't checked yet: references worked by hand, sources not read.
  assert(find(r, "reference", "period").level === "warn");
  assert(find(r, "sources", "period").level === "warn");
});

test("partspec: the run measures the bounce from the motion", () => {
  const r = runPart(spring, { mass: 0.25, stiffness: 25, pull: 0.1 });
  assert(r.finished);
  near(r.outs.period, 0.2 * Math.PI, 1e-4, "period");
  near(r.outs.speed, 0.1 * 10, 1e-4, "speed");
  assert(r.drift < 1e-8, "energy kept: " + r.drift);
});

test("partspec: a law with the wrong units fails", () => {
  const s = copy();
  s.outputs.period.law = ["mul", ["num", 2 * Math.PI], ["sqrt", ["div", "stiffness", "mass"]]];   // √(k/m): 1/s, not s
  const r = checkPart(s);
  assert(!r.ok && find(r, "units", "units").level === "fail", find(r, "units", "units").say);
});

test("partspec: an equation of motion with the wrong units fails", () => {
  const s = copy();
  s.rates.v = ["neg", ["mul", "stiffness", "x"]];   // forgot to divide by the mass: a force, not an acceleration
  assert(find(checkPart(s), "units", "units").level === "fail");
});

test("partspec: a spring that pushes the wrong way blows up or never returns, and fails", () => {
  const s = copy();
  s.rates.v = ["mul", ["div", "stiffness", "mass"], "x"];   // +kx: runs away
  const r = checkPart(s);
  assert(!r.ok && find(r, "stability", "runs").level === "fail", find(r, "stability", "runs").say);
});

test("partspec: too coarse a time step fails", () => {
  const s = copy();
  s.run.step = 0.02;
  const r = checkPart(s);
  assert(!r.ok, "should fail");
  assert(fails(r).some((c) => c.area === "stability"), fails(r).map((c) => c.say).join(" | "));
});

test("partspec: a law that's right in units but wrong in number fails", () => {
  const s = copy();
  s.outputs.period.law = ["mul", ["num", Math.PI], ["sqrt", ["div", "mass", "stiffness"]]];   // π, not 2π
  const r = checkPart(s);
  assert(find(r, "law", "period").level === "fail", find(r, "law", "period").say);
  assert(find(r, "reference", "period").level === "fail");
});

test("partspec: a wrong reference number fails", () => {
  const s = copy();
  s.references[0].value = 0.7;
  assert(find(checkPart(s), "reference", "period").level === "fail");
});

test("partspec: a result worked out from the inputs instead of the motion is refused", () => {
  const s = copy();
  s.outputs.speed.measure = { kind: "max", of: ["mul", "pull", ["sqrt", ["div", "stiffness", "mass"]]] };
  const r = checkPart(s);
  assert(!r.ok && r.checks[0].say.includes("measured from the motion"), r.checks[0].say);
});

test("partspec: the answer carried in a thing that never moves is refused", () => {
  const s = copy();
  // Smuggle the law in as a "state" that starts at the answer and never changes.
  s.state.ans = { dim: "speed", start: ["mul", "pull", ["sqrt", ["div", "stiffness", "mass"]]] };
  s.rates.ans = ["div", ["sub", "v", "v"], ["const", 1, "time"]];   // units right, never changes
  s.outputs.speed.measure = { kind: "at", of: "ans" };
  const r = checkPart(s);
  assert(!r.ok && find(r, "stability", "moves") && find(r, "stability", "moves").level === "fail", fails(r).map((c) => c.say).join(" | "));
});

test("partspec: code in a part is refused", () => {
  const s = copy();
  s.outputs.period.law = () => 1;
  const r = checkPart(s);
  assert(!r.ok && /plain data/.test(r.checks[0].say), r.checks[0].say);
});

test("partspec: unknown names and ops are refused", () => {
  const s = copy();
  s.rates.v = ["neg", ["mul", ["div", "k", "mass"], "x"]];
  assert(/“k”/.test(checkPart(s).checks[0].say));
  const t = copy();
  t.rates.v = ["eval", "x"];
  assert(!checkPart(t).ok);
});

test("partspec: a law needs a source and a reference", () => {
  const s = copy();
  s.sources = s.sources.filter((x) => x.for !== "speed");
  s.references = s.references.filter((x) => x.output !== "speed");
  const r = checkPart(s);
  assert(find(r, "sources", "speed").level === "fail" && find(r, "reference", "speed").level === "fail");
});

test("partspec: unsafe words in a part fail", () => {
  const s = copy();
  s.action = "Climb on a chair, pull the ball out, and let go.";
  assert(fails(checkPart(s)).some((c) => c.area === "safety"));
});

test("partspec: a checked spring becomes a part experiments are built from", () => {
  registerPart(spring);
  assert(PARTS.spring && PARTS.spring.written, "registered");
  const desc = {
    format: FORMAT, id: "s1", title: "Heavy ball, light ball", question: "Does a heavier ball bounce slower?",
    prompt: "does a heavier ball on a spring bounce slower?", part: "spring", grade: [9, 10], made: { by: "teacher" }, remixOf: null,
    change: { key: "mass", values: [0.1, 0.2, 0.4, 0.8] }, keep: { stiffness: 20, pull: 0.1 }, measure: "period",
    predict: { ask: "With a heavier ball, one bounce takes…", choices: ["more time", "the same time", "less time"] },
    steps: ["Predict first.", "Set the ball.", "Pull and let go.", "Do every ball."], materials: []
  };
  const r = checkExperiment(desc);
  assert(r.ok, r.checks.filter((c) => c.level === "fail").map((c) => c.say).join(" | "));
  let threw = false;
  try { registerPart(Object.assign(copy(), { id: "pendulum" })); } catch (e) { threw = true; }
  assert(threw, "can't replace a hand-built part");
});

/* ---------- a part with no exact formula: a throw through air ---------- */
import airThrow from "../core/parts/air-throw.js";
const air = () => JSON.parse(JSON.stringify(airThrow));
const SPEED = ["sqrt", ["add", ["pow", "vx", 2], ["pow", "vy", 2]]];
const G_OVER_VT2 = ["div", "gravity", ["pow", "terminal", 2]];

test("partspec: the throw through air passes, checked without a formula", () => {
  const r = checkPart(airThrow);
  assert(r.ok, fails(r).map((c) => c.say).join(" | "));
  assert(find(r, "units", "scaling").level === "pass", find(r, "units", "scaling").say);
  assert(find(r, "stability", "energy").level === "pass", "energy only goes down");
  for (const id of ["range-limit1", "range-below2", "range-trend3", "height-case1", "height-limit2", "height-below3"])
    assert(find(r, "law", id) && find(r, "law", id).level === "pass", id);
});

test("partspec: drag ∝ speed instead of speed² passes the limit, bound and trends, but not the exact case", () => {
  const s = air();
  // Linear drag, units made to balance: g/vt · v.
  s.rates.vx = ["neg", ["mul", ["div", "gravity", "terminal"], "vx"]];
  s.rates.vy = ["neg", ["add", "gravity", ["mul", ["div", "gravity", "terminal"], "vy"]]];
  const r = checkPart(s);
  assert(find(r, "law", "range-limit1").level === "pass" && find(r, "law", "range-below2").level === "pass");
  assert(find(r, "law", "height-case1").level === "fail", "only the exact case catches it");
  assert(!r.ok);
});

test("partspec: air that pushes forward runs away, and fails", () => {
  const s = air();
  s.rates.vx = ["mul", G_OVER_VT2, ["mul", SPEED, "vx"]];
  const r = checkPart(s);
  assert(!r.ok && find(r, "stability", "runs").level === "fail", fails(r).map((c) => c.say).join(" | "));
  assert(/blew up/.test(find(r, "stability", "runs").say));
});

test("partspec: gravity typed in as a number fails on units", () => {
  const s = air();
  s.rates.vy = ["neg", ["add", ["num", 9.81], ["mul", G_OVER_VT2, ["mul", SPEED, "vy"]]]];
  assert(find(checkPart(s), "units", "units").level === "fail");
});

test("partspec: gravity hidden as a constant is caught where the planet changes", () => {
  const s = air();
  s.rates.vy = ["neg", ["add", ["const", 9.81, "accel"], ["mul", G_OVER_VT2, ["mul", SPEED, "vy"]]]];
  const r = checkPart(s);
  // Units balance, so scaling is skipped; but on other planets the energy and the bounds give it away.
  assert(find(r, "units", "units").level === "pass" && find(r, "units", "scaling").level === "warn");
  assert(!r.ok && find(r, "stability", "energy").level === "fail", fails(r).map((c) => c.say).join(" | "));
});

test("partspec: a wrong trend fails", () => {
  const s = air();
  s.outputs.range.tests[2].way = "down";
  assert(find(checkPart(s), "law", "range-trend3").level === "fail");
});

test("partspec: a stop that never comes fails", () => {
  const s = air();
  s.run.stop = { when: "x" };   // x never comes back to 0
  s.outputs.height.tests = s.outputs.height.tests.filter((t) => t.kind !== "case");
  assert(find(checkPart(s), "stability", "runs").level === "fail");
});

test("partspec: no law and nothing exact to pin it to is refused", () => {
  const s = air();
  s.outputs.range.tests = s.outputs.range.tests.filter((t) => t.kind !== "limit");
  const r = checkPart(s);
  assert(!r.ok && /limit or an exact special case/.test(r.checks[0].say), r.checks[0].say);
});

test("partspec: an experiment on the throw through air uses the checked model as its prediction", () => {
  registerPart(airThrow);
  const desc = {
    format: FORMAT, id: "a1", title: "Air holds it back", question: "Does a ball with more drag land shorter?",
    prompt: "does air drag make a ball land shorter?", part: "air-throw", grade: [9, 10], made: { by: "teacher" }, remixOf: null,
    change: { key: "terminal", values: [8, 15, 30, 60] }, keep: { speed: 15, angle: 40 }, measure: "range",
    predict: { ask: "With less drag, the ball lands…", choices: ["farther", "in the same place", "shorter"] },
    steps: ["Predict first.", "Set the drag.", "Throw.", "Do every drag."], materials: []
  };
  const r = checkExperiment(desc);
  assert(r.ok, r.checks.filter((c) => c.level === "fail").map((c) => c.say).join(" | "));
  assert(/No exact formula/.test(r.checks.find((c) => c.id === "law").say));
  assert(r.checks.find((c) => c.id === "visible").level === "pass", r.checks.find((c) => c.id === "visible").say);
});
