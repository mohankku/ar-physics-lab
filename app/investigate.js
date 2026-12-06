/* Running a made experiment in its lab (Swing, Catch & drop…): a card on the camera picture
 * that takes the class through it. Predict first (and say which group you
 * are), then one trial per value: the lab sets the pendulum up, the child
 * swings it by hand, and the run counts only if it was a fair one (the
 * settings weren't changed and the pull was kept the same). Then the
 * conclusion: this group's results, every group's results pooled, and the
 * prediction against what happened.
 *
 * Trials are kept on this device per experiment (store "classTrials"), so
 * groups taking turns on one tablet pool together. When the experiment is
 * shared with this device's class (classlink.js), every trial also goes to the
 * class, and the table pools every tablet's, refreshing while it's open. */
import { PARTS, trialValues, expected, poolTrials, conclude, claimOf } from "../core/experiment.js";
import { judgeTrial, showCode } from "../core/classroom.js";
import { ClassLink } from "./classlink.js";
import { store, $ } from "./util.js";

var PULL_MS = 5000;

var GROUPS = ["A", "B", "C", "D", "E", "F"];
var MAX_TRIALS = 400;

function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function button(text, cls, onClick) {
  var b = el("button", cls || "pill-btn", text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

export function classTrials(id) { return (store.get("classTrials", {})[id] || []).slice(); }
/* This device's trials and, for a class's experiment, every other tablet's: each once. */
export function pooledTrials(desc) {
  var mine = classTrials(desc.id);
  if (!ClassLink.inClass(desc)) return mine;
  var seen = {}, all = [];
  ClassLink.cached(desc.id).concat(mine).forEach(function(t) {
    if (t.tid && seen[t.tid]) return;
    if (t.tid) seen[t.tid] = 1;
    all.push(t);
  });
  return all;
}
function saveTrial(id, trial) {
  var all = store.get("classTrials", {});
  var list = (all[id] || []).concat([trial]);
  all[id] = list.slice(-MAX_TRIALS);
  store.set("classTrials", all);
}

/* The lab's side: {prefix: "s" (the screen's id prefix), applyTrial(values),
 * matches(values): is the pendulum (or ball…) still set up as this trial needs?,
 * toast(msg, kind), status(msg, cls), setUpNow: set up for trial 1 at once}. A run reported to run(): {hand: the
 * value the child set by hand (pull in °, height in m), outputs: {period: …}}. */
export function makeInvestigation(desc, lab) {
  var part = PARTS[desc.part], inp = part.inputs[desc.change.key], out = part.outputs[desc.measure];
  var handInp = part.inputs[part.hand];
  var box = $(lab.prefix + "-inv"), body = $(lab.prefix + "-inv-body");
  var S = { desc: desc, phase: "predict", predicted: null, group: store.get("invGroup", "A"), i: 0, mine: [] };

  function values(i) { return trialValues(desc, desc.change.values[i]); }
  function trialText(i) {
    var v = values(i), bits = [inp.show(desc.change.values[i])];
    if (part.hand && desc.change.key !== part.hand) bits.push(handInp.label + " about " + handInp.show(v[part.hand]));
    return "Trial " + (i + 1) + " of " + desc.change.values.length + ": " + bits.join(" · ");
  }

  /* While the class predicts and tests, the screen's own hints at the answer (marked .spoiler) are hidden. */
  var screen = box.closest ? box.closest(".screen") : null;
  function testing(on) { if (screen) screen.classList.toggle("inv-testing", !!on); }

  function render() {
    box.hidden = false;
    testing(S.phase !== "done");
    $(lab.prefix + "-inv-q").textContent = desc.question;
    body.textContent = "";
    if (S.phase === "predict") {
      body.appendChild(el("p", "inv-ask", desc.predict.ask));
      var choices = el("div", "inv-choices");
      desc.predict.choices.forEach(function(c) {
        choices.appendChild(button(c, "pill-btn" + (S.predicted === c ? " accent" : ""), function() { S.predicted = c; render(); }));
      });
      body.appendChild(choices);
      var g = el("div", "inv-groups");
      g.appendChild(el("span", null, "Your group"));
      GROUPS.forEach(function(x) {
        var b = button(x, "inv-group", function() { S.group = x; store.set("invGroup", x); render(); });
        b.setAttribute("aria-pressed", S.group === x ? "true" : "false");
        g.appendChild(b);
      });
      body.appendChild(g);
      var go = button("Start trial 1", "pill-btn accent", function() { S.phase = "trials"; lab.applyTrial(values(0)); render(); lab.status(trialText(0) + ". " + (part.action || "Grab the ball and let go."), "ok"); });
      go.disabled = !S.predicted;
      body.appendChild(go);
      if (!S.predicted) body.appendChild(el("p", "inv-fine", "Predict first: scientists write down what they expect before they test it."));
    } else if (S.phase === "trials") {
      body.appendChild(el("p", "inv-now", trialText(S.i)));
      var dots = el("ol", "inv-dots");
      desc.change.values.forEach(function(v, k) {
        var li = el("li", k < S.i ? "done" : k === S.i ? "now" : "", inp.show(v));
        if (S.mine[k]) li.title = out.label + ": " + S.mine[k].measured.toFixed(3) + " " + out.unit;
        dots.appendChild(li);
      });
      body.appendChild(dots);
      body.appendChild(el("p", "inv-fine", "Kept the same: " + Object.keys(part.inputs).filter(function(k) { return k !== desc.change.key; })
        .map(function(k) { return part.inputs[k].show(values(S.i)[k]); }).join(", ") + "."));
    } else {
      renderDone();
    }
  }

  function renderDone() {
    var pooled = poolTrials(desc, pooledTrials(desc)), c = conclude(desc, pooled);
    body.appendChild(el("p", "inv-answer", c.say));
    var claim = claimOf(desc, S.predicted), verdict;
    if (claim && c.trend) verdict = claim === c.trend ? "You predicted “" + S.predicted + "”: you were right!" : "You predicted “" + S.predicted + "”. The " + part.noun + " disagreed: that's how science finds things out.";
    else verdict = "You predicted “" + S.predicted + "”. Was it right?";
    body.appendChild(el("p", "inv-verdict", verdict));
    var t = el("table", "drops inv-table");
    var head = el("tr");
    var lawCol = !!out.law;   // a body has no law to show beside it
    [inp.label, out.label + " (" + out.unit + ")"].concat(lawCol ? ["the law says"] : []).concat(["groups"]).forEach(function(h) { head.appendChild(el("th", null, h)); });
    var thead = el("thead"); thead.appendChild(head); t.appendChild(thead);
    var tb = el("tbody");
    pooled.rows.forEach(function(r) {
      var tr = el("tr");
      var dp = out.law ? 3 : 0;
      [r.label, r.mean.toFixed(dp) + (r.n > 1 ? " ± " + r.sd.toFixed(dp) : "")].concat(lawCol ? [r.law.toFixed(3)] : []).concat([r.groups.join(" ") + (r.n > r.groups.length ? " (" + r.n + " runs)" : "")])
        .forEach(function(x) { tr.appendChild(el("td", null, x)); });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    body.appendChild(t);
    var cls = ClassLink.inClass(desc) ? ClassLink.mine() : null;
    var where = cls ? "in class " + showCode(cls.code) + (cls.local ? " (a test class in this browser)" : "") : "on this device";
    var waiting = cls ? ClassLink.queued() : 0;
    body.appendChild(el("p", "inv-fine", (pooled.groups > 1
      ? "Pooled from " + pooled.groups + " groups (" + pooled.n + " runs) " + where + "."
      : "Only your group so far. When other groups run it " + where + ", their runs join this table" + (cls ? " as they come in" : "") + ".") +
      (pooled.setAside ? " " + pooled.setAside + " run" + (pooled.setAside > 1 ? "s" : "") + " set aside: far from anything the lab can give." : "") +
      (waiting ? " " + waiting + " of your runs are waiting to reach the class (no connection yet)." : "") +
      (out.lawText ? " " + out.lawText + ": " + out.lawBy + "." : "")));
    var row = el("div", "inv-choices");
    row.appendChild(button("Run it again", "pill-btn", function() { S.phase = "predict"; S.i = 0; S.mine = []; S.predicted = null; render(); }));
    row.appendChild(button("Remix it", "pill-btn accent", function() { location.hash = "#/create/remix/" + encodeURIComponent(desc.id); }));
    body.appendChild(row);
  }

  /* A run finished in the lab. Returns true if it counted. */
  function run(r) {
    if (S.phase !== "trials") {
      if (S.phase === "predict") lab.status("Make your prediction first (on the card), then start trial 1.", "err");
      return false;
    }
    var v = values(S.i);
    if (!lab.matches(v)) {
      lab.applyTrial(v);
      lab.toast("Didn't count", "warn");
      lab.status("The settings were changed, so that wasn't a fair test. I've put them back: " + trialText(S.i) + ".", "err");
      return false;
    }
    // The lab's own reason a run doesn't fit (the laser on the wrong side…).
    var why = lab.why ? lab.why(v, r) : null;
    if (why) { lab.toast("Didn't count", "warn"); lab.status(why, "err"); return false; }
    // Nothing set by hand (the lab runs the pass), or set close enough.
    var aim = part.hand ? v[part.hand] : null, tol = part.handTol * (desc.change.key === part.hand ? 0.8 : 1);
    if (part.hand && Math.abs(r.hand - aim) > tol) {
      lab.toast("Didn't count", "warn");
      lab.status("That was " + handInp.show(r.hand) + ", but this trial needs about " + handInp.show(aim) + " (" +
        (desc.change.key === part.hand ? "that's what you're changing" : "kept the same, so it's a fair test") + "). Try again.", "err");
      return false;
    }
    var measured = r.outputs[desc.measure];
    if (!isFinite(measured)) {
      lab.toast("Didn't count", "warn");
      lab.status("There was nothing to measure that time (" + out.label + "). Try again.", "err");
      return false;
    }
    var trial = { tid: ClassLink.device() + "-" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36),
      device: ClassLink.device(), group: S.group, value: desc.change.values[S.i], measured: measured, at: Date.now() };
    if (judgeTrial(desc, trial).odd) trial.odd = true;
    S.mine[S.i] = trial;
    saveTrial(desc.id, trial);
    if (ClassLink.inClass(desc)) ClassLink.send(desc.id, trial).then(function() { if (S.phase === "done") render(); });
    S.i++;
    if (S.i >= desc.change.values.length) {
      S.phase = "done";
      lab.toast("All trials done!");
      lab.status("Done! Read the answer on the card.", "ok");
    } else {
      lab.applyTrial(values(S.i));
      lab.toast("Trial " + S.i + " done");
      lab.status("That counted: " + measured.toFixed(out.law ? 3 : 0) + " " + out.unit + ". Now " + trialText(S.i).replace(/^T/, "t") + ".", "ok");
    }
    render();
    return true;
  }

  // A class's experiment: pull in the other tablets' runs while the card is open.
  var timer = null;
  function pull() {
    ClassLink.pull(desc.id).then(function(added) { if (added && S.phase === "done" && !box.hidden) render(); });
  }
  if (ClassLink.inClass(desc)) { pull(); timer = setInterval(pull, PULL_MS); }

  function close() { testing(false); box.hidden = true; body.textContent = ""; if (timer) clearInterval(timer); timer = null; }

  render();
  /* What the lab should show now: this trial's values (to draw a target), or null. */
  function target() { return S.phase === "trials" ? { values: values(S.i), hand: part.hand, tol: part.handTol } : null; }

  // A lab whose world can't be changed mid-way (the planet's gravity) is set up
  // for trial 1 straight away, so a swing tried before starting is on the right
  // planet, not the last one used.
  if (lab.setUpNow) lab.applyTrial(values(0));
  return { run: run, close: close, state: S, target: target, expected: function(i) { return expected(desc, values(i)); } };
}
