/* Shared pieces for the experiments' chat specs: setters that go through a
 * screen's own controls (so the screen stays in sync), common settings,
 * actions and built-in answers. */
import { LAWS } from "./laws.js";

export var $ = function(id) { return document.getElementById(id); };
export function seg(groupId, v) { var b = document.querySelector("#" + groupId + ' [data-v="' + v + '"]'); if (b) b.click(); }
export function input(id, v) { var el = $(id); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }
export function check(id, on) { var el = $(id); if (el.checked !== on) { el.checked = on; el.dispatchEvent(new Event("change", { bubbles: true })); } }
export function click(sel) { var el = document.querySelector(sel); if (el) el.click(); }
export function f(v, d) { return isFinite(v) ? v.toFixed(d) : "—"; }

/* ---------- shared pieces ---------- */
export function worldParam(groupId, withMystery) {
  var options = [
    { value: "earth", label: "Earth", words: ["earth", "home"] },
    { value: "1.62", label: "the Moon", words: ["moon"] },
    { value: "3.71", label: "Mars", words: ["mars", "red planet"] },
    { value: "24.79", label: "Jupiter", words: ["jupiter"] }
  ];
  if (withMystery) options.push({ value: "mystery", label: "a mystery planet", words: ["mystery", "secret planet", "unknown planet"] });
  return { key: "world", label: "World", type: "choice", words: ["world", "planet", "gravity"], options: options,
    set: function(v) { seg(groupId, v); } };
}
export function slowParam(groupId) {
  return { key: "slow", label: "Speed", type: "choice", words: ["speed", "slow"], options: [
    { value: "1", label: "real time", words: ["real time", "normal speed", "full speed", "fast"] },
    { value: "0.5", label: "half speed", words: ["half speed", "slow motion", "slower", "slow mo"] },
    { value: "0.25", label: "quarter speed", words: ["quarter speed", "super slow", "very slow", "slowest"] }
  ], set: function(v) { seg(groupId, v); } };
}
export function ballParam(groupId) {
  return { key: "ball", label: "Ball", type: "choice", words: ["ball"], options: [
    { value: "tennis", label: "tennis ball", words: ["tennis"] },
    { value: "basketball", label: "basketball", words: ["basketball", "basket ball"] },
    { value: "bowling", label: "bowling ball", words: ["bowling"] }
  ], set: function(v) { seg(groupId, v); } };
}
export function viewParam(id) {
  return { key: "view", label: "Screen height", type: "number", words: ["screen height", "screen", "view", "picture height"],
    unit: "m", units: { m: 1, cm: 0.01 }, min: 0.3, max: 20, set: function(v) { input(id, v); } };
}
export function toggleParam(key, label, words, id) {
  return { key: key, label: label, type: "toggle", words: words, set: function(on) { check(id, on); } };
}
export var SHARED_ACTIONS = function(pre, screen) {
  return [
    { key: "camera", label: "Started the camera", phrases: ["use the camera", "use camera", "start the camera", "open the camera", "camera on"], run: function() { click("#" + pre + "-cam"); } },
    { key: "touch", label: "Started finger / mouse play", phrases: ["use my finger", "use finger", "use the mouse", "use mouse", "touch mode"], run: function() { click("#" + pre + "-touch"); } },
    { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results", "show me the graph", "show the graph"], run: function() { click("#" + screen + " .open-results"); } },
    { key: "settings", label: "Opened Settings", phrases: ["open settings", "show settings", "settings"], run: function() { click("#" + screen + ' [data-open="settings"]'); } },
    { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "clear the table", "delete results", "start fresh"], run: function() { click("#" + pre + "-clear"); } }
  ];
};
/* Answers every experiment shares; `laws` from laws.js. */
export function sharedFaq(exp, howTo) {
  var set = LAWS[exp];
  var lawText = set ? set.laws.map(function(l) { return l.name + " (" + l.who + ", " + l.year + "): " + l.text + " " + l.formula; }).join("\n\n") : "";
  return [
    { keys: ["who|scientist|discover|invent|found out|law|laws"], a: lawText },
    { keys: ["formula|equation|math"], a: set ? set.laws.map(function(l) { return l.name + ": " + l.formula; }).join("\n") : "" },
    { keys: ["how do i|how to|what do i do|how can i|get started|instructions|how does it work|how do you play|how does this work"], a: howTo },
    { keys: ["what is|what's|whats", "g"], a: "g is how fast things speed up when they fall: on Earth about 9.81 m/s², which means a falling thing goes 9.81 m/s faster every second. It's smaller on the Moon (1.62) and bigger on Jupiter (24.79), because they pull with different strength." },
    { keys: ["moon", "why|less|weaker|slow"], a: "The Moon is much smaller and lighter than the Earth, so it pulls more weakly: g there is 1.62 m/s², about one sixth of Earth's. Things fall more slowly and swings take longer." },
    { keys: ["jupiter", "why|more|stronger|fast"], a: "Jupiter is huge: more than 300 times the Earth's mass. Its pull at the cloud tops is about 2.5 times Earth's, g = 24.79 m/s²." },
    { keys: ["mystery|which planet|guess"], a: "The mystery planet hides its g. Measure it with the experiment, then compare your number with the list in Results (Moon 1.62, Mars 3.71, Earth 9.81, Jupiter 24.79…), and press Reveal to check." },
    { keys: ["what can you do|help|commands|what can i say|what can i ask"], a: null },   // filled by the chat with this experiment's commands
    { keys: ["explain|results|result|how did i do|what did i find|my data|what does it mean"], a: null }   // filled from the live state
  ];
}

/* ---------- the experiments ---------- */
