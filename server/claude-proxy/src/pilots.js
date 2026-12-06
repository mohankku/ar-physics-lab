/* Pilot requests from the For schools page (core/pilots.js): one Durable Object.
 *
 *   POST /pilot          {school, role, email, country, students, wouldPay, price, note} → {ok} | {error}
 *   POST /pilot/summary  {admin}  → {requests, wouldPay, price, students, list}   (the LIBRARY_ADMIN key)
 */
import { openPilots, PILOT_OPS } from "../../../core/pilots.js";

export class Pilots {
  constructor(ctx) { this.p = openPilots({ get: (k) => ctx.storage.get(k), put: (k, v) => ctx.storage.put(k, v) }); }
  async fetch(request) {
    const { op, args } = await request.json();
    if (!Object.hasOwn(PILOT_OPS, op) || !Array.isArray(args)) return Response.json({ error: "Unknown request" }, { status: 400 });
    const r = await this.p[op](...args.slice(0, PILOT_OPS[op]));
    return Response.json(r, { status: r.error ? 400 : 200 });
  }
}
const ask = (env, op, args) => env.PILOTS.get(env.PILOTS.idFromName("pilots"))
  .fetch("https://pilots/" + op, { method: "POST", body: JSON.stringify({ op, args }) });
const sameKey = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const no = (error, status) => Response.json({ error }, { status });

export async function pilotRoute(request, env, url) {
  const m = url.pathname.replace(/\/+$/, "").match(/\/pilot(\/summary)?$/);
  if (!m) return null;
  if (!env.PILOTS) return no("This server takes no pilot requests.", 501);
  if (request.method !== "POST") return no("POST only", 405);
  const text = await request.text();
  if (text.length > 5000) return no("Too much at once.", 413);
  let body;
  try { body = JSON.parse(text || "{}"); } catch { return no("Bad JSON", 400); }
  if (m[1]) return env.LIBRARY_ADMIN && sameKey(body && body.admin, env.LIBRARY_ADMIN) ? ask(env, "summary", []) : no("Owner only.", 403);
  return ask(env, "add", [body]);
}
