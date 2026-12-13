import { SCENE_TILT as tilt } from './art.ts';

type Canvas = CanvasRenderingContext2D;
type Source = { x: number; z: number; type: number };
type Flight = Source & { at: number };
const turn = Math.PI*2;
const duration = .29;

// Server carts are grouped by product, so loaves already in the basket can
// change slot when an apple is added. Match by type, including duplicates.
export function basketMotion() {
  let previous: readonly number[] | undefined;
  let flights: (Flight | undefined)[] = [];
  let landedAt = -Infinity;
  return {
    reset() { previous = undefined; flights = []; landedAt = -Infinity; },
    update(items: readonly number[], sources: Source[], x: number, z: number, time: number) {
      if (previous === items) return;
      const old = previous;
      previous = items;
      if (!old || items.length < old.length) {
        flights = [];
        landedAt = -Infinity;
        return;
      }
      const used = new Set<number>();
      flights = items.map(type => {
        const prior = old.findIndex((v,i) => v===type && !used.has(i));
        if (prior>=0) {
          used.add(prior);
          return flights[prior];
        }
        let best = -1, distance = 1.65;
        sources.forEach((item,i)=>{
          if (item.type!==type) return;
          const d = Math.hypot(item.x-x,item.z-z);
          if (d<distance) { best=i; distance=d; }
        });
        // When a packet spans a larger correction, just bounce the basket.
        if (best<0) { landedAt = time; return; }
        landedAt = time+duration;
        return { ...sources.splice(best,1)[0], at:time };
      });
    },
    landing(time:number) { return time-landedAt; },
    position(index:number, x:number, y:number, size:number, time:number, behind:boolean) {
      const from = flights[index];
      if (!from) return;
      const t = Math.max(0,(time-from.at)/duration);
      if (t>=1) return;
      const blend = t*t*(3-2*t);
      const arc = Math.sin(Math.PI*t);
      // Looking up the aisle puts the basket behind the driver. Arc the
      // product around the nearer shoulder so it remains visible in flight.
      const side = from.x<x ? -1 : 1;
      return {
        x: from.x + (x-from.x)*blend + (behind ? side*arc*.94 : 0),
        y: (from.z*tilt-.1)*(1-blend)+y*blend-arc*.79,
        size: size+(.68-size)*(1-blend)+.12*arc,
        t,
      };
    },
  };
}

function sparkle(ctx: Canvas, x: number, y: number, r: number) {
  ctx.beginPath();
  for(let i=0;i<8;i++){
    const a=i*turn/8, length = i%2 ? r*.32 : r;
    ctx.lineTo(x+Math.cos(a)*length,y+Math.sin(a)*length*1.24);
  }
  ctx.closePath();
  ctx.fill();
}

export function pickupStars(ctx: Canvas, x: number, y: number, age: number) {
  if (age<0 || age>=.39) return;
  const t=age/.39;
  ctx.save();
  ctx.globalAlpha *= 1-t*t;
  for(let i=0;i<7;i++){
    const angle = Math.PI*(1.05+i*.15);
    const distance = .33+(.53+i%2*.22)*(1-(1-t)**3);
    ctx.fillStyle = i%2 ? '#ffc332' : '#ffffd4';
    sparkle(ctx,x+Math.cos(angle)*distance,y+Math.sin(angle)*distance+.29*t*t,.127*(1-t*.73));
  }
  ctx.restore();
}

export function sprint(ctx: Canvas, x: number, y: number, dx: number, dz: number, age: number) {
  ctx.save();
  ctx.translate(x,y-.18);
  ctx.rotate(Math.atan2(dz*tilt,dx));
  const t = Math.min(1,age/.29);
  ctx.globalAlpha *= .92*(1-t*t);
  for(const side of [-1,1]) {
    for(let n=0;n<3;n++){
      const length = .61+.27*n+.36*Math.sin(t*Math.PI);
      const back = -.42-.23*n-t*.62;
      const spread = side*(.28+.165*n+.24*t);
      ctx.fillStyle = n===1 ? '#ffc341' : '#fffbe1';
      ctx.beginPath();
      ctx.moveTo(back-length,spread*1.34);
      ctx.quadraticCurveTo(back,spread*1.12,back+.49,spread*.65);
      ctx.quadraticCurveTo(back+.18,spread*1.42,back-length,spread*1.34);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function scanSweep(ctx: Canvas, x: number, y: number, progress: number) {
  const line = (progress-.5)*.94;
  ctx.save();
  ctx.translate(x,y);
  ctx.beginPath(); ctx.roundRect(-1.49,-.52,2.98,1.04,.18); ctx.clip();
  const glow = ctx.createLinearGradient(0,line-.35,0,line+.08);
  glow.addColorStop(0,'#fffbb300'); glow.addColorStop(.8,'#fffdd9b8'); glow.addColorStop(1,'#fffbd900');
  ctx.fillStyle = glow;
  ctx.fillRect(-1.5,line-.35,3,.43);
  ctx.fillStyle='#ffffed';
  ctx.fillRect(-1.5,line-.03,3,.06);
  ctx.restore();
}

const confetti = ['#ff786b','#ffda45','#fffce3','#53ebce','#fc9ade'];
export function checkoutParty(ctx: Canvas, x: number, y: number, age: number) {
  if (age<0 || age>=.94) return;
  const t = age/.94;
  ctx.save();
  ctx.globalAlpha *= Math.min(1,(1-t)*3);
  for(let i=0;i<24;i++){
    const side = i%2 ? -1 : 1;
    const lift = 1.07+.23*(i*7%6);
    const air = t*(1-t)*4;
    ctx.save();
    ctx.translate(x+side*(.89+t*(.18+.145*(i%8))),y-lift*air+.52*t);
    ctx.rotate(i+side*t*8.1);
    ctx.fillStyle = confetti[i%confetti.length];
    if(i%4<2) sparkle(ctx,0,0,.089);
    else ctx.fillRect(-.047,-.096,.094,.194*Math.cos(i+t*12));
    ctx.restore();
  }
  ctx.restore();
}

// Show only the local player's confirmed score delta, including any bonuses.
export function points(ctx: Canvas, x: number, y: number, amount: number, age: number, reduced: boolean) {
  if (age<0 || age>=1.14) return;
  const t=Math.min(1,age/.24);
  ctx.save();
  ctx.translate(x,y-(reduced ? 0 : .45*age));
  if(!reduced) {
    const size = .64+.36*t+.29*Math.sin(t*Math.PI);
    ctx.scale(size,size);
    ctx.globalAlpha = Math.min(1,(1.14-age)*4);
  }
  ctx.font='900 .46px "Outfit Variable", system-ui';
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.strokeStyle='#185538'; ctx.lineWidth=.125; ctx.lineJoin='round';
  ctx.strokeText('+'+amount,0,0);
  ctx.fillStyle='#ffed71'; ctx.fillText('+'+amount,0,0);
  ctx.restore();
}
