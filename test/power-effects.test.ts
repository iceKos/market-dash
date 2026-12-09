import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, TICK_RATE } from '../shared/game.ts';
import { PowerKind, SPEED_MULTIPLIER, WALK_SPEED } from '../shared/powerups.ts';
import { newPlayer, step } from '../server/simulation.ts';
import type { Room } from '../server/simulation.ts';
import { collectPower, expirePowerups } from '../server/powerups.ts';

function fixture() {
  const player = newPlayer(0, 'Test');
  Object.assign(player, { x: 14, z: 14, inputX: 1, socket: {}, lastInput: 100 });
  const room: Room = { id: 'TEST', capacity: 2, arena: ARENAS.supermarket, players: [player],
    supplies: ARENAS.supermarket.stock.map(() => 0), drops: [], nextDrop: 0, sales: [0, 0, 0], blasts: [], thunder: [], chickens: [],
    powerups: [], nextPowerAt: 10000, nextPowerId: 0, tick: 100, phase: 'playing', startedAt: 0, activity: 0, practice: false };
  return { player, room };
}

test('speed pickup moves at 1.5× for four seconds and returns to normal at expiry', () => {
  const { player, room } = fixture();
  room.powerups.push({ id: 1, x: player.x, z: player.z, kind: PowerKind.Speed, expires: 200 });
  collectPower(room, player);
  assert.equal(player.speedUntil, 100 + 4 * TICK_RATE);
  assert.equal(room.powerups.length, 0);
  const start = player.x;
  step(room);
  assert(Math.abs(player.x - start - WALK_SPEED * SPEED_MULTIPLIER / TICK_RATE) < 1e-8);
  assert.equal(SPEED_MULTIPLIER, 1.5);
  room.tick = player.speedUntil - 1; player.lastInput = room.tick;
  const end = player.x;
  step(room);
  assert(Math.abs(player.x - end - WALK_SPEED / TICK_RATE) < 1e-8);
});

test('shield lasts nine seconds and is consumed on a blast while preserving cargo', () => {
  const { player, room } = fixture();
  room.powerups.push({ id: 1, x: player.x, z: player.z, kind: PowerKind.Shield, expires: 200 });
  collectPower(room, player);
  assert.equal(player.powerShieldUntil, 100 + 9 * TICK_RATE);
  player.cart[0] = 1;
  room.powerups.push({ id: 2, x: player.x, z: player.z, kind: PowerKind.Spill, expires: room.tick });
  expirePowerups(room, [player]);
  assert.equal(player.powerShieldUntil, 0);
  assert.equal(player.cart[0], 1);
  assert.equal(player.powerBlocked, true);
  assert.equal(room.drops.length, 0);
});
