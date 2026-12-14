// Replay identical quantized inputs and room snapshots through both encoders.
// Measures application payload only, excluding lobby, WS/TLS and HTTP assets.
import assert from 'node:assert/strict';
import { ARENAS, MATCH_TICKS, TICK_RATE } from '../shared/game.ts';
import { decodeDrivers, encodeInput, readInput, type Driver } from '../shared/protocol.ts';
import { WALK_SPEED, PowerKind, CHICKEN_LIFE_TICKS } from '../shared/powerups.ts';
import { newPlayer, type Room } from '../server/simulation.ts';
import { newStream, roomFrame } from '../server/sync.ts';

function benchmark(count:number, chase:boolean) {
  const arena=ARENAS.supermarket;
  const players=Array.from({length:count},(_,i)=>newPlayer(i,'Shopper '+(i+1),arena));
  const room:Room={id:'BENCH',arena,capacity:count,players,supplies:arena.stock.map(()=>0),drops:[],
    nextDrop:0,tick:0,sales:[0,0,0],blasts:[],thunder:[],chickens:[],powerups:[],nextPowerAt:0,nextPowerId:0,
    phase:'playing',startedAt:0,activity:0,practice:false};
  const receivers=players.map(()=>[false,true].map(compact=>({
    stream:newStream(compact),drivers:new Map<number,Driver>(),ui:{} as Record<string,unknown>,
    down:0,up:0,states:0,
  })));
  for(let tick=1;tick<=MATCH_TICKS;tick++) {
    room.tick=tick;
    // Continuous movement, including diagonal turns, alternating every second.
    for (const p of players) {
      const angle=(Math.floor((tick-1)/TICK_RATE)+p.seat)*Math.PI/4;
      const x=Math.sin(angle),z=Math.cos(angle);
      if ((tick-1)%3===0) {
        p.seq++;
        for (const receiver of receivers[p.seat]) {
          const packet=encodeInput(p.seq,tick,x,z,tick%150===1,receiver.stream.compact);
          receiver.up+=packet.byteLength;
          const input=readInput(new Uint8Array(packet))!;
          p.vx=input.x*WALK_SPEED; p.vz=input.z*WALK_SPEED;
          if (input.dash) p.dash=tick+120;
        }
      }
      p.heading=angle; p.x+=p.vx/TICK_RATE; p.z+=p.vz/TICK_RATE;
    }
    if (tick%2) continue;
    if (tick%(4*TICK_RATE)===0) {
      const id=++room.nextPowerId;
      if (room.powerups.length===5) room.powerups.shift();
      room.powerups.push({id,x:7+id%13,z:10,kind:PowerKind.Speed,expires:tick+600});
      const player=players[id%count];
      player.cart[0]^=1;
      if (!player.cart[0]) player.score+=10;
    }
    const interval=40*TICK_RATE;
    const elapsed=tick%interval;
    room.chickens=chase && elapsed<CHICKEN_LIFE_TICKS ? [{
      id:100+Math.floor(tick/interval),owner:0,target:1,x:8+elapsed/20,z:10+Math.cos(tick/10),
      heading:Math.sin(tick/13),phase:0,phaseTick:tick-elapsed,expires:tick-elapsed+CHICKEN_LIFE_TICKS,nextRoute:0,route:[],
    }] : [];
    const packet=roomFrame(room);
    for(const p of players) {
      const pair=receivers[p.seat];
      for(const receiver of pair) {
        const {state,ui}=packet(receiver.stream,p);
        if(state){
          receiver.down+=state.byteLength;
          receiver.states++;
          const decoded=decodeDrivers(new DataView(state.buffer,state.byteOffset,state.byteLength),receiver.drivers);
          assert(decoded);
          receiver.drivers=decoded;
        }
        if(ui){
          receiver.down+=Buffer.byteLength(ui);
          const {type,...fields}=JSON.parse(ui);
          if(type==='ui') receiver.ui=fields;
          else for(const [key,value] of Object.entries(fields)){
            if(value===null) delete receiver.ui[key];
            else receiver.ui[key]=value;
          }
        }
      }
      assert.deepEqual(pair[0].drivers,pair[1].drivers);
      assert.deepEqual(pair[0].ui,pair[1].ui);
    }
  }
  return ['legacy','compact'].map((format,i)=>{
    const seconds=MATCH_TICKS/TICK_RATE;
    const perSecond=(key:'up'|'down'|'states')=>receivers.reduce((n,pair)=>n+pair[i][key],0)/seconds/count;
    return {players:count,chase,format,'states/s':perSecond('states'),'down B/s':Math.round(perSecond('down')),
      'up B/s':Math.round(perSecond('up'))};
  });
}
console.table([benchmark(2,false),benchmark(6,false),benchmark(6,true)].flat());
