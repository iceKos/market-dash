import { launchChicken } from './chickens.ts';
import { legal, near, onPad, TICK_RATE } from '../shared/game.ts';
import { BLAST_RADIUS, BLAST_TICKS, BOMB_FUSE_SECONDS, ICE_TICKS, IceMode, PowerKind, THUNDER_STUN_TICKS } from '../shared/powerups.ts';
import { packCart } from '../shared/protocol.ts';
import type { PowerPickup, PowerStatus } from '../shared/powerups.ts';
import type { Player, Room } from './simulation.ts';

export type RoomPower = { id: number; x: number; z: number; kind: PowerKind; expires: number };

export function choosePowerKind(roll: number, firstPractice = false): PowerKind {
  if (firstPractice) return roll < .6 ? PowerKind.Speed : PowerKind.Shield;
  if (roll < .30) return PowerKind.Speed;
  if (roll < .55) return PowerKind.Shield;
  if (roll < .72) return PowerKind.Spill;
  if (roll < .80) return PowerKind.Ice;
  return roll < .90 ? PowerKind.Chicken : PowerKind.Thunder;
}

export function updatePowerSpawns(room: Room) {
  room.blasts = room.blasts.filter(([, , , tick]) => room.tick - tick < BLAST_TICKS);
  room.thunder = room.thunder.filter(strike => room.tick - strike.tick < THUNDER_STUN_TICKS);
  if (room.iceWave && room.tick - room.iceWave.tick >= ICE_TICKS) room.iceWave = undefined;
  if (room.tick < room.nextPowerAt || room.powerups.length >= 5) return;

  const players = room.players.filter(player => !player.forfeited);
  const open = room.arena.powerLocations.filter(point => legal(point.x, point.z, room.arena) && !onPad(point.x, point.z, room.arena)
    && !room.arena.stock.some(stock => near(point.x, point.z, stock, 1.5))
    && !room.drops.some(drop => near(point.x, point.z, drop, 1.5))
    && !room.powerups.some(power => near(point.x, point.z, power, 2.2))
    && !players.some(player => near(point.x, point.z, player, 1.45)));
  if (!open.length) {
    room.nextPowerAt = room.tick + TICK_RATE;
    return;
  }
  // Put the first practice pickup near the starting aisle when space allows it.
  const first = room.practice && room.nextPowerId === 0;
  const spawn = room.arena.spawns[0];
  const fromSpawn = (point: typeof spawn) => Math.hypot(point.x - spawn.x, point.z - spawn.z);
  const point = first ? open.reduce((closest, candidate) => fromSpawn(candidate) < fromSpawn(closest) ? candidate : closest)
    : open[Math.floor(Math.random() * open.length)];
  const kind = choosePowerKind(Math.random(), first);
  const lifetime = kind === PowerKind.Spill ? BOMB_FUSE_SECONDS : 21;
  room.powerups.push({ ...point, id: ++room.nextPowerId, kind, expires: room.tick + lifetime * TICK_RATE });
  room.nextPowerAt = room.tick + (room.practice ? 3 : 4) * TICK_RATE;
}

export function scatterCart(room: Room, player: Player, types: number[], reclaimSeconds = 10) {
  const turn = player.heading + Math.PI / 2;
  const offsets = Array.from({ length: 8 }, (_, index) => {
    const angle = turn + index * Math.PI / 4;
    return { x: player.x + 1.24 * Math.sin(angle), z: player.z + 1.24 * Math.cos(angle) };
  }).filter(point => legal(point.x, point.z, room.arena) && !onPad(point.x, point.z, room.arena));

  types.forEach((type, index) => {
    const point = offsets.length ? offsets[index % offsets.length] : player;
    player.cart[type]--;
    room.drops.push({
      x: point.x, z: point.z, id: ++room.nextDrop, type, owner: player.seat,
      land: room.tick + 7, lock: room.tick + 24, end: room.tick + reclaimSeconds * TICK_RATE,
    });
  });
}

function recordPower(player: Player, power: RoomPower, blocked = false) {
  player.lastPowerId = power.id;
  player.lastPowerKind = power.kind;
  player.powerBlocked = blocked;
}

function detonate(room: Room, power: RoomPower, players: readonly Player[]) {
  room.blasts.push([power.id, power.x, power.z, room.tick]);
  for (const player of players) {
    // Measure from the player's ground position, the center of their marker.
    if (!near(player.x, player.z, power, BLAST_RADIUS)) continue;
    if (room.tick < player.powerShieldUntil) {
      player.powerShieldUntil = 0;
      recordPower(player, power, true);
      continue;
    }

    const dx = player.x - power.x, dz = player.z - power.z;
    const angle = dx || dz ? Math.atan2(dx, dz) : player.heading + Math.PI;
    player.impactEnd = room.tick + 10;
    player.impactDirection = Math.round(angle / (Math.PI / 4)) & 7;
    const types = player.cart.flatMap((count, type) => Array<number>(count).fill(type));
    if (types.length) {
      player.delivery = 0;
      recordPower(player, power);
      scatterCart(room, player, types, 15);
    }
  }
}

export function expirePowerups(room: Room, players: readonly Player[]) {
  room.powerups = room.powerups.filter(power => {
    if (room.tick < power.expires) return true;
    if (power.kind === PowerKind.Spill) detonate(room, power, players);
    return false;
  });
}

export function immobilized(player: Player, tick: number) {
  return tick < player.stunUntil || (player.ice?.mode === IceMode.Frozen && tick < player.ice.until);
}

export function collectPower(room: Room, player: Player) {
  if (immobilized(player,room.tick)) return;
  const index = room.powerups.findIndex(power =>
    power.kind !== PowerKind.Spill && near(player.x, player.z, power, .70));
  if (index < 0) return;

  const [power] = room.powerups.splice(index, 1);
  recordPower(player, power);
  if (power.kind === PowerKind.Speed) player.speedUntil = room.tick + 4 * TICK_RATE;
  else if (power.kind === PowerKind.Shield) player.powerShieldUntil = room.tick + 9 * TICK_RATE;
  else if (power.kind === PowerKind.Chicken) launchChicken(room, player, power.id);
  else if (power.kind === PowerKind.Ice) {
    room.iceWave = { id: power.id, caster: player.seat, tick: room.tick, x: player.x, z: player.z };
    for (const target of room.players) {
      if (target === player || target.forfeited) continue;
      const shielded = target.powerShieldUntil > room.tick;
      const alreadyFrozen = target.ice?.mode === IceMode.Frozen && room.tick < target.ice.until;
      const mode = shielded && !alreadyFrozen ? IceMode.Slow : IceMode.Frozen;
      target.ice = { until: room.tick + ICE_TICKS, mode };
      recordPower(target, power, shielded);
      if (shielded) target.powerShieldUntil = 0;
      target.dashEnd = target.knockbackEnd = target.impactEnd = room.tick - 1;
      target.wantDash = false;
      target.vx = target.vz = 0;
    }
  }
  else if (power.kind === PowerKind.Thunder) {
    const targets = room.players.filter(target => target !== player && !target.forfeited).map(target => {
      const blocked = room.tick < target.powerShieldUntil;
      const cargo = blocked ? 0 : packCart(target.cart);
      recordPower(target, power, blocked);
      if (blocked) target.powerShieldUntil = 0;
      else {
        // Destroy cargo rather than creating reclaimable Drop records. Already
        // scanned goods and earned points are untouched, even at Checkout.
        target.cart.fill(0);
        target.delivery = 0;
        target.stunUntil = room.tick + THUNDER_STUN_TICKS;
        target.dashEnd = target.knockbackEnd = target.impactEnd = target.landedEnd = room.tick - 1;
        target.vx = target.vz = 0;
        target.wantDash = false;
      }
      return [target.seat, target.x, target.z, cargo, blocked] as [number, number, number, number, boolean];
    });
    room.thunder.push({ id: power.id, caster: player.seat, tick: room.tick, targets });
  }
}

export function powerStatus(player: Player): PowerStatus {
  return [player.speedUntil, player.powerShieldUntil, player.lastPowerId, player.lastPowerKind, player.powerBlocked];
}

export function powerPickup(power: RoomPower): PowerPickup {
  const pickup: PowerPickup = [power.id, power.x, power.z, power.kind];
  if (power.kind === PowerKind.Spill) pickup.push(power.expires);
  return pickup;
}
