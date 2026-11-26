import { test, assert, near } from "./harness.js";
import {
  SOLAR_PLANETS, solarPlanet, solarScale, planetAngle, layout, modelRadius, sunRadius, sizeBoost, sizeLike,
  realKm, lightSeconds, keplerRatio, orbitSpeed, nearest, visitRadius, fmtDuration, fmtKm, J2000
} from "../core/solar.js";

test("solar: Kepler's third law holds for every planet (T² = a³ in years and AU)", () => {
  SOLAR_PLANETS.forEach((p) => near(keplerRatio(p), 1, 0.01, p.name));
  near(orbitSpeed(solarPlanet("earth")), 29.8, 0.1, "Earth goes round at 29.8 km/s");
  assert(orbitSpeed(solarPlanet("mercury")) > orbitSpeed(solarPlanet("neptune")) * 8, "the inner planets are much faster");
});

test("solar: planets' angles move with their periods", () => {
  near(planetAngle(solarPlanet("earth"), J2000), 100.46, 1e-9, "Earth at J2000");
  const yr = 365.25 * 86400000, e = solarPlanet("earth");
  near(planetAngle(e, J2000 + yr), 100.46, 1e-6, "one year later: back where it was");
  // March equinox 2024 (20 Mar, 03:06 UTC): the Sun seen from Earth is at 0°, so Earth is at 180°.
  near(planetAngle(e, Date.UTC(2024, 2, 20, 3, 6)), 180, 4, "Earth at the March equinox");
  near(planetAngle(solarPlanet("mars"), J2000 + 1.8808 * yr), 355.45, 0.01, "Mars: back after 1.88 years");
});

test("solar: the layouts", () => {
  const sc = solarScale("garden"), line = layout(sc, "line", 0, 90);
  near(line[2].pos[0], 0, 1e-12, "Earth on the line (x)"); near(line[2].pos[1], 2, 1e-12, "Earth 2 m along the line");
  near(line[7].r, 60.22, 1e-9, "Neptune 60 m away in the garden");
  const today = layout(sc, "today", Date.UTC(2026, 10, 22), 0);
  today.forEach((q, i) => near(Math.hypot(q.pos[0], q.pos[1]), SOLAR_PLANETS[i].a * 2, 1e-9, "same distance today: " + q.id));
});

test("solar: sizes to scale are tiny; light takes hours", () => {
  const sc = solarScale("garden");
  near(sunRadius(sc) * 2 * 1000, 18.6, 0.1, "the Sun: 18.6 mm across");
  near(modelRadius(solarPlanet("earth"), sc) * 2 * 1000, 0.17, 0.01, "Earth: 0.17 mm across");
  assert(sizeLike(sunRadius(sc) * 2) === "a grape", "Sun like " + sizeLike(sunRadius(sc) * 2));
  assert(sizeLike(modelRadius(solarPlanet("earth"), sc) * 2) === "a speck of dust", "Earth like a speck of dust");
  near(sizeBoost(sc, 0.02) * modelRadius(solarPlanet("earth"), sc) * 2, 0.02, 1e-12, "boosted Earth 2 cm");
  near(realKm(2, sc), 149597870.7, 1e-3, "2 m = 1 AU");
  assert(fmtDuration(lightSeconds(2, sc)) === "8 min", "light to Earth: " + fmtDuration(lightSeconds(2, sc)));
  assert(fmtDuration(lightSeconds(60.22, sc)) === "4 h 10 min", "light to Neptune: " + fmtDuration(lightSeconds(60.22, sc)));
  assert(fmtKm(4.5e9) === "4.5 billion km" && fmtKm(5.8e7) === "58 million km", "km text");
});

test("solar: the nearest planet and visiting", () => {
  const sc = solarScale("room"), pts = layout(sc, "line", 0, 0);
  const n = nearest(pts, [0.52, 0.05]);
  assert(n.id === "earth" && n.d < 0.06, "next to Earth: " + n.id);
  assert(visitRadius(sc, "earth") === 0.15, "small in a room: 15 cm");
  assert(visitRadius(solarScale("park"), "neptune") === 1.5 && visitRadius(solarScale("park"), "mercury") < 1.5, "1.5 m at most");
});
