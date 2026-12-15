import { DEPTH } from '../shared/game.ts';
import { SCENE_TILT } from './art.ts';

export function followCameraZ(playerZ: number, height: number, zoom: number, controlsInset: number) {
  // Stop panning when the back of checkout reaches the top of the touch controls.
  const checkoutLimit = DEPTH - (height / 2 - controlsInset) / (zoom * SCENE_TILT);
  return Math.max(3, Math.min(checkoutLimit, playerZ - 1.3));
}
