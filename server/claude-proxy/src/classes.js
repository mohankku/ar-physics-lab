/* Classes on the school's server: one Durable Object per class code, holding
 * its shared experiments and pooled trials (core/classroom.js does the work,
 * the same code the app runs for a test class).
 *
 *   POST /class                         {name?}            → {code, key, name}
 *   GET  /class/<code>                                     → {code, name, experiments, runs}
 *   POST /class/<code>/share            {key, desc}        → {ok, desc} | {error}
 *   POST /class/<code>/unshare          {key, id}          → {ok}
 *   POST /class/<code>/trials           {id, trials: […]}  → {added, odd, again, rejected}
 *   GET  /class/<code>/trials?id=&since=                   → {trials, now}
 *
 * No accounts and no names: the code lets a device in, the teacher's key lets
 * the teacher share. A class nobody uses for EXPIRE_DAYS is deleted. */
import { openClassroom, newCode, newKey, normCode, EXPIRE_DAYS, OPS } from "../../../core/classroom.js";

const DAY = 24 * 3600 * 1000;
const MAX_BODY = 200000;

export class ClassRoom {
  constructor(ctx) {
    this.ctx = ctx;
    this.room = openClassroom({ get: (k) => ctx.storage.get(k), put: (k, v) => ctx.storage.put(k, v) });
  }
  async fetch(request) {
    const { op, args } = await request.json();
    if (!Object.hasOwn(OPS, op) || !Array.isArray(args)) return Response.json({ error: "Unknown request" }, { status: 400 });
    const result = await this.room[op](...args.slice(0, OPS[op]));
    // Every use pushes the deletion back.
    if (!result.error) await this.ctx.storage.setAlarm(Date.now() + EXPIRE_DAYS * DAY);
    return Response.json(result, { status: result.error ? (/^No class/.test(result.error) ? 404 : 400) : 200 });
  }
  async alarm() { await this.ctx.storage.deleteAll(); }
}

const ask = (env, code, op, args) => env.CLASSES.get(env.CLASSES.idFromName(code))
  .fetch("https://class/" + op, { method: "POST", body: JSON.stringify({ op, args }) });

/* The route for /class…, or null when the path isn't one. */
export async function classRoute(request, env, url) {
  const m = url.pathname.replace(/\/+$/, "").match(/\/class(?:\/([^/]+)(?:\/(share|unshare|trials))?)?$/);
  if (!m) return null;
  if (!env.CLASSES) return Response.json({ error: "This server has no classes set up." }, { status: 501 });
  const [, rawCode, action] = m;
  let body = {};
  if (request.method === "POST") {
    const text = await request.text();
    if (text.length > MAX_BODY) return Response.json({ error: "Too much at once." }, { status: 413 });
    try { body = text ? JSON.parse(text) : {}; } catch { return Response.json({ error: "Bad JSON" }, { status: 400 }); }
    if (!body || typeof body !== "object") return Response.json({ error: "Bad request" }, { status: 400 });
  }
  if (!rawCode) {
    if (request.method !== "POST") return Response.json({ error: "POST to make a class" }, { status: 405 });
    const key = newKey();
    for (let i = 0; i < 6; i++) {
      const code = newCode(), r = await ask(env, code, "create", [code, key, body.name]);
      const j = await r.json();
      if (j.error === "taken") continue;
      return Response.json(j.error ? j : Object.assign(j, { key }), { status: j.error ? 400 : 200 });
    }
    return Response.json({ error: "Couldn't find a free code: try again." }, { status: 503 });
  }
  const code = normCode(rawCode);
  if (!code) return Response.json({ error: "A class code has 6 letters and numbers." }, { status: 400 });
  if (request.method === "GET" && !action) return ask(env, code, "info", []);
  if (request.method === "GET" && action === "trials")
    return ask(env, code, "trials", [url.searchParams.get("id") || "", Number(url.searchParams.get("since") || -1)]);
  if (request.method !== "POST") return Response.json({ error: "Not here" }, { status: 405 });
  if (action === "share") return ask(env, code, "share", [body.key, body.desc]);
  if (action === "unshare") return ask(env, code, "unshare", [body.key, body.id]);
  if (action === "trials") return ask(env, code, "addTrials", [body.id, body.trials]);
  return Response.json({ error: "Not here" }, { status: 404 });
}
