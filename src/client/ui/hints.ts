
import { weapon } from '../../shared/combat';
import { ITEMS } from '../../shared/content';
import { mindset, plain } from '../../shared/content/bosses';
import story from '../../shared/content/story.json';
import { detour } from '../../shared/mapgen';
import type { Unit } from '../../shared/types';
import { cfg, G, online, run, saveCfg } from '../game/app';
import { B } from '../game/battle';
import { h, icon, wins } from './dom';
import { moveName, novice, other, who } from './bits';
import { cineOpen } from './show';
/** Nothing of their own left to choose. */
const free = () => !run()!.pending.some(p => p.kind !== 'dare' && (p.player === G.you || G.solo));
/** The two of them, the first time they stand in the snow. */
const begin = () => !G.solo && online(other()) && novice() && run()!.place === 'refuge' && !run()!.prompt && free();
const boss = () => (run()!.battle?.kind === 'boss' ? run()!.units.find(u => (u as Unit).boss) : undefined), W = story.together.ways.hints;
const tells = (k: string) => !!run()!.battle?.tele.some(t => t.how === k);
/** One short tip at a time, the first time each thing matters. */
const T: [string, () => boolean, string | (() => string)][] = [
  ['bola', () => begin() && G.you === 0 && !cfg.seen.nieve, () => `${who(other())} isn’t looking, and there’s plenty of snow. The button is up on the right.`],
  ['revancha', () => begin() && Date.now() - G.hit < 30_000, () => `${who(other())} started it. The snow is up on the right.`],
  ['partir', () => run()!.place === 'refuge' && !run()!.battle && !run()!.prompt && free(), () => `Tap people and things to see what they do. When you’re ready, tap Set out.${G.solo ? '' : ' You only leave if you both agree.'}`],
  ['puertas', () => run()!.battle?.obj.k === 'survive' && !!run()!.battle!.coming && !!B.me && !B.aim, 'The lights are the ways in. Whoever ends the turn standing on one keeps the next ones out.'],
  ['cruzar', () => run()!.battle?.obj.k === 'escape' && !!B.me && !B.aim, () => `Get everybody who’s still standing onto the glowing tiles, and it’s over. You don’t have to beat anyone, but more of them keep coming from behind.`],
  ['sellos', () => run()!.battle?.obj.k === 'seals' && !!B.me, 'Tap a seal to close it. Your character will walk over and spend their turn on it.'],
  ['mover', () => !!run()!.battle && !!B.me && !B.me.moved && !B.aim, 'Blue is where you can go. Tap an enemy to see what would happen: nothing is decided yet.'],
  ['flechas', () => !!B.aim && B.aim.rows.some(q => q.f?.adv), 'The ▲ arrow means your kind of weapon beats theirs. Blades beat reach, reach beats magic, and magic beats blades. A ▼ is the other way round.'],
  ['volver', () => !!run()!.battle && !!B.me?.prev, 'You’ve moved. Now you can attack, use a skill, wait, or undo the move.'],
  ['mirar', () => B.mode === 'face', 'Face the danger. You can’t hit back at attacks from behind.'],
  ['jefe1', () => !!B.me && !B.aim && run()!.battle?.hush === undefined && !!boss() && !boss()!.flags?.asleep && !!mindset(B.ctx(), boss()!), () => W.turns[G.solo ? 1 : 0]],
  ['jefe2', () => run()!.battle?.hush !== undefined && !!B.me && !B.aim, W.hush],
  ['jefe3', () => tells('near') && !!B.me && !B.aim, W.near],
  ['jefe4', () => tells('share') && !!B.me && !B.aim, W.share],
  ['jefe5', () => tells('scales') && !!B.me && !B.aim, W.scales],
  ['amenaza', () => !!run()!.battle?.tele.some(plain) && !run()!.battle!.hold, 'The orange tiles will be hit on the next enemy turn. Get out of there.'],
  ['espalda', () => run()!.battle?.kind === 'boss' && run()!.battle!.turn > 1 && !!B.me && !B.aim && !B.mode, 'You can’t get behind a guardian alone. With somebody on the opposite side, you both count as behind it.'],
  ['lanzar', () => !!run()!.battle && run()!.battle!.turn > 1 && !!B.me && !B.mode && !B.aim && B.tossable().length > 0, 'There’s a friend next to you. Toss throws them up to three tiles, over anything. It takes your turn, but they keep theirs.'],
  ['dueto', () => !!run()!.battle && !G.solo && !!B.me && !B.aim && !B.mode && !B.going && weapon(B.me).min <= 1 && B.duets(B.me).some(p => p.x !== B.me!.x || p.y !== B.me!.y), 'The other player is next to an enemy. Attack it from the tile that glows gold, on the opposite side, and you both hit at full strength. That’s a Duet.'],
  ['chispa', () => !!run()!.battle && !!B.me && !B.aim && !B.going && B.pairs().length > 0, () => `Together is ready: “${moveName(B.pairs()[0]?.sk.id || 'duo_ff')}” is something ${G.solo ? 'two of your people' : 'the two of you'} can only do together. It uses up one turn, and the gauge.`],
  ['tambalea', () => !!run()!.battle && !!B.me && !B.aim && run()!.units.some(e => e.team === 1 && !!e.flags?.off && (G.solo || e.flags.off !== G.you + 1)), () => `Somebody is off balance. Until the end of the turn, ${G.solo ? 'anybody' : 'you'} can hit them as if from behind, and they can’t hit back.`],
  ['caido', () => !!run()!.battle && run()!.units.some(u => u.team === 0 && u.down), 'Someone fell. Stand next to them and tap them to help them up. It takes the helper’s turn.'],
  ['abajo', () => !!run()!.battle && run()!.battle!.phase === 0 && !!run()!.units.find(u => u.kind === 'hero' && u.owner === G.you)?.down && !G.solo, 'You’re down, but not out. A snowball makes an enemy turn round to look at you, and then the others can hit it from behind.'],
  ['peligro', () => !!run()!.battle && run()!.battle!.turn === 2 && !!B.me, 'Tap an enemy to see who it could hit next turn, and how hard. The red triangle shows everything they can all reach.'],
  ['pesca', () => run()!.place === 'refuge' && !run()!.battle && (run()!.area > 0 || G.s!.meta.runs > 1), () => `There’s a fishing rod by the water in every refuge. Tap it${G.solo ? '.' : ' and see which of you lands the biggest one.'}`],
  ['regalo', () => !G.solo && run()!.place === 'refuge' && run()!.area > 0, 'You can wrap something from the bag as a present for the other player. It comes out better than it went in.'],
  ['salidas', () => run()!.place === 'dungeon' && run()!.scene.exits.some(e => { const n = run()!.floor?.rooms.find(z => z.id === e.to); return !!n && !n.visited && detour(n); }) && run()!.scene.cleared && !run()!.battle && free(), 'The golden button is the way on. A detour is a side room: a bit more loot, and then back here.'],
  ['conjunto', () => run()!.bag.filter(i => ITEMS[i.id]?.kind !== 'use').length > 1 && !run()!.battle && !run()!.prompt && run()!.scene.cleared, 'Check the bag. Glowing pieces are an upgrade for that character, and sets are worth far more together.'],
];
let shown = 0, cur: HTMLElement | null = null, still: () => boolean = () => true;
export function hints() { if (cur?.isConnected) { if (run() && still() && (cfg.seen.revancha || !begin() || Date.now() - G.hit > 30_000)) return; /* a snowball can't wait */ cur.remove(); } if (!cfg.hints || !run() || wins.length || cineOpen() || /posando|hogar|caido|ganado/.test(document.body.className)) return; /* nobody would see it */ const t = T.find(([k, f]) => !cfg.seen[k] && f()); if (!t) return; cfg.seen[t[0]] = 1; saveCfg(); shown = Date.now(); still = t[1]; const e = (cur = h('div.consejo', { role: 'status' }, icon('help', 26), h('span', null, typeof t[2] === 'string' ? t[2] : t[2]()), h('button.cerrar', { 'aria-label': 'Got it', onclick: () => e.remove() }, icon('close', 16)))); document.getElementById('avisos')!.append(e); setTimeout(() => e.remove(), 9000 + e.textContent!.length * 40); }
/** What the player does next is the best sign that they have read it. */
document.addEventListener('pointerup', () => { const e = cur, born = shown; if (e?.isConnected && Date.now() - born > 2500) setTimeout(() => e.remove(), 250); }, { capture: true, passive: true });
