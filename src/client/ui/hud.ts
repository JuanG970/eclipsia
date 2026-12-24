import story from '../../shared/content/story.json';
import { alive, brink, MARKS, ROUGH, maxHp, maxMp, skillOf, SPARK } from '../../shared/combat';
import { CHALLENGES, CONDS, DARES, ITEMS, SETS } from '../../shared/content';
import { at, BREAKABLE, DIRS } from '../../shared/grid';
import { detour } from '../../shared/mapgen';
import type { Pt, Unit } from '../../shared/types';
import { G, hero, mine, online, present, run, unit } from '../game/app';
import { sfx } from '../audio';
import { soreOf } from '../../shared/ai';
import { moodOf } from '../../shared/content/bosses';
import { B, Row } from '../game/battle';
import { X } from '../game/explore';
import { add, h, icon, wait4tap, wins } from './dom';
import { cineOpen, toast } from './show';
import { cameraButton } from './photo';
import { bar, face, itemTip, market, novice, moveName, other, skillTip, unitCard, who } from './bits';
export const act: { sheet: (id?: string) => void; map: () => void; chat: () => void; menu: () => void; shop: () => void; smith: () => void; picks: () => void; help: () => void; hearth: () => void } = {} as any;
const $i = (id: string) => document.getElementById(id)!;
const btn = (ic: string, label: string, f: () => void, o: { cls?: string; tip?: any; dis?: boolean; sub?: string | number; k?: string; on?: boolean } = {}) => h('button.accion.' + (o.cls || 'n') + (o.on ? '.on' : ''), { onclick: f, disabled: o.dis, tip: o.tip, 'data-k': o.k || label, 'aria-label': label, 'aria-pressed': o.on ? 'true' : undefined }, icon(ic, 30), h('span', null, label), o.sub !== undefined ? h('i', null, o.sub) : null);
const big = (label: string, f: () => void, cls = 'oro', ic?: string) => h('button.boton.' + cls, { onclick: f, 'data-k': label }, ic ? icon(ic, 22) : null, label);

export function objective(): string { const b = run()?.battle; if (!b) return ''; const o = b.obj, r = run()!; return o.k === 'rout' ? `Defeat everyone (${r.units.filter(u => u.team === 1).length})` : o.k === 'boss' ? 'Defeat the guardian' : o.k === 'survive' ? `Hold out: turn ${Math.min(b.turn, o.turns)} of ${o.turns}` : o.k === 'seals' ? `Seals left: ${r.scene.map.tiles.filter(t => t.o === 'seal').length}` : 'Reach the exit'; }

export function drawHud() {
  if (wait4tap('hud', drawHud)) return;
  const r = run(), hud = $i('hud'); hud.hidden = !r; if (!r || !G.s) return; const b = r.battle;
  // ───────── top ─────────
  const pend = r.pending.filter(p => p.player === G.you || G.solo || !present(p.player)).length, top = $i('arriba'); top.replaceChildren();
  add(top, [h('div.meta1', null, b ? h('button.obj', { onclick: () => act.map(), tip: () => battleTip() }, h('b' + (objective().length > 14 ? '.largo' : ''), null, objective()), h('small', null, `Turn ${b.turn}`, b.cond ? [' · ', icon(CONDS[b.cond].icon, 16), ' ' + CONDS[b.cond].name] : null)) : h('button.obj', { onclick: () => act.map() }, h('b' + (r.scene.name.length > 15 ? '.largo' : ''), null, r.scene.name), h('small', null, icon('coin', 16), ` ${r.gold}`, r.place === 'refuge' ? ' · Refuge' : ''))),
    h('div.menu1', null, pend ? h('button.redondo.pulso', { onclick: act.picks, 'aria-label': 'Choices to make' }, icon('star', 26), h('i', null, pend)) : null, h('button.redondo', { onclick: () => act.sheet(), 'aria-label': 'Gear and characters', tip: 'Gear (I)' }, icon('bag', 26)), h('button.redondo', { onclick: act.map, 'aria-label': 'Map', tip: 'Map (M)' }, icon('map', 26)), G.solo ? null : h('button.redondo#bchat', { onclick: act.chat, 'aria-label': 'Messages', tip: 'Messages (Enter)' }, icon('chat', 26)), h('button.redondo', { onclick: act.menu, 'aria-label': 'Menu', tip: 'Menu (Esc)' }, icon('settings', 26)))]);
  // ───────── party ─────────
  const pa = $i('grupo'); pa.replaceChildren(...[...r.units.filter(u => u.team === 0)].sort((a, c) => (a.owner === G.you ? 0 : 1) - (c.owner === G.you ? 0 : 1)).map(u => chip(u, !!b)), ...(b ? [gauge()] : []));
  // ───────── side ─────────
  const w = G.world; $i('lado').replaceChildren(...([h('button.redondo', { onclick: () => w.rotate(1), 'aria-label': 'Turn the camera', tip: 'Turn (Q / R)' }, icon('rotate', 24)), b ? h('button.redondo' + (B.danger ? '.on' : ''), { onclick: () => { B.danger = !B.danger; B.draw(); }, 'aria-label': 'Danger zone', tip: 'Where enemies can attack (X)' }, icon('danger', 24)) : h('button.redondo', { onclick: () => { const u = r.units.find(q => q.kind === 'hero' && q.owner === G.you); if (u) w.lookAt(u.x, u.y); w.zoomT = w.fitZoom(); }, 'aria-label': 'Center', tip: 'Center' }, icon('eye', 24)), b ? null : h('button.redondo', { onclick: () => G.send({ a: 'snow' }), 'aria-label': 'Throw a snowball', tip: 'Snowball', 'data-k': 'snow' }, icon('snow', 26)), b ? null : cameraButton()].filter(Boolean) as HTMLElement[]));
  const bt = $i('abajo'); const nw = b ? battleBar() : exploreBar(); bt.replaceChildren(...nw.filter(Boolean) as HTMLElement[]);
}
/** What the two of them have built up by helping each other. */
const gauge = () => { const n = run()!.spark || 0, both = G.solo || [0, 1].every(i => run()!.units.some(u => u.team === 0 && u.owner === i && alive(u))), full = n >= SPARK && both; return h('button.chispa' + (full ? '.llena' : ''), { 'aria-label': `Together, ${n} of ${SPARK}`, onclick: () => toast(!both ? 'It takes two on their feet. Get up first' : full ? 'You’re in step! Pick someone who hasn’t acted and look for the golden button' : 'Duets, passes, tosses, pushes and helping each other up fill this. When it’s full, two of you can strike as one', 'link') }, icon('link', 20), h('span', null, h('i', { style: `width:${n}%` })), full ? h('b', null, 'Together!') : null); };
const battleTip = () => { const b = run()?.battle; if (!b) return null; return h('div.ficha', null, h('b', null, objective()), b.cond ? h('p', null, icon(CONDS[b.cond].icon, 18), ` ${CONDS[b.cond].name}. ${CONDS[b.cond].desc}`) : null, b.challenge ? h('p', null, icon('star', 18), ` Challenge “${CHALLENGES[b.challenge.id].name}”: ${CHALLENGES[b.challenge.id].desc}`) : null); };
/** The dare somebody is carrying around, in sight of both. */
const dareChip = (p: number) => { const q = run()!.dares?.find(z => z.to === p && !z.end), d = q && DARES[q.id]; return d ? h('i.reto', { tip: d.desc }, icon(d.icon, 15), d.n ? `${Math.min(d.n, Math.max(0, (run()!.stats.by?.[p]?.[d.k] || 0) - q!.at))}/${d.n}` : '') : null; };
function chip(u: Unit, fight: boolean) { return Object.assign(chip_(u, fight), { id: 'chip-' + u.id }); }
function chip_(u: Unit, fight: boolean) { const mx = maxHp(u), mm = maxMp(u), away = !G.solo && !online(u.owner); return h('button.chip' + (u.owner === G.you ? '.mio' : '.suyo') + (fight && u.acted ? '.hecho' : '') + (u.down ? '.caido' : '') + (B.sel === u.id ? '.sel' : ''), { onclick: () => { if (fight) { if (mine(u) && alive(u) && !u.acted && B.open) B.select(u.id); else B.inspect(u); } else act.sheet(u.id); }, 'aria-label': `${u.name}, ${u.hp} of ${mx} health` }, face(u), u.kind === 'hero' && !G.solo ? dareChip(u.owner) : null, h('div.datos', null, h('b', null, u.name), bar(u.hp, mx, 'hp' + (u.hp < mx * 0.35 ? '.baja' : '')), mm ? bar(u.mp, mm, 'mp') : null), fight && u.acted && !u.down ? icon('check', 18, 'ok') : null, u.down ? icon('heal', 18, 'ok') : null, away && u.kind === 'hero' ? h('i.zz', { tip: `${who(u.owner)} is away. You can move their units` }, 'z') : G.s!.players[u.owner]?.resting && u.kind === 'hero' ? h('i.zz', null, '♨') : null); }

function battleBar(): (HTMLElement | null)[] {
  const r = run()!, b = r.battle!, u = B.me, L = unit(B.look); const card = L ? h('div.panel.info', null, h('button.cerrar', { onclick: () => B.inspect(null), 'aria-label': 'Close' }, icon('close', 18)), unitCard(L, L.team && b.phase === 0 ? fears(L) : null)) : null;
  if (b.phase === 1 || !B.ready) return [card]; const say = !B.aim && !B.going && !B.mode && G.ask ? answers(G.ask) : null;
  if (B.aim) return [forecastCard(), h('div.fila', null, big('Back', () => B.cancel(), 'gris'), big(B.aim.kind === 'toss' ? 'Toss!' : B.aim.kind === 'use' ? B.aim.label : B.aim.skill && B.aim.skill.kind !== 'attack' ? 'Use' : B.aim.kind === 'item' ? 'Use' : 'Attack', () => B.confirm(), friendly() ? 'rojo' : 'oro', B.aim.kind === 'toss' ? 'toss' : B.aim.kind === 'use' ? 'hand' : B.aim.skill?.icon || 'check'))];
  if (B.going) return [h('div.fila', null, big('Back', () => B.cancel(), 'gris'), big('Move here', () => B.confirm(), 'oro', 'stat_mov'))];
  const left = B.todo();
  if (!u) { if (!left.length) { const w = G.s!.players.map((_, i) => i).filter(i => i !== G.you && online(i) && r.units.some(q => q.team === 0 && q.owner === i && alive(q) && !q.acted)); return [card, say, h('div.nota', null, w.length ? thinking(w[0]) : '…'), w.length ? play() : null]; } return [card, say, h('div.fila', null, big(`Pick ${left[0].name}`, () => B.select(left[0].id), 'n'), endBtn(left.length))]; }
  if (B.mode === 'toss') { const t = unit(B.tossed); return [h('div.nota', null, B.targets.length ? `Where should ${t?.name} land? Walls don’t matter, and whoever they land next to gets shoved.` : 'There’s no room to land anywhere near.'), h('div.fila', null, big('Back', () => B.cancel(), 'gris'), ...B.tossable().filter(q => q.id !== B.tossed).map(q => big(q.name, () => B.startToss(q.id), 'n')))]; }
  if (B.mode === 'face') return [h('div.nota', null, `Which way should ${u.name} face? Hits from behind hurt more.`), h('div.fila', null, big('Back', () => B.cancel(), 'gris'), big('This way is fine', () => B.wait(B.best ?? u.f), 'oro', 'check'))];
  if (B.mode === 'bolsa') { const use = r.bag.filter(i => ITEMS[i.id].kind === 'use'), g = new Map<string, typeof use>(); use.forEach(i => g.set(i.id, [...(g.get(i.id) || []), i])); return [h('div.panel.bolsa', null, use.length ? [...g.values()].map(l => btn(ITEMS[l[0].id].icon, ITEMS[l[0].id].name, () => B.setMode('item', l[0]), { sub: '×' + l.length, tip: () => itemTip(l[0]), k: l[0].id })) : h('p', null, 'No items left to use.')), h('div.fila', null, big('Back', () => B.cancel(), 'gris'))]; }
  const at = skillOf(u, 'attack')!, duo = B.pairs().map(({ by, sk }) => h('button.duo' + (B.mode === sk.id ? '.on' : ''), { onclick: () => B.setMode(sk.id), tip: () => skillTip(u, sk.id), 'data-k': sk.id, 'aria-label': `${moveName(sk.id)}, with ${by.name}` }, icon(sk.icon, 26), h('span', null, h('b', null, moveName(sk.id)), h('small', null, `with ${by.name}`)), face(by, 1))), act1 = [btn(u.gear.weapon ? ITEMS[u.gear.weapon.id].icon : 'sword', 'Attack', () => B.setMode('attack'), { tip: () => skillTip(u, 'attack'), on: B.mode === 'attack', k: 'attack' }), ...u.skills.map((id, i) => { const s = skillOf(u, id)!; return btn(s.icon, s.name, () => B.setMode(id), { sub: s.mp || undefined, dis: u.mp < s.mp, tip: () => skillTip(u, id), on: B.mode === id, k: id, cls: 'habi' }); }), btn('bag', 'Item', () => B.setMode('bolsa'), { k: 'bolsa', dis: !r.bag.some(i => ITEMS[i.id].kind === 'use') })]; void at;
  const near = DIRS.map(d => ({ x: u.x + d.x, y: u.y + d.y })).map(p => ({ p, l: B.usable(p) })).find(q => q.l), info = B.mode && B.mode !== 'attack' ? skillOf(u, B.mode) : null;
  return [card, card ? null : say, h('div.panel.orden', null, h('div.quien', null, h('b', null, u.name), h('div.linea', null, bar(u.hp, maxHp(u), 'hp'), h('span', null, `${u.hp}/${maxHp(u)}`)), h('div.linea', null, bar(u.mp, maxMp(u) || 1, 'mp'), h('span', null, `${u.mp}/${maxMp(u)}`)), left.length > 1 ? h('button.mini', { onclick: () => B.next(), 'aria-label': 'Next' }, 'Next ›') : null), info ? h('p.desc', null, info.desc) : null, duo.length ? h('div.duos', null, duo) : null, h('div.acciones', null, act1)), h('div.fila', null, u.prev ? big('Undo', () => B.undo(), 'gris', 'undo') : endBtn(left.length), near ? big(near.l!, () => B.planUse(near.p), 'n', 'hand') : B.tossable().length ? big('Toss', () => B.startToss(), 'n', 'toss') : null, big('Wait', () => B.rest(), 'n', 'wait'))];
}
/** What an enemy could do to each of ours on its next turn. */
function fears(e: Unit): HTMLElement {
  const l = B.dread(e);
  return l.length ? h('ul.temor', null, h('li.tit', null, 'Next turn it could hit'), l.map(q => h('li', null, face(q.u, 1), h('b', null, q.u.name), h('span', null, h('strong', null, q.dmg), q.hits > 1 ? ` ×${q.hits}` : '', ` of ${q.u.hp}`), h('span', null, `${Math.round(q.hit)}%`), q.dmg * q.hits >= q.u.hp + (q.u.st.find(s => s.id === 'shield')?.p || 0) ? icon('danger', 18, 'mal') : null))) : h('p.desc', null, 'It can’t reach anybody next turn.');
}
/** The guardian's own bar, across the top. Runs every frame, so it follows each blow instead of the end of the turn. */
let bossKey = '';
export function bossBar() {
  const el = $i('jefe'), b = run()?.battle, v = b?.kind === 'boss' ? [...G.world.units.values()].find(q => q.team === 1 && (q.u as Unit).boss && !q.dead) : undefined, on = b?.spots?.filter(p => run()!.units.some(u => u.team === 0 && alive(u) && u.x === p.x && u.y === p.y)).length || 0, held = b?.hold && run()!.units.find(u => u.id === b.hold!.u), tele = v && b ? (b.spots ? `${story.together.lights.label}: ${on} of ${b.spots.length}` : held ? `${story.together.hold.label} ${held.name} (${b.hold!.dmg})` : [...new Set(b.tele.filter(t => t.by === v.id).map(t => t.name))].join(' and ')) : '', bu = v?.u as Unit | undefined, sore = bu && soreOf(B.ctx(), bu), mood = bu && moodOf(bu) ? (sore ? `${moodOf(bu).name} of ${sore.name}` : moodOf(bu).name) : '', sh = bu?.st.find(s => s.id === 'shield')?.p || 0, k = v ? [v.id, v.hpShown, v.maxShown, tele, mood, sh].join('|') : ''; if (k === bossKey) return;
  const first = !bossKey; bossKey = k; el.hidden = !k; if (!v) { el.replaceChildren(); return; } const pc = `${Math.max(0, (v.hpShown / v.maxShown) * 100)}%`;
  if (first || !el.childElementCount || el.dataset.id !== v.id) { el.dataset.id = v.id; el.replaceChildren(h('b', null, v.u.name.split(',')[0], ' ', h('span')), h('div.vidaj', null, h('b', { style: `width:${pc}` }), h('i', { style: `width:${pc}` }), MARKS.map(m => h('u', { style: `left:${m * 100}%` }))), h('small')); }
  el.querySelector('b > span')!.replaceChildren(String(Math.max(0, v.hpShown)), ...(sh ? [h('em', null, `+${sh}`)] : [])); const bars = el.children[1].children; (bars[0] as HTMLElement).style.width = (bars[1] as HTMLElement).style.width = pc; el.lastElementChild!.replaceChildren(...(mood ? [h('em', null, mood)] : []), ...(tele ? (b!.spots || held ? [icon(held ? 'danger' : 'star', 16), ' ' + tele] : [icon('danger', 16), ` Next: ${tele}`]) : []));
}
/** What the other one is doing with their turn, in words. */
function thinking(p: number): string {
  const m = G.mate, u = unit(m?.u); if (!u || u.owner !== p || u.acted) return `Waiting for ${who(p)}`; const n = who(p), self = u.name === n; if (m!.x === undefined) return self ? `${n} is thinking` : `${n} is thinking with ${u.name}`; const t = run()!.units.find(q => q.x === m!.x && q.y === m!.y);
  return !t ? `${n} is about to move${self ? '' : ' ' + u.name}` : t === u ? `${n} is getting ready for something` : t.team ? (self ? `${n} is looking hard at ${t.name.split(',')[0]}` : `${n} has ${u.name} looking hard at ${t.name.split(',')[0]}`) : `${n} is planning something with ${t.owner === G.you && t.kind === 'hero' ? 'you' : t.name}`;
}
/** One cheer per fight is worth something: it spurs on whoever is still to act. */
const canCheer = () => !!run()?.battle && !run()!.battle!.cheered?.includes(G.you);
/** Something to do with your hands while the other one thinks. */
const play = () => h('div.fila.juego', null, btn('snow', 'Snowball', () => G.send({ a: 'snow' }), { k: 'snow' }), btn('star', 'Cheer', () => G.send({ a: 'emote', k: 'star' }), { k: 'cheer', sub: canCheer() ? '+15 hit' : undefined, cls: canCheer() ? 'habi.pulso' : 'n' }), hero()?.down ? btn('ping', 'Help!', () => G.send({ a: 'emote', k: 'help' }), { k: 'help', cls: 'habi' }) : btn('clock', 'Hurry!', () => G.send({ a: 'emote', k: 'clock' }), { k: 'hurry' }));
/** A present waiting for you, once there is a fire to open it by. */
const present_ = () => { const r = run()!, g = r.gifts?.find(q => q.to === G.you), here_ = r.place === 'refuge' ? 'refuge' + r.area : r.area + '/' + r.room; return !g ? null : g.at !== here_ && (r.place === 'refuge' || r.scene.kind === 'camp') ? btn('gift', 'Open present', () => { G.send({ a: 'unwrap', id: g.id }); sfx('cofre'); }, { cls: 'habi.pulso', k: 'gift' }) : btn('gift', 'Shake it', () => G.send({ a: 'shake', id: g.id }), { k: 'shake', tip: `A present from ${who(g.from)}. You can open it at the next fire` }); };
let sure = 0; // outside the button, because anything the partner does redraws it
const endBtn = (n: number) => { const ask = n > 0 && Date.now() < sure; return h('button.boton.' + (ask ? 'rojo' : 'gris'), { onclick: () => { if (n && Date.now() >= sure) { sure = Date.now() + 2600; drawHud(); setTimeout(() => { if (Date.now() >= sure && run()?.battle) drawHud(); }, 2650); return; } sure = 0; B.end(); }, 'data-k': 'fin' }, icon('end', 22), h('span', null, ask ? `Sure? ${n} left` : 'End turn')); };

/** What breaking something does: barrels and crystals burst over whoever is close, the attacker's new spot included. */
function breaking(a: NonNullable<typeof B.aim>, u: Unit): { text: string; own: boolean } {
  const t = at(run()!.scene.map, a.x, a.y), last = (t?.ohp ?? BREAKABLE[t?.o as keyof typeof BREAKABLE] ?? 1) <= 1; if (!last) return { text: 'It takes one more hit to break.', own: false };
  if (t?.o === 'crate') return { text: 'There may be something inside.', own: false }; if (t?.o !== 'barrel' && t?.o !== 'crystal') return { text: 'Clears the way.', own: false };
  const n = Math.round(7 * ROUGH[run()!.area]), hit = run()!.units.filter(q => { if (!alive(q)) return false; const p = q === u ? a.stand : q, dx = Math.abs(p.x - a.x), dy = Math.abs(p.y - a.y); return t.o === 'barrel' ? dx + dy <= 1 : Math.max(dx, dy) <= 1; });
  return { text: `${t.o === 'barrel' ? 'It explodes' : 'It bursts'}: ${n} ${t.o === 'barrel' ? 'fire damage and burning' : 'light damage'} to everyone next to it${n > 7 ? ', 7 to your own side' : ''}. ${hit.length ? `Right now: ${hit.map(q => q.name.split(',')[0]).join(', ')}.` : 'Nobody is close enough.'}`, own: hit.some(q => q.team === 0) };
}
/** Standing in water is rarely what anyone wants. */
/** Would this order hurt somebody of the party? */
const friendly = () => { const a = B.aim!, u = B.me; return !!u && (a.rows.some(w => w.u.team === u.team && !!w.f) || (!a.rows.length && a.label.startsWith('Break') && breaking(a, u).own)); };
const wetEnd = (a: NonNullable<typeof B.aim>, u: Unit) => (at(run()!.scene.map, a.stand.x, a.stand.y)?.t === 'water' && (a.stand.x !== u.x || a.stand.y !== u.y) ? h('span.mal', null, 'Ends in water: lightning ×2') : null);
/** Exact numbers of the planned action, with both life bars as they would end. */
function forecastCard(): HTMLElement {
  const a = B.aim!, u = B.me!; if (a.kind === 'use') return h('div.nota', null, a.label); if (a.kind === 'toss') return h('div.nota', null, B.tossText()); const f0 = a.rows[0]?.f, moved = a.stand.x !== u.x || a.stand.y !== u.y; const adv = (n: number) => (n > 0 ? h('em.sube', { tip: 'Your weapon type beats theirs' }, '▲') : n < 0 ? h('em.baja', { tip: 'Their weapon type beats yours' }, '▼') : null);
  if (a.rows.length === 1 && f0) {
    const t = a.rows[0].u, c = f0.counter, sh = t.st.find(s => s.id === 'shield')?.p || 0, half = brink(t, run()!.battle?.turn), dealt = f0.dmg * f0.hits + (f0.pincer?.dmg || 0) + (f0.shove || 0), hp2 = Math.max(half, t.hp - Math.max(0, dealt - sh)), held = !!half && t.hp - dealt + sh < half, my2 = Math.max(0, u.hp - (c?.dmg || 0)), tm = t.team ? Math.max(t.base.hp, t.hp) : maxHp(t);
    const line = (l: string, x: any, y: any) => h('tr', null, h('td', null, x), h('th', null, l), h('td', null, y));
    return h('div.panel.pron', null, h('div.duelo', null, h('div.lado', null, face(u), h('div', null, h('b', null, u.name), bar(u.hp, maxHp(u), 'hp', my2), h('small', null, c ? `${u.hp} → ${my2}` : `${u.hp}`))), h('div.lado.der', null, h('div', null, h('b', null, t.name.split(',')[0]), bar(t.hp, tm, 'hp', hp2), h('small', null, `${t.hp} → ${hp2}`)), face(t))),
      h('table', null, line('Damage', [h('strong', null, f0.dmg), f0.hits > 1 ? ` ×${f0.hits}` : '', adv(f0.adv)], c ? h('strong', null, c.dmg) : '—'), line('Hit', `${Math.round(f0.hit)}%`, c ? `${Math.round(c.hit)}%` : '—'), line('Crit', `${Math.round(f0.crit)}%`, c ? `${Math.round(c.crit)}%` : '—')),
      h('div.notas', null, h('span.nom', null, a.label), t.team === u.team ? h('span.mal', null, 'Hits your own side') : null, a.skill!.special === 'blink' && f0.side !== 'back' && !t.boss ? h('span.mal', null, 'No room behind: lands at the side') : null, f0.lethal ? h('span.oro', null, f0.hit >= 99.5 ? 'Defeats them' : 'Defeats them if it hits') : null, !c && !f0.lethal && a.skill!.shape === 'single' ? h('span.bien', null, 'Can’t hit back') : null, sh ? h('span', null, `Shield takes ${Math.min(sh, dealt)}`) : null, held ? h('span.oro', null, 'Its light holds there until next turn') : null, f0.notes.map(n => h('span', null, n)), wetEnd(a, u), f0.push ? h('span.oro', null, f0.push) : null, f0.pincer ? h('span.bien', null, `${f0.pincer.duet ? 'Duet' : 'Pincer'} +${f0.pincer.dmg}`) : null), a.stands.length > 1 ? h('small.pista', null, 'Tap another blue tile to attack from there') : null);
  }
  const row = (w: Row) => h('li' + (w.u.team === u.team && w.f ? '.amigo' : ''), null, face(w.u, 1), h('b', null, w.u.name), w.f ? [h('span', null, h('strong', null, w.f.dmg), w.f.hits > 1 ? `×${w.f.hits}` : '', ' damage'), h('span', null, `${Math.round(w.f.hit)}%`), w.f.lethal ? h('span.oro', null, w.f.hit >= 99.5 ? 'falls' : 'falls if hit') : w.zap ? h('span', null, 'in the water') : w.f.push ? h('span.oro', null, w.f.push) : h('span')] : [h('span', null, w.heal !== undefined ? h('strong.cura', null, `+${w.heal}`) : '', w.text ? ' ' + w.text : '')]);
  const br = !a.rows.length && a.label.startsWith('Break') ? breaking(a, u) : null;
  return h('div.panel.pron', null, h('div.notas', null, h('span.nom', null, a.label), moved ? h('span', null, 'Moves first') : null, wetEnd(a, u), br?.own || a.rows.some(w => w.u.team === u.team && w.f) ? h('span.mal', null, 'Hits your own side') : null), a.rows.length ? h('ul.varios', null, a.rows.map(row), a.skill && a.skill.kind !== 'attack' && a.rows.every(w => w.text) ? h('li.pista', null, a.skill.desc) : null) : h('p.desc', null, br ? br.text : a.skill?.desc || ITEMS[a.item!.id].desc));
}
/** Buttons around someone who is about to choose where to look. */
export function facePad() {
  const el = $i('mirar'), u = B.me; if (!u || B.mode !== 'face' || !B.open) { if (el.childElementCount) el.replaceChildren(); return; } const w = G.world, c = w.screen(w.wx3(u.x, u.y)); if (!el.childElementCount) el.append(...DIRS.map((_, i) => h('button.flecha', { onclick: () => B.wait(i), 'aria-label': 'Face this way' }, h('span'))));
  DIRS.forEach((d, i) => { const p = w.wx3(u.x, u.y); p.x += d.x; p.z += d.y; const s = w.screen(p), dx = s.x - c.x, dy = s.y - c.y, n = Math.hypot(dx, dy) || 1, k = Math.max(1, 54 / n) * 1.12, b = el.children[i] as HTMLElement; b.style.transform = `translate(${c.x + dx * k}px,${c.y + dy * k - 14}px) translate(-50%,-50%)`; (b.firstChild as HTMLElement).style.transform = `rotate(${Math.atan2(dy, dx) + Math.PI / 2}rad)`; b.classList.toggle('on', (B.best ?? u.f) === i); });
}

/** The partner's phone is locked: everything they have a say in waits for them, unless the one who is here prefers to go on. */
export const away = () => (G.solo || online(other()) || !present(other()) ? null : big(`${who(other())} is away. Go on without them`, () => G.send({ a: 'without' }), 'n'));
/** A chance to say something about what has just happened. Nobody waits for it, and it goes away by itself. */
let waiting = 0;
function answers(q: NonNullable<typeof G.ask>): HTMLElement | null {
  const R = (story.together.replies as Record<string, { title: string; options: { text: string }[] }>)[q.k], now = Date.now(), him = hero(other()); if (!R || (!q.until && now - q.at > 90000)) return null; if (!q.until && (cineOpen() || wins.length)) { clearTimeout(waiting); waiting = window.setTimeout(drawHud, 600); return null; } /* the clock only starts once they can see it */ if (!q.until) { q.until = now + 14000; setTimeout(() => { if (G.ask === q) { G.ask = null; drawHud(); } }, 14100); } if (now > q.until) return null;
  return h('div.panel.viaje.dime', null, h('div.de', null, him ? face(him, 2) : null, h('div', null, h('b', null, R.title.replace('{who}', who(other()))), q.text ? h('p', null, q.text) : null)), h('div.fila', null, R.options.map((o, i) => big(o.text, () => { G.ask = null; G.send({ a: 'reply', v: i }); drawHud(); }, 'n'))));
}
function exploreBar(): (HTMLElement | null)[] {
  const r = run()!, sc = r.scene, q = r.prompt, camp = sc.kind === 'camp' && sc.map.tiles.some(t => t.o === 'fire'); if (q?.duel) return []; if (q) { const v = q.votes[G.you]; if (q.kind !== 'travel' && q.kind !== 'depart') return [v ? h('div.nota', null, `You chose. Waiting for ${who(other())}`) : null, v ? away() : null]; return [h('div.panel.viaje', null, h('b', null, q.title), h('p', null, v ? `Waiting for ${who(other())}…` : `${who(q.by ?? other())} wants to go on. ${q.text}`), away(), h('div.fila', null, big(v ? 'Not yet' : 'One moment', () => G.send({ a: 'vote', id: q.id, opt: 'no' }), 'gris'), v ? null : big('Let’s go', () => G.send({ a: 'vote', id: q.id, opt: 'si' }), 'oro', 'check')))]; }
  const fl = r.floor, exits = sc.cleared ? sc.exits : [], lab = (to: string) => { const n = fl?.rooms.find(z => z.id === to); return !n ? { ic: to === 'depart' ? 'boots' : 'r_refuge', l: '' } : { ic: 'r_' + n.kind, l: n.visited ? 'visited' : (KIND[n.kind] || '') + (G.s!.meta.runs > 1 && detour(n) ? ' · detour' : '') }; };
  const hurt = r.units.some(u => u.team === 0 && u.hp < maxHp(u) * 0.5); void hurt; void SETS;
  const reply = G.ask && !q ? answers(G.ask) : null, owed = r.pending.some(p => p.player !== G.you) ? away() : null;
  return [owed, reply, h('div.fila.lugares', null, present_(), r.place === 'refuge' ? [btn('coin', 'Shop', act.shop), novice() ? null : btn('anvil', 'Forge', act.smith), btn('fire', 'Rest', act.hearth)] : market() ? [btn('coin', 'Shop', act.shop), btn('anvil', 'Forge', act.smith)] : null, camp ? btn('fire', 'Campfire', () => { const m = sc.map, i = m.tiles.findIndex(t => t.o === 'fire'), p = { x: i % m.w, y: Math.floor(i / m.w) }; X.approach(p, () => G.send({ a: 'use', ...p })); }) : null, exits.map(e => { const z = lab(e.to); return btn(z.ic, e.to === 'depart' ? 'Set out' : cap(e.label), () => X.exit(e.to), { sub: z.l || undefined, cls: 'salida', k: e.to, tip: e.to === 'depart' ? `Next stop: ${e.label}` : `Go ${e.label}` }); }))];
}
/** Little arrows at the edge of the screen for enemies that are out of the picture. */
export function edges() {
  const el = $i('bordes'), r = run(), w = G.world; if (!r?.battle || r.battle.phase !== 0 || !B.ready || document.body.classList.contains('hogar')) { if (el.childElementCount) el.replaceChildren(); return; }
  const W = w.el.clientWidth, H = w.el.clientHeight, R = $i('abajo').getBoundingClientRect(), side = R.left > W * 0.3, x1 = side ? R.left - 18 : W - 16, y1 = side ? H - 16 : Math.min(H - 16, R.top - 16), out: { x: number; y: number; a: number; u: Unit }[] = [];
  for (const u of r.units) { if (u.team !== 1) continue; const v = w.wx3(u.x, u.y); v.y += 0.6; const s = w.screen(v); if (s.x > 4 && s.x < x1 + 10 && s.y > 50 && s.y < y1 + 12) continue; const x = Math.max(74, Math.min(x1 - (side ? 0 : 50), s.x)), y = Math.max(132, Math.min(y1, s.y)); if (out.some(o => Math.hypot(o.x - x, o.y - y) < 34)) continue; out.push({ x, y, a: Math.atan2(s.y - y, s.x - x), u }); }
  while (el.childElementCount > out.length) el.lastChild!.remove(); while (el.childElementCount < out.length) el.append(h('button.borde', { 'aria-label': 'Show this enemy', onclick: (e: Event) => { const u = unit((e.currentTarget as HTMLElement).dataset.u!); if (u) w.lookAt(u.x, u.y); } }, h('i')));
  out.forEach((o, i) => { const e = el.children[i] as HTMLElement; e.dataset.u = o.u.id; e.style.transform = `translate(${Math.round(o.x)}px,${Math.round(o.y)}px) translate(-50%,-50%)`; (e.firstChild as HTMLElement).style.transform = `rotate(${o.a.toFixed(2)}rad)`; });
}
/** On a phone, the card with the numbers must not cover the people it talks about. */
let aimed = '';
export function showAim() {
  const a = B.aim, u = B.me, L = a ? undefined : unit(B.look), w = G.world, W = w.el.clientWidth, H = w.el.clientHeight, k = L ? 'look' + L.id : a && u ? [u.id, a.x, a.y, a.stand.x, a.stand.y, a.kind, a.skill?.id].join() : ''; if (k === aimed) return; aimed = k; if (!k || (W >= 900 && H >= 500)) return;
  const R = $i('abajo').getBoundingClientRect(), J = $i('jefe').getBoundingClientRect(), side = R.left > W * 0.3, l: Pt[] = L ? [L] : [a!.stand, ...a!.rows.map(q => q.u).filter(q => q !== u), { x: a!.x, y: a!.y }]; if (a?.land) l.push(a.land);
  w.reveal(l, { l: side ? 112 : 64, t: Math.max(62, J.height ? J.bottom + 4 : 0), r: side ? R.left - 8 : W - 58, b: side ? H - 14 : R.top - 8 });
}
export const KIND: Record<string, string> = { start: 'entrance', fight: 'fight', elite: 'tough fight', event: 'encounter', treasure: 'treasure', camp: 'campfire', boss: 'guardian', refuge: 'refuge', unknown: '?' };
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
