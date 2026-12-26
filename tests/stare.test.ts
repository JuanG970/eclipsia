import { expect, it } from 'vitest';
import story from '../src/shared/content/story.json';
import { BOSS_IDS, OTHERS } from '../src/shared/content/bosses';
import { playRun } from './bot';

it('guardians have something to say about whatever the heroes are wearing, once, and only then', () => {
  const T = story.together.stare.says as Record<string, string>; for (const id of [...BOSS_IDS, ...Object.values(OTHERS)]) expect(T[id]).toContain('{it}');
  let stared = 0, met = 0; for (let k = 0; k < 4; k++) { const seen = new Set<string>(); playRun(900 + k, { diff: 0, onStep: (s: any) => { const r = s.run, b = r.battle; if (!b) { const h = r.units.find((u: any) => !u.team && u.kind === 'hero'); if (k % 2) h.silly = 'ears'; else delete h.silly; return; } if (b.kind !== 'boss') return; const g = r.units.find((u: any) => u.boss), key = `${r.area}`; if (!g || seen.has(key)) return; seen.add(key); met++; if (s.ev.some((e: any) => e.e === 'say' && e.u === g.id && /rabbit ears/.test(e.text))) { stared++; expect(k % 2).toBe(1); } } } as any); }
  expect(met).toBeGreaterThan(2); expect(stared).toBeGreaterThan(0);
}, 30_000);
