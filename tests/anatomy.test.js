import { test, assert, near } from "./harness.js";
import { POSE, PARTS, INFO, bodyShapes, keep, tube, tapPoint, handBones, hitTest, anchor, jointAngle, elbowAngles, torsoFrame, headFrame, toScreen, toFrame, missing, guidePose, guideHand, region, smoothLandmarks } from "../core/anatomy.js";

const W = 800, H = 900;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const pt = (lm, i) => [lm[i].x, lm[i].y];
const find = (items, id) => items.filter((it) => it.id === id)[0];

test("anatomy: the heart is on the person's own left, mirrored or not", () => {
  [true, false].forEach((mir) => {
    const lm = guidePose(W, H, mir), heart = find(bodyShapes("chest", "organs", lm, null), "leftVentricle");
    const c = anchor(heart);
    assert(dist(c, pt(lm, POSE.lSh)) < dist(c, pt(lm, POSE.rSh)), "heart nearer the left shoulder (" + (mir ? "selfie" : "back camera") + ")");
    const liver = anchor(find(bodyShapes("belly", "organs", lm, null), "liverRight"));
    assert(dist(liver, pt(lm, POSE.rSh)) < dist(liver, pt(lm, POSE.lSh)), "liver on the right");
  });
});

test("anatomy: frames", () => {
  const lm = guidePose(W, H, true), f = torsoFrame(lm);
  const L = toScreen(f, [0.5, 0]), R = toScreen(f, [-0.5, 0]);
  near(dist(L, pt(lm, POSE.lSh)), 0, 1e-9, "x = +½ is the left shoulder");
  near(dist(R, pt(lm, POSE.rSh)), 0, 1e-9, "x = −½ is the right shoulder");
  const hips = [(lm[23].x + lm[24].x) / 2, (lm[23].y + lm[24].y) / 2];
  near(dist(toScreen(f, [0, 1]), hips), 0, 1e-9, "y = 1 between the hips");
  const q = toFrame(f, [123, 456]), back = toScreen(f, q);
  near(dist(back, [123, 456]), 0, 1e-9, "toFrame undoes toScreen");
  assert(!f.guessed, "hips seen");
  const noHips = lm.map((p, i) => i === 23 || i === 24 ? { x: p.x, y: p.y, v: 0 } : p), g = torsoFrame(noHips);
  assert(g.guessed && Math.abs(Math.hypot(g.ey[0], g.ey[1]) / Math.hypot(g.ex[0], g.ex[1]) - 1.3) < 1e-9 && g.ey[1] > 0, "hips out of view: guessed 1.3 shoulder-widths down");
  const h = headFrame(lm);
  assert(h.ey[1] > 0, "the head frame points down, toward the shoulders");
});

test("anatomy: 27 bones in a hand", () => {
  const b = handBones(guideHand(W, H));
  assert(b.length === 27, "27 bones, got " + b.length);
  const n = (k) => b.filter((x) => x.info === k).length;
  assert(n("carpals") === 8 && n("metacarpals") === 5 && n("phalanges") === 14, "8 wrist, 5 palm, 14 finger bones");
  assert(b.filter((x) => /Thumb/.test(x.name) && x.info === "phalanges").length === 2, "the thumb has 2 phalanges");
  assert(new Set(b.map((x) => x.id)).size === 27, "each bone has its own id");
  const items = bodyShapes("hand", "skeleton", null, guideHand(W, H));
  assert(items.filter((it) => it.count).length === 27, "27 counted bones drawn");
});

test("anatomy: every part, both views, draws finite shapes with known names", () => {
  const lm = guidePose(W, H, true), hand = guideHand(W, H);
  PARTS.forEach((p) => ["organs", "skeleton"].forEach((v) => {
    const items = bodyShapes(p.id, v, lm, hand, { t: 0.3 });
    assert(items.length >= 3, p.id + " " + v + ": " + items.length + " items");
    items.forEach((it) => {
      assert(INFO[it.info], it.id + " has info");
      assert(!it.group || INFO[it.group], it.id + ": its organ " + it.group + " has info");
      const pts = [].concat(...it.polys, ...it.lines.map((l) => l.pts));
      assert(pts.length && pts.every((q) => isFinite(q[0]) && isFinite(q[1])), it.id + " finite");
    });
    assert(missing(p.id, lm, hand) === null, p.id + " sees everything it needs");
  }));
  assert(/hand/.test(missing("hand", lm, null)), "no hand: asks for one");
  assert(missing("chest", null, null), "no body: asks to stand back");
  assert(region("chest", lm, null)[0].length > 10 && region("hand", lm, hand)[0].length > 10 && region("arm", lm, null).length === 2 && region("leg", lm, null).length === 2, "areas to darken: one round the chest or hand, one per arm or leg");
});

test("anatomy: tapping finds the right thing", () => {
  const lm = guidePose(W, H, true);
  const chest = bodyShapes("chest", "organs", lm, null);
  ["leftVentricle", "rightVentricle", "rightAtrium", "leftAtrium"].forEach((k) => assert(hitTest(chest, anchor(find(chest, k))).id === k, "tap the " + k));
  ["lungUpperR", "lungMiddleR", "lungLowerR", "lungUpperL", "lungLowerL"].forEach((k) => assert(hitTest(chest, tapPoint(chest, find(chest, k))).id === k, "tap the lobe " + k));
  assert(hitTest(chest, [5, 5]) === null, "tap the corner: nothing");
  const belly = bodyShapes("belly", "organs", lm, null);
  assert(hitTest(belly, anchor(find(belly, "gallbladder")) || toScreen(torsoFrame(lm), [-0.15, 0.68])).id === "gallbladder", "the small gallbladder wins over the liver");
  const leg = bodyShapes("leg", "skeleton", lm, null), fem = find(leg, "femurL");
  const thigh = [(lm[POSE.lHip].x + lm[POSE.lKnee].x) / 2, (lm[POSE.lHip].y + lm[POSE.lKnee].y) / 2];
  assert(fem && hitTest(leg, thigh).info === "femur", "tap the thigh bone");
});

test("anatomy: organs are drawn as their parts", () => {
  const lm = guidePose(W, H, true), parts = (part, group) => bodyShapes(part, "organs", lm, null).filter((it) => it.group === group).map((it) => it.info);
  const has = (list, want, what) => want.forEach((k) => assert(list.indexOf(k) >= 0, what + ": " + k));
  has(parts("head", "brain"), ["frontalLobe", "parietalLobe", "temporalLobe", "corpusCallosum", "cerebellum", "midbrain", "pons", "medulla", "pituitary"], "brain");
  has(parts("chest", "heart"), ["rightAtrium", "rightVentricle", "leftAtrium", "leftVentricle", "aorta", "pulmonaryArtery", "venaCava"], "heart");
  has(parts("chest", "lungs"), ["lungUpperR", "lungMiddleR", "lungLowerR", "lungUpperL", "lungLowerL", "bronchi"], "lungs");
  has(parts("belly", "stomach"), ["stomachFundus", "stomachBody", "stomachAntrum", "pylorus"], "stomach");
  has(parts("belly", "smallIntestine"), ["duodenum", "jejunum", "ileum"], "small intestine");
  has(parts("belly", "largeIntestine"), ["cecum", "ascendingColon", "transverseColon", "descendingColon", "sigmoidColon", "rectum", "appendix"], "large intestine");
  has(parts("belly", "kidneys"), ["kidney", "renalPelvis", "ureters", "adrenals"], "kidneys");
  has(parts("leg", "quadriceps"), ["rectusFemoris", "vastusLateralis", "vastusMedialis"], "quadriceps");
  // The brainstem runs top to bottom: midbrain, pons, medulla oblongata, then the spinal cord.
  const head = bodyShapes("head", "organs", lm, null), cy = (k) => anchor(find(head, k))[1];
  assert(cy("midbrain") < cy("pons") && cy("pons") < cy("medulla"), "midbrain above pons above medulla");
  assert(cy("cerebellum") > cy("frontalLobe") && cy("parietalLobe") < cy("frontalLobe"), "cerebellum below the cerebrum, parietal lobe on top");
  ["frontalLobe", "cerebellum", "midbrain", "pons", "medulla", "pituitary", "opticNerve"].forEach((k) => assert(hitTest(head, tapPoint(head, find(head, k))).info === k, "tap the " + k));
  // Every name's dot taps the thing it names, except a few parts hidden behind others (reached from the card's list of parts).
  const hidden = ["renalPelvis", "ureters", "pancreasTail"];
  PARTS.forEach((p) => ["organs", "skeleton"].forEach((v) => {
    const items = bodyShapes(p.id, v, lm, guideHand(W, H), { t: 0.3 });
    items.forEach((it) => { if (it.faint || it.count || hidden.indexOf(it.info) >= 0) return; const h = hitTest(items, tapPoint(items, it)); assert(h && h.info === it.info, p.id + " " + v + ": the dot for " + it.id + " taps " + (h ? h.id : "nothing")); });
  }));
  // The lobes of a lung add up to the whole lung.
  const sq = [[0, 0], [2, 0], [2, 2], [0, 2]], area = (p) => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0) / 2);
  const a = keep(sq, [0, 0.5], [2, 1.5], [0, 2]), b = keep(sq, [0, 0.5], [2, 1.5], [2, 0]);
  near(area(a) + area(b), 4, 1e-9, "two halves make the whole"); near(area(a), 2, 1e-9, "cut through the middle: half each");
  const t = tube([[0, 0], [10, 0]], 2, 0, 1, false);
  near(area(t), 20, 0.5, "a straight tube 10 long, 2 wide");
});

test("anatomy: elbow angle", () => {
  near(jointAngle([0, 0], [0, 1], [0, 2]), 180, 1e-9, "straight");
  near(jointAngle([0, 0], [0, 1], [1, 1]), 90, 1e-9, "a right angle");
  const lm = guidePose(W, H, true), a = elbowAngles(lm);
  assert(a.left > 150 && a.right > 150, "the guide stands with straight arms");
  const bent = lm.map((p) => ({ x: p.x, y: p.y, v: 1 }));
  bent[POSE.lWr] = { x: lm[POSE.lSh].x, y: lm[POSE.lEl].y, v: 1 };
  assert(elbowAngles(bent).left < 100, "bent arm");
  const thin = find(bodyShapes("arm", "organs", lm, null), "bicepsL"), fat = find(bodyShapes("arm", "organs", bent, null), "bicepsL");
  const width = (it) => { const xs = it.polys[0].map((q) => q[0]); return Math.max(...xs) - Math.min(...xs); };
  assert(width(fat) > width(thin), "bent: the biceps bulges");
});

test("anatomy: smoothing", () => {
  const a = [{ x: 0, y: 0, v: 1 }], b = [{ x: 10, y: 20, v: 1 }];
  const s = smoothLandmarks(a, b, 0.5);
  near(s[0].x, 5, 1e-12, "half way"); near(s[0].y, 10, 1e-12, "half way");
  assert(smoothLandmarks(null, b, 0.5) === b, "nothing before: take the new one");
});
