/**
 * Your place through time: what was here, and when.
 *  - Built and founded near here: places and buildings with a founding date
 *    (Wikidata), so you can see what stood here in any year.
 *  - Old pictures (Wikimedia Commons), dated.
 *  - The last Ice Age, about 20,000 years ago: was this place under an ice
 *    sheet? (Approximate outlines of the big ice sheets at their largest.)
 *  - Deep time: where this piece of crust was 66 to 400 million years ago,
 *    from a plate-tectonic model (GPlates, Merdith et al. 2021), and the
 *    climate band that latitude was in.
 * Pure functions: distances and directions, the ice outlines, reading the
 * data services' answers. No DOM, no network.
 * @module core/history
 */

var R_EARTH = 6371000;
function rad(d) { return d * Math.PI / 180; }

/* Distance between two points on the Earth (m). */
export function distance(lat1, lon1, lat2, lon2) {
  var dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1), a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(a)));
}
/* The compass direction from point 1 to point 2 (degrees, 0 = north, 90 = east). */
export function bearing(lat1, lon1, lat2, lon2) {
  var y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2)), x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
var WORDS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
export function compassWord(deg) { return WORDS[Math.round(((deg % 360) + 360) % 360 / 45) % 8]; }
/* "350 m north-east", "2.4 km west". */
export function howFar(m, deg) { return (m < 1000 ? Math.round(m / 10) * 10 + " m" : (m / 1000).toFixed(m < 10000 ? 1 : 0) + " km") + " " + compassWord(deg); }

/* ---------- years ---------- */
/* A Wikidata time ("+1263-00-00T00:00:00Z", "-1449-01-01T…") → a year (negative = BC). */
export function parseYear(s) {
  var m = /^([+-]?)(\d{1,})-/.exec(String(s || ""));
  if (!m) return null;
  var y = parseInt(m[2], 10);
  return m[1] === "-" ? -y : y;
}
/* 1263 → "1263"; 47 → "AD 47"; -1449 → "1449 BC". */
export function formatYear(y) { return y < 0 ? -y + " BC" : y < 1000 ? "AD " + y : String(y); }
/* How long ago, in words: "about 760 years ago". */
export function yearsAgo(y, now) { var a = (now || new Date().getFullYear()) - y; return a < 2 ? "this year" : "about " + (a < 100 ? a : Math.round(a / 10) * 10).toLocaleString("en") + " years ago"; }

/* ---------- built and founded near here (Wikidata) ---------- */
/* A SPARQL query for things within `km` of the point that have a founding date (P571), and maybe an end (P576), picture (P18) and English Wikipedia article. */
export function sparqlNearby(lat, lon, km, limit) {
  return "SELECT ?item ?itemLabel ?start ?end ?coord ?image ?article WHERE { " +
    "SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center \"Point(" + lon.toFixed(5) + " " + lat.toFixed(5) + ")\"^^geo:wktLiteral . bd:serviceParam wikibase:radius \"" + km + "\" . } " +
    "?item wdt:P571 ?start . OPTIONAL { ?item wdt:P576 ?end . } OPTIONAL { ?item wdt:P18 ?image . } " +
    "OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . } " +
    "SERVICE wikibase:label { bd:serviceParam wikibase:language \"en\" . } } ORDER BY ?start LIMIT " + (limit || 80);
}
/* Wikidata's answer → [{id, name, start, end, lat, lon, image, article, dist, dir}], one per thing (its earliest date), oldest first. */
export function readItems(json, lat, lon) {
  var by = {};
  ((json && json.results && json.results.bindings) || []).forEach(function(b) {
    var id = b.item && b.item.value.split("/").pop(), start = parseYear(b.start && b.start.value);
    if (!id || start == null) return;
    var name = b.itemLabel && b.itemLabel.value;
    if (!name || /^Q\d+$/.test(name)) return;                     // no English name
    var m = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(b.coord && b.coord.value || ""), plat = m ? +m[2] : lat, plon = m ? +m[1] : lon;
    var it = by[id];
    if (it && it.start <= start) return;
    by[id] = { id: id, name: name, start: start, end: b.end ? parseYear(b.end.value) : (it && it.end) || null, lat: plat, lon: plon,
      image: b.image ? b.image.value.replace(/^http:/, "https:") : (it && it.image) || null, article: b.article ? b.article.value : (it && it.article) || null,
      dist: distance(lat, lon, plat, plon), dir: bearing(lat, lon, plat, plon) };
  });
  return Object.keys(by).map(function(k) { return by[k]; }).sort(function(a, b) { return a.start - b.start; });
}
/* What stood here in `year`: founded by then, and not yet gone. */
export function standingIn(items, year) { return items.filter(function(it) { return it.start <= year && (it.end == null || it.end > year); }); }
/* A thumbnail address for a Wikimedia Commons file address. */
export function thumb(url, w) { return url ? url.replace(/^http:/, "https:") + (url.indexOf("?") < 0 ? "?" : "&") + "width=" + (w || 320) : null; }

/* ---------- old pictures (Commons) ---------- */
/* Commons' answer (search with imageinfo + extmetadata) → [{title, year, thumb, page, by}] dated before `before`, oldest first. */
export function readPictures(json, before) {
  before = before || 1960;
  var out = [];
  var pages = (json && json.query && json.query.pages) || {};
  Object.keys(pages).forEach(function(k) {
    var p = pages[k], ii = p.imageinfo && p.imageinfo[0];
    if (!ii) return;
    var md = ii.extmetadata || {}, raw = String((md.DateTimeOriginal && md.DateTimeOriginal.value) || "").replace(/<[^>]+>/g, " ");
    var m = /\b(1[0-9]\d\d)\b/.exec(raw);
    if (!m || +m[1] >= before) return;
    var title = String(p.title || "").replace(/^File:/, "").replace(/\.[a-z]+$/i, "").replace(/[_]/g, " ").replace(/\s*\(\d{6,}\)$/, "");
    // Skip portraits of people that only mention a year ("Jane Smith in 1910"): we want places.
    if (/\b(portrait|in \d{4}\)?$)/i.test(title)) return;
    var desc = md.ImageDescription ? String(md.ImageDescription.value).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300) : "";
    if (/\b(self-portrait|portrait of|ritratto|bildnis|retrato)\b/i.test(title + " " + desc)) return;
    var co = p.coordinates && p.coordinates[0];
    out.push({ title: title, year: +m[1], thumb: ii.thumburl || ii.url, page: ii.descriptionurl || null, by: md.Artist ? String(md.Artist.value).replace(/<[^>]+>/g, "").trim().slice(0, 80) : null, desc: desc, lat: co ? co.lat : null, lon: co ? co.lon : null });
  });
  return out.sort(function(a, b) { return a.year - b.year; });
}

/* Words that suggest a picture shows a place (not a person, or a painting that only hangs here). */
var PLACE_WORDS = /\b(view|views|street|streets|square|piazza|plaza|place|platz|via|road|bridge|ponte|river|harbou?r|port|castle|palace|palazzo|church|cathedral|chiesa|tower|gate|wall|walls|ruins?|forum|temple|market|panorama|veduta|vue|ansicht|map|plan|aerial|skyline|quay|canal|garden|park|station|monument|column|obelisk|fountain|fontana|arch|hill|village|town|city)\b/i;
/* Put the pictures that show places first: ones naming the town or a nearby place, or with place words. If enough match, keep only those. */
export function rankPictures(pics, names) {
  var words = [];
  (names || []).forEach(function(n) { String(n || "").toLowerCase().split(/[^a-zà-ÿ]+/).forEach(function(w) { if (w.length >= 5 && words.indexOf(w) < 0) words.push(w); }); });
  var score = function(pc) {
    var t = (pc.title + " " + (pc.desc || "")).toLowerCase(), sc = 0;
    words.forEach(function(w) { if (t.indexOf(w) >= 0) sc += 2; });
    if (PLACE_WORDS.test(t)) sc += 1;
    return sc;
  };
  var scored = pics.map(function(pc) { return { pc: pc, sc: score(pc) }; }), good = scored.filter(function(x) { return x.sc > 0; });
  var use = good.length >= 4 ? good : scored;
  return use.sort(function(a, b) { return b.sc - a.sc || a.pc.year - b.pc.year; }).map(function(x) { return x.pc; });
}

/* ---------- the last Ice Age (about 20,000 years ago) ---------- */
/* Approximate outlines of the big ice sheets at their largest ([lon, lat] corners), from maps of the Last Glacial Maximum. */
export var ICE_SHEETS = [
  { name: "the Laurentide and Cordilleran ice sheets", thick: "up to 3 km", pts: [[-150, 61], [-140, 60], [-133, 56], [-125, 49], [-122.5, 47.2], [-117, 48.5], [-110, 48.7], [-104, 48], [-98, 45.5], [-95.5, 42.5], [-93, 41.5], [-90.5, 39], [-88.5, 38], [-85, 39.2], [-82, 40.5], [-79, 41.5], [-76, 41.3], [-74.2, 40.55], [-72, 40.9], [-70, 41.3], [-66, 43], [-62, 44.5], [-57, 46.5], [-52.5, 47], [-55, 52], [-60, 58], [-64, 63], [-68, 70], [-75, 76], [-80, 82], [-95, 82], [-120, 77], [-135, 70], [-138, 68], [-145, 64]] },
  { name: "the Greenland ice sheet", thick: "about 3 km", pts: [[-73, 78], [-60, 82.5], [-30, 83.5], [-15, 81], [-18, 70], [-30, 66], [-42, 59.5], [-50, 61], [-54, 67], [-58, 75]] },
  { name: "the Scandinavian and British–Irish ice sheets", thick: "up to 3 km", pts: [[-11, 54], [-10.5, 57], [-7, 59.5], [-1, 61], [5, 62], [9, 66], [14, 70], [20, 71.5], [30, 74], [45, 77], [60, 78], [70, 75], [64, 70], [52, 66], [42, 63], [35, 59], [31, 55.5], [27, 54], [22, 52.6], [17, 52.4], [13, 52.6], [9, 53.6], [6, 54.2], [2.5, 53.5], [1, 52.9], [-1.5, 52.3], [-3.5, 51.7], [-6, 52.1], [-9, 51.6], [-10.5, 52.5]] },
  { name: "the Alpine ice cap", thick: "up to 2 km", pts: [[5.2, 44.3], [6.2, 46.2], [7.5, 47.6], [10, 47.9], [13.5, 47.8], [16, 46.8], [14, 46], [11, 45.7], [8, 45.4], [6.8, 44.6]] },
  { name: "the Patagonian ice sheet", thick: "about 1 km", pts: [[-74.5, -38], [-71, -38], [-70.8, -45], [-70.5, -52], [-67.5, -55], [-70, -56], [-75.5, -53], [-76, -46]] }
];
function inPoly(lon, lat, pts) {
  var inside = false;
  for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    var a = pts[i], b = pts[j];
    if ((a[1] > lat) !== (b[1] > lat) && lon < (b[0] - a[0]) * (lat - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
/* Was (lat, lon) under an ice sheet at the height of the last Ice Age? The sheet, or null. Antarctica (south of 60°S) always. */
export function underIce(lat, lon) {
  if (lat < -60) return { name: "the Antarctic ice sheet", thick: "up to 4 km" };
  for (var i = 0; i < ICE_SHEETS.length; i++) if (inPoly(lon, lat, ICE_SHEETS[i].pts)) return ICE_SHEETS[i];
  return null;
}
/* What the Ice Age was like here: under ice, or how much colder and where the sea was. elev: metres above today's sea level. */
export function iceAgeHere(lat, lon, elev) {
  var ice = underIce(lat, lon), out = { ice: ice, seaDrop: 120 };
  if (ice) out.text = "Here was " + ice.name + ": ice " + ice.thick + " thick, on top of where you are now. It pressed the land down, and as it melted it left boulders, hills of gravel and lakes.";
  else if (Math.abs(lat) > 40) out.text = "No ice sheet right here, but it was much colder: cold, dry grassland (tundra and steppe) with mammoths, woolly rhinos and reindeer. Summers were short and the ground was frozen deep down.";
  else out.text = "No ice sheet here, but it was colder and drier than today, by around 5 °C on average across the Earth.";
  if (elev != null && elev < 120) out.sea = "The sea was about 120 m lower, because so much water was locked up in ice. Here, " + Math.round(elev) + " m above today's sea, the coast was further away: land that's under the sea today was dry.";
  return out;
}

/* ---------- deep time ---------- */
export var DEEP = [
  { ma: 66, name: "66 million years ago", age: "the end of the dinosaurs", life: "the last dinosaurs, like Tyrannosaurus and Triceratops; flowering plants; small mammals. Then an asteroid hit, near Mexico." },
  { ma: 150, name: "150 million years ago", age: "the Jurassic", life: "huge long-necked dinosaurs like Diplodocus, Stegosaurus, the first birds (Archaeopteryx); seas full of ichthyosaurs and ammonites." },
  { ma: 250, name: "250 million years ago", age: "Pangaea, after the Great Dying", life: "all the continents joined as one, Pangaea. Most living things had just died out; the first dinosaurs' ancestors were appearing." },
  { ma: 400, name: "400 million years ago", age: "the Devonian, the age of fishes", life: "fish with armour and jaws ruled the seas; the first forests and the first animals with legs crawled onto land." }
];
/* What climate a latitude has (deep time was mostly warmer, with little or no polar ice). */
export function climateBand(lat) {
  var a = Math.abs(lat);
  if (a < 10) return { band: "the equator", text: "hot and wet all year, like a rainforest" };
  if (a < 30) return { band: "the tropics", text: "hot; often deserts, or warm seas with reefs" };
  if (a < 60) return { band: "the middle latitudes", text: "warm to mild, with seasons" };
  return { band: "near the pole", text: "cold and dark in winter, though warmer than polar regions today" };
}
/* How the place moved: compared with today's latitude. */
export function moved(latNow, latThen) {
  var d = latThen - latNow;
  if (Math.abs(d) < 5) return "about the same latitude as today";
  return Math.abs(Math.round(d)) + "° further " + (d > 0 ? "north" : "south") + " than today" + ((latNow > 0) !== (latThen > 0) ? ", in the other hemisphere" : "");
}
/* The answer to "was it further north, further south, or about the same?" */
export function movedWord(latNow, latThen) { var d = latThen - latNow; return Math.abs(d) < 5 ? "same" : d > 0 ? "north" : "south"; }

/* ---------- predictions ---------- */
/* The band of an age in years, for "how old is the oldest thing near here?" */
export function ageBand(years) { return years < 100 ? "lt100" : years < 500 ? "100to500" : years < 1000 ? "500to1000" : "gt1000"; }

/* ---------- more evidence: eras, people, the land, the climate ---------- */
/* The broad era a year falls in, with a colour for timelines. */
export var ERAS = [
  { name: "Prehistory", to: -3000, color: "#a16207" }, { name: "Ancient", to: 500, color: "#b45309" }, { name: "Medieval", to: 1500, color: "#7c3aed" },
  { name: "Early modern", to: 1800, color: "#2563eb" }, { name: "Industrial and modern", to: 1945, color: "#0f766e" }, { name: "Recent", to: 99999, color: "#475569" }
];
export function eraOf(y) { for (var i = 0; i < ERAS.length; i++) if (y < ERAS[i].to) return ERAS[i]; return ERAS[ERAS.length - 1]; }
/* "https://en.wikipedia.org/wiki/Savoy_Palace" or "en:Savoy Palace" → "Savoy Palace" (English only, else null). */
export function wikiTitle(s) {
  s = String(s || "");
  var m = /en\.wikipedia\.org\/wiki\/(.+)$/.exec(s);
  if (m) return decodeURIComponent(m[1]).replace(/_/g, " ");
  m = /^en:(.+)$/.exec(s);
  return m ? m[1] : null;
}
/* Population counts (Wikidata P1082 with dates) → [{year, pop}], one per year, oldest first. */
export function readPopulation(json) {
  var by = {};
  ((json && json.results && json.results.bindings) || []).forEach(function(b) {
    if (!b.pop || !b.date) return;
    var y = parseYear(b.date.value), p = +b.pop.value;
    if (y == null || !(p > 0)) return;
    if (!by[y] || by[y] < p) by[y] = p;
  });
  return Object.keys(by).map(function(y) { return { year: +y, pop: by[y] }; }).sort(function(a, b) { return a.year - b.year; });
}
export function sparqlPeople(q) {
  return "SELECT ?pop ?date ?article WHERE { OPTIONAL { ?article schema:about wd:" + q + " ; schema:isPartOf <https://en.wikipedia.org/> . } " +
    "OPTIONAL { wd:" + q + " p:P1082 ?s . ?s ps:P1082 ?pop ; pq:P585 ?date . } } ORDER BY ?date";
}
/* Points for two cross-sections through (lat, lon): west→east and south→north, ±km, n points each. */
export function profilePoints(lat, lon, km, n) {
  var dLat = km / 111.32, dLon = km / (111.32 * Math.max(0.05, Math.cos(rad(lat)))), we = [], sn = [];
  for (var i = 0; i < n; i++) { var t = -1 + 2 * i / (n - 1); we.push([lat, lon + dLon * t]); sn.push([lat + dLat * t, lon]); }
  return { we: we, sn: sn };
}
/* The bedrock (Macrostrat's answer): the first unit, with its age. */
export function readGeology(json) {
  var d = json && json.success && json.success.data;
  if (!d || !d.length) return null;
  var u = d.filter(function(x) { return !/Quaternary/.test(x.b_int_name || "") || d.length === 1; })[0] || d[0], top = d[0];
  var g = function(x) { return { name: x.name, lith: x.lith, young: x.t_int_age, old: x.b_int_age, from: x.b_int_name, to: x.t_int_name, color: x.color || "#999", descrip: x.descrip || "" }; };
  return { rock: g(u), surface: top !== u && /Quaternary/.test(top.b_int_name || "") ? g(top) : null };
}
/* The geological periods (millions of years ago), with their standard colours. */
export var PERIODS = [
  { name: "Quaternary", to: 2.58, color: "#F9F97F" }, { name: "Neogene", to: 23.03, color: "#FFE619" }, { name: "Paleogene", to: 66, color: "#FD9A52" },
  { name: "Cretaceous", to: 145, color: "#7FC64E" }, { name: "Jurassic", to: 201.4, color: "#34B2C9" }, { name: "Triassic", to: 251.9, color: "#812B92" },
  { name: "Permian", to: 298.9, color: "#F04028" }, { name: "Carboniferous", to: 358.9, color: "#67A599" }, { name: "Devonian", to: 419.2, color: "#CB8C37" },
  { name: "Silurian", to: 443.8, color: "#B3E1B6" }, { name: "Ordovician", to: 485.4, color: "#009270" }, { name: "Cambrian", to: 538.8, color: "#7FA056" },
  { name: "Precambrian", to: 4600, color: "#F74370" }
];
export function periodOf(ma) { for (var i = 0; i < PERIODS.length; i++) if (ma <= PERIODS[i].to) return PERIODS[i]; return PERIODS[PERIODS.length - 1]; }
/* "56 million", "2.6 million", "450,000" years. */
export function maWords(ma) { return ma >= 1 ? (ma >= 10 ? Math.round(ma) : Math.round(ma * 10) / 10).toLocaleString("en") + " million" : Math.round(ma * 1e6).toLocaleString("en"); }
/* "34 to 56 million years old", "450,000 to 2.6 million years old". */
export function ageRange(young, old) {
  if (young >= 1 && old >= 1) return maWords(young).replace(" million", "") + " to " + maWords(old) + " years old";
  if (young < 0.0005) return "up to " + maWords(old) + " years old";
  return maWords(young) + " to " + maWords(old) + " years old";
}
/* A year of daily weather (Open-Meteo archive) → monthly mean temperature and total rain, and the year's averages. */
export function climateYear(json) {
  var d = json && json.daily;
  if (!d || !d.time) return null;
  var t = [], r = [], n = [];
  for (var m = 0; m < 12; m++) { t.push(0); r.push(0); n.push(0); }
  d.time.forEach(function(day, i) { var m = +day.slice(5, 7) - 1, T = d.temperature_2m_mean[i], P = d.precipitation_sum[i]; if (T == null) return; t[m] += T; n[m]++; r[m] += P || 0; });
  if (n.some(function(x) { return !x; })) return null;
  var temp = t.map(function(x, i) { return x / n[i]; }), sumN = n.reduce(function(a, b) { return a + b; }, 0);
  return { year: +d.time[0].slice(0, 4), temp: temp, rain: r, mean: t.reduce(function(a, b) { return a + b; }, 0) / sumN, total: r.reduce(function(a, b) { return a + b; }, 0) };
}
/* The ice sheets as GeoJSON, to draw. */
export function iceGeo() {
  return { type: "FeatureCollection", features: ICE_SHEETS.map(function(s) { return { type: "Feature", properties: { name: s.name }, geometry: { type: "Polygon", coordinates: [s.pts.concat([s.pts[0]])] } }; })
    .concat([{ type: "Feature", properties: { name: "the Antarctic ice sheet" }, geometry: { type: "Polygon", coordinates: [[[-180, -60], [180, -60], [180, -90], [-180, -90], [-180, -60]]] } }]) };
}

/* ---------- the time machine ---------- */
/* The stops of the time machine, from now back: decades and centuries (as far back as the oldest place found), the Ice Age, then deep time. */
export function timeStops(oldest, now) {
  now = now || new Date().getFullYear();
  var ys = [], y = Math.floor(now / 10) * 10, first = Math.min(1800, oldest == null ? 1800 : oldest - 25);
  ys.push(now);
  for (var a = y; a >= 1800; a -= 10) if (a < now) ys.push(a);
  for (var b = 1775; b >= 1000; b -= 25) ys.push(b);
  for (var c = 950; c >= 0; c -= 50) ys.push(c);
  for (var e = -100; e >= -4000; e -= 100) ys.push(e);
  ys = ys.filter(function(v) { return v >= first; });
  return ys.map(function(v) { return { kind: "year", year: v, label: v === now ? "Today" : formatYear(v) }; })
    .concat([{ kind: "ice", year: -18000, label: "20,000 years ago" }])
    .concat(DEEP.map(function(e) { return { kind: "deep", ma: e.ma, label: e.ma + " million years ago" }; }));
}
/* About how many people lived here in `year`: a straight line between the counts; null outside them. */
export function popAt(pop, year) {
  if (!pop || !pop.length || year < pop[0].year || year > pop[pop.length - 1].year + 5) return null;
  for (var i = 1; i < pop.length; i++) if (year <= pop[i].year) { var a = pop[i - 1], b = pop[i]; return a.pop + (b.pop - a.pop) * (year - a.year) / Math.max(1, b.year - a.year); }
  return pop[pop.length - 1].pop;
}
/* n points from a to b ([lat, lon]), evenly along the straight line on the map, and the length (m). */
export function pointsAlong(a, b, n) {
  var out = [];
  for (var i = 0; i < n; i++) { var t = i / (n - 1); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  return { pts: out, length: distance(a[0], a[1], b[0], b[1]) };
}
/* How sepia the map is for a year: none today, full by about 1500. */
export function ageTint(year, now) { return Math.max(0, Math.min(1, ((now || new Date().getFullYear()) - year) / 500)); }
