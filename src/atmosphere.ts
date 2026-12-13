import { DEPTH, WIDTH, NIGHT_PLANTERS, SAKURA_PLANTERS, SEOUL_PHOTO_BOOTH, type Arena } from '../shared/game.ts';
import { SCENE_TILT } from './art.ts';
import { MATCH_MUSIC_BPM } from './audio.ts';

type Canvas = CanvasRenderingContext2D;
const turn = Math.PI*2;

// The palette is fixed. Rasterize each gradient only once for all four stages.
const glows = new Map<string, HTMLCanvasElement>();
function wash(ctx: Canvas, x: number, z: number, w: number, d: number, color: string) {
  ctx.save();
  ctx.translate(x,z);
  ctx.scale(w,d);
  let tile = glows.get(color);
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = tile.height = 128;
    const brush = tile.getContext('2d')!;
    const light = brush.createRadialGradient(64,64,0,64,64,64);
    light.addColorStop(0,color);
    light.addColorStop(1,color.slice(0,7)+'00');
    brush.fillStyle = light;
    brush.fillRect(0,0,128,128);
    glows.set(color,tile);
  }
  ctx.drawImage(tile,-1,-1,2,2);
  ctx.restore();
}

function arc(ctx: Canvas, x: number, z: number, radius: number, from = 0, to = turn) {
  ctx.beginPath();
  ctx.arc(x,z,radius,from,to);
  ctx.stroke();
}

function flower(ctx: Canvas, x: number, z: number, size: number, count: number) {
  ctx.save();
  ctx.translate(x,z);
  ctx.scale(size,size);
  for(let i=0;i<count;i++) {
    ctx.rotate(turn/count);
    ctx.beginPath();
    ctx.moveTo(0,.12);
    ctx.quadraticCurveTo(.48,.61,0,1);
    ctx.quadraticCurveTo(-.48,.61,0,.12);
    ctx.fill();
  }
  ctx.restore();
}

function concertFloor(ctx: Canvas, time: number) {
  const beat = time*MATCH_MUSIC_BPM/60;
  const pulse = .5+.5*Math.cos(beat*Math.PI);
  const {x,z} = SEOUL_PHOTO_BOOTH;
  for (const s of [-1,1]) {
    const pink = s===1;
    const shade = pink ? '#ff83ce91' : '#75eeff99';
    const end = x+s*(4.7+Math.sin(time*.79)*1.64);
    const ray = ctx.createLinearGradient(0,0,0,13);
    ray.addColorStop(0,shade);
    ray.addColorStop(1,'#ffffff00');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(x+s*2.63,0);
    ctx.lineTo(x+s*3.5,0);
    ctx.lineTo(end+2.21,13);
    ctx.lineTo(end-2.21,13);
    ctx.fill();
    wash(ctx,end,10.67,2.28,1.48,shade);
    ctx.strokeStyle = '#fff2ff7d';
    ctx.lineWidth = .055;
    ctx.beginPath();
    ctx.moveTo(x+s*3.09,1);
    ctx.lineTo(x+s*3.09,5.4);
    ctx.lineTo(x+s*2.19,6.3);
    ctx.stroke();
    for(let i=0;i<13;i++) {
      const h = .23+.7*(.5+.5*Math.cos(i*1.81+beat*Math.PI/2));
      ctx.fillStyle = i%2 ? '#ffffff83' : shade;
      ctx.beginPath();
      ctx.roundRect(x+s*(3.64+i*.209)-.067,z-h/2,.134,h,.067);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#7954ba26';
  ctx.beginPath();
  ctx.arc(x,z,3.15,0,turn);
  ctx.fill();
  ctx.lineWidth = .066;
  ctx.strokeStyle = '#fff3ffa3';
  arc(ctx,x,z,2.81);
  ctx.lineWidth = .16;
  for (let i=0;i<24;i++) {
    const a = turn*i/24;
    ctx.strokeStyle = i%3===0 ? '#ffaeedcb' : i%3===1 ? '#9cffffaf' : '#fcdeffad';
    ctx.globalAlpha = .67+.30*Math.sin(a*3+time*1.3+pulse*.5);
    arc(ctx,x,z,3.12,a,a+.215);
  }
  ctx.globalAlpha = 1;
}

function sunlight(ctx: Canvas, time: number) {
  // The window grid casts long, softly fading stripes across the upper aisles.
  ctx.save();
  ctx.transform(1,0,-.39+.015*Math.sin(time*.36),1,0,0);
  const glow = ctx.createLinearGradient(0,0,0,17);
  glow.addColorStop(0,'#fffbd56b');
  glow.addColorStop(1,'#fffdcc00');
  ctx.fillStyle = glow;
  for (let x=0;x<36;x+=3.4) {
    ctx.fillRect(x,0,2.81,4.7);
    ctx.fillRect(x,5.03,2.81,12);
  }
  ctx.restore();
  ctx.lineWidth = .055;
  ctx.strokeStyle = '#598e714d';
  ctx.beginPath();
  ctx.roundRect(11.84,1.1,4.32,15.58,.29);
  ctx.stroke();
  for (const x of [3.9,24.1]) {
    ctx.save();
    ctx.translate(x,17.72);
    ctx.rotate(x<14 ? -.27 : .27);
    ctx.strokeStyle = '#49895e56';
    ctx.lineWidth = .085;
    arc(ctx,0,0,1.28);
    ctx.lineWidth = .036;
    arc(ctx,0,0,1.428);
    ctx.lineWidth = .11;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-.91,-.58);
    ctx.lineTo(-.62,-.58);
    ctx.lineTo(-.42,.29);
    ctx.lineTo(.58,.29);
    ctx.lineTo(.79,-.32);
    ctx.lineTo(-.54,-.32);
    ctx.stroke();
    for(const s of [-1,1]) arc(ctx,.07+s*.4,.58,.091);
    ctx.restore();
  }
}

function festivalPaving(ctx: Canvas, night: boolean, time: number) {
  const gold = night ? '#ffc67568' : '#ffdbbe83';
  ctx.fillStyle = gold;
  ctx.strokeStyle = gold;
  ctx.lineWidth = .042;
  for (const side of [-1,1]) {
    const x = 14+side*9.77;
    const z = 18.52;
    flower(ctx,x,z,1.17,night ? 8 : 5);
    arc(ctx,x,z,1.314);
    arc(ctx,x,z,1.415);
    for (let i=0;i<7;i++) flower(ctx,14+side*(12.97+.31*Math.cos(i*1.45)),3+i*2.37,.26,night ? 8 : 5);
  }
  if (!night) {
    for(const {x,z} of SAKURA_PLANTERS) {
      wash(ctx,x,z,3.44,3.44,'#ff9fa9a3');
      for(let i=0;i<12;i++) {
        const a = turn*i/12;
        flower(ctx,x+1.8*Math.cos(a),z+1.8*Math.sin(a),i%2 ? .129 : .235,5);
      }
    }
    return;
  }
  wash(ctx,NIGHT_PLANTERS[0].x,NIGHT_PLANTERS[0].z,3.55,3.55,'#ffaf497d');
  for (let i=0;i<26;i++) {
    const x = 1+(i*4.43+time*.12)%26;
    const z = 1+(i*7.62)%20+.32*Math.sin(i+time*.79);
    ctx.globalAlpha = .49+.4*Math.sin(time*1.55+i);
    wash(ctx,x,z,.224,.224,'#ffac45bc');
    ctx.fillStyle = '#fff39e';
    ctx.beginPath();
    ctx.arc(x,z,.039,0,turn);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Keep the stage lighting below stock, blasts, pads and characters.
export function atmosphere(ctx: Canvas, arena: Arena, time: number) {
  ctx.save();
  ctx.scale(1,SCENE_TILT);
  ctx.beginPath();
  ctx.rect(0,0,WIDTH,DEPTH);
  ctx.clip();
  const night = arena.id==='night-market', concert = arena.id==='seoul-pop-market';
  if (concert) concertFloor(ctx,time);
  else if (arena.id==='supermarket') sunlight(ctx,time);
  else festivalPaving(ctx,night,time);

  for (const {x,z,w,d} of arena.obstacles) {
    wash(ctx,x,z,w*.78,d*1.18,'#37163f69');
  }
  for (const {x,z,w,d} of arena.shelves) {
    if (arena.id==='supermarket') continue;
    for(const s of [-1,1]) {
      const color = concert ? (s===1 ? '#fb8bedb0' : '#abfffea3') : night ? '#ffac3787' : '#ffb3446b';
      wash(ctx,x+s*(w/2-.14),z+d*.47,1.62,1.66,color);
    }
  }
  ctx.restore();
}

function lanternGlow(ctx: Canvas, time: number, offset: number, night: boolean) {
  const radius = (night ? .66 : .43)+.035*Math.sin(time*2+offset);
  wash(ctx,0,0,radius,radius,night ? '#ffb333bd' : '#ffbc474c');
  wash(ctx,0,0,.234,.25,night ? '#ffffb3cf' : '#fff5b17f');
}

// Small curls on the food counter, below the sign and clear of the pickups.
function steam(ctx: Canvas, time: number) {
  const opacity = ctx.globalAlpha;
  ctx.save();
  ctx.lineCap = 'round';
  for(let i=-1;i<=1;i++) {
    const t = (time*.54+i*.27+1)%1;
    const x = i*.16+.05*Math.sin(time*2.1+i);
    const y = -.45*t;
    ctx.globalAlpha = opacity*.69*Math.sin(Math.PI*t);
    ctx.strokeStyle = '#fffcee';
    ctx.lineWidth = .028+t*.031;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.bezierCurveTo(x+.156,y-.124,x-.119,y-.218,x+.02,y-.342);
    ctx.stroke();
  }
  ctx.restore();
}

// Anchored to the painted backdrop, above the floor and behind every fixture.
export function skyline(ctx: Canvas, stage: Arena['id'], time: number) {
  ctx.save();
  if (stage==='night-market') {
    // Broken horizontal reflections ripple in the narrow band of water.
    ctx.lineCap='round';
    for (let i=0;i<53;i++) {
      const phase = time*2.2+i*2.37;
      const x = 3+((i*7.77)%22)+.09*Math.sin(phase);
      const y = -1.86+(i%7)*.146;
      ctx.strokeStyle = i%3 ? '#ffe3a9' : '#a1caff';
      ctx.globalAlpha = .08+.42*(.5+.5*Math.sin(phase))**3;
      ctx.lineWidth = .024;
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+.16+.095*Math.cos(phase),y); ctx.stroke();
    }
  } else if (stage==='japanese-market') {
    wash(ctx,9.7,-3.31,5.8,3.04,'#ffe4a764');
    for (let i=0;i<15;i++) {
      const phase = time*.157 + i*.39;
      const t = phase%1;
      const x = (i*7.61+1.84*t+.27*Math.sin(phase*13))%WIDTH;
      ctx.globalAlpha = Math.sin(Math.PI*t);
      ctx.fillStyle = i%2 ? '#fff3ee' : '#ffa6c4';
      ctx.beginPath();
      ctx.ellipse(x,t*5.5-4,.104,.048,phase*18,0,turn); ctx.fill();
    }
  } else if (stage==='supermarket') {
    // A moving reflection across the shop windows.
    ctx.beginPath();
    ctx.rect(.56,-2.12,WIDTH-1.12,1.87); ctx.clip();
    ctx.transform(1,0,-.54,1,0,0);
    const x = time*3.1%37-5;
    ctx.fillStyle = '#fffce24d';
    ctx.fillRect(x,-2.12,.67,1.87);
    ctx.fillRect(x+.86,-2.12,.159,1.87);
  } else {
    const beat = time*MATCH_MUSIC_BPM/60;
    for (let i=-3;i<=3;i++) {
      const pulse = .5+.5*Math.cos(Math.PI*beat+i);
      wash(ctx,14+i*.99,-2.34+.055*i*i,.35+pulse*.31,.37,i%2 ? '#90faff9c' : '#ffaad399');
    }
  }
  ctx.restore();
}

export function stallLights(ctx: Canvas, stage: Arena['id'], index: number,
  x: number, base: number, w: number, h: number, time: number, reduced: boolean, sale: boolean) {
  const night = stage==='night-market', japan = stage==='japanese-market', pop = stage==='seoul-pop-market';
  ctx.save();
  ctx.translate(x,base);
  if (night || japan) {
    for (const side of [-1,1]) {
      ctx.save();
      ctx.translate(side*w*.433,-h*.483);
      lanternGlow(ctx,time,side+x,night);
      ctx.restore();
    }
  }
  const hot = night ? [0,3,4] : japan ? [1,3,4] : pop ? [0,2] : [2];
  if (!reduced && hot.includes(index)) {
    ctx.save();
    ctx.translate(w*(japan && index===3 ? .137 : -.145),-h*.293);
    steam(ctx,time+index);
    ctx.restore();
  }
  if (sale || pop) {
    for (let i=0;i<11;i++) {
      const px = w*(i-5)*.08;
      const py = sale ? -.12 : -h*.537;
      const phase = sale ? time*9-i*1.2 : time*MATCH_MUSIC_BPM/60*Math.PI+i*.83;
      ctx.save();
      ctx.globalAlpha *= .58+.39*Math.cos(phase);
      wash(ctx,px,py,.23,.23,sale ? '#ffbf29dd' : '#ffb8eaaf');
      ctx.fillStyle = sale ? '#ffffbc' : '#ffeffa';
      ctx.beginPath(); ctx.arc(px,py,sale ? .058 : .042,0,turn); ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}
