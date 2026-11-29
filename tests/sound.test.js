import { test, assert } from "./harness.js";
import { pitch, synth, rms, dbfs, noteName, semitones, makeHold, linfit, tubeFreq, tubeSpeed, wavelength, speedOfSound, trigger, V20 } from "../core/sound.js";

const SR = 48000, N = 2048;

test("sound: the pitch of a note, low to high", () => {
  [82.4, 110, 220, 261.6, 440, 880, 1500, 2500].forEach((f) => {
    const p = pitch(synth(f, 0.3, SR, N), SR);
    assert(p && Math.abs(p.f - f) / f < 0.005, f + " Hz → " + (p && p.f.toFixed(2)));
    assert(p.clarity > 0.9, f + " Hz is clear: " + p.clarity.toFixed(2));
  });
  // A voice-like note whose first overtone is louder than the note itself: still the note.
  const v = pitch(synth(150, 0.3, SR, N, { harmonics: [0.6, 1, 0.5, 0.3] }), SR);
  assert(v && Math.abs(v.f - 150) < 1, "strong overtones: still 150 Hz, not 300: " + (v && v.f));
  assert(pitch(synth(220, 0.3, 44100, N), 44100).f > 219, "at 44.1 kHz too");
});

test("sound: silence and noise have no pitch", () => {
  assert(pitch(new Float32Array(N), SR) === null, "silence");
  assert(pitch(synth(440, 0.001, SR, N), SR) === null, "too quiet to count");
  const n = pitch(synth(440, 0, SR, N, { noise: 0.4 }), SR);
  assert(!n || n.clarity < 0.6, "hiss: no clear pitch");
  const noisy = pitch(synth(440, 0.3, SR, N, { noise: 0.1 }), SR);
  assert(noisy && Math.abs(noisy.f - 440) < 3, "a note with some hiss: still 440");
});

test("sound: loudness doesn't change the pitch", () => {
  const q = pitch(synth(330, 0.02, SR, N), SR), l = pitch(synth(330, 0.6, SR, N), SR);
  assert(Math.abs(q.f - l.f) < 0.1, "quiet and loud: the same pitch");
  const rq = rms(synth(330, 0.02, SR, N)), rl = rms(synth(330, 0.6, SR, N));
  assert(Math.abs(rl / rq - 30) < 0.5, "30 times taller waves: " + (rl / rq).toFixed(2));
  assert(Math.abs(dbfs(rl) - dbfs(rq) - 29.5) < 0.2, "about 30 dB louder");
});

test("sound: notes, and wavelengths", () => {
  assert(noteName(440).name === "A4" && noteName(261.63).name === "C4" && noteName(452).cents === 47, "A4, C4, and 47 cents sharp");
  assert(Math.abs(semitones(220, 440) - 12) < 1e-9, "an octave: 12 semitones");
  assert(Math.abs(wavelength(343) - 1) < 1e-9 && Math.abs(wavelength(1000) - 0.343) < 1e-9, "343 Hz: 1 m; 1000 Hz: 34.3 cm");
  assert(Math.abs(speedOfSound(20) - 343.4) < 0.1 && Math.abs(speedOfSound(0) - 331.3) < 1e-9, "faster in warm air");
  assert(V20 === 343, "343 m/s");
  const b = synth(500, 0.3, SR, N, { phase: 1 }), t = trigger(b);
  assert(b[t - 1] < 0 && b[t] >= 0 && t < SR / 500 + 2, "a rising zero crossing within one wave");
});

test("sound: a held note is caught once", () => {
  const h = makeHold({ need: 0.5 });
  let caught = [];
  for (let i = 0; i <= 30; i++) { const r = h.push(i / 30, { f: 220 * (1 + 0.004 * Math.sin(i)), clarity: 0.95 }, 0.1); if (r.note) caught.push(r.note); }
  assert(caught.length === 1 && Math.abs(caught[0].f - 220) < 1.5, "held a second: caught once, 220 Hz");
  // A sliding note isn't steady.
  const s = makeHold({ need: 0.5 }); let any = false;
  for (let i = 0; i <= 30; i++) if (s.push(i / 30, { f: 200 * Math.pow(1.03, i), clarity: 0.95 }, 0.1).note) any = true;
  assert(!any, "a slide: nothing caught");
  // Change note: caught again.
  for (let i = 31; i <= 60; i++) { const r = h.push(i / 30, { f: 330, clarity: 0.95 }, 0.1); if (r.note) caught.push(r.note); }
  assert(caught.length === 2 && Math.abs(caught[1].f - 330) < 1, "a new note: caught");
  // A gap of silence, then the same note again: caught again.
  h.push(2.1, null, 0);
  for (let i = 64; i <= 90; i++) { const r = h.push(i / 30, { f: 330, clarity: 0.95 }, 0.1); if (r.note) caught.push(r.note); }
  assert(caught.length === 3, "after a gap, the same note again");
});

test("sound: the speed of sound from tubes", () => {
  const e = 0.004, pts = [0.2, 0.15, 0.1, 0.075].map((L) => ({ L, f: tubeFreq(L, 343, e) }));
  assert(Math.abs(pts[0].f - 343 / (4 * 0.204)) < 1e-9, "a 20 cm straw: " + pts[0].f.toFixed(0) + " Hz");
  const s = tubeSpeed(pts);
  assert(Math.abs(s.v - 343) < 0.01 && Math.abs(s.e - e) < 1e-6 && s.r2 > 0.9999, "back out: 343 m/s, end correction 4 mm");
  const l = linfit([1, 2, 3], [2, 4, 6]);
  assert(Math.abs(l.b - 2) < 1e-9 && Math.abs(l.a) < 1e-9 && l.r2 > 0.999, "a line");
  assert(tubeSpeed([{ L: 0.1, f: 800 }]) === null, "one tube can't tell");
});
