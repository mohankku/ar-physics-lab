/* The benchmark's public tasks: the "dev" split. Their answers are already in
 * core/parts, so nothing here needs hiding; they are the worked examples a
 * model may be shown. The train and held-out tasks are in bench/hidden/
 * (never committed; see bench/grade.js). */
import spring from "../core/parts/spring.js";
import airThrow from "../core/parts/air-throw.js";

const TWO_PI = 2 * Math.PI;

export default [
  {
    id: "spring", split: "dev", topic: "mechanics: oscillation",
    prompt: "My grade 9 class is learning about springs. I want them to find out what sets how fast a ball on a spring bounces: " +
      "the mass of the ball, how stiff the spring is, or how far they pull it.",
    interface: {
      inputs: { mass: { dim: "mass", min: 0.05, max: 1 }, stiffness: { dim: { kg: 1, s: -2 }, min: 5, max: 100 }, pull: { dim: "length", min: 0.02, max: 0.2 } },
      outputs: { period: { dim: "time" }, speed: { dim: "speed" } }
    },
    hidden: {
      period: [
        { kind: "value", set: { mass: 0.5, stiffness: 50, pull: 0.1 }, value: TWO_PI * 0.1, tol: 0.001, says: "0.5 kg on 50 N/m takes 0.2π s a bounce" },
        { kind: "trend", input: "pull", way: "same", says: "pulling further doesn't change the period" },
        { kind: "trend", input: "stiffness", way: "down", says: "a stiffer spring bounces faster" }
      ],
      speed: [
        { kind: "value", set: { mass: 0.2, stiffness: 80, pull: 0.05 }, value: 1, tol: 0.001, says: "0.05 m on 80 N/m with 0.2 kg: 1 m/s through the middle" }
      ]
    },
    reference: spring
  },
  {
    id: "air-throw", split: "dev", topic: "mechanics: drag",
    prompt: "In real life a ball doesn't fly as far as the textbook says, because of the air. I want my grade 10 class to throw a ball " +
      "through air and see how the speed, the angle and how much the air holds it back change how far it lands and how high it goes.",
    interface: {
      inputs: { speed: { dim: "speed", min: 3, max: 30 }, angle: { dim: "none", min: 10, max: 80 }, terminal: { dim: "speed", min: 8, max: 60 },
        gravity: { dim: "accel", min: 1.6, max: 25 } },
      outputs: { range: { dim: "length" }, height: { dim: "length" } }
    },
    hidden: {
      range: [
        { kind: "limit", set: { terminal: 1e5, speed: 20, angle: 45 }, law: ["div", ["pow", "speed", 2], "gravity"], tol: 0.002, says: "with no air, 45° lands v²/g away" },
        { kind: "trend", input: "terminal", way: "up", says: "less drag, farther" }
      ],
      height: [
        { kind: "case", set: { angle: 90, speed: 20, terminal: 10 }, tol: 0.001,
          law: ["mul", ["div", ["pow", "terminal", 2], ["mul", ["num", 2], "gravity"]], ["ln", ["add", ["num", 1], ["div", ["pow", "speed", 2], ["pow", "terminal", 2]]]]],
          says: "straight up with drag ∝ v²: H = (vt²/2g)·ln(1 + v²/vt²)" }
      ]
    },
    reference: airThrow
  }
];
