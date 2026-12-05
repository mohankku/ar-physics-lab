/* A teacher's words → an experiment description, on the device.
 *
 * This reads the common ways of asking for a pendulum experiment ("does a
 * longer string swing slower?", "a pendulum on Mars with a heavier bob"). It
 * never decides what's safe or right: it only fills in a description, and
 * checkExperiment (experiment.js) decides. So an unsafe idea still becomes a
 * description, keeping the teacher's own words in `prompt`, and the checks
 * turn it down with the reason. Claude (through the school's server) handles
 * what this can't read, into the same format, through the same checks.
 *
 * fromPrompt(text, {grade}) → {desc} | {notYet: "why"}
 */
import { FORMAT, PARTS, WORLDS, BALLS, defaultValues } from "./experiment.js";

const PENDULUM = /\b(pendulum\w*|swing\w*|bobs?|strings?)\b/i;
const OTHER_MECHANICS = [
  { re: /\b(ramp|slope|incline|roll\w*)\b/i, name: "a ramp" },
  { re: /\b(throw\w*|projectile|launch\w*|catapult)\b/i, name: "throwing" },
  { re: /\b(drop\w*|fall\w*|free ?fall)\b/i, name: "dropping" },
  { re: /\b(spring|bounce\w*|elastic)\b/i, name: "springs" }
];
const CUES = {
  gravity: /\b(planets?|gravity|worlds?)\b/i,
  mass: /\b(heav\w*|light(er|est)?|mass\w*|weigh\w*|bob)\b/i,
  length: /\b(long\w*|short\w*|length\w*)\b/i,
  pull: /\b(pull\w*|further|farther|wider|amplitude|angle|how far|bigger swing|higher)\b/i,
  air: /\b(air|vacuum)\b/i
};
const WORLD_RE = { earth: /\bearth\b/i, moon: /\bmoon\b/i, mars: /\bmars\b/i, jupiter: /\bjupiter\b/i };
/* Words that mark the thing being compared. */
const COMPARE = {
  mass: /\b(heavier|lighter|heaviest|lightest|mass|weight)\b/i,
  length: /\b(longer|shorter|longest|shortest|length)\b/i,
  pull: /\b(further|farther|wider|bigger|higher|amplitude|angle)\b/i,
  gravity: /\b(planets|gravity|worlds)\b/i,
  air: /\b(air resistance|without air|no air|vacuum|does (the )?air)\b/i
};

function gradeFrom(text, opt) {
  if (Array.isArray(opt)) return opt;
  let m = text.match(/\b(?:grade|year|class)\s*(\d{1,2})(?:\s*(?:-|–|to)\s*(\d{1,2}))?/i);
  if (m) { const a = +m[1], b = m[2] ? +m[2] : Math.min(12, a + 1); if (a >= 1 && b <= 12) return [a, Math.max(a, b)]; }
  m = text.match(/\b(\d{1,2})\s*(?:-|–|to)?\s*(\d{1,2})?\s*(?:year|yr)s?[ -]?olds?\b/i);
  if (m) { const a = +m[1] - 5, b = (m[2] ? +m[2] : +m[1] + 1) - 5; if (a >= 1 && b <= 12) return [a, Math.max(a, b)]; }
  return [6, 9];
}

/* Lengths written in the words: "20, 40 and 80 cm", "a 1 m string". */
function lengthsIn(text) {
  const out = [];
  const re = /(\d+(?:\.\d+)?)((?:\s*(?:,|and|or)\s*\d+(?:\.\d+)?)*)\s*(cm|centimet\w*|m|met(?:er|re)s?)\b/gi;
  let m;
  while ((m = re.exec(text))) {
    const unit = /^c/i.test(m[3]) ? 0.01 : 1;
    const nums = (m[1] + m[2]).match(/\d+(?:\.\d+)?/g).map(Number);
    nums.forEach((n) => out.push(+(n * unit).toFixed(3)));
  }
  return out;
}
function anglesIn(text) {
  const out = [], re = /(\d+(?:\.\d+)?)((?:\s*(?:,|and|or)\s*\d+(?:\.\d+)?)*)\s*(°|deg\w*)/gi;
  let m;
  while ((m = re.exec(text))) (m[1] + m[2]).match(/\d+(?:\.\d+)?/g).forEach((n) => out.push(+n));
  return out;
}

const WORDING = {
  length: { q: "Does a longer string swing slower", t: "Long string, short string", ask: "With a longer string, one swing takes…", choices: ["more time", "the same time", "less time"] },
  mass: { q: "Does a heavier ball swing slower", t: "Heavy ball, light ball", ask: "With a heavier ball, one swing takes…", choices: ["more time", "the same time", "less time"] },
  pull: { q: "Does pulling the ball further change how long a swing takes", t: "Big swing, small swing", ask: "If you pull it further before letting go, one swing takes…", choices: ["more time", "the same time", "less time"] },
  gravity: { q: "Does a pendulum swing slower where gravity is weaker", t: "Pendulums on other planets", ask: "Where gravity is weaker, one swing takes…", choices: ["more time", "the same time", "less time"] },
  air: { q: "Does air change how long a swing takes", t: "Swinging with and without air", ask: "With no air, one swing takes…", choices: ["more time", "the same time", "less time"] }
};
const SPEED_WORDING = { ask: "the ball's fastest speed is…", choices: ["higher", "the same", "lower"] };

export function fromPrompt(text, opts = {}) {
  text = String(text || "").trim().slice(0, 600);
  if (!text) return { notYet: "Type what you'd like to find out, like “does a longer string swing slower?”" };
  if (!PENDULUM.test(text)) {
    const other = OTHER_MECHANICS.find((o) => o.re.test(text));
    return { notYet: other
      ? "Experiments about " + other.name + " are coming next. For now the lab can make pendulum experiments: try “does a heavier ball swing slower?”"
      : "For now the lab makes mechanics experiments with a pendulum. Try “does a longer string swing slower?” or “a pendulum on Mars with a heavier bob”." };
  }
  const part = PARTS.pendulum;
  const worlds = Object.keys(WORLD_RE).filter((w) => WORLD_RE[w].test(text));

  // What's changed: what's compared, else what's mentioned, else the string's length.
  let key = null;
  if (worlds.length >= 2) key = "gravity";
  for (const k of ["mass", "length", "pull", "air", "gravity"]) if (!key && COMPARE[k].test(text)) key = k;
  for (const k of ["mass", "length", "pull", "gravity"]) if (!key && CUES[k].test(text)) key = k;
  if (!key) key = "length";

  const keep = { gravity: worlds.length === 1 ? worlds[0] : "earth", mass: BALLS[0].mass, pull: 10, air: !/\b(no air|without air|vacuum)\b/i.test(text), length: 0.8 };
  const lengths = lengthsIn(text), angles = anglesIn(text);
  let values = defaultValues(part, key);
  if (key === "gravity") {
    values = worlds.length >= 2 ? worlds.slice() : ["earth", "moon", "mars", "jupiter"];
    for (const w of Object.keys(WORLDS)) if (values.length < 3 && !values.includes(w)) values.push(w);
  }
  if (key === "length" && lengths.length >= 2) values = lengths;
  else if (lengths.length === 1) keep.length = lengths[0];
  if (key === "pull" && angles.length >= 2) values = angles;
  else if (angles.length === 1) keep.pull = angles[0];
  if (key === "air") values = [true, false];
  delete keep[key];

  const measure = /\b(speed|how fast|fastest)\b/i.test(text) ? "speed" : "period";
  const w = WORDING[key];
  const where = key !== "gravity" && keep.gravity !== "earth" ? " on " + WORLDS[keep.gravity].name : "";
  const question = measure === "speed"
    ? "Does the " + part.inputs[key].label + " change how fast the ball goes" + where + "?"
    : w.q + where + "?";
  const label = part.inputs[key].label;
  const desc = {
    format: FORMAT,
    id: "pend-" + key + (where ? "-" + keep.gravity : "") + "-" + Date.now().toString(36).slice(-4),
    title: w.t + (where ? where : ""),
    question,
    prompt: text,
    part: "pendulum",
    grade: gradeFrom(text, opts.grade),
    made: { by: "teacher" },
    remixOf: null,
    change: { key, values },
    keep,
    measure,
    predict: measure === "speed"
      ? { ask: "When the " + label + " changes, " + SPEED_WORDING.ask, choices: SPEED_WORDING.choices }
      : { ask: w.ask, choices: w.choices },
    steps: [
      "Predict first, and say why.",
      "Set the " + label + " to the first value.",
      key === "pull" ? "Pull the ball out to the angle shown, and let go." : "Pull the ball about " + keep.pull + "° to the side, and let go.",
      "The lab times five swings.",
      "Do the same for every value.",
      "Was your prediction right?"
    ],
    materials: []
  };
  return { desc };
}
