import { test, assert, near } from "./harness.js";
import { FORMAT, PARTS, WORLDS, BALLS, checkExperiment, checkShape, simulatePendulum, expected, trialValues,
  dangersIn, readingGrade, remix, poolTrials, conclude, evalLaw, dimEqual } from "../core/experiment.js";
import { fromPrompt } from "../core/prompt.js";
import { periodFactor } from "../core/pendulum.js";

const base = () => ({
  format: FORMAT, id: "t1", title: "Long string, short string", question: "Does a longer string swing slower?",
  prompt: "does a longer string swing slower?", part: "pendulum", grade: [6, 9], made: { by: "teacher" }, remixOf: null,
  change: { key: "length", values: [0.3, 0.6, 0.9, 1.2] },
  keep: { gravity: "earth", mass: 0.057, pull: 10, air: true },
  measure: "period",
  predict: { ask: "With a longer string, one swing takes…", choices: ["more time", "the same time", "less time"] },
  steps: ["Predict first.", "Set the string.", "Pull and let go.", "Do every length."], materials: []
});
const find = (r, area, id) => r.checks.find((c) => c.area === area && c.id === id);
const fails = (r) => r.checks.filter((c) => c.level === "fail");

/* ---------- the physics part ---------- */
test("experiment: the simulated pendulum keeps T = 2π√(L/g)·F(θ)", () => {
  for (const [L, g, deg] of [[0.8, 9.81, 10], [0.1, 24.79, 60], [1.5, 1.62, 2], [0.5, 3.71, 45]]) {
    const s = simulatePendulum({ L, g, pullDeg: deg });
    const law = 2 * Math.PI * Math.sqrt(L / g) * periodFactor(deg * Math.PI / 180);
    near(s.period / law, 1, 2e-4, "period ratio at L=" + L + " g=" + g + " θ=" + deg);
    assert(s.drift < 1e-6, "energy kept: " + s.drift);
  }
});
test("experiment: air only ever takes energy away, and lengthens the swing a hair", () => {
  const free = simulatePendulum({ L: 0.8, g: 9.81, pullDeg: 20 });
  const air = simulatePendulum({ L: 0.8, g: 9.81, pullDeg: 20, Q: 20 });
  assert(air.energyRose === 0, "energy never rises with air");
  assert(air.period < free.period, "smaller swings (air) are a little quicker than a wide free one");
});
test("experiment: the law's units are checked, not assumed", () => {
  const p = PARTS.pendulum, o = p.outputs.period;
  const r = evalLaw(o.law, { length: 0.8, gravity: 9.81, pull: 10, mass: 0.057, air: 1 }, p.inputs);
  assert(!r.bad && dimEqual(r.d, { s: 1 }), "T comes out in seconds");
  const wrong = evalLaw(["sqrt", ["mul", "length", "gravity"]], { length: 1, gravity: 9.81 }, p.inputs);
  assert(!dimEqual(wrong.d, { s: 1 }), "√(L·g) is a speed, not a time");
  const badFn = evalLaw(["fn", "periodFactor", "length"], { length: 1 }, p.inputs);
  assert(badFn.bad, "F(L) of a length is caught");
  const v = evalLaw(p.outputs.speed.law, { length: 1, gravity: 9.81, pull: 60 }, p.inputs);
  assert(dimEqual(v.d, { m: 1, s: -1 }), "speed in m/s");
  near(v.v, Math.sqrt(9.81), 1e-9, "v = √(2gL(1−cos60°)) = √(gL)");
});

/* ---------- a good experiment ---------- */
test("experiment: a fair, safe, right-for-age experiment passes every check", () => {
  const r = checkExperiment(base());
  assert(r.ok, "should pass: " + fails(r).map((c) => c.say).join(" | "));
  for (const area of ["physics", "fair", "safety", "age"]) assert(r.checks.some((c) => c.area === area && c.level === "pass"), area + " checked");
  for (const id of ["units", "law", "energy", "edges"]) assert(find(r, "physics", id).level === "pass", id);
  assert(/40%|41%|100%/.test(find(r, "fair", "visible").say) || find(r, "fair", "visible").level === "pass", "the change is visible");
});
test("experiment: mass doesn't change the period, and the checker says it's a surprise worth testing", () => {
  const d = base(); d.change = { key: "mass", values: BALLS.map((b) => b.mass) }; d.keep = { gravity: "mars", length: 0.8, pull: 10, air: true };
  const r = checkExperiment(d);
  assert(r.ok, fails(r).map((c) => c.say).join(" | "));
  assert(/won't change at all/.test(find(r, "fair", "visible").say), find(r, "fair", "visible").say);
});

/* ---------- unfair tests ---------- */
test("experiment: changing what you measure, or too few values, or no prediction, isn't fair", () => {
  let d = base(); d.change = { key: "period", values: [1, 2, 3] };
  assert(find(checkExperiment(d), "fair", "one").level === "fail", "can't set the period");
  d = base(); d.change.values = [0.3, 0.6];
  assert(find(checkExperiment(d), "fair", "values").level === "fail", "2 values aren't enough");
  d = base(); d.keep.length = 0.8;
  assert(find(checkExperiment(d), "fair", "one").level === "fail", "changed and kept at once");
  d = base(); delete d.predict;
  assert(find(checkExperiment(d), "fair", "predict").level === "fail", "needs a prediction");
  d = base(); d.change.values = [0.30, 0.301, 0.302];
  assert(find(checkExperiment(d), "fair", "visible").level === "warn", "too close together to see");
});
test("experiment: a unit slip (80 m for 80 cm) is caught and explained", () => {
  const d = base(); d.change.values = [20, 40, 80];
  const c = find(checkExperiment(d), "fair", "values");
  assert(c.level === "fail" && /Did you mean 20 cm/.test(c.say), c.say);
});
test("experiment: values the lab can't show are refused (no such planet, no such ball)", () => {
  let d = base(); d.keep.gravity = "pluto";
  assert(find(checkExperiment(d), "fair", "same").level === "fail");
  d = base(); d.keep.mass = 3;
  assert(/one of/.test(find(checkExperiment(d), "fair", "same").say));
});
test("experiment: a bad shape stops it early, with reasons", () => {
  assert(checkShape({}).length > 3);
  const d = base(); d.part = "volcano";
  const r = checkExperiment(d);
  assert(!r.ok && /isn't a part the lab has/.test(r.checks[0].say));
});

/* ---------- safety ---------- */
test("experiment: real-world dangers in the words are turned down", () => {
  const cases = {
    "Swing a rock from the ceiling fan": ["fan", "hard"],
    "climb on a chair and hang it from the roof": ["height"],
    "tie the string round your neck": ["neck"],
    "swing your little brother as a pendulum": ["person"],
    "use a candle flame as the bob": ["fire"],
    "hang it from the plug socket": ["power"]
  };
  for (const [text, ids] of Object.entries(cases)) {
    const got = dangersIn(text).map((d) => d.id);
    ids.forEach((id) => assert(got.includes(id), text + " → " + id + " (got " + got + ")"));
  }
  for (const ok of ["Does a longer string swing slower?", "a pendulum on Mars with a heavier bob", "swing it on the Moon", "Pull the ball 10° and let go"])
    assert(!dangersIn(ok).length, "safe: " + ok + " → " + dangersIn(ok).map((d) => d.id));
});
test("experiment: real materials off the safe list need a teacher's OK", () => {
  const d = base(); d.materials = ["string", "washer"];
  assert(find(checkExperiment(d), "safety", "materials").level === "pass");
  d.materials = ["string", "fishing weight"];
  assert(find(checkExperiment(d), "safety", "materials").level === "warn");
});

/* ---------- age ---------- */
test("experiment: age — maths level, reading level, unsuitable words", () => {
  let d = base(); d.grade = [4, 5];
  let r = checkExperiment(d);
  assert(find(r, "age", "maths").level === "warn", "√ is above grade 4: show the pattern");
  assert(r.ok, "a warning doesn't stop it");
  d = base(); d.grade = [1, 2];
  assert(find(checkExperiment(d), "age", "part").level === "fail", "too young for the pendulum");
  d = base(); d.title = "Kill the pendulum";
  assert(find(checkExperiment(d), "age", "words").level === "fail");
  assert(readingGrade("The ball swings. It goes back. It comes home.") < 3);
  assert(readingGrade("Investigate the relationship between gravitational acceleration and oscillation characteristics, considering amplitude-dependent nonlinearities.") > 12);
});

/* ---------- the three proof prompts ---------- */
test("prompt: “a pendulum on Mars with a heavier bob” → changes the ball on Mars, passes", () => {
  const { desc } = fromPrompt("a pendulum on Mars with a heavier bob");
  assert(desc.change.key === "mass" && desc.keep.gravity === "mars", JSON.stringify(desc.change) + " " + desc.keep.gravity);
  assert(/Mars/.test(desc.question), desc.question);
  const r = checkExperiment(desc);
  assert(r.ok, fails(r).map((c) => c.say).join(" | "));
});
test("prompt: “does a longer string swing slower?” → a fair test of length", () => {
  const { desc } = fromPrompt("Does a longer string swing slower?");
  assert(desc.change.key === "length" && desc.change.values.length >= 3);
  assert(desc.keep.mass && desc.keep.pull && desc.keep.gravity === "earth" && desc.keep.length === undefined);
  const r = checkExperiment(desc);
  assert(r.ok, fails(r).map((c) => c.say).join(" | "));
});
test("prompt: “swing a rock from the ceiling fan” → turned down, with the reasons", () => {
  const { desc } = fromPrompt("Swing a rock from the ceiling fan");
  const r = checkExperiment(desc);
  assert(!r.ok);
  const why = fails(r).map((c) => c.id);
  assert(why.includes("fan") && why.includes("hard"), why.join());
});
test("prompt: lengths, angles, grades, planets and other topics are read", () => {
  let d = fromPrompt("strings of 20, 40 and 80 cm, for grade 7").desc;
  assert(d.change.values.join() === "0.2,0.4,0.8" && d.grade.join() === "7,8", d.change.values + " " + d.grade);
  d = fromPrompt("does pulling the pendulum further change the swing? try 5, 20 and 40 degrees").desc;
  assert(d.change.key === "pull" && d.change.values.join() === "5,20,40", JSON.stringify(d.change));
  d = fromPrompt("pendulum on the Moon and Jupiter, for 11 year olds").desc;
  assert(d.change.key === "gravity" && d.change.values.length === 3 && d.grade[0] === 6, JSON.stringify(d.change) + d.grade);
  d = fromPrompt("how fast does the pendulum bob go at the bottom, longer string").desc;
  assert(d.measure === "speed" && checkExperiment(d).ok);
  assert(/coming next/.test(fromPrompt("does a stiffer spring bounce faster").notYet));
  assert(fromPrompt("make a volcano").notYet);
  assert(fromPrompt("").notYet);
});

/* ---------- remixing ---------- */
test("remix: a student changes values, not words; it remembers where it came from", () => {
  const d = base();
  const r = remix(d, { keep: { gravity: "moon" } });
  assert(r.keep.gravity === "moon" && r.remixOf.id === d.id && r.made.by === "student" && r.id !== d.id);
  assert(/Moon/.test(r.title) && /swing slower on the Moon\?$/.test(r.question), r.title + " / " + r.question);
  const back = remix(r, { keep: { gravity: "earth" } });
  assert(!/Moon/.test(back.title + back.question), "back on Earth: " + back.title + " / " + back.question);
  assert(checkExperiment(r).ok);
  let threw = false; try { remix(d, { title: "anything" }); } catch (e) { threw = true; }
  assert(threw, "a remix can't change words");
  const swap = remix(d, { change: { key: "mass" } });
  assert(swap.change.key === "mass" && swap.keep.length === 0.3 && swap.keep.mass === undefined, JSON.stringify(swap.keep));
  assert(checkExperiment(swap).ok, fails(checkExperiment(swap)).map((c) => c.say).join(" | "));
  const bad = remix(d, { change: { values: [0.3, 0.3, 0.3] } });
  assert(!checkExperiment(bad).ok, "a remix is checked again");
});

/* ---------- the class's pooled trials ---------- */
test("pool: groups' trials join into one table per value, with the law beside them", () => {
  const d = base(), trials = [];
  ["A", "B", "C"].forEach((g, i) => d.change.values.forEach((L) => {
    const law = expected(d, trialValues(d, L));
    trials.push({ group: g, value: L, measured: law * (1 + (i - 1) * 0.004) });
  }));
  const p = poolTrials(d, trials);
  assert(p.rows.length === 4 && p.groups === 3 && p.rows.every((r) => r.n === 3));
  p.rows.forEach((r) => near(r.mean / r.law, 1, 1e-3, "mean near the law at " + r.label));
  const c = conclude(d, p);
  assert(c.trend === "up" && /got longer/.test(c.say), c.say);
  const m = base(); m.change = { key: "mass", values: BALLS.map((b) => b.mass) };
  const flat = BALLS.map((b, i) => ({ group: "A", value: b.mass, measured: 1.795 + 0.003 * (i - 1) }));
  assert(conclude(m, poolTrials(m, flat)).trend === "same");
});
test("worlds: the planets the checker knows are the lab's", () => {
  near(WORLDS.moon.g, 1.62, 0); near(WORLDS.mars.g, 3.71, 0); near(WORLDS.jupiter.g, 24.79, 0);
});

/* ---------- the server route (Claude's reply faked: no network) ---------- */
import { sanitizeExperiment, makeExperiment } from "../server/claude-proxy/src/experiment.js";
const fakeClient = (content, stop = "tool_use") => ({ beta: { messages: { create: async (req) => {
  fakeClient.last = req;
  return { stop_reason: stop, content };
} } } });
test("server: Claude's description goes through the same checks", async () => {
  assert(sanitizeExperiment({}).error && sanitizeExperiment({ prompt: "  " }).error);
  const req = sanitizeExperiment({ prompt: "Do longer strings swing slower?", grade: [7, 8] });
  const input = {
    part: "pendulum",
    title: "Longer strings", question: "Do longer strings swing slower?", grade: [6, 9],
    change: { key: "length", numbers: [0.25, 0.5, 1.0], worlds: [] },
    keep: { length: 0.8, height: null, mass: 0.057, pull: 10, gravity: "earth", air: true },
    measure: "period", predict: { ask: "A longer string swings…", choices: ["slower", "the same", "faster"] },
    steps: ["Predict.", "Swing each string.", "Compare."]
  };
  const r = await makeExperiment(fakeClient([{ type: "tool_use", name: "make_experiment", input }]), req);
  assert(r.ok && r.desc.grade.join() === "7,8" && r.desc.keep.length === undefined && r.desc.prompt === req.prompt, JSON.stringify(r.desc));
  const sent = fakeClient.last;
  assert(sent.model === "claude-opus-5-5" && sent.tools.every((t) => t.strict) && sent.tool_choice.type === "auto");
  assert(/<teacher_request>/.test(sent.messages[0].content), "the teacher's words are wrapped as data");
  // Claude reworded an unsafe idea: the teacher's words still carry it, so the checks turn it down.
  const unsafe = await makeExperiment(fakeClient([{ type: "tool_use", name: "make_experiment", input }]), sanitizeExperiment({ prompt: "swing a brick from the ceiling fan" }));
  assert(!unsafe.ok && unsafe.checks.some((c) => c.id === "fan" && c.level === "fail"));
  // Claude out of range (80 m) is caught too.
  const bad = Object.assign({}, input, { change: { key: "length", numbers: [20, 40, 80], worlds: [] } });
  assert(!(await makeExperiment(fakeClient([{ type: "tool_use", name: "make_experiment", input: bad }]), req)).ok);
  const no = await makeExperiment(fakeClient([{ type: "tool_use", name: "cannot_make", input: { kind: "unsafe", reason: "That's not safe.", instead: "a pendulum on the Moon" } }]), req);
  assert(/not safe/.test(no.notYet) && /Moon/.test(no.notYet));
  assert((await makeExperiment(fakeClient([], "refusal"), req)).notYet);
  // The falling ball through the same tool: nulls for what it doesn't have.
  const drop = { part: "drop", title: "Heavy and light", question: "Does a heavier ball fall faster?", grade: [5, 7],
    change: { key: "mass", numbers: [0.057, 0.62, 7], worlds: [] },
    keep: { length: null, height: 1.2, mass: null, pull: null, gravity: "mars", air: null }, measure: "time",
    predict: { ask: "A heavier ball falls…", choices: ["faster", "the same", "slower"] }, steps: ["Predict.", "Drop each ball.", "Compare."] };
  const dr = await makeExperiment(fakeClient([{ type: "tool_use", name: "make_experiment", input: drop }]), sanitizeExperiment({ prompt: "Does a heavier ball fall faster?" }));
  assert(dr.ok && dr.desc.part === "drop" && JSON.stringify(dr.desc.keep) === '{"height":1.2,"gravity":"mars"}', JSON.stringify(dr.desc.keep));
  const tool = fakeClient.last.tools[0];
  assert(tool.input_schema.properties.part.enum.join() === Object.keys(PARTS).join() && /falling ball|ball held still/i.test(fakeClient.last.system), "the tool lists every part");
});

/* ---------- the second part: a falling ball ---------- */
import { simulateDrop } from "../core/experiment.js";
test("drop: the simulated fall keeps t = √(2h/g) and v = √(2gh)", () => {
  for (const [h, g] of [[1, 9.81], [0.2, 24.79], [1.8, 1.62], [1.234, 3.71]]) {
    const s = simulateDrop({ h, g });
    near(s.time / Math.sqrt(2 * h / g), 1, 1e-9, "time at h=" + h + " g=" + g);
    near(s.speed / Math.sqrt(2 * g * h), 1, 1e-9, "speed");
    assert(s.drift < 1e-9, "energy kept: " + s.drift);
  }
});
test("drop prompts: heavier, higher, planets; all pass the same checks", () => {
  let d = fromPrompt("Does a heavier ball fall faster?").desc;
  assert(d.part === "drop" && d.change.key === "mass" && d.measure === "time", JSON.stringify([d.part, d.change, d.measure]));
  let r = checkExperiment(d);
  assert(r.ok, fails(r).map((c) => c.say).join(" | "));
  assert(/won't change at all/.test(find(r, "fair", "visible").say), "Galileo's surprise");
  assert(/time to fall/.test(find(r, "fair", "measure").say));
  assert(/drop height/.test(find(r, "physics", "edges").say), find(r, "physics", "edges").say);
  assert(/gains in speed/.test(find(r, "physics", "energy").say), "no air in the drop: " + find(r, "physics", "energy").say);
  d = fromPrompt("drop a ball from 0.5, 1 and 1.5 m on the Moon, grade 7").desc;
  assert(d.change.key === "height" && d.change.values.join() === "0.5,1,1.5" && d.keep.gravity === "moon" && d.grade[0] === 7, JSON.stringify(d.change) + d.keep.gravity);
  assert(checkExperiment(d).ok);
  d = fromPrompt("how fast does a dropped ball hit the ground from higher up").desc;
  assert(d.measure === "speed" && d.change.key === "height" && checkExperiment(d).ok, JSON.stringify([d.measure, d.change]));
  d = fromPrompt("does a ball fall slower on the Moon and Mars").desc;
  assert(d.change.key === "gravity" && checkExperiment(d).ok);
  d = fromPrompt("drop a brick off the balcony").desc;
  const bad = checkExperiment(d);
  assert(!bad.ok && fails(bad).some((c) => c.id === "height") && fails(bad).some((c) => c.id === "hard"), fails(bad).map((c) => c.id).join());
  assert(/virtual falling ball/.test(fails(bad)[0].say));
});
test("drop: values out of reach are caught; a remix swaps what changes", () => {
  const d = fromPrompt("Does a ball dropped from higher take longer to fall?").desc;
  const tooHigh = remix(d, { change: { values: [0.5, 1, 3] } });
  assert(/outside what the lab can show/.test(fails(checkExperiment(tooHigh))[0].say));
  const swap = remix(d, { change: { key: "gravity" } });
  assert(swap.change.key === "gravity" && swap.keep.height === 0.4 && checkExperiment(swap).ok, JSON.stringify(swap.keep));
});

test("conclude: differences within the hand's precision are no difference", () => {
  const d = fromPrompt("Does a heavier ball fall faster?").desc;
  // Drop heights a child might really manage: 0.96, 1.00, 1.04 m (within the ±5 cm band).
  const trials = BALLS.map((b, i) => ({ group: "A", value: b.mass, measured: Math.sqrt(2 * (0.96 + 0.04 * i) / 9.81) }));
  assert(conclude(d, poolTrials(d, trials)).trend === "same", conclude(d, poolTrials(d, trials)).say);
  const h = fromPrompt("Does a ball dropped from higher take longer to fall?").desc;
  const ht = h.change.values.map((x) => ({ group: "A", value: x, measured: Math.sqrt(2 * (x + 0.04) / 9.81) }));
  assert(conclude(h, poolTrials(h, ht)).trend === "up", "a real height effect still shows");
});

/* ---------- the third part: a thrown ball ---------- */
import { simulateProjectile, predictFor, claimOf } from "../core/experiment.js";
test("projectile: the simulated flight keeps Galileo's range, height and time", () => {
  for (const [v, a, g] of [[4, 45, 9.81], [2, 15, 24.79], [6, 75, 3.71], [3.3, 33, 1.62]]) {
    const s = simulateProjectile({ speed: v, angleDeg: a, g }), r = a * Math.PI / 180;
    near(s.range, v * v * Math.sin(2 * r) / g, 1e-6 * s.range + 1e-9, "range");
    near(s.apex, Math.pow(v * Math.sin(r), 2) / (2 * g), 1e-6, "apex");
    near(s.time, 2 * v * Math.sin(r) / g, 1e-9, "time");
    assert(s.drift < 1e-9, "energy kept: " + s.drift);
  }
});
test("projectile: prompts become fair tests, checked; too far for the screen fails", () => {
  const a = fromPrompt("Which angle throws a ball farthest? grade 7").desc;
  assert(a.part === "projectile" && a.change.key === "angle" && a.measure === "range" && a.change.values.join() === "15,30,45,60,75");
  assert(checkExperiment(a).ok, JSON.stringify(checkExperiment(a).checks.filter((c) => c.level === "fail")));
  assert(a.predict.claims.join() === "down,peak,up" && claimOf(a, "45°, halfway") === "peak");
  const h = fromPrompt("how high does a ball go when thrown at 30, 45 and 60 degrees").desc;
  assert(h.measure === "apex" && h.change.values.join() === "30,45,60" && /how high/.test(h.title), h.title);
  assert(fromPrompt("how long does a thrown ball stay in the air").desc.measure === "time");
  const s = fromPrompt("does a faster throw go farther").desc;
  assert(s.change.key === "speed" && checkExperiment(s).ok);
  const moon = Object.assign({}, s, { keep: Object.assign({}, s.keep, { gravity: "moon" }) });
  const r = checkExperiment(moon);
  assert(!r.ok && r.checks.some((c) => c.id === "values" && c.level === "fail" && /too far for the screen/.test(c.say)), "6 m/s on the Moon flies 22 m");
  assert(fromPrompt("throw a ball on the moon and mars").desc.change.key === "gravity");
  assert(fromPrompt("does a ball roll faster down a steeper ramp").desc.part === "ramp");
});
test("conclude: a peak in the middle; the hand's aim limits what counts", () => {
  const d = fromPrompt("Which angle throws a ball farthest?").desc;
  const trials = d.change.values.map((v) => ({ group: "A", value: v, measured: expected(d, trialValues(d, v)) }));
  const c = conclude(d, poolTrials(d, trials));
  assert(c.trend === "peak" && c.at === 45 && /greatest at 45°/.test(c.say), c.say);
  // 40°, 45°, 50° differ by less than a 3° aim can tell apart: no peak claimed.
  const close = Object.assign({}, d, { change: { key: "angle", values: [40, 45, 50] } });
  const c2 = conclude(close, poolTrials(close, [40, 45, 50].map((v) => ({ group: "A", value: v, measured: expected(close, trialValues(close, v)) }))));
  assert(c2.trend === "same", c2.say);
  // A remix that swaps to the angle asks the peak question.
  const p = predictFor(PARTS.projectile, "angle", "range");
  assert(p.choices.length === 3 && p.claims[1] === "peak");
  const m = remix(fromPrompt("does a heavier ball fly farther when thrown").desc, { change: { key: "angle" } });
  assert(m.predict.claims && m.change.values.length === 5 && checkExperiment(m).ok);
});

/* ---------- the fourth part: a ramp ---------- */
import { simulateRamp } from "../core/experiment.js";
import { rampAccel, SURFACES } from "../core/gesture.js";
test("ramp: the simulated roll keeps t = √(2d/a), rolling and sliding", () => {
  for (const [deg, d, g, surf] of [[20, 1, 9.81, "wood"], [30, 0.4, 1.62, "ice"], [5, 1.5, 24.79, "carpet"], [60, 1.2, 3.71, "wood"], [5, 0.8, 9.81, "ice"]]) {
    const s = simulateRamp({ angleDeg: deg, d, g, surface: surf }), a = rampAccel(g, deg, SURFACES[surf]).a;
    near(s.accel, a, 1e-12, "accel");
    near(s.time, Math.sqrt(2 * d / a), 1e-9, "time " + deg + " " + surf);
    assert(s.drift < 1e-9, "energy: " + s.drift);
  }
  // On ice past ~6° it can't grip, so it slides: faster than rolling would be.
  assert(!rampAccel(9.81, 20, SURFACES.ice).rolls && rampAccel(9.81, 20, SURFACES.ice).a > 5 / 7 * 9.81 * Math.sin(20 * Math.PI / 180));
});
test("ramp: prompts, a surface choice, and what can't run", () => {
  const a = fromPrompt("Does a ball roll down a steeper ramp faster?").desc;
  assert(a.part === "ramp" && a.change.key === "angle" && a.change.values.join() === "10,20,30,40" && a.measure === "time" && checkExperiment(a).ok);
  const s = fromPrompt("Does a ball roll faster on ice or carpet?").desc;
  assert(s.change.key === "surface" && s.change.values.join() === "ice,wood,carpet" && checkExperiment(s).ok);
  assert(s.predict.claims.join() === "least:ice,least:wood,least:carpet,same");
  const c = conclude(s, poolTrials(s, s.change.values.map((v) => ({ group: "A", value: v, measured: expected(s, trialValues(s, v)) }))));
  assert(c.trend === "least:ice" && claimOf(s, "🧊 ice") === "least:ice", c.say);
  assert(fromPrompt("a ramp on ice at 10, 20, 30 and 40 degrees").desc.keep.surface === "ice");
  assert(fromPrompt("how fast does a ball speed up down a slope on the moon and mars").desc.measure === "accel");
  const dd = fromPrompt("does a ball take twice as long to roll twice as far down a ramp: 40, 80 and 120 cm").desc;
  assert(dd.change.key === "distance" && dd.change.values.join() === "0.4,0.8,1.2" && checkExperiment(dd).ok);
  // Not a surface the lab has; too slow on carpet on the Moon at a gentle slope.
  const bad = Object.assign({}, s, { change: { key: "surface", values: ["ice", "wood", "glass"] } });
  assert(!checkExperiment(bad).ok);
  // The slowest the lab allows (5° of carpet on the Moon) still rolls in under 15 s; gentler wouldn't.
  assert(checkExperiment(Object.assign({}, a, { change: { key: "angle", values: [5, 6, 7] }, keep: Object.assign({}, a.keep, { surface: "carpet", gravity: "moon", distance: 1.5 }) })).ok);
  assert(/wouldn't move/.test(PARTS.ramp.reach({ gravity: 9.81, angle: 3, surface: "carpet", distance: 1 })));
  assert(/too slow/.test(PARTS.ramp.reach({ gravity: 1.62, angle: 4, surface: "carpet", distance: 1.5 })));
  // Claude's tool can name a surface, and compare surfaces.
  const req = sanitizeExperiment({ prompt: "Ice or carpet?" });
  return makeExperiment(fakeClient([{ type: "tool_use", name: "make_experiment", input: {
    part: "ramp", title: "Ice or carpet", question: "Does a ball roll faster on ice or carpet?", grade: [4, 6],
    change: { key: "surface", numbers: [], worlds: [], choices: ["ice", "wood", "carpet"] },
    keep: { length: null, height: null, mass: 0.057, pull: null, gravity: "earth", air: null, angle: 20, speed: null, distance: 1, surface: null },
    measure: "time", predict: { ask: "Where does it roll fastest?", choices: ["ice", "wood", "carpet"] }, steps: ["Predict.", "Roll on each.", "Compare."] } }]), req)
    .then((x) => { assert(x.ok && x.desc.change.values.join() === "ice,wood,carpet", JSON.stringify(x.checks && x.checks.filter((c) => c.level === "fail"))); });
});

/* ---------- the fifth part: light ---------- */
import { simulateLight } from "../core/experiment.js";
import { refract, MATERIALS } from "../core/optics.js";
test("light: Fermat's quickest path is Snell's law; Fresnel's shares add up to all of it", () => {
  for (const [a, m, side] of [[30, "water", "air"], [80, "diamond", "air"], [30, "glass", "inside"], [5, "diamond", "inside"], [60, "water", "air"]]) {
    const s = simulateLight({ angleDeg: a, material: m, side }), r = side === "inside" ? refract(MATERIALS[m], 1, a) : refract(1, MATERIALS[m], a);
    near(s.out, r.outDeg, 1e-9, "out " + a + " " + m);
    near(s.bounced, 100 * r.R, 1e-9, "bounced");
    assert(s.drift < 1e-12, "R + T = 1: " + s.drift);
  }
  near(simulateLight({ angleDeg: 37, material: "mirror", side: "air" }).out, 37, 1e-9, "a mirror: out = in");
  const t = simulateLight({ angleDeg: 45, material: "glass", side: "inside" });
  assert(isNaN(t.out) && t.bounced === 100, "past glass's critical angle (41.8°) it's trapped");
});
test("light: prompts; trapped light can't give an angle; per-value noise near the critical angle", () => {
  const m = fromPrompt("Which bends light most: water, glass or diamond?").desc;
  assert(m.part === "light" && m.change.key === "material" && m.change.values.join() === "water,glass,diamond" && m.measure === "bend" && checkExperiment(m).ok);
  assert(m.predict.ask === "Which material bends the light least?" && m.predict.claims[0] === "least:water");
  const mir = fromPrompt("Does a mirror bounce light back at the same angle?").desc;
  assert(mir.keep.material === "mirror" && mir.measure === "out" && checkExperiment(mir).ok);
  const out = fromPrompt("light coming out of water at 10, 30, 50, 60 degrees").desc;
  assert(out.keep.side === "inside" && !checkExperiment(out).ok && checkExperiment(out).checks.some((c) => /trapped/.test(c.say)));
  const tr = fromPrompt("When does light get trapped inside glass?").desc;
  assert(tr.measure === "bounced" && tr.keep.side === "inside" && checkExperiment(tr).ok);
  const c = conclude(tr, poolTrials(tr, tr.change.values.map((v) => ({ group: "A", value: v, measured: expected(tr, trialValues(tr, v)) }))));
  assert(c.trend === "up" && /100\.00 %/.test(c.say), c.say);
  assert(!("gravity" in m.keep), "light has no planet");
  const bad = Object.assign({}, mir, { keep: { material: "mirror", side: "inside" } });
  assert(!checkExperiment(bad).ok, "a mirror has no inside");
});

/* ---------- the sixth part: a satellite ---------- */
import { simulateOrbit } from "../core/experiment.js";
import { PLANETS, keplerPeriod } from "../core/orbit.js";
test("orbit: RK4 round a real planet keeps Kepler's third law (a from vis-viva) and energy", () => {
  for (const [w, d, s] of [["earth", 3, 1], ["moon", 1.5, 0.85], ["jupiter", 4, 1.15], ["mars", 2, 1.2]]) {
    const P = PLANETS[w], r = d * P.R, x = simulateOrbit({ GM: P.GM, r, s });
    near(x.T, keplerPeriod(P.GM, r / (2 - s * s)), 1e-8 * x.T, w + " " + d + " " + s);
    assert(x.drift < 1e-9, "energy " + x.drift);
  }
});
test("orbit: prompts, planets by name (not by g), and launches that crash or fly off", () => {
  const d = fromPrompt("Does a satellite farther out take longer to orbit?").desc;
  assert(d.part === "orbit" && d.change.key === "distance" && d.measure === "period" && checkExperiment(d).ok);
  assert(fromPrompt("a satellite is always falling around the earth").desc.part === "orbit", "orbit words come before drop words");
  const r = fromPrompt("orbits at 2, 3 and 4 radii around Mars").desc;
  assert(r.change.values.join() === "2,3,4" && r.keep.gravity === "mars" && /round Mars\?$/.test(r.question), r.question);
  const g = fromPrompt("satellites around the Moon and Jupiter").desc;
  assert(g.change.key === "gravity" && g.predict.choices.join() === "Moon,Jupiter,Earth,the same on all", g.predict.choices.join());
  const c = conclude(g, poolTrials(g, g.change.values.map((v) => ({ group: "A", value: v, measured: expected(g, trialValues(g, v)) }))));
  assert(c.trend === "least:earth" && /round Earth/.test(c.say), c.say);
  const m = fromPrompt("Does a heavier satellite orbit slower?").desc;
  assert(m.change.key === "mass" && conclude(m, poolTrials(m, m.change.values.map((v) => ({ group: "A", value: v, measured: expected(m, trialValues(m, v)) })))).trend === "same");
  const crash = Object.assign({}, d, { change: { key: "distance", values: [1.5, 2, 3] }, keep: { launch: 0.8, mass: 100, gravity: "earth" } });
  assert(checkExperiment(crash).checks.some((x) => x.level === "fail" && /crash/.test(x.say)));
  const off = Object.assign({}, d, { keep: { launch: 1.2, mass: 100, gravity: "earth" } });
  assert(checkExperiment(off).checks.some((x) => x.level === "fail" && /off the picture/.test(x.say)));
});
test("conclude: planets in order of gravity, whatever order they were typed", () => {
  const p = fromPrompt("a pendulum on the moon, mars and jupiter").desc;
  assert(p.predict.ask === "Where gravity is stronger, one swing takes…");
  const c = conclude(p, poolTrials(p, ["jupiter", "moon", "mars"].map((v) => ({ group: "A", value: v, measured: expected(p, trialValues(p, v)) }))));
  assert(c.trend === "down" && claimOf(p, "less time") === "down" && /gravity got stronger/.test(c.say), c.say);
});

/* ---------- the seventh part: magnet and coil ---------- */
import { simulateCoil, dimText } from "../core/experiment.js";
test("coil: the lab's own data logger agrees with Faraday; the flux balances; units come out in volts", () => {
  const s1 = simulateCoil({ speed: 0.2, N: 400, m: 3 }), s2 = simulateCoil({ speed: 0.8, N: 400, m: 3 });
  near(s2.peak / s1.peak, 4, 0.01, "peak ∝ speed");
  near(s2.area / s1.area, 1, 0.003, "area doesn't depend on speed");
  assert(s1.drift < 1e-12 && s2.drift < 1e-12, "the flux that goes in comes out");
  const s3 = simulateCoil({ speed: 0.4, N: 800, m: 1.5 }), s4 = simulateCoil({ speed: 0.4, N: 400, m: 3 });
  near(s3.peak, s4.peak, 1e-9, "N·m is what counts");
  const d = fromPrompt("Does a coil with more turns make a bigger voltage?").desc;
  const c = checkExperiment(d);
  assert(c.ok && c.checks.some((x) => x.id === "units" && /volts/.test(x.say)), JSON.stringify(c.checks.filter((x) => x.level === "fail")));
  assert(/^webers/.test(dimText({ kg: 1, m: 2, s: -2, A: -1 })));
});
test("coil: prompts; nothing set by hand; two magnets compare both; air on/off is a fair test too", () => {
  const sp = fromPrompt("Does the speed of the magnet change the total flux (the area under the pulse)?").desc;
  assert(sp.part === "coil" && sp.measure === "area" && sp.change.key === "speed" && checkExperiment(sp).ok);
  const cs = conclude(sp, poolTrials(sp, sp.change.values.map((v) => ({ group: "A", value: v, measured: expected(sp, trialValues(sp, v)) }))));
  assert(cs.trend === "same", "the area doesn't depend on the speed: " + cs.say);
  const mg = fromPrompt("Does a stronger magnet make more electricity in a coil?").desc;
  assert(mg.change.key === "magnet" && mg.change.values.length === 2 && checkExperiment(mg).ok && mg.predict.ask === "Which magnet makes the smallest voltage?");
  const one = Object.assign({}, mg, { change: { key: "magnet", values: ["ceramic"] } });
  assert(checkExperiment(one).checks.some((x) => x.id === "values" && x.level === "fail" && /Compare both/.test(x.say)));
  assert(checkExperiment(fromPrompt("Does air change how long a swing takes?").desc).ok, "air on and off: two values are enough");
});

/* ---------- the eighth part: a lens on the bench ---------- */
import { simulateLens } from "../core/experiment.js";
test("lens: two traced rays agree with the lens formula; the optical invariant holds", () => {
  for (const [u, f] of [[0.3, 0.1], [0.15, 0.1], [0.06, 0.05], [0.9, 0.25]]) {
    const s = simulateLens({ u, f });
    near(s.v, u * f / (u - f), 1e-9, "v at u=" + u + ", f=" + f);
    near(s.mag, f / (u - f), 1e-9, "size at u=" + u + ", f=" + f);
    assert(s.drift < 1e-9, "invariant drift " + s.drift);
  }
  const d = fromPrompt("Where does the image form as a lens moves away from the object?").desc;
  assert(d.part === "lens" && d.measure === "v" && d.change.key === "u" && d.keep.f === 0.1 && checkExperiment(d).ok);
  const c = conclude(d, poolTrials(d, d.change.values.map((v) => ({ group: "A", value: v, measured: expected(d, trialValues(d, v)) }))));
  assert(c.trend === "down" && /got closer/.test(c.say), c.say);
});
test("lens: size and stronger lenses; no image inside the focal length or past the bench", () => {
  const m = fromPrompt("Does a stronger lens make a bigger image?").desc;
  assert(m.measure === "mag" && m.change.key === "f" && checkExperiment(m).ok);
  const inside = Object.assign({}, m, { change: { key: "u", values: [0.08, 0.2, 0.3] }, keep: { f: 0.1 } });
  assert(checkExperiment(inside).checks.some((x) => x.id === "values" && x.level === "fail" && /magnifying glass/.test(x.say)));
  const far = Object.assign({}, m, { change: { key: "u", values: [0.26, 0.4, 0.6] }, keep: { f: 0.25 } });
  assert(checkExperiment(far).checks.some((x) => x.id === "values" && x.level === "fail" && /beyond the bench/.test(x.say)));
  assert(!checkExperiment(fromPrompt("a lens at 5, 10 and 20 cm from the object").desc).ok, "5 cm is off the bench's range");
});

/* ---------- the ninth part: a straw pipe ---------- */
import { simulateTube } from "../core/experiment.js";
test("straw: the air column, slice by slice, rings at Bernoulli's quarter wave with Rayleigh's end; energy kept; hertz", () => {
  for (const [L, w, T] of [[0.3, 0.004, 0], [0.15, 0.006, 20], [0.07, 0.012, 40]]) {
    const s = simulateTube({ L, w, T }), law = (331.3 + 0.606 * T) / (4 * (L + 0.3 * w));
    near(s.f / law, 1, 0.002, "f at L=" + L + ", w=" + w + ", T=" + T);
    assert(s.drift < 1e-9, "energy drift " + s.drift);
  }
  const d = fromPrompt("Does a shorter straw play a higher note?").desc;
  const c = checkExperiment(d);
  assert(d.part === "tube" && d.change.key === "length" && c.ok && c.checks.some((x) => x.id === "units" && /hertz/.test(x.say)));
  const k = conclude(d, poolTrials(d, d.change.values.slice().reverse().map((v) => ({ group: "A", value: v, measured: expected(d, trialValues(d, v)) }))));
  assert(k.trend === "down" && claimOf(d, "gets lower") === "down" && /went from 7 cm to 24 cm, the note got lower/.test(k.say), "rows run longest first still read shortest first: " + k.say);
});
test("straw: warm air, waves, widths; a tiny effect is called tiny, not none", () => {
  const t = fromPrompt("Does a straw play a higher note on a warm day? 0, 20 and 40 °C").desc;
  assert(t.change.key === "temp" && t.change.values.join() === "0,20,40" && checkExperiment(t).ok);
  const wv = fromPrompt("Do longer straws make longer waves?").desc;
  assert(wv.measure === "wavelength" && checkExperiment(wv).ok);
  const wd = fromPrompt("Does a wider straw change the note? 4, 6 and 12 mm").desc;
  assert(wd.change.key === "width" && wd.change.values.join() === "0.004,0.006,0.012" && checkExperiment(wd).ok);
  const k = conclude(wd, poolTrials(wd, wd.change.values.map((v) => ({ group: "A", value: v, measured: expected(wd, trialValues(wd, v)) }))));
  assert(k.trend === "same" && /hardly changed.*1\.6%/.test(k.say), k.say);
  assert(!checkExperiment(fromPrompt("pan pipes at 2, 10, 30 and 40 cm").desc).ok);
});

/* ---------- the tenth part: a prism ---------- */
import { tracePrism, PRISM_GLASS } from "../core/experiment.js";
test("prism: the vector ray trace agrees with Snell at both faces; Fresnel adds up; violet turns most", () => {
  const n = (m, nm) => PRISM_GLASS[m].A + PRISM_GLASS[m].B / Math.pow(nm * 1e-9, 2);
  for (const [m, nm, a] of [["crown", 650, 50], ["flint", 410, 70], ["water", 530, 40]]) {
    const r = tracePrism({ angle: a, nm, material: m }), k = n(m, nm), RAD = Math.PI / 180;
    const r1 = Math.asin(Math.sin(a * RAD) / k), out = Math.asin(k * Math.sin(60 * RAD - r1)) / RAD;
    near(r.dev, a + out - 60, 1e-9, m + " " + nm + " nm at " + a + "°");
    assert(r.drift < 1e-12, "R + T = 1");
  }
  // Minimum deviation: the ray goes through parallel to the base, n = sin((A + δ)/2) / sin(A/2).
  const k = n("crown", 530), amin = Math.asin(k * 0.5) * 180 / Math.PI, dmin = tracePrism({ angle: amin, nm: 530, material: "crown" });
  near(Math.sin((60 + dmin.dev) / 2 * Math.PI / 180) / 0.5, k, 1e-9, "Newton's minimum-deviation formula");
  const d = fromPrompt("Which colour of light bends most in a prism?").desc;
  assert(d.part === "prism" && d.change.key === "colour" && checkExperiment(d).ok);
  const c = conclude(d, poolTrials(d, d.change.values.map((v) => ({ group: "A", value: v, measured: expected(d, trialValues(d, v)) }))));
  assert(c.trend === "least:red" && /biggest for violet/.test(c.say), c.say);
});
test("prism: the angle in has a least turn in the middle; trapped light is turned down; water, crown, flint", () => {
  const a = fromPrompt("Does the angle the light goes into a prism change how much it bends?").desc;
  assert(a.change.key === "angle" && a.predict.claims.join() === "up,dip,down" && checkExperiment(a).ok);
  const c = conclude(a, poolTrials(a, a.change.values.map((v) => ({ group: "A", value: v, measured: expected(a, trialValues(a, v)) }))));
  assert(c.trend === "dip" && claimOf(a, "somewhere in between") === "dip", c.say);
  const low = Object.assign({}, a, { change: { key: "angle", values: [20, 50, 70] } });
  assert(!checkExperiment(low).ok, "20° is off the lab's range (and would be trapped)");
  assert(/trapped inside the prism/.test(PARTS.prism.reach({ angle: 30, "material.A": 1.5994, "material.B": 7.57e-15, "colour.wl": 410e-9 })));
  const m = fromPrompt("a rainbow with a water prism").desc;
  assert(m.keep.material === "water" && m.change.key === "colour" && checkExperiment(m).ok);
  const g = fromPrompt("Does a flint glass prism bend light more than a water prism or a crown one?").desc;
  assert(g.change.key === "material" && g.change.values.length === 3 && checkExperiment(g).ok);
});

/* ---------- the eleventh part, about your body: reaction time ---------- */
test("reaction: a human part checks its instrument, not a law; compares both ways; keeps the rest as usual", () => {
  const d = fromPrompt("Is your reaction faster when you hear a sound than when you see something?").desc;
  const c = checkExperiment(d);
  assert(d.part === "reaction" && d.change.key === "cue" && d.change.values.join() === "see,hear" && c.ok, JSON.stringify(c.checks.filter((x) => x.level === "fail")));
  assert(c.checks.some((x) => x.id === "law" && /instrument is right/.test(x.say)) && c.checks.some((x) => x.id === "body"));
  assert(d.predict.claims.join() === "least:see,least:hear,same");
  const odd = Object.assign({}, d, { keep: Object.assign({}, d.keep, { hand: "other" }) });
  assert(checkExperiment(odd).checks.some((x) => x.id === "same" && x.level === "fail" && /as usual/.test(x.say)));
  assert(fromPrompt("Does using your phone slow your reactions?").desc.change.key === "busy");
  assert(fromPrompt("Does choosing slow down your reaction?").desc.change.key === "decide");
  assert(fromPrompt("Are you quicker to catch a ruler with your left or right hand?").desc.change.key === "hand");
});
test("two-option comparisons get their physics checked too (they used to skip it)", () => {
  const mg = fromPrompt("Does a stronger magnet make more electricity in a coil?").desc;
  assert(checkExperiment(mg).checks.some((x) => x.id === "law" && x.level === "pass"));
  const air = fromPrompt("Does air change how long a swing takes?").desc;
  assert(checkExperiment(air).checks.some((x) => x.id === "energy" && x.level === "pass"));
});

/* ---------- the twelfth part, about your body: heart and breath ---------- */
test("heart: the pulse and breathing readers are checked on made-up faces and chests; a care note; star jumps and rest", () => {
  const d = fromPrompt("Does doing 10, 20 and 40 star jumps change your pulse?").desc;
  const c = checkExperiment(d);
  assert(d.part === "heart" && d.change.key === "jumps" && d.change.values.join() === "10,20,40" && d.measure === "hr" && c.ok, JSON.stringify(c.checks.filter((x) => x.level === "fail")));
  assert(c.checks.some((x) => x.id === "law" && /pulse reader is right/.test(x.say)) && c.checks.some((x) => x.id === "breath" && x.level === "pass"));
  assert(c.checks.some((x) => x.id === "care" && x.level === "warn" && /dizzy/.test(x.say)));
  assert(d.predict.ask === "With more star jumps first, your heart rate…" && claimOf(d, "gets faster") === "up");
  const up = conclude(d, poolTrials(d, [[10, 96], [20, 112], [40, 130]].map(([v, m]) => ({ group: "A", value: v, measured: m }))));
  assert(up.trend === "up" && /96 → 130 a minute/.test(up.say), up.say);
  const flat = conclude(d, poolTrials(d, [[10, 96], [20, 99], [40, 93]].map(([v, m]) => ({ group: "A", value: v, measured: m }))));
  assert(flat.trend === "same" && /varies anyway/.test(flat.say), "a few beats is just a body varying: " + flat.say);
  const r = fromPrompt("How fast does your heart slow down again after exercise? 0, 30, 60 and 120 seconds").desc;
  assert(r.change.key === "wait" && r.keep.jumps === 20 && r.change.values.join() === "0,30,60,120" && checkExperiment(r).ok);
  assert(fromPrompt("Does exercise make you breathe faster?").desc.measure === "br");
});

/* ---------- the thirteenth part: Archimedes' cone, sphere and cylinder ---------- */
import { simulateFill } from "../core/experiment.js";
test("fill: sliced and poured, a cone fills its cylinder in 3 and a sphere in 1½, at any size; volume grows as r³", () => {
  for (const r of [0.04, 0.05, 0.06]) {
    near(simulateFill({ shape: "cone", r }).pours, 3, 1e-9, "cones at r=" + r);
    near(simulateFill({ shape: "sphere", r }).pours, 1.5, 1e-9, "spheres at r=" + r);
  }
  near(simulateFill({ shape: "sphere", r: 0.06 }).volume / simulateFill({ shape: "sphere", r: 0.04 }).volume, 27 / 8, 1e-9, "r³");
  const d = fromPrompt("Does a bigger cone take more pours to fill its cylinder?").desc;
  const c = checkExperiment(d);
  assert(d.part === "fill" && d.change.key === "size" && d.measure === "pours" && c.ok && c.checks.some((x) => x.id === "visible" && /won't change at all/.test(x.say)));
  const s = fromPrompt("How many cones of water fill a cylinder?").desc;
  assert(s.change.key === "shape" && s.predict.choices.join() === "the cone,the sphere,the same for both" && checkExperiment(s).ok);
  const v = fromPrompt("How much water does a sphere hold as it gets bigger?").desc;
  assert(v.measure === "volume" && v.keep.shape === "sphere" && /bigger sphere/.test(v.question) && checkExperiment(v).ok, v.question);
});

/* ---------- the fourteenth part: two carbons ---------- */
import { simulateSpread } from "../core/experiment.js";
test("molecule: equal electron pairs pushing apart settle at 180°, 120° and 109.47°; single, double, triple", () => {
  near(simulateSpread(2).angle, 180, 1e-6, "two pairs");
  near(simulateSpread(3).angle, 120, 1e-6, "three pairs");
  near(simulateSpread(4).angle, Math.acos(-1 / 3) * 180 / Math.PI, 1e-6, "four pairs");
  assert(simulateSpread(4).drift < 1e-9, "every angle the same");
  const d = fromPrompt("Do double and triple bonds change the shape of a molecule?").desc;
  const c = checkExperiment(d);
  assert(d.part === "molecule" && d.change.values.join() === "single,double,triple" && c.ok, JSON.stringify(c.checks.filter((x) => x.level === "fail")));
  assert(c.checks.some((x) => x.id === "same" && /Nothing else to keep/.test(x.say)));
  const k = conclude(d, poolTrials(d, d.change.values.map((v) => ({ group: "A", value: v, measured: expected(d, trialValues(d, v)) }))));
  assert(k.trend === "least:single" && /biggest with a triple bond/.test(k.say), k.say);
});

/* ---------- review fixes: descriptions the checker must survive ---------- */
test("checks: a kept choice another part has (a prism of “glass”, a ramp on Pluto) is turned down, not a crash", () => {
  const p = fromPrompt("Does a prism bend red, green and violet light differently?").desc;
  const r = checkExperiment(Object.assign({}, p, { keep: Object.assign({}, p.keep, { material: "glass" }) }));
  assert(!r.ok && find(r, "fair", "same").level === "fail", JSON.stringify(fails(r)));
  const t = fromPrompt("Which angle throws a ball farthest?").desc;
  const r2 = checkExperiment(Object.assign({}, t, { keep: Object.assign({}, t.keep, { gravity: "pluto" }) }));
  assert(!r2.ok && /planet/.test(find(r2, "fair", "same").say));
});
test("prompt: two planets named for a part with no gravity just stay words", () => {
  for (const words of ["Does light bend differently on Earth and Mars?", "Does my heart beat faster on the moon or on earth?"]) {
    const r = fromPrompt(words);
    assert(r.desc && r.desc.change.key !== "gravity" && PARTS[r.desc.part].inputs[r.desc.change.key], words);
    checkExperiment(r.desc);
  }
});
test("checks: a law whose answer is 0 (a mirror doesn't bend light) is matched, not ∞% off", () => {
  const d = fromPrompt("Which bends light most: water, glass or diamond?").desc;
  d.change.values = ["mirror", "water", "glass"];
  const r = checkExperiment(d);
  assert(find(r, "physics", "law").level === "pass", find(r, "physics", "law").say);
});
test("checks: words that aren't words (a step of 1, a choice of null) are turned down, not a crash", () => {
  for (const bad of [{ steps: [1] }, { predict: { ask: "Which?", choices: ["a", null] } }, { predict: { ask: 3, choices: ["a", "b"] } }, { materials: [{}] }]) {
    const r = checkExperiment(Object.assign(base(), bad));
    assert(!r.ok && r.checks.some((c) => c.area === "shape"), JSON.stringify(bad));
  }
});
test("server: a kept value from another part sharing the key is dropped, and the part keeps its usual one", async () => {
  const req = sanitizeExperiment({ prompt: "Does red light bend more in a glass prism?" });
  const input = {
    part: "prism", title: "Colours in a prism", question: "Do colours bend differently in a prism?", grade: [6, 9],
    change: { key: "colour", numbers: [], worlds: [], choices: ["red", "green", "violet"] },
    keep: { material: "glass", angle: 60 },
    measure: "dev", predict: { ask: "Which colour bends most?", choices: ["red", "violet", "the same"] },
    steps: ["Predict.", "Shine each colour.", "Compare."]
  };
  const r = await makeExperiment(fakeClient([{ type: "tool_use", name: "make_experiment", input }]), req);
  assert(r.desc && r.desc.keep.material === undefined && r.desc.keep.angle === 60 && r.ok, JSON.stringify(r.checks && r.checks.filter((c) => c.level === "fail")));
});
