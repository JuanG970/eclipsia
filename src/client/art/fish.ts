import { Pix } from './pix';
import { canvasOf } from './tex';

/** Little fish for the fishing card, looking right. */
export function fishArt(kind: string, c: string): HTMLCanvasElement {
  const p = new Pix(56, 26), eye = (x: number, y: number) => { p.px(x, y, '#ffffff'); p.px(x + 1, y, '#1a1a2a'); };
  if (kind === 'pike') { p.poly([[10, 13], [2, 6], [4, 13], [2, 20]], c); p.ball(28, 13, 19, 5, c); p.poly([[42, 9], [54, 12], [53, 15], [42, 17]], c); p.poly([[20, 9], [26, 3], [32, 9]], c, { base: -0.2 }); for (let i = 0; i < 6; i++) p.shade(16 + i * 5, 11 + (i % 2) * 3, 0.35); p.line(46, 15, 53, 14, '#2a2038'); eye(43, 11); }
  else if (kind === 'eel') { for (let i = 0; i < 46; i++) p.ball(5 + i, 13 + Math.sin(i * 0.28) * 5, 2 + Math.min(1.6, i / 14), 2.4, i % 9 < 3 ? '#fff0c8' : c); p.ball(50, 13 + Math.sin(12.6) * 5, 4, 3.6, c); eye(51, 12); }
  else if (kind === 'ray') { p.poly([[6, 13], [24, 1], [46, 13], [24, 25]], c); p.limb(8, 13, 0, 10, 1, 0.6, c); p.ball(30, 13, 9, 3.4, '#e8f0ff', { flat: 1 }); eye(40, 11); p.px(40, 15, '#1a1a2a'); }
  else if (kind === 'whale') { p.ball(28, 14, 17, 9, c); p.ball(31, 18, 13, 4, '#e8f4ff'); p.poly([[13, 13], [4, 4], [3, 10], [9, 15]], c); p.poly([[9, 12], [1, 12], [6, 17]], c); p.line(33, 4, 33, 1, '#bfe6ff'); p.px(31, 0, '#bfe6ff'); p.px(35, 0, '#bfe6ff'); eye(39, 12); p.line(40, 17, 44, 16, '#2a2038'); }
  else { p.poly([[16, 13], [5, 4], [8, 13], [5, 22]], c, { base: -0.2 }); p.ball(28, 13, 14, 8, c); p.poly([[22, 6], [28, 0], [34, 6]], c, { base: -0.2 }); p.ball(30, 17, 9, 3, '#fff4e0'); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) p.shade(20 + i * 4, 10 + j * 4, 0.3); eye(36, 11); if (kind === 'twins') { p.ball(39, 7, 7, 5, c); p.ball(39, 19, 7, 5, c); eye(42, 6); eye(42, 18); p.line(43, 9, 45, 9, '#2a2038'); p.line(43, 21, 45, 21, '#2a2038'); } }
  return canvasOf(p.outline());
}
