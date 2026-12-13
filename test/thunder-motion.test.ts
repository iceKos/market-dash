import test from 'node:test';
import assert from 'node:assert/strict';
import { stormKick } from '../src/thunder-effects.ts';

test('thunder shakes only briefly and always covers the viewport', () => {
  for (const [w,h] of [[390,844],[1280,800],[2560,1080]]) {
    assert.equal(stormKick(-.01,w,h,false),undefined);
    assert.equal(stormKick(0,w,h,true),undefined);
    assert.ok(stormKick(0,w,h,false)!.y>5);
    for(let frame=0;frame<64;frame++){
      const kick=stormKick(frame/100,w,h,false)!;
      assert.ok(Math.abs(kick.x) <= w*(kick.scale-1)/2);
      assert.ok(Math.abs(kick.y) <= h*(kick.scale-1)/2);
    }
    assert.equal(stormKick(.64,w,h,false),undefined);
  }
});
