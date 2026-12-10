import { test, assert } from "./harness.js";
import { PARTS, FORMAT, defaultValues, predictFor, claimOf } from "../core/experiment.js";
import { CURRICULUM, NGSS, CCSS, standardsFor, objectivesFor, standardsLine } from "../core/curriculum.js";
import { answerKey, trialsCsv, fmt } from "../app/sheets.js";
import { fromPrompt } from "../core/prompt.js";

/* One experiment per part: its first thing to change, its first measurement. */
const sample = (name) => {
  const part = PARTS[name], key = Object.keys(part.inputs).find((k) => part.inputs[k].kind !== "toggle"), measure = Object.keys(part.outputs)[0];
  const values = defaultValues(part, key);
  return { format: FORMAT, id: "c-" + name, title: part.name, question: "?", part: name, grade: [6, 9], made: { by: "teacher" },
    change: { key, values }, keep: {}, measure, predict: predictFor(part, key, measure, values), steps: [], materials: [] };
};

test("curriculum: every part has its standards, and every code is a real one with its words", () => {
  // Hand-built parts only: standards for a part an agent wrote come with a later check.
  for (const name of Object.keys(PARTS).filter((n) => !PARTS[n].written)) {
    const c = CURRICULUM[name];
    assert(c, "no curriculum for " + name);
    assert(c.ngss.length + (c.ccss || []).length > 0 && c.england.length > 0 && c.idea, name + " needs standards, a topic and a big idea");
    c.ngss.forEach((code) => assert(NGSS[code] && /^(MS|HS)-(PS|LS|ESS)\d-\d$/.test(code), name + ": " + code));
    (c.ccss || []).forEach((code) => assert(CCSS[code], name + ": " + code));
    const s = sample(name);
    assert(standardsFor(s).practices.length === 4 && /^(NGSS|CCSS) /.test(standardsLine(s)), name + ": " + standardsLine(s));
    const obj = objectivesFor(s);
    assert(obj.length === 4 && obj.every((t) => typeof t === "string" && !/undefined/.test(t)), name + ": " + obj.join(" | "));
  }
});

test("lesson plan: the answer key has the law for each value, and names the predictions that are wrong", () => {
  const d = fromPrompt("Does a longer string swing slower?").desc;
  const k = answerKey(d);
  assert(k.hasLaw && k.rows.length === d.change.values.length && k.rows.every((r) => r.law > 0), "a law value per length");
  assert(k.rows[k.rows.length - 1].law > k.rows[0].law && k.found.trend === "up", "longer swings slower: " + k.found.say);
  assert(k.right.length === 1 && claimOf(d, k.right[0]) === "up" && k.wrong.length === 2, "one right choice, two to watch for: " + k.wrong.join(", "));
  const mass = fromPrompt("Does a heavier ball swing slower?").desc;
  const km = answerKey(mass);
  assert(km.found && km.found.trend === "same" && km.right.length === 1 && claimOf(mass, km.right[0]) === "same", "mass: the same, " + (km.found && km.found.say));
  // Every part gets a key without throwing; a human one has no law.
  for (const name of Object.keys(PARTS)) {
    const key = answerKey(sample(name));
    assert(PARTS[name].human ? !key.hasLaw : key.hasLaw, name + " law: " + key.hasLaw);
  }
});

test("class report: the spreadsheet has every run, the law beside it, and quotes what needs it", () => {
  const d = fromPrompt("Does a longer string swing slower?").desc;
  const csv = trialsCsv(d, [
    { group: "A", value: d.change.values[0], measured: 1.1, at: 0 },
    { group: "B", value: d.change.values[1], measured: 9.9, odd: true, at: 0 },
    { group: "C", value: d.change.values[1], measured: NaN }]);
  const lines = csv.trim().split("\n");
  assert(lines.length === 3 && /^group,string length,time for one swing \(s\),law \(s\),set aside,time$/.test(lines[0]), lines[0]);
  assert(/^A,30 cm,1\.1000,1\.\d+,,1970/.test(lines[1]) && /,yes,/.test(lines[2]), lines.slice(1).join(" / "));
  assert(fmt(1.2345, "s") === "1.23 s" && fmt(12.345, "°") === "12.3°" && fmt(123.4, "") === "123" && fmt(NaN, "s") === "—");
});
