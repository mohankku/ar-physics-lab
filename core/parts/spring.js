/* The first written part: a mass on a spring. Plain data, the way an agent
 * would hand it in (see core/partspec.js); it carries no code. Kept as a JS
 * module only so the browser and the test runners can load it without fetch. */
export default {
  format: "physics-lab/part@1",
  id: "spring",
  name: "Spring", noun: "spring",
  about: "A ball on a spring, on a smooth table. Pull it out and let go. It bounces back and forth.",
  area: "mechanics",
  minGrade: 5,
  action: "Pull the ball out, and let go.",
  inputs: {
    mass: { label: "ball's mass", dim: "mass", unit: "kg", min: 0.05, max: 1, def: 0.2 },
    stiffness: { label: "spring stiffness", dim: { kg: 1, s: -2 }, unit: "N/m", min: 5, max: 100, def: 20 },
    pull: { label: "how far it's pulled", dim: "length", unit: "m", min: 0.02, max: 0.2, def: 0.1 }
  },
  state: {
    x: { dim: "length", start: "pull" },
    v: { dim: "speed", start: ["num", 0] }
  },
  // Hooke: the spring pulls back as hard as it's stretched, F = −kx. Newton: a = F/m.
  rates: {
    x: "v",
    v: ["neg", ["mul", ["div", "stiffness", "mass"], "x"]]
  },
  // Movement energy plus the energy stored in the stretch: ½mv² + ½kx².
  energy: ["add", ["mul", ["num", 0.5], ["mul", "mass", ["pow", "v", 2]]], ["mul", ["num", 0.5], ["mul", "stiffness", ["pow", "x", 2]]]],
  energyText: "what the spring stores when stretched it gives back as speed.",
  run: { step: 2e-4, limit: 60, stop: { crossings: "x", count: 5 } },
  outputs: {
    period: { label: "time for one bounce", dim: "time", unit: "s",
      measure: { kind: "period", of: "x" },
      law: ["mul", ["num", 2 * Math.PI], ["sqrt", ["div", "mass", "stiffness"]]],
      lawText: "T = 2π√(m/k)", lawBy: "Hooke's law (1678) with Newton's second law (1687)",
      more: "got longer", less: "got shorter", minGrade: 9 },
    speed: { label: "fastest speed (through the middle)", dim: "speed", unit: "m/s",
      measure: { kind: "max", of: ["abs", "v"] },
      law: ["mul", "pull", ["sqrt", ["div", "stiffness", "mass"]]],
      lawText: "v = A√(k/m)", lawBy: "conservation of energy: ½kA² = ½mv²",
      more: "got faster", less: "got slower", minGrade: 10 }
  },
  references: [
    { output: "period", values: { mass: 0.25, stiffness: 25 }, value: 0.6283, tol: 0.001, kind: "worked",
      cite: "worked by hand: 2π√(0.25/25) = 0.2π s" },
    { output: "speed", values: { mass: 0.2, stiffness: 20, pull: 0.1 }, value: 1, tol: 0.001, kind: "worked",
      cite: "worked by hand: 0.1 × √(20/0.2) = 1 m/s" }
  ],
  sources: [
    { for: "period", cite: "Robert Hooke, Lectures de Potentia Restitutiva (1678)", url: "https://en.wikipedia.org/wiki/Hooke%27s_law" },
    { for: "period", cite: "OpenStax University Physics Vol. 1, §15.1 Simple Harmonic Motion",
      url: "https://openstax.org/books/university-physics-volume-1/pages/15-1-simple-harmonic-motion" },
    { for: "speed", cite: "OpenStax University Physics Vol. 1, §15.2 Energy in Simple Harmonic Motion",
      url: "https://openstax.org/books/university-physics-volume-1/pages/15-2-energy-in-simple-harmonic-motion" }
  ],
  materials: ["spring", "slinky", "ruler", "tape measure", "stopwatch", "timer", "phone", "tablet", "small soft ball", "table"]
};
