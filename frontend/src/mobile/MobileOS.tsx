import { lazy, Suspense, useState } from 'react';
import { Battery, ChevronLeft, Power, Wifi } from 'lucide-react';
import { api } from '../api';
import { useS } from '../store';
import { useBattery, useClock } from '../hooks';
import { APPS, AppIcon } from '../apps';
import Wallpaper from '../os/Wallpaper';
import type { PowerKind } from '../os/Desktop';
const Room = lazy(() => import('../room/Room'));

export default function MobileOS({ onPower }: { onPower: (k: PowerKind) => void }) {
  const { prefs, role, toast, open: _o } = useS(); void _o; const { time, long } = useClock(prefs.c24); const bat = useBattery();
  const [app, setApp] = useState<string | null>(null); const [pw, setPw] = useState(false); const [props, setProps] = useState<Record<string, unknown>>({});
  const ids = Object.keys(APPS).filter(i => !APPS[i].hidden && i !== 'room' && (!APPS[i].admin || role === 'admin')), dock = ['files', 'browser', 'projects', 'settings'];
  const A = app ? APPS[app] : null; const go = (id: string, p: Record<string, unknown> = {}) => { setProps(p); setApp(id); };
  const power = async (k: PowerKind) => { if (role === 'admin') await api.logout().catch(() => undefined); onPower(k); };
  return (
    <div className="ios">
      <Wallpaper />
      <div className="sbar"><b>{time.replace(/ ?[AP]M/, '')}</b><span><Wifi size={15} /> <Battery size={18} />{bat.p !== null && <small>{bat.p}%</small>}<button className="ib" style={{ color: '#fff' }} aria-label="Power" onClick={() => setPw(true)}><Power size={16} /></button></span></div>
      {!app && <div className="home">
        <div className="widget"><div className="wt">{time.replace(/ ?[AP]M/, '')}</div><div className="m2">{long}</div></div>
        <div className="widget room"><Suspense fallback={<div className="loading">Loading room…</div>}><Room compact /></Suspense><span className="wcap">3D Room</span></div>
        <div className="igrid">{ids.map(i => <button key={i} className="iapp" onClick={() => go(i)}><AppIcon id={i} size={60} /><span>{APPS[i].title}</span></button>)}</div>
        <div className="idock">{dock.map(i => <button key={i} onClick={() => go(i)} aria-label={APPS[i].title}><AppIcon id={i} size={56} /></button>)}</div>
      </div>}
      {A && <div className="iwin"><div className="inav"><button onClick={() => setApp(null)}><ChevronLeft size={20} /> Home</button><b>{A.title}</b><span /></div><div className="ibody"><A.comp {...props} /></div></div>}
      {app && <button className="hind" aria-label="Go home" onClick={() => setApp(null)} />}
      {pw && <div className="modal" onClick={() => setPw(false)}><div className="dlg" onClick={e => e.stopPropagation()}><h2>Power</h2><div className="rc-btns" style={{ flexDirection: 'column' }}><button className="btn" onClick={() => power('logout')}>Log out</button><button className="btn g" onClick={() => power('restart')}>Restart</button><button className="btn g" onClick={() => power('off')}>Shut down</button><button className="btn g" onClick={() => setPw(false)}>Cancel</button></div></div></div>}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
