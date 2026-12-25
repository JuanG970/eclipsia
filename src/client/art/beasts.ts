import type { Frame } from './people';
import { Pix } from './pix';
/** Placeholder creature: a round body whose colour depends on its id. The real drawings are not in this repository yet. */
const W = 40, H = 40, hue = (id: string) => ['#8a5a9a', '#5a8a6a', '#9a7a4a', '#4a6a9a', '#a85a5a'][[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 5];
export const BEASTS: string[] = [];
/** The ones with a drawing of their own for lying down. */
export const CURLS: string[] = [];
export function beast(id: string, fr: Frame, back: boolean): Pix {
  const p = new Pix(W, H), lean = fr === 'hit' ? 4 : fr === 'wind' || fr === 'hurt' ? -3 : 0, up = fr === 'idle1' ? 1 : 0, flat = fr === 'down';
  p.ball(19 + lean, flat ? 30 : 24 + up, 11, flat ? 5 : 10 - up, hue(id)); if (!back && !flat) { p.rect(21 + lean, 20 + up, 2, 3, '#1a1230'); p.rect(26 + lean, 20 + up, 2, 3, '#1a1230'); } return p.outline();
}
export const beastSize = (_id: string) => ({ w: W, h: H, foot: H - 5 });
