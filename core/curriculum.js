/* Where each part sits in the curriculum, and what a lesson with it teaches.
 *
 * Teachers plan against standards, and schools buy what they can show covers
 * them. Each part lists the US Next Generation Science Standards performance
 * expectations it supports (with the Common Core maths standard for the
 * Archimedes solids) and the matching England national curriculum topic. These
 * are the standards an investigation with the part supports, not a claim that
 * one lesson meets every part of them: a teacher checks against their own
 * syllabus, and the lesson plan says so.
 *
 * Every experiment also practises the same science skills (NGSS science and
 * engineering practices): planning a fair test, and analysing the data. */
import { PARTS, theLabel } from "./experiment.js";

export const NGSS = {
  "MS-PS2-2": "Plan an investigation to provide evidence that the change in an object's motion depends on the sum of the forces on the object and the mass of the object.",
  "MS-PS2-3": "Ask questions about data to determine the factors that affect the strength of electric and magnetic forces.",
  "MS-PS2-4": "Construct and present arguments using evidence to support the claim that gravitational interactions are attractive and depend on the masses of interacting objects.",
  "MS-PS3-1": "Construct and interpret graphical displays of data to describe the relationships of kinetic energy to the mass of an object and to the speed of an object.",
  "MS-PS3-5": "Construct, use, and present arguments to support the claim that when the kinetic energy of an object changes, energy is transferred to or from the object.",
  "MS-PS4-1": "Use mathematical representations to describe a simple model for waves that includes how the amplitude of a wave is related to the energy in a wave.",
  "MS-PS4-2": "Develop and use a model to describe that waves are reflected, absorbed, or transmitted through various materials.",
  "MS-PS1-1": "Develop models to describe the atomic composition of simple molecules and extended structures.",
  "MS-LS1-3": "Use argument supported by evidence for how the body is a system of interacting subsystems composed of groups of cells.",
  "MS-LS1-8": "Gather and synthesize information that sensory receptors respond to stimuli by sending messages to the brain for immediate behavior or storage as memories.",
  "MS-ESS1-2": "Develop and use a model to describe the role of gravity in the motions within galaxies and the solar system.",
  "HS-PS2-1": "Analyze data to support the claim that Newton's second law of motion describes the mathematical relationship among the net force on a macroscopic object, its mass, and its acceleration.",
  "HS-PS2-4": "Use mathematical representations of Newton's Law of Gravitation and Coulomb's Law to describe and predict the gravitational and electrostatic forces between objects.",
  "HS-PS2-5": "Plan and conduct an investigation to provide evidence that an electric current can produce a magnetic field and that a changing magnetic field can produce an electric current.",
  "HS-PS4-1": "Use mathematical representations to support a claim regarding relationships among the frequency, wavelength, and speed of waves traveling in various media.",
  "HS-LS1-3": "Plan and conduct an investigation to provide evidence that feedback mechanisms maintain homeostasis.",
  "HS-ESS1-4": "Use mathematical or computational representations to predict the motion of orbiting objects in the solar system."
};
export const CCSS = {
  "8.G.C.9": "Know the formulas for the volumes of cones, cylinders, and spheres and use them to solve real-world and mathematical problems."
};
export const PRACTICES = ["Planning and carrying out investigations", "Analyzing and interpreting data", "Using mathematics and computational thinking", "Engaging in argument from evidence"];

/* part → {ngss, ccss?, england: [topic…], ideas: the big idea, in a sentence} */
export const CURRICULUM = {
  pendulum: { ngss: ["MS-PS2-2", "MS-PS3-5"], england: ["KS3 Physics: motion and forces", "KS3 Physics: energy changes and transfers"],
    idea: "A pendulum's swing time depends on its length and on gravity, not on how heavy it is." },
  drop: { ngss: ["MS-PS2-2", "MS-PS2-4", "HS-PS2-1"], england: ["KS3 Physics: motion and forces (gravity, weight)"],
    idea: "Without much air, everything falls with the same acceleration, whatever its mass." },
  projectile: { ngss: ["MS-PS2-2", "HS-PS2-1"], england: ["KS3 Physics: motion and forces", "KS4 Physics: forces and motion"],
    idea: "A thrown ball's path is the sum of steady sideways motion and falling: launch angle and speed set how far it goes." },
  ramp: { ngss: ["MS-PS2-2", "MS-PS3-1", "HS-PS2-1"], england: ["KS3 Physics: motion and forces", "KS3 Physics: energy changes and transfers"],
    idea: "A steeper ramp gives a bigger share of gravity along the slope, so the ball speeds up faster." },
  light: { ngss: ["MS-PS4-2"], england: ["KS3 Physics: light waves (reflection and refraction)"],
    idea: "Light bounces off a mirror at the angle it came in, and bends when it crosses into a different material." },
  orbit: { ngss: ["MS-ESS1-2", "HS-PS2-4", "HS-ESS1-4"], england: ["KS3 Physics: space physics (gravity, orbits)", "KS4 Physics: space physics"],
    idea: "Gravity holds a satellite in orbit; the farther out it goes, the longer each orbit takes." },
  coil: { ngss: ["MS-PS2-3", "HS-PS2-5"], england: ["KS3 Physics: magnetism and electromagnets", "KS4 Physics: electromagnetic induction"],
    idea: "A magnet moving through a coil makes a voltage; faster, stronger and more turns make more." },
  lens: { ngss: ["MS-PS4-2"], england: ["KS3 Physics: light waves (lenses)", "KS4 Physics: lenses"],
    idea: "A convex lens bends light to form an image; where it forms depends on the lens and on how far away the object is." },
  reaction: { ngss: ["MS-LS1-8"], england: ["KS3 Biology: structure and function of living organisms", "KS4 Biology: the nervous system"],
    idea: "Senses send messages to the brain and the brain to the muscles; that takes time, and it depends on the sense and the task." },
  molecule: { ngss: ["MS-PS1-1"], england: ["KS3 Chemistry: atoms, elements and compounds", "KS4 Chemistry: bonding and structure"],
    idea: "Electron pairs around an atom push apart, so the bonds a carbon makes set the molecule's shape and angles." },
  fill: { ngss: [], ccss: ["8.G.C.9"], england: ["KS3 Mathematics: geometry and measures (volume)"],
    idea: "A cone holds a third of its cylinder and a sphere two thirds: Archimedes' result, poured and measured." },
  heart: { ngss: ["MS-LS1-3", "HS-LS1-3"], england: ["KS3 Biology: gas exchange systems and health", "KS4 Biology: exercise and the heart"],
    idea: "Exercise makes the heart beat faster and breathing deepen; at rest, both come back down." },
  prism: { ngss: ["MS-PS4-2", "HS-PS4-1"], england: ["KS3 Physics: light waves (refraction, colour)"],
    idea: "Glass bends each colour by a different amount, so a prism spreads white light into a rainbow." },
  tube: { ngss: ["MS-PS4-1", "HS-PS4-1"], england: ["KS3 Physics: sound waves (frequency and pitch)"],
    idea: "The air in a pipe rings at a note set by its length: a shorter pipe gives a higher note." }
};

/* The standards for one experiment: its part's, with their words. */
export function standardsFor(desc) {
  const c = CURRICULUM[desc.part] || { ngss: [], england: [] };
  return {
    ngss: c.ngss.map((code) => ({ code, text: NGSS[code] })),
    ccss: (c.ccss || []).map((code) => ({ code, text: CCSS[code] })),
    england: c.england.slice(),
    practices: PRACTICES.slice(),
    idea: c.idea || ""
  };
}

/* What students learn from this experiment, from what it changes and measures. */
export function objectivesFor(desc) {
  const part = PARTS[desc.part], inp = part.inputs[desc.change.key], o = part.outputs[desc.measure];
  const O = theLabel(o.label), I = "the " + inp.label;
  const out = [
    "Predict how " + O + " depends on " + I + ", and give a reason.",
    "Run a fair test: change only " + I + ", keep everything else the same, and repeat each trial.",
    "Record the results in a table and describe the pattern in " + O + "."
  ];
  if (o.lawText && !part.human) out.push("Compare the results with the law " + o.lawText + " (" + o.lawBy.split(":")[0] + ") and explain any difference.");
  else out.push("Explain why the results vary from trial to trial, and how pooling the class's results helps.");
  return out;
}

/* Short codes for a card or a list: "NGSS MS-PS2-2 · MS-PS3-5". */
export function standardsLine(desc) {
  const s = standardsFor(desc), codes = s.ngss.map((x) => x.code).concat(s.ccss.map((x) => x.code));
  return codes.length ? (s.ngss.length ? "NGSS " : "CCSS ") + codes.join(" · ") : "";
}
