/* Drop & Impact Workbench: simulate a package drop (fall with air drag,
 * then the shock on a spring-damper cushion), check it against the
 * product's fragility, fit the cushion to a measured accelerometer pulse
 * and overlay the two, and sweep any input to find the safe limits.
 * Physics: core/impact.js and core/models.js. Recomputes on every edit. */
import * as AR from "../core/index.js";
import { inkOf } from "../lab/catchview.js";
import { store } from "./util.js";
import { Place } from "./place.js";

var R = AR.render;
var $ = function(id) { return document.getElementById(id); };
var FIELDS = ["w-m", "w-w", "w-d", "w-h", "w-k", "w-z", "w-t", "w-frag", "w-g", "w-preset", "w-sweep-key", "w-sweep-lo", "w-sweep-hi"];
var SWEEP = {           // default ranges, in the units shown
  h: { lo: 0.1, hi: 2, label: "drop height (m)", toSI: 1, digits: 2 },
  m: { lo: 0.5, hi: 30, label: "mass (kg)", toSI: 1, digits: 1 },
  k: { lo: 10, hi: 400, label: "stiffness (kN/m)", toSI: 1000, digits: 0 },
  zeta: { lo: 0, hi: 1, label: "damping ratio", toSI: 1, digits: 2 },
  t: { lo: 10, hi: 100, label: "thickness (mm)", toSI: 0.001, digits: 0 }
};
var STEPS = 25;
var measured = null;     // {time, accelG, shift, fit, name} after a CSV is loaded
var last = null;         // last dropTest result

function num(id) { return parseFloat($(id).value); }
function fmt(v, d) { return isFinite(v) ? v.toFixed(d) : "—"; }

/* All inputs in SI, ready for core/impact. */
function params() {
  var m = num("w-m"), w = num("w-w") / 100, d = num("w-d") / 100;
  return {
    m: m, h: num("w-h"),
    g: $("w-g").value === "here" ? Place.g() : AR.G0,
    cd: $("w-drag").checked ? AR.DRAG_COEFFICIENTS["cube (face first)"] : 0,
    areaM2: $("w-drag").checked ? w * d : 0,
    k: num("w-k") * 1000, zeta: num("w-z"), t: num("w-t") / 1000,
    fragilityG: num("w-frag")
  };
}
function valid(p) {
  return p.m > 0 && p.h > 0 && p.k > 0 && p.zeta >= 0 && p.t > 0 && p.fragilityG > 0;
}

/* ---------- the simulation ---------- */
function run() {
  var p = params();
  save();
  if (!valid(p)) { $("w-verdict").textContent = "Fill in every input with a positive number."; $("w-verdict").className = "wb-verdict"; return; }
  var r;
  try { r = AR.dropTest(p); } catch (e) { $("w-verdict").textContent = e.message; return; }
  last = r;
  var s = r.shock, f = r.fall;
  var v = $("w-verdict");
  v.className = "wb-verdict " + (r.pass ? "pass" : "fail");
  v.innerHTML = "";
  v.appendChild(document.createTextNode(r.pass
    ? "✅ Passes: peak " + fmt(s.peakG, 0) + " G is under the " + fmt(p.fragilityG, 0) + " G limit (" + Math.round(r.margin * 100) + "% margin)."
    : "❌ Fails: peak " + fmt(s.peakG, 0) + " G is over the " + fmt(p.fragilityG, 0) + " G limit."));
  var why = document.createElement("small");
  why.textContent = s.bottomedOut
    ? "The cushion bottoms out (crushed past 90% of its " + fmt(p.t * 1000, 0) + " mm): use a thicker or stiffer cushion."
    : r.pass ? "Crushed " + fmt(s.maxCompression * 1000, 1) + " of " + fmt(p.t * 1000, 0) + " mm." :
      "Softer or thicker cushioning lowers the peak; see What if… below.";
  v.appendChild(why);
  stats([
    ["Peak deceleration", fmt(s.peakG, 1) + " G", "spring estimate " + fmt(r.springPeakG + 1, 0) + " G", true],
    ["Pulse length", fmt(s.duration * 1000, 1) + " ms", "half-sine estimate " + fmt(r.springDuration * 1000, 1) + " ms"],
    ["Velocity change Δv", fmt(s.deltaV, 2) + " m/s", "restitution e = " + fmt(s.e, 2)],
    ["Impact speed", fmt(f.impactSpeed, 2) + " m/s", p.cd ? "no air: " + fmt(f.vacuumImpact, 2) + " m/s" : "no air drag"],
    ["Impact energy", fmt(f.impactEnergyJ, 1) + " J", "½·m·v²"],
    ["Fall time", fmt(f.landingTime * 1000, 0) + " ms", "from " + fmt(p.h, 2) + " m"],
    ["Cushion crush", fmt(s.maxCompression * 1000, 1) + " mm", Math.round(s.maxCompression / p.t * 100) + "% of the thickness"],
    ["Rebound", fmt(r.reboundHeight * 1000, 0) + " mm", "up " + fmt(s.reboundSpeed, 2) + " m/s"]
  ], $("w-stats"));
  plotPulse(r, p);
  scheduleSweep();
}
function stats(items, box) {
  box.textContent = "";
  items.forEach(function(it) {
    var d = document.createElement("div");
    d.className = "wb-stat" + (it[3] ? " key" : "");
    var a = document.createElement("small"); a.textContent = it[0];
    var b = document.createElement("b"); b.textContent = it[1];
    var c = document.createElement("i"); c.textContent = it[2] || "";
    d.appendChild(a); d.appendChild(b); d.appendChild(c);
    box.appendChild(d);
  });
}

/* Simulated pulse, the measured one (if loaded) and the fragility line. */
function plotPulse(r, p) {
  var cv = $("w-pulse");
  var dims = R.fitCanvas(cv), ctx = cv.getContext("2d"), d = dims.dpr, ink = inkOf(cv);
  ctx.clearRect(0, 0, dims.w, dims.h);
  var s = r.shock;
  var tMax = s.duration, gMax = Math.max(s.peakG, p.fragilityG);
  if (measured) {
    tMax = Math.max(tMax, measured.time[measured.time.length - 1] - measured.shift);
    gMax = Math.max(gMax, Math.max.apply(null, measured.accelG));
  }
  var A = R.chartFrame(ctx, dims, { x: 0, y: 0, w: dims.w, h: dims.h }, [0, tMax * 1000 * 1.08], [0, gMax * 1.15],
    ["time from contact (ms)", "deceleration (G)"], ink);
  // Fragility.
  ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 2 * d; ctx.setLineDash([7 * d, 5 * d]);
  ctx.beginPath(); ctx.moveTo(A.X(0), A.Y(p.fragilityG)); ctx.lineTo(A.X(tMax * 1080), A.Y(p.fragilityG)); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#d97706"; ctx.font = "600 " + (11 * d) + "px system-ui, sans-serif";
  ctx.fillText("fragility " + fmt(p.fragilityG, 0) + " G", A.X(tMax * 1000 * 0.72), A.Y(p.fragilityG) - 5 * d);
  // Measured.
  if (measured) {
    ctx.fillStyle = "rgba(229,72,77,0.75)";
    var step = Math.max(1, Math.floor(measured.time.length / 400));
    for (var i = 0; i < measured.time.length; i += step) {
      var tm = measured.time[i] - measured.shift;
      if (tm < 0) continue;
      ctx.beginPath(); ctx.arc(A.X(tm * 1000), A.Y(measured.accelG[i]), 2.4 * d, 0, 2 * Math.PI); ctx.fill();
    }
  }
  // Simulated.
  ctx.strokeStyle = "#2f6bff"; ctx.lineWidth = 2.5 * d;
  ctx.beginPath();
  s.time.forEach(function(t, i) { if (i === 0) ctx.moveTo(A.X(t * 1000), A.Y(s.accelG[i])); else ctx.lineTo(A.X(t * 1000), A.Y(s.accelG[i])); });
  ctx.stroke();
  // Peak label.
  var ip = s.accelG.indexOf(Math.max.apply(null, s.accelG));
  ctx.fillStyle = "#2f6bff";
  ctx.fillText(fmt(s.peakG, 0) + " G", A.X(s.time[ip] * 1000) + 6 * d, A.Y(s.peakG) - 4 * d);
}

/* ---------- what if ---------- */
var sweepTimer = 0;
function scheduleSweep() { clearTimeout(sweepTimer); sweepTimer = setTimeout(runSweep, 120); }
function runSweep() {
  var p = params();
  if (!valid(p)) return;
  var key = $("w-sweep-key").value, S = SWEEP[key];
  var lo = num("w-sweep-lo"), hi = num("w-sweep-hi");
  if (!(hi > lo) || (key !== "zeta" && !(lo > 0))) { $("w-safe").textContent = "Set a range: from a positive number to a bigger one."; return; }
  var values = [];
  for (var i = 0; i < STEPS; i++) values.push(lo + (hi - lo) * i / (STEPS - 1));
  var rows;
  try { rows = AR.sweep(p, key, values.map(function(v) { return v * S.toSI; })); } catch (e) { $("w-safe").textContent = e.message; return; }
  $("w-sweep-col").textContent = S.label;
  var body = $("w-sweep-rows");
  body.textContent = "";
  rows.forEach(function(r, i) {
    var tr = document.createElement("tr");
    if (!r.pass) tr.className = "fail";
    [fmt(values[i], S.digits), fmt(r.peakG, 1), fmt(r.deltaV, 2), fmt(r.maxCompression * 1000, 1), fmt(r.duration * 1000, 1),
      (r.pass ? "✅" : "❌") + (r.bottomedOut ? " bottoms out" : "")].forEach(function(t) {
      var td = document.createElement("td"); td.textContent = t; tr.appendChild(td);
    });
    body.appendChild(tr);
  });
  $("w-safe").textContent = safeAnswer(p, key, lo, hi, rows, values);
  plotSweep(rows, values, p, S);
  window.__sweepRows = rows;   // for the CSV export
  window.__sweepValues = values;
}
/* A one-line answer: the highest safe drop, or where it starts to fail. */
function safeAnswer(p, key, lo, hi, rows, values) {
  var S = SWEEP[key];
  if (key === "h") {
    var h = AR.maxSafe(p, "h", lo, hi, p.fragilityG);
    if (!isFinite(h)) return "❌ Even a " + fmt(lo, 2) + " m drop is over the limit with this cushion.";
    if (h >= hi) return "✅ Safe for every drop up to " + fmt(hi, 2) + " m.";
    return "Highest safe drop: " + fmt(h, 2) + " m (peak reaches " + fmt(p.fragilityG, 0) + " G there).";
  }
  // Where the verdict flips, interpolated between sweep points.
  var flips = [];
  for (var i = 1; i < rows.length; i++) {
    var a = rows[i - 1], b = rows[i];
    if (a.pass !== b.pass) {
      var f = (p.fragilityG - a.peakG) / (b.peakG - a.peakG);
      flips.push({ at: values[i - 1] + f * (values[i] - values[i - 1]), toPass: b.pass });
    }
  }
  if (!flips.length) return rows[0].pass ? "✅ Passes across the whole range." : "❌ Fails across the whole range.";
  return flips.map(function(x) { return (x.toPass ? "Passes from " : "Fails from ") + fmt(x.at, S.digits) + " (" + S.label + ")"; }).join("; ") + ".";
}
function plotSweep(rows, values, p, S) {
  var cv = $("w-sweep");
  var dims = R.fitCanvas(cv), ctx = cv.getContext("2d"), d = dims.dpr, ink = inkOf(cv);
  ctx.clearRect(0, 0, dims.w, dims.h);
  var gMax = Math.max(p.fragilityG, Math.max.apply(null, rows.map(function(r) { return r.peakG; })));
  var A = R.chartFrame(ctx, dims, { x: 0, y: 0, w: dims.w, h: dims.h }, [values[0], values[values.length - 1]], [0, gMax * 1.12],
    [S.label, "peak (G)"], ink);
  ctx.fillStyle = "rgba(32,178,108,0.10)";
  ctx.fillRect(A.X(values[0]), A.Y(p.fragilityG), A.X(values[values.length - 1]) - A.X(values[0]), A.Y(0) - A.Y(p.fragilityG));
  ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 2 * d; ctx.setLineDash([7 * d, 5 * d]);
  ctx.beginPath(); ctx.moveTo(A.X(values[0]), A.Y(p.fragilityG)); ctx.lineTo(A.X(values[values.length - 1]), A.Y(p.fragilityG)); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "#2f6bff"; ctx.lineWidth = 2.5 * d;
  ctx.beginPath();
  rows.forEach(function(r, i) { if (i === 0) ctx.moveTo(A.X(values[i]), A.Y(r.peakG)); else ctx.lineTo(A.X(values[i]), A.Y(r.peakG)); });
  ctx.stroke();
  rows.forEach(function(r, i) {
    ctx.fillStyle = r.pass ? "#20b26c" : "#e5484d";
    ctx.beginPath(); ctx.arc(A.X(values[i]), A.Y(r.peakG), 3.5 * d, 0, 2 * Math.PI); ctx.fill();
  });
  // The current value.
  var key = $("w-sweep-key").value, cur = key === "k" ? num("w-k") : key === "t" ? num("w-t") : key === "zeta" ? num("w-z") : num("w-" + key);
  if (cur >= values[0] && cur <= values[values.length - 1]) {
    ctx.strokeStyle = "rgba(" + ink + ",0.45)"; ctx.lineWidth = d; ctx.setLineDash([3 * d, 3 * d]);
    ctx.beginPath(); ctx.moveTo(A.X(cur), A.Y(0)); ctx.lineTo(A.X(cur), A.Y(gMax * 1.12)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "rgba(" + ink + ",0.7)"; ctx.fillText("now", A.X(cur) + 4 * d, A.Y(gMax * 1.05));
  }
}

/* ---------- measured data ---------- */
function loadCsv(text, name) {
  var box = $("w-fit");
  box.hidden = false;
  box.textContent = "";
  try {
    var trace = AR.parseShockCsv(text);
    var pulse = AR.extractPulse(trace);
    var p = params();
    var fit = AR.fitImpact(pulse, { m: p.m, t: p.t });
    measured = { time: pulse.time, accelG: pulse.accelG, shift: fit.shift, fit: fit, name: name };
    var head = document.createElement("p");
    head.className = "wb-note";
    head.textContent = name + ": " + trace.time.length + " samples (" + trace.note + "); pulse " +
      fmt((pulse.time[pulse.time.length - 1]) * 1000, 1) + " ms, peak " + fmt(Math.max.apply(null, pulse.accelG), 1) + " G. Fitted for " +
      fmt(p.m, 1) + " kg on " + fmt(p.t * 1000, 0) + " mm:";
    box.appendChild(head);
    var grid = document.createElement("div");
    grid.className = "wb-stats";
    box.appendChild(grid);
    stats([
      ["Stiffness k", fmt(fit.k / 1000, 1) + " kN/m", "", true],
      ["Damping ζ", fmt(fit.zeta, 3), "", true],
      ["Impact speed", fmt(fit.v0, 2) + " m/s", "≈ a " + fmt(fit.dropHeight, 2) + " m drop"],
      ["Fit quality", "R² " + fmt(fit.r2, 3), "rms " + fmt(fit.rmsG, 2) + " G"]
    ], grid);
    var row = document.createElement("div");
    row.className = "wb-row";
    var use = document.createElement("button");
    use.className = "wb-btn"; use.type = "button"; use.textContent = "Use this cushion";
    use.addEventListener("click", function() {
      $("w-k").value = fmt(fit.k / 1000, 1); $("w-z").value = fmt(fit.zeta, 3); $("w-preset").value = "custom"; run();
    });
    var useH = document.createElement("button");
    useH.className = "wb-btn ghost"; useH.type = "button"; useH.textContent = "…and its drop height (" + fmt(fit.dropHeight, 2) + " m)";
    useH.addEventListener("click", function() {
      $("w-k").value = fmt(fit.k / 1000, 1); $("w-z").value = fmt(fit.zeta, 3); $("w-preset").value = "custom";
      $("w-h").value = fmt(fit.dropHeight, 2); run();
    });
    var clear = document.createElement("button");
    clear.className = "wb-btn ghost"; clear.type = "button"; clear.textContent = "Remove";
    clear.addEventListener("click", function() { measured = null; box.hidden = true; run(); });
    [use, useH, clear].forEach(function(b) { row.appendChild(b); });
    box.appendChild(row);
    if (fit.r2 < 0.9) {
      var warn = document.createElement("p");
      warn.className = "wb-err";
      warn.textContent = "The model doesn't match this pulse well (R² " + fmt(fit.r2, 2) + "). Check the units, the mass and the thickness.";
      box.appendChild(warn);
    }
  } catch (e) {
    measured = null;
    var err = document.createElement("p");
    err.className = "wb-err";
    err.textContent = "Couldn't read that file: " + e.message;
    box.appendChild(err);
  }
  run();
}
/* A sample recording: a 5 kg product on 50 mm of foam dropped 0.76 m,
 * recorded at 5 kHz with a little sensor noise. */
function sampleCsv() {
  var r = AR.simulateImpact({ m: 5, v0: Math.sqrt(2 * AR.G0 * 0.76), k: 75e3, zeta: 0.22, t: 0.05 });
  var lines = ["time_ms,accel_g"], seed = 7;
  var rand = function() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (var t = -0.005; t < r.duration + 0.01; t += 0.0002) {
    var a = 0;
    if (t > 0 && t < r.duration) { var i = 0; while (r.time[i] < t) i++; a = r.accelG[i]; }
    var noise = (rand() + rand() + rand() - 1.5) * 0.6;
    lines.push((t * 1000).toFixed(2) + "," + (a + noise).toFixed(3));
  }
  return lines.join("\n");
}
function download(name, text) {
  var a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function() { URL.revokeObjectURL(a.href); }, 1000);
}
function exportCsv() {
  var p = params(), r = last;
  if (!r) return;
  var L = [];
  L.push("# Drop & Impact Workbench");
  L.push("input,value,unit");
  [["mass", p.m, "kg"], ["drop height", p.h, "m"], ["gravity", p.g, "m/s2"], ["drag coefficient", p.cd, ""], ["area", p.areaM2, "m2"],
    ["stiffness", p.k, "N/m"], ["damping ratio", p.zeta, ""], ["thickness", p.t, "m"], ["fragility", p.fragilityG, "G"]]
    .forEach(function(x) { L.push(x.join(",")); });
  L.push("");
  L.push("result,value,unit");
  [["peak deceleration", r.shock.peakG, "G"], ["pulse length", r.shock.duration, "s"], ["velocity change", r.shock.deltaV, "m/s"],
    ["restitution", r.shock.e, ""], ["impact speed", r.fall.impactSpeed, "m/s"], ["impact energy", r.fall.impactEnergyJ, "J"],
    ["fall time", r.fall.landingTime, "s"], ["max crush", r.shock.maxCompression, "m"], ["bottomed out", r.shock.bottomedOut, ""],
    ["rebound height", r.reboundHeight, "m"], ["pass", r.pass, ""]].forEach(function(x) { L.push(x.join(",")); });
  if (measured) {
    L.push("");
    L.push("fit (" + measured.name + "),value,unit");
    [["stiffness", measured.fit.k, "N/m"], ["damping ratio", measured.fit.zeta, ""], ["impact speed", measured.fit.v0, "m/s"],
      ["R2", measured.fit.r2, ""]].forEach(function(x) { L.push(x.join(",")); });
  }
  L.push("");
  L.push("simulated pulse: time_s,accel_g");
  r.shock.time.forEach(function(t, i) { L.push(t.toFixed(6) + "," + r.shock.accelG[i].toFixed(3)); });
  if (window.__sweepRows) {
    L.push("");
    L.push("sweep: " + SWEEP[$("w-sweep-key").value].label + ",peak_g,delta_v,crush_m,pulse_s,pass");
    window.__sweepRows.forEach(function(row, i) {
      L.push([window.__sweepValues[i], row.peakG.toFixed(3), row.deltaV.toFixed(4), row.maxCompression.toFixed(5), row.duration.toFixed(5), row.pass].join(","));
    });
  }
  download("drop-test.csv", L.join("\n"));
}

/* ---------- setup ---------- */
function save() {
  var s = {};
  FIELDS.forEach(function(id) { s[id] = $(id).value; });
  s.drag = $("w-drag").checked;
  store.set("industry", s);
}
function restore() {
  var s = store.get("industry", null);
  if (!s) return;
  FIELDS.forEach(function(id) { if (s[id] != null && s[id] !== "") $(id).value = s[id]; });
  $("w-drag").checked = !!s.drag;
}
function setSweepRange() {
  var S = SWEEP[$("w-sweep-key").value];
  $("w-sweep-lo").value = S.lo; $("w-sweep-hi").value = S.hi;
}
function init() {
  var pre = $("w-preset");
  Object.keys(AR.CUSHIONS).forEach(function(name) {
    var o = document.createElement("option"); o.value = name; o.textContent = name; pre.appendChild(o);
  });
  var custom = document.createElement("option"); custom.value = "custom"; custom.textContent = "my own values"; pre.appendChild(custom);
  pre.value = "EPS foam, 50 mm";
  setSweepRange();
  restore();
  if (!AR.CUSHIONS[pre.value] && pre.value !== "custom") pre.value = "custom";
  if ($("w-g").value === "here" && !Place.get()) $("w-g").value = "std";
  $("w-g").options[1].textContent = Place.get() ? "Where I am, " + Place.gText() + " m/s²" : "Where I am (set it in the app first)";
  $("w-g").options[1].disabled = !Place.get();
  pre.addEventListener("change", function() {
    var c = AR.CUSHIONS[pre.value];
    if (c) { $("w-k").value = c.k / 1000; $("w-z").value = c.zeta; $("w-t").value = c.t * 1000; }
    run();
  });
  ["w-k", "w-z", "w-t"].forEach(function(id) {
    $(id).addEventListener("input", function() { pre.value = "custom"; });
  });
  document.querySelectorAll(".wb-inputs input, .wb-inputs select").forEach(function(el) {
    el.addEventListener("input", run);
    el.addEventListener("change", run);
  });
  $("w-sweep-key").addEventListener("change", function() { setSweepRange(); runSweep(); save(); });
  ["w-sweep-lo", "w-sweep-hi"].forEach(function(id) { $(id).addEventListener("input", function() { scheduleSweep(); save(); }); });
  $("w-ista").addEventListener("click", function() {
    var h = AR.istaDropHeight(num("w-m"));
    if (isFinite(h)) { $("w-h").value = h; run(); }
    else alert("ISTA 1A free-fall heights in this tool cover products up to 68 kg.");
  });
  $("w-file").addEventListener("change", function() {
    var f = $("w-file").files[0];
    if (!f) return;
    f.text().then(function(text) { loadCsv(text, f.name); });
    $("w-file").value = "";
  });
  $("w-sample").addEventListener("click", function() {
    $("w-m").value = 5; $("w-t").value = 50;
    loadCsv(sampleCsv(), "sample recording (5 kg, 50 mm foam, 0.76 m)");
  });
  $("w-sample-dl").addEventListener("click", function() { download("sample-drop-pulse.csv", sampleCsv()); });
  $("w-export").addEventListener("click", exportCsv);
  window.addEventListener("resize", function() { if (last) { plotPulse(last, params()); runSweep(); } });
  run();
}
init();
