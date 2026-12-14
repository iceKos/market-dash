import { roomFrame, newStream } from './sync.ts';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import fs from 'node:fs';
import { randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createNakaPlatform, fileResultStore } from './naka-platform.ts';
import { ARENAS, MATCH_TICKS, TICK_RATE, stageId } from '../shared/game.ts';
import { CHARACTERS } from '../shared/characters.ts';
import { CHARACTER_PICK_MS, PARTY_JOIN_MS, STAGE_REVEAL_MS, STAGE_VOTE_MS, isMatchStage, leadingStages } from '../shared/match-setup.ts';
import type { SetupSnapshot } from '../shared/match-setup.ts';
import { SYNC_VERSION, readInput } from '../shared/protocol.ts';
import { newPlayer, rankings, step } from './simulation.ts';
import type { Player, Room } from './simulation.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';

const dist = resolve('dist');
const rooms = new Map<string,Room>();
const sessions = new Set<string>();
const nakaMode = process.env.PLATFORM === 'naka';
const apiUrl = process.env.NAKA_API_URL;
const serverKey = process.env.NAKA_SERVER_KEY;
if(nakaMode && (!apiUrl || !serverKey))throw new Error('Set NAKA_API_URL and NAKA_SERVER_KEY.');
const results = resolve(process.env.DATA_DIR || (nakaMode ? '/data' : './data'));
if(nakaMode)await mkdir(results,{recursive:true});
const naka=nakaMode&&apiUrl&&serverKey?createNakaPlatform({apiUrl,serverKey,store:fileResultStore(resolve(results,'pending-results.json'),fs)}):undefined;
if(naka){void naka.flushPending().catch(logResults);setInterval(()=>void naka.flushPending().catch(logResults),60_000).unref();}
function logResults(){console.error('Naka result storage or delivery failed');}

const mime:Record<string,string>={'.glb':'model/gltf-binary','.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
async function serve(req:IncomingMessage,res:ServerResponse) {
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return;}
  const path = decodeURIComponent(new URL(req.url??'/', 'http://local').pathname);
  if(path==='/healthz'){res.writeHead(200,{'content-type':'text/plain'}).end('ok');return;}
  const file=resolve(dist,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(dist+sep)||!mime[extname(file)]){res.writeHead(404).end();return;}
  const text=/\.(js|css|html)$/.test(file);
  let source=file;
  if(text){
    res.setHeader('Vary','Accept-Encoding');
    const accepted = (req.headers['accept-encoding'] ?? '').toLowerCase().split(',').map(value=>value.trim());
    for (const codec of ['br','gzip']) {
      if (!accepted.some(value=>value.split(';')[0].trim()===codec && !/;\s*q=0(?:\.0*)?$/.test(value))) continue;
      const candidate=file+(codec==='br'?'.br':'.gz');
      if (!(await stat(candidate).catch(()=>undefined))?.isFile()) continue;
      source=candidate;
      res.setHeader('Content-Encoding',codec);
      break;
    }
  }
  const info=await stat(source).catch(()=>undefined);
  if(!info?.isFile()){res.writeHead(404).end();return;}
  // Only Vite's content-addressed outputs can safely skip revalidation.
  const immutable=file.startsWith(resolve(dist,'assets')+sep);
  const etag='W/"'+info.size.toString(16)+'-'+info.mtimeMs.toString(16)+'"';
  res.setHeader('Cache-Control',immutable?'public, max-age=31536000, immutable':'no-cache');
  res.setHeader('ETag',etag);
  if(req.headers['if-none-match']===etag){res.writeHead(304).end();return;}
  res.writeHead(200,{'content-type':mime[extname(file)],'content-length':info.size,'x-content-type-options':'nosniff'});
  if(req.method==='HEAD')res.end();
  else createReadStream(source).on('error',()=>res.destroy()).pipe(res);
}
const server=createServer((req,res)=>void serve(req,res).catch(()=>res.writeHead(400).end()));
const wss=new WebSocketServer({noServer:true,maxPayload:8192,perMessageDeflate:false});
server.on('upgrade',(req,socket,head)=>{
  try{
    const origin=new URL(req.headers.origin??'');
    if(req.url!=='/ws'||origin.host!==req.headers.host||!['http:','https:'].includes(origin.protocol))throw Error();
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));
  }catch{socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');}
});
type Peer = { room?:Room;player?:Player; busy:boolean; last:number; received:boolean; budget:number; window:number;
  stream:ReturnType<typeof newStream> };
const peers=new Map<WebSocket,Peer>();
function send(ws:WebSocket,data:unknown) {
  if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data));
}
function fail(ws:WebSocket,message:string){send(ws,{type:'error',message});}
function createRoom(capacity:number,practice=false,arena=ARENAS.supermarket) {
  if(rooms.size>=200)throw Error('All rooms are busy. Try again shortly.');
  let id:string;
  do{id=randomBytes(4).toString('hex').slice(0,6).toUpperCase();}while(rooms.has(id));
  const room:Room={id,capacity,arena,players:[],supplies:arena.stock.map(()=>0),drops:[],nextDrop:0,tick:0,
    sales:[0,0,0],blasts:[],thunder:[],chickens:[],powerups:[],nextPowerAt:(practice?2:3)*TICK_RATE,nextPowerId:0,
    phase:'lobby',startedAt:0,activity:Date.now(),practice};
  rooms.set(id,room);
  return room;
}
function announceLobby(r:Room) {
  const host=r.players.find(p=>p.socket)?.seat;
  for(const p of r.players)if(p.socket)send(p.socket,{type:'lobby',room:r.id,host,online:r.players.filter(q=>q.socket).length,
    platform:!!r.platform,players:r.players.map(q=>({seat:q.seat,name:q.name,online:!!q.socket}))});
}
function attach(ws:WebSocket,peer:Peer,r:Room,p:Player){
  const old=p.socket;
  p.socket=ws;p.expires=0;p.inputX=0;p.inputZ=0;p.wantDash=false;p.flags=1;p.seq=0;
  old?.close(4001,'Replaced');
  Object.assign(peer,{room:r,player:p,received:false});
  r.activity=Date.now();
  send(ws,{type:'joined',sync:peer.stream.compact?SYNC_VERSION:undefined,room:r.id,seat:p.seat,token:p.token,phase:r.phase,practice:r.practice,stage:r.arena.id,
    characters:r.platform ? characterPicks(r) : undefined});
  if(r.phase==='lobby'){
    if(r.platform)announceSetup(r);
    else announceLobby(r);
  }
  else if(r.phase==='finished')send(ws,{type:'result',players:publicResult(r)});
}
function characterPicks(r: Room) {
  return r.players.map(player => [player.seat, player.character ?? null] as const);
}

function announceSetup(r: Room) {
  const setup = r.platform;
  if (!setup) return;
  const snapshot: SetupSnapshot = {
    type: 'setup',
    phase: setup.phase,
    stage: setup.phase === 'revealing' || setup.phase === 'selecting' ? r.arena.id : null,
    remainingMs: Math.max(0, setup.deadline - Date.now()),
    players: r.players.filter(p => !p.forfeited).map(p => ({
      seat: p.seat, name: p.name, online: p.socket?.readyState === WebSocket.OPEN,
      character: p.character ?? null, vote: p.stageVote ?? null,
    })),
  };
  for (const p of r.players) if (p.socket) send(p.socket, snapshot);
}

function publicResult(r:Room){return rankings(r).map(({userId,...p})=>p);}
function start(r:Room){
  if(r.phase!=='lobby')return;
  r.phase='playing';r.startedAt=Date.now();
  const characters = r.platform ? characterPicks(r) : undefined;
  for(const p of r.players)if(p.socket)send(p.socket,{type:'started',stage:r.arena.id,characters});
}

function advanceSetup(r: Room, now: number) {
  const setup = r.platform;
  if (!setup || r.phase !== 'lobby') return;
  const eligible = r.players.filter(p => !p.forfeited);
  const online = eligible.filter(p => p.socket?.readyState === WebSocket.OPEN);
  const everyoneOnline = online.length === eligible.length;
  const deadlineReached = now >= setup.deadline;
  if (setup.phase === 'waiting' && eligible.length >= 2 && everyoneOnline) {
    setup.phase = 'voting';
    setup.deadline = now + STAGE_VOTE_MS;
    announceSetup(r);
    return;
  }
  const everyoneVoted = everyoneOnline && eligible.every(p => p.stageVote !== undefined);
  if (setup.phase === 'voting' && online.length >= 2 && (everyoneVoted || deadlineReached)) {
    const leaders = leadingStages(eligible.map(p => p.stageVote));
    r.arena = ARENAS[leaders.length === 1 ? leaders[0] : leaders[randomInt(leaders.length)]];
    r.supplies = r.arena.stock.map(() => 0);
    for (const p of r.players) {
      Object.assign(p, r.arena.spawns[p.seat]);
      p.order = [...r.arena.orders[0]];
      p.cart = r.arena.goods.map(() => 0);
      p.delivered = r.arena.goods.map(() => 0);
    }
    setup.phase = 'revealing';
    setup.deadline = now + STAGE_REVEAL_MS;
    announceSetup(r);
    return;
  }
  if (setup.phase === 'revealing' && deadlineReached) {
    setup.phase = 'selecting';
    setup.deadline = now + CHARACTER_PICK_MS;
    announceSetup(r);
    return;
  }
  if (setup.phase === 'selecting' && online.length >= 2) {
    if (deadlineReached) {
      // Keep the original roster for platform results, but release the seats
      // of players who missed the setup deadline.
      const connected = new Set(online);
      for (const p of eligible) if (!connected.has(p)) {
        p.forfeited = true;
        p.expires = 0;
        p.cart.fill(0);
      }
      const picks = new Set(online.map(p => p.character));
      const available = CHARACTERS.map((_, index) => index).filter(index => !picks.has(index));
      for (const p of online) p.character ??= available.shift()!;
    }
    if (deadlineReached || (everyoneOnline && online.every(p => p.character !== undefined))) {
      start(r);
      return;
    }
  }
  if (deadlineReached || eligible.length < 2) {
    for (const p of online) {
      send(p.socket!, { type: 'setup-cancelled', message: 'At least two players must be connected. Use Leave match in the party panel to try again.' });
      p.socket!.close(4000, 'Party incomplete');
    }
    rooms.delete(r.id);
  }
}

function voteForStage(r: Room, p: Player, stage: unknown) {
  const now = Date.now();
  if (r.phase !== 'lobby' || r.platform?.phase !== 'voting' || now >= r.platform.deadline || p.forfeited) return;
  if (!isMatchStage(stage) || p.stageVote === stage) return;
  p.stageVote = stage;
  advanceSetup(r, now);
  if (r.platform.phase === 'voting') announceSetup(r);
}

function chooseCharacter(r: Room, p: Player, ws: WebSocket, value: unknown) {
  if (r.phase !== 'lobby' || r.platform?.phase !== 'selecting' || Date.now() >= r.platform.deadline) return;
  if (typeof value !== 'number' || !Number.isInteger(value) || !CHARACTERS[value]) return;
  if (r.players.some(other => other !== p && !other.forfeited && other.character === value)) {
    send(ws,{type:'pick-error',message:'That character is taken. Choose another.'});
    return;
  }
  p.character = value;
  announceSetup(r);
  advanceSetup(r, Date.now());
}
async function handle(ws:WebSocket,peer:Peer,data:Buffer,isBinary:boolean) {
  if(isBinary){
    const input=readInput(data), r=peer.room,p=peer.player;
    if(!input||!p||p.socket!==ws||r?.phase!=='playing')return;
    const delta=(input.seq-peer.last)&65535;
    if(peer.received&&(!delta||delta>=32768))return;
    peer.received=true;peer.last=input.seq;p.seq=input.seq;
    p.inputX=input.x;p.inputZ=input.z;p.wantDash ||= input.dash && r.tick>=p.stunUntil;p.lastInput=r.tick;
    return;
  }
  const msg=JSON.parse(data.toString()) as Record<string,unknown>;
  if(!msg||typeof msg!=='object')return;
  if(msg.type==='resync'){peer.stream=newStream(peer.stream.compact);return;}
  if(msg.type==='leave'){ws.close(1000,'Left');return;}
  if(peer.room){
    if(peer.player?.socket!==ws)return;
    if(msg.type==='vote-stage')voteForStage(peer.room,peer.player,msg.stage);
    if(msg.type==='pick-character')chooseCharacter(peer.room,peer.player,ws,msg.character);
    if(msg.type==='start'&&!peer.room.platform&&peer.room.players.find(p=>p.socket)?.seat===peer.player?.seat&&
      peer.room.players.filter(p=>p.socket).length>=2)start(peer.room);
    return;
  }
  peer.stream=newStream(msg.sync===SYNC_VERSION);
  const name=typeof msg.name==='string'?msg.name.trim().slice(0,18):'';
  if(msg.type==='create'||msg.type==='practice'){
    const capacity=Number(msg.capacity??6);
    if(!Number.isInteger(capacity)||capacity<2||capacity>6)throw Error('Choose 2–6 players.');
    const r=createRoom(capacity,msg.type==='practice',ARENAS[stageId(msg.stage)]),p=newPlayer(0,name||'P1',r.arena);
    r.players.push(p);attach(ws,peer,r,p);
    if(r.practice)start(r);
    return;
  }
  if(msg.type==='naka'){
    if(!naka||typeof msg.token!=='string'||typeof msg.session!=='string')throw Error('Naka Lite rooms are not configured.');
    const identity=await naka.identify(msg.token);
    if(ws.readyState!==WebSocket.OPEN)return;
    const {session,player}=identity;
    if(session.sessionId!==msg.session||session.status!=='launching'||session.roster.length<2||session.roster.length>6)throw Error('This Naka Lite room is unavailable.');
    let r=[...rooms.values()].find(room=>room.platform?.sessionId===session.sessionId);
    if(!r){
      if(sessions.has(session.sessionId))throw Error('This match has ended.');
      r=createRoom(session.roster.length);
      sessions.add(session.sessionId);
      setTimeout(()=>sessions.delete(session.sessionId),86_400_000).unref();
      r.platform={sessionId:session.sessionId,phase:'waiting',deadline:Date.now()+PARTY_JOIN_MS};
      r.players=session.roster.map((entry,i)=>({...newPlayer(i,entry.username),userId:entry.userId,expires:Date.now()+60_000}));
    }
    const p=r.players.find(entry=>entry.userId===player.userId&&!entry.forfeited);
    if(!p)throw Error('The rejoin window has expired.');
    attach(ws,peer,r,p);
    advanceSetup(r,Date.now());
    return;
  }
  if(msg.type!=='join'&&msg.type!=='resume')return;
  const r=rooms.get(String(msg.room).trim().toUpperCase());
  if(!r)throw Error('Room not found.');
  if(msg.type==='resume'){
    const p=r.players.find(player=>player.token===msg.token&&!player.forfeited);
    if(!p)throw Error('The rejoin window has expired.');
    attach(ws,peer,r,p);
    advanceSetup(r,Date.now());
    return;
  }
  if(r.platform||r.phase!=='lobby'||r.players.length>=r.capacity)throw Error('The room is full or the match has started.');
  const seat=Array.from({length:r.capacity},(_,i)=>i).find(i=>!r.players.some(p=>p.seat===i))!;
  const p=newPlayer(seat,name||'P'+(seat+1),r.arena);
  r.players.push(p);attach(ws,peer,r,p);
}
wss.on('connection',ws=>{
  const peer:Peer={busy:false,last:0,received:false,budget:0,window:Date.now(),stream:newStream()};
  peers.set(ws,peer);
  const deadline=setTimeout(()=>{if(!peer.room)ws.close(4000,'Join timed out');},15_000);
  ws.on('error',()=>ws.terminate());
  ws.on('message',(data,binary)=>{
    const now=Date.now();
    if(now-peer.window>=1000){peer.window=now;peer.budget=0;}
    if(++peer.budget>70){ws.close(1008,'Rate limited');return;}
    // Serialize asynchronous joins. An attached player's actions are handled
    // synchronously and can arrive together, including changes to a vote.
    const joining=!binary&&!peer.room;
    if(joining&&peer.busy)return;
    if(joining)peer.busy=true;
    void handle(ws,peer,data as Buffer,binary).catch(error=>fail(ws,error instanceof SyntaxError?'Invalid request.':String(error.message).slice(0,160)))
      .finally(()=>{if(joining)peer.busy=false;});
  });
  ws.on('close',(code,why)=>{
    clearTimeout(deadline);peers.delete(ws);
    const {player:p,room:r}=peer;
    if(!p||!r||p.socket!==ws)return;
    p.socket=undefined;p.expires=Date.now()+30_000;p.wantDash=false;p.flags=0;
    if(code===1000&&why.toString()==='Left'){
      p.expires=0;p.forfeited=true;p.cart.fill(0);
    }
    if(r.phase==='lobby'){
      if(r.platform){ announceSetup(r); advanceSetup(r, Date.now()); }
      else announceLobby(r);
    }
  });
});
function sync(room:Room) {
  const packet=roomFrame(room);
  for (const player of room.players) {
    const ws=player.socket;
    if (!ws || ws.readyState!==WebSocket.OPEN) continue;
    const peer=peers.get(ws);
    if (!peer) continue;
    if (ws.bufferedAmount>65_536) { ws.terminate(); continue; }
    if (ws.bufferedAmount>8192) {
      peer.stream=newStream(peer.stream.compact);
      continue;
    }
    const {state,ui}=packet(peer.stream,player);
    if (state) ws.send(state);
    if (ui) ws.send(ui);
  }
}
const keepAlive=setInterval(()=>{
  for(const ws of peers.keys())if(ws.readyState===WebSocket.OPEN)ws.ping();
},15_000);
keepAlive.unref();
setInterval(()=>{
  const now=Date.now();
  for(const r of rooms.values()){
    const online=r.players.filter(p=>p.socket).length;
    for(const p of r.players)if(!p.socket&&p.expires&&p.expires<=now){p.expires=0;p.forfeited=true;p.cart.fill(0);if(r.phase==='lobby'&&r.platform)announceSetup(r);}
    if(r.phase==='lobby'&&!r.platform&&r.players.some(p=>p.forfeited)){
      r.players=r.players.filter(p=>!p.forfeited);announceLobby(r);
    }
    if(r.phase==='lobby'&&r.platform){
      advanceSetup(r,now);
      if(!rooms.has(r.id))continue;
    }
    if(r.phase==='finished'||!online){
      if(now-r.activity>90_000){for(const p of r.players)p.socket?.close(1000,'Room closed');rooms.delete(r.id);continue;}
    }else r.activity=now;
    if(r.phase!=='playing')continue;
    step(r);
    if(online && r.tick%2===0)sync(r);
    if(r.tick===MATCH_TICKS){
      for(const p of r.players)if(p.socket)send(p.socket,{type:'result',players:publicResult(r)});
      if(naka&&r.platform)void naka.reportResult({sessionId:r.platform.sessionId,startedAt:r.startedAt,endedAt:now,map:r.arena.id,
        players:rankings(r).map(p=>({userId:p.userId!,rank:p.rank,score:p.score}))}).catch(logResults);
    }
  }
},1000/TICK_RATE);
const port=Number(process.env.PORT??5182);
server.listen(port,process.env.HOST??'0.0.0.0',()=>console.log('Market Dash on port '+port));
