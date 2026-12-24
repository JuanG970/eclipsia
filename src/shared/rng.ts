/** Deterministic RNG (mulberry32). The state is a plain number so it can be saved. */
export class Rng {
  constructor(public s: number) { this.s = s >>> 0; }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(a: number, b: number) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]; }
  shuffle<T>(a: readonly T[]): T[] {
    const r = [...a];
    for (let i = r.length - 1; i > 0; i--) { const j = this.int(0, i); [r[i], r[j]] = [r[j], r[i]]; }
    return r;
  }
  weighted<T>(a: readonly { w: number; v: T }[]): T {
    let t = this.next() * a.reduce((s, x) => s + x.w, 0);
    for (const x of a) { t -= x.w; if (t <= 0) return x.v; }
    return a[a.length - 1].v;
  }
}
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
