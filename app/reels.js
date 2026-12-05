/* Scroll between experiments, like reels: on an experiment, a trackpad or
 * mouse-wheel scroll up (content moving up) slides in the next experiment, and
 * a scroll down the one before. "Next" follows the home screen's current list:
 * one subject if one is picked, otherwise every experiment in the order shown.
 *
 * It stays out of the way of anything else a scroll does: only scrolls over the
 * experiment's main area count (not the results/settings column), not over
 * anything that scrolls itself (popups, the chat, lists), form controls, a
 * pinch-zoom (ctrl), or a scroll the experiment already used (3D zoom calls
 * preventDefault; the map stops it). One gesture moves one experiment: after a
 * move, nothing more happens until the trackpad's coasting has died away. */

var THRESHOLD = 120;   // px of scroll in one direction before moving
var QUIET = 240;       // ms without wheel events that ends a gesture
var MIN_GAP = 650;     // ms between moves, whatever the events do

export function initReels(opts) {
  // opts: current() → id or "", order() → { ids, name }, go(id, dir)
  var acc = 0, locked = false, quiet = null, lastMove = 0;
  var toast = document.createElement("div");
  toast.className = "reel-toast"; toast.setAttribute("role", "status"); toast.setAttribute("aria-live", "polite");
  document.body.appendChild(toast);
  var toastTimer = null;
  function say(main, sub) {
    toast.textContent = "";
    var b = document.createElement("b"); b.textContent = main; toast.appendChild(b);
    if (sub) { var s = document.createElement("span"); s.textContent = sub; toast.appendChild(s); }
    toast.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function() { toast.classList.remove("on"); }, 1600);
  }

  function scrollsItself(el, stop) {
    for (; el && el !== stop; el = el.parentElement) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable) return true;
      var oy = getComputedStyle(el).overflowY;
      if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 1) return true;
    }
    return false;
  }

  function move(dir) {
    var id = opts.current(), list = opts.order(), i = list.ids.indexOf(id);
    if (i < 0) return;
    var j = i + dir;
    if (j < 0) { say("This is the first one", list.name ? "in " + list.name : ""); return; }
    if (j >= list.ids.length) { say("That's the last one", list.name ? "in " + list.name : "Back arrow for all experiments"); return; }
    lastMove = Date.now();
    opts.go(list.ids[j], dir);
  }

  window.addEventListener("wheel", function(e) {
    if (!opts.current() || e.defaultPrevented || e.ctrlKey) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    var main = e.target.closest && e.target.closest(".screen.exp .exp-main");
    if (!main || scrollsItself(e.target, main)) { acc = 0; return; }
    var dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1);
    clearTimeout(quiet);
    quiet = setTimeout(function() { locked = false; acc = 0; }, QUIET);
    if (locked || Date.now() - lastMove < MIN_GAP) return;
    if (acc && Math.sign(acc) !== Math.sign(dy)) acc = 0;
    acc += dy;
    if (Math.abs(acc) >= THRESHOLD) {
      var dir = acc > 0 ? 1 : -1;
      acc = 0; locked = true;
      move(dir);
    }
  }, { passive: true });

  // Called by the router once the new experiment is showing.
  return {
    arrived: function(id, dir, fromHome) {
      var list = opts.order(), i = list.ids.indexOf(id);
      if (i < 0) return;
      var where = (list.name ? list.name + " · " : "") + (i + 1) + " of " + list.ids.length;
      if (dir) say(where, i + 1 < list.ids.length ? "Scroll for the next one" : "The last one");
      else if (fromHome) {
        var n = 0; try { n = +localStorage.getItem("physapp_reelHints") || 0; localStorage.setItem("physapp_reelHints", n + 1); } catch (err) {}
        if (n < 3 && list.ids.length > 1) say(where, "Scroll up for the next experiment");
      }
    },
    move: move
  };
}
