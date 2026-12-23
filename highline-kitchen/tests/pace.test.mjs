import test from 'node:test';
import assert from 'node:assert/strict';
import './web-imports.mjs';
import { createPace } from '../public/js/3d/pace.js';
const { sharpRatio, movingRatios } = await import('../public/js/3d/screen.js');

const STEPS = [0.6, 0.75, 0.9, 1, 1.25, 1.5];
/** A device that needs `cost(ratio)` ms per picture; screens show at most one every `beat` ms. */
const run = (pace, cost, pictures, beat = 16.7) => { let changes = 0; for (let i = 0; i < pictures; i++) if (pace.tick(Math.max(beat, cost(pace.ratio)))) changes++; return changes; };

test('a slow phone goes coarser until it moves smoothly', () => {
  const p = createPace({ steps: STEPS, start: 5 });
  run(p, (r) => 28 * r * r, 200);
  assert.ok(28 * p.ratio ** 2 <= 26, `still slow at ${p.ratio}`);
  assert.ok(p.ratio >= 0.75, 'not coarser than needed');
});

test('a fast device goes up to the finest picture and stays there', () => {
  const p = createPace({ steps: STEPS, start: 3 });
  run(p, () => 4, 400);
  assert.equal(p.ratio, 1.5);
  assert.equal(run(p, () => 4, 400), 0);
});

test('too slow even at the coarsest: extras are left out', () => {
  const p = createPace({ steps: STEPS, start: 3 });
  run(p, (r) => 90 * r, 200);
  assert.equal(p.ratio, 0.6); assert.equal(p.weak, true);
});

test('a screen that shows only 30 pictures a second does not cost sharpness', () => {
  const p = createPace({ steps: STEPS, start: 5 });
  run(p, () => 5, 300, 33.4);
  assert.equal(p.ratio, 1.5); assert.equal(p.weak, false);
});

test('a pause between movements is not a slow picture', () => {
  const p = createPace({ steps: STEPS, start: 3 });
  for (let i = 0; i < 100; i++) p.tick(9000);
  p.tick(0); p.tick(NaN); p.tick(-5);
  assert.equal(p.ratio, 1);
});

test('it does not swing back and forth on a device at the limit', () => {
  const p = createPace({ steps: STEPS, start: 5 });
  run(p, (r) => 22 * r * r, 300);
  assert.ok(run(p, (r) => 22 * r * r, 1200) <= 6);
});

test('the sharp picture fits the screen and the memory of the device', () => {
  assert.equal(sharpRatio(1280, 720, 1, true), 1); // an ordinary screen: its own pixels
  assert.equal(sharpRatio(1280, 720, 3, true), 2);
  assert.ok(sharpRatio(390, 420, 3, false) > 2 && sharpRatio(390, 420, 3, false) <= 2.5);
  const big = sharpRatio(3840, 2160, 2, true); assert.ok(big * big * 3840 * 2160 <= 4.41e6, 'a 4K window stays affordable');
  assert.ok(sharpRatio(0, 0, 2, true) > 0);
});

test('a moving picture never starts above what the screen shows', () => {
  for (const [dpr, high] of [[1, true], [2, true], [1.25, true], [2, false], [3, false], [0.8, false]]) {
    const { steps, start } = movingRatios(dpr, high);
    assert.ok(steps.length && start >= 0 && start < steps.length, `a valid start at dpr ${dpr}`);
    assert.ok(steps[start] <= Math.max(0.6, dpr) && steps.every((x, i) => !i || x > steps[i - 1]));
  }
});
