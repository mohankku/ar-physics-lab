/* This device's link to the teachers' library (core/library.js): browse it,
 * publish to it, take an experiment into a class, report one.
 *
 * With the school's server set, the library is there, shared by every school
 * that uses the server. Without one, it's a test library in this browser
 * (localStorage). Publishing, taking and reporting need a class's teacher:
 * the class code and key prove it (the server asks the class). */
import { openLibrary, isLibraryId, libraryRoot, libraryCopy } from "../core/library.js";
import { ChatConfig } from "./chat.js";
import { ClassLink } from "./classlink.js";

function endpoint() { return (ChatConfig.get().endpoint || "").trim().replace(/\/?$/, "/"); }

var local = openLibrary({
  get: function(k) { try { var v = localStorage.getItem("physapp_library:" + k); return Promise.resolve(v === null ? undefined : JSON.parse(v)); } catch (e) { return Promise.resolve(undefined); } },
  put: function(k, v) { try { localStorage.setItem("physapp_library:" + k, JSON.stringify(v)); } catch (e) {} return Promise.resolve(); }
});

function http(method, path, body) {
  return fetch(new URL(path, endpoint()).href, {
    method: method, headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  }).then(function(r) {
    return r.json().then(function(j) { if (!r.ok && !j.error) j.error = "The server said " + r.status; return j; });
  });
}
var offline = function() { return { error: "Can't reach the library right now." }; };

export var LibraryLink = {
  isLibraryId: isLibraryId,
  root: libraryRoot,
  /* The id it has (or would have) in the library: the same experiment, the same id. */
  idFor: function(desc) { try { return libraryCopy(desc).id; } catch (e) { return null; } },
  hasServer: function() { return endpoint() !== "/"; },
  /* Publish, take and report: only a class's teacher. */
  canPublish: function() { return ClassLink.isTeacher(); },
  /* A test class publishes to the test library; a class on the server, to the server's. */
  useLocal: function() { var c = ClassLink.mine(); return c ? !!c.local : !this.hasServer(); },

  list: function(q, part) {
    if (this.useLocal()) return local.list({ q: q, part: part });
    return http("GET", "library?q=" + encodeURIComponent(q || "") + "&part=" + encodeURIComponent(part || "")).catch(offline);
  },
  get: function(id) {
    if (this.useLocal()) return local.get(id);
    return http("GET", "library/" + encodeURIComponent(id)).catch(offline);
  },
  /* The class code stands for the teacher; on the server, the key proves it. */
  publish: function(desc) {
    var c = ClassLink.mine();
    if (!c || !c.key) return Promise.resolve({ error: "Start a class first: the library is for teachers." });
    if (c.local) return local.publish(desc, c.code);
    return http("POST", "library", { code: c.code, key: c.key, desc: desc }).catch(offline);
  },
  use: function(id) {
    var c = ClassLink.mine();
    if (!c || !c.key || !isLibraryId(id)) return Promise.resolve({ error: "Start a class first." });
    if (c.local) return local.use(id, c.code);
    return http("POST", "library/" + id + "/use", { code: c.code, key: c.key }).catch(offline);
  },
  report: function(id, why) {
    var c = ClassLink.mine();
    if (!c || !c.key) return Promise.resolve({ error: "Only a class's teacher can report one." });
    if (c.local) return local.report(id, c.code, why);
    return http("POST", "library/" + id + "/report", { code: c.code, key: c.key, why: why }).catch(offline);
  }
};
