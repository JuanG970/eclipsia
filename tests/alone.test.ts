import { expect, test } from 'vitest';
import { newCampaign, Session } from '../src/shared/session';
import { playRun } from './bot';

const HOOKS = { emit: () => {}, save: () => {}, salt: 7 };
const HERO = { name: 'Ana', pronoun: 'elle', prof: 'espadachin', personality: 'valiente', background: 'aldea', look: { species: 'aureliano', skin: 0, hair: 0, hairColor: 0, c1: 0, c2: 0 } } as const;
const lobby = () => { const c = newCampaign('ALONE', false); c.players = [0, 1].map(i => ({ name: 'P' + i, token: 't' + i, hero: null, comp: null, ready: false, online: true })); const s = new Session(c, HOOKS); [0, 1].forEach(i => s.handle(i, { a: 'hero', hero: { ...HERO, look: { ...HERO.look } } })); return { c, s }; };

test('either of them can go without a companion, and change their mind', () => {
  const { c, s } = lobby(); expect(s.handle(0, { a: 'ready', v: true })).toMatch(/companion/); expect(s.handle(0, { a: 'comp', comp: 'none' })).toBeFalsy(); expect(c.players[0]).toMatchObject({ comp: null, alone: true });
  s.handle(0, { a: 'comp', comp: 'nilo' }); expect(c.players[0]!.alone).toBeUndefined(); s.handle(0, { a: 'comp', comp: 'none' }); s.handle(1, { a: 'comp', comp: 'none' });
  s.handle(0, { a: 'ready', v: true }); s.handle(1, { a: 'ready', v: true }); expect(c.stage).toBe('run'); expect(c.run!.units.map(u => u.kind)).toEqual(['hero', 'hero']);
});
test('a night alone always brings somebody along', () => { const c = newCampaign('SOLO', true); c.players[0] = { name: 'A', token: 't', hero: null, comp: null, ready: false, online: true }; const s = new Session(c, HOOKS); expect(s.handle(0, { a: 'comp', comp: 'none' })).toBeTruthy(); });
test.each([1, 2])('whole runs with %i of them on their own', none => { for (let i = 0; i < 3; i++) { const r = playRun(4100 + i * 13, { none, diff: i % 3 }); expect(r.errors).toEqual([]); } }, 30_000);
