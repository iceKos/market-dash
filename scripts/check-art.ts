import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARENAS } from '../shared/game.ts';
import { CHARACTERS } from '../shared/characters.ts';
import { CHARACTER_ART, COMMON_ART, STAGE_ART } from '../src/art.ts';
import type { AtlasSpec } from '../src/art.ts';

const root = fileURLToPath(new URL('../public/', import.meta.url));
const paths = new Set<string>();
function asset(path: string) {
  assert(!path.startsWith('/') && !path.split('/').includes('..'), `Invalid asset path: ${path}`);
  const bytes = readFileSync(resolve(root, path));
  assert(bytes.length > 0, `Empty asset: ${path}`);
  paths.add(path);
  return bytes;
}
function atlas(spec: AtlasSpec) {
  const bytes = asset(spec.path);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `Expected PNG atlas: ${spec.path}`);
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  assert(Number.isInteger(spec.columns) && spec.columns > 0 && spec.columns <= width);
  assert(Number.isInteger(spec.rows) && spec.rows > 0 && spec.rows <= height);
  if (spec.rowEdges) {
    assert.equal(spec.rowEdges.length, spec.rows + 1);
    assert.equal(spec.rowEdges[0], 0); assert.equal(spec.rowEdges.at(-1), 1);
    spec.rowEdges.slice(1).forEach((edge, i) => assert(edge > spec.rowEdges![i], `Invalid row edges: ${spec.path}`));
  }
  if (spec.matte) assert(spec.matte.start >= 0 && spec.matte.start < spec.matte.end && spec.matte.end <= 255);
  if (spec.trimAlpha !== undefined) assert(spec.trimAlpha > 0 && spec.trimAlpha <= 255);
  const pair = (value: readonly number[]) => assert(value.length === 2 && value.every(Number.isFinite));
  if (spec.pivot) pair(spec.pivot);
  for (const [key, frame] of Object.entries(spec.frames ?? {})) {
    const index = Number(key), column = index % spec.columns, row = Math.floor(index / spec.columns);
    assert(Number.isInteger(index) && index >= 0 && index < spec.columns * spec.rows);
    if (frame.pivot) pair(frame.pivot);
    if (frame.offset) pair(frame.offset);
    if (frame.crop) {
      const [x, y, w, h] = frame.crop;
      assert(frame.crop.length === 4 && frame.crop.every(Number.isInteger) && w > 0 && h > 0);
      assert(x >= Math.round(column / spec.columns * width) && x + w <= Math.round((column + 1) / spec.columns * width));
      assert(y >= Math.round((spec.rowEdges?.[row] ?? row / spec.rows) * height));
      assert(y + h <= Math.round((spec.rowEdges?.[row + 1] ?? (row + 1) / spec.rows) * height));
    }
  }
}
assert.equal(CHARACTER_ART.length, CHARACTERS.length);
CHARACTER_ART.forEach((character, i) => {
  atlas(character.atlas);
  assert.equal(character.atlas.columns, 5); assert.equal(character.atlas.rows, 3);
  assert(character.height > 0 && character.driverOffset >= 0);
  assert.equal(character.viewOffsets.length, 5);
  character.viewOffsets.forEach(pair => assert(pair.length === 2 && pair.every(Number.isFinite)));
  asset(`art/portraits/${CHARACTERS[i].portrait}.png`);
});
Object.values(COMMON_ART).forEach(atlas);
for (const arena of Object.values(ARENAS)) {
  const art = STAGE_ART[arena.id];
  assert(art, `Missing art for ${arena.id}`);
  assert.equal(art.goods.length, arena.goods.length, `${arena.id}: goods`);
  assert.equal(art.receipts.length, arena.goods.length, `${arena.id}: receipts`);
  assert.equal(art.stalls.length, arena.shelves.length, `${arena.id}: stalls`);
  Object.values(art.atlases).forEach(atlas);
  const cashier = art.atlases.cashier ?? COMMON_ART.cashier;
  assert.equal(cashier.columns * cashier.rows, 6, `${arena.id}: cashier poses`);
  asset(art.preview); art.receipts.forEach(asset);
  if (art.backdrop) {
    asset(art.backdrop.path); assert(art.backdrop.split > 0 && art.backdrop.split < 1);
  }
  const specs: Record<string, AtlasSpec> = { ...COMMON_ART, ...art.atlases };
  for (const ref of [...art.goods, ...art.stalls, art.counter]) {
    const spec = specs[ref.atlas];
    assert(spec, `${arena.id}: unknown atlas ${ref.atlas}`);
    assert(Number.isInteger(ref.frame) && ref.frame >= 0 && ref.frame < spec.columns * spec.rows,
      `${arena.id}: invalid frame ${ref.atlas}/${ref.frame}`);
  }
  art.stalls.forEach(stall => assert(stall.height > 0 && Number.isFinite(stall.signInset)));
  assert(art.pickup.size > 0 && art.stallGlow >= 0 && art.stallGlow <= 1);
}
console.log(`Art check passed: ${paths.size} assets, ${CHARACTER_ART.length} characters, ${Object.keys(ARENAS).length} stages.`);
