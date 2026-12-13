import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, TICK_RATE } from '../shared/game.ts';
import type { Arena } from '../shared/game.ts';
import { PowerKind, THUNDER_STUN_TICKS } from '../shared/powerups.ts';
import { DASHING, KNOCKBACK, packCart } from '../shared/protocol.ts';
import { collectPower, choosePowerKind, updatePowerSpawns } from '../server/powerups.ts';
import { newPlayer, step } from '../server/simulation.ts';
import type { Room } from '../server/simulation.ts';

function fixture(arena: Arena) {
  const players = Array.from({ length: 6 }, (_, seat) => newPlayer(seat, 'P' + seat, arena));
  players.forEach((player, seat) => {
    Object.assign(player, { x: 2 + seat * 4, z: 20, socket: {}, score: 30 + seat });
    player.cart[0] = 1; player.cart[2] = 1;
  });
  const room: Room = { id: 'THUNDER', capacity: 6, arena, players, supplies: arena.stock.map(() => 0),
    drops: [], nextDrop: 0, sales: [0, 0, 0], blasts: [], thunder: [], chickens: [], powerups: [], nextPowerAt: 10000,
    nextPowerId: 1, tick: 100, phase: 'playing', startedAt: 0, activity: 0, practice: false };
  const caster = players[0];
  room.powerups.push({ id: 1, x: caster.x, z: caster.z, kind: PowerKind.Thunder, expires: 400 });
  return { room, players, caster };
}

for (const arena of Object.values(ARENAS)) test(`thunder clears every rival across ${arena.id}, including Checkout and disconnected players`, () => {
  const { room, players, caster } = fixture(arena);
  Object.assign(players[1], arena.pads[0], { delivery: 70 });
  players[1].delivered[0] = 1;
  players[2].socket = undefined;
  const expected = packCart(players[1].cart);
  collectPower(room, caster);
  assert.equal(room.powerups.length, 0);
  assert.deepEqual(caster.cart.slice(0, 3), [1, 0, 1]);
  assert.equal(caster.powerShieldUntil, 0);
  for (const rival of players.slice(1)) {
    assert(rival.cart.every(count => count === 0));
    assert.equal(rival.delivery, 0);
    assert.equal(rival.score, 30 + rival.seat);
    assert.equal(rival.stunUntil, 100 + THUNDER_STUN_TICKS);
  }
  assert.equal(players[1].delivered[0], 1);
  assert.equal(room.drops.length, 0, 'lost cargo must never become reclaimable loot');
  assert.equal(room.thunder.length, 1);
  assert.equal(room.thunder[0].targets.length, 5);
  assert.equal(room.thunder[0].targets[0][3], expected);
  collectPower(room, caster);
  assert.equal(room.thunder.length, 1, 'collecting the same item cannot strike twice');
  step(room);
  assert.equal(players[1].score, 31, 'cancelled Checkout must not award points');
});

test('a power shield blocks one global strike; temporary collision protection does not', () => {
  const { room, players, caster } = fixture(ARENAS.supermarket);
  players[1].powerShieldUntil = room.tick + 9 * TICK_RATE;
  players[2].shield = room.tick + 60;
  players[3].forfeited = true;
  collectPower(room, caster);
  assert.deepEqual(players[1].cart, [1, 0, 1, 0, 0, 0]);
  assert.equal(players[1].powerShieldUntil, 0);
  assert.equal(players[1].powerBlocked, true);
  assert(players[2].cart.every(count => count === 0));
  assert.deepEqual(players[3].cart, [1, 0, 1, 0, 0, 0]);
  assert.equal(room.thunder[0].targets.find(target => target[0] === 1)?.[4], true);
  assert(!room.thunder[0].targets.some(target => target[0] === 3));
});

test('struck players cannot refill in the same tick, then can restock at shelves', () => {
  const { room, players, caster } = fixture(ARENAS.supermarket);
  Object.assign(players[1], room.arena.stock[0]);
  collectPower(room, caster);
  step(room);
  assert(players[1].cart.every(count => count === 0));
  room.tick = players[1].stunUntil - 1;
  step(room);
  assert.equal(players[1].cart[room.arena.stock[0].type], 1);
});

test('thunder expires from room events and solo activation does not hurt its collector', () => {
  const { room, caster } = fixture(ARENAS.supermarket);
  room.players = [caster];
  collectPower(room, caster);
  assert.deepEqual(room.thunder[0].targets, []);
  assert.equal(caster.cart[0], 1);
  room.tick += THUNDER_STUN_TICKS;
  updatePowerSpawns(room);
  assert.equal(room.thunder.length, 0);
});

test('random spawns include rare thunder while first practice pickup stays helpful', () => {
  assert.equal(choosePowerKind(.10), PowerKind.Speed);
  assert.equal(choosePowerKind(.50), PowerKind.Shield);
  assert.equal(choosePowerKind(.70), PowerKind.Spill);
  assert.equal(choosePowerKind(.95), PowerKind.Thunder);
  assert.equal(choosePowerKind(.95, true), PowerKind.Shield);
});

test('lightning cancels motion, ignores dash and pickups for two seconds, then restores control', () => {
  const { room, players, caster } = fixture(ARENAS.supermarket);
  const target = players[1];
  Object.assign(target, {x:14,z:13,vx:9,vz:1,dashEnd:107,knockbackEnd:110,wantDash:true,inputX:1});
  collectPower(room,caster);
  assert.equal(target.stunUntil,room.tick+2*TICK_RATE);
  assert.equal(target.wantDash,false);
  assert.equal(target.vx,0);
  assert.equal(target.vz,0);
  assert.equal(caster.stunUntil,0);
  room.powerups.push({id:2,x:14,z:13,kind:PowerKind.Shield,expires:500});
  for(let tick=1;tick<2*TICK_RATE;tick++){
    target.wantDash=true;
    target.lastInput=room.tick;
    step(room);
    assert.equal(target.flags & (DASHING|KNOCKBACK),0);
    assert.equal(target.dash,0);
    assert.equal(target.wantDash,false);
    assert.deepEqual([target.x,target.z,target.heading],[14,13,Math.PI]);
    assert.equal(target.powerShieldUntil,0);
    assert.equal(room.thunder.length,1);
  }
  step(room);
  assert(target.x>14);
  assert.equal(target.dash,0);
  assert.equal(room.thunder.length,0);
  assert(target.powerShieldUntil>room.tick);
  target.wantDash=true;
  step(room);
  assert(target.flags & DASHING);
});

test('a shield preserves steering and cargo while an unshielded rival cannot be shoved', () => {
  const { room,players,caster }=fixture(ARENAS.supermarket);
  const [,shielded,hit]=players;
  Object.assign(shielded,{x:13.3,z:13,inputX:1,lastInput:room.tick,powerShieldUntil:200});
  Object.assign(hit,{x:14,z:13});
  collectPower(room,caster);
  assert.equal(shielded.stunUntil,0);
  assert.equal(shielded.powerShieldUntil,0);
  assert.equal(shielded.cart[0],1);
  step(room);
  assert.deepEqual([hit.x,hit.z],[14,13]);
  shielded.inputX=-1;
  const before=shielded.x;
  step(room);
  assert(shielded.x<before);
});
