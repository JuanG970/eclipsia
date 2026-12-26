import { describe, expect, it } from 'vitest';
import { harmless } from '../src/shared/content/tricks';
import { dread, runUnit, threat } from '../src/shared/ai';
import { alive, area, skillOf, type Ctx } from '../src/shared/combat';
import { key } from '../src/shared/grid';
import { Rng } from '../src/shared/rng';
import { playRun } from './bot';

describe('the danger zone', () => {
  it('covers whatever the enemies go on to do, and says how much it could hurt', () => {
    let asked = 0, blows = 0, turn = ''; const wrong: string[] = [];
    for (const seed of [11, 12, 13, 14]) playRun(seed, { onStep: s => {
      const r = s.run, b = r.battle; if (!b || b.phase || turn === r.room + b.turn) return; turn = r.room + b.turn;
      for (const id of r.units.filter(u => u.team === 1 && alive(u)).map(u => u.id)) {
        const q = JSON.parse(JSON.stringify({ map: r.scene.map, units: r.units, battle: b })), c: Ctx = { ...q, rng: new Rng(seed), ev: [], spark: 0 }, e = c.units.find(u => u.id === id)!; if (harmless(e) || e.st.some(z => ['stun', 'frozen'].includes(z.id))) continue;
        const zone = threat(c, e), fear = dread(c, e), at = new Map(c.units.filter(u => u.team === 0).map(u => [u.id, { x: u.x, y: u.y, hp: u.hp }])); asked++; e.moved = e.acted = false; runUnit(c, e);
        const i = c.ev.findIndex(v => v.e === 'act' && v.u === id); if (i < 0) continue; const act = c.ev[i] as any, meant = new Set(area(c, skillOf(e, act.skill)!, e, act).map(p => key(p.x, p.y))); // not whoever steps in, or stands behind
        for (const v of c.ev.slice(i + 1)) { if (v.e === 'act' || v.e === 'push' || v.e === 'tile') break; if (v.e !== 'dmg' && v.e !== 'miss') continue; const p = at.get(v.u); if (!p || !meant.has(key(p.x, p.y))) continue; blows++; if (!zone.has(key(p.x, p.y))) wrong.push(`${e.prof} ${act.skill} zone`); const f = fear.find(z => z.u.id === v.u); if (!f) wrong.push(`${e.prof} ${act.skill} dread`); }
      }
    } });
    expect(asked).toBeGreaterThan(100); expect(blows).toBeGreaterThan(60); expect(wrong).toEqual([]);
  }, 20_000);
});
