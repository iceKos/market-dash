import { drawStun } from './thunder-effects.ts';
import { drawIceCoat, breath } from './ice-effects.ts';
import { statusPose, coldPose } from './status-face.ts';
import { CHARACTERS } from '../shared/characters.ts';
import { CART_OFFSET } from '../shared/game.ts';
import { CHARACTER_ART, CART_ART, COMMON_ART, SCENE_TILT } from './art.ts';
import { spriteDirection } from './mochi.ts';
import { drawSprite, loadAtlas } from './sprites.ts';

// Opt-in authoring surface. Uses the same sheets, pivots and dimensions as play.
export async function openArtReview() {
  const panel = document.createElement('section');
  panel.setAttribute('aria-label', 'Sprite art review');
  panel.style.cssText = 'position:fixed;inset:0;z-index:1000;background:#fff9ed;color:#183e34;overflow:auto;padding:20px;pointer-events:auto';
  panel.innerHTML = `<h1 style="font-size:24px">Sprite art review</h1>
    <p>Foot anchors · cart alignment · 8 directions · 5 poses per character</p>
    <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin:14px 0">
      <label>Pose <select aria-label="Review pose"><option value="walk">Walk cycle</option><option value="0">Idle</option><option value="1">Step 1</option><option value="2">Step 2</option><option value="stun">Stunned</option><option value="faces">Stunned · close-up</option><option value="frozen">Frozen</option><option value="ice">Frozen · close-up</option></select></label>
      <label>Background <select aria-label="Review background"><option value="light">Light</option><option value="night">Night</option></select></label>
      <a href="${location.pathname}">Back to game</a>
    </div><p role="status">Loading sprite sheets…</p>`;
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;height:auto;margin-top:12px';
  panel.append(canvas); document.body.append(panel);
  const status = panel.querySelector<HTMLElement>('[role=status]')!;
  const pose = panel.querySelector<HTMLSelectElement>('[aria-label="Review pose"]')!;
  const requested = new URLSearchParams(location.search).get('artReview');
  if (requested === 'stun' || requested === 'faces' || requested === 'frozen' || requested === 'ice') pose.value = requested;
  const background = panel.querySelector<HTMLSelectElement>('[aria-label="Review background"]')!;
  const ctx = canvas.getContext('2d')!;
  const atlases = CHARACTER_ART.map(art => loadAtlas(art.atlas));
  const carts = loadAtlas(COMMON_ART.carts);
  try {
    await Promise.all([...atlases, carts].map(atlas => atlas.ready));
    const frames = atlases.reduce((count, atlas) => count + atlas.frames.filter(frame => frame.w > 0 && frame.h > 0).length, 0);
    if (frames !== CHARACTERS.length * 15 || carts.frames.some(frame => frame.w <= 0 || frame.h <= 0)) {
      throw new Error('Empty sprite frames found. Check crops and alpha thresholds.');
    }
    status.textContent = `${frames} character frames checked · ${CHARACTERS.length} characters · 8 directions · 5 cart frames`;
  } catch (error) {
    status.textContent = String(error); return;
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const directions = ['Front', 'Front right', 'Right', 'Back right', 'Back', 'Back left', 'Left', 'Front left'];
  function render(now: number) {
    if (!panel.isConnected) return;
    const dark = background.value === 'night';
    const cold = pose.value === 'frozen' || pose.value === 'ice';
    const closeUp = pose.value === 'faces' || pose.value === 'ice';
    const width = closeUp ? 780 : 1120;
    if (canvas.width !== width) {
      canvas.width = width;
      canvas.height = closeUp ? Math.ceil(atlases.length / 3) * 292 : atlases.length * 165 + 35;
      canvas.style.maxWidth = closeUp ? '100%' : 'none';
    }
    ctx.fillStyle = dark ? '#25233f' : '#e5ecd9'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = dark ? '#fff5d9' : '#183e34';
    if (closeUp) {
      ctx.font = 'bold 18px system-ui';
      atlases.forEach((atlas, i) => {
        const x = 130 + (i % 3) * 260, base = 250 + Math.floor(i / 3) * 292;
        const age = now / 1000 + i * .23;
        ctx.fillStyle = dark ? '#3a3554' : '#fff9ed';
        ctx.beginPath(); ctx.roundRect(x - 123, base - 243, 246, 278, 24); ctx.fill();
        ctx.fillStyle = '#29143728';
        ctx.beginPath(); ctx.ellipse(x, base - 3, 54, 8, 0, 0, Math.PI * 2); ctx.fill();
        if (cold) {
          const t = .25 + (age % .98);
          const frozen = coldPose(atlas,i,0,t,reducedMotion.matches);
          drawSprite(ctx,frozen,0,x,base-34,166,undefined,false,reducedMotion.matches ? 0 : .022*Math.sin(age*62));
          drawIceCoat(ctx,x,base-34,166,t,1.6-t,reducedMotion.matches);
          if (!reducedMotion.matches) breath(ctx,x,base-127,166,1,t);
        } else {
          const lean = reducedMotion.matches ? 0 : .094 * Math.sin(age * 11);
          drawSprite(ctx, statusPose(atlas, i, 0, 'stun'), 0, x, base, 171, undefined, false, lean);
          ctx.save(); ctx.translate(x, base - 207); ctx.scale(83, 83);
          drawStun(ctx, 0, 0, age, reducedMotion.matches);
          ctx.restore();
        }
        ctx.fillStyle = dark ? '#fff5d9' : '#183e34';
        ctx.fillText(CHARACTERS[i].name, x, base + 24);
      });
      requestAnimationFrame(render);
      return;
    }
    directions.forEach((name, index) => ctx.fillText(name, 155 + index * 125, 22));
    const stunned = pose.value === 'stun';
    const row = cold || stunned ? 0 : pose.value === 'walk' ? reducedMotion.matches ? 0 : Math.floor(now / 180) % 3 : Number(pose.value);
    for (let i = 0; i < atlases.length; i++) {
      const atlas = atlases[i], art = CHARACTER_ART[i];
      const base = 155 + i * 165;
      ctx.textAlign = 'left'; ctx.fillStyle = dark ? '#fff5d9' : '#183e34';
      ctx.fillText(CHARACTERS[i].name, 10, base - 50);
      ctx.strokeStyle = dark ? '#6d6980' : '#afbd9e'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(100, base); ctx.lineTo(1120, base); ctx.stroke();
      for (let direction = 0; direction < 8; direction++) {
        const heading = direction * Math.PI / 4;
        const { view, mirror } = spriteDirection(heading);
        const x = 155 + direction * 125, dx = Math.sin(heading), dz = Math.cos(heading);
        const bodyX = x - dx * art.driverOffset * 46;
        const bodyY = base - dz * art.driverOffset * 46 * SCENE_TILT;
        const cartX = x + dx * CART_OFFSET * 46, cartY = base + dz * CART_OFFSET * 46 * SCENE_TILT;
        const [ox, oy] = art.viewOffsets[view];
        const body = () => drawSprite(ctx, cold ? coldPose(atlas,i,view,now/1000,reducedMotion.matches)
          : stunned ? statusPose(atlas,i,view,'stun') : atlas, view + row * 5, bodyX + ox * 46 * (mirror ? -1 : 1), bodyY + oy * 46,
          art.height * 46, art.height * 46 * atlas.frames[view].w / atlas.frames[view].h, mirror);
        const cart = () => drawSprite(ctx, carts, view, cartX, cartY, CART_ART.height * 46, CART_ART.widths[view] * 46, mirror);
        if (dz >= 0) { body(); cart(); } else { cart(); body(); }
        ctx.strokeStyle = '#ff3b83';
        for (const [px, py] of [[bodyX, bodyY], [cartX, cartY]]) {
          ctx.beginPath(); ctx.moveTo(px - 4, py); ctx.lineTo(px + 4, py);
          ctx.moveTo(px, py - 4); ctx.lineTo(px, py + 4); ctx.stroke();
        }
      }
    }
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
}
