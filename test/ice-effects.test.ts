import test from 'node:test';
import assert from 'node:assert/strict';
import { ICE_TICKS } from '../shared/powerups.ts';
import { TICK_RATE } from '../shared/game.ts';
import { iceSound } from '../src/ice-audio.ts';
import { drawIceWave, screenFrost, FrostTrail } from '../src/ice-effects.ts';

test('ice cue has a distinct shatter on release and a quiet tail', () => {
  const sampleRate=44100;
  const ctx={
    sampleRate,
    createBuffer(_:number, length:number) {
      const data=new Float32Array(length);
      return {getChannelData:()=>data};
    }
  } as unknown as BaseAudioContext;
  const data=iceSound(ctx).getChannelData(0);
  assert.ok(data.every(sample=>Number.isFinite(sample) && Math.abs(sample)<=1));
  const release=Math.round(ICE_TICKS/TICK_RATE*sampleRate);
  const peak=(start:number, n:number)=>data.subarray(start,start+n).reduce((v,x)=>Math.max(v,Math.abs(x)),0);
  assert.ok(peak(release,1500)>.25);
  assert.ok(peak(release,1500)>peak(release-1500,1500)*2);
  assert.ok(peak(data.length-250,250)<.005);
});

test('reduced motion and expired waves leave the screen clear', () => {
  const untouched={} as CanvasRenderingContext2D;
  for (const age of [-.01,.2,1.6]) {
    drawIceWave(untouched,1,1,.5,age,age===.2);
    screenFrost(untouched,390,844,age,age===.2);
  }
});

test('frost trails fade after recovery, with no line across position corrections', () => {
  const marks:number[]=[];
  const noop=()=>{};
  const ctx={save:noop,restore:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,fill:noop,
    ellipse:(x:number)=>marks.push(x)} as unknown as CanvasRenderingContext2D;
  const trail=new FrostTrail();
  trail.draw(ctx,1,2,0,true);
  trail.draw(ctx,1.2,2,.1,true);
  assert.deepEqual(marks,[1,1,1.2]);
  marks.length=0;
  trail.draw(ctx,12,2,.2,true);
  assert.deepEqual(marks,[12]);
  marks.length=0;
  trail.draw(ctx,12,2,1.2,false);
  assert.deepEqual(marks,[]);
});
