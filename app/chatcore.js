/* The chat's on-device brain, with no DOM and no network: reads commands
 * ("put it on the Moon and make the string 50 cm") into settings for an
 * experiment, and matches questions against a built-in guide. The
 * experiment's spec says what it understands:
 *
 *   params: [
 *     { key, label, type: "choice", words: [...], options: [{ value, label, words: [...] }] },
 *     { key, label, type: "number", words: [...], unit: "cm", units: { cm: 1, m: 100 }, min, max },
 *     { key, label, type: "toggle", words: [...] }
 *   ],
 *   actions: [{ key, label, phrases: [...] }],
 *   faq: [{ keys: ["why", "fall|drop"], a: "..." }]   (each key: one word, or alternatives with |)
 */

export function normalize(s) {
  return " " + String(s).toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9.°%'²\s-]/g, " ").replace(/\s+/g, " ").trim() + " ";
}

/* Does `text` (normalized) contain the word or phrase `w` as whole words? */
function has(text, w) {
  return text.indexOf(" " + w + " ") >= 0 || text.indexOf(" " + w + "s ") >= 0 || text.indexOf(" " + w + "es ") >= 0;
}

export function isQuestion(raw) {
  var t = normalize(raw);
  return /\?\s*$/.test(String(raw).trim()) ||
    /^ (what|why|how|when|who|which|where|can|could|does|do|did|is|are|will|would|should|explain|tell me|whats|what's) /.test(t);
}

var OFF = /\b(off|no|stop|disable|mute|without|remove|hide|quiet)\b/;
var ON = /\b(on|enable|turn on|with|show|yes|unmute)\b/;
var NUM = /(-?\d+(?:\.\d+)?)\s*(cm|mm|m|meters?|metres?|centimeters?|centimetres?|millimeters?|kg|kilograms?|grams?|tonnes?|tons?|t|degrees?|deg|°|%)?(?![a-z0-9])/g;
var UNIT_ALIASES = {
  meter: "m", meters: "m", metre: "m", metres: "m", centimeter: "cm", centimeters: "cm", centimetre: "cm", centimetres: "cm",
  millimeter: "mm", millimeters: "mm", kilogram: "kg", kilograms: "kg", gram: "g", grams: "g", tonne: "t", tonnes: "t", ton: "t", tons: "t",
  degree: "°", degrees: "°", deg: "°"
};

/**
 * Read commands out of a message.
 * @returns {{sets: {key: string, value: *, label: string}[], actions: string[], problems: string[]}}
 *   sets: settings to apply (value: option value, number in the param's
 *   unit, or true/false); problems: things it understood but can't do
 *   (e.g. a number out of range), as sentences
 */
export function parseCommands(raw, spec) {
  var out = { sets: [], actions: [], problems: [] };
  var seen = {};
  var clauses = normalize(raw).split(/\s*(?:,|;| and | then |\. )\s*/).map(function(c) { return " " + c.trim() + " "; });
  clauses.forEach(function(c) {
    (spec.actions || []).forEach(function(a) {
      if (a.phrases.some(function(p) { return has(c, p); }) && out.actions.indexOf(a.key) < 0) out.actions.push(a.key);
    });
    (spec.params || []).forEach(function(p) {
      if (seen[p.key]) return;
      var named = (p.words || []).some(function(w) { return has(c, w); });
      if (p.type === "toggle") {
        if (!named) return;
        var off = OFF.test(c), on = ON.test(c);
        if (off || on) { seen[p.key] = 1; out.sets.push({ key: p.key, value: !off, label: p.label + (off ? " off" : " on") }); }
      } else if (p.type === "choice") {
        // The longest matching option word wins ("half speed" over "speed").
        var best = null, bestLen = 0;
        p.options.forEach(function(o) {
          o.words.forEach(function(w) { if (w.length > bestLen && has(c, w)) { best = o; bestLen = w.length; } });
        });
        if (best) { seen[p.key] = 1; out.sets.push({ key: p.key, value: best.value, label: p.label + ": " + best.label }); }
      } else if (p.type === "number") {
        NUM.lastIndex = 0;
        var m;
        while ((m = NUM.exec(c))) {
          var unit = m[2] ? UNIT_ALIASES[m[2]] || m[2] : null;
          var fits = unit ? p.units && p.units[unit] != null : named;
          // The setting must be named ("string 50 cm"); only an angle can go
          // unnamed ("30°"), when it's the only setting in degrees. A length
          // alone could mean anything.
          var only = unit === "°" && (spec.params || []).filter(function(q) { return q.type === "number" && q.units && q.units["°"] != null; }).length === 1;
          if (!fits || !(named || only)) continue;
          var v = parseFloat(m[1]) * (unit ? p.units[unit] : 1);
          seen[p.key] = 1;
          if (v < p.min || v > p.max) {
            out.problems.push(p.label + " can be " + p.min + " to " + p.max + " " + p.unit + ".");
          } else {
            out.sets.push({ key: p.key, value: v, label: p.label + " " + (Math.round(v * 100) / 100) + (p.unit === "°" ? "°" : " " + p.unit) });
          }
          break;
        }
      }
    });
  });
  return out;
}

/* Does this key (a word, or alternatives a|b|c) appear? Word starts count:
 * "fall" matches "falls", "falling". */
function keyIn(text, key) {
  return key.split("|").some(function(k) {
    return k.indexOf(" ") >= 0 ? text.indexOf(" " + k + " ") >= 0 : new RegExp(" " + k.replace(/[.*+?^${}()[\]\\]/g, "\\$&")).test(text);
  });
}

/**
 * The best built-in answer: the entry whose keys all appear, preferring
 * the one with the most keys. null when nothing matches.
 */
export function matchFaq(raw, faq) {
  var t = normalize(raw), best = null, bestN = 0;
  (faq || []).forEach(function(e) {
    if (e.keys.length > bestN && e.keys.every(function(k) { return keyIn(t, k); })) { best = e; bestN = e.keys.length; }
  });
  return best;
}
