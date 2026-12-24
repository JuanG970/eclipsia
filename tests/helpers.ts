import { PROFS } from '../src/shared/content';
import type { Ctx } from '../src/shared/combat';
import type { Campaign, Ev, GameMap, HeroDef, Unit } from '../src/shared/types';
import { Rng } from '../src/shared/rng';
import { newCampaign, Session } from '../src/shared/session';
import story from '../src/shared/content/story.json';

export const COMPS: string[] = story.companions.map(c => c.id);
/** A flat stone field, so each test only changes what it is about. */
export const field = (w = 9, h = 9): GameMap => ({ w, h, biome: 'bosque', tiles: Array.from({ length: w * h }, () => ({ h: 1, t: 'stone' as const })) });
export const tile = (m: GameMap, x: number, y: number) => m.tiles[y * m.w + x];
let n = 0;
export function unit(prof: string, team: 0 | 1, x: number, y: number, o: Partial<Unit> = {}): Unit {
  const p = PROFS[prof], base = { hp: 0, mp: 0, str: 0, mag: 0, def: 0, res: 0, spd: 0, skl: 0, mov: 0, jump: 0, ...p.base };
  return { id: 'u' + ++n, name: prof + n, team, owner: 0, kind: team ? 'enemy' : 'hero', prof, species: 'aureliano', aspect: p.aspect, lvl: 1, xp: 0, base, hp: base.hp, mp: base.mp, x, y, f: team ? 2 : 0, gear: { weapon: { uid: 'w' + n, id: p.weapon } }, skills: [...p.skills], known: [...p.skills], uses: {}, passives: [], knownReactions: [], st: [], moved: false, acted: false, down: false, flags: {}, ...o };
}
export const ctx = (map: GameMap, units: Unit[], seed = 1): Ctx & { ev: Ev[] } => ({ map, units, battle: { turn: 1, phase: 0, obj: { k: 'rout' }, ended: [], tele: [], reward: { gold: 0, xp: 0 }, kind: 'fight', downs: 0 }, rng: new Rng(seed), ev: [] });
export const hero = (prof = 'espadachin', name = 'Ana'): HeroDef => ({ name, pronoun: 'elle', prof, personality: 'valiente', background: 'aldea', look: { species: 'aureliano', skin: 0, hair: 0, hairColor: 0, c1: 0, c2: 0 } });
/** A campaign with both players ready, standing in the first refuge. */
export function started(seed = 7): { c: Campaign; s: Session; ev: Ev[][] } {
  const c = newCampaign('TESTE', false), ev: Ev[][] = []; c.meta.runs = seed; const s = new Session(c, { emit: e => ev.push(e), save: () => {}, salt: seed });
  for (const i of [0, 1]) { c.players[i] = { name: 'P' + i, token: 't' + i, hero: null, comp: null, ready: false, online: true }; s.handle(i, { a: 'hero', hero: hero(i ? 'arquero' : 'espadachin', 'H' + i) }); s.handle(i, { a: 'comp', comp: COMPS[i] }); }
  s.handle(0, { a: 'ready', v: true }); s.handle(1, { a: 'ready', v: true }); return { c, s, ev };
}
