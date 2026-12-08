export const INPUT = 1;
export const STATE = 2;
export const HEADER = 9;
export const RECORD = 14;
export const DASHING = 1 << 1;
export const HIT_TAKEN = 1 << 2;
export const HIT_LANDED = 1 << 3;
export const HIT_DIRECTION_SHIFT = 4;
export const KNOCKBACK = 1 << 7;
export type Driver = { x:number;z:number;vx:number;vz:number;heading:number;flags:number;dash:number;shield:number };
export function encodeInput(sequence:number,tick:number,x:number,z:number,dash:boolean) {
  const data = new DataView(new ArrayBuffer(8));
  data.setUint8(0, INPUT);
  data.setUint16(1, sequence, true);
  data.setUint16(3, tick, true);
  data.setInt8(5, Math.round(x * 127));
  data.setInt8(6, Math.round(z * 127));
  data.setUint8(7, Number(dash));
  return data.buffer;
}
export function readInput(data: Uint8Array) {
  if (data.byteLength !== 8 || data[0] !== INPUT || data[7] > 1) return;
  const v = new DataView(data.buffer,data.byteOffset,data.byteLength);
  const x = v.getInt8(5) / 127;
  const z = v.getInt8(6) / 127;
  if (Math.abs(x) > 1 || Math.abs(z) > 1) return;
  const length = Math.max(1,Math.hypot(x,z));
  return { seq:v.getUint16(1,true), x:x/length, z:z/length, dash:data[7] === 1 };
}
export function writeDriver(p:Driver) {
  const bytes = new Uint8Array(RECORD);
  const v = new DataView(bytes.buffer);
  v.setUint16(0, Math.round(p.x*256),true);
  v.setUint16(2, Math.round(p.z*256),true);
  v.setInt16(4, Math.round(p.vx*256),true);
  v.setInt16(6, Math.round(p.vz*256),true);
  v.setUint8(8, Math.round(p.heading*256/(2*Math.PI)) & 255);
  v.setUint8(9,p.flags);
  v.setUint16(10,p.dash,true);
  v.setUint16(12,p.shield,true);
  return bytes;
}
export function readDriver(v:DataView,i:number):Driver {
  return { x:v.getUint16(i,true)/256,z:v.getUint16(i+2,true)/256,
    vx:v.getInt16(i+4,true)/256,vz:v.getInt16(i+6,true)/256,heading:v.getUint8(i+8)*2*Math.PI/256,
    flags:v.getUint8(i+9),dash:v.getUint16(i+10,true),shield:v.getUint16(i+12,true) };
}

// A cart holds up to five items, so each product count fits in three bits.
export function packCart(counts: readonly number[]) {
  return counts.reduce((packed, count, type) => packed | (count << (type * 3)), 0);
}

export function unpackCart(packed: number, productCount: number) {
  return Array.from({ length: productCount }, (_, type) => (packed >>> (type * 3)) & 7);
}
