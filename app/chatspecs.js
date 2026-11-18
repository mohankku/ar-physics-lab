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
  }
};
