/* What the crane's chat understands: the crane's numbers (set through the
 * Settings inputs, so the page stays in sync), the automatic moves,
 * built-in answers at an engineer's level (computed for the current crane
 * where it helps), and a summary of the settings and runs for "explain my
 * results" and for Claude. */
import * as AR from "../core/index.js";
import { LAWS } from "./laws.js";
import { CraneLab } from "./crane.js";
import { seg, input, check, click, f, toggleParam } from "./chatkit.js";

function S() { return CraneLab.settings; }
function T() { return AR.swayPeriod(S().L, CraneLab.g()); }
function num(key, label, words, id, unit, units, min, max, scale) {
  return { key: key, label: label, type: "number", words: words, unit: unit, units: units, min: min, max: max,
    set: function(v) { input(id, scale ? v / scale : v); } };
}
var KIND = { hand: "by hand", fast: "fastest", shaped: "anti-sway" };

export var CRANE_SPEC = {
  id: "crane", title: "Crane load sway", audience: "engineer",
  about: "An overhead crane drawn over the live camera: a trolley on a rail with a load on a rope. The engineer pinches to drive the trolley toward their hand (within the drive's speed and acceleration limits) and opens the hand to brake; or runs the fastest trapezoid move or the same move through a zero-vibration (ZV) input shaper. Model: point load on a fixed-length rope, L·θ'' = −g·sinθ − a·cosθ − 2ζω·L·θ', RK4. Runs record move time, sway amplitude at the stop, time until sway < tolerance, peak rope angle and dynamic amplification factor (peak rope load / m·g). Settings: span, pick and drop points, rope length, load mass, top speed, acceleration, damping ζ, sway and position tolerances, standard or local g, simulation speed.",
  suggestions: ["Run the anti-sway move", "Set the rope to 10 m and top speed 0.8 m/s", "Why does the mass not change the sway?", "What acceleration gives no sway?", "Explain my results"],
  params: [
    num("L", "Rope length", ["rope", "rope length", "cable", "hoist"], "k-rope", "m", { m: 1, cm: 0.01 }, 0.5, 40),
    num("mass", "Load mass", ["mass", "load", "load mass", "weight", "weighs", "payload"], "k-mass", "kg", { kg: 1, t: 1000 }, 1, 200000),
    num("vmax", "Top speed", ["top speed", "max speed", "maximum speed", "trolley speed", "travel speed"], "k-vmax", "m/s", { m: 1 }, 0.05, 4),
    num("amax", "Acceleration", ["acceleration", "accel", "ramp"], "k-amax", "m/s²", { m: 1 }, 0.02, 3),
    num("zeta", "Damping ζ", ["damping", "zeta"], "k-zeta", "(fraction of critical)", {}, 0, 0.2),
    num("tol", "Sway tolerance", ["sway tolerance", "sway limit", "allowed sway"], "k-tol", "cm", { cm: 1, mm: 0.1, m: 100 }, 1, 100),
    num("posTol", "Position tolerance", ["position tolerance", "positioning tolerance", "zone"], "k-postol", "cm", { cm: 1, mm: 0.1, m: 100 }, 1, 100),
    num("span", "Span", ["span", "rail length", "rail"], "k-span", "m", { m: 1 }, 2, 80),
    num("pick", "Pick point", ["pick point", "pick", "start point", "starts at"], "k-pick", "m", { m: 1 }, 0, 80),
    num("drop", "Drop point", ["drop point", "drop at", "set down at", "destination", "deliver to"], "k-drop", "m", { m: 1 }, 0, 80),
    { key: "gravity", label: "Gravity", type: "choice", words: ["gravity", "g"], options: [
      { value: "std", label: "standard", words: ["standard gravity", "standard g"] },
      { value: "here", label: "where I am", words: ["local gravity", "local g", "gravity where i am", "my location"] }],
      set: function(v) { var el = document.getElementById("k-gravity"); if (v === "here" && el.options[1].disabled) throw new Error("set your location in the Physics Lab app first"); el.value = v; el.dispatchEvent(new Event("change")); } },
    { key: "speed", label: "Simulation speed", type: "choice", words: ["simulation speed", "sim speed", "fast forward", "real time"], options: [
      { value: "1", label: "real time", words: ["real time", "normal speed", "1x"] },
      { value: "2", label: "2× fast", words: ["2x", "2 x", "twice as fast", "double speed"] },
      { value: "4", label: "4× fast", words: ["4x", "4 x", "four times"] }],
      set: function(v) { seg("k-speed", v); } },
    toggleParam("mirror", "Mirror", ["mirror"], "k-mirror"),
    toggleParam("sound", "Sound", ["sound", "sounds"], "k-sound")
  ],
  actions: function() {
    return [
      { key: "shaped", label: "Started the anti-sway move", phrases: ["anti-sway", "anti sway", "antisway", "input shaping", "input shaper", "shaped move", "zv move"], run: function() { click("#k-shaped"); } },
      { key: "fast", label: "Started the fastest move", phrases: ["fastest move", "fastest", "auto fast", "unshaped move"], run: function() { click("#k-fast"); } },
      { key: "reset", label: "Load back at the pick point", phrases: ["load back", "reset", "start over"], run: function() { click("#k-reset"); } },
      { key: "csv", label: "Downloaded the runs", phrases: ["download csv", "export csv", "download the runs", "export the runs", "download results"], run: function() { click("#k-csv"); } },
      { key: "camera", label: "Started the camera", phrases: ["use the camera", "use camera", "start the camera", "camera on"], run: function() { click("#k-cam"); } },
      { key: "touch", label: "Started finger / mouse control", phrases: ["use my finger", "use finger", "use the mouse", "use mouse", "touch mode"], run: function() { click("#k-touch"); } },
      { key: "results", label: "Opened Results", phrases: ["show results", "open results", "show the results", "show the graph"], run: function() { click("#screen-crane .open-results"); } },
      { key: "settings", label: "Opened Settings", phrases: ["open settings", "show settings"], run: function() { click('#screen-crane [data-open="settings"]'); } },
      { key: "clear", label: "Cleared the runs", phrases: ["clear results", "clear the runs", "clear runs", "clear the table"], run: function() { click("#k-clear"); } }
    ];
  },
  faq: [
    { keys: ["period|frequency|how long|how often"], a: function() {
      return "T = 2π√(L/g) = " + f(T(), 2) + " s for your " + f(S().L, 1) + " m rope (" + f(1 / T(), 3) + " Hz). Only the rope length and g set it: four times the rope, twice the period."; } },
    { keys: ["mass|heavy|heavier|weight|load", "sway|period|swing|matter|affect|change|not"], a: "The load's mass cancels out of the swing equation (gravity and inertia both scale with m), so the period and the sway don't change. Mass scales the rope load: static m·g, and the peak (DAF × m·g) during the ramps and the swing." },
    { keys: ["why", "sway|swing|swings"], a: "The trolley's acceleration a acts on the load like a sideways gravity: the rope leans back by atan(a/g) and the load starts a pendulum swing about that lean. When the acceleration stops, the lean disappears but the swing goes on. How much is left depends on how the speed changes line up with the sway period." },
    { keys: ["shaper|shaping|anti-sway|anti sway|antisway|zv|posicast"], a: function() {
      var z = AR.zvShaper(S().L, CraneLab.g(), S().zeta);
      return "The zero-vibration (ZV) shaper sends the move twice: " + f(z.A[0] * 100, 1) + "% now and " + f(z.A[1] * 100, 1) + "% after " + f(z.t[1], 2) +
        " s (half the damped period). The second copy's sway is exactly out of phase with the first, so they cancel. It costs " + f(z.t[1], 2) +
        " s of move time and keeps within your speed and acceleration limits. It's tuned to the rope length: a 10% error in L leaves some sway (a ZVD shaper is more robust, at another half period)."; } },
    { keys: ["acceleration|accel|ramp", "zero|no sway|best|choose|which|pick|cancel"], a: function() {
      var a0 = S().vmax / T();
      return "Ramp up in exactly one sway period and each ramp ends with no sway: a = v/T = " + f(S().vmax, 2) + " / " + f(T(), 2) + " = " + f(a0, 3) +
        " m/s² for your crane" + (a0 <= S().amax ? "." : ", which is above your drive's limit; lower the top speed or use the anti-sway move.") +
        " Any whole number of periods works too."; } },
    { keys: ["how", "stop|reduce|catch|kill|cancel|avoid|less", "sway|swing"], a: "By hand, operators 'catch' the load: as it swings ahead of the trolley, drive toward it, and stop when it's under the trolley and slowing. A cleaner way: coast or pause for half a period between two equal speed steps (that's what the anti-sway move does). Try it with the pendant, then compare in Results." },
    { keys: ["daf|dynamic|amplification|tension|rope load|hook load"], a: "DAF is the peak rope load divided by m·g: T = m·(g·cosθ − a·sinθ + L·θ'²). Swinging adds L·θ'² at the bottom of each swing, and the ramps add a component of the acceleration. Small sway, DAF near 1." },
    { keys: ["damping|zeta|ζ|die out|dies out|settle"], a: function() {
      var w = Math.sqrt(CraneLab.g() / S().L);
      return "ζ is the sway's own damping (air, rope, joints) as a fraction of critical. Real cranes are lightly damped, 0.001–0.02. Sway shrinks as e^(−ζωt): with ζ " + S().zeta + ", shrinking 10× takes " +
        (S().zeta > 0 ? f(Math.log(10) / (S().zeta * w), 0) + " s" : "forever") + ". That's why waiting for sway to die out is slow."; } },
    { keys: ["limit|limits|limitation|assumption|assumptions|accurate|accuracy|model|valid"], a: "The model: a point load on a fixed-length rope from a rigid trolley on a level rail, full nonlinear pendulum, RK4 at 500 Hz. Not included: hoisting during the move, rope stretch and mass, a heavy hook (double pendulum), wind, bridge travel and skew, drive dynamics beyond speed and acceleration limits. Use it for understanding and first estimates, not certification." },
    { keys: ["who|scientist|discover|invent|law|laws|history"], a: LAWS.crane.laws.map(function(l) { return l.name + " (" + l.who + ", " + l.year + "): " + l.text + " " + l.formula; }).join("\n\n") },
    { keys: ["formula|equation|equations|math"], a: "L·θ'' = −g·sinθ − a·cosθ − 2ζω·L·θ' (ω = √(g/L)); T = 2π√(L/g); rope load m·(g·cosθ − a·sinθ + L·θ'²); ZV shaper A₁ = 1/(1+K), A₂ = K/(1+K) at t = π/ωd, K = e^(−ζπ/√(1−ζ²))." },
    { keys: ["how do i|how to|what do i do|get started|instructions|how does it work|how does this work"], a: "Press Use camera (or Use finger or mouse). Pinch anywhere to take the pendant: the trolley drives toward your hand within the drive limits. Open your fingers to brake. Stop in the green zone with the sway bar inside the green tolerance box. Or press Auto: fastest and Auto: anti-sway and compare the three in Results. Type settings here too: \"rope 10 m, top speed 0.8 m/s\"." },
    { keys: ["what can you do|help|commands|what can i say|what can i ask"], a: null },
    { keys: ["explain|results|result|how did i do|compare|summary|my data|what does it mean"], a: null }
  ],
  state: function() {
    var s = S(), g = CraneLab.g();
    var lines = ["Crane: span " + s.span + " m, pick " + s.pick + " m, drop " + s.drop + " m, rope " + s.L + " m, load " + s.mass + " kg, top speed " + s.vmax +
      " m/s, acceleration " + s.amax + " m/s², damping ζ " + s.zeta + ", sway tolerance " + f(s.tol * 100, 0) + " cm, position tolerance " + f(s.posTol * 100, 0) +
      " cm, g " + f(g, 4) + " m/s². Sway period " + f(T(), 2) + " s."];
    var fast = CraneLab.predict("fast").metrics, shaped = CraneLab.predict("shaped").metrics;
    lines.push("Predicted: fastest move " + f(fast.moveTime, 1) + " s leaving " + f(fast.residual * 100, 1) + " cm sway (settled " + (isFinite(fast.settleTime) ? f(fast.settleTime, 0) + " s" : "never") +
      "); anti-sway move " + f(shaped.moveTime, 1) + " s leaving " + f(shaped.residual * 100, 1) + " cm.");
    var r = CraneLab.runs;
    if (!r.length) lines.push("No runs yet.");
    else lines.push(r.length + " run(s): " + r.map(function(x) {
      return "#" + x.n + " " + KIND[x.kind] + ": move " + f(x.moveTime, 1) + " s, sway at stop " + f(x.residual * 100, 1) + " cm" + (x.ok ? " (within tolerance)" : " (over tolerance)") +
        ", settled " + (isFinite(x.settleTime) ? f(x.settleTime, 1) + " s" : "never") + ", peak angle " + f(x.peakAngle * 180 / Math.PI, 1) + "°, DAF " + f(x.dynamicFactor, 3);
    }).join("; ") + ".");
    return lines.join(" ");
  }
};
