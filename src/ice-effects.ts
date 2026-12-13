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

export function drawIceCoat(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, frozen: boolean, age: number, left: number, reduced: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(height, height);
  ctx.globalAlpha = Math.min(1, left * 8);
  ctx.strokeStyle = '#b3f8ff';
  ctx.lineWidth = .055;
  ctx.beginPath();
  ctx.ellipse(0, -.005, .62, .2, 0, 0, TAU);
  ctx.stroke();
  // Slow only frosts the wheels. Full freeze grows a faceted shell, then
  // releases shards during the final fraction of the authoritative timer.
  const thaw = reduced ? 0 : Math.max(0,1-left/.34);
  const grow = reduced ? 1 : 1-(1-Math.min(1,Math.max(0,age)/.21))**3;
  for(let i=0;i<9;i++) {
    const a=i*TAU/9;
    const dx=Math.cos(a), dy=Math.sin(a);
    const reach=.53+thaw*.56;
    const h=(.13+.09*(i%3))*(frozen ? 1.25 : .6)*grow;
    ctx.save();
    ctx.translate(dx*reach,dy*.19-thaw*.41);
    ctx.rotate(dx*(.34+thaw*1.4));
    facet(ctx,[-.085,0,0,-h,.087,0,0,.035],'#46b7f1');
    facet(ctx,[-.085,0,0,-h,0,.035],'#dcffff');
    facet(ctx,[0,-h,.087,0,.027,-h*.23],'#9cedff');
    ctx.restore();
  }
  if (frozen) {
    ctx.save();
    ctx.scale(1+thaw*.18,.55+grow*.45);
    ctx.globalAlpha*=1-thaw;
    const glass = ctx.createLinearGradient(-.45, -1.05, .48, .04);
    glass.addColorStop(0, '#cbfcff99');
    glass.addColorStop(.46, '#67d7ff40');
    glass.addColorStop(1, '#268fde99');
    facet(ctx, [-.62,-.15,-.54,-.79,-.32,-1.02,.26,-1.09,.55,-.84,.61,-.16,.31,.13,-.33,.12], glass);
    ctx.lineJoin = 'round';
    ctx.lineWidth = .045;
    ctx.strokeStyle = '#b4f5ff';
    ctx.stroke();
    facet(ctx, [-.54,-.79,-.32,-1.02,.26,-1.09,.06,-.88,-.32,-.72], '#e1ffff86');
    facet(ctx, [.55,-.84,.61,-.16,.31,.13,.39,-.56], '#198bc273');
    facet(ctx, [-.62,-.15,-.33,.12,.31,.13,.15,-.08,-.36,-.22], '#37aedb66');
    ctx.beginPath();
    ctx.moveTo(-.54,-.67);ctx.lineTo(-.26,-.53);ctx.lineTo(-.33,-.37);ctx.lineTo(-.14,-.31);
    ctx.moveTo(.47,-.61);ctx.lineTo(.29,-.45);ctx.lineTo(.34,-.29);ctx.lineTo(.21,-.13);
    ctx.lineWidth = .018;
    ctx.strokeStyle = '#efffffcc';
    ctx.stroke();
    ctx.restore();
  }
  const burst = Math.min(1, Math.max(0, age) / .44);
  for (let i = 0; i < (frozen ? 8 : 5); i++) {
    const angle = i * TAU / (frozen ? 8 : 5) + .25 + (reduced ? 0 : age*.83);
    const radius = .57 + (reduced ? 0 : burst * .26+thaw*.46);
    const px = Math.cos(angle) * radius, py = (frozen ? -.52 : -.13) + Math.sin(angle) * radius * (frozen ? .78 : .32);
    const size = reduced ? .05 : .075 * (1 - burst * .45);
    if (i % 3 === 0) snowflake(ctx, px, py, size);
    else facet(ctx, [px,py-size*1.5,px+size,py,px,py+size*1.5,px-size,py], '#cbfbff');
  }
  ctx.restore();
}

export function drawIceWave(ctx: CanvasRenderingContext2D, x: number, y: number, tilt: number, age: number, reduced: boolean) {
  if (age < 0 || age >= .7 || reduced) return;
  const progress = age / .7;
  const radius = .7 + progress * 37;
  ctx.save();
  ctx.translate(x,y);
  for(let i=0;i<10;i++) {
    const a=TAU*i/10+.45*progress;
    const r=.61+progress*2.39;
    ctx.globalAlpha=1-progress;
    snowflake(ctx,Math.cos(a)*r,Math.sin(a)*r*tilt-progress*1.28,.18*(1-progress*.6));
  }
  ctx.scale(1,tilt);
  const frost=ctx.createRadialGradient(0,0,Math.max(0,radius-2.8),0,0,radius);
  frost.addColorStop(0,'#77bdff00');frost.addColorStop(1,'#71ddff83');
  ctx.beginPath();ctx.arc(0,0,radius,0,TAU);ctx.fillStyle=frost;ctx.fill();
  ctx.globalAlpha = (1 - progress) * .68;
  ctx.strokeStyle = '#c1f9ff';
  ctx.lineWidth = .26 - .15 * progress;
  ctx.beginPath();
  ctx.arc(0,0,radius,0,TAU);
  ctx.stroke();
  ctx.strokeStyle = '#57b9ee';
  ctx.lineWidth = .09;
  ctx.beginPath();
  ctx.arc(0,0,Math.max(.25,radius-.55),0,TAU);
  ctx.stroke();
  ctx.restore();
}
