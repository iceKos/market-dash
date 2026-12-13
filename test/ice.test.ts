import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, TICK_RATE } from '../shared/game.ts';
import { ICE_SLOW_MULTIPLIER, ICE_TICKS, IceMode, PowerKind, WALK_SPEED } from '../shared/powerups.ts';
import { DASHING } from '../shared/protocol.ts';
import { choosePowerKind, collectPower } from '../server/powerups.ts';
import { newPlayer, step } from '../server/simulation.ts';
import type { Room } from '../server/simulation.ts';

function fixture() {
  const arena = ARENAS.supermarket;
  const [caster, frozen, slowed, checkout, leaving] = Array.from({ length: 5 }, (_, seat) => newPlayer(seat, 'P' + seat, arena));
  Object.assign(caster, { x: 2, z: 3, socket: {} });
  Object.assign(frozen, { x: 14, z: 8, socket: {}, inputZ: 1, lastInput: 100, dashEnd: 108, vx: 4 });
  Object.assign(slowed, { x: 14, z: 13, socket: {}, inputZ: 1, lastInput: 100, powerShieldUntil: 200, speedUntil: 200 });
  Object.assign(checkout, arena.pads[0], { socket: {}, delivery: 93 });
  leaving.forfeited = true;
  const room: Room = {
    id: 'ICE', capacity: 5, arena, players: [caster, frozen, slowed, checkout, leaving],
    supplies: arena.stock.map(() => Infinity), drops: [], nextDrop: 0, sales: [0, 0, 0],
    blasts: [], thunder: [], chickens: [], tick: 100, phase: 'playing', startedAt: 0, activity: 0, practice: false,
    powerups: [{ id: 1, x: caster.x, z: caster.z, kind: PowerKind.Ice, expires: 200 }],
    nextPowerAt: Infinity, nextPowerId: 1,
  };
  return { room, caster, frozen, slowed, checkout, leaving };
}

test('ice spawns randomly, hits all rivals across the arena and consumes a shield to slow its holder', () => {
  assert.equal(choosePowerKind(.75), PowerKind.Ice);
  assert.equal(choosePowerKind(.75, true), PowerKind.Shield);
  const { room, caster, frozen, slowed, checkout, leaving } = fixture();
  frozen.cart[0] = 1;
  frozen.score = 20;
  collectPower(room, caster);
  assert.equal(room.powerups.length, 0);
  assert.equal(caster.ice, undefined);
  assert.equal(leaving.ice, undefined);
  assert.deepEqual(room.iceWave, { id: 1, caster: caster.seat, tick: room.tick, x: caster.x, z: caster.z });
  assert.deepEqual(frozen.ice, { until: 100 + ICE_TICKS, mode: IceMode.Frozen });
  assert.deepEqual(slowed.ice, { until: 100 + ICE_TICKS, mode: IceMode.Slow });
  assert.deepEqual(checkout.ice, frozen.ice);
  assert.equal(slowed.powerShieldUntil, 0);
  assert.equal(frozen.cart[0], 1);
  assert.equal(frozen.score, 20);
});

test('frozen rivals cannot turn, move or dash, slowed rivals move at half speed, and both recover', () => {
  const { room, caster, frozen, slowed, checkout } = fixture();
  collectPower(room, caster);
  frozen.wantDash = slowed.wantDash = true;
  const frozenZ = frozen.z, slowedZ = slowed.z, frozenHeading = frozen.heading;
  checkout.cart[0] = 1;
  step(room);
  assert.equal(frozen.z, frozenZ);
  assert.equal(frozen.heading, frozenHeading);
  assert.equal(frozen.vx, 0);
  assert.equal(frozen.flags & DASHING, 0);
  assert.equal(slowed.flags & DASHING, 0);
  assert(Math.abs(slowed.z - slowedZ - WALK_SPEED * ICE_SLOW_MULTIPLIER / TICK_RATE) < 1e-8);
  assert.equal(checkout.delivery, 94);
  assert.equal(checkout.cart[0], 1);
  room.tick = 100 + ICE_TICKS - 1;
  frozen.lastInput = slowed.lastInput = room.tick;
  slowed.speedUntil = 0;
  const beforeThaw = slowed.z;
  step(room);
  assert(Math.abs(frozen.z - frozenZ - WALK_SPEED / TICK_RATE) < 1e-8);
  assert(Math.abs(slowed.z - beforeThaw - WALK_SPEED / TICK_RATE) < 1e-8);
  assert.equal(room.iceWave, undefined);
});
