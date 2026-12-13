import type { StageId } from '../shared/game.ts';

// Eight eighth-notes per bar. Zero leaves space for the answering instrument.
// Bass roots and upper voicings are independent so the chords can move smoothly.
type Chart = {
  bpm: number;
  swing: number;
  chords: number[][];
  hook: number[][];
  answer: number[][];
};
export const tracks: Record<StageId, Chart> = {
  supermarket: {
    bpm: 122, swing: .13,
    chords: [[36,55,60,64,69],[45,55,60,64,67],[38,57,60,65,69],[43,55,59,62,65],
      [40,55,59,62,67],[45,55,60,64,67],[38,57,60,65,69],[43,57,59,62,65]],
    hook: [[76,0,79,81,0,79,76,0],[72,0,0,69,72,0,74,0],[77,0,81,84,0,81,77,74],[0,71,74,0,79,0,0,74],
      [76,0,79,83,0,79,76,0],[81,0,0,79,76,0,72,0],[74,77,0,81,0,77,74,0],[71,0,74,0,72,0,0,0]],
    answer: [[0,67,69,0,72,0,0,76],[0,64,67,0,69,0,72,0],[0,65,69,0,74,0,77,0],[79,0,77,74,0,71,0,0]],
  },
  'night-market': {
    bpm: 106, swing: .08,
    chords: [[38,57,60,65,69],[43,55,58,62,69],[41,57,60,65,69],[36,55,60,64,67],
      [38,57,60,65,69],[34,53,58,62,69],[36,55,60,64,67],[38,57,60,65,69]],
    hook: [[69,72,0,74,0,77,74,0],[0,67,70,0,74,0,0,72],[69,0,65,67,69,0,72,0],[67,0,0,0,0,64,67,0],
      [69,72,0,74,0,81,77,0],[74,0,0,70,0,65,0,70],[72,0,76,79,0,76,72,0],[74,0,0,0,0,0,0,0]],
    answer: [[0,62,0,65,69,0,65,0],[67,0,0,70,74,0,0,67],[0,65,0,69,72,0,77,0],[76,0,72,0,67,0,0,0]],
  },
  'japanese-market': {
    bpm: 112, swing: 0,
    chords: [[45,57,60,64],[41,57,60,65],[43,55,62,67],[40,55,59,64],
      [41,57,60,65],[43,55,62,67],[45,57,60,64],[45,52,57,64]],
    hook: [[81,0,76,79,0,76,72,0],[69,0,0,72,0,0,76,0],[74,0,79,0,74,72,0,67],[76,0,0,0,0,72,74,0],
      [76,0,81,84,0,81,0,76],[79,0,74,0,72,0,67,0],[69,0,72,74,76,0,72,0],[69,0,0,0,0,0,0,0]],
    answer: [[0,0,64,0,69,72,0,76],[0,0,69,0,72,0,76,0],[0,0,67,0,74,0,79,0],[76,0,0,0,0,0,67,0]],
  },
  'seoul-pop-market': {
    bpm: 120, swing: 0,
    chords: [[43,59,62,66,69],[45,57,61,64,71],[42,57,61,66,69],[47,59,62,66,69],
      [43,59,62,66,69],[45,57,61,64,71],[38,57,62,66,69],[47,59,62,66,69]],
    hook: [[0,78,78,0,0,74,76,78],[0,81,0,76,0,0,73,0],[0,78,78,0,0,73,76,78],[74,0,0,71,0,0,0,0],
      [0,78,78,0,0,81,83,85],[0,88,0,85,81,0,0,76],[78,0,81,0,0,78,74,0],[71,0,0,0,0,74,76,0]],
    answer: [[71,0,0,74,0,78,0,0],[73,0,0,76,0,81,0,0],[69,0,0,73,0,76,0,0],[71,0,0,74,0,78,0,0]],
  },
};

export const SEOUL_BPM = tracks['seoul-pop-market'].bpm;
export const pitch = (note: number) => 440 * 2 ** ((note - 69) / 12);

type Percussion = (bus:GainNode, time:number, length:number, cutoff:number, gain:number, filter:BiquadFilterType) => void;

export function createBand(ctx: BaseAudioContext, bus: GainNode, noise: Percussion) {
  // Reuse the harmonic tables for all voices. The two quiet, offset taps give
  // the lead some space without delaying the drums or the gameplay cues.
  const wave = (...partials: number[]) =>
    ctx.createPeriodicWave(new Float32Array(partials.length+1), new Float32Array([0,...partials]));
  const keys = wave(1,.34,.13,.055);
  const wood = wave(1,.08,.035,.32,.04,.02,.015,.07);
  const strings = wave(1,.42,.56,.14,.27,.08,.1,.14);
  const synth = wave(1,.34,.31,.17,.09,.07,.048);
  const bass = wave(1,.45,.20,.09);
  const lead = ctx.createGain();
  lead.connect(bus);
  for (const side of [-1,1]) {
    const delay = ctx.createDelay();
    delay.delayTime.value = side<0 ? .119 : .244;
    const echo = ctx.createGain();
    echo.gain.value = side<0 ? .12 : .085;
    const pan = ctx.createStereoPanner();
    pan.pan.value = side*.77;
    lead.connect(delay).connect(echo).connect(pan).connect(bus);
  }
  function note(dest: GainNode, t:number, midi:number, length:number, level:number,
    shape:PeriodicWave, detune = 0, bend = 0) {
    const osc = ctx.createOscillator(), env = ctx.createGain();
    osc.setPeriodicWave(shape);
    osc.frequency.value = pitch(midi);
    osc.detune.setValueAtTime(detune + bend,t);
    osc.detune.linearRampToValueAtTime(detune,t+.055);
    env.gain.setValueAtTime(0,t);
    env.gain.linearRampToValueAtTime(level,t+.009);
    env.gain.exponentialRampToValueAtTime(level*.30,t+length*.65);
    env.gain.exponentialRampToValueAtTime(.0001,t+length);
    osc.connect(env).connect(dest);
    osc.start(t); osc.stop(t+length+.005);
  }

  return (stage: StageId, step: number, at: number) => {
    const chart = tracks[stage], unit = 30/chart.bpm;
    const bar = Math.floor(step/8)%32, i = step%8;
    const t = at + (i%2)*chart.swing*unit;
    const pop = stage==='seoul-pop-market', night = stage==='night-market';
    const japan = stage==='japanese-market';
    const bridge = bar>=16 && bar<24;
    const [root,...chord] = chart.chords[bar%8];
    const tune = bridge ? chart.answer[bar%4] : chart.hook[bar%8];
    const melody = tune[i];
    if (melody) {
      const length = unit*(tune[i+1] ? 1.06 : 1.92);
      const timbre = bridge ? keys : japan ? strings : night ? wood : pop ? synth : keys;
      note(lead,t,melody,length,.105,timbre,0,japan ? -37 : pop ? -18 : 0);
      if (pop) note(lead,t+.009,melody,length,.05,synth,9);
      if (japan || night) note(lead,t,melody+12,.09,.036,wood);
      if (bar>=24) note(lead,t+.014,melody-12,length,.055,keys);
    } else if (bar>=8 && !bridge && i%2) {
      note(lead,t,chord[(i+bar)%chord.length]+12,unit*1.4,.042,wood);
    }

    if (japan || night) {
      const finger = (japan ? [0,-1,2,1,-1,2,1,-1] : [-1,1,-1,2,0,-1,3,2])[i];
      if (finger>=0) note(bus,t,chord[finger],unit*2,.064,japan ? strings : keys);
    } else if (pop ? i%2 && !bridge : i===2 || i===5) {
      chord.forEach((pitch,k)=>note(bus,t+.009*k,pitch,unit*1.22,.039,pop ? synth : keys));
    }
    if (i===0 || i===4 || (pop && i%4===3) || (night && i===3) || (!pop && i===7 && bar%2===1)) {
      const jump = i%2 ? 12 : i===4 && !pop ? 7 : 0;
      note(bus,t,root+jump,unit*(jump===12 ? .87 : 2.3),jump===12 ? .10 : .19,bass);
    }
    if (bridge && bar<20) return;
    if (i===0 || i===4 || (pop && i%2===0) || (night && i===3)) {
      note(bus,t,japan ? 42 : 32,pop ? .22 : .17,pop ? .24 : .17,bass,0,1550);
      noise(bus,t,.032,1300,.05,'bandpass');
    }
    if (i===2 || i===6) {
      if (japan || night) note(bus,t,night ? 59 : 67,.092,.11,wood,0,240);
      noise(bus,t,pop ? .175 : .105,1850,pop ? .14 : .075,'bandpass');
      if (pop) noise(bus,t+.019,.095,3200,.092,'highpass');
    }
    if (i%2 || bar>=24) noise(bus,t,i===7 ? .14 : .055,6500,i%2 ? .041 : .022,'highpass');
    if (bar%4===3 && i>=6) {
      note(bus,t+unit*.5,51-(i-6)*5,.115,.09,wood,0,270);
      noise(bus,t+unit*.5,.084,2400,.066,'bandpass');
    }
  };
}
