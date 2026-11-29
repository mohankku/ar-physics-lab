/* The chat in every experiment: ask questions and set the experiment up in
 * plain words. Commands and common questions are handled on the device
 * (chatcore.js + the experiment's spec in chatspecs.js); other questions
 * go to Claude through the school's own proxy server (see
 * server/claude-proxy), when one is set up. Nothing is sent anywhere
 * without it. The spec says what the chat understands (chatspecs.js for
 * the school experiments, cranechat.js for the engineers' crane);
 * spec.audience "engineer" switches the wording and Claude's register. */
import { parseCommands, matchFaq, isQuestion, normalize } from "./chatcore.js";
import { store } from "./util.js";

var MAX_HISTORY = 12;
/* A question that is also a request ("can you put it on the Moon?"). */
var REQUEST = /\b(put|set|make|change|switch|go to|turn|use|launch|aim|tilt|can you|could you|please|let's|lets|try)\b/;

function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

export var ChatConfig = {
  get: function() { return store.get("chat", { endpoint: "" }); },
  set: function(c) { store.set("chat", c); }
};

/* Add a chat to an experiment screen. */
export function attachChat(screen, spec) {
  if (!spec) return null;
  var pro = spec.audience === "engineer";
  var actions = spec.actions();
  var history = [];          // [{role, content}] text only, for Claude
  var busy = false;

  // Button in the top bar, next to Settings.
  var gear = screen.querySelector('.topbar [data-open="settings"]');
  var btn = el("button", "round-btn chat-btn");
  btn.type = "button";
  btn.setAttribute("aria-label", "Ask or set up with words");
  btn.textContent = "💬";
  gear.parentNode.insertBefore(btn, gear);

  // The panel.
  var panel = el("aside", "panel chat");
  panel.setAttribute("aria-label", "Chat");
  var head = el("div", "panel-head");
  head.appendChild(el("h2", null, "Ask or set up"));
  var close = el("button", "round-btn flat");
  close.type = "button"; close.setAttribute("aria-label", "Close chat");
  close.innerHTML = '<svg class="ic"><use href="#i-close"/></svg>';
  head.appendChild(close);
  var log = el("div", "chat-log");
  log.setAttribute("aria-live", "polite");
  var chips = el("div", "chat-chips");
  var form = el("form", "chat-form");
  var box = el("input", "chat-input");
  box.type = "text"; box.placeholder = "Type a question or “put it on the Moon”…"; box.setAttribute("aria-label", "Message");
  box.autocomplete = "off"; box.enterKeyHint = "send";
  var send = el("button", "chat-send", "Send");
  send.type = "submit";
  form.appendChild(box); form.appendChild(send);
  var foot = el("div", "chat-foot");
  [head, log, chips, form, foot].forEach(function(x) { panel.appendChild(x); });
  screen.insertBefore(panel, screen.querySelector(".scrim"));
  var scrim = screen.querySelector(".scrim");

  function open() {
    screen.querySelectorAll(".panel.open").forEach(function(p) { p.classList.remove("open"); });
    panel.classList.add("open");
    scrim.hidden = false;
    if (!log.children.length) greet();
    setTimeout(function() { box.focus(); }, 50);
  }
  function shut() { panel.classList.remove("open"); scrim.hidden = true; }
  btn.addEventListener("click", open);
  screen.querySelectorAll("[data-open]").forEach(function(b) { b.addEventListener("click", function() { panel.classList.remove("open"); }); });
  close.addEventListener("click", shut);
  scrim.addEventListener("click", shut);
  document.addEventListener("keydown", function(e) { if (e.key === "Escape" && panel.classList.contains("open")) shut(); });

  spec.suggestions.forEach(function(s) {
    var c = el("button", "chat-chip", s);
    c.type = "button";
    c.addEventListener("click", function() { say(s); });
    chips.appendChild(c);
  });

  function bubble(who, text) {
    var b = el("div", "chat-msg " + who);
    String(text).split(/\n\n+/).forEach(function(par) { b.appendChild(el("p", null, par)); });
    log.appendChild(b);
    log.scrollTop = log.scrollHeight;
    return b;
  }
  function greet() {
    bubble("bot", "Hi! Ask me anything about " + spec.title + ", or tell me how to set it up, like “" + spec.suggestions[0] + "”.");
  }
  function renderFoot() {
    foot.textContent = "";
    var cfg = ChatConfig.get();
    var line = el("span", null, cfg.endpoint ? "Smart answers: on (Claude, through your server)" : "Smart answers: off. Built-in answers only.");
    var link = el("button", "chat-link", cfg.endpoint ? "Change" : "Set up");
    link.type = "button";
    link.addEventListener("click", setup);
    foot.appendChild(line); foot.appendChild(link);
  }
  function setup() {
    foot.textContent = "";
    var cfg = ChatConfig.get();
    var p = el("p", "chat-note", (pro ? "Questions the built-in answers don't cover can go to Claude through a small server your organization runs (it keeps the API key safe). Paste its address." : "Questions the built-in guide can't answer can go to Claude through a small server your school runs (it keeps the API key safe). Paste its address.") + " Only the typed messages and the experiment's settings and results are sent: never video.");
    var url = el("input", "chat-input");
    url.type = "url"; url.placeholder = "https://physics-chat.example.workers.dev"; url.value = cfg.endpoint || "";
    var save = el("button", "chat-send", "Save");
    save.type = "button";
    save.addEventListener("click", function() {
      var v = url.value.trim();
      if (v && !/^https:\/\//.test(v) && !/^http:\/\/localhost/.test(v)) { p.textContent = "The address must start with https://"; return; }
      ChatConfig.set({ endpoint: v });
      renderFoot();
    });
    foot.appendChild(p); foot.appendChild(url); foot.appendChild(save);
    url.focus();
  }
  renderFoot();

  form.addEventListener("submit", function(e) {
    e.preventDefault();
    var t = box.value.trim();
    if (!t || busy) return;
    box.value = "";
    say(t);
  });

  /* ---------- the brain ---------- */
  function say(text) {
    bubble("me", text);
    history.push({ role: "user", content: text });
    var reply = answer(text);
    if (reply != null) {
      bubble("bot", reply);
      history.push({ role: "assistant", content: reply });
      trim();
    }
  }
  function trim() { while (history.length > MAX_HISTORY) history.shift(); }

  /* On-device first; Claude when it's needed and set up. Returns the reply
   * text, or null when an answer is on its way. */
  function answer(text) {
    var question = isQuestion(text);
    var cmd = parseCommands(text, { params: spec.params, actions: actions });
    var did = [];
    if (!question || REQUEST.test(normalize(text))) {
      cmd.sets.forEach(function(s) {
        var p = spec.params.filter(function(q) { return q.key === s.key; })[0];
        try { p.set(s.value, text); did.push(s.label); } catch (e) { did.push("couldn't set " + p.label + " (" + e.message + ")"); }
      });
      cmd.actions.forEach(function(k) {
        var a = actions.filter(function(q) { return q.key === k; })[0];
        try { a.run(text); did.push(a.label); } catch (e) { did.push("couldn't do that (" + e.message + ")"); }
      });
    }
    var parts = [];
    if (did.length) parts.push("Done: " + did.join(", ") + ".");
    if (cmd.problems.length) parts.push(cmd.problems.join(" "));
    var faq = question || !did.length ? matchFaq(text, spec.faq) : null;
    if (faq) parts.push(faqText(faq));
    if (parts.length) return parts.join("\n\n");
    // Nothing on the device fits: ask Claude, if there is a server.
    var cfg = ChatConfig.get();
    if (cfg.endpoint) { askClaude(cfg.endpoint); return null; }
    return "I'm not sure about that one. I can change things (" + commandList() + ") and answer questions like “" +
      spec.suggestions.filter(isQuestion)[0] + "”. For any question, " + (pro ? "turn on" : "a teacher can turn on") + " smart answers below.";
  }
  function faqText(e) {
    if (typeof e.a === "function") return e.a();
    if (e.a) return e.a;
    var k = e.keys.join(" ");
    if (/explain|result/.test(k)) return "Here's where you are: " + spec.state();
    return "You can tell me to change: " + commandList() + ". And ask me why things happen, who discovered the law, or to explain your results.";
  }
  function commandList() {
    return spec.params.map(function(p) {
      if (p.type === "choice") return p.label.toLowerCase() + " (" + p.options.map(function(o) { return o.label; }).join(", ") + ")";
      if (p.type === "number") return p.label.toLowerCase() + " (" + p.min + "–" + p.max + " " + p.unit + ")";
      return p.label.toLowerCase() + " on/off";
    }).join("; ");
  }

  /* The settings Claude may change: the same list the device understands. */
  function schema() {
    return spec.params.map(function(p) {
      var s = { key: p.key, label: p.label, type: p.type };
      if (p.type === "choice") s.options = p.options.map(function(o) { return { value: o.value, label: o.label }; });
      if (p.type === "number") { s.unit = p.unit; s.min = p.min; s.max = p.max; }
      return s;
    });
  }
  function askClaude(endpoint) {
    busy = true; send.disabled = true;
    var wait = bubble("bot thinking", "Thinking…");
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ experiment: spec.id, audience: pro ? "engineer" : "school", title: spec.title, about: spec.about, state: spec.state(),
        params: schema(), messages: history.slice(-MAX_HISTORY) })
    }).then(function(r) {
      return r.json().then(function(j) { if (!r.ok) throw new Error(j.error || ("HTTP " + r.status)); return j; });
    }).then(function(j) {
      var did = [];
      Object.keys(j.settings || {}).forEach(function(k) {
        var p = spec.params.filter(function(q) { return q.key === k; })[0];
        var v = j.settings[k];
        if (!p) return;
        if (p.type === "choice" && !p.options.some(function(o) { return o.value === String(v); })) return;
        if (p.type === "number" && !(typeof v === "number" && v >= p.min && v <= p.max)) return;
        if (p.type === "toggle" && typeof v !== "boolean") return;
        try { p.set(p.type === "choice" ? String(v) : v, ""); did.push(p.label); } catch (e) {}
      });
      var text = (j.text || "").trim() || (did.length ? "Done." : "Hmm, I don't have an answer for that.");
      if (did.length) text += "\n\n(Changed: " + did.join(", ") + ".)";
      wait.remove();
      bubble("bot", text);
      history.push({ role: "assistant", content: text });
      trim();
    }).catch(function(err) {
      wait.remove();
      bubble("bot", "I couldn't reach the smart-answer server (" + err.message + "). I can still change settings and answer the built-in questions.");
    }).then(function() { busy = false; send.disabled = false; });
  }

  return { open: open, say: say, panel: panel };
}
