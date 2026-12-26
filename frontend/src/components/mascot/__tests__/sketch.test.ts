import assert from 'node:assert/strict';
import test from 'node:test';

import { sketchPose, type Pose } from '../sketch.ts';

const POSES = ['wave', 'point', 'sad'] as const;
const FRAMES = [0, 1, 2] as const;

test('a pose is the same every time, and its frames differ', () => {
  for (const pose of POSES) {
    assert.deepEqual(sketchPose(pose, 0), sketchPose(pose, 0));
    assert.notDeepEqual(sketchPose(pose, 0), sketchPose(pose, 1));
  }
});

test('every line is drawable and has a colour', () => {
  for (const pose of POSES) {
    for (const frame of FRAMES) {
      for (const { d, fill, stroke } of sketchPose(pose, frame)) {
        assert.match(d, /^M/);
        assert.doesNotMatch(d, /NaN|Infinity|undefined/);
        assert.ok(fill || stroke);
      }
    }
  }
});

test('only the sad one cries', () => {
  const cries = (pose: Pose) => sketchPose(pose, 0).some(({ fill }) => fill === 'tear');
  assert.deepEqual(POSES.map(cries), [false, false, true]);
});
