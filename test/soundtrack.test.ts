import assert from 'node:assert/strict';
import test from 'node:test';
import { ARENAS } from '../shared/game.ts';
import { fusePhase, SEOUL_SALE_BEAT_SECONDS } from '../src/audio.ts';
import { tracks, pitch } from '../src/soundtrack.ts';

test('the spill alarm accelerates only during the warning, then stops at impact', () => {
  assert.deepEqual([7,2.01,2,1.51,1.5,1,.75,.5,.25,.01,0,-.2].map(fusePhase),
    [0,0,6,6,5,4,3,2,1,1,0,0]);
});

test('each arena has a complete score and the Seoul sale cue keeps the concert tempo', () => {
  assert.deepEqual(Object.keys(tracks).sort(),Object.keys(ARENAS).sort());
  assert.equal(tracks['seoul-pop-market'].bpm * SEOUL_SALE_BEAT_SECONDS,60);
  const themes = Object.values(tracks);
  assert.equal(new Set(themes.map(theme=>JSON.stringify(theme.hook))).size,themes.length);
  for (const { chords,hook,answer,bpm,swing } of themes) {
    assert.ok(bpm>0 && swing>=0 && swing<1);
    assert.equal(chords.length,8);
    assert.equal(hook.length,8);
    assert.equal(answer.length,4);
    for (const bar of [...hook,...answer]) assert.equal(bar.length,8);
    for (const bar of chords) assert.ok(bar.length>=4);
    for (const midi of [...chords,...hook,...answer].flat()) {
      assert.ok(Number.isInteger(midi) && (midi===0 || pitch(midi)>32 && pitch(midi)<2500));
    }
  }
});
