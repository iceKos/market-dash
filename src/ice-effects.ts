const TAU = 2 * Math.PI;

function facet(ctx: CanvasRenderingContext2D, points: readonly number[], color: string | CanvasGradient) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function snowflake(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.strokeStyle = '#efffff';
  ctx.lineWidth = radius * .15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = i * TAU / 6;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx * radius, y + dy * radius);
    ctx.moveTo(x + (dx * .49 - dy * .26) * radius, y + (dy * .49 + dx * .26) * radius);
    ctx.lineTo(x + dx * radius * .71, y + dy * radius * .71);
    ctx.lineTo(x + (dx * .49 + dy * .26) * radius, y + (dy * .49 - dx * .26) * radius);
  }
  ctx.stroke();
}

type Canvas = CanvasRenderingContext2D;
const clamp = (t: number) => Math.max(0, Math.min(1,t));

function halo(ctx:Canvas, x:number, y:number, r:number, color:string) {
  const light=ctx.createRadialGradient(x,y,0,x,y,r);
  light.addColorStop(0,color); light.addColorStop(1,'#62efff00');
  ctx.fillStyle=light; ctx.fillRect(x-r,y-r,2*r,2*r);
}

function gem(ctx:Canvas, x:number, y:number, size:number, rotation:number) {
  ctx.save(); ctx.translate(x,y); ctx.rotate(rotation); ctx.scale(size,size);
  facet(ctx,[-.45,0,0,-1,.41,.1,.06,.58],'#258fdb');
  facet(ctx,[-.45,0,0,-1,0,.02,.06,.58],'#b2fcff');
  facet(ctx,[0,-1,.41,.1,0,.02],'#4edaff');
  facet(ctx,[-.45,0,0,-1,-.15,-.05],'white');
  ctx.restore();
}

// Shards have different speeds and a short ballistic arc. No per-frame randomness.
function shatter(ctx:Canvas, progress:number, count:number) {
  if (progress<0 || progress>=1) return;
  ctx.save();
  ctx.globalAlpha*=1-progress**2;
  const t=progress;
  halo(ctx,0,0,1.24*(1-t),'#eaffffed');
  for (let i=0;i<count;i++) {
    const a=i*2.4, r=.31+(.65+(i%5)*.22)*t;
    const x=Math.cos(a)*r, y=Math.sin(a)*r*.76-.87*t+1.28*t*t;
    if (i%4) gem(ctx,x,y,(.09+(i%3)*.062)*(1-t*.56),a+t*(3+i%5));
    else snowflake(ctx,x,y,.095*(1-t*.6));
  }
  ctx.restore();
}

function fracture(ctx:Canvas, progress:number) {
  if (progress<=0) return;
  ctx.save();
  ctx.lineJoin='round'; ctx.lineCap='round';
  for (let i=0;i<5;i++) {
    const t=clamp(progress*2.2-i*.28);
    if (!t) continue;
    ctx.save(); ctx.rotate(i*TAU/5+.18);
    ctx.beginPath(); ctx.moveTo(.56,0);
    ctx.lineTo(.56-.21*t,.05*t); ctx.lineTo(.56-.27*t,-.026*t);
    ctx.lineTo(.56-.51*t,.05*t);
    ctx.moveTo(.56-.21*t,.05*t); ctx.lineTo(.56-.24*t,.15*t); ctx.lineTo(.56-.33*t,.17*t);
    ctx.strokeStyle='#106bcaac'; ctx.lineWidth=.036; ctx.stroke();
    ctx.strokeStyle='#71ffff91'; ctx.lineWidth=.066; ctx.stroke();
    ctx.strokeStyle='white'; ctx.lineWidth=.012+.012*progress; ctx.stroke();
    ctx.restore();
  }
  halo(ctx,0,0,.52,'rgba(219,255,255,'+progress**4*.85+')');
  ctx.restore();
}

export function drawIceCoat(ctx:Canvas, x:number, y:number, height:number, age:number, left:number, reduced:boolean) {
  ctx.save(); ctx.translate(x,y); ctx.scale(height,height);
  const grow=reduced?1:clamp(age/.29);
  const cracking=reduced?0:clamp(1-left/.4);
  ctx.lineJoin='round'; ctx.lineCap='round';
  ctx.beginPath(); ctx.ellipse(0,.01,.65,.19,0,0,TAU);
  ctx.fillStyle='#0c87ce66'; ctx.fill();
  ctx.strokeStyle='#acfaff'; ctx.lineWidth=.019; ctx.stroke();
  ctx.save();
  // Clip the growing crystal to a jagged front, leaving the face window clear.
  const top=.14-1.41*grow;
  ctx.beginPath(); ctx.moveTo(-.8,.26);
  for (let i=0;i<=16;i++) ctx.lineTo(-.8+i*.1,top-(i%2)*.105);
  ctx.lineTo(.8,.26); ctx.clip();
  const glass=ctx.createLinearGradient(0,-1.12,0,.09);
  glass.addColorStop(0,'#cefaffd9'); glass.addColorStop(.23,'#6cdfff38');
  glass.addColorStop(.49,'#95faff21'); glass.addColorStop(.78,'#36b6ff73'); glass.addColorStop(1,'#1777ded4');
  facet(ctx,[-.56,-.06,-.59,-.82,-.38,-1.065,.27,-1.12,.55,-.94,.6,-.13,.32,.095,-.32,.09],glass);
  ctx.strokeStyle='#258fcd'; ctx.lineWidth=.05; ctx.stroke();
  ctx.strokeStyle='#dcffff'; ctx.lineWidth=.029; ctx.stroke();
  ctx.save(); ctx.clip();
  facet(ctx,[-.59,-.82,-.38,-1.065,.27,-1.12,.55,-.94,.31,-.92,-.39,-.86],'#c5ffffa6');
  facet(ctx,[-.59,-.82,-.39,-.86,-.45,-.19,-.56,-.06],'#75eaff8c');
  facet(ctx,[.55,-.94,.6,-.13,.32,.095,.44,-.24,.41,-.87],'#2688d988');
  facet(ctx,[-.56,-.06,-.45,-.19,-.11,-.08,.44,-.24,.6,-.13,.32,.095,-.32,.09],'#57ddfba6');
  facet(ctx,[-.32,.09,-.11,-.08,.44,-.24,.11,.04],'#b1f8ffad');
  facet(ctx,[-.58,-.8,-.41,-1.04,.24,-1.1,-.32,-.98],'#ffffffed');
  facet(ctx,[.26,-1.1,.54,-.94,.55,-.68,.46,-.9],'#ffffffdd');
  if (!reduced) {
    const shine=age*1.32-1.38;
    facet(ctx,[shine-.39,.2,shine+.22,-1.2,shine+.34,-1.2,shine-.24,.2],'#ffffff40');
    facet(ctx,[shine-.18,.2,shine+.4,-1.2,shine+.43,-1.2,shine-.15,.2],'#ffffff66');
  }
  ctx.translate(0,-.44); fracture(ctx,cracking);
  ctx.restore(); ctx.restore();
  for (let i=0;i<7;i++) {
    const a=TAU*i/7;
    const side=Math.cos(a);
    gem(ctx,.55*side,.093*Math.sin(a)-.026,(.09+.13*Math.abs(side)+.029*(i%2))*grow,.53*side);
  }
  if (!reduced) {
    for (let i=0;i<9;i++) {
      const a=TAU*i/9+age*.78;
      const r=.58+.12*Math.sin(age*5+i);
      snowflake(ctx,Math.cos(a)*r,-.52+Math.sin(a)*.61,.033+.023*Math.cos(i+age*6));
    }
  }
  ctx.restore();
}

export function breath(ctx:Canvas, x:number, y:number, h:number, side:number, age:number) {
  if (age<.21) return;
  const phase=((age-.21)/.62)%1;
  ctx.save(); ctx.translate(x,y); ctx.scale(h*side,h);
  ctx.globalAlpha*=.84*Math.sin(phase*Math.PI);
  for(let i=0;i<4;i++) {
    halo(ctx,.08+.39*phase+.043*i,-.19*phase+.043*Math.sin(i*2+age*6),.045+phase*.105,'#ffffffef');
  }
  ctx.restore();
}

export function thawBurst(ctx:Canvas, x:number, y:number, h:number, age:number) {
  ctx.save(); ctx.translate(x,y-.5*h); ctx.scale(h,h);
  shatter(ctx,age/.46,23);
  ctx.restore();
}

export function frostShield(ctx:Canvas, x:number, y:number, height:number, age:number) {
  if (age<0 || age>.56) return;
  ctx.save(); ctx.translate(x,y-height*.44); ctx.scale(height,height);
  if (age<.28) {
    const rim=ctx.createRadialGradient(0,0,.28,0,0,.79);
    rim.addColorStop(0,'#adfbff22'); rim.addColorStop(.76,'#70c9fba6'); rim.addColorStop(1,'#ddffffef');
    ctx.beginPath(); ctx.arc(0,0,.78,0,TAU); ctx.fillStyle=rim; ctx.fill();
    ctx.lineWidth=.036; ctx.strokeStyle='#ecffff'; ctx.stroke();
    ctx.scale(1.34,1.34); fracture(ctx,clamp(age/.23));
  } else shatter(ctx,(age-.28)/.28,17);
  ctx.restore();
}

export function icyWheels(ctx:Canvas, x:number, y:number, width:number) {
  ctx.save(); ctx.translate(x,y); ctx.scale(width,width);
  for (const sign of [-1,1]) {
    halo(ctx,sign*.31,-.06,.28,'#32cbfff2');
    for (let i=0;i<3;i++) gem(ctx,sign*(.21+.095*i),-.042,.15+.057*(i%2),sign*(i-.4)*.62);
  }
  ctx.restore();
}

type Track = {x:number; y:number; at:number};
export class FrostTrail {
  private marks: Track[]=[];
  private readonly lifetime=.83;
  draw(ctx:Canvas, x:number, y:number, at:number, slowed:boolean) {
    while (this.marks.length && at-this.marks[0].at>this.lifetime) this.marks.shift();
    if (!slowed && !this.marks.length) return;
    const prev=this.marks.at(-1);
    const gap=prev?Math.hypot(x-prev.x,y-prev.y):Infinity;
    if (gap>.85) this.marks.length=0;
    if (slowed && gap>.09) this.marks.push({x,y,at});
    ctx.save();
    for(const [i,mark] of this.marks.entries()) {
      ctx.globalAlpha=clamp(1-((at-mark.at)/this.lifetime)**2)*.68;
      ctx.beginPath(); ctx.ellipse(mark.x,mark.y,.43,.15,0,0,TAU);
      ctx.fillStyle='#80e4ff'; ctx.fill();
      if (i%3===0) {
        const sign=i%2 ? 1 : -1;
        snowflake(ctx,mark.x,mark.y+sign*.16,.12);
      }
    }
    ctx.restore();
  }
}

export function drawIceWave(ctx:Canvas, x:number, y:number, tilt:number, age:number, reduced:boolean) {
  if (age<0 || age>=.84 || reduced) return;
  const t=age/.84;
  ctx.save(); ctx.translate(x,y); ctx.scale(1,tilt);
  const r=.7+37*t;
  const frost=ctx.createRadialGradient(0,0,Math.max(0,r-3.6),0,0,r);
  frost.addColorStop(0,'#77bdff00'); frost.addColorStop(.9,'#23afffac'); frost.addColorStop(1,'#afffffed');
  ctx.globalAlpha=(1-t)*.83;
  ctx.beginPath(); ctx.arc(0,0,r,0,TAU); ctx.fillStyle=frost; ctx.fill();
  ctx.strokeStyle='#dcffff'; ctx.lineWidth=.11; ctx.stroke();
  for(let i=0;i<36;i++) {
    const a=TAU*i/36+t*.24, radius=r*(.8+.17*Math.sin(i*7));
    snowflake(ctx,Math.cos(a)*radius,Math.sin(a)*radius,.18+(i%3)*.12);
  }
  ctx.restore();
}

export function iceCrest(ctx:Canvas, x:number, y:number, age:number, reduced:boolean) {
  if (age<0 || age>.72) return;
  ctx.save(); ctx.translate(x,y);
  if (age<.29 || reduced) {
    const size=reduced ? .55 : .38+.56*Math.sin(clamp(age/.26)*Math.PI*.64);
    halo(ctx,0,0,size*1.6,'#007feaff');
    ctx.rotate(reduced?0:age*1.8);
    ctx.scale(size,size);
    for(let i=0;i<6;i++) {
      ctx.rotate(TAU/6);
      gem(ctx,0,-.61,.51,0);
    }
    snowflake(ctx,0,0,.95);
    gem(ctx,0,.04,.38,0);
  } else {
    ctx.scale(1.64,1.64);
    shatter(ctx,(age-.29)/.43,26);
  }
  ctx.restore();
}

export function screenFrost(ctx:Canvas, w:number, h:number, age:number, reduced:boolean) {
  if (age<0 || age>=1.13 || reduced) return;
  ctx.save();
  ctx.globalAlpha=.82*clamp(age/.14)*clamp((1.13-age)/.68);
  const d=Math.min(w,h)*.074;
  for(let edge=0;edge<4;edge++) {
    const span=edge%2?h:w;
    const gradient=ctx.createLinearGradient(0,0,0,d);
    gradient.addColorStop(0,'#c2faffeb'); gradient.addColorStop(.38,'#45d3ff65'); gradient.addColorStop(1,'#38cdff00');
    ctx.fillStyle=gradient; ctx.fillRect(0,0,span,d);
    for(let i=0;i<18;i++) {
      const u=(i+.5)/18;
      const length=d*(.12+.87*Math.pow(2*u-1,4))*(1+.36*Math.sin(i*13+edge));
      gem(ctx,span*u,0,length,Math.PI+(u-.5)*1.2);
      if (i%5===0) snowflake(ctx,span*u,d*.44,length*.29);
    }
    ctx.translate(span,0); ctx.rotate(Math.PI/2);
  }
  ctx.restore();
}
