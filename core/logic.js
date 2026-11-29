/* Logic gates for Experiment 20 (Build an adder): parts, wires, and how
 * signals move through them, one gate delay at a time. Pure: no drawing.
 *
 * A circuit is { parts: [{ id, kind, x, y, on, label }], wires: [{ from, op, to, ip }], next }:
 * a wire runs from output pin `op` of part `from` to input pin `ip` of part
 * `to`. An output can feed many inputs; an input takes one wire (none = 0).
 * Loops are refused, so every circuit settles.
 *
 * Timing: every gate takes one tick (a gate delay) to answer its inputs; a
 * switch changes at once. A full adder is 5 real gates inside, so a carry
 * rippling through a chain of them takes 2 ticks per bit. */

export var KINDS = {
  IN:   { name: "switch", ins: 0, outs: 1, tip: "a switch: pinch it to flip it between 1 (on) and 0 (off)" },
  OUT:  { name: "lamp", ins: 1, outs: 0, tip: "a lamp: it lights when its input is 1" },
  NOT:  { name: "NOT", ins: 1, outs: 1, f: function(a) { return 1 - a; }, tip: "NOT: the opposite of its input" },
  AND:  { name: "AND", ins: 2, outs: 1, f: function(a, b) { return a & b; }, tip: "AND: on only when both inputs are on" },
  OR:   { name: "OR", ins: 2, outs: 1, f: function(a, b) { return a | b; }, tip: "OR: on when either input is on, or both" },
  XOR:  { name: "XOR", ins: 2, outs: 1, f: function(a, b) { return a ^ b; }, tip: "XOR: on when exactly one input is on" },
  NAND: { name: "NAND", ins: 2, outs: 1, f: function(a, b) { return 1 - (a & b); }, tip: "NAND (NOT AND): off only when both inputs are on" },
  FA:   { name: "full adder", ins: 3, outs: 2, pins: { ins: ["A", "B", "carry in"], outs: ["sum", "carry out"] }, tip: "a full adder: A + B + carry in, from 5 gates (2 XOR, 2 AND, 1 OR)" }
};
export var GATES = ["NOT", "AND", "OR", "XOR", "NAND"];

/* ---- building ---- */
export function empty() { return { parts: [], wires: [], next: 1 }; }
export function copy(c) {
  return { parts: c.parts.map(function(p) { return { id: p.id, kind: p.kind, x: p.x, y: p.y, on: p.on, label: p.label, stage: p.stage, carry: p.carry }; }),
    wires: c.wires.map(function(w) { return { from: w.from, op: w.op, to: w.to, ip: w.ip }; }), next: c.next };
}
export function part(c, id) { for (var i = 0; i < c.parts.length; i++) if (c.parts[i].id === id) return c.parts[i]; return null; }
/* The next free name: switches A, B, C…; lamps 1, 2, 3… */
export function nextLabel(c, kind) {
  var used = {};
  c.parts.forEach(function(p) { if (p.kind === kind) used[p.label] = true; });
  if (kind === "IN") { for (var i = 0; i < 26; i++) { var l = String.fromCharCode(65 + i); if (!used[l]) return l; } return "Z"; }
  if (kind === "OUT") { for (var k = 1; ; k++) if (!used[String(k)]) return String(k); }
  return "";
}
export function addPart(c, kind, x, y, label) {
  var p = { id: c.next++, kind: kind, x: x, y: y, on: 0, label: label != null ? label : nextLabel(c, kind) };
  c.parts.push(p);
  return p;
}
export function removePart(c, id) {
  c.parts = c.parts.filter(function(p) { return p.id !== id; });
  c.wires = c.wires.filter(function(w) { return w.from !== id && w.to !== id; });
}
export function wireInto(c, id, ip) { for (var i = 0; i < c.wires.length; i++) if (c.wires[i].to === id && c.wires[i].ip === ip) return c.wires[i]; return null; }
export function wiresFrom(c, id, op) { return c.wires.filter(function(w) { return w.from === id && (op == null || w.op === op); }); }
/* Is there a path of wires from part a's outputs to part b? */
export function reaches(c, a, b) {
  var seen = {}, stack = [a];
  while (stack.length) {
    var x = stack.pop();
    if (x === b) return true;
    if (seen[x]) continue;
    seen[x] = true;
    c.wires.forEach(function(w) { if (w.from === x) stack.push(w.to); });
  }
  return false;
}
/* Wire output op of `from` into input ip of `to`. An input that already has a
 * wire gets the new one instead. Refused: a part into itself, a loop, a pin
 * that isn't there. */
export function connect(c, from, op, to, ip) {
  var A = part(c, from), B = part(c, to);
  if (!A || !B || op >= KINDS[A.kind].outs || ip >= KINDS[B.kind].ins) return { ok: false, why: "pins" };
  if (from === to) return { ok: false, why: "self" };
  if (reaches(c, to, from)) return { ok: false, why: "loop" };
  var old = wireInto(c, to, ip);
  if (old && old.from === from && old.op === op) return { ok: true, wire: old, same: true };
  if (old) c.wires = c.wires.filter(function(w) { return w !== old; });
  var w = { from: from, op: op, to: to, ip: ip };
  c.wires.push(w);
  return { ok: true, wire: w, replaced: old };
}
export function disconnect(c, to, ip) {
  var old = wireInto(c, to, ip);
  if (old) c.wires = c.wires.filter(function(w) { return w !== old; });
  return old;
}

/* ---- signals ---- */
function key(id, op) { return id + ":" + op; }
/* A list of nodes, each a gate with the keys of the signals it reads. */
export function compile(c) {
  var nodes = [], src = function(id, ip) { var w = wireInto(c, id, ip); return w ? key(w.from, w.op) : null; };
  c.parts.forEach(function(p) {
    var K = KINDS[p.kind];
    if (p.kind === "IN") nodes.push({ key: key(p.id, 0), sw: p });
    else if (p.kind === "FA") {
      var a = src(p.id, 0), b = src(p.id, 1), ci = src(p.id, 2), id = p.id;
      nodes.push({ key: id + ":x", f: KINDS.XOR.f, ins: [a, b], part: id });
      nodes.push({ key: id + ":a", f: KINDS.AND.f, ins: [a, b], part: id });
      nodes.push({ key: key(id, 0), f: KINDS.XOR.f, ins: [id + ":x", ci], part: id });
      nodes.push({ key: id + ":b", f: KINDS.AND.f, ins: [id + ":x", ci], part: id });
      nodes.push({ key: key(id, 1), f: KINDS.OR.f, ins: [id + ":a", id + ":b"], part: id });
    } else if (K.f) {
      var ins = [];
      for (var i = 0; i < K.ins; i++) ins.push(src(p.id, i));
      nodes.push({ key: key(p.id, 0), f: K.f, ins: ins, part: p.id });
    }
  });
  return { nodes: nodes };
}
/* One gate delay: every gate answers what its inputs were a moment ago.
 * Switches change at once (they aren't gates). Returns how many gate
 * outputs changed. */
export function step(net, vals) {
  var next = {}, changed = 0;
  net.nodes.forEach(function(n) { if (n.sw) vals[n.key] = n.sw.on ? 1 : 0; });
  net.nodes.forEach(function(n) {
    if (n.sw) return;
    var v = n.ins.map(function(k) { return k ? vals[k] || 0 : 0; });
    next[n.key] = n.f.apply(null, v);
  });
  Object.keys(next).forEach(function(k) { if ((vals[k] || 0) !== next[k]) changed++; vals[k] = next[k]; });
  return changed;
}
/* Step until nothing changes. Returns the ticks in which something changed. */
export function settle(net, vals, max) {
  var ticks = 0;
  for (var i = 0; i < (max || 500); i++) { if (!step(net, vals)) break; ticks++; }
  return ticks;
}
export function outValue(vals, id, op) { return vals[key(id, op || 0)] || 0; }
export function inValue(c, vals, id, ip) { var w = wireInto(c, id, ip); return w ? outValue(vals, w.from, w.op) : 0; }

/* ---- what a lamp does ---- */
/* The formula feeding input ip of part id, in words: "(A XOR B) AND C". */
export function expr(c, id, ip) {
  var w = wireInto(c, id, ip || 0);
  return w ? strip(exprOut(c, w.from, w.op, 0)) : "0";
}
function strip(s) { return s.charAt(0) === "(" && s.charAt(s.length - 1) === ")" && depthOk(s) ? s.slice(1, -1) : s; }
function depthOk(s) { var d = 0; for (var i = 0; i < s.length - 1; i++) { if (s[i] === "(") d++; else if (s[i] === ")") d--; if (d === 0) return false; } return true; }
function exprOut(c, id, op, depth) {
  var p = part(c, id);
  if (!p || depth > 40) return "?";
  var arg = function(ip) { var w = wireInto(c, id, ip); return w ? exprOut(c, w.from, w.op, depth + 1) : "0"; };
  if (p.kind === "IN") return p.label;
  if (p.kind === "NOT") return "NOT " + arg(0);
  if (p.kind === "FA") return (op ? "carry" : "sum") + "(" + [0, 1, 2].map(function(i) { return strip(arg(i)); }).join(", ") + ")";
  return "(" + arg(0) + " " + p.kind + " " + arg(1) + ")";
}
/* Every part feeding input ip of part id (not counting id itself). */
export function cone(c, id, ip) {
  var seen = {}, out = [], stack = [];
  var w0 = ip == null ? c.wires.filter(function(w) { return w.to === id; }) : [wireInto(c, id, ip)].filter(Boolean);
  w0.forEach(function(w) { stack.push(w.from); });
  while (stack.length) {
    var x = stack.pop();
    if (seen[x]) continue;
    seen[x] = true;
    var p = part(c, x);
    if (p) out.push(p);
    c.wires.forEach(function(w) { if (w.to === x) stack.push(w.from); });
  }
  return out;
}
/* The switches a lamp depends on, in name order (A before B). */
export function inputsOf(c, id) {
  return cone(c, id).filter(function(p) { return p.kind === "IN"; }).sort(function(a, b) { return a.label < b.label ? -1 : a.label > b.label ? 1 : a.id - b.id; });
}
/* How many of each kind of gate a lamp uses. */
export function gatesOf(c, id) {
  var n = {};
  cone(c, id).forEach(function(p) { if (p.kind !== "IN") n[p.kind] = (n[p.kind] || 0) + 1; });
  return n;
}
/* Which row of the truth table the switches are on now: the first switch is
 * the biggest bit (rows 00, 01, 10, 11 for A, B). */
export function rowOf(ins) { return ins.reduce(function(r, p) { return r * 2 + (p.on ? 1 : 0); }, 0); }
export function rowBits(row, k) { var b = []; for (var i = k - 1; i >= 0; i--) b.push((row >> i) & 1); return b; }
/* The truth table, worked out by trying every row (used by the tests and the
 * chat; on the bench the table fills in as you flip the switches). */
export function table(c, id) {
  var ins = inputsOf(c, id), k = ins.length, cc = copy(c), bits = "";
  for (var r = 0; r < (1 << k); r++) {
    var row = rowBits(r, k);
    ins.forEach(function(p, i) { part(cc, p.id).on = row[i]; });
    var vals = {}, net = compile(cc);
    settle(net, vals);
    bits += inValue(cc, vals, id, 0);
  }
  return { inputs: ins, bits: bits };
}
/* Names for truth tables (rows in order 0…0 to 1…1). */
var NAMES = {
  1: { "10": { name: "NOT", says: "the opposite of its switch" }, "01": { name: "copy", says: "the same as its switch" } },
  2: { "0001": { name: "AND", says: "on only when both are on" }, "0111": { name: "OR", says: "on when either is on" }, "0110": { name: "XOR", says: "on when exactly one is on" },
       "1110": { name: "NAND", says: "off only when both are on" }, "1000": { name: "NOR", says: "on only when both are off" }, "1001": { name: "XNOR", says: "on when they're the same" } },
  3: { "01101001": { name: "sum", says: "on when an odd number are on: the ones digit of A + B + C" }, "00010111": { name: "carry", says: "on when 2 or more are on: the twos digit of A + B + C" },
       "00000001": { name: "AND", says: "on only when all three are on" }, "01111111": { name: "OR", says: "on when any is on" } }
};
export function fnName(k, bits) { return (NAMES[k] && NAMES[k][bits]) || null; }

/* ---- adders ---- */
/* The chain of full adders a carry ripples through, from bit 0 (whose carry
 * in has no wire) up: [ids]. The longest one, if there are several. */
export function chain(c) {
  var best = [];
  c.parts.forEach(function(p) {
    if (p.kind !== "FA" || wireInto(c, p.id, 2)) return;
    var ch = [p.id], cur = p.id, guard = 0;
    for (;;) {
      var nx = wiresFrom(c, cur, 1).filter(function(w) { return w.ip === 2; }).map(function(w) { return part(c, w.to); }).filter(function(q) { return q && q.kind === "FA" && ch.indexOf(q.id) < 0; })[0];
      if (!nx || ++guard > 64) break;
      ch.push(nx.id); cur = nx.id;
    }
    if (ch.length > best.length) best = ch;
  });
  return best;
}
/* An n-bit ripple adder, laid out right (bit 0) to left: switches A0, B0…, lamps S0…, and a carry lamp. */
export function makeRipple(n) {
  var c = empty(), prev = null, ids = [];
  for (var k = 0; k < n; k++) {
    var x = 0.8 - k * 0.16;
    var a = addPart(c, "IN", x - 0.035, 0.22, "A" + k), b = addPart(c, "IN", x + 0.035, 0.22, "B" + k);
    var fa = addPart(c, "FA", x, 0.5, ""), s = addPart(c, "OUT", x, 0.8, "S" + k);
    [a, b, fa, s].forEach(function(p) { p.stage = k; });
    connect(c, a.id, 0, fa.id, 0); connect(c, b.id, 0, fa.id, 1); connect(c, fa.id, 0, s.id, 0);
    if (prev) connect(c, prev.id, 1, fa.id, 2);
    prev = fa; ids.push({ a: a, b: b, fa: fa, s: s });
  }
  return { c: c, bits: ids };
}
/* The longest carry: A all ones and B all zeros, then B0 flips on. The carry
 * has to ripple through every bit. Returns the gate delays until it settles. */
export function rippleWorst(n) {
  var r = makeRipple(n), net = compile(r.c), vals = {};
  r.bits.forEach(function(s) { s.a.on = 1; s.b.on = 0; });
  settle(net, vals);
  r.bits[0].b.on = 1;
  return settle(net, vals);
}
/* Read the numbers on a chain: A, B and the answer (sum bits, then the last carry). */
export function readChain(c, vals, ch) {
  var A = 0, B = 0, S = 0, ok = true;
  ch.forEach(function(id, k) {
    var wa = wireInto(c, id, 0), wb = wireInto(c, id, 1), pa = wa && part(c, wa.from), pb = wb && part(c, wb.from);
    if (!pa || pa.kind !== "IN" || !pb || pb.kind !== "IN") ok = false;
    A += (pa && pa.on ? 1 : 0) << k; B += (pb && pb.on ? 1 : 0) << k;
    S += outValue(vals, id, 0) << k;
  });
  if (ch.length) S += outValue(vals, ch[ch.length - 1], 1) << ch.length;
  return { A: A, B: B, S: S, n: ch.length, ok: ok };
}
export function binary(v, n) { var s = v.toString(2); while (s.length < n) s = "0" + s; return s; }
