import { drawSprite } from './sprites.ts';
import type { Atlas } from './sprites.ts';
import { SCENE_TILT } from './art.ts';
import { CHICKEN_PHASE } from '../shared/powerups.ts';

export function drawChicken(ctx: CanvasRenderingContext2D, atlas: Atlas, x: number, y: number, heading: number, time: number,
  phase = CHICKEN_PHASE.Chase as number, age = 0, reduced = false) {
  const running = phase === CHICKEN_PHASE.Chase;
  const fly = running || reduced ? 0 : Math.min(1, age / .8);
  const stride = reduced ? 0 : Math.sin(time * (running ? 25 : 35));
  const side = Math.sin(heading);
  const view = Math.abs(side) > .58 ? 1 : Math.cos(heading) >= 0 ? 0 : 2;
  const frame = view + (!reduced && stride > 0 ? 3 : 0);
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#583b4933'; ctx.beginPath(); ctx.ellipse(0, 0, .41 * (1 - fly * .4), .18, 0, 0, Math.PI * 2); ctx.fill();
  if (running && !reduced) for (let i = 0; i < 3; i++) {
    const t = (time * 4 + i / 3) % 1;
    ctx.globalAlpha = (1 - t) * .35; ctx.fillStyle = '#fff0cf';
    ctx.beginPath(); ctx.ellipse(-Math.sin(heading) * t * .8, -Math.cos(heading) * t * .8 * SCENE_TILT,
      .09 + t * .09, .05 + t * .05, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1 - fly * fly;
  ctx.translate(0, -(running ? Math.abs(stride) * .055 : fly * .85));
  drawSprite(ctx, atlas, frame, 0, 0, 1.22, undefined, view === 1 && side < 0);
  ctx.restore();
}

export function drawChickenPickup(ctx: CanvasRenderingContext2D, atlas: Atlas, x: number, y: number, time: number, reduced: boolean) {
  ctx.save();
  const glow = ctx.createRadialGradient(x, y - .45, .1, x, y - .45, .85);
  glow.addColorStop(0, '#ffe7a783'); glow.addColorStop(1, '#f0bb4c00');
  ctx.fillStyle = glow; ctx.fillRect(x - .9, y - 1.4, 1.8, 1.8);
  drawSprite(ctx, atlas, 0, x, y + (reduced ? 0 : Math.sin(time * 3) * .04), 1.05);
  ctx.restore();
}

export function drawChickenFeathers(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, blocked: boolean, reduced: boolean) {
  if (age < 0 || age > .8) return;
  const t = age / .8;
  ctx.save(); ctx.globalAlpha = (1 - t) ** .7;
  for (let i = 0; i < (reduced ? 3 : 10); i++) {
    const angle = i * 2.399;
    const distance = reduced ? .5 : .25 + t * (1.1 + i % 3 * .14);
    ctx.save(); ctx.translate(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * SCENE_TILT - .35 - Math.sin(t * Math.PI) * .35);
    ctx.rotate(reduced ? angle : angle + t * 3);
    ctx.fillStyle = blocked ? '#d5fbff' : i % 3 ? '#fff9e9' : '#ecd6aa';
    ctx.strokeStyle = blocked ? '#91d8e4' : '#c8b58f'; ctx.lineWidth = .014;
    ctx.beginPath(); ctx.ellipse(0, 0, .065, .17, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -.1); ctx.lineTo(0, .19); ctx.stroke(); ctx.restore();
  }
  ctx.restore();
}
