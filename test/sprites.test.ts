import test from 'node:test';
import assert from 'node:assert/strict';
import { clearEdgeMatte, drawSprite } from '../src/sprites.ts';
import type { Atlas } from '../src/sprites.ts';

test('matte cleanup removes connected background and preserves enclosed white details', () => {
  const pixels = new Uint8ClampedArray(7 * 7 * 4).fill(255);
  for (let y = 1; y <= 5; y++) for (let x = 1; x <= 5; x++) {
    if (x !== 1 && x !== 5 && y !== 1 && y !== 5) continue;
    const i = (y * 7 + x) * 4;
    pixels[i] = 40; pixels[i + 1] = 80; pixels[i + 2] = 60;
  }
  clearEdgeMatte(pixels, 7, 0, 0, 7, 7, { start: 218, end: 245 });
  assert.equal(pixels[3], 0);
  assert.equal(pixels[(3 * 7 + 3) * 4 + 3], 255);
  assert.equal(pixels[(1 * 7 + 1) * 4 + 3], 255);
});

test('matte flood stays within its cell and keeps partial edge alpha', () => {
  const pixels = new Uint8ClampedArray([230, 230, 230, 200, 255, 255, 255, 255]);
  clearEdgeMatte(pixels, 2, 0, 0, 1, 1, { start: 218, end: 245 });
  assert.equal(pixels[3], 111);
  assert.equal(pixels[7], 255);
});

test('sprite pivots and offsets are applied before mirroring and rotation', () => {
  const calls: unknown[][] = [];
  const ctx = Object.fromEntries(['save', 'translate', 'rotate', 'scale', 'drawImage', 'restore']
    .map(name => [name, (...args: unknown[]) => calls.push([name, ...args])])) as unknown as CanvasRenderingContext2D;
  const atlas = { source: {}, frames: [{ x: 10, y: 20, w: 30, h: 40, pivot: [.25, .75], offset: [.1, -.1] }] } as unknown as Atlas;
  assert(drawSprite(ctx, atlas, 0, 3, 4, 2, 1, true, .2));
  assert.deepEqual(calls.slice(0, 4), [['save'], ['translate', 3, 4], ['rotate', .2], ['scale', -1, 1]]);
  assert.deepEqual(calls[4].slice(2), [10, 20, 30, 40, -.15, -1.7, 1, 2]);
  assert.equal(drawSprite(ctx, atlas, 5, 0, 0, 2), false);
});
