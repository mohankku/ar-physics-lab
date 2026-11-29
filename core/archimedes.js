/**
 * Archimedes' cone, sphere and cylinder, the same size: radius r, the
 * cylinder and cone 2r tall, the sphere 2r across, so the sphere just fits
 * in the cylinder. Their volumes are 1 : 2 : 3:
 *   cone (2/3)πr³, sphere (4/3)πr³, cylinder 2πr³.
 * So 3 cones fill the cylinder, 1½ spheres do, and sphere + cone = cylinder.
 * Here vessels hold water: how much, and how high it stands.
 * Lengths in metres, volumes in m³ (× 1e6 for mL).
 * @module core/archimedes
 */

export var SOLIDS = ["cone", "sphere", "cylinder"];

/** Full volume of each solid of radius r (m³). */
export function volume(kind, r) {
  if (kind === "cone") return 2 / 3 * Math.PI * r * r * r;
  if (kind === "sphere") return 4 / 3 * Math.PI * r * r * r;
  if (kind === "cylinder") return 2 * Math.PI * r * r * r;
  throw new Error("no solid " + kind);
}
/** How tall the vessel is (all are 2r). */
export function height(kind, r) { return 2 * r; }

/**
 * Water of volume v in the vessel (opening up; the cone stands on its
 * point): how high it stands (m), measured from the bottom.
 */
export function levelFor(kind, r, v) {
  var full = volume(kind, r), H = 2 * r;
  v = Math.max(0, Math.min(full, v));
  if (kind === "cylinder") return v / (Math.PI * r * r);
  if (kind === "cone") return Math.cbrt(3 * H * H * v / (Math.PI * r * r));      // V(y) = π r² y³ ÷ 3H²
  // Sphere: a cap of height y holds π y² (3r − y) ÷ 3; it only grows, so bisect.
  var lo = 0, hi = H;
  for (var i = 0; i < 60; i++) { var m = (lo + hi) / 2; if (capVolume(r, m) < v) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/** Water in the vessel up to height y. */
export function volumeAt(kind, r, y) {
  var H = 2 * r; y = Math.max(0, Math.min(H, y));
  if (kind === "cylinder") return Math.PI * r * r * y;
  if (kind === "cone") return Math.PI * r * r * y * y * y / (3 * H * H);
  return capVolume(r, y);
}
export function capVolume(r, y) { return Math.PI * y * y * (3 * r - y) / 3; }
/** The water's surface radius at height y (for drawing it). */
export function surfaceRadius(kind, r, y) {
  if (kind === "cylinder") return r;
  if (kind === "cone") return r * y / (2 * r);
  return Math.sqrt(Math.max(0, y * (2 * r - y)));
}

/**
 * Pour from one vessel into another: as much as there is, or as much as
 * fits. Returns {moved, from, to, full} (volumes in m³; full: the target
 * is now full).
 */
export function pour(from, to, toCapacity) {
  var room = Math.max(0, toCapacity - to), moved = Math.min(from, room);
  return { moved: moved, from: from - moved, to: to + moved, full: to + moved >= toCapacity * (1 - 1e-9) };
}

/**
 * Archimedes' splash: a solid ball of radius r lowered by `depth` (m, from
 * the moment it touches the water at the brim) into a full cylinder of the
 * same radius. The water it pushes out (spills) is the part of the ball
 * under the brim: a cap of height depth, up to the whole ball at 2r.
 */
export function displaced(r, depth) { return capVolume(r, Math.max(0, Math.min(2 * r, depth))); }

/** The water left in the cylinder after the ball has gone right in and come out again: a cone's worth. */
export function leftAfterSplash(r) { return volume("cylinder", r) - volume("sphere", r); }

/** Surfaces: the sphere's skin equals the cylinder's side (4πr²); with the ends the cylinder has 6πr²: 2 : 3 again. */
export function surface(kind, r) {
  if (kind === "sphere") return 4 * Math.PI * r * r;
  if (kind === "cylinder") return 6 * Math.PI * r * r;
  return Math.PI * r * r + Math.PI * r * Math.sqrt(r * r + 4 * r * r);   // cone: base + slant side
}

/** mL from m³. */
export function mL(v) { return v * 1e6; }

/** Friendly pours: 3, 1½, 2½ … */
export function fmtPours(n) {
  var w = Math.floor(n + 1e-6), f = n - w;
  if (Math.abs(f) < 0.05) return String(w);
  if (Math.abs(f - 0.5) < 0.05) return (w ? w : "") + "½";
  return n.toFixed(2);
}
