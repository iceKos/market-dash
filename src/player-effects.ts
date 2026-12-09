import { SCENE_TILT } from './art.ts';

type Queue = (depth: number, draw: () => void) => void;
type Dust = { x: number; z: number; vx: number; vz: number; born: number; life: number; size: number };
type Trail = { x: number; z: number; at: number };
type Track = { heading: number; dash: boolean; shield: boolean; emitted: number; sampled: number; shieldAt: number; trail: Trail[] };
const tilt = SCENE_TILT;

export function createPlayerEffects() {
  let dust: Dust[] = [];
  const tracks = new Map<number, Track>();
  function track(seat: number) {
    let state = tracks.get(seat);
    if (!state) {
      state = { heading: 0, dash: false, shield: false, emitted: -Infinity, sampled: -Infinity, shieldAt: -Infinity, trail: [] };
      tracks.set(seat, state);
    }
    return state;
  }
  function puffs(x: number, z: number, heading: number, now: number, count: number) {
    const dx = Math.sin(heading), dz = Math.cos(heading);
    for (let i = 0; i < count; i++) {
      const side = (Math.random() - .5) * 1.9, back = .5 + Math.random() * 1.5;
      dust.push({ x: x - dx * .35 + dz * side * .35, z: z - dz * .35 - dx * side * .35,
        vx: -dx * back + dz * side, vz: -dz * back - dx * side,
        born: now, life: .55 + Math.random() * .32, size: .13 + Math.random() * .19 });
    }
    // Fixed budget even with six simultaneous dashes. Dust is entirely local.
    if (dust.length > 320) dust.splice(0, dust.length - 320);
  }
  return {
    reset() { dust = []; tracks.clear(); },
    hide(seat: number) { tracks.delete(seat); },
    update(seat: number, x: number, z: number, heading: number, moving: boolean, dashing: boolean,
      boosted: boolean, shielded: boolean, now: number, reduced: boolean) {
      const state = track(seat);
      state.heading = heading;
      if (dashing && !state.dash) puffs(x, z, heading, now, reduced ? 4 : 20);
      if (dashing && now - state.emitted >= (reduced ? .14 : .025)) {
        puffs(x, z, heading, now, reduced ? 1 : 4); state.emitted = now;
      }
      state.dash = dashing;
      if (shielded && !state.shield) state.shieldAt = now;
      state.shield = shielded;
      if (boosted && moving && !reduced && now - state.sampled >= .035) {
        const previous = state.trail.at(-1);
        if (previous && Math.hypot(previous.x - x, previous.z - z) > 2) state.trail = [];
        state.trail.push({ x, z, at: now }); state.sampled = now;
      }
      state.trail = state.trail.filter(point => now - point.at < .30).slice(-10);
      if (!boosted) state.trail = [];
    },
    dust(ctx: CanvasRenderingContext2D, now: number, queue: Queue) {
      dust = dust.filter(puff => now - puff.born < puff.life);
      for (const puff of dust) {
        const age = now - puff.born, t = age / puff.life;
        const x = puff.x + puff.vx * age, z = puff.z + puff.vz * age;
        const size = puff.size + t * .40;
        queue(z, () => {
          ctx.save(); ctx.globalAlpha = (1 - t) ** 1.4 * .78;
          ctx.fillStyle = '#fff0d0'; ctx.strokeStyle = '#c4a47a'; ctx.lineWidth = .018;
          ctx.beginPath(); ctx.ellipse(x, z * tilt - .10 - t * .35, size, size * .72, -.2, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fff9e8';
          ctx.beginPath(); ctx.ellipse(x - size * .22, z * tilt - .14 - t * .35, size * .52, size * .36, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        });
      }
    },
    speed(ctx: CanvasRenderingContext2D, seat: number, x: number, y: number, now: number, moving: boolean, reduced: boolean) {
      const state = track(seat);
      ctx.save();
      // Keep the face and silhouette clean. The buff reads as motion, with a
      // small ground glow when standing rather than lightning icons on the body.
      ctx.translate(x, y);
      ctx.scale(1, tilt);
      const glow = ctx.createRadialGradient(0, 0, .08, 0, 0, .72);
      glow.addColorStop(0, '#ffd56824'); glow.addColorStop(1, '#ffb52800');
      ctx.fillStyle = glow; ctx.fillRect(-.75, -.75, 1.5, 1.5);
      ctx.restore();
      if (!moving || reduced) return;

      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const dx = Math.sin(state.heading), dy = Math.cos(state.heading) * tilt;
      const trail = state.trail;
      // Fine electrical filaments follow the actual path and fade with age.
      // Drawing each short segment separately avoids a solid rope-like outline.
      for (let ribbon = 0; ribbon < 3; ribbon++) {
        const lift = .22 + ribbon * .36;
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1], b = trail[i];
          const alpha = Math.max(0, 1 - (now - b.at) / .30) * (.65 - ribbon * .10);
          const jitterA = Math.sin((i - 1) * 2.6 + now * 13 + ribbon * 2) * .035;
          const jitterB = Math.sin(i * 2.6 + now * 13 + ribbon * 2) * .035;
          const ax = a.x - dx * .22, ay = a.z * tilt - lift + jitterA;
          const bx = b.x - dx * .22, by = b.z * tilt - lift + jitterB;
          ctx.globalAlpha = alpha;
          ctx.beginPath(); ctx.moveTo(ax, ay);
          ctx.lineTo((ax + bx) / 2, (ay + by) / 2 + (i % 2 ? .035 : -.035));
          ctx.lineTo(bx, by);
          ctx.strokeStyle = '#f5ad32'; ctx.lineWidth = .075; ctx.stroke();
          ctx.strokeStyle = '#fff3ba'; ctx.lineWidth = .024; ctx.stroke();
        }
      }
      // Short tapered speed streaks leave the heels; no large stationary bolts.
      for (let i = 0; i < 3; i++) {
        const cycle = (now * 3.4 + i / 3) % 1;
        const distance = .35 + cycle * .9;
        const px = x - dx * distance, py = y - dy * distance - .18 - i * .22;
        ctx.globalAlpha = Math.sin(cycle * Math.PI) * .65;
        ctx.strokeStyle = i === 1 ? '#fff2b7' : '#f6bb48';
        ctx.lineWidth = .025 + (1 - cycle) * .015;
        ctx.beginPath(); ctx.moveTo(px, py);
        ctx.lineTo(px - dx * (.2 + cycle * .45), py - dy * (.2 + cycle * .45)); ctx.stroke();
      }
      ctx.restore();
    },
    shield(ctx: CanvasRenderingContext2D, seat: number, x: number, y: number, height: number,
      now: number, front: boolean, reduced: boolean) {
      const state = track(seat);
      const age = Math.max(0, now - state.shieldAt);
      const arrival = Math.min(1, age / .32);
      const eased = 1 - (1 - arrival) ** 3;
      const breathe = reduced ? 0 : Math.sin(now * 1.8) * .008;
      const scale = reduced ? 1 : .70 + eased * .30 + Math.sin(arrival * Math.PI) * .045 + breathe;
      const radius = 1.20, radiusY = (height + .52) / 2;
      const centerY = .20 - radiusY;
      ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
      const bubble = () => {
        ctx.beginPath(); ctx.ellipse(0, centerY, radius, radiusY, 0, 0, Math.PI * 2);
      };
      if (!front) {
        // A spherical wash, clear through the centre, rather than a hard cage.
        ctx.save(); ctx.scale(1, .30);
        const ground = ctx.createRadialGradient(0, 0, .20, 0, 0, 1.32);
        ground.addColorStop(0, '#9af1e63d'); ground.addColorStop(1, '#75dfe800');
        ctx.fillStyle = ground; ctx.fillRect(-1.35, -1.35, 2.7, 2.7); ctx.restore();
        const glass = ctx.createRadialGradient(-.23, centerY - .18, .10, 0, centerY, radiusY);
        glass.addColorStop(0, '#d9ffff03'); glass.addColorStop(.65, '#82e7f411'); glass.addColorStop(1, '#64cde93b');
        bubble(); ctx.fillStyle = glass; ctx.fill();
      } else {
        const edge = ctx.createLinearGradient(-radius, centerY - radiusY, radius, centerY + radiusY);
        edge.addColorStop(0, '#f0ffffdb'); edge.addColorStop(.32, '#b7f5ff99');
        edge.addColorStop(.68, '#6bc8e24d'); edge.addColorStop(1, '#b7f8e6b3');
        bubble(); ctx.strokeStyle = '#7ddfe619'; ctx.lineWidth = .12; ctx.stroke();
        ctx.strokeStyle = edge; ctx.lineWidth = .033; ctx.stroke();
        ctx.lineCap = 'round';
        // Two short reflections suggest glass without drawing across the face.
        ctx.beginPath(); ctx.ellipse(0, centerY, radius * .86, radiusY * .86, 0, Math.PI * 1.06, Math.PI * 1.37);
        ctx.strokeStyle = '#f3ffffb8'; ctx.lineWidth = .060; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, centerY, radius * .90, radiusY * .90, 0, Math.PI * 1.39, Math.PI * 1.47);
        ctx.strokeStyle = '#ffffffc9'; ctx.lineWidth = .033; ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, centerY, radius * .90, radiusY * .90, 0, Math.PI * .05, Math.PI * .20);
        ctx.strokeStyle = '#c9fff27d'; ctx.lineWidth = .030; ctx.stroke();
        if (!reduced && age < .65) {
          const t = age / .65;
          ctx.globalAlpha = (1 - t) * .55;
          ctx.beginPath(); ctx.ellipse(0, .02, .65 + t * .95, (.65 + t * .95) * .26, 0, 0, Math.PI * 2);
          ctx.strokeStyle = '#c8fff3'; ctx.lineWidth = .045 * (1 - t) + .012; ctx.stroke();
        }
      }
      ctx.restore();
    },
  };
}
