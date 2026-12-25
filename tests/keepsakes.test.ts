import { describe, expect, it } from 'vitest';
import { HATS, KEEPS, PRIZES } from '../src/shared/content';
import { BITE, hatOpen, KEEP_ECHOES, newCampaign, Session } from '../src/shared/session';
import story from '../src/shared/content/story.json';
import { hero, started } from './helpers';

const atWater = (s: Session, p = 0) => { const r = s.c.run!, m = r.scene.map, i = m.tiles.findIndex(t => t.o === 'hole'), h = r.units.find(u => u.kind === 'hero' && u.owner === p)!; h.x = i % m.w; h.y = Math.floor(i / m.w) + 1; return h; };
describe('keepsakes and hats', () => {
  it('every hat can be found, and every keepsake that counts something says how much', () => {
    const given = Object.values(KEEPS).map(k => k.hat).filter(Boolean); expect(new Set(given).size).toBe(given.length); for (const id of Object.keys(HATS)) expect(id === 'santa' || given.includes(id) || !!PRIZES[id]?.hat).toBe(true); for (const h of given) expect(HATS[h!]).toBeTruthy(); for (const k of Object.values(KEEPS)) expect(!!k.k).toBe(!!k.n);
  });
  it('a hat has to be found before anyone wears it', () => {
    const { s } = started(), m = s.c.meta, h = s.c.run!.units[0], locked = Object.values(KEEPS).find(k => k.hat)!;
    expect(s.handle(0, { a: 'hat', u: h.id, hat: locked.hat })).toBeTruthy(); expect(s.handle(0, { a: 'hat', u: h.id, hat: 'santa' })).toBeNull(); expect(h.look!.hat).toBe('santa'); expect(s.c.players[0]!.hero!.look.hat).toBe('santa');
    expect(s.handle(1, { a: 'hat', u: h.id })).toBeTruthy(); m.keeps = [locked.id]; expect(hatOpen(m, locked.hat!)).toBe(true); expect(s.handle(0, { a: 'hat', u: h.id, hat: locked.hat })).toBeNull(); expect(s.handle(0, { a: 'hat', u: h.id })).toBeNull(); expect(h.look!.hat).toBeUndefined();
  });
  it('someone who asks for a locked hat in the lobby goes without it', () => { const s = new Session(newCampaign('ABCDE', true), { emit() {}, save() {} }); s.c.players[0] = { name: 'One', token: 't', hero: null, comp: null, ready: false, online: true }; s.handle(0, { a: 'hero', hero: { ...hero(), look: { ...hero().look, hat: Object.values(KEEPS).find(k => k.hat)!.hat } } }); expect(s.c.players[0]!.hero!.look.hat).toBeUndefined(); });
  it('fishing pays a little, keeps the record and is found once', () => {
    const { s, ev } = started(), r = s.c.run!, h = atWater(s); s.handle(0, { a: 'fish' }); const e0 = s.c.meta.ecos, g0 = r.gold; let n = 0;
    for (let i = 0; i < 60; i++) { ev.length = 0; expect(s.handle(0, { a: 'fish', ms: 250 + i })).toBeNull(); const c = ev.flat().find(e => e.e === 'catch') as any; if (c) { n++; expect(c.cm).toBeGreaterThan(0); expect(c.u).toBe(h.id); } }
    const f = s.c.meta.fish![0]; expect(f.n).toBe(n); expect(n).toBeGreaterThan(40); expect(f.best).toBeGreaterThan(40); expect(r.gold - g0).toBeLessThanOrEqual(42); expect(r.gold).toBeGreaterThan(g0); expect(s.c.meta.keeps!.filter(k => k === 'fish').length).toBe(1); expect(s.c.meta.ecos - e0).toBe(s.c.meta.keeps!.length * KEEP_ECHOES);
  });
  it('pulling too soon or too late catches nothing, and there is no fishing far from the water', () => {
    const { s } = started(); atWater(s); for (const ms of [-1, BITE + 1, NaN, Infinity]) s.handle(0, { a: 'fish', ms }); expect(s.c.meta.fish).toBeUndefined(); const h = s.c.run!.units[0]; h.x = 1; h.y = 4; expect(s.handle(0, { a: 'fish' })).toBeTruthy();
  });
  it('the second chance from the unlocks works once per run', () => {
    const { s } = started(), r = s.c.run!; s.c.meta.unlocks.push('farol'); const x = s as any; r.battle = { turn: 1, phase: 1, obj: { k: 'rout' }, ended: [], tele: [], reward: { gold: 0, xp: 0 }, kind: 'fight', downs: 0 }; const us = r.units.filter(u => u.team === 0);
    const fall = () => us.forEach(u => { u.down = true; u.hp = 0; }); fall(); r.units.push({ ...us[0], id: 'e', team: 1, down: false, hp: 5, kind: 'enemy' } as any); expect(x.verdict()).toBeNull(); expect(us.every(u => u.hp > 0 && !u.down)).toBe(true); fall(); expect(x.verdict()).toBe('lose');
  });
  it('every refuge has a place to fish and fish to catch', async () => { const { refugeScene } = await import('../src/shared/mapgen'); for (const i of [0, 1, 2]) { expect(refugeScene(i).map.tiles.filter(t => t.o === 'hole').length).toBe(1); expect(story.fish.places[i].length).toBeGreaterThan(2); } });
});
