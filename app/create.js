/* Make an experiment (#/create): teachers create, students remix.
 *
 * A teacher types what the class should find out. It becomes an experiment
 * description (core/experiment.js): through Claude, when the school's server
 * is set up (the chat's Set up address), or on this device (core/prompt.js).
 * Either way the description is checked HERE, on the device, before it can
 * run: what comes back from a server is never trusted as checked. The card
 * shows every check: the physics against its law, the fair test, real-world
 * safety, the age. Only an experiment that passes can be run or saved.
 *
 * Students remix by changing values (the planet, what changes, which values),
 * never words, and the remix is checked again. #/create/remix/<id> opens one.
 *
 * Teachers publish checked experiments to the teachers' library and find
 * other teachers' there (app/librarylink.js): the most used rise to the top. */
import { PARTS, WORLDS, checkExperiment, remix, defaultValues, badValue } from "../core/experiment.js";
import { fromPrompt } from "../core/prompt.js";
import { ChatConfig } from "./chat.js";
import { Swing } from "./swing.js";
import { Catch } from "./catch.js";
import { Throw } from "./throw.js";
import { Ramp } from "./ramp.js";
import { Light } from "./light.js";
import { Orbit } from "./orbit.js";
import { Induction } from "./induction.js";
import { Lenses } from "./lens.js";
import { Wave } from "./sound.js";
import { Hue } from "./colour.js";
import { Reflex } from "./react.js";
import { Pulse } from "./pulse.js";
import { Arch } from "./archimedes.js";
import { Mol } from "./molecule.js";
import { classTrials, pooledTrials } from "./investigate.js";
import { ClassLink } from "./classlink.js";
import { LibraryLink } from "./librarylink.js";
import { standardsLine } from "../core/curriculum.js";
import { lessonPlan, worksheet, classReport, trialsCsv, printSheets, download, fileName } from "./sheets.js";
import { store, $ } from "./util.js";

/* Values a student can tap to try in a remix, for parts without their own choices. */
var REMIX_VALUES = {
  "pendulum.length": [0.2, 0.3, 0.4, 0.6, 0.8, 0.9, 1.0, 1.2, 1.5],
  "pendulum.pull": [5, 10, 15, 20, 30, 45, 60],
  "drop.height": [0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.8],
  "projectile.angle": [10, 15, 20, 30, 40, 45, 50, 60, 70, 75, 80],
  "projectile.speed": [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6],
  "ramp.angle": [5, 10, 15, 20, 25, 30, 40, 50, 60],
  "ramp.distance": [0.4, 0.6, 0.8, 1.0, 1.2, 1.5]
};

var MAX_SAVED = 40;
var SHELF_FEW = 3;   // library entries shown before "Show all"
var AREAS = [
  { id: "physics", name: "The physics is right", icon: "⚛️" },
  { id: "fair", name: "It's a fair test", icon: "⚖️" },
  { id: "safety", name: "It's safe", icon: "🛡️" },
  { id: "age", name: "It's right for the age", icon: "🎒" },
  { id: "shape", name: "It's complete", icon: "🧩" }
];
var MARK = { pass: "✓", warn: "!", fail: "✗" };
var TRIES = ["Does a longer string swing slower?", "A pendulum on Mars with a heavier bob", "Does a heavier ball fall faster?", "Swing a rock from the ceiling fan"];
/* Where each part runs: its lab screen and that lab's module. */
var LABS = { swing: Swing, catch: Catch, throw: Throw, ramp: Ramp, light: Light, orbit: Orbit, induct: Induction, lens: Lenses, sound: Wave, colour: Hue, react: Reflex, pulse: Pulse, archimedes: Arch, molecule: Mol };

function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function button(text, cls, onClick) {
  var b = el("button", cls, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

export var Create = {
  current: null,      // {desc, result, base}: base is the original when this is a remix
  busy: false,

  saved: function() { return store.get("experiments", []); },
  save: function(desc) {
    var list = this.saved().filter(function(d) { return d.id !== desc.id; });
    list.unshift(desc);
    store.set("experiments", list.slice(0, MAX_SAVED));
    this.renderLibrary();
  },
  find: function(id) { return this.saved().filter(function(d) { return d.id === id; })[0] || null; },

  msg: function(text, kind) {
    var m = $("mk-msg");
    m.hidden = !text;
    m.textContent = text || "";
    m.className = "make-msg" + (kind ? " " + kind : "");
  },

  /* The teacher's words → a description, through Claude or on this device. */
  make: function() {
    var self = this, text = $("mk-prompt").value.trim();
    var grade = [+$("mk-lo").value, +$("mk-hi").value];
    if (grade[1] < grade[0]) grade = [grade[1], grade[0]];
    if (!text) { self.msg("Type what the class should find out.", "err"); return; }
    var endpoint = (ChatConfig.get().endpoint || "").trim();
    self.msg(endpoint ? "Asking Claude to make it, then checking it…" : "Making it…", "");
    $("mk-card").hidden = true;
    var sorry = "Something went wrong making that one. Try saying it another way, like “does a longer string swing slower?”";
    // Reading the words or checking the result must never leave the teacher with nothing.
    var readHere = function() {
      try { return fromPrompt(text, { grade: grade }); } catch (e) { return { notYet: sorry }; }
    };
    var done = function(r, how) {
      self.busy = false; $("mk-go").disabled = false;
      if (r.notYet) { self.msg(r.notYet, "err"); return; }
      r.desc.grade = grade;
      self.msg("", "");
      try { self.show(r.desc, null, how); self.reveal(); } catch (e) { $("mk-card").hidden = true; self.msg(sorry, "err"); }
    };
    if (!endpoint) { done(readHere(), "on this device"); return; }
    self.busy = true; $("mk-go").disabled = true;
    fetch(new URL("experiment", endpoint.replace(/\/?$/, "/")).href, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: text, grade: grade })
    }).then(function(r) {
      return r.json().then(function(j) { if (!r.ok) throw new Error(j.error || ("HTTP " + r.status)); return j; });
    }).then(function(j) { done(j.desc ? { desc: j.desc } : { notYet: j.notYet || "Claude couldn't make that one." }, "with Claude"); },
      function(err) {
        // No server? The device can still make the common ones.
        var local = readHere();
        done(local, "on this device (the server didn't answer: " + err.message + ")");
      });
  },

  /* Show a description with all its checks, run here. */
  show: function(desc, base, how) {
    var result = checkExperiment(desc);
    this.current = { desc: desc, result: result, base: base || null, how: how || "" };
    this.renderCard();
  },

  /* Bring the card into view (it's below the library). Not on a remix tap: that's inside the card. */
  reveal: function() {
    var card = $("mk-card");
    if (card.hidden || !card.scrollIntoView) return;
    var top = card.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.6) card.scrollIntoView({ block: "start", behavior: "smooth" });
  },

  renderCard: function() {
    var self = this, c = self.current, desc = c.desc, result = c.result, card = $("mk-card");
    var part = PARTS[desc.part];
    card.textContent = "";
    card.hidden = false;
    card.className = "make-card " + (result.ok ? "ok" : "bad");

    var verdict = el("div", "make-verdict");
    var fails = result.checks.filter(function(x) { return x.level === "fail"; });
    var warns = result.checks.filter(function(x) { return x.level === "warn"; });
    var refusedNow = fails.some(function(x) { return x.area === "safety" || x.area === "age" || x.area === "shape"; });
    verdict.appendChild(el("b", null, result.ok ? "✓ Passed every check" + (warns.length ? " (" + warns.length + " to note)" : "") : refusedNow ? "✗ Turned down" : "✗ Not ready yet"));
    verdict.appendChild(el("span", null, result.ok
      ? "Ready for the class to run."
      : fails.map(function(f) { return f.say; })[0]));
    card.appendChild(verdict);

    // Refused for safety or age: show why, and the same physics done safely, not the refused experiment.
    var refused = fails.some(function(x) { return x.area === "safety" || x.area === "age" || x.area === "shape"; });
    if (refused) {
      if (desc.prompt) card.appendChild(el("p", "make-prompt", "You asked: “" + desc.prompt + "”"));
      var why = el("div", "make-checks");
      AREAS.forEach(function(a) {
        var bad = result.checks.filter(function(x) { return x.area === a.id && x.level === "fail"; });
        if (!bad.length) return;
        var box = el("section", "make-area fail");
        box.appendChild(el("h3", null, a.icon + " " + a.name + " ✗"));
        var ul = el("ul");
        bad.forEach(function(x) { var li = el("li", "fail"); li.appendChild(el("span", "mark", "✗")); li.appendChild(document.createTextNode(x.say)); ul.appendChild(li); });
        box.appendChild(ul);
        why.appendChild(box);
      });
      card.appendChild(why);
      if (part && desc.question && desc.prompt !== desc.question) {
        var safe = el("div", "make-actions");
        safe.appendChild(button("Same physics, safely: “" + desc.question + "”", "pill-btn accent", function() { $("mk-prompt").value = desc.question; self.make(); }));
        card.appendChild(safe);
      }
      return;
    }

    if (part) {
      var tag = [part.name, "grades " + desc.grade[0] + "–" + desc.grade[1], desc.made && desc.made.by === "student" ? "remixed by a student" : desc.remixOf ? "remixed by a teacher" : "made by a teacher"];
      if (LibraryLink.isLibraryId(desc.id)) tag.push("from the teachers' library");
      if (c.how) tag.push("made " + c.how);
      var std = standardsLine(desc);
      if (std) tag.push(std);
      card.appendChild(el("small", "make-tag", tag.join(" · ")));
    }
    card.appendChild(el("h2", null, desc.title));
    if (desc.remixOf) card.appendChild(el("p", "make-from", "Remix of “" + desc.remixOf.title + "”"));
    card.appendChild(el("p", "make-q", desc.question));
    if (desc.prompt) card.appendChild(el("p", "make-prompt", "From: “" + desc.prompt + "”"));

    if (part && part.inputs[desc.change.key]) {
      var dl = el("dl", "make-facts");
      var inp = part.inputs[desc.change.key];
      var fact = function(k, v) { dl.appendChild(el("dt", null, k)); dl.appendChild(el("dd", null, v)); };
      fact("Changes", inp.label + ": " + desc.change.values.map(function(v) { try { return inp.show(v); } catch (e) { return String(v); } }).join(", "));
      fact("Kept the same", Object.keys(part.inputs).filter(function(k) { return k !== desc.change.key; }).map(function(k) {
        var v = desc.keep[k] !== undefined ? desc.keep[k] : part.inputs[k].def;
        try { return part.inputs[k].show(v); } catch (e) { return k + " " + v; }
      }).join(", "));
      if (part.outputs[desc.measure]) fact("Measured", part.outputs[desc.measure].label + " (" + part.outputs[desc.measure].unit + ")");
      if (desc.predict) fact("Predict first", desc.predict.ask + " " + (desc.predict.choices || []).join(" / "));
      card.appendChild(dl);
    }
    if (Array.isArray(desc.steps) && desc.steps.length) {
      var ol = el("ol", "make-steps");
      desc.steps.forEach(function(s) { ol.appendChild(el("li", null, s)); });
      card.appendChild(ol);
    }

    var checks = el("div", "make-checks");
    AREAS.forEach(function(a) {
      var mine = result.checks.filter(function(x) { return x.area === a.id; });
      if (!mine.length) return;
      var worst = mine.some(function(x) { return x.level === "fail"; }) ? "fail" : mine.some(function(x) { return x.level === "warn"; }) ? "warn" : "pass";
      var box = el("section", "make-area " + worst);
      box.appendChild(el("h3", null, a.icon + " " + a.name + " " + MARK[worst]));
      var ul = el("ul");
      mine.forEach(function(x) {
        var li = el("li", x.level);
        li.appendChild(el("span", "mark", MARK[x.level]));
        li.appendChild(document.createTextNode(x.say));
        ul.appendChild(li);
      });
      box.appendChild(ul);
      checks.appendChild(box);
    });
    card.appendChild(checks);

    if (result.ok) {
      var row = el("div", "make-actions");
      row.appendChild(button("▶ Run it in the lab", "pill-btn accent", function() { self.run(desc); }));
      row.appendChild(button("🖨 Lesson plan & worksheet", "pill-btn", function() { printSheets([lessonPlan(desc), worksheet(desc)]); }));
      row.appendChild(button(self.find(desc.id) ? "Saved on this device ✓" : "Save on this device", "pill-btn", function(e) { self.save(desc); e.target.textContent = "Saved on this device ✓"; }));
      var cls = ClassLink.mine();
      if (cls && cls.key) {
        var info = ClassLink.cachedInfo(), already = info && (info.experiments || []).some(function(d) { return d.id === desc.id; });
        if (already) row.appendChild(el("span", "make-shared", "Shared with class " + ClassLink.showCode(cls.code) + " ✓"));
        else row.appendChild(button("📤 Share with class " + ClassLink.showCode(cls.code), "pill-btn", function(e) {
          var b = e.target; b.disabled = true; b.textContent = "Sharing…";
          ClassLink.share(desc).then(function(r) {
            if (r.error) { b.disabled = false; b.textContent = "📤 Share with class " + ClassLink.showCode(cls.code); self.msg(r.error, "err"); return; }
            // The class's copy carries its code: running it from here pools with the class.
            self.save(r.desc);
            // Taken from the library into a class: it counts toward the library's best.
            if (LibraryLink.isLibraryId(desc.id)) LibraryLink.use(desc.id).then(function() { self.renderShelf(); });
            b.replaceWith(el("span", "make-shared", "Shared with class " + ClassLink.showCode(cls.code) + " ✓"));
            self.renderClass();
          });
        }));
      }
      if (LibraryLink.canPublish() && !LibraryLink.isLibraryId(desc.id)) row.appendChild(self.publishButton(desc));
      card.appendChild(row);
      if (LibraryLink.canPublish() && !LibraryLink.isLibraryId(desc.id) && !self.published(desc))
        card.appendChild(el("p", "make-fine", "Publishing puts it in the teachers' library for other teachers to use: the experiment only, not your prompt or your class. Please keep names out of it."));
    }
    if (part && (result.ok || c.base)) card.appendChild(self.remixBox(c.base || desc, desc));
  },

  /* Students remix values: the planet, what changes, which values. Each change is checked at once. */
  remixBox: function(base, now) {
    var self = this, part = PARTS[base.part];
    var box = el("section", "make-remix");
    box.appendChild(el("h3", null, "🔁 Remix it"));
    box.appendChild(el("p", "make-fine", ClassLink.isTeacher()
      ? "Change the numbers, and the lab checks the new version again. (Students can do this too; the words stay yours.)"
      : "Students: change the numbers, and the lab checks your version again. (Words stay the teacher's.)"));
    var redo = function(changes) {
      try {
        var r = remix(base, changes, ClassLink.isTeacher() ? { by: "teacher" } : { by: "student" });
        self.show(r, base, "");
      } catch (e) { self.msg(e.message, "err"); }
    };
    var cur = now;
    // The choices kept the same (the planet, the surface, the material…): one row each.
    // (A human part keeps the rest as usual, so it has no rows: only which thing is compared.)
    var choiceKeys = part.human ? [] : Object.keys(part.inputs).filter(function(k) { var kd = part.inputs[k].kind; return kd === "world" || kd === "pick"; });
    var keptChoices = function(except) {
      var o = {};
      choiceKeys.forEach(function(k) { if (k !== except && k !== cur.change.key) o[k] = cur.keep[k] !== undefined ? cur.keep[k] : part.inputs[k].def; });
      return o;
    };
    choiceKeys.forEach(function(k) {
      if (k === cur.change.key) return;
      var inp = part.inputs[k], row = el("div", "seg");
      var opts = inp.kind === "world" ? Object.keys(WORLDS) : inp.options;
      opts.forEach(function(v) {
        var name = inp.kind === "world" ? WORLDS[v].name.replace(/^the /, "").replace(/^\w/, function(c) { return c.toUpperCase(); }) : inp.show(v);
        var b = button(name, "", function() {
          var keep = keptChoices(); keep[k] = v;
          redo({ keep: keep, change: { key: cur.change.key, values: cur.change.values } });
        });
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", (cur.keep[k] !== undefined ? cur.keep[k] : inp.def) === v ? "true" : "false");
        row.appendChild(b);
      });
      box.appendChild(el("b", "make-sub", inp.kind === "world" ? "Planet" : inp.label.replace(/^\w/, function(c) { return c.toUpperCase(); })));
      box.appendChild(row);
    });
    var what = el("div", "seg");
    Object.keys(part.inputs).filter(function(k) { return part.inputs[k].kind !== "toggle"; }).forEach(function(k) {
      var b = button(part.inputs[k].label.replace(/^\w/, function(c) { return c.toUpperCase(); }), "", function() {
        if (k === cur.change.key) return;
        redo({ change: { key: k, values: defaultValues(part, k) }, keep: keptChoices(k) });
      });
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", cur.change.key === k ? "true" : "false");
      what.appendChild(b);
    });
    box.appendChild(el("b", "make-sub", "What changes"));
    box.appendChild(what);
    // Which values: tap to add or take away.
    var key = cur.change.key, inp = part.inputs[key];
    // The part's own choices, else a spread written for the mechanics parts, else its usual
    // values; only ever ones this part can run (a shared key like "angle" means different things).
    var spread = REMIX_VALUES[cur.part + "." + key];
    var options = inp.kind === "pick" ? inp.options.slice() : inp.choices ? inp.choices.slice() : spread ? spread.slice() : defaultValues(part, key);
    options = options.filter(function(v) { return !badValue(part, key, v); });
    cur.change.values.forEach(function(v) { if (options.indexOf(v) < 0) options.push(v); });
    options.sort(function(a, b) { return typeof a === "number" ? a - b : 0; });
    var vals = el("div", "seg make-vals");
    options.forEach(function(v) {
      var on = cur.change.values.indexOf(v) >= 0;
      var b = button(inp.show(v), "", function() {
        var next = on ? cur.change.values.filter(function(x) { return x !== v; }) : cur.change.values.concat([v]);
        next.sort(function(a, b2) { return options.indexOf(a) - options.indexOf(b2); });
        redo({ change: { key: key, values: next }, keep: keptChoices() });
      });
      b.setAttribute("role", "checkbox");
      b.setAttribute("aria-checked", on ? "true" : "false");
      vals.appendChild(b);
    });
    if (part.human) return box;   // both ways are always compared
    box.appendChild(el("b", "make-sub", "Values to try"));
    box.appendChild(vals);
    return box;
  },

  /* The teachers' library: what this device published (by library id: made again, it's the same one). */
  published: function(desc) { return !!store.get("published", {})[LibraryLink.idFor(desc)]; },
  publishButton: function(desc) {
    var self = this;
    if (self.published(desc)) return el("span", "make-shared", "In the teachers' library ✓");
    return button("📚 Publish to the teachers' library", "pill-btn", function(e) {
      var b = e.target; b.disabled = true; b.textContent = "Publishing…";
      LibraryLink.publish(desc).then(function(r) {
        if (!r || r.error) { b.disabled = false; b.textContent = "📚 Publish to the teachers' library"; self.msg(r ? r.error : "Couldn't publish it.", "err"); return; }
        var p = store.get("published", {}); p[r.entry.id] = 1; store.set("published", p);
        b.replaceWith(el("span", "make-shared", r.again ? "Already in the teachers' library ✓" : "In the teachers' library ✓"));
        self.renderShelf();
      });
    });
  },

  /* Every teacher's checked experiments, the most used first. Teachers (and anyone not in a
   * class) see it; a student in a class sees only what their teacher shares. */
  renderShelf: function() {
    var self = this, box = $("mk-shelf"), c = ClassLink.mine();
    if (!box) return;
    box.hidden = !!(c && !c.key);
    if (box.hidden) return;
    if (!box.firstChild) {
      box.appendChild(el("h2", null, "📚 Or start from one teachers made"));
      box.appendChild(el("p", "make-fine", "The teachers' library: every one checked again when it went in, the ones the most classes have used first."));
      var q = el("input");
      q.id = "mk-shelf-q"; q.type = "search"; q.placeholder = "Search: pendulum, Mars, light…"; q.autocomplete = "off";
      q.setAttribute("aria-label", "Search the teachers' library");
      var t = 0;
      q.addEventListener("input", function() { clearTimeout(t); t = setTimeout(function() { self.renderShelf(); }, 250); });
      box.appendChild(q);
      box.appendChild(el("p", "make-fine shelf-where"));
      box.appendChild(el("ul", "shelf-list"));
    }
    var list = box.querySelector(".shelf-list"), where = box.querySelector(".shelf-where");
    where.textContent = LibraryLink.useLocal() ? "No school server is set, so this is a test library in this browser." : "";
    where.hidden = !where.textContent;
    self._shelfAsk = (self._shelfAsk || 0) + 1;
    var ask = self._shelfAsk;
    LibraryLink.list($("mk-shelf-q").value.trim(), "").then(function(r) {
      if (ask !== self._shelfAsk) return;   // a newer search is on its way
      list.textContent = "";
      if (!r || r.error) { list.appendChild(el("li", "make-fine", r ? r.error : "")); return; }
      if (!r.entries.length) {
        list.appendChild(el("li", "make-fine", $("mk-shelf-q").value.trim() ? "Nothing matches that yet." :
          "Nothing here yet. " + (LibraryLink.canPublish() ? "Make one above and publish it: you'll be the first." : "Start a class to publish the first one.")));
        return;
      }
      // The top few, so the page stays short; all of them on a tap, or when searching.
      var searching = !!$("mk-shelf-q").value.trim(), few = searching || self._shelfAll ? r.entries : r.entries.slice(0, SHELF_FEW);
      few.forEach(function(s) { list.appendChild(self.shelfItem(s)); });
      if (few.length < r.entries.length) {
        var more = el("li", "shelf-more");
        more.appendChild(button("Show all " + r.total, "pill-btn", function() { self._shelfAll = true; self.renderShelf(); }));
        list.appendChild(more);
      } else if (r.total > r.entries.length) list.appendChild(el("li", "make-fine", r.total - r.entries.length + " more: search to find them."));
    });
  },
  shelfItem: function(s) {
    var self = this, li = el("li", "make-item"), about = el("div"), part = PARTS[s.part];
    about.appendChild(el("b", null, s.title));
    var bits = [part ? part.name : s.part, "grades " + s.grade[0] + "–" + s.grade[1],
      s.uses ? "used by " + s.uses + " class" + (s.uses > 1 ? "es" : "") : "new"];
    if (s.remixes) bits.push(s.remixes + " remix" + (s.remixes > 1 ? "es" : ""));
    if (s.parent) bits.push("a remix");
    about.appendChild(el("small", null, s.question + " · " + bits.join(" · ")));
    li.appendChild(about);
    var take = function(then) {
      return function() {
        LibraryLink.get(s.id).then(function(r) { if (!r || r.error) { self.msg(r ? r.error : "Couldn't open it.", "err"); return; } then(r.desc); });
      };
    };
    li.appendChild(button("Open", "pill-btn", take(function(d) { self.show(d, null, ""); self.reveal(); })));
    li.appendChild(button("▶ Run", "pill-btn accent", take(function(d) { self.run(d); })));
    if (LibraryLink.canPublish()) li.appendChild(button("Report", "pill-btn", function(e) {
      var why = window.prompt("What's wrong with “" + s.title + "”? (Unkind words, a name, something wrong.) A moderator looks once three classes report it.", "");
      if (why === null) return;
      e.target.disabled = true;
      LibraryLink.report(s.id, why).then(function(r) {
        if (!r || r.error) { e.target.disabled = false; self.msg(r ? r.error : "Couldn't report it.", "err"); return; }
        e.target.textContent = "Reported ✓";
        if (r.hidden) self.renderShelf();
      });
    }));
    return li;
  },

  run: function(desc) {
    var lab = PARTS[desc.part].lab;
    this.save(desc);
    location.hash = "#/" + lab;
    setTimeout(function() { LABS[lab].investigate(desc); }, 0);
  },

  /* The class: start or join one; then its code and the experiments shared with it. */
  renderClass: function() {
    var self = this, box = $("mk-class"), c = ClassLink.mine();
    box.textContent = "";
    self.renderShelf();
    if (!c) {
      box.appendChild(el("h2", null, "🏫 Your class"));
      box.appendChild(el("p", "make-fine", "Teachers: start a class and share checked experiments with it. Students: join with your teacher's code. " +
        "Every group's runs pool into one table, on every tablet. No names, just group letters."));
      var row = el("div", "make-row");
      row.appendChild(button("Start a class", "pill-btn accent", function(e) {
        e.target.disabled = true;
        ClassLink.create("").then(function(r) { if (r && r.error) self.msg(r.error, "err"); self.renderClass(); },
          function() { self.msg("Couldn't reach the school's server to start a class.", "err"); self.renderClass(); });
      }));
      var code = el("input");
      code.id = "mk-code"; code.placeholder = "K7Q-2MX"; code.maxLength = 7; code.autocomplete = "off";
      code.setAttribute("aria-label", "Your teacher's class code"); code.setAttribute("autocapitalize", "characters");
      var join = function() {
        ClassLink.join(code.value).then(function(r) { if (r && r.error) { self.msg(r.error, "err"); return; } self.msg("", ""); self.renderClass(); },
          function() { self.msg("Couldn't reach the school's server to join.", "err"); });
      };
      code.addEventListener("keydown", function(e) { if (e.key === "Enter") join(); });
      row.appendChild(code);
      row.appendChild(button("Join", "pill-btn", join));
      box.appendChild(row);
      if (!ClassLink.hasServer()) box.appendChild(el("p", "make-fine", "No school server is set, so a class here is a test class in this browser: other tabs can join it, other tablets can't."));
      return;
    }
    var head = el("div", "make-row");
    head.appendChild(el("h2", null, "🏫 Class"));
    head.appendChild(el("span", "class-code", ClassLink.showCode(c.code)));
    head.appendChild(button("Leave", "pill-btn", function() {
      if (c.key && !window.confirm("You're this class's teacher. If you leave, this device can't share with it again. Leave?")) return;
      ClassLink.leave(); self.renderClass(); if (self.current) self.renderCard();
    }));
    box.appendChild(head);
    box.appendChild(el("p", "make-fine", (c.key ? "You're the teacher: show the class this code. Make an experiment below, then share it." : "You've joined. Your teacher's experiments are here.") +
      (c.local ? " (A test class in this browser: other tabs can join it, other tablets can't.)" : "")));
    var list = el("ul", "class-list");
    box.appendChild(list);
    var fill = function(info) {
      list.textContent = "";
      if (!info || info.error) { list.appendChild(el("li", "make-fine", info && info.error ? info.error : "")); return; }
      if (!info.experiments.length) list.appendChild(el("li", "make-fine", c.key ? "Nothing shared yet." : "Your teacher hasn't shared any yet."));
      info.experiments.forEach(function(d) {
        var li = el("li", "make-item"), about = el("div"), n = info.runs && info.runs[d.id];
        about.appendChild(el("b", null, d.title));
        about.appendChild(el("small", null, d.question + (n && n.runs ? " · " + n.groups + " group" + (n.groups > 1 ? "s" : "") + ", " + n.runs + " runs" : " · nobody's run it yet")));
        li.appendChild(about);
        li.appendChild(button("▶ Run", "pill-btn accent", function() { self.run(d); }));
        if (c.key) li.appendChild(button("📊 Results", "pill-btn", function(e) {
          var open = li.nextSibling && li.nextSibling.classList && li.nextSibling.classList.contains("class-report");
          if (open) { li.nextSibling.remove(); return; }
          e.target.disabled = true;
          ClassLink.pull(d.id).then(function() {
            e.target.disabled = false;
            li.after(self.resultsBox(d, c));
          });
        }));
        if (c.key) li.appendChild(button("Remove", "pill-btn", function() {
          ClassLink.unshare(d.id).then(function(r) { if (r.error) self.msg(r.error, "err"); else ClassLink.info().then(fill); });
        }));
        list.appendChild(li);
      });
      if (info.offline) list.appendChild(el("li", "make-fine", "Offline: this is the list as it was last."));
    };
    fill(ClassLink.cachedInfo());
    ClassLink.info().then(function(info) { if (ClassLink.mine() && ClassLink.mine().code === c.code) fill(info); });
  },

  /* A class experiment's results, for the teacher: on screen, to print, or as a spreadsheet. */
  resultsBox: function(d, c) {
    var trials = pooledTrials(d), box = el("li", "class-report");
    var report = classReport(d, trials, { code: ClassLink.showCode(c.code) });
    box.appendChild(report);
    var row = el("div", "make-actions");
    row.appendChild(button("🖨 Print", "pill-btn", function() { printSheets([classReport(d, trials, { code: ClassLink.showCode(c.code) })]); }));
    row.appendChild(button("⬇ Spreadsheet (CSV)", "pill-btn", function() { download(fileName(d, "results", "csv"), trialsCsv(d, trials)); }));
    box.appendChild(row);
    return box;
  },

  renderLibrary: function() {
    var self = this, list = $("mk-list"), saved = self.saved();
    list.textContent = "";
    $("mk-lib").hidden = !saved.length;
    saved.forEach(function(d) {
      var li = el("li", "make-item");
      var info = el("div");
      info.appendChild(el("b", null, d.title));
      var groups = {};
      classTrials(d.id).forEach(function(t) { groups[t.group] = 1; });
      var n = Object.keys(groups).length;
      info.appendChild(el("small", null, (d.remixOf ? "Remix of “" + d.remixOf.title + "” · " : "") + d.question +
        (n ? " · " + n + " group" + (n > 1 ? "s" : "") + " ran it" : "")));
      li.appendChild(info);
      li.appendChild(button("Open", "pill-btn", function() { self.show(d, null, ""); self.reveal(); }));
      li.appendChild(button("▶ Run", "pill-btn accent", function() { self.run(d); }));
      list.appendChild(li);
    });
  },

  init: function() {
    var self = this;
    ["mk-lo", "mk-hi"].forEach(function(id, i) {
      var s = $(id);
      for (var g = 3; g <= 12; g++) { var o = el("option", null, String(g)); o.value = String(g); s.appendChild(o); }
      s.value = String(i ? 9 : 6);
    });
    $("mk-form").addEventListener("submit", function(e) { e.preventDefault(); if (!self.busy) self.make(); });
    var tries = $("mk-try");
    TRIES.forEach(function(t) {
      tries.appendChild(button(t, "make-try-btn", function() { $("mk-prompt").value = t; self.make(); }));
    });
    self.renderLibrary();
  },
  enter: function() {
    var endpoint = (ChatConfig.get().endpoint || "").trim();
    $("mk-source").textContent = endpoint
      ? "Claude makes it through your school's server; this device then checks it."
      : "Made and checked on this device. (Set up the school's server in any experiment's 💬 chat to let Claude read anything you write.)";
    this.renderLibrary();
    this.renderClass();
    var self = this, j = location.hash.match(/^#\/create\/join\/([\w-]+)$/);
    if (j && !(ClassLink.mine() && ClassLink.mine().code === j[1].toUpperCase().replace(/-/g, ""))) {
      ClassLink.join(j[1]).then(function(r) { if (r && r.error) self.msg(r.error, "err"); self.renderClass(); },
        function() { self.msg("Couldn't reach the school's server to join.", "err"); });
    }
    var m = location.hash.match(/^#\/create\/remix\/(.+)$/);
    var d = m && this.find(decodeURIComponent(m[1]));
    if (d) this.show(d, null, "");
  },
  leave: function() {}
};
