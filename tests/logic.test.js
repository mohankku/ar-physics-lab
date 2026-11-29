import { test, assert } from "./harness.js";
import { KINDS, empty, addPart, connect, disconnect, removePart, compile, step, settle, inValue, expr, inputsOf, gatesOf, table, fnName, rowOf, chain, makeRipple, rippleWorst, readChain, binary, nextLabel } from "../core/logic.js";

/* Two switches into one gate into a lamp. */
function gate(kind) {
  var c = empty(), a = addPart(c, "IN", 0.2, 0.3), b = addPart(c, "IN", 0.2, 0.6), g = addPart(c, kind, 0.5, 0.45), l = addPart(c, "OUT", 0.8, 0.45);
  connect(c, a.id, 0, g.id, 0); if (KINDS[kind].ins > 1) connect(c, b.id, 0, g.id, 1); connect(c, g.id, 0, l.id, 0);
  return { c: c, a: a, b: b, g: g, l: l };
}

test("logic: each gate's truth table", () => {
  const want = { AND: "0001", OR: "0111", XOR: "0110", NAND: "1110" };
  Object.keys(want).forEach((k) => {
    const t = table(gate(k).c, gate(k).l.id);
    const r = gate(k), tt = table(r.c, r.l.id);
    assert(tt.bits === want[k] && tt.inputs.map((p) => p.label).join("") === "AB", k + ": " + tt.bits);
    assert(fnName(2, tt.bits).name === k, k + " is named");
    assert(t.bits === tt.bits, "the same every time");
  });
  const n = gate("NOT"), tn = table(n.c, n.l.id);
  assert(tn.bits === "10" && fnName(1, tn.bits).name === "NOT", "NOT: 1 then 0");
  const c = empty(), l = addPart(c, "OUT", 0.5, 0.5);
  assert(table(c, l.id).bits === "0", "a lamp with no wire is off");
});

test("logic: wires, and refusing loops", () => {
  const r = gate("AND"), c = r.c;
  assert(connect(c, r.g.id, 0, r.g.id, 0).why === "self", "a gate into itself: refused");
  const n = addPart(c, "NOT", 0.6, 0.2);
  assert(connect(c, r.g.id, 0, n.id, 0).ok, "AND → NOT");
  assert(connect(c, n.id, 0, r.g.id, 1).why === "loop", "NOT back into the AND: a loop, refused");
  assert(connect(c, r.a.id, 0, r.l.id, 0).replaced, "a new wire into a lamp replaces the old one");
  assert(c.wires.filter((w) => w.to === r.l.id).length === 1, "an input takes one wire");
  assert(connect(c, r.l.id, 0, r.g.id, 0).why === "pins", "a lamp has no output");
  disconnect(c, r.l.id, 0);
  assert(!c.wires.some((w) => w.to === r.l.id), "pulled off");
  removePart(c, r.g.id);
  assert(!c.wires.some((w) => w.from === r.g.id || w.to === r.g.id), "removing a gate removes its wires");
  assert(nextLabel(c, "IN") === "C" && nextLabel(c, "OUT") === "2", "next names: C, lamp 2");
});

test("logic: a gate takes one tick to answer", () => {
  const r = gate("AND"), net = compile(r.c), vals = {};
  r.a.on = 1; r.b.on = 1;
  assert(inValue(r.c, vals, r.l.id, 0) === 0, "the switches are on, but the AND hasn't answered yet");
  step(net, vals);
  assert(inValue(r.c, vals, r.l.id, 0) === 1, "one tick (one gate delay) later it has");
  assert(settle(net, vals) === 0, "then it's settled");
  // NOT NOT NOT: three gates in a row, three ticks after the switch.
  const c = empty(), a = addPart(c, "IN", 0, 0); let prev = a;
  for (let i = 0; i < 3; i++) { const n = addPart(c, "NOT", 0, 0); connect(c, prev.id, 0, n.id, 0); prev = n; }
  const v = {}, nt = compile(c); settle(nt, v); a.on = 1;
  assert(settle(nt, v) === 3, "3 NOTs in a row: 3 gate delays");
});

test("logic: a half adder and a full adder", () => {
  // Half adder: XOR for the sum, AND for the carry.
  const c = empty(), a = addPart(c, "IN", 0, 0), b = addPart(c, "IN", 0, 0), x = addPart(c, "XOR", 0, 0), n = addPart(c, "AND", 0, 0), s = addPart(c, "OUT", 0, 0), k = addPart(c, "OUT", 0, 0);
  [x, n].forEach((g) => { connect(c, a.id, 0, g.id, 0); connect(c, b.id, 0, g.id, 1); });
  connect(c, x.id, 0, s.id, 0); connect(c, n.id, 0, k.id, 0);
  const ts = table(c, s.id).bits, tk = table(c, k.id).bits;
  for (let r = 0; r < 4; r++) assert(2 * +tk[r] + +ts[r] === (r >> 1) + (r & 1), "half adder row " + r + ": carry, sum = A + B");
  assert(expr(c, s.id) === "A XOR B" && expr(c, k.id) === "A AND B", "formulas: " + expr(c, s.id));
  // Full adder from gates: sum = (A XOR B) XOR C, carry = (A AND B) OR ((A XOR B) AND C).
  const C = addPart(c, "IN", 0, 0), x2 = addPart(c, "XOR", 0, 0), n2 = addPart(c, "AND", 0, 0), o = addPart(c, "OR", 0, 0), S2 = addPart(c, "OUT", 0, 0), K2 = addPart(c, "OUT", 0, 0);
  connect(c, x.id, 0, x2.id, 0); connect(c, C.id, 0, x2.id, 1); connect(c, x.id, 0, n2.id, 0); connect(c, C.id, 0, n2.id, 1);
  connect(c, n.id, 0, o.id, 0); connect(c, n2.id, 0, o.id, 1); connect(c, x2.id, 0, S2.id, 0); connect(c, o.id, 0, K2.id, 0);
  const t3 = table(c, S2.id), t4 = table(c, K2.id);
  assert(t3.inputs.map((p) => p.label).join("") === "ABC", "sum depends on A, B, C");
  assert(fnName(3, t3.bits).name === "sum" && fnName(3, t4.bits).name === "carry", "full adder: sum and carry: " + t3.bits + " " + t4.bits);
  const g = gatesOf(c, K2.id);
  assert(g.XOR === 1 && g.AND === 2 && g.OR === 1, "the carry uses 1 XOR, 2 AND, 1 OR");
  // The ready-made block does the same.
  const f = empty(), ins = [0, 1, 2].map(() => addPart(f, "IN", 0, 0)), fa = addPart(f, "FA", 0, 0), fs = addPart(f, "OUT", 0, 0), fk = addPart(f, "OUT", 0, 0);
  ins.forEach((p, i) => connect(f, p.id, 0, fa.id, i)); connect(f, fa.id, 0, fs.id, 0); connect(f, fa.id, 1, fk.id, 0);
  assert(table(f, fs.id).bits === t3.bits && table(f, fk.id).bits === t4.bits, "the full-adder block: the same tables");
  assert(rowOf([{ on: 1 }, { on: 0 }, { on: 1 }]) === 5, "row 101 = 5");
});

test("logic: NAND makes all the others", () => {
  // NOT: one switch into both inputs.
  const c = empty(), a = addPart(c, "IN", 0, 0), b = addPart(c, "IN", 0, 0);
  const n1 = addPart(c, "NAND", 0, 0), l1 = addPart(c, "OUT", 0, 0);
  connect(c, a.id, 0, n1.id, 0); connect(c, a.id, 0, n1.id, 1); connect(c, n1.id, 0, l1.id, 0);
  assert(fnName(1, table(c, l1.id).bits).name === "NOT", "NOT from 1 NAND");
  // AND: NAND then NOT.
  const n2 = addPart(c, "NAND", 0, 0), n3 = addPart(c, "NAND", 0, 0), l2 = addPart(c, "OUT", 0, 0);
  connect(c, a.id, 0, n2.id, 0); connect(c, b.id, 0, n2.id, 1); connect(c, n2.id, 0, n3.id, 0); connect(c, n2.id, 0, n3.id, 1); connect(c, n3.id, 0, l2.id, 0);
  assert(fnName(2, table(c, l2.id).bits).name === "AND" && gatesOf(c, l2.id).NAND === 2, "AND from 2 NANDs");
  // OR: NOT each, then NAND.
  const na = addPart(c, "NAND", 0, 0), nb = addPart(c, "NAND", 0, 0), n4 = addPart(c, "NAND", 0, 0), l3 = addPart(c, "OUT", 0, 0);
  connect(c, a.id, 0, na.id, 0); connect(c, a.id, 0, na.id, 1); connect(c, b.id, 0, nb.id, 0); connect(c, b.id, 0, nb.id, 1);
  connect(c, na.id, 0, n4.id, 0); connect(c, nb.id, 0, n4.id, 1); connect(c, n4.id, 0, l3.id, 0);
  assert(fnName(2, table(c, l3.id).bits).name === "OR" && gatesOf(c, l3.id).NAND === 3, "OR from 3 NANDs");
  assert(inputsOf(c, l1.id).length === 1, "NOT depends on one switch");
});

test("logic: the carry ripples, 2 gate delays a bit", () => {
  [1, 2, 3, 4, 6].forEach((n) => assert(rippleWorst(n) === 2 * n, n + " bits: " + rippleWorst(n) + " ticks"));
  const r = makeRipple(4), ch = chain(r.c);
  assert(ch.length === 4 && ch[0] === r.bits[0].fa.id, "the chain: 4 adders from bit 0");
  // 7 + 5 = 12.
  [1, 1, 1, 0].forEach((v, k) => { r.bits[k].a.on = v; }); [1, 0, 1, 0].forEach((v, k) => { r.bits[k].b.on = v; });
  const vals = {}, net = compile(r.c); settle(net, vals);
  const out = readChain(r.c, vals, ch);
  assert(out.A === 7 && out.B === 5 && out.S === 12 && out.ok, "7 + 5 = " + out.S);
  assert(binary(12, 5) === "01100", "binary");
  // Break a carry wire: the chain is shorter, and the answer wrong.
  disconnect(r.c, r.bits[2].fa.id, 2);
  assert(chain(r.c).length === 2, "carry wire off: the chain stops at bit 1");
});
