import { test, assert } from "./harness.js";
import { parseCommands, matchFaq, isQuestion, normalize } from "../app/chatcore.js";

const SPEC = {
  params: [
    { key: "world", label: "World", type: "choice", words: ["world", "planet", "gravity"], options: [
      { value: "earth", label: "Earth", words: ["earth"] }, { value: "1.62", label: "Moon", words: ["moon"] },
      { value: "3.71", label: "Mars", words: ["mars"] }, { value: "mystery", label: "Mystery planet", words: ["mystery", "secret planet"] }] },
    { key: "slow", label: "Speed", type: "choice", words: ["speed", "slow"], options: [
      { value: "1", label: "real time", words: ["real time", "normal speed", "full speed"] },
      { value: "0.5", label: "½ slow", words: ["half speed", "slow motion", "slower"] },
      { value: "0.25", label: "¼ slow", words: ["quarter speed", "super slow", "very slow"] }] },
    { key: "length", label: "String length", type: "number", words: ["string", "length", "rope"], unit: "cm", units: { cm: 1, m: 100, mm: 0.1 }, min: 10, max: 150 },
    { key: "view", label: "Screen height", type: "number", words: ["screen height", "view"], unit: "m", units: { m: 1 }, min: 0.3, max: 20 },
    { key: "sound", label: "Sound", type: "toggle", words: ["sound", "noise"] }
  ],
  actions: [{ key: "reset", phrases: ["reset", "start over", "ball back"] }, { key: "clear", phrases: ["clear results", "clear the table"] }],
  faq: [
    { keys: ["why", "fall|drop"], a: "gravity" },
    { keys: ["why", "moon", "slow|slower"], a: "less gravity" },
    { keys: ["who|discover"], a: "Galileo" }
  ]
};
const sets = (r) => r.sets.map((s) => s.key + "=" + s.value).join(" ");

test("parseCommands: worlds, speeds, numbers with units, toggles, actions", () => {
  assert(sets(parseCommands("Put it on the Moon please", SPEC)) === "world=1.62", "moon");
  assert(sets(parseCommands("mars and half speed", SPEC)) === "world=3.71 slow=0.5", "two at once");
  assert(sets(parseCommands("make the string 50 cm", SPEC)) === "length=50", "cm");
  assert(sets(parseCommands("string length 0.8 m", SPEC)) === "length=80", "m → cm");
  assert(sets(parseCommands("a 45cm rope, super slow", SPEC)) === "slow=0.25 length=45", "unit stuck to the number");
  assert(sets(parseCommands("sound off", SPEC)) === "sound=false", "off");
  assert(sets(parseCommands("turn the sound on", SPEC)) === "sound=true", "on");
  assert(parseCommands("reset the ball and clear results", SPEC).actions.join() === "reset,clear", "actions");
  assert(sets(parseCommands("screen height 3 m", SPEC)) === "view=3", "the named one of two m params");
});

test("parseCommands: out of range is explained, and plain chat sets nothing", () => {
  const r = parseCommands("string 500 cm", SPEC);
  assert(!r.sets.length && /10 to 150/.test(r.problems[0]), JSON.stringify(r));
  assert(!parseCommands("this is fun", SPEC).sets.length, "nothing to do");
  assert(!parseCommands("why is it 9.81", SPEC).sets.length, "a number with no setting named isn't a command");
  const one = { params: [SPEC.params[3]] };   // only "screen height", in m
  assert(!parseCommands("string 2 m", one).sets.length, "a length for a setting that isn't there isn't applied");
  const angle = { params: [{ key: "angle", label: "Angle", type: "number", words: ["angle"], unit: "°", units: { "°": 1 }, min: 0, max: 80 }] };
  assert(sets(parseCommands("30 degrees please", angle)) === "angle=30", "an angle alone is clear");
});

test("matchFaq and isQuestion", () => {
  assert(matchFaq("Why does the ball fall?", SPEC.faq).a === "gravity", "basic");
  assert(matchFaq("why is it slower on the moon", SPEC.faq).a === "less gravity", "the more specific entry wins");
  assert(matchFaq("who discovered this?", SPEC.faq).a === "Galileo", "alternatives");
  assert(matchFaq("hello there", SPEC.faq) === null, "no match");
  assert(isQuestion("how do I start") && isQuestion("g?") && !isQuestion("moon please"), "questions");
  assert(normalize("It’s ON!") === " it's on ", "normalize");
});
