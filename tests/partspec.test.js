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
