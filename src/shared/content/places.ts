import { parseMap, PM, TM } from '../mapgen';
import type { Biome, Scene } from '../types';

const area = (n: number): Record<string, string[]> => Object.fromEntries(['start', 'fight', 'elite', 'event', 'treasure', 'camp', 'boss'].map(k => [k, [`Area ${n} ${k}`]]));
/** Room names per area and kind. */
export const NAMES: Record<number, Record<string, string[]>> = { 0: area(1), 1: area(2), 2: area(3) };
/** What a note can bring to the village. */
export type Treat = 'rockets';
const BIOMES: Biome[] = ['nieve', 'mercado', 'posada'];
/** Placeholder refuges: a flat square with a fire. */
export function refugeScene(i: number, home: string[] = []): Scene {
  const row = (s: string, n: number) => Array.from({ length: n }, () => s);
  const m = parseMap(BIOMES[i], row('111111111', 8), row('ppppppppp', 8), ['P.......P', '.........', '..L......', '....F....', '.........', '.b.....c.', '...r.....', 'P.......P'], TM, PM, { dark: 0.4, weather: 'none' });
  if (!i && home.includes('luces')) m.strings = [[0, 0, 8, 0], [0, 7, 8, 7]]; if (!i && home.includes('cohetes')) m.tiles[1 * m.w + 4].o = 'rockets';
  return { id: 'refuge' + i, map: m, exits: [{ x: 8, y: 4, to: 'depart', dir: 0, label: `Area ${i + 1}` }], npcs: [], name: `Refuge ${i + 1}`, kind: 'refuge', cleared: true, starts: [{ x: 3, y: 4 }, { x: 5, y: 4 }, { x: 3, y: 5 }, { x: 5, y: 5 }, { x: 4, y: 5 }] };
}
