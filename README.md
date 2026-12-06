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
installable, touch-first app: a home screen of experiment cards (by subject, each subject a
row you swipe sideways; or all of them in one list; or one subject; and inside an experiment,
a trackpad or mouse-wheel scroll moves to the next or previous one in that list, like reels), the camera filling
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
- **Magnet & coil** (grades 10–12, a guided lab): pinch anywhere and move sideways to
  slide a bar magnet through a coil (core/induction.js: a dipole on the axis of a
  finite coil, flux in closed form). A 1 kHz data logger draws the EMF live, with
  realistic noise and offset drift; a center-zero meter swings and the coil shows its
  induced poles and current. Every pass (from the dashed line to the center, or back
  out) is measured: peak EMF, speed at the peak, and the area under the pulse (−N·ΔΦ).
  Four parts, each with a question, steps, a graph with a fit, and a conclusion box:
  A peak ∝ speed while the area stays the same; B area ∝ turns (100–800); C Lenz's
  law (sign of the pulse, the coil's pole, N/S in/out); D a mystery magnet's moment
  from the areas, mean ± standard error, then Reveal. **Lab report** saves a printable
  page with the tables, graphs, fits and answers; CSV saves every pass. ▶ Steady pass
  (Space) pushes the magnet at a set speed, like a guide rail.
- **Laser maze** (AR is the point: the room is the puzzle), Part 1, steering light.
  Stick a laser on a real wall, put the detector where it can't see it (it only sees
  light within 20° of straight on), and route the beam in four stages: **1 Mirror**
  (angle in = angle out); **2 Periscope**, two 45° mirrors lift the beam over real
  furniture; **3 Water**, hit a coin at the bottom of a tank on a real table: aiming
  straight at it misses, the light must go in at a slant (≥ 20°) and the angles give
  water's n; **4 Fiber**, no mirrors: a 3 cm plastic optical fiber (core 1.49,
  cladding 1.40) carries the light round a corner by total internal reflection, but
  leaks if it goes in more than 30.7° off its axis or a bend is tighter than about
  23 cm. Two ways to play, same stages and physics (core/maze.js, a 3D ray tracer):
  **in my room**, WebXR on Android Chrome (ARCore): walls and tables come from hit
  tests in real metres, the beam stops on real surfaces the phone has found (a hit
  test along each leg), three.js draws it (loaded from the CDN the first time); and
  the **side view** for iPad, iPhone and laptops: the camera looks at the room from
  the side (about 2 m tall), the child boxes real furniture on the picture, taps on
  the beam to put mirrors and turns them by their handle, and draws the fiber with a
  finger. Parts 2 and 3 (focusing light, then building telescopes) come next.
- **Lens bench** (lenses and magnification). Box something in the camera picture: that's
  the object, 30 cm, 60 cm, 1 m or 5 m from your eye. Put up to four thin lenses between
  them (convex +5, +10, +25, +50 cm; concave −10, −25 cm) and drag them along the bench.
  A round view on the picture shows the object as your eye would see it: the live picture
  zoomed by the magnification, turned over when the image is upside down, and blurred when
  your eye couldn't focus (it focuses from 25 cm to far away, 4 mm pupil). The bench strip
  shows the rays from the object's tip to the eye, the focal points and each image (real
  solid, virtual dashed). Physics (core/lens.js): ray matrices; "looks ×" compares with the
  same object without lenses, M = L ÷ B, and the light reaches the eye with vergence −D/B.
  Five challenges (bigger with one lens, upside down, smaller, bigger and upright with two
  lenses, 10× or more; each must be sharp), and presets that don't count: magnifying glass,
  microscope (30×), Kepler's telescope (about −11×), Galileo's (about 5.5×).
- **Solar system walk** (AR: you walk the distances). Put the Sun on a real table and walk
  out to the planets at their true distances: Room scale (Earth 50 cm from the Sun,
  Neptune 15 m), Garden (2 m, 60 m) or Park (10 m, 300 m). In a line like a planet walk,
  or where they really are today (circular orbits from their J2000 longitudes); time can
  run at 1 year per minute, 10 s or 1 s. To scale the Sun is a grape and Earth a speck of
  dust, so "Bigger" draws the planets larger and says by how much. At each planet a card
  gives its real distance, how long sunlight takes, its year and speed, and its size to
  scale; Results list the visits with T² ÷ a³ = 1 (Kepler's third law). AR: WebXR on
  Android Chrome (app/planetsxr.js: the phone's position is "you"; planets lit by the
  Sun, with tall beacons and labels to find them across a garden). Without AR: a map from
  above, drag (or arrow keys) to walk. Physics: core/solar.js.
- **The music of the primes** (the Riemann hypothesis; maths, for older students; AR on
  a table). ① Zeros: the ζ landscape over s = σ + it (σ −1…2, t 0…50), domain-coloured
  (hue = angle, black = 0). Drag the probe, or in AR point the phone at a 3D terrain on a
  real table (1 m) or floor (3 m), height ln(1 + |ζ|); find all 10 zeros up to height 50,
  each on the line Re(s) = ½; Hardy's Z(t) strip shows the crossings. ② Primes: Riemann's
  explicit formula rebuilds Chebyshev's ψ(x) to 100 from 0–300 zeros. ③ What if: the
  first zero moved to real part β (with its mirror 1 − β); the error (ψ(x) − x)/√x up to a
  million leaves the band ±ln²x/8π that the hypothesis guarantees (Schoenfeld). ④ Atoms:
  gaps between the first 340 zeros against the GUE curve of nuclear energy levels and
  random (Poisson) gaps. Simple words by default, "∑ Maths" shows the formulas. The
  hypothesis is unproved; the experiment shows the evidence and why it matters, not a
  proof. Maths: core/zeta.js (ζ by Euler–Maclaurin; zeros match Odlyzko's to 1e-8);
  AR: app/zetaxr.js.
- **A shadow from the 4th dimension** (the tesseract; maths; AR on a table). ① Shadow: a
  10 cm cube floats under a lamp and throws its shadow on the table; turn it (hold Turn,
  Tilt, Roll, or swipe in AR) until the shadow is a square inside a square (face-on) or a
  hexagon (corner-on): how a flat creature would see a cube. ② 4D cube: the tesseract's
  shadow in our space, by perspective from a 4D lamp: a cube inside a cube. Hold XW, YW
  or ZW to turn it through the 4th dimension (it turns inside out; every edge stays 2
  long in 4D); colours show the 4th coordinate; Next cube lights its 8 cubes. ③ Unfold:
  a cube opens into 6 squares on the table, the tesseract into Dalí's 3D cross of 8
  cubes. Results: the n-cube table to 4D (16, 32, 24, 8). On the screen it's a 3D view
  (drag to look round); in AR (WebXR, Android Chrome) it floats over a real table and you
  walk round it. Maths: core/hyper.js (any dimension; the same unfolding code makes both
  nets). Drawing: app/tess3d.js (three.js).
- **Archimedes' tombstone** (volumes; maths; AR on a table). A glass cone, sphere and
  cylinder, all radius r (4, 5 or 6 cm; cylinder and cone 2r tall): with r = 5 cm they
  hold 262, 524 and 785 mL, 1 : 2 : 3. ① Cones: guess first, then fill the cone at its
  tap and pour it into the cylinder until it's full: 3. ② Sphere: 1½, half the second
  sphere left over. ③ Splash: fill the cylinder to the brim, lower a solid ball of the
  same size (its own volume spills, the level stays at the brim), lift it out (a third
  is left), pour that into the cone: exactly full. Cylinder = sphere + cone, and the
  tombstone appears. Water levels are exact for each shape (core/archimedes.js); the
  pour, splash and puddle are drawn with three.js (app/arch3d.js), on the screen or in AR.
- **Inside your body** (biology; on the camera). Turn on the camera, choose a part of the
  body (head, chest, belly, arm, hand or leg) and see its organs (for the limbs: muscles,
  blood vessels and nerves; for the hand: tendons) or its skeleton, drawn on you and
  moving with you. MediaPipe Pose (lab/posetrack.js; for the hand, MediaPipe Hands) finds
  the joints on the device; core/anatomy.js places a typical adult's organs and bones in
  frames that move and turn with the shoulders, hips, ears and joints, so the heart is
  always on the person's own left, selfie or back camera. Each organ is drawn as its
  parts: the brain as the cerebrum's lobes, corpus callosum, cerebellum, midbrain, pons,
  medulla oblongata and pituitary; the heart as its four chambers and vessels; the lungs
  as five lobes and the bronchi; the stomach, intestines, liver, pancreas and kidneys in
  their sections; the limbs' muscles, arteries and nerves one by one. An organ shows one
  name until tapped; then its parts are named, the rest dims, and the card lists the
  parts to jump between. Tap anything for what it does and a fact. Challenges: find your heart, see brain then skull, guess then count the 27
  bones of your hand, bend your arm and watch the biceps bulge (the elbow angle is
  measured), find the femur, tap 10 things. With no tracker, an outline shows where to
  stand. Positions are close, not exact.
- **Your place through time** (history and geography; a map, and the camera). A world map
  (Leaflet and OpenStreetMap): 📍 goes to where you are; or search any place by name
  (OpenStreetMap's Nominatim, on Enter only, as its rules ask) or a typed position; or a
  famous place (Rome, Giza, Machu Picchu…); or tap anywhere. The place
  (rounded to ~100 m before any look-up) is investigated by predicting, then checking the
  evidence: the oldest things founded nearby (Wikidata, within 2/10/50 km) with a year
  slider showing what stood here then, pinned on the map; old pictures (Wikimedia Commons,
  dated before 1960); the last Ice Age (approximate ice-sheet outlines in core/history.js,
  the sea 120 m lower); and deep time, where this land was 66–400 million years ago (the
  GPlates service, Merdith et al. 2021) on a map of the continents then. And the evidence as
  pictures and charts: the town's story (Wikipedia summaries and pictures), a timeline in
  pictures coloured by era, population over time (Wikidata), two cross-sections of the land
  (Open-Meteo heights) and the rock underneath on a bar of Earth's history (Macrostrat), the
  climate in 1950 and last year (ERA5; predicted first), and a map of the Ice Age ice
  sheets. The map switches between streets, hills and valleys, and satellite. It's played on the
  map: a ⏳ time machine (slider and ▶ play) makes photo pins appear and vanish by year,
  turns the map sepia, estimates the population, shows old photos where they were taken,
  draws the Ice Age ice sheets, and turns into the continents of deep time; pins open
  their story; tools slice the land (📏) and probe the rock (🪨); six map missions (find the
  oldest place before the years are shown, go back until one place is left, slice, probe,
  the Ice Age, the dinosaurs) lead the way in a card that shows each result, with the
  control each mission needs glowing. Close pins spread out (big bunches become one numbered
  pin that zooms in), the time bar has jump buttons (deep time, Ice Age, history, today), and
  the reading panel starts closed so the map stays big. 📷 Look through
  time: the camera with a time slider: what stood nearby in that year (labels in their
  compass direction on phones), the Ice Age, deep time, an old picture faded over today.
- **Build a molecule** (chemistry; hand tracking or a finger). Pinch atoms from a tray (H, C,
  N, O, Cl) and bring them together to bond: each makes its own number of bonds, a full atom
  refuses another, pinch a bond to make it double or triple, pull an end atom away to break
  it off, pinch beside a molecule to turn it. Empty bond slots and lone pairs are drawn; a
  finished molecule is named (about 30 known, isomers told apart) and takes its 3D shape from
  electron pairs pushing apart (VSEPR: 109.5°, 107°, 104.5°, 120°, 180°), shown against the
  angle measured in the real molecule (core/molecule.js). Three investigations, predict →
  build → graph → conclusion → lab report: do lone pairs squeeze the bonds? do double and
  triple bonds change the shape? how many bonds does each atom make (8 − outer electrons)?
  A highlight shows what a pinch would grab first, held atoms snap to empty slots with a
  bond preview, ↶ undo takes back mistakes, and the question box gives the next recipe.
- **Build an adder** (computers; hand tracking or a finger). Pinch switches, lamps and logic
  gates (NOT, AND, OR, XOR, NAND, a full-adder block) from a tray, pinch a pin and pull to
  wire it, pinch a switch to flip it. Signals move one gate delay at a time, glowing along the
  wires (slow motion in settings), and each lamp fills in its own truth table as you try the
  switches, then names what it does (core/logic.js; loops are refused so every circuit
  settles). 🔢 Try every row counts up to 3 switches through every row for you. In an adder
  each sum lamp shows what it's worth (1, 2, 4, 8), and one more lamp on the newest bit's
  carry out shows the answer's top digit. Three investigations: can switches and gates add? (a half adder, then a full
  adder: 1 + 1 = 10 needs a carry); does adding longer numbers take longer? (drop 1 to 4 bits,
  wire the carries, time the longest carry: 2 gate delays per bit); can one kind of gate do
  the job of all the others? (NOT, AND and OR from NAND only: 1, 2, 3 NANDs).
- **See your sound** (physics; microphone, and the camera to find your mouth). Sing, whistle
  or tap a glass: the pitch (McLeod's method, core/sound.js) and your sound wave coming out of
  your mouth as rings one wavelength apart, life-size (scaled from your head's width), with
  the wave itself along the bottom (louder is taller, higher has more waves). A note held
  steady is measured. Three investigations: does a louder sound change the pitch? (a glass
  tapped soft, medium, hard: the same note); does a higher note make shorter waves? (5 notes,
  wavelength = 343 m/s ÷ pitch); does a shorter tube make a higher note? (straws of 4 lengths:
  the fit gives your own speed of sound and the end correction). No straws? 🧪 Simulated
  straws: a pan pipe on the screen, cut by dragging and blown by tapping, with the quarter wave
  drawn inside; the report says a simulation can't test the rule it's built on.
- **Colours of light** (physics; camera). A crosshair reads the colour under it live; tap
  anything to measure its colour: its dominant wavelength from the CIE 1931 chart
  (core/colour.js), its light wave drawn 50,000 times bigger from the spot, and its place on a
  rainbow strip (pinks, purples and magentas go off the end: no wavelength). 💡 Mix lights:
  red, green and blue spotlights that add where they overlap, with brightness sliders on the
  picture. Three investigations: is every colour in the rainbow? (6 things); can red, green
  and blue light make any colour? (match 4 things by eye, the camera checks); does mixing inks
  work like mixing light? (highlighters crossed on paper: the 'take light away' rule wins).
- **Reaction time: an investigation** (biology; tap, or pinch on the camera). A virtual
  metre ruler hangs with its 0 cm mark between your finger and thumb; after a random wait
  it drops (d = ½gt²) and you catch it: where gives the reaction time (core/reaction.js).
  Run as a fair test: choose a question (is hearing faster than seeing? does choosing slow
  you down? is your usual hand faster? does counting backwards slow you down?), predict,
  read the method (what changes, what's measured, what's kept the same), 3 practice drops,
  then 5–15 trials of each condition in A B B A order (too soon or missed: done again).
  Results: a dot graph with averages and spread, the difference and whether it's clear
  (more than 2 standard errors), the conclusion against the prediction, where the time
  went (eye or ear, nerves, brain, muscles), the science, a fair-test note, and a lab
  report to copy.
- **Your heart and breath** (biology; on the camera). The body tracker finds the face and
  shoulders. Each heartbeat pushes blood into the skin, which soaks up green light, so the
  face darkens by about 1 part in 200: core/vitals.js averages the forehead's and cheeks'
  colour 30 times a second, cleans it with POS (Wang et al. 2017) and finds the strongest
  rhythm over the last 10 s. Breathing comes from the chest moving up and down (or the
  shoulders, on a plain shirt) over 30 s. The heart beats on your chest at your rate and
  the lungs fill as you breathe, with a monitor trace. Challenges: resting heart and
  breathing rates, feel your own pulse for 15 s and compare, 20 star jumps (counted),
  the heart speeding up and slowing down again. Not a medical device.
- **See the invisible air** (physics; on the camera). Background-oriented schlieren: one
  camera looks at a still, detailed background (a bookshelf, a patterned rug, small print,
  or a printed page of dots), and warm, cold or moving air in between bends the light a
  tiny bit (warm air is thinner; Gladstone–
  Dale: n − 1 = K·ρ). A checklist helps aim it (enough detail, sharp, still);
  then core/schlieren.js learns the still picture and the camera's own
  jitter, then measures how far each 12-pixel block of dots has shifted in every frame
  (Lucas–Kanade, after taking away the shift the whole picture shares), and paints the
  air: 🔥 Glow over the camera picture, or the classic grey 🌫 Schlieren picture. Choose
  what's in front (hand, breath, hot drink, candle, something cold, hair dryer) and
  Results compare how much of the view each moved and how far they bent the light.
  The camera moving is noticed and the still picture learnt again.

Each experiment's Results end with **the laws behind it**: who found them, when, the
law in plain words, the formula, and what the child saw that shows it (Galileo,
Newton, Huygens, Amontons, Euclid, Hero, Hevelius, Ibn Sahl and Snell, Kepler, Bacon, Halley, Copernicus, Cassini, Le Verrier, Faraday, Lenz, Euler, Riemann, Hardy, Montgomery and Dyson, Abbott, Hinton, Schläfli, Dalí, Democritus, Eudoxus, Archimedes, Cavalieri, Colladon, Kao, Vesalius, Harvey, Röntgen; `app/laws.js`), and its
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

## Making experiments (in progress: pendulum, falling ball, throw, ramp, light, orbit, magnet & coil, lens, straw pipe, prism, reaction time, heart and breath, Archimedes, two carbons)

The lab is becoming a platform: **teachers make experiments from a sentence, the lab
checks them, students remix them, and the class's results pool.** Two pages, with tabs
between them: 🔬 *Experiments* (the home screen, `#/`) and ✏️ *Make* (`#/create`). Every
experiment is being converted into a checked *part*, one at a time: so far the pendulum
(runs in Swing), the falling ball (runs in Catch & drop, with a "drop from here" line on
the picture) and the thrown ball (runs in Throw, as a launcher: a fist aims, opening the hand
launches at the experiment's set speed, since a hand can't keep a throw's speed the same;
an "aim here" line with its ±3° band shows the trial's angle), and the ramp (runs in Ramp:
the hand tilts it to a "tilt to here" line, the lab puts down the surface and sets how far
it rolls; a surface is a *choice*, not a number, so the prediction asks which surface and
the answer names the quickest), and light (runs in Light: a laser into or out of water, glass
or diamond, or off a mirror; measured: the angle out, how much it bends, how much bounces
back. Its check doesn't use Snell's formula: the path is found as the quickest one
(Fermat), and the shares bounced back and let through must add up to all of it (Fresnel).
Light trapped past the critical angle has no angle to measure, and that's turned down with
why), and the satellite (runs in Orbit: the hand puts it on a dashed ring, the lab launches it
sideways at a set share of circle speed round a real planet, and one orbit is timed: Kepler's
T = 2π·√(a³/GM), with a from the launch; launches that would crash or swing off the picture
are turned down). Planets are compared in order of their gravity; round different planets an
orbit's time doesn't follow g (their sizes differ), so there the answer names which planet.
And the magnet and coil (runs in Magnet & coil: a pinch starts a steady pass at the trial's
speed, since a hand can't keep a speed steady; measured: the biggest voltage, or the area
under the pulse. It's checked with the lab's own 1 kHz data logger against Faraday's law,
units worked out down to volts and webers with amps and μ₀; and the flux that goes in must
come back out). And the lens (runs on the Lens bench: the trial's lens is put on the bench
and dragged to a dashed mark, where it clicks into place; 📸 Save measures where its real
image forms and how big. Checked by tracing two rays through the bench's own ray tracer against
1/u + 1/v = 1/f, with the optical invariant kept; a lens inside its focal length, or an image
past the bench, is turned down). And the straw pipe (runs in See your sound, on its
simulated straws: cut the straw at the dashed line, tap it to blow, and the note is heard the
way a real one is; changed: its length, its width or the air's temperature. Checked with
the air inside cut into 120 slices, leapfrogged in time, closed at the bottom with Rayleigh's
plug of air at the top, against f = v ÷ 4(L + 0.3 × width), units down to hertz with the
temperature's own unit; the energy in squeezed and moving air must be kept). Numbers are
always read smallest first, whatever order the trials ran in. When the law says something
changes by less than the lab can tell apart (a wider straw: 1.6%), the answer says so,
instead of "it doesn't depend on it". And the prism (runs in Colours of light: a 60° prism on the picture
and a torch of one colour; drag the torch to the dashed line and press 📐 Measure; changed: the
colour, the prism (water, crown or flint glass, by Cauchy's n = A + B/λ²) or the angle in, which
turns light least in the middle, Newton's minimum deviation. Checked by tracing the ray as
vectors through both faces against Snell's law written as angles, with Fresnel's shares at each
face adding up to all the light). And the first part about your body, reaction time (runs in Reaction time on
its own investigations: hearing or seeing, choosing or not, your usual hand or the other, busy
or not). A body has no law to predict it, so a *human* part checks its instrument instead (the
dropped ruler as a timer, t = √(2d/g), against a simulated fall) and the fair test (both ways,
many trials each in A B B A order after random waits, everything else as usual); the class's
trials are the answer. Its remix offers only which thing is compared. Heart and breath is the second
(runs in Your heart and breath: do the star jumps shown, rest for the time shown, then sit still
while the camera reads a fresh pulse; changed: how many star jumps, or how long you rest after).
Its instrument check feeds made-up faces flickering 60 to 180 times a minute (with noise and
changing light) and made-up breathing chests through the lab's own readers; a body varies by
about 6 beats a minute anyway, so smaller differences count as none, and there's no "law says"
column. Star jumps carry a care note (a clear space; stop if dizzy). And Archimedes' cone, sphere and
cylinder (runs in Archimedes' tombstone: fill and pour until the cylinder is full, the lab
counting the pours; changed: the shape poured or the size; measured: the pours, or the water it
holds). Checked by slicing each vessel's own shape into 400 layers (Simpson's rule) and pouring
the result: 3 cones and 1½ spheres at every size, while the water grows as r³; every drop poured
must arrive. "Does a bigger cone take more pours?" is flagged as a surprise: the law says no change. And
two carbons (runs in Build a molecule: build ethane, ethene and ethyne by hand; the lab measures
the angle H–C–C on the finished molecule, and a different molecule doesn't count for the trial).
Checked by letting equal electron pairs push apart on a sphere until they settle: 180°, 120° and
109.47°, every angle between them equal (VSEPR). The lone-pair angles (107°, 104.5°) are measured
values, not a law, so they stay in the lab's own investigation. A choice with only two options (two magnets, air on or off) compares both. A part declares its inputs, its laws as expression trees, its simulation, the
input the child sets by hand and how precisely, and which lab runs it; the checker, the
prompt reader, Claude's tool and the investigation card all work from that.

- **A description, not code.** A teacher's words become an experiment *description*
  (`core/experiment.js`): plain data naming one checked *part*, the one
  thing changed and its values, what's kept the same, what's measured, a prediction to make
  first, and steps. The part holds the physics; a description can only choose values. Words
  are read on the device (`core/prompt.js`: "does a longer string swing slower?", "a pendulum
  on Mars with a heavier bob", lengths, angles, grades), or by Claude through the school's
  server (`POST /experiment` on the chat proxy) into the same format.
- **Checked before anyone runs it**, always on the device (a server's answer is never
  trusted as checked):
  - *Physics*: the part's simulation (RK4, the full nonlinear pendulum) against its law at
    every trial (T = 2π√(L/g)·F(θ), within 0.2%); energy kept with no air and only lost with
    air; the law's units worked out (a law is an expression tree, computed and dimension-checked);
    16 extreme corners (shortest/longest string, lightest/heaviest ball, widest pull,
    weakest/strongest gravity). The throw's flight (R = v²·sin(2θ)/g, H = v²·sin²θ/(2g),
    t = 2v·sinθ/g) must also fit the picture (20 m at most).
  - *Fair test*: exactly one thing changed, across 3+ values the lab can show (a unit slip
    like 80 m for 80 cm is caught and explained), everything else kept the same, something
    measured, a prediction first, and whether the difference will be visible (or, like mass,
    a surprise: the law says no change at all).
  - *Safe*: the pendulum is virtual, but words can still send a child to climb, swing a rock
    from a ceiling fan, put a cord near a neck, use fire, chemicals or mains power; real
    materials off the safe list need a teacher's OK.
  - *Right for the age*: the part and the maths suit the grades (younger classes see the
    pattern, not the formula), reading level (Flesch–Kincaid), no unsuitable words.
  An idea turned down for safety or age shows only the reasons and offers the same physics,
  safely.
- **Run it in the lab.** Swing takes the class through it on the camera picture
  (`app/investigate.js`): predict first and pick a group (A–F), then one trial per value;
  the lab sets it up each time, and a run counts only if it was fair (settings untouched,
  the pull or drop height kept the same). Then the answer, the prediction against it, and
  every group's runs pooled per value beside what the law says. A difference smaller than
  what a hand can set precisely (worked out from the law) counts as no difference; a peak
  in the middle (the throw's 45°) is found as a peak, and a prediction choice can claim one.
- **Students remix values, never words** (the planet, what changes, which values); the remix
  remembers what it came from and is checked again.
- **A class, across every tablet.** On *Make*, a teacher presses *Start a class* and shows
  the class its code (like `K7Q-2MX`); students type it, or open `#/create/join/<code>`.
  The teacher shares checked experiments with the class; every group's runs, from every
  tablet, pool into one table that fills in while it's open (`app/classlink.js`,
  `core/classroom.js`). The class trusts no tablet: a shared experiment is checked again,
  and every run is checked against its experiment (one of its values, a real group, a
  number); a run far from anything the lab can give (5× the law, a heart rate of 400) is
  kept but set aside, and the class is told how many. A run sent twice (a dropped
  connection) counts once; a tablet that loses the Wi-Fi keeps its runs and sends them
  when it's back. No names, ever: group letters and a random tablet id. With the school's
  server set, the class lives there (`/class` on the chat proxy: a Durable Object per class,
  deleted after 120 days unused); without one it's a test class in this browser, where
  other tabs stand in for tablets.
- **The teachers' library.** A class's teacher publishes a checked experiment; every other
  teacher finds it on *Make* (search by words or part), opens, runs, shares it with their
  class and remixes it (`app/librarylink.js`, `core/library.js`). It's checked again before
  it goes in; other teachers get the experiment only, never the prompt, the class or who
  published it; the same experiment published twice is one entry. Each entry counts the
  classes that used it and the remixes made from it (a remix credits its original), and the
  most used come first. Students never browse it: they see what their own teacher shares.
  Reported by three classes, an entry is hidden until a moderator (the server's
  `LIBRARY_ADMIN` key) keeps or hides it. With the school's server, one library for every
  school using it (`/library`, one Durable Object); without one, a test library in this browser.
- **For teachers, on paper.** Every part maps to the NGSS standards it supports (CCSS for the
  solids) and an England curriculum topic (`core/curriculum.js`). Any checked experiment
  prints a two-page lesson plan (objectives, standards, a 40-minute plan, an answer key worked
  out from the law, the predictions to watch for, discussion questions) and a one-page
  worksheet (`app/sheets.js`). A class's teacher opens 📊 Results on a shared experiment:
  pooled against the law and by group, to print or download as a spreadsheet.
- **For schools** (`app/schools.html`): what the lab does, a lesson start to finish, the
  curriculum table, privacy (what leaves the tablet, and what doesn't), what it needs, the
  plans (Teacher free, School yearly, Pilot free for a term) and a pilot request form that asks
  whether the school would pay and what's fair (`core/pilots.js`, `/pilot` on the server;
  set the server's address in `app/site.js`).
- **Not yet:** the class and library server hasn't run on Cloudflare (only its logic, in
  the tests); nothing has been tried with a real class.

## Layout

```
app/                the app (PWA): open app/
  index.html          home screen + the three experiment screens
  app.js              routing (#/, #/catch, #/throw, #/swing), install button, service worker
  reels.js            scroll between experiments like reels: one swipe = one experiment, through the home list
  create.js           Make an experiment (#/create): a teacher's words → checked description → run, save, remix
  classlink.js        this tablet's class: start or join with a code, share, send runs (queued offline), pull every group's
  librarylink.js      the teachers' library: browse and search, publish, take into a class, report
  sheets.js           paper: lesson plan, worksheet, a class's results report, the runs as CSV
  schools.html        For schools: what it does, curriculum, privacy, what it needs
  investigate.js      a made experiment running in its lab (Swing, Catch & drop): predict, fair trials, pooled results
  home.js             the home screen's subjects: "By subject" rows (swipe, trackpad, arrows or mouse drag), "All", one subject
  catch.js            Catch & drop (core CatchBall)
  throw.js            Throw (core ThrowBall): flight arrows, distance, angle graph
  swing.js            Swing (core SwingBall): timed swings, runs table, T²-vs-L graph
  ramp.js             Ramp (core RampBall): tilt by hand, surfaces, d-vs-t² and a-vs-angle graphs
  light.js            Light (core optics.js): laser, mirror, refraction, total internal reflection
  orbit.js            Orbit (core orbit.js): flick a satellite; Kepler's three laws on screen
  induction.js        Magnet & coil (core induction.js): the grades 10–12 guided lab, Parts A–D, lab report
  maze.js             Laser maze (core maze.js): the four stages, results, and the side view
  mazexr.js           Laser maze in the room: WebXR immersive-ar, hit tests, three.js scene
  lens.js             Lens bench (core lens.js): box an object, lenses on a bench, the eye's view
  planets.js          Solar system walk (core solar.js): scales, visits, the map from above
  planetsxr.js        Solar system walk in AR: WebXR, the Sun on a real table, three.js planets
  zeta.js             The music of the primes (core zeta.js): the zero hunt, primes, what if, atoms
  zetaxr.js           its ζ landscape in AR: a three.js terrain on a real table, aim to probe
  tesseract.js        A shadow from the 4th dimension (core hyper.js): shadow, 4D cube, unfold
  tess3d.js           its 3D drawing (three.js), on the screen or in AR on a real table
  archimedes.js       Archimedes' tombstone (core archimedes.js): guesses, pours, the splash
  arch3d.js           its 3D drawing: glass, water levels, taps, stream, ball, puddle, tombstone
  body.js             Inside your body (core anatomy.js): camera, body/hand tracker, organs or skeleton, taps
  history.js          Your place through time (core history.js): map, look-ups, predictions, camera time slider
  molecule.js         Build a molecule (core molecule.js): the bench, pinching atoms, shapes, investigations
  logic.js            Build an adder (core logic.js): the bench, pinching gates and wires, truth tables, investigations
  sound.js            See your sound (core sound.js): microphone, mouth tracking, life-size rings, investigations
  colour.js           Colours of light (core colour.js): live colour, tap to measure, magnified waves, three lights, investigations
  react.js            Reaction time investigation (core reaction.js): question, prediction, method, ABBA trials, report
  pulse.js            Your heart and breath (core vitals.js): pulse from skin colour, breathing, star jumps
  air.js              See the invisible air (core schlieren.js): aiming checklist, camera, glowing air, results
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
  induction.js        magnet through a coil: flux linkage, EMF, passes, fits (InductionRig)
  maze.js             the laser maze: 3D ray tracing through mirrors, furniture, water and an
                      optical fiber (acceptance angle, bend loss); the stages' checks
  lens.js             thin lenses on a bench: ray matrices, magnification, focus, images,
                      presets (magnifier, microscope, telescopes) and challenges
  solar.js            the solar system to scale: planets, positions today, model sizes, light
  zeta.js             Riemann's ζ, its zeros, ψ(x) and the explicit formula, zero spacings (GUE)
  hyper.js            n-cubes: corners, edges, cells, 4D turns, shadows, nets (Dalí's cross)
  archimedes.js       cone, sphere, cylinder: volumes, water level ↔ volume, pouring, displacement
  anatomy.js          organs and bones placed from body/hand landmarks; tapping; the 27 hand bones
  history.js          distances and directions, founding dates, ice-sheet outlines, climate bands, reading the services
  molecule.js         atoms and valence, joining and breaking bonds, formulas and names, VSEPR shapes, 3D layout
  logic.js            gates, wires (no loops), one gate delay per tick, formulas, truth tables, ripple adders
  sound.js            pitch (McLeod), loudness, held notes, wavelength, tubes → speed of sound
  colour.js           sRGB → CIE xy, dominant wavelength, ΔE, colour names, light vs filter mixing
  reaction.js         ruler-drop timing (½gt²), pinch timing, stats, fair comparison (2 SE), ABBA order, time breakdown
  vitals.js           heart rate from skin colour (POS + spectrum), breathing from chest movement, star jumps
  schlieren.js        background-oriented schlieren: dot patterns, block shifts, noise thresholds, air physics
                      times, Kepler's third law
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

**Make an experiment smoke test (browser).** `tests/create-smoke.html` makes the proof
experiments on the device (a fair test of length; a heavier ball on Mars; a rock from a
ceiling fan, turned down with its reasons; a heavier ball dropped, run in Catch & drop with
the height kept the same), runs the first in Swing (no trial before
a prediction; a wrong pull or a changed string doesn't count; one trial through the lab's own
run-saving), pools two groups, and remixes it onto the Moon (checked again; 2 values fail).
The unit tests (`tests/experiment.test.js`) cover the checker, the prompt reader, remixing,
pooling, and the server route with Claude's reply faked.

**Chat smoke test (browser).** `tests/chat-smoke.html?headless` chats with all six
experiments and checks they really changed (worlds, speeds, string, air, ramp surface,
angle and release, laser aim, orbit launch), the built-in answers, and a Claude reply
through a faked proxy (nothing is sent anywhere).

**Crane smoke test (browser).** `tests/crane-smoke.html?headless` drives Crane load
sway: the anti-sway move must end within tolerance and the fastest one leave the sway
the core predicts (both rows checked against core/crane.js); a hand run by pointer; the
chat sets the rope, top speed, mass and damping, answers with this crane's numbers,
rejects an out-of-range tolerance and starts a move; the runs and trace export as CSV.

**Magnet & coil smoke test (browser).** `tests/induction-smoke.html?headless` runs
the whole lab: Part A's steady passes (the area matches −N·ΔΦ from the core at every
speed, the peak grows with speed) and a pass dragged by pointer; Part B through the chat
(800 turns doubles the area; area against turns is a line); Part C's four kinds of pass
obey Lenz's law; Part D finds the mystery magnet within 4%; the chat's answers, the
CSV and the lab report (four graphs).

**Laser maze smoke test (browser).** `tests/maze-smoke.html?headless` plays all four
stages in the side view with pointer taps and drags (no camera needed): the mirror turned
by its handle to 45°/45°, the boxed furniture and a periscope, the coin found by turning
the mirror (straight down is refused; the angles must give n = 1.33), the fiber drawn
round a gentle bend (carries) and a sharp one (leaks); the chat, Results and the laws;
then the room view's three.js scene is drawn once without AR. `?pause=1…4` stops after
that stage to look at it. The room AR itself needs a real Android phone.

**Lens bench smoke test (browser).** `tests/lens-smoke.html?headless` boxes a smiley on
a drawn test picture (no camera needed), drags a +10 cm lens into a magnifying glass (the
round view's pixels show the zoomed face), makes it blurry, upside down and smaller, then
builds and focuses Galileo's and Kepler's telescopes by hand for all five challenges;
presets don't count; Save, a tap to pick, the chat, Results and the laws. `?pause=1`
stops at the magnifying glass, `?pause=2` at Kepler's telescope.

**Solar system walk smoke test (browser).** `tests/planets-smoke.html?headless` drags
"you" across the map to all eight planets in the Garden model (each visit's card: Earth
150 million km, light 8 min; Neptune 4 h 10 min), checks T² ÷ a³ = 1.00 in Results, runs
time at 1 year per second (Earth goes round, Neptune moves 2°), true sizes, the Room
scale, the chat, and builds the AR scene once without AR. `?pause=1` stops at Earth,
`?pause=2` with time running. AR itself needs a real Android phone.

**Music of the primes smoke test (browser).** `tests/zeta-smoke.html?headless` drags the
probe to points off the line (not zeros) and the pole, then to all ten zeros; rebuilds
ψ(x) with 100 zeros (the curve lands on the staircase), moves the first zero to 0.9 (the
error leaves the band, the real primes don't), compares the gaps with random numbers,
uses the chat, and builds the AR terrain without AR, aiming at the 1st zero. `?pause=1`
stops after 3 zeros, `2` at the primes, `3` at what if, `4` at atoms.

**Tesseract smoke test (browser).** `tests/tess-smoke.html?headless` starts the 3D view
(three.js from the CDN), turns the cube to a square-in-square and a hexagon shadow, holds
XW until the tesseract has turned 90° through the 4th dimension (edges still 2 long in
4D), lights all 8 cubes, unfolds the cube flat and the tesseract into Dalí's cross (30 cm
tall), folds it back, checks Results and the chat. `?pause=1` square in a square, `2`
the tesseract, `3` Dalí's cross, `4` the cube half unfolded.

**Archimedes smoke test (browser).** `tests/arch-smoke.html?headless` guesses 2, fills
and pours cones until the cylinder is full (exactly 3; the first fills a third), guesses
1½ for the sphere (right; half the sphere left), then the splash: brim, the ball spills
its own 524 mL, lifted out a third is left, it fills the cone exactly and the tombstone
appears; Results, the Large size (1357 mL, still 3 cones) and the chat. `?pause=1`
mid-pour, `2` after 3 cones, `3` mid-splash, `4` at the tombstone.

**Inside your body smoke test (browser).** `tests/body-smoke.html?headless` paints a person
and feeds fixed landmarks in place of the camera and tracker: every part in both views,
the heart on the left and the liver on the right, tapping (the info card), the arm bent
to 50° (the biceps challenge), the hand-bone guess and count to 27, the femur, the
outline when nothing is tracked, Results and the chat. `?show=chest-organs` (any
part-view) stops there for a screenshot; `&zoom=2&zy=0.3` frames closer, `&tap=heart`
taps something, `&count=1` counts the hand bones.

**Build a molecule smoke test (browser).** `tests/molecule-smoke.html?headless` builds with a
finger (and once through the pinch gate, as the camera would): water atom by atom, a full
oxygen refusing a third hydrogen, pulling an atom off and putting it back, turning, O=O by
pinching the bond, the three investigations with their reports, and the chat building urea.
`?show=build|done|panel` stops there for a screenshot.

**Home screen smoke test (browser).** `tests/home-smoke.html` checks that every experiment card is
in exactly one subject (app/home.js), the "By subject" rows scroll sideways with their arrows
and a mouse drag (a drag doesn't open a card),
"All" lists all of them in order with no subjects, each subject shows just its own, "See all",
and the view is remembered after a reload. Headless Chrome needs `--force-prefers-reduced-motion`
(it doesn't run smooth scrolls). `?w=390&h=844` for a phone; `?show=subjects|all|maths` stops
there for a screenshot.

**Reels smoke test (browser).** `tests/reels-smoke.html` scrolls between experiments with
made-up trackpad swipes (app/reels.js): one swipe moves exactly one experiment, up for the next
and down for the one before, through All or one subject; a light brush, a pinch, the results
column and the ends of the list don't move; Back still goes home. The 3D views (tesseract,
Archimedes) zoom with a pinch, so a plain scroll over them moves on too. Headless Chrome needs
`--virtual-time-budget`; the tesseract and Archimedes smoke tests also need WebGL
(`--use-angle=swiftshader --enable-unsafe-swiftshader`, not `--disable-gpu`).

**Colours of light smoke test (browser).** `tests/colour-smoke.html?headless` uses a made-up
camera picture of coloured patches, paper, two highlighters and their crossing: taps measuring
red (about 610 nm), magenta (no rainbow) and grey, the three investigations with repeats,
greys and non-paper taps not counted, the sliders, lights and on-picture ✓/✗ buttons, the
reports and the chat. `?show=look|mixer|panel` stops there for a screenshot.

**See your sound smoke test (browser).** `tests/sound-smoke.html?headless` plays made-up
notes instead of the microphone and a made-up face: just listening (a held 440 Hz note
measured once, 78 cm waves, the life-size scale from the head), the three investigations
with the notes that would spoil a fair test not counted (a different glass, a tap not louder,
a repeated note), straws typed in giving 343 m/s, simulated straws (cut by dragging, blown by tapping, a
repeated length not counted), the reports and the chat.
`?show=listen|voice|loud|pitch|tube|sim|panel` stops there for a screenshot; `&w=390&h=760` for a
phone.

**Build an adder smoke test (browser).** `tests/logic-smoke.html?headless` builds with a finger
(and once through the pinch gate): an AND wired and tried row by row until its truth table
names it, a jittery real pinch flipping a switch, 🔢 Try every row, a loop refused, a wire pulled off and undone, the bin, a half and a full adder, a
4-bit ripple adder timed at 2 gate delays per bit (1111 + 0001 lighting the carry lamp S4;
an unwired carry not counted), NOT,
AND and OR from NANDs, and the chat. `?show=wire|table|ripple|panel` stops there for a
screenshot; `&w=390&h=760` tries a phone-sized screen.

**Your place through time smoke test (browser).** `tests/history-smoke.html?headless`
answers the services with canned data for a sample place in central London and fixes the
position: the map (Leaflet, from the internet), 📍, rounding the location before it's sent,
each prediction and its evidence, the year slider and map pins, old pictures, the Ice Age,
deep time, the camera's time slider with an old picture, another place, the chat.
`?live=1` uses the real services for the same sample place; `?show=panel|cam` for
screenshots.

**Reaction time smoke test (browser).** `tests/react-smoke.html?headless` runs "Is
hearing faster than seeing?" by tapping, from prediction and method through practice and
5 trials of each in A B B A order (a too-soon tap left out), to a clear difference, the
conclusion, graph and lab report; then "Does choosing slow you down?" with red drops let
fall and one caught by mistake; then a pinch catch from fixed hand landmarks; Results and
the chat. `?show=report` stops at the first report, for a screenshot.

**Your heart and breath smoke test (browser).** `tests/pulse-smoke.html?headless` paints
a person whose face colour pulses at a set heart rate (1.5%, mostly green) and whose shirt
rises and falls with breathing, under slightly wobbling light, with fixed landmarks for
the tracker: the resting heart (75) and breathing (15) rates, feeling the pulse, 20 star
jumps, the heart speeding up to 110 and slowing again, Results and the chat. `?show=1`
stops once both rates show, for a screenshot.

**See the invisible air smoke test (browser).** `tests/air-smoke.html?headless` paints a
detailed background with camera noise in place of the camera, then a plume of "warm air"
that shifts it by about half a pixel: the aiming checklist (a blank wall, a shaking
camera, then all ticked), learning the still picture, no air when it's still, the plume
found in the right place and size, every source and challenge, the camera moving
(checked and learnt again), the views, Results and the chat.
`?show=glow` (or `schlieren`, `camera`) stops with the plume showing, for a screenshot.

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
