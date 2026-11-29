/**
 * Inside your body: where the organs and bones are, drawn over a person in
 * the camera picture. The body tracker gives landmarks (MediaPipe Pose: 33
 * points; MediaPipe Hands: 21 points) in screen pixels. From them we build
 * frames that move and turn with the body, and place each organ or bone in
 * its frame:
 *   torso: origin between the shoulder joints; x from the right shoulder
 *     (−½) to the left one (+½); y down, 1 at the hip joints. So +x is
 *     always the person's own left (the heart side), mirrored or not.
 *   head: origin between the ears; x from the right ear (−½) to the left
 *     (+½); y down toward the shoulders, the same length as x.
 *   limbs: bones and muscles run between the joints themselves.
 * Positions are a typical adult's, scaled to you: close, not exact.
 * Output: items to draw, each {id, info, name, kind, fill, alpha, polys,
 * lines, label, group}, in screen pixels. An organ is drawn as its parts
 * (the brain as its lobes, cerebellum and brainstem; the heart as its four
 * chambers and vessels), each its own item with `group` naming the organ.
 * No DOM.
 * @module core/anatomy
 */

/* ---------- landmarks ---------- */
export var POSE = {
  nose: 0, lEye: 2, rEye: 5, lEar: 7, rEar: 8, mouthL: 9, mouthR: 10,
  lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lPinky: 17, rPinky: 18, lIndex: 19, rIndex: 20, lThumb: 21, rThumb: 22,
  lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnk: 27, rAnk: 28, lHeel: 29, rHeel: 30, lToe: 31, rToe: 32
};
export var HAND = { wrist: 0, thumb: [1, 2, 3, 4], index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20] };

export var PARTS = [
  { id: "head", icon: "🧠", name: "Head" },
  { id: "chest", icon: "🫁", name: "Chest" },
  { id: "belly", icon: "🍽️", name: "Belly" },
  { id: "arm", icon: "💪", name: "Arm" },
  { id: "hand", icon: "✋", name: "Hand" },
  { id: "leg", icon: "🦵", name: "Leg" }
];
/* What the "organs" view shows in each part (the limbs have no organs: their muscles, blood vessels and nerves). */
export var INSIDE = { head: "organs", chest: "organs", belly: "organs", arm: "muscles, blood vessels, nerves", hand: "tendons, blood vessels, nerves", leg: "muscles, blood vessels, nerves" };

/* ---------- small vector maths (points are [x, y]) ---------- */
function add(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
function mul(a, k) { return [a[0] * k, a[1] * k]; }
function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
function len(a) { return Math.hypot(a[0], a[1]); }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1]; }
function perp(a) { return [-a[1], a[0]]; }
function unit(a) { var l = len(a) || 1; return [a[0] / l, a[1] / l]; }
export var vec = { add: add, sub: sub, mul: mul, mid: mid, lerp: lerp, len: len, dot: dot, perp: perp, unit: unit };

/* A frame: origin o, axes ex, ey (pixels per unit). */
export function frame(o, ex, ey) { return { o: o, ex: ex, ey: ey }; }
export function toScreen(f, p) { return [f.o[0] + f.ex[0] * p[0] + f.ey[0] * p[1], f.o[1] + f.ex[1] * p[0] + f.ey[1] * p[1]]; }
export function toFrame(f, q) {
  var d = sub(q, f.o), det = f.ex[0] * f.ey[1] - f.ex[1] * f.ey[0];
  if (Math.abs(det) < 1e-9) return [0, 0];
  return [(d[0] * f.ey[1] - d[1] * f.ey[0]) / det, (f.ex[0] * d[1] - f.ex[1] * d[0]) / det];
}
/* A unit-length perpendicular to `a`, scaled to |a|, turned to point the same way as `toward`. */
function perpToward(a, toward) { var p = perp(a); return dot(p, toward) < 0 ? mul(p, -1) : p; }

/* ---------- shapes ---------- */
/* A closed Catmull–Rom curve through the points, n samples per span. */
export function smoothClosed(pts, n) {
  n = n || 6;
  var out = [], N = pts.length;
  for (var i = 0; i < N; i++) {
    var p0 = pts[(i - 1 + N) % N], p1 = pts[i], p2 = pts[(i + 1) % N], p3 = pts[(i + 2) % N];
    for (var k = 0; k < n; k++) {
      var t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(function(j) {
        return 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      }));
    }
  }
  return out;
}
/* An open Catmull–Rom curve (ends included). */
export function smoothOpen(pts, n) {
  n = n || 6;
  if (pts.length < 3) return pts.slice();
  var ext = [pts[0]].concat(pts).concat([pts[pts.length - 1]]), out = [];
  for (var i = 1; i < ext.length - 2; i++) {
    var p0 = ext[i - 1], p1 = ext[i], p2 = ext[i + 1], p3 = ext[i + 2];
    for (var k = 0; k < n; k++) {
      var t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(function(j) {
        return 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      }));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
export function ellipse(c, rx, ry, n, rot) {
  n = n || 24; rot = rot || 0;
  var out = [], cr = Math.cos(rot), sr = Math.sin(rot);
  for (var i = 0; i < n; i++) {
    var a = i / n * Math.PI * 2, x = rx * Math.cos(a), y = ry * Math.sin(a);
    out.push([c[0] + x * cr - y * sr, c[1] + x * sr + y * cr]);
  }
  return out;
}
function mirrorX(pts) { return pts.map(function(p) { return [-p[0], p[1]]; }); }
function mapAll(f, pts) { return pts.map(function(p) { return toScreen(f, p); }); }
/* A circle in a frame, as screen points (an ellipse when the frame is squashed). */
function fEllipse(f, c, rx, ry, n, rot) { return mapAll(f, ellipse(c, rx, ry, n, rot)); }

/* A bone between two joints: a shaft and a knob at each end. w = shaft width (px). */
export function bone(a, b, w, knob) {
  var d = sub(b, a), L = len(d);
  if (L < 1e-6) return [ellipse(a, w, w, 12)];
  var u = mul(d, 1 / L), n = perp(u), h = w / 2, k = (knob || 1.6) * h;
  var shaft = [add(a, mul(n, h)), add(b, mul(n, h)), add(b, mul(n, -h)), add(a, mul(n, -h))];
  var ends = [];
  [[a, 1], [b, -1]].forEach(function(e) {
    var c = add(e[0], mul(u, e[1] * k * 0.35));
    ends.push(ellipse(add(c, mul(n, k * 0.45)), k * 0.62, k * 0.62, 14));
    ends.push(ellipse(add(c, mul(n, -k * 0.45)), k * 0.62, k * 0.62, 14));
  });
  return [shaft].concat(ends);
}
/* A spindle (a muscle) along a→b from t0 to t1, widest w (px) in the middle, shifted sideways by s (px). */
export function spindle(a, b, t0, t1, w, s, bulge) {
  var d = sub(b, a), n = unit(perp(d)), out = [], N = 14;
  s = s || 0;
  for (var i = 0; i <= N; i++) {
    var t = t0 + (t1 - t0) * i / N, prof = Math.pow(Math.sin(Math.PI * i / N), bulge || 0.8);
    out.push(add(add(a, mul(d, t)), mul(n, s + w / 2 * prof)));
  }
  for (var j = N; j >= 0; j--) {
    var t2 = t0 + (t1 - t0) * j / N, prof2 = Math.pow(Math.sin(Math.PI * j / N), bulge || 0.8);
    out.push(add(add(a, mul(d, t2)), mul(n, s - w / 2 * prof2)));
  }
  return out;
}
/* A point along a→b at t, moved sideways by s px (to the left of a→b in screen terms). */
function along(a, b, t, s) { var d = sub(b, a); return add(add(a, mul(d, t)), mul(unit(perp(d)), s || 0)); }

/* The part of a polygon on one side of the line through a and b: the side
 * the point q is on. Used to split an organ's outline into its parts (the
 * lobes of a lung or the brain, the chambers of the heart). */
export function keep(poly, a, b, q) {
  var d = sub(b, a), side = function(p) { return d[0] * (p[1] - a[1]) - d[1] * (p[0] - a[0]); }, sq = side(q) >= 0 ? 1 : -1, out = [];
  for (var i = 0; i < poly.length; i++) {
    var p1 = poly[i], p2 = poly[(i + 1) % poly.length], s1 = side(p1) * sq, s2 = side(p2) * sq;
    if (s1 >= 0) out.push(p1);
    if ((s1 >= 0) !== (s2 >= 0)) out.push(lerp(p1, p2, s1 / (s1 - s2)));
  }
  return out;
}
/* Widths along a tube: knots [[t, width], …], t from 0 to 1. */
function profile(knots) {
  return function(t) {
    for (var i = 1; i < knots.length; i++) if (t <= knots[i][0]) { var a = knots[i - 1], b = knots[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / ((b[0] - a[0]) || 1); }
    return knots[knots.length - 1][1];
  };
}
/* The outline of a tube round a smooth centre line, from t0 to t1 of its
 * length (0 to 1), w wide (a number or a function of t). caps: true, "start"
 * or "end" rounds those ends. Cut one tube into pieces to name its parts (the
 * stomach, the brainstem, the pancreas). */
export function tube(pts, w, t0, t1, caps) {
  var c = pts.length > 2 ? smoothOpen(pts, 8) : pts.slice(), S = [0];
  for (var i = 1; i < c.length; i++) S.push(S[i - 1] + len(sub(c[i], c[i - 1])));
  var T = S[S.length - 1] || 1, W = typeof w === "function" ? w : function() { return w; };
  var at = function(t) {
    var s = t * T, j = 1;
    while (j < c.length - 1 && S[j] < s) j++;
    var k = (s - S[j - 1]) / ((S[j] - S[j - 1]) || 1);
    return { p: lerp(c[j - 1], c[j], Math.max(0, Math.min(1, k))), d: unit(sub(c[j], c[j - 1])) };
  };
  var N = 20, L = [], R = [];
  for (var n = 0; n <= N; n++) {
    var t = t0 + (t1 - t0) * n / N, q = at(t), nv = perp(q.d), h = W(t) / 2;
    L.push(add(q.p, mul(nv, h))); R.push(add(q.p, mul(nv, -h)));
  }
  var cap = function(t, sgn) {
    var q = at(t), nv = perp(q.d), h = W(t) / 2, out = [];
    for (var a = 1; a < 8; a++) { var ang = a / 8 * Math.PI; out.push(add(q.p, add(mul(nv, sgn * h * Math.cos(ang)), mul(q.d, sgn * h * Math.sin(ang))))); }
    return out;
  };
  var out = L.slice();
  if (caps === true || caps === "end") out = out.concat(cap(t1, 1));
  out = out.concat(R.reverse());
  if (caps === true || caps === "start") out = out.concat(cap(t0, -1));
  return out;
}
/* The runs of a line that lie inside a polygon (to draw folds only inside the lobe they belong to). */
function within(pts, poly) {
  var out = [], run = [];
  pts.forEach(function(p) { if (inPoly(p, poly)) run.push(p); else { if (run.length > 1) out.push(run); run = []; } });
  if (run.length > 1) out.push(run);
  return out;
}

/* ---------- what each thing is ----------
 * name: the full name (on the info card); short: a shorter one for the name tags, where the organ is clear. */
export var INFO = {
  // chest
  lungs: { name: "Lungs", kind: "organ", what: "You breathe air into them; oxygen passes into your blood and carbon dioxide comes out.", fact: "The left lung is a bit smaller, to leave room for the heart. Spread out, their inside would cover about a third of a tennis court." },
  trachea: { name: "Windpipe (trachea)", kind: "organ", what: "The tube that carries air from your throat down to your lungs, where it splits in two.", fact: "Rings of cartilage keep it open. Feel them at the front of your neck." },
  aorta: { name: "Aorta", kind: "vessel", what: "The biggest artery: it carries blood out of the heart to the whole body.", fact: "It's about as wide as a garden hose." },
  diaphragm: { name: "Diaphragm", kind: "muscle", what: "A dome-shaped muscle under your lungs. It pulls down to breathe in.", fact: "Hiccups are your diaphragm twitching." },
  thyroid: { name: "Thyroid gland", kind: "gland", what: "A butterfly-shaped gland in your neck. Its hormones set how fast your body uses energy.", fact: "It sits just below your Adam's apple." },
  // belly
  gallbladder: { name: "Gallbladder", kind: "organ", what: "A small bag under the liver that stores bile, and squeezes it down the bile duct into the duodenum when you eat.", fact: "You can live without it: the liver then sends bile straight to the gut." },
  spleen: { name: "Spleen", kind: "organ", what: "Filters your blood, removes old red blood cells and helps fight infections.", fact: "It sits behind your stomach on the left. You can live without it." },
  smallIntestine: { name: "Small intestine", kind: "organ", what: "A long, coiled tube where most of your food is digested and taken into your blood.", fact: "It's about 3 to 6 metres long, folded up to fit." },
  largeIntestine: { name: "Large intestine", kind: "organ", what: "Takes water back from what's left of your food, and turns it into poo.", fact: "About 1.5 m long, and home to trillions of helpful bacteria." },
  appendix: { name: "Appendix", kind: "organ", what: "A small pouch at the start of the large intestine.", fact: "It may store good gut bacteria. If it gets infected, doctors take it out." },
  bladder: { name: "Bladder", kind: "organ", what: "A stretchy bag that stores urine until you go to the toilet.", fact: "It holds about 400 to 600 mL." },
  // head
  eyes: { name: "Eyeball", kind: "organ", what: "A ball about 2.4 cm across. The white (sclera) is its tough coat; light comes in through the clear cornea and the pupil, and the lens behind them makes a picture on the retina at the back.", fact: "The picture on your retina is upside down: your brain turns it the right way up. Try it in the lens bench." },
  sinuses: { name: "Sinuses", kind: "organ", what: "Air-filled spaces in the skull bones around your nose.", fact: "They make your skull lighter and your voice ring. With a cold they fill up." },
  tongue: { name: "Tongue", kind: "muscle", what: "A bundle of muscles for tasting, chewing, swallowing and talking.", fact: "It has thousands of taste buds." },
  innerEar: { name: "Inner ear", kind: "organ", what: "Deep inside your skull, behind each ear: the cochlea hears and the semicircular canals sense balance.", fact: "It holds the smallest bone in your body, the stirrup, about 3 mm long." },
  spinalCord: { name: "Spinal cord", kind: "nerve", what: "The thick bundle of nerves that carries messages between your brain and your body, inside your backbone.", fact: "It's about 45 cm long." },
  // bones: head and trunk
  skull: { name: "Skull", kind: "bone", what: "Protects your brain, eyes and ears.", fact: "It's 22 bones joined by wiggly seams. A baby's skull has soft gaps so it can grow." },
  jaw: { name: "Jaw (mandible)", kind: "bone", what: "Your lower jaw: the only skull bone that moves.", fact: "It's the strongest bone in your face." },
  teeth: { name: "Teeth", kind: "bone", what: "For biting and chewing. Covered in enamel.", fact: "Enamel is the hardest thing in your body. Children have 20 milk teeth, adults 32 teeth." },
  neck: { name: "Neck bones (cervical vertebrae)", kind: "bone", what: "Seven small vertebrae that hold up your head and let it turn and nod.", fact: "A giraffe has 7 neck bones too: just much longer ones." },
  clavicle: { name: "Collarbone (clavicle)", kind: "bone", what: "Joins your shoulder to your breastbone.", fact: "It's the bone people break most often." },
  sternum: { name: "Breastbone (sternum)", kind: "bone", what: "The flat bone in the middle of your chest. Most ribs join it.", fact: "It's three bones joined together." },
  ribs: { name: "Ribs", kind: "bone", what: "12 pairs of curved bones that make a cage round your heart and lungs. They move when you breathe.", fact: "The bottom two pairs are 'floating ribs': they don't reach the front." },
  thoracic: { name: "Back bones (thoracic vertebrae)", kind: "bone", what: "12 vertebrae in your upper back. Each pair of ribs joins one.", fact: "Your backbone has 33 vertebrae in all; some join together low down." },
  scapula: { name: "Shoulder blade (scapula)", kind: "bone", what: "A flat triangle of bone on your back that your arm swings from.", fact: "It's held on by muscles, not joined to your spine." },
  lumbar: { name: "Lower back bones (lumbar vertebrae)", kind: "bone", what: "5 big vertebrae that carry the weight of everything above them.", fact: "They're the biggest vertebrae, and where backache usually is." },
  pelvis: { name: "Hip bones (pelvis)", kind: "bone", what: "A bowl of bone that carries your upper body and holds your legs.", fact: "Each half is three bones that join as you grow." },
  sacrum: { name: "Sacrum and tailbone", kind: "bone", what: "5 vertebrae joined into one, with the tailbone (coccyx) below.", fact: "The tailbone is all that's left of a tail." },
  // arm
  humerus: { name: "Upper arm bone (humerus)", kind: "bone", what: "From your shoulder to your elbow.", fact: "Your 'funny bone' isn't a bone: it's a nerve rubbing on the end of the humerus." },
  radius: { name: "Radius", kind: "bone", what: "The forearm bone on the thumb side. It rolls over the ulna to turn your hand over.", fact: "It's the bone people often break falling on an outstretched hand." },
  ulna: { name: "Ulna", kind: "bone", what: "The forearm bone on the little-finger side.", fact: "The point of your elbow is the end of your ulna." },
  handBones: { name: "Hand bones", kind: "bone", what: "27 bones in each hand. Choose ✋ Hand to see them all on your own hand.", fact: "More than half of your 206 bones are in your hands and feet." },
  deltoid: { name: "Deltoid", kind: "muscle", what: "The round muscle on your shoulder that lifts your arm out to the side.", fact: "It's named after the Greek letter Δ (delta), from its triangle shape." },
  biceps: { name: "Biceps", kind: "muscle", what: "Bends your elbow by pulling on your forearm. Muscles can only pull, never push.", fact: "Bend your arm: it gets shorter and fatter." },
  triceps: { name: "Triceps", kind: "muscle", what: "On the back of your arm: it straightens your elbow. It and the biceps work as a pair.", fact: "It's actually bigger than your biceps." },
  forearmMuscles: { name: "Forearm muscles", kind: "muscle", what: "Most of the muscles that move your fingers are here, in your forearm.", fact: "Wiggle your fingers and feel your forearm move." },
  brachialArtery: { name: "Brachial artery", kind: "vessel", what: "The main artery of the arm. It splits at the elbow into the radial and ulnar arteries.", fact: "The doctor's blood pressure cuff squeezes it." },
  ulnarNerve: { name: "Ulnar nerve", kind: "nerve", what: "Runs down your arm to the little finger, behind the elbow.", fact: "It's the 'funny bone': knock it and your little finger tingles." },
  // hand
  carpals: { name: "Wrist bones (carpals)", kind: "bone", what: "8 small bones in two rows that let your wrist bend and turn.", fact: "They have names like scaphoid (boat), lunate (moon), pisiform (pea) and hamate (hook)." },
  metacarpals: { name: "Palm bones (metacarpals)", kind: "bone", what: "5 long bones in your palm, one for each finger. Their ends are your knuckles.", fact: "Make a fist: the knuckles that stick out are the ends of your metacarpals." },
  phalanges: { name: "Finger bones (phalanges)", kind: "bone", what: "14 bones: 3 in each finger and 2 in your thumb.", fact: "One finger bone is a phalanx; many are phalanges." },
  tendons: { name: "Finger tendons", kind: "tendon", what: "Strong cords that join the forearm muscles to your finger bones.", fact: "Your fingers have no muscles of their own: tendons pull them like strings on a puppet." },
  handArteries: { name: "Hand arteries", kind: "vessel", what: "The radial and ulnar arteries join in arches across your palm, then branch to every finger.", fact: "Feel your pulse on the thumb side of your wrist: that's the radial artery." },
  medianNerve: { name: "Median nerve", kind: "nerve", what: "Runs down the middle of your arm and through a tunnel of wrist bones into your hand. It moves your thumb muscles and feels the thumb side of your hand.", fact: "When that tunnel gets squeezed, it's called carpal tunnel syndrome." },
  thumbMuscles: { name: "Thumb muscles (thenar)", short: "Thumb muscles", kind: "muscle", what: "The pad at the base of your thumb: it moves your thumb across to touch your fingers.", fact: "That move, the opposable thumb, lets you grip a pencil." },
  // leg
  femur: { name: "Thigh bone (femur)", kind: "bone", what: "From your hip to your knee: the longest and strongest bone in your body.", fact: "It's about a quarter of your height. Its ball fits in a socket in your hip." },
  patella: { name: "Kneecap (patella)", kind: "bone", what: "A small bone in the tendon at the front of your knee that protects it.", fact: "Babies' kneecaps are soft cartilage; they turn to bone at about 3 to 5 years old." },
  tibia: { name: "Shinbone (tibia)", kind: "bone", what: "The big bone at the front of your lower leg that carries your weight.", fact: "It's the second longest bone. Feel its edge down your shin." },
  fibula: { name: "Fibula", kind: "bone", what: "The thin bone on the outside of your lower leg. It steadies your ankle.", fact: "It carries little weight." },
  footBones: { name: "Foot bones", kind: "bone", what: "26 bones in each foot, in arches that act like springs.", fact: "Your two feet hold about a quarter of all your bones." },
  hamstrings: { name: "Hamstrings", kind: "muscle", what: "Three muscles on the back of your thigh that bend your knee.", fact: "Sprinters often strain them." },
  femoralArtery: { name: "Femoral artery", kind: "vessel", what: "The big artery that carries blood down your leg.", fact: "You can feel its pulse in your groin." },
  saphenousVein: { name: "Great saphenous vein", kind: "vessel", what: "Carries blood back up your leg to the heart.", fact: "It's the longest vein in your body, from your foot to your groin." },
  sciaticNerve: { name: "Sciatic nerve", kind: "nerve", what: "Runs down the back of your thigh and controls most of your leg.", fact: "It's the longest and thickest nerve in your body, about as wide as your thumb." },
  // ---- the parts of each organ (an item's `group` is the organ it belongs to) ----
  // brain
  frontalLobe: { name: "Cerebrum: frontal lobe", short: "Frontal lobe", kind: "organ", what: "Behind your forehead. It plans, decides, solves problems and controls how you behave. A strip at its back moves your muscles, and on the left side it helps you speak.", fact: "It's the last part of the brain to finish growing, in your mid-20s." },
  parietalLobe: { name: "Cerebrum: parietal lobe", short: "Parietal lobe", kind: "organ", what: "On top, toward the back. It feels touch, heat, cold and pain from all over your body, and knows where each part of you is. Behind it, at the very back, the occipital lobe sees (it's hidden behind the others from the front).", fact: "Shut your eyes and touch your nose: your parietal lobe knows where your hand is." },
  temporalLobe: { name: "Cerebrum: temporal lobe", short: "Temporal lobe", kind: "organ", what: "At each side, by your ears. It hears, understands words, recognises faces and stores memories.", fact: "Deep inside it is the hippocampus (Greek for 'seahorse', from its shape), which makes new memories." },
  corpusCallosum: { name: "Corpus callosum", kind: "nerve", what: "A thick bridge of about 200 million nerve fibres joining the left and right halves of your cerebrum, so they work together.", fact: "The left half of your brain moves the right side of your body, and the right half moves the left." },
  cerebellum: { name: "Cerebellum", kind: "organ", what: "The 'little brain', at the back, under the cerebrum. It keeps your balance and makes your movements smooth and accurate: walking, writing, catching a ball.", fact: "It's only a tenth of the brain's size but holds more than half of its nerve cells." },
  midbrain: { name: "Midbrain (brainstem)", kind: "organ", what: "The top of the brainstem. It helps move your eyes and turns you toward sudden sounds and flashes.", fact: "It has the cells that make dopamine, a chemical your brain needs to move smoothly." },
  pons: { name: "Pons (brainstem)", kind: "organ", what: "Latin for 'bridge': it passes messages between the cerebrum, the cerebellum and the body, and helps control breathing and sleep.", fact: "The signals that start dreaming sleep come from here." },
  medulla: { name: "Medulla oblongata (brainstem)", kind: "organ", what: "The bottom of the brainstem, where it joins the spinal cord. It runs the things you never think about: heartbeat, breathing, blood pressure, swallowing, coughing and sneezing.", fact: "Here the nerves from each half of the brain cross over to the other side of the body." },
  pituitary: { name: "Pituitary gland", kind: "gland", what: "A gland the size of a pea, hanging under the brain. Its hormones control how you grow, and tell the other glands what to do.", fact: "It's called the 'master gland'. Most of its growth hormone is made while you sleep." },
  // eyes, ears, nose, mouth
  iris: { name: "Iris and pupil", kind: "muscle", what: "The coloured ring is a muscle. It makes the pupil, the black hole in the middle, bigger in the dark and smaller in bright light.", fact: "Your iris pattern is as unique as a fingerprint." },
  opticNerve: { name: "Optic nerves", kind: "nerve", what: "They carry the pictures from each eye to the brain. Where they meet, at the optic chiasm, half of each nerve crosses to the other side.", fact: "Where the optic nerve leaves the eye there are no light sensors: a blind spot you never notice." },
  frontalSinus: { name: "Frontal sinus", kind: "organ", what: "An air space in the bone behind your eyebrows.", fact: "Babies don't have one: it grows during childhood." },
  maxillarySinus: { name: "Maxillary sinuses", kind: "organ", what: "The biggest sinuses: air spaces in your cheekbones, each side of your nose.", fact: "With a cold they fill up, which is why your cheeks can ache." },
  salivaryGlands: { name: "Salivary glands", kind: "gland", what: "They make saliva (spit): the parotid gland in front of each ear and two more pairs under your jaw and tongue. Saliva wets your food and starts digesting it.", fact: "They make about a litre of saliva a day." },
  cochlea: { name: "Cochlea", kind: "organ", what: "A snail-shaped tube deep inside your skull, filled with liquid. Tiny hairs inside it turn sound into nerve signals.", fact: "It's about the size of a pea, coiled two and a half times." },
  semicircularCanals: { name: "Semicircular canals", kind: "organ", what: "Three loops of liquid next to the cochlea, one for each direction. They sense your head turning, for balance.", fact: "Spin round, then stop: the liquid keeps moving, and that's why you feel dizzy." },
  larynx: { name: "Voice box (larynx)", kind: "organ", what: "At the top of the windpipe. Its two vocal cords vibrate when you breathe out through them: that's your voice.", fact: "The bump at the front of your neck, the Adam's apple, is part of it." },
  // lungs
  lungUpperR: { name: "Right lung: upper lobe", short: "Right upper lobe", kind: "organ", what: "Your right lung has three lobes, split by slits called fissures. This is the top one, up under your collarbone.", fact: "Each lobe has its own branch of the airways and blood vessels, so a surgeon can take one out and leave the others working." },
  lungMiddleR: { name: "Right lung: middle lobe", short: "Right middle lobe", kind: "organ", what: "Only the right lung has a middle lobe: the left lung has room for just two, next to the heart.", fact: "It's the smallest lobe, at the front of your chest." },
  lungLowerR: { name: "Right lung: lower lobe", short: "Right lower lobe", kind: "organ", what: "The biggest lobe, at the back and bottom, resting on the diaphragm.", fact: "Breathe in deeply: the lower lobes fill the most." },
  lungUpperL: { name: "Left lung: upper lobe", short: "Left upper lobe", kind: "organ", what: "The left lung has two lobes. Its upper lobe has a tongue-shaped piece, the lingula, curling round the heart.", fact: "The dent the heart makes in the left lung is called the cardiac notch." },
  lungLowerL: { name: "Left lung: lower lobe", short: "Left lower lobe", kind: "organ", what: "The bottom lobe of the left lung, at the back, resting on the diaphragm.", fact: "Lungs have no muscles of their own: the diaphragm and the muscles between your ribs make them breathe." },
  bronchi: { name: "Bronchi", kind: "organ", what: "The windpipe splits into two bronchi, one for each lung. They branch again and again, like an upside-down tree, ending in tiny air bags (alveoli) where oxygen goes into your blood.", fact: "You have about 480 million alveoli." },
  // heart
  rightAtrium: { name: "Right atrium", kind: "organ", what: "The heart's top-right chamber. Blood that has used up its oxygen comes back into it from the body. (Blue here means blood low in oxygen, red means full of it.)", fact: "A patch in its wall, the pacemaker, starts every heartbeat with a tiny electric spark." },
  rightVentricle: { name: "Right ventricle", kind: "organ", what: "Pumps the used blood a short way: to the lungs, to pick up oxygen.", fact: "Its wall is thinner than the left ventricle's, because the lungs are close by." },
  leftAtrium: { name: "Left atrium", kind: "organ", what: "The top-left chamber, mostly at the back of the heart. Blood full of oxygen comes into it from the lungs.", fact: "From the front you see only its ear-shaped flap, the auricle." },
  leftVentricle: { name: "Left ventricle", kind: "organ", what: "The strongest chamber of your heart: it pumps blood full of oxygen out through the aorta to your whole body.", fact: "Its wall is about three times thicker than the right ventricle's. Valves between the chambers stop blood going backwards: their closing is the 'lub-dub' you hear." },
  pulmonaryArtery: { name: "Pulmonary artery", kind: "vessel", what: "Carries blood from the right ventricle to the lungs. It's the only artery carrying blood low in oxygen, so it's drawn blue.", fact: "It splits in two straight away: one branch for each lung." },
  pulmonaryVeins: { name: "Pulmonary veins", kind: "vessel", what: "Four veins bringing blood full of oxygen from the lungs back to the left atrium.", fact: "They're the only veins carrying oxygen-rich blood, so they're drawn red." },
  venaCava: { name: "Venae cavae", kind: "vessel", what: "The two biggest veins. The superior vena cava brings used blood back from your head and arms, the inferior one from the rest of your body, into the right atrium.", fact: "The inferior vena cava is about as wide as your thumb." },
  coronaryArteries: { name: "Coronary arteries", kind: "vessel", what: "Small arteries on the outside of the heart that feed the heart muscle itself.", fact: "If one gets blocked, part of the heart muscle is starved of oxygen: that's a heart attack." },
  esophagus: { name: "Food pipe (esophagus)", kind: "organ", what: "A muscly tube behind the windpipe. Waves of squeezing push food down to your stomach.", fact: "It works even upside down: food takes about 5 to 10 seconds to get to the stomach." },
  thymus: { name: "Thymus", kind: "gland", what: "Behind the breastbone, above the heart. It trains white blood cells (T cells) to fight germs.", fact: "It's biggest in children, and slowly shrinks after you grow up." },
  // liver, stomach, gut
  liverRight: { name: "Liver: right lobe", short: "Right lobe", kind: "organ", what: "The much bigger lobe of the liver, under your right ribs.", fact: "Liver cells do hundreds of jobs: cleaning poisons out of the blood, storing sugar and vitamins, making proteins." },
  liverLeft: { name: "Liver: left lobe", short: "Left lobe", kind: "organ", what: "The smaller lobe, reaching across in front of the stomach. A band (the falciform ligament) marks where the two lobes meet.", fact: "The liver can grow back: even a quarter of it can regrow to full size." },
  stomachFundus: { name: "Stomach: fundus", short: "Fundus", kind: "organ", what: "The dome at the top of the stomach, under the diaphragm. Air you swallow collects here, and comes back up as a burp.", fact: "Food comes in just beside it, through a ring of muscle that keeps the acid from coming back up." },
  stomachBody: { name: "Stomach: body", short: "Body", kind: "organ", what: "The main part of the stomach. Folds in its lining (rugae) let it stretch, and its muscles churn food with acid and enzymes into a thick soup.", fact: "It holds about a litre, and can stretch to hold much more." },
  stomachAntrum: { name: "Stomach: antrum", short: "Antrum", kind: "organ", what: "The lower part, where strong waves of squeezing grind the food and push it toward the exit.", fact: "It makes a hormone, gastrin, that tells the stomach to make more acid." },
  pylorus: { name: "Pylorus", kind: "muscle", what: "A ring of muscle at the stomach's exit. It lets a little food at a time into the small intestine.", fact: "A meal stays in the stomach for about 2 to 4 hours." },
  duodenum: { name: "Duodenum", kind: "organ", what: "The first part of the small intestine: a C-shaped curve. Bile from the liver and juices from the pancreas pour in here to digest food.", fact: "Its name means 'twelve fingers': it's about twelve finger-widths long." },
  jejunum: { name: "Jejunum", kind: "organ", what: "The middle part of the small intestine. Most of your food is taken into the blood here, through millions of tiny finger-shaped villi.", fact: "Thanks to its folds and villi, the inside of your small intestine is about 30 square metres: the floor of a big room." },
  ileum: { name: "Ileum", kind: "organ", what: "The last and longest part of the small intestine. It takes in vitamin B12, and bile to be used again, then passes what's left to the large intestine.", fact: "Food takes about 3 to 5 hours to get through the small intestine." },
  cecum: { name: "Cecum", kind: "organ", what: "The pouch where the large intestine starts, low on your right. The ileum joins it, and the appendix hangs from it.", fact: "In rabbits and horses it's huge, to help digest grass." },
  ascendingColon: { name: "Ascending colon", kind: "organ", what: "Goes up your right side, taking water back from what's left of your food.", fact: "Trillions of bacteria live in your colon, and some make vitamins (like vitamin K) for you." },
  transverseColon: { name: "Transverse colon", kind: "organ", what: "Crosses your belly from right to left, below the stomach.", fact: "It's the longest part of the colon, and hangs down in a loop." },
  descendingColon: { name: "Descending colon", kind: "organ", what: "Goes down your left side. By here the waste is getting solid.", fact: "Waste spends a day or more in the colon: most of its trip." },
  sigmoidColon: { name: "Sigmoid colon", kind: "organ", what: "An S-shaped bend low on your left (sigma is the Greek letter S), leading to the rectum.", fact: "A few times a day, strong waves push its contents on into the rectum." },
  rectum: { name: "Rectum", kind: "organ", what: "The last part of the large intestine. It stores poo until you go to the toilet.", fact: "When it stretches, nerves tell you it's time to go." },
  pancreasHead: { name: "Pancreas: head", short: "Head", kind: "organ", what: "The thick end of the pancreas, tucked into the curve of the duodenum. Its duct pours digestive juice in there.", fact: "The pancreas makes about 1 to 1.5 litres of digestive juice a day." },
  pancreasBody: { name: "Pancreas: body", short: "Body", kind: "organ", what: "The middle of the pancreas, behind the stomach. Little islands of cells all through it make insulin, which controls the sugar in your blood.", fact: "There are about a million of these islands (the islets of Langerhans)." },
  pancreasTail: { name: "Pancreas: tail", short: "Tail", kind: "organ", what: "The thin end of the pancreas, reaching to the spleen. It has the most insulin-making islands.", fact: "When the islands stop making insulin, that's type 1 diabetes." },
  kidney: { name: "Kidney", kind: "organ", what: "Filters your blood and makes urine from the waste and extra water. Each has about a million tiny filters (nephrons).", fact: "They sit at the back, near your spine, each about the size of a computer mouse. Together they filter about 180 litres a day." },
  renalPelvis: { name: "Renal pelvis", kind: "organ", what: "A funnel inside each kidney that collects the urine and drains it into the ureter.", fact: "Kidney stones often form here." },
  ureters: { name: "Ureters", kind: "organ", what: "Two thin tubes, about 25 cm long, that carry urine from the kidneys down to the bladder.", fact: "Their walls squeeze the urine down in waves, so it works lying down too." },
  adrenals: { name: "Adrenal glands", kind: "gland", what: "Small glands sitting on top of each kidney. They make adrenaline, which makes your heart race when you're scared or excited.", fact: "Adrenaline gets you ready in seconds: 'fight or flight'." },
  abdominalAorta: { name: "Abdominal aorta", kind: "vessel", what: "The aorta carries on down, in front of your spine, with branches to your gut and kidneys. At your hips it splits in two, one for each leg.", fact: "Lying down, slim people can sometimes feel it pulse in their belly." },
  inferiorVenaCava: { name: "Inferior vena cava", kind: "vessel", what: "The big vein that carries used blood up from your legs and belly to the heart.", fact: "It's the widest vein in your body." },
  // arm
  brachialis: { name: "Brachialis", kind: "muscle", what: "Under the biceps: the muscle that does most of the work of bending your elbow, whichever way your hand faces.", fact: "It's stronger at bending the elbow than the famous biceps." },
  brachioradialis: { name: "Brachioradialis", kind: "muscle", what: "Along the thumb side of your forearm. It bends your elbow, most strongly with your thumb up, as when you lift a mug.", fact: "Bend your elbow against your other hand, thumb up: you'll see it bulge." },
  forearmFlexors: { name: "Forearm flexors", kind: "muscle", what: "On the palm side of your forearm. They bend your wrist and curl your fingers to grip.", fact: "Your grip comes from these muscles, not from your fingers." },
  forearmExtensors: { name: "Forearm extensors", kind: "muscle", what: "On the back of your forearm. They straighten your wrist and fingers.", fact: "'Tennis elbow' is a strain where they start, at the elbow." },
  radialArtery: { name: "Radial artery", kind: "vessel", what: "Runs down the thumb side of your forearm to your hand.", fact: "Feel your pulse on the thumb side of your wrist: that's the radial artery." },
  ulnarArtery: { name: "Ulnar artery", kind: "vessel", what: "Runs down the little-finger side of your forearm and makes the main arch in your palm.", fact: "It's usually a bit bigger than the radial artery." },
  armVeins: { name: "Arm veins (cephalic and basilic)", short: "Arm veins", kind: "vessel", what: "Veins just under the skin carry blood back up to the heart: the cephalic vein on the thumb side and the basilic vein on the little-finger side, joined across the elbow.", fact: "Blood tests are usually taken from the vein across the inside of your elbow." },
  radialNerve: { name: "Radial nerve", kind: "nerve", what: "Winds round the back of the humerus. It straightens your elbow, wrist and fingers.", fact: "Sleeping with your arm over a chair back can squash it, and your hand hangs limp for a while." },
  // leg
  rectusFemoris: { name: "Rectus femoris", kind: "muscle", what: "The middle muscle of the quadriceps, straight down the front of your thigh. Its tendon holds the kneecap.", fact: "It's the only quadriceps muscle that crosses the hip too, so it's busy when you kick a ball." },
  vastusLateralis: { name: "Vastus lateralis", kind: "muscle", what: "The biggest quadriceps muscle, down the outside of your thigh.", fact: "Doctors often give injections into it, especially to babies." },
  vastusMedialis: { name: "Vastus medialis", kind: "muscle", what: "The teardrop-shaped quadriceps muscle above the inside of your knee. It keeps your kneecap on track.", fact: "The fourth quadriceps muscle, the vastus intermedius, is hidden underneath the others." },
  sartorius: { name: "Sartorius", kind: "muscle", what: "A long strap across the front of your thigh, from your hip to the inside of your knee. It helps you sit cross-legged.", fact: "It's the longest muscle in your body. Its name comes from the Latin for tailor: tailors sat cross-legged to sew." },
  adductors: { name: "Adductors", kind: "muscle", what: "Muscles on the inside of your thigh that pull your legs together.", fact: "Horse riders use them to grip with their knees." },
  tibialisAnterior: { name: "Tibialis anterior", kind: "muscle", what: "Down the front of your shin, beside the tibia. It lifts your foot and toes.", fact: "Without it your toes would catch on the ground at every step." },
  gastrocnemius: { name: "Gastrocnemius", kind: "muscle", what: "The two-headed calf muscle you can see. It lifts your heel to walk, run and jump.", fact: "Its name means 'belly of the leg', from its bulging shape." },
  soleus: { name: "Soleus", kind: "muscle", what: "A flat calf muscle under the gastrocnemius. It stops you toppling forward when you stand. Both pull on the Achilles tendon.", fact: "It squeezes your leg veins as you move, pumping blood back up: it's called your 'second heart'." },
  femoralNerve: { name: "Femoral nerve", kind: "nerve", what: "Runs down the front of your thigh and makes the quadriceps straighten your knee.", fact: "The knee-jerk is its reflex: a tap just below the kneecap makes your leg kick." },
  // hand
  hypothenar: { name: "Little-finger muscles (hypothenar)", short: "Little-finger muscles", kind: "muscle", what: "The pad on the little-finger side of your palm. These muscles move your little finger.", fact: "Cup your hand to hold water: they help make the cup." },
  lumbricals: { name: "Lumbricals", kind: "muscle", what: "Four small, worm-shaped muscles beside the tendons in your palm. They bend your knuckles while keeping your fingers straight.", fact: "Their name means 'earthworms'." },
  palmarArch: { name: "Palmar arch", kind: "vessel", what: "The ulnar and radial arteries join in an arch across your palm, with a branch to every finger.", fact: "If one of the two arteries is blocked, the arch can still feed the whole hand from the other." },
  // the organs (groups) themselves
  brain: { name: "Brain", kind: "organ", what: "Controls everything you do, think and feel. The biggest part, the cerebrum, has two halves with four lobes each; under it are the cerebellum and the brainstem (midbrain, pons, medulla oblongata).", fact: "About 1.4 kg and 86 billion nerve cells, using a fifth of your body's energy." },
  eye: { name: "Eyes", kind: "organ", what: "Each eye has a lens that makes a picture on the retina at the back; the optic nerve takes it to the brain.", fact: "The picture on your retina is upside down: your brain turns it the right way up." },
  heart: { name: "Heart", kind: "organ", what: "A muscle with four chambers that pumps blood round your whole body, about 70 times a minute when you rest.", fact: "It's about the size of your fist, and beats about 100,000 times a day." },
  liver: { name: "Liver", kind: "organ", what: "Your biggest inner organ. It cleans your blood, stores energy and makes bile to digest fat.", fact: "It weighs about 1.5 kg." },
  stomach: { name: "Stomach", kind: "organ", what: "A stretchy J-shaped bag that churns your food with acid.", fact: "Its acid is so strong that the lining renews itself every few days." },
  pancreas: { name: "Pancreas", kind: "organ", what: "Makes digestive juices, and insulin, which controls the sugar in your blood.", fact: "It lies behind the stomach, about 15 cm long." },
  kidneys: { name: "Kidneys", kind: "organ", what: "Filter your blood and make urine from the waste and extra water.", fact: "You can live with just one." },
  bellyVessels: { name: "Big blood vessels", kind: "vessel", what: "The aorta and the inferior vena cava run down the back of your belly, in front of the spine.", fact: "Every minute your whole blood, about 5 litres, goes round your body." },
  quadriceps: { name: "Quadriceps", kind: "muscle", what: "Four muscles on the front of your thigh that straighten your knee.", fact: "They're among the strongest muscles in your body." },
  calf: { name: "Calf muscles", kind: "muscle", what: "The gastrocnemius and the soleus lift your heel so you can stand on tiptoe, walk and jump.", fact: "They pull on the Achilles tendon, the strongest tendon in your body." },
  armArteries: { name: "Arm arteries", kind: "vessel", what: "The brachial artery carries blood down your arm and splits at the elbow into the radial and ulnar arteries.", fact: "Your pulse is the push of blood in your arteries at every heartbeat." },
  armNerves: { name: "Arm nerves", kind: "nerve", what: "Three big nerves, the median, ulnar and radial, carry messages between your arm and your spinal cord.", fact: "Nerve signals travel at up to about 100 metres a second." }
};

var C = {
  bone: "#f1f5f9", cartilage: "#93c5fd", muscle: "#c2413c", tendon: "#fef3c7", artery: "#ef4444", vein: "#3b82f6", nerve: "#facc15"
};
function item(id, info, o) {
  o = o || {};
  var I = INFO[info] || {};
  return { id: id, info: info, name: o.name || I.name || info, kind: o.kind || I.kind || "organ", fill: o.fill || C.bone, alpha: o.alpha == null ? 0.85 : o.alpha,
    polys: (o.polys || []).filter(function(p) { return p.length > 2; }), lines: o.lines || [], holes: o.holes || [], label: o.label || null, faint: !!o.faint, count: !!o.count, z: o.z || 0,
    group: o.group || null, lead: !!o.lead };
}
/* The organ an item is part of (its group), or the item's own name when it stands alone. */
export function organOf(it) { return it.group || it.info; }

/* ---------- frames ---------- */
function P(lm, i) { var p = lm && lm[i]; return p ? [p.x, p.y] : null; }
function seen(lm, i, min) { var p = lm && lm[i]; return !!p && (p.v == null || p.v >= (min == null ? 0.5 : min)); }

/* The torso frame. Without the hips in view, they're guessed from the shoulders (a typical torso is 1.3 shoulder-widths long). */
export function torsoFrame(lm) {
  var L = P(lm, POSE.lSh), R = P(lm, POSE.rSh);
  if (!L || !R) return null;
  var o = mid(L, R), ex = sub(L, R), nose = P(lm, POSE.nose), ey, guessed = false;
  if (seen(lm, POSE.lHip, 0.3) && seen(lm, POSE.rHip, 0.3)) ey = sub(mid(P(lm, POSE.lHip), P(lm, POSE.rHip)), o);
  else { ey = mul(perpToward(ex, nose ? sub(o, nose) : [0, 1]), 1.3); guessed = true; }
  var f = frame(o, ex, ey);
  f.guessed = guessed;
  return f;
}
export function headFrame(lm) {
  var L = P(lm, POSE.lEar), R = P(lm, POSE.rEar), Sl = P(lm, POSE.lSh), Sr = P(lm, POSE.rSh), nose = P(lm, POSE.nose);
  if (!L || !R) return null;
  var o = mid(L, R), ex = sub(L, R);
  // Down: toward the shoulders (or from the nose to the mouth).
  var down = Sl && Sr ? sub(mid(Sl, Sr), o) : (P(lm, POSE.mouthL) && nose ? sub(mid(P(lm, POSE.mouthL), P(lm, POSE.mouthR)), nose) : [0, 1]);
  return frame(o, ex, perpToward(ex, down));
}
/* The angle at the middle joint b, in degrees (180 = straight). */
export function jointAngle(a, b, c) {
  var u = sub(a, b), v = sub(c, b), d = len(u) * len(v);
  if (d < 1e-9) return 180;
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v) / d))) * 180 / Math.PI;
}
export function elbowAngles(lm) {
  var out = {};
  [["left", POSE.lSh, POSE.lEl, POSE.lWr], ["right", POSE.rSh, POSE.rEl, POSE.rWr]].forEach(function(s) {
    var a = P(lm, s[1]), b = P(lm, s[2]), c = P(lm, s[3]);
    out[s[0]] = a && b && c && seen(lm, s[2], 0.3) && seen(lm, s[3], 0.3) ? jointAngle(a, b, c) : null;
  });
  return out;
}

/* Which landmarks each part needs to be seen, and a friendly line if they're missing. */
export function missing(part, lm, hand) {
  var need = function(ids, min) { return ids.every(function(i) { return seen(lm, i, min); }); };
  if (part === "hand") return hand && hand.length >= 21 ? null : "Hold one hand up to the camera, fingers spread.";
  if (!lm) return "Stand back so the camera can see you.";
  if (part === "head") return need([POSE.nose, POSE.lEar, POSE.rEar], 0.3) ? null : "Face the camera so it can see your face and both ears.";
  if (part === "chest") return need([POSE.lSh, POSE.rSh]) ? null : "Step back so the camera sees both shoulders.";
  if (part === "belly") return need([POSE.lSh, POSE.rSh]) ? null : "Step back so the camera sees your shoulders and hips.";
  if (part === "arm") return need([POSE.lSh, POSE.lEl, POSE.lWr]) || need([POSE.rSh, POSE.rEl, POSE.rWr]) ? null : "Step back so the camera sees a whole arm, shoulder to wrist.";
  if (part === "leg") return need([POSE.lHip, POSE.lKnee, POSE.lAnk]) || need([POSE.rHip, POSE.rKnee, POSE.rAnk]) ? null : "Step back so the camera sees a whole leg, hip to ankle.";
  return null;
}

/* ---------- the parts ---------- */
function headItems(view, lm) {
  var f = headFrame(lm);
  if (!f) return [];
  var u = len(f.ex), items = [];
  var eyeL = P(lm, POSE.lEye), eyeR = P(lm, POSE.rEye), mouth = mid(P(lm, POSE.mouthL) || toScreen(f, [0.1, 0.4]), P(lm, POSE.mouthR) || toScreen(f, [-0.1, 0.4]));
  var my = Math.max(0.25, Math.min(0.6, toFrame(f, mouth)[1]));
  if (view === "skeleton") {
    var skull = [[0, -0.98], [0.3, -0.93], [0.5, -0.72], [0.57, -0.42], [0.55, -0.12], [0.5, 0.04], [0.4, 0.1], [0.3, my - 0.1], [0.2, my - 0.04], [-0.2, my - 0.04], [-0.3, my - 0.1], [-0.4, 0.1], [-0.5, 0.04], [-0.55, -0.12], [-0.57, -0.42], [-0.5, -0.72], [-0.3, -0.93]];
    var nasal = [[0, my - 0.42], [0.07, my - 0.26], [0.06, my - 0.18], [-0.06, my - 0.18], [-0.07, my - 0.26]];
    var holes = [mapAll(f, smoothClosed(nasal, 4))];
    [eyeL, eyeR].forEach(function(e) { if (e) holes.push(ellipse(e, 0.13 * u, 0.115 * u, 20)); });
    // The neck below, behind the jaw.
    var neck = [];
    for (var i = 0; i < 7; i++) {
      var y = my + 0.3 + i * 0.13;
      neck.push(mapAll(f, smoothClosed([[-0.07, y], [0.07, y], [0.08, y + 0.05], [0.07, y + 0.09], [-0.07, y + 0.09], [-0.08, y + 0.05]], 3)));
    }
    items.push(item("neck", "neck", { polys: neck, alpha: 0.55, faint: true, label: toScreen(f, [0, my + 0.75]) }));
    items.push(item("skull", "skull", { polys: [mapAll(f, smoothClosed(skull, 6))], holes: holes, alpha: 0.9, label: toScreen(f, [0, -0.6]) }));
    var jaw = smoothOpen([[-0.45, 0.02], [-0.42, my + 0.0], [-0.33, my + 0.18], [-0.17, my + 0.27], [0, my + 0.29], [0.17, my + 0.27], [0.33, my + 0.18], [0.42, my + 0.0], [0.45, 0.02]], 5);
    items.push(item("jaw", "jaw", { lines: [{ pts: mapAll(f, jaw), w: 0.09 * u }], alpha: 0.9, label: toScreen(f, [0.3, my + 0.3]) }));
    var teeth = [];
    for (var k = -4; k < 4; k++) {
      var x0 = k * 0.05 + 0.004, x1 = x0 + 0.042;
      teeth.push(mapAll(f, [[x0, my - 0.04], [x1, my - 0.04], [x1, my + 0.03], [x0, my + 0.03]]));
      teeth.push(mapAll(f, [[x0, my + 0.04], [x1, my + 0.04], [x1, my + 0.1], [x0, my + 0.1]]));
    }
    items.push(item("teeth", "teeth", { polys: teeth, fill: "#fffbeb", alpha: 0.95 }));
  } else {
    // The brain, from the front as if see-through. The cerebrum's two halves are each cut into lobes
    // (frontal, parietal on top, temporal at the side); the cerebellum and brainstem lie behind and below.
    var hemi = smoothClosed([[0.015, -0.93], [0.26, -0.88], [0.44, -0.72], [0.5, -0.47], [0.49, -0.24], [0.42, -0.08], [0.3, -0.1], [0.24, -0.2], [0.12, -0.24], [0.015, -0.26]], 5);
    var cr = [[0, -0.77], [0.5, -0.6]], syl = [[0.22, -0.18], [0.52, -0.47]];          // the top of the frontal lobe; the Sylvian fissure
    var below = keep(hemi, cr[0], cr[1], [0.2, -0.5]);
    var lobes = { frontalLobe: keep(below, syl[0], syl[1], [0.2, -0.5]), parietalLobe: keep(hemi, cr[0], cr[1], [0.2, -0.95]), temporalLobe: keep(below, syl[0], syl[1], [0.47, -0.15]) };
    var gyri = [];
    for (var g = 0; g < 8; g++) { var gp = [], y0 = -0.9 + g * 0.1; for (var q = 0; q <= 13; q++) gp.push([0.02 + q * 0.037, y0 + 0.025 * Math.sin(q * 1.9 + g)]); gyri.push(gp); }
    [["frontalLobe", "#f9a8d4", "#be5a7a", [0.2, -0.55]], ["parietalLobe", "#fcd34d", "#b45309", [0.22, -0.84]], ["temporalLobe", "#86efac", "#15803d", [0.43, -0.25]]].forEach(function(l, i) {
      var poly = lobes[l[0]], lines = [];
      [poly, mirrorX(poly)].forEach(function(pp, side) { gyri.forEach(function(gp) { within(side ? mirrorX(gp) : gp, pp).forEach(function(run) { lines.push({ pts: mapAll(f, run), w: 0.011 * u, color: l[2] }); }); }); });
      items.push(item(l[0], l[0], { group: "brain", polys: [mapAll(f, poly), mapAll(f, mirrorX(poly))], lines: lines, fill: l[1], alpha: 0.8, label: toScreen(f, l[3]), lead: i === 0 }));
    });
    items.push(item("corpusCallosum", "corpusCallosum", { group: "brain", polys: [mapAll(f, smoothClosed([[-0.17, -0.47], [0, -0.53], [0.17, -0.47], [0.17, -0.43], [0, -0.48], [-0.17, -0.43]], 4))], fill: "#f8fafc", alpha: 0.8, z: 1 }));
    var folia = [];
    [-1, 1].forEach(function(s) {
      var lobe = ellipse([s * 0.13, 0.03], 0.15, 0.09, 24);
      for (var k = 0; k < 5; k++) { var fp = []; for (var x = 0; x <= 14; x++) fp.push([s * (0.0 + x * 0.02), -0.03 + k * 0.03 + 0.012 * Math.cos(x * 0.45)]); within(fp, lobe).forEach(function(run) { folia.push({ pts: mapAll(f, run), w: 0.008 * u, color: "#c2410c" }); }); }
    });
    items.push(item("cerebellum", "cerebellum", { group: "brain", polys: [fEllipse(f, [-0.13, 0.03], 0.15, 0.09, 24), fEllipse(f, [0.13, 0.03], 0.15, 0.09, 24)], lines: folia, fill: "#fdba74", alpha: 0.6, label: toScreen(f, [0.09, 0.0]), z: -2 }));
    // The brainstem: one tube cut into the midbrain, the pons (the bulge) and the medulla oblongata, then the spinal cord.
    var stem = [[0, -0.31], [0, -0.2], [0, -0.06], [0, 0.14]], sw = profile([[0, 0.09], [0.22, 0.1], [0.3, 0.15], [0.48, 0.16], [0.6, 0.11], [0.66, 0.09], [1, 0.065]]);
    [["midbrain", 0, 0.24, "#a78bfa"], ["pons", 0.24, 0.6, "#c084fc"], ["medulla", 0.6, 1, "#e879f9"]].forEach(function(b) {
      items.push(item(b[0], b[0], { group: "brain", polys: [mapAll(f, tube(stem, sw, b[1], b[2], b[0] === "midbrain" ? "start" : false))], fill: b[3], alpha: 0.75, z: -1 }));
    });
    items.push(item("pituitary", "pituitary", { group: "brain", polys: [fEllipse(f, [0, -0.215], 0.03, 0.024, 14)], fill: "#f472b6", alpha: 0.95, z: 1.5 }));
    items.push(item("spinalCord", "spinalCord", { lines: [{ pts: mapAll(f, [[0, 0.13], [0, 1.15]]), w: 0.05 * u }], fill: C.nerve, alpha: 0.45, label: toScreen(f, [0, my + 0.55]), z: -3 }));
    // Eyes: the eyeball, the iris round the pupil, and the optic nerves meeting at the chiasm.
    var balls = [], irises = [], pupils = [], optic = [], opticAt = null;
    [[eyeL, 1], [eyeR, -1]].forEach(function(e) {
      if (!e[0]) return;
      balls.push(ellipse(e[0], 0.1 * u, 0.1 * u, 20));
      irises.push(ellipse(e[0], 0.045 * u, 0.045 * u, 16));
      pupils.push(ellipse(e[0], 0.022 * u, 0.022 * u, 12));
      optic.push({ pts: [e[0], toScreen(f, [e[1] * 0.03, -0.28])], w: 0.02 * u });
      if (!opticAt) opticAt = lerp(e[0], toScreen(f, [e[1] * 0.03, -0.28]), 0.6);
      optic.push({ pts: [toScreen(f, [-e[1] * 0.03, -0.28]), toScreen(f, [e[1] * 0.12, -0.37])], w: 0.016 * u });
    });
    items.push(item("opticNerve", "opticNerve", { group: "eye", lines: optic, fill: C.nerve, alpha: 0.9, label: opticAt, z: -1.5 }));
    items.push(item("eyes", "eyes", { group: "eye", polys: balls, fill: "#f8fafc", alpha: 0.92, z: 2, lead: true }));
    items.push(item("iris", "iris", { group: "eye", polys: irises, holes: pupils, fill: "#3b82f6", alpha: 0.95, z: 3 }));
    items.push(item("frontalSinus", "frontalSinus", { group: "sinuses", polys: [fEllipse(f, [0, -0.31], 0.08, 0.045, 14)], fill: "#7dd3fc", alpha: 0.55, z: 1, lead: true }));
    items.push(item("maxillarySinus", "maxillarySinus", { group: "sinuses", polys: [fEllipse(f, [-0.17, my - 0.2], 0.08, 0.065, 14), fEllipse(f, [0.17, my - 0.2], 0.08, 0.065, 14)], fill: "#7dd3fc", alpha: 0.55, z: 1 }));
    // Mouth and throat.
    items.push(item("tongue", "tongue", { polys: [fEllipse(f, [0, my + 0.02], 0.14, 0.07, 18)], lines: [{ pts: mapAll(f, [[0, my - 0.03], [0, my + 0.06]]), w: 0.008 * u, color: "#be123c" }], fill: "#fb7185", alpha: 0.8, z: 1 }));
    var glands = [], ducts = [];
    [-1, 1].forEach(function(s) {
      glands.push(fEllipse(f, [s * 0.43, 0.12], 0.06, 0.11, 16), fEllipse(f, [s * 0.24, my + 0.22], 0.055, 0.035, 14));
      ducts.push({ pts: mapAll(f, smoothOpen([[s * 0.4, 0.1], [s * 0.3, my - 0.07], [s * 0.18, my - 0.05]], 3)), w: 0.008 * u });
    });
    items.push(item("salivaryGlands", "salivaryGlands", { polys: glands, lines: ducts, fill: "#fcd9a8", alpha: 0.75 }));
    var larynx = [[-0.06, my + 0.36], [0.06, my + 0.36], [0.05, my + 0.44], [0, my + 0.48], [-0.05, my + 0.44]];
    items.push(item("larynx", "larynx", { polys: [mapAll(f, smoothClosed(larynx, 3))], lines: [-1, 1].map(function(s) { return { pts: mapAll(f, [[0, my + 0.38], [s * 0.035, my + 0.45]]), w: 0.008 * u, color: "#f8fafc" }; }), fill: "#fbcfe8", alpha: 0.8 }));
    // Inner ear: the cochlea's spiral, and the three loops for balance beside it.
    var coch = [], canals = [];
    [-1, 1].forEach(function(s) {
      var pts = [];
      for (var a = 0; a < 2.5 * Math.PI * 2; a += 0.35) { var r = 0.07 * (1 - a / (2.6 * Math.PI * 2)); pts.push([s * 0.36 + r * Math.cos(a), r * Math.sin(a)]); }
      coch.push({ pts: mapAll(f, pts), w: 0.022 * u });
      [[[s * 0.45, -0.1], 0.03, 0.03], [[s * 0.47, -0.05], 0.035, 0.017], [[s * 0.43, -0.05], 0.017, 0.032]].forEach(function(c) { var e = ellipse(c[0], c[1], c[2], 14); canals.push({ pts: mapAll(f, e.concat([e[0]])), w: 0.011 * u }); });
    });
    items.push(item("cochlea", "cochlea", { group: "innerEar", lines: coch, fill: "#fde68a", alpha: 0.95, lead: true }));
    items.push(item("semicircularCanals", "semicircularCanals", { group: "innerEar", lines: canals, fill: "#a7f3d0", alpha: 0.95 }));
  }
  return items;
}

/* Rib n (1–12), one side s (+1 = the person's left), as frame points. */
function rib(n, s) {
  var yb = -0.02 + (n - 1) * 0.05, W = [0.2, 0.26, 0.3, 0.33, 0.35, 0.36, 0.37, 0.37, 0.36, 0.35, 0.31, 0.26][n - 1];
  var lat = [s * W, yb + 0.09];
  if (n >= 11) return { bone: [[s * 0.04, yb], [s * W * 0.7, yb + 0.02], lat, [s * W * 0.85, yb + 0.14]], cart: null };
  var front = [s * Math.max(0.12, W * 0.55), yb + 0.18];
  var ys = n <= 7 ? 0.05 + (n - 1) * 0.045 : 0.33 + (n - 7) * 0.035;
  var sx = n <= 7 ? 0.045 : 0.06 + (n - 7) * 0.035;
  return { bone: [[s * 0.04, yb], [s * W * 0.7, yb + 0.02], lat, front], cart: [front, [s * (sx + 0.03), (ys + front[1]) / 2 + 0.02], [s * sx, ys]] };
}
function spine(f, y0, y1, n, w, u) {
  var out = [], h = (y1 - y0) / n;
  for (var i = 0; i < n; i++) {
    var y = y0 + i * h;
    out.push(mapAll(f, smoothClosed([[-w / 2, y], [w / 2, y], [w / 2 + 0.01, y + h * 0.4], [w / 2, y + h * 0.78], [-w / 2, y + h * 0.78], [-w / 2 - 0.01, y + h * 0.4]], 3)));
  }
  return out;
}
function chestItems(view, lm, t, o) {
  var f = torsoFrame(lm);
  if (!f) return [];
  var u = len(f.ex), items = [];
  if (view === "skeleton") {
    items.push(item("scapula", "scapula", { polys: [-1, 1].map(function(s) { return mapAll(f, smoothClosed([[s * 0.24, 0.02], [s * 0.42, -0.01], [s * 0.38, 0.12], [s * 0.3, 0.36], [s * 0.25, 0.2]], 4)); }), alpha: 0.3, faint: true }));
    items.push(item("thoracic", "thoracic", { polys: spine(f, -0.02, 0.6, 12, 0.08, u), alpha: 0.6, label: toScreen(f, [0, 0.5]) }));
    var bones = [], carts = [];
    for (var n = 1; n <= 12; n++) [-1, 1].forEach(function(s) {
      var r = rib(n, s);
      bones.push({ pts: mapAll(f, smoothOpen(r.bone, 5)), w: (n <= 2 ? 0.024 : 0.03) * u });
      if (r.cart) carts.push({ pts: mapAll(f, smoothOpen(r.cart, 4)), w: 0.018 * u, color: C.cartilage });
    });
    items.push(item("ribs", "ribs", { lines: bones.concat(carts), alpha: 0.85, label: toScreen(f, [0.36, 0.3]) }));
    var st = [[[-0.05, 0.01], [0.05, 0.01], [0.04, 0.085], [-0.04, 0.085]], [[-0.035, 0.09], [0.035, 0.09], [0.03, 0.34], [-0.03, 0.34]], [[-0.015, 0.345], [0.015, 0.345], [0, 0.4]]];
    items.push(item("sternum", "sternum", { polys: st.map(function(p) { return mapAll(f, p); }), alpha: 0.95, label: toScreen(f, [0, 0.2]) }));
    items.push(item("clavicle", "clavicle", { lines: [-1, 1].map(function(s) { return { pts: mapAll(f, smoothOpen([[s * 0.04, 0.0], [s * 0.18, 0.03], [s * 0.33, -0.02], [s * 0.46, -0.03]], 5)), w: 0.035 * u }; }), alpha: 0.95, label: toScreen(f, [-0.25, -0.03]) }));
  } else {
    // opts.beat (0–1, a real heartbeat) and opts.breath (−1 out … +1 in) drive the heart and lungs when given.
    var beat = o && o.beat != null ? 1 + 0.06 * o.beat : 1 + 0.035 * Math.max(0, Math.sin((t || 0) * 2 * Math.PI * 1.15));
    var br = o && o.breath != null ? o.breath : 0, lungAt = function(c) { return function(p) { return [c[0] + (p[0] - c[0]) * (1 + 0.05 * br), c[1] + (p[1] - c[1]) * (1 + 0.07 * br)]; }; };
    // Lungs, cut along their fissures: three lobes on the right, two on the left (room for the heart).
    var LR = smoothClosed([[-0.13, -0.05], [-0.22, 0.0], [-0.32, 0.12], [-0.37, 0.3], [-0.38, 0.45], [-0.33, 0.52], [-0.2, 0.47], [-0.08, 0.44], [-0.05, 0.3], [-0.06, 0.12], [-0.08, 0.0]].map(lungAt([-0.2, 0.1])), 5);
    var LL = smoothClosed([[0.13, -0.05], [0.22, 0.0], [0.32, 0.12], [0.37, 0.3], [0.38, 0.46], [0.33, 0.54], [0.22, 0.5], [0.15, 0.47], [0.18, 0.38], [0.12, 0.29], [0.07, 0.2], [0.06, 0.1], [0.08, 0.0]].map(lungAt([0.2, 0.1])), 5);
    var hz = [[-0.6, 0.2], [0, 0.2]], obR = [[-0.39, 0.2], [-0.1, 0.47]], obL = [[0.39, 0.18], [0.12, 0.48]], rLow = keep(LR, hz[0], hz[1], [-0.2, 0.4]);
    [["lungUpperR", keep(LR, hz[0], hz[1], [-0.2, 0.0]), "#f9a8c4", [-0.25, 0.1]],
     ["lungMiddleR", keep(rLow, obR[0], obR[1], [-0.08, 0.3]), "#fbc4d8", [-0.14, 0.31]],
     ["lungLowerR", keep(rLow, obR[0], obR[1], [-0.35, 0.45]), "#f48fb1", [-0.32, 0.39]],
     ["lungUpperL", keep(LL, obL[0], obL[1], [0.15, 0.2]), "#f9a8c4", [0.27, 0.14]],
     ["lungLowerL", keep(LL, obL[0], obL[1], [0.33, 0.48]), "#f48fb1", [0.33, 0.41]]].forEach(function(l, i) {
      items.push(item(l[0], l[0], { group: "lungs", polys: [mapAll(f, l[1])], fill: l[2], alpha: 0.7, label: toScreen(f, l[3]), lead: i === 0 }));
    });
    // The airways: the windpipe splits into the two bronchi, which branch into each lobe.
    var tw = [], twig = function(a, b, w, depth) {
      tw.push({ pts: mapAll(f, [a, b]), w: w * u });
      if (!depth) return;
      var d = sub(b, a), L = len(d) * 0.55;
      [-0.55, 0.55].forEach(function(r) { var c = Math.cos(r), s2 = Math.sin(r), dd = unit([d[0] * c - d[1] * s2, d[0] * s2 + d[1] * c]); twig(b, add(b, mul(dd, L)), w * 0.6, depth - 1); });
    };
    var carina = [0, 0.16], mR = [-0.1, 0.22], mL = [0.11, 0.24];
    tw.push({ pts: mapAll(f, [carina, mR]), w: 0.036 * u }, { pts: mapAll(f, [carina, mL]), w: 0.036 * u });
    [[mR, [-0.19, 0.12]], [mR, [-0.15, 0.31]], [mR, [-0.22, 0.37]], [mL, [0.21, 0.14]], [mL, [0.24, 0.37]]].forEach(function(b) { twig(b[0], b[1], 0.02, 2); });
    items.push(item("bronchi", "bronchi", { group: "lungs", lines: tw, fill: "#fecdd3", alpha: 0.9, z: 1 }));
    var rings = [];
    for (var y = -0.13; y < 0.15; y += 0.04) rings.push({ pts: mapAll(f, [[-0.025, y], [0.025, y]]), w: 0.008 * u, color: "#fda4af" });
    items.push(item("trachea", "trachea", { lines: [{ pts: mapAll(f, [[0, -0.16], [0, 0.17]]), w: 0.055 * u }].concat(rings), fill: "#fecdd3", alpha: 0.9 }));
    items.push(item("larynx", "larynx", { polys: [mapAll(f, smoothClosed([[-0.045, -0.25], [0.045, -0.25], [0.04, -0.19], [0, -0.165], [-0.04, -0.19]], 3))], lines: [-1, 1].map(function(s) { return { pts: mapAll(f, [[0, -0.235], [s * 0.025, -0.185]]), w: 0.006 * u, color: "#f8fafc" }; }), fill: "#fbcfe8", alpha: 0.85, z: 1 }));
    items.push(item("esophagus", "esophagus", { lines: [{ pts: mapAll(f, smoothOpen([[0.0, -0.2], [0.02, 0.1], [0.04, 0.35], [0.07, 0.53]], 4)), w: 0.035 * u }], fill: "#e9a1a8", alpha: 0.55, z: -3 }));
    items.push(item("thymus", "thymus", { polys: [fEllipse(f, [-0.03, 0.1], 0.04, 0.065, 14, 0.15), fEllipse(f, [0.035, 0.1], 0.04, 0.065, 14, -0.15)], fill: "#fde68a", alpha: 0.45, z: 1.5 }));
    // The heart, beating, cut into its four chambers. Blue: blood low in oxygen; red: blood full of it.
    var bt = function(p) { return [0.07 + (p[0] - 0.07) * beat, 0.33 + (p[1] - 0.33) * beat]; };
    var HS = smoothClosed([[-0.06, 0.22], [0.02, 0.19], [0.12, 0.21], [0.2, 0.27], [0.24, 0.36], [0.21, 0.44], [0.12, 0.46], [0.03, 0.42], [-0.06, 0.35], [-0.09, 0.28]].map(bt), 5);
    var cut = function(poly, a, b, q) { return keep(poly, bt(a), bt(b), bt(q)); };
    var RA = cut(HS, [-0.005, 0.18], [-0.03, 0.46], [-0.08, 0.3]), rest = cut(HS, [-0.005, 0.18], [-0.03, 0.46], [0.1, 0.3]);
    var topH = cut(rest, [0, 0.255], [1, 0.255], [0.1, 0.2]), botH = cut(rest, [0, 0.255], [1, 0.255], [0.1, 0.4]);
    var LA = cut(topH, [0.1, 0], [0.1, 1], [0.2, 0.22]), conus = cut(topH, [0.1, 0], [0.1, 1], [0, 0.22]);
    var RV = cut(botH, [0.05, 0.255], [0.17, 0.46], [0, 0.35]), LV = cut(botH, [0.05, 0.255], [0.17, 0.46], [0.2, 0.35]);
    [["rightAtrium", [RA], "#6d73e8", [-0.05, 0.3]], ["rightVentricle", [RV, conus], "#5057d5", [0.05, 0.36]], ["leftAtrium", [LA], "#f87171", [0.15, 0.235]], ["leftVentricle", [LV], "#dc2626", [0.18, 0.37]]].forEach(function(c) {
      items.push(item(c[0], c[0], { group: "heart", polys: c[1].map(function(p) { return mapAll(f, p); }), fill: c[2], alpha: 0.88, label: toScreen(f, bt(c[3])), z: 2, lead: c[0] === "leftVentricle" }));
    });
    var vessel = function(pts, w) { return { pts: mapAll(f, pts.length > 2 ? smoothOpen(pts, 4) : pts), w: w * u }; };
    items.push(item("coronaryArteries", "coronaryArteries", { group: "heart", lines: [[[0.0, 0.25], [-0.05, 0.33], [-0.04, 0.41], [0.03, 0.44]], [[0.07, 0.255], [0.11, 0.34], [0.17, 0.445]], [[0.08, 0.25], [0.15, 0.26], [0.21, 0.3]]].map(function(p) { return vessel(p.map(bt), 0.009); }), fill: "#fecaca", alpha: 0.9, z: 3 }));
    items.push(item("aorta", "aorta", { group: "heart", lines: [vessel([[0.03, 0.24], [0.02, 0.13], [0.05, 0.075], [0.1, 0.09], [0.115, 0.2], [0.1, 0.36], [0.08, 0.55]], 0.045), vessel([[0.03, 0.1], [-0.01, -0.04]], 0.018), vessel([[0.06, 0.08], [0.06, -0.06]], 0.016), vessel([[0.09, 0.085], [0.15, -0.03]], 0.016)], fill: "#b91c1c", alpha: 0.9, z: 1 }));
    items.push(item("pulmonaryArtery", "pulmonaryArtery", { group: "heart", lines: [vessel([[0.06, 0.26], [0.07, 0.2], [0.08, 0.17]], 0.04), vessel([[0.08, 0.17], [0.13, 0.17], [0.18, 0.2]], 0.028), vessel([[0.08, 0.17], [0.0, 0.165], [-0.1, 0.19]], 0.028)], fill: "#3b82f6", alpha: 0.9, z: 1.5 }));
    items.push(item("venaCava", "venaCava", { group: "heart", lines: [vessel([[-0.045, 0.27], [-0.05, 0.15], [-0.05, 0.03]], 0.04), vessel([[-0.03, 0.42], [-0.03, 0.58]], 0.045)], fill: "#2563eb", alpha: 0.9, z: 1 }));
    items.push(item("pulmonaryVeins", "pulmonaryVeins", { group: "heart", lines: [[[0.13, 0.235], [0.21, 0.2]], [[0.14, 0.245], [0.22, 0.29]], [[0.0, 0.245], [-0.12, 0.22]], [[0.0, 0.25], [-0.12, 0.29]]].map(function(p) { return vessel(p, 0.016); }), fill: "#ef4444", alpha: 0.9, z: 1.5 }));
    items.push(item("diaphragm", "diaphragm", { lines: [{ pts: mapAll(f, smoothOpen([[-0.38, 0.53], [-0.2, 0.47], [0, 0.5], [0.2, 0.49], [0.38, 0.55]].map(function(p) { return [p[0], p[1] + 0.035 * br]; }), 5)), w: 0.02 * u }], fill: "#e879a0", alpha: 0.8 }));
    items.push(item("thyroid", "thyroid", { polys: [fEllipse(f, [-0.04, -0.08], 0.03, 0.05, 14), fEllipse(f, [0.04, -0.08], 0.03, 0.05, 14)], lines: [{ pts: mapAll(f, [[-0.03, -0.065], [0.03, -0.065]]), w: 0.016 * u }], fill: "#c084fc", alpha: 0.85, z: 1 }));
  }
  return items;
}
function meander(x0, x1, y0, y1, rows) {
  var pts = [], h = (y1 - y0) / (rows - 1);
  for (var r = 0; r < rows; r++) {
    var y = y0 + r * h, dir = r % 2 ? -1 : 1;
    for (var k = 0; k <= 8; k++) {
      var x = dir > 0 ? x0 + (x1 - x0) * k / 8 : x1 - (x1 - x0) * k / 8;
      pts.push([x, y + 0.018 * Math.sin(k * 1.6 + r)]);
    }
  }
  return pts;
}
function bellyItems(view, lm) {
  var f = torsoFrame(lm);
  if (!f) return [];
  var u = len(f.ex), items = [];
  if (view === "skeleton") {
    items.push(item("lumbar", "lumbar", { polys: spine(f, 0.6, 0.86, 5, 0.11, u), alpha: 0.85, label: toScreen(f, [0.12, 0.68]) }));
    var low = [];
    for (var n = 9; n <= 12; n++) [-1, 1].forEach(function(s) { var r = rib(n, s); low.push({ pts: mapAll(f, smoothOpen(r.bone, 5)), w: 0.03 * u }); if (r.cart) low.push({ pts: mapAll(f, smoothOpen(r.cart, 4)), w: 0.018 * u, color: C.cartilage }); });
    items.push(item("ribs", "ribs", { lines: low, alpha: 0.5, faint: true }));
    var wing = [[0.06, 0.8], [0.18, 0.72], [0.33, 0.71], [0.41, 0.77], [0.39, 0.87], [0.32, 0.94], [0.28, 0.99], [0.25, 1.06], [0.16, 1.11], [0.03, 1.1], [0.05, 1.04], [0.13, 1.0], [0.11, 0.93], [0.08, 0.87]];
    var holes = [-1, 1].map(function(s) { return fEllipse(f, [s * 0.14, 1.055], 0.045, 0.032, 14); });
    items.push(item("pelvis", "pelvis", { polys: [mapAll(f, smoothClosed(wing, 5)), mapAll(f, smoothClosed(mirrorX(wing), 5))], holes: holes, alpha: 0.85, label: toScreen(f, [0.3, 0.8]) }));
    items.push(item("sacrum", "sacrum", { polys: [mapAll(f, smoothClosed([[-0.08, 0.86], [0.08, 0.86], [0.05, 0.96], [0.0, 1.03], [-0.05, 0.96]], 3))], alpha: 0.9 }));
    items.push(item("femur", "femur", { polys: [-1, 1].map(function(s) { return fEllipse(f, [s * 0.26, 1.0], 0.055, 0.045, 16); }), lines: [-1, 1].map(function(s) { return { pts: mapAll(f, [[s * 0.26, 1.0], [s * 0.33, 1.06], [s * 0.33, 1.2]]), w: 0.07 * u }; }), alpha: 0.85, faint: true }));
  } else {
    var path = function(pts, w, color) { return { pts: mapAll(f, pts.length > 2 ? smoothOpen(pts, 4) : pts), w: w * u, color: color }; };
    // At the back: the big blood vessels, then the kidneys with their glands and tubes.
    var kid = { R: [-0.17, 0.76], L: [0.17, 0.73] };
    items.push(item("abdominalAorta", "abdominalAorta", { group: "bellyVessels", lines: [path([[0.02, 0.45], [0.02, 0.93]], 0.035), path([[0.02, 0.93], [0.07, 0.99], [0.13, 1.08]], 0.024), path([[0.02, 0.93], [-0.03, 0.99], [-0.09, 1.08]], 0.024), path([[0.02, 0.735], [0.125, 0.725]], 0.013), path([[0.02, 0.75], [-0.125, 0.755]], 0.013)], fill: C.artery, alpha: 0.85, z: -3, lead: true }));
    items.push(item("inferiorVenaCava", "inferiorVenaCava", { group: "bellyVessels", lines: [path([[-0.04, 0.45], [-0.04, 0.94]], 0.04), path([[-0.04, 0.94], [-0.09, 1.0], [-0.13, 1.08]], 0.026), path([[-0.04, 0.94], [0.03, 1.0], [0.1, 1.09]], 0.026), path([[-0.04, 0.765], [-0.125, 0.77]], 0.015), path([[-0.04, 0.745], [0.125, 0.735]], 0.015)], fill: C.vein, alpha: 0.85, z: -3 }));
    items.push(item("kidneys", "kidney", { group: "kidneys", polys: [fEllipse(f, kid.R, 0.055, 0.085, 18, 0.15), fEllipse(f, kid.L, 0.055, 0.085, 18, -0.15)], fill: "#a0522d", alpha: 0.75, z: -2, lead: true }));
    items.push(item("renalPelvis", "renalPelvis", { group: "kidneys", polys: [fEllipse(f, [-0.135, 0.765], 0.03, 0.022, 12), fEllipse(f, [0.135, 0.735], 0.03, 0.022, 12)], fill: "#f5d0a9", alpha: 0.85, z: -1.5 }));
    items.push(item("ureters", "ureters", { group: "kidneys", lines: [path([[-0.13, 0.78], [-0.11, 0.88], [-0.1, 0.97], [-0.05, 1.05]], 0.012), path([[0.13, 0.75], [0.11, 0.86], [0.1, 0.96], [0.05, 1.05]], 0.012)], fill: "#fde68a", alpha: 0.9, z: -1.5 }));
    items.push(item("adrenals", "adrenals", { group: "kidneys", polys: [[[-0.13, 0.69], [-0.18, 0.64], [-0.22, 0.69]], [[0.13, 0.66], [0.18, 0.61], [0.22, 0.66]]].map(function(p) { return mapAll(f, smoothClosed(p, 3)); }), fill: "#f59e0b", alpha: 0.85, z: -1.5 }));
    items.push(item("spleen", "spleen", { polys: [fEllipse(f, [0.36, 0.6], 0.04, 0.07, 16, -0.3)], fill: "#7e2a6a", alpha: 0.85, z: -1 }));
    // The pancreas: head (in the curve of the duodenum), body, tail (by the spleen).
    var pan = [[-0.07, 0.79], [-0.01, 0.745], [0.1, 0.715], [0.2, 0.695], [0.31, 0.665]], pw = profile([[0, 0.085], [0.2, 0.065], [0.35, 0.05], [1, 0.035]]);
    [["pancreasHead", 0, 0.22, "start", "#f6c48b"], ["pancreasBody", 0.22, 0.68, false, "#f3b878"], ["pancreasTail", 0.68, 1, "end", "#efac66"]].forEach(function(p) {
      items.push(item(p[0], p[0], { group: "pancreas", polys: [mapAll(f, tube(pan, pw, p[1], p[2], p[3]))], fill: p[4], alpha: 0.8, z: -1, lead: p[0] === "pancreasBody" }));
    });
    // The small intestine: the C of the duodenum, then the coils of the jejunum and the ileum, which ends at the cecum.
    items.push(item("duodenum", "duodenum", { group: "smallIntestine", polys: [mapAll(f, tube([[-0.02, 0.7], [-0.09, 0.715], [-0.12, 0.78], [-0.08, 0.85], [0.02, 0.855], [0.08, 0.82]], 0.045, 0, 1))], fill: "#f6b3a3", alpha: 0.85 }));
    var coil = [[0.08, 0.82], [0.17, 0.84]].concat(meander(0.2, -0.19, 0.87, 1.02, 7)), cut = 2 + 3 * 9;
    items.push(item("jejunum", "jejunum", { group: "smallIntestine", lines: [path(coil.slice(0, cut + 1), 0.03)], fill: "#f6b3a3", alpha: 0.85, label: toScreen(f, [0.05, 0.9]), lead: true }));
    items.push(item("ileum", "ileum", { group: "smallIntestine", lines: [path(coil.slice(cut).concat([[-0.23, 0.99], [-0.26, 0.975]]), 0.03)], fill: "#ee9c8a", alpha: 0.85, label: toScreen(f, [-0.05, 0.97]) }));
    // The large intestine, round the edge: cecum, ascending, transverse, descending and sigmoid colon, rectum.
    var colon = function(id, pts, w) { items.push(item(id, id, { group: "largeIntestine", lines: [path(pts, w || 0.07), path(pts, 0.025, "#f0b46a")], fill: "#c97a2b", alpha: 0.8, z: id === "rectum" ? -0.5 : 0, lead: id === "transverseColon" })); };
    items.push(item("cecum", "cecum", { group: "largeIntestine", polys: [fEllipse(f, [-0.275, 0.99], 0.05, 0.045, 16)], fill: "#c97a2b", alpha: 0.8 }));
    colon("ascendingColon", [[-0.28, 0.96], [-0.3, 0.86], [-0.29, 0.77], [-0.24, 0.735]]);
    colon("transverseColon", [[-0.24, 0.735], [-0.1, 0.765], [0.05, 0.795], [0.18, 0.765], [0.29, 0.72]]);
    colon("descendingColon", [[0.29, 0.72], [0.33, 0.8], [0.32, 0.93], [0.29, 0.99]]);
    colon("sigmoidColon", [[0.29, 0.99], [0.22, 1.03], [0.12, 1.03], [0.05, 1.07]]);
    colon("rectum", [[0.05, 1.07], [0.01, 1.12], [0.0, 1.17]], 0.06);
    items.push(item("appendix", "appendix", { group: "largeIntestine", lines: [path([[-0.28, 1.03], [-0.26, 1.07], [-0.245, 1.1]], 0.018)], fill: "#c97a2b", alpha: 0.9 }));
    items.push(item("bladder", "bladder", { polys: [fEllipse(f, [0, 1.07], 0.07, 0.05, 18)], fill: "#fde047", alpha: 0.7, z: 0.5 }));
    // In front: the liver (two lobes), the gallbladder and its duct, the stomach (fundus, body, antrum, pylorus).
    var LIV = smoothClosed([[-0.38, 0.47], [-0.2, 0.45], [0, 0.47], [0.12, 0.49], [0.2, 0.53], [0.1, 0.58], [-0.05, 0.63], [-0.2, 0.68], [-0.33, 0.7], [-0.39, 0.6]], 5);
    items.push(item("liverRight", "liverRight", { group: "liver", polys: [mapAll(f, keep(LIV, [-0.03, 0], [-0.03, 1], [-0.2, 0.55]))], fill: "#9a3b2e", alpha: 0.85, label: toScreen(f, [-0.22, 0.56]), z: 1, lead: true }));
    items.push(item("liverLeft", "liverLeft", { group: "liver", polys: [mapAll(f, keep(LIV, [-0.03, 0], [-0.03, 1], [0.1, 0.52]))], fill: "#ab4a3b", alpha: 0.85, label: toScreen(f, [0.07, 0.52]), z: 1 }));
    items.push(item("gallbladder", "gallbladder", { polys: [fEllipse(f, [-0.15, 0.68], 0.03, 0.045, 14, 0.4)], lines: [path([[-0.135, 0.66], [-0.11, 0.71], [-0.1, 0.76]], 0.012, "#65a30d")], fill: "#65a30d", alpha: 0.9, z: 2 }));
    items.push(item("esophagus", "esophagus", { lines: [path([[0.03, 0.42], [0.08, 0.48], [0.13, 0.5]], 0.03)], fill: "#e9a1a8", alpha: 0.75, z: 0.5 }));
    var sto = [[0.18, 0.49], [0.25, 0.54], [0.29, 0.62], [0.25, 0.72], [0.15, 0.77], [0.05, 0.745], [-0.02, 0.705]], stw = profile([[0, 0.1], [0.1, 0.13], [0.4, 0.14], [0.65, 0.1], [0.85, 0.06], [1, 0.04]]);
    [["stomachFundus", 0, 0.15, "start", "#f7b0bf"], ["stomachBody", 0.15, 0.6, false, "#f59fae"], ["stomachAntrum", 0.6, 0.88, false, "#ef8ca0"], ["pylorus", 0.88, 1, "end", "#e0607e"]].forEach(function(p) {
      items.push(item(p[0], p[0], { group: "stomach", polys: [mapAll(f, tube(sto, stw, p[1], p[2], p[3]))], fill: p[4], alpha: 0.88, z: 1.2, lead: p[0] === "stomachBody" }));
    });
  }
  return items;
}

/* One arm: shoulder S, elbow E, wrist W; s = +1 for the person's left arm. */
function armItems(view, lm, side) {
  var ids = side > 0 ? [POSE.lSh, POSE.lEl, POSE.lWr, POSE.lPinky, POSE.lIndex, POSE.lThumb] : [POSE.rSh, POSE.rEl, POSE.rWr, POSE.rPinky, POSE.rIndex, POSE.rThumb];
  if (!ids.slice(0, 3).every(function(i) { return seen(lm, i, 0.3); })) return [];
  var S = P(lm, ids[0]), E = P(lm, ids[1]), W = P(lm, ids[2]), pk = P(lm, ids[3]), ix = P(lm, ids[4]), th = P(lm, ids[5]);
  var f = torsoFrame(lm), u = f ? len(f.ex) : len(sub(E, S)) * 1.3, tag = side > 0 ? "L" : "R", items = [];
  // Which side of the forearm the little finger is on (for the ulna).
  var fw = sub(W, E), pinkySide = pk ? (dot(perp(fw), sub(pk, W)) >= 0 ? 1 : -1) : 1;
  var ang = jointAngle(S, E, W), bend = Math.max(0, Math.min(1, (180 - ang) / 130));
  if (view === "skeleton") {
    items.push(item("humerus" + tag, "humerus", { polys: bone(S, E, 0.07 * u, 1.9), alpha: 0.9, label: along(S, E, 0.5, 0.09 * u * side) }));
    var off = 0.03 * u;
    items.push(item("ulna" + tag, "ulna", { polys: bone(along(E, W, -0.04, pinkySide * off), along(E, W, 0.97, pinkySide * off), 0.04 * u, 1.7), alpha: 0.9, label: along(E, W, 0.45, pinkySide * 0.1 * u) }));
    items.push(item("radius" + tag, "radius", { polys: bone(along(E, W, 0.03, -pinkySide * off), along(E, W, 1.0, -pinkySide * off * 1.3), 0.04 * u, 1.8), alpha: 0.9, label: along(E, W, 0.6, -pinkySide * 0.1 * u) }));
    if (ix && pk) {
      var base = lerp(W, mid(ix, pk), 0.25), lines = [];
      [pk, mid(pk, ix), ix, th].forEach(function(q) { if (q) lines.push({ pts: [base, lerp(base, q, 1.35)], w: 0.022 * u }); });
      items.push(item("hand" + tag, "handBones", { polys: [ellipse(base, 0.05 * u, 0.05 * u, 14)], lines: lines, alpha: 0.75 }));
    }
  } else {
    var ps = pinkySide, ln = function(pts, w) { return { pts: pts.length > 2 ? smoothOpen(pts, 4) : pts, w: w * u }; };
    items.push(item("triceps" + tag, "triceps", { polys: [spindle(S, E, 0.12, 0.95, (0.26 - 0.05 * bend) * u, 0)], fill: "#8f2d2a", alpha: 0.45, faint: true }));
    items.push(item("brachialis" + tag, "brachialis", { polys: [spindle(S, E, 0.5, 1.02, 0.19 * u, 0, 0.8)], fill: "#a8322e", alpha: 0.75, z: 0.5 }));
    var bw = (0.15 + 0.1 * bend) * u, bt1 = 0.9 - 0.12 * bend;
    items.push(item("biceps" + tag, "biceps", { polys: [spindle(S, E, 0.22, bt1, bw, 0, 0.9)], lines: [{ pts: [along(S, E, bt1, 0), along(S, E, 1.05, 0)], w: 0.02 * u, color: C.tendon }], fill: C.muscle, alpha: 0.85, label: along(S, E, 0.55, 0), z: 1 }));
    items.push(item("deltoid" + tag, "deltoid", { polys: [spindle(along(S, E, -0.12, 0), E, 0, 0.42, 0.27 * u, 0, 0.6)], fill: "#b23a36", alpha: 0.8, z: 2 }));
    // The forearm: the flexors (palm side), the extensors (back, faint) and the brachioradialis on the thumb side.
    items.push(item("extensors" + tag, "forearmExtensors", { group: "forearmMuscles", polys: [spindle(E, W, 0, 0.8, 0.2 * u, 0, 0.7)], fill: "#8f2d2a", alpha: 0.4, faint: true }));
    items.push(item("forearm" + tag, "forearmFlexors", { group: "forearmMuscles", polys: [spindle(E, W, -0.02, 0.78, 0.14 * u, ps * 0.025 * u, 0.7)], fill: "#b23a36", alpha: 0.78, z: 0.5, lead: true }));
    items.push(item("brachioradialis" + tag, "brachioradialis", { group: "forearmMuscles", polys: [spindle(along(S, E, 0.72, -ps * 0.06 * u), along(E, W, 0.92, -ps * 0.05 * u), 0, 1, 0.09 * u, 0, 0.8)], fill: "#c2413c", alpha: 0.82, z: 1 }));
    // Arteries: the brachial artery splits at the elbow into the radial (thumb side) and ulnar (little-finger side).
    items.push(item("brachial" + tag, "brachialArtery", { group: "armArteries", lines: [ln([along(S, E, 0.1, -0.02 * u), along(S, E, 0.6, -0.025 * u), E], 0.022)], fill: C.artery, alpha: 0.95, z: 3, lead: true }));
    items.push(item("radialA" + tag, "radialArtery", { group: "armArteries", lines: [ln([E, along(E, W, 0.5, -ps * 0.04 * u), along(E, W, 1, -ps * 0.035 * u)], 0.016)], fill: C.artery, alpha: 0.95, z: 3 }));
    items.push(item("ulnarA" + tag, "ulnarArtery", { group: "armArteries", lines: [ln([E, along(E, W, 0.5, ps * 0.035 * u), along(E, W, 1, ps * 0.03 * u)], 0.016)], fill: C.artery, alpha: 0.95, z: 3 }));
    items.push(item("veins" + tag, "armVeins", { lines: [ln([along(E, W, 1, -ps * 0.07 * u), along(E, W, 0.5, -ps * 0.085 * u), along(S, E, 0.7, -ps * 0.09 * u), along(S, E, 0.05, -ps * 0.1 * u)], 0.014), ln([along(E, W, 1, ps * 0.065 * u), along(E, W, 0.4, ps * 0.075 * u), along(S, E, 0.9, ps * 0.07 * u), along(S, E, 0.5, ps * 0.05 * u)], 0.014), ln([along(E, W, 0.12, -ps * 0.08 * u), along(S, E, 0.97, ps * 0.065 * u)], 0.012)], fill: C.vein, alpha: 0.9, z: 2.5 }));
    // Nerves: the ulnar (behind the elbow: the funny bone), the median (down the middle) and the radial (round the back of the humerus).
    items.push(item("ulnarNerve" + tag, "ulnarNerve", { group: "armNerves", lines: [ln([along(S, E, 0.1, 0.03 * u * ps), along(S, E, 0.95, 0.05 * u * ps), along(E, W, 0.1, 0.05 * u * ps), along(E, W, 1, 0.04 * u * ps)], 0.014)], fill: C.nerve, alpha: 0.95, z: 3, lead: true }));
    items.push(item("medianNerve" + tag, "medianNerve", { group: "armNerves", lines: [ln([along(S, E, 0.1, -0.035 * u), along(S, E, 0.6, -0.04 * u), along(E, W, 0.05, 0), along(E, W, 1, -ps * 0.008 * u)], 0.013)], fill: C.nerve, alpha: 0.95, z: 3 }));
    items.push(item("radialNerve" + tag, "radialNerve", { group: "armNerves", lines: [ln([along(S, E, 0.15, 0.02 * u), along(S, E, 0.5, -ps * 0.06 * u), along(S, E, 0.9, -ps * 0.07 * u), along(E, W, 0.6, -ps * 0.06 * u), along(E, W, 1, -ps * 0.055 * u)], 0.012)], fill: "#eab308", alpha: 0.95, z: 3 }));
  }
  return items;
}
function legItems(view, lm, side) {
  var ids = side > 0 ? [POSE.lHip, POSE.lKnee, POSE.lAnk, POSE.lHeel, POSE.lToe, POSE.rHip] : [POSE.rHip, POSE.rKnee, POSE.rAnk, POSE.rHeel, POSE.rToe, POSE.lHip];
  if (!ids.slice(0, 3).every(function(i) { return seen(lm, i, 0.3); })) return [];
  var H = P(lm, ids[0]), K = P(lm, ids[1]), A = P(lm, ids[2]), heel = P(lm, ids[3]), toe = P(lm, ids[4]), other = P(lm, ids[5]);
  var f = torsoFrame(lm), u = f ? len(f.ex) : len(sub(K, H)) * 0.9, tag = side > 0 ? "L" : "R", items = [];
  var medial = other ? (dot(perp(sub(K, H)), sub(other, H)) >= 0 ? 1 : -1) : 1;    // which side of the thigh faces the other leg
  if (view === "skeleton") {
    var head = add(H, mul(unit(sub(other || add(H, [1, 0]), H)), 0.06 * u));
    items.push(item("femur" + tag, "femur", { polys: bone(H, K, 0.1 * u, 1.9).concat([ellipse(head, 0.055 * u, 0.055 * u, 16)]), lines: [{ pts: [head, H], w: 0.06 * u }], alpha: 0.9, label: along(H, K, 0.5, -medial * 0.11 * u) }));
    items.push(item("patella" + tag, "patella", { polys: [ellipse(along(H, K, 0.97, 0), 0.05 * u, 0.06 * u, 16)], alpha: 0.95, z: 2 }));
    items.push(item("tibia" + tag, "tibia", { polys: bone(along(K, A, 0.02, medial * 0.015 * u), along(K, A, 0.98, medial * 0.01 * u), 0.065 * u, 1.8), alpha: 0.9, label: along(K, A, 0.5, medial * 0.11 * u) }));
    items.push(item("fibula" + tag, "fibula", { polys: bone(along(K, A, 0.08, -medial * 0.05 * u), along(K, A, 1.02, -medial * 0.045 * u), 0.03 * u, 1.6), alpha: 0.8, label: along(K, A, 0.55, -medial * 0.1 * u) }));
    if (heel && toe) {
      var lines = [{ pts: [A, heel], w: 0.06 * u }];
      [-0.03, -0.015, 0, 0.015, 0.03].forEach(function(o) { lines.push({ pts: [along(A, toe, 0.35, o * u), along(A, toe, 0.95, o * 1.3 * u)], w: 0.02 * u }); });
      items.push(item("foot" + tag, "footBones", { polys: [ellipse(A, 0.045 * u, 0.04 * u, 14)], lines: lines, alpha: 0.8 }));
    }
  } else {
    var m = medial, ln = function(pts, w) { return { pts: pts.length > 2 ? smoothOpen(pts, 4) : pts, w: w * u }; };
    items.push(item("hamstrings" + tag, "hamstrings", { polys: [spindle(H, K, 0.1, 0.9, 0.2 * u, -m * 0.02 * u)], fill: "#8f2d2a", alpha: 0.45, faint: true }));
    items.push(item("adductors" + tag, "adductors", { polys: [spindle(H, K, 0.02, 0.62, 0.12 * u, m * 0.08 * u, 0.7)], fill: "#a8322e", alpha: 0.72 }));
    // The quadriceps: vastus lateralis (outside), vastus medialis (the teardrop above the knee), rectus femoris (middle, on top).
    items.push(item("vastusLateralis" + tag, "vastusLateralis", { group: "quadriceps", polys: [spindle(H, K, 0.1, 0.9, 0.12 * u, -m * 0.065 * u, 0.8)], fill: "#b23a36", alpha: 0.8, z: 0.5 }));
    items.push(item("vastusMedialis" + tag, "vastusMedialis", { group: "quadriceps", polys: [spindle(H, K, 0.45, 0.96, 0.12 * u, m * 0.055 * u, 0.6)], fill: "#b23a36", alpha: 0.8, z: 0.5 }));
    items.push(item("quadriceps" + tag, "rectusFemoris", { group: "quadriceps", polys: [spindle(H, K, 0.06, 0.9, 0.1 * u, 0, 0.8)], lines: [{ pts: [along(H, K, 0.9, 0), along(K, A, 0.12, 0)], w: 0.03 * u, color: C.tendon }], fill: C.muscle, alpha: 0.85, label: along(H, K, 0.45, 0), z: 1, lead: true }));
    items.push(item("sartorius" + tag, "sartorius", { lines: [ln([along(H, K, -0.04, -m * 0.09 * u), along(H, K, 0.35, -m * 0.005 * u), along(H, K, 0.75, m * 0.06 * u), along(K, A, 0.08, m * 0.05 * u)], 0.035)], fill: "#d9534f", alpha: 0.85, z: 1.5 }));
    // The lower leg: the soleus under the two heads of the gastrocnemius (both pull on the Achilles tendon); the tibialis anterior in front.
    items.push(item("soleus" + tag, "soleus", { group: "calf", polys: [spindle(K, A, 0.22, 0.8, 0.17 * u, 0)], lines: [{ pts: [along(K, A, 0.78, 0), heel || A], w: 0.025 * u, color: C.tendon }], fill: "#a8322e", alpha: 0.7 }));
    items.push(item("calf" + tag, "gastrocnemius", { group: "calf", polys: [spindle(K, A, 0.02, 0.55, 0.085 * u, m * 0.04 * u), spindle(K, A, 0.02, 0.5, 0.085 * u, -m * 0.04 * u)], fill: C.muscle, alpha: 0.8, label: along(K, A, 0.28, m * 0.04 * u), z: 0.5, lead: true }));
    items.push(item("tibialis" + tag, "tibialisAnterior", { polys: [spindle(K, A, 0.08, 0.82, 0.07 * u, -m * 0.035 * u)], lines: [{ pts: [along(K, A, 0.82, -m * 0.02 * u), along(K, A, 1.05, m * 0.01 * u)], w: 0.015 * u, color: C.tendon }], fill: "#c2413c", alpha: 0.82, z: 1 }));
    items.push(item("femoralArtery" + tag, "femoralArtery", { lines: [ln([along(H, K, -0.05, m * 0.07 * u), along(H, K, 0.5, m * 0.04 * u), along(H, K, 1.0, 0)], 0.025)], fill: C.artery, alpha: 0.95, z: 3 }));
    items.push(item("saphenous" + tag, "saphenousVein", { lines: [ln([along(H, K, -0.02, m * 0.09 * u), along(H, K, 0.95, m * 0.07 * u), along(K, A, 0.5, m * 0.05 * u), along(K, A, 1.0, m * 0.04 * u)], 0.016)], fill: C.vein, alpha: 0.95, z: 3 }));
    items.push(item("sciatic" + tag, "sciaticNerve", { lines: [ln([along(H, K, 0.0, -m * 0.03 * u), along(H, K, 0.6, -m * 0.02 * u), along(H, K, 1.0, 0), along(K, A, 0.6, -m * 0.01 * u)], 0.022)], fill: C.nerve, alpha: 0.95, z: 3 }));
    items.push(item("femoralNerve" + tag, "femoralNerve", { lines: [ln([along(H, K, -0.05, m * 0.045 * u), along(H, K, 0.12, m * 0.03 * u), along(H, K, 0.3, m * 0.015 * u)], 0.013), ln([along(H, K, 0.12, m * 0.03 * u), along(H, K, 0.42, -m * 0.035 * u)], 0.009), ln([along(H, K, 0.14, m * 0.03 * u), along(H, K, 0.48, m * 0.05 * u)], 0.009)], fill: "#eab308", alpha: 0.95, z: 3 }));
  }
  return items;
}

/* The hand frame: origin at the wrist, y up the hand (1 at the middle knuckle), x toward the thumb side. */
export function handFrame(h) {
  var W = P(h, 0), M = P(h, 9), I = P(h, 5), K = P(h, 17);
  var ey = sub(M, W), ex = perpToward(ey, sub(I, K));
  return frame(W, ex, ey);
}
/* The 27 bones of the hand, named, from 21 hand landmarks. */
export function handBones(h) {
  var f = handFrame(h), u = len(f.ey), out = [];
  var carp = [["Scaphoid", 0.17, 0.11, 0.07], ["Lunate", 0.03, 0.1, 0.065], ["Triquetrum", -0.12, 0.12, 0.06], ["Pisiform", -0.2, 0.17, 0.045],
    ["Trapezium", 0.25, 0.26, 0.06], ["Trapezoid", 0.13, 0.29, 0.05], ["Capitate", 0.0, 0.29, 0.07], ["Hamate", -0.14, 0.28, 0.065]];
  carp.forEach(function(c) { out.push({ id: "carpal-" + c[0].toLowerCase(), info: "carpals", name: c[0] + " (a wrist bone)", polys: [fEllipse(f, [c[1], c[2]], c[3], c[3] * 0.85, 14)], at: toScreen(f, [c[1], c[2]]) }); });
  var fingers = [["Thumb", HAND.thumb], ["Index finger", HAND.index], ["Middle finger", HAND.middle], ["Ring finger", HAND.ring], ["Little finger", HAND.pinky]];
  var baseX = { "Index finger": 0.15, "Middle finger": 0.01, "Ring finger": -0.11, "Little finger": -0.21 };
  fingers.forEach(function(fg) {
    var j = fg[1].map(function(i) { return P(h, i); }), name = fg[0], wd = name === "Thumb" ? 0.085 : name === "Little finger" ? 0.065 : 0.075;
    // The metacarpal: from the wrist bones to the knuckle (the thumb's starts at its own base joint).
    var mA = name === "Thumb" ? lerp(j[0], toScreen(f, [0.25, 0.26]), 0.25) : toScreen(f, [baseX[name], 0.37]), mB = name === "Thumb" ? j[1] : j[0];
    out.push({ id: "metacarpal-" + name, info: "metacarpals", name: name + " metacarpal (palm bone)", polys: bone(lerp(mA, mB, 0.04), lerp(mA, mB, 0.93), wd * u, 1.6), at: lerp(mA, mB, 0.5) });
    var chain = name === "Thumb" ? [j[1], j[2], j[3]] : j, names = name === "Thumb" ? ["proximal", "distal"] : ["proximal", "middle", "distal"];
    for (var k = 0; k < chain.length - 1; k++) {
      var a = chain[k], b = chain[k + 1], last = k === chain.length - 2;
      var b2 = last ? lerp(a, b, 0.85) : lerp(a, b, 0.94);
      out.push({ id: "phalanx-" + name + "-" + names[k], info: "phalanges", name: name + ", " + names[k] + " phalanx", polys: bone(lerp(a, b, 0.07), b2, (wd - 0.01 * k) * u * 0.9, 1.5), at: lerp(a, b2, 0.5) });
    }
  });
  return out;
}
function handItems(view, h) {
  if (!h || h.length < 21) return [];
  var f = handFrame(h), u = len(f.ey), items = [];
  if (view === "skeleton") {
    items.push(item("forearmBones", "radius", { name: "Radius and ulna (forearm, not hand bones)", polys: bone(toScreen(f, [0.13, -0.08]), toScreen(f, [0.16, -0.75]), 0.12 * u, 1.4).concat(bone(toScreen(f, [-0.14, -0.06]), toScreen(f, [-0.16, -0.75]), 0.09 * u, 1.4)), alpha: 0.55, faint: true }));
    handBones(h).forEach(function(b) { items.push(item(b.id, b.info, { name: b.name, polys: b.polys, alpha: 0.92, count: true, label: b.at })); });
  } else {
    var tendons = [], ex = mul(unit(f.ex), u), at = function(x, y) { return toScreen(f, [x, y]); };
    [HAND.index, HAND.middle, HAND.ring, HAND.pinky, HAND.thumb].forEach(function(fg, i) {
      var pts = [at([0.08, 0.0, -0.08, -0.15, 0.15][i], -0.5), at([0.1, 0.0, -0.1, -0.18, 0.18][i], 0.2)].concat(fg.slice(i === 4 ? 1 : 0, 4).map(function(k) { return P(h, k); }));
      tendons.push({ pts: smoothOpen(pts, 4), w: 0.035 * u });
    });
    items.push(item("tendons", "tendons", { lines: tendons, fill: C.tendon, alpha: 0.9, label: P(h, 10) }));
    items.push(item("thumbMuscles", "thumbMuscles", { polys: [mapAll(f, smoothClosed([[0.12, 0.15], [0.3, 0.22], [0.42, 0.42], [0.34, 0.6], [0.2, 0.5], [0.12, 0.32]], 4))], fill: C.muscle, alpha: 0.6, z: -1 }));
    items.push(item("hypothenar", "hypothenar", { polys: [mapAll(f, smoothClosed([[-0.14, 0.2], [-0.27, 0.25], [-0.32, 0.55], [-0.24, 0.85], [-0.17, 0.6]], 4))], fill: "#b23a36", alpha: 0.6, z: -1 }));
    var lum = [HAND.index, HAND.middle, HAND.ring, HAND.pinky].map(function(fg, i) { var x = [0.1, 0.0, -0.1, -0.18][i]; return spindle(at(x + 0.035, 0.42), add(P(h, fg[0]), mul(ex, 0.03)), 0, 1, 0.045 * u, 0, 0.8); });
    items.push(item("lumbricals", "lumbricals", { polys: lum, fill: C.muscle, alpha: 0.55, z: -0.5 }));
    // Arteries: the radial and ulnar arteries come down the wrist and join in the palmar arch, which feeds every finger.
    items.push(item("radialA", "radialArtery", { group: "handArteries", lines: [{ pts: smoothOpen([at(0.2, -0.5), at(0.21, 0.1), at(0.27, 0.25)], 4), w: 0.022 * u }], fill: C.artery, alpha: 0.95, z: 2 }));
    items.push(item("ulnarA", "ulnarArtery", { group: "handArteries", lines: [{ pts: [at(-0.2, -0.5), at(-0.2, 0.2)], w: 0.022 * u }], fill: C.artery, alpha: 0.95, z: 2 }));
    var arch = smoothOpen([at(-0.2, 0.2), at(-0.12, 0.6), at(0.05, 0.66), at(0.22, 0.55), at(0.2, 0.2)], 5);
    var digital = [HAND.index, HAND.middle, HAND.ring, HAND.pinky].map(function(fg, i) { return { pts: [at([0.15, 0.03, -0.09, -0.17][i], 0.64), P(h, fg[1]), P(h, fg[3])], w: 0.016 * u }; });
    items.push(item("palmarArch", "palmarArch", { group: "handArteries", lines: [{ pts: arch, w: 0.022 * u }].concat(digital), fill: C.artery, alpha: 0.95, z: 2, lead: true }));
    items.push(item("medianNerve", "medianNerve", { lines: [{ pts: smoothOpen([at(0.03, -0.5), at(0.03, 0.3), P(h, 2), P(h, 3)], 4), w: 0.022 * u }, { pts: [at(0.03, 0.3), P(h, 6)], w: 0.016 * u }, { pts: [at(0.03, 0.3), P(h, 10)], w: 0.016 * u }], fill: C.nerve, alpha: 0.95, z: 3 }));
    items.push(item("ulnarNerveHand", "ulnarNerve", { lines: [{ pts: smoothOpen([at(-0.12, -0.5), at(-0.15, 0.22), P(h, 18), P(h, 19)], 4), w: 0.018 * u }, { pts: [at(-0.15, 0.22), P(h, 14)], w: 0.013 * u }], fill: "#eab308", alpha: 0.95, z: 3 }));
  }
  return items;
}

/**
 * Everything to draw for a part and a view ("organs" or "skeleton"),
 * from pose landmarks `lm` (33, screen px, {x, y, v}) and hand landmarks
 * `hand` (21, screen px). opts.t: seconds (for the heartbeat).
 * Returns items sorted back to front.
 */
export function bodyShapes(part, view, lm, hand, opts) {
  opts = opts || {};
  var items = [];
  if (part === "head") items = headItems(view, lm);
  else if (part === "chest") items = chestItems(view, lm, opts.t, opts);
  else if (part === "belly") items = bellyItems(view, lm);
  else if (part === "arm") items = armItems(view, lm, 1).concat(armItems(view, lm, -1));
  else if (part === "leg") items = legItems(view, lm, 1).concat(legItems(view, lm, -1));
  else if (part === "hand") items = handItems(view, hand);
  items.forEach(function(it, i) { it.n = i; });          // the order they were made in: an organ's parts in a sensible order
  return items.sort(function(a, b) { return (a.faint ? -10 : 0) + a.z - ((b.faint ? -10 : 0) + b.z); });
}

/* A band of width w (px) along a path of joints. */
function band(pts, w) {
  var left = [], right = [];
  pts.forEach(function(p, i) {
    var d = unit(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])), n = mul(perp(d), w / 2);
    left.push(add(p, n)); right.unshift(sub(p, n));
  });
  var a = unit(sub(pts[0], pts[1])), b = unit(sub(pts[pts.length - 1], pts[pts.length - 2]));
  return smoothClosed([add(pts[0], mul(a, w / 2))].concat(left).concat([add(pts[pts.length - 1], mul(b, w / 2))]).concat(right), 4);
}
/* The areas round the part, to darken behind the drawing (lists of screen px). */
export function region(part, lm, hand) {
  if (part === "hand") {
    if (!hand || hand.length < 21) return [];
    var f = handFrame(hand);
    return [mapAll(f, smoothClosed([[0, -0.6], [0.45, -0.3], [0.9, 0.5], [0.6, 1.9], [0, 2.1], [-0.6, 1.8], [-0.55, 0.4], [-0.3, -0.4]], 5))];
  }
  if (part === "head") { var h = headFrame(lm); return h ? [fEllipse(h, [0, -0.15], 0.72, 1.0, 40)] : []; }
  var t = torsoFrame(lm);
  if (!t) return [];
  if (part === "chest") return [mapAll(t, smoothClosed([[-0.5, -0.26], [0.5, -0.26], [0.48, 0.6], [-0.48, 0.6]], 6))];
  if (part === "belly") return [mapAll(t, smoothClosed([[-0.46, 0.42], [0.46, 0.42], [0.44, 1.18], [-0.44, 1.18]], 6))];
  var u = len(t.ex), chains = part === "arm" ? [[POSE.lSh, POSE.lEl, POSE.lWr], [POSE.rSh, POSE.rEl, POSE.rWr]] : part === "leg" ? [[POSE.lHip, POSE.lKnee, POSE.lAnk], [POSE.rHip, POSE.rKnee, POSE.rAnk]] : [];
  return chains.filter(function(c) { return c.every(function(i) { return seen(lm, i, 0.3); }); }).map(function(c) { return band(c.map(function(i) { return P(lm, i); }), (part === "arm" ? 0.42 : 0.5) * u); });
}

/* ---------- tapping ---------- */
function inPoly(p, poly) {
  var inside = false;
  for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    var a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function polyArea(poly) { var s = 0; for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) s += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]); return Math.abs(s / 2); }
function segDist(p, a, b) {
  var d = sub(b, a), L2 = dot(d, d), t = L2 ? Math.max(0, Math.min(1, dot(sub(p, a), d) / L2)) : 0;
  return len(sub(p, add(a, mul(d, t))));
}
/* The item under point p (screen px). A tap right on something picks the one drawn on top (items come back to
 * front, as drawn), so you get what you see. Failing that, a near miss (within `slop` px of a thin line or a
 * shape's edge) picks the smallest candidate. Faint things lose to the rest. */
export function hitTest(items, p, slop) {
  slop = slop == null ? 6 : slop;
  var onLine = function(it, extra) {
    return it.lines.some(function(l) { for (var i = 1; i < l.pts.length; i++) if (segDist(p, l.pts[i - 1], l.pts[i]) <= l.w / 2 + extra) return true; return false; });
  };
  var top = null;
  items.forEach(function(it) {
    if (it.polys.some(function(poly) { return inPoly(p, poly); }) || onLine(it, 1.5)) { if (!top || !it.faint || top.faint) top = it; }
  });
  if (top) return top;
  var best = null, bestSize = Infinity;
  items.forEach(function(it) {
    var size = Infinity;
    if (onLine(it, slop)) it.lines.forEach(function(l) { var L = 0; for (var k = 1; k < l.pts.length; k++) L += len(sub(l.pts[k], l.pts[k - 1])); size = Math.min(size, (l.w + 8) * Math.max(L, 40)); });
    it.polys.forEach(function(poly) { if (poly.some(function(q, i) { return segDist(p, q, poly[(i + 1) % poly.length]) <= slop; })) size = Math.min(size, polyArea(poly)); });
    if (it.faint) size *= 8;
    if (size < bestSize) { bestSize = size; best = it; }
  });
  return best;
}
/* A point on the item to put its name at: its label point, or the middle of its first shape (one of a pair, not between them). */
export function anchor(it) {
  if (it.label) return it.label;
  var pts = it.polys.length ? it.polys[0] : it.lines.length ? it.lines[0].pts : [];
  if (!pts.length) return null;
  if (!it.polys.length) return pts[Math.floor(pts.length / 2)];
  var s = pts.reduce(function(a, b) { return [a[0] + b[0], a[1] + b[1]]; }, [0, 0]);
  return [s[0] / pts.length, s[1] / pts.length];
}

/* Where to put an item's name dot so that tapping it picks that item: its anchor if nothing is drawn over it
 * there, otherwise the first spot inside it (or along it) where it's on top. */
export function tapPoint(items, it) {
  var a = anchor(it);
  if (!a || hitTest(items, a) === it) return a;
  var cands = [];
  it.polys.slice(0, 3).forEach(function(poly) {
    var c = poly.reduce(function(s, q) { return [s[0] + q[0] / poly.length, s[1] + q[1] / poly.length]; }, [0, 0]);
    cands.push(c);
    [0.55, 0.3, 0.8].forEach(function(r) { for (var k = 0; k < 12; k++) cands.push(lerp(c, poly[Math.floor(k * poly.length / 12)], r)); });
  });
  it.lines.slice(0, 4).forEach(function(l) { [0.5, 0.3, 0.7, 0.15, 0.85].forEach(function(t) { cands.push(l.pts[Math.min(l.pts.length - 1, Math.round(t * (l.pts.length - 1)))]); }); });
  for (var i = 0; i < cands.length; i++) if (hitTest(items, cands[i]) === it) return cands[i];
  return a;
}

/* ---------- a stand-in body, to line up with when nothing is tracked ---------- */
/* A person facing you, filling a W×H view, in screen px. mirrored: their left on your left (a selfie). */
export function guidePose(W, H, mirrored) {
  var h = Math.min(H * 0.9, W * 1.6), cx = W / 2, top = (H - h) / 2, s = mirrored === false ? 1 : -1;
  var at = function(x, y) { return { x: cx + s * x * h, y: top + y * h, v: 1 }; };
  var lm = [];
  var L = { 0: [0, 0.065], 1: [0.012, 0.05], 2: [0.022, 0.05], 3: [0.03, 0.05], 4: [-0.012, 0.05], 5: [-0.022, 0.05], 6: [-0.03, 0.05], 7: [0.05, 0.06], 8: [-0.05, 0.06], 9: [0.017, 0.088], 10: [-0.017, 0.088],
    11: [0.11, 0.18], 12: [-0.11, 0.18], 13: [0.14, 0.33], 14: [-0.14, 0.33], 15: [0.15, 0.46], 16: [-0.15, 0.46], 17: [0.165, 0.5], 18: [-0.165, 0.5], 19: [0.15, 0.51], 20: [-0.15, 0.51], 21: [0.13, 0.48], 22: [-0.13, 0.48],
    23: [0.065, 0.5], 24: [-0.065, 0.5], 25: [0.07, 0.72], 26: [-0.07, 0.72], 27: [0.07, 0.93], 28: [-0.07, 0.93], 29: [0.065, 0.96], 30: [-0.065, 0.96], 31: [0.085, 0.985], 32: [-0.085, 0.985] };
  for (var i = 0; i < 33; i++) lm.push(at(L[i][0], L[i][1]));
  return lm;
}
/* An open hand, palm to the camera, filling the middle of a W×H view. */
export function guideHand(W, H) {
  var k = Math.min(W, H) * 0.3, cx = W / 2, cy = H / 2 + 0.05 * k;
  var pts = [[0, 0.9], [0.25, 0.7], [0.45, 0.5], [0.58, 0.32], [0.68, 0.15], [0.25, 0.0], [0.3, -0.4], [0.32, -0.62], [0.34, -0.82], [0.03, -0.05], [0.04, -0.5], [0.05, -0.75], [0.06, -0.97],
    [-0.17, 0.0], [-0.2, -0.42], [-0.22, -0.65], [-0.23, -0.85], [-0.35, 0.1], [-0.42, -0.22], [-0.46, -0.4], [-0.49, -0.57]];
  return pts.map(function(p) { return { x: cx + p[0] * k, y: cy + p[1] * k, v: 1 }; });
}
/* Smooth landmarks between frames (k: how much of the new reading to take). */
export function smoothLandmarks(prev, next, k) {
  if (!prev || !next || prev.length !== next.length) return next;
  return next.map(function(p, i) { var q = prev[i]; return { x: q.x + (p.x - q.x) * k, y: q.y + (p.y - q.y) * k, v: p.v }; });
}
