import { useEffect } from 'react';
export interface Menu { x: number; y: number; items: ([string, () => void, boolean?] | '-')[] }
export function ContextMenu({ m, onClose }: { m: Menu | null; onClose: () => void }) {
  useEffect(() => { if (!m) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); addEventListener('pointerdown', onClose); addEventListener('blur', onClose); return () => { removeEventListener('keydown', k); removeEventListener('pointerdown', onClose); removeEventListener('blur', onClose); }; }, [m]);
  if (!m) return null;
  return <div className="ctx" style={{ left: Math.min(m.x, innerWidth - 220), top: Math.min(m.y, innerHeight - m.items.length * 32 - 16) }} onPointerDown={e => e.stopPropagation()} onContextMenu={e => e.preventDefault()}>
    {m.items.map((it, i) => it === '-' ? <hr key={i} /> : <div key={i} className={it[2] ? 'off' : ''} onClick={() => { if (it[2]) return; onClose(); it[1](); }}>{it[0]}</div>)}</div>;
}
