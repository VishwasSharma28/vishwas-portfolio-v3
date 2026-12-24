import { useRef } from 'react';
import type { ReactNode } from 'react';
import { useS, type Win } from '../store';
export default function WindowFrame({ w, title, children }: { w: Win; title: string; children: ReactNode }) {
  const { close, focus, toggleMin, toggleMax, move, wins } = useS();
  const active = Math.max(...wins.filter(x => !x.min).map(x => x.z)) === w.z;
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  return (
    <div className={`win ${active ? 'act' : ''} ${w.max ? 'max' : ''} ${w.min ? 'min' : ''}`} style={{ left: w.x, top: w.y, width: w.w, height: w.h, zIndex: w.z }} onPointerDown={() => focus(w.id)}>
      <div className="hd"
        onPointerDown={e => { if ((e.target as HTMLElement).closest('.tl') || w.max) return; drag.current = { dx: e.clientX - w.x, dy: e.clientY - w.y }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={e => drag.current && move(w.id, e.clientX - drag.current.dx, Math.max(parseInt(getComputedStyle(document.documentElement).getPropertyValue('--mb')) || 32, e.clientY - drag.current.dy))}
        onPointerUp={() => (drag.current = null)} onDoubleClick={() => toggleMax(w.id)}>
        <div className="tl">
          <button className="dot r" aria-label="Close" onClick={() => close(w.id)}>✕</button>
          <button className="dot y" aria-label="Minimize" onClick={() => toggleMin(w.id)}>−</button>
          <button className="dot g" aria-label="Zoom" onClick={() => toggleMax(w.id)}>+</button>
        </div>
        <span>{title}</span>
      </div>
      <div className="bd">{children}</div>
    </div>
  );
}
