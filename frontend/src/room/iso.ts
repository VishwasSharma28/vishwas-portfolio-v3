// Isometric pixel-art room, ported from mini_room.py (Painter, themes, furniture, character, depth sort, A*).
export const N = 10, WALL_H = 6.6, HW = 20, HH = 10, ZU = 20, BASE_W = 440, BASE_H = 376, OX = BASE_W / 2, OY = WALL_H * ZU + 16;
export type Pt = [number, number, number];
export interface Theme { label: string; wall: string; floor: string; trim: string; wood: string; metal: string; fabric: string; bed: string; rug: string; amb: string; warm: string; rgb: string }
export const THEMES: Record<string, Theme> = {
  dark_gaming: { label: 'Dark Gaming', wall: '#1f2a4d', floor: '#34363f', trim: '#121a33', wood: '#6b4a3a', metal: '#2b2e3a', fabric: '#c2453f', bed: '#2f6f7a', rug: '#243b55', amb: '#1fd1c1', warm: '#ff9a3c', rgb: '#00e5ff' },
  cyberpunk: { label: 'Cyberpunk', wall: '#2b1650', floor: '#221c38', trim: '#140a2a', wood: '#4a2d63', metal: '#241f3d', fabric: '#f5d300', bed: '#b3216f', rug: '#3a1d6e', amb: '#00f0ff', warm: '#ff2e97', rgb: '#ff2ec4' },
  industrial: { label: 'Industrial Loft', wall: '#8a4f3d', floor: '#5b4b40', trim: '#37302d', wood: '#8c6239', metal: '#3a3a3c', fabric: '#5d6b52', bed: '#6e675c', rug: '#3f3a37', amb: '#e8c28a', warm: '#ffae45', rgb: '#ff8a1f' },
  minimalist: { label: 'Minimalist', wall: '#d9d6cf', floor: '#b9a488', trim: '#8f8a82', wood: '#d8bf96', metal: '#6d7075', fabric: '#7d8a94', bed: '#e8e4dc', rug: '#c9c2b4', amb: '#bfe3ea', warm: '#ffd08a', rgb: '#8ecae6' },
  cozy_night: { label: 'Cozy Night', wall: '#4a3452', floor: '#6a4433', trim: '#2b1d30', wood: '#8a5636', metal: '#463743', fabric: '#d9764a', bed: '#9c4f63', rug: '#7a3b3b', amb: '#9b7bd4', warm: '#ffb35c', rgb: '#ff9e66' },
};
// label, width(x), depth(y), height, kind
export const TYPES: Record<string, [string, number, number, number, 'floor' | 'top' | 'rug' | 'wall']> = {
  desk: ['Gaming desk', 5.2, 2, 1.9, 'floor'], chair: ['Gaming chair', 1.4, 1.4, 2.9, 'floor'], pc: ['RGB PC (click: colour cycle)', 0.8, 1.2, 1.8, 'top'],
  monitors: ['Dual monitors (Terminal)', 3, 0.5, 1.6, 'top'], keyboard: ['Keyboard (Files)', 2, 0.6, 0.15, 'top'], bed: ['Bed (nap)', 3, 4.6, 1.5, 'floor'],
  bookshelf: ['Bookshelf (Projects)', 0.9, 2.4, 4.2, 'floor'], cabinet: ['Cabinet (Achievements)', 1.6, 1.2, 1.5, 'floor'], plant: ['Floor plant', 1, 1, 2.2, 'floor'],
  succulent: ['Small plant', 0.5, 0.5, 0.8, 'top'], lamp: ['Floor lamp (click: light)', 0.8, 0.8, 4.1, 'floor'], speaker: ['Speaker', 0.5, 0.5, 0.9, 'top'],
  headphones: ['Headphones', 0.6, 0.6, 0.7, 'top'], rug: ['Rug', 4.2, 4.2, 0, 'rug'], window: ['Window (day / night)', 2.8, 0, 2.5, 'wall'],
  poster: ['Poster', 1.3, 0, 1.7, 'wall'], painting: ['ASCII portrait (About)', 2.5, 0, 1.8, 'wall'],
};
export interface Obj { id: number; type: string; x: number; y: number; z: number; wall: 'L' | 'R'; color: string; flip: boolean; style: number }
const o = (id: number, type: string, x = 0, y = 0, extra: Partial<Obj> = {}): Obj => ({ id, type, x, y, z: 0, wall: 'R', color: '', flip: false, style: 0, ...extra });
export const OBJECTS: Obj[] = [
  o(1, 'window', 5.2, 0, { z: 2.5, wall: 'L' }), o(2, 'poster', 3.4, 0, { z: 4.4 }), o(3, 'poster', 5.0, 0, { z: 4.6, style: 1 }), o(4, 'painting', 7.3, 0, { z: 2.9 }),
  o(5, 'rug', 3.4, 3.5), o(6, 'desk', 3, 0.1), o(7, 'monitors', 3.6, 0.25), o(8, 'pc', 7.3, 0.2), o(9, 'keyboard', 4.15, 1.3), o(10, 'speaker', 3.05, 0.35),
  o(11, 'speaker', 6.7, 0.2, { style: 1 }), o(12, 'headphones', 3.1, 1.3), o(13, 'chair', 4.5, 2.25), o(14, 'bed', 0.1, 4.7), o(15, 'bookshelf', 0.1, 0.9),
  o(16, 'lamp', 0.2, 3.5), o(17, 'cabinet', 8.35, 0.1), o(18, 'succulent', 8.9, 0.5), o(19, 'plant', 8.8, 2.5),
];
export const COLOR_KEY: Record<string, string> = { desk: 'wood', chair: 'fabric', pc: 'metal', monitors: 'metal', keyboard: 'metal', bed: 'bed', bookshelf: 'wood', cabinet: 'wood', plant: '#3f9b63', succulent: '#57b894', lamp: 'metal', speaker: 'metal', headphones: 'fabric', rug: 'rug', window: 'wood', poster: '', painting: 'wood' };

// ---------------------------------------------------------------- colours
const rgbOf = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => { t = Math.max(0, Math.min(1, t)); const A = rgbOf(a), B = rgbOf(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const light = (c: string, t: number) => mix(c, '#ffffff', t);
export const dark = (c: string, t: number) => mix(c, '#05060a', t);
export function hueShift(c: string, amt: number) {
  const [r, g, b] = rgbOf(c).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
  h = (h + amt) % 1; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = (t: number) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return '#' + [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const uni = (r: () => number, a: number, b: number) => a + (b - a) * r();

// ---------------------------------------------------------------- painter
export class P {
  hits: Path2D[] | null = null;
  constructor(public c: CanvasRenderingContext2D, public s: number, public ox = 0, public oy = 0, public oz = 0, public flip = false) {}
  pt(x: number, y: number, z = 0): [number, number] {
    if (this.flip) [x, y] = [y, x];
    x += this.ox; y += this.oy; z += this.oz;
    return [Math.round((OX + (x - y) * HW) * this.s), Math.round((OY + (x + y) * HH - z * ZU) * this.s)];
  }
  poly(pts: Pt[], fill: string, outline?: string) {
    const path = new Path2D(); pts.forEach((q, i) => { const [X, Y] = this.pt(...q); i ? path.lineTo(X, Y) : path.moveTo(X, Y); }); path.closePath();
    this.c.fillStyle = fill; this.c.fill(path); this.c.strokeStyle = outline ?? fill; this.c.lineWidth = 1; this.c.stroke(path); this.hits?.push(path);
  }
  line(pts: Pt[], fill: string, width = 1) {
    const c = this.c; c.beginPath(); pts.forEach((q, i) => { const [X, Y] = this.pt(...q); i ? c.lineTo(X, Y) : c.moveTo(X, Y); });
    c.strokeStyle = fill; c.lineWidth = Math.max(1, Math.round(width * this.s)); c.lineJoin = 'round'; c.stroke();
  }
  top(x0: number, x1: number, y0: number, y1: number, z: number, f: string, ol?: string) { this.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], f, ol); }
  fy(x0: number, x1: number, y: number, z0: number, z1: number, f: string, ol?: string) { this.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], f, ol); }
  fx(x: number, y0: number, y1: number, z0: number, z1: number, f: string, ol?: string) { this.poly([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], f, ol); }
  box(x: number, y: number, z: number, w: number, d: number, h: number, color: string, ol?: string) {
    const edge = ol ?? dark(color, 0.6), [a, b] = this.flip ? [color, dark(color, 0.28)] : [dark(color, 0.28), color];
    this.fy(x, x + w, y + d, z, z + h, a, edge); this.fx(x + w, y, y + d, z, z + h, b, edge); this.top(x, x + w, y, y + d, z + h, light(color, 0.14), edge);
  }
  disc(plane: 'x' | 'y' | 'z', cx: number, cy: number, cz: number, r: number, f: string, ol?: string, n = 10) { this.poly(ring(plane, cx, cy, cz, r, n), f, ol); }
}
export function ring(plane: string, cx: number, cy: number, cz: number, r: number, n = 10, phase = 0): Pt[] {
  const zr = (r * HW / ZU) * 0.9, out: Pt[] = [];
  for (let i = 0; i < n; i++) { const a = phase + (i * Math.PI * 2) / n, c = Math.cos(a), s = Math.sin(a); out.push(plane === 'x' ? [cx, cy + c * r, cz + s * zr] : plane === 'y' ? [cx + c * r, cy, cz + s * zr] : [cx + c * r, cy + s * r, cz]); }
  return out;
}

// ---------------------------------------------------------------- style + lights
export interface Fx { rain: boolean; rgb: boolean; rgbCycle: boolean; monitorGlow: boolean; lampLight: boolean; daynight: 'day' | 'night' | 'auto' }
export class Style {
  t: Theme; day: boolean; fx: Fx;
  constructor(theme: string, colors: { wall?: string; floor?: string; rgb?: string }, fx: Fx) {
    this.t = { ...(THEMES[theme] ?? THEMES.dark_gaming) }; this.fx = fx;
    (['wall', 'floor', 'rgb'] as const).forEach(k => { if (colors[k]) this.t[k] = colors[k]!; });
    const h = new Date().getHours(); this.day = fx.daynight === 'day' || (fx.daynight === 'auto' && h >= 7 && h < 18);
    if (this.day) (['wall', 'floor', 'trim', 'wood', 'metal', 'fabric', 'bed', 'rug'] as const).forEach(k => (this.t[k] = mix(this.t[k], '#fff3df', 0.2)));
  }
  get(k: keyof Theme) { return this.t[k]; }
}
export const footprint = (o: Obj): [number, number] => { const [, w, d] = TYPES[o.type]; return o.flip ? [d, w] : [w, d]; };
type Light = [number, number, number, string, number, number];
export function lightsFor(objs: Obj[], st: Style): Light[] {
  const k = st.day ? 0.4 : 1, out: Light[] = [[5, 0, WALL_H, st.get('amb'), 6.5, 0.22 * k], [0, 6, WALL_H, st.get('amb'), 5.5, 0.16 * k]];
  for (const o of objs) {
    if (o.type === 'lamp' && st.fx.lampLight) out.push([o.x + 0.4, o.y + 0.4, 3.6, st.get('warm'), 4.6, 0.62 * k]);
    else if (o.type === 'desk') { const [w, d] = footprint(o); out.push([o.x + w * 0.75, o.y + d * 0.5, 1.8, st.get('warm'), 3.6, 0.36 * k]); }
    else if (o.type === 'monitors' && st.fx.monitorGlow) out.push([o.x + 1.4, o.y + 0.8, 2.8, st.get('amb'), 3.2, 0.38 * k]);
    else if (o.type === 'window') { const a = o.x + 1.4; out.push([...(o.wall === 'L' ? [0.4, a] : [a, 0.4]), o.z + 0.6, st.day ? '#fff1cf' : '#ffb36b', 4.2, 0.34] as Light); }
  }
  return out;
}
function lit(base: string, x: number, y: number, z: number, ls: Light[]) {
  let c = base;
  for (const [lx, ly, lz, col, radius, strength] of ls) {
    const d = Math.sqrt((x - lx) ** 2 + (y - ly) ** 2 + ((z - lz) * 0.85) ** 2);
    if (d < radius) { let f = (1 - d / radius) ** 1.35 * strength; f = Math.floor(f * 20 + 0.5) / 20; if (f) c = mix(c, col, f); }
  }
  return c;
}
function drawShell(p: P, st: Style, ls: Light[], now: number) {
  const wall = st.get('wall'), floor = st.get('floor'), trim = st.get('trim'), t = 0.35;
  p.fy(-t, N, N, -0.7, 0, dark(floor, 0.45), dark(floor, 0.72)); p.fx(N, -t, N, -0.7, 0, dark(floor, 0.6), dark(floor, 0.72));
  p.fy(-t, 0, N, 0, WALL_H, dark(wall, 0.15), dark(wall, 0.65)); p.fx(N, -t, 0, 0, WALL_H, dark(wall, 0.35), dark(wall, 0.65));
  p.top(-t, 0, -t, N, WALL_H, light(wall, 0.22), dark(wall, 0.6)); p.top(-t, N, -t, 0, WALL_H, light(wall, 0.16), dark(wall, 0.6));
  const step = 0.5, zs = WALL_H / 12;
  for (let i = 0; i < N / step; i++) { const a = i * step; for (let j = 0; j < 12; j++) { const z = j * zs, g = i % 4 === 0 ? 0.05 : 0;
    p.fx(0, a, a + step, z, z + zs, lit(dark(wall, 0.14 + g), 0, a + step / 2, z + zs / 2, ls)); p.fy(a, a + step, 0, z, z + zs, lit(dark(wall, g), a + step / 2, 0, z + zs / 2, ls)); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const base = (i + j) % 2 === 0 ? floor : dark(floor, 0.09), c = lit(base, i + 0.5, j + 0.5, 0, ls); p.top(i, i + 1, j, j + 1, 0, c, dark(c, 0.3)); if ((i * 7 + j * 3) % 5 === 0) p.line([[i + 0.2, j + 0.7, 0], [i + 0.5, j + 0.7, 0]], light(c, 0.07)); }
  p.fx(0, 0, N, 0, 0.25, trim); p.fy(0, N, 0, 0, 0.25, light(trim, 0.08)); p.line([[0, 0, 0], [0, 0, WALL_H]], dark(wall, 0.55), 1.4);
  let strip = st.fx.rgb ? st.get('rgb') : dark(wall, 0.3); if (st.fx.rgb && st.fx.rgbCycle) strip = hueShift(strip, now * 0.06);
  p.line([[0, N, WALL_H - 0.22], [0, 0, WALL_H - 0.22], [N, 0, WALL_H - 0.22]], strip, 2.2);
  if (st.fx.rgb) p.line([[0, N, 0.27], [0, 0, 0.27], [N, 0, 0.27]], mix(strip, trim, 0.45), 1.2);
}

// ---------------------------------------------------------------- furniture
type Ctx = { p: P; col: string; st: Style; o: Obj; now: number; part?: 'base' | 'back'; ascii?: HTMLCanvasElement | null };
const glowOf = (st: Style) => (st.fx.rgb ? st.get('rgb') : '#59606e');
const D: Record<string, (c: Ctx) => void> = {
  desk({ p, col, st }) {
    const metal = st.get('metal'); p.box(0.15, 0.15, 0, 0.18, 0.18, 1.72, metal); p.box(0.15, 1.67, 0, 0.18, 0.18, 1.72, metal); p.box(3.95, 0.15, 0, 1.1, 1.7, 1.72, dark(col, 0.12));
    for (const z of [0.2, 0.72, 1.24]) { p.fy(4.08, 4.92, 1.85, z, z + 0.38, col, dark(col, 0.55)); p.line([[4.35, 1.85, z + 0.22], [4.65, 1.85, z + 0.22]], st.get('warm'), 1.3); }
    p.box(0, 0, 1.72, 5.2, 2, 0.18, col); p.top(0.35, 3.9, 0.75, 1.85, 1.9, dark(metal, 0.15)); if (st.fx.rgb) p.line([[0.05, 2, 1.74], [5.15, 2, 1.74]], st.get('warm'), 1.4);
  },
  chair({ p, col, st, part }) {
    const metal = st.get('metal');
    if (part !== 'back') {
      for (const [a, b] of [[[0.7, 0.7], [0.1, 0.35]], [[0.7, 0.7], [1.3, 0.35]], [[0.7, 0.7], [0.1, 1.1]], [[0.7, 0.7], [1.3, 1.1]], [[0.7, 0.7], [0.7, 1.38]]])
      { p.line([[a[0], a[1], 0.28], [b[0], b[1], 0.1]], dark(metal, 0.35), 2.4); p.box(b[0] - 0.1, b[1] - 0.1, 0, 0.2, 0.2, 0.14, dark(metal, 0.5)); }
      p.box(0.6, 0.6, 0.15, 0.2, 0.2, 0.75, metal); p.box(0.12, 0.12, 0.9, 1.16, 1.12, 0.28, col); p.box(0.02, 0.35, 1.4, 0.14, 0.7, 0.12, metal);
    }
    if (part !== 'base') {
      p.box(1.24, 0.35, 1.4, 0.14, 0.7, 0.12, metal); p.box(0.18, 1.14, 1.1, 1.04, 0.24, 0.95, col); p.box(0.32, 1.14, 2.05, 0.76, 0.24, 0.26, dark(col, 0.08));
      for (const x of [0.42, 0.92]) p.fy(x, x + 0.08, 1.38, 1.2, 2, light(col, 0.45)); p.fy(0.52, 0.88, 1.38, 2.09, 2.24, dark(col, 0.55));
    }
  },
  pc({ p, col, st, now }) {
    const glow = glowOf(st); p.box(0, 0, 0.06, 0.8, 1.2, 1.74, col); p.fx(0.8, 0.08, 1.12, 0.16, 1.7, dark(col, 0.65), light(col, 0.2)); p.fy(0.12, 0.68, 1.2, 0.3, 1.55, dark(col, 0.2), dark(col, 0.55)); p.line([[0.2, 1.2, 1.4], [0.55, 1.2, 1.4]], glow, 1.2);
    [0.43, 0.93, 1.43].forEach((z, i) => { const c = st.fx.rgb && st.fx.rgbCycle ? hueShift(glow, now * 0.12 + i * 0.12) : glow; p.disc('x', 0.81, 0.6, z, 0.3, dark(col, 0.4), c, 12);
      for (let k = 0; k < 3; k++) { const a = st.fx.rgb ? now * 5 + (k * Math.PI * 2) / 3 : (k * Math.PI * 2) / 3; p.poly([[0.815, 0.6, z], [0.815, 0.6 + Math.cos(a) * 0.24, z + Math.sin(a) * 0.22], [0.815, 0.6 + Math.cos(a + 0.7) * 0.24, z + Math.sin(a + 0.7) * 0.22]], c); }
      p.disc('x', 0.82, 0.6, z, 0.07, light(c, 0.6), undefined, 6); });
  },
  monitors({ p, col, st, now }) {
    const glow = st.fx.monitorGlow ? st.get('amb') : '#6f7b8c', screen = mix('#0a1220', glow, st.fx.monitorGlow ? 0.22 : 0.08), shift = st.fx.monitorGlow ? Math.floor(now * 1.6) : 0;
    [0, 1.55].forEach((x, i) => {
      p.box(x + 0.45, 0.05, 0, 0.55, 0.4, 0.07, col); p.box(x + 0.65, 0.12, 0.05, 0.14, 0.1, 0.45, col); p.box(x, 0.15, 0.38, 1.45, 0.13, 1.18, col); p.fy(x + 0.08, x + 1.37, 0.29, 0.47, 1.48, screen, glow);
      if (i === 0) for (let r = 0; r < 6; r++) { const z = 1.34 - r * 0.15, rr = r + shift, x0 = x + 0.18 + (rr % 3 ? 0.15 : 0), x1 = Math.min(x + 1.25, x0 + 0.35 + ((rr * 37) % 7) * 0.1); p.line([[x0, 0.3, z], [x1, 0.3, z]], [glow, st.get('warm'), light(glow, 0.5)][r % 3], 1.2); }
      else { p.fy(x + 0.1, x + 1.35, 0.295, 0.49, 0.85, mix(screen, st.get('warm'), 0.35)); p.disc('y', x + 0.75, 0.3, 0.95, 0.26, st.get('warm')); p.poly([[x + 0.1, 0.31, 0.49], [x + 0.55, 0.31, 0.95], [x + 0.95, 0.31, 0.55], [x + 1.15, 0.31, 0.8], [x + 1.35, 0.31, 0.49]], dark(screen, 0.35)); }
    });
  },
  keyboard({ p, col, st, now }) {
    const glow = st.fx.rgb ? (st.fx.rgbCycle ? hueShift(st.get('rgb'), now * 0.1) : st.get('rgb')) : light(col, 0.35); p.box(0, 0.05, 0, 1.45, 0.5, 0.09, col);
    for (let r = 0; r < 3; r++) { const y = 0.15 + r * 0.14; p.line([[0.1, y, 0.1], [1.35, y, 0.1]], mix(glow, col, r * 0.25), 0.9); } p.box(1.7, 0.17, 0, 0.22, 0.32, 0.1, col); p.line([[1.81, 0.19, 0.11], [1.81, 0.3, 0.11]], glow, 1);
  },
  bed({ p, col, st }) {
    const wood = st.get('wood'); p.box(0, 0, 0, 3, 0.25, 1.7, wood); p.fy(0.2, 2.8, 0.25, 0.95, 1.5, dark(wood, 0.2), dark(wood, 0.5)); p.box(0, 0.25, 0, 3, 4.35, 0.55, dark(wood, 0.1)); p.box(0.1, 0.25, 0.55, 2.8, 4.25, 0.38, '#d9d4cc');
    p.box(0.4, 0.4, 0.93, 2.2, 0.85, 0.25, '#f1ede4'); p.box(0.05, 1.7, 0.93, 2.9, 2.85, 0.18, col); p.box(0.05, 1.7, 1.11, 2.9, 0.4, 0.06, light(col, 0.35));
    for (const y of [2.6, 3.4]) p.line([[0.1, y, 1.12], [2.93, y, 1.12]], dark(col, 0.2), 1.4); p.box(0.05, 3.75, 1.11, 2.9, 0.55, 0.08, st.get('fabric'));
  },
  bookshelf({ p, col, st, o }) {
    const r = rng(o.id * 31 + o.style); p.box(0, 0, 0, 0.9, 2.4, 4.2, col); const books = [st.get('fabric'), st.get('amb'), st.get('warm'), '#6d78b8', '#c9c2a6', '#58896b'];
    for (let i = 0; i < 4; i++) { const z = 0.22 + i * 0.98; p.fx(0.9, 0.14, 2.26, z, z + 0.82, dark(col, 0.55), dark(col, 0.35)); let y = 0.2;
      while (y < 2.05) { let w = uni(r, 0.13, 0.24); const h = uni(r, 0.45, 0.74); if (r() < 0.18) { y += 0.22; continue; } w = Math.min(w, 2.2 - y); const c = books[Math.floor(r() * books.length)];
        p.fx(0.91, y, y + w, z, z + h, c, dark(c, 0.55)); p.line([[0.915, y + 0.02, z + h * 0.75], [0.915, y + w - 0.02, z + h * 0.75]], light(c, 0.4), 0.8); y += w; } }
    p.box(0.2, 0.3, 4.2, 0.5, 0.5, 0.35, st.get('warm')); p.box(0.25, 1.4, 4.2, 0.4, 0.6, 0.18, st.get('amb'));
  },
  cabinet({ p, col, st }) {
    for (const [x, y] of [[0.08, 0.08], [1.38, 0.98], [0.08, 0.98]]) p.box(x, y, 0, 0.14, 0.14, 0.2, dark(col, 0.4)); p.box(0, 0, 0.18, 1.6, 1.2, 1.32, col);
    for (const x of [0.1, 0.84]) p.fy(x, x + 0.66, 1.2, 0.3, 1.36, light(col, 0.08), dark(col, 0.5)); for (const x of [0.64, 0.94]) p.line([[x, 1.21, 0.72], [x, 1.21, 1]], st.get('warm'), 1.5); p.fx(1.6, 0.15, 1.05, 0.3, 1.36, dark(col, 0.2), dark(col, 0.5));
  },
  plant({ p, col, o }) {
    const pot = '#b9653f'; p.box(0.22, 0.22, 0, 0.56, 0.56, 0.6, pot); p.box(0.17, 0.17, 0.6, 0.66, 0.66, 0.14, light(pot, 0.1)); p.line([[0.5, 0.5, 0.7], [0.5, 0.5, 1.6]], '#5b4630', 1.8); leaves(p, rng(o.id * 17 + o.style), col, 0.5, 0.5, 0.95, 2.15, 0.3, 0.24, 22);
  },
  succulent({ p, col, o }) { p.box(0.1, 0.1, 0, 0.3, 0.3, 0.3, '#d8cdbb'); leaves(p, rng(o.id * 13 + o.style), col, 0.25, 0.25, 0.38, 0.65, 0.1, 0.13, 9); },
  lamp({ p, col, st }) {
    const on = st.fx.lampLight, shade = on ? st.get('warm') : light(col, 0.35); p.disc('z', 0.4, 0.4, 0.03, 0.36, dark(col, 0.2), dark(col, 0.6)); p.disc('z', 0.4, 0.4, 0.09, 0.3, col, dark(col, 0.5)); p.line([[0.4, 0.4, 0.09], [0.4, 0.4, 3.25]], light(col, 0.2), 2);
    const lo = ring('z', 0.4, 0.4, 3.1, 0.55, 12), hi = ring('z', 0.4, 0.4, 3.95, 0.32, 12), front = [11, 0, 1, 2, 3, 4, 5]; if (on) p.disc('z', 0.4, 0.4, 3.05, 0.5, light(shade, 0.7), undefined, 12);
    p.poly([...front.map(i => lo[i]), ...[...front].reverse().map(i => hi[i])], shade, dark(shade, 0.5)); p.poly(hi, light(shade, 0.35), dark(shade, 0.45)); p.line(front.map(i => lo[i]), light(shade, 0.55), 1.2);
  },
  speaker({ p, col, st }) { p.box(0, 0, 0, 0.5, 0.5, 0.9, col); const g = st.fx.rgb ? st.get('rgb') : light(col, 0.4); p.disc('y', 0.25, 0.51, 0.27, 0.17, dark(col, 0.65), g, 8); p.disc('y', 0.25, 0.52, 0.27, 0.06, light(col, 0.25), undefined, 6); p.disc('y', 0.25, 0.51, 0.66, 0.1, dark(col, 0.65), light(col, 0.3), 8); },
  headphones({ p, col, st }) {
    const metal = st.get('metal'); p.box(0.15, 0.15, 0, 0.3, 0.3, 0.07, metal); p.line([[0.3, 0.3, 0.05], [0.3, 0.3, 0.62]], light(metal, 0.3), 1.6);
    p.line(Array.from({ length: 9 }, (_, i) => { const a = (i * Math.PI) / 8; return [0.3 - 0.25 * Math.cos(a), 0.3 + 0.25 * Math.cos(a), 0.4 + 0.32 * Math.sin(a)] as Pt; }), dark(col, 0.15), 2.2); p.box(0, 0.45, 0.22, 0.18, 0.14, 0.28, col); p.box(0.46, 0, 0.22, 0.14, 0.18, 0.28, col);
  },
  rug({ p, col, st }) {
    const w = 4.2; p.top(0, w, 0, w, 0.01, col, dark(col, 0.45)); p.top(0.25, w - 0.25, 0.25, w - 0.25, 0.01, col, st.get('amb')); p.top(0.55, w - 0.55, 0.55, w - 0.55, 0.01, light(col, 0.08), dark(col, 0.25));
    for (const [r, c0] of [[1.2, st.get('warm')], [0.85, col], [0.4, st.get('amb')]] as [number, string][]) { const c = mix(c0, col, 0.3); p.top(w / 2 - r, w / 2 + r, w / 2 - r, w / 2 + r, 0.01, c, dark(c, 0.25)); }
  },
  window({ p, col, st, o, now }) {
    const w = 2.8, h = 2.5; p.fy(-0.16, w + 0.16, 0.01, -0.14, h + 0.14, col, dark(col, 0.6));
    const sky = st.day ? ['#8fd0f2', '#a7dcf5', '#c3e8f7', '#e2f3f6', '#fdf1d8'] : ['#1b1e46', '#35295c', '#6a3a68', '#b8566a', '#f2935a']; sky.forEach((c, i) => p.fy(0, w, 0.02, h - ((i + 1) * h) / 5, h - (i * h) / 5, c));
    const r = rng(o.id * 7); p.disc('y', 2.1, 0.03, 1.85, 0.27, st.day ? '#fff6c9' : '#ffe3ae'); let u = 0;
    while (u < w - 0.05) { const bw = Math.min(uni(r, 0.3, 0.55), w - u), bh = uni(r, 0.45, 1.3); p.fy(u, u + bw, 0.04, 0, bh, st.day ? '#6f93ad' : '#171532'); let z = 0.15;
      while (z < bh - 0.15) { let x = u + 0.08; while (x < u + bw - 0.1) { if (r() < 0.5) p.fy(x, x + 0.07, 0.05, z, z + 0.09, st.day ? '#cfe6f2' : r() < 0.5 ? '#ffc766' : '#ff9c4a'); x += 0.17; } z += 0.22; } u += bw; }
    if (st.fx.rain) { const rr = rng(o.id * 3); for (let i = 0; i < 34; i++) { const uu = uni(rr, 0.12, w - 0.02), z = uni(rr, 0, h), v = uni(rr, 2.6, 4.4), zz = (((z - now * v) % h) + h) % h; p.line([[uu, 0.06, Math.min(h, zz + 0.26)], [uu - 0.09, 0.06, zz]], '#a9d4ee', 0.7); } }
    const frame = light(col, 0.15); p.fy(w / 2 - 0.05, w / 2 + 0.05, 0.07, 0, h, frame, dark(col, 0.5)); p.fy(0, w, 0.07, h * 0.58, h * 0.58 + 0.09, frame, dark(col, 0.5)); p.box(-0.2, 0, -0.26, w + 0.4, 0.32, 0.16, frame);
    const cur = st.get('fabric'); for (const [u0, u1] of [[-0.34, 0.16], [w - 0.16, w + 0.34]]) { p.fy(u0, u1, 0.14, -0.05, h + 0.2, cur, dark(cur, 0.5)); p.line([[(u0 + u1) / 2, 0.15, 0], [(u0 + u1) / 2, 0.15, h + 0.1]], dark(cur, 0.22), 2); } p.line([[-0.45, 0.16, h + 0.24], [w + 0.45, 0.16, h + 0.24]], st.get('metal'), 2);
  },
  poster({ p, col, st, o }) {
    const w = 1.3, h = 1.7, style = o.style % 3, bg = col || ['#2b1c4a', '#101722', '#123c4a'][style]; p.fy(0, w, 0.03, 0, h, '#e9e2d0', '#14121c'); p.fy(0.09, w - 0.09, 0.04, 0.09, h - 0.09, bg);
    if (style === 0) { p.disc('y', 0.65, 0.05, 1.05, 0.34, st.get('warm')); p.poly([[0.1, 0.06, 0.1], [0.1, 0.06, 0.55], [0.45, 0.06, 0.95], [0.75, 0.06, 0.55], [0.95, 0.06, 0.75], [1.2, 0.06, 0.45], [1.2, 0.06, 0.1]], dark(st.get('amb'), 0.45)); }
    else if (style === 1) { ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'].forEach((row, rr) => [...row].forEach((bit, c) => { if (bit === '1') { const u = 0.23 + c * 0.12, z = 1.22 - rr * 0.13; p.fy(u, u + 0.12, 0.05, z, z + 0.13, st.get('fabric')); } })); p.line([[0.3, 0.05, 0.33], [1, 0.05, 0.33]], st.get('amb'), 2); }
    else { p.disc('y', 0.8, 0.05, 1.2, 0.23, '#f6e7b0'); [0.65, 0.46, 0.27].forEach((z, i) => p.line(Array.from({ length: 9 }, (_, k) => [0.15 + k * 0.125, 0.05, z + ((k + i) % 2 ? 0.08 : 0)] as Pt), mix(st.get('amb'), bg, i * 0.2), 2)); }
  },
  painting({ p, col, st, ascii }) { // your ASCII portrait, drawn on the wall plane
    const w = 2.5, h = 1.8; p.fy(-0.1, w + 0.1, 0.02, -0.1, h + 0.1, dark(col, 0.1), dark(col, 0.6)); p.fy(0, w, 0.04, 0, h, '#05100c', dark(col, 0.5));
    if (ascii) { const c = p.c, [x0, y0] = p.pt(0, 0.05, h), k = Math.min((w - 0.12) / ascii.width, (h - 0.12) / ascii.height), tw = ascii.width * k, th = ascii.height * k; c.save(); c.setTransform(HW * p.s, HH * p.s, 0, ZU * p.s, x0, y0); c.drawImage(ascii, (w - tw) / 2, (h - th) / 2, tw, th); c.restore(); }
  },
};
function leaves(p: P, r: () => number, col: string, cx: number, cy: number, z0: number, z1: number, spread: number, size: number, count: number) {
  const ls = Array.from({ length: count }, () => [uni(r, z0, z1), uni(r, -spread, spread), uni(r, -spread, spread)]).sort((a, b) => a[0] - b[0]);
  for (const [z, dx, dy] of ls) { const x = cx + dx, y = cy + dy, c = mix(dark(col, 0.35), light(col, 0.12), r()); p.poly([[x - size, y + size, z], [x, y, z + size * 1.1], [x + size, y - size, z], [x, y, z - size * 0.7]], c, dark(c, 0.45)); }
}

// ---------------------------------------------------------------- character
const SKIN = '#f0b995', HAIR = '#2e2030', HOODIE = '#5a6ee0', PANTS = '#33405f', SHOE = '#e8e4da';
export type Activity = 'auto' | 'computer' | 'relax' | 'sleep' | 'walk';
export class Character {
  state: 'sit' | 'stand' | 'sleep' | 'walk' = 'sit'; typing = true; pos: [number, number] = [5, 6]; path: [number, number][] = []; after: [string, boolean, string] = ['sit', true, 'chair'];
  until: number | null = null; step = 0; face: [boolean, boolean] = [false, true]; activity: Activity | null = null;
  static SPEED = 2.2;
  static ROUTINE: [string, boolean, string, number][] = [['sit', true, 'chair', 40], ['stand', false, 'window', 8], ['sleep', false, 'bed', 25], ['stand', false, 'shelf', 8], ['sit', false, 'chair', 15]];
  find(objs: Obj[], kind: string) { return objs.find(o => o.type === kind); }
  spot(objs: Obj[], name: string): [number, number] {
    const o = this.find(objs, ({ chair: 'chair', bed: 'bed', shelf: 'bookshelf', window: 'window' } as Record<string, string>)[name] ?? ''); let x: number, y: number;
    if (!o) [x, y] = ({ window: [2, 6], shelf: [2.4, 3] } as Record<string, [number, number]>)[name] ?? [5, 6];
    else if (name === 'window') { const a = o.x + 1.4; [x, y] = o.wall === 'L' ? [1.5, a] : [a, 3.4]; }
    else { let [lx, ly] = ({ chair: [2, 0.9], bed: [3.5, 2.6], shelf: [1.7, 1.2] } as Record<string, [number, number]>)[name]; if (o.flip) [lx, ly] = [ly, lx]; [x, y] = [o.x + lx, o.y + ly]; }
    return [Math.max(0.4, Math.min(N - 0.4, x)), Math.max(0.4, Math.min(N - 0.4, y))];
  }
  go(objs: Obj[], plan: [string, boolean, string]) {
    if (this.state === 'sit') this.pos = this.spot(objs, 'chair'); else if (this.state === 'sleep') this.pos = this.spot(objs, 'bed');
    this.path = findPath(objs, this.pos, this.spot(objs, plan[2])); this.after = plan; this.state = 'walk'; this.until = null;
  }
  setActivity(objs: Obj[], a: Activity) {
    this.activity = a; this.step = 0; this.until = null;
    const plan = ({ computer: ['sit', true, 'chair'], relax: ['sit', false, 'chair'], sleep: ['sleep', false, 'bed'], walk: ['stand', false, 'window'], auto: ['sit', true, 'chair'] } as Record<string, [string, boolean, string]>)[a];
    this.state = plan[0] as Character['state']; this.typing = plan[1]; this.pos = this.spot(objs, plan[2]); this.after = plan; this.path = [];
  }
  think(objs: Obj[], now: number) {
    if (this.state === 'walk' || (this.activity !== 'auto' && this.activity !== 'walk')) return;
    if (this.until === null) { this.until = now + (this.activity === 'walk' ? 2 : Character.ROUTINE[this.step % 5][3]); return; }
    if (now < this.until) return; this.step++;
    if (this.activity === 'walk') this.go(objs, ['stand', false, ['window', 'bed', 'shelf', 'chair'][this.step % 4]]); else this.go(objs, Character.ROUTINE[this.step % 5].slice(0, 3) as [string, boolean, string]);
  }
  advance(dt: number) {
    let left = Character.SPEED * dt;
    while (this.path.length && left > 0) {
      const [tx, ty] = this.path[0], dx = tx - this.pos[0], dy = ty - this.pos[1], dist = Math.hypot(dx, dy);
      if (dist <= left) { this.pos = [tx, ty]; left -= dist; this.path.shift(); } else { this.pos = [this.pos[0] + (dx / dist) * left, this.pos[1] + (dy / dist) * left]; const flip = Math.abs(dx) > Math.abs(dy); this.face = [flip, (flip ? dx : dy) > 0]; left = 0; }
    }
    if (!this.path.length && this.state === 'walk') { this.state = this.after[0] as Character['state']; this.typing = this.after[1]; }
  }
  head(p: P, st: Style, x: number, y: number, z: number, front: boolean) {
    p.box(x, y, z, 0.7, 0.6, 0.66, SKIN); p.box(x - 0.04, y - 0.04, z + 0.52, 0.78, 0.68, 0.22, HAIR);
    if (front) { p.fy(x, x + 0.7, y + 0.61, z + 0.4, z + 0.54, HAIR); for (const ex of [0.17, 0.45]) p.fy(x + ex, x + ex + 0.1, y + 0.62, z + 0.24, z + 0.36, '#241a2a'); p.line([[x + 0.27, y + 0.62, z + 0.12], [x + 0.43, y + 0.62, z + 0.12]], '#a35f55', 1); }
    else { p.fy(x, x + 0.7, y + 0.61, z + 0.1, z + 0.55, HAIR); p.fx(x + 0.71, y + 0.2, y + 0.6, z + 0.22, z + 0.54, HAIR); }
    const band = st.get('rgb'); p.line([[x - 0.06, y + 0.3, z + 0.35], [x - 0.02, y + 0.3, z + 0.8], [x + 0.74, y + 0.3, z + 0.8], [x + 0.76, y + 0.3, z + 0.35]], band, 1.8); p.fx(x + 0.75, y + 0.18, y + 0.44, z + 0.16, z + 0.46, dark(band, 0.25), dark(band, 0.65));
  }
  drawSit(p: P, st: Style, now: number) {
    const br = Math.sin(now * 2) * 0.02, hand = this.typing ? (Math.floor(now * 7) % 2) * 0.05 : 0;
    p.box(0.42, 0.15, 1.18, 0.24, 0.85, 0.24, PANTS); p.box(0.76, 0.15, 1.18, 0.24, 0.85, 0.24, PANTS);
    for (const x of [0.42, 0.76]) { p.box(x, 0.12, 0.22, 0.22, 0.22, 1, PANTS); p.box(x - 0.02, 0, 0.1, 0.26, 0.36, 0.18, SHOE); }
    p.box(0.24, -0.35, 1.94 + hand, 0.17, 1.05, 0.16, HOODIE); p.box(0.24, -0.55, 1.94 + hand, 0.17, 0.2, 0.13, SKIN); p.box(0.38, 0.68, 1.38 + br, 0.66, 0.42, 1, HOODIE);
    p.box(1.04, -0.35, 1.94 + (this.typing ? 0.05 - hand : 0), 0.17, 1.05, 0.16, HOODIE); p.box(1.04, -0.55, 1.94 + (this.typing ? 0.05 - hand : 0), 0.17, 0.2, 0.13, SKIN); p.box(1.01, 0.66, 1.9 + br, 0.2, 0.34, 0.45, HOODIE); this.head(p, st, 0.36, 0.56, 2.42 + br, false);
  }
  drawStand(p: P, st: Style, front: boolean, now: number) {
    const sw = this.state === 'walk' ? Math.sin(now * 9) * 0.08 : 0, br = Math.sin(now * 2) * 0.02;
    [[-0.27, sw], [0.04, -sw]].forEach(([x, dz]) => { p.box(x, -0.12, 0.14 + Math.max(0, dz), 0.23, 0.26, 0.82, PANTS); p.box(x - 0.01, -0.12, Math.max(0, dz), 0.25, front ? 0.36 : 0.26, 0.17, SHOE); });
    p.box(-0.47, -0.1, 1.15 + br, 0.16, 0.22, 0.8, HOODIE); p.box(-0.31, -0.2, 0.94 + br, 0.62, 0.42, 1.03, HOODIE); if (front) p.fy(-0.16, 0.16, 0.23, 1.12 + br, 1.38 + br, dark(HOODIE, 0.18));
    p.box(0.31, -0.1, 1.15 + br, 0.16, 0.22, 0.8, HOODIE); p.box(0.31, -0.1, 0.99 + br, 0.16, 0.22, 0.16, SKIN); this.head(p, st, -0.35, -0.3, 2 + br, front);
  }
  drawSleep(p: P, st: Style, col: string) {
    p.box(0.75, 1.7, 1.17, 1.5, 1.95, 0.24, col); p.line([[1.5, 2.7, 1.42], [1.5, 3.6, 1.42]], dark(col, 0.25), 1.4); p.box(1.12, 0.55, 1.18, 0.72, 0.62, 0.46, SKIN); p.box(1.08, 0.48, 1.5, 0.8, 0.42, 0.2, HAIR);
    for (const x of [1.27, 1.58]) p.line([[x, 1.18, 1.38], [x + 0.13, 1.18, 1.38]], '#3a2630', 1.2); p.box(0.8, 1.55, 1.2, 1.4, 0.3, 0.26, light(col, 0.35));
  }
}
const CELL = 0.25, BODY = 0.32;
export function findPath(objs: Obj[], start: [number, number], goal: [number, number]): [number, number][] {
  const size = Math.floor(N / CELL), blocked = new Set<string>();
  for (const o of objs) { if (TYPES[o.type][4] !== 'floor') continue; const [w, d] = footprint(o);
    for (let i = Math.max(0, Math.floor((o.x - BODY) / CELL)); i < Math.min(size, Math.floor((o.x + w + BODY) / CELL) + 1); i++) for (let j = Math.max(0, Math.floor((o.y - BODY) / CELL)); j < Math.min(size, Math.floor((o.y + d + BODY) / CELL) + 1); j++) { const x = (i + 0.5) * CELL, y = (j + 0.5) * CELL; if (o.x - BODY < x && x < o.x + w + BODY && o.y - BODY < y && y < o.y + d + BODY) blocked.add(i + ',' + j); } }
  const free: [number, number][] = []; for (let i = 1; i < size - 1; i++) for (let j = 1; j < size - 1; j++) if (!blocked.has(i + ',' + j)) free.push([i, j]);
  if (!free.length) return [goal]; const allowed = new Set(free.map(c => c.join(',')));
  const centre = (c: [number, number]): [number, number] => [(c[0] + 0.5) * CELL, (c[1] + 0.5) * CELL], dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const near = (t: [number, number]) => free.reduce((m, c) => (dist(centre(c), t) < dist(centre(m), t) ? c : m)), first = near(start); let last = near(goal);
  const came = new Map<string, [number, number] | null>([[first.join(','), null]]), cost = new Map<string, number>([[first.join(','), 0]]); let open: [number, [number, number]][] = [[0, first]];
  while (open.length) { open.sort((a, b) => a[0] - b[0]); const here = open.shift()![1]; if (here[0] === last[0] && here[1] === last[1]) break; const [i, j] = here;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const nx: [number, number] = [i + di, j + dj], k = nx.join(',');
      if (!allowed.has(k) || (di && dj && (!allowed.has(i + di + ',' + j) || !allowed.has(i + ',' + (j + dj))))) continue; const total = cost.get(here.join(','))! + Math.hypot(di, dj);
      if (total < (cost.get(k) ?? 1e18)) { cost.set(k, total); came.set(k, here); open.push([total + dist(nx, last), nx]); } } }
  if (!came.has(last.join(','))) { let best = first, bd = 1e9; for (const k of came.keys()) { const c = k.split(',').map(Number) as [number, number]; if (dist(centre(c), goal) < bd) { bd = dist(centre(c), goal); best = c; } } last = best; }
  const cells: [number, number][] = []; let cur: [number, number] | null | undefined = last; while (cur) { cells.push(centre(cur)); cur = came.get(cur.join(',')); } cells.reverse();
  const clear = (a: [number, number], b: [number, number]) => { const steps = Math.floor(dist(a, b) / (CELL / 3)) + 1; for (let k = 0; k <= steps; k++) if (!allowed.has(Math.floor((a[0] + ((b[0] - a[0]) * k) / steps) / CELL) + ',' + Math.floor((a[1] + ((b[1] - a[1]) * k) / steps) / CELL))) return false; return true; };
  const path = [cells[0]]; let at = 0; while (at < cells.length - 1) { let nxt = cells.length - 1; while (nxt > at + 1 && !clear(cells[at], cells[nxt])) nxt--; path.push(cells[nxt]); at = nxt; } return path;
}

// ---------------------------------------------------------------- scene
type B6 = [number, number, number, number, number, number];
const bounds = (o: Obj, z: number): B6 => { const [, , , h] = TYPES[o.type], [w, d] = footprint(o); return [o.x, o.x + w, o.y, o.y + d, z, z + h]; };
const sepBefore = (a: B6, b: B6) => { const e = 0.02; return a[1] <= b[0] + e || a[3] <= b[2] + e || a[5] <= b[4] + e; };
function depthSort(items: [number, B6][]) {
  const depth = (i: number) => { const b = items[i][1]; return b[0] + b[1] + b[2] + b[3] + b[4] * 0.5; }, n = items.length, behind: Set<number>[] = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && sepBefore(items[i][1], items[j][1]) && !sepBefore(items[j][1], items[i][1])) behind[j].add(i);
  const order: number[] = [], left = new Set(Array.from({ length: n }, (_, i) => i));
  while (left.size) { let ready = [...left].filter(i => ![...behind[i]].some(k => left.has(k))); if (!ready.length) ready = [...left]; const pick = ready.reduce((m, i) => (depth(i) < depth(m) ? i : m)); order.push(items[pick][0]); left.delete(pick); }
  return order;
}
export interface Hit { id: number | 'char'; type: string; paths: Path2D[] }
export function drawRoom(ctx: CanvasRenderingContext2D, scale: number, st: Style, objs: Obj[], ch: Character | null, now: number, ascii: HTMLCanvasElement | null): Hit[] {
  const hits: Hit[] = [], ls = lightsFor(objs, st); drawShell(new P(ctx, scale), st, ls, now);
  const heights = new Map<number, number>(), floor: [number, B6][] = [], byId = new Map(objs.map(o => [o.id, o]));
  const support = (o: Obj) => { if (TYPES[o.type][4] !== 'top') return null; const [w, d] = footprint(o), cx = o.x + w / 2, cy = o.y + d / 2; return objs.find(s => (s.type === 'desk' || s.type === 'cabinet') && s.x <= cx && cx <= s.x + footprint(s)[0] && s.y <= cy && cy <= s.y + footprint(s)[1]) ?? null; };
  for (const o of objs) { const k = TYPES[o.type][4]; if (k === 'wall' || k === 'rug') continue; const s = support(o); heights.set(o.id, s ? TYPES[s.type][3] : 0); floor.push([o.id, bounds(o, heights.get(o.id)!)]); }
  const boxes = new Map(floor), order = depthSort(floor);
  const paint = (o: Obj, part?: 'base' | 'back') => { const kind = TYPES[o.type][4], key = COLOR_KEY[o.type], col = o.color || (key === '' || key.startsWith('#') ? key : st.get(key as keyof Theme));
    const p = kind === 'wall' ? (o.wall === 'L' ? new P(ctx, scale, 0, o.x, o.z, true) : new P(ctx, scale, o.x, 0, o.z, false)) : new P(ctx, scale, o.x, o.y, heights.get(o.id) ?? 0, o.flip); p.hits = []; D[o.type]({ p, col, st, o, now, part, ascii }); hits.push({ id: o.id, type: o.type, paths: p.hits }); };
  [...objs.filter(o => TYPES[o.type][4] === 'wall'), ...objs.filter(o => TYPES[o.type][4] === 'rug')].forEach(o => paint(o));
  // where does the walking character go in the depth order?
  let at = order.length, charSeat: Obj | undefined;
  if (ch && ch.state !== 'sit' && ch.state !== 'sleep') { const [x, y] = ch.pos, me: B6 = [x - 0.3, x + 0.3, y - 0.3, y + 0.3, 0, 2.7];
    const signs = order.map(id => { const b = boxes.get(id)!; if (me[0] - me[3] < b[1] - b[2] && b[0] - b[3] < me[1] - me[2]) return Number(sepBefore(me, b)) - Number(sepBefore(b, me)); return 0; }); let best = 1e9; at = 0;
    for (let k = 0; k <= signs.length; k++) { const score = signs.slice(0, k).filter(v => v === 1).length + signs.slice(k).filter(v => v === -1).length; if (score < best || (score === best && k > at)) { best = score; at = k; } } }
  else if (ch) charSeat = objs.find(o => o.type === (ch.state === 'sit' ? 'chair' : 'bed'));
  const drawChar = () => { if (!ch) return; let p: P;
    if (ch.state === 'sit' && charSeat) { p = new P(ctx, scale, charSeat.x, charSeat.y, 0, charSeat.flip); p.hits = []; ch.drawSit(p, st, now); }
    else if (ch.state === 'sleep' && charSeat) { p = new P(ctx, scale, charSeat.x, charSeat.y, 0, charSeat.flip); p.hits = []; ch.drawSleep(p, st, charSeat.color || st.get('bed')); ctx.fillStyle = light(st.get('amb'), 0.4); ctx.font = `bold ${Math.max(8, 10 * scale)}px Consolas, monospace`; for (let i = 0; i < 3; i++) { const [x, y] = p.pt(1.7 + i * 0.3, 0.6, 2.3 + i * 0.55 + ((now * 0.4 + i * 0.3) % 1) * 0.3); ctx.fillText('z', x, y); } }
    else { const [flip, front] = ch.state === 'walk' ? ch.face : [false, true]; p = new P(ctx, scale, ch.pos[0], ch.pos[1], 0, flip); p.hits = []; ch.drawStand(p, st, front, now); }
    hits.push({ id: 'char', type: 'char', paths: p.hits! }); };
  order.forEach((id, i) => { if (ch && i === at && !charSeat) drawChar(); const o = byId.get(id)!;
    if (charSeat && charSeat.id === id) { if (o.type === 'chair') { paint(o, 'base'); drawChar(); paint(o, 'back'); } else { paint(o); drawChar(); } } else paint(o); });
  if (ch && !charSeat && at >= order.length) drawChar();
  return hits;
}
export async function makeAscii(text: string, accent: string): Promise<HTMLCanvasElement> {
  const lines = text.split('\n'), cols = Math.max(...lines.map(l => l.length)), cw = 5, chh = 8, c = document.createElement('canvas'); c.width = cols * cw; c.height = lines.length * chh;
  const x = c.getContext('2d')!; x.fillStyle = '#04100b'; x.fillRect(0, 0, c.width, c.height); x.font = `bold ${chh}px monospace`; x.textBaseline = 'top';
  lines.forEach((l, i) => { x.fillStyle = mix(accent, '#8b7cf6', (i / lines.length) * 0.7); for (let k = 0; k < l.length; k++) if (l[k] !== ' ') x.fillText(l[k], k * cw, i * chh); }); return c;
}
