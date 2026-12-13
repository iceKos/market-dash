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
  if (frozen) {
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
  }
  const burst = Math.min(1, Math.max(0, age) / .44);
  for (let i = 0; i < (frozen ? 8 : 5); i++) {
    const angle = i * TAU / 8 + .25;
    const radius = .57 + (reduced ? 0 : burst * .38);
    const px = Math.cos(angle) * radius, py = -.52 + Math.sin(angle) * radius * .78;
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
  ctx.scale(1,tilt);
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
