import { CHARACTERS } from '../shared/characters.ts';
import type { StageId } from '../shared/game.ts';

export type AtlasSpec = {
  path: string;
  columns: number;
  rows: number;
  rowEdges?: readonly number[];
  trimAlpha?: number;
  matte?: { start: number; end: number };
  // A point in the trimmed frame, measured from its top-left. Default: feet/base.
  pivot?: readonly [number, number];
  frames?: Record<number, {
    crop?: readonly [number, number, number, number];
    pivot?: readonly [number, number];
    offset?: readonly [number, number];
  }>;
};

export type CharacterArt = {
  atlas: AtlasSpec;
  height: number;
  driverOffset: number;
  viewOffsets: readonly (readonly [number, number])[];
};
export const SCENE_TILT = .54;
const viewOffsets = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]] as const;
export const CHARACTER_ART: readonly CharacterArt[] = CHARACTERS.map((character, index) => ({
  atlas: {
    path: character.sprite, columns: 5, rows: 3,
    ...(index === 0 ? { rowEdges: [0, .342, .665, 1], matte: { start: 218, end: 245 } } : {}),
  },
  height: 1.87, driverOffset: .40, viewOffsets,
}));

export const COMMON_ART = {
  chicken: { path: 'art/chicken-run.png', columns: 3, rows: 2 },
  thunderPickup: { path: 'art/thunder-pickup.png', columns: 1, rows: 1 },
  speedPickup: { path: 'art/speed-pickup.png', columns: 1, rows: 1, trimAlpha: 32 },
  icePickup: { path: 'art/ice-pickup.png', columns: 1, rows: 1, trimAlpha: 32 },
  props: { path: 'art/market-sprites.png', columns: 4, rows: 3, rowEdges: [0, .37, .70, 1] },
  shelves: { path: 'art/reference-store.png', columns: 3, rows: 2 },
  cashier: { path: 'art/cashier-cat.png', columns: 6, rows: 1 },
  windows: { path: 'art/reference-windows.png', columns: 1, rows: 1 },
  fixtures: { path: 'art/supermarket-fixtures.png', columns: 2, rows: 2 },
  extras: { path: 'art/market-extras.png', columns: 3, rows: 2 },
  decorations: { path: 'art/market-decor.png', columns: 4, rows: 2 },
  carts: { path: 'art/cart-sprites.png', columns: 5, rows: 1 },
} satisfies Record<string, AtlasSpec>;

export const CART_ART = { height: .90, widths: [1.20, 1.20, 1.31, 1.20, 1.20] };
type SpriteRef = { atlas: string; frame: number };
type StallArt = SpriteRef & { height: number; signInset: number; signColor: string };
export type StageArt = {
  preview: string;
  receipts: readonly string[];
  atlases: Record<string, AtlasSpec>;
  goods: readonly SpriteRef[];
  stalls: readonly StallArt[];
  counter: SpriteRef;
  backdrop?: { path: string; split: number; underlay: string };
  pickup: { size: number; fill: string; stroke: string };
  floorVeil: string;
  stallGlow: number;
  pad: string;
};
const receipts = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `art/${prefix}${i}.png`);
const stall = (atlas: string, frame: number, height: number, signInset: number, signColor: string): StallArt =>
  ({ atlas, frame, height, signInset, signColor });
const anchoredPoses = (path: string, width: number, height: number, anchor: number): AtlasSpec => {
  return {
    path, columns: 3, rows: 2, pivot: [.5, anchor / height],
    frames: Object.fromEntries(Array.from({ length: 6 }, (_, frame) => [
      frame, { crop: [frame % 3 * width, Math.floor(frame / 3) * height, width, height] as const },
    ])),
  };
};
const cashierCostume = (path: string) => anchoredPoses(path, 208, 240, 230);

export const STAGE_ART: Record<StageId, StageArt> = {
  supermarket: {
    preview: 'art/stage-previews/supermarket.webp', receipts: receipts('receipt-', 6), atlases: {},
    goods: [6, 7, 8, 9, 10, 11].map(frame => ({ atlas: 'props', frame })),
    stalls: [stall('shelves', 0, 1.97, .24, '#245d38'), stall('shelves', 1, 2.04, .27, '#285b93'),
      stall('shelves', 2, 2.28, .16, '#a65731'), stall('shelves', 3, 2.21, .17, '#247061')],
    counter: { atlas: 'shelves', frame: 5 },
    pickup: { size: .58, fill: '#fff8e8d9', stroke: '#396b51' },
    floorVeil: '#00000000', stallGlow: 0, pad: '#8cdea9',
  },
  'night-market': {
    preview: 'art/stage-previews/night-market.webp', receipts: receipts('night-receipt-', 7),
    atlases: {
      cashier: cashierCostume('art/cashier-night.png'),
      stalls: { path: 'art/night-stalls.png', columns: 3, rows: 2 },
      items: { path: 'art/night-items.png', columns: 3, rows: 2 },
      special: { path: 'art/night-pancakes.png', columns: 2, rows: 1 },
      decor: { path: 'art/night-decor.png', columns: 3, rows: 2 },
    },
    goods: [...Array.from({ length: 6 }, (_, frame) => ({ atlas: 'items', frame })), { atlas: 'special', frame: 1 }],
    stalls: [stall('stalls', 0, 2.45, .24, '#804537'), stall('stalls', 1, 2.45, .27, '#874063'),
      stall('stalls', 2, 2.72, .16, '#374c7f'), stall('stalls', 3, 2.72, .17, '#81552b'),
      stall('special', 0, 2.63, .22, '#176458')],
    counter: { atlas: 'stalls', frame: 5 },
    backdrop: { path: 'art/night-waterfront.jpg', split: .292, underlay: '#242048' },
    pickup: { size: .70, fill: '#fff4dfee', stroke: '#80582b' },
    floorVeil: '#1d25452b', stallGlow: .65, pad: '#77d7b8',
  },
  'japanese-market': {
    preview: 'art/stage-previews/japanese-market.webp', receipts: receipts('japanese-receipt-', 7),
    atlases: {
      cashier: cashierCostume('art/cashier-japanese.png'),
      stalls: { path: 'art/japanese-stalls.png', columns: 3, rows: 2 },
      items: { path: 'art/japanese-items.png', columns: 3, rows: 2 },
      special: { path: 'art/japanese-taiyaki.png', columns: 2, rows: 1 },
    },
    goods: [...Array.from({ length: 6 }, (_, frame) => ({ atlas: 'items', frame })), { atlas: 'special', frame: 1 }],
    stalls: [stall('stalls', 0, 2.42, .24, '#30485d'), stall('stalls', 1, 2.42, .27, '#9b3c3d'),
      stall('stalls', 2, 2.42, .16, '#7e4669'), stall('stalls', 3, 2.42, .17, '#246858'),
      stall('special', 0, 2.63, .22, '#724b67')],
    counter: { atlas: 'stalls', frame: 5 },
    backdrop: { path: 'art/japanese-street.jpg', split: .392, underlay: '#ddbea6' },
    pickup: { size: .64, fill: '#fff8efeb', stroke: '#92566b' },
    floorVeil: '#00000000', stallGlow: 0, pad: '#ffd4da',
  },
  'seoul-pop-market': {
    preview: 'art/stage-previews/seoul-pop-market.webp', receipts: receipts('seoul-receipt-', 6),
    atlases: {
      cashier: cashierCostume('art/cashier-seoul.png'),
      stalls: { path: 'art/seoul-stalls.png', columns: 2, rows: 2 },
      items: { path: 'art/seoul-items.png', columns: 3, rows: 2 },
      photoBooth: { path: 'art/seoul-hanok-photo-booth.png', columns: 1, rows: 1 },
      decor: { path: 'art/seoul-perimeter.png', columns: 3, rows: 2 },
      dancers: { path: 'art/seoul-stage-dance.png', columns: 4, rows: 2 },
      dancerStep: { path: 'art/seoul-stage-dance-step.png', columns: 4, rows: 2 },
      audience: { path: 'art/seoul-stage-audience.png', columns: 3, rows: 2 },
    },
    goods: Array.from({ length: 6 }, (_, frame) => ({ atlas: 'items', frame })),
    stalls: [stall('stalls', 0, 2.78, .49, '#8f3749'), stall('stalls', 1, 2.78, .49, '#215f60'),
      stall('stalls', 2, 2.68, .50, '#7f4d20'), stall('stalls', 3, 2.74, .55, '#673986')],
    counter: { atlas: 'shelves', frame: 5 },
    backdrop: { path: 'art/seoul-concert.jpg', split: .63, underlay: '#a492c1' },
    pickup: { size: .73, fill: '#fff3dcee', stroke: '#876a9c' },
    floorVeil: '#00000000', stallGlow: 0, pad: '#86dfb4',
  },
};

export const artUrl = (path: string) => import.meta.env.BASE_URL + path;
