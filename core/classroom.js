/* A class: one teacher, a code to join, the experiments the teacher shares,
 * and every group's trials pooled across all the class's devices.
 *
 * The same code runs on the school's server (a Cloudflare Durable Object per
 * class, server/claude-proxy) and, with no server set, in the browser over
 * localStorage (a test class: tabs stand in for tablets). Either way it trusts
 * no device: an experiment is checked again before the class sees it, and
 * every trial is checked against its experiment before it's pooled.
 *
 * No names, ever: a trial carries a group letter and a random device id.
 *
 * storage: {get(key): Promise<any>, put(key, value): Promise}. Keys:
 *   "meta" {code, key, name, created, active}, "exp" [desc…], "t:<id>" [trial…]
 * A trial: {tid, group, value, measured, at, device} (+ got: when the class had it, odd: set aside). */
import { PARTS, checkExperiment, expected, trialValues } from "./experiment.js";

export const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // no 0/O, 1/I
export const GROUPS = ["A", "B", "C", "D", "E", "F"];
export const LIMITS = Object.freeze({ experiments: 30, trials: 1500, perDevice: 300, batch: 50, name: 40 });
export const EXPIRE_DAYS = 120;   // a class nobody has used for this long is deleted

const rnd = (n, rand) => Math.floor(rand() * n);
export function newCode(rand = Math.random) {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_CHARS[rnd(CODE_CHARS.length, rand)];
  return s;
}
/* "k7q-2mx", "K7Q 2MX" → "K7Q2MX"; anything else → null. */
export function normCode(s) {
  const c = String(s || "").toUpperCase().replace(/[\s-]/g, "");
  return c.length === 6 && [...c].every((ch) => CODE_CHARS.includes(ch)) ? c : null;
}
export const showCode = (c) => c.slice(0, 3) + "-" + c.slice(3);
/* A teacher's key: whoever holds it can share to the class. */
export function newKey() {
  const b = new Uint8Array(16);
  if (globalThis.crypto && crypto.getRandomValues) crypto.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = rnd(256, Math.random);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const sameKey = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

/* Far from what the lab can give: a slip, a glitch, or a guess. Kept, but set
 * aside from the pooled answer (and the class is told how many). */
const ODD_ABS = { "°": 3, "%": 5 };
export function judgeTrial(desc, t) {
  if (!t || typeof t !== "object") return { ok: false, why: "not a trial" };
  if (!GROUPS.includes(t.group)) return { ok: false, why: "group must be one of " + GROUPS.join(", ") };
  if (!desc.change.values.some((v) => String(v) === String(t.value))) return { ok: false, why: "not one of the experiment's values" };
  if (typeof t.measured !== "number" || !isFinite(t.measured)) return { ok: false, why: "the measurement must be a number" };
  const part = PARTS[desc.part], o = part && part.outputs[desc.measure];
  if (!o) return { ok: false, why: "unknown measurement" };
  let odd = false;
  if (o.range) odd = t.measured < o.range[0] || t.measured > o.range[1];
  else {
    const law = expected(desc, trialValues(desc, t.value));
    if (isFinite(law)) { const d = Math.abs(t.measured - law); odd = d > 0.5 * Math.abs(law) && d > (ODD_ABS[o.unit] || 0); }
  }
  return { ok: true, odd };
}

const str = (v, max) => typeof v === "string" ? v.slice(0, max) : "";

export function openClassroom(storage, now = () => Date.now()) {
  const meta = () => storage.get("meta");
  const exps = async () => (await storage.get("exp")) || [];
  const touch = async (m) => { m.active = now(); await storage.put("meta", m); };

  return {
    /* Start the class under a code the caller picked; "taken" if it's in use. */
    async create(code, key, name) {
      if (!normCode(code) || typeof key !== "string" || key.length < 16) return { error: "bad class" };
      if (await meta()) return { error: "taken" };
      const m = { code, key, name: str(name, LIMITS.name), created: now(), active: now() };
      await storage.put("meta", m);
      await storage.put("exp", []);
      return { code, name: m.name };
    },

    /* What a student sees: the class and its experiments, with how many have run each. Never the key. */
    async info() {
      const m = await meta();
      if (!m) return { error: "No class has that code. Check it with your teacher." };
      const list = await exps(), runs = {};
      for (const d of list) {
        const ts = (await storage.get("t:" + d.id)) || [];
        runs[d.id] = { runs: ts.length, groups: new Set(ts.map((t) => t.group)).size };
      }
      return { code: m.code, name: m.name, experiments: list, runs };
    },

    /* The teacher shares a made experiment. It's checked again here: a device can't skip the checks. */
    async share(key, desc) {
      const m = await meta();
      if (!m) return { error: "No class has that code." };
      if (!sameKey(key, m.key)) return { error: "Only the class's teacher can share experiments with it." };
      let result;
      try { result = checkExperiment(desc); } catch (e) { result = { ok: false }; }
      if (!result.ok) return { error: "It didn't pass the lab's checks, so it can't go to the class." };
      if (typeof desc.id !== "string" || !/^[\w-]{1,60}$/.test(desc.id)) return { error: "It needs an id." };
      const list = (await exps()).filter((d) => d.id !== desc.id);
      if (list.length >= LIMITS.experiments) return { error: "The class has " + LIMITS.experiments + " experiments: remove one first." };
      const shared = Object.assign({}, desc, { classCode: m.code });
      list.unshift(shared);
      await storage.put("exp", list);
      await touch(m);
      return { ok: true, desc: shared };
    },

    async unshare(key, id) {
      const m = await meta();
      if (!m) return { error: "No class has that code." };
      if (!sameKey(key, m.key)) return { error: "Only the class's teacher can remove experiments." };
      await storage.put("exp", (await exps()).filter((d) => d.id !== id));
      await touch(m);
      return { ok: true };
    },

    /* A group's trials (a batch: a tablet that was offline sends what it saved). Sent twice? Kept once. */
    async addTrials(id, trials) {
      const m = await meta();
      if (!m) return { error: "No class has that code." };
      const desc = (await exps()).find((d) => d.id === id);
      if (!desc) return { error: "That experiment isn't shared with this class." };
      if (!Array.isArray(trials) || !trials.length || trials.length > LIMITS.batch) return { error: "Send 1 to " + LIMITS.batch + " trials at a time." };
      const list = (await storage.get("t:" + id)) || [];
      const seen = new Set(list.map((t) => t.tid));
      const perDevice = {};
      for (const t of list) perDevice[t.device] = (perDevice[t.device] || 0) + 1;
      let added = 0, odd = 0, again = 0;
      const rejected = [];
      for (const raw of trials) {
        const t = raw && {
          tid: str(raw.tid, 24), group: raw.group, value: raw.value, measured: raw.measured,
          at: typeof raw.at === "number" && isFinite(raw.at) ? raw.at : now(), device: str(raw.device, 24)
        };
        if (!t || !t.tid || !t.device) { rejected.push("a trial needs an id and a device"); continue; }
        if (seen.has(t.tid)) { again++; continue; }
        const j = judgeTrial(desc, t);
        if (!j.ok) { rejected.push(j.why); continue; }
        if ((perDevice[t.device] || 0) >= LIMITS.perDevice) { rejected.push("this tablet has sent its " + LIMITS.perDevice + " trials"); continue; }
        if (list.length >= LIMITS.trials) { rejected.push("the class has " + LIMITS.trials + " trials of this one: that's plenty"); break; }
        t.got = now();
        if (j.odd) { t.odd = true; odd++; }
        list.push(t); seen.add(t.tid); perDevice[t.device] = (perDevice[t.device] || 0) + 1; added++;
      }
      if (added) { await storage.put("t:" + id, list); await touch(m); }
      return { added, odd, again, rejected };
    },

    /* Is this the class's teacher? (The library asks, before a teacher publishes or reports.) */
    async teacher(key) {
      const m = await meta();
      if (!m) return { error: "No class has that code." };
      return sameKey(key, m.key) ? { ok: true } : { error: "Only the class's teacher can do that." };
    },

    /* Everything the class has had since `since` (ms, the class's own clock), and that clock now. */
    async trials(id, since) {
      const m = await meta();
      if (!m) return { error: "No class has that code." };
      const list = (await storage.get("t:" + id)) || [];
      const s = typeof since === "number" && isFinite(since) ? since : -1;
      return { trials: list.filter((t) => t.got > s), now: now() };
    }
  };
}

/* The operations a device may ask for, and how many arguments each takes. */
export const OPS = { create: 3, info: 0, share: 2, unshare: 2, addTrials: 2, trials: 2, teacher: 1 };
