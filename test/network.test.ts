import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS } from '../shared/game.ts';
import { encodeInput, readInput, decodeDrivers, HEADER, KEYFRAME, FIELD_DELTA } from '../shared/protocol.ts';
import { newPlayer, type Room } from '../server/simulation.ts';
import { roomFrame, newStream } from '../server/sync.ts';
import { RemoteClock } from '../src/remote-clock.ts';

function fixture():Room {
  const arena=ARENAS.supermarket;
  return { id:'TEST',capacity:6,arena,players:[newPlayer(3,'🥕 "shopper"'),newPlayer(0,'host')],
    supplies:arena.stock.map(()=>0),drops:[],nextDrop:0,tick:2,sales:[0,0,0],blasts:[],thunder:[],
    chickens:[],powerups:[],nextPowerAt:Infinity,nextPowerId:0,phase:'playing',startedAt:0,activity:0,practice:false };
}
const view=(buf:Buffer)=>new DataView(buf.buffer,buf.byteOffset,buf.byteLength);

test('5-byte inputs preserve legacy axes, dash and sequence including wrap',()=>{
  for(const seq of [65534,65535,0,1]) for(const dash of [true,false]) for(const x of [-1,0,.65,1]){
    const input=new Uint8Array(encodeInput(seq,300,x,-.75,dash,true));
    assert.equal(input.length,5);
    assert.deepEqual(readInput(input),readInput(new Uint8Array(encodeInput(seq,300,x,-.75,dash))));
    assert.equal(readInput(input.subarray(1)),undefined);
  }
  assert.equal(readInput(Uint8Array.of(3,0,0,128,0)),undefined);
});

test('driver fields round-trip exactly for mixed clients, including sparse seats and keyframes',()=>{
  const room=fixture(), driver=room.players[0], v1=newStream(), v2=newStream(true);
  let packet=roomFrame(room);
  const first=packet(v2,driver).state!;
  assert.equal(first[8],KEYFRAME);
  const initial=decodeDrivers(view(first),new Map())!;
  assert.deepEqual([...initial.keys()],[0,3]);
  packet(v1,driver);
  driver.x+=.5;
  room.tick+=2;
  packet=roomFrame(room);
  const delta=packet(v2,driver).state!;
  assert.equal(delta.length,HEADER+3);
  assert.equal(delta[8],FIELD_DELTA);
  assert.equal(delta[7],1<<3);
  const next=decodeDrivers(view(delta),initial)!;
  assert.deepEqual(next,decodeDrivers(view(packet(v1,driver).state!),initial));
  assert.equal(initial.get(3)!.x,next.get(3)!.x-.5);
  assert.equal(decodeDrivers(view(delta),new Map()),undefined);
  for(let n=0;n<delta.length;n++) assert.equal(decodeDrivers(view(delta.subarray(0,n)),initial),undefined);
  assert.equal(decodeDrivers(view(Buffer.concat([delta,Buffer.of(0)])),initial),undefined);
  room.tick+=2;
  assert.deepEqual(roomFrame(room)(v2,driver),{state:undefined,ui:undefined});
  driver.vx=-18;driver.vz=2;driver.heading=-Math.PI/4;driver.dash=777;driver.shield=800;driver.flags=255;
  driver.seq=65535;room.tick+=2;
  packet=roomFrame(room);
  const changes=packet(v2,driver).state!;
  assert.equal(changes.readUInt16LE(5),65535);
  assert.deepEqual(decodeDrivers(view(changes),next),decodeDrivers(view(packet(v1,driver).state!),next));
  room.tick=60;
  assert.equal(roomFrame(room)(v2,driver).state![8],KEYFRAME);
});

test('world patches clear expired events, preserve private orders and reset after backpressure',()=>{
  const room=fixture(), [a,b]=room.players;
  const stream=newStream(true);
  a.cart[0]=1;
  room.flashSale=[1,200];
  room.iceWave={id:12,tick:2,x:2,z:5,caster:0};
  const first=JSON.parse(roomFrame(room)(stream,a).ui!);
  assert.equal(first.type,'ui');
  assert.deepEqual(first.cart,a.cart);
  assert.equal(first.players[0][5],0);
  room.tick+=2;
  room.flashSale=room.iceWave=undefined;
  b.cart[0]=2;
  const packet=roomFrame(room);
  const patch=JSON.parse(packet(stream,a).ui!);
  assert.deepEqual(Object.keys(patch).sort(),['flashSale','iceWave','players','type']);
  assert.equal(patch.type,'patch');
  assert.equal(patch.flashSale,null);
  assert.equal(patch.iceWave,null);
  assert.equal(patch.players[1][5],2);
  const reconnect=packet(newStream(true),b);
  assert.equal(reconnect.state![8],KEYFRAME);
  assert.deepEqual(JSON.parse(reconnect.ui!).cart,b.cart);
  assert.equal(JSON.parse(reconnect.ui!).players[0][5],1);
});

test('interpolation absorbs uneven arrivals, never rewinds, and sheds delay on a clean link',()=>{
  const clock=new RemoteClock();
  let previous=-Infinity;
  for(let i=0;i<240;i++){
    const now=i*1000/15;
    clock.sample(i*2,now+(i<90 && i%2 ? 54 : 0));
    const target=clock.target(now);
    assert(target>previous);
    assert(now-target<=150.001 && now-target>=83);
    if(i===89)assert(now-target>140);
    if(i===239)assert(now-target<85);
    previous=target;
  }
});
