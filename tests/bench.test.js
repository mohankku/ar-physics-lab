import { test, assert } from "./harness.js";
import { gradeAttempt, feedback, checkInterface, summarize, W } from "../bench/grade.js";
import tasks from "../bench/tasks.js";

const task = (id) => tasks.find((t) => t.id === id);
const ref = (id) => JSON.parse(JSON.stringify(task(id).reference));

test("bench: the public tasks are dev only, and their references score full marks", () => {
  assert(tasks.every((t) => t.split === "dev"), "train and held-out tasks never go in the public repo");
  for (const t of tasks) {
    const g = gradeAttempt(t, t.reference);
    assert(g.allPass && Math.abs(g.reward - 1) < 1e-12, t.id + ": " + g.reward + " " + g.hidden.filter((h) => !h.pass).map((h) => h.why).join(" | "));
  }
});

test("bench: a part consistent with itself can still fail the hidden checks", () => {
  // The spring's period law and motion both off by the same mistake: π, not 2π, and half the stiffness.
  const p = ref("spring");
  p.rates.v = ["neg", ["mul", ["div", ["mul", ["num", 4], "stiffness"], "mass"], "x"]];
  p.outputs.period.law = ["mul", ["num", Math.PI], ["sqrt", ["div", "mass", "stiffness"]]];
  p.outputs.speed.law = ["mul", ["mul", ["num", 2], "pull"], ["sqrt", ["div", "stiffness", "mass"]]];
  p.references = [];
  p.outputs.period.tests = [{ kind: "trend", input: "mass", way: "up", says: "Heavier, slower" }];
  p.outputs.speed.tests = [{ kind: "trend", input: "pull", way: "up", says: "Pulled further, faster" }];
  const g = gradeAttempt(task("spring"), p);
  assert(g.own.checks.filter((c) => c.area === "law").every((c) => c.level === "pass"), "its own laws agree with it");
  assert(!g.allPass && g.hidden.some((h) => !h.pass && /0.2π/.test(h.says)), "the hidden value catches it");
  assert(g.reward < W.own + W.hidden, "no all-pass bonus: " + g.reward);
});

test("bench: the interface must match: names, units and ranges", () => {
  const p = ref("spring");
  p.inputs.k = p.inputs.stiffness; delete p.inputs.stiffness;
  assert(checkInterface(task("spring"), JSON.parse(JSON.stringify(p).replace(/"stiffness"/g, '"k"'))).some((s) => /no input “stiffness”/.test(s)));
  const q = ref("spring");
  q.inputs.mass.max = 0.5;
  assert(checkInterface(task("spring"), q).some((s) => /not over 0.05–1/.test(s)));
  const r = ref("spring");
  r.outputs.speed.dim = "length";
  assert(checkInterface(task("spring"), r).some((s) => /output “speed”/.test(s)));
});

test("bench: a broken part scores 0, and feedback never shows a hidden check", () => {
  const g = gradeAttempt(task("spring"), { format: "physics-lab/part@1", id: "x" });
  assert(g.reward === 0 && feedback(g).length > 0);
  const p = ref("air-throw");
  p.rates.vx = ["neg", ["mul", ["div", "gravity", "terminal"], "vx"]];
  p.rates.vy = ["neg", ["add", "gravity", ["mul", ["div", "gravity", "terminal"], "vy"]]];
  const h = gradeAttempt(task("air-throw"), p);
  assert(h.hidden.some((x) => !x.pass), "hidden checks catch linear drag");
  const said = feedback(h).join("\n");
  assert(!h.hidden.some((x) => said.includes(x.says)), "feedback leaks a hidden check: " + said);
});

test("bench: the summary gives all-pass rate and mean reward by split", () => {
  const s = summarize([{ task: "spring", reward: 1, allPass: true }, { task: "air-throw", reward: 0.5, allPass: false }], tasks);
  assert(s.dev.n === 2 && s.dev.allPassRate === 0.5 && s.dev.meanReward === 0.75);
});
