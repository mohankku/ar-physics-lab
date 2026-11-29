/**
 * AR Physics Lab core — the AR engine behind the experiments.
 *
 * Camera, frame timing, on-device color tracking, ball rendering and the
 * physics: free fall, projectiles and pendulums. It knows nothing about lab.html: callers pass in video
 * and canvas elements plus plain numbers, and get plain results back.
 * ES modules, no build step, no dependencies. Video never leaves the device.
 *
 *   import * as AR from "./core/index.js";
 *
 * @module core
 */
export const VERSION = "2.1.0";

export {
  REFERENCE_G, localGravity, fallTime, gravityFromDrop, mean, std, median, percentError,
  fitGravity, fitFreeFall, robustFitFreeFall, fitLine, robustFit
} from "./physics.js";
export { analyzeFall, cleanSamples, frameRate } from "./analysis.js";
export { analyzeProjectile, projectilePath } from "./projectile.js";
export { analyzePendulum, pendulumModel, periodFactor } from "./pendulum.js";
export { simulateFall, AIR_DENSITY, DRAG_COEFFICIENTS } from "./models.js";
export {
  G0, CUSHIONS, istaDropHeight, simulateImpact, dropTest, sweep, maxSafe, parseShockCsv, extractPulse, fitImpact
} from "./impact.js";
export { MU0, COIL, MAGNETS, SAMPLE_DT, fluxLinkage, fluxGradient, emfAt, geometryFactor, momentFromArea, fitOrigin, meanSE, InductionRig } from "./induction.js";
export { STEP as CRANE_STEP, Crane, swayPeriod, zvShaper, trapezoidMove, shapeMove, simulateMove } from "./crane.js";
export { MATERIALS, refract, criticalAngle, indexFrom, LaserPointer } from "./optics.js";
export {
  vec, dirFromAngles, anglesFromDir, reflectDir, refractDir, FIBER, acceptanceAngle, minBendRadius,
  fiberCurve, bendRadii, fiberGuide, trace as traceMaze, insideBox, MAZE_STAGES, REFRACT_MIN_DEG, checkStage
} from "./maze.js";
export {
  NEAR_POINT, PUPIL, MAX_LENSES, BENCH_LENGTHS, LENS_KINDS, lensKind, power as lensPower, sortLenses, systemMatrix, traceRay,
  raysToEye, images as lensImages, view as lensView, PRESETS as LENS_PRESETS, preset as lensPreset,
  CHALLENGES as LENS_CHALLENGES, checkChallenges as lensChallenges
} from "./lens.js";
export {
  AU_KM, SUN_R_KM, LIGHT_S_PER_AU, SOLAR_PLANETS, solarPlanet, SOLAR_SCALES, solarScale, daysSinceJ2000, planetAngle,
  layout as solarLayout, modelRadius, sunRadius, sizeBoost, sizeLike, realKm, lightSeconds, keplerRatio, orbitSpeed,
  nearest as nearestPlanet, visitRadius, fmtDuration, fmtKm
} from "./solar.js";
export {
  zeta, cabs, carg, theta, hardyZ, zeros as zetaZeros, KNOWN_ZEROS, zeroCountEstimate, meanGap, primesUpTo, primeCount,
  psiSteps, psiAt, psiExplicit, onLine, offLineShift, zeroWave, normalizedSpacings, gueSpacing, poissonSpacing,
  histogram, landscapeHeight, ordinal
} from "./zeta.js";
export {
  choose, faceCount, eulerSum, cubeVerts as hyperCubeVerts, cubeEdges as hyperCubeEdges, cells as hyperCells, identity as hyperIdentity,
  rotate as hyperRotate, apply as hyperApply, orthonormalize as hyperOrthonormalize, project as hyperProject, floorShadow, hull,
  unfold as hyperUnfold, squares as hyperSquares, cellSquares as hyperCellSquares, CUBE_NAMES
} from "./hyper.js";
export {
  SOLIDS, volume as solidVolume, levelFor, volumeAt, capVolume, surfaceRadius, pour as pourWater, displaced, leftAfterSplash,
  surface as solidSurface, mL, fmtPours
} from "./archimedes.js";
export {
  PLANETS, circularSpeed, escapeSpeed, keplerPeriod, orbitElements, defaultWarp, Satellite
} from "./orbit.js";
export {
  handOpenness, palmCenter, pinchOpenness, pinchPoint, GestureGate, fitHandVelocity, CatchBall, ThrowBall, SwingBall, RampBall, rampAccel, SURFACES
} from "./gesture.js";
export {
  resolveScale, scaleFromBallWidths, scaleFromPoints, clientToCamera, BALL_DIAMETERS
} from "./calibration.js";
export {
  ColorTracker, COLOR_PRESETS, colorPreset, colorDistSq, isSkinPixel, isBlueBackdrop,
  blobWidthInPixels, blobSizeInPixels
} from "./vision.js";
export { Camera, FrameClock, DEFAULT_CONSTRAINTS } from "./camera.js";
export { FreeFall, HandBall, SPIN } from "./sim.js";
export { FallTrigger, ThrowTrigger } from "./trigger.js";
export { fallPath, drawReplay, drawProjectileReplay, ReplayLoop } from "./replay.js";
export { FrameRing } from "./framebuffer.js";
export * as render from "./render.js";
