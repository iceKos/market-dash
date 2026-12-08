import { legal, near, onPad, TICK_RATE } from '../shared/game.ts';
import { BLAST_RADIUS, BLAST_TICKS, BOMB_FUSE_SECONDS, PowerKind } from '../shared/powerups.ts';
import type { PowerPickup, PowerStatus } from '../shared/powerups.ts';
import type { Player, Room } from './simulation.ts';

export type RoomPower = { id: number; x: number; z: number; kind: PowerKind; expires: number };

export function updatePowerSpawns(room: Room) {
  room.blasts = room.blasts.filter(([, , , tick]) => room.tick - tick < BLAST_TICKS);
  if (room.tick < room.nextPowerAt || room.powerups.length >= 3) return;

  const players = room.players.filter(player => !player.forfeited);
  const open = room.arena.powerLocations.filter(point => legal(point.x, point.z, room.arena) && !onPad(point.x, point.z, room.arena)
    && !room.powerups.some(power => near(point.x, point.z, power, 2.2))
    && !players.some(player => near(point.x, point.z, player, 1.45)));
  if (!open.length) {
    room.nextPowerAt = room.tick + TICK_RATE;
    return;
  }
  // Put the first practice pickup near the starting aisle when space allows it.
  const first = room.practice && room.nextPowerId === 0 && open.find(point => point.z > 18);
  const point = first || open[Math.floor(Math.random() * open.length)];
  const roll = Math.random() * (first ? .75 : 1);
  const kind = roll < .45 ? PowerKind.Speed : roll < .75 ? PowerKind.Shield : PowerKind.Spill;
  const lifetime = kind === PowerKind.Spill ? BOMB_FUSE_SECONDS : 21;
  room.powerups.push({ ...point, id: ++room.nextPowerId, kind, expires: room.tick + lifetime * TICK_RATE });
  room.nextPowerAt = room.tick + (room.practice ? 5 : 7) * TICK_RATE;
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

export function collectPower(room: Room, player: Player) {
  const index = room.powerups.findIndex(power =>
    power.kind !== PowerKind.Spill && near(player.x, player.z, power, .70));
  if (index < 0) return;

  const [power] = room.powerups.splice(index, 1);
  recordPower(player, power);
  if (power.kind === PowerKind.Speed) player.speedUntil = room.tick + 4 * TICK_RATE;
  else player.powerShieldUntil = room.tick + 9 * TICK_RATE;
}

export function powerStatus(player: Player): PowerStatus {
  return [player.speedUntil, player.powerShieldUntil, player.lastPowerId, player.lastPowerKind, player.powerBlocked];
}

export function powerPickup(power: RoomPower): PowerPickup {
  const pickup: PowerPickup = [power.id, power.x, power.z, power.kind];
  if (power.kind === PowerKind.Spill) pickup.push(power.expires);
  return pickup;
}
