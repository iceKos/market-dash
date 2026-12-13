import assert from 'node:assert/strict';
import test from 'node:test';
import { basketMotion } from '../src/market-motion.ts';

test('the nearest removed product animates once and existing cargo keeps its slot contents', () => {
  const basket = basketMotion();
  const sources = [{ x: 1, z: 10, type: 0 }, { x: 4, z: 10, type: 0 }, { x: 4.1, z: 10, type: 1 }];
  basket.update([3], sources, 4, 10, 0);
  basket.update([0,3], sources, 4, 10, 1);
  assert.equal(basket.position(0,5,4,.36,1,false)?.x,4);
  assert.equal(basket.position(1,5,4,.36,1,false),undefined);
  assert.deepEqual(sources.map(s=>s.x),[1,4.1]);
  basket.update([0,1,3], sources, 4, 10, 1.1);
  assert.ok(basket.position(0,5,4,.36,1.1,false)!.t>0);
  assert.equal(basket.position(1,5,4,.36,1.1,false)?.t,0);
  assert.equal(basket.position(0,5,4,.36,1.33,false),undefined);
  assert.ok(basket.landing(1.41)>0);
});

test('duplicate items, spills and reconnects do not replay old pickup effects', () => {
  const basket = basketMotion();
  const sources = [{ x: 5, z: 6, type: 1 }];
  basket.update([1], sources, 5, 6, 0);
  basket.update([1,1], sources, 5, 6, 1);
  assert.equal(basket.position(0,5,4,.36,1.1,true),undefined);
  assert.ok(basket.position(1,5,4,.36,1.1,true)!.x>5);
  basket.update([], [], 5, 6, 1.2);
  assert.equal(basket.landing(1.3),Infinity);
  basket.reset();
  basket.update([1,1], [], 5, 6, 2);
  assert.equal(basket.position(1,5,4,.36,2,true),undefined);
  assert.equal(basket.landing(2),Infinity);
});
