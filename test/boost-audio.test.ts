import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameAudio } from '../src/audio.ts';

test('running audio repeats only while moving and respects stop, effects volume, mute and visibility', () => {
  const keys = ['document', 'window', 'localStorage', 'AudioContext'];
  const saved = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  let scheduled: (() => void) | undefined;
  let starts = 0;
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = () => ({ connect(next: unknown) { return next; }, gain: param(), frequency: param(),
    threshold: param(), ratio: param(), start() { starts++; }, stop() {} });
  class FakeContext {
    static instance: FakeContext;
    currentTime = 0; state = 'running'; sampleRate = 1000; destination = {};
    constructor() { FakeContext.instance = this; }
    createGain = node; createDynamicsCompressor = node; createOscillator = node;
    createBufferSource = node; createBiquadFilter = node;
    createBuffer() { return { getChannelData: () => new Float32Array(480) }; }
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
    audio.speedRunning(true);
    assert(starts > 0);
    const first = starts;
    FakeContext.instance.currentTime += .13; scheduled(); assert(starts > first);
    audio.speedRunning(false);
    const stopped = starts;
    FakeContext.instance.currentTime += .5; scheduled(); assert.equal(starts, stopped);
    audio.setPreferences({ music: 0, effects: 0, muted: false });
    audio.speedRunning(true); scheduled(); assert.equal(starts, stopped);
    audio.setPreferences({ music: 0, effects: .7, muted: true });
    scheduled(); assert.equal(starts, stopped);
    audio.setPreferences({ music: 0, effects: .7, muted: false });
    document.hidden = true; scheduled(); assert.equal(starts, stopped);
    document.hidden = false;
    FakeContext.instance.currentTime += .13; scheduled(); assert(starts > stopped);
  } finally {
    keys.forEach((key, index) => {
      const descriptor = saved[index];
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
});
