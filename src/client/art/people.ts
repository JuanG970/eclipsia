import type { Look } from '../../shared/types';
import { Pix } from './pix';
export const FW = 64, FH = 56, FOOT = 51, CX = 29, UP = 0;
export const CLOTH = ['#b23a3f', '#d9a441', '#3f7f56', '#3c6fae', '#6a4aa8', '#c96f3a', '#e4dcc8', '#4a4458', '#2f8d8c', '#b0528c'];
export const HAIR = ['#2b2230', '#5a3524', '#8c5a2e', '#d2a04a', '#a8412f', '#e8d9b0', '#7a5bb8', '#dfe4ee', '#3f8f86', '#d97fa0'];
export const SKINS: Record<string, string[]> = {
  aureliano: ['#f3cfa8', '#e5b083', '#cf9464', '#b07748', '#8f5b36', '#6e4329', '#f6dcc4', '#9c6a4a'], virelio: ['#a9cf8a', '#86b86c', '#c5d89a', '#6c9c62', '#d6c98e', '#7fae9a', '#b9c47a', '#5f8a56'],
  ferrano: ['#b9a08c', '#9a8478', '#c78f6c', '#857a80', '#a86f55', '#6f6a78', '#d0b8a0', '#8c5f4c'], aeritho: ['#e6dcec', '#c9d6ee', '#f2dccb', '#a9c0e0', '#d8b9a8', '#b7d6d6', '#8fa8cc', '#eee6da'],
  nocthar: ['#8a78b8', '#6f63a4', '#a58ac0', '#57538c', '#9a6f9e', '#7a88b4', '#4c4676', '#b89ac8'], silicario: ['#9fd4dc', '#c2e2e0', '#86b8d6', '#d3cbe8', '#7fc6b8', '#b4d0f0', '#e2dce8', '#a2b4d8'],
};
export const HAIR_NAMES = ['Shaved', 'Short', 'Messy', 'Ponytail', 'Long', 'Braid', 'Curls', 'Mane'];
export type Frame = 'idle0' | 'idle1' | 'walk0' | 'walk1' | 'walk2' | 'walk3' | 'wind' | 'hit' | 'cast' | 'hurt' | 'down' | 'sit';
export const FRAMES: Frame[] = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'wind', 'hit', 'cast', 'hurt', 'down', 'sit'];
export interface Dress { look: Look; prof: string; weapon: string; metal?: string; big?: boolean }
export const ON_FACE: Record<string, () => void> = {};
/** Placeholder figure: head, body and legs in the chosen colours. The real drawings are not in this repository yet. */
export function person(d: Dress, fr: Frame, back: boolean): Pix {
  const p = new Pix(FW, FH), L = d.look, skin = (SKINS[L.species] || SKINS.aureliano)[L.skin] || '#d8a888', hair = HAIR[L.hairColor] || HAIR[0], c1 = CLOTH[L.c1] || CLOTH[0], c2 = CLOTH[L.c2] || CLOTH[1], down = fr === 'down', lean = fr === 'hit' ? 3 : fr === 'wind' || fr === 'hurt' ? -2 : 0, step = fr === 'walk0' ? 2 : fr === 'walk2' ? -2 : 0, y = down ? 14 : fr === 'idle1' ? 1 : 0;
  p.limb(CX - 3 + step, 40, CX - 3 + step, FOOT - 1, 2, 2, c2); p.limb(CX + 4 - step, 40, CX + 4 - step, FOOT - 1, 2, 2, c2); p.ball(CX + lean, 35 + y, 8, 8, c1); p.ball(CX + lean, 21 + y, 9, 9, back ? hair : skin); p.ball(CX + lean, 16 + y, 9, 5, hair);
  if (!back) { p.rect(CX + 2 + lean, 21 + y, 2, 3, '#1a1230'); p.rect(CX + 6 + lean, 21 + y, 2, 3, '#1a1230'); } if (d.weapon) p.limb(CX + 11 + lean, 38 + y, CX + 16 + lean * 2, 26 + y, 1, 1, d.metal || '#c8d0e0'); return p.outline();
}
