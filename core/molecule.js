/**
 * Molecules from atoms: how many bonds each atom makes (its valence, from
 * its outer electrons: Kekulé 1858, Lewis 1916), what a finished molecule is
 * called, and its 3D shape: electron pairs (bonds and lone pairs) push each
 * other as far apart as they can (VSEPR: Gillespie and Nyholm, 1957). Lone
 * pairs push harder, so they squeeze the bonds: methane 109.5°, ammonia 107°,
 * water 104.5°.
 *
 * A molecule here is {atoms: ["C", "H", …], bonds: [{a, b, order}]}: no
 * rings (each new bond joins two separate pieces). No DOM.
 * @module core/molecule
 */

/* bonds: how many bonds it makes; outer: electrons in its outer shell; r: covalent radius (Å). */
export var ELEMENTS = {
  H: { sym: "H", name: "hydrogen", bonds: 1, outer: 1, group: 1, r: 0.31, size: 0.55, color: "#f1f5f9", ink: "#0f172a" },
  C: { sym: "C", name: "carbon", bonds: 4, outer: 4, group: 14, r: 0.76, size: 0.8, color: "#3f3f46", ink: "#fff" },
  N: { sym: "N", name: "nitrogen", bonds: 3, outer: 5, group: 15, r: 0.71, size: 0.78, color: "#2563eb", ink: "#fff" },
  O: { sym: "O", name: "oxygen", bonds: 2, outer: 6, group: 16, r: 0.66, size: 0.76, color: "#dc2626", ink: "#fff" },
  Cl: { sym: "Cl", name: "chlorine", bonds: 1, outer: 7, group: 17, r: 1.02, size: 0.95, color: "#16a34a", ink: "#fff" }
};
export var TRAY = ["H", "C", "N", "O", "Cl"];

export function empty() { return { atoms: [], bonds: [] }; }
export function single(el) { return { atoms: [el], bonds: [] }; }
function copy(m) { return { atoms: m.atoms.slice(), bonds: m.bonds.map(function(b) { return { a: b.a, b: b.b, order: b.order }; }) }; }

/* Bonds used by atom i (a double bond counts 2), and how many more it can make. */
export function used(m, i) { return m.bonds.reduce(function(s, b) { return s + (b.a === i || b.b === i ? b.order : 0); }, 0); }
export function free(m, i) { return ELEMENTS[m.atoms[i]].bonds - used(m, i); }
export function neighbors(m, i) {
  var out = [];
  m.bonds.forEach(function(b, k) { if (b.a === i) out.push({ j: b.b, order: b.order, bond: k }); else if (b.b === i) out.push({ j: b.a, order: b.order, bond: k }); });
  return out;
}
/* Lone pairs: outer electrons not used in bonds, in pairs (they're there whether or not the atom has its bonds yet). */
export function lonePairs(el) { var e = ELEMENTS[el]; return Math.max(0, (e.outer - e.bonds) / 2); }
export function complete(m) { return m.atoms.length > 0 && m.atoms.every(function(_, i) { return free(m, i) === 0; }); }

/** Join two separate molecules with a new single bond between atom i of m1 and atom j of m2. Null if either atom is full. */
export function join(m1, i, m2, j) {
  if (free(m1, i) < 1 || free(m2, j) < 1) return null;
  var n = m1.atoms.length, m = copy(m1);
  m.atoms = m.atoms.concat(m2.atoms);
  m2.bonds.forEach(function(b) { m.bonds.push({ a: b.a + n, b: b.b + n, order: b.order }); });
  m.bonds.push({ a: i, b: j + n, order: 1 });
  return { mol: m, offset: n };
}
/** The next bond order for bond k: 1 → 2 → 3 while both atoms have room, then back to 1. Null if it can't change. */
export function cycleBond(m, k) {
  var b = m.bonds[k];
  if (!b) return null;
  var out = copy(m), nb = out.bonds[k];
  if (b.order < 3 && free(m, b.a) > 0 && free(m, b.b) > 0) nb.order = b.order + 1;
  else if (b.order > 1) nb.order = 1;
  else return null;
  return out;
}
/** Pull an end atom (one bond) off: {rest, atom}, the atom's index in the old molecule mapped out. Null if it isn't an end. */
export function detach(m, i) {
  var nb = neighbors(m, i);
  if (nb.length !== 1 || m.atoms.length < 2) return null;
  var map = [], rest = { atoms: [], bonds: [] };
  m.atoms.forEach(function(el, k) { if (k !== i) { map[k] = rest.atoms.length; rest.atoms.push(el); } });
  m.bonds.forEach(function(b) { if (b.a !== i && b.b !== i) rest.bonds.push({ a: map[b.a], b: map[b.b], order: b.order }); });
  return { rest: rest, atom: single(m.atoms[i]), map: map };
}

/* ---- names and formulas ---- */
var SUB = "₀₁₂₃₄₅₆₇₈₉";
export function subscript(s) { return String(s).replace(/\d/g, function(d) { return SUB[+d]; }); }
export function counts(m) { var c = {}; m.atoms.forEach(function(el) { c[el] = (c[el] || 0) + 1; }); return c; }
/** Hill order (C, then H, then alphabetical; without carbon, all alphabetical): the key for looking a molecule up. */
export function formula(m) {
  var c = counts(m), keys = Object.keys(c).sort();
  if (c.C) keys = ["C"].concat(c.H ? ["H"] : [], keys.filter(function(k) { return k !== "C" && k !== "H"; }));
  return keys.map(function(k) { return k + (c[k] > 1 ? c[k] : ""); }).join("");
}

/* Known molecules. show: how it's usually written; angle: the angle chemists measured in the real molecule
   (by microwave spectroscopy or electron diffraction), at an atom `at` between neighbours a and b. make: how to build it. */
var mk = function(atoms, bonds) { return { atoms: atoms, bonds: bonds.map(function(b) { return { a: b[0], b: b[1], order: b[2] || 1 }; }) }; };
export var LIBRARY = [
  { f: "H2", name: "hydrogen", show: "H2", icon: "🎈", note: "The lightest gas: the Sun is mostly hydrogen.", make: mk(["H", "H"], [[0, 1]]) },
  { f: "O2", name: "oxygen", show: "O2", icon: "🫁", note: "The oxygen you breathe: two atoms held by a double bond.", make: mk(["O", "O"], [[0, 1, 2]]) },
  { f: "N2", name: "nitrogen", show: "N2", icon: "🌬", note: "78% of the air: a triple bond, one of the strongest there is, so it hardly reacts.", make: mk(["N", "N"], [[0, 1, 3]]) },
  { f: "Cl2", name: "chlorine", show: "Cl2", icon: "🟢", note: "A poisonous green gas; tiny amounts keep swimming pools clean.", make: mk(["Cl", "Cl"], [[0, 1]]) },
  { f: "ClH", name: "hydrogen chloride", show: "HCl", icon: "🧪", note: "Dissolved in water it's hydrochloric acid: the acid in your stomach.", make: mk(["Cl", "H"], [[0, 1]]) },
  { f: "H2O", name: "water", show: "H2O", icon: "💧", angle: { at: "O", a: "H", b: "H", deg: 104.5 }, note: "Bent, not straight: so water molecules are lopsided (polar), and they stick together.", make: mk(["O", "H", "H"], [[0, 1], [0, 2]]) },
  { f: "H2O2", name: "hydrogen peroxide", show: "H2O2", icon: "🫧", angle: { at: "O", a: "H", b: "O", deg: 94.8 }, note: "Used to clean cuts: it fizzes as it breaks down into water and oxygen.", make: mk(["H", "O", "O", "H"], [[0, 1], [1, 2], [2, 3]]) },
  { f: "H3N", name: "ammonia", show: "NH3", icon: "🧴", angle: { at: "N", a: "H", b: "H", deg: 106.7 }, note: "A low pyramid. Plants need it: most fertiliser is made from ammonia.", make: mk(["N", "H", "H", "H"], [[0, 1], [0, 2], [0, 3]]) },
  { f: "CH4", name: "methane", show: "CH4", icon: "🔥", angle: { at: "C", a: "H", b: "H", deg: 109.5 }, note: "Natural gas, for cooking and heating. A perfect tetrahedron.", make: mk(["C", "H", "H", "H", "H"], [[0, 1], [0, 2], [0, 3], [0, 4]]) },
  { f: "CO2", name: "carbon dioxide", show: "CO2", icon: "🫧", angle: { at: "C", a: "O", b: "O", deg: 180 }, note: "Dead straight. You breathe it out; plants breathe it in.", make: mk(["C", "O", "O"], [[0, 1, 2], [0, 2, 2]]) },
  { f: "CHN", name: "hydrogen cyanide", show: "HCN", icon: "☠️", angle: { at: "C", a: "H", b: "N", deg: 180 }, note: "Straight, with a triple bond. A deadly poison (it smells of almonds).", make: mk(["C", "H", "N"], [[0, 1], [0, 2, 3]]) },
  { f: "CH2O", name: "methanal (formaldehyde)", show: "CH2O", icon: "🧫", angle: { at: "C", a: "H", b: "H", deg: 116.5 }, note: "Flat. Used to preserve specimens in museums.", make: mk(["C", "H", "H", "O"], [[0, 1], [0, 2], [0, 3, 2]]) },
  { f: "C2H6", name: "ethane", show: "C2H6", icon: "⛽", angle: { at: "C", a: "H", b: "C", deg: 111.2 }, note: "Two carbons joined by a single bond: each end can spin.", make: mk(["C", "C", "H", "H", "H", "H", "H", "H"], [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [1, 6], [1, 7]]) },
  { f: "C2H4", name: "ethene (ethylene)", show: "C2H4", icon: "🍌", angle: { at: "C", a: "H", b: "C", deg: 121.3 }, note: "Flat, with a double bond that can't twist. Fruit gives it off to ripen: and plastic bags are made from it.", make: mk(["C", "C", "H", "H", "H", "H"], [[0, 1, 2], [0, 2], [0, 3], [1, 4], [1, 5]]) },
  { f: "C2H2", name: "ethyne (acetylene)", show: "C2H2", icon: "🔥", angle: { at: "C", a: "H", b: "C", deg: 180 }, note: "Straight as a rod, with a triple bond. Welders burn it: one of the hottest flames.", make: mk(["C", "C", "H", "H"], [[0, 1, 3], [0, 2], [1, 3]]) },
  { f: "CH4O", name: "methanol", show: "CH3OH", icon: "🧪", angle: { at: "O", a: "C", b: "H", deg: 108.5 }, note: "The simplest alcohol (poisonous to drink).", make: mk(["C", "O", "H", "H", "H", "H"], [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5]]) },
  { f: "C2H6O", name: "ethanol", show: "C2H5OH", icon: "🍷", angle: { at: "O", a: "C", b: "H", deg: 108.5 }, has: "OH", note: "The alcohol in drinks, and in hand gel.", make: mk(["C", "C", "O", "H", "H", "H", "H", "H", "H"], [[0, 1], [1, 2], [0, 3], [0, 4], [0, 5], [1, 6], [1, 7], [2, 8]]) },
  { f: "C2H6O", name: "methoxymethane (dimethyl ether)", show: "CH3OCH3", icon: "🧴", angle: { at: "O", a: "C", b: "C", deg: 111.7 }, note: "The same atoms as ethanol, joined differently: a different substance (an isomer). It's a gas used in spray cans.", make: mk(["C", "O", "C", "H", "H", "H", "H", "H", "H"], [[0, 1], [1, 2], [0, 3], [0, 4], [0, 5], [2, 6], [2, 7], [2, 8]]) },
  { f: "CH3Cl", name: "chloromethane", show: "CH3Cl", icon: "🧪", angle: { at: "C", a: "H", b: "H", deg: 110.5 }, note: "Seaweed and fungi make it naturally.", make: mk(["C", "Cl", "H", "H", "H"], [[0, 1], [0, 2], [0, 3], [0, 4]]) },
  { f: "CH2Cl2", name: "dichloromethane", show: "CH2Cl2", icon: "🧪", angle: { at: "C", a: "Cl", b: "Cl", deg: 112 }, note: "A solvent: it takes the caffeine out of decaf coffee.", make: mk(["C", "Cl", "Cl", "H", "H"], [[0, 1], [0, 2], [0, 3], [0, 4]]) },
  { f: "CHCl3", name: "trichloromethane (chloroform)", show: "CHCl3", icon: "😴", angle: { at: "C", a: "Cl", b: "Cl", deg: 111.3 }, note: "Once used to put patients to sleep for operations.", make: mk(["C", "Cl", "Cl", "Cl", "H"], [[0, 1], [0, 2], [0, 3], [0, 4]]) },
  { f: "CCl4", name: "tetrachloromethane", show: "CCl4", icon: "🧯", angle: { at: "C", a: "Cl", b: "Cl", deg: 109.5 }, note: "Once used in fire extinguishers; banned because it harms the ozone layer.", make: mk(["C", "Cl", "Cl", "Cl", "Cl"], [[0, 1], [0, 2], [0, 3], [0, 4]]) },
  { f: "H4N2", name: "hydrazine", show: "N2H4", icon: "🚀", angle: { at: "N", a: "H", b: "H", deg: 106 }, note: "Rocket fuel: spacecraft steer with it.", make: mk(["N", "N", "H", "H", "H", "H"], [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5]]) },
  { f: "CH5N", name: "methylamine", show: "CH3NH2", icon: "🐟", angle: { at: "N", a: "H", b: "H", deg: 105.9 }, note: "Part of the smell of fish.", make: mk(["C", "N", "H", "H", "H", "H", "H"], [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [1, 6]]) },
  { f: "C3H8", name: "propane", show: "C3H8", icon: "🏕", angle: { at: "C", a: "C", b: "C", deg: 112 }, note: "Camping-stove and barbecue gas.", make: mk(["C", "C", "C", "H", "H", "H", "H", "H", "H", "H", "H"], [[0, 1], [1, 2], [0, 3], [0, 4], [0, 5], [1, 6], [1, 7], [2, 8], [2, 9], [2, 10]]) },
  { f: "CH2O2", name: "methanoic acid (formic acid)", show: "HCOOH", icon: "🐜", angle: { at: "C", a: "O", b: "O", deg: 125 }, note: "What makes ant bites and nettle stings hurt.", make: mk(["C", "O", "O", "H", "H"], [[0, 1, 2], [0, 2], [0, 3], [2, 4]]) },
  { f: "C2H4O2", name: "ethanoic acid (acetic acid)", show: "CH3COOH", icon: "🥗", has: "OH", angle: { at: "C", a: "O", b: "O", deg: 122 }, note: "The acid in vinegar.", make: mk(["C", "C", "O", "O", "H", "H", "H", "H"], [[0, 1], [1, 2, 2], [1, 3], [0, 4], [0, 5], [0, 6], [3, 7]]) },
  { f: "ClHO", name: "hypochlorous acid", show: "HOCl", icon: "🏊", angle: { at: "O", a: "H", b: "Cl", deg: 103 }, note: "What actually kills germs in a chlorinated pool.", make: mk(["O", "H", "Cl"], [[0, 1], [0, 2]]) },
  { f: "CH4N2O", name: "urea", show: "CO(NH2)2", icon: "🧑‍🔬", angle: { at: "C", a: "N", b: "N", deg: 114.7 }, note: "In 1828 Friedrich Wöhler made urea from non-living chemicals: proof that the molecules of life are ordinary chemistry.", make: mk(["C", "O", "N", "N", "H", "H", "H", "H"], [[0, 1, 2], [0, 2], [0, 3], [2, 4], [2, 5], [3, 6], [3, 7]]) }
];
/* Does some O carry an H (an alcohol or acid)? */
function hasOH(m) { return m.atoms.some(function(el, i) { return el === "O" && neighbors(m, i).some(function(n) { return m.atoms[n.j] === "H"; }); }); }
/** A finished molecule's entry in the library (isomers told apart), or null. */
export function identify(m) {
  if (!complete(m)) return null;
  var f = formula(m), c = LIBRARY.filter(function(e) { return e.f === f; });
  if (c.length > 1) c = c.filter(function(e) { return (e.has === "OH") === hasOH(m); });
  return c[0] || null;
}
export function byName(name) {
  var n = String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return LIBRARY.filter(function(e) { return e.name.toLowerCase().replace(/[^a-z0-9]/g, "") === n || e.f.toLowerCase() === n || e.show.toLowerCase() === n || e.name.toLowerCase().split(" ")[0] === n; })[0] || null;
}

/* ---- shape: VSEPR ---- */
/* Electron domains around an atom: bonded neighbours (a double or triple bond counts once), lone pairs. */
export var SHAPES = {
  "2-0": { name: "linear (straight)", angle: 180 },
  "3-0": { name: "trigonal planar (a flat triangle)", angle: 120 },
  "2-1": { name: "bent", angle: 118 },
  "4-0": { name: "tetrahedral", angle: 109.5 },
  "3-1": { name: "trigonal pyramidal (a low pyramid)", angle: 107 },
  "2-2": { name: "bent", angle: 104.5 }
};
/** The shape around atom i: n bonded neighbours, lp lone pairs, the shape and its model angle (null for an end atom). */
export function shapeAt(m, i) {
  var n = neighbors(m, i).length, lp = lonePairs(m.atoms[i]), s = SHAPES[n + "-" + lp];
  return { n: n, lp: lp, domains: n + lp, name: s ? s.name : n <= 1 ? "end atom" : "?", angle: s ? s.angle : null };
}

/* ---- 3D layout ---- */
var V = {
  add: function(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; },
  sub: function(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; },
  mul: function(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; },
  dot: function(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; },
  cross: function(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; },
  len: function(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); },
  norm: function(a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
};
export var vec = V;
/* Rotate v about unit axis k by angle t (Rodrigues). */
function rotAxis(v, k, t) {
  var c = Math.cos(t), s = Math.sin(t);
  return V.add(V.add(V.mul(v, c), V.mul(V.cross(k, v), s)), V.mul(k, V.dot(k, v) * (1 - c)));
}
/* The rotation taking unit a to unit b, applied to v. */
function rotTo(v, a, b) {
  var c = V.dot(a, b), ax = V.cross(a, b), s = V.len(ax);
  if (s < 1e-9) {
    if (c > 0) return v;
    var p = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    return rotAxis(v, V.norm(V.cross(a, p)), Math.PI);
  }
  return rotAxis(v, V.mul(ax, 1 / s), Math.atan2(s, c));
}
var RAD = Math.PI / 180;
/**
 * Unit directions for nb bond domains and lp lone pairs (bonds first), with
 * the angle between bonds from the shape table: 2 → straight; 3 → a flat
 * triangle; 4 → a tetrahedron. Lone pairs take more room, so bonds squeeze.
 */
export function directions(nb, lp) {
  var sn = nb + lp, key = nb + "-" + lp, th = (SHAPES[key] ? SHAPES[key].angle : sn === 4 ? 109.47 : sn === 3 ? 120 : 180) * RAD;
  var x = [1, 0, 0];
  if (sn <= 1) return nb ? [x] : lp ? [x] : [];
  if (sn === 2) return [x, [-1, 0, 0]];
  if (sn === 3) {
    if (nb === 3) return [0, 120, 240].map(function(a) { return [Math.cos(a * RAD), Math.sin(a * RAD), 0]; });
    if (nb === 2) return [[Math.cos(th / 2), Math.sin(th / 2), 0], [Math.cos(th / 2), -Math.sin(th / 2), 0], [-1, 0, 0]];
    return [x, [Math.cos(120 * RAD), Math.sin(120 * RAD), 0], [Math.cos(240 * RAD), Math.sin(240 * RAD), 0]];
  }
  // Four domains.
  if (nb === 4 || nb === 1 || nb === 0) {
    var T = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(V.norm);
    return T;
  }
  if (nb === 3) {
    // Three bonds around the +x axis, leaning away from the lone pair at −x.
    var cp = Math.sqrt(Math.max(0, (Math.cos(th) + 0.5) / 1.5)), sp = Math.sqrt(1 - cp * cp);
    return [0, 120, 240].map(function(a) { return [cp, sp * Math.cos(a * RAD), sp * Math.sin(a * RAD)]; }).concat([[-1, 0, 0]]);
  }
  // Two bonds in the xy plane, two lone pairs in the xz plane behind.
  var lpA = 54.75 * RAD;
  return [[Math.cos(th / 2), Math.sin(th / 2), 0], [Math.cos(th / 2), -Math.sin(th / 2), 0], [-Math.cos(lpA), 0, Math.sin(lpA)], [-Math.cos(lpA), 0, -Math.sin(lpA)]];
}
/** Bond length (Å): the two covalent radii, shorter for double and triple bonds. */
export function bondLength(a, b, order) { return (ELEMENTS[a].r + ELEMENTS[b].r) * (order === 3 ? 0.79 : order === 2 ? 0.87 : 1); }

/**
 * 3D positions (Å, centred on the middle), plus for each atom its lone-pair
 * directions and its empty bond slots (where the next atom would go).
 * Atoms that aren't finished are laid out as if their missing bonds were
 * there, so a lonely carbon already shows its four tetrahedral slots.
 */
export function layout(m) {
  var N = m.atoms.length, pos = [], lps = [], slots = [], seen = [];
  if (!N) return { pos: [], lps: [], slots: [] };
  var deg = m.atoms.map(function(_, i) { return neighbors(m, i).length; });
  var root = 0;
  deg.forEach(function(d, i) { if (d > deg[root]) root = i; });
  var place = function(i, parent, toParent) {
    var nbs = neighbors(m, i), fr = free(m, i), nb = nbs.length + fr, lp = lonePairs(m.atoms[i]);
    var D = directions(nb, lp);
    if (toParent) {
      D = D.map(function(v) { return rotTo(v, D[0], toParent); });
      // A flat atom on a double bond lines up with the flat atom across it (ethene is flat, not twisted).
      var pp = parent, pn = pp.plane;
      if (pn && nb + lp === 3 && D.length >= 3) {
        var mine = V.norm(V.cross(D[0], D[1])), ax = toParent;
        var t = Math.atan2(V.dot(V.cross(mine, pn), ax), V.dot(mine, pn));
        D = D.map(function(v) { return rotAxis(v, ax, t); });
      }
    }
    var me = { plane: nb + lp === 3 && D.length >= 3 ? V.norm(V.cross(D[0], D[1])) : null };
    seen[i] = true;
    var k = toParent ? 1 : 0, kids = [];
    nbs.forEach(function(n) {
      if (parent && n.j === parent.i) return;
      kids.push({ j: n.j, order: n.order, dir: D[k++] });
    });
    var sl = [];
    for (var f = 0; f < fr; f++) sl.push(D[k++]);
    slots[i] = sl;
    lps[i] = D.slice(nb, nb + lp);
    kids.forEach(function(c) {
      if (seen[c.j]) return;
      pos[c.j] = V.add(pos[i], V.mul(c.dir, bondLength(m.atoms[i], m.atoms[c.j], c.order)));
      place(c.j, { i: i, plane: me.plane }, V.mul(c.dir, -1));
    });
  };
  pos[root] = [0, 0, 0];
  place(root, null, null);
  // Pieces not joined (shouldn't happen): side by side.
  for (var i = 0; i < N; i++) if (!seen[i]) { pos[i] = [2 * i, 0, 0]; place(i, null, null); }
  var c = [0, 0, 0];
  pos.forEach(function(p) { c = V.add(c, p); });
  c = V.mul(c, 1 / N);
  return { pos: pos.map(function(p) { return V.sub(p, c); }), lps: lps, slots: slots };
}
/** The angle (degrees) at atom i between atoms j and k. */
export function angle(pos, i, j, k) {
  var a = V.norm(V.sub(pos[j], pos[i])), b = V.norm(V.sub(pos[k], pos[i]));
  return Math.acos(Math.max(-1, Math.min(1, V.dot(a, b)))) / RAD;
}
/**
 * The molecule's key angle: the one chemists measured (from the library), or
 * else at the atom with the most neighbours. {i, j, k, model, real, shape} or null.
 */
export function keyAngle(m, pos) {
  pos = pos || layout(m).pos;
  var e = identify(m), pick = null;
  if (e && e.angle) {
    m.atoms.forEach(function(el, i) {
      if (pick || el !== e.angle.at) return;
      var nb = neighbors(m, i), ja = nb.filter(function(n) { return m.atoms[n.j] === e.angle.a; })[0];
      var jb = ja && nb.filter(function(n) { return n.j !== ja.j && m.atoms[n.j] === e.angle.b; })[0];
      if (ja && jb) pick = { i: i, j: ja.j, k: jb.j };
    });
  }
  if (!pick) {
    var best = -1;
    m.atoms.forEach(function(_, i) { var nb = neighbors(m, i); if (nb.length >= 2 && nb.length > best) { best = nb.length; pick = { i: i, j: nb[0].j, k: nb[1].j }; } });
  }
  if (!pick) return null;
  pick.model = angle(pos, pick.i, pick.j, pick.k);
  pick.real = e && e.angle ? e.angle.deg : null;
  pick.shape = shapeAt(m, pick.i);
  return pick;
}
/* "H–O–H" for an angle. */
export function angleName(m, a) { return a ? m.atoms[a.j] + "–" + m.atoms[a.i] + "–" + m.atoms[a.k] : ""; }
/** The bond order between the two carbons (or the first two heavy atoms), for the double-bond investigation. */
export function ccOrder(m) {
  var b = m.bonds.filter(function(b) { return m.atoms[b.a] !== "H" && m.atoms[b.b] !== "H"; })[0];
  return b ? b.order : 0;
}
