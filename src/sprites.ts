import { artUrl } from './art.ts';
import type { AtlasSpec } from './art.ts';

export type SpriteFrame = {
  x: number; y: number; w: number; h: number;
  pivot: readonly [number, number];
  offset: readonly [number, number];
};
export type Atlas = { source: CanvasImageSource; frames: SpriteFrame[]; ready: Promise<void> };

// Only clear pale pixels connected to a cell's background. White eyes/clothes
// enclosed by the subject retain their original alpha.
export function clearEdgeMatte(data: Uint8ClampedArray, width: number, left: number, top: number,
  right: number, bottom: number, matte: NonNullable<AtlasSpec['matte']>) {
  const w = right - left, h = bottom - top;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let read = 0, write = 0;
  const visit = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const cell = y * w + x;
    if (visited[cell]) return;
    visited[cell] = 1;
    const i = ((top + y) * width + left + x) * 4;
    const darkest = Math.min(data[i], data[i + 1], data[i + 2]);
    if (data[i + 3] !== 0 && darkest <= matte.start) return;
    if (darkest > matte.start) data[i + 3] *= Math.max(0, (matte.end - darkest) / (matte.end - matte.start));
    queue[write++] = cell;
  };
  for (let x = 0; x < w; x++) { visit(x, 0); visit(x, h - 1); }
  for (let y = 0; y < h; y++) { visit(0, y); visit(w - 1, y); }
  while (read < write) {
    const cell = queue[read++], x = cell % w, y = Math.floor(cell / w);
    visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1);
  }
}

// The production build and raw PNG fallback use identical cell boundaries.
export function measureFrames(spec: AtlasSpec, data: Uint8ClampedArray, width: number, height: number) {
  const frames: SpriteFrame[] = [];
  for (let row = 0; row < spec.rows; row++) for (let column = 0; column < spec.columns; column++) {
    const index = row * spec.columns + column;
    const left = Math.round(column / spec.columns * width);
    const right = Math.round((column + 1) / spec.columns * width);
    const top = Math.round((spec.rowEdges?.[row] ?? row / spec.rows) * height);
    const bottom = Math.round((spec.rowEdges?.[row + 1] ?? (row + 1) / spec.rows) * height);
    if (spec.matte) clearEdgeMatte(data, width, left, top, right, bottom, spec.matte);
    let x0 = right, x1 = left - 1, y0 = bottom, y1 = top - 1;
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
      if (data[(y * width + x) * 4 + 3] < (spec.trimAlpha ?? 156)) continue;
      x0 = Math.min(x, x0); x1 = Math.max(x, x1);
      y0 = Math.min(y, y0); y1 = Math.max(y, y1);
    }
    const override = spec.frames?.[index];
    const [x, y, w, h] = override?.crop ?? [x0, y0, Math.max(0, x1 - x0 + 1), Math.max(0, y1 - y0 + 1)];
    if (w > 0 && h > 0 && (x < left || y < top || x + w > right || y + h > bottom)) {
      throw new Error(`Sprite crop outside cell: ${spec.path} frame ${index}`);
    }
    frames.push({ x, y, w, h, pivot: override?.pivot ?? spec.pivot ?? [.5, 1], offset: override?.offset ?? [0, 0] });
  }
  return frames;
}

type PackedArt = Record<string,{ url:string; frames?:SpriteFrame[] }>;
declare const __PACKED_ART__: PackedArt;
const packed: PackedArt = typeof __PACKED_ART__ === 'undefined' ? {} : __PACKED_ART__;

export function packedUrl(path:string) {
  return artUrl(packed[path]?.url ?? path);
}

export function loadAtlas(spec: AtlasSpec): Atlas {
  const image = new Image();
  let entry: PackedArt[string] | undefined = packed[spec.path];
  image.decoding = 'async';
  const atlas: Atlas = { source: image, frames: [], ready: Promise.resolve() };
  atlas.ready = new Promise<void>((resolve, reject) => {
    image.onerror = () => {
      if (!entry) return reject(new Error(`Cannot load sprite atlas: ${spec.path}`));
      entry = undefined;
      image.src = artUrl(spec.path);
    };
    image.onload = () => {
      try {
        if (entry?.frames) {
          atlas.frames = entry.frames;
          resolve();
          return;
        }
        const surface = document.createElement('canvas');
        surface.width = image.width; surface.height = image.height;
        const ctx = surface.getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        const pixels = ctx.getImageData(0, 0, image.width, image.height);
        const { data } = pixels;
        atlas.frames = measureFrames(spec, data, image.width, image.height);
        if (spec.matte) { ctx.putImageData(pixels, 0, 0); atlas.source = surface; }
        resolve();
      } catch (error) { reject(error); }
    };
  });
  // Rendering can fall back while assets load. Keep failures visible in diagnostics.
  void atlas.ready.catch(error => console.error(error));
  image.src = packedUrl(spec.path);
  return atlas;
}

export function drawSprite(ctx: CanvasRenderingContext2D, atlas: Atlas, index: number,
  x: number, y: number, height: number, width?: number, mirror = false, angle = 0) {
  const frame = atlas.frames[index];
  if (!frame || frame.w <= 0 || frame.h <= 0) return false;
  const w = width ?? height * frame.w / frame.h;
  ctx.save(); ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(atlas.source, frame.x, frame.y, frame.w, frame.h,
    -w * frame.pivot[0] + frame.offset[0] * w, -height * frame.pivot[1] + frame.offset[1] * height, w, height);
  ctx.restore();
  return true;
}
