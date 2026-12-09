import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, CHECKOUT_TICKS, SEOUL_PHOTO_BOOTH, driverCheckoutLane, legal, moveDriver, near, onPad } from '../shared/game.ts';
import type { Arena } from '../shared/game.ts';
import { newPlayer, step } from '../server/simulation.ts';
import type { Room } from '../server/simulation.ts';
import { updatePowerSpawns } from '../server/powerups.ts';

function roomFor(arena: Arena, players: Room['players']): Room {
  return { id: 'LAYOUT', capacity: 6, arena, players, supplies: arena.stock.map(() => 0),
    drops: [], nextDrop: 0, sales: [0, 0, 0], blasts: [], thunder: [], chickens: [], powerups: [],
    nextPowerAt: Infinity, nextPowerId: 0, tick: 100, phase: 'playing', startedAt: 0, activity: 0, practice: false };
}

test('Seoul Pop Market: carts can reach checkout on both sides of the photo booth', () => {
  const arena = ARENAS['seoul-pop-market'];
  const booth = SEOUL_PHOTO_BOOTH;
  const approach = booth.z - booth.d / 2 - 1.8;
  const center = { x: booth.x, z: approach, heading: 0 };
  for (let i = 0; i < 16; i++) moveDriver(center, 0, .2, arena);
  assert(center.z < booth.z - booth.d / 2);

  for (const lane of [0, 2]) {
    const pad = arena.pads[lane];
    const driver = { x: pad.x, z: approach, heading: 0 };
    const distance = pad.z - approach;
    const steps = Math.ceil(distance / .2);
    for (let i = 0; i < steps; i++) assert.equal(moveDriver(driver, 0, distance / steps, arena).blocked, false);
    assert.equal(driverCheckoutLane(driver, arena), lane);
  }
});

for (const arena of Object.values(ARENAS)) {
  test(`${arena.name}: all six players can dash forward from spawn`, () => {
    const players = arena.spawns.map((_, seat) => newPlayer(seat, 'P' + seat, arena));
    for (const player of players) {
      assert.equal(driverCheckoutLane(player, arena), -1);
      player.wantDash = true;
    }
    const room = roomFor(arena, players);
    step(room);
    for (const player of players) {
      assert(player.dashEnd > room.tick);
      assert(player.z < arena.spawns[player.seat].z);
    }
  });

  test(`${arena.name}: drive straight into every checkout and scan`, () => {
    for (const [lane, pad] of arena.pads.entries()) {
      const player = newPlayer(0, 'Shopper', arena);
      Object.assign(player, { x: pad.x, z: pad.z - 2.25, heading: 0, socket: {} });
      assert.equal(driverCheckoutLane(player, arena), -1);
      for (let i = 0; i < 11; i++) assert(moveDriver(player, 0, .20, arena).dz > .19);
      assert.equal(driverCheckoutLane(player, arena), lane);
      player.cart[0] = 1;
      const room = roomFor(arena, [player]);
      for (let i = 0; i <= CHECKOUT_TICKS; i++) step(room);
      assert.equal(room.sales[lane], 1);
      assert.equal(player.score, 10);
    }
  });

  test(`${arena.name}: power-ups spawn at least 1.5 units from groceries`, () => {
    const stock = arena.stock.find(point => legal(point.x, point.z, arena) && !onPad(point.x, point.z, arena))!;
    const [drop, open] = arena.powerLocations.filter(point =>
      legal(point.x, point.z, arena) && !onPad(point.x, point.z, arena) &&
      !arena.stock.some(grocery => near(point.x, point.z, grocery, 1.5)));
    const room = roomFor({ ...arena, powerLocations: [stock, drop] }, []);
    room.nextPowerAt = 0;
    room.drops.push({ ...drop, id: 1, type: 0, owner: 0, land: 0, lock: 0, end: 1000 });
    updatePowerSpawns(room);
    assert.equal(room.powerups.length, 0);
    assert(!near(open.x, open.z, drop, 1.5));
    room.arena.powerLocations.push(open);
    room.tick = room.nextPowerAt;
    updatePowerSpawns(room);
    assert.equal(room.powerups.length, 1);
    assert.equal(room.powerups[0].x, open.x);
    assert.equal(room.powerups[0].z, open.z);
  });
}
