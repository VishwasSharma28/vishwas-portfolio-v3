import { useEffect, useRef, useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import { sfx } from '../sfx';
import { trackEvent } from '../track';
import { useS } from '../store';

export const GAMES = [['snake', 'Snake', 'Eat, grow, survive'], ['dino', 'Dino Run', 'Jump the cacti'], ['g2048', '2048', 'Merge to 2048'], ['memory', 'Memory', 'Match the pairs']] as const;
export function Arcade() {
  const open = useS(s => s.open);
  return <div className="main"><h2>Arcade</h2><p className="m2">Sound follows the volume in Settings → Sound.</p>
    <div className="grid wide" style={{ marginTop: 12 }}>{GAMES.map(g => <button key={g[0]} className="card" onClick={() => { trackEvent('game:' + g[0]); open(g[0]); }}><div className="th" style={{ aspectRatio: '2/1', color: 'var(--ac)' }}><Gamepad2 size={38} strokeWidth={1.4} /></div><p><b>{g[1]}</b><small>{g[2]}</small></p></button>)}</div></div>;
}
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

export function Snake() {
  const cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null); const [score, setScore] = useState(0), [over, setOver] = useState(false), [paused, setPaused] = useState(false);
  const g = useRef({ s: [[7, 7], [6, 7]], d: [1, 0], f: [10, 4], sc: 0, over: false, paused: false });
  const turn = (v: number[]) => { const d = g.current.d; if (v[0] !== -d[0] || v[1] !== -d[1]) g.current.d = v; };
  const reset = () => { g.current = { s: [[7, 7], [6, 7]], d: [1, 0], f: [10, 4], sc: 0, over: false, paused: false }; setScore(0); setOver(false); setPaused(false); };
  useEffect(() => { box.current?.focus(); const x = cv.current!.getContext('2d')!;
    const t = setInterval(() => { const G = g.current; if (G.over || G.paused) return; const h = [G.s[0][0] + G.d[0], G.s[0][1] + G.d[1]];
      if (h[0] < 0 || h[1] < 0 || h[0] > 13 || h[1] > 13 || G.s.some(p => p[0] === h[0] && p[1] === h[1])) { G.over = true; setOver(true); sfx('die'); return; }
      G.s.unshift(h); if (h[0] === G.f[0] && h[1] === G.f[1]) { G.sc++; setScore(G.sc); sfx('eat'); G.f = [Math.random() * 14 | 0, Math.random() * 14 | 0]; } else G.s.pop();
      x.fillStyle = css('--bg2'); x.fillRect(0, 0, 280, 280); x.fillStyle = css('--err'); x.fillRect(G.f[0] * 20 + 3, G.f[1] * 20 + 3, 14, 14); x.fillStyle = css('--ac'); G.s.forEach(p => x.fillRect(p[0] * 20 + 1, p[1] * 20 + 1, 18, 18)); }, 120); return () => clearInterval(t); }, []);
  return <div ref={box} tabIndex={0} className="main center gamebox" onKeyDown={e => { const m: Record<string, number[]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }; if (m[e.key]) { e.preventDefault(); turn(m[e.key]); } if (e.key === ' ') { e.preventDefault(); g.current.paused = !g.current.paused; setPaused(g.current.paused); } if (e.key === 'Enter' && g.current.over) reset(); }}>
    <div className="mono">Score <b>{score}</b></div><div style={{ position: 'relative', display: 'inline-block' }}><canvas ref={cv} width={280} height={280} className="gcv" />{(over || paused) && <div className="gover">{over ? 'Game over' : 'Paused'}<button className="btn sm" onClick={over ? reset : () => { g.current.paused = false; setPaused(false); }}>{over ? 'Play again' : 'Resume'}</button></div>}</div>
    <div className="pad"><i /><button className="btn g" onClick={() => turn([0, -1])}>▲</button><i /><button className="btn g" onClick={() => turn([-1, 0])}>◀</button><button className="btn g" onClick={() => turn([0, 1])}>▼</button><button className="btn g" onClick={() => turn([1, 0])}>▶</button></div><p className="m2">Arrow keys · Space pauses</p></div>;
}

const DN = ['.........#######...', '........#########..', '........##.#######.', '........###########', '........###########', '........#####......', '........####.......', '#.......#####......', '#......######......', '##....#########....', '###..###########...', '###############....', '.##############....', '..############.....', '...##########......', '....#########......', '.....#######.......'];
const DL = [['.....###..###......', '.....##...###......', '.....###...###.....'], ['.....###..###......', '.....###...##......', '.....##...###......']];
const CAC = ['...##....', '...##....', '#..##..#.', '#..##..#.', '######.##', '..#######', '...##....', '...##....', '...##....', '...##....'], CLD = ['....####....', '..########..', '############'];
export function Dino() {
  const cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null); const [hud, setHud] = useState({ sc: 0, hi: 0 });
  const st = useRef({ mode: 0, y: 0, vy: 0, ob: [] as { x: number; px: number; n: number; w: number; h: number }[], cl: [{ x: 100, y: 30 }, { x: 340, y: 55 }, { x: 520, y: 25 }], sp: 6, sc: 0, hi: 0, ps: false, fr: 0, gx: 0 });
  const jump = () => { const s = st.current; if (s.mode !== 1) { Object.assign(s, { mode: 1, ob: [], sp: 6, sc: 0, y: 0, vy: 0 }); return; } if (s.y === 0) { s.vy = -10.5; sfx('jump'); } };
  useEffect(() => { box.current?.focus(); const c = cv.current!, x = c.getContext('2d')!, G = 150; let raf = 0;
    const spr = (rows: string[], X: number, Y: number, px: number, col: string) => { x.fillStyle = col; rows.forEach((r, j) => { for (const m of r.matchAll(/#+/g)) x.fillRect(X + m.index! * px, Y + j * px, m[0].length * px, px); }); };
    const msg = (t: string) => { x.fillStyle = css('--tx'); x.font = '600 15px sans-serif'; x.textAlign = 'center'; x.fillText(t, 280, 70); };
    const loop = () => { const s = st.current; s.fr++;
      if (s.mode === 1 && !s.ps) { s.vy += 0.6; s.y += s.vy; if (s.y > 0) { s.y = 0; s.vy = 0; } s.sc += 0.14; s.sp = Math.min(13, 6 + s.sc / 100); s.gx = (s.gx + s.sp) % 560; s.ob.forEach(o => (o.x -= s.sp)); s.ob = s.ob.filter(o => o.x > -90); s.cl.forEach(k => { k.x -= s.sp * 0.25; if (k.x < -40) k.x = 580; });
        const l = s.ob[s.ob.length - 1]; if (!l || l.x < 560 - (260 + Math.random() * 220 + s.sp * 16)) { const n = Math.random() < 0.35 ? 2 : 1, px = Math.random() < 0.4 ? 3 : 2; s.ob.push({ x: 560, px, n, w: 9 * px * n + (n > 1 ? px * 2 : 0), h: 10 * px }); }
        if (s.ob.some(o => 70 > o.x + 4 && 44 < o.x + o.w - 4 && s.y > -(o.h - 8))) { s.mode = 2; s.hi = Math.max(s.hi, s.sc | 0); sfx('die'); } setHud({ sc: s.sc | 0, hi: s.hi }); }
      x.clearRect(0, 0, 560, 180); s.cl.forEach(k => spr(CLD, k.x, k.y, 3, css('--bd'))); x.fillStyle = css('--mut'); x.fillRect(0, G, 560, 2); for (let i = 0; i < 14; i++) x.fillRect(((i * 97 - s.gx) % 560 + 560) % 560, G + 6 + (i % 3) * 5, 4 + (i % 4) * 3, 2);
      const leg = s.y < 0 || s.mode !== 1 ? 0 : (s.fr >> 3) & 1, Y0 = G - 40 + s.y; spr(DN, 36, Y0, 2, css('--tx')); spr(DL[leg], 36, Y0 + 34, 2, css('--tx')); s.ob.forEach(o => { for (let k = 0; k < o.n; k++) spr(CAC, o.x + k * (9 * o.px + o.px * 2), G - o.h, o.px, css('--ac')); });
      if (s.mode === 0) msg('Press Space to start'); if (s.mode === 2) msg('Game over · Space to restart'); if (s.ps) msg('Paused'); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf); }, []);
  return <div ref={box} tabIndex={0} className="main center gamebox" onKeyDown={e => { if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); jump(); } if (e.key === 'ArrowDown') { e.preventDefault(); if (st.current.y < 0) st.current.vy = Math.max(st.current.vy, 6); } if (e.key === 'p') st.current.ps = !st.current.ps; }}>
    <div className="mono">HI {String(hud.hi).padStart(5, '0')} &nbsp; {String(hud.sc).padStart(5, '0')}</div><canvas ref={cv} width={560} height={180} className="gcv" style={{ maxWidth: '100%' }} onPointerDown={jump} /><p className="m2">Space / ↑ jump · ↓ fast drop · P pause · tap to jump</p></div>;
}

export function Game2048() {
  const [g, setG] = useState<number[]>(() => { const a = Array(16).fill(0); [0, 0].forEach(() => { const e = a.map((v, i) => (v ? -1 : i)).filter(i => i >= 0); a[e[Math.random() * e.length | 0]] = 2; }); return a; });
  const [sc, setSc] = useState(0), [best, setBest] = useState(0), [over, setOver] = useState(false), box = useRef<HTMLDivElement>(null); useEffect(() => box.current?.focus(), []);
  const ix = (i: number, j: number, d: number) => (d === 0 ? i * 4 + j : d === 2 ? i * 4 + 3 - j : d === 1 ? j * 4 + i : (3 - j) * 4 + i);
  const move = (d: number) => { if (over) return; const a = [...g]; let m = false, gain = 0;
    for (let i = 0; i < 4; i++) { const n: number[] = []; for (let j = 0; j < 4; j++) { const v = a[ix(i, j, d)]; if (v) n.push(v); } for (let j = 0; j < n.length - 1; j++) if (n[j] === n[j + 1]) { n[j] *= 2; gain += n[j]; n.splice(j + 1, 1); } while (n.length < 4) n.push(0); for (let j = 0; j < 4; j++) { const k = ix(i, j, d); if (a[k] !== n[j]) m = true; a[k] = n[j]; } }
    if (!m) return; const e = a.map((v, i) => (v ? -1 : i)).filter(i => i >= 0); if (e.length) a[e[Math.random() * e.length | 0]] = Math.random() < 0.9 ? 2 : 4; sfx(gain ? 'match' : 'tick');
    const ns = sc + gain; setSc(ns); setBest(b => Math.max(b, ns)); setG(a); if (!a.includes(0) && !a.some((v, i) => (i % 4 < 3 && v === a[i + 1]) || (i < 12 && v === a[i + 4]))) { setOver(true); sfx('die'); } };
  const reset = () => { const a = Array(16).fill(0); [0, 0].forEach(() => { const e = a.map((v, i) => (v ? -1 : i)).filter(i => i >= 0); a[e[Math.random() * e.length | 0]] = 2; }); setG(a); setSc(0); setOver(false); };
  return <div ref={box} tabIndex={0} className="main center gamebox" onKeyDown={e => { const d = ({ ArrowLeft: 0, ArrowUp: 1, ArrowRight: 2, ArrowDown: 3 } as Record<string, number>)[e.key]; if (d !== undefined) { e.preventDefault(); move(d); } }}>
    <div className="mono">Score <b>{sc}</b> · Best <b>{best}</b></div><div className="g48">{g.map((v, i) => <div key={i} style={{ background: v ? `hsl(${160 + Math.log2(v) * 22} 60% 42%)` : 'var(--bg2)' }}>{v || ''}</div>)}</div>{over && <h2>Game over</h2>}
    <div className="pad"><i /><button className="btn g" onClick={() => move(1)}>▲</button><i /><button className="btn g" onClick={() => move(0)}>◀</button><button className="btn g" onClick={() => move(3)}>▼</button><button className="btn g" onClick={() => move(2)}>▶</button></div><button className="btn g" style={{ marginTop: 10 }} onClick={reset}>New game</button></div>;
}

export function Memory() {
  const mk = () => ['◆', '●', '▲', '■', '★', '✚', '☾', '✿'].flatMap(s => [s, s]).sort(() => Math.random() - 0.5).map(s => ({ s, o: false, m: false }));
  const [c, setC] = useState(mk), [moves, setMoves] = useState(0), lock = useRef(false), ok = c.filter(x => x.m).length / 2;
  const flip = (i: number) => { if (lock.current || c[i].o || c[i].m) return; sfx('flip'); const n = c.map((x, k) => (k === i ? { ...x, o: true } : x)), open = n.map((x, k) => (x.o ? k : -1)).filter(k => k >= 0); setC(n);
    if (open.length === 2) { setMoves(m => m + 1); if (n[open[0]].s === n[open[1]].s) { setTimeout(() => { setC(p => p.map((x, k) => (open.includes(k) ? { ...x, o: false, m: true } : x))); sfx(ok + 1 === 8 ? 'win' : 'match'); }, 200); } else { lock.current = true; setTimeout(() => { setC(p => p.map((x, k) => (open.includes(k) ? { ...x, o: false } : x))); lock.current = false; }, 700); } } };
  return <div className="main center gamebox"><div className="mono">Moves <b>{moves}</b> · Pairs <b>{ok}/8</b></div><div className="mg">{c.map((k, i) => <button key={i} className={'mc' + (k.o || k.m ? ' on' : '')} aria-label="Card" onClick={() => flip(i)}>{k.o || k.m ? k.s : ''}</button>)}</div>{ok === 8 && <h2>Solved in {moves} moves</h2>}<button className="btn g" style={{ marginTop: 10 }} onClick={() => { setC(mk()); setMoves(0); }}>New game</button></div>;
}
