import { driverCheckoutLane } from '../shared/game.ts';
import { RECORD, HEADER, KEYFRAME, FIELD_DELTA, STATE, driverDelta, packCart, writeDriver } from '../shared/protocol.ts';
import { chickenSnapshot } from './chickens.ts';
import { powerPickup, powerStatus } from './powerups.ts';
import type { Room, Player } from './simulation.ts';

type Fields = Record<string,string | undefined>;
type Stream = { compact:boolean; baseline:number; lastAck:number; ui?:Fields };
export function newStream(compact=false):Stream {
  return {compact,baseline:-1,lastAck:-1};
}

// One serialization per room for moving objects. Only the order, cart and
// personal power state vary per connection.
function encode(fields:Record<string,unknown>):Fields {
  const encoded:Fields={};
  for (const key of Object.keys(fields)) encoded[key]=JSON.stringify(fields[key]);
  return encoded;
}

const lastRecords=new WeakMap<Room,Map<number,Uint8Array>>();
export function roomFrame(room:Room) {
  const previous=lastRecords.get(room);
  const records=new Map<number,Uint8Array>();
  const full:Uint8Array[]=[], changed:Uint8Array[]=[], deltas:Uint8Array[]=[];
  let all=0, mask=0;
  for (const player of [...room.players].sort((a,b)=>a.seat-b.seat)) {
    const bytes=writeDriver(player);
    records.set(player.seat,bytes);
    all |= 1<<player.seat;
    full.push(bytes);
    const prior=previous?.get(player.seat);
    if (!prior) continue;
    const delta=driverDelta(bytes,prior);
    if (!delta) continue;
    mask |= 1<<player.seat;
    changed.push(bytes);
    deltas.push(delta);
  }
  lastRecords.set(room,records);
  const shared=encode({
    powers:room.players.filter(q=>q.speedUntil>room.tick||q.powerShieldUntil>room.tick).map(q=>[q.seat,q.speedUntil,q.powerShieldUntil]),
    checkout:room.players.reduce((mask,q)=>{
      const lane=q.socket&&q.delivery?driverCheckoutLane(q,room.arena):-1;
      return lane<0?mask:mask|(1<<lane);
    },0),
    sales:room.sales,
    scans:room.players.filter(q=>q.socket&&q.delivery).map(q=>[q.seat,q.delivery]),
    blasts:room.blasts,thunder:room.thunder,chickens:room.chickens.map(chickenSnapshot),flashSale:room.flashSale,
    iceWave:room.iceWave,ice:room.players.flatMap(q=>q.ice && q.ice.until>room.tick ? [[q.seat,q.ice.until,q.ice.mode]] : []),
    powerups:room.powerups.map(powerPickup),
    stock:room.supplies.reduce((bits,t,i)=>bits|(t<=room.tick?1<<i:0),0),
    drops:room.drops.map(d=>[d.id,Math.round(d.x*256),Math.round(d.z*256),d.type,d.owner]),
  });
  const players=room.players.map(q=>[q.seat,q.name,q.score,q.cart.reduce((a,b)=>a+b,0),q.forfeited,packCart(q.cart)] as const);
  const tick=room.tick;
  const keyframe=!previous || tick%60===0 || previous.size!==records.size;
  const useDeltas=deltas.reduce((n,d)=>n+d.length,0)<changed.length*RECORD;

  return function packet(stream:Stream,p:Player) {
    const fields={...shared,...encode({
      players:players.map(row=>row[0]===p.seat ? [...row.slice(0,5),0] : row),
      order:p.order,cart:p.cart,delivered:p.delivered,delivery:p.delivery,power:powerStatus(p),
    })};
    const prior=stream.ui;
    const keys=Object.keys(fields);
    const updates=prior ? keys.filter(k=>fields[k]!==prior[k]) : keys;
    let ui:string|undefined;
    if (updates.length) {
      const patch=stream.compact && !!prior;
      const parts=(patch?updates:keys).filter(k=>patch || fields[k]!==undefined)
        .map(k=>'"'+k+'":'+(fields[k]??'null'));
      ui='{"type":"'+(patch?'patch':'ui')+'",'+parts.join(',')+'}';
      stream.ui=fields;
    }

    // Skipping a congested peer always invalidates both baselines. Keyframes
    // otherwise refresh the driver records without repeating the whole HUD.
    const fullState=keyframe || stream.baseline<0;
    let state:Buffer|undefined;
    if (fullState || mask || p.seq!==stream.lastAck || (ui && stream.compact)) {
      const compact=stream.compact && !fullState && useDeltas;
      const header=Buffer.alloc(HEADER);
      header[0]=STATE;
      header.writeUInt16LE(tick,1);
      header.writeUInt16LE(fullState?tick:stream.baseline,3);
      header.writeUInt16LE(p.seq,5);
      header[7]=fullState?all:mask;
      header[8]=fullState?KEYFRAME:compact?FIELD_DELTA:0;
      state=Buffer.concat([header,...(fullState?full:compact?deltas:changed)]);
      stream.baseline=tick;
      stream.lastAck=p.seq;
    }
    return {state,ui};
  };
}
