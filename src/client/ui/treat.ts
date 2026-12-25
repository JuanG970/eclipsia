import { hero, run, G } from '../game/app';
import story from '../../shared/content/story.json';
import { h } from './dom';

/** Placeholder: making something for the other player at a campfire. */
let el: HTMLElement | null = null;
export const treatOpen = () => !!el;
export const canTreat = () => { const r = run(); return !!r?.floor?.rooms.find(z => z.id === r.room)?.treat?.[G.you]; };
export const mate = () => 'them';
export function treating() { if (el || !hero()) return; el = h('div.panel', null, h('button.boton', { onclick: () => { G.send({ a: 'treat', v: 60 }); stopTreat(); } }, story.together.treat.name)); document.getElementById('ui')!.append(el); }
export function stopTreat() { el?.remove(); el = null; }
export function treatTick() { if (el && !canTreat()) stopTreat(); }
export const treatNow = (): { x: number; y: number } | null => null;
export const jolt = () => {};
export const skin = (_done: number): number[] => [255, 250, 240];
