/* The teachers' library on the school's server: one Durable Object for the
 * whole library (core/library.js does the work, the same code the app runs
 * for a test library). A teacher proves they are one with their class's code
 * and key, checked by that class's own Durable Object.
 *
 *   GET  /library?q=&part=                            → {entries, total}
 *   GET  /library/<id>                                → {entry, desc}
 *   POST /library                {code, key, desc}    → {ok, entry, desc, again?} | {error}
 *   POST /library/<id>/use       {code, key}          → {ok, uses}
 *   POST /library/<id>/report    {code, key, why?}    → {ok, hidden}
 *   POST /library/review         {admin}              → {reported}        (moderator)
 *   POST /library/<id>/moderate  {admin, action}      → {ok}  keep | hide (moderator)
 *
 * The moderator's key is the LIBRARY_ADMIN secret; without it there is no moderating. */
import { openLibrary, LIB_OPS } from "../../../core/library.js";
import { normCode } from "../../../core/classroom.js";

const MAX_BODY = 60000;

export class Library {
  constructor(ctx) {
    this.lib = openLibrary({ get: (k) => ctx.storage.get(k), put: (k, v) => ctx.storage.put(k, v) });
  }
  async fetch(request) {
    const { op, args } = await request.json();
    if (!Object.hasOwn(LIB_OPS, op) || !Array.isArray(args)) return Response.json({ error: "Unknown request" }, { status: 400 });
    const result = await this.lib[op](...args.slice(0, LIB_OPS[op]));
    return Response.json(result, { status: result.error ? (/isn't in the library|No such/.test(result.error) ? 404 : 400) : 200 });
  }
}

const ask = (env, op, args) => env.LIBRARY.get(env.LIBRARY.idFromName("library"))
  .fetch("https://library/" + op, { method: "POST", body: JSON.stringify({ op, args }) });

/* The class's own Durable Object says whether this is its teacher. */
async function teacherOf(env, body) {
  const code = normCode(body.code);
  if (!code || typeof body.key !== "string" || !env.CLASSES) return null;
  const r = await env.CLASSES.get(env.CLASSES.idFromName(code))
    .fetch("https://class/teacher", { method: "POST", body: JSON.stringify({ op: "teacher", args: [body.key] }) });
  const j = await r.json();
  return j.ok ? code : null;
}
const sameKey = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const no = (error, status) => Response.json({ error }, { status });

/* The route for /library…, or null when the path isn't one. */
export async function libraryRoute(request, env, url) {
  const m = url.pathname.replace(/\/+$/, "").match(/\/library(?:\/([\w-]+)(?:\/(use|report|moderate))?)?$/);
  if (!m) return null;
  if (!env.LIBRARY) return no("This server has no library set up.", 501);
  const [, id, action] = m;
  if (request.method === "GET") {
    if (action) return no("Not here", 405);
    if (!id) return ask(env, "list", [{ q: (url.searchParams.get("q") || "").slice(0, 100), part: url.searchParams.get("part") || "" }]);
    return ask(env, "get", [id]);
  }
  if (request.method !== "POST") return no("Not here", 405);
  const text = await request.text();
  if (text.length > MAX_BODY) return no("Too much at once.", 413);
  let body;
  try { body = text ? JSON.parse(text) : {}; } catch { return no("Bad JSON", 400); }
  if (!body || typeof body !== "object") return no("Bad request", 400);

  const admin = () => !!env.LIBRARY_ADMIN && sameKey(body.admin, env.LIBRARY_ADMIN);
  if (id === "review" && !action) return admin() ? ask(env, "reported", []) : no("Moderators only.", 403);
  if (action === "moderate") return admin() ? ask(env, "moderate", [id, body.action]) : no("Moderators only.", 403);

  const by = await teacherOf(env, body);
  if (!by) return no("Only a class's teacher can do that: start a class first.", 403);
  if (!id) return ask(env, "publish", [body.desc, by]);
  if (action === "use") return ask(env, "use", [id, by]);
  if (action === "report") return ask(env, "report", [id, by, body.why]);
  return no("Not here", 404);
}
