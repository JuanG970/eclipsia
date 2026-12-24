import { Pix } from './pix';
import { canvasOf } from './tex';
/** Placeholder fish: a body and a tail. The real drawings are not in this repository yet. */
export function fishArt(_kind: string, c: string): HTMLCanvasElement {
  const p = new Pix(44, 24); p.ball(20, 12, 13, 7, c); p.ball(36, 12, 5, 6, c); p.rect(11, 10, 2, 2, '#1a1230'); return canvasOf(p.outline());
}
