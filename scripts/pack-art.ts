import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { CHARACTERS } from '../shared/characters.ts';
import { CHARACTER_ART, COMMON_ART, STAGE_ART, type AtlasSpec } from '../src/art.ts';
import { measureFrames, type SpriteFrame } from '../src/sprites.ts';

// Only the build process needs libvips. Original PNGs remain the source of truth.
export async function packArt() {
  const assets = new Map<string, AtlasSpec | undefined>();
  const add = (spec:AtlasSpec) => assets.set(spec.path,spec);
  Object.values(COMMON_ART).forEach(add);
  CHARACTER_ART.forEach(({atlas}) => add(atlas));
  CHARACTERS.forEach(c => assets.set('art/portraits/'+c.portrait+'.png',undefined));
  for (const stage of Object.values(STAGE_ART)) {
    Object.values(stage.atlases).forEach(add);
    stage.receipts.forEach(path => assets.set(path,undefined));
  }
  const manifest:Record<string,{url:string;frames?:SpriteFrame[]}> = {};
  const files = new Map<string,Buffer>();
  // Bound peak decoded memory on small build machines.
  for (const [path,spec] of assets) {
    const input = await readFile('public/'+path);
    const {data,info} = await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const {width,height} = info;
    const frames = spec && measureFrames(spec,new Uint8ClampedArray(data.buffer,data.byteOffset,data.length),width,height);
    // Seven performers share a 4x2 sheet. Cell eight is intentionally empty.
    const seoul = STAGE_ART['seoul-pop-market'].atlases;
    const used = spec===seoul.dancers || spec===seoul.dancerStep ? 7 : frames?.length;
    if (frames?.slice(0,used).some(f => !f.w || !f.h)) throw Error('Empty sprite: '+path);
    const webp = await sharp(data,{raw:{width,height,channels:4}})
      .webp({quality:88,alphaQuality:100,smartSubsample:true,effort:4}).toBuffer();
    const original = !spec?.matte && input.length < webp.length;
    const bytes = original ? input : webp;
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0,16);
    const url = 'assets/'+hash+(original ? '.png' : '.webp');
    files.set(url,bytes);
    manifest[path] = {url,frames};
  }
  return {manifest,files};
}
