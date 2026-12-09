export const PowerKind = {
  Speed: 0,
  Shield: 1,
  Spill: 2,
  Thunder: 3,
  Chicken: 4,
} as const;
export type PowerKind = typeof PowerKind[keyof typeof PowerKind];

// World units. Both the hit check and the visible ring use this radius.
export const BLAST_RADIUS = 2.55;
export const BLAST_TICKS = 22;
export const BOMB_FUSE_SECONDS = 7;
export const BOMB_WARNING_SECONDS = 2;
export type Blast = [id: number, x: number, z: number, tick: number];
export const THUNDER_EFFECT_TICKS = 54;
export const THUNDER_PICKUP_DELAY = 24;
export type ThunderTarget = [seat: number, x: number, z: number, cargo: number, blocked: boolean];
export type ThunderStrike = { id: number; caster: number; tick: number; targets: ThunderTarget[] };
export const CHICKEN_SPEED = 7.2;
export const CHICKEN_LIFE_TICKS = 210;
export const CHICKEN_PHASE = { Chase: 0, Hit: 1, Blocked: 2, Escaped: 3 } as const;
export type ChickenSnapshot = [id: number, owner: number, target: number, x: number, z: number, heading: number, phase: number, phaseTick: number];

export type PowerPickup = [id: number, x: number, z: number, kind: PowerKind, detonateAt?: number];
export type PowerStatus = [
  speedUntil: number, shieldUntil: number, lastPickup: number, kind: PowerKind, blocked: boolean,
];

export const POWER_ART = [
  { label: 'Speed boost', icon: '⚡', color: '#a96617' },
  { label: 'Shield', icon: '🛡️', color: '#216e65' },
  { label: 'Spill bomb', icon: '💥', color: '#994365' },
  { label: 'Thunderstorm', icon: '⛈️', color: '#583c8f' },
  { label: 'Chicken chase', icon: '🐔', color: '#a45b2d' },
] as const;

export const WALK_SPEED = 4.2;
export const SPEED_MULTIPLIER = 1.5;
