import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Battery, BatteryCharging, Power, Search, SlidersHorizontal, Sun, Volume2, Wifi, WifiOff } from 'lucide-react';
import { api } from '../api';
import { useS } from '../store';
import { useBattery, useClock, useNetwork } from '../hooks';
import { APPS, DOCK, ICONS, AppIcon } from '../apps';
import Wallpaper from './Wallpaper';
import WindowFrame from './WindowFrame';
import VSearch from '../VSearch';
const Room = lazy(() => import('../room/Room'));
export type PowerKind = 'logout' | 'restart' | 'off';

export default function Desktop({ onPower }: { onPower: (k: PowerKind) => void }) {
  const { wins, open, role, prefs, toast, say, setPrefs, closeAll, close, toggleMin, toggleMax } = useS();
  const { time, date } = useClock(prefs.c24); const bat = useBattery(), net = useNetwork();
  const [menu, setMenu] = useState<'' | 'sys' | 'cc' | 'power'>(''); const [drop, setDrop] = useState(false); const [vs, setVs] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null); const sz = Math.round(prefs.menuSize * 0.45);
  const focused = [...wins].filter(w => !w.min).sort((a, b) => b.z - a.z)[0];
  const power = async (k: PowerKind) => { setMenu(''); if (role === 'admin') await api.logout().catch(() => undefined); closeAll(); onPower(k); };
  useEffect(() => { // keyboard shortcuts
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyK') { e.preventDefault(); setVs(v => !v); return; } if (!e.altKey) return;
      const f = [...useS.getState().wins].filter(w => !w.min).sort((a, b) => b.z - a.z)[0];
      const m: Record<string, () => void> = { KeyE: () => open('files'), KeyT: () => open('terminal'), KeyB: () => open('browser'), KeyP: () => open('projects'), KeyG: () => open('arcade'), Comma: () => open('settings'), KeyW: () => f && close(f.id), KeyM: () => f && toggleMin(f.id), KeyF: () => f && toggleMax(f.id), KeyL: () => setPrefs({ theme: document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark' }) };
      if (m[e.code]) { e.preventDefault(); m[e.code](); }
    };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  }, []);
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault(); setDrop(false); if (!e.dataTransfer.files.length) return;
    if (role !== 'admin') return say('Uploads are admin-only'); say('Drop files onto the Uploads folder in Files'); open('files', { start: '/uploads' });
  };
  const mag = (e: React.MouseEvent) => { if (!prefs.dockMag) return; dockRef.current?.querySelectorAll<HTMLElement>('.dk').forEach(d => { const r = d.getBoundingClientRect(), c = prefs.dockPos === 'left' ? r.top + r.height / 2 : r.left + r.width / 2, m = prefs.dockPos === 'left' ? e.clientY : e.clientX; d.style.transform = `scale(${1 + 0.55 * Math.max(0, 1 - Math.abs(m - c) / 120)})`; }); };
  const show = (id: string) => !APPS[id].hidden && (!APPS[id].admin || role === 'admin');
  const Tog = ({ k, children, label }: { k: 'sys' | 'cc' | 'power'; children: React.ReactNode; label: string }) => <button className="mi" aria-label={label} onClick={e => { e.stopPropagation(); setMenu(m => (m === k ? '' : k)); }}>{children}</button>;
  return (
    <div className="desktop" onDragOver={e => { e.preventDefault(); setDrop(true); }} onDragLeave={() => setDrop(false)} onDrop={onDrop} onPointerDown={() => setMenu('')}>
      <Wallpaper />
      <div className="menubar" onPointerDown={e => e.stopPropagation()}>
        <div><Tog k="sys" label="System menu"><img src="/assets/icon-192.png" alt="" width={sz + 4} height={sz + 4} style={{ borderRadius: 6 }} /></Tog><b className="mi">{focused ? APPS[focused.app]?.title : 'Finder'}</b></div>
        <div className="tray">
          <span className="chip">{role === 'admin' ? 'Admin' : 'Guest'}</span>
          <button className="mi" aria-label="VSearch" title="VSearch (Ctrl/⌘+K)" onClick={() => setVs(true)}><Search size={sz} /></button>
          <button className="mi" aria-label="Network" onClick={() => open('settings', { panel: 'Network' })}>{net.online ? <Wifi size={sz} /> : <WifiOff size={sz} />}</button>
          <button className="mi" aria-label="Battery" onClick={() => open('settings', { panel: 'Battery' })} title={bat.p === null ? 'Battery info unavailable in this browser' : ''}>{bat.ch ? <BatteryCharging size={sz + 4} /> : <Battery size={sz + 4} />}{bat.p !== null && <span style={{ marginLeft: 4 }}>{bat.p}%</span>}</button>
          <Tog k="cc" label="Control centre"><SlidersHorizontal size={sz} /></Tog>
          <span className="clk">{date} {time}</span>
          <Tog k="power" label="Power"><Power size={sz} /></Tog>
        </div>
        {menu === 'sys' && <div className="drop" onPointerDown={e => e.stopPropagation()}><div onClick={() => { open('about'); setMenu(''); }}>About Vishwas OS</div><div onClick={() => { open('settings'); setMenu(''); }}>System Settings…</div><div onClick={() => { setVs(true); setMenu(''); }}>VSearch…</div></div>}
        {menu === 'power' && <div className="drop pw" onPointerDown={e => e.stopPropagation()}><div onClick={() => power('logout')}>Log Out {role === 'admin' ? 'Admin' : 'Guest'}…</div><div onClick={() => power('restart')}>Restart…</div><hr /><div onClick={() => power('off')}>Shut Down…</div></div>}
        {menu === 'cc' && <div className="cc" onPointerDown={e => e.stopPropagation()}>
          <label><Sun size={15} /> Brightness<input type="range" min={30} max={100} value={prefs.brightness} onChange={e => setPrefs({ brightness: +e.target.value })} /></label>
          <label>Warmth<input type="range" min={0} max={100} value={prefs.warmth} onChange={e => setPrefs({ warmth: +e.target.value })} /></label>
          <label><Volume2 size={15} /> Volume<input type="range" min={0} max={1} step={0.05} value={prefs.volume} onChange={e => setPrefs({ volume: +e.target.value })} /></label>
          <label>Menu bar size<input type="range" min={28} max={64} value={prefs.menuSize} onChange={e => setPrefs({ menuSize: +e.target.value })} /></label>
          <div className="ccrow"><button className={'btn g sm ' + (prefs.theme === 'dark' ? 'sel' : '')} onClick={() => setPrefs({ theme: 'dark' })}>Dark</button><button className={'btn g sm ' + (prefs.theme === 'light' ? 'sel' : '')} onClick={() => setPrefs({ theme: 'light' })}>Light</button><button className="btn g sm" onClick={() => { setMenu(''); open('settings'); }}>All settings</button></div>
          <div className="m2">{net.online ? `Online${net.type ? ' · ' + net.type : ''}` : 'Offline'}{bat.p !== null ? ` · Battery ${bat.p}%${bat.ch ? ' (charging)' : ''}` : ''}</div></div>}
      </div>
      {prefs.showIcons && <div className="icons">{ICONS.filter(show).map(id => <button key={id} className="ic" onDoubleClick={() => open(id)} onClick={e => { if (matchMedia('(pointer:coarse)').matches) open(id); else e.currentTarget.focus(); }}><AppIcon id={id} size={prefs.iconSize} /><span>{APPS[id].title}</span></button>)}</div>}
      {prefs.showRoom && <div className="roomwrap"><Suspense fallback={<div className="loading">Loading room…</div>}><Room /></Suspense></div>}
      {wins.map(w => { const A = APPS[w.app]; return <WindowFrame key={w.id} w={w} title={A.title}><A.comp {...(w.props ?? {})} /></WindowFrame>; })}
      <div ref={dockRef} className={`dock ${prefs.dockPos}`} onMouseMove={mag} onMouseLeave={() => dockRef.current?.querySelectorAll<HTMLElement>('.dk').forEach(d => (d.style.transform = ''))}>
        {DOCK.filter(show).map(id => <button key={id} className={'dk ' + (wins.some(w => w.app === id) ? 'on' : '')} data-l={APPS[id].title} aria-label={APPS[id].title} onClick={() => open(id)}><AppIcon id={id} size={prefs.dockSize} /></button>)}
      </div>
      {vs && <VSearch onClose={() => setVs(false)} />}
      {toast && <div className="toast">{toast}</div>}
      {drop && <div className="dropov">{role === 'admin' ? 'Drop files onto the Uploads folder in Files' : 'Read-only'}</div>}
    </div>
  );
}
