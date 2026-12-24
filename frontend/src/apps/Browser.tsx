import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ExternalLink, Home, Plus, RotateCw, Search, X } from 'lucide-react';
import { trackEvent } from '../track';

interface Tab { id: number; hist: string[]; i: number; title: string; key: number; loading: boolean }
const MARKS: [string, string][] = [['DuckDuckGo', 'https://duckduckgo.com/html/'], ['Wikipedia', 'https://en.wikipedia.org/wiki/Main_Page'], ['GitHub', 'https://github.com/VishwasSharma28'], ['Hacker News', 'https://news.ycombinator.com/'], ['MDN', 'https://developer.mozilla.org/']];
const SEARCH = (q: string) => 'https://duckduckgo.com/html/?q=' + encodeURIComponent(q);
export const normalize = (v: string) => { v = v.trim(); if (!v) return ''; if (/^https?:\/\//i.test(v)) return v; if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(v)) return 'https://' + v; return SEARCH(v); };
let uid = 1;
const mk = (url = ''): Tab => ({ id: uid++, hist: [url], i: 0, title: url ? url : 'New tab', key: 0, loading: !!url });

export default function Browser({ start = '' }: { start?: string }) {
  const [tabs, setTabs] = useState<Tab[]>([mk(normalize(start))]); const [cur, setCur] = useState(tabs[0].id); const [addr, setAddr] = useState(''); const frames = useRef<Record<number, HTMLIFrameElement | null>>({});
  const tab = tabs.find(t => t.id === cur)!, url = tab.hist[tab.i];
  useEffect(() => setAddr(url), [cur, url]);
  useEffect(() => { if (start) go(start); }, [start]);
  const upd = (id: number, f: (t: Tab) => Tab) => setTabs(ts => ts.map(t => (t.id === id ? f(t) : t)));
  const go = (raw: string, id = cur) => { const u = normalize(raw); if (!u) return; if (/duckduckgo\.com\/html\/\?q=/.test(u)) trackEvent('search:web'); upd(id, t => ({ ...t, hist: [...t.hist.slice(0, t.i + 1), u], i: t.i + 1, loading: true, title: u })); };
  useEffect(() => { // pages report their real URL + title; clicking a link inside a page becomes a history entry
    const h = (e: MessageEvent) => { const d = e.data; if (!d || d.vos !== 1) return; const id = Number(Object.keys(frames.current).find(k => frames.current[+k]?.contentWindow === e.source)); if (!id) return;
      setTabs(ts => ts.map(t => (t.id !== id ? t : { ...t, title: d.title || d.url, loading: false, ...(d.url !== t.hist[t.i] ? { hist: [...t.hist.slice(0, t.i + 1), d.url], i: t.i + 1 } : {}) }))); };
    addEventListener('message', h); return () => removeEventListener('message', h);
  }, []);
  const close = (id: number) => { setTabs(ts => { const n = ts.filter(t => t.id !== id); if (!n.length) { const f = mk(); setCur(f.id); return [f]; } if (id === cur) setCur(n[n.length - 1].id); return n; }); };
  const home = !url;
  return (
    <div className="col browser" style={{ height: '100%' }}>
      <div className="tabs">{tabs.map(t => <div key={t.id} className={'tab ' + (t.id === cur ? 'on' : '')} onClick={() => setCur(t.id)}><span>{t.loading ? 'Loading…' : t.title.replace(/^https?:\/\/(www\.)?/, '')}</span><button className="ib" style={{ width: 18, height: 18 }} aria-label="Close tab" onClick={e => { e.stopPropagation(); close(t.id); }}><X size={11} /></button></div>)}
        <button className="ib" aria-label="New tab" onClick={() => { const t = mk(); setTabs(ts => [...ts, t]); setCur(t.id); }}><Plus size={16} /></button></div>
      <div className="tb" style={{ gap: 4 }}>
        <button className="ib" aria-label="Back" disabled={tab.i === 0} onClick={() => upd(cur, t => ({ ...t, i: t.i - 1, loading: !!t.hist[t.i - 1] }))}><ArrowLeft size={16} /></button>
        <button className="ib" aria-label="Forward" disabled={tab.i >= tab.hist.length - 1} onClick={() => upd(cur, t => ({ ...t, i: t.i + 1, loading: true }))}><ArrowRight size={16} /></button>
        <button className="ib" aria-label="Reload" onClick={() => upd(cur, t => ({ ...t, key: t.key + 1, loading: !!url }))}><RotateCw size={15} /></button>
        <button className="ib" aria-label="Home" onClick={() => upd(cur, t => ({ ...t, hist: [...t.hist.slice(0, t.i + 1), ''], i: t.i + 1, title: 'New tab', loading: false }))}><Home size={16} /></button>
        <input className="f mono" style={{ margin: 0, borderRadius: 99, fontSize: 13 }} value={addr} placeholder="Search or enter a web address" spellCheck={false} onFocus={e => e.target.select()} onChange={e => setAddr(e.target.value)} onKeyDown={e => e.key === 'Enter' && go(addr)} aria-label="Address" />
        {url && <a className="ib" href={url} target="_blank" rel="noopener noreferrer" aria-label="Open this page in a normal browser tab" title="Open in a normal browser tab"><ExternalLink size={15} /></a>}
      </div>
      <div className="marks">{MARKS.map(([n, u]) => <button key={n} onClick={() => go(u)}>{n}</button>)}</div>
      {tab.loading && <div className="ldb run" />}
      <div className="pg" style={{ position: 'relative' }}>
        {home ? <div className="bh"><h2>Browse the web</h2><div className="srch" style={{ maxWidth: 460, margin: '14px auto', padding: '6px 14px' }}><Search size={15} /><input autoFocus style={{ width: '100%' }} placeholder="Search DuckDuckGo or type a URL" onKeyDown={e => e.key === 'Enter' && go((e.target as HTMLInputElement).value)} /></div>
          <div className="mgrid">{MARKS.map(([n, u]) => <button key={n} className="card" style={{ padding: 14 }} onClick={() => go(u)}><b>{n}</b><small className="m2" style={{ display: 'block' }}>{u.replace('https://', '')}</small></button>)}</div>
          <p className="m2" style={{ maxWidth: 520, margin: '18px auto' }}>Pages load through the Vishwas OS secure proxy in a sandbox. Sites that need a login, or lean on heavy JavaScript (Google, YouTube, social networks), usually won’t work here; use the ↗ button to open them in a normal tab.</p></div>
          : tabs.map(t => t.id === cur || frames.current[t.id] ? <iframe key={t.id + ':' + t.key + ':' + t.hist[t.i]} ref={el => { frames.current[t.id] = el; }} title={t.title} style={{ display: t.id === cur && t.hist[t.i] ? 'block' : 'none' }} className="bframe"
            src={t.hist[t.i] ? '/api/browse?url=' + encodeURIComponent(t.hist[t.i]) : 'about:blank'} sandbox="allow-scripts allow-forms allow-popups allow-modals" referrerPolicy="no-referrer" onLoad={() => upd(t.id, x => ({ ...x, loading: false }))} /> : null)}
      </div>
    </div>
  );
}
