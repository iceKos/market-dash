import { legal, move, TICK_RATE, WIDTH, DEPTH } from '../shared/game.ts';
import type { Arena } from '../shared/game.ts';
import { CHICKEN_LIFE_TICKS, CHICKEN_PHASE, CHICKEN_SPEED, PowerKind } from '../shared/powerups.ts';
import type { ChickenSnapshot } from '../shared/powerups.ts';
import type { Player, Room } from './simulation.ts';

type Point = { x: number; z: number };
export type ChasingChicken = Point & {
  id: number; owner: number; target: number; heading: number; expires: number;
  phase: number; phaseTick: number; nextRoute: number; route: Point[];
};
const CELL = .5, COLS = WIDTH / CELL, ROWS = DEPTH / CELL;
const navigation = new WeakMap<Arena, Uint8Array>();
const point = (index: number): Point => ({ x: (index % COLS + .5) * CELL, z: (Math.floor(index / COLS) + .5) * CELL });
function clearLine(a: Point, b: Point, arena: Arena) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .18);
  for (let i = 1; i <= steps; i++) if (!legal(a.x + (b.x - a.x) * i / steps, a.z + (b.z - a.z) * i / steps, arena)) return false;
  return true;
}

// A cached walkable grid plus short line-of-sight shortcuts keeps chickens out
// of shelf colliders. The route is recomputed at most every 0.4 seconds.
export function chickenRoute(from: Point, to: Point, arena: Arena): Point[] {
  if (clearLine(from, to, arena)) return [to];
  let grid = navigation.get(arena);
  if (!grid) {
    grid = Uint8Array.from({ length: COLS * ROWS }, (_, i) => Number(legal(point(i).x, point(i).z, arena)));
    navigation.set(arena, grid);
  }
  function nearest(p: Point) {
    let found = -1, best = Infinity;
    const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const x = cx + dx, z = cz + dz;
      if (x < 0 || z < 0 || x >= COLS || z >= ROWS) continue;
      const index = z * COLS + x, q = point(index), distance = Math.hypot(q.x - p.x, q.z - p.z);
      if (grid![index] && distance < best && clearLine(p, q, arena)) { found = index; best = distance; }
    }
    return found;
  }
  const start = nearest(from), end = nearest(to);
  if (start < 0 || end < 0) return [];
  const parents = new Int16Array(grid.length).fill(-1), queue = new Int16Array(grid.length);
  let read = 0, write = 1; queue[0] = start; parents[start] = start;
  while (read < write && parents[end] < 0) {
    const current = queue[read++], x = current % COLS, z = Math.floor(current / COLS);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz, next = nz * COLS + nx;
      if (nx < 0 || nz < 0 || nx >= COLS || nz >= ROWS || !grid[next] || parents[next] >= 0) continue;
      parents[next] = current; queue[write++] = next;
    }
  }
  if (parents[end] < 0) return [];
  const route = [to];
  for (let at = end; at !== start; at = parents[at]) route.push(point(at));
  route.push(point(start)); return route.reverse();
}

function nearestRival(room: Room, owner: number, from: Point) {
  return room.players.filter(player => player.seat !== owner && !player.forfeited && player.socket)
    .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z) || a.seat - b.seat)[0];
}
export function launchChicken(room: Room, owner: Player, id: number) {
  const active = room.chickens.filter(chicken => chicken.phase === CHICKEN_PHASE.Chase);
  if (active.length >= 2) {
    active[0].phase = CHICKEN_PHASE.Escaped; active[0].phaseTick = room.tick; active[0].expires = room.tick + 21;
  }
  const target = nearestRival(room, owner.seat, owner);
  room.chickens.push({ id, owner: owner.seat, target: target?.seat ?? -1, x: owner.x, z: owner.z,
    heading: owner.heading, expires: room.tick + (target ? CHICKEN_LIFE_TICKS : 30),
    phase: target ? CHICKEN_PHASE.Chase : CHICKEN_PHASE.Escaped, phaseTick: room.tick, nextRoute: 0, route: [] });
  if (room.chickens.length > 3) room.chickens.shift();
}

export function stepChickens(room: Room) {
  for (const chicken of room.chickens) {
    if (chicken.phase !== CHICKEN_PHASE.Chase) continue;
    if (room.tick >= chicken.expires) {
      chicken.phase = CHICKEN_PHASE.Escaped; chicken.phaseTick = room.tick; chicken.expires = room.tick + 21; continue;
    }
    let target = room.players.find(player => player.seat === chicken.target && !player.forfeited && player.socket);
    if (!target) {
      target = nearestRival(room, chicken.owner, chicken);
      chicken.target = target?.seat ?? -1; chicken.nextRoute = 0;
    }
    if (!target) {
      chicken.phase = CHICKEN_PHASE.Escaped; chicken.phaseTick = room.tick; chicken.expires = room.tick + 21; continue;
    }
    if (room.tick >= chicken.nextRoute) {
      chicken.route = chickenRoute(chicken, target, room.arena); chicken.nextRoute = room.tick + 12;
    }
    if (clearLine(chicken, target, room.arena)) chicken.route = [{ x: target.x, z: target.z }];
    while (chicken.route.length > 1 && Math.hypot(chicken.route[0].x - chicken.x, chicken.route[0].z - chicken.z) < .24) chicken.route.shift();
    for (let i = chicken.route.length - 1; i > 0; i--) if (clearLine(chicken, chicken.route[i], room.arena)) {
      chicken.route.splice(0, i); break;
    }
    const goal = chicken.route[0];
    if (goal) {
      const dx = goal.x - chicken.x, dz = goal.z - chicken.z, distance = Math.hypot(dx, dz);
      if (distance > .01) {
        chicken.heading = Math.atan2(dx, dz);
        const step = Math.min(CHICKEN_SPEED / TICK_RATE, distance);
        move(chicken, dx / distance * step, dz / distance * step, room.arena);
      }
    }
    const distance = Math.hypot(target.x - chicken.x, target.z - chicken.z);
    if (distance > .78 || !clearLine(chicken, target, room.arena)) continue;
    const blocked = room.tick < target.powerShieldUntil;
    chicken.phase = blocked ? CHICKEN_PHASE.Blocked : CHICKEN_PHASE.Hit;
    chicken.phaseTick = room.tick; chicken.expires = room.tick + 24;
    target.lastPowerId = chicken.id; target.lastPowerKind = PowerKind.Chicken; target.powerBlocked = blocked;
    if (blocked) target.powerShieldUntil = 0;
    else if (room.tick >= target.stunUntil) {
      const direction = distance ? Math.atan2(target.x - chicken.x, target.z - chicken.z) : chicken.heading;
      target.vx = Math.sin(direction) * 12; target.vz = Math.cos(direction) * 12;
      target.knockbackEnd = room.tick + 9; target.impactEnd = room.tick + 10;
      target.impactDirection = Math.round(direction / (Math.PI / 4)) & 7;
      target.dashEnd = room.tick; target.wantDash = false; target.delivery = 0;
    }
  }
  room.chickens = room.chickens.filter(chicken => room.tick < chicken.expires);
}
export function chickenSnapshot(chicken: ChasingChicken): ChickenSnapshot {
  return [chicken.id, chicken.owner, chicken.target, Math.round(chicken.x * 256), Math.round(chicken.z * 256),
    Math.round(chicken.heading * 128 / Math.PI) & 255, chicken.phase, chicken.phaseTick];
}
