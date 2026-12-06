import { test, assert } from "./harness.js";
import { openLibrary, libraryCopy, isLibraryId, libraryRoot, REPORTS_TO_HIDE, LIB_LIMITS } from "../core/library.js";
import { openClassroom } from "../core/classroom.js";
import { fromPrompt } from "../core/prompt.js";
import { remix } from "../core/experiment.js";

const memory = () => { const m = new Map(); return { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); } }; };
let tick = 1000;
const clock = () => ++tick;
const made = (prompt, id) => Object.assign(fromPrompt(prompt).desc, { id: id || "t-" + prompt.length, classCode: "K7Q2MX" });

test("library: a teacher publishes; other teachers get the experiment, not the prompt, class or publisher", async () => {
  const lib = openLibrary(memory(), clock);
  const d = made("Does a longer string swing slower?");
  assert(/class/.test((await lib.publish(d, "")).error), "no class, no publishing");
  const r = await lib.publish(d, "K7Q2MX");
  assert(r.ok && isLibraryId(r.entry.id) && r.desc.id === r.entry.id, "it gets a library id: " + r.entry.id);
  assert(r.desc.prompt === undefined && r.desc.classCode === undefined && r.desc.made.by === "teacher", "prompt and class dropped");
  const all = JSON.stringify(await lib.list());
  assert(all.includes("swing") || all.includes("string"), "it's listed");
  assert(!all.includes("K7Q2MX") && !all.includes("reports"), "no publisher, no report count in what teachers see");
  const g = await lib.get(r.entry.id);
  assert(g.desc.title === d.title && !JSON.stringify(g).includes("K7Q2MX"));
});

test("library: the same experiment published twice is one entry; a failing one never goes in", async () => {
  const lib = openLibrary(memory(), clock);
  const a = await lib.publish(made("Does a longer string swing slower?", "mine-1"), "K7Q2MX");
  const b = await lib.publish(made("Does a longer string swing slower?", "theirs-9"), "ABC234");
  assert(b.ok && b.again && b.entry.id === a.entry.id, "same experiment, different teacher: one entry");
  assert((await lib.list()).total === 1);
  const unsafe = made("Swing a rock from the ceiling fan");
  assert(/checks/.test((await lib.publish(unsafe, "K7Q2MX")).error), "unsafe: not in the library");
  const bent = made("Does a longer string swing slower?"); bent.change.values = [0.3, 80];
  assert(/checks/.test((await lib.publish(bent, "K7Q2MX")).error), "out of range: not in the library");
  const rude = made("Does a longer string swing slower?"); rude.steps = rude.steps.concat(["Shut up and watch, stupid."]);
  assert(/checks/.test((await lib.publish(rude, "K7Q2MX")).error), "words not right for children: not in the library");
});

test("library: classes that use it and remixes made from it put the best first", async () => {
  const lib = openLibrary(memory(), clock);
  const swing = (await lib.publish(made("Does a longer string swing slower?"), "K7Q2MX")).desc;
  const drop = (await lib.publish(made("Does a heavier ball fall faster?"), "K7Q2MX")).desc;
  let top = (await lib.list()).entries[0];
  assert(top.id === drop.id, "with nothing used, the newest first");
  await lib.use(swing.id, "ABC234"); await lib.use(swing.id, "ABC234"); await lib.use(swing.id, "XYZ789");
  top = (await lib.list()).entries[0];
  assert(top.id === swing.id && top.uses === 2, "used by two classes (once each): first, " + top.uses);
  // A teacher in another class remixes it onto Mars and publishes that.
  const mars = remix(swing, { keep: { gravity: "mars" } }, { by: "teacher" });
  assert(libraryRoot(mars.id) === swing.id && !isLibraryId(mars.id), "a remix's id says where it came from");
  const r = await lib.publish(mars, "XYZ789");
  assert(r.ok && r.entry.parent === swing.id, "the remix credits the original");
  assert((await lib.get(swing.id)).entry.remixes === 1, "the original counts its remix");
  assert((await lib.list({ q: "mars" })).entries.map((e) => e.id).join() === r.entry.id, "search finds it by its words");
  assert((await lib.list({ part: "drop" })).entries.map((e) => e.id).join() === drop.id, "or by its part");
});

test("library: reported by enough classes, it's hidden until a moderator keeps it", async () => {
  const lib = openLibrary(memory(), clock);
  const id = (await lib.publish(made("Does a longer string swing slower?"), "K7Q2MX")).entry.id;
  for (let i = 0; i < REPORTS_TO_HIDE - 1; i++) await lib.report(id, "CLASS" + i, "a name in it");
  await lib.report(id, "CLASS0", "again");   // one class, one report
  assert((await lib.list()).total === 1, "still listed below the limit");
  const r = await lib.report(id, "LAST99", "x".repeat(500));
  assert(r.hidden && (await lib.list()).total === 0 && (await lib.get(id)).error, "hidden once " + REPORTS_TO_HIDE + " classes report it");
  const rev = await lib.reported();
  assert(rev.reported.length === 1 && rev.reported[0].reports.length === REPORTS_TO_HIDE && rev.reported[0].reports[2].why.length === LIB_LIMITS.why);
  assert(!JSON.stringify(rev).includes("LAST99"), "the moderator sees why, not which class");
  assert((await lib.moderate(id, "keep")).ok && (await lib.list()).total === 1, "a moderator can put it back");
});

test("library: a class limits how much it publishes; the class's key says who the teacher is", async () => {
  const lib = openLibrary(memory(), clock);
  const base = made("Does a longer string swing slower?");
  let last;
  for (let i = 0; i <= LIB_LIMITS.perClass; i++) {
    const d = JSON.parse(JSON.stringify(base)); d.title = base.title + " " + i;
    last = await lib.publish(d, "K7Q2MX");
  }
  assert(/can publish/.test(last.error), "the " + (LIB_LIMITS.perClass + 1) + "th is turned down");
  const room = openClassroom(memory(), clock), KEY = "0123456789abcdef0123456789abcdef";
  await room.create("K7Q2MX", KEY, "");
  assert((await room.teacher(KEY)).ok && (await room.teacher("nope")).error, "only the key holder is the teacher");
  assert(libraryCopy(base).id === libraryCopy(Object.assign({}, base, { id: "other", prompt: "different words" })).id, "the id is the experiment, not its words or maker");
});
