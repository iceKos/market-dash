import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameAudio } from '../src/audio.ts';
import { ARENAS, TICK_RATE } from '../shared/game.ts';
import { PowerKind, SPEED_MULTIPLIER, WALK_SPEED } from '../shared/powerups.ts';

test('walking and boost audio follow movement and respect effects volume, mute and visibility', () => {
  const keys = ['document', 'window', 'localStorage', 'AudioContext'];
  const saved = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  let scheduled: (() => void) | undefined;
  let starts = 0;
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = () => ({ connect(next: unknown) { return next; }, gain: param(), frequency: param(),
    delayTime: param(), pan: param(), detune: param(), setPeriodicWave() {},
    threshold: param(), ratio: param(), start() { starts++; }, stop() {} });
  class FakeContext {
    static instance: FakeContext;
    currentTime = 0; state = 'running'; sampleRate = 1000; destination = {};
    constructor() { FakeContext.instance = this; }
    createGain = node; createDynamicsCompressor = node; createOscillator = node;
    createPeriodicWave() { return {}; }
    createDelay = node; createStereoPanner = node;
    createBufferSource = node; createBiquadFilter = node;
    createBuffer(_channels:number, length:number) { return { getChannelData: () => new Float32Array(length) }; }
  }
  const document = Object.assign(new EventTarget(), { hidden: false });
  try {
    Object.defineProperties(globalThis, {
      document: { configurable: true, value: document },
      window: { configurable: true, value: { setInterval(callback: () => void) { scheduled = callback; } } },
      localStorage: { configurable: true, value: { getItem: () => '{"music":0,"effects":0.72,"muted":false}', setItem() {} } },
      AudioContext: { configurable: true, value: FakeContext },
    });
    const audio = createGameAudio(); audio.unlock();
    assert(scheduled);
    assert.equal(starts, 0);
    audio.movement(WALK_SPEED);
    assert(starts > 0);
    const firstWalk = starts;
    FakeContext.instance.currentTime += .13; scheduled(); assert.equal(starts, firstWalk);
    FakeContext.instance.currentTime += .15; scheduled(); assert(starts > firstWalk);
    audio.movement(WALK_SPEED * SPEED_MULTIPLIER, true);
    const firstRun = starts;
    FakeContext.instance.currentTime += .13; scheduled(); assert(starts > firstRun);
    audio.movement(0);
    const stopped = starts;
    FakeContext.instance.currentTime += .5; scheduled(); assert.equal(starts, stopped);
    audio.setPreferences({ music: 0, effects: 0, muted: false });
    audio.movement(WALK_SPEED); scheduled(); assert.equal(starts, stopped);
    audio.setPreferences({ music: 0, effects: .7, muted: true });
    scheduled(); assert.equal(starts, stopped);
    audio.setPreferences({ music: 0, effects: .7, muted: false });
    document.hidden = true; scheduled(); assert.equal(starts, stopped);
    document.hidden = false;
    FakeContext.instance.currentTime += .13; scheduled(); assert(starts > stopped);
    audio.movement(0);
    const beforeScan = starts;
    audio.play('scan');
    assert.equal(starts - beforeScan, 2);
    const afterScan = starts;
    audio.play('checkout');
    assert.equal(starts - afterScan, 5);
    const beforeFuse = starts;
    const fuse = (distance:number,seconds:number) =>
      audio.fuses([[1,0,0,PowerKind.Spill,seconds*TICK_RATE]],0,{x:distance,z:0});
    fuse(10,1.8);
    assert.equal(starts,beforeFuse);
    fuse(1,1.8);
    assert.equal(starts,beforeFuse+2);
    fuse(1,1.7);
    assert.equal(starts,beforeFuse+2);
    fuse(1,.3);
    assert.equal(starts,beforeFuse+4);

    const beforeStorm = starts;
    audio.play('thunder');
    assert.ok(starts > beforeStorm);
    const firstClap = starts;
    audio.play('thunder');
    assert.equal(starts, firstClap, 'simultaneous strikes share a clap');
    FakeContext.instance.currentTime += .5;
    audio.setPreferences({music:.5,effects:0,muted:false});
    audio.play('thunder');
    assert.equal(starts, firstClap, 'effects volume still mutes thunder');
    for(const arena of Object.values(ARENAS)) {
      const beforeMusic=starts;
      audio.musicMode('playing',arena.id);
      for(let i=0;i<720;i++) {
        FakeContext.instance.currentTime+=.12;
        scheduled();
      }
      assert.ok(starts>beforeMusic,arena.id);
    }
  } finally {
    keys.forEach((key, index) => {
      const descriptor = saved[index];
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
});
