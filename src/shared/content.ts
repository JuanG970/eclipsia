import profs from './content/professions.json';
import species from './content/species.json';
import traits from './content/traits.json';
import reactions from './content/reactions.json';
import skills from './content/skills.json';
import blends from './content/blends.json';
import sets from './content/sets.json';
import items from './content/items.json';
import enemies from './content/enemies.json';
import conditions from './content/conditions.json';
import challenges from './content/challenges.json';
import roads from './content/roads.json';
import hats from './content/hats.json';
import keeps from './content/keepsakes.json';
import duos from './content/duos.json';
import dares from './content/dares.json';
import vows from './content/vows.json';
import odds from './content/odds.json';
import prizes from './content/prizes.json';
import twists from './content/twists.json';
import type { SetBonus, ItemDef, ProfDef, SetDef, SkillDef, SpeciesDef, TraitDef, Stats, TwistDef, RoomKind } from './types';

export interface EnemyDef {
  id: string; name: string; sprite: string; aspect: 'filo' | 'alcance' | 'arcano'; ai: string; boss?: boolean; stats: Stats;
  range: number[]; might: number; stat: 'str' | 'mag'; skills: string[]; area: number; w: number; cost: number;
  /** Takes extra damage from this element. */ weak?: string; /** Walks through mushrooms unharmed. */ spores?: boolean; /** Something it does that no other does. */ trick?: { k: string; name: string; desc: string };
}
const idx = <T extends { id: string }>(a: unknown): Record<string, T> => Object.fromEntries((a as T[]).map(x => [x.id, x]));
export const PROFS = idx<ProfDef>(profs);
export const SPECIES = idx<SpeciesDef>(species);
export const TRAITS = idx<TraitDef>(traits);
export const REACTIONS = idx<TraitDef>(reactions);
export const SKILLS = idx<SkillDef>(skills);
/** What two characters can only do together, one for each pair of weapon kinds. */
export const DUOS = idx<SkillDef & { pair: string[] }>(duos);
export const SETS = idx<SetDef>(sets);
/** Two pieces of one set and two of another make something that neither set says. */
export const BLENDS = idx<{ id: string; pair: string[]; name: string; b: SetBonus }>(blends);
export const ITEMS = idx<ItemDef>(items);
export const ENEMIES = idx<EnemyDef>(enemies);
export const CONDS = idx<{ id: string; name: string; desc: string; icon: string }>(conditions);
/** Ways into an area: the weather that every fight on it will have, and what the party finds on the way. */
export const ROADS = idx<{ id: string; cond: string; name: string; text: string; fx: any[]; /** what changes on the way, from the second night on, and how it is told */ bend?: [RoomKind, RoomKind]; way?: string }>(roads as any);
export const HATS = idx<{ id: string; name: string }>(hats);
/** Goals that a group keeps for good. `k` and `n` count something over one run; the others are given out by name. */
export const KEEPS = idx<{ id: string; name: string; desc: string; icon: string; k?: string; n?: number; hat?: string; /** only makes sense with somebody else */ duo?: boolean }>(keeps);
/** What players may ask of each other between two refuges. `k` counts something over the run; `n` is how much more of it is needed, and 0 means none at all. */
export const DARES = idx<{ id: string; name: string; desc: string; k: string; n: number; icon: string; duo?: boolean; /** makes sense to somebody who has never played */ easy?: boolean }>(dares);
/** Small changes to a skill that somebody already uses. `needs` says which skills they make sense for. */
export const TWISTS = idx<TwistDef>(twists as TwistDef[]);
/** What a group that has already won may promise before setting out. */
/** What a night with a note on the door may bring home, and which guardian has to fall for it. */
export const PRIZES = idx<{ id: string; name: string; desc: string; far: number; /** somebody wears it */ hat?: boolean; /** it goes to the village */ home?: boolean }>(prizes);
/** One rule for a whole night, for both sides. */
export const ODDS = idx<{ id: string; name: string; desc: string; icon: string; /** only means something with two players */ duo?: number; /** it only changes numbers: nights that already have it keep it, and no new one gets it */ old?: number }>(odds);
export const VOWS = idx<{ id: string; name: string; desc: string; icon: string; /** pays in echoes only: nobody gives a present for it */ soft?: number }>(vows);
export const CHALLENGES = idx<{ id: string; name: string; desc: string }>(challenges);
export const PERSONALITIES: Record<string, { name: string; desc: string }> = {
  valiente: { name: 'Brave', desc: '+1 strength. You jump in first and ask questions later.' },
  prudente: { name: 'Careful', desc: '+1 defense. You see traps coming.' },
  compasivo: { name: 'Kind', desc: '+1 resistance. People trust you.' },
  ambicioso: { name: 'Ambitious', desc: '+1 aim. There’s always a better deal.' },
  curioso: { name: 'Curious', desc: '+1 magic. What if we touch it?' },
};
export const BACKGROUNDS: Record<string, { name: string; desc: string }> = {
  aldea: { name: 'Village child', desc: 'You start with two honey potions.' },
  caravana: { name: 'Raised in a caravan', desc: 'You start with 40 more gold.' },
  templo: { name: 'Runaway novice', desc: 'You start with a dawn feather.' },
  feria: { name: 'Fairground folk', desc: 'You start with two firecrackers and a cookie.' },
};
export const ASPECT_NAME = { filo: 'Blade', alcance: 'Reach', arcano: 'Magic' } as const;
export const EL_NAME: Record<string, string> = { fuego: 'Fire', hielo: 'Ice', rayo: 'Lightning', viento: 'Wind', tierra: 'Earth', luz: 'Light', sombra: 'Shadow' };
/** Blades beat reach, reach beats magic, magic beats blades */
export const BEATS = { filo: 'alcance', alcance: 'arcano', arcano: 'filo' } as const;
export const STATUS: Record<string, { name: string; good: boolean; desc: string }> = {
  burn: { name: 'Burning', good: false, desc: '3 damage each turn' }, poison: { name: 'Poisoned', good: false, desc: '2 damage each turn' },
  wet: { name: 'Wet', good: false, desc: 'Lightning deals double and ice freezes' }, frozen: { name: 'Frozen', good: false, desc: 'Loses a turn, unless somebody hurts them' },
  slow: { name: 'Slowed', good: false, desc: '−2 movement, −3 speed' }, guard: { name: 'Bulwark', good: true, desc: '+4 defense and resistance' },
  haste: { name: 'Swift', good: true, desc: '+2 movement, +3 speed' }, bless: { name: 'Inspired', good: true, desc: '+3 attack' },
  shield: { name: 'Shield', good: true, desc: 'Absorbs damage' }, mark: { name: 'Marked', good: false, desc: '+3 damage and +20 hit chance against them' },
  taunt: { name: 'Taunted', good: false, desc: 'Can only attack whoever taunted them' }, stun: { name: 'Stopped', good: false, desc: 'Loses a turn' },
  regen: { name: 'Regenerating', good: true, desc: 'Heals 4 each turn' }, root: { name: 'Pinned', good: false, desc: 'Can’t move' }, acid: { name: 'Corroded', good: false, desc: '−4 defense and resistance' },
  cheer: { name: 'Cheered on', good: true, desc: '+15 hit and +15 crit until the end of the turn' },
};
export const PRON: Record<string, string> = { el: 'o', ella: 'a', elle: 'e' };
/** Replaces {o/a/e} style tokens according to the pronoun. */
export const gender = (t: string, p?: string) => t.replace(/\{([^/}]*)\/([^/}]*)\/([^}]*)\}/g, (_, a, b, c) => (p === 'ella' ? b : p === 'elle' ? c : a));
