import { SCENE_TILT as tilt } from './art.ts';
import { BLAST_RADIUS, PowerKind } from '../shared/powerups.ts';

type Canvas = CanvasRenderingContext2D;
const turn = Math.PI*2;
const colors: Record<PowerKind,string> = {
  [PowerKind.Speed]: '#a4fd4c', [PowerKind.Shield]: '#5cffe0', [PowerKind.Spill]: '#ff567b',
  [PowerKind.Thunder]: '#bc80ff', [PowerKind.Chicken]: '#ffb642', [PowerKind.Ice]: '#71d5ff',
};

export function glint(ctx:Canvas, x:number, y:number, size:number, color='#ffffef') {
  ctx.beginPath();
  ctx.moveTo(x,y-size);
  ctx.quadraticCurveTo(x+size*.11,y-size*.13,x+size*.76,y);
  ctx.quadraticCurveTo(x+size*.11,y+size*.13,x,y+size);
  ctx.quadraticCurveTo(x-size*.11,y+size*.13,x-size*.76,y);
  ctx.quadraticCurveTo(x-size*.11,y-size*.13,x,y-size);
  ctx.fillStyle=color;
  ctx.fill();
}

// Raised enamel bases separate power-ups from ordinary shelf goods.
export function itemLight(ctx:Canvas, x:number, y:number, kind:PowerKind, time:number, reduced:boolean) {
  const color=colors[kind];
  ctx.save();
  ctx.translate(x,y);
  const halo=ctx.createRadialGradient(0,-.44,.1,0,-.44,.93);
  halo.addColorStop(0,color+'a2'); halo.addColorStop(1,color+'00');
  ctx.fillStyle=halo; ctx.fillRect(-1,-1.4,2,2);
  ctx.save();
  ctx.scale(1,tilt);
  ctx.beginPath(); ctx.arc(0,0,.56,0,turn);
  ctx.fillStyle='#22194399'; ctx.fill();
  ctx.lineWidth=.076; ctx.strokeStyle=color; ctx.stroke();
  ctx.lineWidth=.036; ctx.strokeStyle='#fffef1'; ctx.stroke();
  if (!reduced) {
    ctx.lineCap='round';
    ctx.lineWidth=.055;
    for(let i=0;i<3;i++) {
      const start=time*1.65+i*turn/3;
      ctx.beginPath(); ctx.arc(0,0,.68,start,start+.68); ctx.stroke();
    }
  }
  ctx.restore();
  if (!reduced) for(let i=0;i<4;i++) {
    const t=(time*.78+i*.25)%1;
    const px=(i%2 ? 1 : -1)*(.49+.15*Math.sin(t*5+i));
    glint(ctx,px,-.12-1.18*t,(.067+.044*(i%2))*Math.sin(t*Math.PI),i<2 ? color : '#ffffff');
  }
  ctx.restore();
}

export function fuseRing(ctx:Canvas, x:number, y:number, remaining:number, pulse:number) {
  ctx.save();
  ctx.translate(x,y); ctx.scale(1,tilt);
  // Never extend the danger zone past the actual radius.
  ctx.lineWidth=.10;
  ctx.beginPath();
  ctx.arc(0,0,BLAST_RADIUS-.12,-Math.PI/2,-Math.PI/2+turn*remaining);
  ctx.strokeStyle='#fff4bc';ctx.stroke();
  ctx.fillStyle='#a91653';
  for(let i=0;i<12;i++){
    ctx.rotate(turn/12);
    ctx.beginPath();ctx.moveTo(-.13,BLAST_RADIUS-.22);ctx.lineTo(.13,BLAST_RADIUS-.22);
    ctx.lineTo(0,BLAST_RADIUS-.44-.15*pulse);ctx.fill();
  }
  ctx.restore();
}

export function spillBurst(ctx:Canvas, x:number, y:number, age:number) {
  ctx.save();ctx.translate(x,y);
  ctx.globalAlpha=(1-age)**.75;
  const reach=1-(1-age)**3;
  for(let i=0;i<14;i++) {
    const a=turn*i/14;
    const r=reach*BLAST_RADIUS*(i%2 ? .68 : .93);
    const px=Math.cos(a)*r, py=Math.sin(a)*r*tilt-Math.sin(age*Math.PI)*(.6+(i%3)*.38);
    const size=(.16+i%3*.052)*(1-age*.7);
    ctx.beginPath();ctx.arc(px,py,size,0,turn);
    ctx.fillStyle=i%2 ? '#ff6388' : '#ffaf42';ctx.fill();
    ctx.strokeStyle='#fff1c1';ctx.lineWidth=.038;ctx.stroke();
    glint(ctx,px-size*.3,py-size*.35,size*.43);
  }
  ctx.restore();
}

// A fan of mint tiles breaks off the dome when a hit consumes it.
export function shieldFacets(ctx:Canvas, radius:number, ry:number, age:number, breaking:boolean) {
  const t=Math.min(1,age/.48);
  ctx.save();
  ctx.lineWidth=.026;
  for(let i=0;i<16;i++){
    const angle=turn*i/16;
    const reach=breaking ? 1+t*.67 : .87;
    const x=Math.cos(angle)*radius*reach;
    const y=Math.sin(angle)*ry*reach+(breaking ? t*t*.65 : 0);
    const pulse=(1+Math.cos(angle*2-age*3))*.5;
    ctx.globalAlpha=breaking ? 1-t : .12+.34*pulse+.5*(1-t);
    ctx.save();ctx.translate(x,y);ctx.rotate(angle+(breaking ? t*4 : 0));
    ctx.beginPath();
    for(let j=0;j<6;j++) ctx.lineTo(.14*Math.cos(turn*j/6),.20*Math.sin(turn*j/6));
    ctx.closePath();ctx.fillStyle=breaking ? '#75fff3' : '#43efda85';ctx.fill();
    ctx.strokeStyle='#ecffff';ctx.stroke();ctx.restore();
    if (i%3===0) glint(ctx,x*1.15,y*1.15,.08+.095*pulse);
  }
  ctx.restore();
}
