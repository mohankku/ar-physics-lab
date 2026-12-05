/* This device's link to its class (core/classroom.js): start one (teacher) or
 * join with a code (student), share experiments, send trials, and pull in
 * every other group's.
 *
 * With the school's server set (Settings → the chat server), the class lives
 * there and every tablet pools into it. Without one, it's a test class in this
 * browser (localStorage): other tabs can join it, nothing leaves the device.
 *
 * Trials wait in a queue ("classQueue") until the server has them, so a
 * tablet that loses the Wi-Fi mid-lesson sends them when it's back. */
import { openClassroom, newCode, newKey, normCode, showCode } from "../core/classroom.js";
import { ChatConfig } from "./chat.js";
import { store } from "./util.js";

function endpoint() { return (ChatConfig.get().endpoint || "").trim().replace(/\/?$/, "/"); }

/* A test class: the classroom's storage in localStorage, shared by this browser's tabs. */
function localRoom(code) {
  var pre = "physapp_room_" + code + ":";
  return openClassroom({
    get: function(k) { try { var v = localStorage.getItem(pre + k); return Promise.resolve(v === null ? undefined : JSON.parse(v)); } catch (e) { return Promise.resolve(undefined); } },
    put: function(k, v) { try { localStorage.setItem(pre + k, JSON.stringify(v)); } catch (e) {} return Promise.resolve(); }
  });
}

function http(method, path, body) {
  return fetch(new URL(path, endpoint()).href, {
    method: method, headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  }).then(function(r) {
    return r.json().then(function(j) { if (!r.ok && !j.error) j.error = "The server said " + r.status; return j; });
  });
}

var pulling = {};

export var ClassLink = {
  /* {code, key?: the teacher's, local: a test class in this browser, name} or null. */
  mine: function() { return store.get("class", null); },
  isTeacher: function() { var c = this.mine(); return !!(c && c.key); },
  hasServer: function() { return endpoint() !== "/"; },
  showCode: showCode,
  /* A random id for this tablet (never a name). */
  device: function() {
    var d = store.get("device", null);
    if (!d) { d = newKey().slice(0, 12); store.set("device", d); }
    return d;
  },
  /* Is this experiment one this device's class shares? */
  inClass: function(desc) { var c = this.mine(); return !!(c && desc && desc.classCode === c.code); },

  create: function(name) {
    var self = this;
    if (!self.hasServer()) {
      var code = newCode(), key = newKey();
      return localRoom(code).create(code, key, name).then(function(r) {
        if (r.error) return r;
        store.set("class", { code: code, key: key, local: true, name: r.name });
        return self.mine();
      });
    }
    return http("POST", "class", { name: name }).then(function(r) {
      if (r.error) return r;
      store.set("class", { code: r.code, key: r.key, local: false, name: r.name });
      return self.mine();
    });
  },
  join: function(text) {
    var self = this, code = normCode(text);
    if (!code) return Promise.resolve({ error: "A class code has 6 letters and numbers, like K7Q-2MX." });
    var local = !self.hasServer();
    return (local ? localRoom(code).info() : http("GET", "class/" + code)).then(function(r) {
      if (r.error) return r;
      store.set("class", { code: code, local: local, name: r.name });
      store.set("classInfo", r);
      return self.mine();
    });
  },
  leave: function() { store.set("class", null); store.set("classInfo", null); },

  /* The class's experiments (and how many have run each); the last answer if offline. */
  info: function() {
    var c = this.mine();
    if (!c) return Promise.resolve(null);
    return (c.local ? localRoom(c.code).info() : http("GET", "class/" + c.code)).then(function(r) {
      if (!r.error) store.set("classInfo", r);
      return r;
    }, function() { var last = store.get("classInfo", null); return last ? Object.assign({ offline: true }, last) : { error: "Can't reach the class right now." }; });
  },
  cachedInfo: function() { return store.get("classInfo", null); },

  share: function(desc) {
    var c = this.mine();
    if (!c || !c.key) return Promise.resolve({ error: "Start a class first." });
    var go = c.local ? localRoom(c.code).share(c.key, desc) : http("POST", "class/" + c.code + "/share", { key: c.key, desc: desc });
    return go.catch(function() { return { error: "Can't reach the class right now." }; });
  },
  unshare: function(id) {
    var c = this.mine();
    if (!c || !c.key) return Promise.resolve({ error: "Only the teacher can remove it." });
    return (c.local ? localRoom(c.code).unshare(c.key, id) : http("POST", "class/" + c.code + "/unshare", { key: c.key, id: id }))
      .catch(function() { return { error: "Can't reach the class right now." }; });
  },

  /* A trial for the class: queued, then sent (now, or when the tablet is back online). */
  send: function(id, trial) {
    var c = this.mine();
    if (!c) return Promise.resolve();
    var q = store.get("classQueue", []);
    q.push({ code: c.code, id: id, trial: trial });
    store.set("classQueue", q.slice(-500));
    return this.flush();
  },
  queued: function() { return store.get("classQueue", []).length; },
  flush: function() {
    var c = this.mine(), self = this;
    if (!c || self._flushing) return Promise.resolve();
    var q = store.get("classQueue", []).filter(function(x) { return x.code === c.code; });
    if (!q.length) return Promise.resolve();
    var id = q[0].id, batch = q.filter(function(x) { return x.id === id; }).slice(0, 50).map(function(x) { return x.trial; });
    var tids = {};
    batch.forEach(function(t) { tids[t.tid] = 1; });
    self._flushing = true;
    var go = c.local ? localRoom(c.code).addTrials(id, batch) : http("POST", "class/" + c.code + "/trials", { id: id, trials: batch });
    return go.then(function(r) {
      self._flushing = false;
      // Answered (taken, already had, or turned down): out of the queue either way.
      if (r && !r.error || r && /isn't shared|No class/.test(r.error)) {
        store.set("classQueue", store.get("classQueue", []).filter(function(x) { return !(x.code === c.code && x.id === id && tids[x.trial.tid]); }));
        return self.flush();
      }
    }, function() { self._flushing = false; });
  },

  /* Every group's trials of one experiment, as last pulled. */
  cached: function(id) { var c = this.mine(); return c ? (store.get("classTrials_" + c.code, {})[id] || []) : []; },
  /* Pull in what's new; resolves true when something was. */
  pull: function(id) {
    var c = this.mine(), self = this;
    if (!c || pulling[id]) return Promise.resolve(false);
    pulling[id] = true;
    var all = store.get("classTrials_" + c.code, {}), have = all[id] || [];
    // A little overlap with the last pull (trials arriving in the same moment); kept once by id.
    var since = have.length ? Math.max.apply(null, have.map(function(t) { return t.got || 0; })) - 5000 : -1;
    var go = function() { return c.local ? localRoom(c.code).trials(id, since) : http("GET", "class/" + c.code + "/trials?id=" + encodeURIComponent(id) + "&since=" + since); };
    // Our own first, so they come back in the class's list.
    return self.flush().then(go).then(function(r) {
      pulling[id] = false;
      if (!r || r.error) return false;
      var seen = {}, added = 0;
      have.forEach(function(t) { seen[t.tid] = 1; });
      r.trials.forEach(function(t) { if (!seen[t.tid]) { have.push(t); seen[t.tid] = 1; added++; } });
      if (added) { all = store.get("classTrials_" + c.code, {}); all[id] = have.slice(-1500); store.set("classTrials_" + c.code, all); }
      return added > 0;
    }, function() { pulling[id] = false; return false; });
  }
};

window.addEventListener("online", function() { ClassLink.flush(); });
