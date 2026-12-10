/* The physics-part benchmark: how well a model writes a new part from a
 * teacher's prompt. Built on the pattern of Harvey's LAB (an all-pass rate on
 * tasks, held-out tasks for generalisation), with one difference that matters:
 * every grade is computed by running the part, never judged by another model.
 *
 * A TASK is a teacher's prompt plus the interface the lab needs (the names,
 * units and ranges of what students set and what is measured), and checks the
 * model never sees (hidden), and a reference answer that proves the task can be
 * done. Only the "dev" tasks are public (bench/tasks.js). The train and
 * held-out tasks live in bench/hidden/, which is never committed: this repo is
 * public, and checks that leak stop being hidden.
 * They are kept in a separate private repo; with access, fetch them with
 *   git clone git@github.com:mohankku/ar-physics-bench-hidden.git bench/hidden
 *
 *   { id, split: "dev" | "train" | "heldout", topic, prompt,
 *     interface: { inputs: {mass: {dim, min, max}}, outputs: {period: {dim}} },
 *     hidden: { period: [tests, as partspec.js runTest takes them] },
 *     reference: part }
 *
 * gradeAttempt(task, part) scores one attempt, with Harvey's mix of partial
 * credit and an all-pass bonus:
 *   reward = 0.35·(share of the part's own checks not failed)
 *          + 0.35·(share of hidden checks passed)
 *          + 0.30·(1 if everything passed, else 0)
 * A part that isn't even a part (bad shape, not data) scores 0. The model may
 * be shown the public checks to repair its part; never the hidden ones.
 */
import { checkPart, partShape, runTest, testPoints } from "../core/partspec.js";
import { dimOf, dimEqual, dimText } from "../core/experiment.js";

export const W = { own: 0.35, hidden: 0.35, all: 0.30 };

/* Does the part offer what the lab asked for: the inputs, with their units,
 * over at least the range asked; the outputs, with their units. */
export function checkInterface(task, part) {
  const out = [], want = task.interface;
  for (const k of Object.keys(want.inputs)) {
    const w = want.inputs[k], i = part.inputs && part.inputs[k];
    if (!i) { out.push("no input “" + k + "”"); continue; }
    if (!dimEqual(dimOf(i.dim), dimOf(w.dim))) out.push("input “" + k + "” is in " + dimText(dimOf(i.dim)) + ", not " + dimText(dimOf(w.dim)));
    if (w.min !== undefined && !(i.min <= w.min && i.max >= w.max)) out.push("input “" + k + "” runs " + i.min + "–" + i.max + ", not over " + w.min + "–" + w.max);
  }
  for (const k of Object.keys(want.outputs)) {
    const w = want.outputs[k], o = part.outputs && part.outputs[k];
    if (!o) { out.push("no output “" + k + "”"); continue; }
    if (!dimEqual(dimOf(o.dim), dimOf(w.dim))) out.push("output “" + k + "” is in " + dimText(dimOf(o.dim)) + ", not " + dimText(dimOf(w.dim)));
  }
  return out;
}

/** Score one attempt at one task. */
export function gradeAttempt(task, part) {
  const t0 = Date.now();
  const shape = partShape(part);
  if (shape.length) return { task: task.id, reward: 0, allPass: false, shape, own: null, iface: [], hidden: [], ms: Date.now() - t0 };
  const own = checkPart(part);
  const ownFrac = own.checks.filter((c) => c.level !== "fail").length / own.checks.length;
  const iface = checkInterface(task, part);
  const hidden = [];
  const pts = iface.length ? null : testPoints(part);
  for (const k of Object.keys(task.hidden)) {
    for (const t of task.hidden[k]) {
      let r;
      if (iface.length) r = { pass: false, why: "the part doesn't offer what the task asked for" };
      else {
        try { r = runTest(part, k, t, pts); } catch (e) { r = { pass: false, why: "it couldn't be run: " + (e && e.message || e) }; }
      }
      hidden.push({ output: k, kind: t.kind, says: t.says, pass: r.pass, why: r.pass ? "" : r.why });
    }
  }
  const hiddenFrac = hidden.length ? hidden.filter((h) => h.pass).length / hidden.length : 1;
  const allPass = own.ok && !iface.length && hidden.every((h) => h.pass);
  const reward = W.own * ownFrac + W.hidden * hiddenFrac + W.all * (allPass ? 1 : 0);
  return { task: task.id, reward, allPass, ownFrac, hiddenFrac, shape, own, iface, hidden, ms: Date.now() - t0 };
}

/* What the model may be told after an attempt, to repair it: its own checks
 * and the interface, never a hidden check. */
export function feedback(grade) {
  if (grade.shape.length) return grade.shape.map((s) => "fail: " + s);
  return grade.own.checks.filter((c) => c.level !== "pass").map((c) => c.level + ": " + c.say)
    .concat(grade.iface.map((s) => "fail: interface: " + s));
}

/** The benchmark's score over many graded attempts: all-pass rate and mean reward, by split. */
export function summarize(grades, tasks) {
  const split = {};
  for (const g of grades) {
    const s = (tasks.find((t) => t.id === g.task) || {}).split || "?";
    split[s] = split[s] || { n: 0, allPass: 0, reward: 0 };
    split[s].n++; split[s].allPass += g.allPass ? 1 : 0; split[s].reward += g.reward;
  }
  for (const s of Object.keys(split)) { split[s].allPassRate = split[s].allPass / split[s].n; split[s].meanReward = split[s].reward / split[s].n; }
  return split;
}
