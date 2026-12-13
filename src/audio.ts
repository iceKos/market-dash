import { iceSound } from './ice-audio.ts';
import { thunderClap } from './thunder-audio.ts';
import { createBand, tracks, pitch, SEOUL_BPM } from './soundtrack.ts';
import { TICK_RATE, type StageId } from '../shared/game.ts';
import { BOMB_WARNING_SECONDS, WALK_SPEED, type PowerPickup } from '../shared/powerups.ts';

export type GameSound =
  'fuse' | 'block' | 'stage-reveal' | 'click' | 'select' | 'error' | 'start' | 'finish' | 'pickup' | 'dash' |
  'chicken' | 'chicken-hit' | 'thunder' | 'freeze' | 'hit' | 'spill' | 'boost' | 'shield' | 'scan' | 'checkout' | 'warning' | 'seoul-sale';

export const SEOUL_SALE_BEAT_SECONDS = 60 / SEOUL_BPM;
const seoulSaleNotes = [74, 78, 81, 86];
export const SEOUL_SALE_BEATS = seoulSaleNotes.length;

type MusicMode = 'lobby' | 'playing' | 'finished';

type Levels = { music: number; effects: number; muted: boolean };
const settingsKey = 'cart-chaos-audio';
const defaults: Levels = { music: .42, effects: .72, muted: false };

function volume(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}

function savedLevels(): Levels {
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) ?? '{}') ?? {};
    return {
      music: volume(saved.music, defaults.music),
      effects: volume(saved.effects, defaults.effects),
      muted: saved.muted === true,
    };
  } catch {
    return { ...defaults };
  }
}

// Keep the familiar title theme in the lobby and at the results screen.
const score = [
  { bass: 48, chord: [60,64,67], melody: [72,0,76,79,0,76,74,0] },
  { bass: 45, chord: [57,60,64], melody: [72,0,69,72,76,0,74,0] },
  { bass: 41, chord: [57,60,65], melody: [69,0,72,77,76,0,72,0] },
  { bass: 43, chord: [55,59,62], melody: [74,0,71,74,79,0,77,74] },
  { bass: 48, chord: [60,64,67], melody: [76,0,79,84,0,79,76,0] },
  { bass: 45, chord: [57,60,64], melody: [72,0,76,72,69,0,72,0] },
  { bass: 41, chord: [57,60,65], melody: [77,0,76,72,74,0,72,0] },
  { bass: 43, chord: [55,59,62], melody: [71,74,77,0,74,71,67,0] },
];

// The last second has four ticks, the preceding one has two. Don't replay
// warnings if a snapshot stalls or a tab is brought back to the foreground.
export function fusePhase(seconds: number) {
  return seconds<=0 || seconds>BOMB_WARNING_SECONDS ? 0 :
    seconds>1 ? 4+Math.ceil((seconds-1)*2) : Math.ceil(seconds*4);
}

export function createGameAudio() {
  let fuseId = -1, lastPhase = 0;
  let levels = savedLevels();
  let previewPaused=false;
  let context: AudioContext | undefined;
  let music: GainNode | undefined;
  let effects: GainNode | undefined;
  let master: GainNode | undefined;
  let noiseBuffer: AudioBuffer | undefined;
  let stormBuffer: AudioBuffer | undefined;
  let frostBuffer: AudioBuffer | undefined;
  let frostSource: AudioBufferSourceNode | undefined;
  function stopFreeze() {
    frostSource?.stop();
    frostSource=undefined;
  }
  let lastThunder = -Infinity;
  let mode: MusicMode = 'lobby';
  let stage: StageId = 'supermarket';
  let band: ReturnType<typeof createBand> | undefined;
  let backing: GainNode | undefined;
  let beatOrigin = 0;
  let nextBeat = 0;
  let step = 0;
  let movementSpeed = 0;
  let boostedMovement = false;
  let nextFootstep = 0;
  let footstep = 0;

  function applyLevels() {
    if (!context || !music || !effects || !master) return;
    const t = context.currentTime;
    master.gain.setTargetAtTime(levels.muted || document.hidden ? 0 : .82, t, .035);
    music.gain.setTargetAtTime(previewPaused ? 0 : levels.music * .44, t, .065);
    effects.gain.setTargetAtTime(levels.effects, t, .025);
  }

  function tone(bus: GainNode, t: number, from: number, duration: number, gain: number,
    wave: OscillatorType = 'sine', to = from) {
    if (!context) return;
    const voice = context.createOscillator();
    const envelope = context.createGain();
    voice.type = wave;
    voice.frequency.setValueAtTime(from, t);
    voice.frequency.exponentialRampToValueAtTime(to, t + duration);
    envelope.gain.setValueAtTime(.0001, t);
    envelope.gain.exponentialRampToValueAtTime(gain, t + Math.min(.014, duration / 4));
    envelope.gain.exponentialRampToValueAtTime(.0001, t + duration);
    voice.connect(envelope).connect(bus);
    voice.start(t);
    voice.stop(t + duration + .012);
  }

  function noise(bus: GainNode, t: number, duration: number, cutoff: number, gain: number, type: BiquadFilterType) {
    if (!context) return;
    if (!noiseBuffer) {
      noiseBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * .48), context.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const voice = context.createBufferSource();
    voice.buffer = noiseBuffer;
    voice.loop = duration > .48;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = cutoff;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(gain, t);
    envelope.gain.exponentialRampToValueAtTime(.0001, t + duration);
    voice.connect(filter).connect(envelope).connect(bus);
    voice.start(t);
    voice.stop(t + duration + .012);
  }

  function scheduleMusic() {
    if (!context || !music || context.state !== 'running' || document.hidden || levels.muted || !levels.music) return;
    const now = context.currentTime;
    if (nextBeat < now) nextBeat = now + .05;
    const speed = mode === 'playing' ? tracks[stage].bpm : mode === 'finished' ? 88 : 98;
    const beat = 30 / speed;
    while (nextBeat < now + .14) {
      if (mode === 'playing') {
        beatOrigin = nextBeat-step*beat;
        band?.(stage, step, nextBeat);
        step++;
        nextBeat += beat;
        continue;
      }
      const eighth = step % 8;
      const bar = score[Math.floor(step / 8)];
      if (bar.melody[eighth]) {
        const hz = pitch(bar.melody[eighth]);
        tone(music, nextBeat, hz, beat * .85, .085, 'triangle');
        tone(music, nextBeat, hz * 2, beat * .24, .022);
      }
      if (eighth === 0 || eighth === 4) {
        const note = eighth === 0 ? bar.bass : bar.bass + 7;
        tone(music, nextBeat, pitch(note), beat * 1.70, .125, 'triangle');
      }
      if (eighth === 2 || eighth === 6) {
        bar.chord.forEach((note, i) => tone(music!, nextBeat + i * .013, pitch(note), beat * 1.2, .042, 'triangle'));
      }
      step = (step + 1) % (score.length * 8);
      nextBeat += beat;
    }
  }

  function scheduleMovement() {
    if (!movementSpeed || !context || !effects || context.state !== 'running' || document.hidden || levels.muted || !levels.effects) return;
    const now = context.currentTime;
    if (nextFootstep < now) nextFootstep = now + .012;
    const interval = boostedMovement ? .12 : Math.min(.72, .32 * WALK_SPEED / movementSpeed);
    while (nextFootstep < now + .08) {
      const alternate = footstep % 2;
      if (boostedMovement) {
        noise(effects, nextFootstep, .10, 2200, .048, 'highpass');
        tone(effects, nextFootstep, alternate ? 420 : 290, .075, .025, 'sawtooth', alternate ? 1050 : 760);
        tone(effects, nextFootstep, 165, .045, .08, 'sine', 72);
      } else {
        noise(effects, nextFootstep, .085, alternate ? 1250 : 950, .085, 'bandpass');
        tone(effects, nextFootstep, alternate ? 172 : 144, .065, .105, 'sine', 66);
        tone(effects, nextFootstep + .025, 415, .046, .026, 'triangle', 230);
      }
      nextFootstep += interval;
      footstep++;
    }
  }

  function unlock() {
    if (!context) {
      try {
        context = new AudioContext();
      } catch {
        return;
      }
      master = context.createGain();
      music = context.createGain();
      effects = context.createGain();
      master.gain.value = 0;
      music.gain.value = 0;
      effects.gain.value = 0;
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.ratio.value = 5;
      backing = context.createGain();
      music.connect(backing).connect(master);
      const instruments = context.createGain();
      instruments.gain.value = 1.52;
      instruments.connect(music);
      band = createBand(context,instruments,noise);
      effects.connect(master);
      master.connect(limiter).connect(context.destination);
      applyLevels();
      window.setInterval(() => { scheduleMusic(); scheduleMovement(); }, 55);
    }
    if (context.state === 'suspended') void context.resume().then(scheduleMusic).catch(() => {});
  }

  function play(sound: GameSound, intensity = 1, elapsed = 0) {
    if (!context || !effects || document.hidden || levels.muted || !levels.effects || intensity <= 0) return;
    const t = context.currentTime + .012;
    const bus = effects;
    const strength = Math.min(1, intensity);
    const blip = (from: number, duration: number, gain: number, wave: OscillatorType = 'sine', to = from, offset = 0) =>
      tone(bus,t+offset,from,duration,gain*strength,wave,to);
    const notes = (pitches: number[], gap: number, gain: number) =>
      pitches.forEach((note,i) => blip(pitch(note),.19,gain,'triangle',pitch(note),i*gap));
    // One clap for simultaneous strikes, regardless of the number of targets.
    if (sound==='thunder' && t-lastThunder<.22) return;
    // Briefly make room in the mix for an impact. Keep the player's slider intact.
    if (backing && strength>.45 && ['thunder','freeze','spill','chicken-hit','block','checkout'].includes(sound)) {
      const level = backing.gain;
      level.cancelScheduledValues(t);
      const storm = sound==='thunder';
      level.setTargetAtTime(storm ? .21 : .48,t,storm ? .01 : .022);
      level.setTargetAtTime(1,t+(storm ? .42 : .19),storm ? .26 : .14);
    }
    switch (sound) {
      case 'fuse':
        blip(890,.073,.14,'triangle',680);
        noise(bus,t,.047,3600,.10*strength,'bandpass');
        break;
      case 'block':
        blip(880,.28,.14,'sine',330);
        blip(1320,.32,.08,'sine',660,.03);
        noise(bus,t,.18,4500,.075*strength,'highpass');
        break;
      case 'click': blip(650,.065,.12,'triangle',430); break;
      case 'select': notes([72,79],.058,.13); break;
      case 'stage-reveal':
        noise(bus,t,.16,950,.075*strength,'bandpass');
        blip(180,.12,.12,'triangle',100);
        blip(523,.28,.07,'sine',510,.025);
        blip(784,.23,.055,'sine',765,.055);
        break;
      case 'error': blip(245,.16,.16,'triangle',150); break;
      case 'start': notes([60,64,67,72],.070,.15); break;
      case 'finish': notes([72,76,79,84],.12,.15); break;
      case 'pickup': notes([81,86],.047,.13); break;
      case 'dash':
        noise(bus,t,.26,1500,.18*strength,'highpass');
        noise(bus,t,.17,650,.13*strength,'lowpass');
        blip(190,.19,.14,'triangle',620);
        break;
      case 'chicken':
        blip(375,.09,.065,'sine',680,.22);
        blip(650,.07,.066,'triangle',480,.29);
        blip(520,.055,.13,'triangle',280);
        blip(610,.065,.12,'triangle',310,.075);
        blip(465,.09,.10,'triangle',240,.16);
        noise(bus,t,.055,1100,.045*strength,'bandpass');
        break;
      case 'chicken-hit':
        blip(980,.20,.14,'triangle',230);
        blip(730,.13,.09,'sawtooth',300,.045);
        noise(bus,t,.12,850,.12*strength,'bandpass');
        break;
      case 'thunder': {
        lastThunder = t;
        stormBuffer ??= thunderClap(context);
        const strike = context.createBufferSource();
        const volume = context.createGain();
        strike.buffer = stormBuffer;
        volume.gain.value = strength;
        strike.connect(volume).connect(bus);
        strike.start(t);
        blip(118,.53,.32,'sine',36,.016);
        break;
      }
      case 'freeze': {
        stopFreeze();
        frostBuffer ??= iceSound(context);
        if (elapsed >= frostBuffer.duration) break;
        frostSource = context.createBufferSource();
        frostSource.buffer = frostBuffer;
        const volume = context.createGain();
        volume.gain.value = strength;
        frostSource.connect(volume).connect(bus);
        frostSource.start(t,Math.max(0,elapsed));
        break;
      }
      case 'hit':
        noise(bus,t,.12,780,.23*strength,'lowpass');
        blip(138,.16,.23,'triangle',52);
        break;
      case 'spill':
        noise(bus,t,.38,850,.31*strength,'lowpass');
        blip(116,.38,.28,'sine',36);
        noise(bus,t+.05,.29,2200,.135*strength,'bandpass');
        [580,420,720].forEach((f,i)=>blip(f,.11,.095,'sine',f*1.7,.105+i*.055));
        blip(460,.14,.09,'triangle',165,.035);
        break;
      case 'boost':
        notes([74,78,81],.053,.13);
        noise(bus,t,.25,2500,.10*strength,'highpass');
        blip(240,.27,.082,'triangle',1350);
        blip(480,.19,.06,'triangle',1680,.11);
        noise(bus,t+.09,.35,940,.16*strength,'bandpass');
        break;
      case 'seoul-sale':
        // A short original synth cue. Use the elapsed match time to align
        // the remaining notes with the stall lights after network updates.
        seoulSaleNotes.forEach((note, index) => {
          const offset = index * SEOUL_SALE_BEAT_SECONDS - elapsed;
          if (offset < -.1) return;
          const start = Math.max(0, offset);
          blip(103, .12, .18, 'sine', 44, start);
          blip(pitch(note), .24, .14, 'triangle', pitch(note), start);
          blip(pitch(note + 7), .16, .065, 'triangle', pitch(note + 7), start + .04);
          noise(bus, t + start, .07, 3200, .07 * strength, 'highpass');
        });
        break;
      case 'shield':
        blip(215,.25,.13,'sine',630);
        notes([76,83,88],.053,.12);
        blip(1318,.62,.09,'sine',1324,.105);
        blip(1976,.51,.04,'sine',1976,.18);
        break;
      case 'scan':
        blip(1480,.063,.18,'sine',1480);
        blip(1980,.075,.15,'sine',1980,.075);
        break;
      case 'checkout':
        noise(bus,t,.13,840,.13*strength,'bandpass');
        blip(180,.09,.14,'triangle',83);
        notes([72,76,84],.079,.18);
        break;
      case 'warning': blip(760,.10,.13,'triangle',670); break;
    }
  }

  document.addEventListener('visibilitychange', applyLevels);
  return {
    unlock, play,
    fuses(items: readonly PowerPickup[], tick:number, driver:{x:number;z:number}) {
      let nearest=6, id=-1, phase=0;
      for (const [key,x,z,,end] of items) {
        if (end===undefined) continue;
        const next=fusePhase((end-tick)/TICK_RATE);
        const distance=Math.hypot(driver.x-x,driver.z-z);
        if (next && distance<nearest) { nearest=distance; id=key; phase=next; }
      }
      if (phase && (id!==fuseId || phase<lastPhase)) play('fuse',1-nearest/7);
      lastPhase=id===fuseId ? Math.min(phase,lastPhase) : phase;
      fuseId=id;
    },
    movement(speed: number, boosted = false) {
      const nextSpeed = speed > .3 ? speed : 0;
      const nextBoost = nextSpeed > 0 && boosted;
      const changed = Boolean(nextSpeed) !== Boolean(movementSpeed) || nextBoost !== boostedMovement;
      movementSpeed = nextSpeed;
      boostedMovement = nextBoost;
      if (!changed) return;
      nextFootstep = 0;
      footstep = 0;
      scheduleMovement();
    },
    stopFreeze,
    musicMode(next: MusicMode, nextStage: StageId = stage) {
      if (mode===next && stage===nextStage) return;
      stopFreeze();
      stage = nextStage;
      mode = next;
      step = 0;
      nextBeat = 0;
      fuseId = -1;
      beatOrigin = context?.currentTime ?? 0;
      scheduleMusic();
    },
    musicTime(fallback: number) {
      return mode==='playing' && context?.state==='running' && !levels.muted && levels.music
        ? Math.max(0,context.currentTime-beatOrigin) : fallback;
    },
    previewMusic(on:boolean) {
      previewPaused=!on;
      if (on) levels={...levels, muted:false, music:levels.music || defaults.music};
      applyLevels();
    },
    get musicEnabled() { return !previewPaused && !levels.muted && levels.music>0; },
    get preferences() { return { ...levels }; },
    setPreferences(next: Levels) {
      levels = next;
      applyLevels();
      try { localStorage.setItem(settingsKey, JSON.stringify(levels)); } catch { /* Storage can be disabled. */ }
    },
  };
}
