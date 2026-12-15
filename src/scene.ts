import { statusPose, coldPose } from './status-face.ts';
import { itemLight, fuseRing, spillBurst } from './item-effects.ts';
import { atmosphere, skyline, stallLights } from './atmosphere.ts';
import { basketMotion, pickupStars, sprint, scanSweep, checkoutParty, points } from './market-motion.ts';
import { drawChicken, drawChickenPickup, drawChickenFeathers } from './chicken-effects.ts';
import { SEOUL_BPM } from './soundtrack.ts';
import { SEOUL_SALE_BEAT_SECONDS, SEOUL_SALE_BEATS } from './audio.ts';
import { drawStun, stormKick, drawStormCast, drawStormShade, drawThunderStrike, drawShockSkeleton } from './thunder-effects.ts';
import {
  drawIceCoat, drawIceWave, breath, FrostTrail, frostShield, iceCrest, icyWheels, screenFrost, thawBurst,
} from './ice-effects.ts';
import { createPlayerEffects } from './player-effects.ts';
import { ARENAS, CHECKOUT_TICKS, COLORS, DEPTH, ENDCAPS, FLASH_SALE_TICKS, GONDOLAS, NIGHT_PLANTERS, SAKURA_PLANTERS, SEOUL_PHOTO_BOOTH, cartPosition, driverCheckoutLane, PAD_D, PAD_W, TICK_RATE, WIDTH } from '../shared/game.ts';
import { DASHING, HIT_TAKEN, HIT_LANDED, HIT_DIRECTION_SHIFT, KNOCKBACK, unpackCart } from '../shared/protocol.ts';
import type { Arena, FlashSale } from '../shared/game.ts';
import type { Driver } from '../shared/protocol.ts';
import { THUNDER_STUN_TICKS, BLAST_RADIUS, BLAST_TICKS, BOMB_WARNING_SECONDS, POWER_ART, PowerKind, CHICKEN_PHASE, ICE_TICKS, IceMode } from '../shared/powerups.ts';
import type { Blast, PowerPickup, ThunderStrike, ChickenSnapshot, IceStatus, IceWave } from '../shared/powerups.ts';
import { spriteDirection } from './mochi.ts';
import { followCameraZ } from './camera.ts';

import { CHARACTER_ART, COMMON_ART, CART_ART, STAGE_ART, SCENE_TILT, artUrl } from './art.ts';
import { loadAtlas, drawSprite } from './sprites.ts';
import type { Atlas } from './sprites.ts';

const tilt = SCENE_TILT;
const horizon = -4.68;
const emptyCart: readonly number[] = [];
const seoulDanceSteps = [0, 1, 2, 1, 0, -1, -2, -1];
const seoulDancerMarks = [-2.28, -1.52, -.76, 0, .76, 1.52, 2.28];
// The staggered rows face the stage and stay close to the back rail.
const seoulAudience = ([
  [3, 10.90, 1.18, .92, false], [0, 12.25, 1.24, 1.02, false], [1, 13.56, 1.18, .91, false],
  [4, 14.85, 1.20, .98, false], [2, 16.17, 1.23, .94, true], [5, 17.22, 1.19, .93, true],
  [2, 11.51, 2.10, .95, false], [5, 12.85, 2.17, .87, false], [3, 14.03, 2.12, .98, true],
  [0, 15.48, 2.15, .95, true], [1, 16.68, 2.09, .90, true],
] as const).map(([frame, x, z, height, mirror]) => ({ frame, x, z, height, mirror, w: .72, d: 0 }));
const seoulEdgeProps = [
  // Garden seating on the left.
  { frame: 0, x: 1.02, z: 7.7, w: 1.48, d: .24, height: .66 },
  { frame: 1, x: .94, z: 18.35, w: 1.48, d: .24, height: 2.42 },
  { frame: 3, x: 2.25, z: 20.15, w: 2.57, d: .48, height: 1.30 },
  { frame: 0, x: 1.1, z: 21.58, w: 1.48, d: .24, height: .66 },
  // Photo display near the stage and equipment by the lower corner.
  { frame: 2, x: 27.25, z: 3.82, w: .92, d: .24, height: 1.87 },
  { frame: 4, x: 26.52, z: 5.72, w: 1.29, d: .24, height: 2.04 },
  { frame: 0, x: 27.10, z: 7.28, w: 1.27, d: .24, height: .57 },
  { frame: 1, x: 27.13, z: 12.12, w: 1.25, d: .24, height: 2.04 },
  { frame: 5, x: 23.88, z: 19.55, w: 2.16, d: .43, height: 1.37 },
  { frame: 2, x: 25.78, z: 21.22, w: .94, d: .24, height: 1.75 },
  { frame: 0, x: 24.65, z: 21.93, w: 1.48, d: .24, height: .66 },
];

export function market(container: HTMLElement, musicTime = (time:number) => time) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is unavailable');
  const ctx = context;
  container.append(canvas);
  const hud = document.getElementById('hud');
  const receipt = hud?.querySelector<HTMLElement>('.order');
  const stick = document.getElementById('stick');
  const hudOverlays = document.querySelectorAll('.brand, .clock, .order, .scores, #flash-sale, #power-status, #power-notice, #hint, #stick, #dash, #audio-settings');

  const mochi = loadAtlas(CHARACTER_ART[0].atlas);
  const characterAtlases = new Map<number, Atlas>([[0, mochi]]);
  function characterAtlas(index: number) {
    const found = characterAtlases.get(index);
    if (found) return found;

    const character = CHARACTER_ART[index];
    if (!character) return mochi;
    const atlas = loadAtlas(character.atlas);
    characterAtlases.set(index, atlas);
    return atlas;
  }

  const common = Object.fromEntries(Object.entries(COMMON_ART).map(([key, spec]) => [key, loadAtlas(spec)]));
  const { props, shelves: newShelves, cashier, windows, fixtures: supermarket, extras, decorations, carts, chicken, thunderPickup, icePickup, speedPickup } = common;
  const stageCache = new Map<string, { atlases: Record<string, Atlas>; backdrop?: HTMLImageElement }>();
  let arena = ARENAS.supermarket;
  let art = STAGE_ART[arena.id];
  let stageAtlases: Record<string, Atlas> = {};
  let backdrop: HTMLImageElement | undefined;
  const stageAtlas = (key: string) => stageAtlases[key] ?? common[key];
  const debugArt = new URLSearchParams(location.search).has('artDebug');
  const tile = new Image();
  tile.src = import.meta.env.BASE_URL + 'art/market-floor.jpg';
  let floorPattern: CanvasPattern | null = null;
  tile.onload = () => {
    floorPattern = ctx.createPattern(tile, 'repeat');
    floorPattern?.setTransform(new DOMMatrix().scale(4 / tile.width, 4 * tilt / tile.height));
  };

  let width = 1;
  let height = 1;
  let pixelRatio = 1;
  let controlsInset = 0;
  const resize = () => {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    if (stick) {
      // The HUD may still be hidden at startup. CSS includes the device safe area.
      const style = getComputedStyle(stick);
      controlsInset = (parseFloat(style.height) || 0) + (parseFloat(style.bottom) || 0);
    }
    pixelRatio = Math.min(devicePixelRatio, 1.6);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
  };
  new ResizeObserver(resize).observe(container);
  resize();

  const playerEffects = createPlayerEffects();
  let stockMask = 0;
  let drawnStock = 0;
  let drawnDrops: number[][] = [];
  let reward: { x:number; y:number; amount:number; at:number } | undefined;
  let flashSale: FlashSale | undefined;
  let drops: number[][] = [];
  const dropFlights = new Map<number, { x: number; z: number; at: number }>();
  let powerups: PowerPickup[] = [];
  let checkoutMask = 0;
  let sales: number[] | undefined;
  let scans = new Map<number, number>();
  let blasts: readonly Blast[] = [];
  let thunder: readonly ThunderStrike[] = [];
  let kickAt = -Infinity;
  let ice = new Map<number, IceStatus>();
  let iceWave: IceWave | undefined;
  let chickens: readonly ChickenSnapshot[] = [];
  const chickenViews = new Map<number, { x: number; z: number; heading: number }>();
  const cheeredAt = arena.pads.map(() => -Infinity);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let focusX = WIDTH / 2;
  let focusZ = DEPTH / 2;
  const drivers = COLORS.map(() => ({
    frozenUntil: -Infinity, trail: new FrostTrail(), iceX: 0, iceY: 0,
    heading: 0, basket: basketMotion(), brakeAt: -Infinity, visible: false,
    x: 0, z: 0, stride: 0, walkWeight: 0,
    flags: 0, dashAt: -Infinity, impactAt: -Infinity, landedAt: -Infinity, impulse: 0,
  }));
  const drawList: { depth: number; draw: () => void }[] = [];
  const tags: { seat: number; text: string; x: number; y: number }[] = [];
  const fixtureOpacity = new Map<Arena['obstacles'][number], number>();
  let fadeStep = 1;
  let lastFrame = 0;
  let localSilhouette: { x: number; z: number; width: number }[] = [];

  function drawDirections(own: Driver, neededGoods: readonly number[], hasCargo: boolean, tick: number, zoom: number) {
    const targets: { x: number; z: number; name: string; color: string; elevation: number }[] = [];
    if (hasCargo && driverCheckoutLane(own, arena) < 0) {
      const distance = (pad: Arena['pads'][number]) => (pad.x - own.x) ** 2 + (pad.z - own.z) ** 2;
      const nearest = arena.pads.reduce((first, second) => distance(second) < distance(first) ? second : first);
      targets.push({ ...nearest, name: 'Checkout ' + (arena.pads.indexOf(nearest) + 1), color: '#176847', elevation: 0 });
    }
    const saleIndex = flashSale && tick < flashSale[1] ? flashSale[0] : -1;
    for (const [index, shelf] of arena.shelves.entries()) {
      const sale = index === saleIndex;
      if (sale || shelf.types.some(type => neededGoods.includes(type))) {
        targets.push({ ...shelf, name: shelf.label + (sale ? ' ×2' : ''), color: sale ? '#8b4029' : '#264744', elevation: .9 });
      }
    }
    if (!targets.length) return;

    const taken = Array.from(hudOverlays, element => element.getBoundingClientRect()).filter(rect => rect.width && rect.height);
    const overlaps = (left: number, top: number, right: number, bottom: number) =>
      taken.some(rect => left < rect.right + 4 && right > rect.left - 4 && top < rect.bottom + 4 && bottom > rect.top - 4);
    ctx.save();
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.font = '800 12px "Outfit Variable", system-ui';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const target of targets) {
      const dx = (target.x - focusX) * zoom;
      const dy = ((target.z - focusZ) * tilt - target.elevation) * zoom;
      const x = width / 2 + dx, y = height / 2 + dy;
      if (x >= 10 && x <= width - 10 && y >= 12 && y <= height - 12 && !overlaps(x, y, x, y)) continue;
      const pillWidth = Math.ceil(ctx.measureText(target.name).width) + 31;
      const half = pillWidth / 2;
      if (pillWidth + 10 > width || height < 30 || (!dx && !dy)) continue;
      const factor = Math.min((width / 2 - half - 5) / Math.abs(dx), (height / 2 - 15) / Math.abs(dy));
      const edgeX = width / 2 + dx * factor, edgeY = height / 2 + dy * factor;
      const alternatives = taken.filter(rect => edgeX - half < rect.right + 4 && edgeX + half > rect.left - 4)
        .flatMap(rect => [rect.top - 16, rect.bottom + 16]);
      const py = [edgeY, ...alternatives].sort((a, b) => Math.abs(a - edgeY) - Math.abs(b - edgeY))
        .find(candidate => candidate >= 15 && candidate <= height - 15 &&
          !overlaps(edgeX - half, candidate - 11, edgeX + half, candidate + 11));
      if (py === undefined) continue;

      const px = edgeX;
      taken.push(new DOMRect(px - half, py - 11, pillWidth, 22));
      ctx.beginPath();
      ctx.roundRect(px - half, py - 11, pillWidth, 22, 8);
      ctx.fillStyle = target.color;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#fff1cb';
      ctx.stroke();
      ctx.fillStyle = '#fff1cb';
      ctx.fillText(target.name, px - half + 23, py);
      ctx.save();
      ctx.translate(px - half + 12, py);
      ctx.rotate(Math.atan2(y - py, x - px));
      ctx.beginPath();
      ctx.moveTo(-4, -3.5);
      ctx.lineTo(4, 0);
      ctx.lineTo(-4, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function queueFixture(fixture: Arena['obstacles'][number], height: number, draw: () => void) {
    const edge = fixture.z + fixture.d / 2;
    const coversPlayer = localSilhouette.some(point =>
      point.z < edge &&
      Math.abs(point.x - fixture.x) < fixture.w / 2 + point.width / 2 &&
      point.z * tilt > edge * tilt - height - .12);
    const target = coversPlayer ? .34 : 1;
    const previous = fixtureOpacity.get(fixture) ?? 1;
    const next = previous + (target - previous) * fadeStep;
    const opacity = Math.abs(target - next) < .01 ? target : next;
    fixtureOpacity.set(fixture, opacity);
    drawList.push({ depth: edge, draw: () => {
      if (opacity === 1) {
        draw();
        return;
      }
      ctx.save();
      ctx.globalAlpha = opacity;
      draw();
      ctx.restore();
    } });
  }

  function ground(color: string, x: number, z: number, w: number, d: number, radius = .12) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, (z - d / 2) * tilt, w, d * tilt, radius);
    ctx.fill();
  }

  function shadow(x: number, z: number, w: number, d: number, opacity = .22) {
    ctx.fillStyle = `rgba(104,59,65,${opacity})`;
    ctx.beginPath();
    ctx.ellipse(x, z * tilt, w / 2, d * tilt / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const sprite = (atlas: Atlas, index: number, x: number, y: number, height: number, width?: number, mirror = false, angle = 0) =>
    drawSprite(ctx, atlas, index, x, y, height, width, mirror, angle);

  function storefrontWall() {
    const frame = windows.frames[0];
    if (!frame || frame.w <= 0 || frame.h <= 0) {
      for (const x of [3.65, 10.55, 17.45, 24.35]) sprite(supermarket, 1, x, .02, 1.38, 6.82);
      return;
    }
    // Repeat only the glass. Keep the two brick columns at the ends and
    // use the same scale on both axes so the window panes retain their shape.
    const column = Math.round(frame.w * .068);
    const glass = frame.w - 2 * column;
    const bays = 3;
    const scale = (WIDTH + .18) / (2 * column + bays * glass);
    const height = frame.h * scale;
    let x = -.09;

    function segment(sourceX: number, pixels: number) {
      const width = pixels * scale;
      ctx.drawImage(windows.source, sourceX, frame.y, pixels, frame.h, x, .03 - height, width + .006, height);
      x += width;
    }

    segment(frame.x, column);
    for (let i = 0; i < bays; i++) {
      segment(frame.x + column, glass);
    }
    segment(frame.x + frame.w - column, column);
  }

  function impactBurst(x: number, y: number, progress: number, color: string) {
    if (progress >= 1) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = (1 - progress) ** 2;
    ctx.strokeStyle = color;
    ctx.lineWidth = .075;
    ctx.lineCap = 'round';
    const radius = .24 + progress * .53;
    for (let i = 0; i < 7; i++) {
      const angle = (i + .2) * Math.PI * 2 / 7;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      ctx.beginPath();
      ctx.moveTo(dx * radius, dy * radius);
      ctx.lineTo(dx * (radius + .22), dy * (radius + .22));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBlast(x: number, z: number, age: number) {
    const fade = 1 - age;
    const y = z * tilt;
    const expanding = reduceMotion.matches ? 1 : Math.min(1, age * 3.2);
    const wave = BLAST_RADIUS * (.16 + .84 * (1 - (1 - expanding) ** 2));
    ctx.save();
    ctx.fillStyle = `rgba(251,109,151,${fade * .24})`;
    ctx.strokeStyle = `rgba(174,49,110,${fade * .92})`;
    ctx.lineWidth = .095;
    ctx.beginPath();
    ctx.ellipse(x, y, BLAST_RADIUS, BLAST_RADIUS * tilt, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,237,151,${fade * .95})`;
    ctx.lineWidth = .16 * fade + .035;
    ctx.beginPath();
    ctx.ellipse(x, y, wave, wave * tilt, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function scanTimer(x: number, y: number, remaining: number) {
    const radius = .32;
    ctx.save();
    ctx.fillStyle = '#123f34';
    ctx.strokeStyle = '#fff6dc';
    ctx.lineWidth = .085;
    ctx.beginPath();
    ctx.arc(x,y,radius,0,Math.PI*2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#a4f0bb';
    ctx.lineWidth = .060;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x,y,radius,-Math.PI/2,-Math.PI/2+2*Math.PI*remaining/CHECKOUT_TICKS);
    ctx.stroke();
    ctx.fillStyle = '#fff9e7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 .255px "Outfit Variable", system-ui';
    ctx.fillText((Math.ceil(remaining * 10 / TICK_RATE) / 10).toFixed(1), x, y);
    ctx.restore();
  }

  function label(text: string, color: string, x: number, y: number, size = .32) {
    ctx.font = `bold ${size}px "Outfit Variable", system-ui`;
    const w = ctx.measureText(text).width + .37;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - size * .76, w, size * 1.52, size * .5);
    ctx.fill();
    ctx.fillStyle = '#fff8ed';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function goods(type: number, x: number, y: number, size: number) {
    const ref = art.goods[type];
    const atlas = ref && stageAtlas(ref.atlas);
    if (atlas && sprite(atlas, ref.frame, x, y, size)) return;
    ctx.font = `${size}px "Outfit Variable", system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(arena.goods[type][1], x, y);
  }

  function marketBackdrop(image: HTMLImageElement | undefined, split: number, zoom: number) {
    if (!image?.complete || !image.naturalWidth) return;
    const bitmap = image;
    const floorDepth = DEPTH * tilt;
    const floorStart = Math.round(image.naturalHeight * split);
    const leftColumn = Math.floor((focusX - width / (2 * zoom)) / WIDTH);
    const rightColumn = Math.ceil((focusX + width / (2 * zoom)) / WIDTH);
    const top = focusZ * tilt - height / (2 * zoom);
    const bottom = focusZ * tilt + height / (2 * zoom);

    // Reflect the painted edges only where the camera sees past the arena.
    // The original scenery inside the arena stays aligned with the stalls.
    function drawBand(sourceY: number, sourceHeight: number, y: number, depth: number, firstRow: number, lastRow: number) {
      for (let row = firstRow; row < lastRow; row++) {
        const flippedY = row % 2 !== 0;
        for (let col = leftColumn; col < rightColumn; col++) {
          const flippedX = col % 2 !== 0;
          ctx.save();
          ctx.translate((col + Number(flippedX)) * WIDTH, y + (row + Number(flippedY)) * depth);
          ctx.scale(flippedX ? -1 : 1, flippedY ? -1 : 1);
          ctx.drawImage(bitmap, 0, sourceY, bitmap.naturalWidth, sourceHeight, 0, 0, WIDTH, depth);
          ctx.restore();
        }
      }
    }
    const floorRows = Math.max(1, Math.ceil(bottom / floorDepth));
    drawBand(0, floorStart, horizon, -horizon, Math.min(0, Math.floor((top - horizon) / -horizon)), 1);
    drawBand(floorStart, bitmap.naturalHeight - floorStart, 0, floorDepth, 0, floorRows);
    ctx.fillStyle = art.floorVeil;
    ctx.fillRect(leftColumn * WIDTH, 0, (rightColumn - leftColumn) * WIDTH, floorRows * floorDepth);
  }

  function seoulFloor(time: number, tick: number, salePulse: number) {
    const { split } = art.backdrop!;
    ground('#f4e6ffad', WIDTH / 2, DEPTH - .15, WIDTH, .14, .03);
    ground('#d6bfb541', 1.96, 19.96, 3.65, 4.08, .35);
    ground('#d4b6dd50', 26.5, 5.47, 2.78, 4.39, .30);
    ground('#735a902f', 24.6, 19.95, 3.90, 3.65, .28);

    if (!backdrop?.naturalWidth) return;
    if (!flashSale || tick >= flashSale[1]) {
      const dancers = stageAtlases.dancers;
      if (dancers?.frames.length) {
        const beat = reduceMotion.matches ? 0 : time * SEOUL_BPM / 60;
        const count = Math.floor(beat) % seoulDanceSteps.length;
        const step = seoulDanceSteps[count];
        const nextStep = seoulDanceSteps[(count + 1) % seoulDanceSteps.length];
        const ease = (1 - Math.cos(Math.PI * (beat % 1))) / 2;
        const shift = step + (nextStep - step) * ease;
        const stepAtlas = stageAtlases.dancerStep;
        const pose = Math.abs(step) === 1 && stepAtlas?.frames.length ? stepAtlas : dancers;
        const lift = .075 * Math.sin(Math.PI * (beat % 1));
        // Anchor the performers to the deck painted into the backdrop.
        const deck = horizon * (1 - .492 / split);
        shadow(WIDTH / 2, deck / tilt, 4.75, .26, .22);
        // Draw the outer members first so the center lead stays clear.
        for (const member of [0, 6, 1, 5, 2, 4, 3]) {
          const mark = seoulDancerMarks[member];
          const x = WIDTH / 2 + mark + shift * .125;
          const y = deck - Math.abs(mark) * .052 - lift;
          const height = 1.22 - Math.abs(mark) * .058;
          sprite(pose, member, x, y, height, undefined, step < 0, shift * .034);
        }
      }
      return;
    }
    const stall = arena.shelves[flashSale[0]];
    // The LED surface in the Seoul backdrop, measured as fractions of the source image.
    const x = WIDTH * .398, w = WIDTH * .204;
    const y = horizon * (1 - .332 / split), h = -horizon * .134 / split;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, .06);
    ctx.clip();
    ctx.fillStyle = '#59257a';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = `rgba(249, 150, 246, ${.14 + salePulse * .24})`;
    for (let line = .09; line < h; line += .14) ctx.fillRect(x, y + line, w, .024);
    goods(stall.types[0], x + .60, y + h - .13, .72);
    ctx.font = '900 .43px "Outfit Variable", system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff5cb';
    ctx.fillText(stall.label + ' ×2', x + w / 2 + .39, y + h / 2, w - 1.56);
    ctx.restore();
  }

  function nightFloor() {
    // Paint the paths around the center island on top of the cobblestones.
    const island = NIGHT_PLANTERS[0];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = .063;
    ctx.strokeStyle = '#ffd4a099';
    ctx.setLineDash([.30, .18]);
    ctx.beginPath();
    ctx.ellipse(island.x, island.z * tilt, 2.5, 2.10 * tilt, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (const direction of [-1, 1]) {
      const startX = 14 + direction * 4.7;
      const tipX = 14 + direction * 6.25;
      const tipY = 15.55 * tilt;
      ctx.beginPath();
      ctx.moveTo(startX, 5.0 * tilt);
      ctx.bezierCurveTo(14 + direction * 1.65, 7.2 * tilt, 14 + direction * 2.72, 13.6 * tilt, tipX, tipY);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(tipX - direction * .62, tipY + .09);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(tipX - direction * .23, tipY - .49);
      ctx.stroke();
      ctx.setLineDash([.30, .18]);
    }
    ctx.restore();

    for (const [x, z] of [[9.8, 3], [18, 3.7], [8.8, 9.3], [19.4, 10], [14, 14.4]]) {
      ctx.save();
      ctx.translate(x, z * tilt);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = '#f4b48280';
      ctx.lineWidth = .042;
      ctx.strokeRect(-.19, -.19, .38, .38);
      ctx.fillStyle = '#ffcb9a90';
      ctx.fillRect(-.055, -.055, .11, .11);
      ctx.restore();
    }
  }

  function nightScenery() {
    const atlas = stageAtlases.decor;
    if (!atlas) return;

    for (const [i, fixture] of NIGHT_PLANTERS.entries()) {
      const { x, z, w, d } = fixture;
      const edge = z + d / 2;
      const height = i === 0 ? 2.32 : 1.39;
      shadow(x, z, w + .28, d + .30, .35);
      queueFixture(fixture, height, () => sprite(atlas, i === 0 ? 0 : 3, x, edge * tilt, height, w));
    }

    // The bases of these props sit at the perimeter, out of the driving lanes.
    const perimeter = [
      { frame: 2, x: .43, z: 3.25, height: 2.10 },
      { frame: 2, x: 27.53, z: 3.15, height: 2.05, mirror: true },
      { frame: 5, x: .31, z: 10.50, height: 2.42 },
      { frame: 5, x: 27.67, z: 14.7, height: 2.40, mirror: true },
      { frame: 1, x: 1.18, z: 22.58, height: 2.42 },
      { frame: 1, x: 26.82, z: 22.58, height: 2.42, mirror: true },
      { frame: 3, x: 3.40, z: 22.58, height: 1.34 },
      { frame: 3, x: 24.60, z: 22.58, height: 1.34, mirror: true },
    ];
    for (const { frame, x, z, height, mirror } of perimeter) {
      drawList.push({ depth: z, draw: () => sprite(atlas, frame, x, z * tilt, height, undefined, mirror) });
    }
  }

  function japaneseFloor(time: number) {
    // Paving inlays mark the clear route between the blossom planters.
    ctx.save();
    ctx.strokeStyle = '#934d5570';
    ctx.lineWidth = .065;
    ctx.setLineDash([.27, .24]);
    for (const x of [12.75, 15.25]) {
      ctx.beginPath();
      ctx.moveTo(x, 7.15 * tilt);
      ctx.lineTo(x, 15.72 * tilt);
      ctx.stroke();
    }
    ctx.restore();

    for (let i = 0; i < 24; i++) {
      const drift = reduceMotion.matches ? 0 : time;
      const x = (i * 5.69 + drift * (.34 + i % 3 * .08)) % WIDTH;
      const z = 1.0 + (i * 3.27 + drift * .26) % (DEPTH - 2);
      ctx.fillStyle = i % 2 ? '#fbcbdae0' : '#f8a9c6b0';
      ctx.beginPath();
      ctx.ellipse(x, z * tilt, .09, .045, i + drift * .7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function japaneseScenery() {
    const atlas = stageAtlases.stalls;
    if (!atlas) return;
    for (const [i, fixture] of SAKURA_PLANTERS.entries()) {
      const { x, z, w, d } = fixture;
      const edge = z + d / 2;
      shadow(x, z, w + .18, d + .24, .28);
      queueFixture(fixture, 2.24, () => sprite(atlas, 4, x, edge * tilt, 2.24, w, i === 1));
    }
    for (const [i, x] of [1.15, 26.85].entries()) {
      const z = 22.6;
      drawList.push({ depth: z, draw: () => sprite(atlas, 4, x, z * tilt, 2.08, undefined, i === 1) });
    }
  }

  function seoulScenery(time: number) {
    const audience = stageAtlases.audience;
    if (audience?.frames.length) {
      for (const fan of seoulAudience) {
        const { frame, x, z, height, mirror } = fan;
        const sway = reduceMotion.matches ? 0 : Math.sin(time * 3.1 + x + z * 2) * .055;
        queueFixture(fan, height, () => {
          shadow(x, z, .55, .30, .16);
          sprite(audience, frame, x, z * tilt, height, undefined, mirror, sway);
        });
      }
    }
    const booth = SEOUL_PHOTO_BOOTH;
    const { x, z, w, d } = booth;
    const height = 2.44;
    ground('#d8c5edb3', x, z, w + .68, d + .63, .22);
    shadow(x, z, w + .22, d + .12, .25);
    queueFixture(booth, height, () => {
      if (!sprite(stageAtlases.photoBooth, 0, x, (z + d / 2) * tilt, height, w)) {
        ground('#8b729f', x, z, w, d);
      }
    });

    const decor = stageAtlases.decor;
    if (!decor?.frames.length) return;
    for (const prop of seoulEdgeProps) {
      const { frame, x: px, z: pz, w: pw, height: tall } = prop;
      shadow(px, pz, pw * .87, .47, .17);
      queueFixture(prop, tall, () =>
        sprite(decor, frame, px, (pz + prop.d / 2) * tilt, tall, pw));
    }
  }

  return {
    award(amount:number, driver:Driver) {
      const lane = driverCheckoutLane(driver,arena);
      const pad = arena.pads[lane] ?? driver;
      reward = {x:pad.x+1.24, y:pad.z*tilt-1.17, amount, at:performance.now()/1000};
    },
    thunderImpact() {
      // Start once with the sound cue. Network stalls must not freeze the camera.
      if (!reduceMotion.matches) kickAt = performance.now()/1000;
    },
    resetMotion() {
      kickAt = -Infinity;
      ice.clear(); iceWave = undefined;
      drawnStock = 0;
      drawnDrops = [];
      reward = undefined;
      sales = undefined;
      cheeredAt.fill(-Infinity);
      playerEffects.reset();
      for (const driver of drivers) driver.visible = false;
    },
    preloadStage(next: Arena) {
      const nextArt = STAGE_ART[next.id];
      let cached = stageCache.get(next.id);
      if (!cached) {
        cached = { atlases: Object.fromEntries(Object.entries(nextArt.atlases).map(([key, spec]) => [key, loadAtlas(spec)])) };
        if (nextArt.backdrop) {
          cached.backdrop = new Image();
          cached.backdrop.src = artUrl(nextArt.backdrop.path);
        }
        stageCache.set(next.id, cached);
      }
      return cached;
    },
    setArena(next: Arena) {
      if (next.id === arena.id) return;
      arena = next;
      fixtureOpacity.clear();
      this.resetMotion();
      flashSale = undefined;
      art = STAGE_ART[arena.id];
      const cached = this.preloadStage(arena);
      stageAtlases = cached.atlases;
      backdrop = cached.backdrop;
      stockMask = (1 << arena.stock.length) - 1;
      drops = [];
      dropFlights.clear();
      powerups = [];
      checkoutMask = 0;
      scans.clear();
      blasts = [];
      thunder = []; chickens = []; chickenViews.clear();
    },
    preloadCharacter: characterAtlas,
    updateWorld(stock: number, items: number[][], power: PowerPickup[] = [], scanning = 0, nextSales?: number[], nextScans: [number,number][] = [], nextBlasts: Blast[] = [], nextFlashSale?: FlashSale, nextThunder: readonly ThunderStrike[] = [], nextChickens: readonly ChickenSnapshot[] = [], nextIce: readonly IceStatus[] = [], nextIceWave?: IceWave) {
      stockMask = stock;
      flashSale = nextFlashSale;
      drops = items;
      const activeDrops = new Set(items.map(([id]) => id));
      for (const id of dropFlights.keys()) if (!activeDrops.has(id)) dropFlights.delete(id);
      powerups = power;
      checkoutMask = scanning;
      scans = new Map(nextScans);
      blasts = nextBlasts;
      thunder = nextThunder; chickens = nextChickens;
      ice = new Map(nextIce.map(status => [status[0], status]));
      iceWave = nextIceWave;
      const ids = new Set(chickens.map(chicken => chicken[0]));
      for (const id of chickenViews.keys()) if (!ids.has(id)) chickenViews.delete(id);
      const previousSales = sales;
      if (nextSales && previousSales) nextSales.forEach((count, lane) => {
        if (count > previousSales[lane]) cheeredAt[lane] = performance.now() / 1000;
      });
      sales = nextSales;
    },
    render(time: number, states: Map<number, Driver>, seat: number, cart: ReadonlyMap<number, readonly number[]>, playersVisible: Set<number>, practiceCharacter?: number, tick = 0, matchCharacters?: ReadonlyMap<number, number>, playerNames?: ReadonlyMap<number, string>, playerPowers?: ReadonlyMap<number, readonly [number, number]>, neededGoods?: readonly number[]) {
      const own = states.get(seat);
      const chasedSeats = new Set(chickens.filter(chicken => chicken[6] === CHICKEN_PHASE.Chase).map(chicken => chicken[2]));
      const shocks = new Map<number, { strike: ThunderStrike; target: ThunderStrike['targets'][number]; age: number }>();
      for (const strike of thunder) {
        const age = (tick - strike.tick) / TICK_RATE;
        if (age < 0 || tick >= strike.tick + THUNDER_STUN_TICKS) continue;
        for (const target of strike.targets) shocks.set(target[0], { strike, target, age });
      }
      const frameSeconds = Math.min(.05, Math.max(0, time - lastFrame));
      fadeStep = reduceMotion.matches ? 1 : 1 - Math.exp(-17 * frameSeconds);
      lastFrame = time;
      const ownCharacterIndex = matchCharacters?.get(seat) ?? practiceCharacter ?? seat;
      const ownArt = CHARACTER_ART[ownCharacterIndex] ?? CHARACTER_ART[0];
      const ownView = spriteDirection(own?.heading ?? 0);
      const [ownOffsetX, ownOffsetY] = ownArt.viewOffsets[ownView.view];
      localSilhouette = own && playersVisible.has(seat) ? [
        { x: own.x - Math.sin(own.heading) * ownArt.driverOffset + ownOffsetX * (ownView.mirror ? -1 : 1),
          z: own.z - Math.cos(own.heading) * ownArt.driverOffset + ownOffsetY / tilt, width: 1.02 },
        { ...cartPosition(own, arena), width: 1.2 },
      ] : [];
      const reduced = reduceMotion.matches;
      const sceneTime = reduced ? 0 : arena.id==='seoul-pop-market' ? musicTime(time) : time;
      const night = arena.id === 'night-market';
      const japanese = arena.id === 'japanese-market';
      const seoul = arena.id === 'seoul-pop-market';
      const festival = night || japanese || seoul;
      const saleBeats = seoul && flashSale ? (tick - flashSale[1] + FLASH_SALE_TICKS) / (TICK_RATE * SEOUL_SALE_BEAT_SECONDS) : -1;
      const salePulse = !reduceMotion.matches && saleBeats >= 0 && saleBeats < SEOUL_SALE_BEATS
        ? (1 - saleBeats % 1) ** 3 : 0;
      const wide = width / height >= 1.12;
      // Seoul needs a little more headroom for the active LED and performers.
      const wideHeight = seoul ? 16.5 : festival ? 15.65 : 14.3;
      const zoom = wide ? Math.min(width / (festival ? WIDTH : 28.9), height / wideHeight) : height / 14.4;
      const targetX = wide ? WIDTH / 2 : own?.x ?? WIDTH / 2;
      const targetZ = wide ? (seoul ? 7.45 : festival ? 8.65 : 9.8)
        : followCameraZ(own?.z ?? DEPTH / 2, height, zoom, controlsInset);
      const follow = reduced ? 1 : 1 - Math.exp(-7 * frameSeconds);
      focusX += (targetX - focusX) * follow;
      focusZ += (targetZ - focusZ) * follow;
      // The driver moves into the usual notification area once the camera stops.
      hud?.classList.toggle('near-checkout', !wide && !!own && own.z >= arena.spawns[0].z);

      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.fillStyle = art.backdrop?.underlay ?? '#d9eddb';
      ctx.fillRect(0, 0, width, height);
      const waveAge = iceWave ? (tick - iceWave.tick) / TICK_RATE : Infinity;
      const chillKick = reduced || waveAge < 0 || waveAge > .31 ? 0 : Math.min(4,width*.006) * (1-waveAge/.31);
      if (chillKick) ctx.translate(chillKick*Math.sin(waveAge*103),chillKick*Math.sin(waveAge*76));
      const kick = stormKick(time-kickAt,width,height,reduced);
      ctx.translate(width/2+(kick?.x ?? 0),height/2+(kick?.y ?? 0));
      if (kick) ctx.scale(kick.scale,kick.scale);
      if (chillKick) {
        const cover = 1+2*chillKick/Math.min(width,height);
        ctx.scale(cover,cover);
      }
      ctx.translate(-focusX*zoom,-focusZ*tilt*zoom);
      ctx.scale(zoom, zoom);

      if (art.backdrop) marketBackdrop(backdrop, art.backdrop.split, zoom);
      if (festival && backdrop?.naturalWidth) skyline(ctx,arena.id,sceneTime);
      if (night) nightFloor();
      else if (japanese) japaneseFloor(time);
      else if (seoul) seoulFloor(sceneTime, tick, salePulse);
      else {
      ground('#699482', 14, 11.27, WIDTH + .45, DEPTH + .85);
      ground('#a2b7a3', 14, 11.10, WIDTH + .25, DEPTH + .3);
      ground('#fff6dd', 14, 11, WIDTH, DEPTH);

      // Low contrast checker tiles keep small items readable.
      for (let z = 0; z < DEPTH; z += 1.1) {
        for (let x = 0; x < WIDTH; x += 1.1) {
          if ((Math.round(x / 1.1) + Math.round(z / 1.1)) % 2 === 0) {
            const tileWidth = Math.min(1.1, WIDTH - x);
            ctx.fillStyle = '#d9e4c4';
            ctx.fillRect(x, z * tilt, tileWidth, 1.1 * tilt);
          }
        }
      }
      if (floorPattern) {
        ctx.save();
        ctx.globalAlpha = .14;
        ctx.fillStyle = floorPattern;
        ctx.fillRect(.15, .15, WIDTH - .30, DEPTH * tilt - .30);
        ctx.restore();
      }

      // The main aisle leaves space to pass carts between departments.
      ground('#abd3aa', 14, 8.95, 4.0, 15.4, .12);
      for (const z of [2.4, 4.9, 7.4, 9.9, 12.4, 14.25]) {
        for (const x of [12, 16]) ground('#f8fbf0', x, z, .075, 1.2, .03);
      }
      for (const z of [5.55, 11.95]) {
        ground('#f7f9ed', 14, z + .45, .24, .95, .04);
        ctx.fillStyle = '#f7f9ed';
        ctx.beginPath();
        ctx.moveTo(13.55, (z+.12)*tilt);
        ctx.lineTo(14, (z-.55)*tilt);
        ctx.lineTo(14.45, (z+.12)*tilt);
        ctx.fill();
      }
      ground('#e0e9d4', 14, 18.65, 11.45, 4.7, .27);
      ground('#447a65', 14, .12, WIDTH, .34);
      ground('#fff9e8', 14, 21.86, WIDTH, .27);
      for (const x of [.14, 27.86]) ground('#c9d7c7', x, 11, .28, DEPTH);

      // A continuous storefront frames the map above the produce and dairy sections.
      storefrontWall();
      skyline(ctx,arena.id,sceneTime);
      // Wall decorations sit above the playable floor.
      for (const x of [3.45, 9.70, 18.30, 24.55]) {
        sprite(decorations, 0, x, -.14, .72);
      }
      sprite(decorations, 1, 6.55, -.92, .35, 3.4);
      sprite(decorations, 1, 21.45, -.92, .35, 3.4);
      sprite(decorations, 2, .91, -.32, .88);
      sprite(decorations, 2, 27.09, -.32, .88);
      label('GREEN MART', '#145c3b', 14, -.86, .54);
      sprite(supermarket, 2, 26.55, 5.15 * tilt, 1.52, 2.05);
      label('Cart pickup', '#176444', 26.55, 5.15 * tilt - 1.43, .24);
      sprite(extras, 2, 1.20, 22.32 * tilt, 1.26);
      sprite(extras, 2, 26.80, 22.32 * tilt, 1.26, undefined, true);
      sprite(decorations, 3, 14, 22.41 * tilt, .58, 1.15);
      for (const x of [3.05, 24.95]) sprite(decorations, 6, x, 22.21 * tilt, .67);
      for (const z of [7.05, 14.1]) {
        for (let i = -2; i <= 2; i++) ground('#fffbee', 14+i*.31, z, .17, .75, .025);
      }

      }

      atmosphere(ctx,arena,sceneTime);
      arena.pads.forEach((pad, index) => {
        const { x, z } = pad;
        const occupied = own && driverCheckoutLane(own,arena) === index;
        for (let stripe = -2; stripe <= 2; stripe++) {
          ground('#fffbee', x + stripe * .28, z - 1.42, .16, .54, .02);
        }
        const scanning = Boolean(checkoutMask & (1 << index));
        ground(festival ? '#6e405c' : '#43836a', x, z + .12, 3.23, 2.21, .24);
        ground(festival ? '#ffe2a0' : '#fffef1', x, z, PAD_W, PAD_D, .23);
        ground(occupied || scanning ? '#b6ef9d' : art.pad, x, z, 3.01, 1.97, .18);
        if (scanning && !reduced) {
          for (const [id,start] of scans) {
            const driver = states.get(id);
            if (driver && driverCheckoutLane(driver,arena)===index) {
              scanSweep(ctx,x,z*tilt,Math.max(0,Math.min(1,(tick-start)/CHECKOUT_TICKS)));
              break;
            }
          }
        }
        ctx.fillStyle = '#134f37';
        ctx.font = '900 .29px "Outfit Variable", system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Checkout ' + (index + 1), x, z * tilt);
      });

      drawList.length = 0;
      tags.length = 0;
      for (const [,x,z,started] of blasts) {
        const age = Math.max(0,(tick-started)/BLAST_TICKS);
        if (age >= 1) continue;
        drawBlast(x,z,age);
        if (!reduced) spillBurst(ctx,x,z*tilt,age);
        drawList.push({ depth: z, draw: () => impactBurst(x,z * tilt - .25,age,'#fff0a1') });
      }
      const orderBox = wide && neededGoods ? receipt?.getBoundingClientRect() : undefined;
      // Keep the width aligned with each physical fixture and tune its height
      // to the shape of the artwork in the same camera projection.
      arena.shelves.forEach((s, i) => {
        const edge = s.z + s.d / 2;
        const look = art.stalls[i];
        const { height: tall, signInset, signColor } = look;
        if (art.stallGlow > 0) {
          ctx.save();
          ctx.globalAlpha = art.stallGlow;
          ctx.translate(s.x, edge * tilt - .10);
          ctx.scale(1, .46);
          const radius = s.w * .72;
          const light = ctx.createRadialGradient(0, 0, .15, 0, 0, radius);
          light.addColorStop(0, '#ffb05875');
          light.addColorStop(1, '#ff9d4d00');
          ctx.fillStyle = light;
          ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
          ctx.restore();
        }
        const onSale = flashSale?.[0] === i && tick < flashSale[1];
        if (onSale) {
          ground(seoul ? '#dc8beb80' : '#ffb86c8c', s.x, s.z, s.w + .65, s.d + 1.20, .29);
          ground(seoul ? '#ffe4f2a8' : '#ffe49ac0', s.x, edge + .33, s.w + .20, .55, .13);
        }
        shadow(s.x, s.z, s.w + .12, s.d + .13, .16);
        queueFixture(s, tall, () => {
          const base = edge * tilt;
          const atlas = stageAtlas(look.atlas);
          if (!atlas || !sprite(atlas, look.frame, s.x, base, tall, s.w)) {
            ground('#b4c8a2', s.x, s.z, s.w, s.d);
          }
          if (night && stageAtlases.decor) {
            const side = i % 2 === 0 ? -1 : 1;
            sprite(stageAtlases.decor, 4, s.x + side * s.w * .47, base, .81, undefined, side > 0);
          }
          stallLights(ctx,arena.id,i,s.x,base,s.w,tall,sceneTime,reduced,onSale);
          let signX = s.x + (seoul ? s.w * .14 : 0);
          const signY = base - tall + signInset;
          const signSize = onSale ? .34 : seoul ? .36 : .28;
          const title = s.label + (onSale ? ' ×2' : '');
          if (orderBox && i===0 && height/2+(signY-focusZ*tilt-signSize)*zoom < orderBox.bottom+10) {
            // Nudge the upper-left sign along its awning when the receipt overlaps.
            ctx.font = `bold ${signSize}px "Outfit Variable", system-ui`;
            const half = (ctx.measureText(title).width+.37)/2;
            const clear = focusX+(orderBox.right+8-width/2)/zoom+half;
            signX = Math.max(signX, Math.min(clear,s.x+s.w/2-half));
          }
          if (onSale) {
            ctx.save();
            if (salePulse > 0) {
              ctx.shadowColor = `rgba(255, 194, 248, ${salePulse})`;
              ctx.shadowBlur = zoom * pixelRatio * (.08 + salePulse * .28);
            }
            label(title, seoul ? '#7e287d' : '#883b21', signX, signY, signSize);
            ctx.restore();
          } else label(title, signColor, signX, signY, signSize);
        });
      });
      if (night) nightScenery();
      else if (japanese) japaneseScenery();
      else if (seoul) seoulScenery(time);
      for (const fixture of festival ? [] : GONDOLAS) {
        const { x, z, w, d } = fixture;
        const edge = z + d / 2;
        const height = 1.68;
        shadow(x, z, w+.12, d+.12, .16);
        queueFixture(fixture, height, () => {
          if (!sprite(newShelves, 4, x, edge * tilt, height, w)) {
            sprite(props, 3, x, edge * tilt, height, w);
          }
        });
      }
      for (const fixture of festival ? [] : ENDCAPS) {
        const { x, z, w, d } = fixture;
        const edge = z + d / 2;
        const height = 1.45;
        shadow(x, z, w+.10, d+.14, .16);
        queueFixture(fixture, height, () => {
          sprite(supermarket, 3, x, edge * tilt, height, w);
          label('%', '#b84231', x, edge * tilt - height + .14, .27);
        });
      }
      const stageCashier = stageAtlases.cashier;
      const cashierLift = stageCashier ? .17 : 0;
      arena.checkouts.forEach((fixture, i) => {
        const { x, z, w, d } = fixture;
        const edge = z + d / 2;
        shadow(x, z, w+.24, d+.18);
        // The cashier stands off-center. A cart in the pad only overlaps
        // the very tip of the hat, so keep the celebration visible there.
        queueFixture(fixture, 1.27 + cashierLift, () => {
          const busy = Boolean(checkoutMask & (1 << i));
          const cheering = time - cheeredAt[i] < 1.4;
          const cycle = (time + i * 1.27) % 6.4;
          let pose = 0;
          if (cheering) pose = 5;
          else if (busy) pose = 4;
          else if (!reduceMotion.matches && cycle > 4.7 && cycle < 5.65) pose = 2 + Math.floor(cycle * 8) % 2;
          else if (!reduceMotion.matches && cycle > 3.2 && cycle < 3.34) pose = 1;
          const bob = reduceMotion.matches ? 0 : cheering ? Math.abs(Math.sin((time - cheeredAt[i]) * 13)) * .14 :
            busy ? Math.sin(time * 12) * .026 : Math.sin(time * 2.9 + i) * .018;
          const base = edge * tilt;
          const cashierY = base - .61 - bob;
          if (!stageCashier || !sprite(stageCashier, pose, x + .48, cashierY - cashierLift, 1.22)) {
            sprite(cashier, pose, x + .48, cashierY, 1.22);
          }
          const counter = stageAtlas(art.counter.atlas);
          if (!counter || !sprite(counter, art.counter.frame, x, base, 1.07, w)) sprite(supermarket, 0, x, base, 1.07, w);
          sprite(decorations, 4, x - w * .43, base + .02, .50);
          sprite(decorations, 7, x + w * .38, base - .59, .22);
          label(String(i + 1), '#216d40', x + .02, base - .31, .34);
          if (cheering) label('✓', '#247f4c', x + .76, base - 1.96 - bob - cashierLift, .29);
        });
      });
      for (const [x, z] of festival ? [] : [[1.06, 1.82], [26.9, 1.82], [10.55, 2.05], [17.15, 2.05], [1, 19.8], [27, 19.8]]) {
        shadow(x, z, .82, .66);
        drawList.push({ depth: z, draw: () => sprite(props, 5, x, z * tilt, 1.08) });
      }

      if (!festival) {
      const basketBay = { x: WIDTH - .34, z: 5.52 };
      shadow(basketBay.x, basketBay.z, .64, .52, .16);
      drawList.push({ depth: basketBay.z, draw: () => {
        sprite(decorations, 5, basketBay.x, basketBay.z * tilt, .54);
      } });

      }

      function looseGoods(x: number, z: number, type: number, phase: number, size: number) {
        shadow(x, z, size * .94, size * .68, .22);
        // A quiet, stable base separates collectible goods from painted scenery.
        ctx.beginPath();
        ctx.ellipse(x, z * tilt, size * .55, size * .55 * tilt, 0, 0, Math.PI * 2);
        ctx.fillStyle = art.pickup.fill; ctx.fill();
        ctx.strokeStyle = art.pickup.stroke; ctx.lineWidth = .035; ctx.stroke();
        const wanted = neededGoods?.includes(type);
        if (wanted) {
          ctx.beginPath();
          ctx.ellipse(x,z*tilt,size*.625,size*.625*tilt,0,0,Math.PI*2);
          ctx.strokeStyle = '#ffd34c'; ctx.lineWidth = .048; ctx.stroke();
        }
        const bob = reduced ? 0 : (wanted ? .072 : .036) * Math.sin(time * 4 + phase);
        drawList.push({ depth: z, draw: () => goods(type, x, z * tilt - .10 - bob, size) });
      }
      arena.stock.forEach((item, i) => {
        if (stockMask & (1 << i)) looseGoods(item.x, item.z, item.type, i, art.pickup.size);
      });
      for (const [id, packedX, packedZ, type, owner] of drops) {
        const x = packedX / 256, z = packedZ / 256;
        let flight = dropFlights.get(id);
        if (!flight) {
          const driver = states.get(owner);
          flight = driver ? { x: driver.x, z: driver.z, at: time } : { x, z, at: time - 1 };
          dropFlights.set(id, flight);
        }
        const t = Math.min(1, (time - flight.at) / .23);
        if (t >= 1) {
          looseGoods(x, z, type, id, .78);
        } else {
          const fx = flight.x + (x - flight.x) * t;
          const fz = flight.z + (z - flight.z) * t;
          const lift = .50 * (1 - t) + .44 * Math.sin(t * Math.PI);
          shadow(fx, fz, .60, .43, .15);
          drawList.push({ depth: fz, draw: () => goods(type, fx, fz * tilt - lift, .78) });
        }
      }

      for (const [id, x, z, kind, detonateAt] of powerups) {
        const art = POWER_ART[kind];
        const pulse = reduced ? 0 : Math.sin(time * 4 + id);
        const y = z * tilt;
        const seconds = detonateAt === undefined ? undefined : Math.max(0, (detonateAt - tick) / TICK_RATE);
        const warning = seconds !== undefined && seconds <= BOMB_WARNING_SECONDS;
        const pulseLight = warning && !reduceMotion.matches ? .5 + .5 * Math.cos(seconds * Math.PI * (seconds>1 ? 4 : 8)) : 0;
        if (seconds !== undefined) {
          ctx.save();
          ctx.fillStyle = `rgba(224,69,115,${warning ? .13 + pulseLight * .08 : .06})`;
          ctx.strokeStyle = warning ? '#a12b58' : '#aa6385';
          ctx.lineWidth = warning ? .08 : .045;
          ctx.setLineDash([.20,.14]);
          ctx.beginPath();
          ctx.ellipse(x,y,BLAST_RADIUS,BLAST_RADIUS*tilt,0,0,Math.PI*2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        shadow(x, z, 1.14 + pulse * .10, 1, .19);
        if (warning) fuseRing(ctx,x,y,seconds/BOMB_WARNING_SECONDS,pulseLight);
        drawList.push({ depth: z, draw: () => {
          itemLight(ctx,x,y,kind,time+id,reduced);
          if (kind === PowerKind.Thunder) sprite(thunderPickup, 0, x, y - .14 - (reduceMotion.matches ? 0 : pulse * .04), 1.10);
          else if (kind === PowerKind.Chicken) drawChickenPickup(ctx, chicken, x, y - .14, time, reduceMotion.matches);
          else {
            const bob = reduceMotion.matches ? 0 : pulse * .065;
            const drawn = kind === PowerKind.Ice ? sprite(icePickup, 0, x, y - .14 - bob, 1.08)
              : kind === PowerKind.Speed ? sprite(speedPickup, 0, x, y - .16 - bob, .83)
              : sprite(extras, 3 + kind, x, y - .14 - pulse * .08, .86);
            if (!drawn) {
              ctx.font = '.68px system-ui';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'bottom';
              ctx.fillText(art.icon, x, y - .1);
            }
          }
          if (warning) {
            ctx.save();
            ctx.fillStyle = `rgba(255,180,116,${.20 + pulseLight * .5})`;
            ctx.beginPath();
            ctx.arc(x,y - .64,.45 + pulseLight * .08,0,Math.PI*2);
            ctx.fill();
            ctx.restore();
          }
          const title = seconds !== undefined
            ? (warning ? 'Move! ' + seconds.toFixed(1) : 'Blast in ' + Math.ceil(seconds)) + 's'
            : kind === PowerKind.Spill ? 'Watch out!' : art.label;
          label(title, warning ? '#922147' : art.color, x, y + .34, .23);
        } });
      }

      // Match new cargo to goods removed since the last painted frame.
      const removed = drawnStock & ~stockMask;
      const sources = removed ? arena.stock.filter((_,i)=>removed & (1<<i)) : [];
      if (drawnDrops!==drops) for (const [id,x,z,type] of drawnDrops) {
        if (!dropFlights.has(id)) sources.push({type,x:x/256,z:z/256});
      }
      drawnStock = stockMask;
      drawnDrops = drops;
      drivers.forEach((player, i) => {
        const state = states.get(i);
        if (!state || !playersVisible.has(i)) {
          player.visible = false;
          playerEffects.hide(i);
          return;
        }
        const { x, z } = state;
        const distance = player.visible ? Math.hypot(x - player.x, z - player.z) : 0;
        if (!player.visible) {
          player.frozenUntil = -Infinity;
          player.trail = new FrostTrail();
          player.heading = state.heading;
          player.stride = 0;
          player.walkWeight = 0;
          player.flags = 0;
          player.basket.reset();
          player.brakeAt = -Infinity;
          player.dashAt = player.impactAt = player.landedAt = -Infinity;
        }
        player.x = x;
        player.z = z;
        player.visible = true;
        const turn = state.heading - player.heading;
        player.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-24 * frameSeconds));
        const { view, mirror } = spriteDirection(player.heading);
        const shock = shocks.get(i);
        const stunned = shock && !shock.target[4];
        const iceStatus = ice.get(i);
        const chilled = iceStatus && iceStatus[1] > tick ? iceStatus : undefined;
        const frozen = chilled?.[2] === IceMode.Frozen;
        const slowed = chilled?.[2] === IceMode.Slow;
        const left = chilled ? (chilled[1]-tick)/TICK_RATE : 0;
        const iceAge = ICE_TICKS/TICK_RATE - left;
        // Snapshots drop the status on expiry. Keep its deadline and last position
        // locally so the release can finish independently of the moving shopper.
        if (frozen) player.frozenUntil = chilled[1];
        const thawAge = (tick-player.frozenUntil)/TICK_RATE;
        const rebound = !reduced && !chilled && !stunned && thawAge>=0 && thawAge<.31
          ? Math.sin(Math.PI*thawAge/.31) : 0;
        const knockedBack = !frozen && !stunned && Boolean(state.flags & KNOCKBACK);
        const moving = !frozen && !stunned && !knockedBack && Math.hypot(state.vx, state.vz) > .12;
        player.walkWeight += (Number(moving) - player.walkWeight) * (1 - Math.exp(-20 * frameSeconds));
        if (moving && distance < .65) {
          // Ignore small reconciliation wiggles and cap the contribution of a network correction.
          player.stride = (player.stride + Math.min(distance, Math.hypot(state.vx, state.vz) * frameSeconds * 1.25) / 1.55) % 1;
        }
        const newFlags = state.flags & ~player.flags;
        if (newFlags & DASHING) player.dashAt = time;
        if (newFlags & HIT_LANDED) player.landedAt = time;
        const direction = (state.flags >>> HIT_DIRECTION_SHIFT) & 7;
        if ((newFlags & HIT_TAKEN) || ((state.flags & HIT_TAKEN) && direction !== player.impulse)) {
          player.impactAt = time;
          player.impulse = direction;
        }
        if ((player.flags & DASHING) && !(state.flags & DASHING)) player.brakeAt = time;
        player.flags = state.flags;

        const dashing = !chilled && !stunned && Boolean(state.flags & DASHING);
        const impact = Math.min(1, (time - player.impactAt) / .37);
        const contact = Math.min(1, (time - player.landedAt) / .26);
        const recoil = Math.sin(impact * Math.PI * 2.6) * (1 - impact);
        const recoilAngle = player.impulse * Math.PI / 4;
        // Reuse the planted pose between steps and blend into each contact pose.
        const wave = Math.sin(player.stride * Math.PI * 2);
        const stepWeight = Math.min(1, Math.abs(wave) * 1.65) * player.walkWeight;
        const actionRow = dashing ? 1 + Math.floor((time - player.dashAt) * 16) % 2 : wave >= 0 ? 1 : 2;
        const poseWeight = frozen || stunned || knockedBack || impact < .20 ? 0 : dashing ? 1 : stepWeight;
        const dx = Math.sin(player.heading), dz = Math.cos(player.heading);
        const characterIndex = matchCharacters?.get(i) ?? (i === seat ? practiceCharacter ?? i : i);
        const characterArt = CHARACTER_ART[characterIndex] ?? CHARACTER_ART[0];
        const [offsetX, offsetY] = characterArt.viewOffsets[view];
        const turtleX = x - dx * characterArt.driverOffset, turtleZ = z - dz * characterArt.driverOffset;
        const { x: cartX, z: cartZ } = cartPosition({ x, z, heading: player.heading }, arena);
        const impactX = Math.sin(recoilAngle) * recoil;
        const impactZ = Math.cos(recoilAngle) * recoil;
        const brake = Math.min(1,(time-player.brakeAt)/.32);
        const settle = reduced || frozen || knockedBack ? 0 : Math.sin(brake*Math.PI*2)*(1-brake);
        const dizzy = stunned && !reduced ? .094*Math.sin(shock.age*11) : 0;
        const shiver = frozen && !reduced ? .022*Math.sin(iceAge*62+i*2) : 0;
        const shakeOff = rebound ? rebound*.15*Math.sin(thawAge*33) : 0;
        const lean = shiver + shakeOff + dizzy + (dashing ? dx*.2 : 0) + recoil*Math.sin(recoilAngle)*.38 +
          (reduced ? 0 : settle*dx*.12+wave*player.walkWeight*.026);
        const compression = (dashing ? .04 : 0) + Math.max(0,recoil)*.12 + settle*.103;
        const bodyHeight = characterArt.height * (1 - compression);
        const bodyX = turtleX + impactX * .29 + offsetX * (mirror ? -1 : 1);
        const hop = knockedBack && !reduceMotion.matches ? Math.sin(Math.PI * impact) * .24 : 0;
        const bob = frozen || dashing || reduceMotion.matches ? 0 : Math.abs(wave) * player.walkWeight * .03;
        const bodyY = turtleZ * tilt + impactZ * .12 - Math.max(0, recoil) * .12 - bob - hop - .23*rebound + offsetY;
        const basketX = cartX + impactX * .19;
        const items = cart.get(i) ?? emptyCart;
        const count = items.length;
        player.basket.update(items,sources,x,z,time);
        const age = player.basket.landing(time);
        const pocket = reduced || age<0 || age>.26 ? 0 : Math.sin(age/.26*2*Math.PI)*(1-age/.26);
        const basketY = cartZ*tilt+impactZ*.10-hop*.55+pocket*.069;
        const basketTilt = lean*.36-dx*settle*.12;
        shadow(turtleX, turtleZ - .05, 1.04, .72, .25);
        shadow(cartX, cartZ, 1.22, 1.02);
        const power = playerPowers?.get(i);
        const boosted = Boolean(power && power[0] > tick && !chilled && !stunned);
        const shielded = Boolean(power && power[1] > tick);
        playerEffects.update(i, turtleX, turtleZ, player.heading, moving, dashing, boosted, shielded, time, reduceMotion.matches);
        if (dashing && !reduced) drawList.push({depth:Math.min(turtleZ,cartZ)-.02,draw:()=>
          sprint(ctx,turtleX,turtleZ*tilt,dx,dz,time-player.dashAt)});
        if (boosted) drawList.push({ depth: Math.min(turtleZ, cartZ) - .005, draw: () =>
          playerEffects.speed(ctx, i, bodyX, bodyY, time, moving, reduceMotion.matches) });
        const domeX = x + dx * .08, domeY = (z + dz * .08) * tilt;
        if (shielded || (!slowed && !reduced && playerEffects.breaking(i,time))) {
          drawList.push({ depth: Math.min(turtleZ, cartZ) - .01, draw: () =>
            playerEffects.shield(ctx, i, domeX, domeY, characterArt.height, time, false, reduceMotion.matches) });
          drawList.push({ depth: Math.max(turtleZ, cartZ) + .02, draw: () =>
            playerEffects.shield(ctx, i, domeX, domeY, characterArt.height, time, true, reduceMotion.matches) });
        }
        if (i === seat) {
          ctx.beginPath();
          ctx.ellipse(x, z * tilt, .81, .43, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#fff3af32';
          ctx.fill();
          ctx.strokeStyle = '#194b35';
          ctx.lineWidth = .14;
          ctx.stroke();
          ctx.strokeStyle = '#ffed9b';
          ctx.lineWidth = .085;
          ctx.stroke();
        }
        const electrocuted = stunned && shock.age < .85;
        const atlas = characterAtlas(characterIndex);
        drawList.push({ depth: turtleZ, draw: () => {
          const sheet = atlas.frames[view]?.h > 0 ? atlas : mochi;
          const planted = sheet.frames[view];
          if (!planted || planted.h <= 0) return;
          const bodyWidth = bodyHeight * planted.w / planted.h * (1+settle*.17);
          ctx.save();
          if (electrocuted) ctx.globalAlpha = .12;
          if (poseWeight < .99) {
            const portrait = sheet === mochi ? 0 : characterIndex;
            const idle = frozen ? coldPose(sheet, portrait, view, iceAge, reduced)
              : stunned ? statusPose(sheet, portrait, view, 'stun') : sheet;
            sprite(idle, view, bodyX, bodyY, bodyHeight, bodyWidth, mirror, lean);
          }
          if (poseWeight > .01) {
            ctx.save();
            ctx.globalAlpha *= poseWeight;
            const stepFrame = view + actionRow * 5;
            if (!sprite(sheet, stepFrame, bodyX, bodyY, bodyHeight, bodyWidth, mirror, lean) && poseWeight >= .99) {
              sprite(sheet, view, bodyX, bodyY, bodyHeight, bodyWidth, mirror, lean);
            }
            ctx.restore();
          }
          ctx.restore();
        } });
        if (stunned) drawList.push({ depth: Math.max(turtleZ, cartZ) + .04, draw: () =>
          drawShockSkeleton(ctx, bodyX, bodyY, bodyHeight, characterIndex, shock.age, reduceMotion.matches) });
        const front = Math.max(turtleZ,cartZ);
        if (!reduced) player.trail.draw(ctx,x,z*tilt,time,slowed);
        if (frozen) {
          player.iceX = bodyX; player.iceY = bodyY;
          drawList.push({depth: front+.05, draw: () => {
            drawIceCoat(ctx,bodyX,bodyY,bodyHeight,iceAge,left,reduced);
            if (!reduced && view<=2) {
              const side = mirror ? -1 : 1;
              breath(ctx,bodyX+side*bodyHeight*view*.16,bodyY-bodyHeight*.56,bodyHeight,side,iceAge);
            }
          }});
        } else if (slowed) {
          drawList.push({depth: front+.05, draw: () => {
            if (!reduced) frostShield(ctx,domeX,domeY,characterArt.height,iceAge);
            icyWheels(ctx,cartX,basketY,CART_ART.widths[view]);
          }});
        } else if (!reduced && thawAge>=0 && thawAge<.46) {
          drawList.push({depth: front+.06, draw: () =>
            thawBurst(ctx,player.iceX,player.iceY,characterArt.height,thawAge)});
        }
        const crest = iceWave?.caster===i && waveAge>=0 && waveAge<.72;
        if (crest) drawList.push({depth: front+.08, draw: () =>
          iceCrest(ctx,bodyX,bodyY-bodyHeight-.83,waveAge,reduced)});
        drawList.push({ depth: cartZ, draw: () =>
          sprite(carts,view,basketX,basketY,CART_ART.height,CART_ART.widths[view],mirror,basketTilt) });
        items.forEach((type,index)=>{
          const offset = (index-(count-1)/2)*.18;
          const tier = count>2 && index%2 ? .09 : 0;
          const px = basketX + dx*.14 + offset;
          const py = basketY-.45-tier-Math.max(0,recoil)*.13+offset*basketTilt;
          const size = count===1 ? .53 : .36;
          const flight = !reduced && player.basket.position(index,px,py,size,time,dz<-.5);
          if (flight) {
            const depth = flight.t<.76 ? Math.max(turtleZ,cartZ)+.01 : cartZ;
            drawList.push({depth,draw:()=>goods(type,flight.x,flight.y,flight.size)});
          } else drawList.push({depth:cartZ,draw:()=>goods(type,px,py,size)});
        });
        if (!reduced && age>=0 && age<.39) drawList.push({
          depth:Math.max(turtleZ,cartZ)+.012, draw:()=>pickupStars(ctx,basketX,basketY-.47,age),
        });
        if (impact < 1 || contact < 1) {
          drawList.push({ depth: Math.max(turtleZ, cartZ) + .01, draw: () => {
            impactBurst(bodyX, bodyY - 1.18, impact, '#ffd263');
            impactBurst(basketX + dx * .40, basketY + dz * .15 - .49, contact, '#fff0ae');
          } });
        }
        const name = playerNames?.get(i)?.trim() || 'P' + (i + 1);
        const letters = Array.from(name);
        const shortName = letters.length > 20 ? letters.slice(0, 19).join('') + '…' : name;
        tags.push({ seat: i, text: shortName + (chilled ? ' ❄' : chasedSeats.has(i) ? ' 🐔' : ''), x: bodyX, y: bodyY - bodyHeight - (stunned ? 1.34 : crest ? 1.98 : frozen ? .65 : .34) });
      });
      for (const [id, owner, target, packedX, packedZ, angle, phase, phaseTick] of chickens) {
        const x = packedX / 256, z = packedZ / 256, heading = angle * Math.PI / 128;
        let visual = chickenViews.get(id);
        if (!visual || Math.hypot(visual.x - x, visual.z - z) > 3) {
          visual = { x, z, heading }; chickenViews.set(id, visual);
        }
        const blend = reduceMotion.matches ? 1 : 1 - Math.exp(-20 * frameSeconds);
        visual.x += (x - visual.x) * blend; visual.z += (z - visual.z) * blend;
        visual.heading += Math.atan2(Math.sin(heading - visual.heading), Math.cos(heading - visual.heading)) * blend;
        const pose = { ...visual }, age = Math.max(0, (tick - phaseTick) / TICK_RATE);
        drawList.push({ depth: pose.z + .02, draw: () => {
          drawChicken(ctx, chicken, pose.x, pose.z * tilt, pose.heading, time, phase, age, reduceMotion.matches);
          if (phase !== CHICKEN_PHASE.Chase) drawChickenFeathers(ctx, pose.x, pose.z * tilt, age, phase === CHICKEN_PHASE.Blocked, reduceMotion.matches);
          if (phase === CHICKEN_PHASE.Chase && target === seat) label('After you!', '#9b5429', pose.x, pose.z * tilt - 1.25, .22);
        } });
      }
      const newestStorm = thunder.at(-1);
      if (newestStorm) drawStormShade(ctx, WIDTH, DEPTH, (tick - newestStorm.tick) / TICK_RATE, reduceMotion.matches);
      for (const strike of thunder) {
        const caster=states.get(strike.caster);
        if (caster) drawStormCast(ctx,caster.x,caster.z*tilt,(tick-strike.tick)/TICK_RATE,reduced);
      }
      if (iceWave) drawIceWave(ctx, iceWave.x, iceWave.z * tilt, tilt, waveAge, reduced);
      playerEffects.dust(ctx, time, (depth, draw) => drawList.push({ depth, draw }));
      drawList.sort((a, b) => a.depth - b.depth);
      for (const entry of drawList) entry.draw();
      for (const [targetSeat, shock] of shocks) {
        const [, sx, sz, packed, blocked] = shock.target;
        const driver = states.get(targetSeat);
        drawThunderStrike(ctx, driver?.x ?? sx, (driver?.z ?? sz) * tilt, shock.age,
          shock.strike.id * 7 + targetSeat * 19, blocked, reduceMotion.matches);
        if (!blocked && shock.age < .85) {
          const t = shock.age / .85;
          const lost = unpackCart(packed, arena.goods.length).flatMap((count, type) => Array<number>(count).fill(type));
          ctx.save(); ctx.globalAlpha = (1 - t) ** 1.5;
          lost.forEach((type, index) => {
            const angle = index * Math.PI * 2 / Math.max(1, lost.length) + targetSeat;
            const distance = reduceMotion.matches ? .55 : .45 + t * 1.9;
            goods(type, sx + Math.cos(angle) * distance, sz * tilt + Math.sin(angle) * distance * tilt - .6 - Math.sin(t * Math.PI) * .85, .48);
          });
          ctx.restore();
        }
      }
      if (!reduced) arena.pads.forEach(({x,z},lane) =>
        checkoutParty(ctx,x,z*tilt+.53,time-cheeredAt[lane]));
      if (reward) {
        if (time-reward.at>=1.14) reward = undefined;
        else points(ctx,reward.x,reward.y,reward.amount,time-reward.at,reduced);
      }
      if (debugArt) {
        for (const fixture of arena.obstacles) {
          ctx.strokeStyle = '#ff3b83'; ctx.lineWidth = .035;
          ctx.strokeRect(fixture.x - fixture.w / 2, (fixture.z - fixture.d / 2) * tilt, fixture.w, fixture.d * tilt);
        }
        for (const state of states.values()) {
          const cart = cartPosition(state, arena);
          for (const point of [state, cart]) {
            ctx.beginPath(); ctx.ellipse(point.x, point.z * tilt, .10, .10 * tilt, 0, 0, Math.PI * 2);
            ctx.fillStyle = '#ff3b83'; ctx.fill();
          }
        }
      }
      if (waveAge < 1.13 && !reduced) {
        ctx.save(); ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
        screenFrost(ctx,width,height,waveAge,reduced);
        ctx.restore();
      }
      if (own && neededGoods) drawDirections(own, neededGoods, Boolean(cart.get(seat)?.length), tick, zoom);
      // Keep names legible in front of fixtures, and draw the local marker last.
      tags.sort((a, b) => Number(a.seat === seat) - Number(b.seat === seat));
      for (const tag of tags) {
        const start = scans.get(tag.seat);
        const local = tag.seat === seat;
        const shock = shocks.get(tag.seat);
        if (shock && !shock.target[4]) drawStun(ctx,tag.x,tag.y+.98,shock.age,reduced);
        const colors = ['#24614f', '#75421e', '#563b77', '#264d71', '#624810', '#763453'];
        label(local ? 'YOU' : tag.text, local ? '#123f30' : colors[tag.seat], tag.x, tag.y, local ? .31 : .29);
        if (local) {
          const markerWidth = Math.min(32, Math.max(20, zoom * .62)) / zoom;
          const markerTop = tag.y + .28;
          ctx.save();
          ctx.fillStyle = '#ed3737';
          ctx.strokeStyle = '#fff8ed';
          ctx.lineWidth = 2.5 / zoom;
          ctx.lineJoin = 'round';
          ctx.shadowColor = '#301718a0';
          ctx.shadowBlur = 4 * pixelRatio;
          ctx.shadowOffsetY = 2 * pixelRatio;
          ctx.beginPath();
          ctx.moveTo(tag.x - markerWidth / 2, markerTop);
          ctx.lineTo(tag.x + markerWidth / 2, markerTop);
          ctx.lineTo(tag.x, markerTop + markerWidth * .63);
          ctx.closePath();
          ctx.stroke();
          ctx.shadowColor = 'transparent';
          ctx.fill();
          ctx.restore();
        }
        if (start !== undefined) {
          const remaining = Math.min(CHECKOUT_TICKS, Math.max(0, start + CHECKOUT_TICKS - tick));
          scanTimer(tag.x, tag.y - .61, remaining);
        }
      }
    },
  };
}
