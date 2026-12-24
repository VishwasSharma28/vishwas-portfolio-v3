import { useEffect, useMemo, useRef, useState } from 'react';
import { useS } from '../store';
import { BASE_H, BASE_W, Character, Style, TYPES, OBJECTS, drawRoom, makeAscii, type Hit } from './iso';
import RoomPanel from './RoomControls';
import { ContextMenu, type Menu } from '../ui';

const TOUR = ['Hi! I live here. Click things to open apps.', 'The monitors open the Terminal, the shelf opens Projects.', 'The cabinet is Achievements, the painting is About.', 'Click the window for day or night, the lamp for light, the PC for RGB.'];

export default function Room({ compact = false }: { compact?: boolean }) {
  const cfg = useS(s => s.prefs.room), accent = useS(s => s.prefs.accent), open = useS(s => s.open);
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const ch = useRef(new Character()), hits = useRef<Hit[]>([]), ascii = useRef<HTMLCanvasElement | null>(null), tour = useRef(0), last = useRef(0);
  const [menu, setMenu] = useState<Menu | null>(null); const [panel, setPanel] = useState<{ x: number; y: number } | null>(null); const [dragMode, setDragMode] = useState(false); const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null); const [hover, setHover] = useState(''); const [bubble, setBubble] = useState(''); const [text, setText] = useState('');
  const objs = useMemo(() => OBJECTS.map(o => ({ ...o })), []);
  const live = useRef(cfg); live.current = cfg;

  useEffect(() => { fetch('/assets/face.txt').then(r => r.text()).then(setText).catch(() => undefined); }, []);
  useEffect(() => { if (text) makeAscii(text, accent).then(c => (ascii.current = c)); }, [text, accent]);

  useEffect(() => {
    const el = box.current!, c = cv.current!, ctx = c.getContext('2d')!; let raf = 0, size = { w: 0, h: 0 };
    const ro = new ResizeObserver(() => { size = { w: el.clientWidth, h: el.clientHeight }; }); ro.observe(el); size = { w: el.clientWidth, h: el.clientHeight };
    const t0 = performance.now(); let prev = t0;
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame); if (document.hidden || t - last.current < 62) return; last.current = t; // ~16 fps, like the original
      const cfg = live.current, dpr = Math.min(2, devicePixelRatio || 1), s = Math.max(0.4, Math.min(size.w / BASE_W, size.h / BASE_H)), now = (t - t0) / 1000, dt = Math.min(0.2, (t - prev) / 1000); prev = t;
      const W = Math.round(BASE_W * s * dpr), H = Math.round(BASE_H * s * dpr); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; c.style.width = BASE_W * s + 'px'; c.style.height = BASE_H * s + 'px'; }
      const ch0 = ch.current; if (ch0.activity !== cfg.activity) ch0.setActivity(objs, cfg.activity);
      if (cfg.character) { ch0.think(objs, now); ch0.advance(dt); }
      ctx.clearRect(0, 0, c.width, c.height); const st = new Style(cfg.theme, { wall: cfg.wall, floor: cfg.floor, rgb: cfg.rgb }, cfg.fx);
      hits.current = drawRoom(ctx, s * dpr, st, objs, cfg.character ? ch0 : null, now, ascii.current);
    };
    raf = requestAnimationFrame(frame); return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [objs]);

  const find = (e: React.PointerEvent | React.MouseEvent) => {
    const c = cv.current!, ctx = c.getContext('2d')!, x = e.nativeEvent.offsetX * (c.width / c.clientWidth), y = e.nativeEvent.offsetY * (c.height / c.clientHeight); // offsetX is in the canvas's own (un-rotated, un-scaled) space
    for (let i = hits.current.length - 1; i >= 0; i--) if (hits.current[i].paths.some(p => ctx.isPointInPath(p, x, y))) return hits.current[i];
    return null;
  };
  const say = (t: string) => { setBubble(t); setTimeout(() => setBubble(b => (b === t ? '' : b)), 5000); };
  const click = (e: React.MouseEvent) => {
    if (dragMode) return; const h = find(e); if (!h) return; const set = useS.getState().setRoom, f = live.current.fx;
    switch (h.type) {
      case 'monitors': open('terminal'); break; case 'keyboard': open('files'); break; case 'bookshelf': open('projects'); break; case 'cabinet': open('achievements'); break; case 'painting': open('about'); break;
      case 'pc': set({ fx: { ...f, rgb: true, rgbCycle: !f.rgbCycle } }); break; case 'lamp': set({ fx: { ...f, lampLight: !f.lampLight } }); break;
      case 'window': set({ fx: { ...f, daynight: f.daynight === 'day' ? 'night' : 'day' } }); break;
      case 'bed': set({ activity: 'sleep' }); say('Nap time…'); break; case 'chair': set({ activity: 'computer' }); say('Back to work.'); break;
      case 'char': say(TOUR[tour.current++ % TOUR.length]); break; default: break;
    }
  };
  const move = (e: React.PointerEvent) => { if (dragMode) return; const h = find(e); setHover(h ? (h.type === 'char' ? 'Say hi' : TYPES[h.type]?.[0] ?? '') : ''); cv.current!.style.cursor = h && !['rug', 'desk', 'plant', 'succulent', 'speaker', 'headphones', 'poster'].includes(h.type) ? 'pointer' : 'default'; };
  const set = useS.getState().setRoom, f = cfg.fx;
  const ctxMenu = (e: React.MouseEvent) => { if (compact) return; e.preventDefault(); const m: Menu['items'] = dragMode ? [['Stop dragging the room', () => setDragMode(false)]] : [['Customize room…', () => setPanel({ x: e.clientX, y: e.clientY })], ['Drag the room to move it', () => setDragMode(true)], '-', [f.daynight === 'day' ? 'Switch to night' : 'Switch to day', () => set({ fx: { ...f, daynight: f.daynight === 'day' ? 'night' : 'day' } })], ['Zoom in', () => set({ scale: Math.min(2, +(cfg.scale + 0.1).toFixed(2)) })], ['Zoom out', () => set({ scale: Math.max(0.4, +(cfg.scale - 0.1).toFixed(2)) })], ['Reset position, zoom and rotation', () => set({ scale: 1, ox: 0, oy: 0, rot: 0, flip: false })]]; setMenu({ x: e.clientX, y: e.clientY, items: m }); };
  const down = (e: React.PointerEvent) => { if (!dragMode) return; (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ox: cfg.ox, oy: cfg.oy }; };
  const dmove = (e: React.PointerEvent) => { if (dragMode && drag.current) set({ ox: Math.round(drag.current.ox + e.clientX - drag.current.x), oy: Math.round(drag.current.oy + e.clientY - drag.current.y) }); else move(e); };
  return (
    <div className={'room2 ' + (compact ? 'compact' : '')} onContextMenu={ctxMenu}>
      <div className="roomstage" ref={box}><div className="roomxf" style={{ transform: `translate(${cfg.ox}px,${cfg.oy}px) rotate(${cfg.rot}deg) scale(${cfg.flip ? -cfg.scale : cfg.scale},${cfg.scale})` }}>
        <canvas ref={cv} style={{ cursor: dragMode ? 'move' : undefined }} onClick={click} onPointerDown={down} onPointerMove={dmove} onPointerUp={() => (drag.current = null)} onPointerLeave={() => setHover('')} aria-label="Interactive mini room" /></div>
        {hover && !dragMode && <div className="rlab">{hover}</div>}{dragMode && <div className="rlab">Drag to move · right-click to stop</div>}{bubble && <div className="rbub">{bubble}</div>}</div>
      <ContextMenu m={menu} onClose={() => setMenu(null)} />{panel && <RoomPanel at={panel} onClose={() => setPanel(null)} />}
    </div>
  );
}
