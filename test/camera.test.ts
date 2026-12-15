import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, DEPTH } from '../shared/game.ts';
import { SCENE_TILT } from '../src/art.ts';
import { followCameraZ } from '../src/camera.ts';

test('portrait checkout stays just above the controls, including the bottom safe area', () => {
  for (const [height, inset] of [[752, 100], [844, 116], [956, 116]]) {
    const zoom = height / 14.4;
    const focus = followCameraZ(DEPTH, height, zoom, inset);
    const screenY = (z: number) => height / 2 + (z - focus) * zoom * SCENE_TILT;
    assert.ok(Math.abs(screenY(DEPTH) - (height - inset)) < 1);
    for (const arena of Object.values(ARENAS)) {
      for (const pad of arena.pads) {
        assert.equal(followCameraZ(pad.z, height, zoom, inset), focus);
        assert.ok(screenY(pad.z) > height / 2);
      }
    }
  }
});

test('portrait camera follows the driver back up the aisle and keeps the upper limit', () => {
  const focus = (z: number) => followCameraZ(z, 752, 752 / 14.4, 100);
  assert.equal(focus(10), 8.7);
  assert.equal(focus(0), 3);
});
