import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, CHECKOUT_TICKS, FLASH_SALE_TICKS, type Arena } from '../shared/game.ts';
import { newPlayer, step, type Room } from '../server/simulation.ts';

function saleAt(arena:Arena, type:number) {
  const player = newPlayer(0,'Shopper',arena);
  const index = arena.stock.findIndex(s => s.type === type);
  const shelf = arena.shelves.findIndex(s => s.types.includes(type));
  assert(index >= 0 && shelf >= 0);
  const {x,z} = arena.stock[index];
  Object.assign(player,{x,z,heading:0,socket:{}});
  const room:Room = {
    id:'SALE', capacity:2, arena, players:[player], supplies:arena.stock.map(()=>0),
    drops:[], nextDrop:0, sales:[0,0,0], blasts:[], thunder:[], chickens:[], powerups:[],
    nextPowerAt:Infinity, nextPowerId:0, tick:100, phase:'playing', startedAt:0, activity:0,
    practice:false, flashSale:[shelf,100+FLASH_SALE_TICKS],
  };
  return {room,player,index};
}

for(const arena of Object.values(ARENAS)) {
  test(arena.name + ': Flash Sale leaves unlisted stock and drops for other shoppers',()=>{
    const type=arena.orders[0].indexOf(0);
    const {room,player,index}=saleAt(arena,type);
    step(room);
    assert.equal(player.cart[type],0);
    assert.equal(room.supplies[index],0);
    Object.assign(player,arena.spawns[0]);
    room.drops.push({id:1,x:player.x,z:player.z,type,owner:1,land:0,lock:0,end:500});
    step(room);
    assert.equal(player.cart[type],0);
    assert.equal(room.drops.length,1);
    const other=newPlayer(1,'Rival',arena);
    other.order=[...arena.orders.find(order=>order[type]>0)!];
    Object.assign(other,{x:player.x,z:player.z,socket:{}});
    Object.assign(player,arena.spawns[5]);
    room.players.push(other);
    step(room);
    assert.equal(other.cart[type],1);
    assert.equal(room.drops.length,0);
  });

  test(arena.name + ': sale items count only up to the remaining order quantity',()=>{
    const {room,player,index}=saleAt(arena,0);
    step(room);
    assert.equal(player.cart[0],1);
    room.supplies[index]=0;
    step(room);
    assert.equal(player.cart[0],1);
    assert.equal(room.supplies[index],0);
    Object.assign(player,arena.pads[0]);
    for(let i=0;i<=CHECKOUT_TICKS;i++) step(room);
    assert.equal(player.score,20);
    assert.equal(player.delivered[0],1);
    const {x,z}=arena.stock[index];
    Object.assign(player,{x,z});
    step(room);
    assert.equal(player.cart[0],0);
    assert.equal(room.supplies[index],0);
  });
}

test('only listed goods from the sale shelf double at checkout, and the completion bonus stays flat',()=>{
  const {room,player}=saleAt(ARENAS.supermarket,0);
  Object.assign(player,room.arena.pads[0]);
  player.cart=[...player.order];
  for(let i=0;i<=CHECKOUT_TICKS;i++)step(room);
  assert.equal(player.score,20+10+10+20);
  assert.equal(player.orders,1);
});

test('sale ending on the scan completion tick gives regular points',()=>{
  const {room,player}=saleAt(ARENAS.supermarket,0);
  step(room);
  Object.assign(player,room.arena.pads[0]);
  room.flashSale=[0,room.tick+1+CHECKOUT_TICKS];
  for(let i=0;i<=CHECKOUT_TICKS;i++)step(room);
  assert.equal(player.score,10);
});

test('checkout ignores excess and unlisted items even in a stale sale cart',()=>{
  const {room,player}=saleAt(ARENAS.supermarket,0);
  Object.assign(player,room.arena.pads[0]);
  player.cart[0]=2;
  player.cart[1]=1;
  for(let i=0;i<=CHECKOUT_TICKS;i++)step(room);
  assert.equal(player.score,20);
  assert.deepEqual(player.delivered,[1,0,0,0,0,0]);
  assert.ok(player.cart.every(count=>count===0));
});

test('Night Market: passing the bao next to the last Dim sum during ×2 leaves only one Dim sum in the cart',()=>{
  const arena=ARENAS['night-market'];
  const bao=3, dimSum=5;
  const {room,player,index}=saleAt(arena,dimSum);
  const bunIndex=arena.stock.findIndex(s=>s.type===bao);
  const bun=arena.stock[bunIndex], basket=arena.stock[index];
  player.orders=1;
  player.order=[...arena.orders[1]];
  player.delivered=[0,0,1,0,1,0,0]; // Taro tea and Fresh coconut already scanned.
  player.heading=-Math.PI/2;
  // Both pickup circles overlap on the front row of this stall.
  player.x=(bun.x+basket.x)/2;
  player.z=basket.z;
  step(room);
  assert.deepEqual(player.cart,[0,0,0,0,0,1,0]);
  assert.equal(room.supplies[bunIndex],0);
  assert.ok(room.supplies[index]>room.tick);
  Object.assign(player,arena.pads[2]);
  for(let i=0;i<=CHECKOUT_TICKS;i++)step(room);
  assert.equal(player.score,40); // 20 for Dim sum and 20 for completing the order.
  assert.equal(player.orders,2);
});
