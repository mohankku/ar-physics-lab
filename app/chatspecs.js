/* What each experiment's chat understands: its settings (and how to set
 * them through the screen's own controls, so everything stays in sync),
 * actions, suggestion chips, built-in answers, and a short summary of the
 * experiment's state and results (for "explain my results" and for Claude). */
import * as AR from "../core/index.js";
import { Place } from "./place.js";
import { Catch } from "./catch.js";
import { Throw } from "./throw.js";
import { Swing } from "./swing.js";
import { Ramp } from "./ramp.js";
import { Light } from "./light.js";
import { Orbit } from "./orbit.js";
import { Induction, PARTS } from "./induction.js";
import { Maze, STAGES } from "./maze.js";
import { Lenses } from "./lens.js";
import { Planets } from "./planets.js";
import { Riemann, HUNT } from "./zeta.js";
import { Tess } from "./tesseract.js";
import { Arch } from "./archimedes.js";
import { Body } from "./body.js";
import { Mol } from "./molecule.js";
import { Logic } from "./logic.js";
import { Wave } from "./sound.js";
import { Hue } from "./colour.js";
import { Air } from "./air.js";
import { Pulse } from "./pulse.js";
import { Reflex } from "./react.js";
import { Hist } from "./history.js";
import { $, seg, input, check, click, f, worldParam, slowParam, ballParam, viewParam, toggleParam, SHARED_ACTIONS, sharedFaq } from "./chatkit.js";

export var SPECS = {
  "screen-catch": {
    id: "catch", title: "Catch & drop",
    about: "Catch a virtual ball with a fist, raise it, open the hand to drop it. Each drop's height and fall time go into a table and a t²-vs-h graph whose slope gives g. Worlds: Earth (local g), Moon, Mars, Jupiter, mystery planet.",
    suggestions: ["Put it on the Moon", "Why does it fall?", "Slow motion", "Explain my results", "Who discovered this?"],
    params: [worldParam("c-gravity", true), slowParam("c-slow"), ballParam("c-ball"), viewParam("c-view"),
      toggleParam("mirror", "Mirror", ["mirror"], "c-mirror"), toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "c-sound")],
    actions: function() {
      return SHARED_ACTIONS("c", "screen-catch").concat([
        { key: "reset", label: "Ball back in the middle", phrases: ["reset", "ball back", "start over", "new ball", "bring the ball back"], run: function() { click("#c-reset"); } },
        { key: "reveal", label: "Revealed the mystery planet", phrases: ["reveal", "tell me the answer", "show the answer"], run: function() { click("#c-reveal"); } },
        { key: "locate", label: "Asked the device for its location", phrases: ["use my location", "my location", "where am i"], run: function() { click("#c-locate"); } }
      ]);
    },
    faq: [
      { keys: ["why", "fall|drop"], a: "Because the Earth pulls everything toward its center: that pull is gravity. It makes a falling ball speed up by 9.81 m/s every second (Galileo showed this, and Newton explained it)." },
      { keys: ["heavy|heavier|weight|light", "fall|faster|same"], a: "Without air, heavy and light things fall exactly the same: Galileo's big discovery. A bowling ball and a tennis ball dropped together land together. (With air, a feather is slowed down a lot.)" },
      { keys: ["bounce|bounces|bouncy"], a: "When a ball hits the floor it squashes and springs back, keeping part of its speed: a tennis ball keeps about 75%, so it bounces back to about 56% of the height. A bowling ball barely bounces." },
      { keys: ["straight line|graph|t²|t2|squared"], a: "The fall time squared grows in step with the height: h = ½·g·t². So t² against h is a straight line, and its slope is 2/g: that's how the graph finds g from several drops." },
      { keys: ["location|where i am|equator|pole"], a: "g is a bit different around the Earth: 9.780 m/s² at the equator and 9.832 at the poles, because the Earth spins and bulges. Set your location in Settings and the Earth ball falls with your g." }
    ].concat(sharedFaq("catch", "Press Use camera (or Use finger or mouse). Show an open hand, make a fist on the ball to catch it, lift it, and open your hand to drop it. Drop from low, middle and high, then open Results.")),
    state: function() {
      var s = Catch.settings, t = Catch.trials;
      var lines = ["World: " + Catch.world.label() + "; speed " + s.slow + "×; ball " + s.ball + "; screen height " + s.view + " m."];
      if (!t.length) lines.push("No drops yet.");
      else {
        lines.push(t.length + " drop(s): " + t.map(function(d) { return f(d.h, 2) + " m in " + f(d.t, 3) + " s"; }).join("; ") + ".");
        var fit = 0, a = 0; t.forEach(function(d) { fit += d.h * d.h; a += d.h * d.t * d.t; });
        lines.push("g from the graph's slope: " + f(2 * fit / a, 2) + " m/s².");
      }
      return lines.join(" ");
    }
  },

  "screen-throw": {
    id: "throw", title: "Throw",
    about: "Grab a virtual ball with a fist, swing, open the hand to throw: it leaves with the hand's speed and angle and flies as a projectile. Results: distance, top height, the path and speed graphs, and distance-for-speed against angle (45° goes farthest).",
    suggestions: ["Which angle goes farthest?", "Put it on Mars", "Slow motion", "Explain my results"],
    params: [worldParam("t-gravity", true), slowParam("t-slow"), ballParam("t-ball"), viewParam("t-view"),
      toggleParam("mirror", "Mirror", ["mirror"], "t-mirror"), toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "t-sound")],
    actions: function() {
      return SHARED_ACTIONS("t", "screen-throw").concat([
        { key: "reset", label: "Ball back", phrases: ["reset", "ball back", "start over", "new ball"], run: function() { click("#t-reset"); } },
        { key: "reveal", label: "Revealed the mystery planet", phrases: ["reveal", "tell me the answer", "show the answer"], run: function() { click("#t-reveal"); } }
      ]);
    },
    faq: [
      { keys: ["angle|which way", "farthest|furthest|far|best"], a: "For the same speed, 45° goes farthest (when it lands at the height it started). Steeper throws go high but not far; flatter ones land quickly. Try a few and look at the angle graph in Results." },
      { keys: ["why", "curve|arc|parabola|path"], a: "The ball does two things at once: it moves across at a steady speed, and gravity pulls it down faster and faster. Together they make a curve called a parabola (Galileo, 1638)." },
      { keys: ["across|sideways|horizontal", "speed|same|change"], a: "Nothing pushes the ball sideways once it leaves your hand, so its sideways speed stays the same the whole flight: Newton's first law. Only the up-down speed changes, by g every second." },
      { keys: ["bounce|bounces"], a: "After it lands it bounces along, keeping part of its speed each time: a basketball the most, a bowling ball hardly at all." }
    ].concat(sharedFaq("throw", "Press Use camera (or Use finger or mouse). Make a fist on the ball, swing your arm and open your hand while it's moving to throw. Try steep, flat and in-between throws.")),
    state: function() {
      var s = Throw.settings, t = Throw.throws;
      var lines = ["World: " + Throw.world.label() + "; speed " + s.slow + "×; ball " + s.ball + "."];
      if (!t.length) lines.push("No throws yet.");
      else lines.push(t.length + " throw(s): " + t.map(function(x) {
        return f(x.speed, 1) + " m/s at " + Math.round(x.angle) + "° → " + (x.range != null ? f(x.range, 2) + " m" : "off screen") + ", top " + f(x.apex, 2) + " m";
      }).join("; ") + ".");
      return lines.join(" ");
    }
  },

  "screen-swing": {
    id: "swing", title: "Swing",
    about: "A virtual pendulum: grab the ball with a fist, pull it aside, open the hand to let go. Each pass through the middle is timed; after the chosen number of swings a run is saved (string length, pull angle, period T, g). Air slows it down until it stops (per ball). T² against string length L is a straight line.",
    suggestions: ["Make the string 40 cm", "Turn the air off", "Does a bigger pull swing slower?", "Explain my results"],
    params: [worldParam("s-gravity", true),
      { key: "length", label: "String length", type: "number", words: ["string", "length", "rope", "long", "short"], unit: "cm", units: { cm: 1, m: 100, mm: 0.1 }, min: 10, max: 170,
        set: function(v) { input("s-length", Math.round(v)); } },
      { key: "swings", label: "Swings to time", type: "choice", words: ["swings", "times"], options: [
        { value: "5", label: "5 swings", words: ["5 swings", "five swings"] },
        { value: "10", label: "10 swings", words: ["10 swings", "ten swings"] },
        { value: "20", label: "20 swings", words: ["20 swings", "twenty swings"] }], set: function(v) { seg("s-swings", v); } },
      slowParam("s-slow"), ballParam("s-ball"), viewParam("s-view"),
      toggleParam("air", "Air", ["air", "air resistance", "drag"], "s-air"),
      toggleParam("mirror", "Mirror", ["mirror"], "s-mirror"), toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "s-sound")],
    actions: function() {
      return SHARED_ACTIONS("s", "screen-swing").concat([
        { key: "reset", label: "Stopped the swing", phrases: ["reset", "stop", "stop the swing", "start over"], run: function() { click("#s-reset"); } },
        { key: "reveal", label: "Revealed the mystery planet", phrases: ["reveal", "tell me the answer", "show the answer"], run: function() { click("#s-reveal"); } }
      ]);
    },
    faq: [
      { keys: ["bigger|smaller|size|pull|amplitude", "swing|slower|faster|longer|change|time"], a: "Barely! Galileo noticed a pendulum takes almost the same time for big and small swings. Very big pulls (over about 20°) take a tiny bit longer: compare two runs with the same string in your table." },
      { keys: ["longer|shorter|length|string", "slow|slower|faster|time|beat"], a: "A longer string swings more slowly: T = 2π√(L/g), so 4 times the length doubles the time. Try 40 cm and 160 cm and compare." },
      { keys: ["heavy|heavier|weight|mass|bowling"], a: "The ball's weight doesn't change the beat (Huygens' law has no mass in it). A heavy ball does keep swinging longer, because the air slows it less." },
      { keys: ["stop|stops|slow down|air"], a: "Air pushes against the moving ball and takes a little energy every swing, so it gets smaller and stops. A light basketball stops fastest; turn the air off and it swings forever, like in space." },
      { keys: ["clock|clocks"], a: "Because each swing takes the same time, pendulums made the first accurate clocks: Christiaan Huygens built one in 1656." }
    ].concat(sharedFaq("swing", "Press Use camera (or Use finger or mouse). Make a fist on the ball, pull it to the side, and open your hand. The swings are timed by themselves. Then change the string length and do it again.")),
    state: function() {
      var s = Swing.settings, r = Swing.runs;
      var lines = ["World: " + Swing.world.label() + "; string " + s.lengthCm + " cm; timing " + s.swings + " swings; ball " + s.ball + "; air " + (s.air ? "on" : "off") + "."];
      if (!r.length) lines.push("No runs yet.");
      else lines.push(r.length + " run(s): " + r.map(function(x) {
        return "L " + f(x.L * 100, 0) + " cm, pulled " + Math.round(x.deg) + "°, T " + f(x.T, 3) + " s, g " + f(x.g, 2);
      }).join("; ") + ".");
      return lines.join(" ");
    }
  },

  "screen-ramp": {
    id: "ramp", title: "Ramp",
    about: "Galileo's ramp: tilt it with a fist on the raised end, open the hand to release the ball. Dots every 0.1 s show gaps growing 1:3:5:7. A rolling ball gets 5/7 of g·sinθ; on ice it slides instead; carpet can hold it still on a gentle slope. Results: acceleration, distance against t², acceleration against angle.",
    suggestions: ["Tilt it to 30° and let it go", "Switch to ice", "Why is ice faster?", "Explain my results"],
    params: [
      { key: "surface", label: "Surface", type: "choice", words: ["surface", "floor"], options: [
        { value: "ice", label: "ice", words: ["ice", "icy"] }, { value: "wood", label: "wood", words: ["wood", "wooden"] },
        { value: "carpet", label: "carpet", words: ["carpet", "rug"] }], set: function(v) { seg("r-surface", v); } },
      { key: "angle", label: "Ramp angle", type: "number", words: ["angle", "tilt", "steep", "slope", "ramp"], unit: "°", units: { "°": 1 }, min: 1, max: 80,
        set: function(v) { Ramp.setAngle(v); } },
      worldParam("r-gravity", false), slowParam("r-slow"), ballParam("r-ball"), viewParam("r-view"),
      toggleParam("mirror", "Mirror", ["mirror"], "r-mirror"), toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "r-sound")],
    actions: function() {
      return SHARED_ACTIONS("r", "screen-ramp").concat([
        { key: "release", label: "Let the ball go", phrases: ["let it go", "let go", "release", "roll", "go"], run: function() { Ramp.releaseNow(); } },
        { key: "reset", label: "Ball back to the top", phrases: ["reset", "ball back", "start over"], run: function() { click("#r-reset"); } }
      ]);
    },
    faq: [
      { keys: ["ice", "why|faster|slide|slip"], a: "Ice is too slippery for the ball to grip, so it can't roll: it slides. A rolling ball spends some of the push on spinning (it gets only 5/7 of it), but a sliding ball gets nearly all of it, so on ice it's faster." },
      { keys: ["carpet", "why|move|stuck|stay|won't"], a: "Carpet is soft and grippy: the ball sinks in a little, and on a gentle slope that's enough to hold it still. Tilt it a little more and it starts; that starting angle measures how grippy the carpet is." },
      { keys: ["1|3|5|7|odd|gaps|dots"], a: "The dots are 0.1 s apart. In equal times the ball goes 1, 3, 5, 7… times as far, because it keeps speeding up: Galileo's law of odd numbers. It means the distance grows with the time squared." },
      { keys: ["steep|steeper|angle", "faster|why|free fall"], a: "The steeper the ramp, the more of gravity pulls along it (a = g·sinθ for a slide). At 90° the ramp would be straight down: free fall. Galileo used gentle ramps to slow falling down enough to time it." },
      { keys: ["5/7|rolling|roll|spin"], a: "A rolling ball has to spin as well as move, and spinning takes energy, so only 5/7 of gravity's push speeds it up along the ramp." }
    ].concat(sharedFaq("ramp", "Press Use camera (or Use finger or mouse). Make a fist on the top end of the ramp, move your hand to tilt it, and open your hand to let the ball roll. Or just type: tilt it to 30° and let it go.")),
    state: function() {
      var s = Ramp.settings, r = Ramp.runs;
      var lines = ["Surface " + s.surface + "; ramp angle " + Math.round(Ramp.ramp.angleDeg) + "°; world " + (Ramp.world ? Ramp.world.label() : "") + "."];
      if (!r.length) lines.push("No runs yet.");
      else lines.push(r.length + " run(s): " + r.map(function(x) {
        return Math.round(x.angle) + "° on " + x.surface + (x.rolls ? "" : " (slid)") + ": " + f(x.d, 2) + " m in " + f(x.t, 2) + " s, a " + f(x.a, 2) + " m/s² (" + Math.round(x.share * 100) + "% of g·sinθ)";
      }).join("; ") + ".");
      return lines.join(" ");
    }
  },

  "screen-light": {
    id: "light", title: "Light",
    about: "A laser held in a pinch (thumb and index finger) aims at one point on a surface; its position sets the angle from the normal. Mirror: angle in = angle out. Water (n 1.33), glass (1.5), diamond (2.42), mystery material: refraction by Snell's law, partial reflection (Fresnel); from inside, past the critical angle, total internal reflection. Each placement saves a reading; n is measured.",
    suggestions: ["Aim at 45°", "Aim at 60° from under the water", "What is total internal reflection?", "Switch to diamond"],
    params: [
      { key: "material", label: "Material", type: "choice", words: ["material", "surface"], options: [
        { value: "mirror", label: "mirror", words: ["mirror"] }, { value: "water", label: "water", words: ["water"] },
        { value: "glass", label: "glass", words: ["glass"] }, { value: "diamond", label: "diamond", words: ["diamond"] },
        { value: "mystery", label: "a mystery material", words: ["mystery", "secret material", "unknown material"] }],
        set: function(v) { seg("l-material", v); } },
      { key: "angle", label: "Laser angle", type: "number", words: ["angle", "aim", "laser", "point"], unit: "°", units: { "°": 1 }, min: 0, max: 85,
        set: function(v, raw) { Light.aimAt(v, /under|below|inside|underwater|from the water|from inside/.test(String(raw).toLowerCase())); } },
      toggleParam("mirrorcam", "Camera mirror", ["mirror the camera", "camera mirror"], "l-mirror"),
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "l-sound")],
    actions: function() {
      return SHARED_ACTIONS("l", "screen-light").concat([
        { key: "reset", label: "Laser back", phrases: ["reset", "laser back", "start over"], run: function() { click("#l-reset"); } },
        { key: "reveal", label: "Revealed the mystery material", phrases: ["reveal", "tell me the answer", "show the answer"], run: function() { click("#l-reveal"); } }
      ]);
    },
    faq: [
      { keys: ["total internal|trapped|trap|fiber|fibre"], a: "When light tries to leave water (or glass) at a steep slant, it can't get out and bounces back inside completely: total internal reflection. Past about 49° for water it's trapped. Optical fibers carry light, and the internet, this way." },
      { keys: ["why", "bend|bends|refract"], a: "Light travels more slowly in water or glass than in air. When it enters at a slant, one side slows first, so the beam turns, like a cart rolling from pavement onto sand. n says how much slower: water 1.33, diamond 2.42." },
      { keys: ["diamond", "sparkle|shine|why"], a: "Diamond bends light a lot (n = 2.42), so light gets trapped inside past only 24°. It bounces around inside and comes out the top: that's the sparkle." },
      { keys: ["what is|what's|whats", "n|refractive|index"], a: "n, the refractive index, is how many times slower light goes in a material than in empty space: water 1.33, glass 1.5, diamond 2.42. You can measure it: n = sin(angle in air) ÷ sin(angle in the material)." },
      { keys: ["normal|dashed line"], a: "The normal is the dashed line straight through the surface. Angles of light are always measured from it, not from the surface." }
    ].concat(sharedFaq("light", "Press Use camera (or Use finger or mouse). Pinch the laser between thumb and finger, move it to aim at a slant, and open your fingers to save the angles. Or type: aim at 45°.")),
    state: function() {
      var r = Light.readings, m = Light.settings.material;
      var lines = ["Material: " + m + (m === "mystery" ? "" : ", n " + (Light.n() || "—")) + "."];
      if (!r.length) lines.push("No readings yet.");
      else lines.push(r.length + " reading(s): " + r.map(function(x) {
        return x.material + " from " + (x.fromAir ? "air" : "inside") + ": in " + Math.round(x.inDeg) + "° → " + (x.trapped ? "trapped" : "out " + Math.round(x.outDeg) + "°") + (x.n ? ", n " + f(x.n, 2) : "");
      }).join("; ") + ".");
      return lines.join(" ");
    }
  },

  "screen-orbit": {
    id: "orbit", title: "Orbit",
    about: "Pinch a satellite and swing it around a real planet (Earth, Moon, Mars, Jupiter), time sped up. Too slow it crashes, past escape speed it escapes, in between it orbits: an ellipse with the planet at a focus (Kepler 1), equal areas in equal times (Kepler 2), T² ∝ a³ (Kepler 3). Speeds in km/s.",
    suggestions: ["Launch at 5 km/s", "What is escape speed?", "Go to the Moon", "Why does it speed up near the planet?"],
    params: [
      { key: "planet", label: "Planet", type: "choice", words: ["planet"], options: [
        { value: "earth", label: "Earth", words: ["earth"] }, { value: "moon", label: "the Moon", words: ["moon"] },
        { value: "mars", label: "Mars", words: ["mars"] }, { value: "jupiter", label: "Jupiter", words: ["jupiter"] }],
        set: function(v) { seg("o-planet", v); } },
      { key: "launch", label: "Launch speed", type: "number", words: ["launch", "speed", "fire", "throw"], unit: "km/s", units: {}, min: 0.1, max: 70,
        set: function(v) { Orbit.launchAt(v * 1000); } },
      slowParam("o-slow"),
      toggleParam("slices", "Equal-time slices", ["slices", "areas"], "o-slices"),
      toggleParam("mirror", "Mirror", ["mirror"], "o-mirror"), toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "o-sound")],
    actions: function() {
      return SHARED_ACTIONS("o", "screen-orbit").concat([
        { key: "reset", label: "New satellite", phrases: ["reset", "new satellite", "start over"], run: function() { click("#o-reset"); } }
      ]);
    },
    faq: [
      { keys: ["escape"], a: "Escape speed is how fast something must go to leave a planet for good: 11.2 km/s from Earth's surface, 2.4 km/s from the Moon's. Farther out it's lower. Below it, gravity always pulls it back." },
      { keys: ["why", "fast|faster|speed up|speeds up", "near|close"], a: "Kepler's second law: the line from the planet to the satellite sweeps equal areas in equal times. Close in, the line is short, so the satellite has to move fast to sweep the same area." },
      { keys: ["why", "crash|crashes|fall"], a: "Everything in orbit is falling toward the planet. If it isn't going fast enough sideways, it falls in. Fast enough, and it keeps missing: Newton's cannonball idea." },
      { keys: ["ellipse|oval|shape"], a: "Orbits are ellipses, stretched circles, with the planet at one of two focus points: Kepler's first law (1609). Launch at exactly circular speed and you get a circle." },
      { keys: ["circle|circular", "speed"], a: "For a circle, launch sideways at the circular speed for that height: √(GM/r). Just above Earth that's 7.9 km/s. Launch a bit faster for an ellipse." },
      { keys: ["warp|sped up|real time|how long"], a: "Time is sped up thousands of times so an orbit takes seconds; the times in the table are real ones. A low Earth orbit really takes about 90 minutes." }
    ].concat(sharedFaq("orbit", "Press Use camera (or Use finger or mouse). Pinch thumb and finger together anywhere: the satellite jumps between them. Swing sideways and open your fingers to let go. Or type: launch at 5 km/s.")),
    state: function() {
      var r = Orbit.runs, pl = Orbit.planet();
      var lines = ["Planet: " + pl.name + " (escape speed at the surface " + f(AR.escapeSpeed(pl.GM, pl.R) / 1000, 1) + " km/s)."];
      if (!r.length) lines.push("No launches yet.");
      else lines.push(r.length + " launch(es): " + r.map(function(x) {
        return f(x.speed / 1000, 1) + " km/s at " + f(x.altitude / 1000, 0) + " km up (circle " + f(x.vCirc / 1000, 1) + ", escape " + f(x.vEsc / 1000, 1) + ") → " + x.result + (x.T ? " in " + f(x.T / 3600, 1) + " h" : "");
      }).join("; ") + ".");
      return lines.join(" ");
    }
  },
  "screen-maze": {
    id: "maze", title: "Laser maze",
    about: "AR laser maze, Part 1 (steering light). In room AR (WebXR, Android) the laser and detector stick to real walls; in side view the camera shows the room from the side and the child boxes real furniture. Four stages: 1 Mirror (law of reflection), 2 Periscope (two 45° mirrors lift the beam over real furniture), 3 Water (hit a coin at the bottom of a tank: Snell's law, n 1.33), 4 Fiber (a plastic optical fiber, core n 1.49, cladding 1.40, acceptance 30.7°, carries light round a corner by total internal reflection; bends tighter than about 23 cm leak). The detector only sees light within 20° of straight on.",
    suggestions: ["Go to the periscope stage", "Why does the coin look somewhere else?", "How does a fiber carry light?", "Why 45°?"],
    params: [
      { key: "stage", label: "Stage", type: "choice", words: ["stage", "level", "go to"], options: [
        { value: "0", label: "1 · Mirror", words: ["mirror stage", "stage 1", "first stage", "reflection"] },
        { value: "1", label: "2 · Periscope", words: ["periscope", "stage 2", "second stage", "furniture"] },
        { value: "2", label: "3 · Water", words: ["water", "tank", "coin", "stage 3", "third stage", "refraction"] },
        { value: "3", label: "4 · Fiber", words: ["fiber", "fibre", "stage 4", "fourth stage", "last stage"] }],
        set: function(v) { seg("z-stage", v); } },
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "z-sound")],
    actions: function() {
      return [
        { key: "side", label: "Started the side view", phrases: ["side view", "use the camera", "use camera", "start the camera"], run: function() { click("#z-side"); } },
        { key: "room", label: "Started room AR", phrases: ["room", "in my room", "start ar", "start in my room", "augmented reality"], run: function() { click("#z-room"); } },
        { key: "redo", label: "Started the stage again", phrases: ["start again", "start over", "redo", "reset", "restart"], run: function() { click("#z-redo"); } },
        { key: "undo", label: "Undid the last thing", phrases: ["undo", "take it back", "remove the last"], run: function() { click("#z-undo"); } },
        { key: "next", label: "Went to the next stage", phrases: ["next stage", "next level", "go on"], run: function() { if (Maze.stageIx < STAGES.length - 1) Maze.setStage(Maze.stageIx + 1); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results"], run: function() { click("#screen-maze .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#z-clear"); } }
      ];
    },
    faq: [
      { keys: ["45|right angle|corner", "why|mirror|angle"], a: "A mirror sends light out at the same angle it came in, from the normal. To turn a beam through a right angle (90°), it must come in at 45° and leave at 45°: so the mirror sits at 45° to the beam." },
      { keys: ["periscope"], a: "A periscope is two mirrors at 45°. The low one turns the beam straight up, the high one turns it on again, parallel to where it started but higher: over the furniture. Hevelius described one in 1647; submarines use them." },
      { keys: ["coin|bend|bends|refract|somewhere else|miss"], a: "Light travels slower in water, so where it goes in at a slant it bends toward the normal (Snell's law: sin in = 1.33 × sin out). If you aim straight at the coin, the bend makes you miss. The dashed line shows where the light would have gone without the water." },
      { keys: ["fiber|fibre|optical|total internal|trapped|leak"], a: "Inside the fiber the light meets the wall at a slant. Past the critical angle (70° from the wall's normal here) it can't get out and bounces back in, again and again, all the way along. It leaks if it goes in too steeply (more than 31° from the fiber's direction) or if a bend is too tight, because then it hits the outer wall too steeply. Fibers carry the internet this way." },
      { keys: ["detector|cone|why not|doesn't|does not"], a: "The detector only sees light that comes in nearly straight at it, within 20°, like looking down a tube. The faint cone shows where light has to come from." },
      { keys: ["ar|room|android|ipad|iphone"], a: "Room AR needs Chrome on an Android phone or tablet with ARCore: then the laser sticks to your real walls and the beam stops on them. On an iPad, iPhone or laptop, use the side view: point the camera at the room and box the furniture on the picture." }
    ].concat(sharedFaq("maze", "Pick Start in my room (AR) or Side view. Stick the laser on a wall, put the detector where the laser can't see it, then steer the beam with mirrors (stage 1 and 2), through water (stage 3) or in a fiber (stage 4).")),
    state: function() {
      var st = STAGES[Maze.stageIx], res = Maze.res;
      var lines = ["Stage " + (Maze.stageIx + 1) + " (" + st.name + "), " + (Maze.mode || "not started") + ". Step: " + Maze.step() + ".",
        "Mirrors: " + Maze.world.mirrors.length + ". Beam: " + (!res ? "no laser yet" : res.reached ? "reaches the detector" : res.end.type) + "."];
      if (res) res.events.forEach(function(e) {
        if (e.type === "mirror") lines.push("Mirror: in " + Math.round(e.inDeg) + "°, out " + Math.round(e.outDeg) + "°.");
        if (e.type === "refract") lines.push("Refraction: in " + Math.round(e.inDeg) + "°, out " + Math.round(e.outDeg) + "° (n " + e.n1 + " → " + e.n2 + ").");
        if (e.type === "fiber") lines.push("Fiber: entry " + Math.round(e.entryDeg) + "° (accepts ≤ " + e.acceptDeg.toFixed(1) + "°), tightest bend " + f(e.minR * 100, 0) + " cm (needs ≥ " + f(e.needR * 100, 0) + " cm), " + (e.guided ? "carries the light" : "leaks (" + e.reason + ")") + ".");
      });
      lines.push("Solved: " + (STAGES.filter(function(s) { return Maze.solved[s.id]; }).map(function(s) { return s.name; }).join(", ") || "none") + ".");
      return lines.join(" ");
    }
  },

  "screen-lens": {
    id: "lens", title: "Lens bench",
    about: "Lens bench: the child boxes a real object in the camera picture, then puts up to four thin lenses on a straight bench between the object and the eye (object 30 cm, 60 cm, 1 m or 5 m away). Lenses: convex +5, +10, +25, +50 cm; concave −10, −25 cm. A round view on the picture shows the object as the eye would see it: zoomed by the apparent magnification (compared with no lenses, M = L ÷ B from the ray matrix), flipped when upside down, blurred when the eye can't focus (it focuses from 25 cm to far away). Presets: magnifying glass, microscope (30×), Kepler's telescope (about −11×), Galileo's telescope (about 5.5×). Five challenges, each needing a sharp picture: bigger with one lens, upside down, smaller, bigger and upright with two lenses, 10× or more.",
    suggestions: ["Make Kepler's telescope", "Why is it upside down?", "Why is it blurry?", "Add a +10 cm lens", "How does a telescope work?"],
    params: [
      { key: "dist", label: "Distance to the object", type: "choice", words: ["distance", "far", "away", "bench"], options: [
        { value: "0.3", label: "30 cm", words: ["30 cm", "30 centimetres", "30 centimeters"] },
        { value: "0.6", label: "60 cm", words: ["60 cm", "60 centimetres", "60 centimeters"] },
        { value: "1", label: "1 m", words: ["1 m", "one metre", "one meter", "1 metre", "1 meter"] },
        { value: "5", label: "5 m", words: ["5 m", "five metres", "five meters", "5 metres", "5 meters", "across the room"] }],
        set: function(v) { seg("g-dist", v); } },
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "g-sound")],
    actions: function() {
      var lensAct = function(key, label, words) {
        return { key: "add-" + key, label: "Added a " + label + " lens", phrases: words, run: function() { click('#g-tray [data-key="' + key + '"]'); } };
      };
      var presetAct = function(id, label, words) {
        return { key: "preset-" + id, label: "Set up " + label, phrases: words, run: function() { click('#g-presets [data-preset="' + id + '"]'); } };
      };
      return [
        { key: "go", label: "Started the camera", phrases: ["start the camera", "start", "use the camera"], run: function() { click("#g-go"); } },
        lensAct("p5", "+5 cm", ["add a +5", "add a 5 cm", "strong lens", "add an eyepiece"]),
        lensAct("p10", "+10 cm", ["add a +10", "add a 10 cm", "add a magnifying glass", "add a convex lens", "add a lens"]),
        lensAct("p25", "+25 cm", ["add a +25", "add a 25 cm", "reading glasses"]),
        lensAct("p50", "+50 cm", ["add a +50", "add a 50 cm", "weak lens"]),
        lensAct("n10", "−10 cm", ["add a -10", "add a −10", "add a concave lens", "concave"]),
        lensAct("n25", "−25 cm", ["add a -25", "add a −25", "short sight glasses"]),
        presetAct("magnifier", "a magnifying glass", ["magnifying glass", "magnifier"]),
        presetAct("microscope", "a microscope", ["microscope"]),
        presetAct("kepler", "Kepler's telescope", ["kepler", "kepler's telescope", "astronomical telescope"]),
        presetAct("galileo", "Galileo's telescope", ["galileo", "galileo's telescope", "make a telescope", "build a telescope"]),
        { key: "none", label: "Took all the lenses off", phrases: ["no lenses", "remove all", "clear the lenses", "take the lenses off"], run: function() { click("#g-clearlens"); } },
        { key: "pick", label: "Picking a new object", phrases: ["pick something else", "new object", "pick another", "choose something"], run: function() { click("#g-pick"); } },
        { key: "save", label: "Saved this view", phrases: ["save", "save this view", "take a picture", "snapshot"], run: function() { click("#g-save"); } },
        { key: "freeze", label: "Froze the picture", phrases: ["freeze", "pause the picture", "live picture", "unfreeze"], run: function() { click("#g-freeze"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results"], run: function() { click("#screen-lens .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#g-clear"); } }
      ];
    },
    faq: [
      { keys: ["upside down|flip|inverted|turned over"], a: "A convex lens further from the object than its focal length brings the light from the top of the object down to the bottom of the image, and from the bottom up to the top: the light rays cross. That makes a real image, upside down. Kepler's telescope and a microscope both show things upside down for this reason." },
      { keys: ["blur|blurry|fuzzy|not sharp|out of focus|focus"], a: "Your eye can only focus on light that seems to come from somewhere between 25 cm away and far away. If the lenses make the image closer than 25 cm, or bring the light to a point behind your eye, it looks blurry. Slide a lens slowly until the picture goes sharp: that's focusing, like turning the knob on binoculars." },
      { keys: ["telescope"], a: "A telescope has a weak front lens (long focal length) that makes a small image of something far away, and a strong eyepiece (short focal length) that you use as a magnifying glass to look at that image. It magnifies about f_front ÷ f_eyepiece: 50 cm ÷ 5 cm = 10×. Galileo used a concave eyepiece (upright); Kepler a convex one (upside down)." },
      { keys: ["microscope"], a: "A microscope has a strong lens very close to the object. It makes a big real image further along, and the eyepiece magnifies that image again. The two magnifications multiply: 5× then 6× is 30×." },
      { keys: ["magnifying|magnifier"], a: "Hold a convex lens closer to the object than its focal length (less than 10 cm for the +10 cm lens). The light comes out as if from a bigger image behind the object, the right way up: a virtual image." },
      { keys: ["concave|smaller|diverging"], a: "A concave lens is thinner in the middle. It spreads light out, so it makes a smaller, upright virtual image. Glasses for short-sighted people are concave." },
      { keys: ["virtual|real image"], a: "A real image is where the light really comes together: you could catch it on paper. A virtual image is where the light only seems to come from: you can see it through the lens, but paper there would stay dark." },
      { keys: ["focal length|focal point|what is f|dioptre|diopter"], a: "The focal length f is how far behind a convex lens parallel light comes to a point (the blue F dots on the bench). A short focal length is a strong lens. Its power in dioptres is 1 ÷ f in metres: +10 cm is 10 D." }
    ].concat(sharedFaq("lens", "Start the camera, then drag a box around something in the picture. Add lenses from the tray and drag them along the bench at the bottom (or use ◀ ▶). The round view shows how it looks through the lenses. Try the famous setups: magnifying glass, microscope and telescopes.")),
    state: function() {
      var v = Lenses.v, L = Lenses.L();
      var lines = ["Object " + L + " m from the eye. " + (Lenses.mode ? (Lenses.picking ? "Picking an object." : "Object picked.") : "Camera not started.")];
      if (Lenses.lenses.length) lines.push("Lenses: " + AR.sortLenses(Lenses.lenses).map(function(l) { return (l.f > 0 ? "+" : "") + Math.round(l.f * 100) + " cm at " + Math.round(l.x * 100) + " cm from the object"; }).join("; ") + ".");
      else lines.push("No lenses.");
      if (v) lines.push("It looks " + f(Math.abs(v.M), 2) + "× " + (v.upright ? "upright" : "upside down") + ", " + (v.sharp ? "sharp" : "blurry (" + v.reason + ")") + ". Images: " +
        (v.images.map(function(im) { return isFinite(im.x) ? (im.real ? "real" : "virtual") + " at " + Math.round(im.x * 100) + " cm, " + f(im.m, 2) + "× tall" : "at infinity"; }).join("; ") || "none") + ".");
      lines.push("Challenges done: " + (AR.LENS_CHALLENGES.filter(function(c) { return Lenses.solved[c.id]; }).map(function(c) { return c.text; }).join(", ") || "none") + ".");
      return lines.join(" ");
    }
  },

  "screen-planets": {
    id: "planets", title: "Solar system walk",
    about: "Solar system walk: the solar system to scale. In AR (WebXR, Android) the Sun goes on a real table and the child walks to the planets; without AR a map from above, drag to walk. Scales: Room (1 AU = 50 cm, Neptune 15 m), Garden (1 AU = 2 m, Neptune 60 m), Park (1 AU = 10 m, Neptune 300 m). Layouts: in a line, or where they really are today (circular orbits from J2000 mean longitudes); time can run at 1 year per minute, 10 s or 1 s. To scale in the Garden the Sun is 19 mm (a grape) and Earth 0.17 mm (a speck of dust), so 'Bigger' draws planets enlarged. At each planet: real distance, light time, year, speed, size to scale. Results: planets visited, T² ÷ a³ = 1 (Kepler's third law).",
    suggestions: ["Use the garden scale", "Where are the planets today?", "Why are the planets so tiny?", "How long does sunlight take to reach Neptune?", "Make time go faster"],
    params: [
      { key: "scale", label: "Scale", type: "choice", words: ["scale", "size", "model"], options: [
        { value: "room", label: "Room (Earth 50 cm from the Sun)", words: ["room", "small", "indoors", "inside"] },
        { value: "garden", label: "Garden (Earth 2 m from the Sun)", words: ["garden", "playground", "yard", "medium"] },
        { value: "park", label: "Park (Earth 10 m from the Sun)", words: ["park", "street", "big", "large", "field"] }],
        set: function(v) { seg("w-scale", v); } },
      { key: "layout", label: "Layout", type: "choice", words: ["layout", "line", "today", "real positions"], options: [
        { value: "line", label: "in a line", words: ["in a line", "line them up", "a line", "planet walk"] },
        { value: "today", label: "where they are today", words: ["today", "real positions", "where they are", "right now"] }],
        set: function(v) { seg("w-layout", v); } },
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "w-sound")],
    actions: function() {
      return [
        { key: "room", label: "Started AR", phrases: ["start ar", "in my room", "in my garden", "augmented reality", "start in my room"], run: function() { click("#w-room"); } },
        { key: "plan", label: "Opened the map from above", phrases: ["map", "from above", "no ar", "plan view"], run: function() { click("#w-plan"); } },
        { key: "time", label: "Changed how fast time goes", phrases: ["faster", "speed up", "make time go faster", "time faster", "slow down", "stop time"], run: function() { click("#w-time"); } },
        { key: "big", label: "Switched the planet sizes", phrases: ["bigger", "true size", "real size", "to scale sizes", "make them bigger"], run: function() { click("#w-big"); } },
        { key: "sun", label: "Moving the Sun", phrases: ["move the sun", "put the sun", "place the sun"], run: function() { click("#w-moveSun"); } },
        { key: "turn", label: "Turned the line", phrases: ["turn the line", "rotate", "turn it"], run: function() { click("#w-turn"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results"], run: function() { click("#screen-planets .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#w-clear"); } }
      ];
    },
    faq: [
      { keys: ["tiny|small|see|invisible|so little"], a: "Space is mostly empty. If Earth is 2 m from the Sun, the Sun is only the size of a grape and Earth a speck of dust, 0.17 mm across. That's why 'Bigger' draws the planets larger than to scale: true size, you couldn't see them." },
      { keys: ["light|sunlight", "long|take|takes|how far"], a: "Light from the Sun takes 8 minutes 19 seconds to reach Earth, 43 minutes to Jupiter and about 4 hours 10 minutes to Neptune. So we always see the Sun as it was 8 minutes ago." },
      { keys: ["slower|faster|speed|why do", "outer|far|further|inner|planets"], a: "The Sun's gravity gets weaker further out (Newton: 1 ÷ r²), so outer planets move more slowly, and they have a much longer way round too. Mercury goes at 48 km/s and takes 88 days; Neptune at 5 km/s takes 165 years. Kepler found the rule: year² = distance³." },
      { keys: ["pluto"], a: "Pluto is a dwarf planet, out past Neptune: about 39 times Earth's distance on average (78 m in the Garden model). It was called a planet from 1930 to 2006." },
      { keys: ["books|pictures|posters|drawn|why not"], a: "Pictures in books squash the distances and blow up the sizes, or the planets wouldn't fit on the page. This walk keeps the distances true, so you can feel how far apart they are." },
      { keys: ["today|real|where are"], a: "In 'Today' each planet sits at its real angle round the Sun for today's date (worked out from where it was on 1 January 2000 and how long its year is). Speed up time to watch them go round." },
      { keys: ["ar|android|ipad|iphone|garden|outside"], a: "Walking with AR needs Chrome on an Android phone or tablet with ARCore: the phone knows where you are as you walk. Outdoors, walk slowly and keep the camera pointing at the ground ahead. On an iPad, iPhone or laptop, use the map from above and drag to walk." }
    ].concat(sharedFaq("planets", "Start in AR and tap a real table or the floor to put the Sun there, or open the map from above. Then walk to the planets, one by one: a green ring shows the next one. Each visit shows how far it really is and how long its year is.")),
    state: function() {
      var sc = Planets.scale(), n = AR.SOLAR_PLANETS.filter(function(p) { return Planets.visited[p.id]; });
      var lines = [sc.name + " scale (1 AU = " + sc.auM + " m), " + Planets.settings.layout + " layout, " + (Planets.mode || "not started") + ".",
        "You are " + f(Math.hypot(Planets.you[0], Planets.you[1]), 1) + " m from the Sun; walked " + f(Planets.walked, 1) + " m.",
        "Visited: " + (n.map(function(p) { return p.name; }).join(", ") || "none") + "."];
      return lines.join(" ");
    }
  },

  "screen-arch": {
    id: "arch", title: "Archimedes' tombstone",
    about: "Archimedes' tombstone (volumes, maths; AR on a table). A glass cone, sphere and cylinder with the same radius r (4, 5 or 6 cm; the cylinder and cone 2r tall). With r = 5 cm: cone 262 mL, sphere 524 mL, cylinder 785 mL: 1 : 2 : 3. Part 1 (Cones): guess, then fill the cone at its tap and pour it into the cylinder: it takes 3. Part 2 (Sphere): it takes 1½; half the second sphere is left. Part 3 (Splash): fill the cylinder to the brim, lower a solid ball of the same size in (its own volume spills over), lift it out, pour what's left (a third) into the cone: exactly full. So cylinder = sphere + cone, the carving on Archimedes' grave. On the screen drag to look round; in AR (Android Chrome) they stand on a real table.",
    suggestions: ["Why does it take 3 cones?", "Fill the cone", "Pour it in", "Go to the splash", "What did Archimedes put on his grave?"],
    params: [
      { key: "part", label: "Part", type: "choice", words: ["part", "go to", "show"], options: [
        { value: "cones", label: "part ① (cones)", words: ["part 1", "cones", "the cone part"] },
        { value: "sphere", label: "part ② (sphere)", words: ["part 2", "sphere part", "spheres"] },
        { value: "splash", label: "part ③ (splash)", words: ["part 3", "splash", "the ball", "eureka"] }],
        set: function(v) { seg("a-part", v); } },
      { key: "size", label: "Size", type: "choice", words: ["size", "smaller", "bigger"], options: [
        { value: "S", label: "small (r 4 cm)", words: ["small", "smaller", "4 cm"] }, { value: "M", label: "medium (r 5 cm)", words: ["medium", "5 cm"] },
        { value: "L", label: "large (r 6 cm)", words: ["large", "bigger", "big", "6 cm"] }],
        set: function(v) { seg("a-size", v); } },
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "a-sound")],
    actions: function() {
      return [
        { key: "room", label: "Started AR", phrases: ["start ar", "on my table", "augmented reality", "put them on the table"], run: function() { click("#a-room"); } },
        { key: "plan", label: "Started on the screen", phrases: ["on the screen", "no ar", "start"], run: function() { click("#a-plan"); } },
        { key: "fill", label: "Filling it at the tap", phrases: ["fill the cone", "fill the sphere", "fill it", "fill up", "turn on the tap"], run: function() { click("#a-fill"); } },
        { key: "pour", label: "Pouring it in", phrases: ["pour it in", "pour", "pour into the cylinder"], run: function() { click("#a-pour"); } },
        { key: "step", label: "Next step of the splash", phrases: ["drop the ball", "lower the ball", "lift it out", "next step", "fill to the brim"], run: function() { seg("a-part", "splash"); click("#a-step"); } },
        { key: "empty", label: "Emptied it", phrases: ["empty", "empty it", "start again", "reset"], run: function() { click("#a-empty"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results"], run: function() { click("#screen-arch .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#a-clear"); } }
      ];
    },
    faq: [
      { keys: ["why", "3|three|third|cone"], a: "A cone is pointy: near the tip there's hardly any room, and most of the cylinder's corners are left empty. Slice them both thinly: each cone slice is smaller, and adding them all up gives exactly a third (Eudoxus proved it, about 370 BC). So 3 cones fill the cylinder." },
      { keys: ["why", "sphere|ball|1½|one and a half|two thirds"], a: "The sphere fills the middle of the cylinder but leaves room at the top and bottom corners. Archimedes proved the sphere holds exactly two thirds of the cylinder: so 1½ spheres fill it, and the room the sphere leaves is one cone's worth." },
      { keys: ["grave|tomb|tombstone|cicero"], a: "Archimedes asked for a sphere inside a cylinder on his grave, with the ratio 2 : 3, his favourite discovery. He was killed in 212 BC when the Romans took Syracuse. About 137 years later, in 75 BC, Cicero found the overgrown tomb by spotting the sphere and cylinder carving." },
      { keys: ["eureka|bath|crown|spill|splash|overflow"], a: "When you lower something into a full container, it pushes out exactly its own volume of water. The story (told by Vitruvius) is that Archimedes noticed his bath overflow, shouted 'Eureka!' and ran home, and then used the idea to check that the king's crown was pure gold. Here the ball spills exactly its own volume: can you work out how much, from its radius?" },
      { keys: ["formula|volume|how much|ml|millilitre"], a: "Work them out from the yellow marks (r the radius, h the height; here h = 2r). Cylinder: π r² × h. Cone: a third of that, ⅓ π r² × h. Sphere: 4⁄3 π r³. Use centimetres: 1 cm³ is 1 mL. Type your answers in Results and press Check. Whatever the size, cone : sphere : cylinder comes out 1 : 2 : 3." },
      { keys: ["size|bigger|smaller|any size"], a: "Change the size in Settings: the amounts change (they grow with r³: twice the radius holds 8 times as much), but it always takes 3 cones and 1½ spheres. The ratio 1 : 2 : 3 doesn't depend on the size." },
      { keys: ["ar|android|ipad|iphone|table"], a: "AR needs Chrome on an Android phone or tablet with ARCore: tap a table to stand them there, then walk round them. On other devices it's on the screen: drag to look round, pinch (or ctrl + scroll) to zoom; a plain scroll moves to the next experiment." }
    ].concat(sharedFaq("arch", "Start on the screen or in AR. In part ① make a guess, then fill the cone at its tap (🚰) and pour it into the cylinder (🫗) until it's full. Part ② does the same with the sphere. In part ③ the big button walks you through the splash.").filter(function(e) {
      return !/planet|Moon|Jupiter|how fast things speed up/.test(e.a || "");
    })),
    state: function() {
      var A = Arch, s = A.settings, c = A.V.cylinder;
      return "Part " + s.part + ", " + (A.mode || "not started") + ", r = " + Math.round(A.r() * 100) + " cm. Cylinder holds " + Math.round(c.vol * 1e6) + " of " + Math.round(c.cap * 1e6) + " mL. Cones poured " + A.poured.cones.toFixed(2) + ", spheres poured " + A.poured.sphere.toFixed(2) + ". Guesses: " + JSON.stringify(A.guess) + ". Tries: " + A.tries.map(function(t) { return t.part + " guessed " + t.guess + " took " + t.took.toFixed(2); }).join("; ") + ". Done: " + A.checks().filter(function(c) { return c.ok; }).map(function(c) { return c.text; }).join("; ") + ".";
    }
  },

  "screen-body": {
    id: "body", title: "Inside your body",
    about: "Inside your body (biology, on the camera). The camera tracks the person (MediaPipe Pose on the device; for the hand, MediaPipe Hands) and draws, on them and moving with them, either the organs or the skeleton of the part they choose: head (brain as its parts: frontal, parietal and temporal lobes of the cerebrum, corpus callosum, cerebellum, midbrain, pons, medulla oblongata, pituitary gland; eyeball, iris and pupil, optic nerves; frontal and maxillary sinuses; tongue, salivary glands, voice box; cochlea and semicircular canals; spinal cord / skull, jaw, teeth, neck bones), chest (lungs as five lobes, three right and two left, with the bronchi; heart as right and left atria and ventricles with the aorta, pulmonary artery and veins, venae cavae and coronary arteries; windpipe, voice box, food pipe, thymus, diaphragm, thyroid / ribs, breastbone, collarbones, back bones, shoulder blades), belly (liver right and left lobes, gallbladder and bile duct; stomach fundus, body, antrum, pylorus; duodenum, jejunum, ileum; cecum, ascending, transverse, descending and sigmoid colon, rectum, appendix; pancreas head, body, tail; kidneys, renal pelvis, ureters, adrenal glands; spleen, bladder, abdominal aorta, inferior vena cava / lower back bones, pelvis, sacrum), arm (deltoid, biceps, brachialis, triceps, brachioradialis, forearm flexors and extensors; brachial, radial and ulnar arteries; arm veins; ulnar, median and radial nerves / humerus, radius, ulna), hand (finger tendons, thumb and little-finger muscles, lumbricals, radial and ulnar arteries and the palmar arch, median and ulnar nerves / all 27 bones: 8 carpals, 5 metacarpals, 14 phalanges) and leg (quadriceps as rectus femoris, vastus lateralis and vastus medialis; sartorius, adductors, hamstrings, tibialis anterior, gastrocnemius and soleus; femoral artery, great saphenous vein, sciatic and femoral nerves / femur, kneecap, tibia, fibula, foot bones). Each organ shows one name until it is tapped; then all its parts are named, the rest dims, and the card lists its parts to jump between. Tap anything for what it does and a fact. Positions are a typical adult's, scaled to the person: close, not exact. Challenges: find your heart; see brain and skull; guess then count the hand's 27 bones; bend your arm and watch the biceps bulge; find the femur; tap 10 things. Without a tracker, an outline shows where to stand.",
    suggestions: ["Show my skeleton", "Show my heart", "How many bones are in my hand?", "Show my belly", "What does the liver do?"],
    params: [
      { key: "part", label: "Part", type: "choice", words: ["part", "show", "go to", "my"], options: [
        { value: "head", label: "head", words: ["head", "brain", "skull", "face"] },
        { value: "chest", label: "chest", words: ["chest", "heart", "lungs", "ribs"] },
        { value: "belly", label: "belly", words: ["belly", "tummy", "stomach", "abdomen", "liver", "intestines", "pelvis"] },
        { value: "arm", label: "arm", words: ["arm", "elbow", "biceps"] },
        { value: "hand", label: "hand", words: ["hand", "fingers", "wrist"] },
        { value: "leg", label: "leg", words: ["leg", "knee", "thigh", "femur"] }],
        set: function(v) { Body.setPart(v); } },
      { key: "view", label: "View", type: "choice", words: ["show", "view", "see"], options: [
        { value: "organs", label: "organs", words: ["organs", "inside", "muscles", "insides"] },
        { value: "skeleton", label: "skeleton", words: ["skeleton", "bones", "x-ray", "xray"] }],
        set: function(v) { seg("b-view", v); } },
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "b-sound"),
      toggleParam("back", "Back camera", ["back camera", "rear camera", "friend"], "b-backcam")],
    actions: function() {
      return [
        { key: "go", label: "Started the camera", phrases: ["start the camera", "start", "camera on", "turn on the camera"], run: function() { click("#b-go"); } },
        { key: "names", label: "Switched the names", phrases: ["show names", "hide names", "labels", "names"], run: function() { click("#b-names"); } },
        { key: "freeze", label: "Froze the picture", phrases: ["freeze", "pause", "hold still", "unfreeze"], run: function() { click("#b-freeze"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results"], run: function() { click("#screen-body .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#b-clear"); } }
      ];
    },
    faq: [
      { keys: ["how many", "bone"], a: "An adult has 206 bones. Each hand has 27 (8 in the wrist, 5 in the palm, 14 in the fingers) and each foot 26, so more than half of them are in your hands and feet. A baby has about 300, and some join together as it grows." },
      { keys: ["brain", "parts|cerebellum|medulla|lobe"], a: "Choose 🧠 Head and Organs, then tap the brain. Its parts get their names: the cerebrum's frontal, parietal and temporal lobes, the corpus callosum joining its halves, the cerebellum (balance), and the brainstem: midbrain, pons and medulla oblongata (heartbeat and breathing). The card lists them all to jump between." },
      { keys: ["where", "heart"], a: "Your heart is in the middle of your chest, tipped a little to your left, between your lungs and behind your breastbone. It's about the size of your fist." },
      { keys: ["accurate|exact|real|really|x-ray|xray"], a: "It isn't a real X-ray: the camera can't see inside you. The tracker finds your shoulders, hips, joints and face, and the app places a typical adult's organs and bones between them, scaled to you. So they're in about the right place, but everyone is a little different inside." },
      { keys: ["biceps|muscle|bend"], a: "Choose Arm and Muscles, then bend your elbow: the biceps gets shorter and fatter as it pulls your forearm up. Straighten it and the triceps on the back does the pulling. Muscles can only pull, so they work in pairs." },
      { keys: ["longest|biggest|strongest", "bone"], a: "The femur, your thigh bone: about a quarter of your height. Choose Leg and Skeleton and tap it." },
      { keys: ["smallest", "bone"], a: "The stirrup (stapes), in your middle ear: about 3 mm long. It's too small to show here." },
      { keys: ["biggest|largest", "organ"], a: "Your skin is the biggest organ of all. Inside, the biggest is the liver, about 1.5 kg, on your right under your ribs." },
      { keys: ["privacy|video|upload|safe"], a: "The camera picture is analysed on this device and never uploaded. Only the tracker's program and model are downloaded, once." }
    ].concat(sharedFaq("body", "Start the camera and stand back so it can see you (for the hand, hold it up close). Choose a part with the button on the left of the toolbar, then Organs or Skeleton. Tap anything to learn about it. 🏷 shows or hides the names, ⏸ freezes the picture.")),
    state: function() {
      var B = Body, s = B.settings;
      return "Part " + s.part + ", view " + s.view + ", " + (B.mode ? (B.guided ? "no body tracked yet (showing the outline)" : "tracking") : "not started") + ". Tapped: " + Object.keys(B.tapped).join(", ") + ". Hand-bone guess: " + B.guess + ". Done: " + Object.keys(B.done).join(", ") + ".";
    }
  },

  "screen-history": {
    id: "history", title: "Your place through time",
    about: "Your place through time (history and geography). A world map (OpenStreetMap). 📍 finds where you are (the browser asks); or search for any place by name (OpenStreetMap's search) or type a position like 48.86, 2.29; or tap a famous place (Rome, Giza, Machu Picchu, New York, Delhi, Kyoto, Edinburgh, Sydney); or tap anywhere to investigate that place. The location is rounded to about 100 m before being looked up. The panel investigates three questions, each by predicting first: (1) How old is the oldest building or place nearby? Evidence: Wikidata things with a founding date within 2 km (10 or 50 km if few), oldest first, with how far and which way; a year slider shows what was standing in any year, on the map. (2) Was this place under an ice sheet 20,000 years ago, in the last Ice Age? Evidence: approximate outlines of the big ice sheets (Laurentide and Cordilleran, Greenland, Scandinavian and British–Irish, Alpine, Patagonian, Antarctic); otherwise cold tundra and steppe with mammoths; the sea 120 m lower. (3) Where was this land 250 million years ago (Pangaea)? Evidence: the GPlates plate model (Merdith et al. 2021) at 66, 150, 250 and 400 million years ago, on a map of the continents then, with the latitude and climate band. Also, as pictures and charts: the story of the town (its Wikipedia summary and picture, and its 'History of …' article); a timeline in pictures of the places nearby, coloured by era (ancient, medieval, early modern, industrial and modern, recent), each opening its picture and story; how many people lived there (Wikidata census counts, a chart; a bigger area if the town has few); the land (two 20 km cross-sections of the hills and valleys from Open-Meteo heights, and the rock underneath from Macrostrat, with its age on a bar of Earth's history); the climate then and now (predict first: monthly temperature and rain for 1950 and last year, ERA5); a map of the Ice Age ice sheets; old pictures from Wikimedia Commons dated before 1960 (pictures of places ranked first); nearby Wikipedia articles. The map can show streets, hills and valleys (OpenTopoMap) or satellite (Esri). On the map itself: a ⏳ time machine (a slider at the bottom with ▶ play): photo pins appear in the year each place was built and vanish when it was destroyed, with a card for each change; the map turns sepia further back; an estimate of how many people lived here; old photos as 📷 markers where they were taken, near that year; at 20,000 years ago the ice sheets are drawn on the map; at 66–400 million years ago the map becomes the continents then, with the land marked. Places close together spread into a small ring with lines to where they are; a big bunch is one pin with a count (tap it to zoom in). Under the time bar: jump buttons (🦕 deep time, 🧊 Ice Age, 🏛 history = when the oldest place was standing, today); ← → keys step through time. Tapping a pin opens its picture, era and story. Tools (labelled buttons on the left): 📏 slice the land (tap two points: the height along the line), 🪨 rock probe (tap: the rock there and its age), ⛰ the map type. Six missions on the map, in a mission card (top right) with progress dots; the control each mission needs glows; when one is done the card shows the result and a Next mission button; a wrong guess shows a hint in the card. The side panel starts closed (it is for reading the whole story). Missions: tap the pin you think is oldest (years hidden until then); drag back until one place is left; slice the land; probe the rock; travel to the Ice Age; travel to 66 million years ago. 📷 Look through time: the camera with a time slider (today back through the centuries, then 20,000 years ago and 66 to 400 million years ago): what was standing nearby in that year (labels in their direction on phones with a compass, at the user's own location), the Ice Age (ice or tundra), deep time, and an old picture faded over the live view. Scientists: Agassiz (ice ages, 1840), Wegener (continental drift, 1912), Libby (radiocarbon dating, 1949).",
    suggestions: ["Take me to where I am", "How do we know where the continents were?", "What was here in the Ice Age?", "How do we know how old things are?", "Look through time"],
    params: [],
    actions: function() {
      return [
        { key: "locate", label: "Finding where you are", phrases: ["where am i", "take me to where i am", "my location", "find me"], run: function() { Hist.locate(); } },
        { key: "search", label: "Searching for the place", phrases: ["go to", "take me to", "search for", "fly to", "travel to"], run: function(text) {
          // "take me to Rome": search for the words after it (not "take me to where I am").
          var m = /(?:go to|take me to|search for|fly to|travel to)\s+(.+)$/i.exec(text || ""), q = m && m[1].replace(/[?.!]+$/, "").trim();
          if (q && !/^(where i am|my location|me|here)$/i.test(q)) { document.getElementById("y-q").value = q; Hist.search(q); }
        } },
        { key: "camera", label: "Looking through time", phrases: ["look through time", "camera", "open the camera", "time travel"], run: function() { Hist.openCam(); } },
        { key: "play", label: "Playing history on the map", phrases: ["play history", "play", "watch it grow", "show me history"], run: function() { Hist.play(); } },
        { key: "iceage", label: "Travelling to the Ice Age", phrases: ["ice age", "20,000 years", "go to the ice age"], run: function() { Hist.setTime(Hist.stopsTM().findIndex(function(s) { return s.kind === "ice"; })); } },
        { key: "dinos", label: "Travelling to the dinosaurs", phrases: ["dinosaurs", "66 million", "deep time"], run: function() { Hist.setTime(Hist.stopsTM().findIndex(function(s) { return s.ma === 66; })); } },
        { key: "nextmission", label: "Next mission", phrases: ["next mission", "next", "skip mission"], run: function() { if (Hist._result) Hist.nextMission(); else Hist.skipMission(); } },
        { key: "today", label: "Back to today", phrases: ["back to today", "today", "now"], run: function() { Hist.setTime(0); } },
        { key: "slice", label: "Slicing the land: tap two points", phrases: ["slice", "cross-section", "cross section", "hills and valleys"], run: function() { Hist.setTool("slice"); } },
        { key: "rockprobe", label: "Rock probe: tap the map", phrases: ["rock probe", "what rock", "rock is"], run: function() { Hist.setTool("rock"); } },
        { key: "panel", label: "Opened the place", phrases: ["show the place", "results", "your place", "open the panel"], run: function() { click("#screen-history .open-results"); } }
      ];
    },
    faq: [
      { keys: ["continent|continents|pangaea|plates|deep time", "how|know|where"], a: "Some rocks contain tiny magnetic minerals that line up with the Earth's magnetic field as the rock forms, like frozen compasses. They show how far from the pole the rock was then. Put together with the ages of the sea floor and matching fossils on different continents, scientists can rewind the plates; the GPlates model does that, and the app asks it where your place was." },
      { keys: ["ice age|ice|glacier|mammoth"], a: "About 20,000 years ago, ice sheets up to 3 km thick covered Canada, the northern USA, Scandinavia, most of Britain and Ireland, and the Alps. The sea was about 120 m lower, because so much water was frozen. South of the ice was cold grassland with mammoths, woolly rhinos and reindeer. The ice melted between about 19,000 and 10,000 years ago." },
      { keys: ["how", "old|date|dating|know when"], a: "For buildings and towns: written records, and features like building styles. For older things: radiocarbon dating (Willard Libby, 1949): living things take in a little carbon-14, which halves every 5,730 years after they die, so what's left in old wood, bone or charcoal tells its age. For rocks, other radioactive clocks that last billions of years." },
      { keys: ["wrong|missing|accurate|nothing|not there"], a: "The places come from Wikidata, which people edit: if something near you isn't there, or has no founding date, it won't show. The Ice Age outlines are approximate, and old pictures are sometimes placed only roughly. Check the evidence links." },
      { keys: ["rock|rocks|geology|stone|ground"], a: "The rock under a place comes from geological maps (Macrostrat). Each layer has an age: the app shows it on a bar of Earth's history. Loose sand, clay and gravel on top are usually from the Ice Ages, the last 2.6 million years; solid rock below can be hundreds of millions of years old." },
      { keys: ["climate|warmer|temperature|weather"], a: "The climate section compares a year in 1950 with last year, at this spot, from ERA5: weather records from stations, ships, balloons and satellites, rebuilt by computer for every place on Earth. One year can be unusual, but across the whole Earth it's about 1.3 °C warmer than in the 1800s." },
      { keys: ["privacy|location|safe|track"], a: "📍 asks your browser where you are. The place is rounded to about 100 m and sent to Wikipedia, Wikidata, Wikimedia Commons, OpenStreetMap, Open-Meteo, Macrostrat and GPlates to look things up. This app doesn't save it." }
    ].concat(sharedFaq("history", "Tap 📍 to go to where you are, or tap anywhere on the map. In the panel, predict each answer first, then look at the evidence: the oldest things nearby (with a year slider), the Ice Age, and deep time. 📷 Look through time opens the camera with a time slider.")),
    state: function() {
      var P = Hist.place, d = Hist.data;
      return P ? "Place: " + (P.name || "") + " (" + P.qlat + ", " + P.qlon + ", " + (P.mine ? "the user's location" : "chosen on the map") + "). Things found: " + (d.items ? d.items.length + " within " + P.km + " km, oldest " + (d.items[0] ? d.items[0].name + " " + d.items[0].start : "none") : "loading") + ". Ice: " + (d.ice && d.ice.ice ? d.ice.ice.name : "no ice sheet") + ". Predictions: " + JSON.stringify(Hist.preds) + "." : "No place chosen yet.";
    }
  },

  "screen-logic": {
    id: "logic", title: "Build an adder",
    about: "Build an adder (computers, logic gates, hand tracking). A tray of parts on the left: switch (1 or 0), lamp, NOT, AND, OR, XOR, NAND and a full-adder block. Pinch a part (thumb and finger on the camera, MediaPipe hand tracker; or press with a finger or the mouse) and drop it on the bench. Pinch an output pin (the right side of a switch or gate) and pull a wire to an input pin (left side of a gate, or a lamp); pinch a wired input to pull the wire off or move it. An output can feed many inputs; an input takes one wire. Loops are refused. Pinch a switch to flip it. Signals move one gate delay at a time (slow motion in settings), shown as light along the wires; each lamp fills in its own truth table as the switches are tried (🔢 Try every row flips up to 3 switches through every row for you, counting in binary), and once every row is tried it names the function (AND, OR, XOR, NAND, NOR, NOT, sum, carry). Before you pinch, whatever an open hand is over is highlighted with what a pinch would do. ↶ Undo (Ctrl+Z). Drop a part on the 🗑 to put it away. Gates: AND on only when both inputs are on; OR when either; XOR when exactly one; NOT the opposite; NAND off only when both are on. A full adder is 5 gates: sum = (A XOR B) XOR C, carry = (A AND B) OR ((A XOR B) AND C). Three investigations, each predict → method → build → graph → conclusion → lab report: (1) Can switches and gates add numbers? build a half adder (XOR sum, AND carry) and a full adder, try every row (answer: yes, but 1 + 1 = 10 needs a second lamp, a carry); (2) Does adding longer numbers take longer? drop 1 to 4 bits (each: switches A and B, a full adder, a sum lamp; one extra lamp on the newest bit's carry out shows the answer's top digit; under each sum lamp is what it's worth: 1, 2, 4, 8, 16), wire each carry out (left pin) to the next bit's carry in (right pin), and time the longest carry (every A on, B off, flip B0 on; or ⚡ Longest carry): 2 gate delays per bit (2, 4, 6, 8), which is why real chips use carry-lookahead; (3) Can one kind of gate do the job of all the others? only NAND: NOT from 1 NAND (both inputs joined), AND from 2, OR from 3 (De Morgan). Scientists: Boole (1854), Sheffer (1913, Peirce 1880), Shannon (1937), Stibitz (1937, the Model K kitchen adder).",
    suggestions: ["What does XOR do?", "Show me a half adder", "Why is 1 + 1 = 10?", "What is a gate delay?", "How do I make a wire?"],
    params: [
      { key: "question", label: "Question", type: "choice", words: ["investigate", "question", "try", "do"], options: [
        { value: "adder", label: "can switches and gates add numbers?", words: ["add numbers", "can gates add", "half adder question"] },
        { value: "ripple", label: "does adding longer numbers take longer?", words: ["longer", "ripple", "carry take", "gate delay question"] },
        { value: "nand", label: "can one kind of gate make all the others?", words: ["nand only", "one kind of gate", "universal"] }],
        set: function(v) { Logic.choose(v); } },
      toggleParam("slow", "Slow motion", ["slow motion", "slow", "slow down"], "lg-slow"),
      toggleParam("tables", "Truth tables", ["truth tables", "tables"], "lg-tables"),
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "lg-sound")],
    actions: function() {
      return [
        { key: "build", label: "Built it on the bench", phrases: ["show me", "build", "make"], run: function(text) {
          var q = String(text || "").toLowerCase().replace(/.*\b(show me|build|make)\b( an?| the| some)?/, "").replace(/[?.!]/g, "").trim();
          if (q && Logic.build(q)) return;
          if (q) Logic.toast("I can build: an AND, OR, XOR, NOT or NAND gate, a half adder, a full adder, or a 1 to 4-bit adder", "warn");
        } },
        { key: "count", label: "Trying every row", phrases: ["try every row", "every row", "every combination", "all combinations", "count through"], run: function() { Logic.countAll(); } },
        { key: "carry", label: "Started the longest carry", phrases: ["longest carry", "ripple the carry", "worst case"], run: function() { Logic.longestCarry(); } },
        { key: "undo", label: "Undone", phrases: ["undo", "take it back", "go back one"], run: function() { click("#lg-undo"); } },
        { key: "clearbench", label: "Cleared the bench", phrases: ["clear the bench", "clear bench", "tidy", "start over"], run: function() { click("#lg-clear"); } },
        { key: "method", label: "Showed the method", phrases: ["show the method", "method", "the plan", "fair test"], run: function() { click("#lg-method-show"); } },
        { key: "new", label: "New question", phrases: ["new question", "another question"], run: function() { click("#lg-new"); } },
        { key: "copy", label: "Copied the report", phrases: ["copy the report", "lab report", "copy report"], run: function() { click("#lg-copy"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "see results", "graph"], run: function() { click("#screen-logic .open-results"); } }
      ];
    },
    faq: [
      { keys: ["xor"], a: "XOR (exclusive or) is on when exactly one of its inputs is on, and off when both are the same. It's the ones digit when you add two bits: 0 + 1 = 1, but 1 + 1 = 10, whose ones digit is 0." },
      { keys: ["1 + 1|1+1|10|binary|two"], a: "Binary has only the digits 0 and 1, so it counts 0, 1, 10, 11, 100… 10 in binary means one two and no ones: 2. So 1 + 1 = 10: write 0, carry 1, just like 9 + 1 = 10 in ordinary numbers. That carry needs its own lamp." },
      { keys: ["gate delay|delay|slow|ripple"], a: "A gate takes a moment to answer when its inputs change: a gate delay (about 10 trillionths of a second in a real chip; a third of a second here in slow motion). In a chain of adders each carry waits for the one before it, so the longest carry takes 2 gate delays per bit." },
      { keys: ["wire|connect|pin"], a: "Pinch the pin on the right of a switch or gate (its output) and pull: a wire follows your hand. Let go near an input pin (the left of a gate, or a lamp) and it connects; it turns green when it will. One output can feed many inputs. Pinch an input to pull its wire off." },
      { keys: ["and|or|not", "gate|what|do"], a: "AND is on only when both inputs are on. OR is on when either (or both) is on. NOT is the opposite of its one input. NAND is NOT AND: off only when both are on. Each lamp's truth table shows what its circuit does." },
      { keys: ["half adder|full adder|adder"], a: "A half adder adds two bits: XOR gives the sum, AND the carry. A full adder adds three (two bits and a carry coming in): sum = (A XOR B) XOR C, carry = (A AND B) OR ((A XOR B) AND C). Chain full adders, each carry out into the next carry in, and you can add numbers as long as you like." },
      { keys: ["loop|memory|flip flop|clock"], a: "This bench refuses loops so that every circuit settles. A loop, a gate's output fed back into itself, can remember a bit: that's how memory (flip-flops) works, and it needs a clock to keep it in step. That's a different experiment." },
      { keys: ["transistor|real|chip|computer"], a: "Real gates are made of transistors, switches with no moving parts: a phone's chip has billions. Two transistors make a NOT, four a NAND. Your full adder is about 28 transistors; a 64-bit adder in a real chip uses thousands, with carry-lookahead so it doesn't have to wait for the ripple." }
    ].concat(sharedFaq("logic", "Choose a question on the start screen (or just build) and whether to use your hand on the camera or a finger. Predict, read the method, then pinch parts from the tray on the left, pull wires between pins, and flip the switches. Each lamp fills in its truth table; Results has the graph, conclusion and a lab report.")),
    state: function() {
      var inv = Logic.inv, c = Logic.c;
      return "Building with " + (Logic.mode || Logic.settings.by) + ". On the bench: " + (c.parts.length ? c.parts.map(function(p) { return p.kind === "IN" ? "switch " + p.label + "=" + p.on : p.kind === "OUT" ? "lamp " + p.label : p.kind; }).join(", ") + "; " + c.wires.length + " wires" : "nothing") + ". Lamps: " + Logic.made.map(function(m) { return m.lamp + " = " + m.expr + " (" + (m.fn || "?") + ")"; }).join("; ") + ". Last settle: " + Logic.lastTicks + " gate delays. " + (inv ? "Investigating: " + inv.def.q + ", stage " + inv.stage + ", prediction " + inv.pred + (inv.report ? ". Result: " + inv.report.result : "") : "No question chosen") + ".";
    }
  },

  "screen-molecule": {
    id: "molecule", title: "Build a molecule",
    about: "Build a molecule (chemistry, hand tracking). A tray of atoms on the left: H (makes 1 bond), C (4), N (3), O (2), Cl (1). Pinch an atom with thumb and finger on the camera (MediaPipe hand tracker), or press with a finger or the mouse, carry it to another atom and let go: if both have room they bond (single bond). Dashed stubs with green dots show an atom's empty bond slots; purple dot pairs are lone pairs (outer electrons not in a bond: N 1, O 2, Cl 3). Pinch a bond to cycle single → double → triple (if both atoms have room). Pull an end atom far away to break its bond. Pinch empty space near a molecule and move to turn it. Before you pinch, whatever an open hand (or the mouse) is over is highlighted with what a pinch would do; over the tray it says how many outer electrons and bonds the atom has. A held atom snaps to the nearest empty slot (dashed stub) with a green bond preview. ↶ Undo (Ctrl+Z) takes back the last change. While investigating, the question box says what to build next and its recipe (e.g. NH₃: 1 N + 3 H), and a finished molecule the question doesn't need is pointed out. Drop a molecule on the 🗑 to put it away. A finished molecule (every atom full) is named from a library of about 30 (water, methane, ammonia, carbon dioxide, ethane, ethene, ethyne, methanol, ethanol vs dimethyl ether as isomers, HCN, formaldehyde, the chloromethanes, hydrazine, propane, formic and acetic acid, urea, H2, O2, N2, Cl2, HCl, H2O2, HOCl), shows its shape (VSEPR: linear, trigonal planar, tetrahedral, trigonal pyramidal, bent) and its key angle on the model, and turns slowly. The model's angles: 4 domains 109.5°, with 1 lone pair 107°, with 2 lone pairs 104.5°; 3 domains 120°; 2 domains 180°. Results compare them with angles measured in real molecules (microwave spectroscopy, electron diffraction): water 104.5°, ammonia 106.7°, methane 109.5°, ethene H–C–C 121.3°, ethane 111.2°. Three investigations, each predict → method → build → graph → conclusion → copyable lab report: (1) Do lone pairs squeeze the bonds? build methane, ammonia, water (answer: more lone pairs, smaller angle); (2) Do double and triple bonds change the shape? build ethane, ethene, ethyne (wider angles: 109.5°, 120°, 180°); (3) How many bonds does each kind of atom make? finish molecules containing H, C, N, O and Cl (bonds = 8 − outer electrons; H 1). Or just build freely. Scientists: Kekulé (valence, 1858), van 't Hoff (tetrahedral carbon, 1874), Lewis (shared electron pairs, 1916), Gillespie and Nyholm (VSEPR, 1957). Limits: only these five elements, no rings, no charged ions.",
    suggestions: ["Why is water bent?", "Show me methane", "What is a lone pair?", "How do I make a double bond?", "Why does carbon make 4 bonds?"],
    params: [
      { key: "question", label: "Question", type: "choice", words: ["investigate", "question", "try", "do"], options: [
        { value: "lone", label: "do lone pairs squeeze the bonds?", words: ["lone pair", "lone pairs", "squeeze", "water bent"] },
        { value: "double", label: "do double and triple bonds change the shape?", words: ["double", "triple", "ethene", "ethyne", "flat"] },
        { value: "valence", label: "how many bonds does each atom make?", words: ["how many bonds", "valence", "bonds each"] }],
        set: function(v) { Mol.choose(v); } },
      toggleParam("lone", "Show lone pairs", ["lone pairs", "lone-pair dots"], "mol-lone"),
      toggleParam("spin", "Turning", ["spin", "turning", "rotate"], "mol-spin"),
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "mol-sound")],
    actions: function() {
      return [
        { key: "build", label: "Built it on the bench", phrases: ["show me", "build", "make"], run: function(text) {
          var q = String(text || "").toLowerCase().replace(/.*\b(show me|build|make)\b( an?| the| some)?/, "").replace(/[?.!]/g, "").trim();
          if (q && Mol.build(q, 0.45 + 0.1 * Math.random(), 0.5)) return;
          if (q) Mol.toast("I don't know " + q + ": try water, methane, ammonia, ethene…", "warn");
        } },
        { key: "undo", label: "Undone", phrases: ["undo", "take it back", "go back one"], run: function() { click("#mol-undo"); } },
        { key: "clearbench", label: "Cleared the bench", phrases: ["clear the bench", "clear bench", "tidy", "start over"], run: function() { click("#mol-clear"); } },
        { key: "method", label: "Showed the method", phrases: ["show the method", "method", "the plan", "fair test"], run: function() { click("#mol-method-show"); } },
        { key: "new", label: "New question", phrases: ["new question", "another question"], run: function() { click("#mol-new"); } },
        { key: "copy", label: "Copied the report", phrases: ["copy the report", "lab report", "copy report"], run: function() { click("#mol-copy"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "see results", "graph"], run: function() { click("#screen-molecule .open-results"); } }
      ];
    },
    faq: [
      { keys: ["water", "bent|angle|shape|straight"], a: "Oxygen has 4 pairs of electrons around it in water: 2 bonds to hydrogen and 2 lone pairs. They spread out like the corners of a tetrahedron, but the lone pairs are fatter and push harder, squeezing the H–O–H angle from 109.5° to 104.5°. So water is bent, with its oxygen end slightly negative: that's why water molecules stick together." },
      { keys: ["lone pair|lone pairs|purple"], a: "A lone pair is two outer electrons that aren't in a bond. Nitrogen has 5 outer electrons: 3 go into bonds and 2 stay as 1 lone pair. Oxygen has 2 lone pairs, chlorine 3. They take up room like bonds do, and push even harder." },
      { keys: ["double|triple", "bond|make|how"], a: "Pinch (or press) the middle of a bond: it becomes double, then triple, as long as both atoms still have room. Pinch again when they're full and it goes back to single. Try two oxygens: O=O is the oxygen you breathe." },
      { keys: ["carbon|nitrogen|oxygen|hydrogen|chlorine", "4|four|bonds|how many|why"], a: "Atoms share electrons until their outer shell holds 8 (hydrogen: 2). Carbon has 4 outer electrons so it needs 4 more: 4 bonds. Nitrogen has 5: 3 bonds. Oxygen 6: 2 bonds. Chlorine 7: 1 bond. Hydrogen has 1 and needs 1. Lewis worked this out in 1916." },
      { keys: ["break|remove|take off|pull"], a: "Pinch an end atom (one joined by a single bond to the rest) and pull it well away: the bond breaks and the atom comes off in your hand. To put a whole molecule away, drop it on the 🗑." },
      { keys: ["ring|benzene|salt|ion|sulfur|phosphorus"], a: "This bench keeps to five elements (H, C, N, O, Cl), chains and branches but no rings, and no charged ions, so the bonding rule stays simple. Rings like benzene and ions like those in salt need more ideas." },
      { keys: ["isomer|ethanol|ether"], a: "Isomers have the same atoms joined differently. C₂H₆O can be ethanol (the alcohol in drinks: the O has an H) or dimethyl ether (a gas: the O sits between the two carbons). Build both and see the names change." },
      { keys: ["measured|real|how do we know|spectroscopy"], a: "Chemists measure real bond angles by shining microwaves through a gas (molecules spin at rates that depend on their shape) or by bouncing electrons or X-rays off them. Those are the 'measured' angles in Results; your model comes from the electron-pair rule alone." }
    ].concat(sharedFaq("molecule", "Choose a question on the start screen (or just build) and whether to use your hand on the camera or a finger. Predict, read the method, then pinch atoms from the tray on the left and bring them together. Finished molecules get their name, shape and angle; Results has the graph, conclusion and a lab report.")),
    state: function() {
      var inv = Mol.inv;
      return "Building with " + (Mol.mode || Mol.settings.by) + ". On the bench: " + (Mol.frags.length ? Mol.frags.map(function(f) { return f.done ? (f.done.e ? f.done.e.name : f.done.key) + " (finished)" : f.mol.atoms.join("") + " (unfinished)"; }).join(", ") : "nothing") + ". Built: " + Mol.built.map(function(r) { return r.name || r.key; }).join(", ") + ". " + (inv ? "Investigating: " + inv.def.q + ", stage " + inv.stage + ", prediction " + inv.pred + (inv.report ? ". Result: " + inv.report.result : "") : "No question chosen") + ".";
    }
  },
  "screen-colour": {
    id: "colour", title: "Colours of light",
    about: "Colours of light (physics: light and colour; camera). A crosshair in the middle reads the colour under it live (the average of a 9 × 9 pixel patch), with its name and the rainbow colour it looks like (its dominant wavelength, from the CIE 1931 chart: the line from white through the colour to the chart's edge). Tap anywhere on the picture to measure a colour: its light wave is drawn from the spot, magnified 50,000 times (650 nm red → 3.25 cm; 450 nm blue → 2.25 cm), with its frequency, and it's marked on a rainbow strip along the bottom (380 to 700 nm). Pinks, purples and magentas have no wavelength (they're a mix of red and blue light, the rainbow's two ends): they go in a 'not in the rainbow' box. Greys, whites and blacks have no main colour. 💡 Mix lights (a dock button): three spotlights, red, green and blue, overlapping on a dark disc (additive: red + green = yellow, all three = white); slide each one's brightness on the left (0 to 100%), drag a light to move it; 'your mix' swatch. Three investigations, each predict → method → trials → graph → conclusion → copyable lab report: (1) Is every colour in the rainbow? tap 6 colourful things of different colours (greys and repeats not counted); answer: no if any are pink, purple or magenta. (2) Can red, green and blue light make any colour? tap a thing, then mix it with the three lights by eye and press ✓ Looks the same (the camera checks: a difference ΔE of 20 or less counts, otherwise it says which light is too much or too little) or ✗ Can't; 4 things. (3) Does mixing inks work like mixing light? two highlighters crossed on white paper: tap the paper, then ink 1, ink 2 and the crossing, for 2 pairs; the app compares the crossing with two rules: adding the inks' light, or each ink letting through only part of the light (filters: multiply, relative to the paper); answer: inks take light away (yellow + blue → green). Scientists: Newton (prism, 1672), Young (three sensors, wavelength, 1802), Maxwell (first colour photograph, 1861), Wright and Guild (colour matching, CIE 1931). Cameras adjust to the room's light (white balance).",
    suggestions: ["Why isn't pink in the rainbow?", "How do three lights make yellow?", "Why does yellow and blue paint make green?", "How long is a light wave?", "What's a nanometre?"],
    params: [
      { key: "question", label: "Question", type: "choice", words: ["investigate", "question", "try", "do"], options: [
        { value: "rainbow", label: "is every colour in the rainbow?", words: ["rainbow", "every colour", "wavelength"] },
        { value: "mix", label: "can red, green and blue light make any colour?", words: ["red green blue", "rgb", "three lights", "mix light", "any colour"] },
        { value: "paint", label: "does mixing inks work like mixing light?", words: ["ink", "inks", "paint", "highlighter", "highlighters"] }],
        set: function(v) { Hue.choose(v); } },
      toggleParam("waves", "Magnified waves", ["waves", "magnified waves"], "cl-waves")],
    actions: function() {
      return [
        { key: "mixer", label: "Three lights", phrases: ["mix lights", "mixer", "three lights", "spotlights", "simulate"], run: function() { Hue.setMixer(!Hue.mixer); } },
        { key: "look", label: "Looking", phrases: ["just look", "look around", "start the camera"], run: function() { Hue.choose("look"); } },
        { key: "method", label: "Showed the method", phrases: ["show the method", "method", "the plan", "fair test"], run: function() { click("#cl-method-show"); } },
        { key: "new", label: "New question", phrases: ["new question", "start again", "another question"], run: function() { click("#cl-new"); } },
        { key: "copy", label: "Copied the report", phrases: ["copy the report", "lab report", "copy report"], run: function() { click("#cl-copy"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "see results", "graph"], run: function() { click("#screen-colour .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#cl-clear"); } }
      ];
    },
    faq: [
      { keys: ["pink|purple|magenta", "rainbow|why|wavelength"], a: "A rainbow has every single wavelength of light, violet to red. Pink, purple and magenta are a mix of the two ends, red and blue, with little green in between: no single wavelength looks like that. Your brain makes these colours from what your three kinds of colour sensor tell it. Newton joined the rainbow's ends into a circle to fit purple in." },
      { keys: ["yellow", "light|lights|red|green|three"], a: "Your eye has sensors for red, green and blue. Yellow light sets off the red and green ones together, so red light plus green light looks exactly the same to you: yellow. All three lights together look white. Every screen makes its colours this way, from tiny red, green and blue dots." },
      { keys: ["paint|ink|highlighter|crayon", "green|mix|why"], a: "Inks and paints take light away. Yellow ink soaks up blue light and lets red and green bounce back; blue ink soaks up red. Where both are, only green gets past both, so you see green. With lights it's the other way: yellow light and blue light add up to white. Try it in the third question." },
      { keys: ["nanometre|nanometer|nm"], a: "A nanometre is a millionth of a millimetre. Light's waves are 400 (violet) to 700 (red) nanometres long: about a hundred of them fit across the thickness of a hair. The app draws them 50,000 times bigger, so a red wave is about 3 cm." },
      { keys: ["how long|wave|wavelength|frequency", "light"], a: "Red light's waves are about 650 nm long, green 530 nm, blue 450 nm. Light travels 300,000 km a second, so about 460 to 670 million million waves pass each second (460 to 670 terahertz)." },
      { keys: ["camera|wrong|different|white balance"], a: "Cameras adjust colours to the room's light (white balance) and brightness, so the same thing can read a little differently under another lamp. Compare things in the same light, close up, tapping the middle of each, not a shiny spot." }
    ].concat(sharedFaq("colour", "Choose a question on the start screen (or just look). Make your prediction, read the method, then point the camera and tap colours; 💡 Mix lights shows three spotlights you can mix. Your graph and conclusion appear in Results, with a lab report to copy.")),
    state: function() {
      var S = Hue, inv = S.inv;
      return "Camera " + (S.mode || "off") + ". " + (S.live0 ? "Under the crosshair: " + S.live0.name + (S.live0.nm ? " (" + Math.round(S.live0.nm) + " nm)" : "") + ". " : "") + (S.mixer ? "Lights at red " + Math.round(100 * S.levels[0]) + "%, green " + Math.round(100 * S.levels[1]) + "%, blue " + Math.round(100 * S.levels[2]) + "%. " : "") + (inv ? "Investigating: " + inv.def.q + ", stage " + inv.stage + ", prediction " + inv.pred + ", trials " + inv.trials.length + (inv.report ? ". Result: " + inv.report.result : "") : "No question chosen.") + " Done: " + S.reports.map(function(r) { return r.id + " (" + r.verdict + ")"; }).join(", ") + ".";
    }
  },

  "screen-sound": {
    id: "sound", title: "See your sound",
    about: "See your sound (physics: sound waves; microphone and camera). The microphone hears you (automatic volume, echo cancelling and noise suppression off). The body tracker (MediaPipe Pose, on the device) finds the mouth and ears; your head's width (ear to ear, 15 cm by default, in settings) sets a life-size scale. From the mouth, rings one wavelength apart move outward, slowed down to 35 cm/s (real sound is about 1000 times faster); a gold bracket marks one wave and its length (or says it's longer than the screen). Along the bottom, the wave itself over 20 ms, drawn at a fixed height scale so louder is taller and higher has more waves, with one wave's time marked. Pitch: McLeod's method, 70 Hz to 3 kHz, shown in hertz and as a note (A4 = 440 Hz). A note held steady (within 3%) for half a second (a quarter for taps, 0.35 s for tubes) is measured and a ring fills round the mouth. Wavelength = speed of sound ÷ frequency; speed = 331.3 + 0.606 × temperature (343 m/s at 20 °C; temperature in settings). Three investigations, each predict → method → trials → graph → conclusion → copyable lab report: (1) Does a louder sound change the pitch? tap a glass or mug (or pluck a string) softly, medium, hard, hard, medium, soft; a different note from the first (more than 1.5 semitones) or a tap not louder/quieter than the other loudnesses isn't counted; result: pitch change in % and cents (under 2% = the same), and how many times taller the hard waves were (answer: the pitch stays the same). (2) Does a higher note make shorter waves? at least 5 different notes (not within 0.7 semitone of one already done), lowest to highest at least 8 semitones apart; graph wavelength vs pitch with the curve v/f (answer: shorter; pitch × wavelength = speed of sound for every note). (3) Does a shorter tube make a higher note? drinking straws closed at the bottom (tape or a fingertip), blown across the top, or bottles with water; after each note type the air length in cm; at least 4 lengths, longest at least 1.5 times the shortest; fit 1/f against length: the slope gives the speed of sound (v = 4 ÷ slope) and the intercept the end correction (about 0.6 × radius) (answer: shorter, higher; e.g. a 20 cm straw about 430 Hz). No straws? 🧪 Simulated straws (a dock button, in the tube question or just listening): a pan pipe of 5 straws (24, 18, 14, 10, 7 cm, 6 mm wide, taped at the bottom) beside a cm ruler; drag a straw's top to cut it (3 to 30 cm, half-cm steps), tap it to blow: you hear its note (f = v ÷ 4(L + 0.6 × radius)) through the speaker, the air inside is drawn swinging as a quarter wave (still at the taped bottom, most at the open top), rings come from its top to the same scale (the wave is 4 times the straw), and the note is measured like a real one with its length filled in (marked 🧪 simulated). The report says simulated straws give the built-in speed straight back, so only real straws test the rule. Or just listen: each held note is listed with its wavelength. Loudness in dB is relative to the microphone's loudest (dBFS), not a sound meter. Scientists: Mersenne (1636), Newton (1687) and Laplace (1816), Daniel Bernoulli (1762) and Rayleigh (1877).",
    suggestions: ["Why do higher notes have shorter waves?", "How do I make a straw sing?", "What is a hertz?", "Why doesn't tapping harder change the note?", "How long is the wave of my voice?"],
    params: [
      { key: "question", label: "Question", type: "choice", words: ["investigate", "question", "try", "do"], options: [
        { value: "loud", label: "does a louder sound change the pitch?", words: ["louder", "loud", "loudness", "tap", "glass"] },
        { value: "pitch", label: "does a higher note make shorter waves?", words: ["higher note", "shorter waves", "wavelength", "sing", "whistle"] },
        { value: "tube", label: "does a shorter tube make a higher note?", words: ["tube", "straw", "straws", "bottle", "pipe", "speed of sound"] }],
        set: function(v) { Wave.choose(v); } },
      toggleParam("rings", "Wave rings", ["rings", "wave rings"], "sd-rings")],
    actions: function() {
      return [
        { key: "sim", label: "Simulated straws", phrases: ["simulate", "simulated straws", "simulation", "virtual straws", "pan pipe", "no straws"], run: function() { Wave.setSim(!Wave.sim); } },
        { key: "listen", label: "Listening", phrases: ["just listen", "listen", "start listening"], run: function() { Wave.choose("listen"); } },
        { key: "method", label: "Showed the method", phrases: ["show the method", "method", "the plan", "fair test"], run: function() { click("#sd-method-show"); } },
        { key: "new", label: "New question", phrases: ["new question", "start again", "another question"], run: function() { click("#sd-new"); } },
        { key: "copy", label: "Copied the report", phrases: ["copy the report", "lab report", "copy report"], run: function() { click("#sd-copy"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results", "graph"], run: function() { click("#screen-sound .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#sd-clear"); } }
      ];
    },
    faq: [
      { keys: ["hertz|hz|frequency"], a: "A hertz is one wave a second. A note of 440 Hz (the A orchestras tune to) pushes the air back and forth 440 times every second. Men's speaking voices are around 100 to 150 Hz, women's and children's 200 to 300 Hz, a whistle 1000 to 3000 Hz." },
      { keys: ["shorter|higher|wavelength|long", "wave"], a: "Every sound goes through air at the same speed, about 343 m/s. A higher note sends more waves each second, so each must be shorter: wavelength = 343 ÷ frequency. 343 Hz has waves 1 m long; 1000 Hz, 34 cm; a low voice at 110 Hz, about 3 m." },
      { keys: ["straw|tube|bottle|pipe", "how|sing|blow|work|make"], a: "Close the bottom of a straw with tape (or press it on a fingertip), hold the top just under your lower lip and blow gently across it, not into it. With a bottle, blow across the top of the neck. Shorter straws, or more water in the bottle, give higher notes. Then measure the air's length with a ruler." },
      { keys: ["louder|harder|loud|tap", "pitch|note|change|same"], a: "Loudness is how far the air is pushed (the wave's height); pitch is how often (the frequency). A glass rings at a note set by its size, shape and the water in it, so tapping harder makes taller waves but the same note. Try it: that's the first question." },
      { keys: ["speed of sound|how fast|343"], a: "About 343 m/s in air at 20 °C (1235 km/h), a little faster in warm air (331 + 0.6 × °C). It's about 4 times faster in water and 15 times faster in steel. In the tube question you measure it yourself from your straws: speed = 4 × length × frequency." },
      { keys: ["not counted|didn't count|doesn't count|rejected"], a: "A note isn't counted when it would spoil the fair test: in the loudness question, a different note from your first (probably a different glass or spot) or a tap that isn't louder or softer than it should be; in the pitch question, a note you've already done." },
      { keys: ["life-size|life size|scale|real size|rings"], a: "The rings are drawn one real wavelength apart: the app measures the width of your head (ear to ear, 15 cm unless you change it in settings) to know how many pixels make a centimetre. A whistle's waves (about 15 to 30 cm) fit on the screen; a voice's are longer than you are tall." }
    ].concat(sharedFaq("sound", "Choose a question on the start screen (or just listen) and whether to use the camera. Make your prediction, read the method, then sing, whistle, tap or blow: hold a note steady and a ring fills round your mouth as it's measured. Your graph and conclusion appear in Results, with a lab report to copy.")),
    state: function() {
      var S = Wave, inv = S.inv, c = S.cur;
      return "Using " + (S.mode || S.settings.by) + (S.micOK ? ", microphone on" : ", microphone off") + ". " + (c && c.f ? "Hearing " + Math.round(c.f) + " Hz now. " : "") + (inv ? "Investigating: " + inv.def.q + ", stage " + inv.stage + ", prediction " + inv.pred + ", trials " + inv.trials.length + (inv.report ? ". Result: " + inv.report.result : "") : "No question chosen; notes heard: " + S.free.map(function(t) { return Math.round(t.f) + " Hz"; }).join(", ")) + ". Done: " + S.reports.map(function(r) { return r.id + " (" + r.verdict + ")"; }).join(", ") + ".";
    }
  },

  "screen-react": {
    id: "react", title: "Reaction time: an investigation",
    about: "Reaction time, run as an investigation (biology). A virtual metre ruler hangs with its 0 cm mark between the finger and thumb; after a random wait (1.2 to 3.5 s) it drops like a real one (d = ½gt²), and the person catches it: by tapping the screen or pressing space (most exact), or by pinching (camera and MediaPipe hand tracker; the pinch moment is found between frames, minus the camera's delay where the browser reports it). Reaction time = √(2d/g): 20 cm → 0.20 s. Four questions: Is hearing faster than seeing? (A seeing it drop, B hearing a click with the ruler hidden); Does choosing slow you down? (A catch every drop, B green only: it turns green or red as it drops, red must be let fall; Donders 1868); Is your usual hand faster? (A usual hand, B other hand); Does thinking about something else slow you down? (A just watching, B counting backwards in 3s out loud). Steps: choose a question; predict (A faster, B faster, about the same) and say why; read the method (what changes, what's measured, what's kept the same: same ruler and catching, random wait, conditions alternate A B B A so practice and tiredness affect both); 3 practice drops (not counted); 5, 10 or 15 trials of each (default 10). Too soon or fell through: not counted, that trial again. Results: a dot graph of every trial with each condition's average (white line) and spread (±1 standard deviation), the averages, the difference, and whether it's clear (more than twice its standard error) or too close to call; the conclusion against the prediction; where the time went (eye or ear, nerves, brain, nerves to the hand at 60 m/s over 0.6 × height, muscles); the science; a fair-test note; a copyable lab report. Typical simple reaction times: 0.15 to 0.30 s.",
    suggestions: ["How do I make it a fair test?", "What does 'too close to call' mean?", "Is hearing faster than seeing?", "Why do we alternate A and B?", "What's a good reaction time?"],
    params: [
      { key: "question", label: "Question", type: "choice", words: ["investigate", "question", "try", "do"], options: [
        { value: "hearsee", label: "is hearing faster than seeing?", words: ["hearing", "hear", "seeing", "sound", "ears"] },
        { value: "choice", label: "does choosing slow you down?", words: ["choosing", "choice", "green", "decide", "decision"] },
        { value: "hands", label: "is your usual hand faster?", words: ["hand", "hands", "other hand", "left", "right"] },
        { value: "distract", label: "does thinking about something else slow you down?", words: ["distract", "distraction", "counting", "busy", "thinking"] }],
        set: function(v) { Reflex.choose(v); } },
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "q-sound")],
    actions: function() {
      return [
        { key: "method", label: "Showed the method", phrases: ["show the method", "method", "the plan", "fair test"], run: function() { click("#q-method-show"); } },
        { key: "new", label: "New question", phrases: ["new question", "start again", "another question"], run: function() { click("#q-new"); } },
        { key: "copy", label: "Copied the report", phrases: ["copy the report", "lab report", "copy report"], run: function() { click("#q-copy"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results", "graph"], run: function() { click("#screen-react .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#q-clear"); } }
      ];
    },
    faq: [
      { keys: ["fair"], a: "A fair test changes only one thing (here, the condition: A or B) and keeps everything else the same: the same ruler, the same way of catching, the same random wait so you can't guess, and the same hand unless that's what you're testing. Taking A and B in turns (A B B A) means practice and getting tired affect both equally." },
      { keys: ["close to call|uncertainty|clear|standard error|significant"], a: "Your times wobble from try to try. The app works out how much the difference between the two averages would wobble just by chance (its standard error). If the difference is more than twice that, it's clear: very unlikely to be luck. If not, it's too close to call, and more trials could tell." },
      { keys: ["why", "alternate|turns|abba|order"], a: "If you did all 10 of A first, then all 10 of B, B would have more practice (faster) but also more tiredness (slower). Taking them in turns, A B B A, spreads practice and tiredness evenly, so the comparison is fair." },
      { keys: ["hear|hearing|sound|ear", "faster|quicker|see|seeing"], a: "For most people hearing is a little faster: the ear turns sound into a nerve signal in a few milliseconds, while the eye's retina takes about 20 to 40 ms. But investigate it: your own results are what count." },
      { keys: ["good|normal|average|typical", "reaction|time"], a: "Most people catch the ruler in 0.15 to 0.30 s (about 11 to 45 cm). Sprinters can't react faster than 0.1 s: quicker than that counts as a false start." },
      { keys: ["practice", "drop|count|why"], a: "The first few tries are usually slower while you get used to it. The 3 practice drops aren't counted, so they don't make the first condition look slower." },
      { keys: ["how", "ruler|work|measure|distance"], a: "Falling things speed up steadily (Galileo): distance = ½ × 9.81 × time². So from how far the ruler fell before you caught it, the app works out the time: 20 cm means 0.20 s." }
    ].concat(sharedFaq("react", "Choose a question on the start screen and how to catch (tapping or pinching). Make your prediction, read the method, then catch the ruler: 3 practice drops, then 10 trials of each condition, A and B in turns. Your graph, averages and conclusion appear in Results, with a lab report to copy.")),
    state: function() {
      var Q = Reflex, inv = Q.inv;
      return "Catching by " + (Q.mode || Q.settings.by) + ". " + (inv ? "Investigating: " + inv.def.q + ", stage " + inv.stage + ", prediction " + inv.pred + ", trials " + inv.trials.length + " of " + inv.order.length + (inv.report ? ". Result: " + inv.report.result : "") : "No question chosen yet") + ". Done: " + Q.reports.map(function(r) { return r.id + " (" + r.verdict + ")"; }).join(", ") + ".";
    }
  },

  "screen-pulse": {
    id: "pulse", title: "Your heart and breath",
    about: "Your heart and breath (biology, on the camera). The body tracker (MediaPipe Pose, on the device) finds the face and shoulders. Heart: each heartbeat pushes blood into the skin, which soaks up green light, so the face darkens by about 1 part in 200 at each beat. The app averages the colour of the forehead and cheeks (shown as green dashed boxes) 30 times a second, cleans it with POS (Wang et al. 2017, which cancels most light changes and small movements) and finds the strongest rhythm between 42 and 210 a minute over the last 10 seconds (at least 6). Breathing: how far the chest moves up and down frame to frame (or, on a plain shirt, the shoulders' height), its rhythm between 6 and 40 a minute over the last 30 seconds (at least 15). A heart beats on the chest at the measured rate and the lungs fill with the measured breathing; a monitor strip shows the pulse (green) and breathing (blue). Big head movements restart the heart measurement. Star jumps are counted (hands above the eyes, then below the shoulders). Feel your pulse: count beats at the neck or wrist for 15 seconds, × 4, compared with the camera. Challenges: resting heart rate; breathing rate; check by feeling your pulse; 20 star jumps; heart speeds up after exercise (10 or more above resting); slows down again (10 below its peak). Results list each measurement. Not a medical device. Needs good, steady light from the front and keeping still.",
    suggestions: ["How does the camera see my pulse?", "What is a normal heart rate?", "Why does my heart speed up when I exercise?", "It says too dark", "How do I feel my pulse?"],
    params: [
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "p-sound"),
      toggleParam("back", "Back camera", ["back camera", "rear camera", "friend"], "p-backcam")],
    actions: function() {
      return [
        { key: "go", label: "Started the camera", phrases: ["start the camera", "start", "camera on", "turn on the camera"], run: function() { click("#p-go"); } },
        { key: "finger", label: "Feel your pulse", phrases: ["feel my pulse", "finger", "count my pulse", "check with my finger"], run: function() { click("#p-finger-btn"); } },
        { key: "organs", label: "Switched the heart and lungs", phrases: ["show the heart", "hide the heart", "heart and lungs", "organs"], run: function() { click("#p-organs"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results"], run: function() { click("#screen-pulse .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#p-clear"); } }
      ];
    },
    faq: [
      { keys: ["how", "camera|see|work|measure"], a: "Every heartbeat pushes a little more blood into your face. Blood soaks up green light, so your skin gets very slightly darker, about 1 part in 200, too little for your eyes but not for the camera. The app averages the colour of your forehead and cheeks 30 times a second and finds the rhythm in it: that's your pulse." },
      { keys: ["normal|average|usual|healthy", "heart|rate|pulse"], a: "Resting, most children's hearts beat about 70 to 110 times a minute, and adults' about 60 to 100. Very fit athletes can be as low as 40. A baby's is 100 to 160. It goes up when you exercise, are excited or scared, or have a fever." },
      { keys: ["why", "exercise|faster|speed|jump|run"], a: "Your muscles need oxygen to work, and blood brings it. When you exercise they need much more, so your heart beats faster and harder, and you breathe faster to get more oxygen into your blood. Afterwards both slow down again; the fitter you are, the faster they recover." },
      { keys: ["dark|light|bright"], a: "The camera needs good, steady light on your face. Face a window in daylight, or put a lamp in front of you, not behind. Avoid flickering lights and screens lighting your face." },
      { keys: ["feel|find|count", "pulse"], a: "Press two fingers (not your thumb, it has its own pulse) gently on the side of your neck beside your windpipe, or on the thumb side of the inside of your wrist. Count the beats for 15 seconds and multiply by 4. Choose ☝️ Feel your pulse and the app times you." },
      { keys: ["wrong|accurate|exact|jump|jumping|different"], a: "The camera needs you to keep still: moving changes the light on your face far more than your pulse does. After moving, it starts again and takes about 10 seconds. It's a science experiment, not a medical device, so it can be a few beats out." },
      { keys: ["breath|breathing|breathe"], a: "Breathing in, your diaphragm pulls down and your ribs lift, so your chest rises; the app follows that movement. A resting child breathes about 15 to 25 times a minute, an adult 12 to 20. Breathing needs 15 seconds or more to measure, so keep still." },
      { keys: ["privacy|video|upload|safe"], a: "The camera picture is measured on this device and never uploaded. Only the tracker's program and model are downloaded, once." }
    ].concat(sharedFaq("pulse", "Start the camera and sit facing it, in good light, about an arm's length away. Keep still and breathe normally: your heart rate shows in about 10 seconds and your breathing in about 15. Then do 20 star jumps, stop, keep still, and watch your heart rate. ☝️ Feel your pulse times you counting it with your fingers.")),
    state: function() {
      var P = Pulse;
      return (P.mode ? "Camera on, " + (P.lm ? "face found" : "no face yet") + ". Heart: " + (P.hr ? (P.hr.ok ? Math.round(P.shownHr) + " a minute" : "not clear yet (quality " + P.hr.quality.toFixed(2) + ")") : "measuring") + ". Breathing: " + (P.br ? (P.br.ok ? Math.round(P.br.perMin) + " a minute" : "not clear yet") : "measuring") + ". Light level " + (P.light == null ? "?" : Math.round(P.light)) + ", still: " + P.still : "Not started") + ". Star jumps: " + (P.jumps ? P.jumps.count : 0) + ". Resting: " + P.restHr + ". Done: " + Object.keys(P.done).join(", ") + ".";
    }
  },

  "screen-air": {
    id: "air", title: "See the invisible air",
    about: "See the invisible air (physics, on the camera): background-oriented schlieren. One camera looks at a still, detailed background (a bookshelf, a patterned rug or curtain, small print; for a plain wall, a printed page of dots from 'Print a page of dots') and must stay still. A checklist on the picture helps aim it: lots of detail, sharp, still; when all three hold for half a second it learns the still picture, then measures in every frame how far each 12-pixel block of dots has shifted (Lucas–Kanade), takes away the shift the whole picture shares (camera wobble), and compares with the camera's own jitter. Warm air is thinner (less dense) and bends light less (Gladstone–Dale: n − 1 = K·density; n of air ≈ 1.00027), so the detail behind warm, cold or moving air seems to shift by a fraction of a pixel. Views: Glow (moving air painted orange to white over the grey camera picture), Schlieren (classic grey: lighter or darker where light bent up or down), Camera (to aim). 🔄 learns the still picture again. The source chooser says what's in front: your hand, your breath, a hot drink, a candle (with a grown-up), something cold, a hair dryer or fan. Results record, for each, the share of the view with moving air and the biggest shift in pixels. Challenges: make invisible air visible; your hand; your breath; a hot drink; cold air sinking; compare three things. Tips: lean the camera on something, nobody moving in view, the warm thing about halfway between camera and background; on a laptop, turn it to face a bookshelf. Sensitivity (low, normal, high) is in Settings.",
    suggestions: ["Why does warm air bend light?", "What should I point the camera at?", "Show the schlieren picture", "It flickers everywhere", "What is schlieren?"],
    params: [
      { key: "view", label: "View", type: "choice", words: ["show", "view", "see"], options: [
        { value: "glow", label: "glow", words: ["glow", "glowing", "heat", "colour", "color"] },
        { value: "schlieren", label: "schlieren", words: ["schlieren", "grey", "gray", "classic", "streaks"] },
        { value: "camera", label: "camera", words: ["camera", "picture", "video", "aim"] }],
        set: function(v) { Air.setView(v); } },
      { key: "source", label: "What's in front", type: "choice", words: ["using", "with", "try", "now"], options: [
        { value: "hand", label: "your hand", words: ["hand", "fingers"] },
        { value: "breath", label: "your breath", words: ["breath", "breathe", "blow"] },
        { value: "drink", label: "a hot drink", words: ["drink", "tea", "coffee", "mug", "cup", "hot water"] },
        { value: "candle", label: "a candle", words: ["candle", "flame", "fire"] },
        { value: "cold", label: "something cold", words: ["cold", "ice", "fridge", "frozen"] },
        { value: "dryer", label: "a hair dryer or fan", words: ["dryer", "hair dryer", "fan", "wind"] }],
        set: function(v) { Air.setSource(v); } },
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "v-sound"),
      toggleParam("back", "Back camera", ["back camera", "rear camera"], "v-backcam")],
    actions: function() {
      return [
        { key: "go", label: "Started the camera", phrases: ["start the camera", "start", "camera on", "turn on the camera"], run: function() { click("#v-go"); } },
        { key: "print", label: "Opened the dots to print", phrases: ["print the dots", "print dots", "print a pattern"], run: function() { Air.printPattern(); } },
        { key: "reset", label: "Learning the still picture again", phrases: ["reset", "recalibrate", "learn again", "start again"], run: function() { click("#v-reset"); } },
        { key: "freeze", label: "Froze the picture", phrases: ["freeze", "pause", "unfreeze"], run: function() { click("#v-freeze"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results"], run: function() { click("#screen-air .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#v-clear"); } }
      ];
    },
    faq: [
      { keys: ["why|how", "warm|hot|bend"], a: "Warm air is thinner: its molecules are further apart. Light slows down a tiny bit in air, and thinner air slows it less, so where warm and cool air meet, light bends, like at the edge of water but about a thousand times weaker. The dots behind seem to move by a fraction of a pixel, and the app measures that." },
      { keys: ["flicker|everywhere|noise|noisy|whole|everything"], a: "If everything flickers, the camera is probably moving or out of focus. Prop it up so nothing touches it, fill the view with dots, make it sharp, and choose 🔄 to learn the still picture again. You can also lower the Sensitivity in Settings." },
      { keys: ["point|aim|background|where"], a: "At anything still with lots of fine detail: a bookshelf, a patterned rug or curtain, a page of small print, bricks, leaves. Plain walls don't work: there's nothing to see wobble. Then lean the camera on something so it doesn't move. The checklist on the picture ticks when it's right." },
      { keys: ["nothing|not see|can't see|cannot see|doesn't|does not"], a: "Hold the warm thing about halfway between the camera and the background, and keep it there for a few seconds. A hot drink or a hair dryer is much easier to see than a hand. A background further away (2 or 3 metres) makes the wobble bigger. You can also choose High sensitivity in Settings." },
      { keys: ["schlieren"], a: "Schlieren is German for 'streaks'. In 1864 August Toepler found how to photograph the invisible streaks in air with a bright light, a lens and a knife edge. This app uses the modern digital version, background-oriented schlieren: a camera, a pattern of dots, and a computer to measure how the dots shift." },
      { keys: ["cold|ice|sink"], a: "Cold air is denser than the air round it, so it sinks. Hold an ice cube or a can from the fridge just above the bottom of the dots and watch cold air flow down off it." },
      { keys: ["laptop|webcam|computer"], a: "A laptop's webcam looks at you, and you move, which looks like air. Turn the laptop round to face a bookshelf, or lean out of the picture and reach in with the warm thing from the side." },
      { keys: ["privacy|video|upload|safe"], a: "The camera picture is measured on this device and never uploaded." }
    ].concat(sharedFaq("air", "Start the camera, point it at something still and detailed (a bookshelf, a patterned rug) and lean it on something so it can't move. When the checklist is all ticked it learns the still air; then hold something warm in front of it. 🔥 Glow paints the moving air, 🌫 Schlieren gives the classic grey picture, 🔄 learns the still picture again.")),
    state: function() {
      var A = Air, s = A.settings, st = A.stats;
      return "View " + s.view + ", in front: " + s.source + ", " + (A.mode ? "camera on, " + (A.phase === "run" ? (st ? "moving air " + Math.round(st.area * 100) + "% of the view, peak shift " + st.peak.toFixed(2) + " px, enough detail in " + Math.round(st.used * 100) + "% of the view" : "measuring") : A.phase === "aim" ? "aiming: " + JSON.stringify(A.check0) : "learning the still picture") : "not started") + ". Best so far: " + JSON.stringify(A.best) + ". Done: " + Object.keys(A.done).join(", ") + ".";
    }
  },

  "screen-tess": {
    id: "tess", title: "A shadow from the 4th dimension",
    about: "A shadow from the 4th dimension (maths, AR on a table). Part 1 (Shadow): a 10 cm cube floats 22 cm above the table under a lamp at 45 cm; its shadow on the table. Turning it (Turn, Tilt, Roll) makes the shadow change; face-on it's a square inside a square, corner-on a hexagon. Part 2 (4D cube): a tesseract (16 corners, 32 edges, 24 squares, 8 cubes) projected into 3D by perspective from a 4D lamp at w = 3: a cube inside a cube. Turning in the XW, YW, ZW planes turns it inside out; colours show w (blue further, pink nearer). 'Next cube' lights its 8 cubes one by one. Part 3 (Unfold): a cube unfolds into 6 squares; the tesseract into 8 cubes in Dalí's 3D cross. On the screen, drag to look round; in AR (Android Chrome), walk round it and swipe to turn it.",
    suggestions: ["What is the 4th dimension?", "Why is it a cube inside a cube?", "Go to the 4D cube", "Spin it", "Unfold the tesseract"],
    params: [
      { key: "part", label: "Part", type: "choice", words: ["part", "go to", "show"], options: [
        { value: "shadow", label: "part ① (shadow)", words: ["part 1", "shadow", "the cube's shadow", "lamp"] },
        { value: "tess", label: "part ② (4D cube)", words: ["part 2", "4d cube", "tesseract", "hypercube"] },
        { value: "unfold", label: "part ③ (unfold)", words: ["part 3", "unfold", "net", "dali", "cross"] }],
        set: function(v) { seg("x-part", v); } },
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "x-sound")],
    actions: function() {
      return [
        { key: "room", label: "Started AR", phrases: ["start ar", "on my table", "augmented reality", "put it on the table"], run: function() { click("#x-room"); } },
        { key: "plan", label: "Started on the screen", phrases: ["on the screen", "no ar", "start"], run: function() { click("#x-plan"); } },
        { key: "spin", label: "Switched spinning", phrases: ["spin it", "spin", "stop spinning", "rotate it", "keep turning"], run: function() { click("#x-spin"); } },
        { key: "cell", label: "Lit up the next cube", phrases: ["next cube", "light up", "show a cube", "highlight"], run: function() { click("#x-cell"); } },
        { key: "unfoldit", label: "Unfolding", phrases: ["unfold the tesseract", "unfold it", "fold it", "open it"], run: function() { seg("x-part", "unfold"); Tess.playFold(); } },
        { key: "reset", label: "Put it back", phrases: ["reset", "start over", "put it back"], run: function() { click("#x-reset"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results"], run: function() { click("#screen-tess .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#x-clear"); } }
      ];
    },
    faq: [
      { keys: ["4th dimension|fourth dimension|4d|four dimensions", "what|mean|is"], a: "A direction at right angles to all three we know: left-right, forward-back and up-down. We can't point to it, but we can do the maths: a 4D point just has four numbers (x, y, z, w). Here the 4th dimension is space-like, a direction, not time." },
      { keys: ["inside|cube in a cube|two cubes|small cube|big cube"], a: "Same reason the cube's shadow was a square inside a square. The lamp is nearer one face than the other, so the near face's shadow is big and the far one small. For the tesseract, the 4D lamp is nearer one of its cubes in the w direction: that one looks big, the far one small, joined at the corners. Both are real cubes of the same size." },
      { keys: ["inside out|turning|bend|squash|twist|deform"], a: "Nothing bends: the tesseract is rigid, every edge stays the same length. When it turns through the 4th dimension (XW, YW or ZW), the inside cube comes closer to the 4D lamp and grows, and the outside one goes further and shrinks, so they swap. Like turning a cube under a lamp: its shadow's inner square grows into the outer one." },
      { keys: ["plane|xw|yw|zw|axis"], a: "In 3D you turn about an axis, but really you turn in a plane: the axis is just what's left over. In 4D, turning in the XY plane leaves two directions still (Z and W). XW, YW and ZW are the turns that use the 4th direction: they're the ones that turn it inside out." },
      { keys: ["how many|corners|edges|count"], a: "A tesseract has 16 corners, 32 edges, 24 squares and 8 cubes. The trick: to go up a dimension, take two copies and join every pair of matching corners. Corners double (8 → 16); edges are the old ones twice plus one per corner (12 × 2 + 8 = 32)." },
      { keys: ["8 cubes|eight cubes|where are the cubes|next cube"], a: "Its 8 cubes are where one of its four coordinates is fixed at +1 or −1: x = ±1, y = ±1, z = ±1, w = ±1. In the shadow two of them look like cubes (inside and outside); the other six look squashed into the 'frustums' between them, like the 4 trapezoids round the square in the cube's shadow. Press Next cube to light each one." },
      { keys: ["dali|painting|net|unfold|cross"], a: "A net is a shape cut and laid out one dimension down: a cube's net is 6 squares in a cross. A tesseract's net is 8 cubes in a 3D cross. Salvador Dalí painted it in 1954, Corpus Hypercubus. To fold it back up you'd need the 4th dimension." },
      { keys: ["hexagon"], a: "Stand a cube on one corner, with the opposite corner up at the lamp: its outline seen from above is a hexagon. The same cube can throw a square, a rectangle-ish shape or a hexagon, depending on how it's turned. So a shadow can fool you: it's why the tesseract looks so strange." },
      { keys: ["real|exist|time|einstein"], a: "Here the 4th dimension is a 4th direction of space, a mathematical one. In Einstein's relativity, time works like a 4th dimension (spacetime), but it behaves differently from the three of space. Physicists also ask whether there are tiny extra space dimensions; none has been found." },
      { keys: ["ar|android|ipad|iphone|table|walk"], a: "AR needs Chrome on an Android phone or tablet with ARCore. Tap a table to put it there, then walk round it; swipe the open screen to turn it. On other devices it's on the screen: drag to look round, pinch (or ctrl + scroll) to zoom; a plain scroll moves to the next experiment." }
    ].concat(sharedFaq("tess", "Start on the screen or in AR. In part ① turn the cube until its shadow is a square inside a square. In part ② hold XW, YW or ZW to turn the 4D cube through the 4th dimension, and press Next cube to see its 8 cubes. In part ③ slide to unfold it.").filter(function(e) {
      return !/planet|Moon|Jupiter|how fast things speed up/.test(e.a || "");
    })),
    state: function() {
      var T = Tess, s = T.settings, C = T.checks();
      return "Part " + s.part + ", " + (T.mode || "not started") + (s.spin ? ", spinning" : "") + ". Turned " + Math.round(T.wTurn * 180 / Math.PI) + "° through the 4th dimension in total. Cubes lit: " + Object.keys(T.lit).length + " of 8. Unfolded " + Math.round(T.fold * 100) + "% (" + (s.net === 4 ? "tesseract" : "cube") + "). Done: " + (C.filter(function(c) { return c.ok; }).map(function(c) { return c.text; }).join("; ") || "nothing yet") + ".";
    }
  },

  "screen-zeta": {
    id: "zeta", title: "The music of the primes",
    about: "The music of the primes: the Riemann hypothesis, for older students. Part 1 (Zeros): the zeta landscape over s = σ + it, σ from −1 to 2, t from 0 to 50, as a domain-coloured map (drag the probe) or a 3D terrain on a real table or floor in AR (point the phone); height ln(1 + |ζ|). The 10 zeros up to height 50 (14.13, 21.02, 25.01, 30.42, 32.94, 37.59, 40.92, 43.33, 48.01, 49.77) all have real part ½. Part 2 (Primes): Riemann's explicit formula rebuilds Chebyshev's ψ(x) up to 100 from 0 to 300 zeros. Part 3 (What if): the first zero moved to real part β (0.5 to 0.95) with its mirror at 1 − β; the error (ψ(x) − x)/√x up to a million against the band ±ln²x/8π that holds if RH is true. Part 4 (Atoms): normalized gaps between the first 340 zeros against the GUE (Wigner–Dyson) curve of nuclear energy levels and random (Poisson) gaps. The hypothesis is unproved; more than 10 trillion zeros have been checked.",
    suggestions: ["What is the Riemann hypothesis?", "Give me a hint", "Use 100 zeros", "Move the first zero to 0.9", "Why do primes and atoms match?"],
    params: [
      { key: "part", label: "Part", type: "choice", words: ["part", "go to", "show"], options: [
        { value: "hunt", label: "part ① (zeros)", words: ["part 1", "zeros part", "hunt", "landscape", "find zeros"] },
        { value: "primes", label: "part ② (primes)", words: ["part 2", "primes part", "staircase", "rebuild"] },
        { value: "break", label: "part ③ (what if)", words: ["part 3", "what if", "off the line", "break it"] },
        { value: "atoms", label: "part ④ (atoms)", words: ["part 4", "atoms", "nuclei", "spacing", "gaps"] }],
        set: function(v) { seg("h-part", v); } },
      { key: "zeros", label: "Zeros used", type: "number", words: ["zeros", "waves", "use"], unit: "zeros", units: {}, min: 0, max: 300,
        set: function(v) { seg("h-part", "primes"); Riemann.setK(v); } },
      { key: "beta", label: "First zero's real part", type: "number", words: ["move the first zero", "real part", "beta", "move it to", "first zero to"], unit: "", units: {}, min: 0.5, max: 0.95,
        set: function(v) { seg("h-part", "break"); input("h-beta", v); Riemann.setBeta(v); } },
      toggleParam("sound", "Sound", ["sound", "noise", "sounds"], "h-sound")],
    actions: function() {
      return [
        { key: "room", label: "Started AR", phrases: ["start ar", "on my table", "augmented reality", "put it on the table", "on the floor"], run: function() { click("#h-room"); } },
        { key: "plan", label: "Started on the screen", phrases: ["on the screen", "no ar", "start"], run: function() { click("#h-plan"); } },
        { key: "hint", label: "Gave a hint", phrases: ["hint", "help me find", "where is the next", "give me a hint", "i'm stuck"], run: function() { Riemann.hint(); } },
        { key: "maths", label: "Switched the formulas", phrases: ["show the maths", "show the math", "formulas", "hide the maths", "show formulas"], run: function() { click("#h-maths"); } },
        { key: "random", label: "Switched the random numbers", phrases: ["random numbers", "compare with random", "show random"], run: function() { seg("h-part", "atoms"); click("#h-random"); } },
        { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "see results"], run: function() { click("#screen-zeta .open-results"); } },
        { key: "clear", label: "Cleared the results", phrases: ["clear results", "clear the results", "delete results"], run: function() { click("#h-clear"); } }
      ];
    },
    faq: [
      { keys: ["riemann hypothesis|hypothesis|rh"], a: "Riemann's ζ function is zero at some points s of the complex plane. Apart from the easy ones at −2, −4, −6, … (the 'trivial' zeros), they all seem to have real part exactly ½: they sit on one line. The Riemann hypothesis (1859) says that every one of them does. Computers have checked more than 10 trillion, all on the line, but nobody has proved it. It's a Millennium Problem: $1 million for a proof." },
      { keys: ["why|matter|important|care|so what"], a: "The zeros control the primes. Riemann's formula counts the primes exactly from the zeros: each zero adds a wave. If all zeros are on the line, the primes are as regular as they can be: the error in counting them up to x is never much more than √x. One zero off the line would make that error grow much faster, as in part ③. Lots of proofs in number theory start 'assuming the Riemann hypothesis…'." },
      { keys: ["zeta|ζ", "what"], a: "ζ(s) = 1 + 1/2^s + 1/3^s + 1/4^s + … For s = 2 it's π²/6 (Euler). The sum only works when s is more than 1, but Riemann found a way to extend ζ to every complex number s except 1, where it's infinite (the pole). Euler showed it's also a product over the primes, which is why its zeros know about the primes." },
      { keys: ["complex|imaginary|square root of minus|what is s"], a: "s is a complex number: s = σ + it, with i = √−1. σ (the real part) goes across the map, t (the height) along it. You don't need to know much about them here: just that each point of the map is one s, and the colour says what ζ(s) is." },
      { keys: ["colour|color|black|rainbow"], a: "Each point is coloured by ζ(s) there: the colour is its direction (its angle), the brightness its size. Where ζ = 0 it's black, and all the colours meet round it, like slices of a pie. That's how to spot a zero." },
      { keys: ["trivial|minus 2|-2|negative"], a: "ζ is also zero at −2, −4, −6, … These 'trivial' zeros are easy to explain and aren't part of the hypothesis. The interesting ones are in the strip between 0 and 1, and the hypothesis says they're all exactly in its middle." },
      { keys: ["prime|primes", "wave|waves|music|chord"], a: "Riemann's formula writes the prime staircase as a smooth curve plus one wave for each zero. The zero at ½ + iγ makes a wave that wiggles γ times faster (in ln x) and is √x tall. Add enough waves and they cancel everywhere except at the primes, where they pile up into steps. That's 'the music of the primes': the zeros are its notes." },
      { keys: ["atom|atoms|nuclei|nucleus|physics|quantum|dyson|montgomery"], a: "In 1972 Hugh Montgomery found how the gaps between zeros are spread out. Freeman Dyson saw it was the same formula as for energy levels of heavy atomic nuclei (and of random matrices). Nobody knows why. One idea (Hilbert and Pólya) is that the zeros are the energy levels of some quantum system: find it, and the hypothesis might follow." },
      { keys: ["proof|proved|prove|solved|true"], a: "Not proved, and not disproved. The evidence is strong: the first 10 trillion zeros are all on the line, and Hardy proved infinitely many are. But numbers can fool you at huge sizes, so mathematicians need a proof. This experiment shows the evidence, not a proof." },
      { keys: ["what if|off the line|band|green"], a: "Part ③ is hypothetical: the first zero is moved off the line to β, with its mirror twin at 1 − β (ζ's symmetry forces that). Its wave then grows like x^β instead of √x, so the error (blue on the real primes) would grow out of the green band that the hypothesis guarantees. No zero like that has ever been found." },
      { keys: ["ar|android|ipad|iphone|table|floor"], a: "AR needs Chrome on an Android phone or tablet with ARCore. Tap a table to put the landscape there (Table: 1 m long), or use Floor (3 m) and walk along the line. Point the phone at the terrain: the yellow ring is the probe. On other devices, play on the screen and drag the probe." }
    ].concat(sharedFaq("zeta", "Start on the screen or in AR. In part ① move the probe (drag, or point the phone) to where all the colours meet: that's a zero. Find all 10. Then part ② adds zeros to rebuild the primes, part ③ moves a zero off the line, and part ④ compares the zeros with atoms.").filter(function(e) {
      return !/planet|Moon|Jupiter|how fast things speed up/.test(e.a || "");
    })),
    state: function() {
      var R = Riemann, s = R.settings, found = Object.keys(R.found).map(Number).sort(function(a, b) { return a - b; });
      var lines = ["Part " + s.part + ", " + (R.mode || "not started") + (s.maths ? ", formulas on" : "") + ".",
        "Zeros found: " + (found.map(function(i) { return HUNT[i].toFixed(2); }).join(", ") || "none") + " (" + found.length + " of 10).",
        "Probe at s = " + f(R.probe[0], 2) + " + " + f(R.probe[1], 2) + "i, |ζ| = " + f(Math.hypot(R.probeZ[0], R.probeZ[1]), 3) + ".",
        "Primes part uses " + s.k + " zeros; the first zero is set at real part " + f(s.beta, 2) + " in part ③; random numbers " + (s.random ? "shown" : "hidden") + " in part ④."];
      return lines.join(" ");
    }
  },

  "screen-induct": {
    id: "induct", title: "Magnet & coil",
    about: "A guided grades 10–12 lab on electromagnetic induction. Pinch and move a bar magnet along the axis of a coil (6 cm long, 2 cm radius, 100–800 turns); a 1 kHz data logger records the EMF. Each pass (from 15 cm away to the center, or back out) gives the peak EMF, the speed at the peak and the area under the pulse (= −N·ΔΦ). Part A: peak ∝ speed, area constant. Part B: area ∝ turns. Part C: Lenz's law, signs and induced poles. Part D: find a mystery magnet's moment m = area ÷ (N·G) with its standard error. Magnets: ceramic 1.5 A·m², neodymium 3.0 A·m², mystery.",
    suggestions: ["Do a steady pass at 0.5 m/s", "Why is the area always the same?", "Go to part C", "Use 800 turns", "Explain my results"],
    params: [
      { key: "part", label: "Part", type: "choice", words: ["part"], options: [
        { value: "A", label: "Part A (speed)", words: ["part a", "speed part"] }, { value: "B", label: "Part B (turns)", words: ["part b", "turns part"] },
        { value: "C", label: "Part C (Lenz)", words: ["part c", "lenz part"] }, { value: "D", label: "Part D (mystery magnet)", words: ["part d", "mystery part"] }],
        set: function(v) { seg("m-part", v); } },
      { key: "turns", label: "Coil turns", type: "choice", words: ["turns", "coil", "windings", "loops"], options: [
        { value: "100", label: "100 turns", words: ["100"] }, { value: "200", label: "200 turns", words: ["200"] },
        { value: "400", label: "400 turns", words: ["400"] }, { value: "800", label: "800 turns", words: ["800"] }],
        set: function(v) { seg("m-turns", v); } },
      { key: "magnet", label: "Magnet", type: "choice", words: ["magnet"], options: [
        { value: "ceramic", label: "the ceramic magnet", words: ["ceramic", "ferrite", "weak"] },
        { value: "neodymium", label: "the neodymium magnet", words: ["neodymium", "strong", "neo"] },
        { value: "mystery", label: "the mystery magnet", words: ["mystery", "unknown", "secret"] }],
        set: function(v) { seg("m-magnet", v); } },
      { key: "pass", label: "Steady pass", type: "number", words: ["steady pass", "pass", "push", "move it"], unit: "m/s", units: {}, min: 0.05, max: 1.5,
        set: function(v) { input("m-steady-speed", v); Induction.steadyPass(v); } },
      toggleParam("noise", "Real sensor noise", ["noise", "sensor noise"], "m-noise"),
      toggleParam("mirror", "Mirror", ["mirror"], "m-mirror"), toggleParam("sound", "Sound", ["sound", "sounds"], "m-sound")],
    actions: function() {
      return SHARED_ACTIONS("m", "screen-induct").concat([
        { key: "flip", label: "Flipped the magnet", phrases: ["flip", "flip the magnet", "turn the magnet around", "other end", "reverse the magnet"], run: function() { click("#m-flip"); } },
        { key: "steady", label: "Did a steady pass", phrases: ["steady pass", "do a pass", "push it through", "auto pass"], run: function() { click("#m-pass"); } },
        { key: "reset", label: "Put the magnet back at the start", phrases: ["back to start", "reset", "start over", "put it back"], run: function() { click("#m-reset"); } },
        { key: "report", label: "Saved the lab report", phrases: ["lab report", "save the report", "download the report", "make my report"], run: function() { click("#m-report"); } },
        { key: "csv", label: "Saved the CSV", phrases: ["csv", "download the data", "export the data"], run: function() { click("#m-csv"); } },
        { key: "reveal", label: "Revealed the mystery magnet", phrases: ["reveal", "show the answer", "true value"], run: function() { if (!Induction.revealed) Induction.reveal(); } }
      ]);
    },
    faq: [
      { keys: ["area|integral", "same|constant|change|why"], a: "Faraday's law says ε = −N·dΦ/dt. Add up ε over a pass (the area under the pulse) and the dt cancels: area = −N·ΔΦ, the change in flux linkage between the start line and the center. That depends only on where the magnet started and ended, not on how fast it went. Faster passes make taller, thinner pulses with the same area." },
      { keys: ["peak|bigger|higher|more voltage", "speed|faster|fast"], a: "The EMF is the rate of change of flux linkage: ε = −(dΦ/dz)·N·v. Twice the speed means the flux changes twice as fast, so twice the EMF. That's why the peak-vs-speed graph is a straight line through the origin." },
      { keys: ["turns|coil|windings"], a: "Each turn of the coil links the magnet's flux and adds its own EMF, in series. N turns give N times the EMF of one turn, so the area grows in proportion to N: the slope of area against N is the flux change through a single turn, ΔΦ." },
      { keys: ["lenz|sign|negative|positive|direction|which way"], a: "Lenz's law: the induced current flows so that it opposes the change. As the N end comes in, the coil makes an N pole facing it and pushes it back; as it leaves, the coil makes an S pole and pulls it back. Flip the magnet or reverse the motion and the sign of the pulse flips. If it helped the motion instead, you'd get energy for free." },
      { keys: ["zero|middle|center|centre"], a: "At the center of the coil, the flux is at its maximum: moving the magnet a little doesn't change it, so dΦ/dt and the EMF pass through zero there. That's where the pulse flips sign during a full pass." },
      { keys: ["flux"], a: "Magnetic flux Φ is how much magnetic field passes through a loop: field × area, in webers (Wb). Flux linkage is N·Φ for a coil of N turns. The EMF is minus the rate at which flux linkage changes." },
      { keys: ["uncertainty|error|standard error|plus minus|±"], a: "The ± is the standard error of the mean: the spread of your values (standard deviation) divided by √n. Doing more passes makes it smaller. Random errors come from sensor noise and drift; a systematic error would be, say, starting passes inside the start line every time." },
      { keys: ["mystery|moment|strength|how strong"], a: "The magnet's strength is its magnetic moment m, in A·m². Each in-pass gives m = area ÷ (N·G), where G is the coil's geometry factor: the flux change per turn per A·m² from the start line to the center. Average several passes and quote the mean ± standard error, then press Reveal." },
      { keys: ["emf|voltage"], a: "EMF (electromotive force) is the voltage the coil makes by itself, in volts. Here the data logger measures it directly; a few hundred millivolts is typical for a quick push with a strong magnet." },
      { keys: ["generator|power station|bike|real life|used for"], a: "Every generator works this way: magnets turning past coils (or coils past magnets) make the EMF. So do induction cooktops, transformers, guitar pickups, wireless chargers and the regenerative brakes of electric cars." }
    ].concat(sharedFaq("induct", "Press Use camera (or Use finger or mouse). Pinch thumb and finger anywhere and move your hand sideways: the magnet moves with it. Start past the dashed line and push it into the coil. Pick Part A–D in the dock; each part's question and steps are in Results. Or type: steady pass at 0.4 m/s.").filter(function(e) {
      return !/planet|Moon|Jupiter|how fast things speed up/.test(e.a || "");
    })),
    state: function() {
      var I = Induction, s = I.settings, lines = [];
      lines.push("Part " + s.part + " (" + PARTS[s.part].title + "). Coil " + s.turns + " turns; magnet " + s.magnet + (s.magnet === "mystery" ? "" : " (" + f(I.moment(), 1) + " A·m²)") + "; sensor noise " + (s.noise ? "on" : "off") + ".");
      ["A", "B", "C", "D"].forEach(function(k) {
        var an = I.analysis(k);
        if (!an.passes.length) return;
        var t = "Part " + k + ": " + an.passes.length + " passes";
        if (k === "A" && an.fit) t += "; peak = " + f(an.fit.k, 3) + " ± " + f(an.fit.se, 3) + " V per m/s (r² " + f(an.fit.r2, 3) + "); area " + f(an.area.mean * 1000, 2) + " ± " + f(an.area.se * 1000, 2) + " mV·s";
        if (k === "B" && an.fit) t += "; area per turn " + f(an.fit.k * 1e6, 3) + " ± " + f(an.fit.se * 1e6, 3) + " µWb (r² " + f(an.fit.r2, 4) + ")";
        if (k === "C") t += "; found " + Object.keys(an.kinds).map(function(q) { var p = an.kinds[q]; return q + " → " + (p.peak > 0 ? "+" : "−") + ", coil " + p.nearPole; }).join(", ");
        if (k === "D" && an.m) t += "; m = " + f(an.m.mean, 2) + " ± " + f(an.m.se, 2) + " A·m²" + (I.revealed ? " (true " + f(I.mystery, 2) + ")" : " (not revealed: don't tell the student the true value)");
        lines.push(t + ".");
      });
      if (lines.length === 1) lines.push("No passes yet.");
      return lines.join(" ");
    }
  }
};
