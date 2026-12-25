import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHALLENGES, CONDS, ENEMIES, ITEMS, KEEPS, PERSONALITIES, PROFS, REACTIONS, SETS, SKILLS, SPECIES, STATUS, TRAITS } from '../src/shared/content';
import events from '../src/shared/content/events.json';
import story from '../src/shared/content/story.json';
import { UNLOCKS } from '../src/shared/session';

/** Collects every problem instead of stopping at the first, so one run tells you all there is to fix. */
const bad: string[] = [], need = (ok: unknown, what: string) => { if (!ok) bad.push(what); }, done = () => { const l = bad.splice(0); expect(l).toEqual([]); };
const icon = (id: string | undefined, who: string) => need(id && existsSync(`art/iconos/${id}.svg`), `${who}: no icon art/iconos/${id}.svg`);
const STATS = ['hp', 'mp', 'str', 'mag', 'def', 'res', 'spd', 'skl', 'mov', 'jump'], ELS = ['fuego', 'hielo', 'rayo', 'viento', 'tierra', 'luz', 'sombra'], FX = ['gold', 'hp', 'mp', 'xp', 'flag', 'item', 'take', 'gear', 'maxhp', 'stat', 'fight', 'keep'];
const mods = (m: object | undefined, who: string) => Object.keys(m || {}).forEach(k => need([...STATS, 'crit', 'eva'].includes(k), `${who}: unknown stat ${k}`));

describe('content', () => {
  it('a name that comes up twice in a sentence is filled in twice', () => {
    for (const f of readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts'))) need(!/\.replace\(['"`]\{/.test(readFileSync('src/' + f, 'utf8')), `${f}: replace() only fills in the first one, use replaceAll()`); done();
  });
  it('professions, companions and unlocks point at things that exist', () => {
    for (const p of Object.values(PROFS)) { const w = `profession ${p.id}`; need(ITEMS[p.weapon]?.kind === 'weapon', `${w}: weapon ${p.weapon}`); need(TRAITS[p.passive], `${w}: passive ${p.passive}`); need(REACTIONS[p.reaction], `${w}: reaction ${p.reaction}`); p.skills.forEach(s => need(SKILLS[s], `${w}: skill ${s}`)); p.start.forEach(s => need(p.skills.includes(s), `${w}: starts with ${s}, which it can't learn`)); mods(p.base, w); mods(p.grow, w); need(!p.unlock || Object.values(UNLOCKS).some(u => u.prof === p.id), `${w}: locked, but nothing in unlocks.json opens it`); }
    for (const u of Object.values(UNLOCKS)) need(!u.prof || PROFS[u.prof], `unlock ${u.id}: profession ${u.prof}`);
    for (const c of story.companions as any[]) { need(PROFS[c.prof], `companion ${c.id}: profession ${c.prof}`); need(SPECIES[c.look.species], `companion ${c.id}: species ${c.look.species}`); }
    done();
  });
  it('skills, equipment and sets are complete', () => {
    for (const s of Object.values(SKILLS)) { const w = `skill ${s.id}`; if (!s.enemyOnly && s.prof !== 'enemigo') icon(s.icon, w); need(s.min <= s.max, `${w}: min over max`); need(!s.el || ELS.includes(s.el), `${w}: element ${s.el}`); need(!s.status || STATUS[s.status], `${w}: status ${s.status}`); need(['single', 'cross', 'square', 'line', 'self1', 'self2'].includes(s.shape), `${w}: shape ${s.shape}`); need(['enemy', 'ally', 'tile', 'self'].includes(s.target), `${w}: target ${s.target}`); }
    for (const i of Object.values(ITEMS)) { const w = `item ${i.id}`; icon(i.icon, w); need(!i.set || SETS[i.set], `${w}: set ${i.set}`); mods(i.mods, w); if (i.kind === 'weapon') need(i.aspect && i.stat && i.might !== undefined && i.min && i.max, `${w}: a weapon needs aspect, stat, might, min and max`); if (i.kind === 'use') need(i.use, `${w}: nothing in "use"`); }
    for (const s of Object.values(SETS)) { const n = new Set(Object.values(ITEMS).filter(i => i.set === s.id).map(i => i.kind)).size; need(n >= 3, `set ${s.id}: only ${n} pieces that can be worn together`); mods(s.b2.mods, `set ${s.id}`); mods(s.b3.mods, `set ${s.id}`); }
    for (const c of Object.values(CONDS)) icon(c.icon, `condition ${c.id}`); need(Object.keys(CHALLENGES).length, 'no challenges'); done();
  });
  it('every area has enemies to fill a fight, and they know their skills', () => {
    for (const e of Object.values(ENEMIES)) { const w = `enemy ${e.id}`; e.skills.forEach(s => need(SKILLS[s], `${w}: skill ${s}`)); mods(e.stats, w); need(e.range.length === 2 && e.range[0] <= e.range[1], `${w}: range`); }
    for (const a of [0, 1, 2]) need(Object.values(ENEMIES).filter(e => e.area === a && e.w > 0).length >= 3, `area ${a}: fewer than three kinds of enemy`); done();
  });
  it('events only use effects and conditions the game knows, and always leave a way out', () => {
    for (const e of events as any[]) { const w = `event ${e.id}`; need(e.area?.length, `${w}: no area`); need(e.options.filter((o: any) => !o.req).length > 1, `${w}: with everything locked there is nothing to choose`); need(new Set(e.options.map((o: any) => o.id)).size === e.options.length, `${w}: repeated option id`);
      for (const o of e.options) { const q = o.req || {}, x = `${w}, option ${o.id}`; q.prof?.forEach((k: string) => need(PROFS[k], `${x}: profession ${k}`)); q.pers?.forEach((k: string) => need(PERSONALITIES[k], `${x}: personality ${k}`)); q.species?.forEach((k: string) => need(SPECIES[k], `${x}: species ${k}`)); need(!q.item || ITEMS[q.item], `${x}: item ${q.item}`); need(o.out?.length, `${x}: no outcome`);
        for (const r of o.out || []) { need(r.w > 0 && r.text, `${x}: an outcome needs w and text`); for (const f of r.fx || []) { need(FX.includes(f.k), `${x}: effect ${f.k}`); if (f.k === 'item' || f.k === 'take') need(ITEMS[f.id], `${x}: item ${f.id}`); if (f.k === 'keep') need(KEEPS[f.id], `${x}: keepsake ${f.id}`); if (f.k === 'stat') need(STATS.includes(f.id), `${x}: stat ${f.id}`); if (['gold', 'hp', 'mp', 'xp', 'maxhp', 'stat', 'flag'].includes(f.k)) need(typeof f.v === 'number', `${x}: ${f.k} needs v`); } } } }
    done();
  });
  it('everything that floats over the board can be touched', () => { // what holds it lets fingers through to the board, so each of them has to say otherwise
    const css = readFileSync('src/client/style.css', 'utf8'), rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => m[2].includes('pointer-events:auto')).flatMap(m => m[1].split(',').map(q => q.trim()));
    for (const k of ['.choca', '.velada', '.momento', '.pesca', '.cine', '.velo', '.globo']) expect(rules.some(r => r === k || r.startsWith(k + ':') || r.endsWith('*/' + k) || r.split(/\s/).at(-1) === k), k).toBe(true);
  });
});
