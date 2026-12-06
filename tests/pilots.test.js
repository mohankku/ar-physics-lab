import { test, assert } from "./harness.js";
import { openPilots, cleanPilot, PRICE_BANDS } from "../core/pilots.js";

const memory = () => { const m = new Map(); return { get: async (k) => m.get(k), put: async (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); } }; };
const req = (o) => Object.assign({ school: "Hill School", role: "Science teacher", email: "t@hill.example", students: "120", wouldPay: "yes", price: PRICE_BANDS[1] }, o);

test("pilots: a request needs a school, an email to reply to, and an answer to 'would you pay?'", () => {
  assert(/school/i.test(cleanPilot(req({ school: " " })).error));
  assert(/email/i.test(cleanPilot(req({ email: "not an email" })).error));
  assert(/pay/i.test(cleanPilot(req({ wouldPay: "perhaps" })).error));
  const p = cleanPilot(req({ price: "a million", students: "-4", extra: "dropped", note: "x".repeat(5000) }));
  assert(p.price === "" && p.students === 0 && p.extra === undefined && p.note.length === 1000, "unknown answers are dropped, sizes capped");
});

test("pilots: the summary answers 'would schools pay?'; the same email again replaces its request", async () => {
  const pilots = openPilots(memory(), () => 5);
  assert((await pilots.add(req())).ok);
  assert((await pilots.add(req({ email: "a@b.example", wouldPay: "maybe", price: "", students: 30 }))).ok);
  assert((await pilots.add(req({ email: "T@hill.example", wouldPay: "no" }))).ok);
  const s = await pilots.summary();
  assert(s.requests === 2 && s.wouldPay.yes === 0 && s.wouldPay.no === 1 && s.wouldPay.maybe === 1 && s.students === 150, JSON.stringify(s.wouldPay));
  assert(s.price[PRICE_BANDS[1]] === 1 && s.list.every((p) => p.at === 5));
});
