# AR Physics Lab

In-browser physics experiments that use your camera. All video is processed locally in
the browser. Vanilla JS, no build step.

- **Exp 01 — Dropping a ball.** Catch a virtual ball with a fist, open your hand to drop
  it, and work out g from the falls on a t²-vs-h graph (hand tracking with MediaPipe,
  mirrored like a mirror; or play with mouse/touch, press-and-hold = fist; a "mystery
  planet" hides g). Real drops can also be auto-tracked or timed with a stopwatch.
- **Exp 02 — Projectile motion.** Toss a ball across the frame: g, launch speed and
  angle from its arc, and a check that the sideways speed stays constant.
- **Exp 03 — Pendulum period.** Time a ball swinging on a string: period, damping, and
  g from `T = 2π√(L/g)`, corrected for the swing's size.

Two audiences: **schools**, where children run these experiments for real with a phone or
laptop camera (`index.html`, one experiment at a time, step by step); and **industry**,
where scientists and engineers simulate from their own measured parameters
(`workbench.html`, the Physics Workbench). The workbench so far simulates a falling object
with air drag (landing time, impact speed and energy, terminal speed, CSV export); importing
measured data to fit, measured-vs-simulated overlays and what-if sweeps come next.

**The app (`app/`, in progress).** The school experiments are moving into an
installable, touch-first app: a home screen of experiment cards, the camera filling
the screen, big buttons, and results in a side column (tablets, laptops) or a bottom
sheet (phones). All three experiments use a **virtual ball you control with your
hand** (camera hand tracking, or a finger/mouse: press and hold = fist), so no props
are needed:
- **Catch & drop**: catch the ball with a fist, open your hand to drop it; drops from
  different heights line up on a t²-vs-h graph whose slope gives g.
- **Throw**: grab the ball, swing your arm, open your hand: it leaves with your hand's
  speed and direction (measured as the hand starts to open) and flies as a projectile.
  Arrows show its two speeds (across never changes; up-down changes by g every second).
  Results: distance, top of the arc, the path-and-speeds graph, and how far each throw
  went for its speed against its angle (45° goes farthest).
- **Swing**: a ball on a string hangs from the top of the screen. Grab it, pull it
  aside, let go: it swings by the full pendulum equation and each pass through the
  middle is timed. Each run (string length, pull, period, g) goes into a table and a
  T²-vs-L graph, so changing the string shows what sets the beat and what doesn't.

- **Ramp**: Galileo's slope. Make a fist on the ramp's raised end and tilt it, open
  the hand to let the ball go. Dots every 0.1 s show the gaps growing 1 : 3 : 5 : 7,
  so distance against time² is a straight line whose slope gives the acceleration.
  A rolling ball gets 5/7 of g·sinθ (some of the push goes into spinning); on ice it
  can't grip, so it slides instead (faster); carpet holds it still on a gentle slope
  (core RampBall, rampAccel, SURFACES).

- **Light**: pinch a laser between thumb and finger (like a pen); it always aims at one point on the surface, so
  where you hold it sets the angle. A mirror bounces it at the same angle; water,
  glass and diamond bend it (Snell's law) and reflect a share that grows at grazing
  angles (Fresnel). From under the surface, past the critical angle, it's trapped:
  total internal reflection, as in optical fibers. Each placement saves a reading; the
  child measures n and can identify a mystery material (core/optics.js).

- **Orbit**: pinch a satellite (thumb and index finger; a pinch anywhere picks it up)
  and swing it around a real planet (Earth, the Moon, Mars, Jupiter),
  time sped up so an orbit takes seconds. Newton's gravity is integrated step by step
  (core/orbit.js); too slow and it crashes, past escape speed it leaves, in between it
  orbits. The dashed ellipse has the planet at a focus (Kepler 1), equal-time slices
  have equal areas (Kepler 2), and each orbit's time lands on a T²-vs-a³ line
  (Kepler 3). Speeds are real: 7.9 km/s to orbit Earth low, 11.2 km/s to escape.

Each experiment's Results end with **the laws behind it**: who found them, when, the
law in plain words, the formula, and what the child saw that shows it (Galileo,
Newton, Huygens, Amontons, Euclid, Ibn Sahl and Snell, Kepler; `app/laws.js`), and its
start card names them. Naming the scientists helps kids remember the ideas.

**Chat in every experiment (💬).** Ask questions and set the experiment up in plain
words: "put it on the Moon and slow motion", "make the string 40 cm and turn the air
off", "switch to ice, tilt it to 30 degrees and let it go", "aim at 60 degrees from under
the water", "launch at 5 km/s", "explain my results", "who discovered this?". Commands
and common questions are handled **on the device** (`app/chatcore.js` reads commands,
`app/chatspecs.js` says what each experiment understands, with built-in answers and a
summary of its state and results), so it works offline and sends nothing anywhere.
A question only changes settings when it's a request ("can you put it on the Moon?").
For anything else, the chat can ask **Claude** through a small server the school runs
(`server/claude-proxy`, a Cloudflare Worker that keeps the API key off the device and
lets Claude change only the experiment's declared settings); paste its address under
**Set up** at the bottom of any chat. Without it, the chat says what it can do instead.

**For engineers: Crane load sway (`app/industry.html`).** An AR experiment with the
engineer's own crane: an overhead crane drawn over the live camera, a trolley on a rail
with a load on a rope. Pinch anywhere to take the "pendant": the trolley drives toward
your hand within the drive's top speed and acceleration, and brakes when you open your
fingers (finger or mouse works too). Set the load down in the drop zone with the sway
under tolerance. **Auto: fastest** runs the time-optimal trapezoid move at the limits;
**Auto: anti-sway** runs the same move through a zero-vibration input shaper (two
copies, the second half a damped sway period later), which ends with no sway. Each run
records the move time, the sway amplitude at the stop, the time until the sway is under
tolerance (waiting for damping if needed), the peak rope angle and the dynamic
amplification factor (peak rope load ÷ m·g), with sway and speed graphs and CSV export
(the runs, and the last run's time trace). Settings are the crane's numbers: span, pick
and drop points, rope length, load mass, top speed, acceleration, sway damping ζ, sway
and position tolerances, standard or local g, and 1×/2×/4× simulation speed. "Your
crane's numbers" lists the sway period, the shaper delay, the rope lean at full
acceleration, the static rope load, the acceleration that ramps in exactly one period
(no sway), and the damping time. Model (core/crane.js): a point load on a fixed-length
rope, L·θ'' = −g·sinθ − a·cosθ − 2ζω·L·θ', RK4 at 500 Hz; no hoisting, rope stretch,
double pendulum or wind. Its chat answers at an engineer's level and Claude (when set
up) gets an engineer system prompt. The laws behind it: Huygens (1673), Newton (1687),
input shaping (Smith 1957; Singer & Seering 1990). The drop-test engine from the
earlier workbench is still in `core/impact.js` (with its tests), and the older
`workbench.html` (fall with drag only) is still there.

Every experiment can run on Earth (the real g where you are), the Moon, Mars, Jupiter
or a mystery planet whose g the child measures, and in slow motion. Dropped and thrown balls
bounce by their real bounciness (coefficient of restitution: tennis 0.75, so each
bounce reaches ~56% of the height before; basketball 0.83; a bowling ball just thuds);
measurements use the first landing, and a ball can be caught mid-bounce. Earth's g is the real value
**where the child is**: Settings → "Where are you?" takes the device's location (or a
typed latitude and height) and computes WGS84 normal gravity, from 9.780 m/s² at the
equator to 9.832 m/s² at the poles (`localGravity` in core/physics.js). Catch & drop's
Earth ball falls with it, and all three experiments compare against it. The place is
kept on the device only (latitude rounded to ~1 km, no address lookup); until it's
set, Earth's g is 9.81. It's a Progressive Web App: **Install app** in Chrome/Edge/Android, or Share →
Add to Home Screen on iPad/iPhone, and it works offline once the hand tracker has
been used once. It uses the front camera (you face it, mirrored like a mirror); a
Settings switch picks the back one.
The screen stays awake while an experiment runs. The same code can later be
wrapped for the app stores (e.g. Capacitor) without a rewrite. The classic page
(`index.html`) stays as it is until the app has every experiment.

Live: <https://mohankku.github.io/ar-physics-lab/> · also embedded at
<https://mohankku.github.io/physics>.

## Layout

```
app/                the app (PWA): open app/
  index.html          home screen + the three experiment screens
  app.js              routing (#/, #/catch, #/throw, #/swing), install button, service worker
  catch.js            Catch & drop (core CatchBall)
  throw.js            Throw (core ThrowBall): flight arrows, distance, angle graph
  swing.js            Swing (core SwingBall): timed swings, runs table, T²-vs-L graph
  ramp.js             Ramp (core RampBall): tilt by hand, surfaces, d-vs-t² and a-vs-angle graphs
  light.js            Light (core optics.js): laser, mirror, refraction, total internal reflection
  orbit.js            Orbit (core orbit.js): flick a satellite; Kepler's three laws on screen
  laws.js             the scientists and laws behind each experiment
  chat.js             the 💬 chat panel; chatcore.js (commands, answers), chatkit.js (shared
                      setters, actions, answers), chatspecs.js (school experiments), cranechat.js
  industry.html/.js   the engineers' page: Crane load sway (crane.js)
  handinput.js        the hand: camera hand tracking or finger/mouse, for every screen
  worlds.js           Earth (local g) / Moon / Mars / Jupiter / mystery planet
  camera.js           the one shared camera
  panels.js           Results (side column / bottom sheet) and Settings panels
  place.js            where the child is → Earth's local g (device location or typed)
  app.css             touch-first styles, light/dark
  sw.js               offline: app files network-first, hand tracker cache-first
  manifest.webmanifest, icon.svg, icon-*.png
index.html          classic standalone page (all experiments)
loader.js           embed entry point (public URL; keep at the root)
core/               AR engine (ES modules, no dependencies)
  index.js            public API — import * as AR from "./core/index.js"
  camera.js           Camera (one live stream, race-safe), FrameClock (per-frame capture times)
  vision.js           ColorTracker: color/skin blob tracking with sticky lock and motion gate
  analysis.js         analyzeFall: tracked points → g ± uncertainty, or why it failed
  projectile.js       analyzeProjectile: a thrown ball's track → g, launch velocity, angle
  pendulum.js         analyzePendulum: a swinging bob's track → period, damping, g
  trigger.js          FallTrigger / ThrowTrigger: start on the drop or throw, stop when it ends
  calibration.js      pixels → meters: from ball size, two taps, or frame height
  replay.js           draw a measured fall or throw back over the video, beside a 9.81 ghost
  framebuffer.js      FrameRing: recent frames kept for stepping through a fall
  physics.js          kinematics, least-squares (quadratic, line) and outlier-robust fits
  sim.js              FreeFall (Simulate) and HandBall, exact closed-form motion
  gesture.js          hand openness, grab/release gestures; the virtual balls:
                        CatchBall (drop), ThrowBall (throw), SwingBall (pendulum),
                        RampBall (Galileo's ramp)
  models.js           engineering models for the workbench: simulateFall (quadratic air drag)
  optics.js           refraction (Snell), Fresnel reflection, critical angle, LaserPointer
  impact.js           drop tests: cushion shock model, CSV parsing, pulse fit, sweeps, safe height
  crane.js            overhead crane load sway: pendulum on a moving trolley, drive limits, ZV shaper
  orbit.js            real planets, Newton's gravity (RK4), orbit elements, Satellite
  render.js           canvas drawing: realistic balls, overlays, result plots
lab/                the experiment page
  lab.html            markup (an HTML fragment)
  lab.css             styles
  main.js             entry: tabs and boot
  ui.js               shared helpers: status lines, saved settings, the camera
  handtrack.js        loads MediaPipe hand tracking on first use (~18 MB, then cached)
  sounds.js           small synthesized sound effects (Web Audio)
  catchview.js        Catch & drop drawing, t²-vs-h graph, fit, mouse/touch-as-hand
                        (shared by lab/modes/catch.js and app/catch.js)
  modes/              one file per mode: catch, track, measure, simulate (Exp 01),
                        projectile (Exp 02), pendulum (Exp 03); shared by the tracking
                        modes: review.js (replay + frame slider), scale.js (calibration)
  assistant.js        local-LLM lab assistant (+ ollama.js, lablog.js)
workbench.html      Physics Workbench page (+ workbench/workbench.js)
server/claude-proxy Cloudflare Worker: the chat's route to Claude (see its README)
styles/base.css     theme styles the standalone page needs
tests/              unit tests for the core
```

The core knows nothing about `lab.html`: callers pass in video and canvas elements
plus plain numbers, and get plain results back. `lab/lab.js` is the only file that
`lab/` is the only code that knows element ids. `loader.js` injects `lab/main.js` as a module, which imports the core.

Auto-track in practice: press **Arm**, hold the ball still, let go. Recording starts
and stops by itself, g is fitted, and the fall replays in slow motion over the video
with a 9.81 m/s² ghost ball; a slider steps through the recorded frames. The projectile
experiment works the same way with a throw, and its replay adds velocity arrows.

The pendulum: set it swinging, press **Start**, and it stops by itself after the
chosen number of swings.

How measurements stay accurate:

- **One sample per camera frame, with its capture time.** `FrameClock` uses
  `requestVideoFrameCallback`, so a 60 Hz page loop over a 30 fps camera doesn't
  record each frame twice. `analyzeFall` also drops any repeated timestamps.
- **Outlier-robust fit.** A false detection is dropped (residual > 3.5 robust σ)
  before fitting `y = y0 + v0·t + ½·g·t²`; the result includes g's standard error.
- **Scale from the ball itself.** With the ball's diameter known, its width is
  measured on a full-resolution crop of every falling frame (width, since motion
  blur only stretches it vertically), and the median sets pixels per meter. Or tap
  the two ends of a known length.
- **Throws: only the free flight is fitted.** The fit starts on the middle of the
  recording and grows outward while points stay on one arc, so frames where the hand
  is still pushing, and the catch or landing, drop out. x and y are fitted
  separately (`x` linear, `y` quadratic). The ball is sized across its motion (height
  for a sideways throw), because motion blur stretches it along the motion.
- **Pendulums: timed at the center.** Each pass through the middle is timed by a line
  fit through the frames around it, and a line through pass time vs. pass number gives
  the period with its standard error. Passes missed while the ball was hidden leave a
  gap in the numbering, not an error. The period is corrected for amplitude with the
  exact factor `1/AGM(1, cos θ/2)`.
- **Exact simulated motion.** Falls use closed-form kinematics, so landing times
  match `√(2h/g)` at any frame rate. Hand smoothing uses time constants rather than
  per-frame factors, so it behaves the same at 30 and 60 fps.

## Embedding

```html
<div data-phys-lab></div>
<script src="https://mohankku.github.io/ar-physics-lab/loader.js" defer></script>
```

The host page should provide Font Awesome 6 and the `.pub-btn` / `.topic-pill` styles
(see `styles/base.css`).

## Running locally

Any static server works, e.g. `python3 -m http.server` then open
<http://localhost:8000/app/> (the app) or <http://localhost:8000> (the classic page).
The camera, install and offline mode need `localhost` or HTTPS. To try it on a
tablet or phone, it has to be served over HTTPS (e.g. GitHub Pages), since browsers
block the camera on plain `http://` addresses other than localhost.

## Tests

**Unit tests (terminal, no server).** `./tests/run.sh` runs them with Node 20+ if
installed (same as `npm test`), otherwise with macOS's built-in JavaScriptCore. They
cover the fits, the drop, throw and pendulum analyses (the pendulum against an
RK4-integrated nonlinear swing), tracker, both simulations, both triggers, replay
mapping, frame buffer, calibration, and the test bench's scenes. The camera tests
need a browser: with the local server running, open <http://localhost:8000/tests/>
to run everything.

**Chat smoke test (browser).** `tests/chat-smoke.html?headless` chats with all six
experiments and checks they really changed (worlds, speeds, string, air, ramp surface,
angle and release, laser aim, orbit launch), the built-in answers, and a Claude reply
through a faked proxy (nothing is sent anywhere).

**Crane smoke test (browser).** `tests/crane-smoke.html?headless` drives Crane load
sway: the anti-sway move must end within tolerance and the fastest one leave the sway
the core predicts (both rows checked against core/crane.js); a hand run by pointer; the
chat sets the rope, top speed, mass and damping, answers with this crane's numbers,
rejects an out-of-range tolerance and starts a move; the runs and trace export as CSV.

**App smoke tests (browser).** With the server running, open
<http://localhost:8000/tests/app-smoke.html?exp=catch> (or `exp=throw`, `exp=swing`).
They play the app the way a child would and check the Results panel:
- **catch**: types the equator as the location, makes three drops by finger touches (no
  hover, like a tablet) and expects g = 9.780; then fakes "Use my location" and checks
  Earth's g updates. Your own saved location is put back afterwards.
- **throw**: two finger flicks at different angles: the ball must leave at the
  finger's speed (±6%) and angle (±6°) and reach the right height; then a throw on
  the mystery planet, whose measured g must match the revealed answer.
- **orbit**: finger flicks: circular speed orbits (its time must equal Kepler's third
  law), a faster one too, slow crashes, over escape speed escapes; laws card shown.
- **light**: the finger aims the laser: into water at 45°, out of it at 30°, trapped at
  60°, the mirror, and a mystery material's n.
- **ramp**: the finger tilts the ramp: wood at 30° rolls (a and t against the physics),
  ice slides faster, carpet at 2° won't move.
- **swing**: the finger pulls the pendulum aside and lets go: 80 cm (period vs the
  exact formula ±0.5%), 40 cm (g from the T²-vs-L slope), then a mystery planet.

Add `?w=390&h=844` for a phone-sized frame and `?quiet` to hide the log box. Under
headless Chrome add `?headless` (it hardly runs animation frames, so a timer stands
in). No server? Headless Chrome can also open it straight from disk with
`--allow-file-access-from-files` and a `file://…/tests/app-smoke.html?headless&exp=…`
URL. The title ends `PASS …` or `FAIL …`.

**Test bench (browser, no ball needed).** Open
<http://localhost:8000/tests/bench.html>. It's the real lab with the camera replaced
by a simulated scene: a red ball dropping, being thrown (with a hand push and an
optional wind-up dip), or swinging on a string as a real damped, nonlinear
pendulum. Sensor jitter and motion blur are optional. Every **Open camera** button
shows the scene, so the whole flow works as with a real camera: pick a scene, arm
the experiment, press **Go**. The panel shows the true values next to what the lab
measured. Tick **Use my real camera** (or open `bench.html?camera=real`) to switch the same page to your webcam; untick it to go back. **Run checks** (or open `bench.html?run=1`) drives the page by itself
through six cases (two drops, two throws, two pendulums) and grades each result. It
allows ±5% on the scale-dependent drop and throw g and ±1% on the pendulum; the
page title turns into `PASS 6/6` or `FAIL n/6`.
