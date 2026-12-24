import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X, Copy } from 'lucide-react';
import type { FileItem } from '../api';
import { useS } from '../store';
export default function Lightbox({ items, index, onIndex, onClose }: { items: FileItem[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const f = items[index], say = useS(s => s.say);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') onIndex((index + 1) % items.length); if (e.key === 'ArrowLeft') onIndex((index - 1 + items.length) % items.length); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [index, items.length]);
  if (!f) return null;
  return (
    <div className="lb" onClick={onClose}>
      <div className="lbbox" onClick={e => e.stopPropagation()}>
        {f.mime === 'application/pdf' ? <iframe src={f.url} title={f.name} /> : <img src={f.url} alt={f.name} />}
        <div className="lbbar"><b>{f.name}</b><span className="m2">{index + 1} / {items.length}</span><span style={{ flex: 1 }} />
          <button className="ib" aria-label="Copy URL" onClick={() => { navigator.clipboard?.writeText(f.url); say('URL copied'); }}><Copy size={16} /></button>
          {items.length > 1 && <><button className="ib" aria-label="Previous" onClick={() => onIndex((index - 1 + items.length) % items.length)}><ChevronLeft size={18} /></button><button className="ib" aria-label="Next" onClick={() => onIndex((index + 1) % items.length)}><ChevronRight size={18} /></button></>}
          <button className="ib" aria-label="Close" onClick={onClose}><X size={18} /></button></div>
      </div>
    </div>
  );
}
