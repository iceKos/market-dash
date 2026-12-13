import { TICK_RATE } from '../shared/game.ts';
import { ICE_TICKS } from '../shared/powerups.ts';

// One shared cue per cast. The break lands on the same tick as the thaw.
export function iceSound(ctx: BaseAudioContext) {
  const release = ICE_TICKS / TICK_RATE, rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(rate*(release+.72)), rate);
  const out = buffer.getChannelData(0);
  const tau = Math.PI*2;
  let low=0, high=0, phase=0;
  for (let i=0; i<rate*1.07; i++) {
    const t=i/rate;
    const air=Math.random()*2-1;
    const sweep=Math.sin(Math.PI*t/.89)**2;
    low+=.045*(air-low);
    high+=(.09+.33*sweep)*(air-high);
    phase+=tau*(255+590*sweep)/rate;
    const wind=.76*(high-low)+.055*Math.sin(phase);
    out[i]=wind*Math.min(1,t/.14)*Math.exp(-t*3.2);
  }
  function ring(start:number, hz:number, decay:number, gain:number, end=hz) {
    const from=Math.round(start*rate);
    let angle=0;
    for(let i=from;i<Math.min(out.length,from+rate*decay*6);i++) {
      const t=(i-from)/rate;
      angle+=tau*(end+(hz-end)*Math.exp(-t/decay))/rate;
      out[i]+=Math.sin(angle)*gain*Math.exp(-t/decay)*Math.min(1,t*720);
    }
  }
  function crack(at:number, gain:number) {
    const start=Math.round(at*rate);
    let air=0;
    for(let i=0;i<rate*.12;i++) {
      const white=Math.random()*2-1;
      air+=.31*(white-air);
      out[start+i]+=(white-air)*Math.exp(-i/(rate*.016))*gain;
    }
    ring(at,390,.027,gain*.62,93);
    ring(at+.002,2380,.019,gain*.29,1300);
  }
  ring(0,285,.127,.23,52);
  crack(.09,.23); crack(.235,.34); crack(.29,.55);
  [740,1109,1480,2217].forEach((hz,i)=>ring(.12+i*.06,hz,.15,.1));
  // Pairs of short, hollow taps for teeth chattering.
  for(const at of [.48,.54,.61,.82,.88,.94,1.01]) {
    ring(at,940,.014,.16,555); ring(at,1700,.009,.075);
  }
  for (const [offset,gain] of [[.4,.15],[.34,.21],[.21,.22],[.11,.29]]) crack(release-offset,gain);
  crack(release,.64); crack(release+.038,.45);
  ring(release,181,.09,.32,48);
  [1175,1865,1480,2217,2960,1661,2489,2959,3729].forEach((hz,i)=>{
    const at=release+.016+.011*i+.003*i*i;
    crack(at,.21-i*.018);
    ring(at,hz,.096,.093-i*.006);
    ring(at,hz*1.53,.063,.032);
  });
  for (let i=0;i<out.length;i++) out[i]=Math.tanh(out[i])*Math.min(1,(out.length-i)/(.025*rate));
  return buffer;
}
