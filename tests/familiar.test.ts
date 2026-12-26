import { describe, expect, it } from 'vitest';
import { maxHp } from '../src/shared/combat';
import { ENEMIES, ITEMS, SETS } from '../src/shared/content';
import story from '../src/shared/content/story.json';
import { BURIED, RESTED, RUMOR, type Session } from '../src/shared/session';
import { mend } from '../src/shared/mend';
import type { Campaign, Ev } from '../src/shared/types';
import { started } from './helpers';

const heroOf = (s: Session, p: number) => s.run.units.find(u => u.kind === 'hero' && u.owner === p)!, said = (ev: Ev[][], k: string) => ev.flat().filter(e => e.e === k) as any[], text = (ev: Ev[][]) => JSON.stringify(ev);
const calm = (s: Session) => { s.run.pending = []; s.run.prompt = null; };
const at = (seed = 7, runs = 3) => { const { s, ev, c } = started(seed), S = s as any; c.meta.runs = runs; calm(s); S.startArea(); calm(s); ev.length = 0; return { s, ev, c, S }; };
/** Walks into rooms of one kind until something is true. */
const into = (q: ReturnType<typeof at>, ok: (s: Session) => boolean, kind = 'fight') => { for (let i = 0; i < 80; i++) { q.s.run.battle = null; q.s.run.units = q.s.run.units.filter(u => u.team === 0); calm(q.s); const l = q.s.run.floor!.rooms.filter(z => z.kind === kind), n = l[i % l.length]; n.cleared = n.visited = false; delete n.scene; for (const z of l) if (z !== n) z.cleared = true; q.ev.length = 0; q.S.enterRoom(n.id, null); if (ok(q.s)) return q; } throw new Error('never happened'); };
const dressed = (s: Session) => s.run.units.find(u => u.team === 1 && u.flags?.worn)!;

describe('somebody on the other side with a set on', () => {
  it('is stronger for it, and only says so from the second night on', () => {
    const q = into(at(), s => !!dressed(s)), u = dressed(q.s), l = Object.values(u.gear); expect(l).toHaveLength(2); expect(new Set(l.map(i => ITEMS[i!.id].set)).size).toBe(1); expect(u.hp).toBe(maxHp(u)); expect(q.s.view().run.units.find((z: any) => z.id === u.id).gear).toEqual(u.gear);
    const first = at(7, 1); for (let i = 0; i < 20; i++) into(first, s => { expect(dressed(s)).toBeUndefined(); return true; });
  });
  it('leaves a piece only if both had a hand in it', () => {
    for (const both of [true, false]) { const q = into(at(), s => !!dressed(s)), u = dressed(q.s), r = q.s.run, n = r.bag.length, g = r.gold, c = q.S.ctx(); c.onHurt(u, 3, heroOf(q.s, 0)); if (both) c.onHurt(u, 3, heroOf(q.s, 1)); c.onKill(heroOf(q.s, 0), u, ''); expect(r.bag.length - n).toBe(both ? 1 : 0); expect(r.gold > g).toBe(!both); if (both) expect(Object.values(u.gear).map(i => i!.id)).toContain(r.bag.at(-1)!.id); }
  });
  it('alone, the companion’s hand counts as the other one', () => {
    const q = into(at(), s => !!dressed(s)), u = dressed(q.s), c = q.S.ctx(), n = q.s.run.bag.length; q.c.solo = true; c.onHurt(u, 1, heroOf(q.s, 0)); expect(u.flags!.by1).toBeUndefined(); c.onHurt(u, 1, q.s.run.units.find(z => z.kind === 'comp' && z.owner === 0)); c.onKill(heroOf(q.s, 0), u, ''); expect(q.s.run.bag.length).toBe(n + 1);
  });
});

describe('a familiar face', () => {
  const boss = (book: Campaign['meta']['book']) => { const q = at(); q.s.run.flags.alt0 = 0; q.c.meta.book = book; const n = q.s.run.floor!.rooms.find(z => z.kind === 'boss')!; q.S.ev = []; q.S.enterRoom(n.id, null); q.ev.push(q.S.ev); return q; }, page = { n: 1, at: 0, diff: 1, who: [] };
  const id = () => { const q = boss([]); return q.s.run.units.find(u => u.boss)!; };
  it('remembers whether they won or lost, and fills in every name', () => {
    const u = id(), T = (story.bosses as any)[u.prof], first = text([[{ e: 'cine', lines: T.intro } as Ev]]).slice(30, 60);
    expect(text(boss([]).ev)).toContain(first);
    const won = boss([{ ...page, area: 2, ending: 'x' }]), lost = boss([{ ...page, area: 0, by: ENEMIES[u.prof].name }]), other = boss([{ ...page, area: 0, by: 'Somebody else' }]);
    for (const q of [won, lost]) { expect(text(q.ev)).not.toContain(first); expect(said(q.ev, 'cine').length).toBeGreaterThan(0); expect(text(q.ev)).not.toMatch(/\{[a-z]+\}/); } expect(text(other.ev)).toContain(first);
  });
  it('an encounter they know has one more answer, and it works', () => {
    const q = at(); q.c.meta.seen = [...new Set(Array.from({ length: 60 }, () => { q.s.run.seenEvents = []; q.S.startEvent(); return q.s.run.prompt!.data.ev as string; }))];
    const kinds = new Set<string>(); for (let i = 0; i < 40 && kinds.size < story.back.again.length; i++) { q.s.run.n = i; q.s.run.seenEvents = []; q.S.startEvent(); const p = q.s.run.prompt!, o = p.options.at(-1)!; if (o.id !== 'otra') continue; expect(p.data.again).toBeGreaterThanOrEqual(0); expect(o.text).not.toMatch(/[{}]/); kinds.add(o.text); q.ev.length = 0; const copy = structuredClone(q.c); mend(copy); expect(copy.run!.prompt!.options.at(-1)!.id).toBe('otra'); for (const v of [0, 1]) q.s.handle(v, { a: 'vote', id: p.id, opt: 'otra' }); expect(said(q.ev, 'cine').length).toBe(1); expect(text(q.ev)).not.toMatch(/\{[ab]\}/); q.s.run.pending = []; }
    expect(kinds.size).toBeGreaterThan(2);
  });
  it('is not there the first time', () => { const q = at(); q.c.meta.seen = []; q.S.startEvent(); expect(q.s.run.prompt!.options.some(o => o.id === 'otra')).toBe(false); });
});

describe('the last thing they say before a guardian', () => {
  const door = () => { const q = at(), f = q.s.run.floor!, lair = f.rooms.find(n => n.kind === 'boss')!, by = f.rooms.find(n => n.links.includes(lair.id))!; q.S.enterRoom(by.id, null); q.s.run.battle = null; q.s.run.units = q.s.run.units.filter(u => u.team === 0); calm(q.s); q.s.run.scene.cleared = by.cleared = true; const e = q.s.run.scene.exits.find(z => z.to === lair.id)!; Object.assign(heroOf(q.s, 0), { x: e.x, y: e.y }); q.ev.length = 0; expect(q.s.handle(0, { a: 'exit', to: lair.id })).toBeNull(); return q; };
  it('is theirs, stays secret, is heard inside and remembered on the last page', () => {
    const q = door(), p = q.s.run.prompt!; expect(p.words).toHaveLength(2); expect(p.words!.flat()).toHaveLength(6); expect(new Set(p.words!.flat()).size).toBe(6); expect(p.words!.flat().join()).not.toMatch(/[{}]/);
    if (!p.votes[0]) q.s.handle(0, { a: 'vote', id: p.id, opt: 'si', say: 1 }); expect((q.s.view() as any).run.prompt?.said).toBeUndefined(); q.s.handle(1, { a: 'vote', id: p.id, opt: 'si', say: 2 });
    expect(q.s.run.battle!.kind).toBe('boss'); expect(q.s.run.battle!.words![1]).toBe(p.words![1][2]); expect(said(q.ev, 'say').map(e => e.text)).toContain(p.words![1][2]); const w = q.s.run.battle!.words; q.s.finish(false); expect(q.c.end!.words).toEqual(w);
  });
  it('and a finger on the wrong number does no harm', () => { const q = door(), p = q.s.run.prompt!; for (const v of [0, 1]) q.s.handle(v, { a: 'vote', id: p.id, opt: 'si', say: 99 as number }); expect(q.s.run.battle!.words![1]).toBe(p.words![1][2]); });
});

describe('whoever falls asleep', () => {
  it('gets buried, no deeper than that, and shakes it off on the way back', () => {
    const { s, ev, c } = started(); calm(s); const him = heroOf(s, 1); c.players[1]!.online = false;
    for (let i = 0; i < 40 && him.flakes !== BURIED; i++) { (s as any).thrown = [0, 0]; s.handle(0, { a: 'snow', u: him.id }); }
    expect(him.flakes).toBe(BURIED); ev.length = 0; c.players[1]!.online = true; const up = s.thaw(1); expect(him.flakes).toBeUndefined(); expect(up.map(e => e.e)).toEqual(['snow', 'say', 'toast']); expect(s.thaw(1)).toEqual([]);
  });
});

describe('small things that carry over', () => {
  it('a good rest helps in the next fight, and only there', () => {
    const q = at(); q.s.run.flags.rested0 = 1; into(q, () => true); expect(heroOf(q.s, 0).st.find(z => z.id === 'shield')?.p).toBe(RESTED); expect(heroOf(q.s, 1).st.some(z => z.id === 'shield')).toBe(false); into(q, () => true); expect(heroOf(q.s, 0).st.some(z => z.id === 'shield')).toBe(false);
  });
  it('people talk about whatever they are paid to talk about', () => {
    const q = at(); q.s.finish(false); for (const p of [0, 1]) q.s.handle(p, { a: 'again' }); const m = q.c.meta, k = Object.keys(SETS).find(z => z !== m.word)!; m.ecos = 999; const was = m.word; m.cards = [{ id: 'x', word: was } as any]; m.card = 'x'; expect(q.s.handle(0, { a: 'rumor', v: k })).toBeNull(); expect([m.cards[0].word, m.word, m.ecos]).toEqual([k, was, 999 - RUMOR]); /* with a note, the note is what changes */ delete m.cards; delete m.card; m.ecos = RUMOR - 1; expect(q.s.handle(0, { a: 'rumor', v: k })).toBeTruthy(); expect(m.word).not.toBe(k); m.ecos = RUMOR + 3; expect(q.s.handle(0, { a: 'rumor', v: k })).toBeNull(); expect(m).toMatchObject({ word: k, ecos: 3 }); expect(q.s.handle(0, { a: 'rumor', v: 'nothing' })).toBeNull(); expect(m.ecos).toBe(3);
  });
  it('saying sorry gets the ears off, and there are cookies', () => {
    for (const v of [true, false]) { const q = at(); q.s.finish(false); q.s.handle(0, { a: 'blame', v: 0 }); q.s.handle(1, { a: 'blame', v: 1 }); expect(q.c.meta.guilty).toBe(0); q.s.handle(1, { a: 'sorry', v }); expect(q.c.meta.sorry).toBeUndefined(); q.s.handle(0, { a: 'sorry', v }); expect(q.c.meta.sorry).toBe(v); for (const p of [0, 1]) q.s.handle(p, { a: 'again' }); q.ev.length = 0; for (const p of [0, 1]) q.s.handle(p, { a: 'ready', v: true }); expect(heroOf(q.s, 0).silly).toBe(v ? undefined : 'ears'); expect(said(q.ev, 'say').some(e => e.u === heroOf(q.s, 0).id)).toBe(true); expect(q.c.meta.guilty).toBeUndefined(); expect(q.c.meta.sorry).toBeUndefined(); }
  });
  it('letting go of the light is written down', () => { const { s, c, ev } = started(); s.finish(true, Object.keys(story.endings)[0]); for (const on of [true, false, true, false]) s.handle(1, { a: 'glow', on }); expect(c.end!.let).toEqual([0, 2]); expect(text(ev)).toContain('let go!'); for (const p of [0, 1]) s.handle(p, { a: 'glow', on: true }); s.handle(0, { a: 'glow', on: false }); expect(c.end!.let).toEqual([0, 2]); });
  it('a phone that reloads during the first page of another night gets it again, unless it has gone on', () => {
    const { s, c } = started(); s.finish(false); for (const p of [0, 1]) s.handle(p, { a: 'again' }); for (const p of [0, 1]) s.handle(p, { a: 'ready', v: true }); expect(c.meta.runs).toBeGreaterThan(1); const h = heroOf(s, 1); s.handle(1, { a: 'walk', u: h.id, x: h.x, y: h.y }); expect(s.missed(1)).toEqual([]); expect(s.missed(0).map(e => e.e)).toEqual(['cine']); expect(s.missed(0)).toEqual([]);
  });
  it('everybody goes home with a title', () => { const q = at(); q.s.finish(false); expect(q.c.end!.awards!.map(a => a.p).filter((v, i, l) => l.indexOf(v) === i)).toEqual([0, 1]); });
  it('a thief comes back twice at most', () => { const q = into(at(), () => true); for (let i = 0; i < 3; i++) { delete q.s.run.ran; q.S.robbed({ prof: Object.keys(ENEMIES)[0] } as any, 10); expect(!!q.s.run.ran).toBe(i < 2); } });
});
