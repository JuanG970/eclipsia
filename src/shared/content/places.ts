import { at } from '../grid';
import { parseMap, PM, TM } from '../mapgen';
import type { Prop, Scene } from '../types';

/** Room names per area and kind. */
export const NAMES: Record<number, Record<string, string[]>> = {
  0: { start: ['Edge of the woods'], fight: ['Whispering clearing', 'Sunken roots', 'Firefly ford', 'Overgrown trail', 'Green hollow', 'Under the canopy'], elite: ['Moss nest', 'The king’s stump'], event: ['A quiet bend', 'Covered stone', 'A voice in the leaves'], treasure: ['Hollow tree'], camp: ['The ranger’s campfire'], boss: ['Heart of the woods'] },
  1: { start: ['Broken stairway'], fight: ['Mirror courtyard', 'Split bridge', 'Quartz gallery', 'Sand garden', 'Empty aqueduct', 'Glass classroom'], elite: ['Echo hall', 'Sealed workshop'], event: ['Open-air library', 'Dry fountain', 'The overlook'], treasure: ['Untouched chamber'], camp: ['Pilgrims’ rest'], boss: ['The split dome'] },
  2: { start: ['The brink'], fight: ['A street from another city', 'Upside-down belfry', 'Borrowed plaza', 'Hallway with no house', 'Still sea', 'Lantern orchard'], elite: ['The empty courthouse', 'Where the train fell'], event: ['A door on its own', 'Table for nine', 'Nobody’s clock'], treasure: ['Floating attic'], camp: ['A kitchen, untouched'], boss: ['The lighthouse of dawn'] },
};
/** What a group can bring to the village, and where it goes. */
/** What the notes on the door can bring to the village. */
export type Treat = 'sled' | 'gramophone' | 'snowcat' | 'telescope' | 'balloon';
const TREATS: [string, Prop, number, number][] = [['cohetes', 'rockets', 9, 8], ['sled', 'sled', 2, 1], ['gramophone', 'gramophone', 8, 3], ['snowcat', 'snowcat', 2, 8], ['telescope', 'telescope', 12, 1], ['balloon', 'balloon', 1, 5]];
/** The three hand-made refuges. */
export function refugeScene(i: number, home: string[] = []): Scene {
  if (i === 0) {
    const m = parseMap('nieve', [
      '33332222222222', '33332222222222', '33222222222222', '32221111111222', '22211111111122', '22111111111112', '22111111111112', '21111111111111', '21111111111111', '22111111111112', '22211111111122', '22222111112222'],
      ['ssssssssssssss', 'ssssssssssssss', 'ssssspppssssss', 'sssssppppsssss', 'ssspppppppssss', 'sssppppppppsss', 'ssppppppppppss', 'ssppppppppppdd', 'sssppppppppsii', 'sssspppppssiii', 'ssssspppssssii', 'ssssssssssssss'],
      ['PPH.P..H.PPLPP', 'P...L......H.P', 'P.........b..P', '..b..........S', 'H....G.X..L...', '......G...B.cS', 'P..B.F.B......', 'L.............', 'P...........LN', 'PA..T.......r.', 'PP.b.......L..', 'P...f..f..f...'], TM, PM, { dark: 0.55, weather: 'snow' });
    if (home.includes('luces')) m.strings = [[4, 0, 4, 4], [4, 4, 11, 1], [4, 4, 0, 6], [11, 1, 13, 5], [0, 6, 3, 10], [4, 4, 7, 4]]; for (const [k, o, x, y] of TREATS) if (home.includes(k)) at(m, x, y)!.o = o;
    return { id: 'refuge0', map: m, exits: [{ x: 13, y: 7, to: 'depart', dir: 0, label: 'Ember Woods' }], npcs: [], name: 'Snowmere', kind: 'refuge', cleared: true, starts: [{ x: 5, y: 7 }, { x: 7, y: 5 }, { x: 4, y: 7 }, { x: 7, y: 7 }, { x: 5, y: 8 }] };
  }
  if (i === 1) {
    const m = parseMap('mercado', [
      '4443332222333', '4433222222233', '4332222222223', '3322222111222', '3222221111122', '2222221111122', '2222222111222', '2222222222222', '3222222222222', '3322222222233', '4433222222333'],
      ['mmmggggggggmm', 'mmggwwwwwggmm', 'mggwwwwwwwggg', 'ggwwwww~~~wgg', 'gwwwwb~~~~~wg', 'gwwwwb~~~~~wd', 'gwwwwww~~~wwd', 'ggwwwwwwwwwgg', 'mggwwwwwwwggg', 'mmggwwwwwggmm', 'mmmgggggggmmm'],
      ['gMgg.L..L.gMg', 'gg.S..S..S.gg', 'g........K.tg', 'M.L.........L', '.B....r.....g', '.F..........L', '.B...........', '.L........L.g', 'g.......W...M', 'Mg.t..L.c.bgg', 'ggMg.....gMgg'], TM, PM, { dark: 0.7, weather: 'spores' });
    return { id: 'refuge1', map: m, exits: [{ x: 12, y: 6, to: 'depart', dir: 0, label: 'Quartz Ruins' }], npcs: [], name: 'Lantern Market', kind: 'refuge', cleared: true, starts: [{ x: 3, y: 5 }, { x: 5, y: 7 }, { x: 3, y: 7 }, { x: 6, y: 8 }, { x: 4, y: 4 }] };
  }
  const m = parseMap('posada', [
    '33333333333', '32222222223', '32222222223', '32222222223', '32222222223', '32222222222', '32222222222', '32222222221', '32222222211', '22222222111', '22222221111'],
    ['ppppppppppp', 'pwwwwwwwwwp', 'pwwcccccwwp', 'pwwcccccwwp', 'pwwcccccwwp', 'pwwwwwwwwpp', 'pwwwwwwwppg', 'pwwwwwwpggg', 'pwwwwwpgggb', 'ppppppggggb', '..ggggggg.b'],
    ['sspsHspsspp', 's...F....Zp', 's..B.B...Zp', 'p.........b', 'sT.......bp', 's........L.', 'pT........L', 's.......u..', 'pZ.....o..r', 'pppp..u..u.', '......L....'], TM, PM, { dark: 0.45, weather: 'motes' });
  return { id: 'refuge2', map: m, exits: [{ x: 10, y: 9, to: 'depart', dir: 0, label: 'The Rift' }], npcs: [], name: 'The Floating Inn', kind: 'refuge', cleared: true, starts: [{ x: 4, y: 4 }, { x: 6, y: 5 }, { x: 3, y: 6 }, { x: 6, y: 3 }, { x: 5, y: 7 }] };
}
