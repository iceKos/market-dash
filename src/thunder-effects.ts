import { glint } from './item-effects.ts';
import { SCENE_TILT } from './art.ts';

const tilt = SCENE_TILT;
const noise = (seed: number) => { const n = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };

// Animate in screen pixels. The brief push-in keeps the painted edges
// outside the viewport at the largest displacement, even on a narrow phone.
export function stormKick(age:number, width:number, height:number, reduced:boolean) {
  if (reduced || age<0 || age>=.64) return;
  const short = Math.min(width,height);
  const strength = Math.min(17,short*.019)*(1-age/.64)**2;
  const x = strength*(.68*Math.sin(83*age)+.32*Math.sin(151*age));
  const y = strength*(.75*Math.cos(101*age)+.25*Math.cos(163*age));
  return {x,y,scale:1+2.1*strength/short};
}

export function drawStormShade(ctx: CanvasRenderingContext2D, width: number, depth: number, age: number, reduced: boolean) {
  const fade = Math.max(0, 1 - age / 1.5);
  if (!fade) return;
  ctx.save(); ctx.fillStyle = `rgba(27,19,61,${fade * (reduced ? .10 : .24)})`;
  ctx.fillRect(-1, -6, width + 2, depth * tilt + 7); ctx.restore();
}

// Give the caster a rising violet corona, even in solo with no targets.
export function drawStormCast(ctx:CanvasRenderingContext2D,x:number,y:number,age:number,reduced:boolean) {
  if(age<0 || age>=1.02) return;
  ctx.save();ctx.translate(x,y);
  const t=reduced ? .36 : age/1.02;
  ctx.globalAlpha=Math.min(1,(1-age/1.02)*2);
  const r=1.04+.57*t;
  const aura=ctx.createRadialGradient(0,-.63,.51,0,-.63,r);
  aura.addColorStop(0,'#b584ff00');aura.addColorStop(.63,'#9a57f4ae');aura.addColorStop(1,'#af84ff00');
  ctx.fillStyle=aura;ctx.fillRect(-r,-.63-r,r*2,r*2);
  ctx.lineJoin='round';
  for (const side of [-1,1]) {
    const h=1.56+t*.71;
    ctx.beginPath();
    ctx.moveTo(.64*side,.05);
    ctx.lineTo(side*r,-h*.49);ctx.lineTo(side*r*.74,-h*.46);ctx.lineTo(side*r*1.08,-h);
    ctx.lineWidth=.15;ctx.strokeStyle='#9041da';ctx.stroke();
    ctx.lineWidth=.061;ctx.strokeStyle='#ffeb89';ctx.stroke();
    glint(ctx,side*r*1.08,-h,.20);
  }
  ctx.restore();
}

export function drawThunderStrike(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, seed: number,
  blocked: boolean, reduced: boolean) {
  if (age < 0 || age > 1.8) return;
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const strikeFade = Math.max(0, 1 - age / (reduced ? .42 : .72));
  if (strikeFade > 0) {
    const height = Math.max(6, y + 4.5);
    const points = Array.from({ length: 10 }, (_, i) => ({
      x: i === 9 ? 0 : (noise(seed + i * 3) - .5) * (i === 0 ? 2.5 : 1.05),
      y: -height + (height - (blocked ? 1.65 : .55)) * i / 9,
    }));
    const bolt = () => {
      ctx.beginPath();
      points.forEach((p, i) => { if (!i) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      for (const i of [2, 4, 6]) {
        const p = points[i], side = i === 4 ? -1 : 1;
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + side * .65, p.y + .35);
        ctx.lineTo(p.x + side * .45, p.y + .70); ctx.lineTo(p.x + side * 1.25, p.y + 1.12);
      }
    };
    ctx.globalAlpha = strikeFade * (reduced ? .55 : 1);
    if (!reduced) {
      bolt(); ctx.strokeStyle = '#8e54fc45'; ctx.lineWidth = .74; ctx.stroke();
    }
    bolt(); ctx.strokeStyle = '#b692ff65'; ctx.lineWidth = .40; ctx.stroke();
    bolt(); ctx.strokeStyle = blocked ? '#87edff' : '#ffc966'; ctx.lineWidth = .16; ctx.stroke();
    bolt(); ctx.strokeStyle = '#fffce7'; ctx.lineWidth = .050; ctx.stroke();
  }
  const fade = Math.max(0, 1 - age / 1.25);
  const radius = reduced ? 1 : .55 + Math.min(1, age * 2.4) * 1.45;
  ctx.globalAlpha = fade;
  const glow = ctx.createRadialGradient(0, -.45, .06, 0, -.45, blocked ? 1.35 : 2);
  glow.addColorStop(0, blocked ? '#c4fbff86' : '#fff2ae8c'); glow.addColorStop(1, '#ffd15a00');
  ctx.fillStyle = glow; ctx.fillRect(-2.1, -2.5, 4.2, 4.2);
  ctx.beginPath(); ctx.ellipse(0, 0, radius, radius * tilt * .7, 0, 0, Math.PI * 2);
  ctx.strokeStyle = blocked ? '#b6fbff' : '#ffe4a0'; ctx.lineWidth = .045; ctx.stroke();
  if (!reduced) for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6 + seed;
    const r = .35 + age * (1.25 + noise(i + seed));
    const px = Math.cos(angle) * r, py = Math.sin(angle) * r * tilt - .25 - age * .4;
    if (i%3===0) glint(ctx,px,py,.16*fade);
    ctx.beginPath(); ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(angle)*.13,py-.17);
    ctx.lineTo(px + Math.cos(angle)*.02,py-.13);
    ctx.lineTo(px + Math.cos(angle)*.28,py-.40);
    ctx.strokeStyle = blocked ? '#c4fbff' : '#ffe9ac'; ctx.lineWidth = .035; ctx.stroke();
  }
  ctx.restore();
}

// Original procedural cartoon art: a chibi skull and bones, with animal details.
// One held shock pose and a smooth fade avoid repeated bright strobing.
export function drawShockSkeleton(ctx: CanvasRenderingContext2D, x: number, y: number, height: number,
  character: number, age: number, reduced: boolean) {
  if (age < 0 || age > .95) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(height / 1.87, height / 1.87);
  ctx.globalAlpha = Math.min(1, age / .07) * Math.min(1, (.95 - age) / .24);
  if (!reduced) ctx.rotate(Math.sin(age * 20) * .035 * (1 - age));
  const bones = () => {
    ctx.beginPath(); ctx.moveTo(0, -1.15); ctx.lineTo(0, -.48);
    for (let i = 0; i < 4; i++) {
      const by = -.98 + i * .13, spread = .24 - i * .025;
      ctx.moveTo(-spread, by - .035); ctx.quadraticCurveTo(0, by + .12, spread, by - .035);
    }
    ctx.moveTo(-.10, -.50); ctx.lineTo(-.27, -.27); ctx.lineTo(-.32, -.04); ctx.lineTo(-.51, -.03);
    ctx.moveTo(.10, -.50); ctx.lineTo(.27, -.27); ctx.lineTo(.32, -.04); ctx.lineTo(.51, -.03);
    for (const side of [-1, 1]) {
      ctx.moveTo(side * .17, -1.05); ctx.lineTo(side * .43, -.90); ctx.lineTo(side * .66, -1.18);
      for (let i = 0; i < 3; i++) {
        ctx.moveTo(side * .66, -1.18); ctx.lineTo(side * (.73 + i * .04), -1.30 + i * .09);
      }
    }
  };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  bones(); ctx.strokeStyle = '#292139'; ctx.lineWidth = .15; ctx.stroke();
  bones(); ctx.strokeStyle = '#fff7ce'; ctx.lineWidth = .065; ctx.stroke();
  if (character === 5) {
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(side * .20, -1.83, .09, .25, side * .25, 0, Math.PI * 2);
      ctx.fillStyle = '#fff7ce'; ctx.strokeStyle = '#292139'; ctx.lineWidth = .04; ctx.fill(); ctx.stroke();
    }
  }
  ctx.beginPath(); ctx.ellipse(0, -1.45, .38, .33, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#fff7ce'; ctx.strokeStyle = '#292139'; ctx.lineWidth = .045; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#292139';
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * .15, -1.47, .085, .10, side * -.2, 0, Math.PI * 2); ctx.fill(); }
  ctx.beginPath(); ctx.moveTo(0, -1.38); ctx.lineTo(-.045, -1.30); ctx.lineTo(.045, -1.30); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-.17, -1.22); ctx.quadraticCurveTo(0, -1.14, .17, -1.22);
  for (const tx of [-.10, 0, .10]) { ctx.moveTo(tx, -1.25); ctx.lineTo(tx, -1.16); }
  ctx.lineWidth = .025; ctx.stroke(); ctx.restore();
}

// Keep the orbit between the ears and the nameplate. The stars are also
// visible in a still pose for players who have reduced motion enabled.
export function drawStun(ctx:CanvasRenderingContext2D, x:number, y:number, age:number, reduced:boolean) {
  const turn = Math.PI*2;
  const phase = reduced ? .45 : age*turn*1.32;
  ctx.save();
  ctx.translate(x,y);
  if (!reduced) {
    const pop = Math.min(1,age/.16);
    const size = .55+.45*pop+.19*Math.sin(pop*Math.PI);
    ctx.scale(size,size);
  }
  ctx.lineJoin='round';
  ctx.lineCap='round';
  ctx.beginPath();
  ctx.ellipse(0,0,.84,.155,0,0,turn);
  ctx.lineWidth=.073;ctx.strokeStyle='#712e60a8';ctx.stroke();
  ctx.lineWidth=.036;ctx.strokeStyle='#ffeb88';ctx.stroke();
  for(let i=0;i<3;i++){
    const a=phase+i*turn/3;
    const depth=Math.sin(a);
    const radius=.206+.038*depth;
    ctx.save();
    ctx.translate(.84*Math.cos(a),.155*depth);
    ctx.rotate(.38*Math.sin(a*2));
    ctx.beginPath();
    for(let j=0;j<10;j++){
      const angle=j*turn/10-Math.PI/2;
      const r=j%2 ? radius*.51 : radius;
      ctx.lineTo(Math.cos(angle)*r,Math.sin(angle)*r);
    }
    ctx.closePath();
    ctx.lineWidth=.092;ctx.strokeStyle='#703050';ctx.stroke();
    ctx.lineWidth=.043;ctx.strokeStyle='#fff9cd';ctx.stroke();
    ctx.fillStyle='#ffca1e';ctx.fill();
    glint(ctx,-.043,-.043,.073,'#fffce6');
    ctx.restore();
  }
  ctx.restore();
}
