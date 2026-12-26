import type { Score } from '../audio';
/**
 * The soundtrack, written as scale degrees. "5" is the fifth note of the scale, ' goes up an octave, , goes down,
 * "-" holds, "." rests, "|" starts a new bar. Fights have their own tune, named place_fight or place_boss.
 */
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], MIXO = [0, 2, 4, 5, 7, 9, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11], PHRYG = [0, 1, 3, 5, 7, 8, 10];

/** Snowmere's waltz. The rest of the game keeps remembering it. */
const WALTZ = "3 - 5 - 1' - | 7 - 5 - 2 - | 6 - 1' - 3' - | 2' - 7 - 5 - | 4' - 3' 2' 1' - | 5 - 3 - 5 - | 4 - 6 - 2' - | 7 - - - 5 - | 6 - 1' - 4' - | 5' - 4' - 2' - | 3' - 2' - 7 - | 1' - 7 - 6 - | 4 - 6 - 1' - | 2' - 1' 7 2' - | 1' - - - - - | . . 5 - 1' -";
/** The same waltz with a skip in its step: this is how the village plays it while there is a party. */
const JIG = "3 - 5 1' - 5 | 7 - 5 2 - 5 | 6 - 1' 3' - 1' | 2' - 7 5 - 5 | 4' - 3' 2' - 1' | 5 - 3 5 6 7 | 4 - 6 2' - 1' | 7 - . 5 6 7 | 6 - 1' 4' - 3' | 5' - 4' 2' - 4' | 3' - 2' 7 - 2' | 1' - 7 6 - 5 | 4 - 6 1' - 6 | 2' - 1' 7 1' 2' | 1' - 5 3 - 5 | 1' - . 5 6 7";
/** The faster second half of the village tune, for dancing. */
const REEL = "6 7 1' 7 6 5 | 5 - 3 - 5 - | 4 5 6 5 4 3 | 3 - 1 - 3 - | 4 - 6 - 1' - | 5 - 1' - 3' - | 2' 3' 4' 3' 2' 1' | 7 - 5 - - - | 1' - 1' 2' 1' 6 | 7 - 7 1' 7 5 | 6 - 6 7 6 4 | 5 - - - 1' 2' | 4' - 3' 2' 1' 6 | 2' - 1' 7 6 7 | 1' - 5 - 3 - | 5 - 6 - 7 -";
const CAROL = "1 - 5 - 5 - 4 - | 3 - 2 - 1 - 7, - | 1 - 2 - 3 - 4 - | 5 - - - . 5 1' - | 1 - 5 - 5 - 4 - | 3 - 2 - 1 - 7, - | 1 - 2 - 3 - 4 - | 5 - - - . 3 4 5 | 6 - 4 - 5 - 6 - | 7 - 1' - 5 - 4 - | 3 - 1 - 2 - 3 - | 4 - - - 3 - 4 - | 5 - 6 - 7 - 1' - | 5 - 4 - 3 - 2 - | 1 - - 3 2 - 1 - | 1 - - - . . . .";
/** Eight bars of drums out of two, with a fill at the end so that the loop breathes. */
const roll = (a: string, b: string, fill: string) => [a, b, a, b, a, b, a, fill].join(' | ');
const CRASH = 'c...............|.|.|.|.|.|.|.';
export const SCORES: Record<string, Score> = {
  nieve: { gain: 0.74, bpm: 164, beat: 2, steps: 6, root: 62, scale: MAJOR, chords: '1 5 6 3 4 1 2 5 | 4 5 3 6 2 5 1 1 | 6 3 4 1 4 1 2 5 | 6 3 4 1 4 5 1 5', passes: 2, amb: 'fire', parts: [
    { i: 'accord', k: 'mel', n: JIG + ' | ' + REEL, v: 0.95 }, { i: 'glass', k: 'mel', n: JIG + ' | ' + REEL, oct: 1, v: 0.4, on: [1] }, { i: 'pulse', k: 'mel', n: JIG + ' | ' + REEL, oct: 1, v: 0.3, on: [1], pan: 0.3 },
    { i: 'pluck', k: 'chord', n: '. . x . . x', oct: 0, v: 0.5, pan: -0.25 }, { i: 'kalimba', k: 'arp', n: '3 4 5 6 5 4', v: 0.4, on: [1], pan: 0.35 }, { i: 'bass', k: 'bass', n: '1 . . 5 . . | 1 . . 5 . 8', oct: -2, v: 0.6 },
    { i: 'k', k: 'drum', n: 'k..s.r/j.jj.j | k..s.r/j.jj.j | k..s.r/j.jj.j | k.ks.s/j.jj.j', v: 0.55 },
  ] },
  bosque: { gain: 0.72, bpm: 114, beat: 2, steps: 8, root: 64, scale: DORIAN, chords: '1 4 1 4 7 4 5 1 | 3 4 1 1 7 5 1 1', passes: 2, amb: 'forest', parts: [
    { i: 'flute', k: 'mel', n: "1' - - 7 5 - - - | 6 - - 4 - 5 6 - | 5 - - - . . 3 4 | 6 - 1' - 7 - 6 - | 7 - - 5 2 - 4 - | 6 - 4 - 1' - 6 - | 5 - - - 2' - 1' 7 | 1' - - - - - . . | 3' - - 2' 1' - 7 - | 1' - 6 - 4 - 6 - | 5 - - 4 3 - 1 - | . . 3 4 5 - 1' - | 2' - - 4' - 2' 7 - | 5 - 7 - 2' - - - | 1' - - - - - - - | . . . . 5 - 7 -", v: 0.72 },
    { i: 'kalimba', k: 'arp', n: '0 2 4 2 3 2 4 2 | 0 3 5 3 4 3 2 1', v: 0.5, pan: 0.25 }, { i: 'glass', k: 'arp', n: '. . . 8 . . 7 . | . . . . 6 . . .', v: 0.35, pan: -0.4, on: [1] },
    { i: 'pad', k: 'chord', n: 'x - - - - - - -', oct: -1, v: 0.6 }, { i: 'pluck', k: 'chord', n: '. . x . . x . x', v: 0.42, pan: -0.3 }, { i: 'pulse', k: 'arp', n: '. 5 . 4 . 7 . 5 | . 5 . 4 6 . 5 .', v: 0.24, on: [1], pan: 0.3 }, { i: 'bass', k: 'bass', n: '1 - . 1 5 - . 8 | 1 - . 5 1 - 5 8', oct: -2, v: 0.72 },
    { i: 'b', k: 'drum', n: 'b..b..b.b..b.b../r.r.r.r. | b..b..b.b.bb.b../r.r.r.rr', v: 0.5 }, { i: 'k', k: 'drum', n: 'k...k.../..j...j.', v: 0.5 },
  ] },
  bosque_fight: { gain: 1.05, bpm: 140, beat: 2, steps: 8, root: 64, scale: DORIAN, chords: '1 1 7 4 1 1 7 5 | 3 7 4 1 3 7 5 5', passes: 2, parts: [
    { i: 'pulse', k: 'mel', n: "1' . 1' 3' . 4' 5' - | . 5' 7 5 4 3 4 - | 2' . 2' 4' . 5' 7 - | 6 - 5 4 6 - 1' - | 1' - 7 5 . 7 5 4 | 3 - 4 5 3 - 1 - | 2 - 4 - 7 - 2' - | 5 - - - . 5 7 2' | 3' - - 2' 1' - 7 - | 2' - - 1' 7 - 5 - | 6 - - 7 1' - 6 - | 5 - - - . 3 4 5 | 3' - 2' - 3' - 5' - | 4' - 2' - 7 - 2' - | 2' - - - 1' - 7 - | 2' - 7 - 5 - 7 -", v: 0.8 },
    { i: 'flute', k: 'mel', n: "1' . 1' 3' . 4' 5' - | . 5' 7 5 4 3 4 - | 2' . 2' 4' . 5' 7 - | 6 - 5 4 6 - 1' - | 1' - 7 5 . 7 5 4 | 3 - 4 5 3 - 1 - | 2 - 4 - 7 - 2' - | 5 - - - . 5 7 2' | 3' - - 2' 1' - 7 - | 2' - - 1' 7 - 5 - | 6 - - 7 1' - 6 - | 5 - - - . 3 4 5 | 3' - 2' - 3' - 5' - | 4' - 2' - 7 - 2' - | 2' - - - 1' - 7 - | 2' - 7 - 5 - 7 -", oct: 1, v: 0.35, on: [1] },
    { i: 'strs', k: 'chord', n: 'x . x x . x . x', oct: -1, v: 0.62, pan: -0.25 }, { i: 'kalimba', k: 'arp', n: '3 5 4 5 3 5 4 5', v: 0.4, pan: 0.3, on: [1] }, { i: 'bass', k: 'bass', n: '1 1 8 1 1 8 1 5', oct: -2, v: 0.85 },
    { i: 'k', k: 'drum', n: roll('k...k..kk...k.../....s.......s.../h.h.h.h.h.h.h.hh', 'k...k..kk..k..k./....s.......s..s/h.h.h.h.h.h.o.h.', 'k...k...k...k.../....s..s..s.ssss/h.h.h.h.h.......'), v: 0.72 }, { i: 't', k: 'drum', n: '.|.|.|..........t.t.tt', v: 0.6 }, { i: 'c', k: 'drum', n: CRASH, v: 0.55 },
  ] },
  mercado: { gain: 1.05, bpm: 152, beat: 2, steps: 6, root: 67, scale: MIXO, chords: '1 1 7 1 4 1 7 1 | 4 1 4 5 1 7 5 1', passes: 2, amb: 'forest', parts: [
    { i: 'accord', k: 'mel', n: "5 - 5 6 5 3 | 1' - 7 5 - 3 | 4 - 4 5 4 2 | 3 - 2 1 - 5, | 6 - 6 1' 6 4 | 5 - 6 5 3 1 | 2 - 3 4 2 7, | 1 - - 1 - - | 1' - 6 4 - 6 | 5 - 3 1 - 3 | 6 1' 6 5 - 4 | 2 - - 5 - - | 5 - 5 6 5 3 | 4 5 4 2 - 7, | 2 3 4 5 4 2 | 1 - - - . .", v: 0.8 },
    { i: 'flute', k: 'mel', n: "3' - - 5' - - | 3' - - 1' - - | 2' - - 7 - - | 1' - - - - - | 4' - - 6' - - | 3' - - 5' - - | 2' - - 4' - - | 3' - - - - -", v: 0.32, on: [1], pan: 0.3 },
    { i: 'pluck', k: 'chord', n: '. x x . x x', v: 0.5, pan: -0.25 }, { i: 'bass', k: 'bass', n: '1 - . 5 - .', oct: -2, v: 0.7 }, { i: 'b', k: 'drum', n: 'k..b.b/..j..j | k.bb.b/..j..j', v: 0.45 },
  ] },
  ruinas: { gain: 1.05, bpm: 100, beat: 2, steps: 8, root: 60, scale: LYDIAN, chords: '1 1 2 2 6 6 5 5 | 3 2 1 1 7 2 1 1', passes: 2, amb: 'cave', parts: [
    { i: 'bell', k: 'mel', n: "5 - - - 1' - 7 - | 5 - - - . . . . | 6 - - - 2' - 4' - | 3' - - - . . 2' - | 5' - 3' - 1' - - - | . . 6 - 1' - 3' - | 7 - - - 2' - 5' - | 4' - 2' - 7 - - - | 7 - - 5 3 - - - | 6 - - 4 2 - - - | 5 - 7 - 1' - 3' - | 5' - - - - - - - | 2' - - 4' 7 - - - | 6 - - 2' 4' - - - | 1' - - - - - - - | . . . . . . . .", v: 0.7 },
    { i: 'glass', k: 'arp', n: '0 2 4 5 7 5 4 2', v: 0.4, pan: 0.35 }, { i: 'glass', k: 'arp', n: '. 5 . 7 . 8 . 7', v: 0.22, pan: -0.45, on: [1] }, { i: 'choir', k: 'chord', n: 'x - - - - - - -', oct: -1, v: 0.6 }, { i: 'drone', k: 'bass', n: '1 - - - - - - -', oct: -2, v: 0.45 }, { i: 'bass', k: 'bass', n: '1 . . 1 . . 5 . | 1 . . 1 . 5 8 .', oct: -1, v: 0.5 },
    { i: 'b', k: 'drum', n: 'b.....b...b...../..r...r. | b.....b...b..b../..r...rr', v: 0.45 },
  ] },
  ruinas_fight: { gain: 1.1, bpm: 130, beat: 2, steps: 8, root: 57, scale: MINOR, chords: '1 6 3 7 1 6 4 5 | 6 7 1 1 6 7 5 5', passes: 2, parts: [
    { i: 'pulse', k: 'mel', n: "1' . 5 1' . 3' 2' 1' | 1' - . 6 3 . 6 - | 7 - 5 - 3' - 2' 7 | 2' - - - 4' - 3' 2' | 3' - 1' - 5' - 3' - | 4' - 3' - 1' - 6 - | 6 - 1' - 4' - 3' - | 2' - - - 7 - 5 - | 1' - - 2' 3' - - - | 2' - - 3' 4' - - - | 5' - - 4' 3' - 1' - | 5' - - - - - - - | 6' - 5' - 3' - 1' - | 4' - 3' - 2' - 7 - | 2' - 3' - 2' - 7 - | 5 - 7 - 2' - 5' -", v: 0.75 },
    { i: 'bell', k: 'mel', n: "1' - - - 3' - - - | 1' - - - . . . . | 7 - - - 3' - - - | 2' - - - . . . .", oct: 1, v: 0.35, on: [1], pan: 0.3 },
    { i: 'tick', k: 'arp', n: '3 4 5 6 5 4 5 4 3 4 5 6 7 6 5 4', oct: 0, v: 0.55, pan: 0.3 }, { i: 'strs', k: 'chord', n: 'x - - x - - x -', oct: 0, v: 0.55, pan: -0.25 }, { i: 'bass', k: 'bass', n: '1 . 1 1 . 1 8 5', oct: -1, v: 0.85 },
    { i: 'k', k: 'drum', n: roll('k..k..k.k..k..../....s.......s.../r.rrr.rrr.rrr.rr', 'k..k..k.k..k.k../....s.......s.s./r.rrr.rrr.rrr.rr', 'k..k..k.k......./....s....s..ssss/r.rrr.rrr.......'), v: 0.7 }, { i: 'c', k: 'drum', n: CRASH, v: 0.55 },
  ] },
  posada: { gain: 0.75, bpm: 84, beat: 2, steps: 8, root: 65, scale: MAJOR, swing: 0.28, chords: '17 67 27 57 37 67 27 57 | 47 4m7 37 67 27 57 17 17', passes: 2, amb: 'fire', parts: [
    { i: 'reed', k: 'mel', n: "5 - - 6 5 - 3 - | 1' - - 7 6 - - - | 4 - - 5 6 - 1' - | 7 - 6 - 5 - 4 - | 7 - - 5 3 - 5 - | 6 - - 5 3 - 1 - | 2 - 4 - 6 - 1' - | 7 - - - . . 5 6 | 1' - - 6 4 - 6 - | 1' - 2' - 1' - b6 - | 7 - - 5 3 - - - | 1' - 7 - 6 - 5 - | 4 - 6 - 1' - 3' - | 2' - - 1' 7 - 5 - | 1' - - - 5 - 3 - | 1 - - - . . . .", v: 0.68 },
    { i: 'pluck', k: 'arp', n: '0 2 3 1 4 3 2 1 | 0 3 2 4 3 1 2 3', v: 0.5, pan: -0.2 }, { i: 'box', k: 'arp', n: '. . . 7 . . 5 . | . . 6 . . . . 8', v: 0.28, pan: 0.35, on: [1] }, { i: 'pad', k: 'chord', n: 'x - - - - - - -', oct: -1, v: 0.6 }, { i: 'bass', k: 'bass', n: '1 - - 5 - - 1 -', oct: -2, v: 0.62 }, { i: 'b', k: 'drum', n: '....b.......b.../r.........r.....', v: 0.45 },
  ] },
  grieta: { gain: 1.3, bpm: 84, beat: 2, steps: 8, root: 61, scale: PHRYG, chords: '1 1 2 1 6 7 2 1', passes: 2, amb: 'rift', parts: [
    { i: 'flute', k: 'mel', n: ". . . . . . . . | 3 - 5 - 1' - - - | 7 - 5 - 2 - - - | . . . . . . . . | 6 - 1' - 3' - - - | 2' - 7 - 4 - - - | 4 - 2 - 6 - - - | 1 - - - - - - -", v: 0.6, on: [0] }, { i: 'box', k: 'mel', n: "3 - 5 - 1' - - - | 7 - 5 - 2 - - - | 6 - 2' - 4' - - - | 3' - 1' - 5 - - - | . . . . . . . . | 4' - 2' - 7 - - - | . . . . . . . . | 1' - - - - - - -", v: 0.55, on: [1], pan: 0.25 },
    { i: 'drone', k: 'bass', n: '1 - - - - - - -', oct: -2, v: 0.75 }, { i: 'choir', k: 'chord', n: 'x - - - - - - -', oct: -1, v: 0.55 }, { i: 'glass', k: 'arp', n: '. . 5 . . . . 4 | . . . . 6 . . .', v: 0.35, pan: -0.4 }, { i: 'tick', k: 'arp', n: '1 . 3 . 1 . 4 . | 1 . 3 . 5 . 4 .', oct: 0, v: 0.35, on: [1], pan: 0.35 }, { i: 'T', k: 'drum', n: 'T.T.....|T.T...T.', v: 0.42 },
  ] },
  grieta_fight: { gain: 1.25, bpm: 148, beat: 2, steps: 8, root: 61, scale: PHRYG, chords: '1 1 2 1 1 1 2 7 | 6 7 1 1 6 2 5m 5m', passes: 2, parts: [
    { i: 'brass', k: 'mel', n: "1 . 1 . 2 1 . 1 | 5 - 4 3 2 - 1 - | 2 . 2 . 4 2 . 2 | 1 - - - . 1 3 5 | 1' - 7 5 4 - 5 - | 3 - 4 3 2 - 1 - | 2 - 4 - 6 - 2' - | 7 - - - 4 - 2 - | 1' - - 6 3 - 6 - | 2' - - 7 4 - 7 - | 3' - 2' - 1' - 5 - | 1' - - - - - - - | 3' - - 1' 6 - 1' - | 4' - - 2' 6 - 2' - | 5' - 4' - 3' - 2' - | 2' - 7 - 5 - 4 -", v: 0.85 },
    { i: 'strs', k: 'arp', n: '3 3 4 3 5 3 4 3', v: 0.62, pan: -0.25 }, { i: 'tick', k: 'arp', n: '6 5 4 3 6 5 4 3 7 5 4 3 6 5 4 3', v: 0.4, pan: 0.35, on: [1] }, { i: 'choir', k: 'chord', n: 'x - - - - - - -', v: 0.35, on: [1] }, { i: 'bass', k: 'bass', n: '1 1 1 8 1 1 5 1', oct: -2, v: 0.9 },
    { i: 'k', k: 'drum', n: roll('k.k...k.k.k...k./....s.......s.../hhhhhhhhhhhhhhhh', 'k.k...k.k.k..k../....s.......s.ss/h.hhh.hhh.hhh.o.', 'k.k.k.k.k......./....s...s.s.ssss/h.hhh.hhh.......'), v: 0.72 }, { i: 'T', k: 'drum', n: 'T...|.|T...|..T.', v: 0.6 }, { i: 'c', k: 'drum', n: CRASH, v: 0.55 },
  ] },
  bosque_boss: { gain: 1.0, bpm: 154, beat: 2, steps: 8, root: 62, scale: MINOR, chords: '1 1 6 5M 1 4 6 5M | 4 7 3 6 4 5M 1 5M', passes: 2, parts: [
    { i: 'brass', k: 'mel', n: "1' - - 5 3 - 5 - | 1' - 2' - 3' - - - | 4' - 3' - 1' - 6 - | #7 - - - 5 - #7 - | 3' - - 2' 1' - 5 - | 6 - - 1' 4' - - - | 3' - 1' - 6 - 1' - | 2' - - - #7 - 5 - | 4' - - 6 4' - 3' - | 2' - - 4 2' - 1' - | 1' - - 5 3' - - - | 4' - 3' - 1' - - - | 2' - 4' - 6' - 4' - | 5' - - - 4' - 2' - | 1' - - - 5 - 3 - | 2 - 5 - #7 - 2' -", v: 0.85 },
    { i: 'organ', k: 'arp', n: '3 4 5 6 5 4 5 4 3 4 5 6 5 4 5 4', v: 0.6, pan: 0.25 }, { i: 'strs', k: 'chord', n: 'x . . x . . x .', oct: -1, v: 0.6, pan: -0.25 }, { i: 'choir', k: 'chord', n: 'x - - - - - - -', v: 0.35, on: [1] }, { i: 'bass', k: 'bass', n: '1 1 8 1 5 1 8 1', oct: -2, v: 0.9 },
    { i: 'k', k: 'drum', n: roll('k...k...k...k.k./....s.......s.../h.hhh.hhh.hhh.hh', 'k...k...k..kk.k./....s.......ssss/h.hhh.hhh.hhh.o.', 'k...k...k...k.../....s..ss.ssssss/h.hhh.hhh.......'), v: 0.75 }, { i: 'T', k: 'drum', n: 'T...|.|.|..T.T.T.', v: 0.7 }, { i: 'c', k: 'drum', n: 'c...............|.|.|.|.|.|.|.', v: 0.6 },
  ] },
  grieta_boss: { gain: 1.15, bpm: 150, beat: 2, steps: 8, root: 62, scale: MINOR, chords: '1 5M 6 3 4 1 4 5M | 4 5M 3 6 4 5M 1 1', passes: 3, parts: [
    { i: 'choir', k: 'mel', n: "3 - - 5 - - 1' - | #7 - - 5 - - 2 - | 6 - - 1' - - 3' - | 2' - - 7 - - 5 - | 4' - - 3' 2' - 1' - | 5 - - 3 - - 5 - | 4 - - 6 - - 1' - | #7 - - - - - 5 - | 6 - - 1' - - 4' - | 5' - - 4' - - 2' - | 3' - - 2' - - 7 - | 1' - - 7 - - 6 - | 4 - - 6 - - 1' - | 2' - - 1' #7 - 2' - | 1' - - - - - - - | . . . . 5 - 1' -", v: 1.1, on: [0, 2] },
    { i: 'brass', k: 'mel', n: "3 - - 5 - - 1' - | #7 - - 5 - - 2 - | 6 - - 1' - - 3' - | 2' - - 7 - - 5 - | 4' - - 3' 2' - 1' - | 5 - - 3 - - 5 - | 4 - - 6 - - 1' - | #7 - - - - - 5 - | 6 - - 1' - - 4' - | 5' - - 4' - - 2' - | 3' - - 2' - - 7 - | 1' - - 7 - - 6 - | 4 - - 6 - - 1' - | 2' - - 1' #7 - 2' - | 1' - - - - - - - | . . . . 5 - 1' -", v: 0.8, on: [1, 2] },
    { i: 'box', k: 'arp', n: '6 7 8 7 6 7 8 7', oct: 0, v: 0.32, pan: 0.35, on: [0, 2] }, { i: 'organ', k: 'arp', n: '3 5 4 5 3 5 4 5 3 5 4 5 6 5 4 5', v: 0.5, pan: 0.25, on: [1, 2] }, { i: 'strs', k: 'arp', n: '3 3 4 3 5 3 4 3', oct: 0, v: 0.55, pan: -0.3 }, { i: 'bass', k: 'bass', n: '1 . 1 1 5 . 1 8', oct: -2, v: 0.9 },
    { i: 'k', k: 'drum', n: roll('k.....k.k.....k./....s.......s.../h.h.h.h.h.h.h.h.', 'k.....k.k.k...k./....s.......s.ss/h.h.h.h.h.h.o.h.', 'k.....k.k......./....s..s..s.ssss/h.h.h.h.h.......'), v: 0.72 }, { i: 'T', k: 'drum', n: 'T...|.|T...|..TT', v: 0.75 }, { i: 'c', k: 'drum', n: 'c...............|.|.|.|.|.|.|.', v: 0.6 },
  ] },
  victoria: { gain: 0.62, bpm: 84, beat: 2, steps: 6, root: 62, scale: MAJOR, chords: '1 5 6 3 4 1 2 5 | 4 5 3 6 2 5 1 1', passes: 2, amb: 'wind', parts: [
    { i: 'reed', k: 'mel', n: WALTZ, v: 0.75, on: [0] }, { i: 'flute', k: 'mel', n: WALTZ, v: 0.8, on: [1] }, { i: 'box', k: 'mel', n: WALTZ, oct: 1, v: 0.5, on: [1] }, { i: 'choir', k: 'chord', n: 'x - - - - -', v: 0.55 }, { i: 'pluck', k: 'arp', n: '0 1 2 3 2 1', v: 0.5, pan: -0.25 }, { i: 'bass', k: 'bass', n: '1 - - - - -', oct: -2, v: 0.6 }, { i: 'j', k: 'drum', n: 'j . j j . .', v: 0.45 },
  ] },
  derrota: { gain: 1.1, bpm: 66, beat: 2, steps: 6, root: 62, scale: MINOR, chords: '1 5 6 3 4 1 4 5M', passes: 2, amb: 'wind', parts: [
    { i: 'box', k: 'mel', n: "3 - 5 - 1' - | 7 - 5 - 2 - | 6 - 1' - 3' - | 2' - 7 - 5 - | 4' - 3' 2' 1' - | 5 - 3 - 5 - | 4 - 6 - 1' - | #7 - - - - -", v: 0.7 }, { i: 'pad', k: 'chord', n: 'x - - - - -', oct: -1, v: 0.8, on: [1] }, { i: 'drone', k: 'bass', n: '1 - - - - -', oct: -2, v: 0.4 },
  ] },
  /** "God Rest Ye Merry, Gentlemen", traditional: the carol was always a little threatening. */
  ruinas_boss: { gain: 1.0, bpm: 156, beat: 2, steps: 8, root: 57, scale: MINOR, chords: '1 1 6 5M 1 1 6 5M | 4 3 1 4 3 5M 1 1', passes: 2, parts: [
    { i: 'brass', k: 'mel', n: CAROL, v: 0.9 }, { i: 'bell', k: 'mel', n: CAROL, oct: 1, v: 0.35, on: [1], pan: 0.3 }, { i: 'pulse', k: 'mel', n: CAROL, oct: 1, v: 0.45, on: [1], pan: -0.2 },
    { i: 'strs', k: 'arp', n: '3 3 5 3 4 3 5 4', v: 0.6, pan: -0.25 }, { i: 'tick', k: 'arp', n: '6 5 4 5 7 5 4 5 6 5 4 5 8 7 6 5', v: 0.4, on: [1], pan: 0.35 }, { i: 'choir', k: 'chord', n: 'x - - - - - - -', v: 0.35, on: [1] }, { i: 'bass', k: 'bass', n: '1 . 1 1 . 1 8 5 | 1 . 1 1 5 . 8 1', oct: -1, v: 0.85 },
    { i: 'k', k: 'drum', n: roll('k...k..kk...k.k./....s.......s.../h.hhh.hhh.hhh.hh', 'k...k..kk.k.k.../....s.......s..s/h.hhh.hhh.hhh.o.', 'k...k...k...k.../....s..ss.ssssss/h.hhh.hhh.......'), v: 0.72 }, { i: 'T', k: 'drum', n: 'T...|.|.|..T.T.T.', v: 0.7 }, { i: 'j', k: 'drum', n: 'j.jjj.jj', v: 0.4 }, { i: 'c', k: 'drum', n: CRASH, v: 0.6 },
  ] },
};
