import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { APPS } from './apps';
import { useS } from './store';
import { trackEvent } from './track';

interface Item { label: string; hint: string; run: () => void }
export default function VSearch({ onClose }: { onClose: () => void }) {
  const { content, role, open } = useS(); const [q, setQ] = useState(''); const [i, setI] = useState(0); const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const items = useMemo<Item[]>(() => {
    const out: Item[] = Object.entries(APPS).filter(([, a]) => !a.hidden && (!a.admin || role === 'admin')).map(([k, a]) => ({ label: a.title, hint: 'App', run: () => open(k) }));
    (content?.projects ?? []).forEach(p => out.push({ label: p.name, hint: 'Project', run: () => { trackEvent('project_view:' + p.name); open('projects'); } }));
    (['education', 'experience', 'leadership', 'certifications', 'achievements'] as const).forEach(k => (content?.entries[k] ?? []).forEach(e => out.push({ label: e.title, hint: k === 'certifications' || k === 'achievements' ? 'Achievement' : 'About', run: () => open(k === 'certifications' || k === 'achievements' ? 'achievements' : 'about') })));
    (content?.skills ?? []).forEach(s => out.push({ label: s.name, hint: 'Skill · ' + s.category, run: () => open('about') }));
    (content?.socials ?? []).forEach(s => out.push({ label: s.name, hint: 'Link', run: () => window.open(s.url, '_blank', 'noopener') }));
    return out;
  }, [content, role]);
  const ql = q.trim().toLowerCase(), res = (ql ? items.filter(x => x.label.toLowerCase().includes(ql)) : items.filter(x => x.hint === 'App')).slice(0, 8);
  const web: Item | null = ql ? { label: `Search the web for “${q.trim()}”`, hint: 'Browser', run: () => open('browser', { start: q.trim() }) } : null, all = web ? [...res, web] : res;
  const go = (it?: Item) => { if (!it) return; onClose(); it.run(); };
  return (
    <div className="spot" onPointerDown={e => e.target === e.currentTarget && onClose()}>
      <div className="spotbox"><div className="spotin"><Search size={18} /><input ref={ref} value={q} placeholder="VSearch: apps, projects, skills, links, the web" onChange={e => { setQ(e.target.value); setI(0); }} aria-label="VSearch"
        onKeyDown={e => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(all.length - 1, x + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)); } if (e.key === 'Enter') go(all[i]); }} /></div>
        <div className="spotres">{all.map((x, k) => <div key={k} className={k === i ? 'on' : ''} onMouseEnter={() => setI(k)} onClick={() => go(x)}><span>{x.label}</span><small>{x.hint}</small></div>)}{!all.length && <div className="m2" style={{ padding: 12 }}>Nothing found.</div>}</div></div>
    </div>
  );
}
