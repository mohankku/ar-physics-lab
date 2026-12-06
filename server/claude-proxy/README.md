# Physics Lab chat proxy

The app's experiment chat answers commands ("put it on the Moon", "string 50 cm")
and common questions on the device. To let it answer **any** question, it can ask
Claude through this small Cloudflare Worker, which keeps your Anthropic API key on
the server, never in the app.

What it sends to Claude: the typed chat messages, plus the experiment's name,
settings and results (text). Never video or images. Claude can change only the
settings the experiment declares, and the Worker checks them before the app gets them.

## Deploy (about 5 minutes)

1. Create a Cloudflare account (the free plan is enough) and install Node.js.
2. In this folder:
   ```
   npm install
   npx wrangler login
   npx wrangler secret put ANTHROPIC_API_KEY     # paste your key from console.anthropic.com
   npx wrangler deploy
   ```
   It prints an address like `https://physics-lab-chat.<you>.workers.dev`.
3. In `wrangler.toml`, set `ALLOWED_ORIGINS` to where your app is served
   (e.g. `https://mohankku.github.io`), then `npx wrangler deploy` again. Requests
   from any other site are refused.
4. In the app, open any experiment's 💬 chat, press **Set up** at the bottom, and
   paste the Worker's address. It's saved on that device.

## Making experiments

`POST <worker>/experiment` with `{prompt, grade?: [lo, hi]}` turns a teacher's words into an
experiment description (the app's *Make an experiment* uses it when the chat's server address
is set). Claude fills in the description through a strict tool, or turns the idea down; it
never writes code, only chooses values for the lab's checked parts. The Worker then runs
the same checks as the app (`core/experiment.js`: physics, fair test, safety, age) and
returns `{desc, ok, checks}` or `{notYet}`. The app checks the description again itself.

## Classes

`/class` keeps each class's shared experiments and every group's runs, so all the class's
tablets pool into one table. One Durable Object per class code (`src/classes.js`, binding
`CLASSES` in `wrangler.toml`); the work is `core/classroom.js`, the same code the app runs
for a test class. It needs no API key and never calls Claude.

| Request | Body | Answer |
|---|---|---|
| `POST /class` | `{name?}` | `{code, key, name}`: the key is the teacher's, kept on their device |
| `GET /class/<code>` | | `{code, name, experiments, runs}` (never the key) |
| `POST /class/<code>/share` | `{key, desc}` | `{ok, desc}`: checked again here first |
| `POST /class/<code>/unshare` | `{key, id}` | `{ok}` |
| `POST /class/<code>/trials` | `{id, trials}` | `{added, odd, again, rejected}`: up to 50 at a time |
| `GET /class/<code>/trials?id=&since=` | | `{trials, now}` |

No names or accounts: runs carry a group letter and a random tablet id. A class nobody
uses for 120 days is deleted (a Durable Object alarm). Limits: 30 experiments a class,
1,500 runs an experiment, 300 from one tablet. Anyone allowed by `ALLOWED_ORIGINS` can
start a class, so add a Cloudflare rate-limiting rule on `POST /class` too.

## The teachers' library

`/library` holds experiments teachers publish for each other: one Durable Object for the
whole library (`src/library.js`, binding `LIBRARY`); the work is `core/library.js`, the
same code the app runs for a test library. A teacher proves they are one with their
class's code and key (the server asks that class's own Durable Object).

| Request | Body | Answer |
|---|---|---|
| `GET /library?q=&part=` | | `{entries, total}`: the most used first, 60 at most |
| `GET /library/<id>` | | `{entry, desc}` |
| `POST /library` | `{code, key, desc}` | `{ok, entry, desc, again?}`: checked again here first |
| `POST /library/<id>/use` | `{code, key}` | `{ok, uses}`: once per class |
| `POST /library/<id>/report` | `{code, key, why?}` | `{ok, hidden}`: hidden at 3 classes |
| `POST /library/review` | `{admin}` | `{reported}`: for the moderator |
| `POST /library/<id>/moderate` | `{admin, action}` | `{ok}`: `keep` or `hide` |

The published copy drops the teacher's prompt and class code; the publishing class is kept
(for its limit of 25) but never sent to anyone. Set the moderator's key with
`npx wrangler secret put LIBRARY_ADMIN`; without it nothing can be moderated, and reported
entries simply stay hidden.

## Pilot requests

The For schools page (`app/schools.html`) has a form for schools asking to pilot the lab,
including whether they would pay and what would be fair. Requests go to `POST /pilot`
(one Durable Object, `src/pilots.js`, binding `PILOTS`; the work is `core/pilots.js`).
Read them, with a count of yes / maybe / no and the price bands, with
`POST /pilot/summary {"admin": "<LIBRARY_ADMIN>"}`. After deploying, put the Worker's
address in `app/site.js` so the public page knows where to send them.

## Settings

- Model: `claude-opus-5-5`, effort `low` (short chat answers), up to 4,000 tokens per reply.
  Refusal fallbacks are on (`fallbacks: "default"`): a declined request is retried
  on a fallback model.
- Limits: 12 messages of history, 1,200 characters per message, 20 settings.
- Costs are per use. For a class, add a Cloudflare rate-limiting rule on the
  Worker's route, and set a spend limit in the Anthropic Console.
