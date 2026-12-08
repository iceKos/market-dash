// The camera is on the positive Z side. Positive headings point screen right.
export function spriteDirection(heading: number) {
  const angle = Math.atan2(Math.sin(heading), Math.cos(heading));
  const view = Math.round(Math.abs(angle) / (Math.PI / 4));
  return { view, mirror: angle < 0 && view !== 0 && view !== 4 };
}
