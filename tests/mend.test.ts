import { describe, expect, it, vi } from 'vitest';
import { mend } from '../src/shared/mend';
import { Session } from '../src/shared/session';
import type { Campaign } from '../src/shared/types';
import { playRun } from './bot';
import { started } from './helpers';

/** Saves taken all along a few runs, one for each different situation. */
const saves = (() => {
  const got = new Map<string, string>();
  for (const seed of [11, 28, 45]) playRun(seed, { onStep: s => { const r = s.c.run; if (!r) return; const k = [r.prompt?.kind, r.prompt?.data?.road, r.prompt?.data?.final, r.pending[0]?.kind, r.battle?.kind, r.battle?.obj.k].join(); if (!got.has(k)) got.set(k, JSON.stringify(s.c)); } });
  return got;
})();
const load = (json: string) => { const c = JSON.parse(json) as Campaign; c.players.forEach(p => { p!.online = true; }); return c; };
/** Two people press whatever is in front of them; true if the run moves on. */
function moves(c: Campaign): boolean {
  const s = new Session(c, { emit() {}, save() {}, salt: 1 }); s.resume(); const r = () => s.c.run!; const was = () => JSON.stringify([r()?.room, r()?.prompt?.id, r()?.pending.length, r()?.battle?.turn, !!r()?.battle, s.c.stage]); const a = was();
  for (let i = 0; i < 8 && was() === a; i++) for (const p of [0, 1]) { const q = r(); if (!q || was() !== a) return true; if (q.pending.some(z => z.player === p)) { const z = q.pending.find(y => y.player === p)!; s.handle(p, { a: 'pick', id: z.id, opt: z.options[0].id }); } else if (q.prompt) s.handle(p, { a: 'vote', id: q.prompt.id, opt: q.prompt.options.find(o => !o.locked)!.id }); else if (q.battle) s.handle(p, { a: 'end' }); else if (q.scene.exits[0]) s.handle(p, { a: 'exit', to: q.scene.exits[0].to }); }
  return was() !== a;
}
describe('saves from another version', () => {
  it('covers votes, choices and fights of several kinds', () => { expect(saves.size).toBeGreaterThan(8); });
  it('leaves a save of this version alone', () => { for (const j of saves.values()) { const c = load(j), a = JSON.stringify(c); expect(mend(c)).toEqual([]); expect(JSON.stringify(c)).toBe(a); } });
  it('plays on when the vote, the items, the weather or the goal are from a newer version', () => {
    for (const [k, j] of saves) {
      const c = load(j), r = c.run!; if (r.prompt) { if (r.prompt.data?.road) r.prompt.options.forEach(o => { o.id += '_new'; }); else if (r.prompt.kind === 'event') r.prompt.data = { ev: 'from_the_future' }; else if (r.prompt.kind === 'final') r.prompt.options.forEach(o => { o.id += '_new'; }); else (r.prompt as any).kind = 'riddle'; }
      r.pending.forEach(q => q.options.forEach((o, i) => { if (i || q.options.length === 1) { o.k = 'gift_card'; } })); r.bag.push({ uid: 'n1', id: 'from_the_future' }); r.units[0].gear.weapon = { uid: 'n2', id: 'laser' }; r.units[1].skills = ['from_the_future']; r.units[0].look!.hat = 'crown_of_tomorrow'; r.road = 'by_air';
      if (r.battle) { r.battle.cond = 'meteors'; r.battle.challenge = { id: 'juggle', ok: false }; if (r.battle.obj.k !== 'boss') (r.battle.obj as any) = { k: 'karaoke' }; r.units.push({ ...r.units.find(u => u.team === 1)!, id: 'zz', prof: 'from_the_future' }); }
      expect(mend(c).length, k).toBeGreaterThan(4); expect(moves(c), k).toBe(true);
    }
  });
  it('a vote or a turn that breaks does not hold everybody up', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { s } = started(), r = s.c.run!; r.pending = []; r.prompt = { id: 'v9', kind: 'event', title: 'x', text: 'x', options: [{ id: 'a', text: 'a' }], votes: [null, null], data: { ev: 'nope' } }; for (const p of [0, 1]) s.handle(p, { a: 'vote', id: 'v9', opt: 'a' }); expect(r === s.c.run || s.c.run).toBeTruthy(); expect(s.c.run!.prompt).toBeNull();
    const fight = [...saves].find(([k]) => k.includes('fight'))![1], c = load(fight), q = new Session(c, { emit() {}, save() {}, salt: 1 }), turn = c.run!.battle!.turn; c.run!.units.filter(u => u.team === 1).forEach(u => { u.prof = 'nobody'; }); q.handle(0, { a: 'end' }); q.handle(1, { a: 'end' }); expect(q.c.run!.battle === null || q.c.run!.battle.turn > turn).toBe(true); quiet.mockRestore();
  });
});
