import { describe, expect, it } from 'vitest';
import { alive } from '../src/shared/combat';
import { ahead, dailyPage, newCampaign, Session } from '../src/shared/session';
import { Drill } from '../src/client/net';
import { botUnit } from './bot';

const quiet = { emit() {}, save() {} } as any, open = (day: string, name = 'Ana') => Session.daily(day, name, quiet), look = (s: Session) => JSON.stringify([s.run.units, s.run.scene, s.run.battle]);
const DAYS = Array.from({ length: 24 }, (_, d) => new Date(Date.UTC(2026, 11, 25 + d)).toISOString().slice(0, 10));
function fight(s: Session) {
  const errs: string[] = [], act = (p: number, a: any) => { const e = s.handle(p, a); if (e) errs.push(`${a.a}: ${e}`); return e; };
  for (let i = 0; i < 400 && !s.c.daily!.over; i++) { const u = s.run.units.find(z => z.team === 0 && alive(z) && !z.acted); if (!u) { if (s.run.battle?.hot && !s.run.battle.ended.length) { act(0, { a: 'end' }); continue; } errs.push('stuck'); break; } botUnit(s, u, act); }
  return errs;
}
describe('the fight of the day', () => {
  it('is the same for both and another one tomorrow', () => { const a = open(DAYS[0]), b = open(DAYS[0], 'Leo'); expect(look(a)).toBe(look(b)); expect(look(open(DAYS[1]))).not.toBe(look(a)); fight(a); fight(b); expect(a.c.daily!.over).toEqual(b.c.daily!.over); });
  it('always starts with three people, somebody to fight and nothing else to answer', () => { for (const d of DAYS) { const { run: r } = open(d); expect(r.units.filter(u => !u.team)).toHaveLength(3); const n = r.units.filter(u => u.team).length; expect(n).toBeGreaterThan(1); expect(n).toBeLessThan(5); expect(r.battle).toBeTruthy(); expect(r.prompt).toBeNull(); expect(r.pending).toHaveLength(0); expect(r.units.every(u => u.hp > 0)).toBe(true); } });
  it('can be won on most days, and always ends', () => { let won = 0; for (const d of DAYS) { const s = open(d); expect(fight(s)).toEqual([]); const o = s.c.daily!.over!; expect(o).toBeTruthy(); if (o.win) { won++; expect(o.t).toBeGreaterThan(0); expect(o.h).toBeGreaterThan(0); } } expect(won).toBeGreaterThan(DAYS.length / 2); });
  it('stays as it ended, whatever is pressed afterwards', () => { const s = open(DAYS[0]); fight(s); const o = JSON.stringify(s.c.daily); for (const a of [{ a: 'end' }, { a: 'abandon' }, { a: 'wait', u: s.run.units[0].id, f: 0 }]) s.handle(0, a as any); expect(JSON.stringify(s.c.daily)).toBe(o); expect(s.c.stage).toBe('run'); });
  it('giving up counts as losing', () => { const s = open(DAYS[0]); s.handle(0, { a: 'abandon' } as any); expect(s.c.daily!.over?.win ?? false).toBe(false); expect(s.c.stage).toBe('run'); });
  it('fewer turns win, then health, and a day is settled when the next one begins', () => {
    expect(ahead({ t: 3, h: 1, n: 1 }, { t: 4, h: 99, n: 1 })).toBe(true); expect(ahead({ t: 3, h: 50, n: 1 }, { t: 3, h: 50, n: 1 })).toBe(false); expect(ahead({ t: 0, h: 0, n: 5 }, null)).toBe(false); expect(ahead({ t: 9, h: 1, n: 1 }, { t: 0, h: 0, n: 1 })).toBe(true); expect(ahead({ t: 3, h: 50, n: 9, b: 1 }, { t: 3, h: 50, n: 4, b: 2 })).toBe(true); expect(ahead({ t: 3, h: 50, n: 4, b: 2 }, { t: 3, h: 50, n: 9, b: 1 })).toBe(false);
    const m = newCampaign('AAAAA', false).meta; dailyPage(m, 'a', 0, { t: 0, h: 0 }); dailyPage(m, 'a', 0, { t: 4, h: 60 }); dailyPage(m, 'a', 0, { t: 5, h: 90 }); expect(m.daily!.l[0]).toEqual({ t: 4, h: 60, n: 3, b: 2 }); dailyPage(m, 'a', 1, { t: 4, h: 70 }); expect(dailyPage(m, 'b')).toMatchObject({ day: 'b', l: [null, null], won: [0, 1], last: { day: 'a', l: [{ t: 4, h: 60 }, { t: 4, h: 70 }] } });
    dailyPage(m, 'b', 0, { t: 2, h: 9 }); expect(dailyPage(m, 'c').won).toEqual([0, 1]); // nobody wins against somebody who wasn’t there
  });
  it('the moves of a fight, repeated on another phone, end in the same place', () => {
    let shown = 0; for (const day of DAYS.slice(0, 8)) {
      const d = new Drill(day, 'Ana', { joined() {}, net() {}, state() {}, err() {} } as any), s = (d as any).s as Session, act = (_: number, a: any) => { const r = s.c.rev; d.a(a); return s.c.rev === r ? 'no' : null; };
      for (let i = 0; i < 400 && !s.c.daily!.over; i++) { const u = s.run.units.find(z => z.team === 0 && alive(z) && !z.acted); if (!u) break; if (i % 5 === 0 && !u.moved) { const t = s.run.units.filter(z => z.team === 0).length; for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (t && !act(0, { a: 'move', u: u.id, x: u.x + x, y: u.y + y })) { act(0, { a: 'undo', u: u.id }); break; } } botUnit(s, u, act); }
      const how = d.how(); if (!how) continue; shown++; expect(how).not.toContain('undo'); const x = open(day, 'Leo'); for (const a of JSON.parse(how)) x.handle(0, a); expect(x.c.daily!.over).toEqual(s.c.daily!.over);
    } expect(shown).toBeGreaterThan(5);
  });
});
