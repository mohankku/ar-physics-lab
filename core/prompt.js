/* A teacher's words → an experiment description, on the device.
 *
 * This reads the common ways of asking for an experiment with one of the
 * lab's checked parts ("does a longer string swing slower?", "a pendulum on
 * Mars with a heavier bob", "does a heavier ball fall faster?"). Each part
 * has its own words below: what picks the part, what marks the thing being
 * compared, and how its question, prediction and steps are worded. It
 * never decides what's safe or right: it only fills in a description, and
 * checkExperiment (experiment.js) decides. So an unsafe idea still becomes a
 * description, keeping the teacher's own words in `prompt`, and the checks
 * turn it down with the reason. Claude (through the school's server) handles
 * what this can't read, into the same format, through the same checks.
 *
 * fromPrompt(text, {grade}) → {desc} | {notYet: "why"}
 */
import { FORMAT, PARTS, WORLDS, BALLS, defaultValues, predictFor } from "./experiment.js";

const WORLD_RE = { earth: /\bearth\b/i, moon: /\bmoon\b/i, mars: /\bmars\b/i, jupiter: /\bjupiter\b/i };
const NO_AIR = /\b(no air|without air|vacuum)\b/i;
const MASS_CMP = /\b(heavier|lighter|heaviest|lightest|mass|weight)\b/i;
const MASS_CUE = /\b(heav\w*|light(er|est)?|mass\w*|weigh\w*|bob)\b/i;
const GRAV_CMP = /\b(planets|gravity|worlds)\b/i;
const GRAV_CUE = /\b(planets?|gravity|worlds?)\b/i;
const CHOICES = ["more time", "the same time", "less time"];
const SPEED = { ask: "the ball's speed is…", choices: ["higher", "the same", "lower"] };

/* Each part's words. compare: words marking the thing compared (in order of
 * priority); cues: words that just mention it; first: the default. */
const WORDS = {
  pendulum: {
    match: /\b(pendulum\w*|swing\w*|bobs?|strings?)\b/i,
    prefix: "pend", time: "period", timing: "The lab times five swings.",
    compare: { mass: MASS_CMP, length: /\b(longer|shorter|longest|shortest|length)\b/i, pull: /\b(further|farther|wider|bigger|higher|amplitude|angle)\b/i,
      air: /\b(air resistance|without air|no air|vacuum|does (the )?air)\b/i, gravity: GRAV_CMP },
    cues: { mass: MASS_CUE, length: /\b(long\w*|short\w*|length\w*)\b/i, pull: /\b(pull\w*|further|farther|wider|amplitude|angle|how far|bigger swing|higher)\b/i, gravity: GRAV_CUE },
    first: "length",
    keep: { gravity: "earth", mass: BALLS[0].mass, pull: 10, air: true, length: 0.8 },
    wording: {
      length: { q: "Does a longer string swing slower", t: "Long string, short string", ask: "With a longer string, one swing takes…" },
      mass: { q: "Does a heavier ball swing slower", t: "Heavy ball, light ball", ask: "With a heavier ball, one swing takes…" },
      pull: { q: "Does pulling the ball further change how long a swing takes", t: "Big swing, small swing", ask: "If you pull it further before letting go, one swing takes…" },
      gravity: { q: "Does a pendulum swing slower where gravity is weaker", t: "Pendulums on other planets", ask: "Where gravity is stronger, one swing takes…" },
      air: { q: "Does air change how long a swing takes", t: "Swinging with and without air", ask: "With no air, one swing takes…" }
    },
    hand: (key, keep) => key === "pull" ? "Pull the ball out to the angle shown, and let go." : "Pull the ball about " + keep.pull + "° to the side, and let go."
  },
  drop: {
    match: /\b(drop\w*|fall\w*|catch\w*|free ?fall|hits? the (ground|floor))\b/i,
    prefix: "drop", time: "time", timing: "The lab times the fall.",
    compare: { mass: MASS_CMP, height: /\b(higher|lower|height|taller|from higher|further up)\b/i, gravity: GRAV_CMP },
    cues: { mass: MASS_CUE, height: /\b(high\w*|low\w*|tall\w*|height)\b/i, gravity: GRAV_CUE },
    first: "height",
    keep: { gravity: "earth", mass: BALLS[0].mass, height: 1.0 },
    wording: {
      height: { q: "Does a ball dropped from higher take longer to fall", t: "High drop, low drop", ask: "Dropped from higher, the ball takes…" },
      mass: { q: "Does a heavier ball fall faster", t: "Heavy ball, light ball", ask: "A heavier ball takes…" },
      gravity: { q: "Does a ball fall slower where gravity is weaker", t: "Falling on other planets", ask: "Where gravity is stronger, the fall takes…" }
    },
    hand: (key, keep) => key === "height" ? "Lift the ball to the height shown, and let go." : "Lift the ball to " + keep.height + " m (the line shows where), and let go."
  },
  projectile: {
    match: /\b(throw\w*|threw|thrown|projectile\w*|launch\w*|catapult\w*|slingshot\w*|lob\w*|cannon\w*)\b/i,
    prefix: "throw", main: "range",
    // What's measured: how far by default; how high, or how long in the air, if asked.
    measureOf: (t) => /\b(how high|highest|higher|top|apex|peak)\b/i.test(t) ? "apex"
      : /\b(how long|time|longest in the air|stays? (up|in the air))\b/i.test(t) ? "time" : "range",
    timing: "The lab measures where it lands.",
    compare: { angle: /\b(angle\w*|steep\w*|aim\w*|degrees?|°)\b/i, speed: /\b(faster|slower|harder|softer|speed|power|stronger)\b/i,
      mass: MASS_CMP, gravity: GRAV_CMP },
    cues: { angle: /\b(angle|aim|up)\b/i, speed: /\b(fast|hard|speed)\b/i, mass: MASS_CUE, gravity: GRAV_CUE },
    first: "angle",
    keep: { gravity: "earth", mass: BALLS[0].mass, angle: 45, speed: 4 },
    wording: {
      angle: { q: "Which launch angle sends a ball farthest", t: "The best angle to throw", ask: null },
      speed: { q: "Does a faster launch send the ball farther", t: "Fast launch, slow launch", ask: null },
      mass: { q: "Does a heavier ball fly a shorter way", t: "Heavy ball, light ball", ask: null },
      gravity: { q: "Does a ball fly farther where gravity is weaker", t: "Throwing on other planets", ask: null }
    },
    hand: (key, keep) => key === "angle" ? "Grab the ball, aim along the dashed line, and let go: the launcher does the rest."
      : "Grab the ball, aim at " + keep.angle + "° (the dashed line), and let go."
  },
  ramp: {
    match: /\b(ramps?|slopes?|slant\w*|inclines?|inclined plane|roll\w*|slid(e|es|ing)|hill)\b/i,
    prefix: "ramp",
    measureOf: (t) => /\b(speeds? up|accelerat\w*|picks? up speed)\b/i.test(t) ? "accel" : "time",
    timing: "The lab times the roll.",
    main: "time",
    compare: { surface: /\b(surfaces?|rough\w*|smooth\w*|slippery|friction|grip\w*)\b/i,
      angle: /\b(steep\w*|angles?|tilt\w*|gentle|gentler)\b/i, mass: MASS_CMP,
      distance: /\b(longer|shorter|twice as far|further|farther|distance)\b/i, gravity: GRAV_CMP },
    cues: { angle: /\b(steep|angle|tilt)\b/i, mass: MASS_CUE, gravity: GRAV_CUE },
    first: "angle",
    keep: { gravity: "earth", mass: BALLS[0].mass, angle: 20, surface: "wood", distance: 1.0 },
    wording: {
      angle: { q: "Does a ball roll down a steeper ramp faster", t: "Steep ramp, gentle ramp" },
      surface: { q: "Does the surface change how fast a ball rolls down", t: "Ice, wood and carpet" },
      mass: { q: "Does a heavier ball roll down faster", t: "Heavy ball, light ball, down a ramp" },
      distance: { q: "Does a ball take twice as long to roll twice as far", t: "Long roll, short roll" },
      gravity: { q: "Does a ball roll down slower where gravity is weaker", t: "Ramps on other planets" }
    },
    hand: (key, keep) => key === "angle" ? "Grab the top of the ramp, tilt it to the dashed line, and open your hand."
      : "Grab the top of the ramp, tilt it to " + keep.angle + "° (the dashed line), and open your hand."
  },
  light: {
    match: /\b(light|lasers?|refract\w*|mirrors?|reflect\w*|prisms?|torch|flashlight|optic\w*|fib(er|re)s?)\b/i,
    prefix: "light", main: "out",
    measureOf: (t) => /\b(bounces? (back|off)|reflects? (back|off)|how much (light )?(bounces|reflects|gets through)|trapped|escape\w*|shin(y|e back))\b/i.test(t) ? "bounced"
      : /\b(bend\w*|bent|refract\w*)\b/i.test(t) ? "bend" : "out",
    timing: "The lab measures the angle the light comes out at.",
    compare: { material: /\b(materials?|substances?|denser|which (one|stuff))\b/i, angle: /\b(steep\w*|angles?|slant\w*|tilt\w*|bigger|smaller)\b/i },
    cues: {},
    first: "angle",
    keep: { material: "water", side: "air", angle: 30 },
    wording: {
      angle: { q: "When light shines in at a bigger angle, does it come out at a bigger angle", t: "Angle in, angle out" },
      material: { q: "Does light bend more in some materials than others", t: "Water, glass and diamond" }
    },
    /* The words depend on what's measured too. */
    wordFor: (key, measure, keep) => {
      const inside = keep.side === "inside", m = keep.material;
      if (key === "material") return measure === "bounced" ? { q: "Does more light bounce off some materials than others", t: "Which material shines back most" }
        : measure === "out" ? { q: "Does light come out at a different angle in different materials", t: "Water, glass and diamond" }
        : { q: "Does light bend more in some materials than others", t: "Water, glass and diamond" };
      if (m === "mirror") return { q: "Does a mirror send light back at the same angle it came in", t: "Mirror angles" };
      if (measure === "bounced") return inside ? { q: "Does more light get trapped inside the " + m + " when it shines at a bigger angle", t: "Light trapped inside" }
        : { q: "Does more light bounce off the " + m + " when it shines in at a bigger angle", t: "Light that bounces back" };
      if (measure === "bend") return inside ? { q: "Does light bend more coming out of the " + m + " at a bigger angle", t: "Bending out of " + m }
        : { q: "Does light bend more going into the " + m + " at a bigger angle", t: "Bending into " + m };
      return inside ? { q: "When light shines out of the " + m + " at a bigger angle, does it come out at a bigger angle", t: "Angle in, angle out" }
        : { q: "When light shines into the " + m + " at a bigger angle, does it come out at a bigger angle", t: "Angle in, angle out" };
    },
    hand: (key, keep) => "Pinch the laser and move it to the dashed line, then let go."
  },
  orbit: {
    match: /\b(orbit\w*|satellites?|kepler\w*|space ?stations?|go(es)? (a)?round (the )?(earth|moon|mars|jupiter|planet))\b/i,
    prefix: "orbit", main: "period", around: true,
    measureOf: () => "period",
    timing: "The lab times one orbit.",
    compare: { gravity: GRAV_CMP, mass: MASS_CMP, launch: /\b(faster|slower|speed|harder|push)\b/i,
      distance: /\b(farther|further|higher|closer|nearer|distance|altitude|far out|low(er)? orbit|high(er)? orbit|radi(i|us))\b/i },
    cues: {},
    first: "distance",
    keep: { gravity: "earth", mass: 100, launch: 1, distance: 3 },
    wording: {
      distance: { q: "Does a satellite farther out take longer to go round", t: "Near and far orbits" },
      launch: { q: "Does launching a satellite faster change how long it takes to go round", t: "Fast launch, slow launch" },
      mass: { q: "Does a heavier satellite take longer to go round", t: "Heavy and light satellites" },
      gravity: { q: "Does a satellite take the same time to go round every planet", t: "Orbits round different planets" }
    },
    hand: (key, keep) => key === "distance" ? "Pinch the satellite, put it on the dashed ring, and let go: the lab launches it sideways."
      : "Pinch the satellite, put it on the dashed ring (" + keep.distance + " planet radii out), and let go: the lab launches it sideways."
  }
};
WORDS.coil = {
  match: /\b(magnets?|coils?|induc\w*|faraday|generators?|dynamos?|electromagnet\w*|voltages?|emf)\b/i,
  prefix: "coil", main: "peak",
  measureOf: (t) => /\b(area|flux|total|add(s|ed)? up)\b/i.test(t) ? "area" : "peak",
  timing: "The lab's meter records the voltage.",
  compare: { magnet: /\b(stronger|weaker|strength|neodymium|ceramic|which magnet|two magnets)\b/i,
    turns: /\b(turns?|loops?|more wire|windings?|bigger coil)\b/i, speed: /\b(faster|slower|speed|quick\w*|slowly)\b/i },
  cues: {},
  first: "speed",
  keep: { turns: 400, magnet: "neodymium", speed: 0.4 },
  wording: {
    speed: { q: "Does a faster magnet make a bigger voltage", t: "Fast magnet, slow magnet" },
    turns: { q: "Does a coil with more turns make a bigger voltage", t: "More turns of wire" },
    magnet: { q: "Does a stronger magnet make a bigger voltage", t: "Strong magnet, weak magnet" }
  },
  wordFor: (key, measure, keep) => {
    const area = measure === "area";
    if (key === "speed") return area ? { q: "Does a faster magnet change the area under the voltage pulse", t: "Fast or slow: the area" }
      : { q: "Does a faster magnet make a bigger voltage", t: "Fast magnet, slow magnet" };
    if (key === "turns") return area ? { q: "Does a coil with more turns give a bigger area under the pulse", t: "More turns: the area" }
      : { q: "Does a coil with more turns make a bigger voltage", t: "More turns of wire" };
    return area ? { q: "Does a stronger magnet give a bigger area under the pulse", t: "Strong magnet, weak magnet: the area" }
      : { q: "Does a stronger magnet make a bigger voltage", t: "Strong magnet, weak magnet" };
  },
  hand: () => "Pinch the magnet: the lab slides it through the coil at the trial's speed."
};
WORDS.lens = {
  match: /\b(lens\w*|magnif\w*|focal|focus\w*|images?|telescope|microscope|projector|camera obscura)\b/i,
  prefix: "lens", main: "v",
  measureOf: (t) => /\b(bigger|smaller|size|magnif\w*|how big|enlarg\w*)\b/i.test(t) ? "mag" : "v",
  timing: "The lab finds the image.",
  compare: { f: /\b(stronger|weaker|fatter|thinner|focal|different lens\w*|which lens)\b/i,
    u: /\b(closer|nearer|farther|further|distance|move\w*|slid\w*)\b/i },
  cues: {},
  first: "u",
  keep: { u: 0.3, f: 0.1 },
  wording: {},
  wordFor: (key, measure) => key === "f"
    ? (measure === "mag" ? { q: "Does a stronger lens make a bigger image", t: "Strong lens, weak lens" } : { q: "Does a stronger lens make the image closer", t: "Strong lens, weak lens" })
    : (measure === "mag" ? { q: "How big is the image as the lens moves away from the object", t: "How big is the image?" }
      : { q: "Where does the image form as the lens moves away from the object", t: "Where is the image?" }),
  hand: () => "Drag the lens along the bench to the dashed mark, and press 📸 Save."
};
WORDS.tube = {
  match: /\b(straws?|pipes?|tubes?|pan ?pipes?|organ pipes?|bottles?|flutes?|recorders?|sounds?|wave ?lengths?)\b/i,
  prefix: "tube", main: "f",
  measureOf: (t) => /\b(wave ?lengths?|how long (is )?(a|one|the) wave|longer waves?|shorter waves?)\b/i.test(t) ? "wavelength" : "f",
  timing: "The lab listens for the note.",
  compare: { temp: /\b(warm\w*|cold\w*|colder|hotter|hot|temperature|°\s*C|degrees|weather|winter|summer)\b/i,
    width: /\b(wider|thinner|narrower|fatter|thicker|width|diameter|wide|narrow)\b/i,
    length: /\b(longer|shorter|length|cut|long|short)\b/i },
  cues: {},
  first: "length",
  keep: { length: 0.15, width: 0.006, temp: 20 },
  wording: {},
  wordFor: (key, measure) => {
    const wave = measure === "wavelength";
    if (key === "temp") return wave ? { q: "Does the same straw make longer waves on a warm day", t: "Warm air, cold air: the waves" }
      : { q: "Does a straw play a higher note on a warm day", t: "Warm air, cold air" };
    if (key === "width") return wave ? { q: "Does a wider straw make longer waves", t: "Wide straw, thin straw: the waves" }
      : { q: "Does a wider straw play a different note", t: "Wide straw, thin straw" };
    return wave ? { q: "Does a shorter straw make shorter waves", t: "Long straw, short straw: the waves" }
      : { q: "Does a shorter straw play a higher note", t: "Long straw, short straw" };
  },
  hand: (key, keep) => key === "length" ? "Cut the straw to the dashed line, and tap it to blow across the top."
    : "Cut the straw to " + Math.round(keep.length * 100) + " cm (the dashed line), and tap it to blow across the top."
};
WORDS.prism = {
  match: /\b(prisms?|rainbows?|spectrum|spectra|dispers\w*|split\w* (white )?light|colou?rs? of light|white light|newton'?s? (prism|experiment))\b/i,
  prefix: "prism", main: "dev",
  measureOf: () => "dev",
  timing: "The lab measures how much the light turns.",
  compare: { colour: /\b(colou?rs?|red|orange|yellow|green|blue|violet|purple|wavelengths?|which colou?r)\b/i,
    material: /\b(materials?|flint|crown|kinds? of glass|which prism|different prisms?)\b/i,
    angle: /\b(angles?|steep\w*|tilt\w*|aim\w*|slant\w*)\b/i },
  cues: {},
  first: "colour",
  keep: { angle: 50, colour: "green", material: "crown" },
  wording: {},
  wordFor: (key) => key === "colour" ? { q: "Which colour of light does a prism turn most", t: "Splitting white light" }
    : key === "material" ? { q: "Do some prisms turn light more than others", t: "Water, crown glass and flint glass" }
    : { q: "Does the angle the light goes in at change how much a prism turns it", t: "The angle into a prism" },
  hand: (key, keep) => key === "angle" ? "Drag the torch to the dashed line, then press 📐 Measure."
    : "Drag the torch to " + keep.angle + "° (the dashed line), then press 📐 Measure."
};
WORDS.reaction = {
  match: /\b(reaction\w*|react\w*|reflex\w*|ruler drop|catch\w* (a|the) ruler|how (quick|fast) (can|do|are) (you|i|we|people))\b/i,
  prefix: "react", main: "time",
  measureOf: () => "time",
  timing: "The ruler's fall gives the time.",
  compare: { cue: /\b(hear\w*|sounds?|click|ears?|see|seeing|sight|eyes?|look\w*)\b/i,
    decide: /\b(choos\w*|choice|decid\w*|green|colou?rs?)\b/i,
    busy: /\b(distract\w*|busy|count\w*|thinking|multitask\w*|phones?|talk\w*|something else)\b/i,
    hand: /\b(hands?|left|right|writing|dominant)\b/i },
  cues: {},
  first: "cue",
  keep: { cue: "see", decide: "every", hand: "usual", busy: "focus" },
  wording: {},
  wordFor: (key) => ({
    cue: { q: "Is hearing faster than seeing", t: "Hearing or seeing" },
    decide: { q: "Does choosing slow you down", t: "Catch it, or choose first" },
    hand: { q: "Is your usual hand faster", t: "Usual hand, other hand" },
    busy: { q: "Does thinking about something else slow you down", t: "Busy brain, free brain" }
  })[key],
  hand: () => "Catch the ruler as soon as it drops: many times each way, taking turns."
};
/* "10, 20 and 30 star jumps", "after 30 and 60 seconds". */
function numsBefore(text, unitRe) {
  const out = [], re = new RegExp("(\\d+(?:\\.\\d+)?)((?:\\s*(?:,|and|or)\\s*\\d+(?:\\.\\d+)?)*)\\s*" + unitRe, "gi");
  let m;
  while ((m = re.exec(text))) (m[1] + m[2]).match(/\d+(?:\.\d+)?/g).forEach((n) => out.push(+n));
  return out;
}
WORDS.heart = {
  match: /\b(heart\w*|pulses?|heartbeats?|breath\w*|exercis\w*|star ?jumps?|jumping jacks?|workouts?|fitness)\b/i,
  prefix: "heart", main: "hr",
  measureOf: (t) => /\bbreath\w*/i.test(t) && !/\bheart|pulse/i.test(t) ? "br" : "hr",
  timing: "The camera reads your pulse.",
  compare: { wait: /\b(rest\w*|recover\w*|slows? down again|back to normal|wait\w*|calm\w* down|afterwards|later)\b/i,
    jumps: /\b(exercis\w*|star ?jumps?|jumping jacks?|jump\w*|workouts?|run\w*|more)\b/i },
  cues: {},
  first: "jumps",
  keep: { jumps: 0, wait: 0 },
  wording: {},
  wordFor: (key, measure) => {
    const what = measure === "br" ? "you breathe" : "your heart beats";
    return key === "wait" ? { q: "Does " + (measure === "br" ? "your breathing" : "your heart") + " slow down again when you rest after exercise", t: "Getting back to normal" }
      : { q: "Does exercise make " + what.replace(/^you /, "you ").replace("your heart beats", "your heart beat") + " faster", t: "Star jumps and your " + (measure === "br" ? "breathing" : "heart") };
  },
  valuesFrom: (text, key) => {
    const v = key === "jumps" ? numsBefore(text, "(?:star ?jumps?|jumping jacks?|jumps?)") : numsBefore(text, "(?:s|secs?|seconds?)\\b");
    return v.length >= 2 ? v : null;
  },
  keepFor: (key) => key === "wait" ? { jumps: 20 } : {},
  hand: (key, keep) => key === "wait" ? "Do " + keep.jumps + " star jumps, then rest for the time shown and sit still facing the camera."
    : "Do the star jumps shown, then sit still facing the camera straight away."
};
WORDS.fill = {
  match: /\b(archimedes|cones?|spheres?|cylinders?|volumes?|pour\w*|how much water|holds? (more|less|the most)|capacity|tombstone)\b/i,
  prefix: "fill", main: "pours",
  measureOf: (t) => /\b(how much water|holds?|capacity|volumes?|millilit\w*|ml)\b/i.test(t) && !/\bhow many\b/i.test(t) ? "volume" : "pours",
  timing: "The lab counts the pours.",
  compare: { size: /\b(bigger|smaller|size|radius|wider|larger|twice|double)\b/i, shape: /\b(which shape|shapes?|or (a|the) (cone|sphere))\b/i },
  cues: {},
  first: "shape",
  keep: { shape: "cone", size: 0.05 },
  wording: {},
  wordFor: (key, measure, keep) => key === "size"
    ? (measure === "volume" ? { q: "How much more water does a bigger " + keep.shape + " hold", t: "Bigger " + keep.shape + "s" } : { q: "Does a bigger " + keep.shape + " take more pours to fill its cylinder", t: "Bigger " + keep.shape + "s, bigger cylinders" })
    : (measure === "volume" ? { q: "Which holds more water: the cone or the sphere", t: "Cone or sphere" } : { q: "How many cones, and how many spheres, fill the cylinder", t: "Archimedes' tombstone" }),
  hand: () => "Fill it at the tap and pour it into the cylinder until the cylinder is full."
};
WORDS.molecule = {
  match: /\b(molecules?|ethane|ethene|ethyne|ethylene|acetylene|double bonds?|triple bonds?|bond angles?|vsepr|carbons?|chemical bonds?)\b/i,
  prefix: "mol", main: "angle",
  measureOf: () => "angle",
  timing: "The lab measures the angle at a carbon.",
  compare: { link: /./ },
  cues: {},
  first: "link",
  keep: {},
  wording: {},
  wordFor: () => ({ q: "Do double and triple bonds change a molecule's shape", t: "Single, double, triple" }),
  hand: () => "Build the molecule shown: two carbons, the bond between them, hydrogens on every free bond."
};
/* Which part's words are looked for first: the most particular first
 * ("a satellite is always falling" is an orbit, not a drop). */
const ORDER = ["molecule", "reaction", "orbit", "coil", "heart", "lens", "tube", "fill", "prism", "light", "ramp", "projectile", "drop", "pendulum"];
const OTHER = [
  { re: /\b(spring|bounce\w*|elastic)\b/i, name: "springs" }
];
const MADE = "pendulums, falling balls, throws, ramps, light, orbits, magnets and coils, lenses and straw pipes";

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
/* Temperatures: "0, 20 and 40 °C". Widths: "4, 6 and 12 mm". */
function tempsIn(text) {
  const out = [], re = /(-?\d+(?:\.\d+)?)((?:\s*(?:,|and|or)\s*-?\d+(?:\.\d+)?)*)\s*(?:°\s*C|degrees? c\w*|celsius)/gi;
  let m;
  while ((m = re.exec(text))) (m[1] + m[2]).match(/-?\d+(?:\.\d+)?/g).forEach((n) => out.push(+n));
  return out;
}
function mmIn(text) {
  const out = [], re = /(\d+(?:\.\d+)?)((?:\s*(?:,|and|or)\s*\d+(?:\.\d+)?)*)\s*(?:mm|millimet\w*)\b/gi;
  let m;
  while ((m = re.exec(text))) (m[1] + m[2]).match(/\d+(?:\.\d+)?/g).forEach((n) => out.push(+(n / 1000).toFixed(4)));
  return out;
}
function anglesIn(text) {
  const out = [], re = /(\d+(?:\.\d+)?)((?:\s*(?:,|and|or)\s*\d+(?:\.\d+)?)*)\s*(°|deg\w*)/gi;
  let m;
  while ((m = re.exec(text))) (m[1] + m[2]).match(/\d+(?:\.\d+)?/g).forEach((n) => out.push(+n));
  return out;
}


export function fromPrompt(text, opts = {}) {
  text = String(text || "").trim().slice(0, 600);
  if (!text) return { notYet: "Type what you'd like to find out, like “does a longer string swing slower?”" };
  const partId = ORDER.find((id) => WORDS[id] && WORDS[id].match.test(text));
  if (!partId) {
    const other = OTHER.find((o) => o.re.test(text));
    return { notYet: other
      ? "Experiments about " + other.name + " are coming next. For now the lab can make " + MADE + ": try “does a heavier ball fall faster?”"
      : "For now the lab makes experiments with " + MADE + ". Try “does a longer string swing slower?” or “does a heavier ball fall faster?”" };
  }
  const part = PARTS[partId], W = WORDS[partId];
  const worlds = Object.keys(WORLD_RE).filter((w) => WORLD_RE[w].test(text));

  // What's changed: what's compared, else what's mentioned, else the part's usual one.
  const SURF = { ice: /\b(ice|icy)\b/i, wood: /\bwood\w*/i, carpet: /\bcarpet\w*/i };
  const surfaces = part.inputs.surface ? Object.keys(SURF).filter((k) => SURF[k].test(text)) : [];
  // Materials and colours named in the words, from the part's own choices.
  const named = (k) => part.inputs[k] ? part.inputs[k].options.filter((o) => new RegExp("\\b" + o + "s?\\b", "i").test(text)) : [];
  const mats = named("material"), cols = named("colour"), shapes = named("shape");
  let key = worlds.length >= 2 && part.inputs.gravity ? "gravity" : surfaces.length >= 2 ? "surface" : mats.length >= 2 ? "material" : cols.length >= 2 ? "colour" : shapes.length >= 2 ? "shape" : null;
  for (const k of Object.keys(W.compare)) if (!key && W.compare[k].test(text)) key = k;
  for (const k of Object.keys(W.cues)) if (!key && W.cues[k].test(text)) key = k;
  // Only something this part has (two planets named for a prism or a heart are just words).
  if (!key || !part.inputs[key]) key = W.first;

  const keep = Object.assign({}, W.keep, part.inputs.gravity ? { gravity: worlds.length === 1 ? worlds[0] : "earth" } : {});
  if ("air" in keep) keep.air = !NO_AIR.test(text);
  const lengths = lengthsIn(text), angles = part.inputs.temp ? [] : anglesIn(text);
  const lengthKey = ["length", "height", "distance", "u"].find((k) => part.inputs[k]);
  let values = defaultValues(part, key);
  if (key === "gravity") {
    values = worlds.length >= 2 ? worlds.slice() : ["earth", "moon", "mars", "jupiter"];
    for (const w of Object.keys(WORLDS)) if (values.length < 3 && !values.includes(w)) values.push(w);
  }
  // "2, 3 and 4 radii" out.
  const radii = [], rre = /(\d+(?:\.\d+)?)((?:\s*(?:,|and|or)\s*\d+(?:\.\d+)?)*)\s*(?:planet\s+)?radi(?:i|us|uses)\b/gi;
  let rm;
  while ((rm = rre.exec(text))) (rm[1] + rm[2]).match(/\d+(?:\.\d+)?/g).forEach((n) => radii.push(+n));
  if (part.inputs.distance && part.inputs.distance.unit === "planet radii") {
    if (key === "distance" && radii.length >= 2) values = radii;
    else if (radii.length === 1) keep.distance = radii[0];
  }
  const metric = lengthKey && part.inputs[lengthKey].unit === "m";
  if (metric && key === lengthKey && lengths.length >= 2) values = lengths;
  else if (metric && lengths.length === 1) keep[lengthKey] = lengths[0];
  if (part.inputs.angle) {
    if (key === "angle" && angles.length >= 2) values = angles;
    else if (angles.length === 1) keep.angle = angles[0];
  }
  if (part.inputs.pull) {
    if (key === "pull" && angles.length >= 2) values = angles;
    else if (angles.length === 1) keep.pull = angles[0];
  }
  if (part.inputs.temp) {
    const ts = tempsIn(text);
    if (key === "temp" && ts.length >= 2) values = ts;
    else if (ts.length === 1) keep.temp = ts[0];
  }
  if (part.inputs.width) {
    const ws = mmIn(text);
    if (key === "width" && ws.length >= 2) values = ws;
    else if (ws.length === 1) keep.width = ws[0];
  }
  if (W.valuesFrom) { const v = W.valuesFrom(text, key); if (v) values = v; }
  if (W.keepFor) Object.assign(keep, W.keepFor(key));
  if (key === "air") values = [true, false];
  // Two surfaces named still compares all three: a fair test needs 3 values.
  if (part.inputs.material && mats.length === 1 && key !== "material") keep.material = mats[0];
  if (key === "material" && mats.length >= 3) values = mats;
  if (part.inputs.colour && cols.length === 1 && key !== "colour") keep.colour = cols[0];
  if (key === "colour" && cols.length >= 3) values = cols;
  if (part.inputs.shape && shapes.length === 1 && key !== "shape") keep.shape = shapes[0];
  if (part.inputs.side && /\b(inside|out of (the )?(water|glass|diamond)|from (in )?(the )?(water|glass|diamond)|trapped|escape\w*|fib(er|re)s?|under ?water)\b/i.test(text)) keep.side = "inside";
  if (keep.material === "mirror") keep.side = "air";
  if (part.inputs.surface && surfaces.length === 1) keep.surface = surfaces[0];
  delete keep[key];

  const measure = W.measureOf ? W.measureOf(text) : /\b(speed|how fast|fastest|hits? the (ground|floor) (fast|hard))\b/i.test(text) ? "speed" : W.time;
  const w = W.wordFor ? W.wordFor(key, measure, keep) : W.wording[key];
  const where = key !== "gravity" && keep.gravity && keep.gravity !== "earth" ? (W.around ? " round " : " on ") + WORLDS[keep.gravity].name : "";
  const label = part.inputs[key].label;
  const question = W.wordFor ? w.q + "?" : W.measureOf ? (measure === W.main ? w.q : "Does the " + label + " change " + (part.outputs[measure].ask || part.outputs[measure].label)) + where + "?"
    : measure === "speed"
    ? "Does the " + label + " change how fast the ball goes" + where + "?"
    : w.q + where + "?";
  const desc = {
    format: FORMAT,
    id: W.prefix + "-" + key + (where ? "-" + keep.gravity : "") + "-" + Date.now().toString(36).slice(-4),
    title: (W.measureOf && !W.wordFor && measure !== W.main ? label[0].toUpperCase() + label.slice(1) + " and " + part.outputs[measure].label : w.t) + where,
    question,
    prompt: text,
    part: partId,
    grade: gradeFrom(text, opts.grade),
    made: { by: "teacher" },
    remixOf: null,
    change: { key, values },
    keep,
    measure,
    predict: W.measureOf ? predictFor(part, key, measure, values)
      : measure === "speed"
      ? { ask: (key === "gravity" ? "Where gravity is stronger, " : "When the " + label + " goes up, ") + SPEED.ask, choices: SPEED.choices }
      : { ask: w.ask, choices: CHOICES },
    steps: [
      "Predict first, and say why.",
      "Set the " + label + " to the first value.",
      W.hand(key, keep),
      W.timing,
      "Do the same for every value.",
      "Was your prediction right?"
    ],
    materials: []
  };
  return { desc };
}
