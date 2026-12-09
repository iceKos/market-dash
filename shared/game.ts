export const TICK_RATE = 30;
export const CHECKOUT_TICKS = TICK_RATE;
export const MATCH_TICKS = 240 * TICK_RATE;
export const FLASH_SALE_TICKS = 20 * TICK_RATE;
export const FLASH_SALE_MULTIPLIER = 2;
export type FlashSale = [shelf: number, endsAt: number];
export const WIDTH = 28;
export const DEPTH = 22;
export const GOODS = [
  ['Apple', '🍎', 0xe94f57], ['Carrot', '🥕', 0xf58143], ['Milk', '🥛', 0x86c9f1],
  ['Bread', '🍞', 0xe5a35d], ['Donut', '🍩', 0xfa90b9], ['Toilet paper', '🧻', 0xf7eee0],
] as const;
export const COLORS = [0x58c69c, 0xf6924b, 0xb897e8, 0x72b0ed, 0xf7cc55, 0xf69dbc];
export const SHELVES = [
  { x: 6.3, z: 3.35, w: 5.22, d: 1.62, types: [0, 1], label: 'Produce', stockOffset: 1.93 },
  { x: 21.5, z: 3.35, w: 5.22, d: 1.62, types: [2], label: 'Dairy', stockOffset: 1.93 },
  { x: 10.55, z: 10.15, w: 2.85, d: 1.55, types: [3, 4], label: 'Bakery', stockOffset: 1.7 },
  { x: 17.45, z: 10.15, w: 2.85, d: 1.55, types: [5], label: 'Household', stockOffset: 1.7 },
];
export const GONDOLAS = [5.2, 22.8].flatMap(x =>
  [8.05, 12.95].map(z => ({ x, z, w: 4.55, d: 1.30 })));
export const ENDCAPS = [1.08, 26.92].map(x => ({ x, z: 11, w: 1.48, d: 1.52 }));
export const PADS = [9.65, 14, 18.35].map(x => ({ x, z: 17.85 }));
export const CHECKOUTS = PADS.map(({x}) => ({ x, z: 21, w: 2.9, d: .96 }));
const obstacles = [...SHELVES, ...GONDOLAS, ...ENDCAPS, ...CHECKOUTS];
export const STOCK = SHELVES.flatMap(shelf => Array.from({ length: 6 }, (_, i) => ({
  x: shelf.x + (i % 3 - 1) * Math.min(1.55, shelf.w * .31),
  z: shelf.z + (i < 3 ? 1 : -1) * shelf.stockOffset,
  type: shelf.types[i % shelf.types.length],
})));
export type StageId = 'supermarket' | 'night-market' | 'japanese-market' | 'seoul-pop-market';
type Position = { x: number; z: number };
type Fixture = Position & { w: number; d: number };

const nightGoods = [
  ['Grilled skewers', '🍢', 0xf2ad5b], ['Mango sticky rice', '🥭', 0xffca57],
  ['Taro tea', '🧋', 0xcca3ef], ['Steamed bao', '🥟', 0xffeee0],
  ['Fresh coconut', '🥥', 0x8bd894], ['Dim sum', '🥟', 0xf9bb7f],
  ['Coconut pancakes', '🥞', 0xf7dc9f],
] as const;
export const COCONUT_PANCAKES = nightGoods.length - 1;
const nightStalls = [
  { x: 5.45, z: 4.45, w: 5.1, d: 1.75, types: [0], label: 'Skewer Grill', stockOffset: 1.94 },
  { x: 21.0, z: 6.0, w: 4.75, d: 1.65, types: [1], label: 'Mango Sweets', stockOffset: 1.85 },
  { x: 6.65, z: 12.55, w: 4.2, d: 1.7, types: [2, 4], label: 'Tea & Coconut', stockOffset: 1.85 },
  { x: 22.5, z: 13.6, w: 4.5, d: 1.65, types: [3, 5], label: 'Dim Sum', stockOffset: 1.9 },
  { x: 14, z: 4.4, w: 3.3, d: 1.65, types: [COCONUT_PANCAKES], label: 'Coconut Pancakes', stockOffset: 1.94 },
];
const nightPlanters = [
  { x: 14, z: 10.15, w: 3.0, d: 2.0 },
  { x: 2.05, z: 17.2, w: 1.45, d: 1.15 },
  { x: 26.30, z: 8.9, w: 1.45, d: 1.15 },
];
const nightPads = [8.5, 14, 19.5].map(x => ({ x, z: 18.05 }));
const nightCheckout = nightPads.map(({ x }) => ({ x, z: 21.1, w: 2.9, d: .96 }));
function stallStock(stalls: typeof SHELVES) {
  return stalls.flatMap(stall => Array.from({ length: 6 }, (_, i) => ({
    x: stall.x + (i % 3 - 1) * stall.w * .27,
    z: stall.z + (i < 3 ? 1 : -1) * stall.stockOffset,
    type: stall.types[i % stall.types.length],
  })));
}

export const INITIAL_ORDER = [1, 0, 1, 1, 0, 0];
export type Arena = {
  id: StageId;
  name: string;
  goods: readonly (readonly [string, string, number])[];
  shelves: typeof SHELVES;
  stock: typeof STOCK;
  obstacles: Fixture[];
  pads: Position[];
  checkouts: Fixture[];
  spawns: Position[];
  orders: number[][];
  powerLocations: Position[];
};

const supermarket: Arena = {
  id: 'supermarket', name: 'Supermarket',
  goods: GOODS, shelves: SHELVES, stock: STOCK, obstacles, pads: PADS, checkouts: CHECKOUTS,
  spawns: Array.from({ length: 6 }, (_, i) => ({ x: 9 + i * 2, z: 15.55 })),
  orders: [INITIAL_ORDER, [0,2,1,0,0,1], [1,0,2,0,1,0], [0,0,1,2,0,1], [2,0,0,0,1,1]],
  powerLocations: [
    { x: 7.15, z: 18.8 }, { x: 21.6, z: 18.8 }, { x: 14, z: 11 },
    { x: 10.6, z: 6.9 }, { x: 17.9, z: 7.4 }, { x: 14, z: 3.2 },
    { x: 4.5, z: 8 }, { x: 23, z: 8 }, { x: 6, z: 17 },
    { x: 22, z: 17 }, { x: 10, z: 13.9 }, { x: 18, z: 13.9 },
  ],
};
const nightMarket: Arena = {
  id: 'night-market', name: 'Night Market', goods: nightGoods, shelves: nightStalls, stock: stallStock(nightStalls),
  obstacles: [...nightStalls, ...nightPlanters, ...nightCheckout],
  pads: nightPads, checkouts: nightCheckout,
  spawns: supermarket.spawns,
  orders: [[1,1,0,0,0,0,1], [0,0,1,0,1,1,0], [1,0,0,1,0,0,1], [0,1,0,0,1,2,0], [1,0,0,0,1,1,1]],
  powerLocations: [
    { x: 5.4, z: 18.7 }, { x: 24.3, z: 18.7 }, { x: 10.1, z: 3.45 },
    { x: 10.5, z: 9.1 }, { x: 17.7, z: 10.7 }, { x: 14, z: 14.15 },
    { x: 4, z: 8.35 }, { x: 25.5, z: 10.75 }, { x: 9.5, z: 15.5 },
    { x: 18.55, z: 7.55 }
  ],
};
const japaneseGoods = [
  ['Onigiri', '🍙', 0xf1efcf], ['Takoyaki', '🐙', 0xd98d50], ['Hanami dango', '🍡', 0xe89eb5],
  ['Sakura mochi', '🌸', 0xe4a9c7], ['Matcha', '🍵', 0x8fb86b], ['Udon', '🍜', 0xf3ce95],
  ['Taiyaki', '🐟', 0xe4a257],
] as const;
export const TAIYAKI = japaneseGoods.length - 1;
const japaneseStalls = [
  { x: 6.4, z: 4.65, w: 4.7, d: 1.6, types: [0], label: 'Onigiri', stockOffset: 1.91 },
  { x: 21.6, z: 4.65, w: 4.7, d: 1.6, types: [1], label: 'Takoyaki', stockOffset: 1.91 },
  { x: 5.4, z: 13.0, w: 4.45, d: 1.65, types: [2, 3], label: 'Dango & Mochi', stockOffset: 1.94 },
  { x: 22.6, z: 13.0, w: 4.45, d: 1.65, types: [4, 5], label: 'Matcha & Udon', stockOffset: 1.94 },
  { x: 14, z: 4.4, w: 3.65, d: 1.65, types: [TAIYAKI], label: 'Taiyaki', stockOffset: 1.94 },
];
export const SAKURA_PLANTERS = [
  { x: 10.65, z: 9.15, w: 2.25, d: 1.55 },
  { x: 17.35, z: 9.15, w: 2.25, d: 1.55 },
];
const japaneseMarket: Arena = {
  id: 'japanese-market',
  name: 'Japanese Market',
  goods: japaneseGoods,
  shelves: japaneseStalls,
  stock: stallStock(japaneseStalls),
  obstacles: [...japaneseStalls, ...SAKURA_PLANTERS, ...CHECKOUTS],
  pads: PADS, checkouts: CHECKOUTS, spawns: supermarket.spawns,
  orders: [[1,1,0,0,0,0,1], [0,0,0,1,1,1,0], [1,0,1,1,0,0,0], [0,2,0,0,1,1,0], [1,0,0,1,0,1,1]],
  powerLocations: [
    { x: 6.7, z: 18.6 }, { x: 22.7, z: 18.6 }, { x: 10.1, z: 3.4 },
    { x: 5.2, z: 8.6 }, { x: 23, z: 8.6 }, { x: 14, z: 11.5 },
    { x: 10.3, z: 14.1 }, { x: 17.7, z: 14.1 },
  ],
};
const seoulGoods = [
  ['Tteokbokki', '🍲', 0xf4785f], ['Gimbap', '🍙', 0x4b9873],
  ['Hotteok', '🥞', 0xeeae53], ['Light stick', '🌟', 0xf17ab7],
  ['Pop album', '💿', 0x8edcbd], ['Fish cake skewer', '🍢', 0xe8a173],
] as const;
const seoulStalls = [
  { x: 5.7, z: 4.7, w: 5.15, d: 1.65, types: [0, 5], label: 'Tteokbokki', stockOffset: 1.92 },
  { x: 22.3, z: 4.7, w: 5.15, d: 1.65, types: [1], label: 'Gimbap', stockOffset: 1.92 },
  { x: 5.05, z: 12.4, w: 4.85, d: 1.65, types: [2], label: 'Hotteok', stockOffset: 1.88 },
  { x: 22.95, z: 12.4, w: 4.85, d: 1.65, types: [3, 4], label: 'Idol Shop', stockOffset: 1.88 },
];
export const SEOUL_PHOTO_BOOTH = { x: 14, z: 9.4, w: 3.65, d: 2.15 };
const seoulPopMarket: Arena = {
  id: 'seoul-pop-market', name: 'Seoul Pop Market',
  goods: seoulGoods, shelves: seoulStalls, stock: stallStock(seoulStalls),
  obstacles: [...seoulStalls, SEOUL_PHOTO_BOOTH, ...CHECKOUTS],
  pads: PADS, checkouts: CHECKOUTS, spawns: supermarket.spawns,
  orders: [[1,1,0,1,0,0], [0,1,1,0,1,0], [0,0,1,1,0,1], [2,0,0,0,1,1], [0,1,1,1,1,0]],
  powerLocations: [
    { x: 10.2, z: 4.9 }, { x: 17.8, z: 4.9 }, { x: 14, z: 3.5 },
    { x: 10.6, z: 9 }, { x: 17.4, z: 9 }, { x: 14, z: 12.25 },
    { x: 9.8, z: 13.2 }, { x: 18.2, z: 13.2 }, { x: 5.5, z: 17.9 }, { x: 22.5, z: 17.9 },
  ],
};
export const ARENAS: Record<StageId, Arena> = {
  supermarket, 'night-market': nightMarket, 'japanese-market': japaneseMarket, 'seoul-pop-market': seoulPopMarket,
};
export function stageId(value: unknown): StageId {
  if (value === 'night-market' || value === 'japanese-market' || value === 'seoul-pop-market') return value;
  return 'supermarket';
}
export const NIGHT_PLANTERS = nightPlanters;

const RADIUS = 0.48;
export const CART_OFFSET = .59;
const CART_RADIUS = .36;
export const PAD_W = 3.18;
export const PAD_D = 2.18;
export const near = (x: number, z: number, a: {x:number;z:number}, radius: number) =>
  (x - a.x) ** 2 + (z - a.z) ** 2 <= radius ** 2;
export const checkoutLane = (x: number, z: number, arena = supermarket) => arena.pads.findIndex(pad =>
  Math.abs(x - pad.x) <= PAD_W / 2 && Math.abs(z - pad.z) <= PAD_D / 2);
export const onPad = (x: number, z: number, arena = supermarket) => checkoutLane(x, z, arena) >= 0;
type Contact = { x: number; z: number };

function obstacleContact(x: number, z: number, radius: number, arena: Arena): Contact | undefined {
  if (x < radius) return { x: 1, z: 0 };
  if (x > WIDTH - radius) return { x: -1, z: 0 };
  if (z < radius) return { x: 0, z: 1 };
  if (z > DEPTH - radius) return { x: 0, z: -1 };

  for (const fixture of arena.obstacles) {
    const dx = x - fixture.x;
    const dz = z - fixture.z;
    const halfW = fixture.w / 2;
    const halfD = fixture.d / 2;
    // The circle touches a rounded corner instead of the corner of an expanded box.
    const sideX = Math.max(0, Math.abs(dx) - halfW);
    const sideZ = Math.max(0, Math.abs(dz) - halfD);
    const distanceSquared = sideX * sideX + sideZ * sideZ;
    if (distanceSquared >= radius * radius) continue;
    if (distanceSquared > 0) {
      const distance = Math.sqrt(distanceSquared);
      return { x: Math.sign(dx) * sideX / distance, z: Math.sign(dz) * sideZ / distance };
    }
    return halfW - Math.abs(dx) < halfD - Math.abs(dz)
      ? { x: dx >= 0 ? 1 : -1, z: 0 }
      : { x: 0, z: dz >= 0 ? 1 : -1 };
  }
}

function fits(x: number, z: number, radius: number, arena: Arena) {
  return !obstacleContact(x, z, radius, arena);
}
export function legal(x: number, z: number, arena = supermarket) {
  return fits(x, z, RADIUS, arena);
}

type DirectionalPosition = { x: number; z: number; heading: number };

export function cartPosition({x,z,heading}: DirectionalPosition, arena = supermarket) {
  const dx = Math.sin(heading), dz = Math.cos(heading);
  // Shorten the draw point when turning in place next to a fixture.
  let distance = CART_OFFSET;
  if (!fits(x + dx * distance, z + dz * distance, CART_RADIUS, arena)) {
    let low = 0, high = distance;
    for (let i = 0; i < 7; i++) {
      const mid = (low + high) / 2;
      if (fits(x + dx * mid, z + dz * mid, CART_RADIUS, arena)) low = mid;
      else high = mid;
    }
    distance = low;
  }
  return { x: x + dx * distance, z: z + dz * distance };
}

export function driverCheckoutLane(driver: DirectionalPosition, arena = supermarket) {
  const cart = cartPosition(driver, arena);
  const lane = checkoutLane(cart.x, cart.z, arena);
  return lane >= 0 ? lane : checkoutLane(driver.x, driver.z, arena);
}
export function move(p: {x:number;z:number}, dx:number, dz:number, arena = supermarket) {
  if (legal(p.x+dx,p.z,arena)) p.x += dx;
  if (legal(p.x,p.z+dz,arena)) p.z += dz;
}

// Shared by the server and local prediction so they agree at shelves and corners.
export function moveDriver(p: DirectionalPosition, dx: number, dz: number, arena = supermarket) {
  const startX = p.x, startZ = p.z;
  if (!dx && !dz) return { dx: 0, dz: 0, blocked: false };
  const cart = cartPosition(p, arena);
  const offsetX = cart.x - p.x, offsetZ = cart.z - p.z;
  const contact = (x: number, z: number) =>
    obstacleContact(x, z, RADIUS, arena) ?? obstacleContact(x + offsetX, z + offsetZ, CART_RADIUS, arena);

  let blocked = false;
  // Two contacts can occur in a single step, for example between a shelf and a wall.
  for (let i = 0; i < 3 && dx * dx + dz * dz > .00000001; i++) {
    let normal = contact(p.x + dx, p.z + dz);
    if (!normal) {
      p.x += dx;
      p.z += dz;
      break;
    }
    blocked = true;

    let low = 0, high = 1;
    for (let refinement = 0; refinement < 8; refinement++) {
      const mid = (low + high) / 2;
      const hit = contact(p.x + dx * mid, p.z + dz * mid);
      if (hit) {
        high = mid;
        normal = hit;
      } else low = mid;
    }

    // Preserve a small gap to keep rounded network coordinates out of the fixture.
    const step = Math.max(0, low - .004 / Math.hypot(dx, dz));
    p.x += dx * step;
    p.z += dz * step;
    dx *= 1 - low;
    dz *= 1 - low;
    const inward = dx * normal.x + dz * normal.z;
    if (inward >= 0) break;
    dx -= inward * normal.x;
    dz -= inward * normal.z;
  }
  return { dx: p.x - startX, dz: p.z - startZ, blocked };
}
