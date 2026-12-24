import type { Unit } from '../../shared/types';
import { h } from '../ui/dom';
import { frameIx, sheetOf } from './tex';

/** Placeholder: the two of them in front of an empty background. The real one paints a picture for each encounter. */
export function vignette(_art: string, _area: number, us: Partial<Unit>[], _after?: string, _mood?: string): HTMLElement {
  const c = h('canvas.estampa', { width: 176, height: 66, role: 'presentation' }) as HTMLCanvasElement, g = c.getContext('2d')!; g.fillStyle = '#1b2a44'; g.fillRect(0, 0, 176, 66);
  us.slice(0, 2).forEach((u, i) => { const s = sheetOf(u); g.drawImage(s.canvas, frameIx('idle0') * s.w, 0, s.w, s.h, 34 + i * 25 - s.cx, 60 - s.foot, s.w, s.h); }); return c;
}
