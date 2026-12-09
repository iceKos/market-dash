import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, legal } from '../shared/game.ts';
import type { Arena } from '../shared/game.ts';
import { CHICKEN_PHASE, PowerKind } from '../shared/powerups.ts';
import { chickenRoute, launchChicken, stepChickens, chickenSnapshot } from '../server/chickens.ts';
import { choosePowerKind, collectPower } from '../server/powerups.ts';
import { newPlayer, step } from '../server/simulation.ts';
import type { Room } from '../server/simulation.ts';

function fixture(arena = ARENAS.supermarket) {
  const players = [newPlayer(0, 'Owner', arena), newPlayer(1, 'Nearest', arena), newPlayer(2, 'Other', arena)];
  players.forEach((p, i) => Object.assign(p, { x: 12 + i * 3, z: 14, socket: {} }));
  const room: Room = { id: 'CHICKEN', capacity: 6, arena, players, supplies: arena.stock.map(() => 0),
    drops: [], nextDrop: 0, sales: [0, 0, 0], blasts: [], thunder: [], chickens: [], powerups: [], nextPowerAt: 10000,
    nextPowerId: 1, tick: 100, phase: 'playing', startedAt: 0, activity: 0, practice: false };
  return { room, owner: players[0], target: players[1], other: players[2] };
}

test('chicken pickup is consumed and locks onto nearest connected rival, excluding its owner', () => {
  const { room, owner, target, other } = fixture();
  room.powerups.push({ id: 12, x: owner.x, z: owner.z, kind: PowerKind.Chicken, expires: 400 });
  collectPower(room, owner);
  assert.equal(room.powerups.length, 0); assert.equal(room.chickens[0].target, target.seat);
  assert.equal(owner.powerShieldUntil, 0); assert.equal(owner.lastPowerKind, PowerKind.Chicken);
  other.x = owner.x + .2;
  room.tick++; stepChickens(room);
  assert.equal(room.chickens[0].target, target.seat, 'locked target should not change just because someone passes closer');
});

for (const arena of Object.values(ARENAS)) test(`chicken navigates shelves and reaches a rival in ${arena.id}`, () => {
  const { room, owner, target, other } = fixture(arena);
  other.socket = undefined;
  Object.assign(owner, arena.spawns[0]); Object.assign(target, arena.stock[0]);
  const route = chickenRoute(owner, target, arena);
  assert(route.length > 0);
  let from = owner;
  for (const to of route) {
    assert(legal(to.x, to.z, arena));
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / .1);
    for (let i = 1; i <= steps; i++) assert(legal(from.x + (to.x - from.x) * i / steps, from.z + (to.z - from.z) * i / steps, arena));
    from = { ...owner, ...to };
  }
  launchChicken(room, owner, 1);
  for (let i = 0; i < 210 && room.chickens[0]?.phase === CHICKEN_PHASE.Chase; i++) {
    room.tick++; stepChickens(room);
    if (room.chickens[0]) assert(legal(room.chickens[0].x, room.chickens[0].z, arena));
  }
  assert.equal(room.chickens[0]?.phase, CHICKEN_PHASE.Hit);
});

test('chicken hits once, interrupts Checkout and knocks back without dropping or changing groceries/score', () => {
  const { room, owner, target } = fixture();
  target.x = owner.x + 1; target.cart[0] = 2; target.score = 45; target.delivered[0] = 1; target.delivery = 80;
  launchChicken(room, owner, 8); room.tick++; stepChickens(room);
  assert.equal(room.chickens[0].phase, CHICKEN_PHASE.Hit);
  assert.equal(target.delivery, 0); assert(target.knockbackEnd > room.tick);
  assert.equal(target.cart[0], 2); assert.equal(target.delivered[0], 1); assert.equal(target.score, 45);
  assert.equal(room.drops.length, 0);
  const hitEnd = target.knockbackEnd, start = target.x;
  for (let i = 0; i < 5; i++) step(room);
  assert(target.x > start); assert.equal(target.knockbackEnd, hitEnd, 'one chicken must not peck repeatedly');
  assert.equal(target.cart[0], 2); assert.equal(room.drops.length, 0);
  assert.equal(chickenSnapshot(room.chickens[0])[6], CHICKEN_PHASE.Hit);
});

test('a shield absorbs chicken impact and preserves Checkout; disconnected targets are replaced', () => {
  const { room, owner, target, other } = fixture();
  target.x = owner.x + 1; target.powerShieldUntil = room.tick + 270; target.delivery = 80;
  launchChicken(room, owner, 1); room.tick++; stepChickens(room);
  assert.equal(room.chickens[0].phase, CHICKEN_PHASE.Blocked); assert.equal(target.powerShieldUntil, 0);
  assert.equal(target.knockbackEnd, 0); assert.equal(target.delivery, 80);
  launchChicken(room, owner, 2); target.socket = undefined;
  room.tick++; stepChickens(room);
  assert.equal(room.chickens.find(c => c.id === 2)?.target, other.seat);
});

test('solo chickens fly away harmlessly, chasing is bounded and expired chickens are removed', () => {
  const { room, owner, target, other } = fixture();
  for (let id = 1; id <= 4; id++) launchChicken(room, owner, id);
  assert(room.chickens.length <= 3); assert(room.chickens.filter(c => c.phase === CHICKEN_PHASE.Chase).length <= 2);
  target.socket = other.socket = undefined;
  launchChicken(room, owner, 5);
  assert.equal(room.chickens.at(-1)?.phase, CHICKEN_PHASE.Escaped);
  room.tick += 300; stepChickens(room);
  room.tick += 40; stepChickens(room);
  assert.equal(room.chickens.length, 0); assert.equal(owner.knockbackEnd, 0);
  assert.equal(choosePowerKind(.85), PowerKind.Chicken);
});
