import { HOT } from './content/hot';
import { CHALLENGES, CONDS, DARES, ENEMIES, HATS, ITEMS, KEEPS, ODDS, PRIZES, PROFS, REACTIONS, ROADS, SETS, SKILLS, SPECIES, TRAITS, TWISTS, VOWS } from './content';
import { at, haven } from './grid';
import events from './content/events.json';
import story from './content/story.json';
import { LEADS } from './content/tricks';
import type { Campaign, Card, Item, Prompt, Run, Slot, Unit } from './types';

const OBJ = ['rout', 'boss', 'seals', 'survive', 'escape'], CAMP = ['descansar', 'entrenar', 'forjar', 'historia', 'ensenar'];

/** Makes a saved room playable by this build, whichever build wrote it. Whatever it doesn't recognise is closed or left out, and the players carry on. Returns what it had to change. */
export function mend(c: Campaign): string[] {
  const out: string[] = [], keep = <T>(l: T[] | undefined, ok: (x: T) => boolean, what: string): T[] => (l || []).filter(x => { const y = ok(x); if (!y) out.push(`${what} ${JSON.stringify(x).slice(0, 80)}`); return y; });
  c.chat ??= []; c.meta.unlocks ??= []; c.meta.endings ??= [];
  for (const p of c.players) {
    if (p?.hero && (!PROFS[p.hero.prof] || !SPECIES[p.hero.look?.species])) { out.push('hero ' + p.hero.prof); p.hero = null; p.ready = false; }
    if (p?.hero?.look.hat && !HATS[p.hero.look.hat]) { out.push('hat ' + p.hero.look.hat); delete p.hero.look.hat; } if (p?.comp && !story.companions.some(q => q.id === p.comp)) { out.push('companion ' + p.comp); p.comp = null; p.ready = false; }
  }
  if (c.meta.odd && c.meta.odd !== 'none' && !ODDS[c.meta.odd]) delete c.meta.odd;
  if (c.meta.cards) c.meta.cards = keep(c.meta.cards, noted, 'note'); if (c.meta.card && !c.meta.cards?.some(k => k.id === c.meta.card)) delete c.meta.card; if (c.meta.prizes) c.meta.prizes = keep(c.meta.prizes, k => !!PRIZES[k], 'prize');
  if (c.end?.haul) c.end.haul = c.end.haul.filter(k => PRIZES[k]); if (c.end?.gifts) c.end.gifts = c.end.gifts.filter(g => !g.item || !!ITEMS[g.item.id]); if (c.end?.keeps) c.end.keeps = c.end.keeps.filter(k => KEEPS[k]);
  if (c.vows) c.vows = keep(c.vows, v => !!VOWS[v], 'vow'); if (c.meta.past) c.meta.past = c.meta.past.filter(q => PROFS[q.prof] && SPECIES[q.look?.species]); if (c.end?.vows) c.end.vows = c.end.vows.filter(v => VOWS[v]);
  if (c.meta.book) c.meta.book = c.meta.book.filter(q => q.who?.length && q.who.every(w => PROFS[w.prof] && SPECIES[w.look?.species])); if (c.meta.seen) c.meta.seen = c.meta.seen.filter(k => (events as { id: string }[]).some(e => e.id === k));
  if (!['lobby', 'run', 'end'].includes(c.stage) || (c.stage === 'run' && !c.run) || (c.stage === 'end' && !c.end)) { out.push('stage ' + c.stage); c.stage = 'lobby'; c.run = null; }
  if (c.more) { if (c.stage !== 'end' || !c.more.units?.length) delete c.more; else out.push(...mend({ ...c, more: undefined, stage: 'run', run: c.more })); }
  const r = c.run; if (!r) return out; const item = (i?: Item) => !!i && !!ITEMS[i.id];
  r.bag = keep(r.bag, item, 'item'); if (r.gifts) r.gifts = keep(r.gifts, g => item(g.item), 'gift'); if (r.dares) r.dares = keep(r.dares, d => !!DARES[d.id], 'dare'); for (const k of Object.keys(r.shop || {})) r.shop[k] = keep(r.shop[k], s => item(s.item), 'item for sale');
  r.units = keep(r.units, u => u.team === 0 || !!ENEMIES[u.prof], 'enemy'); for (const u of r.units) if (u.team === 0) mendUnit(u, out); else for (const s of Object.keys(u.gear || {}) as Slot[]) if (!ITEMS[u.gear[s]?.id || '']) { out.push('what the enemy wears'); delete u.gear[s]; if (u.flags) delete u.flags.worn; }
  if (r.road && !ROADS[r.road]) { out.push('road ' + r.road); delete r.road; } if (r.cast) r.cast = keep(r.cast, k => !!ENEMIES[k], 'enemy kind'); if (r.kept) r.kept = r.kept.filter(k => KEEPS[k]);
  if (r.haul) r.haul = r.haul.filter(k => PRIZES[k]); if (r.lure && !PRIZES[r.lure]) delete r.lure;
  if (r.card && !noted(r.card)) { out.push('note'); delete r.card; }
  if (r.odd && !ODDS[r.odd]) { out.push('night ' + r.odd); delete r.odd; } if (r.bet && r.bet.length !== c.players.length) delete r.bet;
  if (r.vows) r.vows = keep(r.vows, v => !!VOWS[v], 'vow');
  if (r.ran?.item && !item(r.ran.item)) { out.push('stolen ' + r.ran.item.id); delete r.ran.item; }
  const b = r.battle; if (b) {
    if (b.lead && !LEADS[b.lead.k]) { out.push('veteran ' + b.lead.k); delete b.lead; } if (b.lead?.it && !item(b.lead.it)) { out.push('stolen ' + b.lead.it.id); delete b.lead.it; }
    if (b.cond && !CONDS[b.cond]) { out.push('weather ' + b.cond); delete b.cond; } if (b.challenge && !CHALLENGES[b.challenge.id]) { out.push('challenge ' + b.challenge.id); delete b.challenge; }
    if (b.hot && b.hot.u && !r.units.some(u => u.id === b.hot!.u)) { b.tele = b.tele.filter(t => t.by !== HOT); delete b.hot; } if (b.odd && !ODDS[b.odd]) delete b.odd; if (b.coming) { b.coming = b.coming.filter(q => at(r.scene.map, q.x, q.y)); if (!b.coming.length) delete b.coming; }
    if (b.back) b.back = keep(b.back, q => !!ENEMIES[q.id], 'reflection');
    if (!OBJ.includes(b.obj?.k) || (b.obj.k === 'boss' && !r.units.some(u => u.id === (b.obj as any).id)) || (b.obj.k === 'escape' && !haven(r.scene.map, b.obj).length)) { out.push('goal ' + b.obj?.k); b.obj = { k: 'rout' }; }
  }
  r.pending = keep(r.pending.map(q => ({ ...q, options: keep(q.options, o => known(o.k, o.v), 'choice') })), q => q.options.length > 0 && r.units.some(u => u.id === q.unit), 'empty choice');
  if (r.prompt) { const q = promptOf(r, r.prompt); if (!q) { out.push('vote ' + r.prompt.title); dropPrompt(r); } else r.prompt = q; if (q?.duel && (!q.votes.every(Boolean) || !Array.isArray(q.duel.taps) || q.duel.taps.length !== q.votes.length || !(q.duel.ms > 0))) delete q.duel; }
  return out;
}
/** A note whose rule, prize and promise all still mean something. */
const noted = (k: Card) => !!ODDS[k.odd] && !!SETS[k.word] && (!k.vow || !!VOWS[k.vow]) && (k.prize === 'echoes' || !!PRIZES[k.prize]) && [1, 2, 3].includes(k.far) && (!k.wear || Object.hasOwn(story.night.card.wears, k.wear));
const known = (k: string, v: string) => (k === 'skill' ? !!SKILLS[v] : k === 'passive' ? !!TRAITS[v] : k === 'reaction' ? !!REACTIONS[v] : k === 'gear' ? !!ITEMS[v] : k === 'up' ? !!v : k === 'dare' ? !!DARES[v] : k === 'twist' ? !!SKILLS[v.split(':')[0]] && !!TWISTS[v.split(':')[1]] : k === 'camp' ? CAMP.includes(v) : k === 'bet' ? +v >= 0 && +v < story.night.bet.opts.length : k === 'stat');
function mendUnit(u: Unit, out: string[]) {
  if (u.comp && !story.companions.some(q => q.id === u.comp)) { out.push('companion ' + u.comp); u.comp = story.companions[0].id; }
  if (!PROFS[u.prof]) { out.push('profession ' + u.prof); u.prof = Object.keys(PROFS)[0]; } const P = PROFS[u.prof];
  for (const s of Object.keys(u.gear) as Slot[]) if (!u.gear[s] || !ITEMS[u.gear[s]!.id]) { out.push('gear ' + u.gear[s]?.id); delete u.gear[s]; } if (!u.gear.weapon) u.gear.weapon = { uid: 'w' + u.id, id: P.weapon };
  const n = u.known.length + u.skills.length; u.known = u.known.filter(s => SKILLS[s]); u.skills = u.skills.filter(s => SKILLS[s]); if (u.known.length + u.skills.length < n) out.push('skill of ' + u.name); if (!u.skills.length) { u.skills = [...P.start]; u.known = [...new Set([...u.known, ...P.start])]; }
  u.passives = (u.passives || []).filter(t => TRAITS[t]); u.knownReactions = (u.knownReactions || []).filter(t => REACTIONS[t]); if (u.fuse && !SETS[u.fuse]) { out.push('set ' + u.fuse); delete u.fuse; } if (u.reaction && !REACTIONS[u.reaction]) { out.push('reaction ' + u.reaction); delete u.reaction; } for (const s of Object.keys(u.mods || {})) { u.mods![s] = u.mods![s].filter(t => TWISTS[t]); if (!SKILLS[s] || !u.mods![s].length) delete u.mods![s]; }
  if (u.look?.hat && !HATS[u.look.hat]) { out.push('hat ' + u.look.hat); delete u.look.hat; }
}
/** The vote with only the answers this build can carry out, or null when none is left. */
function promptOf(r: Run, q: Prompt): Prompt | null {
  const only = (ok: (id: string) => boolean): Prompt | null => { const options = q.options.filter(o => ok(o.id)); if (!options.some(o => !o.locked)) return null; return { ...q, options, votes: q.votes.map(v => (v && options.some(o => o.id === v) ? v : null)) }; };
  if (q.kind === 'travel') return r.floor?.rooms.some(n => n.id === q.data?.to) ? q : null; if (q.kind === 'depart') return q.data?.to ? q : null;
  if (q.kind === 'event') { if (q.data?.road) return only(id => !!ROADS[id]); if (q.data?.bout) return q; if (q.data?.toll) return only(id => !!VOWS[id] || id === 'back' || id === 'mas'); const e = (events as { id: string; options: { id: string }[] }[]).find(z => z.id === q.data?.ev); return e ? only(id => (id === 'otra' && !!story.back.again[q.data?.again ?? -1]) || e.options.some(o => o.id === id)) : null; }
  if (q.kind === 'final') return q.data?.final === 'pre' ? only(id => story.final.options.some(o => o.id === id)) : q.data?.final === 'post' ? only(id => id in story.endings) : null;
  return null;
}
/** Closes a vote that can't go on. The place it was in counts as finished, so the way out opens. */
export function dropPrompt(r: Run) { const ev = r.prompt?.kind === 'event' && !r.prompt.data?.road && !r.prompt.data?.toll && !r.prompt.data?.bout; r.prompt = null; if (ev && !r.battle) { r.scene.cleared = true; const n = r.floor?.rooms.find(q => q.id === r.room); if (n) n.cleared = true; } }
