import type { CHARACTERS } from '../shared/characters.ts';

type Portrait = typeof CHARACTERS[number]['portrait'];
type Canvas = CanvasRenderingContext2D;
type Oval = [number,number,number,number,number?];

function oval(ctx: Canvas, x: number, y: number, w: number, h: number, color: string) {
  ctx.beginPath(); ctx.ellipse(x,y,w,h,0,0,Math.PI*2);
  ctx.fillStyle=color; ctx.fill();
}

function icicle(ctx: Canvas, x: number, y: number, length: number) {
  ctx.save(); ctx.translate(x,y); ctx.scale(length,length);
  ctx.beginPath(); ctx.moveTo(-.32,0); ctx.lineTo(0,1); ctx.lineTo(.32,0);
  ctx.fillStyle='#78ddff'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-.28,0); ctx.lineTo(0,.83); ctx.lineTo(0,0);
  ctx.fillStyle='white'; ctx.fill();
  oval(ctx,0,0,.36,.15,'#e2ffff');
  ctx.restore();
}

export function frostyDetails(ctx: Canvas, id: Portrait, width: number, view: number, mouth?: Oval) {
  ctx.save();
  ctx.globalCompositeOperation='source-atop';
  const frost=ctx.createLinearGradient(0,0,0,25);
  frost.addColorStop(0,'#fff'); frost.addColorStop(.42,'#8bddff'); frost.addColorStop(1,'#bef5ff00');
  ctx.fillStyle=frost; ctx.fillRect(0,0,width,65);
  ctx.restore();
  if (id==='bunny') {
    // The ears hang below the cheeks. Tint just the rounded ends.
    const tips = [[30,219],[35],[50]][view];
    for (const x of tips) {
      const y = [214,211,218][view];
      ctx.save(); ctx.globalCompositeOperation='source-atop';
      const rim = ctx.createLinearGradient(0,y-36,0,y+4);
      rim.addColorStop(0,'#83eeff00'); rim.addColorStop(.7,'#75deff'); rim.addColorStop(1,'white');
      ctx.beginPath(); ctx.ellipse(x,y-17,31,28,0,0,Math.PI*2);
      ctx.fillStyle=rim; ctx.fill(); ctx.restore();
      icicle(ctx,x,y,20); icicle(ctx,x+12,y-3,12);
    }
  }
  if (!mouth) return;
  const [x,y,w,h]=mouth;
  if (id==='duckling') {
    icicle(ctx,x+w*.55,y+h*.36,15);
    icicle(ctx,x+w*.22,y+h*.49,9);
  }
  if (id==='cat') {
    for (const sign of view===0 ? [-1,1] : [-1]) {
      const start=x+sign*(view===2?42:51), end=start+sign*39;
      ctx.lineCap='round';
      for (let j=0;j<3;j++) {
        ctx.beginPath(); ctx.moveTo(start,y-18+j*7); ctx.lineTo(end,y-28+j*15);
        ctx.lineWidth=5; ctx.strokeStyle='#3589ab'; ctx.stroke();
        ctx.lineWidth=3; ctx.strokeStyle='#e2ffff'; ctx.stroke();
      }
      icicle(ctx,end,y+2,13);
    }
  }
}

export function coldEye(ctx: Canvas, [x,y,rx,ry,angle=0]: Oval, id: Portrait, far: boolean, fur?: string) {
  if (id==='capybara') return;
  ctx.save(); ctx.translate(x,y); ctx.rotate(angle); ctx.scale(far?-rx:rx,ry);
  ctx.lineCap='round'; ctx.lineJoin='round';
  const ink='#332334';
  if (id==='red-panda'||id==='shih-tzu') {
    const blend=ctx.createRadialGradient(0,0,.85,0,0,1.55);
    blend.addColorStop(0,fur!); blend.addColorStop(.45,fur!); blend.addColorStop(1,fur+'00');
    ctx.fillStyle=blend; ctx.fillRect(-1.6,-1.6,3.2,3.2);
    ctx.strokeStyle=ink; ctx.lineWidth=.32;
    ctx.beginPath(); ctx.moveTo(-.78,-.56); ctx.lineTo(.73,.13); ctx.lineTo(-.8,.48); ctx.stroke();
    ctx.lineWidth=.18; ctx.beginPath(); ctx.moveTo(-.8,.04); ctx.lineTo(.5,.13); ctx.stroke();
  } else if (id==='bunny') {
    oval(ctx,-.39,.59,.58,.26,'#84dcfff2');
    oval(ctx,-.63,.55,.23,.09,'white');
    oval(ctx,-.86,.92,.21,.33,'#65cffa');
    oval(ctx,-.92,.84,.09,.14,'white');
  } else {
    const wide=id==='turtle'||id==='cat';
    oval(ctx,0,0,1.08,1.06,ink);
    oval(ctx,0,0,.98,.94,'#f5feff');
    const shift=id==='penguin' ? (far?-.27:.27) : .03;
    oval(ctx,shift,-.04,wide ? .37 : .49,id==='cat' ? .7 : .52,ink);
    oval(ctx,shift-.13,-.25,.14,.14,'white');
    if (id==='penguin'||id==='turtle') {
      ctx.lineWidth=.16; ctx.strokeStyle=ink;
      ctx.beginPath(); ctx.moveTo(-.63,-1.19); ctx.quadraticCurveTo(.03,-1.55,.59,far?-1.16:-1.54); ctx.stroke();
    }
  }
  ctx.restore();
}
