import { glint } from './item-effects.ts';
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
  if (running && !reduced) {
    ctx.save();
    ctx.translate(0,-.47);
    ctx.rotate(Math.atan2(Math.cos(heading)*SCENE_TILT,side));
    for(let i=0;i<3;i++){
      const t=(time*3+i*.32)%1;
      ctx.globalAlpha=.88*Math.sin(t*Math.PI);
      ctx.fillStyle=i===1 ? '#ff9039' : '#fff7bf';
      const py=(i-1)*.24;
      ctx.beginPath();ctx.moveTo(-.44-t*.34,py-.05);
      ctx.lineTo(-1.15-t*.76,py*1.44);ctx.lineTo(-.44-t*.34,py+.05);ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1 - fly * fly;
  ctx.translate(0, -(running ? Math.abs(stride) * .055 : fly * .85));
  if (!reduced) ctx.rotate(running ? .11*side+stride*.054 : side*fly*.89);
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
  if (!reduced && t<.58) {
    ctx.save(); ctx.translate(x,y-.61);
    ctx.fillStyle=blocked ? '#65ecff' : '#ff952b';
    ctx.strokeStyle='#fff7bb';ctx.lineWidth=.055;
    ctx.beginPath();
    for(let i=0;i<22;i++) {
      const a=i*Math.PI/11, r=(i%2 ? .42 : .96)*(.58+t)*(1-t);
      ctx.lineTo(Math.cos(a)*r*1.7,Math.sin(a)*r);
    }
    ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  }
  for (let i = 0; i < (reduced ? 3 : 14); i++) {
    const angle = i * 2.399;
    const distance = reduced ? .5 : .25 + t * (1.1 + i % 3 * .14);
    ctx.save(); ctx.translate(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * SCENE_TILT - .35 - Math.sin(t * Math.PI) * .35);
    if (i%3===0) glint(ctx,.15,-.26,.17*(1-t),'#ffef81');
    ctx.rotate(reduced ? angle : angle + t * 5);
    ctx.fillStyle = blocked ? '#d5fbff' : i % 3 ? '#fff9e9' : '#ecd6aa';
    ctx.strokeStyle = blocked ? '#91d8e4' : '#c8b58f'; ctx.lineWidth = .014;
    ctx.beginPath(); ctx.ellipse(0, 0, .065, .17, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -.1); ctx.lineTo(0, .19); ctx.stroke(); ctx.restore();
  }
  ctx.restore();
}
