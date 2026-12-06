import assert from 'node:assert/strict';
import test from 'node:test';
import { hitTestPieSlice, pointAngleDeg } from '../lib/pieGeometry.ts';

test('computes clockwise angle from 12 o-clock', () => {
  assert.equal(pointAngleDeg(50, 10, 50, 50), 0);
  assert.equal(pointAngleDeg(90, 50, 50, 50), 90);
  assert.equal(pointAngleDeg(50, 90, 50, 50), 180);
  assert.equal(pointAngleDeg(10, 50, 50, 50), 270);
});

test('hit-tests pie wedges accurately for tap and press-hold-drag', () => {
  const segments = [
    { startAngle: 0, endAngle: 180 },
    { startAngle: 180, endAngle: 270 },
    { startAngle: 270, endAngle: 360 },
  ];
  const size = 100;
  const ratio = 0.54;

  // Tap in right half -> wedge 0; bottom-left -> wedge 1; top-left -> wedge 2.
  assert.equal(hitTestPieSlice(85, 50, size, ratio, segments, false), 0);
  assert.equal(hitTestPieSlice(25, 75, size, ratio, segments, false), 1);
  assert.equal(hitTestPieSlice(25, 25, size, ratio, segments, false), 2);

  // Tap inside center hole or far outside -> null (deselect).
  assert.equal(hitTestPieSlice(50, 50, size, ratio, segments, false), null);
  assert.equal(hitTestPieSlice(120, 50, size, ratio, segments, false), null);

  // During active drag, sliding outside outerR continues tracking by angle.
  assert.equal(hitTestPieSlice(120, 50, size, ratio, segments, true), 0);
  assert.equal(hitTestPieSlice(-20, 20, size, ratio, segments, true), 2);
  // Deadzone right at exact center prevents erratic jumps.
  assert.equal(hitTestPieSlice(50, 50, size, ratio, segments, true), null);
});
