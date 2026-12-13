import '@fontsource-variable/outfit';
import { market } from './scene.ts';
import { createGameAudio } from './audio.ts';
import { ARENAS, CHECKOUT_TICKS, stageId, TICK_RATE } from '../shared/game.ts';
import { WALK_SPEED, SPEED_MULTIPLIER, PowerKind, CHICKEN_PHASE, CHICKEN_SPEED, ICE_SLOW_MULTIPLIER, ICE_TICKS, IceMode } from '../shared/powerups.ts';
import type { ThunderStrike, ChickenSnapshot, IceWave, IceStatus } from '../shared/powerups.ts';
import { packCart } from '../shared/protocol.ts';
import { DASHING, KNOCKBACK, HIT_TAKEN, HIT_DIRECTION_SHIFT } from '../shared/protocol.ts';
import type { Driver } from '../shared/protocol.ts';

const style = document.createElement('style');
style.textContent = `*{box-sizing:border-box}body{margin:0;color:#183e34;background:#d9eddb;font:14px 'Outfit Variable',sans-serif}
#effects-scene{position:fixed;inset:0 0 155px}#effects-scene canvas{width:100%;height:100%;display:block}
#effects-controls{position:fixed;bottom:0;left:0;right:0;min-height:155px;background:#fff9ed;padding:14px;display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap}
button,select{font:inherit;padding:10px;border-radius:10px;border:1px solid #81a48d}button{background:#176c53;color:white;cursor:pointer}button:focus-visible,select:focus-visible,a:focus-visible{outline:3px solid #d99423;outline-offset:2px}button[aria-pressed=false]{background:#52655c}
#effects-status{flex-basis:100%;margin:0;text-align:center;font-weight:700}span{color:#52655c}@media(max-width:600px){#effects-scene{bottom:300px}#effects-controls{min-height:300px;gap:7px;padding:10px}button{padding:9px;font-size:12px}}`;
document.head.append(style);
const view = market(document.getElementById('effects-scene')!);
const audio = createGameAudio();
audio.musicMode('playing');
const player: Driver = { x: 12, z: 15.3, vx: 0, vz: 0, heading: Math.PI / 2, flags: 1, dash: 0, shield: 0 };
const states = new Map([[0, player]]), visible = new Set([0]);
const powers = new Map<number, readonly [number, number]>();
let dashEnd = 0, speedEnd = 0, shieldEnd = 0, moving = true, direction = 1, lastFrame = 0;
let thunder: ThunderStrike[] = [], thunderId = 0, thunderHoldUntil = 0;
let chickenId = 0;
let chickenDemo: { id: number; x: number; z: number; heading: number; phase: number; phaseTick: number; expires: number } | undefined;
let chickenPushUntil = 0, chickenPushDirection = 1, nextDemoCluck = 0;
let iceWave: IceWave | undefined, iceId = 0;
let arena = ARENAS.supermarket;
let checkoutEnd = 0, checkoutDoneUntil = 0, sales = 0, pickupAt = 0;
const demoCart = new Map<number, number[]>();
const demoStock = () => arena.stock.findIndex(item=>item.z>10);
function clearDemo() {
  dashEnd = speedEnd = shieldEnd = thunderHoldUntil = checkoutEnd = checkoutDoneUntil = pickupAt = sales = 0;
  thunder = []; chickenDemo = undefined; chickenPushUntil = 0; iceWave = undefined;
  demoCart.clear();
  player.x = 12; player.z = 15.3; direction = 1;
  view.resetMotion();
}
const status = document.getElementById('effects-status')!;
function activate(kind: string) {
  audio.unlock();
  const now = performance.now() / 1000;
  if (kind === 'pickup') {
    clearDemo();
    const item = arena.stock[demoStock()];
    player.x = item.x+.93; player.z = item.z+.12;
    pickupAt = now+.55;
  }
  if (kind === 'checkout') {
    clearDemo();
    Object.assign(player,arena.pads[1]);
    demoCart.set(0,[0,1]);
    checkoutEnd = now + CHECKOUT_TICKS / TICK_RATE;
    audio.play('scan');
  }
  if (kind!=='checkout' && kind!=='pickup' && (checkoutEnd || checkoutDoneUntil || pickupAt)) clearDemo();
  if (kind === 'ice') {
    thunder = []; thunderHoldUntil = 0; chickenDemo = undefined; chickenPushUntil = 0;
    iceWave = { id: ++iceId, caster: 0, tick: now * TICK_RATE, x: player.x, z: player.z };
    states.set(2, { ...player, x: 8.7, z: 14, vx: 0, vz: 0, heading: 0, flags: 1 });
    states.set(3, { ...player, x: 20, z: 14, vx: 0, heading: 0, flags: 1 });
    visible.add(2); visible.add(3);
    audio.play('freeze');
  }
  if (kind === 'chicken') {
    thunder = []; thunderHoldUntil = 0;
    const startX = Math.max(2, Math.min(26, player.x - direction * 5));
    chickenDemo = { id: ++chickenId, x: startX, z: player.z, heading: direction * Math.PI / 2,
      phase: CHICKEN_PHASE.Chase, phaseTick: now * TICK_RATE, expires: now + 7 };
    states.set(1, { ...player, x: startX, z: player.z + 1, vx: 0, vz: 0, flags: 1 }); visible.add(1);
    audio.play('chicken'); nextDemoCluck = now + 1.2;
  }
  if (kind === 'thunder') {
    iceWave = undefined;
    chickenDemo = undefined;
    audio.play('thunder'); thunderHoldUntil = now + 1.8;
    for (let seat = 1; seat <= 5; seat++) {
      const [x, z] = [[5, 6], [23, 6], [7, 14], [21, 14], [14, 7]][seat - 1];
      states.set(seat, { ...player, x, z, vx: 0, vz: 0, flags: 1 }); visible.add(seat);
    }
    thunder = [{ id: ++thunderId, caster: 5, tick: now * TICK_RATE, targets: [0, 1, 2, 3, 4].map(seat => {
      const target = states.get(seat)!;
      return [seat, target.x, target.z, seat === 4 ? 0 : packCart([1, 0, 1, 1, 0, 0]), seat === 4];
    }) }];
  }
  if (kind === 'dash' || kind === 'combo') { dashEnd = now + .3; audio.play('dash'); }
  if (kind === 'speed' || kind === 'combo') { speedEnd = now + 4; audio.play('boost'); }
  if (kind === 'shield' || kind === 'combo') { shieldEnd = now + 9; audio.play('shield'); }
}
for (const kind of ['dash', 'speed', 'shield', 'chicken', 'thunder', 'ice', 'pickup', 'checkout', 'combo']) document.getElementById('preview-' + kind)!.onclick = () => activate(kind);
document.getElementById('preview-moving')!.onclick = event => {
  audio.unlock(); moving = !moving;
  const button = event.currentTarget as HTMLButtonElement;
  button.setAttribute('aria-pressed', String(moving)); button.textContent = `Movement: ${moving ? 'on' : 'off'}`;
};
document.getElementById('preview-clear')!.onclick = clearDemo;
document.getElementById('stage')!.onchange = event => {
  arena = ARENAS[stageId((event.target as HTMLSelectElement).value)];
  view.setArena(arena);
  clearDemo();
};
document.addEventListener('visibilitychange', () => { if (document.hidden) audio.movement(0); });
function frame(nowMs: number) {
  const now = nowMs / 1000, dt = lastFrame ? Math.min(.05, now - lastFrame) : 0;
  lastFrame = now;
  if (pickupAt && now>=pickupAt && !demoCart.has(0)) {
    demoCart.set(0,[arena.stock[demoStock()].type]);
    audio.play('pickup');
  }
  if ((checkoutDoneUntil && now>=checkoutDoneUntil) || (pickupAt && now>pickupAt+1.2)) clearDemo();
  const boosted = speedEnd > now, dashing = dashEnd > now, shielded = shieldEnd > now;
  const storm = now < thunderHoldUntil;
  if (checkoutEnd && now >= checkoutEnd) {
    checkoutEnd = 0;
    checkoutDoneUntil = now + 1;
    demoCart.clear();
    sales++;
    view.award(20,player);
    audio.play('checkout');
  }
  if (iceWave && now * TICK_RATE >= iceWave.tick + ICE_TICKS) iceWave = undefined;
  const ice: IceStatus[] = iceWave ? [[2, iceWave.tick + ICE_TICKS, IceMode.Frozen], [3, iceWave.tick + ICE_TICKS, IceMode.Slow]] : [];
  if (!storm) {
    thunder = [];
    for (let seat = 1; seat <= 5; seat++) {
      if ((seat === 1 && chickenDemo) || (iceWave && (seat === 2 || seat === 3))) continue;
      states.delete(seat); visible.delete(seat);
    }
  }
  if (iceWave) {
    const slowed = states.get(3)!;
    slowed.vz = WALK_SPEED * ICE_SLOW_MULTIPLIER;
    slowed.z += slowed.vz * dt;
  }
  const checkout = Boolean(checkoutEnd || checkoutDoneUntil);
  const demo = Boolean(checkout || pickupAt);
  const speed = moving && !storm && !demo ? WALK_SPEED * (dashing ? 2 : boosted ? SPEED_MULTIPLIER : 1) : 0;
  const pushed = now < chickenPushUntil;
  player.x += (pushed ? chickenPushDirection * 12 * Math.max(0, (chickenPushUntil - now) / .3) : speed * direction) * dt;
  if (!demo && (player.x > 19 || player.x < 9)) { player.x = Math.max(9, Math.min(19, player.x)); direction *= -1; }
  player.heading = demo ? 0 : direction * Math.PI / 2; player.vx = pushed ? chickenPushDirection * 12 : direction * speed;
  player.flags = 1 | (dashing ? DASHING : 0) | (pushed ? KNOCKBACK | HIT_TAKEN | ((chickenPushDirection > 0 ? 2 : 6) << HIT_DIRECTION_SHIFT) : 0);
  const chickens: ChickenSnapshot[] = [];
  if (chickenDemo) {
    const c = chickenDemo;
    if (c.phase === CHICKEN_PHASE.Chase) {
      const dx = player.x - c.x, dz = player.z - c.z, distance = Math.hypot(dx, dz);
      if (distance > .01) {
        c.heading = Math.atan2(dx, dz);
        const step = Math.min(distance, CHICKEN_SPEED * dt);
        c.x += dx / distance * step; c.z += dz / distance * step;
      }
      if (Math.hypot(player.x - c.x, player.z - c.z) < .78) {
        const blocked = shieldEnd > now;
        c.phase = blocked ? CHICKEN_PHASE.Blocked : CHICKEN_PHASE.Hit;
        c.phaseTick = now * TICK_RATE; c.expires = now + .8;
        if (blocked) { shieldEnd = 0; audio.play('shield'); }
        else { chickenPushUntil = now + .3; chickenPushDirection = dx >= 0 ? 1 : -1; audio.play('chicken-hit'); }
      } else if (now >= c.expires) { c.phase = CHICKEN_PHASE.Escaped; c.phaseTick = now * TICK_RATE; c.expires = now + .7; }
      else if (now >= nextDemoCluck) { audio.play('chicken', .5); nextDemoCluck = now + 1.2; }
    }
    if (now < c.expires) chickens.push([c.id, 1, 0, Math.round(c.x * 256), Math.round(c.z * 256), Math.round(c.heading * 128 / Math.PI) & 255, c.phase, c.phaseTick]);
    else chickenDemo = undefined;
  }
  powers.set(0, [speedEnd * TICK_RATE, shieldEnd * TICK_RATE]);
  if (storm) powers.set(4, [0, thunderHoldUntil * TICK_RATE]); else powers.delete(4);
  audio.movement(!dashing && !pushed && !document.hidden ? speed : 0, boosted);
  status.textContent = [pickupAt ? 'Pickup' : '', checkoutEnd ? 'Scanning' : checkoutDoneUntil > now ? 'Checkout complete' : '', iceWave ? 'Deep Freeze · Rival 2 frozen · Rival 3 slowed by ice after shielding' : '', chickenDemo ? chickenDemo.phase === CHICKEN_PHASE.Chase ? 'Chicken on your tail!' : chickenDemo.phase === CHICKEN_PHASE.Blocked ? 'Shield blocked the chicken!' : 'Peck! Groceries stay safe.' : '', storm ? 'THUNDERSTORM! 4 carts wiped · 1 shield blocked' : '', dashing ? 'Dash' : '', boosted ? `Speed ×${SPEED_MULTIPLIER} · ${(speedEnd - now).toFixed(1)}s` : '',
    shielded ? `Shield · ${(shieldEnd - now).toFixed(1)}s` : ''].filter(Boolean).join(' · ') || 'Choose an effect';
  const scanStart = checkoutEnd * TICK_RATE - CHECKOUT_TICKS;
  const stock = pickupAt && now<pickupAt ? 1 << demoStock() : 0;
  view.updateWorld(stock, [], demo ? [] : [[999, 14, 12, PowerKind.Thunder], [998, 11, 14, PowerKind.Chicken], [997, 17, 14, PowerKind.Ice], [996, 14, 15, PowerKind.Speed]],
    checkoutEnd ? 2 : 0, [0,sales,0], checkoutEnd ? [[0,scanStart]] : [], [], undefined, thunder, chickens, ice, iceWave);
  view.render(now, states, 0, demoCart, visible, 0, now * TICK_RATE, undefined, new Map([[0, 'FX preview'], [1, 'Rival 1'], [2, 'Rival 2'], [3, 'Rival 3'], [4, 'Shielded'], [5, 'Storm caster']]), powers);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
