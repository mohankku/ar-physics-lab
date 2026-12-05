/* The home screen's experiment cards, grouped by subject.
 * Views, picked from the bar above the cards and remembered on this device:
 * - "By subject": one row per subject, each swiped (or arrowed) sideways.
 * - "All": every experiment in one list, no subjects.
 * - one subject: just that subject's experiments.
 * The cards stay in index.html; this only moves them between containers.
 * A card left out of SUBJECTS goes under "More", so it can't go missing. */
import { store } from "./util.js";

export var SUBJECTS = [
  { id: "physics", name: "Physics", exps: ["catch", "throw", "swing", "ramp", "light", "induct", "maze", "lens", "air", "sound", "colour"] },
  { id: "space", name: "Space", exps: ["orbit", "planets"] },
  { id: "maths", name: "Maths", exps: ["zeta", "tesseract", "archimedes"] },
  { id: "biology", name: "Biology", exps: ["body", "pulse", "react"] },
  { id: "chemistry", name: "Chemistry", exps: ["molecule"] },
  { id: "computers", name: "Computers", exps: ["logic"] },
  { id: "history", name: "History and geography", exps: ["history"] }
];

function calm() { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; }

/* A mouse can't swipe, and its wheel scrolls the page, so a mouse drags a row
 * sideways instead (touch and trackpads scroll it natively). A drag that moved
 * doesn't also open the card it started on. On letting go, the row settles on
 * the next card in the direction of the drag. */
function dragToScroll(track) {
  var drag = null, moved = false;
  track.addEventListener("pointerdown", function(e) {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag = { x: e.clientX, left: track.scrollLeft, id: e.pointerId }; moved = false;
  });
  track.addEventListener("pointermove", function(e) {
    if (!drag) return;
    var dx = e.clientX - drag.x;
    if (!moved && Math.abs(dx) > 6) {
      moved = true; track.classList.add("cat-dragging");
      try { track.setPointerCapture(drag.id); } catch (err) {}
    }
    if (moved) track.scrollLeft = drag.left - dx;
  });
  function end(e) {
    if (!drag) return;
    var was = drag; drag = null;
    if (!moved) return;
    track.classList.remove("cat-dragging");
    setTimeout(function() { moved = false; }, 0);   // after the click this drag may cause
    var dir = Math.sign(track.scrollLeft - was.left);
    var starts = Array.prototype.map.call(track.children, function(c) { return c.offsetLeft - track.firstElementChild.offsetLeft; });
    var at = track.scrollLeft, best = starts.reduce(function(b, s) {
      if (dir > 0 ? s < at : dir < 0 ? s > at : false) return b;
      return Math.abs(s - at) < Math.abs(b - at) ? s : b;
    }, dir > 0 ? starts[starts.length - 1] : 0);
    track.scrollTo({ left: best, behavior: calm() ? "auto" : "smooth" });
  }
  track.addEventListener("pointerup", end);
  track.addEventListener("pointercancel", end);
  track.addEventListener("lostpointercapture", end);
  track.addEventListener("click", function(e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  track.addEventListener("dragstart", function(e) { e.preventDefault(); });   // links would start a browser drag instead
}

export function initHome(main) {
  var cards = Array.prototype.slice.call(main.querySelectorAll("a.card"));
  var subjects = SUBJECTS.map(function(s) { return { id: s.id, name: s.name, cards: [] }; });
  var more = { id: "more", name: "More", cards: [] };
  cards.forEach(function(c) {
    var id = (c.getAttribute("href") || "").replace(/^#\//, "");
    var s = subjects.find(function(s) { return SUBJECTS.find(function(S) { return S.id === s.id; }).exps.indexOf(id) >= 0; });
    (s || more).cards.push(c);
  });
  if (more.cards.length) subjects.push(more);
  subjects = subjects.filter(function(s) { return s.cards.length; });

  var bar = document.createElement("nav");
  bar.className = "cat-bar"; bar.setAttribute("aria-label", "Show experiments");
  var views = [{ id: "subjects", name: "By subject" }, { id: "all", name: "All", n: cards.length }]
    .concat(subjects.map(function(s) { return { id: s.id, name: s.name, n: s.cards.length }; }));
  views.forEach(function(v) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "cat-chip"; b.dataset.view = v.id;
    b.textContent = v.name;
    if (v.n) { var n = document.createElement("span"); n.className = "cat-n"; n.textContent = v.n; b.appendChild(n); }
    b.addEventListener("click", function() { show(v.id, true); });
    bar.appendChild(b);
  });
  var view = document.createElement("div");
  view.className = "cat-view";
  main.className = "cat-main";
  main.textContent = "";
  main.append(bar, view);

  function grid(list) {
    var g = document.createElement("div");
    g.className = "cards";
    list.forEach(function(c) { g.appendChild(c); });
    return g;
  }
  function row(s) {
    var sec = document.createElement("section");
    sec.className = "cat-group"; sec.setAttribute("aria-label", s.name);
    var head = document.createElement("div");
    head.className = "cat-head";
    var h = document.createElement("h2");
    h.textContent = s.name + " ";
    var n = document.createElement("span"); n.className = "cat-n"; n.textContent = s.cards.length; h.appendChild(n);
    var track = document.createElement("div");
    track.className = "cat-row";
    s.cards.forEach(function(c) { track.appendChild(c); });
    var tools = document.createElement("div");
    tools.className = "cat-tools";
    var prev = arrow("‹", "Scroll " + s.name + " back", -1), next = arrow("›", "Scroll " + s.name + " on", 1);
    var all = document.createElement("button");
    all.type = "button"; all.className = "cat-all"; all.textContent = "See all";
    all.addEventListener("click", function() { show(s.id, true); });
    tools.append(prev, next, all);
    head.append(h, tools);
    sec.append(head, track);
    function arrow(t, label, dir) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "cat-arrow"; b.textContent = t; b.setAttribute("aria-label", label);
      b.addEventListener("click", function() { track.scrollBy({ left: dir * track.clientWidth * 0.9, behavior: calm() ? "auto" : "smooth" }); });
      return b;
    }
    function ends() {
      var max = track.scrollWidth - track.clientWidth;
      prev.disabled = track.scrollLeft <= 2; next.disabled = track.scrollLeft >= max - 2;
      sec.classList.toggle("cat-fits", max <= 2);
    }
    dragToScroll(track);
    track.addEventListener("scroll", ends, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(ends).observe(track); else window.addEventListener("resize", ends);
    requestAnimationFrame(ends);
    return sec;
  }

  function show(id, user) {
    if (!views.some(function(v) { return v.id === id; })) id = "subjects";
    view.textContent = "";
    if (id === "subjects") subjects.forEach(function(s) { view.appendChild(row(s)); });
    else if (id === "all") view.appendChild(grid(cards));
    else view.appendChild(grid(subjects.find(function(s) { return s.id === id; }).cards));
    bar.querySelectorAll(".cat-chip").forEach(function(b) {
      var on = b.dataset.view === id;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      if (on && user) b.scrollIntoView({ block: "nearest", inline: "nearest", behavior: calm() ? "auto" : "smooth" });
    });
    store.set("homeView", id);
    // The bar sticks to the top, so bring the new list's start back up under it.
    var gap = view.getBoundingClientRect().top - bar.offsetHeight - 8;
    if (user && gap < 0) window.scrollBy(0, gap);
  }
  show(store.get("homeView", "subjects"), false);
  // The experiments in the order the home screen shows them now, and the view's name
  // (scrolling inside an experiment moves through this list: app/reels.js).
  function order() {
    var ids = Array.prototype.map.call(view.querySelectorAll("a.card"), function(a) { return a.getAttribute("href").replace(/^#\//, ""); });
    var on = views.find(function(v) { return v.id === store.get("homeView", "subjects"); });
    return { ids: ids, name: on && on.id !== "subjects" && on.id !== "all" ? on.name : "" };
  }
  return { show: show, order: order };
}
