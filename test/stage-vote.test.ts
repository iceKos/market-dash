import test from 'node:test';
import assert from 'node:assert/strict';
import { MATCH_STAGES, countStageVotes, isMatchStage, leadingStages } from '../shared/match-setup.ts';

test('stage voting counts only submitted choices and picks the most-voted stage', () => {
  const votes = ['seoul-pop-market', null, 'night-market', 'seoul-pop-market', undefined] as const;
  assert.deepEqual(countStageVotes(votes), {
    supermarket: 0, 'night-market': 1, 'japanese-market': 0, 'seoul-pop-market': 2,
  });
  assert.deepEqual(leadingStages(votes), ['seoul-pop-market']);
});

test('a tie only includes the leaders and no votes defaults to Supermarket', () => {
  assert.deepEqual(leadingStages(['night-market', 'seoul-pop-market']), ['night-market', 'seoul-pop-market']);
  assert.deepEqual(leadingStages([null, undefined]), ['supermarket']);
});

test('only stages available to the party are valid choices', () => {
  assert(MATCH_STAGES.every(isMatchStage));
  assert(!isMatchStage('missing'));
  assert(!isMatchStage('__proto__'));
  assert(!isMatchStage(null));
});
