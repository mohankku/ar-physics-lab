/* The engineers' page: Crane load sway, an AR experiment with the crane's
 * own numbers (app/crane.js), with its Results, Settings, laws and chat. */
import { CraneLab } from "./crane.js";
import { renderLaws } from "./laws.js";
import { attachChat } from "./chat.js";
import { CRANE_SPEC } from "./cranechat.js";

CraneLab.init();
renderLaws();
attachChat(document.getElementById("screen-crane"), CRANE_SPEC);
CraneLab.enter();
if (/[?&]test\b/.test(location.search)) window.__crane = CraneLab;   // for tests/crane-smoke.html
if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("sw.js").catch(function() {});
