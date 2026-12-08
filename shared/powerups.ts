export const PowerKind = {
  Speed: 0,
  Shield: 1,
  Spill: 2,
} as const;
export type PowerKind = typeof PowerKind[keyof typeof PowerKind];

// World units. Both the hit check and the visible ring use this radius.
export const BLAST_RADIUS = 2.55;
export const BLAST_TICKS = 22;
export const BOMB_FUSE_SECONDS = 7;
export const BOMB_WARNING_SECONDS = 2;
export type Blast = [id: number, x: number, z: number, tick: number];

export type PowerPickup = [id: number, x: number, z: number, kind: PowerKind, detonateAt?: number];
export type PowerStatus = [
  speedUntil: number, shieldUntil: number, lastPickup: number, kind: PowerKind, blocked: boolean,
];

export const POWER_ART = [
  { label: 'Speed boost', icon: '⚡', color: '#a96617' },
  { label: 'Shield', icon: '🛡️', color: '#216e65' },
  { label: 'Spill bomb', icon: '💥', color: '#994365' },
] as const;

export const WALK_SPEED = 4.2;
export const SPEED_MULTIPLIER = 1.35;
