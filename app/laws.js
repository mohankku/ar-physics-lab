/* The scientists' laws behind each experiment: who found them, when, the
 * law in plain words, its formula, and what the child saw that shows it.
 * Naming the people helps kids remember the ideas. Rendered into
 * [data-laws="<exp>"] (a card in Results) and [data-law-line="<exp>"] (one
 * line on the start card). Keep the history accurate. */

export var LAWS = {
  catch: {
    line: "You'll discover Galileo's law of falling (1638).",
    laws: [
      { name: "Galileo's law of falling", who: "Galileo Galilei", where: "Italy", year: "1638",
        text: "Without air, everything falls the same way, heavy or light, speeding up all the time. The distance grows with the time squared.",
        formula: "h = ½·g·t²",
        seen: "Drops from different heights lined up on the straight t²-vs-h graph." },
      { name: "Newton's law of gravity", who: "Isaac Newton", where: "England", year: "1687",
        text: "g is the Earth's pull. It is a little weaker at the equator (the Earth bulges and spins) and up a mountain.",
        formula: "g = G·M / r²",
        seen: "Set your location: your g changes in the third decimal." }
    ]
  },
  throw: {
    line: "You'll discover Galileo's parabola (1638) and Newton's first law (1687).",
    laws: [
      { name: "Galileo's parabola", who: "Galileo Galilei", where: "Italy", year: "1638",
        text: "A thrown ball moves across and up-down at the same time, and the two motions don't mix. Its path is a parabola.",
        formula: "x = vx·t,  y = vy·t − ½·g·t²",
        seen: "The path graph is a parabola, and the two speed arrows change separately." },
      { name: "Newton's first law", who: "Isaac Newton", where: "England", year: "1687",
        text: "Something moving keeps moving the same way unless a force pushes it. Nothing pushes the ball sideways.",
        formula: "no force → speed stays the same",
        seen: "The 'across' arrow and the flat line on the speed graph never change." }
    ]
  },
  swing: {
    line: "You'll discover Galileo's pendulum (1602) and Huygens' law (1673).",
    laws: [
      { name: "Galileo's pendulum", who: "Galileo Galilei", where: "Italy", year: "about 1602",
        text: "A pendulum takes almost the same time for a big swing as for a small one. The story goes that he timed a swinging lamp in Pisa's cathedral with his pulse.",
        formula: "small or big pull → about the same T",
        seen: "Runs with the same string but different pulls have almost the same T." },
      { name: "Huygens' pendulum law", who: "Christiaan Huygens", where: "Netherlands", year: "1673",
        text: "The time for one swing depends only on the string's length and on g, not on the ball's weight. He used it to build accurate clocks.",
        formula: "T = 2π·√(L / g)",
        seen: "T² grows in a straight line with the length on the graph." }
    ]
  },
  ramp: {
    line: "You'll discover Galileo's law of odd numbers (1638) and Amontons' friction (1699).",
    laws: [
      { name: "Galileo's law of odd numbers", who: "Galileo Galilei", where: "Italy", year: "1638",
        text: "Galileo slowed falling down with ramps so he could time it. In equal times, the ball goes 1, 3, 5, 7… times as far: the distance grows with the time squared.",
        formula: "d = ½·a·t²,  a = g·sinθ (sliding)",
        seen: "The gaps between the dots go 1, 3, 5, 7…, and distance against t² is a straight line." },
      { name: "Amontons' laws of friction", who: "Guillaume Amontons", where: "France", year: "1699",
        text: "Friction grows with how hard two surfaces press together, and depends on the surfaces: ice hardly grips, carpet grips a lot.",
        formula: "friction = μ × push",
        seen: "Carpet held the ball on a gentle slope; on ice it slid instead of rolling." }
    ]
  },
  light: {
    line: "You'll discover the laws of reflection and refraction, from Euclid to Snell.",
    laws: [
      { name: "Law of reflection", who: "Euclid", where: "Greece", year: "about 300 BC",
        text: "Light bounces off a mirror at the same angle it arrives, measured from the normal.",
        formula: "angle in = angle out",
        seen: "With the mirror, the angle out always matched the angle in." },
      { name: "Law of refraction (Snell's law)", who: "Ibn Sahl (Baghdad, 984), then Willebrord Snell", where: "Netherlands", year: "1621",
        text: "Light bends when it goes into a material where it travels slower. n tells how much slower.",
        formula: "n₁·sin θ₁ = n₂·sin θ₂",
        seen: "Your readings sit on Snell's curve, and n = sin(in air) ÷ sin(in the material)." },
      { name: "Total internal reflection", who: "Johannes Kepler", where: "Germany", year: "1611",
        text: "Light trying to leave a dense material at too steep a slant can't get out: it all bounces back inside. Optical fibers carry the internet this way (Charles Kao, Nobel Prize 2009).",
        formula: "trapped when sin θ > 1 / n",
        seen: "From under the water, past 48.8°, the beam was trapped." }
    ]
  },
  orbit: {
    line: "You'll discover Kepler's three laws (1609 and 1619) and Newton's cannonball (1687).",
    laws: [
      { name: "Newton's law of gravity and his cannonball", who: "Isaac Newton", where: "England", year: "1687",
        text: "Every mass pulls on every other, more weakly the farther apart they are. Fire a cannonball fast enough sideways and it keeps falling around the Earth without ever landing: an orbit.",
        formula: "F = G·M·m / r²",
        seen: "Too slow and it crashed; fast enough sideways and it went all the way round." },
      { name: "Kepler's first law", who: "Johannes Kepler", where: "Germany", year: "1609",
        text: "Orbits are ellipses (stretched circles), with the planet at one of the two focus points, not in the middle.",
        formula: "orbit = ellipse, planet at a focus",
        seen: "The dashed ellipse, with the planet off-center at a focus." },
      { name: "Kepler's second law", who: "Johannes Kepler", where: "Germany", year: "1609",
        text: "A line from the planet to the satellite sweeps equal areas in equal times, so the satellite speeds up close in and slows down far out.",
        formula: "equal areas in equal times",
        seen: "The colored slices take the same time and have the same area." },
      { name: "Kepler's third law", who: "Johannes Kepler", where: "Germany", year: "1619",
        text: "Bigger orbits take longer, in a fixed way: the time squared grows with the size cubed.",
        formula: "T² ∝ a³",
        seen: "Your orbits sit on a straight line on the T²-vs-a³ graph." }
    ]
  },
  induct: {
    line: "You'll test Faraday's law (1831) and Lenz's law (1834), and measure a magnet with them.",
    laws: [
      { name: "Faraday's law of induction", who: "Michael Faraday", where: "England", year: "1831",
        text: "A changing magnetic field through a coil makes a voltage (an EMF) in it. The faster the flux changes, and the more turns, the bigger the EMF. Joseph Henry found the same thing in America at about the same time; Franz Neumann wrote it as a formula in 1845.",
        formula: "ε = −N·dΦ/dt",
        seen: "The peak EMF grew with speed and with turns, while the area under each pulse, −N·ΔΦ, stayed the same at any speed." },
      { name: "Lenz's law", who: "Heinrich Lenz", where: "Russian Empire (St. Petersburg)", year: "1834",
        text: "The induced current always flows so that it opposes the change that made it: the coil pushes an incoming magnet back and pulls a leaving one back. Otherwise you'd get energy for free.",
        formula: "the minus sign in ε = −N·dΦ/dt",
        seen: "The coil's induced pole matched the magnet's pole coming in and was opposite going out, and the pulse flipped sign." }
    ]
  },
  lens: {
    line: "You'll use Bacon's magnifying glass (1267), Kepler's lens rules (1611), Halley's lens formula (1693) and Galileo's and Kepler's telescopes.",
    laws: [
      { name: "The magnifying glass", who: "Roger Bacon (after Ibn al-Haytham)", where: "Oxford, England (Cairo, Egypt)", year: "1267 (about 1021)",
        text: "A convex lens held closer to something than its focal length makes a bigger, upright image behind it. Ibn al-Haytham studied how curved glass magnifies; Bacon wrote that a piece of a glass ball helps old people read small letters.",
        formula: "M ≈ 25 cm ÷ f  (compared with holding it 25 cm away)",
        seen: "One +10 cm lens close to the object made it look bigger and the right way up." },
      { name: "How lenses make images", who: "Johannes Kepler", where: "Prague, Bohemia", year: "1611",
        text: "In his book Dioptrice, Kepler explained how a convex lens brings light to a real, upside-down image, and how a second lens can magnify that image again.",
        formula: "real image: upside down;  two lenses: M = M₁ × M₂",
        seen: "Further than f from the object, a convex lens turned it upside down; two lenses multiplied." },
      { name: "The lens formula", who: "Edmond Halley", where: "London, England", year: "1693",
        text: "Halley wrote down one rule for where any lens puts its image. Measure distances from the lens, negative toward the object. The image is v ÷ u as tall.",
        formula: "1/v − 1/u = 1/f,   m = v/u",
        seen: "The image arrows on the bench moved and grew as you slid each lens." },
      { name: "The telescope", who: "Galileo Galilei; Johannes Kepler", where: "Padua, Italy; Prague", year: "1609; 1611",
        text: "Galileo built a telescope with a convex front lens and a concave eyepiece: things look bigger and upright. Kepler swapped in a convex eyepiece: a wider view, but upside down, which is fine for stars. A weak front lens and a strong eyepiece give a big magnification.",
        formula: "M = f_front ÷ f_eyepiece  (− for Kepler's: upside down)",
        seen: "+50 cm and +5 cm made about 10× upside down; +50 cm and −10 cm about 5× upright." }
    ]
  },
  planets: {
    line: "You'll walk through Copernicus' Sun-centred system (1543), Kepler's laws (1609, 1619), Cassini's measurement of the Sun's distance (1672) and Newton's gravity (1687).",
    laws: [
      { name: "The Sun in the middle", who: "Nicolaus Copernicus (after Aristarchus)", where: "Frombork, Poland (Samos, Greece)", year: "1543 (about 270 BC)",
        text: "The planets, Earth too, go round the Sun, in order: Mercury, Venus, Earth, Mars, Jupiter, Saturn (and, found later, Uranus and Neptune). Aristarchus had the idea first; Copernicus worked it out in a book published the year he died.",
        formula: "Sun in the middle; the further out, the slower round",
        seen: "The Sun on your table, and the planets in order, further and further apart." },
      { name: "Kepler's third law", who: "Johannes Kepler", where: "Linz, Austria", year: "1619",
        text: "A planet's year, squared, equals its distance from the Sun, cubed (in Earth years and Earth distances). Kepler found it from Tycho Brahe's measurements, ten years after his first two laws (1609: orbits are ellipses; a planet speeds up near the Sun).",
        formula: "T² = a³   (T in years, a in AU)",
        seen: "T² ÷ a³ came out 1.00 for every planet you visited; with time sped up, the inner planets raced and the outer ones crawled." },
      { name: "How far away the Sun is", who: "Giovanni Cassini and Jean Richer", where: "Paris, France; Cayenne, French Guiana", year: "1672",
        text: "They measured Mars at the same time from two places 7,000 km apart. The tiny shift against the stars gave its distance, and Kepler's law then gave the Sun's: about 140 million km (it's 150). For the first time the solar system had a real size.",
        formula: "1 AU = 149,597,871 km;  light takes 8 min 19 s",
        seen: "Each step on your walk stood for millions of kilometres; the card at each planet said how long sunlight takes to get there." },
      { name: "Newton's law of gravity", who: "Isaac Newton; then Urbain Le Verrier and Johann Galle", where: "Cambridge, England; Paris and Berlin", year: "1687; 1846",
        text: "The Sun's pull gets weaker with distance (1 ÷ r²), so further planets move more slowly. In 1846 Le Verrier used Newton's law to work out where an unseen planet must be pulling on Uranus; Galle looked there and found Neptune the same night.",
        formula: "F = G·M·m ÷ r²,   speed = √(G·M ÷ r)",
        seen: "Mercury goes round at 48 km/s, Neptune at 5 km/s." }
    ]
  },
  zeta: {
    line: "You'll explore Euler's prime product (1737), Riemann's hypothesis (1859), Hardy's theorem (1914) and the Montgomery–Dyson link to atomic nuclei (1972). The hypothesis is still unproved.",
    laws: [
      { name: "Euler's product: ζ is built from the primes", who: "Leonhard Euler", where: "St Petersburg, Russia", year: "1737",
        text: "Adding 1 + 1/2^s + 1/3^s + 1/4^s + … gives the same as multiplying one factor for each prime. So ζ knows every prime. Euler used it to show again that the primes never run out.",
        formula: "Σ 1/nˢ = Π over primes 1 ÷ (1 − p⁻ˢ)",
        seen: "ζ(2) = π²/6 = 1.645 (Euler's Basel problem, 1734), and the prime staircase in part ②." },
      { name: "The Riemann hypothesis, and his formula for the primes", who: "Bernhard Riemann; then Hans von Mangoldt", where: "Göttingen, Germany; Berlin", year: "1859; 1895",
        text: "In an eight-page paper Riemann extended ζ to the whole complex plane, showed the primes can be counted exactly from its zeros, and guessed that every non-trivial zero has real part ½. Von Mangoldt proved the formula. The guess is still open: it is one of the Clay Institute's seven Millennium Problems ($1 million, 2000).",
        formula: "ψ(x) = x − Σρ x^ρ/ρ − ln 2π − ½·ln(1 − x⁻²);   RH: every ρ = ½ + iγ",
        seen: "Every zero you found was on the line; with 100 zeros the waves rebuilt the staircase; moving one off the line broke the error band." },
      { name: "Infinitely many zeros are on the line", who: "G. H. Hardy (after Hadamard and de la Vallée Poussin, 1896)", where: "Cambridge, England (Paris, Leuven)", year: "1914",
        text: "Hadamard and de la Vallée Poussin proved no zero sits on the edge Re(s) = 1, which proves the prime number theorem: about x ÷ ln x primes up to x. Hardy proved infinitely many zeros are exactly on the line ½. Computers have since checked more than 10 trillion (Gourdon 2004; Platt and Trudgian 2021): all on the line.",
        formula: "π(x) ≈ x ÷ ln x;   Z(t) crosses 0 at each zero",
        seen: "Along the dashed line ζ waves up and down (Hardy's Z), crossing zero at each zero you found." },
      { name: "The zeros are spaced like energy levels in a nucleus", who: "Hugh Montgomery and Freeman Dyson; then Andrew Odlyzko", where: "Princeton, USA; Bell Labs, USA", year: "1972; 1987",
        text: "Montgomery found how the gaps between zeros are spread. Over tea at Princeton, Dyson recognised the formula: it's the one for the energy levels of heavy nuclei (Wigner's random matrices, 1951). Odlyzko computed millions of zeros and the match was exact. Many think the zeros are the energy levels of some quantum system nobody has found yet.",
        formula: "p(s) ≈ (32/π²)·s²·e^(−4s²/π)   (GUE)",
        seen: "The zeros' gaps followed the nuclear curve: almost never close together, unlike random numbers." }
    ]
  },
  tess: {
    line: "You'll meet Abbott's Flatland (1884), Hinton's tesseract (1888), Euler's and Schläfli's counting (1758, 1852) and Dalí's unfolded hypercube (1954).",
    laws: [
      { name: "Seeing a dimension up, by its shadow", who: "Edwin A. Abbott", where: "London, England", year: "1884",
        text: "In the book Flatland, a square lives in a flat world and can only see slices and shadows. A sphere visits; the square sees a circle that grows and shrinks, and can't believe in 'up'. We are in the same place with the 4th dimension: we can only see its shadows and slices.",
        formula: "a 3D thing in 2D: shadows and slices",
        seen: "The cube's shadow on the table was a square inside a square: two squares to a flat creature, but one cube." },
      { name: "The tesseract", who: "Charles Howard Hinton", where: "England; later Princeton, USA", year: "1888",
        text: "Hinton named the 4D cube the tesseract in his book A New Era of Thought, and made sets of coloured cubes to train people to picture it. Move a point: a segment. Move the segment sideways: a square. Move the square up: a cube. Move the cube in a 4th direction: a tesseract.",
        formula: "corners 1 → 2 → 4 → 8 → 16",
        seen: "Its shadow was a cube inside a cube, joined corner to corner; turning through the 4th dimension swapped the inside and outside cubes." },
      { name: "Counting the pieces", who: "Leonhard Euler; Ludwig Schläfli", where: "Berlin; Bern, Switzerland", year: "1758; 1852",
        text: "Euler found that for any solid, corners − edges + faces = 2. Schläfli took it to any number of dimensions, and found all the regular shapes there: in 4D there are six, the tesseract among them. For its boundary, corners − edges + squares − cubes = 0.",
        formula: "V − E + F = 2;   16 − 32 + 24 − 8 = 0",
        seen: "The Results table: each dimension up, corners double and edges become 2 × old edges + old corners." },
      { name: "The net of a tesseract", who: "Salvador Dalí; then Thomas Banchoff and Charles Strauss", where: "Spain; Brown University, USA", year: "1954; 1978",
        text: "A cube unfolds into 6 squares in a flat cross. A tesseract unfolds into 8 cubes in a 3D cross; Dalí painted it in Corpus Hypercubus. Banchoff and Strauss made the first computer films of a tesseract turning in 4D, the view you've been walking round.",
        formula: "cube → 6 squares;  tesseract → 8 cubes",
        seen: "Unfold: each cube swung out through the 4th dimension into Dalí's cross." }
    ]
  },
  arch: {
    line: "You'll find out what Democritus and Eudoxus (about 400 BC) and Archimedes (about 225 BC) found, and what Archimedes asked to have on his grave.",
    laws: [
      { name: "A cone is a third of its cylinder", who: "Democritus; then Eudoxus of Cnidus", where: "Abdera and Cnidus, Greece", year: "about 400 BC; about 370 BC",
        text: "Democritus said a cone holds a third of the cylinder with the same base and height; Eudoxus proved it, by filling the cone with ever thinner slices (the method of exhaustion). Euclid wrote it into his Elements.",
        formula: "cone = ⅓ × cylinder = ⅓ π r² h",
        seen: "It took exactly 3 cones of water to fill the cylinder." },
      { name: "The sphere is two thirds of its cylinder", who: "Archimedes of Syracuse", where: "Syracuse, Sicily", year: "about 225 BC",
        text: "In On the Sphere and Cylinder, Archimedes proved that a sphere holds two thirds of the cylinder it just fits in, and that its skin is two thirds of the cylinder's too. He was so proud of it that he asked for a sphere in a cylinder on his grave. In 75 BC Cicero found the tomb, overgrown, by that carving.",
        formula: "sphere = ⅔ × cylinder = 4⁄3 π r³",
        seen: "1½ spheres of water filled the cylinder; half the second one was left over." },
      { name: "Archimedes' principle (Eureka!)", who: "Archimedes; the story told by Vitruvius", where: "Syracuse; Rome", year: "about 250 BC; about 25 BC",
        text: "Something lowered into water pushes aside its own volume of water. The story goes that Archimedes saw his bath overflow, shouted 'Eureka!' (I found it!), and used the idea to test whether the king's crown was pure gold.",
        formula: "water spilled = volume of what you put in",
        seen: "The ball spilled its own volume over the top; a third of the cylinder was left: exactly one cone." },
      { name: "Slice by slice", who: "Archimedes' Method (found 1906); Bonaventura Cavalieri", where: "a prayer book in Constantinople; Bologna, Italy", year: "about 225 BC; 1635",
        text: "Cut a hemisphere and a cone (point down) at any height h: the hemisphere's slice plus the cone's slice equal the cylinder's slice (π(r² − h²) + π h² = π r²). Same slices at every height, same volume. Archimedes' book explaining this was found in 1906, scraped off and written over as a prayer book (the Archimedes Palimpsest); Cavalieri found the rule again in 1635.",
        formula: "π(r² − h²) + π h² = π r²  ⇒  half-sphere + cone = cylinder",
        seen: "Cylinder = sphere + cone, the picture on the tombstone." }
    ]
  },
  maze: {
    line: "You'll use the law of reflection (Euclid, about 300 BC), Hevelius' periscope (1647), Snell's law (1621) and Colladon's light guide (1842).",
    laws: [
      { name: "The law of reflection", who: "Euclid; then Hero of Alexandria", where: "Alexandria, Egypt", year: "about 300 BC; about 60 AD",
        text: "A mirror sends light away at the same angle it came in, measured from the normal (the line straight out of the mirror). Hero showed why: that's the shortest path the light can take via the mirror.",
        formula: "angle in = angle out",
        seen: "Every mirror's two angles matched. Two walls at right angles need a mirror at 45°." },
      { name: "The periscope", who: "Johannes Hevelius", where: "Danzig (Gdańsk), Poland", year: "1647",
        text: "Two mirrors facing each other at 45° lift light up and send it on the same way: you can see over a wall. Hevelius called his a polemoscope; submarines use the same idea.",
        formula: "two 45° mirrors: up, then on, parallel",
        seen: "The low mirror sent the beam straight up, the high one sent it on over the furniture." },
      { name: "Snell's law of refraction", who: "Ibn Sahl; then Willebrord Snellius", where: "Baghdad; Leiden, Netherlands", year: "984; 1621",
        text: "Light slows down in water, so it bends toward the normal going in. Ibn Sahl wrote the rule down first, for making lenses; Snellius found it again, and Descartes published it in 1637.",
        formula: "sin(in) = n · sin(out),  water n = 1.33",
        seen: "Aiming straight at the coin missed: the light bent at the surface. Your angles gave water's n." },
      { name: "Guiding light by total internal reflection", who: "Daniel Colladon; Charles Kao", where: "Geneva, Switzerland; London, England", year: "1842; 1966",
        text: "Inside glass or plastic, light that meets the wall at a slant steeper than the critical angle can't get out, so it bounces along inside. Colladon lit a curved jet of water this way; Kao showed glass fibers could carry phone calls, and won the Nobel Prize in 2009. Today fibers carry the internet.",
        formula: "trapped when the wall angle > critical angle;  sin(critical) = n_cladding / n_core",
        seen: "The fiber carried the light round the corner, but leaked if the light went in too steeply or a bend was too tight." }
    ]
  },
  crane: {
    line: "Behind it: Huygens' pendulum (1673), Newton's second law (1687), and input shaping (Smith 1957; Singer & Seering 1990).",
    laws: [
      { name: "Huygens' pendulum law", who: "Christiaan Huygens", where: "Netherlands", year: "1673",
        text: "A hanging load sways with a period set only by the rope length and g. The load's mass doesn't change it.",
        formula: "T = 2π·√(L/g)",
        seen: "Change the load mass: the period, the sway and the anti-sway delay stay the same; only the rope load changes." },
      { name: "Newton's second law, on a moving support", who: "Isaac Newton", where: "England", year: "1687",
        text: "When the trolley accelerates, the rope must pull the load along, so it leans back; when the acceleration stops, the load keeps swinging.",
        formula: "L·θ'' = −g·sinθ − a·cosθ;  lean = atan(a/g)",
        seen: "During the ramps the rope leans by atan(a/g); the rope load peaks above m·g (the DAF)." },
      { name: "Input shaping (posicast, ZV shaper)", who: "Otto J. M. Smith; Neil Singer and Warren Seering", where: "USA", year: "1957; 1990",
        text: "Send the move as two copies, the second delayed half a sway period. Each copy starts a sway; sized right, the two cancel exactly.",
        formula: "A₁ = 1/(1+K), A₂ = K/(1+K) at T/2;  K = e^(−ζπ/√(1−ζ²))",
        seen: "Auto: anti-sway ends with almost no sway, for a move only T/2 longer than the fastest one." }
    ]
  },
  body: {
    line: "You'll meet Vesalius' anatomy (1543), Harvey's circulation (1628) and Röntgen's X-rays (1895).",
    laws: [
      { name: "The fabric of the human body", who: "Andreas Vesalius", where: "Padua, Italy", year: "1543",
        text: "For 1,300 years doctors trusted Galen's books, written from animals. Vesalius looked inside human bodies himself, drew every bone and organ, and showed Galen was wrong in many places: our lower jaw, for one, is a single bone.",
        formula: "look for yourself: the human jaw is 1 bone, not 2",
        seen: "Each organ and bone sits where Vesalius' drawings put it; tap the jaw in the head's skeleton." },
      { name: "The circulation of the blood", who: "William Harvey", where: "England", year: "1628",
        text: "The heart is a pump, and the same blood goes round and round the body in a circle. Harvey worked out that the heart pumps more blood in an hour than a person weighs, so it can't be used up and made anew.",
        formula: "blood pumped in an hour > your whole weight → it must go round",
        seen: "The heart beats in your chest, and the aorta carries its blood out to the body." },
      { name: "X-rays", who: "Wilhelm Röntgen", where: "Würzburg, Germany", year: "1895",
        text: "Röntgen found rays that pass through flesh but are stopped by bone. On 22 December 1895 he photographed the bones of his wife Anna Bertha's hand, with her ring. It won the first Nobel Prize in Physics, in 1901.",
        formula: "bone stops X-rays more than flesh does",
        seen: "The skeleton view of your hand looks like Röntgen's first X-ray: count its 27 bones." }
    ]
  },
  air: {
    line: "You'll meet Hooke's candle (1665), Gladstone and Dale's law of bending light (1863) and Toepler's schlieren (1864).",
    laws: [
      { name: "Seeing the air above a flame", who: "Robert Hooke", where: "London, England", year: "1665",
        text: "In his book Micrographia, Hooke described how the air above a candle flame makes things behind it waver, and said it was because hot air bends light differently. Later he showed the Royal Society the hot air rising from a candle, made visible with lenses and light.",
        formula: "hot air in front of a picture → the picture wobbles",
        seen: "Hold something warm in front of the camera: the books behind it wobble, and the app paints the wobbling air." },
      { name: "Thinner air bends light less", who: "John Gladstone and Thomas Dale", where: "London, England", year: "1863",
        text: "Gladstone and Dale measured how much gases and liquids bend light, and found it goes with how dense they are: halve the density, halve the bending. Warm air is thinner (less dense) than cold air, so it bends light a little less.",
        formula: "n − 1 = K × density; air at 20 °C: n = 1.00027, and 30 °C warmer bends about 10% less",
        seen: "What's behind warm air seems to shift by a fraction of a pixel: the 'bent by' column in your results." },
      { name: "Schlieren photography", who: "August Toepler", where: "Germany", year: "1864",
        text: "Toepler found a way to photograph the invisible streaks in air (Schlieren, German for 'streaks'): a bright light, a lens, and a knife edge that blocks the bent rays. Today engineers use it, and the digital version you're using, to see shock waves round jets and air flowing out of engines.",
        formula: "bent light → brighter or darker streaks",
        seen: "Choose 🌫 Schlieren for the classic grey picture: rising warm air shows light and dark edges." }
    ]
  },
  pulse: {
    line: "You'll meet Santorio's pulse-meter (1602), Hertzman's light through the skin (1937) and the first camera pulse (2008).",
    laws: [
      { name: "Measuring the pulse", who: "Santorio Santorio", where: "Padua, Italy", year: "1602",
        text: "Santorio, a friend of Galileo, timed patients' pulses with a pendulum on a string, the pulsilogium: he made the pendulum's swing match the beat, and its length gave the pulse rate. It was one of the first measurements in medicine.",
        formula: "heart rate = beats ÷ time; 18 beats in 15 s → 18 × 4 = 72 a minute",
        seen: "Feel your pulse and count it for 15 seconds, then compare with the camera." },
      { name: "Light shows the blood", who: "Alrick Hertzman", where: "St Louis, USA", year: "1937",
        text: "Hertzman shone light into a finger and measured what came back. At every heartbeat there was more blood in the skin, which soaked up more light. He called it photoplethysmography; the clip a nurse puts on your finger works this way.",
        formula: "more blood → more light soaked up → the skin a tiny bit darker",
        seen: "The green trace: your skin getting darker and lighter, about 1 part in 200, at every beat." },
      { name: "A pulse from a camera", who: "Wim Verkruysse, Lars Svaasand and Stuart Nelson", where: "California, USA", year: "2008",
        text: "They showed an ordinary camera, in ordinary daylight, can see the pulse in a face: strongest in the green, which blood soaks up most. In 2017 Wenjin Wang and colleagues found a way (POS) to cancel most of the light and movement changes. This app uses it.",
        formula: "average skin colour → cancel light changes → the strongest rhythm = your heart rate",
        seen: "Sit still in good light: your heart rate appears, and beats on your chest." }
    ]
  },
  react: {
    line: "You'll meet Galileo's falling bodies (1638), Helmholtz timing a nerve (1850) and Donders timing a choice (1868).",
    laws: [
      { name: "Falling things speed up steadily", who: "Galileo Galilei", where: "Leiden (published), Italy", year: "1638",
        text: "Galileo showed that a falling object gains speed at a steady rate, so the distance it falls grows with the square of the time: twice as long, four times as far. That's why a ruler can be a stopwatch.",
        formula: "distance = ½ × g × time², g = 9.81 m/s²; so time = √(2 × distance ÷ g)",
        seen: "Where you catch the ruler gives your time: 5 cm → 0.10 s, 20 cm → 0.20 s, 45 cm → 0.30 s." },
      { name: "The speed of a nerve signal", who: "Hermann von Helmholtz", where: "Königsberg, Prussia", year: "1850",
        text: "People thought nerve signals were instant. Helmholtz stimulated a frog's nerve at two places and timed when the muscle twitched: the signal travelled at only about 27 m/s. In people, the fastest nerves carry signals at about 60 to 100 m/s.",
        formula: "speed = distance ÷ time; 0.9 m of nerve at 60 m/s → 15 ms",
        seen: "'Where the time went': the trip down your nerves is short; most of your reaction is your brain." },
      { name: "Timing a decision", who: "Franciscus Donders", where: "Utrecht, Netherlands", year: "1868",
        text: "Donders timed people reacting to a single signal, then to a choice between signals. The difference is the time the brain takes to choose: the first measurement of a thought.",
        formula: "time to choose = choice reaction − simple reaction",
        seen: "Compare 🚦 Green only with 👁 See it: the extra time is your brain choosing." }
    ]
  },
  history: {
    line: "You'll meet Agassiz's ice ages (1840), Wegener's drifting continents (1912) and Libby's radiocarbon clock (1949).",
    laws: [
      { name: "The Ice Ages", who: "Louis Agassiz", where: "Neuchâtel, Switzerland", year: "1840",
        text: "Agassiz saw scratched rocks and huge boulders far from any mountain, and realised glaciers had once covered much of Europe and North America. People had thought a great flood moved the boulders.",
        formula: "scratched bedrock + stray boulders + gravel hills → ice was here",
        seen: "🧊 The Ice Age step: where the ice sheets reached, 20,000 years ago." },
      { name: "The continents move", who: "Alfred Wegener", where: "Frankfurt, Germany", year: "1912",
        text: "Wegener noticed the coasts of Africa and South America fit like a jigsaw, with the same fossils and rocks on both. He said the continents had once been joined (Pangaea) and drifted apart. Most scientists laughed; 50 years later, plate tectonics proved him right.",
        formula: "plates move a few cm a year: × 250 million years = thousands of km",
        seen: "🦕 Deep time: your place on the map of the continents 66 to 400 million years ago." },
      { name: "A clock in every living thing", who: "Willard Libby", where: "Chicago, USA", year: "1949",
        text: "Living things take in a little radioactive carbon-14; after they die it halves every 5,730 years. Measuring what's left in old wood, bone or charcoal tells its age. It won the Nobel Prize in 1960.",
        formula: "carbon-14 left = ½^(age ÷ 5,730 years)",
        seen: "How we know when the oldest places near you were built and used: dates from records, and from carbon-14 in what they left behind." }
    ]
  },
  molecule: {
    line: "You'll meet Kekulé's bonds (1858), van 't Hoff's tetrahedral carbon (1874), Lewis's shared electron pairs (1916) and Gillespie and Nyholm's shapes (1957).",
    laws: [
      { name: "Each atom makes a fixed number of bonds", who: "August Kekulé", where: "Heidelberg, Germany", year: "1858",
        text: "Kekulé saw that carbon always joins to four other atoms, hydrogen to one, oxygen to two. With that rule chemists could draw molecules as atoms joined by lines, for the first time.",
        formula: "H makes 1 bond, O 2, N 3, C 4, Cl 1",
        seen: "The tray shows how many bonds each atom makes; a full atom refuses another." },
      { name: "Carbon is a tetrahedron", who: "Jacobus van 't Hoff", where: "Utrecht, Netherlands", year: "1874",
        text: "Aged 22, van 't Hoff said carbon's four bonds point to the corners of a tetrahedron, not flat on paper. It explained why some molecules come in mirror-image forms. He won the first Nobel Prize in Chemistry (1901).",
        formula: "4 bonds → corners of a tetrahedron, 109.5° apart",
        seen: "A lone carbon shows four dashed slots, pointing to a tetrahedron's corners; methane is a perfect one." },
      { name: "A bond is a shared pair of electrons", who: "Gilbert N. Lewis", where: "Berkeley, USA", year: "1916",
        text: "Lewis said two atoms bond by sharing a pair of electrons, and that atoms share until their outer shell holds 8 (hydrogen: 2). Pairs that aren't shared are lone pairs.",
        formula: "bonds = 8 − outer electrons (C 4, N 3, O 2, Cl 1)",
        seen: "The purple dots are lone pairs; the 'how many bonds' investigation finds Lewis's rule." },
      { name: "Electron pairs push apart (VSEPR)", who: "Ronald Gillespie and Ronald Nyholm", where: "London, UK", year: "1957",
        text: "Electron pairs around an atom repel, so they spread as far apart as they can; lone pairs push harder than bonds. From that one rule you can predict a molecule's shape.",
        formula: "2 directions: 180° · 3: 120° · 4: 109.5° (107° with 1 lone pair, 104.5° with 2)",
        seen: "Every finished molecule's shape and angle, and why water is bent." }
    ]
  },
  colour: {
    line: "You'll meet Newton's prism (1672), Young's three colour sensors (1802), Maxwell's first colour photograph (1861) and Wright and Guild's colour matching (1931).",
    laws: [
      { name: "White light holds every colour", who: "Isaac Newton", where: "Cambridge, England", year: "1672",
        text: "Newton split sunlight into a rainbow with a glass prism, then sent one colour through a second prism: it stayed the same colour. So the colours were already in the white light, not made by the glass. He bent the rainbow's two ends round to meet in a circle, adding purple, which isn't in the rainbow.",
        formula: "white light = every colour, violet (about 400 nm) to red (about 700 nm)",
        seen: "The rainbow strip along the bottom, and the purples off its end." },
      { name: "Three colour sensors, and light is a wave", who: "Thomas Young", where: "London, England", year: "1802",
        text: "Young showed light is a wave and measured its wavelength: under a thousandth of a millimetre, shorter for blue than for red. He guessed the eye has just three kinds of colour sensor, so every colour we see is a mix of three. He was right: the three kinds of cone.",
        formula: "speed of light = frequency × wavelength; red ≈ 650 nm, green ≈ 530 nm, blue ≈ 450 nm",
        seen: "The magnified wave from each colour you tap: red's waves are longer than blue's." },
      { name: "A colour photograph from three", who: "James Clerk Maxwell", where: "London, England", year: "1861",
        text: "Maxwell had a tartan ribbon photographed three times, through red, green and blue filters, then shone the three pictures on top of each other through the same filters: the first colour photograph. Every screen and camera still works this way.",
        formula: "any colour ≈ some red + some green + some blue light",
        seen: "💡 Mix lights: three spotlights copy the colours around you." },
      { name: "Measuring colour", who: "William Wright and John Guild", where: "London, England", year: "1928–1931",
        text: "They asked people to match each rainbow colour by mixing red, green and blue lights, and wrote down how much of each. Some colours could only be matched by adding red to the colour instead. Their results became the CIE 1931 colour chart, used to describe colours ever since.",
        formula: "a colour's place on the chart → the rainbow colour it looks like (its dominant wavelength)",
        seen: "The nanometres shown for each colour come from this chart." }
    ]
  },
  sound: {
    line: "You'll meet Mersenne's vibrations (1636), Newton and Laplace's speed of sound (1687, 1816) and Bernoulli's organ pipes (1762).",
    laws: [
      { name: "Pitch is vibrations a second", who: "Marin Mersenne", where: "Paris, France", year: "1636",
        text: "Mersenne showed that a note's pitch is set by how many times a second the string vibrates: twice as many, an octave higher. He also timed echoes and found that high and low notes, loud and soft, all travel at the same speed.",
        formula: "pitch = frequency (waves a second, hertz); an octave up = twice the frequency",
        seen: "The number above your mouth: waves a second. 🔊 Tapped harder, the pitch stays put." },
      { name: "The speed of sound", who: "Isaac Newton, then Pierre-Simon Laplace", where: "Cambridge, England; Paris, France", year: "1687, 1816",
        text: "Newton worked out the speed of sound from how springy and how heavy air is, but got about 15% too little. Laplace found why: squeezed air warms up, which makes it springier. Every note travels at this one speed, so a higher note must have shorter waves.",
        formula: "speed = frequency × wavelength; 343 m/s in air at 20 °C (331 + 0.6 × °C)",
        seen: "The rings: one wavelength apart, life-size. 🎵 Higher notes, closer rings." },
      { name: "The note of a pipe", who: "Daniel Bernoulli (and Lord Rayleigh)", where: "Basel, Switzerland (Rayleigh: Cambridge, England)", year: "1762 (1877)",
        text: "Bernoulli worked out how air vibrates in organ pipes: a pipe closed at one end holds a quarter of a wave, so its note's wave is four times the pipe's length. Rayleigh found the air just outside the open end joins in too, adding about 0.6 times the pipe's radius.",
        formula: "frequency = speed ÷ (4 × (length + 0.6 × radius))",
        seen: "🥤 Straws: shorter, higher. From your straws, your own speed of sound." }
    ]
  },
  logic: {
    line: "You'll meet Boole's algebra of 1s and 0s (1854), Sheffer's one gate for everything (1913), Shannon's switching circuits (1937) and Stibitz's kitchen-table adder (1937).",
    laws: [
      { name: "Logic is algebra with 1 and 0", who: "George Boole", where: "Cork, Ireland", year: "1854",
        text: "Boole, a self-taught schoolteacher's son, showed that true and false can be worked with like numbers, using AND, OR and NOT. Nobody had a use for it for 80 years.",
        formula: "1 AND 1 = 1 · 1 OR 0 = 1 · NOT 1 = 0",
        seen: "Every gate on the bench, and the formulas under each lamp." },
      { name: "One gate can make all the others", who: "Henry Sheffer (and Charles Peirce, 1880)", where: "Harvard, USA", year: "1913",
        text: "Sheffer proved that a single operation, NOT AND, is enough to build every other piece of logic. Peirce had found it 33 years earlier but never published it.",
        formula: "NOT A = A NAND A · A OR B = (NOT A) NAND (NOT B)",
        seen: "The NAND-only question: NOT, AND and OR from NAND gates." },
      { name: "Switches can do Boole's algebra", who: "Claude Shannon", where: "MIT, USA", year: "1937",
        text: "Aged 21, Shannon showed in his master's thesis that circuits of switches compute Boole's logic: switches in a row make AND, side by side make OR. It's been called the most important master's thesis ever written: it's how every computer is designed.",
        formula: "switches in series = AND · in parallel = OR",
        seen: "The switches and lamps: a circuit answering a logic question." },
      { name: "A machine that adds in binary", who: "George Stibitz", where: "Bell Labs, New York, USA", year: "1937",
        text: "Stibitz built a binary adder on his kitchen table from two telephone relays, two torch bulbs and strips cut from a tobacco tin. His wife called it the Model K, for kitchen. Machines like it led to the first computers.",
        formula: "sum = A XOR B · carry = A AND B (1 + 1 = 10)",
        seen: "Your half adder and full adder, and the carry rippling through a 4-bit adder." }
    ]
  }
};

/* Fill every [data-laws] and [data-law-line] in the page. */
export function renderLaws(root) {
  (root || document).querySelectorAll("[data-laws]").forEach(function(box) {
    var set = LAWS[box.getAttribute("data-laws")];
    if (!set) return;
    box.textContent = "";
    var h = document.createElement("h3");
    h.textContent = "📜 The laws behind it";
    box.appendChild(h);
    set.laws.forEach(function(law) {
      var card = document.createElement("div");
      card.className = "law";
      var title = document.createElement("b");
      title.textContent = law.name;
      var who = document.createElement("small");
      who.textContent = law.who + " · " + law.where + " · " + law.year;
      var text = document.createElement("p");
      text.textContent = law.text;
      var formula = document.createElement("code");
      formula.textContent = law.formula;
      var seen = document.createElement("p");
      seen.className = "seen";
      seen.textContent = "In this experiment: " + law.seen;
      [title, who, text, formula, seen].forEach(function(el) { card.appendChild(el); });
      box.appendChild(card);
    });
  });
  (root || document).querySelectorAll("[data-law-line]").forEach(function(el) {
    var set = LAWS[el.getAttribute("data-law-line")];
    if (set) el.textContent = "📜 " + set.line;
  });
}
