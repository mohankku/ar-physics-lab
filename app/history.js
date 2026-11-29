/* Experiment 18 in the app: your place through time. A world map: tap
 * 📍 to go to where you are, or tap anywhere. Then investigate the place,
 * predicting first and checking the evidence:
 *  - the oldest things built or founded near here (Wikidata), and a year
 *    slider: what stood here in 1300? 1800?
 *  - old pictures from near here (Wikimedia Commons), dated;
 *  - the last Ice Age, 20,000 years ago: was it under ice?
 *  - deep time: where this land was 66 to 400 million years ago (GPlates),
 *    on a map of the continents then.
 * 📷 Look through time opens the camera with a time slider: what stood
 * nearby in that year (with compass arrows on phones), the Ice Age, deep
 * time, and old pictures faded over the live view.
 * Locations are rounded to about 100 m before being sent to look things up. */
import * as H from "../core/history.js";
import { Sounds } from "../lab/sounds.js";
import { store, $, keepAwake } from "./util.js";
import { makePanels } from "./panels.js";
import { startCamera, stopCamera, cameraError } from "./camera.js";

var LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist/";
var NOW = new Date().getFullYear();
var MODEL = "MERDITH2021";
function r3(x) { return Math.round(x * 1000) / 1000; }           // ~100 m: enough to look things up
function wrapLon(x) { return ((x + 540) % 360) - 180; }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function(c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

export var API = {
  city: function(lat, lon, zoom) { return "https://nominatim.openstreetmap.org/reverse?format=jsonv2&extratags=1&zoom=" + zoom + "&lat=" + lat + "&lon=" + lon; },
  summary: function(title) { return "https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(String(title).replace(/ /g, "_")); },
  people: function(q) { return "https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(H.sparqlPeople(q)); },
  rock: function(lat, lon) { return "https://macrostrat.org/api/v2/geologic_units/map?lat=" + lat + "&lng=" + lon; },
  climate: function(lat, lon, y) { return "https://archive-api.open-meteo.com/v1/archive?latitude=" + lat + "&longitude=" + lon + "&start_date=" + y + "-01-01&end_date=" + y + "-12-31&daily=temperature_2m_mean,precipitation_sum&timezone=UTC"; },
  heights: function(pts) { return "https://api.open-meteo.com/v1/elevation?latitude=" + pts.map(function(q) { return q[0].toFixed(4); }).join(",") + "&longitude=" + pts.map(function(q) { return q[1].toFixed(4); }).join(","); },
  search: function(q) { return "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=" + encodeURIComponent(q); },
  name: function(lat, lon) { return "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=" + lat + "&lon=" + lon; },
  elev: function(lat, lon) { return "https://api.open-meteo.com/v1/elevation?latitude=" + lat + "&longitude=" + lon; },
  wiki: function(lat, lon) { return "https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=" + lat + "%7C" + lon + "&gsradius=2000&gslimit=8&format=json&origin=*"; },
  items: function(lat, lon, km) { return "https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(H.sparqlNearby(lat, lon, km, 80)); },
  pics: function(lat, lon, km) {
    var q = "nearcoord:" + km + "km," + lat + "," + lon + " (engraving OR painting OR drawing OR postcard OR lithograph OR 1860 OR 1880 OR 1890 OR 1900 OR 1910 OR 1920 OR 1930)";
    return "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=50&gsrsearch=" + encodeURIComponent(q) +
      "&prop=imageinfo%7Ccoordinates&colimit=50&iiprop=url%7Cextmetadata&iiextmetadatafilter=DateTimeOriginal%7CArtist%7CImageDescription&iiurlwidth=480&format=json&origin=*";
  },
  plate: function(lat, lon, ma) { return "https://gws.gplates.org/reconstruct/reconstruct_points/?points=" + lon + "," + lat + "&time=" + ma + "&model=" + MODEL; },
  coast: function(ma) { return "https://gws.gplates.org/reconstruct/coastlines_low/?time=" + ma + "&model=" + MODEL; }
};
/* Famous places to jump to, without searching. */
export var PICKS = [
  ["🏛", "Rome", 41.8902, 12.4922], ["🔺", "Giza", 29.9792, 31.1342], ["🏔", "Machu Picchu", -13.1631, -72.545], ["🗽", "New York", 40.7128, -74.006],
  ["🕌", "Delhi", 28.6562, 77.241], ["🏯", "Kyoto", 34.9949, 135.785], ["🏰", "Edinburgh", 55.9486, -3.1999], ["🦘", "Sydney", -33.8568, 151.2153]
];
/* "48.858, 2.294" (or with N/S/E/W) → {lat, lon}, else null. */
export function parseLatLon(t) {
  var m = /^\s*(-?\d+(?:\.\d+)?)\s*°?\s*([NS])?\s*[,; ]\s*(-?\d+(?:\.\d+)?)\s*°?\s*([EW])?\s*$/i.exec(t || "");
  if (!m) return null;
  var lat = +m[1] * (/s/i.test(m[2] || "") ? -1 : 1), lon = +m[3] * (/w/i.test(m[4] || "") ? -1 : 1);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat: lat, lon: lon } : null;
}
var OLDEST = [["lt100", "Less than 100 years"], ["100to500", "100 to 500 years"], ["500to1000", "500 to 1,000 years"], ["gt1000", "More than 1,000 years"]];
var ICE = [["yes", "Yes: under an ice sheet"], ["no", "No ice sheet here"]];
/* Missions on the map: do things, don't just read. */
export var MISSIONS = [
  { id: "oldest", icon: "🎯", focus: "pins", text: "Which place here is the oldest? Tap its pin on the map (the years are hidden until you choose)." },
  { id: "back", icon: "⏳", focus: "y-tm", text: "Drag the time machine (bottom of the map) back until only one place is still standing." },
  { id: "slice", icon: "📏", focus: "y-tool-slice", text: "Slice the land: tap 📏 Slice (left), then tap two points on either side of a hill or a valley." },
  { id: "rock", icon: "🪨", focus: "y-tool-rock", text: "What's underneath? Tap 🪨 Rock (left), then tap the map to find the rock there and its age." },
  { id: "ice", icon: "🧊", focus: "y-jump-ice", text: "Travel back to the Ice Age, 20,000 years ago (drag the time bar, or tap 🧊 Ice Age under it). Was this place under ice?" },
  { id: "dino", icon: "🦕", focus: "y-jump-deep", text: "Travel to 66 million years ago (🦕 deep time): where was this land when the last dinosaurs lived?" }
];
var CLIM = [["warmer", "Warmer than in 1950"], ["colder", "Colder than in 1950"], ["same", "About the same"]];
var CLIM_YEARS = [1950, NOW - 1];
var DEEPQ = [["north", "Further north than today"], ["south", "Further south than today"], ["same", "About where it is now"]];

export var Hist = {
  settings: null, panels: null, map: null, L: null, mapFailed: false, marker: null, pins: null,
  place: null, data: null, preds: {}, year: NOW, era: 250, coasts: {}, busy: 0,
  cam: false, heading: null, stop: 0, comparePic: null, raf: 0, _ui: {},
  missions: {}, tm: 0, tmStops: null, playing: 0, tool: null, slice: null, oldestTries: 0, oldestResult: null, _summaries: {},
  fetchJSON: function(url) { return fetch(url).then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }); },
  getPosition: function() {
    return new Promise(function(ok, no) {
      if (!navigator.geolocation) { no(new Error("This browser can't tell where you are.")); return; }
      navigator.geolocation.getCurrentPosition(function(p) { ok({ lat: p.coords.latitude, lon: p.coords.longitude }); }, no, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
    });
  },

  /* OpenStreetMap's Nominatim asks for at most one request a second: queue them. */
  nomi: function(url) {
    var self = this, now = Date.now(), at = Math.max(now, (this._nomiAt || 0) + 1100);
    this._nomiAt = at;
    return new Promise(function(ok) { setTimeout(ok, at - now); }).then(function() { return self.fetchJSON(url); });
  },
  setText: function(id, text, cls) {
    var key = text + "|" + (cls || "");
    if (this._ui[id] === key) return;
    this._ui[id] = key;
    var el = $(id); el.textContent = text;
    if (cls != null) el.className = cls;
  },
  status: function(msg, cls) { this.setText("y-status", msg, "status" + (cls ? " " + cls : "")); },
  toast: function(msg, kind) {
    var el = $("y-toast");
    el.textContent = msg; el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(function() { el.className = "toast"; }, 5000);
  },

  /* ---- the map ---- */
  loadLeaflet: function() {
    if (this._leaflet) return this._leaflet;
    this._leaflet = new Promise(function(ok, no) {
      if (window.L && window.L.map) { ok(window.L); return; }
      var css = document.createElement("link"); css.rel = "stylesheet"; css.href = LEAFLET + "leaflet.css"; document.head.appendChild(css);
      var s = document.createElement("script"); s.src = LEAFLET + "leaflet.js"; s.onload = function() { ok(window.L); }; s.onerror = function() { no(new Error("offline")); };
      document.head.appendChild(s);
    });
    return this._leaflet;
  },
  makeMap: function() {
    var self = this;
    return this.loadLeaflet().then(function(L) {
      if (self.map) { self.map.invalidateSize(); return; }
      self.L = L;
      self.map = L.map("y-map", { worldCopyJump: true, zoomControl: false, attributionControl: true }).setView([25, 10], 2);
      L.control.zoom({ position: "bottomright" }).addTo(self.map);
      var street = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(self.map);
      var topo = L.tileLayer("https://tile.opentopomap.org/{z}/{x}/{y}.png", { maxZoom: 17, attribution: "Map: © OpenTopoMap (CC-BY-SA), © OpenStreetMap contributors" });
      var sat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" });
      self.layers = { street: street, topo: topo, sat: sat };
      self.layerNow = "street";
      // Keep the map the size of its box (the side panel opens and closes).
      if (window.ResizeObserver) new ResizeObserver(function() { self.map.invalidateSize(); }).observe($("y-map"));
      self.leaders = L.layerGroup().addTo(self.map);
      self.pins = L.layerGroup().addTo(self.map);
      // Pins that would overlap are spread out (or bunched) again at each zoom.
      self.map.on("zoomend", function() { if (self._stand) self.drawPins(self._stand); });
      self.photos = L.layerGroup().addTo(self.map);
      self.iceLayer = L.layerGroup().addTo(self.map);
      self.toolLayer = L.layerGroup().addTo(self.map);
      self.map.on("click", function(e) {
        var lat = e.latlng.lat, lon = wrapLon(e.latlng.lng);
        if (self.tool === "slice") self.sliceTap(lat, lon);
        else if (self.tool === "rock") self.rockTap(lat, lon);
        else if (self.tmStop() && self.tmStop().kind !== "year") self.toast("Come back to today (or a year) on the time machine to choose another place.", "info");
        else self.setPlace(lat, lon, false);
      });
    }).catch(function() { self.mapFailed = true; $("y-map").textContent = "The map couldn't load (offline?). You can still use 📍 to look up where you are."; });
  },
  locate: function() {
    var self = this;
    this.status("Finding where you are… (your browser will ask)", "");
    return this.getPosition().then(function(p) { self.setPlace(p.lat, p.lon, true); }, function(e) {
      var msg = e && e.code === 1 ? "Location is blocked. Allow it in the browser settings, or tap a place on the map." : "Couldn't find where you are" + (e && e.message ? " (" + e.message + ")" : "") + ". Tap a place on the map instead.";
      self.status(msg, "warn"); self.toast(msg, "warn");
    });
  },

  /* ---- go anywhere: search by name, coordinates, or a famous place ---- */
  search: function(text) {
    var self = this, t = String(text || "").trim(), box = $("y-found");
    box.textContent = ""; box.hidden = true;
    if (!t) return Promise.resolve();
    var ll = parseLatLon(t);
    if (ll) { this.setPlace(ll.lat, ll.lon, false); return Promise.resolve(); }
    this.status("Searching for " + t + "…", "");
    return this.nomi(API.search(t)).then(function(list) {
      list = (list || []).filter(function(r) { return isFinite(+r.lat) && isFinite(+r.lon); });
      if (!list.length) { var nf = "Couldn't find " + t + ". Try another spelling, a bigger place, or tap the map."; self.status(nf, "warn"); self.toast(nf, "warn"); return; }
      if (list.length === 1) { self.goTo(+list[0].lat, +list[0].lon, list[0]); return; }
      list.forEach(function(r) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "y-found-item";
        var parts = String(r.display_name || r.name || "").split(", ");
        b.innerHTML = "<b>" + esc(parts[0]) + "</b> <small>" + esc(parts.slice(1, 4).join(", ")) + "</small>";
        b.addEventListener("click", function() { box.hidden = true; self.goTo(+r.lat, +r.lon, r); });
        box.appendChild(b);
      });
      box.hidden = false;
      self.status("Choose one of the places found.", "");
    }, function() { self.status("Couldn't search (offline?). Tap the map instead.", "warn"); });
  },
  goTo: function(lat, lon, r) {
    $("y-found").hidden = true;
    this.setPlace(lat, lon, false);
    // Zoom to the place's size: a country, a city, or a building.
    var bb = r && r.boundingbox;
    if (this.map && bb && bb.length === 4) {
      var span = Math.max(Math.abs(bb[1] - bb[0]), Math.abs(bb[3] - bb[2]));
      this.map.flyTo([lat, lon], span > 10 ? 5 : span > 1 ? 9 : span > 0.1 ? 12 : 15, { duration: 1.2 });
    }
  },

  /* ---- a place: look it up ---- */
  setPlace: function(lat, lon, mine) {
    var self = this, la = r3(lat), lo = r3(lon);
    this.place = { lat: lat, lon: lon, qlat: la, qlon: lo, mine: !!mine, name: null, elev: null, km: 2 };
    this.data = { items: null, pics: null, wiki: null, deep: {}, ice: null, errors: {}, city: null, story: null, history: null, people: null, rock: undefined, climate: null, profile: null };
    this.preds = {}; this.year = NOW; this.comparePic = null;
    this.missions = {}; this._result = null; this._hint = null; this._skipped = {}; this.oldestTries = 0; this.oldestResult = null; this.tm = 0; this.tmStops = null; this.stopPlay(); this.setTool(null);
    $("y-hint").hidden = true; $("y-tm").hidden = false; $("y-tools").hidden = false;
    if (this.map) { this.toolLayer.clearLayers(); this.iceLayer.clearLayers(); this.photos.clearLayers(); $("y-slicecard").hidden = true; }
    if (this.map) {
      var L = this.L;
      if (this.marker) this.marker.remove();
      this.marker = L.circleMarker([lat, lon], { radius: 10, color: "#fff", weight: 3, fillColor: mine ? "#2563eb" : "#f97316", fillOpacity: 1 }).addTo(this.map);
      this.map.flyTo([lat, lon], Math.max(this.map.getZoom(), 14), { duration: 1.2 });
      this.pins.clearLayers();
    }
    this.renderMission();
    this.status((mine ? "You're here" : "This place") + ": looking up its history…", "");
    var pl = this.place, live = function() { return self.place === pl; }, get = function(u) { self.busy++; return self.fetchJSON(u).then(function(x) { self.busy--; return x; }, function(e) { self.busy--; throw e; }); };
    self.busy++; this.nomi(API.name(la, lo)).then(function(j) { self.busy--; return j; }, function(e) { self.busy--; throw e; }).then(function(j) { if (!live()) return; var a = j.address || {}; pl.name = a.suburb || a.neighbourhood || a.village || a.town || a.city_district || a.city || j.name || (j.display_name || "").split(",")[0]; pl.area = [a.city || a.town || a.county, a.country].filter(Boolean).join(", "); self.render(); }).catch(function() {});
    get(API.elev(la, lo)).then(function(j) { if (!live()) return; pl.elev = j.elevation && j.elevation[0]; self.data.ice = H.iceAgeHere(lat, lon, pl.elev); self.render(); }).catch(function() { if (live()) { self.data.ice = H.iceAgeHere(lat, lon, null); self.render(); } });
    get(API.wiki(la, lo)).then(function(j) { if (!live()) return; self.data.wiki = (j.query && j.query.geosearch) || []; self.render(); }).catch(function() {});
    // Things built and founded: within 2 km; if few, 10 km; then 50 km.
    var tryKm = function(km) {
      return get(API.items(la, lo, km)).then(function(j) {
        if (!live()) return;
        var items = H.readItems(j, lat, lon);
        if (items.length < 6 && km < 50) return tryKm(km === 2 ? 10 : 50);
        pl.km = km; self.data.items = items; self.rankPics(); self.tmStops = null; self.render(); self.applyTime(true);
      });
    };
    tryKm(2).catch(function() { if (live()) { self.data.items = []; self.data.errors.items = true; self.render(); } });
    get(API.pics(la, lo, 3)).then(function(j) { if (!live()) return; self.data.picsAll = H.readPictures(j, 1960); self.rankPics(); self.render(); self.applyTime(true); }).catch(function() { if (live()) { self.data.pics = []; self.render(); } });
    // The town or city around it: its story (Wikipedia) and how many people lived there (Wikidata). A bigger area if the town has few counts.
    var city = function(zoom) {
      return self.nomi(API.city(la, lo, zoom)).then(function(j) {
        var tags = (j && j.extratags) || {}, c = { name: j && (j.name || String(j.display_name || "").split(",")[0]), q: tags.wikidata || null, title: H.wikiTitle(tags.wikipedia), pop: [] };
        if (!c.q) return c;
        return get(API.people(c.q)).then(function(pj) {
          c.pop = H.readPopulation(pj);
          var art = ((pj.results && pj.results.bindings) || []).filter(function(b) { return b.article; })[0];
          if (!c.title && art) c.title = H.wikiTitle(art.article.value);
          return c;
        }, function() { return c; });
      });
    };
    city(10).then(function(c) {
      if (!live()) return;
      self.data.city = c; self.rankPics();
      if (c.title) self.loadStory(c.title, pl);
      if (c.pop.length >= 3) { self.data.people = c; self.render(); return; }
      return city(8).then(function(c2) {
        if (!live()) return;
        if (c2.pop.length >= 3) self.data.people = c2;
        if (!c.title && c2.title) self.loadStory(c2.title, pl);
        self.data.people = self.data.people || { name: c.name, pop: c.pop };
        self.render();
      });
    }).catch(function() { if (live()) { self.data.people = { pop: [] }; self.render(); } });
    // The land: the rock underneath (Macrostrat), and two cross-sections of the hills and valleys.
    get(API.rock(la, lo)).then(function(j) { if (!live()) return; self.data.rock = H.readGeology(j); self.render(); }).catch(function() { if (live()) { self.data.rock = null; self.render(); } });
    var pr = H.profilePoints(la, lo, 10, 41);
    get(API.heights(pr.we.concat(pr.sn))).then(function(j) { if (!live()) return; var e = j.elevation || []; if (e.length === 82) { self.data.profile = { we: e.slice(0, 41), sn: e.slice(41) }; self.render(); } }).catch(function() {});
    // The climate: a year in 1950 and last year (ERA5 reanalysis).
    Promise.all(CLIM_YEARS.map(function(y) { return get(API.climate(la, lo, y)).then(H.climateYear); })).then(function(c) { if (!live()) return; if (c[0] && c[1]) { self.data.climate = { then: c[0], now: c[1] }; self.render(); } }).catch(function() {});
    H.DEEP.forEach(function(e) {
      get(API.plate(la, lo, e.ma)).then(function(j) { if (!live()) return; var c = j.coordinates && j.coordinates[0]; if (c) self.data.deep[e.ma] = { lon: c[0], lat: c[1] }; self.render(); }).catch(function() {});
    });
    this.data.ice = H.iceAgeHere(lat, lon, null);
    this.render();
  },
  /* The old pictures that show places first, once we know the town's name and what's nearby. */
  rankPics: function() {
    var d = this.data, p = this.place;
    if (!d.picsAll) return;
    var names = [p.name, d.city && d.city.name, d.story && d.story.title].concat((d.items || []).slice(0, 40).map(function(it) { return it.name; }));
    var ranked = H.rankPictures(d.picsAll, names).slice(0, 18);
    d.pics = ranked.slice().sort(function(a, b) { return a.year - b.year; });
  },
  /* The place's story from Wikipedia, and its "History of …" article if there is one. */
  loadStory: function(title, pl) {
    var self = this, live = function() { return self.place === pl; };
    var sum = function(t) { return self.fetchJSON(API.summary(t)).then(function(j) { return j && j.type !== "disambiguation" && j.extract ? { title: j.title, text: j.extract, img: j.thumbnail && j.thumbnail.source, big: j.originalimage && j.originalimage.source, url: j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page } : null; }); };
    sum(title).then(function(st) { if (live() && st) { self.data.story = st; self.render(); } }).catch(function() {});
    sum("History of " + title).then(function(st) { if (live() && st) { self.data.history = st; self.render(); } }).catch(function() {});
  },
  /* One of the places near here, with its picture and story. */
  showItem: function(i) {
    var it = this.data.items[i], self = this;
    if (!it) return;
    $("y-info-img").src = it.image ? H.thumb(it.image, 640) : ""; $("y-info-img").hidden = !it.image;
    this.setText("y-info-title", it.name + " · " + H.formatYear(it.start) + (it.end ? "–" + H.formatYear(it.end) : ""));
    this.setText("y-info-text", H.eraOf(it.start).name + " · " + H.howFar(it.dist, it.dir) + (it.article ? " · loading its story…" : ""));
    $("y-info-link").hidden = !it.article; if (it.article) $("y-info-link").href = it.article;
    $("y-info").hidden = false;
    var t = H.wikiTitle(it.article);
    if (t) this.fetchJSON(API.summary(t)).then(function(j) {
      if ($("y-info").hidden) return;
      self.setText("y-info-text", H.eraOf(it.start).name + " · " + H.howFar(it.dist, it.dir) + ". " + (j.extract || ""));
      if (!it.image && j.thumbnail) { $("y-info-img").src = j.thumbnail.source; $("y-info-img").hidden = false; }
    }).catch(function() {});
  },

  /* ---- ⏳ the time machine: everything on the map follows it ---- */
  stopsTM: function() {
    if (!this.tmStops) { var it = this.data && this.data.items; this.tmStops = H.timeStops(it && it.length ? it[0].start : null, NOW); }
    return this.tmStops;
  },
  tmStop: function() { return this.place ? this.stopsTM()[Math.min(this.tm, this.stopsTM().length - 1)] : null; },
  setTime: function(i, quiet) {
    var st = this.stopsTM();
    i = Math.max(0, Math.min(st.length - 1, i));
    var prev = this.tmStop();
    this.tm = i;
    $("y-tm-range").max = String(st.length - 1); $("y-tm-range").value = String(st.length - 1 - i);
    this.applyTime(false, prev, quiet);
  },
  /* Show the chosen time on the map: pins standing then, photos from then, the Ice Age, or deep time. */
  applyTime: function(rebuild, prev, quiet) {
    if (!this.place) return;
    var self = this, L = this.L, s = this.tmStop(), d = this.data, items = d.items || [];
    $("y-tm-range").max = String(this.stopsTM().length - 1); $("y-tm-range").value = String(this.stopsTM().length - 1 - this.tm);
    this.setText("y-tm-label", s.label);
    var tiles = this.map && this.map.getPane("tilePane");
    $("y-deep").hidden = s.kind !== "deep";
    if (s.kind === "year") {
      this.year = s.year;
      var era = H.eraOf(s.year);
      this.setText("y-tm-era", s.year === NOW ? "Now" : era.name); $("y-tm-era").style.background = s.year === NOW ? "#334155" : era.color;
      if (tiles) tiles.style.filter = "sepia(" + H.ageTint(s.year, NOW).toFixed(2) + ") saturate(" + (1 - 0.4 * H.ageTint(s.year, NOW)).toFixed(2) + ")";
      if (this.iceLayer) this.iceLayer.clearLayers();
      if (prev && prev.kind !== "year" && this.map) this.map.setView([this.place.lat, this.place.lon], 14, { animate: false });
      var stand = H.standingIn(items, s.year), pa = H.popAt(d.people && d.people.pop, s.year);
      this.setText("y-tm-pop", pa ? "👥 about " + (pa >= 1e6 ? (pa / 1e6).toFixed(1) + " million" : Math.round(pa / 1000) * 1000 > 0 ? (Math.round(pa / 1000) * 1000).toLocaleString("en") : Math.round(pa).toLocaleString("en")) + " people" : items.length ? "🏛 " + stand.length + " of " + items.length + " places standing" : "");
      this.drawPins(stand);
      this.drawPhotos(s.year);
      $("y-banner").hidden = true;
      // What changed since the last stop: built, or destroyed.
      if (this._ev && (this._ev.fwd ? s.year < this._ev.y : s.year >= this._ev.y)) { $("y-event").hidden = true; this._ev = null; }
      if (prev && prev.kind === "year" && prev.year !== s.year && !quiet) this.event(prev.year, s.year);
      if (!this.missions.back && items.length >= 2 && stand.length <= 1 && s.year >= items[0].start - 200 && this.missions.oldest) this.done("back", stand.length ? "Only " + stand[0].name + " (" + H.formatYear(stand[0].start) + ") is left: everything else came later." : "Before " + H.formatYear(items[0].start) + ", none of these places existed yet.");
    } else {
      this.drawPins([]); this.photos && this.photos.clearLayers();
      this.setText("y-tm-pop", ""); $("y-event").hidden = true; this._ev = null;
      if (s.kind === "ice") {
        this.setText("y-tm-era", "Ice Age"); $("y-tm-era").style.background = "#0ea5e9";
        if (tiles) tiles.style.filter = "grayscale(0.7) brightness(1.15)";
        this.drawIceSheets();
        if (this.map) this.map.setView([this.place.lat, this.place.lon], 4, { animate: false });
        var ic = d.ice || H.iceAgeHere(this.place.lat, this.place.lon, this.place.elev);
        this.banner("🧊 20,000 years ago", ic.text + (ic.sea ? " " + ic.sea : ""));
        this.done("ice", ic.ice ? "Under " + ic.ice.name + ", " + ic.ice.thick + " of ice!" : "No ice sheet here, but cold tundra with mammoths: look at the map to see how close the ice came.");
      } else {
        var e = H.DEEP.filter(function(x) { return x.ma === s.ma; })[0], at = d.deep[s.ma];
        this.setText("y-tm-era", e.age); $("y-tm-era").style.background = s.ma >= 250 ? "#b45309" : "#15803d";
        this.drawDeep(s.ma);
        this.banner("🦕 " + e.name, (at ? "Your land was at " + Math.abs(at.lat).toFixed(0) + "° " + (at.lat >= 0 ? "N" : "S") + ", " + H.moved(this.place.lat, at.lat) + ": " + H.climateBand(at.lat).band + ", " + H.climateBand(at.lat).text + ". " : "") + "Life: " + e.life);
        if (s.ma === 66) this.done("dino", at ? "When the last dinosaurs lived, your land was at " + Math.abs(at.lat).toFixed(0) + "° " + (at.lat >= 0 ? "N" : "S") + ": " + H.moved(this.place.lat, at.lat) + "." : "66 million years ago: the end of the dinosaurs.");
      }
    }
    this.render();
  },
  banner: function(title, text) { this.setText("y-banner-t", title); this.setText("y-banner-x", text); $("y-banner").hidden = false; },
  /* A card when places appear or vanish as the time machine moves. */
  event: function(from, to) {
    var items = (this.data && this.data.items) || [], ev = [];
    items.forEach(function(it) {
      if (to > from) { if (it.start > from && it.start <= to) ev.push({ it: it, y: it.start, t: "is built" }); if (it.end != null && it.end > from && it.end <= to) ev.push({ it: it, y: it.end, t: "is gone" }); }
      else { if (it.start > to && it.start <= from) ev.push({ it: it, y: it.start, t: "hasn't been built yet" }); }
    });
    if (!ev.length) return;
    ev.sort(function(a, b) { return to > from ? a.y - b.y : b.y - a.y; });
    var e = ev[0], box = $("y-event"), self = this;
    this._ev = { y: e.y, fwd: to > from };
    $("y-event-img").src = e.it.image ? H.thumb(e.it.image, 160) : ""; $("y-event-img").hidden = !e.it.image;
    this.setText("y-event-t", (to > from ? H.formatYear(e.y) + ": " : "") + e.it.name + " " + e.t + (ev.length > 1 ? " (+" + (ev.length - 1) + " more)" : ""));
    box.hidden = false;
    clearTimeout(this._evT);
    this._evT = setTimeout(function() { box.hidden = true; self._ev = null; }, this.playing ? 1400 : 3500);
  },
  /* ▶ Play history: from the oldest place found to today. */
  play: function() {
    var self = this, st = this.stopsTM(), lastYear = -1;
    if (this.playing) { this.stopPlay(); return; }
    st.forEach(function(s, i) { if (s.kind === "year") lastYear = i; });
    if (this.tm >= lastYear || this.tm === 0) this.setTime(lastYear, true);
    $("y-tm-play").textContent = "⏸";
    this.playing = setInterval(function() { if (self.tm <= 0) { self.stopPlay(); return; } self.setTime(self.tm - 1); }, 750);
  },
  stopPlay: function() { if (this.playing) clearInterval(this.playing); this.playing = 0; if ($("y-tm-play")) $("y-tm-play").textContent = "▶"; },
  /* Photo pins for the places standing (no years until the first mission is done).
     Pins that would sit on top of each other are spread in a ring, with a
     thin line to where each really is; a big bunch becomes one pin with a
     count, and tapping it zooms in. */
  drawPins: function(stand) {
    if (!this.map) return;
    var L = this.L, self = this, map = this.map, hide = !this.missions.oldest, z = map.getZoom(), PS = map.getSize().x < 600 ? 40 : 48, GAP = PS + 8;
    this._stand = stand;
    this.pins.clearLayers(); this.leaders.clearLayers();
    var groups = [];
    stand.forEach(function(it) {
      var p = map.project([it.lat, it.lon], z), g = groups.filter(function(g) { return g.c.distanceTo(p) < (g.its.length > 1 ? GAP * 1.4 : GAP); })[0];
      if (g) { g.its.push(it); g.pts.push(p); g.c = L.point(g.pts.reduce(function(a, q) { return a + q.x; }, 0) / g.pts.length, g.pts.reduce(function(a, q) { return a + q.y; }, 0) / g.pts.length); }
      else groups.push({ its: [it], pts: [p], c: p });
    });
    var pin = function(it, ll) {
      var era = H.eraOf(it.start);
      var html = '<div class="y-ph" style="--era:' + era.color + ';width:' + PS + 'px;height:' + PS + 'px">' + (it.image ? '<img alt="" src="' + esc(H.thumb(it.image, 96)) + '">' : "<span>🏛</span>") + "</div>" + (hide ? "" : '<b style="top:' + (PS - 4) + 'px">' + esc(H.formatYear(it.start)) + "</b>");
      var m = L.marker(ll, { icon: L.divIcon({ className: "y-pin2", html: html, iconSize: [PS, PS], iconAnchor: [PS / 2, PS / 2] }), title: it.name, riseOnHover: true });
      m.on("click", function() { self.tapPin(it, m); });
      m.addTo(self.pins);
    };
    groups.forEach(function(g) {
      var n = g.its.length;
      if (n === 1) { pin(g.its[0], [g.its[0].lat, g.its[0].lon]); return; }
      if (n <= 4 || z >= map.getMaxZoom() - 1) {
        var r = Math.max(PS * 0.75, (PS + 8) * n / (2 * Math.PI));
        g.its.forEach(function(it, i) {
          var a = -Math.PI / 2 + i * 2 * Math.PI / n, ll = map.unproject(g.c.add(L.point(r * Math.cos(a), r * Math.sin(a))), z);
          L.polyline([[it.lat, it.lon], ll], { color: "#fff", weight: 2, opacity: 0.8, interactive: false }).addTo(self.leaders);
          L.circleMarker([it.lat, it.lon], { radius: 4, color: "#0f172a", weight: 1.5, fillColor: "#fff", fillOpacity: 1, interactive: false }).addTo(self.leaders);
          pin(it, ll);
        });
        return;
      }
      // A big bunch: one pin with a count; the picture is the one nearest the middle.
      var mid = g.its.map(function(it, i) { return { it: it, d: g.pts[i].distanceTo(g.c) }; }).sort(function(a, b) { return (b.it.image ? 1 : 0) - (a.it.image ? 1 : 0) || a.d - b.d; })[0].it;
      var html = '<div class="y-ph" style="--era:#f59e0b">' + (mid.image ? '<img alt="" src="' + esc(H.thumb(mid.image, 112)) + '">' : "<span>🏛</span>") + "</div><b>" + n + "</b>";
      var m = L.marker(map.unproject(g.c, z), { icon: L.divIcon({ className: "y-cluster", html: html, iconSize: [56, 56], iconAnchor: [28, 28] }), title: n + " places here: tap to zoom in", riseOnHover: true });
      m.on("click", function() { map.fitBounds(L.latLngBounds(g.its.map(function(it) { return [it.lat, it.lon]; })), { padding: [90, 90], maxZoom: map.getMaxZoom() }); });
      m.addTo(self.pins);
    });
  },
  /* Old photos, where they were taken, near the chosen year (all of them today). */
  drawPhotos: function(year) {
    if (!this.map) return;
    var L = this.L, self = this, d = this.data;
    this.photos.clearLayers();
    (d.pics || []).forEach(function(pc, i) {
      if (pc.lat == null || (year !== NOW && Math.abs(pc.year - year) > 30)) return;
      var m = L.marker([pc.lat, pc.lon], { icon: L.divIcon({ className: "y-cam-pin", html: "📷<b>" + pc.year + "</b>", iconSize: null }), title: pc.title });
      m.on("click", function() { self.showPic(i); });
      m.addTo(self.photos);
    });
  },
  /* A pin tapped: the first mission (guess the oldest), or its picture and story. */
  tapPin: function(it, m) {
    var self = this, old = this.oldest();
    if (!this.missions.oldest && old) {
      this.oldestTries++;
      var right = it.id === old.id;
      if (right || this.oldestTries >= 2) {
        this.oldestResult = { right: right, tapped: it };
        this.done("oldest", (right ? "Yes! " : "Not this time: you tapped " + it.name + ", from " + H.formatYear(it.start) + ". ") + old.name + ", from " + H.formatYear(old.start) + " (" + H.yearsAgo(old.start, NOW) + "), is the oldest place found here. Now the years are shown.");
        this.applyTime(true);
      } else { this._hint = "Not quite: " + it.name + " is from " + H.formatYear(it.start) + ". There's something older. One more try!"; Sounds.grab(); this.renderMission(); }
      return;
    }
    var era = H.eraOf(it.start), html = function(text) {
      return '<div class="y-pop">' + (it.image ? '<img alt="" src="' + esc(H.thumb(it.image, 320)) + '">' : "") + "<b>" + esc(it.name) + "</b><small>" + esc(H.formatYear(it.start)) + (it.end ? "–" + esc(H.formatYear(it.end)) : "") + " · " + esc(era.name) + " · " + esc(H.howFar(it.dist, it.dir)) + "</small>" + (text ? "<p>" + esc(text.length > 320 ? text.slice(0, 300).replace(/\s+\S*$/, "") + "…" : text) + "</p>" : "") + (it.article ? '<a target="_blank" rel="noopener" href="' + esc(it.article) + '">Read more ↗</a>' : "") + "</div>";
    };
    m.bindPopup(html(this._summaries[it.id] || (it.article ? "Loading its story…" : "")), { maxWidth: 280 }).openPopup();
    var t = H.wikiTitle(it.article);
    if (t && !this._summaries[it.id]) this.fetchJSON(API.summary(t)).then(function(j) { self._summaries[it.id] = j.extract || ""; if (m.isPopupOpen()) m.setPopupContent(html(self._summaries[it.id])); }).catch(function() {});
  },
  drawIceSheets: function() {
    if (!this.map) return;
    var L = this.L, self = this;
    this.iceLayer.clearLayers();
    H.iceGeo().features.forEach(function(f) {
      L.polygon(f.geometry.coordinates[0].map(function(c) { return [c[1], c[0]]; }), { color: "#7dd3fc", weight: 2, fillColor: "#f0f9ff", fillOpacity: 0.75 }).bindTooltip(f.properties.name).addTo(self.iceLayer);
    });
  },
  /* Deep time: the continents then, over the whole map, with your land. */
  drawDeep: function(ma) {
    var self = this, c = $("y-deep"), paint = function(geo) {
      if (self.tmStop().ma !== ma) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      var g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = "#0b2545"; g.fillRect(0, 0, w, h);
      var mw = Math.min(w, h * 2), mh = mw / 2;
      drawWorld(g, (w - mw) / 2, (h - mh) / 2, mw, mh, geo, self.data.deep[ma], self.place);
    };
    paint(this.coasts[ma] || null);
    this.coastsFor(ma).then(paint).catch(function() {});
  },

  /* ---- 🎯 missions ---- */
  done: function(id, msg) {
    if (this.missions[id]) return;
    this.missions[id] = msg || true;
    this._result = { id: id, msg: msg }; this._hint = null;
    Sounds.grab();
    this.renderMission();
    this.render();
  },
  /* The mission card: the mission now (and what to use, glowing), or the result of the one just done. */
  renderMission: function() {
    var self = this, next = MISSIONS.filter(function(m) { return !self.missions[m.id] && !self._skipped[m.id]; })[0], n = MISSIONS.filter(function(m) { return self.missions[m.id]; }).length, r = this._result;
    $("y-mission").hidden = !this.place;
    $("y-mission").classList.toggle("done", !!r);
    $("y-mission-dots").innerHTML = MISSIONS.map(function(m) { return '<i class="' + (self.missions[m.id] ? "on" : m === next && !r ? "now" : "") + '"></i>'; }).join("");
    if (r) {
      var m = MISSIONS.filter(function(x) { return x.id === r.id; })[0];
      this.setText("y-mission-n", "✓ Mission done (" + n + " of " + MISSIONS.length + ")");
      this.setText("y-mission-t", m.icon + " " + r.msg);
      $("y-mission-next").textContent = next ? "Next mission ›" : "See the whole story ›";
    } else {
      this.setText("y-mission-n", "🎯 Mission " + Math.min(MISSIONS.length, n + 1) + " of " + MISSIONS.length);
      this.setText("y-mission-t", next ? next.icon + " " + next.text : "All missions done! Drag the time bar to explore more, or read the whole story.");
      $("y-mission-next").textContent = "See the whole story ›";
    }
    $("y-mission-hint").hidden = !!r || !this._hint; if (this._hint) this.setText("y-mission-hint", this._hint);
    $("y-mission-next").hidden = !r && !!next;
    $("y-mission-skip").hidden = !!r || !next;
    this._next = next;
    // Point at what the mission needs.
    [].forEach.call(document.querySelectorAll("#screen-history .y-glow"), function(el) { el.classList.remove("y-glow"); });
    $("y-map").classList.toggle("y-glow-pins", !r && !!next && next.focus === "pins" && !!this.place);
    if (!r && next && next.focus && next.focus !== "pins" && $(next.focus)) $(next.focus).classList.add("y-glow");
  },
  nextMission: function() {
    var r = this._result;
    this._result = null;
    if (!r || !this._next) this.panels.open("results");
    this.renderMission();
  },
  /* Jump the time machine: today, the oldest place, the Ice Age, or the dinosaurs. */
  jump: function(where) {
    if (!this.place) return;
    var st = this.stopsTM(), i = 0, old = this.oldest();
    // History: the earliest time when the oldest place is standing (or the earliest year).
    st.forEach(function(s, k) { if (where === "history" && s.kind === "year" && (!old || s.year >= old.start)) i = k; });
    if (where === "ice") i = st.findIndex(function(s) { return s.kind === "ice"; });
    if (where === "deep") i = st.findIndex(function(s) { return s.ma === 66; });
    this.stopPlay(); this.setTime(Math.max(0, i));
  },
  skipMission: function() { this._hint = null; if (this._next) this._skipped[this._next.id] = true; if (this._next && this._next.id === "oldest") { this.oldestTries = 2; this.done("oldest", "The oldest place found here is " + this.oldest().name + ", from " + H.formatYear(this.oldest().start) + "."); this.applyTime(true); return; } this.renderMission(); },

  /* The map: streets → hills and valleys → satellite. */
  cycleLayer: function() {
    if (!this.map) return;
    var order = ["street", "topo", "sat"], icons = { street: "🗺", topo: "⛰", sat: "🛰" }, names = { street: "Streets", topo: "Hills and valleys", sat: "Satellite" };
    var next = order[(order.indexOf(this.layerNow) + 1) % 3];
    this.map.removeLayer(this.layers[this.layerNow]); this.layers[next].addTo(this.map); this.layers[next].bringToBack();
    this.layerNow = next;
    var after = order[(order.indexOf(next) + 1) % 3];
    $("y-tool-layer-ic").textContent = icons[after]; $("y-tool-layer-l").textContent = { street: "Streets", topo: "Hills", sat: "Satellite" }[after];
    $("y-tool-layer").title = "Map: " + names[next] + " (tap for " + names[order[(order.indexOf(next) + 1) % 3]].toLowerCase() + ")";
    this.toast("Map: " + names[next], "info");
  },

  /* ---- 📏 slice the land, 🪨 the rock underneath ---- */
  setTool: function(t) {
    this.tool = this.tool === t ? null : t;
    ["slice", "rock"].forEach(function(k) { var b = $("y-tool-" + k); if (b) b.setAttribute("aria-pressed", String(this.tool === k)); }, this);
    this.slice = null;
    var msg = this.tool === "slice" ? "📏 Tap the first end of your slice on the map." : this.tool === "rock" ? "🪨 Tap the map anywhere to see the rock underneath." : null;
    if ($("y-toolmsg")) { $("y-toolmsg").hidden = !msg; if (msg) this.setText("y-toolmsg-t", msg); }
  },
  sliceTap: function(lat, lon) {
    var L = this.L, self = this;
    if (!this.slice) { this.slice = { a: [lat, lon] }; this.toolLayer.clearLayers(); L.circleMarker([lat, lon], { radius: 7, color: "#fff", weight: 2, fillColor: "#a855f7", fillOpacity: 1 }).bindTooltip("A", { permanent: true, direction: "top" }).addTo(this.toolLayer); this.setText("y-toolmsg-t", "📏 Now tap the other end."); return; }
    var a = this.slice.a, b = [lat, lon], al = H.pointsAlong(a, b, 60);
    L.circleMarker(b, { radius: 7, color: "#fff", weight: 2, fillColor: "#a855f7", fillOpacity: 1 }).bindTooltip("B", { permanent: true, direction: "top" }).addTo(this.toolLayer);
    L.polyline([a, b], { color: "#a855f7", weight: 4, dashArray: "8 6" }).addTo(this.toolLayer);
    this.slice = null; this.setTool(null);
    $("y-slicecard").hidden = false; this.setText("y-slice-t", "📏 Measuring the land along your slice…");
    this.fetchJSON(API.heights(al.pts)).then(function(j) {
      var e = j.elevation || [];
      if (e.length !== 60) throw new Error("no heights");
      var lo = Math.min.apply(null, e), hi = Math.max.apply(null, e), iLo = e.indexOf(lo), iHi = e.indexOf(hi);
      self.setText("y-slice-t", "📏 " + (al.length / 1000).toFixed(1) + " km from A to B: highest " + Math.round(hi) + " m, lowest " + Math.round(lo) + " m, a difference of " + Math.round(hi - lo) + " m." + (lo <= 1 ? " The lowest part is at sea level: the sea, or a river near it." : ""));
      drawSlice($("y-slice-c"), e, al.length, iLo, iHi);
      self.done("slice", "Your slice rises and falls " + Math.round(hi - lo) + " m. Valleys are usually where rivers flow, and where towns grew up.");
    }).catch(function() { self.setText("y-slice-t", "Couldn't measure the heights (offline?)."); });
  },
  rockTap: function(lat, lon) {
    var L = this.L, self = this, m = L.circleMarker([lat, lon], { radius: 8, color: "#fff", weight: 2, fillColor: "#78350f", fillOpacity: 1 }).addTo(this.toolLayer);
    m.bindPopup('<div class="y-pop"><b>🪨 Looking at the rock…</b></div>').openPopup();
    this.setTool(null);
    this.fetchJSON(API.rock(r3(lat), r3(lon))).then(function(j) {
      var g = H.readGeology(j);
      if (!g) { m.setPopupContent('<div class="y-pop"><b>🪨 No rock information here</b><p>Geological maps don\'t cover this spot (or it\'s under the sea).</p></div>'); return; }
      var rk = g.rock, per = H.periodOf(rk.old);
      m.setStyle({ fillColor: rk.color });
      m.setPopupContent('<div class="y-pop"><span class="y-swatch" style="background:' + esc(rk.color) + '"></span><b>🪨 ' + esc(rk.name) + "</b><small>" + esc(rk.lith || "") + "</small><p>About " + esc(H.ageRange(rk.young, rk.old)) + ", from the " + esc(per.name) + " period." + (g.surface ? " On top: loose " + esc(g.surface.lith || "sediment") + " from the Ice Ages." : "") + "</p></div>");
      self.done("rock", "The rock there: " + rk.name + ", about " + H.ageRange(rk.young, rk.old) + ".");
    }).catch(function() { m.setPopupContent('<div class="y-pop"><b>Couldn\'t reach the rock maps (offline?).</b></div>'); });
  },

  oldest: function() { var it = this.data && this.data.items; return it && it.length ? it[0] : null; },
  predict: function(key, v) { this.preds[key] = v; Sounds.grab(); this.render(); this.status("Prediction made: now look at the evidence.", "ok"); },

  /* ---- the panel: the place, step by step ---- */
  render: function() {
    var box = $("y-place"), self = this, p = this.place, d = this.data;
    var answered = MISSIONS.filter(function(m) { return self.missions[m.id]; }).length + ["climate", "ice", "deep"].filter(function(k) { return self.preds[k]; }).length;
    $("y-head").textContent = MISSIONS.filter(function(m) { return self.missions[m.id]; }).length + " of " + MISSIONS.length;
    $("y-count").textContent = String(answered);
    if (!p) { box.innerHTML = '<p class="fine">Tap 📍 to go to where you are, search for any place by name (or a position like 48.86, 2.29), jump to a famous place, or tap anywhere on the map.</p>'; $("y-summary").textContent = "Choose a place on the map."; return; }
    $("y-summary").textContent = (p.mine ? "📍 Where you are" : "📌 A place you chose") + (p.name ? ": " + p.name : "") + (p.area ? ", " + p.area : "");
    var h = [];
    h.push('<p class="y-coords">' + Math.abs(p.lat).toFixed(3) + "° " + (p.lat >= 0 ? "N" : "S") + ", " + Math.abs(p.lon).toFixed(3) + "° " + (p.lon >= 0 ? "E" : "W") + (p.elev != null ? " · " + Math.round(p.elev) + " m above sea level" : "") + "</p>");
    // The story of the place.
    var keepScroll = $("y-timeline") ? $("y-timeline").scrollLeft : 0;
    if (d.story || d.history) {
      h.push('<section class="y-sec"><h3>📖 The story of ' + esc((d.story || d.history).title.replace(/^History of /, "")) + "</h3>");
      [d.story, d.history].forEach(function(st) {
        if (!st) return;
        h.push('<div class="y-story">' + (st.img ? '<img alt="" loading="lazy" src="' + esc(st.img) + '">' : "") + "<div><b>" + esc(st.title) + "</b><p>" + esc(st.text.length > 520 ? st.text.slice(0, 500).replace(/\s+\S*$/, "") + "…" : st.text) + "</p>" + (st.url ? '<a target="_blank" rel="noopener" href="' + esc(st.url) + '">Read it on Wikipedia ↗</a>' : "") + "</div></div>");
      });
      h.push("</section>");
    }
    // 1. The oldest things near here.
    h.push('<section class="y-sec"><h3>🏛 The oldest things near here</h3>');
    var old = this.oldest();
    if (!d.items) h.push('<p class="fine">Looking up places with a founding date nearby…</p>');
    else if (!d.items.length) h.push('<p class="fine">' + (d.errors.items ? "Couldn't reach Wikidata (offline?)." : "Nothing with a founding date found within 50 km.") + "</p>");
    else if (!this.missions.oldest) h.push('<p class="y-q">🎯 Mission 1, on the map: which of the ' + d.items.length + ' places within ' + p.km + ' km is the oldest? Tap its photo pin.</p>');
    else {
      var right = this.oldestResult ? this.oldestResult.right : false;
      h.push('<p class="y-verdict ' + (right ? "ok" : "no") + '">' + (right ? "✓ You found it. " : "") + "The oldest: <b>" + esc(old.name) + "</b>, " + esc(H.formatYear(old.start)) + " (" + H.yearsAgo(old.start, NOW) + "), " + H.howFar(old.dist, old.dir) + ".</p>");
      // A timeline in pictures: every place, by year, coloured by era.
      h.push('<p class="y-sub">🕰 Timeline in pictures</p><div class="y-timeline" id="y-timeline">' + d.items.slice(0, 40).map(function(it, i) {
        var era = H.eraOf(it.start);
        return '<button type="button" class="y-tcard" data-item="' + i + '" style="--era:' + era.color + '">' + (it.image ? '<img alt="" loading="lazy" src="' + esc(H.thumb(it.image, 240)) + '">' : '<span class="noimg">🏛</span>') +
          '<b>' + esc(H.formatYear(it.start)) + "</b><span>" + esc(it.name) + "</span><small>" + esc(era.name) + "</small></button>";
      }).join("") + "</div>");
      h.push('<div class="y-era-key">' + H.ERAS.filter(function(e) { return d.items.some(function(it) { return H.eraOf(it.start) === e; }); }).map(function(e) { return '<span style="--era:' + e.color + '">' + esc(e.name) + "</span>"; }).join("") + "</div>");
      var stand = H.standingIn(d.items, this.year), first = Math.max(d.items[0].start, -3000);
      h.push('<p class="fine">⏳ Drag the time machine at the bottom of the map, or press ▶ to watch them appear. In ' + esc(H.formatYear(this.year)) + ", " + stand.length + " of the " + d.items.length + " places found here " + (stand.length === 1 ? "was" : "were") + " standing (shown on the map). Evidence: Wikidata, founding dates within " + p.km + " km.</p>");
      h.push('<ul class="y-items">' + d.items.slice(0, 40).map(function(it) {
        var on = it.start <= self.year && (it.end == null || it.end > self.year);
        return '<li class="' + (on ? "on" : "off") + '">' + (it.image ? '<img alt="" loading="lazy" src="' + esc(H.thumb(it.image, 120)) + '">' : '<span class="noimg">🏛</span>') +
          "<span><b>" + esc(H.formatYear(it.start)) + (it.end ? "–" + esc(H.formatYear(it.end)) : "") + "</b> " + (it.article ? '<a href="' + esc(it.article) + '" target="_blank" rel="noopener">' + esc(it.name) + "</a>" : esc(it.name)) + '<small> · ' + H.howFar(it.dist, it.dir) + "</small></span></li>";
      }).join("") + "</ul>");
    }
    h.push("</section>");
    // How many people lived here.
    if (d.people && d.people.pop && d.people.pop.length >= 2) {
      var pAll = d.people.pop, recent = pAll.filter(function(x) { return x.year >= 1600; }), pp = recent.length >= 3 ? recent : pAll, a0 = pp[0], a1 = pp[pp.length - 1], early = pAll.filter(function(x) { return pp.indexOf(x) < 0; });
      h.push('<section class="y-sec"><h3>👥 How many people lived in ' + esc(d.people.name || "this area") + '</h3><canvas id="y-pop" class="y-chart" aria-label="Population over time"></canvas><p class="fine">From ' + a0.pop.toLocaleString("en") + " in " + H.formatYear(a0.year) + " to " + a1.pop.toLocaleString("en") + " in " + H.formatYear(a1.year) + (a1.pop > a0.pop * 1.5 ? ": " + (a1.pop / a0.pop).toFixed(1) + " times as many." : a1.pop < a0.pop ? ": fewer than before." : ".") + (early.length ? " (Older estimates: " + early.slice(0, 3).map(function(x) { return x.pop.toLocaleString("en") + " in " + H.formatYear(x.year); }).join(", ") + ".)" : "") + " Evidence: censuses and counts, from Wikidata.</p></section>");
    }
    // 2. Old pictures.
    h.push('<section class="y-sec"><h3>🖼 Old pictures from near here</h3>');
    if (!d.pics) h.push('<p class="fine">Looking for old pictures…</p>');
    else if (!d.pics.length) h.push('<p class="fine">No dated old pictures found nearby on Wikimedia Commons.</p>');
    else h.push('<div class="y-pics">' + d.pics.map(function(pc, i) { return '<button type="button" class="y-pic" data-pic="' + i + '"><img alt="" loading="lazy" src="' + esc(pc.thumb) + '"><span>' + pc.year + "</span></button>"; }).join("") + '</div><p class="fine">From Wikimedia Commons, dated before 1960. Tap one to see it, or to hold it up against today in the camera. Check its description: some are only roughly placed.</p>');
    h.push("</section>");
    // The land: hills and valleys, and the rock underneath.
    if (d.profile || d.rock) {
      h.push('<section class="y-sec"><h3>⛰ The land: hills, valleys and rock</h3>');
      if (d.profile) {
        var all = d.profile.we.concat(d.profile.sn), lo2 = Math.min.apply(null, all), hi2 = Math.max.apply(null, all);
        h.push('<canvas id="y-prof" class="y-chart" aria-label="Cross-sections of the land through this place"></canvas><p class="fine">Two slices through the land, 10 km each way: west to east (blue) and south to north (orange). Lowest ' + Math.round(lo2) + " m, highest " + Math.round(hi2) + " m" + (lo2 <= 1 ? "; the sea or a river is near" : "") + ". Switch the map to ⛰ hills and valleys or 🛰 satellite with the button on the left of the map, or 📏 slice it yourself.</p>");
      }
      if (d.rock) {
        var rk = d.rock.rock, per = H.periodOf(rk.old);
        h.push('<div class="y-rock"><span class="y-swatch" style="background:' + esc(rk.color) + '"></span><div><b>🪨 The rock under your feet: ' + esc(rk.name) + "</b><p>" + esc(rk.lith ? rk.lith.charAt(0).toUpperCase() + rk.lith.slice(1) : "") + ", " + (rk.young < 0.0005 ? "" : "about ") + esc(H.ageRange(rk.young, rk.old)) + " (" + esc(rk.from + (rk.to && rk.to !== rk.from ? " to " + rk.to : "")) + ", the " + esc(per.name) + " period)." + (d.rock.surface ? " On top: loose " + esc(d.rock.surface.lith || "sediment") + " from the last 2.6 million years (the Ice Ages)." : "") + "</p></div></div>");
        h.push('<canvas id="y-tbar" class="y-tbar" aria-label="Where this rock comes in Earth\'s history"></canvas><p class="fine">Evidence: geological maps, from Macrostrat. The bar is Earth\'s history (newest on the left, each part stretched so the recent ones show); the marker shows when this rock formed.</p>');
      } else if (d.rock === null) h.push('<p class="fine">No rock information for this spot (Macrostrat covers some places only roughly, and not the sea floor).</p>');
      h.push("</section>");
    }
    // The climate, then and now.
    h.push('<section class="y-sec"><h3>🌦 Climate: ' + CLIM_YEARS[0] + " and " + CLIM_YEARS[1] + "</h3>");
    if (!d.climate) h.push('<p class="fine">Looking up the weather records…</p>');
    else if (!this.preds.climate) h.push(this.ask("climate", "Predict: compared with " + CLIM_YEARS[0] + ", was " + CLIM_YEARS[1] + " here warmer, colder or about the same?", CLIM));
    else {
      var cl = d.climate, dT = cl.now.mean - cl.then.mean, ans = dT >= 0.3 ? "warmer" : dT <= -0.3 ? "colder" : "same";
      h.push('<p class="y-verdict ' + (ans === this.preds.climate ? "ok" : "no") + '">' + (ans === this.preds.climate ? "✓ Right. " : "Not this time. ") + CLIM_YEARS[1] + " averaged " + cl.now.mean.toFixed(1) + " °C, " + CLIM_YEARS[0] + " " + cl.then.mean.toFixed(1) + " °C: " + (ans === "same" ? "about the same" : Math.abs(dT).toFixed(1) + " °C " + ans) + ". Rain: " + Math.round(cl.now.total) + " mm against " + Math.round(cl.then.total) + " mm.</p>");
      h.push('<canvas id="y-clim" class="y-chart" aria-label="Monthly temperature and rain, ' + CLIM_YEARS[0] + " and " + CLIM_YEARS[1] + '"></canvas><p class="fine">Lines: monthly temperature (grey ' + CLIM_YEARS[0] + ", red " + CLIM_YEARS[1] + "). Bars: monthly rain. Evidence: ERA5, weather records rebuilt by computer for every place on Earth (Open-Meteo). One year can be unusual; the Earth as a whole has warmed by about 1.3 °C since the 1800s.</p>");
    }
    h.push("</section>");
    // 3. The Ice Age.
    h.push('<section class="y-sec"><h3>🧊 20,000 years ago: the last Ice Age</h3>');
    if (!this.preds.ice) h.push(this.ask("ice", "Predict: at the height of the last Ice Age, was this place under an ice sheet?", ICE));
    else {
      var ic = d.ice || H.iceAgeHere(p.lat, p.lon, p.elev), was = ic.ice ? "yes" : "no";
      h.push('<p class="y-verdict ' + (was === this.preds.ice ? "ok" : "no") + '">' + (was === this.preds.ice ? "✓ Right. " : "Not this time. ") + esc(ic.text) + "</p>" + (ic.sea ? '<p class="fine">' + esc(ic.sea) + "</p>" : "") + '<canvas id="y-icemap" class="y-paleo" aria-label="The ice sheets 20,000 years ago, with this place marked"></canvas><p class="fine">Evidence: scratched rocks, boulders carried far, and gravel hills mark where the ice was. The outlines used here are approximate.</p>');
    }
    h.push("</section>");
    // 4. Deep time.
    h.push('<section class="y-sec"><h3>🦕 Deep time: where was this land?</h3>');
    var d250 = d.deep[250];
    if (!this.preds.deep) h.push(this.ask("deep", "Predict: 250 million years ago, when all the continents were joined as Pangaea, where was this piece of land?", DEEPQ));
    else {
      if (d250) { var w = H.movedWord(p.lat, d250.lat); h.push('<p class="y-verdict ' + (w === this.preds.deep ? "ok" : "no") + '">' + (w === this.preds.deep ? "✓ Right: " : "Not quite: ") + "250 million years ago it was " + H.moved(p.lat, d250.lat) + ".</p>"); }
      else h.push('<p class="fine">Asking the plate-tectonics model… (needs the internet)</p>');
      h.push('<div class="seg y-eras" id="y-eras">' + H.DEEP.map(function(e) { return '<button type="button" data-ma="' + e.ma + '" aria-checked="' + (self.era === e.ma) + '">' + e.ma + " Ma</button>"; }).join("") + "</div>");
      var e = H.DEEP.filter(function(x) { return x.ma === self.era; })[0], at = d.deep[this.era];
      h.push('<canvas id="y-paleo" class="y-paleo" aria-label="The continents ' + e.name + ', with this place marked"></canvas>');
      if (at) { var cb = H.climateBand(at.lat); h.push("<p><b>" + esc(e.name) + "</b> (" + esc(e.age) + "): this land was at " + Math.abs(at.lat).toFixed(0) + "° " + (at.lat >= 0 ? "N" : "S") + ", " + esc(H.moved(p.lat, at.lat)) + ": " + esc(cb.band) + ", " + esc(cb.text) + ".</p><p class=\"fine\">Life then: " + esc(e.life) + "</p>"); }
      h.push('<p class="fine">Evidence: the plates\' movements are worked out from magnetic minerals in old rocks, which point to where the pole was when they formed (the GPlates model, Merdith et al. 2021). "Ma" means millions of years ago.</p>');
    }
    h.push("</section>");
    if (this.missions.oldest) h.push('<button class="pill-btn accent" id="y-copy" type="button">📄 Copy this place\'s timeline</button>');
    // Nearby on Wikipedia.
    if (d.wiki && d.wiki.length) h.push('<section class="y-sec"><h3>📖 Read more nearby</h3><ul class="y-wiki">' + d.wiki.slice(0, 6).map(function(w) { return '<li><a target="_blank" rel="noopener" href="https://en.wikipedia.org/?curid=' + w.pageid + '">' + esc(w.title) + "</a> <small>" + Math.round(w.dist) + " m</small></li>"; }).join("") + "</ul></section>");
    box.innerHTML = h.join("");
    this.wire();
    if ($("y-timeline")) $("y-timeline").scrollLeft = keepScroll;
    if (this.preds.deep) this.drawPaleo($("y-paleo"));
    if ($("y-pop")) { var pr0 = d.people.pop.filter(function(x) { return x.year >= 1600; }); drawPeople($("y-pop"), pr0.length >= 3 ? pr0 : d.people.pop); }
    if ($("y-prof")) drawProfile($("y-prof"), d.profile, p.elev);
    if ($("y-tbar")) drawTimeBar($("y-tbar"), d.rock.rock);
    if ($("y-clim")) drawClimate($("y-clim"), d.climate.then, d.climate.now);
    if ($("y-icemap")) this.drawIce($("y-icemap"));
    if (!this.busy && this._loading) { this._loading = false; }
    this.status(this.busy ? "Looking up the history of " + (p.name || "this place") + "…" : (p.mine ? "You're here. " : "") + "Drag the time bar to travel back, tap the pins, try 📏 and 🪨" + (p.mine ? ", or 📷 Look through time." : "."), this.busy ? "" : "ok");
  },
  ask: function(key, q, opts) {
    return '<p class="y-q">' + esc(q) + '</p><div class="y-opts">' + opts.map(function(o) { return '<button type="button" class="pill-btn" data-pred="' + key + '" data-v="' + o[0] + '">' + esc(o[1]) + "</button>"; }).join("") + "</div>";
  },
  wire: function() {
    var self = this, box = $("y-place");
    box.querySelectorAll("[data-pred]").forEach(function(b) { b.addEventListener("click", function() { self.predict(b.getAttribute("data-pred"), b.getAttribute("data-v")); }); });
    var yr = $("y-year");
    if (yr) yr.addEventListener("input", function() { self.year = +yr.value; self.setText("y-year-lbl", H.formatYear(self.year)); clearTimeout(self._yt); self._yt = setTimeout(function() { self.render(); }, 120); });
    box.querySelectorAll("[data-ma]").forEach(function(b) { b.addEventListener("click", function() { self.era = +b.getAttribute("data-ma"); self.render(); }); });
    box.querySelectorAll("[data-item]").forEach(function(b) { b.addEventListener("click", function() { self.showItem(+b.getAttribute("data-item")); }); });
    box.querySelectorAll("[data-pic]").forEach(function(b) { b.addEventListener("click", function() { self.showPic(+b.getAttribute("data-pic")); }); });
    var cp = $("y-copy"); if (cp) cp.addEventListener("click", function() { self.copy(); });
  },

  /* ---- deep time: the continents then, with this place on them ---- */
  coastsFor: function(ma) {
    var self = this;
    if (this.coasts[ma]) return Promise.resolve(this.coasts[ma]);
    if (this._coastP && this._coastP[ma]) return this._coastP[ma];
    this._coastP = this._coastP || {};
    this._coastP[ma] = this.fetchJSON(API.coast(ma)).then(function(j) { self.coasts[ma] = j; return j; });
    return this._coastP[ma];
  },
  drawPaleo: function(c, era) {
    if (!c) return;
    var self = this, ma = era || this.era, at = this.data && this.data.deep[ma];
    var paint = function(geo) {
      var dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth || 320, h = Math.round(w / 2);
      c.style.height = h + "px"; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      var g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawWorld(g, 0, 0, w, h, geo, at, self.place);
    };
    paint(this.coasts[ma] || null);
    this.coastsFor(ma).then(function(geo) { if (self.era === ma || era) paint(geo); }).catch(function() {});
  },

  drawIce: function(c) {
    var self = this, paint = function(geo) {
      var dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth || 320, h = Math.round(w / 2);
      c.style.height = h + "px"; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      var g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawWorld(g, 0, 0, w, h, geo, { lat: self.place.lat, lon: self.place.lon }, null, H.iceGeo());
    };
    paint(this.coasts[0] || null);
    if (!this.coasts[0]) this.coastsFor(0).then(function(geo) { if ($("y-icemap") === c) paint(geo); }).catch(function() {});
  },

  /* ---- old pictures ---- */
  showPic: function(i) {
    var pc = this.data.pics[i], self = this;
    if (!pc) return;
    $("y-pic-img").src = pc.thumb; $("y-pic-img").alt = pc.title;
    this.setText("y-pic-cap", pc.year + " · " + pc.title + (pc.by ? " · " + pc.by : ""));
    $("y-pic-link").href = pc.page || "#";
    $("y-pic").hidden = false;
    $("y-pic-cam").onclick = function() { self.comparePic = pc; $("y-pic").hidden = true; self.openCam(); };
  },

  /* ---- 📷 Look through time ---- */
  stops: function() {
    var items = (this.data && this.data.items) || [], first = items.length ? items[0].start : 1800;
    var years = [NOW, 1950, 1900, 1850, 1800, 1700, 1600, 1500, 1400, 1300, 1200, 1100, 1000, 800, 600, 400, 200, 1, -500, -1000, -2000, -3000].filter(function(y) { return y >= Math.min(1800, first - 50); });
    return years.map(function(y) { return { kind: "year", year: y, label: y === NOW ? "Today" : H.formatYear(y) }; })
      .concat([{ kind: "ice", label: "20,000 years ago" }]).concat(H.DEEP.map(function(e) { return { kind: "deep", ma: e.ma, label: e.ma + " million years ago" }; }));
  },
  openCam: function() {
    var self = this;
    if (!this.place) { this.toast("First choose a place: tap 📍 or the map.", "warn"); return; }
    this.cam = true;
    $("y-cam").hidden = false;
    var st = this.stops(), sl = $("y-time");
    sl.max = String(st.length - 1); sl.value = String(Math.min(this.stop, st.length - 1));
    this.listenCompass();
    var go = function() { self.camLoop(); };
    if (this.testSource) { go(); return; }
    startCamera($("y-video"), true).then(go, function(err) { self.toast(cameraError(err), "warn"); go(); });
    keepAwake(true);
    if (!this.place.mine) this.toast("This isn't where you are, so there are no compass arrows: the list shows what's near the place you chose.", "info");
  },
  closeCam: function() {
    this.cam = false; $("y-cam").hidden = true;
    if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0;
    if (!this.testSource) stopCamera();
    keepAwake(false);
  },
  /* The phone's compass (iOS asks first). */
  listenCompass: function() {
    var self = this;
    if (this._compass) return;
    this._compass = true;
    var on = function(e) {
      if (e.webkitCompassHeading != null) self.heading = e.webkitCompassHeading;
      else if (e.absolute && e.alpha != null) self.heading = (360 - e.alpha) % 360;
    };
    var add = function() { window.addEventListener("deviceorientationabsolute", on); window.addEventListener("deviceorientation", on); };
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === "function") DeviceOrientationEvent.requestPermission().then(function(s) { if (s === "granted") add(); }).catch(function() {});
    else add();
  },
  camLoop: function() {
    var self = this;
    if (!this.cam) return;
    this.raf = requestAnimationFrame(function() { self.camLoop(); });
    this.drawCam();
  },
  drawCam: function() {
    var c = $("y-cam-canvas"), dpr = Math.min(2, window.devicePixelRatio || 1), W = c.clientWidth, Hh = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(Hh * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(Hh * dpr); }
    var g = c.getContext("2d"), self = this, p = this.place, d = this.data;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var src = this.testSource || ($("y-video").videoWidth ? $("y-video") : null);
    g.fillStyle = "#0f172a"; g.fillRect(0, 0, W, Hh);
    if (src) { var sw = src.videoWidth || src.width, sh = src.videoHeight || src.height, k = Math.max(W / sw, Hh / sh); g.drawImage(src, (W - sw * k) / 2, (Hh - sh * k) / 2, sw * k, sh * k); }
    var st = this.stops(), s = st[Math.min(+$("y-time").value, st.length - 1)];
    this.setText("y-time-lbl", s.label);
    var cap = "", sub = "";
    if (s.kind === "year") {
      // An old picture held up against today.
      if (this.comparePic && this._picImg && this._picImg.complete && this._picImg.src.indexOf(this.comparePic.thumb) >= 0) {
        var im = this._picImg, kk = Math.min(W / im.naturalWidth, Hh / im.naturalHeight) * 0.9;
        g.save(); g.globalAlpha = +$("y-op").value; g.drawImage(im, (W - im.naturalWidth * kk) / 2, (Hh - im.naturalHeight * kk) / 2, im.naturalWidth * kk, im.naturalHeight * kk); g.restore();
      } else if (this.comparePic && (!this._picImg || this._picImg.src.indexOf(this.comparePic.thumb) < 0)) { this._picImg = new Image(); this._picImg.src = this.comparePic.thumb; }
      if (s.year < NOW) { g.save(); g.fillStyle = "rgba(112,66,20," + Math.min(0.35, (NOW - s.year) / 1500) + ")"; g.fillRect(0, 0, W, Hh); g.restore(); }
      var stand = d && d.items ? H.standingIn(d.items, s.year).slice().sort(function(a, b) { return a.dist - b.dist; }) : [];
      cap = s.year === NOW ? "Today" : "In " + H.formatYear(s.year);
      sub = stand.length ? stand.length + " of the places found here " + (stand.length === 1 ? "was" : "were") + " already standing" + (s.year === NOW ? "" : ". Everything else around you wasn't built yet.") : "None of the places found here had been built yet.";
      // Labels: in their direction if we know which way the phone points (and this is where you are); otherwise a list.
      var heading = p.mine ? this.heading : null, list = [];
      stand.slice(0, 12).forEach(function(it) {
        var txt = it.name + " · " + H.formatYear(it.start) + " · " + H.howFar(it.dist, it.dir);
        if (heading == null) { list.push(txt); return; }
        var rel = ((it.dir - heading + 540) % 360) - 180;
        if (Math.abs(rel) <= 30) label(g, W / 2 + rel / 30 * (W / 2 - 40), Hh * 0.35 + Math.min(1, it.dist / 3000) * Hh * 0.25, it.name + " (" + H.formatYear(it.start) + ")", H.howFar(it.dist, it.dir));
        else list.push((rel < 0 ? "◀ " : "▶ ") + txt);
      });
      var bot = Hh - ($("y-cam-bottom") ? $("y-cam-bottom").offsetHeight : 120) - 50;
      list.slice(0, 7).forEach(function(t, i) { chip(g, 14, bot - i * 30, t); });
    } else if (s.kind === "ice") {
      var ic = (d && d.ice) || H.iceAgeHere(p.lat, p.lon, p.elev);
      g.save();
      var gr = g.createLinearGradient(0, 0, 0, Hh);
      if (ic.ice) { gr.addColorStop(0, "rgba(240,249,255,0.95)"); gr.addColorStop(0.75, "rgba(186,230,253,0.85)"); gr.addColorStop(1, "rgba(125,211,252,0.7)"); }
      else { gr.addColorStop(0, "rgba(226,232,240,0.35)"); gr.addColorStop(1, "rgba(203,213,225,0.55)"); }
      g.fillStyle = gr; g.fillRect(0, 0, W, Hh); g.restore();
      cap = ic.ice ? "Under " + ic.thick + " of ice" : "Ice Age tundra"; sub = ic.text;
    } else {
      var e = H.DEEP.filter(function(x) { return x.ma === s.ma; })[0], at = d && d.deep[s.ma];
      g.save(); g.fillStyle = s.ma >= 250 ? "rgba(194,120,40,0.35)" : "rgba(34,120,60,0.35)"; g.fillRect(0, 0, W, Hh); g.restore();
      cap = e.name + ": " + e.age;
      sub = (at ? "This land was at " + Math.abs(at.lat).toFixed(0) + "° " + (at.lat >= 0 ? "N" : "S") + ", " + H.moved(p.lat, at.lat) + ": " + H.climateBand(at.lat).band + ". " : "") + "Life: " + e.life;
      var mw = Math.min(260, W * 0.4), geo = this.coasts[s.ma];
      if (!geo) this.coastsFor(s.ma).catch(function() {});
      g.save(); g.globalAlpha = 0.92; drawWorld(g, W - mw - 12, 70, mw, mw / 2, geo || null, at, p); g.restore();
    }
    this.setText("y-cam-cap", cap); this.setText("y-cam-sub", sub);
    $("y-op-row").hidden = !(this.comparePic && s.kind === "year");
  },

  /* ---- the report ---- */
  report: function() {
    var p = this.place, d = this.data, old = this.oldest(), lines = ["My place through time: " + (p.name || "") + (p.area ? ", " + p.area : "") + " (" + p.qlat + ", " + p.qlon + ")"];
    if (old) lines.push("Oldest thing within " + p.km + " km: " + old.name + ", " + H.formatYear(old.start) + " (" + H.yearsAgo(old.start, NOW) + "). I predicted: " + OLDEST.filter(function(o) { return o[0] === this.preds.oldest; }, this).map(function(o) { return o[1]; })[0] + ".");
    var ic = d.ice || H.iceAgeHere(p.lat, p.lon, p.elev);
    lines.push("20,000 years ago: " + ic.text + " I predicted: " + (this.preds.ice === "yes" ? "under ice" : "no ice") + ".");
    H.DEEP.forEach(function(e) { var at = d.deep[e.ma]; if (at) lines.push(e.name + ": at " + at.lat.toFixed(1) + "°, " + H.moved(p.lat, at.lat) + " (" + H.climateBand(at.lat).band + ")."); });
    if (d.people && d.people.pop && d.people.pop.length >= 2) { var pp = d.people.pop; lines.push("People in " + (d.people.name || "the area") + ": " + pp[0].pop.toLocaleString("en") + " in " + pp[0].year + ", " + pp[pp.length - 1].pop.toLocaleString("en") + " in " + pp[pp.length - 1].year + "."); }
    if (d.rock) lines.push("The rock underneath: " + d.rock.rock.name + " (" + (d.rock.rock.lith || "") + "), about " + H.ageRange(d.rock.rock.young, d.rock.rock.old) + ".");
    if (d.climate) lines.push("Climate: " + CLIM_YEARS[0] + " averaged " + d.climate.then.mean.toFixed(1) + " °C, " + CLIM_YEARS[1] + " " + d.climate.now.mean.toFixed(1) + " °C. I predicted: " + this.preds.climate + ".");
    lines.push("Sources: Wikipedia, Wikidata, Wikimedia Commons, OpenStreetMap, Open-Meteo (ERA5), Macrostrat, GPlates (Merdith et al. 2021).");
    return lines.join("\n");
  },
  copy: function() {
    var t = this.report(), self = this;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function() { self.toast("Copied: paste it into your notes.", "ok"); }, function() {});
  },

  /* ---- the screen ---- */
  enter: function() { var self = this; requestAnimationFrame(function() { self.makeMap(); self.render(); }); },
  leave: function() { this.closeCam(); $("y-pic").hidden = true; $("y-info").hidden = true; this.panels.closeSheets(); },
  init: function() {
    var self = this;
    this.settings = store.get("history", {}); this._skipped = {};
    this.panels = makePanels($("screen-history"), "history", function() { self.render(); if (self.preds.deep) self.drawPaleo($("y-paleo")); });
    // The map is the experiment: the reading panel starts closed (and is remembered once you open it).
    if (store.get("history-results", false) !== true) $("screen-history").classList.remove("results-open");
    $("y-locate").addEventListener("click", function() { self.locate(); });
    $("y-locate2").addEventListener("click", function() { self.locate(); });
    $("y-search").addEventListener("submit", function(e) { e.preventDefault(); self.search($("y-q").value); try { $("y-q").blur(); } catch (er) {} });
    var picks = $("y-picks");
    PICKS.forEach(function(pk) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "pill-btn"; b.textContent = pk[0] + " " + pk[1];
      b.addEventListener("click", function() { $("y-q").value = pk[1]; self.setPlace(pk[2], pk[3], false); });
      picks.appendChild(b);
    });
    $("y-camera").addEventListener("click", function() { self.openCam(); });
    $("y-cam-x").addEventListener("click", function() { self.closeCam(); });
    $("y-pic-x").addEventListener("click", function() { $("y-pic").hidden = true; });
    $("y-info-x").addEventListener("click", function() { $("y-info").hidden = true; });
    // The time machine, the tools and the missions.
    var rng = $("y-tm-range");
    rng.addEventListener("input", function() { self.stopPlay(); self.setTime(+rng.max - +rng.value); });
    $("y-tm-play").addEventListener("click", function() { self.play(); });
    $("y-tm-now").addEventListener("click", function() { self.stopPlay(); self.setTime(0); });
    $("y-tool-slice").addEventListener("click", function() { if (self.tmStop() && self.tmStop().kind !== "year") self.setTime(0); self.setTool("slice"); });
    $("y-tool-rock").addEventListener("click", function() { if (self.tmStop() && self.tmStop().kind !== "year") self.setTime(0); self.setTool("rock"); });
    $("y-toolmsg-x").addEventListener("click", function() { self.setTool(null); });
    $("y-tool-layer").addEventListener("click", function() { self.cycleLayer(); });
    $("y-slice-x").addEventListener("click", function() { $("y-slicecard").hidden = true; self.toolLayer && self.toolLayer.clearLayers(); });
    $("y-mission-skip").addEventListener("click", function() { self.skipMission(); });
    $("y-mission-next").addEventListener("click", function() { self.nextMission(); });
    [].forEach.call(document.querySelectorAll("#y-tm [data-jump]"), function(b) { b.addEventListener("click", function() { self.jump(b.dataset.jump); }); });
    // ← → move through time (when not typing).
    document.addEventListener("keydown", function(e) {
      if ($("screen-history").hidden || !self.place || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "") || !$("y-cam").hidden) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); self.stopPlay(); self.setTime(self.tm + (e.key === "ArrowLeft" ? 1 : -1)); }
    });
    $("y-banner-x2").addEventListener("click", function() { $("y-banner").hidden = true; });
    this.status("Tap 📍 for where you are, search for a place, or tap anywhere on the map.", "");
    this.render();
  }
};

/* ---- drawing ---- */
/* The world (equirectangular) with coastlines (GeoJSON polygons) and this place marked: then (orange) and, faintly, today's latitude. */
function drawWorld(g, x, y, w, h, geo, at, place, ice) {
  var X = function(lon) { return x + (lon + 180) / 360 * w; }, Y = function(lat) { return y + (90 - lat) / 180 * h; };
  g.save();
  g.fillStyle = "#1e3a5f"; g.fillRect(x, y, w, h);
  g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1;
  [-60, -30, 0, 30, 60].forEach(function(l) { g.beginPath(); g.moveTo(x, Y(l)); g.lineTo(x + w, Y(l)); g.stroke(); });
  g.strokeStyle = "rgba(255,255,255,0.3)"; g.beginPath(); g.moveTo(x, Y(0)); g.lineTo(x + w, Y(0)); g.stroke();
  if (geo && geo.features) {
    g.fillStyle = "#a3b18a";
    geo.features.forEach(function(f) {
      var gm = f.geometry, polys = gm.type === "Polygon" ? [gm.coordinates] : gm.type === "MultiPolygon" ? gm.coordinates : [];
      polys.forEach(function(poly) { var ring = poly[0]; g.beginPath(); ring.forEach(function(c, i) { var px = X(c[0]), py = Y(c[1]); if (i && Math.abs(c[0] - ring[i - 1][0]) > 180) g.moveTo(px, py); else if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.closePath(); g.fill(); });
    });
  } else { g.fillStyle = "rgba(255,255,255,0.5)"; g.font = "12px system-ui"; g.textAlign = "center"; g.fillText("Loading the continents…", x + w / 2, y + h / 2); }
  if (ice) {
    g.fillStyle = "rgba(240,249,255,0.85)"; g.strokeStyle = "#7dd3fc"; g.lineWidth = 1;
    ice.features.forEach(function(f) { var ring = f.geometry.coordinates[0]; g.beginPath(); ring.forEach(function(c, i) { if (i) g.lineTo(X(c[0]), Y(c[1])); else g.moveTo(X(c[0]), Y(c[1])); }); g.closePath(); g.fill(); g.stroke(); });
    g.fillStyle = "#0f172a"; g.font = "600 10px system-ui"; g.textAlign = "left"; g.fillText("ice sheets, 20,000 years ago", x + 6, y + 12);
  }
  if (place) { g.strokeStyle = "rgba(255,255,255,0.45)"; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x, Y(place.lat)); g.lineTo(x + w, Y(place.lat)); g.stroke(); g.setLineDash([]); }
  if (at) {
    g.fillStyle = "#f97316"; g.strokeStyle = "#fff"; g.lineWidth = 2;
    g.beginPath(); g.arc(X(at.lon), Y(at.lat), 6, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  g.fillStyle = "rgba(255,255,255,0.7)"; g.font = "10px system-ui"; g.textAlign = "left";
  g.fillText("equator", x + 4, Y(0) - 3);
  if (place) g.fillText("today's latitude", x + 4, Y(place.lat) - 3);
  g.restore();
}
function chip(g, x, y, t) {
  g.save(); g.font = "600 13px system-ui"; var w = g.measureText(t).width + 18;
  g.fillStyle = "rgba(2,6,23,0.78)"; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, 24, 12); else g.rect(x, y, w, 24); g.fill();
  g.fillStyle = "#fff"; g.textBaseline = "middle"; g.fillText(t, x + 9, y + 12.5); g.restore();
}
function label(g, x, y, t, s) {
  g.save(); g.font = "700 14px system-ui"; var w = Math.max(g.measureText(t).width, 80) + 20;
  g.fillStyle = "rgba(2,6,23,0.82)"; g.beginPath(); if (g.roundRect) g.roundRect(x - w / 2, y - 22, w, 40, 10); else g.rect(x - w / 2, y - 22, w, 40); g.fill();
  g.fillStyle = "#fde68a"; g.textAlign = "center"; g.fillText(t, x, y - 4); g.font = "12px system-ui"; g.fillStyle = "#cbd5e1"; g.fillText(s, x, y + 12);
  g.beginPath(); g.moveTo(x, y + 18); g.lineTo(x, y + 50); g.strokeStyle = "#fde68a"; g.lineWidth = 2; g.stroke(); g.restore();
}

/* ---- charts ---- */
function chart(c, h) {
  var dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth || 320;
  c.style.height = h + "px"; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  var g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  return { g: g, w: w, h: h };
}
function axisText(g, t, x, y, align) { g.fillStyle = "#94a3b8"; g.font = "11px system-ui"; g.textAlign = align || "left"; g.fillText(t, x, y); }
function short(n) { return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "k" : String(n); }
/* Population over time: a line through each count. */
function drawPeople(c, pop) {
  var k = chart(c, 170), g = k.g, L = 40, R = 10, T = 10, B = 22, y0 = pop[0].year, y1 = pop[pop.length - 1].year, max = Math.max.apply(null, pop.map(function(p) { return p.pop; }));
  var X = function(y) { return L + (y - y0) / Math.max(1, y1 - y0) * (k.w - L - R); }, Y = function(v) { return T + (1 - v / max) * (k.h - T - B); };
  g.strokeStyle = "rgba(148,163,184,0.3)"; g.lineWidth = 1;
  [0, 0.5, 1].forEach(function(f) { g.beginPath(); g.moveTo(L, Y(max * f)); g.lineTo(k.w - R, Y(max * f)); g.stroke(); axisText(g, short(Math.round(max * f)), L - 5, Y(max * f) + 4, "right"); });
  axisText(g, H.formatYear(y0), L, k.h - 6, "left"); axisText(g, H.formatYear(y1), k.w - R, k.h - 6, "right");
  g.fillStyle = "rgba(96,165,250,0.18)"; g.beginPath(); g.moveTo(X(y0), Y(0)); pop.forEach(function(p) { g.lineTo(X(p.year), Y(p.pop)); }); g.lineTo(X(y1), Y(0)); g.closePath(); g.fill();
  g.strokeStyle = "#60a5fa"; g.lineWidth = 2.5; g.beginPath(); pop.forEach(function(p, i) { if (i) g.lineTo(X(p.year), Y(p.pop)); else g.moveTo(X(p.year), Y(p.pop)); }); g.stroke();
  g.fillStyle = "#bfdbfe"; pop.forEach(function(p) { g.beginPath(); g.arc(X(p.year), Y(p.pop), 2.5, 0, 7); g.fill(); });
}
/* Two cross-sections of the land through this place (±10 km), with the sea. */
function drawProfile(c, pr, here) {
  var k = chart(c, 160), g = k.g, L = 40, R = 10, T = 12, B = 22, all = pr.we.concat(pr.sn), lo = Math.min(0, Math.min.apply(null, all)), hi = Math.max.apply(null, all);
  var span = Math.max(20, hi - lo), top = hi + span * 0.15, bot = lo - span * 0.05;
  var X = function(i, n) { return L + i / (n - 1) * (k.w - L - R); }, Y = function(v) { return T + (top - v) / (top - bot) * (k.h - T - B); };
  if (lo <= 0 || bot < 0) { g.fillStyle = "rgba(56,189,248,0.25)"; g.fillRect(L, Y(0), k.w - L - R, Math.max(0, Y(bot) - Y(0))); axisText(g, "sea level", L + 4, Y(0) - 3); }
  [["#f59e0b", pr.sn], ["#38bdf8", pr.we]].forEach(function(q) {
    var col = q[0], e = q[1];
    g.fillStyle = col === "#38bdf8" ? "rgba(56,189,248,0.12)" : "rgba(245,158,11,0.12)";
    g.beginPath(); g.moveTo(X(0, e.length), Y(bot)); e.forEach(function(v, i) { g.lineTo(X(i, e.length), Y(v)); }); g.lineTo(X(e.length - 1, e.length), Y(bot)); g.closePath(); g.fill();
    g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); e.forEach(function(v, i) { if (i) g.lineTo(X(i, e.length), Y(v)); else g.moveTo(X(i, e.length), Y(v)); }); g.stroke();
  });
  var mid = X(20, 41), hv = here != null ? here : pr.we[20];
  g.strokeStyle = "#fff"; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(mid, T); g.lineTo(mid, Y(bot)); g.stroke(); g.setLineDash([]);
  g.fillStyle = "#fff"; g.beginPath(); g.arc(mid, Y(hv), 5, 0, 7); g.fill();
  axisText(g, "here", mid + 6, T + 10);
  axisText(g, Math.round(top) + " m", L - 5, T + 8, "right"); axisText(g, Math.round(bot) + " m", L - 5, Y(bot), "right");
  axisText(g, "10 km W / S", L, k.h - 6, "left"); axisText(g, "10 km E / N", k.w - R, k.h - 6, "right");
}
/* Earth's history as a bar (log-stretched so recent periods show), with this rock's age marked. */
function drawTimeBar(c, rock) {
  var k = chart(c, 54), g = k.g, L = 6, R = 6, x = function(ma) { return L + Math.log10(1 + ma) / Math.log10(4601) * (k.w - L - R); }, prev = 0;
  H.PERIODS.forEach(function(p) {
    g.fillStyle = p.color; g.fillRect(x(prev), 8, x(p.to) - x(prev), 18);
    if (x(p.to) - x(prev) > 34) { g.fillStyle = "#111827"; g.font = "600 9px system-ui"; g.textAlign = "center"; g.fillText(p.name.slice(0, Math.floor((x(p.to) - x(prev)) / 6)), (x(prev) + x(p.to)) / 2, 21); }
    prev = p.to;
  });
  var a = x(rock.young), b = x(rock.old);
  g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(a, 5, Math.max(3, b - a), 24);
  g.fillStyle = "#fff"; g.beginPath(); g.moveTo((a + b) / 2, 30); g.lineTo((a + b) / 2 - 6, 40); g.lineTo((a + b) / 2 + 6, 40); g.closePath(); g.fill();
  var mx = (a + b) / 2;
  if (mx > 60) axisText(g, "now", L, 52, "left");
  axisText(g, mx > 60 ? "this rock" : "this rock (very young)", Math.max(L, mx - (mx > 60 ? 0 : 6)), 52, mx > 60 ? "center" : "left");
  if (mx < k.w - 170) axisText(g, "4,600 million years ago", k.w - R, 52, "right");
}
/* A year's climate by month: temperature lines and rain bars, then and now. */
function drawClimate(c, a, b) {
  var k = chart(c, 180), g = k.g, L = 34, R = 34, T = 10, B = 22, n = 12, cw = (k.w - L - R) / n;
  var tlo = Math.min(Math.min.apply(null, a.temp), Math.min.apply(null, b.temp)), thi = Math.max(Math.max.apply(null, a.temp), Math.max.apply(null, b.temp)), rmax = Math.max(10, Math.max.apply(null, a.rain.concat(b.rain)));
  tlo = Math.floor(tlo / 5) * 5; thi = Math.ceil(thi / 5) * 5; if (thi - tlo < 10) thi = tlo + 10;
  var Yt = function(v) { return T + (thi - v) / (thi - tlo) * (k.h - T - B); }, Yr = function(v) { return k.h - B - v / rmax * (k.h - T - B) * 0.8; };
  for (var i = 0; i < n; i++) {
    g.fillStyle = "rgba(148,163,184,0.45)"; g.fillRect(L + i * cw + cw * 0.12, Yr(a.rain[i]), cw * 0.36, k.h - B - Yr(a.rain[i]));
    g.fillStyle = "rgba(56,189,248,0.75)"; g.fillRect(L + i * cw + cw * 0.52, Yr(b.rain[i]), cw * 0.36, k.h - B - Yr(b.rain[i]));
    axisText(g, "JFMAMJJASOND".charAt(i), L + i * cw + cw / 2, k.h - 6, "center");
  }
  [[a.temp, "#cbd5e1", [5, 4]], [b.temp, "#f87171", []]].forEach(function(q) {
    g.strokeStyle = q[1]; g.lineWidth = 2.5; g.setLineDash(q[2]); g.beginPath();
    q[0].forEach(function(v, i) { var px = L + i * cw + cw / 2; if (i) g.lineTo(px, Yt(v)); else g.moveTo(px, Yt(v)); }); g.stroke(); g.setLineDash([]);
  });
  axisText(g, thi + " °C", L - 4, Yt(thi) + 8, "right"); axisText(g, tlo + " °C", L - 4, Yt(tlo), "right");
  axisText(g, Math.round(rmax) + " mm", k.w - R + 4, Yr(rmax) + 8, "left"); axisText(g, "rain", k.w - R + 4, k.h - B, "left");
}
/* Your slice of the land: height along it, the lowest and highest marked. */
function drawSlice(c, e, length, iLo, iHi) {
  var k = chart(c, 140), g = k.g, L = 40, R = 10, T = 14, B = 20, lo = Math.min(0, Math.min.apply(null, e)), hi = Math.max.apply(null, e), span = Math.max(10, hi - lo);
  var top = hi + span * 0.15, bot = lo - span * 0.05, X = function(i) { return L + i / (e.length - 1) * (k.w - L - R); }, Y = function(v) { return T + (top - v) / (top - bot) * (k.h - T - B); };
  if (Math.min.apply(null, e) <= 1) { g.fillStyle = "rgba(56,189,248,0.3)"; g.fillRect(L, Y(0), k.w - L - R, Y(bot) - Y(0)); }
  g.fillStyle = "rgba(168,85,247,0.25)"; g.beginPath(); g.moveTo(X(0), Y(bot)); e.forEach(function(v, i) { g.lineTo(X(i), Y(v)); }); g.lineTo(X(e.length - 1), Y(bot)); g.closePath(); g.fill();
  g.strokeStyle = "#c084fc"; g.lineWidth = 2.5; g.beginPath(); e.forEach(function(v, i) { if (i) g.lineTo(X(i), Y(v)); else g.moveTo(X(i), Y(v)); }); g.stroke();
  [[iHi, "▲ " + Math.round(e[iHi]) + " m", "#fde68a"], [iLo, "▼ " + Math.round(e[iLo]) + " m", "#7dd3fc"]].forEach(function(q) { g.fillStyle = q[2]; g.beginPath(); g.arc(X(q[0]), Y(e[q[0]]), 4, 0, 7); g.fill(); g.font = "600 11px system-ui"; g.textAlign = q[0] > e.length * 0.7 ? "right" : "left"; g.fillText(q[1], X(q[0]) + (q[0] > e.length * 0.7 ? -6 : 6), Y(e[q[0]]) - 6); });
  axisText(g, "A", L, k.h - 4, "left"); axisText(g, "B · " + (length / 1000).toFixed(1) + " km", k.w - R, k.h - 4, "right");
  axisText(g, Math.round(top) + " m", L - 5, T + 6, "right"); axisText(g, Math.round(bot) + " m", L - 5, Y(bot), "right");
}
