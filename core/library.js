/* The teachers' library: checked experiments one teacher publishes and any
 * other teacher can find, run, share with their own class and remix.
 *
 * The same code runs on the school's server (one Durable Object for the whole
 * library, server/claude-proxy) and, with no server set, in the browser over
 * localStorage (a test library). Like a class, it trusts no device:
 *  - An experiment is checked again before it goes in (physics, fair test,
 *    safety, age, and words that aren't right for children).
 *  - Only a class's teacher can publish, take one into a class, or report one
 *    (the server checks the class's key). Students never browse it: they see
 *    what their own teacher shares, so a teacher always reads it first.
 *  - The teacher's own prompt and class code are dropped: other teachers see
 *    only the experiment. Who published it is kept, never shown.
 *  - Reported by REPORTS_TO_HIDE classes, it's hidden until a moderator looks.
 *
 * What makes it worth more as it grows: each entry counts the classes that
 * used it and the remixes made from it, so the best ones rise to the top.
 *
 * storage: {get(key): Promise<any>, put(key, value): Promise}. Keys:
 *   "index" [summary…], "e:<id>" the full entry.
 * An entry's id is "lib-<fingerprint>", and so is its experiment's: the same
 * experiment published twice is one entry. A remix of it has an id that starts
 * "lib-<fingerprint>-r…", so the library knows whose remix it is. */
import { checkExperiment, FORMAT, PARTS } from "./experiment.js";

export const LIB_LIMITS = Object.freeze({ entries: 2000, perClass: 25, list: 60, why: 200 });
export const REPORTS_TO_HIDE = 3;

/* Two FNV-1a hashes: enough that two different experiments don't share an id. */
function fnv(s, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36).padStart(7, "0");
}
/* What the experiment is (not who made it, where, or when). */
export function fingerprint(desc) {
  const s = JSON.stringify([desc.part, desc.measure, desc.change, sortKeys(desc.keep), desc.title, desc.question, desc.steps, desc.predict || null, desc.grade, desc.materials || []]);
  return fnv(s, 2166136261) + fnv(s, 33554467);
}
function sortKeys(o) { const out = {}; Object.keys(o || {}).sort().forEach((k) => { out[k] = o[k]; }); return out; }

export const isLibraryId = (id) => typeof id === "string" && /^lib-[a-z0-9]{14}$/.test(id);
/* The library entry a remix came from (its id starts with that entry's). */
export function libraryRoot(id) { const m = typeof id === "string" && id.match(/^(lib-[a-z0-9]{14})(?:-|$)/); return m ? m[1] : null; }

/* The copy other teachers get: the experiment, without the teacher's words or class. */
export function libraryCopy(desc) {
  const d = JSON.parse(JSON.stringify(desc));
  delete d.prompt; delete d.classCode;
  d.made = { by: "teacher" };
  d.id = "lib-" + fingerprint(d);
  return d;
}

const summary = (e) => ({
  id: e.id, title: e.desc.title, question: e.desc.question, part: e.desc.part, measure: e.desc.measure,
  grade: e.desc.grade, at: e.at, uses: e.uses.length, remixes: e.remixes, parent: e.parent || null,
  reports: e.reports.length, hidden: !!e.hidden, by: e.by
});
/* The best first: used by the most classes, then remixed the most, then newest. */
const score = (s) => s.uses * 3 + s.remixes * 2;
const words = (s) => String(s || "").toLowerCase().match(/[a-z0-9]+/g) || [];

export function openLibrary(storage, now = () => Date.now()) {
  const index = async () => (await storage.get("index")) || [];
  const entry = (id) => storage.get("e:" + id);
  const save = async (e) => {
    await storage.put("e:" + e.id, e);
    const list = (await index()).filter((s) => s.id !== e.id);
    list.push(summary(e));
    await storage.put("index", list);
  };

  return {
    /* A class's teacher publishes. `by` is the class code (the caller checked the teacher's key). */
    async publish(desc, by) {
      if (typeof by !== "string" || !by) return { error: "Start a class first: the library is for teachers." };
      let result;
      try { result = checkExperiment(desc); } catch (e) { result = { ok: false }; }
      if (!result.ok || desc.format !== FORMAT) return { error: "It didn't pass the lab's checks, so it can't go in the library." };
      const copy = libraryCopy(desc), list = await index();
      const have = list.find((s) => s.id === copy.id);
      if (have) return have.hidden ? { error: "That one is waiting for a moderator." } : { ok: true, again: true, entry: publicSummary(have), desc: (await entry(copy.id)).desc };
      if (list.length >= LIB_LIMITS.entries) return { error: "The library is full for now." };
      if (list.filter((s) => s.by === by).length >= LIB_LIMITS.perClass) return { error: "A class can publish " + LIB_LIMITS.perClass + " experiments." };
      // A remix of a library experiment: credit the one it came from.
      const from = desc.remixOf && (isLibraryId(desc.remixOf.id) ? desc.remixOf.id : libraryRoot(desc.remixOf.id) || libraryRoot(desc.id));
      const parent = from && from !== copy.id && list.some((s) => s.id === from) ? from : null;
      const e = { id: copy.id, desc: copy, by, at: now(), uses: [], remixes: 0, parent, reports: [], hidden: false };
      await save(e);
      if (parent) { const p = await entry(parent); if (p) { p.remixes++; await save(p); } }
      return { ok: true, entry: publicSummary(summary(e)), desc: copy };
    },

    /* The library, best first; `q` matches words in the title or question, `part` one part. */
    async list(opts = {}) {
      const want = words(opts.q), part = PARTS[opts.part] ? opts.part : null;
      const out = (await index()).filter((s) => {
        if (s.hidden) return false;
        if (part && s.part !== part) return false;
        if (!want.length) return true;
        const have = words(s.title + " " + s.question + " " + (PARTS[s.part] ? PARTS[s.part].name : ""));
        return want.every((w) => have.some((h) => h.startsWith(w)));
      });
      out.sort((a, b) => score(b) - score(a) || b.at - a.at);
      return { entries: out.slice(0, LIB_LIMITS.list).map(publicSummary), total: out.length };
    },

    async get(id) {
      const e = isLibraryId(id) && await entry(id);
      if (!e || e.hidden) return { error: "That experiment isn't in the library." };
      return { entry: publicSummary(summary(e)), desc: e.desc };
    },

    /* A class takes it (shares it with its students): counted once per class. */
    async use(id, by) {
      const e = isLibraryId(id) && await entry(id);
      if (!e || e.hidden) return { error: "That experiment isn't in the library." };
      if (typeof by !== "string" || !by) return { error: "Start a class first." };
      if (!e.uses.includes(by)) { e.uses.push(by); await save(e); }
      return { ok: true, uses: e.uses.length };
    },

    /* A teacher reports it (unkind words, a name, wrong). Hidden once REPORTS_TO_HIDE classes have. */
    async report(id, by, why) {
      const e = isLibraryId(id) && await entry(id);
      if (!e) return { error: "That experiment isn't in the library." };
      if (typeof by !== "string" || !by) return { error: "Start a class first." };
      if (!e.reports.some((r) => r.by === by)) {
        e.reports.push({ by, why: typeof why === "string" ? why.slice(0, LIB_LIMITS.why) : "", at: now() });
        if (e.reports.length >= REPORTS_TO_HIDE) e.hidden = true;
        await save(e);
      }
      return { ok: true, hidden: e.hidden };
    },

    /* For the moderator (the caller checked their key): what's been reported, and a decision. */
    async reported() {
      const out = [];
      for (const s of await index()) if (s.reports) { const e = await entry(s.id); out.push({ entry: publicSummary(summary(e)), hidden: e.hidden, desc: e.desc, reports: e.reports.map((r) => ({ why: r.why, at: r.at })) }); }
      return { reported: out };
    },
    async moderate(id, action) {
      const e = isLibraryId(id) && await entry(id);
      if (!e) return { error: "No such entry." };
      if (action === "keep") { e.hidden = false; e.reports = []; await save(e); }
      else if (action === "hide") { e.hidden = true; await save(e); }
      else return { error: "keep or hide" };
      return { ok: true };
    }
  };
}
/* What a teacher sees: no report count, no publisher. */
const publicSummary = (s) => ({ id: s.id, title: s.title, question: s.question, part: s.part, measure: s.measure, grade: s.grade, at: s.at, uses: s.uses, remixes: s.remixes, parent: s.parent });

/* What a device may ask the library for, and how many arguments each takes. */
export const LIB_OPS = { publish: 2, list: 1, get: 1, use: 2, report: 3, reported: 0, moderate: 2 };
