export const INPUT = 1;
export const STATE = 2;
export const SYNC_VERSION = 2;
export const KEYFRAME = 1;
export const FIELD_DELTA = 2;
const SHORT_INPUT = 3;
const SHORT_DASH = 4;
export const HEADER = 9;
export const RECORD = 14;
export const DASHING = 1 << 1;
export const HIT_TAKEN = 1 << 2;
export const HIT_LANDED = 1 << 3;
export const HIT_DIRECTION_SHIFT = 4;
export const KNOCKBACK = 1 << 7;
export type Driver = { x:number;z:number;vx:number;vz:number;heading:number;flags:number;dash:number;shield:number };
export function encodeInput(sequence:number,tick:number,x:number,z:number,dash:boolean,compact=false) {
  if (compact) {
    // The simulation only consumes sequence, axes and the dash edge.
    return Uint8Array.of(dash ? SHORT_DASH : SHORT_INPUT,sequence,sequence>>>8,Math.round(x*127),Math.round(z*127)).buffer;
  }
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
  const compact=data.byteLength===5 && (data[0]===SHORT_INPUT || data[0]===SHORT_DASH);
  if (!compact && (data.byteLength !== 8 || data[0] !== INPUT || data[7] > 1)) return;
  const v = new DataView(data.buffer,data.byteOffset,data.byteLength);
  const x = v.getInt8(compact ? 3 : 5) / 127;
  const z = v.getInt8(compact ? 4 : 6) / 127;
  if (Math.abs(x) > 1 || Math.abs(z) > 1) return;
  const length = Math.max(1,Math.hypot(x,z));
  return { seq:v.getUint16(1,true), x:x/length, z:z/length, dash:compact ? data[0]===SHORT_DASH : data[7] === 1 };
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


// One bit per quantized field. Changed values are absolute, never integrated.
const offsets = [0,2,4,6,8,9,10,12,RECORD];
export function driverDelta(current:Uint8Array, previous:Uint8Array) {
  const bytes = new Uint8Array(RECORD+1);
  let end=1;
  for (let field=0;field<8;field++) {
    const start=offsets[field], last=offsets[field+1]-1;
    if (current[start]===previous[start] && current[last]===previous[last]) continue;
    bytes[0]|=1<<field;
    bytes[end++]=current[start];
    if (last!==start) bytes[end++]=current[last];
  }
  return end===1 ? undefined : bytes.subarray(0,end);
}

// Decode into a fresh map so malformed packets cannot damage the last baseline
// or mutate snapshots still being interpolated.
export function decodeDrivers(data:DataView, current:ReadonlyMap<number,Driver>) {
  if (data.byteLength<HEADER || data.getUint8(0)!==STATE) return;
  const seats=data.getUint8(7), flags=data.getUint8(8);
  if (seats>63 || flags>FIELD_DELTA) return;
  const next=flags===KEYFRAME ? new Map<number,Driver>() : new Map(current);
  let offset=HEADER;
  for(let seat=0;seat<6;seat++) {
    if (!(seats & 1<<seat)) continue;
    if (flags!==FIELD_DELTA) {
      if (offset+RECORD>data.byteLength) return;
      next.set(seat,readDriver(data,offset));
      offset+=RECORD;
      continue;
    }
    const previous=current.get(seat);
    if (!previous || offset>=data.byteLength) return;
    const fields=data.getUint8(offset++);
    if (!fields) return;
    const bytes=writeDriver(previous);
    for (let i=0;i<8;i++) {
      if (!(fields & 1<<i)) continue;
      for(let j=offsets[i];j<offsets[i+1];j++) {
        if (offset>=data.byteLength) return;
        bytes[j]=data.getUint8(offset++);
      }
    }
    next.set(seat,readDriver(new DataView(bytes.buffer),0));
  }
  return offset===data.byteLength ? next : undefined;
}
