/* Pilot requests from schools: who wants to try the lab with a class, and what
 * they would pay for it. This is how "would schools pay?" gets an answer from
 * schools rather than a guess. Runs on the server (one Durable Object) and is
 * tested here. A request holds what the teacher typed into the form, nothing else.
 *
 * storage: {get, put}; key "list" [request…]. */
export const PILOT_LIMITS = Object.freeze({ list: 5000, text: 200, note: 1000 });
export const WOULD_PAY = ["yes", "maybe", "no"];
export const PRICE_BANDS = ["under $100", "$100–$500", "$500–$2,000", "over $2,000", "not sure"];

const str = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
const isEmail = (s) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(s);

/* A clean request, or {error}. */
export function cleanPilot(b) {
  if (!b || typeof b !== "object") return { error: "Empty request" };
  const p = {
    school: str(b.school, PILOT_LIMITS.text), role: str(b.role, PILOT_LIMITS.text), email: str(b.email, PILOT_LIMITS.text),
    country: str(b.country, PILOT_LIMITS.text), students: Math.max(0, Math.min(100000, Math.round(Number(b.students) || 0))),
    wouldPay: WOULD_PAY.includes(b.wouldPay) ? b.wouldPay : "", price: PRICE_BANDS.includes(b.price) ? b.price : "",
    note: str(b.note, PILOT_LIMITS.note)
  };
  if (!p.school) return { error: "Which school?" };
  if (!isEmail(p.email)) return { error: "An email address we can reply to, please." };
  if (!p.wouldPay) return { error: "Would your school pay for it: yes, maybe or no?" };
  return p;
}

export function openPilots(storage, now = () => Date.now()) {
  const list = async () => (await storage.get("list")) || [];
  return {
    async add(b) {
      const p = cleanPilot(b);
      if (p.error) return p;
      const all = await list();
      if (all.length >= PILOT_LIMITS.list) return { error: "We have a lot of requests right now: try again soon." };
      // The same email again replaces its earlier request.
      const rest = all.filter((x) => x.email.toLowerCase() !== p.email.toLowerCase());
      p.at = now();
      rest.push(p);
      await storage.put("list", rest);
      return { ok: true };
    },
    /* For the owner: every request, and the answer to "would they pay?" so far. */
    async summary() {
      const all = await list(), pay = { yes: 0, maybe: 0, no: 0 }, price = {};
      let students = 0;
      for (const p of all) { pay[p.wouldPay]++; if (p.price) price[p.price] = (price[p.price] || 0) + 1; students += p.students; }
      return { requests: all.length, wouldPay: pay, price, students, list: all };
    }
  };
}
export const PILOT_OPS = { add: 1, summary: 0 };
