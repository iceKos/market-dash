import { stepChickens } from './chickens.ts';
import type { ChasingChicken } from './chickens.ts';
import { randomBytes, randomInt } from 'node:crypto';
import type { WebSocket } from 'ws';
import { ARENAS, CHECKOUT_TICKS, FLASH_SALE_MULTIPLIER, FLASH_SALE_TICKS, MATCH_TICKS, TICK_RATE, driverCheckoutLane, move, moveDriver, near } from '../shared/game.ts';
import type { Arena, FlashSale, StageId } from '../shared/game.ts';
import { DASHING, HIT_TAKEN, HIT_LANDED, HIT_DIRECTION_SHIFT, KNOCKBACK } from '../shared/protocol.ts';
import { ICE_SLOW_MULTIPLIER, IceMode, PowerKind, SPEED_MULTIPLIER, WALK_SPEED } from '../shared/powerups.ts';
import type { Blast, IceWave, ThunderStrike } from '../shared/powerups.ts';
import { collectPower, expirePowerups, scatterCart, updatePowerSpawns } from './powerups.ts';
import type { RoomPower } from './powerups.ts';
import type { SetupPhase } from '../shared/match-setup.ts';
import type { Driver } from '../shared/protocol.ts';

const KNOCKBACK_TICKS = 11;
const KNOCKBACK_SPEED = 18;

export type Player = Driver & {
  seat:number; name:string; character?:number; stageVote?:StageId; token:string; userId?:string; socket?:WebSocket; expires:number;
  inputX:number; inputZ:number; lastInput:number; seq:number; wantDash:boolean; dashEnd:number; hit:boolean;
  impactEnd:number; impactDirection:number; landedEnd:number; knockbackEnd:number;
  speedUntil:number; powerShieldUntil:number; lastPowerId:number; lastPowerKind:PowerKind; powerBlocked:boolean;
  ice?:{until:number;mode:IceMode};
  score:number; orders:number; delivered:number[]; cart:number[]; order:number[]; delivery:number; forfeited:boolean; collectAfter:number;
};
export type Drop = {id:number;x:number;z:number;type:number;owner:number;land:number;lock:number;end:number};
export type Room = {
  id:string; capacity:number; arena:Arena; players:Player[]; supplies:number[]; drops:Drop[]; nextDrop:number;
  sales:number[]; blasts:Blast[]; thunder:ThunderStrike[]; chickens:ChasingChicken[]; powerups:RoomPower[]; nextPowerAt:number; nextPowerId:number;
  tick:number; phase:'lobby'|'playing'|'finished'; startedAt:number; activity:number; practice:boolean;
  flashSale?:FlashSale;
  iceWave?:IceWave;
  platform?:{sessionId:string;phase:SetupPhase;deadline:number};
};
export function newPlayer(seat:number,name:string,arena=ARENAS.supermarket):Player {
  return {seat,name,token:randomBytes(18).toString('base64url'),...arena.spawns[seat],vx:0,vz:0,heading:Math.PI,
    flags:0,dash:0,shield:0,expires:0,inputX:0,inputZ:0,lastInput:0,seq:0,wantDash:false,dashEnd:0,hit:false,
    impactEnd:0,impactDirection:0,landedEnd:0,knockbackEnd:0,
    speedUntil:0,powerShieldUntil:0,lastPowerId:0,lastPowerKind:PowerKind.Speed,powerBlocked:false,
    score:0,orders:0,delivered:Array(arena.goods.length).fill(0),cart:Array(arena.goods.length).fill(0),order:[...arena.orders[0]],delivery:0,forfeited:false,collectAfter:0};
}
function collect(p:Player,type:number,saleTypes:readonly number[]) {
  const needed = Math.max(0, p.order[type] - p.delivered[type]);
  const extra = Number(saleTypes.includes(type));
  if (p.cart[type]>=needed+extra || p.cart.reduce((a,b)=>a+b,0)>=5) return false;
  p.cart[type]++;
  return true;
}
function drop(r:Room,p:Player) {
  if (driverCheckoutLane(p,r.arena)>=0 || !p.cart.some(Boolean)) return;
  if (r.tick < p.powerShieldUntil) {
    p.powerShieldUntil = 0;
    return;
  }
  if (r.tick < p.shield) return;
  const types = p.cart.flatMap((count,type) => Array<number>(count).fill(type));
  scatterCart(r, p, [types[Math.floor(Math.random()*types.length)]]);
  p.shield = r.tick + 60;
}
export function step(r: Room) {
  if (r.phase !== 'playing') return;
  if (++r.tick >= MATCH_TICKS) { r.phase='finished'; return; }
  const saleStart = r.practice ? 12 * TICK_RATE : MATCH_TICKS / 2;
  if (r.tick === saleStart) r.flashSale = [randomInt(r.arena.shelves.length), r.tick + FLASH_SALE_TICKS];
  if (r.flashSale && r.tick >= r.flashSale[1]) r.flashSale = undefined;
  const saleTypes = r.flashSale ? r.arena.shelves[r.flashSale[0]].types : [];
  const active=r.players.filter(p=>!p.forfeited);
  const frozen = (p: Player) => p.ice?.mode === IceMode.Frozen && p.ice.until > r.tick;
  for (const p of active) {
    if (frozen(p)) {
      p.wantDash = false;
      p.vx = p.vz = 0;
      continue;
    }
    if (r.tick <= p.knockbackEnd) {
      p.wantDash = false;
      p.dashEnd = r.tick;
      const movement = moveDriver(p, p.vx / TICK_RATE, p.vz / TICK_RATE, r.arena);
      const remaining = p.knockbackEnd - r.tick;
      const decay = remaining / (remaining + 1);
      p.vx = movement.dx * TICK_RATE * decay;
      p.vz = movement.dz * TICK_RATE * decay;
      continue;
    }
    const hasInput=p.socket && r.tick-p.lastInput<=8;
    const ax=hasInput?p.inputX:0,az=hasInput?p.inputZ:0;
    const chilled = p.ice && p.ice.until > r.tick;
    if(p.wantDash && !chilled && r.tick>=p.dash && driverCheckoutLane(p,r.arena)<0){
      if(ax || az)p.heading=Math.atan2(ax,az);
      p.dash=r.tick+150;p.dashEnd=r.tick+9;p.hit=false;
    }
    p.wantDash=false;
    const dashing=r.tick<p.dashEnd;
    if(!dashing && (ax || az))p.heading=Math.atan2(ax,az);
    const speed = WALK_SPEED * (chilled ? ICE_SLOW_MULTIPLIER : r.tick < p.speedUntil ? SPEED_MULTIPLIER : 1);
    p.vx=dashing?Math.sin(p.heading)*WALK_SPEED*2:ax*speed;
    p.vz=dashing?Math.cos(p.heading)*WALK_SPEED*2:az*speed;
    const movement=moveDriver(p,p.vx/TICK_RATE,p.vz/TICK_RATE,r.arena);
    p.vx=movement.dx*TICK_RATE;
    p.vz=movement.dz*TICK_RATE;
    if (dashing && movement.blocked) p.dashEnd=r.tick;
  }
  for(let i=0;i<active.length;i++) for(let j=i+1;j<active.length;j++){
    const a=active[i],b=active[j];
    const aFrozen=frozen(a),bFrozen=frozen(b);
    if(aFrozen&&bFrozen)continue;
    if(driverCheckoutLane(a,r.arena)>=0||driverCheckoutLane(b,r.arena)>=0)continue;
    const dx=b.x-a.x,dz=b.z-a.z,distance=Math.hypot(dx,dz);
    if(distance>=0.96)continue;
    for(const [attacker,victim] of [[a,b],[b,a]]) if(r.tick<attacker.dashEnd&&!attacker.hit){
      if(frozen(victim))continue;
      attacker.hit=true;
      attacker.landedEnd=r.tick+7;
      const direction=distance
        ? Math.atan2(victim.x-attacker.x,victim.z-attacker.z)
        : attacker.heading;
      victim.impactDirection=Math.round(direction/(Math.PI/4))&7;
      victim.knockbackEnd = r.tick + KNOCKBACK_TICKS;
      victim.impactEnd = victim.knockbackEnd + 1;
      victim.vx = Math.sin(direction) * KNOCKBACK_SPEED;
      victim.vz = Math.cos(direction) * KNOCKBACK_SPEED;
      drop(r,victim);
    }
    const overlap=(0.96-distance)/2;
    const ux=distance?dx/distance:1,uz=distance?dz/distance:0;
    if(!aFrozen)move(a,-ux*overlap*(bFrozen?2:1),-uz*overlap*(bFrozen?2:1),r.arena);
    if(!bFrozen)move(b,ux*overlap*(aFrozen?2:1),uz*overlap*(aFrozen?2:1),r.arena);
  }
  r.drops=r.drops.filter(d=>r.tick<d.end);
  expirePowerups(r, active);
  updatePowerSpawns(r);
  for (const p of active) if (p.socket) collectPower(r, p);
  stepChickens(r);
  for (const p of active) {
    p.flags=Number(Boolean(p.socket));
    if(frozen(p)){
      p.vx=p.vz=0;
      if(p.delivery)p.delivery++;
      continue;
    }
    if(r.tick<=p.knockbackEnd)p.flags|=KNOCKBACK;
    else if(r.tick<p.dashEnd)p.flags|=DASHING;
    if(r.tick<p.landedEnd)p.flags|=HIT_LANDED;
    if(r.tick<p.impactEnd)p.flags|=HIT_TAKEN | (p.impactDirection << HIT_DIRECTION_SHIFT);
    if(!p.socket)continue;
    if(r.tick<p.collectAfter)continue;
    for(const [i,s] of r.arena.stock.entries()) if(r.supplies[i]<=r.tick && near(p.x,p.z,s,0.72) && collect(p,s.type,saleTypes))r.supplies[i]=r.tick+90;
    r.drops=r.drops.filter(d=>!(r.tick>=d.land&&(d.owner===p.seat||r.tick>=d.lock)&&near(p.x,p.z,d,0.72)&&collect(p,d.type,saleTypes)));
    const lane=driverCheckoutLane(p,r.arena);
    if(lane<0||r.tick<=p.knockbackEnd||Math.hypot(p.vx,p.vz)>0.2||!p.cart.some(Boolean)){p.delivery=0;continue;}
    if(!p.delivery)p.delivery=r.tick;
    if(r.tick-p.delivery<CHECKOUT_TICKS)continue;
    for(let i=0;i<p.cart.length;i++){
      p.delivered[i] = Math.min(p.order[i], p.delivered[i] + p.cart[i]);
      p.score += p.cart[i] * 10 * (saleTypes.includes(i) ? FLASH_SALE_MULTIPLIER : 1);
      p.cart[i] = 0;
    }
    p.delivery=0;
    r.sales[lane]++;
    if(p.order.every((n,i)=>p.delivered[i]>=n)){
      p.score+=20;p.orders++;p.delivered.fill(0);
      const refillIndex = 1 + (p.orders - 1) % (r.arena.orders.length - 1);
      p.order = [...r.arena.orders[refillIndex]];
    }
  }
}
export function rankings(r:Room) {
  return [...r.players].sort((a,b)=>Number(a.forfeited)-Number(b.forfeited)||b.score-a.score||a.seat-b.seat)
    .map((p,i,list)=>({seat:p.seat,name:p.name,score:p.score,orders:p.orders,forfeited:p.forfeited,userId:p.userId,
      rank:list.findIndex(other=>other.forfeited===p.forfeited&&other.score===p.score)+1}));
}
