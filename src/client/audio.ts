import { cfg } from './game/app';
import { SCORES } from './music/scores';

/** Everything is synthesised in the browser: no audio files to download. Scores are data, see music/scores.ts. */
export interface Part { i: string; k: 'mel' | 'chord' | 'bass' | 'arp' | 'drum'; n: string; oct?: number; v: number; /** which passes of the loop it plays in; all of them if missing */ on?: number[]; pan?: number }
export interface Score { bpm: number; /** steps per beat and per bar */ beat: number; steps: number; root: number; scale: number[]; chords: string; passes?: number; swing?: number; gain?: number; amb?: string; parts: Part[] }
interface Note { t: number; d: number; i: string; m: number[]; v: number; pan: number }

// ───────── from score to notes ─────────
const deg = (s: Score, tok: string, oct = 0) => { const m = /^([#b]?)(\d+)([',]*)/.exec(tok)!; const n = +m[2] - 1, L = s.scale.length; let k = s.scale[((n % L) + L) % L] + 12 * Math.floor(n / L); if (m[1] === '#') k++; if (m[1] === 'b') k--; for (const c of m[3]) k += c === "'" ? 12 : -12; return s.root + k + 12 * oct; };
/** "5" is the chord on that degree of the scale; M, m and d force its colour, 7 adds the seventh. */
const chordOf = (s: Score, tok: string): number[] => { const m = /^([#b]?\d)([Mmd]?)(7?)$/.exec(tok)!, r = deg(s, m[1]), n = +m[1].replace(/\D/, ''); const at = (k: number) => deg(s, String(n + k)) - deg(s, String(n)) + r; const c = m[2] ? [r, r + (m[2] === 'M' ? 4 : 3), r + (m[2] === 'd' ? 6 : 7)] : [r, at(2), at(4)]; if (m[3]) c.push(m[2] ? r + 10 : at(6)); return c; };
const DRUMS = 'ksohtTcrbj';
export function notesOf(s: Score): { notes: Note[]; len: number } {
  const step = 60 / s.bpm / s.beat, chords = s.chords.split(/[\s|]+/).filter(Boolean), bars = chords.length, passes = s.passes || 1, out: Note[] = [], sw = (k: number) => (s.swing && Math.round(k * 2) % 2 === 0 && Math.round(k) % 2 === 1 ? s.swing : 0);
  for (const p of s.parts) for (let ps = 0; ps < passes; ps++) {
    if (p.on && !p.on.includes(ps)) continue; const lines = p.n.split('|').map(q => q.trim()).filter(Boolean);
    if (p.k === 'drum') { for (let b = 0; b < bars; b++) for (const l of lines[b % lines.length].split('/')) { const q = l.replace(/\s/g, ''); [...q].forEach((c, i) => { if (DRUMS.includes(c.toLowerCase()) || DRUMS.includes(c)) out.push({ t: (ps * bars + b + i / q.length) * s.steps * step, d: 0.1, i: c, m: [], v: p.v, pan: p.pan || 0 }); }); } continue; }
    let cur: Note | null = null;
    for (let b = 0; b < bars; b++) {
      const toks = lines[b % lines.length].split(/\s+/), k = s.steps / toks.length, ch = chordOf(s, chords[b]);
      toks.forEach((tk, i) => { const at = (ps * bars + b) * s.steps + i * k; if (tk === '-') { if (cur) cur.d += k; return; } cur = null; if (tk === '.') return;
        const n = parseInt(tk.replace(/\D/g, '') || '0'); let m: number[]; if (p.k === 'mel') m = [deg(s, tk, p.oct)]; else if (p.k === 'chord') m = ch.map(q => q + 12 * (p.oct || 0)); else if (p.k === 'bass') m = [(tk[0] === '5' ? ch[2] : tk[0] === '3' ? ch[1] : ch[0] + (tk[0] === '8' ? 12 : 0)) + 12 * (p.oct || 0)]; else m = [ch[n % ch.length] + 12 * (Math.floor(n / ch.length) + (p.oct || 0))];
        cur = { t: at + sw(at), d: k, i: p.i, m, v: p.v * (i === 0 ? 1.08 : 1), pan: p.pan || 0 }; out.push(cur); });
      if (p.k === 'chord' || p.k === 'bass') cur = null;
    }
  }
  for (const n of out) if (n.m.length) { n.t *= step; n.d *= step; } return { notes: out.sort((a, b) => a.t - b.t), len: bars * passes * s.steps * step };
}

// ───────── instruments ─────────
type Osc = [OscillatorType, number, number];
interface Inst { o: Osc[]; a: number; d?: number; s: number; r: number; lp?: [number, number, number]; bp?: number[]; vib?: number; air?: number; fm?: [number, number]; rev: number; g: number }
const INST: Record<string, Inst> = {
  box: { o: [['sine', 1, 1], ['sine', 3.01, 0.2], ['sine', 5.43, 0.06]], a: 0.002, d: 1.3, s: 0, r: 0.3, rev: 0.5, g: 0.5 },
  bell: { o: [['sine', 1, 1]], a: 0.003, d: 2.2, s: 0, r: 0.4, fm: [3.5, 1.7], rev: 0.65, g: 0.4 },
  kalimba: { o: [['sine', 1, 1], ['triangle', 2.76, 0.12]], a: 0.003, d: 0.6, s: 0, r: 0.2, rev: 0.4, g: 0.55 },
  pluck: { o: [['triangle', 1, 1], ['sawtooth', 1.003, 0.25]], a: 0.004, d: 0.7, s: 0, r: 0.2, lp: [3400, 700, 0.2], rev: 0.25, g: 0.42 },
  glass: { o: [['triangle', 1, 0.7], ['sine', 2, 0.35]], a: 0.004, d: 0.45, s: 0, r: 0.2, rev: 0.6, g: 0.34 },
  flute: { o: [['triangle', 1, 1], ['sine', 2, 0.16]], a: 0.07, s: 0.9, r: 0.2, vib: 9, air: 0.05, rev: 0.45, g: 0.42 },
  reed: { o: [['square', 1, 0.4], ['triangle', 1, 0.7]], a: 0.05, s: 0.85, r: 0.16, lp: [1300, 1100, 0.3], vib: 7, rev: 0.35, g: 0.36 },
  accord: { o: [['square', 1, 0.35], ['sawtooth', 1.005, 0.4], ['square', 2, 0.12]], a: 0.035, s: 0.85, r: 0.09, lp: [2100, 1700, 0.3], vib: 4, rev: 0.25, g: 0.26 },
  pad: { o: [['sawtooth', 0.996, 0.5], ['sawtooth', 1.004, 0.5]], a: 0.8, s: 1, r: 1.2, lp: [420, 820, 1.2], rev: 0.6, g: 0.15 },
  choir: { o: [['sawtooth', 0.995, 0.5], ['sawtooth', 1.005, 0.5], ['triangle', 1, 0.6]], a: 0.45, s: 1, r: 0.9, bp: [620, 1080], vib: 10, rev: 0.75, g: 0.34 },
  bass: { o: [['triangle', 1, 0.55], ['sawtooth', 2, 0.3], ['square', 1, 0.3]], a: 0.005, d: 0.35, s: 0.45, r: 0.06, lp: [3600, 1500, 0.18], rev: 0.02, g: 0.34 },
  drone: { o: [['sawtooth', 0.997, 0.6], ['triangle', 1.003, 0.7]], a: 1.2, s: 1, r: 1.6, lp: [220, 420, 2], rev: 0.3, g: 0.34 },
  pulse: { o: [['square', 1, 0.55], ['square', 1.006, 0.3]], a: 0.008, d: 0.5, s: 0.6, r: 0.08, lp: [3000, 2200, 0.3], vib: 6, rev: 0.25, g: 0.36 },
  tick: { o: [['square', 1, 0.6]], a: 0.003, d: 0.14, s: 0, r: 0.05, lp: [2600, 900, 0.08], rev: 0.2, g: 0.16 },
  strs: { o: [['sawtooth', 0.996, 0.5], ['sawtooth', 1.004, 0.5]], a: 0.025, d: 0.3, s: 0.6, r: 0.12, lp: [2800, 1600, 0.25], rev: 0.35, g: 0.32 },
  brass: { o: [['sawtooth', 0.998, 0.55], ['sawtooth', 1.003, 0.5], ['square', 0.5, 0.18]], a: 0.045, s: 0.85, r: 0.14, lp: [1100, 3000, 0.09], vib: 6, rev: 0.35, g: 0.34 },
  organ: { o: [['sine', 1, 0.8], ['sine', 2, 0.45], ['sine', 3, 0.28], ['sine', 4, 0.18]], a: 0.01, s: 0.9, r: 0.08, rev: 0.4, g: 0.24 },
};
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
export class Synth {
  noise: AudioBuffer; dry: GainNode; wet: GainNode;
  constructor(public c: BaseAudioContext, out: AudioNode, room = 1.7) {
    const sr = c.sampleRate; this.noise = c.createBuffer(1, sr * 2, sr); const n = this.noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, Math.floor(sr * room), sr); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.4 * t); d[i] = lp * (1 - t) ** 2.6 * (i < sr * 0.012 ? 0.2 : 1); } }
    this.dry = c.createGain(); this.wet = c.createGain(); this.wet.gain.value = 0.9; const cv = c.createConvolver(); cv.buffer = ir; this.dry.connect(out); this.wet.connect(cv); cv.connect(out);
  }
  /** Loudness of the sound being started. */
  k = 1; private lanes = new WeakMap<AudioNode, Map<string, AudioNode>>();
  /** Notes with the same place and echo share one lane, which keeps phones cool. */
  private lane(out: AudioNode, rev: number, pan: number): AudioNode { let m = this.lanes.get(out); if (!m) this.lanes.set(out, (m = new Map())); const k = rev + '|' + pan; let e = m.get(k); if (!e) { const c = this.c; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; e = p; } else e = c.createGain(); e.connect(out); if (rev) { const s = c.createGain(); s.gain.value = rev; e.connect(s); s.connect((out as any).wet || this.wet); } m.set(k, e); } return e; }
  private bus(v: number, rev: number, pan: number, out?: AudioNode): GainNode { const g = this.c.createGain(); g.gain.value = v * this.k; g.connect(this.lane(out || this.dry, rev, pan)); return g; }
  note(name: string, midi: number, t: number, dur: number, v: number, pan = 0, out?: AudioNode) {
    const c = this.c, I = INST[name] || INST.box, f = hz(midi), top = this.bus(v * I.g, I.rev, pan, out), env = c.createGain(), sus = I.s > 0, end = sus ? t + dur + I.r * 1.6 : t + (I.d || 0.5) * 1.5; const G = env.gain;
    G.setValueAtTime(0, t); G.linearRampToValueAtTime(1, t + I.a); if (sus) { if (I.d) G.setTargetAtTime(I.s, t + I.a, I.d / 3); G.setTargetAtTime(0, t + Math.max(I.a, dur), I.r / 3); } else G.setTargetAtTime(0, t + I.a, (I.d || 0.5) / 4.2);
    let into: AudioNode = env; if (I.lp) { const q = c.createBiquadFilter(); q.type = 'lowpass'; const k = Math.min(2.2, Math.max(0.6, f / 330)); q.frequency.setValueAtTime(I.lp[0] * k, t); q.frequency.exponentialRampToValueAtTime(I.lp[1] * k, t + I.lp[2]); q.connect(env); into = q; }
    if (I.bp) { const mix = c.createGain(); for (const b of I.bp) { const q = c.createBiquadFilter(); q.type = 'bandpass'; q.frequency.value = b; q.Q.value = 1.6; mix.connect(q); q.connect(env); } into = mix; }
    let vb: GainNode | null = null; if (I.vib && dur > 0.25) { const l = c.createOscillator(); vb = c.createGain(); l.frequency.value = 5.3; vb.gain.setValueAtTime(0, t); vb.gain.linearRampToValueAtTime(I.vib, t + Math.min(0.5, dur * 0.7)); l.connect(vb); l.start(t); l.stop(end); }
    for (const [ty, r, a] of I.o) { const o = c.createOscillator(), g = c.createGain(); o.type = ty; o.frequency.value = f * r; g.gain.value = a; vb?.connect(o.detune); if (I.fm) { const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = f * I.fm[0]; mg.gain.setValueAtTime(f * I.fm[1], t); mg.gain.setTargetAtTime(0, t, 0.28); m.connect(mg); mg.connect(o.frequency); m.start(t); m.stop(end); } o.connect(g); g.connect(into); o.start(t); o.stop(end); }
    if (I.air) { const n = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise; n.loop = true; q.type = 'bandpass'; q.frequency.value = f * 2; q.Q.value = 3; g.gain.value = I.air * 3; n.connect(q); q.connect(g); g.connect(env); n.start(t, Math.random()); n.stop(end); }
    env.connect(top);
  }
  /** A tone that slides from one pitch to another. */
  tone(ty: OscillatorType, f0: number, f1: number, dur: number, v: number, o: { at?: number; a?: number; lp?: number; rev?: number; pan?: number; out?: AudioNode; hold?: number } = {}) {
    const c = this.c, t = (o.at ?? 0) + (o.out ? 0 : c.currentTime), s = c.createOscillator(), g = c.createGain(); s.type = ty; s.frequency.setValueAtTime(Math.max(1, f0), t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + (o.a ?? 0.004)); if (o.hold) g.gain.setValueAtTime(1, t + o.hold); g.gain.exponentialRampToValueAtTime(0.001, t + dur); const b = this.bus(v, o.rev ?? 0.12, o.pan || 0, o.out); if (o.lp) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = o.lp; s.connect(q); q.connect(g); } else s.connect(g); g.connect(b); s.start(t); s.stop(t + dur + 0.02);
  }
  hiss(dur: number, v: number, ty: BiquadFilterType, f0: number, f1: number, o: { at?: number; a?: number; q?: number; rev?: number; pan?: number; out?: AudioNode } = {}) {
    const c = this.c, t = (o.at ?? 0) + (o.out ? 0 : c.currentTime), s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; q.type = ty; q.Q.value = o.q ?? 0.8; q.frequency.setValueAtTime(f0, t); if (f1 !== f0) q.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + (o.a ?? 0.003)); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(q); q.connect(g); g.connect(this.bus(v, o.rev ?? 0.12, o.pan || 0, o.out)); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
  }
  drum(k: string, t: number, v: number, pan: number, out: AudioNode) {
    const o = { at: t, out, pan }; if (k === 'k') { this.tone('sine', 170, 50, 0.2, v * 0.75, { ...o, rev: 0.02 }); this.tone('triangle', 620, 210, 0.06, v * 0.5, { ...o, rev: 0.02 }); this.hiss(0.02, v * 0.4, 'lowpass', 3500, 3500, { ...o, rev: 0 }); }
    else if (k === 's') { this.hiss(0.19, v * 1.1, 'bandpass', 2100, 1500, { ...o, rev: 0.25 }); this.tone('triangle', 420, 230, 0.09, v * 0.5, { ...o, rev: 0.1 }); }
    else if (k === 'h') this.hiss(0.045, v * 0.5, 'highpass', 7500, 7500, { ...o, rev: 0.03 }); else if (k === 'o') this.hiss(0.24, v * 0.2, 'highpass', 7000, 7000, { ...o, rev: 0.08 });
    else if (k === 't') this.tone('sine', 190, 95, 0.28, v * 0.6, { ...o, rev: 0.25 }); else if (k === 'T') { this.tone('sine', 105, 42, 0.55, v, { ...o, rev: 0.35 }); this.hiss(0.09, v * 0.3, 'lowpass', 900, 300, { ...o, rev: 0.3 }); }
    else if (k === 'c') this.hiss(1.5, v * 0.26, 'highpass', 5200, 3800, { ...o, rev: 0.3 }); else if (k === 'r') this.tone('triangle', 1700, 1100, 0.035, v * 0.3, { ...o, rev: 0.2 });
    else if (k === 'b') this.hiss(0.1, v * 0.16, 'bandpass', 3800, 3000, { ...o, a: 0.02, rev: 0.1 }); else if (k === 'j') { for (const f of [5250, 6120, 7380]) this.tone('sine', f, f, 0.13, v * 0.05, { ...o, rev: 0.25 }); this.hiss(0.09, v * 0.1, 'highpass', 8000, 8000, { ...o, rev: 0.2 }); }
  }
  play(n: Note, t: number, out: AudioNode) { if (!n.m.length) this.drum(n.i, t, n.v, n.pan, out); else for (const m of n.m) this.note(n.i, m, t, n.d, n.v / Math.sqrt(n.m.length), n.pan, out); }
}

// ───────── sounds ─────────
type S = Synth; const seq = (s: S, i: string, notes: number[], gap: number, v: number, d = 0.12, at = 0) => notes.forEach((m, k) => s.note(i, m, s.c.currentTime + at + k * gap, d, v)); const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const FX: Record<string, (s: S, p: number) => void> = {
  campanada: s => { for (const [f, g, d] of [[98, 0.5, 1.5], [196.5, 0.35, 1.2], [233, 0.28, 0.9], [294, 0.16, 0.7], [523, 0.1, 0.4]] as const) s.tone('sine', f, f * 0.997, d, g, { rev: 0.35 }); s.hiss(0.04, 0.3, 'bandpass', 1400, 700); },
  sonajero: s => { for (let i = 0; i < 6; i++) { s.hiss(0.035, rnd(0.5, 0.9), 'bandpass', rnd(2200, 3600), 1800, { at: i * 0.075 }); s.tone('triangle', rnd(700, 1100), 500, 0.03, 0.06, { at: i * 0.075 + 0.02 }); } },
  platos: s => { for (let i = 0; i < 5; i++) s.tone('triangle', rnd(1500, 2600), rnd(1300, 2000), 0.09, 0.07, { at: i * 0.12 + rnd(0, 0.04) }); seq(s, 'box', [72, 76, 79, 84], 0.12, 0.6); },
  palmada: s => { s.hiss(0.05, 1, 'bandpass', 1900, 900, { rev: 0.35 }); s.tone('square', 240, 90, 0.05, 0.2, { lp: 1400 }); seq(s, 'brass', [67, 74, 79], 0.07, 0.6); },
  elige: s => s.tone('triangle', 880, 990, 0.06, 0.16), confirma: s => seq(s, 'pulse', [76, 83], 0.055, 0.5, 0.06), atras: s => s.tone('triangle', 620, 440, 0.08, 0.16), fallo: s => { s.tone('square', 190, 150, 0.14, 0.12, { lp: 900 }); }, gira: s => s.hiss(0.16, 0.2, 'bandpass', 700, 2200),
  texto: s => s.tone('triangle', rnd(480, 560), 500, 0.035, 0.08), voz: s => { const b = rnd(260, 420); for (let i = 0; i < 4; i++) s.tone('square', b * rnd(0.9, 1.2), b * rnd(0.85, 1.15), 0.05, 0.05, { at: i * 0.065, lp: 1500 }); }, ping: s => seq(s, 'bell', [84, 91], 0.09, 0.7),
  paso: (s, p) => s.hiss(0.05, 0.35 * p, 'lowpass', rnd(700, 1000), 300, { rev: 0.05 }), salto: s => { s.tone('sine', 260, 520, 0.14, 0.16); s.hiss(0.12, 0.1, 'bandpass', 900, 1800); }, caida: s => { s.tone('sine', 700, 90, 0.42, 0.22); s.hiss(0.16, 0.5, 'lowpass', 500, 120, { at: 0.38 }); },
  tajo: s => { s.hiss(0.13, 0.42, 'bandpass', 1200, 5200, { q: 1.4 }); }, lanza: s => s.hiss(0.18, 0.32, 'bandpass', 500, 1900, { q: 1.2 }), flecha: s => { s.hiss(0.14, 0.34, 'highpass', 1800, 5200); s.tone('triangle', 520, 180, 0.07, 0.2); }, conjuro: s => { for (let i = 0; i < 5; i++) s.tone('sine', 520 * 1.26 ** i, 540 * 1.26 ** i, 0.22, 0.08, { at: i * 0.045, rev: 0.6 }); },
  golpe: s => { const q = rnd(0.92, 1.09); s.hiss(0.1, 0.8, 'lowpass', 3600 * q, 500); s.tone('triangle', 230 * q, 75, 0.14, 0.7); s.tone('square', 900 * q, 320, 0.035, 0.16); }, critico: s => { s.hiss(0.2, 0.75, 'lowpass', 5200, 500, { rev: 0.4 }); s.tone('sawtooth', 240, 48, 0.28, 0.5, { lp: 1400 }); s.tone('square', 1500, 700, 0.09, 0.12); }, empuje: s => { s.hiss(0.16, 0.5, 'lowpass', 900, 200); s.tone('sine', 130, 60, 0.18, 0.5); },
  cura: s => seq(s, 'box', [72, 76, 79, 84], 0.06, 0.7), bien: s => seq(s, 'box', [76, 81, 88], 0.05, 0.55), mal: s => { s.tone('sawtooth', 300, 170, 0.28, 0.1, { lp: 900, rev: 0.3 }); s.tone('sawtooth', 318, 160, 0.28, 0.1, { lp: 900 }); }, muere: s => { s.tone('triangle', 420, 60, 0.5, 0.3, { rev: 0.4 }); s.hiss(0.45, 0.26, 'bandpass', 2400, 300, { rev: 0.4 }); }, levanta: s => seq(s, 'pluck', [60, 67, 72, 76], 0.07, 0.9),
  remate: s => { s.hiss(0.7, 0.9, 'lowpass', 2600, 90, { rev: 0.5 }); s.tone('sine', 130, 34, 0.7, 0.9); s.tone('square', 700, 180, 0.09, 0.25, { lp: 2600 }); [[60, 0.1], [67, 0.1], [72, 0.16], [76, 0.22]].forEach(([m, t]) => s.note('brass', m, s.c.currentTime + t, 0.5, 0.35)); },
  derrota: s => { [[57, 0], [56, 0.45], [53, 0.9], [52, 1.35]].forEach(([m, t]) => { s.note('reed', m, s.c.currentTime + t, 0.5, 0.9); s.note('pad', m - 12, s.c.currentTime + t, 0.7, 1.2); }); }, victoria: s => { const n = s.c.currentTime; [[67, 0, 0.12], [72, 0.13, 0.12], [76, 0.26, 0.12], [79, 0.39, 0.32], [76, 0.74, 0.12], [79, 0.87, 0.12], [84, 1, 0.9]].forEach(([m, t, d]) => { s.note('brass', m, n + t, d, 0.95); s.note('brass', m - 12, n + t, d, 0.5); }); s.note('pad', 60, n + 1, 1, 1.4); s.note('pad', 64, n + 1, 1, 1.4); for (let i = 0; i < 6; i++) s.note('box', 84 + [0, 4, 7, 12, 16, 19][i], n + 1 + i * 0.06, 0.3, 0.5); },
  jefe: s => { const n = s.c.currentTime; s.tone('sine', 70, 34, 1.8, 0.9, { rev: 0.6, hold: 0.4 }); s.hiss(1.2, 0.3, 'lowpass', 300, 1800, { a: 0.7, rev: 0.5 }); [38, 44, 50].forEach(m => s.note('choir', m + 12, n + 0.15, 1.6, 1.2)); }, batalla: s => { const n = s.c.currentTime; [50, 57, 62].forEach((m, i) => s.note('brass', m, n + i * 0.09, 0.35, 0.9)); s.tone('sine', 110, 42, 0.5, 0.8, { rev: 0.4 }); s.hiss(0.9, 0.2, 'highpass', 4500, 4500, { rev: 0.3 }); },
  nivel: s => { const n = s.c.currentTime; [67, 72, 76, 79, 76, 84].forEach((m, i) => { const at = n + [0, 0.09, 0.18, 0.27, 0.4, 0.5][i], d = i === 5 ? 0.6 : 0.08; s.note('brass', m, at, d, 0.7); s.note('box', m + 12, at, d, 0.8); }); s.note('pad', 60, n + 0.5, 0.6, 1); s.note('pad', 64, n + 0.5, 0.6, 1); }, bolos: s => { s.tone('sine', 90, 60, 0.35, 0.5); for (let i = 0; i < 9; i++) { const at = 0.1 + i * 0.035 + Math.random() * 0.03; s.tone('triangle', 620 + Math.random() * 520, 380, 0.09, 0.42, { at }); s.hiss(0.05, 0.3, 'bandpass', 1800, 1200, { at }); } }, bola: s => { s.hiss(0.13, 0.7, 'lowpass', 2600, 500, { rev: 0.05 }); s.tone('sine', 210, 90, 0.1, 0.4); s.hiss(0.2, 0.18, 'highpass', 5000, 7000, { at: 0.03 }); }, duo: s => { seq(s, 'brass', [72, 79], 0.07, 0.6, 0.16); seq(s, 'bell', [84, 91], 0.07, 0.5); }, cascabel: s => { for (let i = 0; i < 5; i++) s.drum('j', s.c.currentTime + i * 0.09, i % 2 ? 1.6 : 2.4, 0, s.dry); },
  set: s => { const n = s.c.currentTime; [[48, 0], [60, 0], [64, 0], [67, 0], [72, 0.02], [79, 0.05]].forEach(([m, t]) => s.note('brass', m, n + t, 0.9, 0.55)); for (let i = 0; i < 12; i++) s.note('box', 72 + [0, 4, 7, 12, 16, 19, 24, 19, 24, 28, 31, 36][i], n + i * 0.055, 0.3, 0.6); s.tone('sine', 90, 36, 0.7, 0.8, { rev: 0.4 }); s.hiss(1.1, 0.24, 'highpass', 4000, 9000, { rev: 0.4 }); },
  junta: s => { const n = s.c.currentTime; s.hiss(0.34, 0.5, 'bandpass', 400, 5200, { a: 0.26, rev: 0.3 }); [[55, 0.3], [62, 0.3], [67, 0.34], [71, 0.38], [74, 0.42], [79, 0.46]].forEach(([m, t]) => s.note('brass', m, n + t, 0.6, 0.8)); for (let i = 0; i < 8; i++) s.note('box', 67 + [0, 4, 7, 12, 16, 19, 24, 28][i], n + 0.3 + i * 0.05, 0.3, 0.5); s.tone('sine', 98, 40, 0.6, 0.8, { at: 0.3, rev: 0.3 }); },
  cinta: s => { s.hiss(0.22, 0.16, 'bandpass', 600, 2400); s.tone('triangle', 330, 440, 0.12, 0.12, { at: 0.06 }); }, turno: s => seq(s, 'pluck', [69, 76, 81], 0.07, 0.8), turnoE: s => seq(s, 'strs', [57, 56, 50], 0.09, 1, 0.12), amenaza: s => { s.tone('square', 220, 233, 0.32, 0.1, { lp: 1000 }); s.tone('square', 233, 247, 0.32, 0.1, { at: 0.16, lp: 1000 }); }, aparece: s => { s.tone('sine', 180, 760, 0.3, 0.16, { rev: 0.5 }); s.hiss(0.3, 0.16, 'bandpass', 600, 3000, { rev: 0.4 }); },
  objeto: s => seq(s, 'pluck', [72, 79, 84], 0.06, 0.8), cofre: s => { s.hiss(0.14, 0.3, 'bandpass', 500, 900, { q: 3 }); seq(s, 'box', [67, 72, 76, 79, 84], 0.07, 0.8, 0.2, 0.12); }, moneda: s => { s.tone('square', 1180, 1180, 0.05, 0.09); s.tone('square', 1580, 1580, 0.2, 0.09, { at: 0.05 }); }, equipa: s => { s.hiss(0.05, 0.4, 'bandpass', 2600, 1800, { q: 4 }); s.tone('triangle', 520, 780, 0.1, 0.2, { at: 0.03 }); }, fragua: s => { for (const t of [0, 0.17, 0.42]) { s.tone('triangle', 1560, 1500, 0.4, 0.2, { at: t, rev: 0.4 }); s.tone('sine', 2470, 2440, 0.5, 0.12, { at: t, rev: 0.4 }); s.hiss(0.03, 0.4, 'highpass', 3000, 3000, { at: t }); } }, sello: s => { s.tone('sine', 520, 130, 0.6, 0.3, { rev: 0.7 }); seq(s, 'bell', [62, 69, 74], 0.08, 0.9); },
  madera: s => { s.hiss(0.1, 0.55, 'bandpass', 900, 400, { q: 2 }); s.hiss(0.07, 0.35, 'bandpass', 1500, 700, { at: 0.05, q: 3 }); }, cristal: s => { for (let i = 0; i < 6; i++) s.tone('sine', rnd(1800, 5200), rnd(1500, 4200), 0.28, 0.07, { at: i * 0.022, rev: 0.6 }); s.hiss(0.1, 0.3, 'highpass', 4000, 6000); }, explosion: s => { s.hiss(0.6, 0.9, 'lowpass', 2600, 90, { rev: 0.4 }); s.tone('sine', 120, 32, 0.6, 0.9); }, tierra: s => { s.hiss(0.45, 0.7, 'lowpass', 420, 90, { a: 0.03 }); s.tone('sine', 80, 40, 0.4, 0.6); },
  fuego: s => { s.hiss(0.5, 0.5, 'bandpass', 500, 1600, { a: 0.05, q: 0.6 }); s.tone('sawtooth', 110, 60, 0.35, 0.14, { lp: 500 }); }, hielo: s => { for (let i = 0; i < 4; i++) s.tone('triangle', 2100 + i * 420, 2300 + i * 420, 0.2, 0.09, { at: i * 0.03, rev: 0.6 }); s.hiss(0.25, 0.2, 'highpass', 5000, 8000); }, rayo: s => { s.hiss(0.28, 0.8, 'highpass', 900, 3800, { rev: 0.4 }); s.tone('sawtooth', 1300, 70, 0.24, 0.2); s.tone('sine', 90, 36, 0.5, 0.6, { at: 0.05 }); }, viento: s => s.hiss(0.55, 0.5, 'bandpass', 400, 2200, { a: 0.18, q: 1.5, rev: 0.3 }), luz: s => { seq(s, 'bell', [79, 83, 86, 91], 0.04, 0.8); }, sombra: s => { s.tone('sawtooth', 90, 200, 0.45, 0.2, { a: 0.2, lp: 700, rev: 0.6 }); s.tone('sawtooth', 96, 180, 0.45, 0.2, { a: 0.2, lp: 700, rev: 0.6 }); },
};
/** Loudness of each sound, set by measuring its peak, so none of them jumps out. */
const LV: Record<string, number> = { junta: 0.8, golpe: 1.6, critico: 1.3, elige: 1.1, confirma: 1.4, gira: 2, cinta: 1.7, texto: 1.4, voz: 2.5, fallo: 1.7, ping: 0.6, equipa: 1.6, moneda: 2.4, objeto: 0.65, bien: 0.5, mal: 1.9, paso: 1.4, caida: 1.4, tajo: 2.7, lanza: 4, flecha: 0.9, empuje: 1.2, conjuro: 2.7, aparece: 1.5, amenaza: 2, fuego: 2, hielo: 1.2, rayo: 0.9, viento: 2.2, luz: 0.45, sombra: 1.9, madera: 3, explosion: 0.85, cura: 0.5, muere: 1.3, levanta: 0.7, batalla: 0.8, cofre: 0.45, jefe: 0.7, nivel: 0.7, cascabel: 2.2, bola: 1.3, duo: 0.8, set: 0.75, victoria: 0.8, sello: 0.65, turno: 0.7, turnoE: 1.2, fragua: 0.7 };
export const playFx = (s: Synth, n: string, p = 1) => { s.k = LV[n] ?? 1; FX[n]?.(s, p); s.k = 1; };

// ───────── the live part ─────────
let ac: AudioContext | null = null, fxS: Synth, muS: Synth, muG: GainNode, fxG: GainNode; const last: Record<string, number> = {};
interface Deck { key: string; g: GainNode; notes: Note[]; len: number; t0: number; i: number; amb: AudioNode[] }
let deck: Deck | null = null, want = '', cache = new Map<string, { notes: Note[]; len: number }>();
/** With both sliders at zero, whatever else is playing on an iPhone goes on playing. */
const session = () => { try { const s = (navigator as any).audioSession; if (s) s.type = cfg.music || cfg.sfx ? 'playback' : 'ambient'; } catch { /* older iOS */ } };
/** iPhones only let sound start from a tap, and take it away after a call or a lock screen. Called on every touch until it runs. */
export function unlockAudio() {
  if (document.hidden) return; if (!ac) { const C = window.AudioContext || (window as any).webkitAudioContext; if (!C) return; session();
    ac = new C({ latencyHint: 'interactive' }); const out = ac.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 5; out.attack.value = 0.004; out.release.value = 0.2; out.connect(ac.destination); muG = ac.createGain(); fxG = ac.createGain(); muG.connect(out); fxG.connect(out); fxS = new Synth(ac, fxG, 1.2); muS = new Synth(ac, muG, 1.9); volumes(); setInterval(pump, 180); }
  if (ac.state !== 'running') void ac.resume().then(() => { if (want) change(want); }).catch(() => {}); else if (want && deck?.key !== want) change(want); /* the place may have changed while a call had the sound */
}
/** Lowers the music for a moment so a fanfare or a silence can be heard. */
let ducked = 0;
export function duck(to: number, secs: number) { if (!ac) return; const t = ac.currentTime; muG.gain.cancelScheduledValues(t); muG.gain.setTargetAtTime(cfg.music ** 1.6 * 0.85 * to, t, 0.04); clearTimeout(ducked); ducked = window.setTimeout(() => { if (ac) muG.gain.setTargetAtTime(cfg.music ** 1.6 * 0.85, ac.currentTime, 0.35); }, secs * 1000); }
/** A buzz, or a nudge of the screen on phones that can’t buzz. */
export const buzz = (p: number | number[]) => { if (navigator.vibrate) navigator.vibrate(p); else if (!cfg.calm) document.getElementById('ui')?.animate([{ translate: '0' }, { translate: '-3px 1px' }, { translate: '3px -1px' }, { translate: '0' }], { duration: 150 }); };
export const volumes = () => { if (!ac) return; session(); const t = ac.currentTime; muG.gain.setTargetAtTime(cfg.music ** 1.6 * 0.85, t, 0.05); fxG.gain.setTargetAtTime(cfg.sfx ** 1.6, t, 0.02); };
export function sfx(n: string, p = 1) { if (!ac || ac.state !== 'running' || !cfg.sfx) return; const t = ac.currentTime; if (!FX[n] || t - (last[n] ?? -1) < 0.045) return; last[n] = t; playFx(fxS, n, p); }
/** The place chooses the tune, and a fight or a guardian may bring its own. */
export function music(place: string, fight = '') { const key = [`${place}_${fight}`, fight && `${place}_fight`, place, 'nieve'].find(k => k && SCORES[k]) || ''; if (key === want) return; want = key; if (ac?.state === 'running') change(key); }
function change(key: string) {
  if (!ac || deck?.key === key) return; const t = ac.currentTime, old = deck, quick = /_/.test(key) || /_/.test(old?.key || ''); if (old) { old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, quick ? 0.18 : 0.5); setTimeout(() => { old.g.disconnect(); ((old.g as any).wet as AudioNode).disconnect(); old.amb.forEach(a => { try { (a as AudioScheduledSourceNode).stop?.(); } catch { /* already stopped */ } a.disconnect(); }); }, 2600); }
  const s = SCORES[key]; if (!s) { deck = null; return; } let c = cache.get(key); if (!c) cache.set(key, (c = notesOf(s))); const g = ac.createGain(), wet = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(s.gain ?? 1, t + (quick ? 0.25 : 1.4)); g.connect(muS.dry); (g as any).wet = wet; wet.connect(muS.wet);
  g.gain.value = 0; const amb = s.amb ? ambience(s.amb, g) : []; deck = { key, g, notes: c.notes, len: c.len, t0: t + (quick ? 0.35 : 0.7), i: 0, amb }; pump();
}
function ambience(k: string, out: AudioNode): AudioNode[] {
  const c = ac!, n = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); n.buffer = muS.noise; n.loop = true; const A: Record<string, [BiquadFilterType, number, number, number, number]> = { wind: ['bandpass', 420, 0.8, 0.05, 0.03], forest: ['bandpass', 2600, 0.5, 0.012, 0.007], cave: ['lowpass', 240, 0.6, 0.07, 0.03], rift: ['bandpass', 170, 1.4, 0.16, 0.09], fire: ['lowpass', 520, 0.3, 0.035, 0.012] }; const a = A[k] || A.wind;
  q.type = a[0]; q.frequency.value = a[1]; q.Q.value = a[2]; g.gain.value = a[3]; l.frequency.value = 0.13; lg.gain.value = a[4]; l.connect(lg); lg.connect(g.gain); n.connect(q); q.connect(g); g.connect(out); n.start(0, Math.random()); l.start(); return [n, l, g];
}
/** Keeps about a second of notes queued. Late notes are dropped instead of piling up. */
function pump() { const d = deck; if (!ac || !d || ac.state !== 'running') return; const now = ac.currentTime, until = now + 1.1; for (let guard = 0; guard < 400; guard++) { if (d.i >= d.notes.length) { d.i = 0; d.t0 += d.len; if (d.t0 + d.len < now) d.t0 = now + 0.1; } const n = d.notes[d.i], t = d.t0 + n.t; if (t > until) break; d.i++; if (t >= now - 0.02 && cfg.music > 0) muS.play(n, Math.max(now, t), d.g); } }
if (typeof document !== 'undefined') { for (const e of ['pointerup', 'touchend', 'keydown']) document.addEventListener(e, unlockAudio, { passive: true, capture: true }); document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) void ac.suspend(); else void ac.resume().catch(() => {}); }); }
