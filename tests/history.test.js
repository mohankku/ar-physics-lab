import { test, assert, near } from "./harness.js";
import { distance, bearing, compassWord, howFar, parseYear, formatYear, readItems, standingIn, readPictures, underIce, iceAgeHere, climateBand, moved, movedWord, ageBand, sparqlNearby } from "../core/history.js";

test("history: distances and directions", () => {
  near(distance(51.5007, -0.1246, 48.8584, 2.2945) / 1000, 340, 5, "Big Ben to the Eiffel Tower: 340 km");
  near(bearing(0, 0, 1, 0), 0, 1e-9, "due north"); near(bearing(0, 0, 0, 1), 90, 1e-9, "due east");
  assert(compassWord(44) === "north-east" && compassWord(181) === "south" && compassWord(350) === "north", "compass words");
  assert(howFar(345, 90) === "350 m east" && howFar(2400, 270) === "2.4 km west", "how far: " + howFar(345, 90));
});

test("history: years from Wikidata", () => {
  assert(parseYear("+1263-00-00T00:00:00Z") === 1263 && parseYear("-1449-01-01T00:00:00Z") === -1449 && parseYear("0047-01-01T00:00:00Z") === 47, "parse");
  assert(formatYear(1263) === "1263" && formatYear(47) === "AD 47" && formatYear(-1449) === "1449 BC", "format");
  assert(sparqlNearby(51.5, -0.12, 2).indexOf('Point(-0.12000 51.50000)') > 0, "the query puts longitude first");
});

test("history: what stood here, and when", () => {
  const b = (id, name, start, end, lon, lat) => ({ item: { value: "http://www.wikidata.org/entity/" + id }, itemLabel: { value: name }, start: { value: start }, coord: { value: "Point(" + lon + " " + lat + ")" }, ...(end ? { end: { value: end } } : {}) });
  const json = { results: { bindings: [
    b("Q1", "Westminster Abbey", "+0960-01-01T00:00:00Z", null, -0.1273, 51.4994),
    b("Q2", "Savoy Palace", "+1245-01-01T00:00:00Z", "+1381-01-01T00:00:00Z", -0.12, 51.51),
    b("Q2", "Savoy Palace", "+1263-01-01T00:00:00Z", "+1381-01-01T00:00:00Z", -0.12, 51.51),
    b("Q3", "Q3", "+1800-01-01T00:00:00Z", null, -0.12, 51.51),
    b("Q4", "Nelson's Column", "+1843-01-01T00:00:00Z", null, -0.1281, 51.5077)] } };
  const items = readItems(json, 51.508, -0.128);
  assert(items.length === 3 && items[0].name === "Westminster Abbey" && items[1].start === 1245, "oldest first; one per thing (its earliest date); no unnamed ones");
  assert(items[0].dist > 800 && items[0].dist < 1000 && /south/.test(compassWord(items[0].dir)), "the abbey is ~900 m south");
  assert(standingIn(items, 1300).map((i) => i.name).join() === "Westminster Abbey,Savoy Palace", "in 1300: abbey and palace");
  assert(standingIn(items, 1400).map((i) => i.name).join() === "Westminster Abbey", "in 1400: the palace is gone");
  assert(standingIn(items, 1900).length === 2, "in 1900: abbey and column");
});

test("history: old pictures, dated", () => {
  const p = (title, date) => ({ title: "File:" + title, imageinfo: [{ thumburl: "t", descriptionurl: "d", extmetadata: { DateTimeOriginal: { value: date } } }] });
  const pics = readPictures({ query: { pages: { a: p("Horse Guards (15172366070).jpg", "1910"), b: p("Palace of Westminster.jpg", "<span>circa 1890</span>"), c: p("Modern square.jpg", "2014-05-01"), d: p("Jane Smith in 1910.jpg", "1910"), e: { title: "File:x.jpg" } } } });
  assert(pics.length === 2 && pics[0].year === 1890 && pics[1].title === "Horse Guards", "two old pictures of places, oldest first: " + JSON.stringify(pics.map((x) => x.title)));
});

test("history: the last Ice Age", () => {
  const ice = (lat, lon) => underIce(lat, lon);
  assert(ice(55.95, -3.19) && /British/.test(ice(55.95, -3.19).name), "Edinburgh: under ice");
  assert(!ice(51.508, -0.128), "London: just south of the ice");
  assert(ice(41.88, -87.63) && /Laurentide/.test(ice(41.88, -87.63).name), "Chicago: under ice");
  assert(ice(59.33, 18.07) && ice(60.17, 24.94), "Stockholm and Helsinki: under ice");
  assert(!ice(48.86, 2.35) && !ice(41.9, 12.5) && !ice(28.6, 77.2) && !ice(-33.9, 151.2), "Paris, Rome, Delhi, Sydney: no ice sheet");
  assert(ice(46.95, 7.45), "Bern: the Alpine ice");
  assert(ice(-77.8, 166.7), "Antarctica");
  const h = iceAgeHere(51.508, -0.128, 16);
  assert(/mammoths/.test(h.text) && /120 m lower/.test(h.sea), "London: tundra, and the sea further away");
  assert(!iceAgeHere(46.95, 7.45, 540).sea, "high up: no sea note");
});

test("history: deep time", () => {
  assert(climateBand(5).band === "the equator" && climateBand(-20).band === "the tropics" && climateBand(45).band === "the middle latitudes" && climateBand(70).band === "near the pole", "climate bands");
  assert(moved(51.5, 20.4) === "31° further south than today" && moved(51.5, -28.3) === "80° further south than today, in the other hemisphere" && moved(10, 12) === "about the same latitude as today", "how it moved");
  assert(movedWord(51.5, 20) === "south" && movedWord(-30, 10) === "north" && movedWord(5, 7) === "same", "north, south or the same");
  assert(ageBand(50) === "lt100" && ageBand(300) === "100to500" && ageBand(762) === "500to1000" && ageBand(1100) === "gt1000", "age bands");
});

test("history: eras, people, the land and the climate", async () => {
  const H = await import("../core/history.js");
  assert(H.eraOf(-1449).name === "Ancient" && H.eraOf(1263).name === "Medieval" && H.eraOf(1726).name === "Early modern" && H.eraOf(1843).name === "Industrial and modern" && H.eraOf(1990).name === "Recent", "eras");
  assert(H.wikiTitle("https://en.wikipedia.org/wiki/Savoy_Palace") === "Savoy Palace" && H.wikiTitle("en:City of Westminster") === "City of Westminster" && H.wikiTitle("fr:Paris") === null, "Wikipedia titles");
  const pop = H.readPopulation({ results: { bindings: [{ pop: { value: "1011157" }, date: { value: "1801-01-01T00:00:00Z" } }, { pop: { value: "8799728" }, date: { value: "2021-03-21T00:00:00Z" } }, { pop: { value: "8700000" }, date: { value: "2021-01-01T00:00:00Z" } }, { article: { value: "x" } }] } });
  assert(pop.length === 2 && pop[0].year === 1801 && pop[1].pop === 8799728, "population: one per year, the larger count");
  const pr = H.profilePoints(51.5, -0.1, 10, 21);
  assert(pr.we.length === 21 && pr.sn.length === 21 && Math.abs(H.distance(...pr.we[0], ...pr.we[20]) - 20000) < 50 && Math.abs(H.distance(...pr.sn[0], ...pr.sn[20]) - 20000) < 50, "cross-sections 20 km long");
  const geo = H.readGeology({ success: { data: [{ name: "Clastic sediment, Quaternary", lith: "siliciclastic", t_int_age: 0, b_int_age: 2.58, b_int_name: "Quaternary", t_int_name: "Quaternary", color: "#F9F97F" }, { name: "Thames Group", lith: "clay, silt, sand and gravel", t_int_age: 33.9, b_int_age: 56, b_int_name: "Eocene", t_int_name: "Eocene", color: "#FDB46C" }] } });
  assert(geo.rock.name === "Thames Group" && geo.surface && /Quaternary/.test(geo.surface.name), "the bedrock under the loose surface layer");
  assert(H.periodOf(40).name === "Paleogene" && H.periodOf(150).name === "Jurassic" && H.periodOf(1000).name === "Precambrian", "geological periods");
  assert(H.ageRange(33.9, 56) === "34 to 56 million years old" && H.ageRange(0, 2.58) === "up to 2.6 million years old", "age ranges: " + H.ageRange(33.9, 56));
  assert(H.maWords(56) === "56 million" && H.maWords(2.58) === "2.6 million" && H.maWords(0.45) === "450,000", "ages in words");
  const days = [], T = [], P = [];
  for (let m = 1; m <= 12; m++) for (let dd = 1; dd <= 28; dd++) { days.push("2024-" + String(m).padStart(2, "0") + "-" + String(dd).padStart(2, "0")); T.push(m); P.push(1); }
  const cy = H.climateYear({ daily: { time: days, temperature_2m_mean: T, precipitation_sum: P } });
  assert(cy.year === 2024 && cy.temp[0] === 1 && cy.temp[11] === 12 && cy.rain[5] === 28 && Math.abs(cy.mean - 6.5) < 1e-9 && cy.total === 336, "a year by month");
  assert(H.iceGeo().features.length === H.ICE_SHEETS.length + 1, "the ice sheets as shapes");
});

test("history: old pictures that show the place come first", async () => {
  const H = await import("../core/history.js");
  const P = (title, year, desc) => ({ title, year, desc: desc || "" });
  const pics = [P("Portrait of a Young Peasant", 1889), P("Woman bathing", 1890), P("The Roman Forum (veduta)", 1895), P("Piazza Navona", 1880), P("Via Appia", 1872), P("Pantheon from the street", 1900), P("Still life", 1888)];
  const r = H.rankPictures(pics, ["Rome", "Pantheon", "Roman Forum"]);
  assert(r.length === 4 && r[0].title === "The Roman Forum (veduta)" && r.every((x) => !/Woman|Still life|Portrait/.test(x.title)), "four place pictures, best first: " + r.map((x) => x.title).join(" | "));
  assert(H.rankPictures(pics.slice(0, 2), ["Rome"]).length === 2, "too few matches: keep them all");
  const raw = H.readPictures({ query: { pages: { a: { title: "File:x.jpg", imageinfo: [{ thumburl: "t", extmetadata: { DateTimeOriginal: { value: "1890" }, ImageDescription: { value: "<p>Self-portrait with a hat</p>" } } }] } } } });
  assert(raw.length === 0, "self-portraits are left out");
});

test("history: the time machine", async () => {
  const H = await import("../core/history.js");
  const st = H.timeStops(960, 2026);
  assert(st[0].label === "Today" && st.some((s) => s.year === 1300) && st.some((s) => s.year === 950) && !st.some((s) => s.kind === "year" && s.year < 935), "decades to centuries, back to just before the oldest place");
  assert(st.filter((s) => s.kind === "ice").length === 1 && st.filter((s) => s.kind === "deep").map((s) => s.ma).join() === "66,150,250,400", "then the Ice Age and deep time");
  assert(H.timeStops(null, 2026).filter((s) => s.kind === "year").pop().year === 1800, "nothing old found: back to 1800");
  const pop = [{ year: 1801, pop: 1000000 }, { year: 1901, pop: 6500000 }];
  near(H.popAt(pop, 1851), 3750000, 1e-6, "half way"); assert(H.popAt(pop, 1700) === null && H.popAt(pop, 2020) === null, "outside the counts: unknown");
  const al = H.pointsAlong([51.5, -0.2], [51.5, 0.0], 5);
  assert(al.pts.length === 5 && Math.abs(al.length - 13850) < 100, "points along a line, ~13.9 km");
  assert(H.ageTint(2026, 2026) === 0 && H.ageTint(1776, 2026) === 0.5 && H.ageTint(1000, 2026) === 1, "sepia by age");
});
