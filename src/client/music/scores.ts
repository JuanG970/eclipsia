import type { Score } from '../audio';
/** Placeholder: one plain loop. The real soundtrack is not in this repository yet. The notation is explained in docs of `Score` and `notesOf` in audio.ts. */
export const SCORES: Record<string, Score> = {
  nieve: { bpm: 90, beat: 2, steps: 8, root: 60, scale: [0, 2, 4, 5, 7, 9, 11], chords: '1 5 6 4', parts: [{ i: 'pluck', k: 'arp', n: '0 1 2 3 2 1 2 1', v: 0.5 }, { i: 'pad', k: 'chord', n: 'x - - - - - - -', oct: -1, v: 0.6 }, { i: 'bass', k: 'bass', n: '1 - - - 5 - - -', oct: -2, v: 0.6 }] },
};
