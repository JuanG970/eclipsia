import { ITEMS, SETS, STATUS } from '../../shared/content';
import { maxHp } from '../../shared/combat';
import story from '../../shared/content/story.json';
import { leadNote } from '../../shared/content/tricks';
import type { Pt, Unit } from '../../shared/types';
import { portrait } from '../art/tex';
import { h, icon } from '../ui/dom';
import { skin } from '../ui/treat';
import { G, mine, run } from './app';
import type { UnitView } from '../render/world';
const root = () => document.getElementById('tags')!;
interface Tag { el: HTMLElement; bar: HTMLElement; lag: HTMLElement; num: HTMLElement; st: HTMLElement; key: string; ghost: number; x: number; y: number; up: number }
const tags = new Map<string, Tag>(); const floats: { el: HTMLElement; id?: string; p?: Pt; t: number; d: number; slot: number; up: number }[] = []; const says = new Map<string, { el: HTMLElement; t: number }>();
export const ST_ICON: Record<string, string> = { burn: 'fire', poison: 'acid', wet: 'drop', frozen: 'ice', slow: 'clock', guard: 'shield', haste: 'stat_spd', bless: 'hymn', shield: 'halo', mark: 'aim', taunt: 'shout', stun: 'stop', regen: 'heal', root: 'roots', acid: 'flask' };
export let danger = new Set<string>(); export const setTargets = (s: Set<string>) => { danger = s; };
function draw(v: UnitView, t: Tag) {
  const u = v.u as Unit, mx = Math.max(1, v.maxShown), hp = Math.max(0, v.hpShown), st = u.st?.filter(s => STATUS[s.id]) || [], r = run(), lead = r?.battle?.lead && v.team ? leadNote({ battle: r.battle, units: r.units } as any, u)?.icon : undefined, set = v.team && u.flags?.worn ? ITEMS[Object.values(u.gear || {}).find(i => i && ITEMS[i.id]?.set)?.id || '']?.set : undefined, off = v.team && u.flags?.off ? 1 : 0, hits = set ? [0, 1].filter(i => u.flags!['by' + i]).length : 0; const hot = r?.battle?.hot?.u === u.id ? r.battle.hot.n : 0; const k = [hot, lead, set, hits, off, hp, mx, st.map(s => s.id + s.n + (s.p || '')).join(), v.team, u.owner, u.acted, danger.has(u.id), run()?.battle?.kind].join('|'); if (k === t.key) return; t.key = k;
  t.el.className = 'tag ' + (v.team ? 'malo' : u.owner === G.you || G.solo ? 'mio' : 'suyo') + (u.boss ? ' jefe' + (run()?.battle?.kind === 'boss' ? ' sola' : '') : '') + (danger.has(u.id) ? ' blanco' : '') + (v.team === 0 && u.acted && run()?.battle?.phase === 0 ? ' hecho' : '') + (run()?.battle ? '' : ' paz');
  t.bar.style.width = t.lag.style.width = (hp / mx) * 100 + '%'; const sh = u.st?.find(s => s.id === 'shield')?.p; t.num.replaceChildren(String(hp), ...(sh ? [h('em', null, '+' + sh)] : [])); t.st.replaceChildren(...(hot ? [h('span.tictac' + (hot === 1 ? '.ya' : ''), null, icon('gift', 24), h('b', null, hot))] : []), ...(lead ? [icon(lead, 20, 'lider')] : []), ...(set ? [h('span.percha', { style: `--c:${SETS[set].color}` }, icon('armor', 18), h('i' + (hits > 0 ? '.si' : '')), h('i' + (hits > 1 ? '.si' : '')))] : []), ...(off ? [icon('push', 18, 'mal')] : []), ...st.slice(0, 4).map(s => icon(ST_ICON[s.id] || 'star', 15, STATUS[s.id].good ? 'bien' : 'mal')));
}
/** Labels of people who stand close together climb over each other instead of hiding one another's numbers. */
function spread(dt: number) {
  const l = [...tags.values()].sort((a, b) => b.y - a.y), put: { x: number; y: number }[] = [];
  for (const t of l) { let y = t.y; for (let i = 0; i < 3; i++) { const o = put.find(q => Math.abs(q.x - t.x) < 48 && Math.abs(q.y - y) < 17); if (!o) break; y = o.y - 17; } put.push({ x: t.x, y }); t.up += (t.y - y - t.up) * Math.min(1, dt * 10); t.el.style.transform = `translate(${t.x.toFixed(1)}px,${(t.y - t.up).toFixed(1)}px) translate(-50%,-100%)`; }
}
/** What the other one is up to: their face over the tile they are aiming at, or a bag over their head while they look through theirs. */
let peek: HTMLElement | null = null, peekKey = '';
function partner() {
  const w = G.world, m = G.mate, r = run(), u = r && m?.u ? r.units.find(q => q.id === m.u) : undefined, aim = !!r?.battle && r.battle.phase === 0 && !!u && u.owner !== G.you && !u.acted && !u.down && m!.x !== undefined, h_ = r && !r.battle && m?.w && !G.solo ? r.units.find(q => q.kind === 'hero' && q.owner !== G.you) : undefined;
  const k = aim ? `${u!.id}|${m!.x}|${m!.y}` : h_ ? h_.id + m!.w : ''; if (k !== peekKey) { peekKey = k; peek?.remove(); peek = null; if (k) root().append((peek = aim ? h('div.asoma', null, portrait(u!, 1)) : h('div.asoma.mira', null, m!.w === 'treat' ? h('i.palito') : icon(m!.w!, 24)))); }
  if (!peek) return; peek.style.visibility = h_ && says.has(h_.id) ? 'hidden' : ''; /* what they say comes first */ if (h_ && m!.w === 'treat') { const i = peek.firstElementChild as HTMLElement, v = Math.max(0, Math.min(100, m!.x || 0)); i.style.background = `rgb(${skin(v)})`; i.className = 'palito' + (m!.y ? ' dentro' : '') + (v > 84 ? ' arde' : ''); } const p = aim ? (() => { const v = w.wx3(m!.x!, m!.y!), on = r!.units.some(q => q !== u && !q.down && q.x === m!.x && q.y === m!.y); v.y += on ? 2.25 : 0.55; return w.screen(v); })() : w.unitScreen(h_!.id, 2.05); if (p) peek.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`;
}
/** The sign that somebody has hung up, over the head of their hero. */
let sign: HTMLElement | null = null, signKey = '';
function signs() {
  const o = 1 - G.you, b = G.solo ? undefined : G.s?.players[o]?.brb, u = b && run()?.units.find(q => q.kind === 'hero' && q.owner === o), d = b && story.together.brb.signs.find(q => q.k === b.k), m = b ? Math.max(0, Math.floor((Date.now() - b.at) / 60_000)) : 0, k = u && d ? `${u.id}|${b.k}|${m}` : '';
  if (k !== signKey) { signKey = k; sign?.remove(); sign = null; if (k) root().append((sign = h('div.cartel', null, d!.sign, m ? h('small', null, m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`) : null))); } if (!sign) return;
  const p = G.world.unitScreen(u!.id, run()!.battle ? 2.5 : 2.05); sign.style.visibility = !p || says.has(u!.id) || document.body.classList.contains('posando') ? 'hidden' : ''; if (p) sign.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`;
}
/** Runs once per frame: keeps every label glued to its unit. */
export function updateTags(dt: number) {
  const w = G.world, W = w.el.clientWidth, live = new Set<string>();
  for (const v of w.units.values()) { if (v.npc || v.dead || (v.u as Unit).down) continue; live.add(v.id); let t = tags.get(v.id); if (!t) { const bar = h('i'), lag = h('b'), num = h('span'), st = h('div.st'); t = { el: h('div.tag', null, st, h('div.vida', null, lag, bar), num), bar, lag, num, st, key: '', ghost: 0, x: 0, y: 0, up: 0 }; tags.set(v.id, t); root().append(t.el); } draw(v, t); const p = w.unitScreen(v.id, v.big > 1.3 ? 1.95 : 1.82)!; t.x = p.x; t.y = p.y; }
  partner(); signs(); spread(dt); for (const [k, t] of tags) if (!live.has(k)) { t.el.remove(); tags.delete(k); }
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; const p = f.id && w.units.has(f.id) ? w.unitScreen(f.id, f.up) : f.p ? w.screen(w.wx3(f.p.x, f.p.y).setY(w.wx3(f.p.x, f.p.y).y + f.up)) : null; if (f.t > f.d || !p) { f.el.remove(); floats.splice(i, 1); continue; } if (f.t >= 0) { f.el.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y - f.slot * 22 - 26 * Math.min(1, f.t * 3) ** 0.5).toFixed(1)}px) translate(-50%,-50%)`; f.el.style.opacity = String(Math.min(1, (f.d - f.t) * 4)); } }
  const J = says.size ? document.getElementById('jefe')!.getBoundingClientRect() : null;
  const put: { l: number; r: number; t: number; b: number }[] = [];
  for (const [k, s] of says) { s.t -= dt; const who = w.units.get(k), p = w.unitScreen(k, who && who.big > 1.3 && !who.nap ? who.big * 1.6 : 2.05); if (s.t <= 0 || !p) { s.el.remove(); says.delete(k); continue; } const bw = s.el.offsetWidth / 2 + (W < 700 ? 66 : w.el.clientHeight < 500 ? 118 : 6),  x = Math.max(bw, Math.min(W - bw, p.x)); const w2 = s.el.offsetWidth / 2, hh = s.el.offsetHeight, top = hh + (J?.height && x + w2 > J.left && x - w2 < J.right ? J.bottom + 12 : 58); let y = Math.max(top, p.y);
    for (let k = 0; k < 2; k++) for (const q of put) if (x - w2 < q.r && x + w2 > q.l && y - hh < q.b && y > q.t) y = q.t - 12 >= top ? q.t - 12 : q.b + hh + 12; /* nobody talks over anybody else */
    put.push({ l: x - w2, r: x + w2, t: y - hh, b: y }); s.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; s.el.style.setProperty('--px', (p.x - x).toFixed(0) + 'px'); }
}
export function floatText(id: string, text: string, cls = '', color?: string) {
  const v = G.world.units.get(id), el = h('div.flota.' + (cls || 'n'), { style: color ? `color:${color}` : '' }, h('span', null, text)); root().append(el); const near = floats.filter(f => f.t < 0.55 && (f.id === id || (cls === 'texto' && v && f.p && f.el.classList.contains('texto') && Math.abs(f.p.x - v.x) + Math.abs(f.p.y - v.y) < 3))); /* two people levelling up side by side would write over each other */ el.style.opacity = '0';
  floats.push({ el, id, p: v ? { x: v.x, y: v.y } : undefined, t: 0, d: cls === 'nombre' ? 1 : cls === 'dano' || cls === 'crit' ? 0.95 : 1.35, slot: near.length ? Math.max(...near.map(f => f.slot)) + (cls === 'texto' ? 2 : 1) : 0, up: NUM.has(cls) || near.length ? 2.05 : 1.6 });
}
const NUM = new Set(['dano', 'crit', 'cura']); // numbers pop over the life bar instead of on top of it
export function say(id: string, text: string) { says.get(id)?.el.remove(); const el = h('div.globo', { style: 'transform:translate(-999px,0)', onclick: () => { const s = says.get(id); if (s) s.t = 0; } }, text); root().append(el); says.set(id, { el, t: 2.4 + text.length * 0.055 }); }
export const hush = () => { says.forEach(s => s.el.remove()); says.clear(); };
export function emoteFx(id: string, k: string) { const e = h('div.flota.emo', null, icon(k === 'fuego' ? 'fire' : k, 38)); root().append(e); const pose = document.body.classList.contains('posando'); if (pose) floats.forEach(f => { if (f.id === id && f.el.classList.contains('emo')) f.t = f.d; }); floats.push({ el: e, id, t: 0, d: pose ? 5 : 2, slot: 0, up: 1.6 }); }
/** The gestures in the air right now, for a picture. */
export const gestures = () => floats.filter(f => f.id && f.t < f.d && f.el.classList.contains('emo')).map(f => ({ id: f.id!, img: f.el.querySelector('img')! }));
export const clearTags = () => { tags.forEach(t => t.el.remove()); tags.clear(); peek?.remove(); peek = null; peekKey = ''; sign?.remove(); sign = null; signKey = ''; floats.splice(0).forEach(f => f.el.remove()); says.forEach(s => s.el.remove()); says.clear(); };
export const maxOf = (u: Unit) => (u.look || u.gear ? maxHp(u) : 1);
export { mine };
