
import { cfg, run, saveCfg } from '../game/app';
import { B } from '../game/battle';
import { h, icon } from './dom';
/** One short tip at a time, the first time each thing matters. */
const T: [string, () => boolean, string][] = [
  ['mundo', () => run()!.place === 'refuge' && !run()!.battle, 'Tap the ground to walk and tap people to talk. Use two fingers to zoom and turn the map.'],
  ['partir', () => run()!.place === 'refuge' && Object.values(run()!.units[0].gear).length > 1, 'When you’re ready, tap Set out. You only leave if you both agree.'],
  ['mover', () => !!run()!.battle && !!B.me && !B.me.moved, 'Blue is where you can go. Red is who you can reach. Tap an enemy to see what would happen before you decide.'],
  ['volver', () => !!run()!.battle && !!B.me?.prev, 'You’ve moved. Now you can attack, use a skill, wait, or undo the move.'],
  ['mirar', () => B.mode === 'face', 'Face the danger. You can’t hit back at attacks from behind.'],
  ['amenaza', () => !!run()!.battle?.tele.length, 'The orange tiles will be hit on the next enemy turn. Get out of there.'],
  ['caido', () => !!run()!.battle && run()!.units.some(u => u.team === 0 && u.down), 'Someone fell. Stand next to them and tap them to help them up.'],
  ['peligro', () => !!run()!.battle && run()!.battle!.turn === 2 && !!B.me, 'The red triangle shows everything the enemies can reach.'],
  ['sellos', () => run()!.battle?.obj.k === 'seals' && !!B.me, 'Tap a seal to close it. Your character will walk over and spend their turn on it.'],
  ['salidas', () => run()!.place === 'dungeon' && run()!.scene.cleared && !run()!.battle, 'Choose where to go next with the buttons below. The map shows what you already know.'],
  ['conjunto', () => run()!.bag.filter(i => i).length > 6 && !run()!.battle, 'Check the bag. Glowing pieces are an upgrade for that character, and sets are worth far more together.'],
];
let cur: HTMLElement | null = null, still: () => boolean = () => true;
export function hints() { if (cur?.isConnected) { if (run() && still()) return; cur.remove(); } if (!cfg.hints || !run()) return; const t = T.find(([k, f]) => !cfg.seen[k] && f()); if (!t) return; cfg.seen[t[0]] = 1; saveCfg(); still = t[1]; const e = (cur = h('div.consejo', { role: 'status' }, icon('help', 26), h('span', null, t[2]), h('button.cerrar', { 'aria-label': 'Got it', onclick: () => e.remove() }, icon('close', 16)))); document.getElementById('avisos')!.append(e); setTimeout(() => e.remove(), 14000); }
