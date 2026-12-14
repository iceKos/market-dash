import { RemoteClock } from './remote-clock.ts';
import { packedUrl } from './sprites.ts';
import { STAGE_ART } from './art.ts';
import '@fontsource-variable/outfit';
import './style.css';
import { createGameAudio } from './audio.ts';
import { market } from './scene.ts';
import { createMatchSetup } from './match-setup.ts';
import { CHARACTERS } from '../shared/characters.ts';
import { ARENAS, COLORS, FLASH_SALE_TICKS, stageId, MATCH_TICKS, TICK_RATE, driverCheckoutLane, legal, moveDriver } from '../shared/game.ts';
import type { FlashSale, StageId } from '../shared/game.ts';
import { DASHING, HIT_TAKEN, HIT_LANDED, KNOCKBACK, encodeInput, HEADER, KEYFRAME, SYNC_VERSION, decodeDrivers, unpackCart } from '../shared/protocol.ts';
import { THUNDER_STUN_TICKS, POWER_ART, PowerKind, SPEED_MULTIPLIER, WALK_SPEED, CHICKEN_PHASE, ICE_SLOW_MULTIPLIER, IceMode } from '../shared/powerups.ts';
import type { Blast, PowerPickup, PowerStatus, ThunderStrike, ChickenSnapshot, IceStatus, IceWave } from '../shared/powerups.ts';
import type { Driver } from '../shared/protocol.ts';
import { takeLaunchToken, sessionIdFromUrl, toPlatform } from './naka-platform.ts';

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const audio=createGameAudio();
const audioSettings=el<HTMLDetailsElement>('audio-settings');
const musicVolume=el<HTMLInputElement>('music-volume');
const effectsVolume=el<HTMLInputElement>('effects-volume');
const muteAudio=el<HTMLInputElement>('mute-audio');

function syncAudioControls() {
  const { music, effects, muted } = audio.preferences;
  musicVolume.value=String(Math.round(music*100));
  effectsVolume.value=String(Math.round(effects*100));
  muteAudio.checked=muted;
  el('music-level').textContent=musicVolume.value+'%';
  el('effects-level').textContent=effectsVolume.value+'%';
  el('audio-icon').textContent=muted?'🔇':'♫';
}
function updateAudioControls() {
  audio.unlock();
  audio.setPreferences({
    music:Number(musicVolume.value)/100,
    effects:Number(effectsVolume.value)/100,
    muted:muteAudio.checked,
  });
  syncAudioControls();
}
musicVolume.oninput=effectsVolume.oninput=updateAudioControls;
effectsVolume.onchange=()=>audio.play('click');
muteAudio.onchange=()=>{updateAudioControls();audio.play('click');};
syncAudioControls();
document.addEventListener('pointerdown',audio.unlock,{capture:true,passive:true});
document.addEventListener('keydown',audio.unlock,true);
document.addEventListener('click',event=>{
  if (!(event.target instanceof Element)) return;
  const control=event.target.closest('button:not(:disabled),.audio-settings summary');
  if (control && control.id!=='dash') {
    audio.unlock();
    audio.play('click');
  } else if (!audioSettings.contains(event.target)) audioSettings.open=false;
},true);
audioSettings.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    audioSettings.open=false;
    audioSettings.querySelector('summary')?.focus();
  }
});

const endpoint=new URL('./ws',location.href);
endpoint.protocol=location.protocol==='https:'?'wss:':'ws:';
const launchToken=takeLaunchToken(),session=sessionIdFromUrl();
let socket:WebSocket|undefined;
let seat=-1,room='',token='',retryUntil=0,shouldRetry=false;
let practiceCharacter: number | undefined;
let setupCancelled = false;
const matchCharacters = new Map<number, number>();
const playerNames = new Map<number, string>();
const playerPowers = new Map<number, readonly [number, number]>();
const TICK_MS = 1000 / TICK_RATE;
let predictionAt = 0;
let correctionX = 0, correctionZ = 0;
let lastDrawAt = 0;
let arena=ARENAS.supermarket;
function changeStage(value: unknown) {
  arena=ARENAS[stageId(value)];
  el('game').dataset.stage=arena.id;
  view?.setArena(arena);
}
let phase:'lobby'|'playing'|'finished'='lobby';
let serverTick=0,receivedAt=performance.now(),baseline=-1,sequence=0;
let current=new Map<number,Driver>();
const held=new Set<string>(),visible=new Set<number>(),cargo=new Map<number,number[]>();
let neededGoods: number[] = [];
let remoteClock=new RemoteClock();
const samples:{ at:number; states:Map<number,Driver> }[]=[];
let predicted:Driver|undefined,pending:{seq:number;x:number;z:number;heading:number}[]=[];
let dash=false,lastSent=0,lastAxes='',nextInput=0,localDashUntil=0,delivery=0;
let touchX=0,touchZ=0;
let powerStatus:PowerStatus = [0, 0, 0, PowerKind.Speed, false];
let powerNoticeUntil=0;
let powerNotice='';
let flashSale:FlashSale|undefined;
let audioSnapshotReady=false;
let lastCountdown=Infinity;
let knownBlasts=new Set<number>();
let knownThunder=new Set<number>();
let stunUntil=0;
let ice: IceStatus | undefined;
function immobilized() {
  return serverTick<stunUntil || (ice?.[2]===IceMode.Frozen && serverTick<ice[1]);
}
let lastIceWave = 0;
let knownChickenPhases = new Map<number, number>();
let currentPowers: PowerPickup[] = [];
let currentChickens: readonly ChickenSnapshot[] = [];
let nextChickenCluck = 0;
let lastSoundFlags:number|undefined;
let lastScore=0;
let view:ReturnType<typeof market>|undefined;
try{view=market(el('scene'),audio.musicTime);}
catch{el('notice').textContent='Your browser could not display the game.';}
type UI = {powers?:[number,number,number][];players:[number,string,number,number,boolean,number?][];order:number[];cart:number[];delivered:number[];delivery:number;stock:number;drops:number[][];powerups?:PowerPickup[];power?:PowerStatus;checkout?:number;sales?:number[];scans?:[number,number][];blasts?:Blast[];thunder?:ThunderStrike[];chickens?:ChickenSnapshot[];flashSale?:FlashSale;ice?:IceStatus[];iceWave?:IceWave};
let compact=false;
let snapshot:UI|undefined;
let resyncing=false;
function requestSync(){
  if(resyncing || socket?.readyState!==WebSocket.OPEN)return;
  resyncing=true;
  write({type:'resync'});
}
function text(id:string,value:string){
  const node=el(id);
  if(node.textContent!==value)node.textContent=value;
}
function line(value:string){const li=document.createElement('li');li.textContent=value;return li;}
const matchSetup = createMatchSetup(el('match-setup'), {
  pick: character => write({type:'pick-character',character}),
  vote: stage => write({type:'vote-stage',stage}),
  playReveal: () => audio.play('stage-reveal'),
});
function updateCharacters(picks: [number, number | null][] | undefined){
  if(!picks)return;
  matchCharacters.clear();
  for(const [player,character] of picks){
    if(character===null)continue;
    matchCharacters.set(player,character);
    view?.preloadCharacter(character);
  }
}
function mode(next:typeof phase){
  phase=next;
  audio.musicMode(next,arena.id);
  if(next==='playing')audioSettings.open=false;
  if(next!=='lobby')matchSetup.close();
  el('game').dataset.phase = next;
  el('lobby').hidden=next!=='lobby';el('hud').hidden=next!=='playing';el('results').hidden=next!=='finished';
  if(next!=='playing'){
    held.clear();touchX=touchZ=0;dash=false;localDashUntil=0;
    powerStatus=[0, 0, 0, PowerKind.Speed, false];powerNoticeUntil=0;
    ice=undefined;stunUntil=0;
    flashSale=undefined;el('flash-sale').hidden=true;
  }
}
function write(message:unknown){if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(message));}
function resetStream(){
  view?.resetMotion();
  snapshot=undefined; compact=false; resyncing=false;
  playerPowers.clear();
  ice=undefined;stunUntil=0;lastIceWave=0;
  neededGoods = [];
  remoteClock=new RemoteClock();
  baseline=-1;current=new Map();samples.length=0;pending=[];predicted=undefined;predictionAt=correctionX=correctionZ=lastDrawAt=0;sequence=0;
  lastAxes='';nextInput=0;localDashUntil=0;
  audioSnapshotReady=false; lastCountdown=Infinity; lastSoundFlags=undefined; knownBlasts.clear(); knownThunder.clear(); knownChickenPhases.clear(); currentChickens = []; currentPowers = []; nextChickenCluck = 0;
}
function connect(message:Record<string,unknown>,resume=false,requestedStage?:StageId){
  if(socket&&socket.readyState<2)return;
  const ws=new WebSocket(endpoint);socket=ws;ws.binaryType='arraybuffer';
  resetStream();
  ws.onopen=()=>write({...message,sync:SYNC_VERSION});
  ws.onmessage=event=>{
    if(socket!==ws)return;
    if(typeof event.data==='string'){
      const reply=JSON.parse(event.data);
      if(reply.type==='joined' && requestedStage && requestedStage!=='supermarket' && reply.stage!==requestedStage){
        text('notice','Could not open ' + ARENAS[requestedStage].name + '. Reload after updating the game server, then try again.');
        ws.close(1000,'Requested stage unavailable');
        return;
      }
      receive(reply);
    }
    else if(event.data instanceof ArrayBuffer)state(event.data);
  };
  ws.onclose=()=>{
    if(socket!==ws)return;
    socket=undefined;
    if(setupCancelled)return;
    if(shouldRetry&&token&&phase!=='finished'){
      if(!retryUntil)retryUntil=Date.now()+28_000;
      if(Date.now()<retryUntil){
        el('connection').hidden=false;text('connection','Rejoining…');
        text('notice','Rejoining…');
        matchSetup.error('Rejoining…');
        setTimeout(()=>{if(shouldRetry&&Date.now()<retryUntil)connect({type:'resume',room,token},true);},850);
        return;
      }
    }
    matchSetup.close();
    if(phase==='playing')mode('lobby');
    el('lobby').hidden=phase!=='lobby';
    if(phase==='lobby'){
      el('join').hidden=Boolean(launchToken);el('waiting').hidden=true;
      if(!el('notice').textContent||resume)text('notice','Disconnected. Join the room again.');
    }
  };
  ws.onerror=()=>{if(!resume)text('notice','Could not connect. Please try again.');};
}
function receive(msg:any){
  if(msg.type==='error'){
    audio.play('error');
    text('notice',msg.message);
    if(phase==='playing'){el('connection').hidden=false;text('connection',msg.message);}
    if(!token&&socket?.readyState===WebSocket.OPEN)socket.close();
  }else if(msg.type==='joined'){
    compact=msg.sync===SYNC_VERSION;
    seat=msg.seat;room=msg.room;token=msg.token;
    if(!launchToken || msg.phase!=='lobby')changeStage(msg.stage);
    updateCharacters(msg.characters);
    text('room-stage',arena.name);
    shouldRetry=true;retryUntil=0;
    el('connection').hidden=true;
    text('notice','');text('room-code',room);
    mode(msg.phase);
    el('join').hidden=true;el('waiting').hidden=false;
  }else if(msg.type==='setup'){
    if(msg.phase==='revealing' && msg.stage)view?.preloadStage(ARENAS[stageId(msg.stage)]);
    if(msg.phase==='selecting')changeStage(msg.stage);
    for(const player of msg.players)if(player.character!==null)view?.preloadCharacter(player.character);
    el('lobby').hidden=true;
    matchSetup.show(msg,seat);
  }else if(msg.type==='pick-error'){
    audio.play('error');
    matchSetup.error(msg.message);
  }else if(msg.type==='setup-cancelled'){
    shouldRetry=false;
    setupCancelled=true;
    el('lobby').hidden=true;
    matchSetup.cancel(msg.message);
  }else if(msg.type==='lobby'){
    if (!msg.platform) for (const p of msg.players) view?.preloadCharacter(p.seat);
    el('roster').replaceChildren(...msg.players.map((p:{seat:number;name:string;online:boolean})=>line(
      (p.seat===seat?'🛒 ':'')+p.name+(p.online?'':' · Reconnecting'))));
    el<HTMLButtonElement>('start').hidden=msg.platform||msg.host!==seat;
    el<HTMLButtonElement>('start').disabled=msg.online<2;
    text('waiting-status',msg.platform?'Waiting for your party':'Share your room code · '+msg.online+' online');
  }else if(msg.type==='started'){
    if(msg.stage)changeStage(msg.stage);
    updateCharacters(msg.characters);
    mode('playing');audio.play('start');serverTick=0;receivedAt=performance.now();text('timer','04:00');
  }else if(msg.type==='ui'){
    resyncing=false;
    snapshot=msg;
    updateUI(msg);
  }else if(msg.type==='patch'){
    if(!snapshot || resyncing){requestSync();return;}
    const previous=snapshot;
    const {type,...changes}=msg;
    // null clears expired optional events, omitted fields retain their references.
    for(const key of Object.keys(changes))if(changes[key]===null)changes[key]=undefined;
    snapshot={...previous,...changes} as UI;
    updateUI(snapshot,previous);
  }else if(msg.type==='result'){
    shouldRetry=false;mode('finished');audio.play('finish');
    el('ranks').replaceChildren(...msg.players.map((p:{rank:number;name:string;score:number;forfeited:boolean})=>
      line(p.rank+'. '+p.name+' · '+p.score+' pts'+(p.forfeited?' · Left match':''))));
    if(launchToken)toPlatform({type:'ended'});
  }
}
function updateUI(msg:UI,previous?:UI){
  const nextIce = msg.ice?.find(([id]) => id === seat);
  // Use the server's strike tick, including when rejoining midway through a stun.
  let nextStun = 0;
  for (const strike of msg.thunder ?? []) {
    if (strike.targets.some(([id,,,,blocked])=>id===seat && !blocked))
      nextStun = Math.max(nextStun, strike.tick + THUNDER_STUN_TICKS);
  }
  if (nextStun>stunUntil || nextIce && (ice?.[1] !== nextIce[1] || ice[2] !== nextIce[2])) {
    dash=false;
    pending.length=0;localDashUntil=0;correctionX=correctionZ=0;
    const self=current.get(seat);
    if(self)predicted={...self};
  }
  stunUntil=nextStun;
  ice=nextIce;
  if(phase==='playing'){
    const ownScore=msg.players.find(([id])=>id===seat);
    const nextCargo=msg.cart.reduce((sum,count)=>sum+count,0);
    const previousCargo=cargo.get(seat)?.length??0;
    const checkoutFinished=ownScore&&ownScore[2]>lastScore;
    if(audioSnapshotReady){
      if(nextCargo>previousCargo) audio.play('pickup');
      if(msg.delivery&&!delivery) audio.play('scan');
      if(checkoutFinished) {
        audio.play('checkout');
        const driver=predicted??current.get(seat);
        if(driver)view?.award(ownScore[2]-lastScore,driver);
      }
      for(const [id,x,z] of msg.blasts??[]){
        if(knownBlasts.has(id))continue;
        const own=predicted??current.get(seat);
        const distance=own?Math.hypot(own.x-x,own.z-z):0;
        audio.play('spill',Math.max(.16,1-distance/14));
      }
    }
    knownBlasts=new Set((msg.blasts??[]).map(([id])=>id));
    lastScore=ownScore?.[2]??0;
  }
  if (!previous || previous.order!==msg.order || previous.cart!==msg.cart || previous.delivered!==msg.delivered) {
    neededGoods = msg.order.flatMap((required, type) =>
      required > (msg.delivered[type] ?? 0) + (msg.cart[type] ?? 0) ? [type] : []);
    const rows=msg.order.flatMap((number,i)=>{
      if(!number)return [];
      const li=document.createElement('li'),label=document.createElement('span'),counts=document.createElement('b');
      const icon=document.createElement('span');
      icon.className='order-icon';
      icon.setAttribute('aria-hidden','true');
      const image=new Image();
      image.alt='';
      image.src=packedUrl(STAGE_ART[arena.id].receipts[i]);
      image.onerror=()=>{icon.textContent=arena.goods[i][1];};
      icon.append(image);
      label.className='order-name';
      label.textContent=arena.goods[i][0];
      counts.textContent=msg.delivered[i]+'/'+number+(msg.cart[i]?'  +'+msg.cart[i]:'');
      if(msg.delivered[i]>=number)li.className='done';
      li.append(icon,label,counts);
      if(li.classList.contains('done')){
        const check=document.createElement('span');
        check.className='order-check';
        check.setAttribute('aria-label','Delivered');
        check.textContent='✓';
        li.append(check);
      }
      return [li];
    });
    el('order').replaceChildren(...rows);
    const total = msg.order.reduce((sum, count) => sum + count, 0);
    const delivered = msg.order.reduce((sum, count, i) => sum + Math.min(count, msg.delivered[i]), 0);
    text('order-progress', delivered + '/' + total);
  }
  if (!previous || previous.players!==msg.players || previous.cart!==msg.cart) {
    visible.clear();
    cargo.clear();
    playerNames.clear();
    const standings = [...msg.players].sort((a, b) => b[2] - a[2] || a[0] - b[0]);
    el('scores').replaceChildren(...standings.map(([id,name,score,_count,left,packed])=>{
      const counts = id === seat ? msg.cart : unpackCart(packed ?? 0, arena.goods.length);
      cargo.set(id, arena.goods.flatMap((_, type) => Array<number>(counts[type] ?? 0).fill(type)));
      if(!left)visible.add(id);
      playerNames.set(id,name);
      const li=document.createElement('li'),dot=document.createElement('i'),label=document.createElement('span'),value=document.createElement('b');
      dot.style.backgroundColor='#'+COLORS[id].toString(16);label.textContent=name;value.textContent=String(score);
      li.append(dot,label);
      if(id===seat){
        li.className='own';
        const badge=document.createElement('strong');
        badge.className='score-you';
        badge.textContent='YOU';
        li.append(badge);
      }
      li.append(value);
      return li;
    }));
  }
  if (!previous || previous.powers!==msg.powers || previous.power!==msg.power) {
    playerPowers.clear();
    for (const [id, speed, shield] of msg.powers ?? []) playerPowers.set(id, [speed, shield]);
    if (msg.power) playerPowers.set(seat, [msg.power[0], msg.power[1]]);
  }
  delivery=msg.delivery;
  const nextPower=msg.power;
  if(nextPower){
    if(nextPower[2] && nextPower[2]!==powerStatus[2]){
      if(audioSnapshotReady){
        if(nextPower[4])audio.play('block');
        else if(nextPower[3]===PowerKind.Shield)audio.play('shield');
        else if(nextPower[3]===PowerKind.Speed)audio.play('boost');
      }
      const art = POWER_ART[nextPower[3]];
      powerNotice=nextPower[3]===PowerKind.Ice ? ice?.[2]===IceMode.Frozen ? '❄ Frozen solid!' : ice ? '❄ Shield softened the freeze. Movement slowed!' : '❄ Deep Freeze!' :
        nextPower[4] ? '🛡️ Shield blocked the attack' :
        nextPower[3]===PowerKind.Spill ? '💥 Items spilled! Pick them back up.' :
        art.icon + ' ' + art.label;
      powerNoticeUntil=performance.now()+2400;
    }else if(powerStatus[1]>serverTick && nextPower[1]===0){
      if(audioSnapshotReady)audio.play('block');
      powerNotice='🛡️ Shield saved your cart';
      powerNoticeUntil=performance.now()+1800;
    }
    powerStatus=nextPower;
  }
  for (const strike of msg.thunder ?? []) {
    if (knownThunder.has(strike.id)) continue;
    if (audioSnapshotReady && phase === 'playing') {
      view?.thunderImpact();
      audio.play('thunder');
      const hit = strike.targets.find(target => target[0] === seat);
      powerNotice = strike.caster === seat ? (strike.targets.length ? '⛈ Thunderstorm! Lightning strikes!' : '⛈ Thunderstorm! No rivals in solo.')
        : hit?.[4] ? '🛡 Shield blocked the lightning!'
        : '⛈ Lightning! Cart emptied. Restock at the shelves!';
      powerNoticeUntil = performance.now() + 3200;
    }
  }
  knownThunder = new Set((msg.thunder ?? []).map(strike => strike.id));
  if (msg.iceWave && msg.iceWave.id !== lastIceWave) {
    if (audioSnapshotReady && phase === 'playing') audio.play('freeze',1,Math.max(0,(serverTick-msg.iceWave.tick)/TICK_RATE));
    lastIceWave = msg.iceWave.id;
  }
  currentPowers = msg.powerups ?? [];
  currentChickens = msg.chickens ?? [];
  for (const [id, owner, target, x, z, heading, chickenPhase] of currentChickens) {
    if (knownChickenPhases.get(id) === chickenPhase || !audioSnapshotReady || phase !== 'playing') continue;
    audio.play(chickenPhase === CHICKEN_PHASE.Hit ? 'chicken-hit' : 'chicken', target === seat || owner === seat ? .85 : .35);
    if (target === seat || owner === seat) {
      powerNotice = chickenPhase === CHICKEN_PHASE.Chase ? target === seat ? '🐔 Chicken on your tail! Keep moving!' : '🐔 Chicken released — chasing the nearest rival!'
        : chickenPhase === CHICKEN_PHASE.Blocked ? '🛡 Shield stopped the chicken!'
        : chickenPhase === CHICKEN_PHASE.Hit ? target === seat ? '🐔 Pecked! Your groceries are safe!' : '🐔 Chicken caught your rival!'
        : target < 0 ? '🐔 No rivals — chicken flew away!' : '🐔 Chicken flew away!';
      powerNoticeUntil = performance.now() + 2400;
    }
  }
  knownChickenPhases = new Map(currentChickens.map(chicken => [chicken[0], chicken[6]]));
  if(phase==='playing')audioSnapshotReady=true;
  if(msg.flashSale && msg.flashSale[1]!==flashSale?.[1]){
    text('flash-sale-shop','Flash Sale · '+arena.shelves[msg.flashSale[0]].label);
    if(audioSnapshotReady){
      if(arena.id==='seoul-pop-market'){
        const elapsed=Math.max(0, (serverTick - msg.flashSale[1] + FLASH_SALE_TICKS) / TICK_RATE);
        audio.play('seoul-sale', 1, elapsed);
      }else audio.play('boost');
    }
  }
  flashSale=msg.flashSale;
  view?.updateWorld(msg.stock,msg.drops,msg.powerups,msg.checkout,msg.sales,msg.scans,msg.blasts,flashSale,msg.thunder,msg.chickens,msg.ice,msg.iceWave);
}
function visualPrediction(player:Driver, now:number){
  const visual={...player};
  if (immobilized()) return visual;
  const knockedBack = Boolean(player.flags & KNOCKBACK);
  const elapsed=Math.min((knockedBack ? 2 : 1)/TICK_RATE,Math.max(0,(now-(knockedBack ? receivedAt : predictionAt))/1000));
  moveDriver(visual,visual.vx*elapsed,visual.vz*elapsed,arena);
  return visual;
}
function state(bytes:ArrayBuffer){
  if(bytes.byteLength<HEADER)return requestSync();
  const data=new DataView(bytes), keyframe=Boolean(data.getUint8(8)&KEYFRAME);
  if(!keyframe && (resyncing || data.getUint16(3,true)!==baseline))return requestSync();
  const decoded=decodeDrivers(data,current);
  if(!decoded)return requestSync();
  const now = performance.now();
  const before = predicted && visualPrediction(predicted, now);
  serverTick=data.getUint16(1,true);receivedAt=now;baseline=serverTick;
  current=decoded;
  const self=current.get(seat),ack=data.getUint16(5,true);
  if(self){
    if(phase==='playing'&&lastSoundFlags!==undefined){
      const fresh=self.flags&~lastSoundFlags;
      if(fresh&DASHING)audio.play('dash');
      if(fresh&(HIT_TAKEN|HIT_LANDED))audio.play('hit');
    }
    lastSoundFlags=self.flags;
    pending=pending.filter(input=>{const delta=(input.seq-ack)&65535;return delta>0&&delta<32768;});
    const correction={...self};
    if (self.flags & KNOCKBACK || immobilized()) {
      pending.length = 0;
      localDashUntil = 0;
    } else {
      for(const input of pending){
        const replay={...correction,heading:input.heading};
        moveDriver(replay,input.x*WALK_SPEED/TICK_RATE,input.z*WALK_SPEED/TICK_RATE,arena);
        correction.x=replay.x;
        correction.z=replay.z;
      }
    }
    if(before && !immobilized() && !((self.flags ^ before.flags) & KNOCKBACK)){
      const after=visualPrediction(correction,receivedAt);
      correctionX+=before.x-after.x;
      correctionZ+=before.z-after.z;
      // Blend small prediction errors and keep large displacements immediate.
      if(Math.hypot(correctionX,correctionZ)>.65)correctionX=correctionZ=0;
    }else {
      predictionAt=receivedAt;
      correctionX=correctionZ=0;
    }
    predicted=correction;
  }
  samples.push({at:remoteClock.sample(serverTick,receivedAt),states:current});
  if(samples.length>12)samples.shift();
}
function axes(){
  const x=touchX+Number(held.has('ArrowRight')||held.has('KeyD'))-Number(held.has('ArrowLeft')||held.has('KeyA'));
  const z=touchZ+Number(held.has('ArrowDown')||held.has('KeyS'))-Number(held.has('ArrowUp')||held.has('KeyW'));
  const length=Math.max(1,Math.hypot(x,z));
  return {x:Math.round(x/length*127)/127,z:Math.round(z/length*127)/127};
}
function control(now:number){
  const active=socket;
  if(!active||active.readyState!==WebSocket.OPEN||active.bufferedAmount>8192)return;
  if (serverTick<stunUntil) dash=false;
  const a=axes(),signature=a.x+','+a.z;
  if(now<nextInput)return;
  const tickAt=nextInput ? Math.max(nextInput,now-TICK_MS) : now;
  nextInput=tickAt+TICK_MS;
  const self=predicted;
  const iceMode=ice && serverTick<ice[1] ? ice[2] : undefined;
  const knockedBack = Boolean(self && self.flags & KNOCKBACK);
  if(dash&&self&&!iceMode&&!knockedBack&&serverTick>=self.dash&&now>=localDashUntil&&driverCheckoutLane(self,arena)<0){
    if(a.x||a.z)self.heading=Math.atan2(a.x,a.z);
    localDashUntil=now+300;
  }
  if(signature!==lastAxes||now-lastSent>=100||dash){
    sequence=(sequence+1)&65535;
    active.send(encodeInput(sequence,serverTick,a.x,a.z,dash&&!iceMode,compact));
    lastAxes=signature;lastSent=now;dash=false;
  }
  if(!self||knockedBack||immobilized())return;
  const boosting=now<localDashUntil;
  if(!boosting&&(a.x||a.z))self.heading=Math.atan2(a.x,a.z);
  const speed = iceMode===IceMode.Slow ? ICE_SLOW_MULTIPLIER : serverTick < powerStatus[0] ? SPEED_MULTIPLIER : 1;
  const x=boosting?Math.sin(self.heading)*2:a.x*speed,z=boosting?Math.cos(self.heading)*2:a.z*speed;
  self.vx=x*WALK_SPEED;self.vz=z*WALK_SPEED;
  self.flags=boosting?self.flags|DASHING:self.flags&~DASHING;
  const movement=moveDriver(self,self.vx/TICK_RATE,self.vz/TICK_RATE,arena);
  predictionAt=tickAt;
  self.vx=movement.dx*TICK_RATE;
  self.vz=movement.dz*TICK_RATE;
  if(boosting&&movement.blocked){
    localDashUntil=0;
    self.flags&=~DASHING;
  }
  pending.push({seq:sequence,x,z,heading:self.heading});
  if(pending.length>12)pending.shift();
}
function frame(now:number){
  const target=remoteClock.target(now);
  while(samples.length>2&&samples[1].at<=target)samples.shift();
  let render=current;
  if(samples.length>=2){
    const [a,b]=samples;
    const alpha=Math.max(0,Math.min(1,(target-a.at)/Math.max(1,b.at-a.at)));
    render=new Map();
    for(const [i,newer] of b.states){
      const older=a.states.get(i)??newer;
      render.set(i,{...newer,x:older.x+(newer.x-older.x)*alpha,z:older.z+(newer.z-older.z)*alpha});
    }
  }else render=new Map(current);
  const estimated=serverTick+Math.min(6,(now-receivedAt)*TICK_RATE/1000);
  if(phase==='playing'){
    control(now);
    if(predicted){
      const visual=visualPrediction(predicted,now);
      const decay=Math.exp(-Math.max(0,now-lastDrawAt)/75);
      correctionX*=decay;
      correctionZ*=decay;
      const x=visual.x+correctionX, z=visual.z+correctionZ;
      if(legal(x,z,arena)){visual.x=x;visual.z=z;}
      else correctionX=correctionZ=0;
      render.set(seat,visual);
    }
    const seconds=Math.ceil(Math.max(0,MATCH_TICKS-estimated)/TICK_RATE);
    if(seconds>0&&seconds<=5&&seconds<lastCountdown)audio.play('warning');
    lastCountdown=seconds;
    el('timer').classList.toggle('urgent',seconds<=25);
    text('timer',String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'));
    const cooldown=Math.max(0,(current.get(seat)?.dash??0)-estimated);
    const stunSeconds=Math.max(0,Math.ceil((stunUntil-estimated)*10/TICK_RATE)/10);
    const iceSeconds=ice ? Math.max(0, (ice[1]-estimated)/TICK_RATE) : 0;
    const dashButton=el<HTMLButtonElement>('dash');
    dashButton.classList.toggle('cooldown',cooldown>0||stunSeconds>0||iceSeconds>0);
    dashButton.style.setProperty('--dash-angle', (Math.min(1,cooldown/(5*TICK_RATE))*360)+'deg');
    dashButton.querySelector('small')!.textContent=stunSeconds>0?'★ '+stunSeconds.toFixed(1)+'s':iceSeconds>0?'❄ '+iceSeconds.toFixed(1)+'s':cooldown>0?(cooldown/TICK_RATE).toFixed(1)+'s':'Dash';
    const saleSeconds=flashSale ? Math.max(0,Math.ceil((flashSale[1]-estimated)/TICK_RATE)) : 0;
    el('flash-sale').hidden=saleSeconds===0;
    const saleCountdown=el('flash-sale-seconds');
    if(saleSeconds && saleCountdown.textContent!==saleSeconds+'s')saleCountdown.textContent=saleSeconds+'s';
    const effects:string[]=[];
    if(stunSeconds>0)effects.push('★ Stunned '+stunSeconds.toFixed(1)+'s');
    if(iceSeconds>0)effects.push('❄ '+(ice?.[2]===IceMode.Frozen?'Frozen':'Slowed')+' '+iceSeconds.toFixed(1)+'s');
    if(!stunSeconds&&powerStatus[0]>estimated)effects.push(POWER_ART[PowerKind.Speed].icon+' Boost '+Math.ceil((powerStatus[0]-estimated)/TICK_RATE)+'s');
    if(powerStatus[1]>estimated)effects.push('🛡️ Shield '+Math.ceil((powerStatus[1]-estimated)/TICK_RATE)+'s');
    const effectsText=effects.join(' · ');
    const status=el('power-status');
    status.hidden=!effectsText;
    if(status.textContent!==effectsText)status.textContent=effectsText;
    const notice=el('power-notice');
    notice.hidden=now>=powerNoticeUntil;
    if(!notice.hidden && notice.textContent!==powerNotice)notice.textContent=powerNotice;
    const inCheckout=predicted && driverCheckoutLane(predicted,arena)>=0;
    const hasGoods=Boolean(cargo.get(seat)?.length);
    const checkoutText=!delivery&&inCheckout&&hasGoods?'Stop in the lane to check out':'';
    if(el('delivery').textContent!==checkoutText)text('delivery',checkoutText);
  }
  const ownDriver = render.get(seat);
  if (phase==='playing' && ownDriver) audio.fuses(currentPowers,estimated,ownDriver);
  if (phase === 'playing' && ownDriver && now >= nextChickenCluck && currentChickens.some(chicken =>
    chicken[6] === CHICKEN_PHASE.Chase && Math.hypot(chicken[3] / 256 - ownDriver.x, chicken[4] / 256 - ownDriver.z) < 8)) {
    audio.play('chicken', .42); nextChickenCluck = now + 1250;
  }
  const moveSpeed = phase==='playing' && !immobilized() && socket?.readyState===WebSocket.OPEN && !document.hidden
    && ownDriver && !(ownDriver.flags & (DASHING | KNOCKBACK)) ? Math.hypot(ownDriver.vx,ownDriver.vz) : 0;
  audio.movement(moveSpeed, (!ice || ice[1]<=estimated) && powerStatus[0]>estimated);
  lastDrawAt=now;
  view?.render(now/1000,render,seat,cargo,visible,practiceCharacter,estimated,matchCharacters,playerNames,playerPowers,
    phase === 'playing' ? neededGoods : undefined);
  requestAnimationFrame(frame);
}
const movement=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space']);
window.addEventListener('keydown',e=>{if(phase!=='playing'||!movement.has(e.code)||(e.target instanceof Node&&audioSettings.contains(e.target)))return;e.preventDefault();held.add(e.code);if(e.code==='Space'&&!e.repeat)dash=true;});
window.addEventListener('keyup',e=>held.delete(e.code));
window.addEventListener('blur',()=>{held.clear();touchX=touchZ=0;dash=false;});
const stick=el('stick');let pointer:number|undefined;
function slide(e:PointerEvent){
  if(e.pointerId!==pointer)return;
  const box=stick.getBoundingClientRect(),x=(e.clientX-box.x-box.width/2)/(box.width*.32),z=(e.clientY-box.y-box.height/2)/(box.height*.32);
  const length=Math.max(1,Math.hypot(x,z));
  touchX=x/length;touchZ=z/length;
  stick.style.setProperty('--x',touchX*26+'px');stick.style.setProperty('--z',touchZ*26+'px');
}
stick.onpointerdown=e=>{if(pointer!==undefined)return;pointer=e.pointerId;stick.setPointerCapture(pointer);slide(e);};
stick.onpointermove=slide;
stick.onlostpointercapture=()=>{pointer=undefined;touchX=touchZ=0;stick.style.removeProperty('--x');stick.style.removeProperty('--z');};
el('dash').onclick=()=>{dash=true;};
const practicePicker = el('practice-characters');
let selectedPracticeCharacter = 0;
practicePicker.replaceChildren(...CHARACTERS.map((character, index) => {
  const card = document.createElement('label');
  card.className = 'character-card';

  const radio = document.createElement('input');
  radio.className = 'sr';
  radio.type = 'radio';
  radio.name = 'practice-character';
  radio.value = String(index);
  radio.checked = index === selectedPracticeCharacter;
  radio.onchange = () => {
    if (!radio.checked) return;
    selectedPracticeCharacter = index;
    audio.play('select');
    view?.preloadCharacter(index);
  };

  const portrait = new Image(64, 64);
  portrait.alt = '';
  portrait.src = packedUrl('art/portraits/' + character.portrait + '.png');

  const name = document.createElement('span');
  name.className = 'character-name';
  name.textContent = character.name;

  const checkmark = document.createElement('span');
  checkmark.className = 'character-checkmark';
  checkmark.setAttribute('aria-hidden', 'true');
  checkmark.textContent = '✓';

  card.append(radio, portrait, name, checkmark);
  return card;
}));

const stageChoices=document.querySelectorAll<HTMLInputElement>('input[name="stage"]');
stageChoices.forEach(option=>option.addEventListener('change',()=>{
  if(!option.checked)return;
  changeStage(option.value);
  audio.play('select');
}));

function enter(type:'create'|'practice'|'join'){
  if(!view || (socket && socket.readyState < 2))return;
  practiceCharacter = type === 'practice' ? selectedPracticeCharacter : undefined;
  text('notice','Connecting…');
  const stage=type==='join' ? undefined : stageId(Array.from(stageChoices).find(option=>option.checked)?.value);
  connect({type,stage,name:el<HTMLInputElement>('name').value,room:el<HTMLInputElement>('code').value},false,stage);
}
el<HTMLFormElement>('join').onsubmit=e=>{e.preventDefault();enter('join');};
el('create').onclick=()=>enter('create');
el('practice').onclick=()=>enter('practice');
el('start').onclick=()=>write({type:'start'});
el('copy').onclick=async()=>{try{await navigator.clipboard.writeText(room);text('waiting-status','Room code copied');}catch{text('waiting-status','Room code '+room);}};
el('back').onclick=()=>{if(launchToken)toPlatform({type:'leave'});else location.reload();};
if(view){
  updateUI({players:[],order:arena.orders[0],cart:Array(6).fill(0),delivered:Array(6).fill(0),delivery:0,stock:0xffffff,drops:[]});
  requestAnimationFrame(frame);
  if(launchToken&&session){
    el('join').hidden=true;text('notice','Opening your Naka Lite room…');toPlatform({type:'ready'});
    connect({type:'naka',token:launchToken,session});
  }
}
if (!launchToken && new URLSearchParams(location.search).has('artReview')) {
  void import('./art-review.ts').then(({ openArtReview }) => openArtReview());
}
