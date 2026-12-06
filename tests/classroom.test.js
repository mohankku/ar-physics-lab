import { test, assert } from "./harness.js";
import { openClassroom, newCode, normCode, judgeTrial, GROUPS, LIMITS } from "../core/classroom.js";
import { fromPrompt } from "../core/prompt.js";
import { expected, trialValues, poolTrials, conclude, remix } from "../core/experiment.js";

/* A class's storage, as a Durable Object or localStorage gives it. */
const memory = () => { const m = new Map(); return { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); } }; };
const KEY = "0123456789abcdef0123456789abcdef";
const swingDesc = () => Object.assign(fromPrompt("Does a longer string swing slower?").desc, { id: "swing-1" });
const lawAt = (d, v) => expected(d, trialValues(d, v));
let tick = 1000;
const clock = () => ++tick;
const trial = (d, i, group, device, nudge = 0) => ({ tid: device + "-" + group + "-" + i + "-" + nudge, device, group, value: d.change.values[i], measured: lawAt(d, d.change.values[i]) * (1 + nudge), at: 1 });

test("class: codes are 6 easy-to-read characters; typed codes are tidied", () => {
  for (let i = 0; i < 50; i++) { const c = newCode(); assert(/^[A-HJ-NP-Z2-9]{6}$/.test(c), c); }
  assert(normCode("k7q-2mx") === "K7Q2MX" && normCode(" K7Q 2MX ") === "K7Q2MX");
  assert(normCode("K0Q2MX") === null && normCode("K7Q2M") === null && normCode("") === null, "no 0/O or 1/I, exactly 6");
});

test("class: a teacher starts it, shares a checked experiment; students see it, never the key", async () => {
  const room = openClassroom(memory(), clock);
  assert((await room.create("K7Q2MX", KEY, "Year 7 physics")).code === "K7Q2MX");
  assert((await room.create("K7Q2MX", KEY, "again")).error === "taken", "a code in use can't be taken");
  const d = swingDesc();
  assert(/teacher/.test((await room.share("wrong-key-wrong-key-wrong-key-12", d)).error), "only the teacher shares");
  const r = await room.share(KEY, d);
  assert(r.ok && r.desc.classCode === "K7Q2MX");
  const info = await room.info();
  assert(info.experiments.length === 1 && info.experiments[0].id === "swing-1" && !JSON.stringify(info).includes(KEY), "students get the list, not the key");
  assert(info.runs["swing-1"].runs === 0);
});

test("class: an experiment that fails the checks can't be shared, even by a device that skipped them", async () => {
  const room = openClassroom(memory(), clock);
  await room.create("K7Q2MX", KEY, "");
  const unsafe = Object.assign(fromPrompt("Swing a rock from the ceiling fan").desc, { id: "fan-1" });
  assert(/checks/.test((await room.share(KEY, unsafe)).error), "unsafe: turned down");
  const bent = swingDesc(); bent.change.values = [0.3, 80];
  assert(/checks/.test((await room.share(KEY, bent)).error), "out of range: turned down");
  assert(/checks/.test((await room.share(KEY, { not: "an experiment" })).error), "rubbish: turned down, no crash");
  assert((await room.info()).experiments.length === 0);
});

test("class: trials from every tablet pool; sent twice, kept once; bad ones turned down with why", async () => {
  const room = openClassroom(memory(), clock);
  await room.create("K7Q2MX", KEY, "");
  const d = (await room.share(KEY, swingDesc())).desc;
  const a = d.change.values.map((_, i) => trial(d, i, "A", "tabletA"));
  const b = d.change.values.map((_, i) => trial(d, i, "B", "tabletB", 0.01));
  let r = await room.addTrials(d.id, a);
  assert(r.added === 4 && r.odd === 0 && !r.rejected.length);
  r = await room.addTrials(d.id, a.slice(0, 2).concat(b));
  assert(r.added === 4 && r.again === 2, "a resend after a dropped connection is kept once: " + JSON.stringify(r));
  r = await room.addTrials(d.id, [
    Object.assign(trial(d, 0, "Z", "tabletC"), { tid: "x1" }),
    Object.assign(trial(d, 0, "C", "tabletC"), { tid: "x2", value: 0.77 }),
    Object.assign(trial(d, 0, "C", "tabletC"), { tid: "x3", measured: "fast" }),
    Object.assign(trial(d, 0, "C", "tabletC"), { tid: "", device: "" })]);
  assert(r.added === 0 && r.rejected.length === 4, JSON.stringify(r.rejected));
  assert((await room.addTrials("nope", a)).error && (await room.addTrials(d.id, [])).error);
  const all = (await room.trials(d.id, -1)).trials;
  assert(all.length === 8 && all.every((t) => t.got > 0));
  const pooled = poolTrials(d, all);
  assert(pooled.groups === 2 && pooled.n === 8 && pooled.rows.every((x) => x.n === 2 && x.groups.join() === "A,B"));
  assert(/longer/.test(conclude(d, pooled).say), conclude(d, pooled).say);
  const info = await room.info();
  assert(info.runs[d.id].runs === 8 && info.runs[d.id].groups === 2);
});

test("class: a run far from anything the lab can give is kept but set aside, and the class is told", async () => {
  const room = openClassroom(memory(), clock);
  await room.create("K7Q2MX", KEY, "");
  const d = (await room.share(KEY, swingDesc())).desc;
  await room.addTrials(d.id, d.change.values.map((_, i) => trial(d, i, "A", "t1")));
  const r = await room.addTrials(d.id, [trial(d, 1, "B", "t2", 4)]);   // 5× the swing time
  assert(r.added === 1 && r.odd === 1);
  const pooled = poolTrials(d, (await room.trials(d.id, -1)).trials);
  assert(pooled.setAside === 1 && pooled.n === 4 && pooled.groups === 1, JSON.stringify(pooled));
  // A body has no law: its own range decides (a heart rate of 400 a minute is a slip).
  const h = fromPrompt("Does doing 10, 20 and 40 star jumps change your pulse?").desc;
  assert(judgeTrial(h, { group: "A", value: h.change.values[0], measured: 400 }).odd && !judgeTrial(h, { group: "A", value: h.change.values[0], measured: 110 }).odd);
  // A mirror's bend is 0: a small slip of the hand isn't odd, a big one is.
  const l = fromPrompt("Which bends light most: water, glass or diamond?").desc; l.change.values = ["mirror", "water", "glass"];
  assert(!judgeTrial(l, { group: "A", value: "mirror", measured: 1 }).odd && judgeTrial(l, { group: "A", value: "mirror", measured: 20 }).odd);
});

test("class: a tablet pulls only what's new; limits keep one tablet from flooding it", async () => {
  const room = openClassroom(memory(), clock);
  await room.create("K7Q2MX", KEY, "");
  const d = (await room.share(KEY, swingDesc())).desc;
  await room.addTrials(d.id, [trial(d, 0, "A", "t1")]);
  const first = await room.trials(d.id, -1);
  await room.addTrials(d.id, [trial(d, 1, "B", "t2")]);
  const next = await room.trials(d.id, first.now);
  assert(first.trials.length === 1 && next.trials.length === 1 && next.trials[0].group === "B");
  assert((await room.addTrials(d.id, Array.from({ length: LIMITS.batch + 1 }, (_, i) => trial(d, 0, "C", "t3", i / 1e4)))).error, "a batch is capped");
  let n = 0;
  for (let k = 0; k < 7; k++) {
    const r = await room.addTrials(d.id, Array.from({ length: 50 }, (_, i) => trial(d, i % 4, "C", "t3", (k * 50 + i) / 1e6)));
    n += r.added;
  }
  assert(n === LIMITS.perDevice, "one tablet sends at most " + LIMITS.perDevice + ": " + n);
  assert(GROUPS.length === 6);
});

test("class: a student's remix of a class experiment leaves the class (the class didn't share it)", async () => {
  const room = openClassroom(memory(), clock);
  await room.create("K7Q2MX", KEY, "");
  const shared = (await room.share(KEY, swingDesc())).desc;
  const mars = remix(shared, { keep: { gravity: "mars" } });
  assert(shared.classCode === "K7Q2MX" && mars.classCode === undefined, "the remix has no class code");
});
