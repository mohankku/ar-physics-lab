import { test, assert, near } from "./harness.js";
import { ELEMENTS, single, join, free, complete, cycleBond, detach, formula, subscript, identify, byName, LIBRARY, shapeAt, layout, angle, keyAngle, lonePairs, directions, ccOrder, angleName, vec } from "../core/molecule.js";

/* Build by joining atoms one at a time, as a hand would. */
function water() {
  var m = single("O");
  m = join(m, 0, single("H"), 0).mol;
  return join(m, 0, single("H"), 0).mol;
}

test("molecule: each atom makes its own number of bonds", () => {
  assert(ELEMENTS.H.bonds === 1 && ELEMENTS.O.bonds === 2 && ELEMENTS.N.bonds === 3 && ELEMENTS.C.bonds === 4 && ELEMENTS.Cl.bonds === 1, "H 1, O 2, N 3, C 4, Cl 1");
  ["C", "N", "O", "Cl"].forEach((el) => assert(ELEMENTS[el].bonds === 8 - ELEMENTS[el].outer, el + ": bonds = 8 − outer electrons"));
  assert(lonePairs("C") === 0 && lonePairs("N") === 1 && lonePairs("O") === 2 && lonePairs("Cl") === 3 && lonePairs("H") === 0, "lone pairs: C 0, N 1, O 2, Cl 3");
  const w = water();
  assert(complete(w) && free(w, 0) === 0, "water is finished: oxygen has its two bonds");
  assert(join(w, 0, single("H"), 0) === null, "a full oxygen can't take a third hydrogen");
  assert(!complete(join(single("O"), 0, single("H"), 0).mol), "OH isn't finished");
});

test("molecule: formulas and names", () => {
  const w = water();
  assert(formula(w) === "H2O", "H2O: " + formula(w));
  assert(subscript("H2O") === "H₂O", "subscripts");
  assert(identify(w).name === "water", "water");
  LIBRARY.forEach((e) => {
    assert(complete(e.make), e.name + " is finished");
    assert(formula(e.make) === e.f, e.name + ": " + formula(e.make) + " = " + e.f);
    assert(identify(e.make) === e, e.name + " is recognised");
  });
  const eth = LIBRARY.filter((e) => e.f === "C2H6O");
  assert(identify(eth[0].make).name === "ethanol" && /ether/.test(identify(eth[1].make).name), "isomers told apart: ethanol and dimethyl ether");
  assert(byName("Water") && byName("methane").f === "CH4" && byName("NH3").name === "ammonia" && byName("ethene").f === "C2H4", "found by name or formula");
  assert(identify(join(single("H"), 0, single("O"), 0).mol) === null, "an unfinished one has no name");
});

test("molecule: double and triple bonds, and pulling atoms off", () => {
  let o2 = join(single("O"), 0, single("O"), 0).mol;
  assert(!complete(o2), "O–O: not finished");
  o2 = cycleBond(o2, 0);
  assert(o2.bonds[0].order === 2 && complete(o2) && identify(o2).name === "oxygen", "O=O: oxygen");
  const back = cycleBond(o2, 0);
  assert(back.bonds[0].order === 1, "full: tapping again goes back to single");
  let n2 = join(single("N"), 0, single("N"), 0).mol;
  n2 = cycleBond(cycleBond(n2, 0), 0);
  assert(n2.bonds[0].order === 3 && identify(n2).name === "nitrogen", "N≡N");
  assert(cycleBond(join(single("H"), 0, single("H"), 0).mol, 0) === null, "H–H can't be double");
  const d = detach(water(), 2);
  assert(d && formula(d.rest) === "HO" && d.atom.atoms[0] === "H", "pull an H off water: OH and H");
  assert(detach(water(), 0) === null, "the middle atom isn't an end");
});

test("molecule: shapes from electron pairs (VSEPR)", () => {
  const A = (name) => { const m = byName(name).make; return keyAngle(m, layout(m).pos); };
  near(A("methane").model, 109.47, 0.1, "methane: tetrahedral 109.5°");
  near(A("ammonia").model, 107, 0.1, "ammonia: 107°");
  near(A("water").model, 104.5, 0.1, "water: 104.5°");
  near(A("carbon dioxide").model, 180, 0.01, "CO2: straight");
  near(A("ethyne").model, 180, 0.01, "ethyne: straight");
  near(A("ethene").model, 120, 0.1, "ethene: 120°");
  near(A("ethane").model, 109.47, 0.1, "ethane: 109.5°");
  assert(A("water").real === 104.5 && A("ammonia").real === 106.7, "the measured angles");
  assert(shapeAt(byName("water").make, 0).name === "bent" && /pyramid/.test(shapeAt(byName("ammonia").make, 0).name) && shapeAt(byName("methane").make, 0).name === "tetrahedral", "shape names");
  assert(angleName(byName("water").make, A("water")) === "H–O–H", "H–O–H");
  assert(ccOrder(byName("ethene").make) === 2 && ccOrder(byName("ethyne").make) === 3, "the bond between the carbons");
});

test("molecule: the 3D layout", () => {
  const m = byName("ethene").make, L = layout(m);
  // Ethene is flat: all six atoms in one plane.
  const n = vec.norm(vec.cross(vec.sub(L.pos[1], L.pos[0]), vec.sub(L.pos[2], L.pos[0])));
  L.pos.forEach((p, i) => near(vec.dot(vec.sub(p, L.pos[0]), n), 0, 1e-6, "ethene atom " + i + " in the plane"));
  near(vec.len(vec.sub(L.pos[0], L.pos[1])), 1.52 * 0.87, 1e-9, "C=C shorter than C–C");
  const c = layout(single("C"));
  assert(c.slots[0].length === 4, "a lone carbon shows four bond slots");
  near(angle([[0, 0, 0]].concat(c.slots[0]), 0, 1, 2), 109.47, 0.01, "…pointing to the corners of a tetrahedron");
  const oh = layout(join(single("O"), 0, single("H"), 0).mol);
  assert(oh.slots[0].length === 1 && oh.lps[0].length === 2, "OH: one slot left, two lone pairs");
  directions(4, 0).forEach((v) => near(vec.len(v), 1, 1e-9, "unit directions"));
  const w = layout(water());
  let cx = 0; w.pos.forEach((p) => cx += p[0]);
  near(cx, 0, 1e-9, "centred");
});
