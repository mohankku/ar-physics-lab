/* Physics Lab app: screens, routing (#/ and #/catch), install, offline.
 * One experiment screen at a time; leaving it turns the camera off. */
import { $ } from "./util.js";
import { Catch } from "./catch.js";
import { Throw } from "./throw.js";
import { Swing } from "./swing.js";
import { Ramp } from "./ramp.js";
import { Light } from "./light.js";
import { Orbit } from "./orbit.js";
import { Induction } from "./induction.js";
import { Maze } from "./maze.js";
import { Lenses } from "./lens.js";
import { Planets } from "./planets.js";
import { Riemann } from "./zeta.js";
import { Tess } from "./tesseract.js";
import { Arch } from "./archimedes.js";
import { Body } from "./body.js";
import { renderLaws } from "./laws.js";
import { attachChat } from "./chat.js";
import { SPECS } from "./chatspecs.js";

var SCREENS = {
  "": { el: "screen-home", title: "Physics Lab" },
  "catch": { el: "screen-catch", title: "Catch & drop · Physics Lab", exp: Catch },
  "throw": { el: "screen-throw", title: "Throw · Physics Lab", exp: Throw },
  "swing": { el: "screen-swing", title: "Swing · Physics Lab", exp: Swing },
  "ramp": { el: "screen-ramp", title: "Ramp · Physics Lab", exp: Ramp },
  "light": { el: "screen-light", title: "Light · Physics Lab", exp: Light },
  "orbit": { el: "screen-orbit", title: "Orbit · Physics Lab", exp: Orbit },
  "induct": { el: "screen-induct", title: "Magnet & coil · Physics Lab", exp: Induction },
  "maze": { el: "screen-maze", title: "Laser maze · Physics Lab", exp: Maze },
  "lens": { el: "screen-lens", title: "Lens bench · Physics Lab", exp: Lenses },
  "planets": { el: "screen-planets", title: "Solar system walk · Physics Lab", exp: Planets },
  "zeta": { el: "screen-zeta", title: "The music of the primes · Physics Lab", exp: Riemann },
  "tesseract": { el: "screen-tess", title: "A shadow from the 4th dimension · Physics Lab", exp: Tess },
  "archimedes": { el: "screen-arch", title: "Archimedes' tombstone · Physics Lab", exp: Arch },
  "body": { el: "screen-body", title: "Inside your body · Physics Lab", exp: Body }
};
var current = null;

function route() {
  var name = (location.hash.replace(/^#\/?/, "") || "").split("/")[0];
  var next = SCREENS[name] ? name : "";
  if (next === current) return;
  var prev = current !== null ? SCREENS[current] : null;
  if (prev && prev.exp) prev.exp.leave();
  Object.keys(SCREENS).forEach(function(k) { $(SCREENS[k].el).hidden = k !== next; });
  document.title = SCREENS[next].title;
  current = next;
  if (SCREENS[next].exp) SCREENS[next].exp.enter();
  window.scrollTo(0, 0);
}

/* "Install app" where the browser offers it (Chrome, Edge, Android). On
 * iPad/iPhone it's Share → Add to Home Screen; no prompt to catch. */
function initInstall() {
  var deferred = null, btn = $("btn-install");
  window.addEventListener("beforeinstallprompt", function(e) {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  btn.addEventListener("click", function() {
    if (!deferred) return;
    deferred.prompt();
    deferred.userChoice.finally(function() { deferred = null; btn.hidden = true; });
  });
  window.addEventListener("appinstalled", function() { btn.hidden = true; });
}

/* Offline support: caches the app and the hand tracker after first use. */
function initOffline() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
  navigator.serviceWorker.register("sw.js").catch(function() {});
}

Catch.init();
Throw.init();
Swing.init();
Ramp.init();
Light.init();
Orbit.init();
Induction.init();
Maze.init();
Lenses.init();
Planets.init();
Riemann.init();
Tess.init();
Arch.init();
Body.init();
renderLaws();
document.querySelectorAll("section.screen.exp").forEach(function(s) { attachChat(s, SPECS[s.id]); });
initInstall();
initOffline();
if (/[?&]test\b/.test(location.search)) { window.__induct = Induction; window.__maze = Maze; window.__lens = Lenses; window.__planets = Planets; window.__zeta = Riemann; window.__tess = Tess; window.__arch = Arch; window.__body = Body; }   // for the smoke tests
window.addEventListener("hashchange", route);
route();
