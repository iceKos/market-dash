import { coldEye, frostyDetails } from './frost-face.ts';
import { CHARACTERS } from '../shared/characters.ts';
import type { Atlas } from './sprites.ts';

type Canvas = CanvasRenderingContext2D;
type Oval = [x:number, y:number, rx:number, ry:number, angle?:number];
type Face = { eyes:Oval[]; mouth?:Oval };
type Expression = {
  fur?:string;
  lip:'wobble'|'gasp'|'frown'|'bill'|'keep';
  views:[Face,Face,Face];
};

// Positions in the trimmed idle frame, in units of 1/300 of body height.
// The far eye is narrower in three-quarter view and absent in profile.
const height = 300;
const expressions:Record<typeof CHARACTERS[number]['portrait'],Expression> = {
  turtle:{fur:'#e5ea97',lip:'wobble',views:[
    {eyes:[[72,107,23,23],[155,107,23,23]],mouth:[115,140,21,19]},
    {eyes:[[152,105,22,22],[206,98,7,14,-.32]],mouth:[193,139,14,19,.12]},
    {eyes:[[193,104,16,22,-.12]],mouth:[220,138,6,17,.12]},
  ]},
  'red-panda':{fur:'#ffe3c2',lip:'gasp',views:[
    {eyes:[[85,82,19,18],[157,82,19,18]],mouth:[122,123,24,17]},
    {eyes:[[191,82,19,18],[239,77,10,15,-.41]],mouth:[225,121,16,17,.13]},
    {eyes:[[236,80,13,17,-.23]],mouth:[261,120,8,15,-.1]},
  ]},
  raccoon:{lip:'keep',views:[
    {eyes:[[72,95,19,18],[142,95,19,18]]},
    {eyes:[[174,94,19,18],[231,89,12,16,-.32]]},
    {eyes:[[233,91,14,18]]},
  ]},
  penguin:{fur:'#fff0e3',lip:'bill',views:[
    {eyes:[[77,94,19,18],[161,94,19,18]],mouth:[120,108,24,18]},
    {eyes:[[125,94,19,18],[191,82,11,14,-.3]],mouth:[170,102,20,17,-.22]},
    {eyes:[[162,94,16,17]],mouth:[193,102,14,12,.04]},
  ]},
  duckling:{fur:'#ffdf80',lip:'bill',views:[
    {eyes:[[69,106,21,20],[155,105,21,20]],mouth:[114,131,32,21]},
    {eyes:[[113,108,22,21],[181,92,11,17,-.31]],mouth:[164,125,29,20,-.31]},
    {eyes:[[161,108,17,21,-.15]],mouth:[199,122,21,14,-.06]},
  ]},
  bunny:{fur:'#ffe6d9',lip:'frown',views:[
    {eyes:[[89,99,22,21],[174,98,22,21]],mouth:[133,135,23,18]},
    {eyes:[[162,102,23,21],[226,91,10,17,-.38]],mouth:[211,132,17,18,-.04]},
    {eyes:[[199,94,16,20,-.18]],mouth:[227,130,6,14]},
  ]},
  'shih-tzu':{fur:'#f8dfc4',lip:'wobble',views:[
    {eyes:[[92,112,19,17],[165,112,19,17]],mouth:[131,149,20,15]},
    {eyes:[[152,111,19,18],[213,105,12,16,-.17]],mouth:[195,146,17,15,.08]},
    {eyes:[[190,106,14,16,-.14]],mouth:[224,140,9,13]},
  ]},
  cat:{fur:'#ffead8',lip:'gasp',views:[
    {eyes:[[89,101,25,23],[178,101,25,23]],mouth:[134,144,21,15]},
    {eyes:[[131,100,25,23],[204,97,16,23,-.23]],mouth:[175,143,17,15,.12]},
    {eyes:[[186,96,17,22,-.24]],mouth:[215,141,8,14,.11]},
  ]},
  capybara:{lip:'keep',views:[
    {eyes:[[57,81,18,16],[174,81,18,16]]},
    {eyes:[[118,81,21,16,-.22]]},
    {eyes:[[154,81,18,15,-.23]]},
  ]},
};

function spiral(ctx:Canvas, [x,y,rx,ry,angle=0]:Oval, reverse:boolean) {
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(rx,ry);
  const white=ctx.createRadialGradient(-.22,-.25,.12,0,0,1);
  white.addColorStop(0,'#fffef9');white.addColorStop(.72,'#fff5e5');white.addColorStop(1,'#e3bcad');
  ctx.fillStyle=white;ctx.strokeStyle='#522f30';ctx.lineWidth=.13;
  ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.stroke();
  if (reverse) ctx.scale(-1,1);
  ctx.beginPath();
  for(let i=0;i<=52;i++) {
    const a=i*.2,r=.015+i*.0146;
    ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);
  }
  ctx.lineWidth=.229;ctx.strokeStyle='#392335';ctx.lineCap='round';ctx.stroke();
  ctx.beginPath();ctx.ellipse(reverse ? .55 : -.55,-.62,.145,.107,reverse ? .6 : -.6,0,Math.PI*2);
  ctx.fillStyle='#fff';ctx.fill();
  ctx.restore();
}

function mouth(ctx:Canvas, [x,y,rx,ry,angle=0]:Oval, art:Expression, profile:boolean, teeth=false, chatter=false) {
  if (!art.fur) return;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(rx,ry);
  // Feather into the muzzle below the nose and preserve the silhouette.
  const bill=art.lip==='bill';
  ctx.globalCompositeOperation='source-atop';
  const c=art.fur;
  ctx.save();
  if (bill) ctx.scale(1,profile ? 2.55 : 1.5);
  const wash=ctx.createRadialGradient(0,0,.82,0,0,1.43);
  wash.addColorStop(0,c);wash.addColorStop(.52,c);wash.addColorStop(1,c+'00');
  ctx.fillStyle=wash;ctx.fillRect(-1.5,bill ? -1.45 : -1,3,3);
  ctx.restore();
  ctx.lineCap='round';ctx.lineJoin='round';
  if (chatter) ctx.translate(0,.16);
  if (bill) {
    if (profile) {
      // Close the gap between the two halves of the open side-view bill.
      ctx.globalCompositeOperation='destination-out';
      ctx.beginPath();ctx.moveTo(-.45,-1.6);
      ctx.quadraticCurveTo(.22,0,-.15,2.65);
      ctx.lineTo(1.6,2.65);ctx.lineTo(1.6,-1.6);ctx.fill();
      ctx.globalCompositeOperation='source-over';
      ctx.scale(1,.76);
    }
    const amber=ctx.createLinearGradient(0,-1,0,.7);
    amber.addColorStop(0,'#fff08a');amber.addColorStop(.32,'#ffbd2f');
    amber.addColorStop(.65,'#ff8a15');amber.addColorStop(1,'#d95713');
    ctx.fillStyle=amber;ctx.strokeStyle='#c16220';ctx.lineWidth=.065;
    ctx.beginPath();ctx.moveTo(-1,.08);
    ctx.bezierCurveTo(-.78,-.53,-.4,-1.02,0,-1.02);
    ctx.bezierCurveTo(.46,-1.02,.85,-.32,1,.08);
    ctx.quadraticCurveTo(.06,1.2,-1,.08);ctx.fill();ctx.stroke();
    ctx.strokeStyle='#83391b';ctx.lineWidth=.17;
    ctx.beginPath();ctx.moveTo(-.95,.1);ctx.quadraticCurveTo(0,-.36,.95,.1);ctx.stroke();
    ctx.beginPath();ctx.ellipse(-.21,-.68,.19,.091,-.4,0,Math.PI*2);
    ctx.fillStyle='#fff4b6';ctx.fill();
  } else if (teeth) {
    ctx.beginPath(); ctx.roundRect(-.84,-.39,1.68,chatter?1.14:.91,.38);
    ctx.fillStyle='#fffdf7'; ctx.fill(); ctx.strokeStyle='#542d38'; ctx.lineWidth=.17; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-.79,.09); ctx.lineTo(.79,.09);
    ctx.lineWidth=chatter ? .28 : .10; ctx.stroke();
    ctx.lineWidth=.055;
    for (const x of [-.36,.36]) {
      ctx.beginPath(); ctx.moveTo(x,-.35); ctx.lineTo(x,.44); ctx.stroke();
    }
  } else if (art.lip==='gasp') {
    ctx.fillStyle='#592429';ctx.beginPath();ctx.ellipse(0,.08,.52,.7,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#df7071';ctx.beginPath();ctx.ellipse(0,.46,.34,.22,0,0,Math.PI*2);ctx.fill();
  } else {
    ctx.beginPath();
    if (art.lip==='frown' || profile) {
      ctx.moveTo(-.71,.35);ctx.quadraticCurveTo(0,-.72,.71,.35);
    } else {
      ctx.moveTo(-.81,.16);ctx.bezierCurveTo(-.31,-.84,.28,.83,.81,-.14);
    }
    ctx.lineWidth=.31;ctx.strokeStyle='#663531';ctx.stroke();
  }
  ctx.restore();
}

// Build only the three face-bearing poses once. drawSprite applies the same
// pivot, mirroring and sway as the normal sheet. Never paint into that sheet.
const poses = {
  stun: new WeakMap<Atlas,Atlas>(),
  cold: new WeakMap<Atlas,Atlas>(),
  chatter: new WeakMap<Atlas,Atlas>(),
};
export function statusPose(atlas:Atlas, character:number, view:number, state:keyof typeof poses) {
  const cache=poses[state];
  if (view>=3 || !atlas.frames[view]?.h) return atlas;
  const cached=cache.get(atlas);
  if (cached) return cached;
  const id=CHARACTERS[character].portrait;
  const art=expressions[id];
  const source=document.createElement('canvas');
  let width=0;
  const frames=atlas.frames.slice(0,3).map(frame=>{
    const w=Math.round(frame.w*height/frame.h);
    const result={...frame,x:width,y:0,w,h:height};
    width+=w+2;
    return result;
  });
  source.width=width;source.height=height;
  const ctx=source.getContext('2d')!;
  frames.forEach((frame,i)=>{
    const {x,y,w,h}=atlas.frames[i], face=art.views[i];
    ctx.save();ctx.translate(frame.x,0);
    ctx.beginPath();ctx.rect(0,0,frame.w,height);ctx.clip();
    ctx.drawImage(atlas.source,x,y,w,h,0,0,frame.w,height);
    const cold=state!=='stun';
    const teeth=cold && (id==='red-panda'||id==='shih-tzu');
    if (face.mouth) mouth(ctx,face.mouth,art,i===2,teeth,state==='chatter');
    if (cold) frostyDetails(ctx,id,frame.w,i,face.mouth);
    face.eyes.forEach((eye,index)=>{
      if (cold) coldEye(ctx,eye,id,index===1,art.fur);
      else spiral(ctx,eye,index===1);
    });
    ctx.restore();
  });
  const pose={source,frames,ready:atlas.ready};
  cache.set(atlas,pose);
  return pose;
}

export function coldPose(atlas:Atlas, character:number, view:number, age:number, reduced:boolean) {
  const id=CHARACTERS[character].portrait;
  const chatters=id==='turtle'||id==='red-panda'||id==='duckling'||id==='shih-tzu';
  return statusPose(atlas,character,view,!reduced && chatters && Math.sin(age*52)>0 ? 'chatter' : 'cold');
}
