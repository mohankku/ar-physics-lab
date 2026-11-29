/**
 * The solar system to scale, for walking through it.
 *
 * Planets on circular orbits in one flat plane (the real orbits are
 * nearly circles and nearly flat: good to a few degrees for a model you
 * walk through). Each planet's angle today comes from its mean longitude
 * at J2000 (1 Jan 2000, 12:00) and its period. Distances in AU (the
 * Earth–Sun distance); the model's scale says how many metres one AU is.
 *
 * Positions are on the floor plane: [x, z] in metres from the Sun.
 * @module core/solar
 */

export const AU_KM = 149597870.7;
export const SUN_R_KM = 695700;
export const LIGHT_S_PER_AU = 499.005;     // seconds light takes to cross 1 AU
export const DAY_MS = 86400000;
export const J2000 = Date.UTC(2000, 0, 1, 12);

/* a: AU; T: years; R: km; L0: mean longitude at J2000 (deg). */
export const SOLAR_PLANETS = [
  { id: "mercury", name: "Mercury", icon: "☿", a: 0.3871, T: 0.2408, R: 2440, L0: 252.25, color: "#a8a29e",
    fact: "The fastest planet: a year is 88 days. Days are hot enough to melt lead, nights −180 °C." },
  { id: "venus", name: "Venus", icon: "♀", a: 0.7233, T: 0.6152, R: 6052, L0: 181.98, color: "#fcd34d",
    fact: "The hottest planet (465 °C) under thick clouds. It spins backwards, very slowly." },
  { id: "earth", name: "Earth", icon: "🌍", a: 1.0, T: 1.0, R: 6371, L0: 100.46, color: "#60a5fa",
    fact: "Home: the only planet we know with life, and with liquid water on its surface." },
  { id: "mars", name: "Mars", icon: "♂", a: 1.5237, T: 1.8808, R: 3390, L0: 355.45, color: "#f87171",
    fact: "Red from rusty dust. Half Earth's size, with the tallest volcano we know: Olympus Mons." },
  { id: "jupiter", name: "Jupiter", icon: "♃", a: 5.2026, T: 11.862, R: 69911, L0: 34.40, color: "#fdba74",
    fact: "The biggest planet: 1,300 Earths would fit inside. Its Great Red Spot is a storm bigger than Earth." },
  { id: "saturn", name: "Saturn", icon: "♄", a: 9.5549, T: 29.457, R: 58232, L0: 49.94, color: "#fde68a",
    fact: "Its rings are ice and rock, 280,000 km wide but mostly less than 1 km thick." },
  { id: "uranus", name: "Uranus", icon: "⛢", a: 19.218, T: 84.011, R: 25362, L0: 313.23, color: "#67e8f9",
    fact: "Lies on its side. Found by William Herschel with a telescope in 1781: the first new planet since ancient times." },
  { id: "neptune", name: "Neptune", icon: "♆", a: 30.110, T: 164.79, R: 24622, L0: 304.88, color: "#818cf8",
    fact: "Found in 1846 where Le Verrier's maths (Newton's gravity) said it must be. It has gone round the Sun once since then." }
];
export function solarPlanet(id) { return SOLAR_PLANETS.filter(function(p) { return p.id === id; })[0] || null; }

/* Model scales: metres for one AU, and where each fits. */
export const SOLAR_SCALES = [
  { id: "room", auM: 0.5, name: "Room", note: "Earth 50 cm from the Sun; Neptune 15 m: down a corridor" },
  { id: "garden", auM: 2, name: "Garden", note: "Earth 2 m from the Sun; Neptune 60 m: across a garden or a playground" },
  { id: "park", auM: 10, name: "Park", note: "Earth 10 m from the Sun; Neptune 300 m: along a street or a park" }
];
export function solarScale(id) { return SOLAR_SCALES.filter(function(s) { return s.id === id; })[0] || SOLAR_SCALES[1]; }

/** Days since J2000 for a time in ms. */
export function daysSinceJ2000(ms) { return (ms - J2000) / DAY_MS; }
/** A planet's angle round the Sun (deg, 0–360) at time ms. */
export function planetAngle(p, ms) {
  var a = p.L0 + 360 * daysSinceJ2000(ms) / (p.T * 365.25);
  return ((a % 360) + 360) % 360;
}

/**
 * Where each planet is in the model, metres from the Sun on the floor.
 * layout "line": all in a row along dirDeg (0 = +x), like a planet walk;
 * "today": at their real angles at time ms, the line's direction being 0°.
 * @returns {[{id, pos:[x,z], r (m from the Sun), angle}]}
 */
export function layout(scale, mode, ms, dirDeg) {
  dirDeg = dirDeg || 0;
  return SOLAR_PLANETS.map(function(p) {
    var ang = (mode === "today" ? planetAngle(p, ms) : 0) + dirDeg, rad = ang * Math.PI / 180, r = p.a * scale.auM;
    return { id: p.id, pos: [r * Math.cos(rad), r * Math.sin(rad)], r: r, angle: ang };
  });
}

/** Real sizes in the model (m). */
export function modelRadius(p, scale) { return p.R / AU_KM * scale.auM; }
export function sunRadius(scale) { return SUN_R_KM / AU_KM * scale.auM; }

/** How much bigger to draw planets so Earth is `earthM` metres across (true size is too small to see). */
export function sizeBoost(scale, earthM) { return earthM / (2 * modelRadius(solarPlanet("earth"), scale)); }

/** Something everyday about the size of d metres (to compare model sizes with). */
export function sizeLike(d) {
  var mm = d * 1000;
  var list = [[0.05, "too small to see"], [0.12, "a hair's width"], [0.3, "a speck of dust"], [0.8, "a grain of sand"],
    [1.5, "a grain of salt"], [3, "a poppy seed"], [6, "a peppercorn"], [12, "a pea"], [25, "a grape"], [45, "a ping-pong ball"],
    [90, "a tennis ball"], [180, "a grapefruit"], [400, "a football"], [Infinity, "a beach ball"]];
  for (var i = 0; i < list.length; i++) if (mm < list[i][0]) return list[i][1];
  return list[list.length - 1][1];
}

/** Model metres → real km, and light's travel time (s) over them. */
export function realKm(m, scale) { return m / scale.auM * AU_KM; }
export function lightSeconds(m, scale) { return m / scale.auM * LIGHT_S_PER_AU; }

/** Kepler's third law, T² ÷ a³ (years, AU): 1 for every planet. */
export function keplerRatio(p) { return p.T * p.T / (p.a * p.a * p.a); }

/** The orbital speed (km/s) of a circular orbit: 2πa ÷ T. */
export function orbitSpeed(p) { return 2 * Math.PI * p.a * AU_KM / (p.T * 365.25 * 86400); }

/** The planet nearest a point on the floor, and how far (m). */
export function nearest(points, at) {
  var best = null, bestD = Infinity;
  points.forEach(function(q) { var d = Math.hypot(q.pos[0] - at[0], q.pos[1] - at[1]); if (d < bestD) { bestD = d; best = q; } });
  return { id: best && best.id, d: bestD };
}

/** How close counts as visiting a planet (m): a quarter of the gap to its nearest neighbour, 15 cm to 1.5 m. */
export function visitRadius(scale, id) {
  var i = SOLAR_PLANETS.findIndex(function(p) { return p.id === id; }), a = SOLAR_PLANETS[i].a;
  var gaps = [i > 0 ? a - SOLAR_PLANETS[i - 1].a : a, i < SOLAR_PLANETS.length - 1 ? SOLAR_PLANETS[i + 1].a - a : Infinity];
  return Math.max(0.15, Math.min(1.5, 0.4 * Math.min(gaps[0], gaps[1]) * scale.auM));
}

/** Friendly text for a duration in seconds (light times). */
export function fmtDuration(s) {
  if (s < 90) return Math.round(s) + " s";
  if (s < 5400) return Math.round(s / 60) + " min";
  var h = Math.floor(s / 3600), m = Math.round((s - h * 3600) / 60);
  return h + " h" + (m ? " " + m + " min" : "");
}
/** Friendly km: "58 million km", "4.5 billion km". */
export function fmtKm(km) {
  if (km >= 1e9) return (km / 1e9).toFixed(km >= 1e10 ? 0 : 1) + " billion km";
  if (km >= 1e6) return Math.round(km / 1e6) + " million km";
  return Math.round(km).toLocaleString("en") + " km";
}
