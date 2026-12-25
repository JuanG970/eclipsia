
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
import { sight } from './photo';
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
  ['partir', () => run()!.place === 'refuge' && !run()!.battle && !run()!.prompt && free(), () => `Tap people and things. ${G.solo ? 'Set out when you’re ready.' : 'Set out when you’re both ready.'}`],
  ['puertas', () => run()!.battle?.obj.k === 'survive' && !!run()!.battle!.coming && !!B.me && !B.aim, 'Enemies come in at the glowing tiles. End the turn standing on one to block it.'],
  ['cruzar', () => run()!.battle?.obj.k === 'escape' && !!B.me && !B.aim, () => `${G.solo ? 'Get your hero' : 'Get both heroes'} onto the glowing tiles and you all escape. You don’t have to beat anyone, and more of them keep coming from behind.`],
  ['sellos', () => run()!.battle?.obj.k === 'seals' && !!B.me, 'The glowing crystals are the seals. Tap one: your character walks over and spends their turn closing it. As long as one is open, more of them climb out.'],
  ['tictac', () => !!run()!.battle?.hot?.u && run()!.battle!.phase === 0 && !B.aim, story.together.hot.tip],
  ['mover', () => !!run()!.battle && !!B.me && !B.me.moved && !B.aim, matchMedia('(pointer:fine)').matches ? 'Click blue to move, an enemy to attack. You can undo a move.' : 'Tap blue to move, an enemy to attack. Nothing happens until you confirm.'],
  ['flechas', () => !!B.aim && B.aim.rows.some(q => q.f?.adv), '▲ good, ▼ bad. Blade beats Reach (spear, bow), Reach beats Magic, Magic beats Blade.'],
  ['mirar', () => B.mode === 'face', 'Face the enemy. You can’t hit back at attacks from behind.'],
  ['amenaza', () => !!run()!.battle?.tele.some(plain) && !run()!.battle!.hold && !B.me?.st.some(s => s.id === 'root'), 'Striped orange tiles get hit when your turn ends. Move!'],
  ['jefe1', () => !!B.me && !B.aim && run()!.battle?.hush === undefined && !!boss() && !boss()!.flags?.asleep && !!mindset(B.ctx(), boss()!) && innerHeight >= 620 /* on a small screen the line under its name says it already */, () => W.turns[G.solo ? 1 : 0]],
  ['jefe2', () => run()!.battle?.hush !== undefined && !!B.me && !B.aim, W.hush],
  ['jefe3', () => tells('near') && !!B.me && !B.aim, W.near],
  ['jefe4', () => tells('share') && !!B.me && !B.aim, W.share],
  ['jefe5', () => tells('scales') && !!B.me && !B.aim, W.scales],
  ['peligro', () => !!run()!.battle && !!B.me && !B.aim && run()!.units.some(u => u.owner === G.you && B.peril(u)), 'Red mark on a portrait: they may be beaten next turn. Move them or block the way.'],
  ['espalda', () => run()!.battle?.kind === 'boss' && run()!.battle!.turn > 1 && !!B.me && !B.aim && !B.mode, 'Stand next to a guardian on opposite sides, and you both hit it from behind.'],
  ['lanzar', () => !!run()!.battle && (run()!.area > 0 || !novice()) && run()!.battle!.turn > 1 && !!B.me && !B.mode && !B.aim && B.tossable().length > 0, 'You can toss a friend who’s next to you up to three tiles, over anything. It takes your turn, not theirs.'],
  ['dueto', () => !!run()!.battle && !G.solo && !!B.me && !B.aim && !B.mode && !B.going && weapon(B.me).min <= 1 && B.duets(B.me).some(p => p.x !== B.me!.x || p.y !== B.me!.y), 'Attack from the golden tile and you both hit. That’s a Duet, and you both get mana.'],
  ['chispa', () => !!run()!.battle && !!B.me && !B.aim && !B.going && B.pairs().some(q => !q.far), () => `Together is ready. Tap “${moveName(B.pairs().find(q => !q.far)?.sk.id || 'duo_ff')}”, and the two of ${G.solo ? 'them' : 'you'} attack as one. It only uses up this one’s turn.`],
  ['tambalea', () => !!run()!.battle && !!B.me && !B.aim && run()!.units.some(e => e.team === 1 && !!e.flags?.off && (G.solo || e.flags.off !== G.you + 1)), () => `Off balance! This turn, ${G.solo ? 'any hit' : 'your hits'} on them count${G.solo ? 's' : ''} as from behind.`],
  ['abajo', () => !!run()!.battle && run()!.battle!.phase === 0 && !!run()!.units.find(u => u.kind === 'hero' && u.owner === G.you)?.down && !G.solo, 'You’re down. When your companion is done, you can throw a snowball, and whoever you hit turns to face you.'],
  ['pesca', () => run()!.place === 'refuge' && !run()!.battle && (run()!.area > 0 || G.s!.meta.runs > 1), () => `There’s a fishing rod by the water in every refuge. Tap it${G.solo ? '.' : ' and see which of you lands the biggest one.'}`],
  ['regalo', () => !G.solo && run()!.place === 'refuge' && run()!.area > 0, 'You can wrap something from the bag as a present for the other player. It comes out better than it went in.'],
  ['retrato', () => !G.solo && !run()!.battle && !run()!.prompt && run()!.scene.cleared && free() && !!sight(), () => `${sight()?.owner === G.you ? 'You' : who(other())} won’t look like this for long. The camera is up on the right.`],
  ['salidas', () => run()!.place === 'dungeon' && run()!.scene.exits.some(e => { const n = run()!.floor?.rooms.find(z => z.id === e.to); return !!n && !n.visited && detour(n); }) && run()!.scene.cleared && !['camp', 'treasure'].includes(run()!.scene.kind) && !run()!.battle && !run()!.prompt && free(), '“Onward” leads to the guardian. Detours make you stronger: skip them all, and it’s a much harder fight.'],
  ['conjunto', () => run()!.bag.filter(i => ITEMS[i.id]?.kind !== 'use').length > 1 && !run()!.battle && !run()!.prompt && run()!.scene.cleared, 'Check the bag. Glowing pieces are an upgrade for that character, and sets are worth far more together.'],
];
/** Two tips in a row are one too many. */
const APART = 20_000;
let shown = 0, cur: HTMLElement | null = null, still: () => boolean = () => true;
export function hints() { if (cur?.isConnected) { if (run() && still() && (cfg.seen.revancha || !begin() || Date.now() - G.hit > 30_000)) return; /* a snowball can't wait */ cur.remove(); } if (!cfg.hints || !run() || wins.length || cineOpen() || /posando|hogar|caido|ganado/.test(document.body.className)) return; /* nobody would see it */ const t = T.find(([k, f]) => !cfg.seen[k] && f()); if (!t || (Date.now() - shown < APART && !['bola', 'revancha'].includes(t[0]))) return; cfg.seen[t[0]] = 1; saveCfg(); shown = Date.now(); still = t[1]; const e = (cur = h('div.consejo', { role: 'status' }, icon('help', 26), h('span', null, typeof t[2] === 'string' ? t[2] : t[2]()), h('button.cerrar', { 'aria-label': 'Got it', onclick: () => e.remove() }, icon('close', 16)))); document.getElementById('avisos')!.append(e); setTimeout(() => e.remove(), 9000 + e.textContent!.length * 40); }
/** What the player does next is the best sign that they have read it. */
document.addEventListener('pointerup', () => { const e = cur, born = shown; if (e?.isConnected && Date.now() - born > 2500) setTimeout(() => e.remove(), 250); }, { capture: true, passive: true });
