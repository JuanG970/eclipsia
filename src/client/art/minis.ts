import { Pix } from './pix';
import { cape, CLOTH, CX, DARK, Dress, drawWeapon, enlarged, FH, FOOT, Frame, FW, GOLD, HAIR, head, LEATHER, SKINS, STEEL, UP } from './people';

/** The same people, three quarters of a tile tall: a big head on a short body, flat colours, and one thing each to know them by. */
export function mini(d: Dress, fr: Frame, back: boolean): Pix {
  if (fr === 'down') return fallen(mini(d, 'hurt', false));
  const p = new Pix(FW, FH); p.plain = true; const L = d.look, sp = L.species, skin = (SKINS[sp] || SKINS.aureliano)[L.skin % 8], hair = HAIR[L.hairColor % 10], c1 = CLOTH[L.c1 % 10], c2 = CLOTH[L.c2 % 10], pr = d.prof, ac = c1 === c2 ? '#f0e4c4' : c2;
  const robe = ['hechicero', 'sanador', 'geomante', 'armonista'].includes(pr), steel = pr === 'guardian', walk = fr.startsWith('walk');
  let bob = fr === 'idle1' ? 1 : fr === 'walk1' || fr === 'walk3' ? -1 : 0, lean = 0, la = [0, 0], ra = [0, 0], ll = 0, rl = 0, turn = -1.1, low = 0;
  if (fr === 'walk0') { ll = 2; rl = -2; la = [-1, 0]; ra = [1, 0]; } if (fr === 'walk2') { ll = -2; rl = 2; la = [1, 0]; ra = [-1, 0]; }
  if (fr === 'wind') { lean = -2; ra = [-3, -5]; turn = -2.5; ll = -1; rl = 1; } if (fr === 'hit') { lean = 3; ra = [5, -2]; turn = -0.05; ll = -2; rl = 3; } if (fr === 'cast') { ra = [2, -7]; la = [-2, -6]; turn = -1.45; bob = -1; } if (fr === 'hurt') { lean = -2; ra = [2, -2]; la = [-2, -2]; turn = -0.4; } if (fr === 'sit') { low = 3; ra = [1, 1]; turn = -0.2; }
  const hip = FOOT - 5 + low, sh = hip - 7 + (fr === 'sit' ? 0 : bob), cx = CX + lean * 0.5, hx = CX + lean, hy = sh - 5, w = steel ? 5.4 : 4.4, cloth = steel ? STEEL : c1;
  const hand = (s: 1 | -1) => (s > 0 ? [cx + w + 1.6 + ra[0], sh + 5.4 + ra[1]] : [cx - w - 1.6 + la[0], sh + 5.4 + la[1]]) as [number, number];
  const arm = (s: 1 | -1) => { const [x, y] = hand(s); p.limb(cx + s * (w - 0.4), sh + 1.6, x, y, 1.9, robe ? 2.1 : 1.6, pr === 'cronoguardian' ? DARK : cloth); p.ball(x, y + 0.4, 1.3, 1.3, steel ? DARK : skin); };
  const hold = () => { const [x, y] = hand(1); drawWeapon(p, d.weapon, x, y, back ? turn - 0.15 : turn, d.metal || STEEL, fr, 0.8); };
  if (!back) cape(p, pr, cx, sh, hip - 1, c1, c2, fr, false);
  if (back) { hold(); arm(1); } else arm(-1);
  const boot = steel ? '#7f8ca6' : LEATHER, legs = steel ? '#5a6780' : pr === 'picaro' ? DARK : '#5a4a58';
  if (fr === 'sit') { p.limb(cx, hip, cx + 6, hip + 0.6, 2, 1.8, robe ? c1 : legs); p.ball(cx + 7, hip + 0.4, 1.9, 1.6, boot); } else for (const [s, o] of [[-1, ll], [1, rl]]) { const x = CX + s * 2.4, up = walk && o < 0 ? 1 : 0; p.limb(x + lean * 0.3, hip, x + o, FOOT - 2 - up, 1.9, 1.8, legs); p.ball(x + o + (back ? 0 : 0.6), FOOT - 1.2 - up, 2.4, 1.4, boot); }
  // one shape for the body, one belt, one thing at the neck
  if (robe) { const by = fr === 'sit' ? hip + 2 : FOOT - 2; p.poly([[cx - w, sh], [cx + w + 0.5, sh], [CX + w + 3.2 + rl * 0.4, by], [CX - w - 3 + ll * 0.4, by]], c1, { lx: 0.9, ly: 0.3 }); for (let x = Math.round(-w - 2 + ll * 0.4); x <= w + 2 + rl * 0.4; x++) p.px(CX + x, by - 1, ac); }
  else p.poly([[cx - w, sh], [cx + w + 0.5, sh], [cx + w + 0.5, hip + 2.4], [cx - w, hip + 2.4]], pr === 'cronoguardian' ? DARK : cloth, { lx: 0.9, ly: 0.3 });
  p.rect(Math.round(cx - w), hip - 1, Math.round(w * 2) + 1, 1, robe ? ac : steel ? c1 : LEATHER);
  if (steel) { p.ball(cx - w - 0.4, sh + 1, 2.4, 2.1, STEEL); p.ball(cx + w + 0.6, sh + 1, 2.4, 2.1, STEEL); if (!back) p.rect(Math.round(cx - 1), Math.round(sh + 2), 3, 4, c1); }
  else if (pr === 'alquimista' && !back) p.rect(Math.round(cx - 2), Math.round(sh + 2), 5, 7, '#d8c096');
  else if (pr === 'geomante') p.poly([[cx - 5.6, sh], [cx + 6, sh], [cx + 7, sh + 4], [cx - 6.6, sh + 4]], ac);
  if (['espadachin', 'arquero', 'explorador', 'picaro', 'armonista', 'cronoguardian', 'sanador'].includes(pr)) p.limb(cx - 3.4, sh + 0.4, cx + 3.8, sh + 0.4, 1.3, 1.3, pr === 'armonista' ? '#f4ecd8' : pr === 'picaro' ? c1 : pr === 'cronoguardian' ? GOLD : ac);
  if (back) { cape(p, pr, cx, sh, hip - 1, c1, c2, fr, true); if (pr === 'explorador') p.ball(cx, sh + 4, 4.2, 4.2, '#8a6238'); if (pr === 'arquero') p.limb(cx - 1, sh, cx + 2, sh + 6, 1.7, 1.5, LEATHER); arm(-1); }
  const top = d.big ? new Pix(FW, FH) : p; crown(top, d, hx, hy, skin, hair, c1, c2, back, fr);
  if (steel) { const [x, y] = hand(-1); p.poly([[x - 4, y - 5], [x + 4.6, y - 5], [x + 4.6, y + 2], [x + 0.4, y + 6], [x - 4, y + 2]], STEEL); if (!back) p.poly([[x - 2.6, y - 3.6], [x + 3.4, y - 3.6], [x + 3.4, y + 1.6], [x + 0.4, y + 4.2], [x - 2.6, y + 1.6]], c1); }
  if (!back) { arm(1); hold(); if (['lute', 'bow', 'spear', 'staff'].includes(d.weapon)) { const [x, y] = hand(1); p.ball(x, y, 1.3, 1.3, steel ? DARK : skin); } }
  for (let y = FOOT + 1; y < FH; y++) for (let x = 0; x < FW; x++) p.del(x, y); // no staff goes into the ground
  return (d.big ? enlarged(p, top, Math.round(hx), Math.round(sh + 1)) : p).outline();
}
/** The head comes from the same drawing as always. Whatever stands on top of it is pressed down, so nobody grows taller than their hat. */
function crown(p: Pix, d: Dress, x: number, y: number, skin: string, hair: string, c1: string, c2: string, back: boolean, fr: Frame) {
  const q = new Pix(FW, FH), Y = 30, X = Math.round(x), K = 0.72, cut = Y - 6; q.plain = true; head(q, d, X, Y, skin, hair, c1, c2, back, fr); const oy = Math.round(y) - Y;
  for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) { const sy = j >= cut ? j : cut - Math.round((cut - j) / K); const c = q.get(i, sy); if (c >= 0) p.set(i, j + oy, c, q.glow[sy * FW + i]); }
}
/** Lying on the ground, seen from the side. */
function fallen(s: Pix): Pix { const up = s.h - FH, q = new Pix(FW, s.h); for (let y = 0; y < s.h; y++) for (let x = 0; x < FW; x++) { const c = s.d[y * FW + x]; if (c >= 0) q.set(y - (up ? up + 4 : 14), up + FOOT - 6 + Math.round((x - CX) * 0.55), c); } return q.outline(); }
