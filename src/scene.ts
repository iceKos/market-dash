import { ARENAS, CHECKOUT_TICKS, COCONUT_PANCAKES, COLORS, DEPTH, ENDCAPS, GONDOLAS, NIGHT_PLANTERS, SAKURA_PLANTERS, TAIYAKI, cartPosition, driverCheckoutLane, PAD_D, PAD_W, TICK_RATE, WIDTH } from '../shared/game.ts';
import { DASHING, HIT_TAKEN, HIT_LANDED, HIT_DIRECTION_SHIFT, KNOCKBACK } from '../shared/protocol.ts';
import type { Arena, FlashSale } from '../shared/game.ts';
import type { Driver } from '../shared/protocol.ts';
import { BLAST_RADIUS, BLAST_TICKS, BOMB_WARNING_SECONDS, POWER_ART, PowerKind } from '../shared/powerups.ts';
import type { Blast, PowerPickup } from '../shared/powerups.ts';
import { spriteDirection } from './mochi.ts';
import { CHARACTERS } from '../shared/characters.ts';

type Frame = { x: number; y: number; w: number; h: number };

function loadAtlas(path: string, columns: number, rows: number, rowEdges?: number[], clearPaleMatte = false) {
  const image = new Image();
  const frames: Frame[] = [];
  let source: CanvasImageSource = image;
  image.onload = () => {
    const surface = document.createElement('canvas');
    surface.width = image.width;
    surface.height = image.height;
    const ctx = surface.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height);
    const { data } = pixels;
    if (clearPaleMatte) {
      // The generated sheet has a translucent white matte around each pose.
      for (let i = 0; i < data.length; i += 4) {
        const darkest = Math.min(data[i], data[i + 1], data[i + 2]);
        if (darkest > 218) data[i + 3] *= Math.max(0, (245 - darkest) / 27);
      }
      ctx.putImageData(pixels, 0, 0);
      source = surface;
    }
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const left = Math.round(column / columns * image.width);
        const right = Math.round((column + 1) / columns * image.width);
        const top = Math.round((rowEdges?.[row] ?? row / rows) * image.height);
        const bottom = Math.round((rowEdges?.[row + 1] ?? (row + 1) / rows) * image.height);
        let x0 = right, x1 = left, y0 = bottom, y1 = top;
        for (let y = top; y < bottom; y++) {
          for (let x = left; x < right; x++) {
            if (data[(y * image.width + x) * 4 + 3] < 156) continue;
            x0 = Math.min(x, x0);
            x1 = Math.max(x, x1);
            y0 = Math.min(y, y0);
            y1 = Math.max(y, y1);
          }
        }
        frames.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
      }
    }
  };
  image.src = import.meta.env.BASE_URL + path;
  return { get source() { return source; }, frames };
}

type Atlas = ReturnType<typeof loadAtlas>;
const tilt = .54;
const emptyCart: readonly number[] = [];
const teamColor = (seat: number) => '#' + COLORS[seat].toString(16).padStart(6, '0');
const goodsFrames = [6, 7, 8, 9, 10, 11];

export function market(container: HTMLElement) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is unavailable');
  const ctx = context;
  container.append(canvas);

  const mochi = loadAtlas('mochi-walk.png', 5, 3, [0, .342, .665, 1], true);
  const characterAtlases = new Map<number, Atlas>([[0, mochi]]);
  function characterAtlas(index: number) {
    const found = characterAtlases.get(index);
    if (found) return found;

    const character = CHARACTERS[index];
    if (!character) return mochi;
    const atlas = loadAtlas(character.sprite, 5, 3);
    characterAtlases.set(index, atlas);
    return atlas;
  }

  const props = loadAtlas('art/market-sprites.png', 4, 3, [0, .37, .70, 1]);
  const newShelves = loadAtlas('art/reference-store.png', 3, 2);
  const cashier = loadAtlas('art/cashier-cat.png', 6, 1);
  const windows = loadAtlas('art/reference-windows.png', 1, 1);
  const supermarket = loadAtlas('art/supermarket-fixtures.png', 2, 2);
  const extras = loadAtlas('art/market-extras.png', 3, 2);
  const decorations = loadAtlas('art/market-decor.png', 4, 2);
  let arena = ARENAS.supermarket;
  let nightStalls: Atlas | undefined;
  let nightItems: Atlas | undefined;
  let pancakes: Atlas | undefined;
  let nightDecor: Atlas | undefined;
  let waterfront: HTMLImageElement | undefined;
  let japaneseStalls: Atlas | undefined;
  let japaneseItems: Atlas | undefined;
  let taiyaki: Atlas | undefined;
  let japaneseStreet: HTMLImageElement | undefined;
  const carts = loadAtlas('art/cart-sprites.png', 5, 1);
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
  const resize = () => {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    pixelRatio = Math.min(devicePixelRatio, 1.6);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
  };
  new ResizeObserver(resize).observe(container);
  resize();

  let stockMask = 0;
  let flashSale: FlashSale | undefined;
  let drops: number[][] = [];
  const dropFlights = new Map<number, { x: number; z: number; at: number }>();
  let powerups: PowerPickup[] = [];
  let checkoutMask = 0;
  let sales: number[] | undefined;
  let scans = new Map<number, number>();
  let blasts: readonly Blast[] = [];
  const cheeredAt = arena.pads.map(() => -Infinity);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let focusX = WIDTH / 2;
  let focusZ = DEPTH / 2;
  const drivers = COLORS.map(() => ({
    heading: 0, cargo: 0, pickupAt: -Infinity, visible: false,
    x: 0, z: 0, stride: 0, walkWeight: 0,
    flags: 0, dashAt: -Infinity, impactAt: -Infinity, landedAt: -Infinity, impulse: 0,
  }));
  const drawList: { depth: number; draw: () => void }[] = [];
  const tags: { seat: number; text: string; x: number; y: number }[] = [];
  const fixtureOpacity = new Map<Arena['obstacles'][number], number>();
  let fadeStep = 1;
  let lastFrame = 0;
  let localSilhouette: { x: number; z: number; width: number }[] = [];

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

  function sprite(atlas: Atlas, index: number, x: number, y: number, height: number, width?: number, mirror = false, angle = 0) {
    const frame = atlas.frames[index];
    if (!frame || frame.w <= 0 || frame.h <= 0) return false;
    const w = width ?? height * frame.w / frame.h;
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    if (mirror) ctx.scale(-1, 1);
    ctx.drawImage(atlas.source, frame.x, frame.y, frame.w, frame.h, -w / 2, -height, w, height);
    ctx.restore();
    return true;
  }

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

  function dashTrail(x: number, y: number, dx: number, dz: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dz * tilt, dx));
    ctx.lineCap = 'round';
    ctx.lineWidth = .065;
    ctx.strokeStyle = '#fff7d7';
    ctx.globalAlpha = .76;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-.66 - Math.abs(i) * .12, i * .15);
      ctx.lineTo(-1.22 + Math.abs(i) * .10, i * .15);
      ctx.stroke();
    }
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
    if (arena.id === 'night-market') {
      if (type === COCONUT_PANCAKES && pancakes && sprite(pancakes, 1, x, y, size)) return;
      if (nightItems && sprite(nightItems, type, x, y, size)) return;
    } else if (arena.id === 'japanese-market') {
      if (type === TAIYAKI && taiyaki && sprite(taiyaki, 1, x, y, size)) return;
      if (japaneseItems && sprite(japaneseItems, type, x, y, size)) return;
    } else if (sprite(props, goodsFrames[type], x, y, size)) return;
    ctx.font = `${size}px "Outfit Variable", system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(arena.goods[type][1], x, y);
  }

  function marketBackdrop(image: HTMLImageElement | undefined, split: number, underlay: string) {
    const horizon = -4.68;
    const floorDepth = DEPTH * tilt;
    ctx.fillStyle = underlay;
    ctx.fillRect(-.45, horizon, WIDTH + .9, floorDepth - horizon + .35);
    if (!image?.complete || !image.naturalWidth) return;
    const artWidth = image.naturalWidth;
    const artHeight = image.naturalHeight;
    const floorStart = Math.round(artHeight * split);
    ctx.drawImage(image, 0, 0, artWidth, floorStart, 0, horizon, WIDTH, -horizon);
    ctx.drawImage(image, 0, floorStart, artWidth, artHeight - floorStart, 0, 0, WIDTH, floorDepth);
  }

  function nightFloor() {
    marketBackdrop(waterfront, .292, '#242048');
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
    if (!nightDecor) return;
    const atlas = nightDecor;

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
    marketBackdrop(japaneseStreet, .392, '#ddbea6');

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
    if (!japaneseStalls) return;
    const atlas = japaneseStalls;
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

  return {
    setArena(next: Arena) {
      if (next.id === arena.id) return;
      arena = next;
      fixtureOpacity.clear();
      flashSale = undefined;
      if (arena.id === 'night-market') {
        nightStalls ??= loadAtlas('art/night-stalls.png', 3, 2);
        nightItems ??= loadAtlas('art/night-items.png', 3, 2);
        pancakes ??= loadAtlas('art/night-pancakes.png', 2, 1);
        nightDecor ??= loadAtlas('art/night-decor.png', 3, 2);
        if (!waterfront) {
          waterfront = new Image();
          waterfront.src = import.meta.env.BASE_URL + 'art/night-waterfront.jpg';
        }
      } else if (arena.id === 'japanese-market') {
        japaneseStalls ??= loadAtlas('art/japanese-stalls.png', 3, 2);
        japaneseItems ??= loadAtlas('art/japanese-items.png', 3, 2);
        taiyaki ??= loadAtlas('art/japanese-taiyaki.png', 2, 1);
        if (!japaneseStreet) {
          japaneseStreet = new Image();
          japaneseStreet.src = import.meta.env.BASE_URL + 'art/japanese-street.jpg';
        }
      }
      stockMask = (1 << arena.stock.length) - 1;
      drops = [];
      dropFlights.clear();
      powerups = [];
      checkoutMask = 0;
      sales = undefined;
      scans.clear();
      blasts = [];
      cheeredAt.fill(-Infinity);
      for (const driver of drivers) driver.visible = false;
    },
    preloadCharacter: characterAtlas,
    updateWorld(stock: number, items: number[][], power: PowerPickup[] = [], scanning = 0, nextSales?: number[], nextScans: [number,number][] = [], nextBlasts: Blast[] = [], nextFlashSale?: FlashSale) {
      stockMask = stock;
      flashSale = nextFlashSale;
      drops = items;
      const activeDrops = new Set(items.map(([id]) => id));
      for (const id of dropFlights.keys()) if (!activeDrops.has(id)) dropFlights.delete(id);
      powerups = power;
      checkoutMask = scanning;
      scans = new Map(nextScans);
      blasts = nextBlasts;
      const previousSales = sales;
      if (nextSales && previousSales) nextSales.forEach((count, lane) => {
        if (count > previousSales[lane]) cheeredAt[lane] = performance.now() / 1000;
      });
      sales = nextSales;
    },
    render(time: number, states: Map<number, Driver>, seat: number, cart: ReadonlyMap<number, readonly number[]>, playersVisible: Set<number>, practiceCharacter?: number, tick = 0, matchCharacters?: ReadonlyMap<number, number>, playerNames?: ReadonlyMap<number, string>) {
      const own = states.get(seat);
      const frameSeconds = Math.min(.05, Math.max(0, time - lastFrame));
      fadeStep = reduceMotion.matches ? 1 : 1 - Math.exp(-17 * frameSeconds);
      lastFrame = time;
      localSilhouette = own && playersVisible.has(seat) ? [
        { x: own.x - Math.sin(own.heading) * .40, z: own.z - Math.cos(own.heading) * .40, width: 1.02 },
        { ...cartPosition(own, arena), width: 1.2 },
      ] : [];
      const night = arena.id === 'night-market';
      const japanese = arena.id === 'japanese-market';
      const festival = night || japanese;
      const wide = width / height >= 1.12;
      const zoom = wide ? Math.min(width / 28.9, height / (festival ? 16.8 : 14.3)) : height / 14.4;
      const targetX = wide ? WIDTH / 2 : own?.x ?? WIDTH / 2;
      const targetZ = wide ? (festival ? 8.15 : 9.8) : Math.max(3, Math.min(17, (own?.z ?? 11) - 1.3));
      focusX += (targetX - focusX) * .1;
      focusZ += (targetZ - focusZ) * .1;

      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.fillStyle = night ? '#201f3a' : japanese ? '#553e47' : '#d9eddb';
      ctx.fillRect(0, 0, width, height);
      ctx.translate(width / 2 - focusX * zoom, height / 2 - focusZ * tilt * zoom);
      ctx.scale(zoom, zoom);

      if (night) nightFloor();
      else if (japanese) japaneseFloor(time);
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

      arena.pads.forEach((pad, index) => {
        const { x, z } = pad;
        const occupied = own && driverCheckoutLane(own,arena) === index;
        for (let stripe = -2; stripe <= 2; stripe++) {
          ground('#fffbee', x + stripe * .28, z + 1.42, .16, .54, .02);
        }
        const scanning = Boolean(checkoutMask & (1 << index));
        ground(festival ? '#6e405c' : '#43836a', x, z + .12, 3.23, 2.21, .24);
        ground(festival ? '#ffe2a0' : '#fffef1', x, z, PAD_W, PAD_D, .23);
        ground(occupied || scanning ? '#b6ef9d' : night ? '#77d7b8' : japanese ? '#ffd4da' : '#8cdea9', x, z, 3.01, 1.97, .18);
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
        drawList.push({ depth: z, draw: () => impactBurst(x,z * tilt - .25,age,'#fff0a1') });
      }
      // Keep the width aligned with each physical fixture and tune its height
      // to the shape of the artwork in the same camera projection.
      const departmentLooks = [
        { height: 1.97, signInset: .24, signColor: '#245d38' },
        { height: 2.04, signInset: .27, signColor: '#285b93' },
        { height: 2.28, signInset: .16, signColor: '#a65731' },
        { height: 2.21, signInset: .17, signColor: '#247061' },
        { height: 2.63, signInset: .22, signColor: '#176458' },
      ];
      arena.shelves.forEach((s, i) => {
        const edge = s.z + s.d / 2;
        const { height, signInset, signColor } = departmentLooks[i];
        const isPancakeStall = night && s.types.includes(COCONUT_PANCAKES);
        const isTaiyakiStall = japanese && s.types.includes(TAIYAKI);
        const tall = japanese ? (isTaiyakiStall ? 2.63 : 2.42) : night && !isPancakeStall ? (i < 2 ? 2.45 : 2.72) : height;
        if (night) {
          ctx.save();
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
          ground('#ffb86c8c', s.x, s.z, s.w + .65, s.d + 1.20, .29);
          ground('#ffe49ac0', s.x, edge + .33, s.w + .20, .55, .13);
        }
        shadow(s.x, s.z, s.w + .12, s.d + .13, .16);
        queueFixture(s, tall, () => {
          const base = edge * tilt;
          const atlas = isPancakeStall ? pancakes : isTaiyakiStall ? taiyaki : night ? nightStalls : japanese ? japaneseStalls : newShelves;
          const stallFrame = isPancakeStall || isTaiyakiStall ? 0 : i;
          if (!atlas || !sprite(atlas, stallFrame, s.x, base, tall, s.w)) {
            sprite(props, stallFrame, s.x, base, tall, s.w);
          }
          if (night && nightDecor) {
            const side = i % 2 === 0 ? -1 : 1;
            sprite(nightDecor, 4, s.x + side * s.w * .47, base, .81, undefined, side > 0);
          }
          const labelColor = night ? ['#804537','#874063','#374c7f','#81552b', signColor][i]
            : japanese ? ['#30485d','#9b3c3d','#7e4669','#246858','#724b67'][i] : signColor;
          if (onSale) label(s.label + ' ×2', '#883b21', s.x, base - tall + signInset, .34);
          else label(s.label, labelColor, s.x, base - tall + signInset, .28);
        });
      });
      if (night) nightScenery();
      else if (japanese) japaneseScenery();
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
      arena.checkouts.forEach((fixture, i) => {
        const { x, z, w, d } = fixture;
        const edge = z + d / 2;
        shadow(x, z, w+.24, d+.18);
        queueFixture(fixture, 1.85, () => {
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
          sprite(cashier, pose, x + .48, base - .61 - bob, 1.22);
          const counter = night ? nightStalls : japanese ? japaneseStalls : newShelves;
          if (!counter || !sprite(counter, 5, x, base, 1.07, w)) sprite(supermarket, 0, x, base, 1.07, w);
          sprite(decorations, 4, x - w * .43, base + .02, .50);
          sprite(decorations, 7, x + w * .38, base - .59, .22);
          label(String(i + 1), '#216d40', x + .02, base - .31, .34);
          if (cheering) label('✓', '#247f4c', x + .76, base - 1.96 - bob, .29);
          else if (busy) label('Scanning', '#236840', x + .50, base - 1.86, .22);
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
        shadow(x, z, size * .82, size * .59, .15);
        drawList.push({ depth: z, draw: () => goods(type, x, z * tilt - .10 - .075 * Math.sin(time * 4 + phase), size) });
      }
      arena.stock.forEach((item, i) => {
        if (stockMask & (1 << i)) looseGoods(item.x, item.z, item.type, i, .50);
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
        const pulse = Math.sin(time * 4 + id);
        const y = z * tilt;
        const seconds = detonateAt === undefined ? undefined : Math.max(0, (detonateAt - tick) / TICK_RATE);
        const warning = seconds !== undefined && seconds <= BOMB_WARNING_SECONDS;
        const pulseLight = warning && !reduceMotion.matches ? .5 + .5 * Math.cos(seconds * Math.PI * 4) : 0;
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
        ctx.strokeStyle = art.color;
        ctx.lineWidth = .054;
        ctx.beginPath();
        ctx.ellipse(x, y, .55 + pulse * .05, .29 + pulse * .024, 0, 0, Math.PI * 2);
        ctx.stroke();
        drawList.push({ depth: z, draw: () => {
          if (!sprite(extras, 3 + kind, x, y - .14 - pulse * .08, .86)) {
            ctx.font = '.68px system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(art.icon, x, y - .1);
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

      drivers.forEach((player, i) => {
        const state = states.get(i);
        if (!state || !playersVisible.has(i)) {
          player.visible = false;
          return;
        }
        const { x, z } = state;
        const distance = player.visible ? Math.hypot(x - player.x, z - player.z) : 0;
        if (!player.visible) {
          player.heading = state.heading;
          player.stride = 0;
          player.walkWeight = 0;
          player.flags = 0;
          player.dashAt = player.impactAt = player.landedAt = -Infinity;
        }
        player.x = x;
        player.z = z;
        player.visible = true;
        const turn = state.heading - player.heading;
        player.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-24 * frameSeconds));
        const { view, mirror } = spriteDirection(player.heading);
        const knockedBack = Boolean(state.flags & KNOCKBACK);
        const moving = !knockedBack && Math.hypot(state.vx, state.vz) > .12;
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
        player.flags = state.flags;

        const dashing = Boolean(state.flags & DASHING);
        const impact = Math.min(1, (time - player.impactAt) / .37);
        const contact = Math.min(1, (time - player.landedAt) / .26);
        const recoil = Math.sin(impact * Math.PI * 2.6) * (1 - impact);
        const recoilAngle = player.impulse * Math.PI / 4;
        // Reuse the planted pose between steps and blend into each contact pose.
        const wave = Math.sin(player.stride * Math.PI * 2);
        const stepWeight = Math.min(1, Math.abs(wave) * 1.65) * player.walkWeight;
        const actionRow = dashing ? 1 + Math.floor((time - player.dashAt) * 16) % 2 : wave >= 0 ? 1 : 2;
        const poseWeight = knockedBack || impact < .20 ? 0 : dashing ? 1 : stepWeight;
        const dx = Math.sin(player.heading), dz = Math.cos(player.heading);
        const turtleX = x - dx * .40, turtleZ = z - dz * .40;
        const { x: cartX, z: cartZ } = cartPosition({ x, z, heading: player.heading }, arena);
        const impactX = Math.sin(recoilAngle) * recoil;
        const impactZ = Math.cos(recoilAngle) * recoil;
        const lean = (dashing ? dx * .20 : 0) + recoil * Math.sin(recoilAngle) * .38;
        const compression = (dashing ? .04 : 0) + Math.max(0, recoil) * .12;
        const bodyHeight = 1.87 * (1 - compression);
        const bodyX = turtleX + impactX * .29;
        const hop = knockedBack && !reduceMotion.matches ? Math.sin(Math.PI * impact) * .24 : 0;
        const bob = dashing || reduceMotion.matches ? 0 : Math.abs(wave) * player.walkWeight * .03;
        const bodyY = turtleZ * tilt + impactZ * .12 - Math.max(0, recoil) * .12 - bob - hop;
        const basketX = cartX + impactX * .19;
        const basketY = cartZ * tilt + impactZ * .10 - hop * .55;
        const items = cart.get(i) ?? emptyCart;
        const count = items.length;
        if (count > player.cargo) player.pickupAt = time;
        player.cargo = count;
        const pickup = Math.max(0, 1 - (time - player.pickupAt) * 3);
        shadow(turtleX, turtleZ - .05, 1.04, .72, .25);
        shadow(cartX, cartZ, 1.22, 1.02);
        if (dashing) dashTrail(turtleX, turtleZ * tilt, dx, dz);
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
        const atlas = characterAtlas(matchCharacters?.get(i) ?? (i === seat ? practiceCharacter ?? i : i));
        drawList.push({ depth: turtleZ, draw: () => {
          const sheet = atlas.frames[view]?.h > 0 ? atlas : mochi;
          const planted = sheet.frames[view];
          if (!planted || planted.h <= 0) return;
          const bodyWidth = bodyHeight * planted.w / planted.h;
          if (poseWeight < .99) {
            sprite(sheet, view, bodyX, bodyY, bodyHeight, bodyWidth, mirror, lean);
          }
          if (poseWeight > .01) {
            ctx.save();
            ctx.globalAlpha = poseWeight;
            const stepFrame = view + actionRow * 5;
            if (!sprite(sheet, stepFrame, bodyX, bodyY, bodyHeight, bodyWidth, mirror, lean) && poseWeight >= .99) {
              sprite(sheet, view, bodyX, bodyY, bodyHeight, bodyWidth, mirror, lean);
            }
            ctx.restore();
          }
        } });
        drawList.push({ depth: cartZ, draw: () => {
          sprite(carts, view, basketX, basketY, .90, view === 2 ? 1.31 : 1.20, mirror, lean * .36);
          items.forEach((type, index) => {
            const offset = (index - (count - 1) / 2) * .18;
            const tier = count > 2 && index % 2 ? .09 : 0;
            goods(type, basketX + dx * .14 + offset, basketY - .45 - tier - pickup * .22 - Math.max(0, recoil) * .13, count === 1 ? .53 : .36);
          });
        } });
        if (impact < 1 || contact < 1) {
          drawList.push({ depth: Math.max(turtleZ, cartZ) + .01, draw: () => {
            impactBurst(bodyX, bodyY - 1.18, impact, '#ffd263');
            impactBurst(basketX + dx * .40, basketY + dz * .15 - .49, contact, '#fff0ae');
          } });
        }
        const name = playerNames?.get(i)?.trim() || 'P' + (i + 1);
        const letters = Array.from(name);
        const shortName = letters.length > 20 ? letters.slice(0, 19).join('') + '…' : name;
        tags.push({ seat: i, text: shortName, x: bodyX, y: bodyY - bodyHeight - .34 });
      });
      drawList.sort((a, b) => a.depth - b.depth);
      for (const entry of drawList) entry.draw();
      // Keep names legible in front of fixtures, and draw the local marker last.
      tags.sort((a, b) => Number(a.seat === seat) - Number(b.seat === seat));
      for (const tag of tags) {
        const start = scans.get(tag.seat);
        const local = tag.seat === seat;
        const colors = ['#24614f', '#75421e', '#563b77', '#264d71', '#624810', '#763453'];
        label(local ? 'YOU · ' + tag.text : tag.text, local ? '#123f30' : colors[tag.seat], tag.x, tag.y, local ? .31 : .29);
        if (local) {
          ctx.fillStyle = '#ffed9b';
          ctx.beginPath();
          ctx.moveTo(tag.x - .10, tag.y + .265);
          ctx.lineTo(tag.x + .10, tag.y + .265);
          ctx.lineTo(tag.x, tag.y + .40);
          ctx.fill();
        }
        if (start !== undefined) {
          const remaining = Math.min(CHECKOUT_TICKS, Math.max(0, start + CHECKOUT_TICKS - tick));
          scanTimer(tag.x, tag.y - .61, remaining);
        }
      }
    },
  };
}
