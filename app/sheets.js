/* Paper for the teacher: a lesson plan and a student worksheet for any checked
 * experiment, and a class's results report (with the raw runs as a CSV file).
 *
 * Everything is built from the experiment's description and its part, so a
 * remix gets its own plan, answer key and worksheet at no cost to the teacher.
 * Printing puts the sheets in #print-sheet and prints only that (app.css
 * @media print); on screen nothing changes. */
import { PARTS, trialValues, expected, conclude, poolTrials, theLabel, claimOf } from "../core/experiment.js";
import { standardsFor, objectivesFor } from "../core/curriculum.js";

function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function list(tag, items, cls) { var l = el(tag, cls); items.forEach(function(t) { l.appendChild(el("li", null, t)); }); return l; }
function section(title) { var s = el("section", "sheet-sec"); s.appendChild(el("h3", null, title)); return s; }
var cap = function(t) { return t ? t[0].toUpperCase() + t.slice(1) : t; };

/* 3 significant figures, the unit attached the way the lab writes it. */
export function fmt(v, unit) {
  if (typeof v !== "number" || !isFinite(v)) return "—";
  var a = Math.abs(v), s = a >= 100 ? Math.round(v).toString() : a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : v.toPrecision(2);
  return unit ? s + (unit === "°" || unit === "%" ? unit : " " + unit) : s;
}

function partOf(desc) { return PARTS[desc.part]; }
function changeLabel(desc, v) { var inp = partOf(desc).inputs[desc.change.key]; try { return inp.show(v); } catch (e) { return String(v); } }
function keptList(desc) {
  var part = partOf(desc);
  return Object.keys(part.inputs).filter(function(k) { return k !== desc.change.key; }).map(function(k) {
    var v = desc.keep[k] !== undefined ? desc.keep[k] : part.inputs[k].def;
    try { return part.inputs[k].show(v); } catch (e) { return k + " " + v; }
  });
}

/* What the law gives for each value, and the pattern the class should find. */
export function answerKey(desc) {
  var part = partOf(desc), o = part.outputs[desc.measure];
  var rows = desc.change.values.map(function(v) {
    var y = expected(desc, trialValues(desc, v));
    return { value: v, label: changeLabel(desc, v), law: y };
  });
  // A written part with no exact formula: its checked model gives the key.
  var hasLaw = (!!o.law || !!part.written) && rows.every(function(r) { return isFinite(r.law); });
  var found = hasLaw ? conclude(desc, { rows: rows.map(function(r) { return { value: r.value, label: r.label, n: 3, mean: r.law, sd: 0 }; }) }) : null;
  // The prediction choices that don't match what happens: what students often expect instead.
  var p = desc.predict || {}, wrong = [], right = [];
  if (found && found.trend) (p.choices || []).forEach(function(c) {
    var claim = claimOf(desc, c);
    if (claim) (claim === found.trend ? right : wrong).push(c);
  });
  return { rows: rows, hasLaw: hasLaw, unit: o.unit, found: found, right: right, wrong: wrong, lawText: o.lawText || "", lawBy: o.lawBy || "" };
}

function header(desc, kind) {
  var part = partOf(desc), h = el("header", "sheet-head");
  h.appendChild(el("small", null, "Physics Lab · " + kind));
  h.appendChild(el("h2", null, desc.title));
  h.appendChild(el("p", "sheet-q", desc.question));
  h.appendChild(el("small", null, [part.name, "grades " + desc.grade[0] + "–" + desc.grade[1]].concat(kind === "Class results" ? [] : ["about 40 minutes"]).join(" · ")));
  return h;
}

/* The teacher's page. */
export function lessonPlan(desc) {
  var part = partOf(desc), o = part.outputs[desc.measure], inp = part.inputs[desc.change.key];
  var st = standardsFor(desc), key = answerKey(desc);
  var page = el("article", "sheet");
  page.appendChild(header(desc, "Lesson plan"));
  if (st.idea) { var big = section("The big idea"); big.appendChild(el("p", null, st.idea)); page.appendChild(big); }

  var obj = section("Students will");
  obj.appendChild(list("ul", objectivesFor(desc)));
  page.appendChild(obj);

  var cur = section("Curriculum");
  var rows = [];
  st.ngss.forEach(function(s) { rows.push(["NGSS " + s.code, s.text]); });
  st.ccss.forEach(function(s) { rows.push(["CCSS " + s.code, s.text]); });
  if (st.england.length) rows.push(["England", st.england.join("; ")]);
  rows.push(["Practices", st.practices.join("; ")]);
  var dl = el("dl", "sheet-dl");
  rows.forEach(function(r) { dl.appendChild(el("dt", null, r[0])); dl.appendChild(el("dd", null, r[1])); });
  cur.appendChild(dl);
  cur.appendChild(el("p", "sheet-fine", "The standards an investigation with the " + part.noun + " supports. Check them against your own syllabus."));
  page.appendChild(cur);

  var need = section("You need");
  var mats = (desc.materials || []).slice();
  need.appendChild(list("ul", ["A tablet or laptop with a camera for each group, open at the Physics Lab (it works offline once loaded)."]
    .concat(mats.length ? ["Real things: " + mats.join(", ") + "."] : [part.human ? "Nothing else: just the students and the camera." : "Nothing else: the " + part.noun + " is virtual, moved by hand in the camera picture."])
    .concat(part.care ? ["Take care: " + part.care] : [])));
  page.appendChild(need);

  var plan = section("The lesson");
  plan.appendChild(list("ol", [
    "5 min · Ask the question. Each group predicts (" + (desc.predict && desc.predict.ask ? "“" + desc.predict.ask + "”" : "what will happen") + ") and writes why.",
    "5 min · The fair test: what changes (" + inp.label + "), what stays the same, what the lab measures (" + o.label + ").",
    "20 min · Groups run a trial for each value: " + desc.change.values.map(function(v) { return changeLabel(desc, v); }).join(", ") + ". The lab only counts a fair run.",
    "5 min · Pool the class's results on one table: what's the pattern? Does it match the predictions?",
    "5 min · Each student writes a conclusion with evidence from the table."
  ]));
  if (Array.isArray(desc.steps) && desc.steps.length) { plan.appendChild(el("b", null, "Steps the students see")); plan.appendChild(list("ol", desc.steps)); }
  page.appendChild(plan);

  var ans = section("Answer key");
  if (key.hasLaw) {
    var t = el("table", "sheet-table"), tr = el("tr");
    [cap(inp.label), cap(o.label) + " (" + o.unit + ")"].forEach(function(h) { tr.appendChild(el("th", null, h)); });
    t.appendChild(tr);
    key.rows.forEach(function(r) { var row = el("tr"); row.appendChild(el("td", null, r.label)); row.appendChild(el("td", null, fmt(r.law, ""))); t.appendChild(row); });
    ans.appendChild(t);
    ans.appendChild(el("p", null, "The law: " + key.lawText + " — " + key.lawBy + "."));
    if (key.found) ans.appendChild(el("p", null, "What the class should find: " + key.found.say));
    ans.appendChild(el("p", "sheet-fine", "Real runs come out close to these, not exactly: a hand-set pull or height and the timing vary a little. That's worth discussing."));
  } else ans.appendChild(el("p", null, "No law predicts this one: people differ. The answer is the class's own pooled data; the pattern is what to discuss."));
  page.appendChild(ans);

  if (key.wrong.length) {
    var mis = section("Watch for");
    mis.appendChild(el("p", null, "Many students predict “" + key.wrong.join("” or “") + "”. Ask them to say why before they run it, and come back to it when the class's table is in."));
    page.appendChild(mis);
  }
  var talk = section("Questions for discussion");
  talk.appendChild(list("ol", [
    "What did we change, and what did we keep the same? Why does that make it a fair test?",
    "Did every group get exactly the same numbers? Why not, and why does pooling help?",
    key.hasLaw ? "How close did the class come to the law? Where was it furthest off, and why?" : "Which result surprised you? What else might change it?",
    "What would you test next? (Students can remix it: change the values, or try it " + (inp.kind === "world" || part.inputs.gravity ? "on another planet" : "with different values") + ".)"
  ]));
  page.appendChild(talk);
  return page;
}

/* The student's page: predict, record, graph, conclude. */
export function worksheet(desc) {
  var part = partOf(desc), o = part.outputs[desc.measure], inp = part.inputs[desc.change.key];
  var page = el("article", "sheet");
  page.appendChild(header(desc, "Worksheet"));
  var who = el("p", "sheet-lines", "Name ____________________   Group ____   Date __________");
  page.appendChild(who);

  var pre = section("1. Predict");
  if (desc.predict && desc.predict.ask) {
    pre.appendChild(el("p", null, desc.predict.ask));
    pre.appendChild(list("ul", (desc.predict.choices || []).map(function(c) { return "☐ " + c; }), "sheet-boxes"));
  }
  pre.appendChild(el("p", "sheet-lines", "Because ______________________________________________________________"));
  page.appendChild(pre);

  var fair = section("2. A fair test");
  var dl = el("dl", "sheet-dl");
  [["I change", inp.label + ": " + desc.change.values.map(function(v) { return changeLabel(desc, v); }).join(", ")],
   ["I keep the same", keptList(desc).join(", ")],
   ["I measure", o.label + " (" + o.unit + ")"]].forEach(function(r) { dl.appendChild(el("dt", null, r[0])); dl.appendChild(el("dd", null, r[1])); });
  fair.appendChild(dl);
  page.appendChild(fair);

  var rec = section("3. Results");
  var t = el("table", "sheet-table sheet-blank"), tr = el("tr");
  [cap(inp.label), "Trial 1", "Trial 2", "Trial 3", "Average (" + o.unit + ")", "Class average"].forEach(function(h) { tr.appendChild(el("th", null, h)); });
  t.appendChild(tr);
  desc.change.values.forEach(function(v) {
    var row = el("tr");
    row.appendChild(el("td", null, changeLabel(desc, v)));
    for (var i = 0; i < 5; i++) row.appendChild(el("td", null, ""));
    t.appendChild(row);
  });
  rec.appendChild(t);
  page.appendChild(rec);

  var gr = section("4. Graph");
  var g = el("div", "sheet-graph");
  g.appendChild(el("span", "sheet-y", cap(o.label) + " (" + o.unit + ")"));
  g.appendChild(el("div", "sheet-grid"));
  g.appendChild(el("span", "sheet-x", cap(inp.label)));
  gr.appendChild(g);
  page.appendChild(gr);

  var con = section("5. Conclusion");
  con.appendChild(el("p", "sheet-lines", "As the " + inp.label + " changed, " + theLabel(o.label) + " ____________________________________"));
  con.appendChild(el("p", "sheet-lines", "My prediction was right / wrong. The evidence is ______________________________________"));
  con.appendChild(el("p", "sheet-lines", "The class's results " + (o.law ? "and the law " : "") + "show ______________________________________________"));
  page.appendChild(con);
  return page;
}

/* The class's results: every group's runs, pooled, against the law. */
export function classReport(desc, trials, info) {
  var part = partOf(desc), o = part.outputs[desc.measure], inp = part.inputs[desc.change.key];
  var pooled = poolTrials(desc, trials), found = pooled.rows.length ? conclude(desc, pooled) : null;
  var page = el("article", "sheet");
  page.appendChild(header(desc, "Class results"));
  page.appendChild(el("p", null, (info.code ? "Class " + info.code + " · " : "") + pooled.groups + " group" + (pooled.groups === 1 ? "" : "s") + ", " +
    pooled.n + " run" + (pooled.n === 1 ? "" : "s") + (pooled.setAside ? " (" + pooled.setAside + " set aside: far from anything the lab can give)" : "") +
    " · " + new Date(info.now || Date.now()).toLocaleDateString()));
  if (!pooled.n) { page.appendChild(el("p", null, "No runs yet.")); return page; }

  var res = section("Pooled results");
  var t = el("table", "sheet-table"), tr = el("tr");
  [cap(inp.label), "Runs", "Average (" + o.unit + ")", "Spread (±)"].concat(o.law ? ["The law"] : []).concat(["Groups"]).forEach(function(h) { tr.appendChild(el("th", null, h)); });
  t.appendChild(tr);
  pooled.rows.forEach(function(r) {
    var row = el("tr");
    [r.label, String(r.n), fmt(r.mean, ""), r.n > 1 ? fmt(r.sd, "") : "—"].concat(o.law ? [fmt(r.law, "")] : []).concat([r.groups.join(" ")])
      .forEach(function(c) { row.appendChild(el("td", null, c)); });
    t.appendChild(row);
  });
  res.appendChild(t);
  if (found) res.appendChild(el("p", null, "What the class found: " + found.say));
  if (o.law) {
    var errs = pooled.rows.filter(function(r) { return isFinite(r.law) && r.law; }).map(function(r) { return Math.abs(r.mean - r.law) / Math.abs(r.law); });
    if (errs.length) res.appendChild(el("p", null, "On average the class came within " + (100 * errs.reduce(function(a, b) { return a + b; }, 0) / errs.length).toFixed(1) +
      "% of the law (" + o.lawText + ")."));
  }
  page.appendChild(res);

  // Each group's averages, so the teacher sees who is where.
  var groups = {};
  trials.forEach(function(t2) { if (!t2.odd && isFinite(t2.measured) && t2.group) (groups[t2.group] = groups[t2.group] || []).push(t2); });
  var names = Object.keys(groups).sort();
  if (names.length) {
    var by = section("By group");
    var gt = el("table", "sheet-table"), gh = el("tr");
    [cap(inp.label)].concat(names.map(function(g) { return "Group " + g; })).forEach(function(h) { gh.appendChild(el("th", null, h)); });
    gt.appendChild(gh);
    desc.change.values.forEach(function(v) {
      var row = el("tr");
      row.appendChild(el("td", null, changeLabel(desc, v)));
      names.forEach(function(g) {
        var ys = groups[g].filter(function(x) { return String(x.value) === String(v); }).map(function(x) { return x.measured; });
        row.appendChild(el("td", null, ys.length ? fmt(ys.reduce(function(a, b) { return a + b; }, 0) / ys.length, "") + (ys.length > 1 ? " (" + ys.length + ")" : "") : "—"));
      });
      gt.appendChild(row);
    });
    by.appendChild(gt);
    page.appendChild(by);
  }
  return page;
}

/* Every run as a spreadsheet row. */
export function trialsCsv(desc, trials) {
  var part = partOf(desc), o = part.outputs[desc.measure], inp = part.inputs[desc.change.key];
  var q = function(s) { s = String(s); return /[",\n]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s; };
  var head = ["group", inp.label, o.label + " (" + o.unit + ")", "law (" + o.unit + ")", "set aside", "time"];
  var rows = trials.filter(function(t) { return t && isFinite(t.measured); }).map(function(t) {
    var law = expected(desc, trialValues(desc, t.value));
    return [t.group || "", changeLabel(desc, t.value), t.measured.toPrecision(5), isFinite(law) ? law.toPrecision(5) : "", t.odd ? "yes" : "", typeof t.at === "number" && isFinite(t.at) ? new Date(t.at).toISOString() : ""];
  });
  return [head].concat(rows).map(function(r) { return r.map(q).join(","); }).join("\n") + "\n";
}

export function download(name, text, type) {
  var a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: type || "text/csv" }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(function() { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
export function fileName(desc, what, ext) {
  return (desc.title || "experiment").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) + "-" + what + "." + ext;
}

/* Print these pages, and only these. */
export function printSheets(pages) {
  var box = document.getElementById("print-sheet");
  if (!box) { box = el("div"); box.id = "print-sheet"; document.body.appendChild(box); }
  box.textContent = "";
  pages.forEach(function(p) { box.appendChild(p); });
  document.body.classList.add("printing");
  var done = function() { document.body.classList.remove("printing"); window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  window.print();
  return box;
}
