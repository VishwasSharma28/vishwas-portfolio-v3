import { useEffect, useRef, useState } from 'react';
import { Power } from 'lucide-react';
import { api } from './api';
import { useS } from './store';
import { useMedia } from './hooks';
import { audio } from './sfx';
import { start as startTracking } from './track';
import Boot from './os/Boot';
import Login from './os/Login';
import Desktop, { type PowerKind } from './os/Desktop';
import MobileOS from './mobile/MobileOS';
import Consent from './Consent';

export default function App() {
  const { role, setRole, setContent, hydrate, adoptSite, prefs, closeAll } = useS();
  const [phase, setPhase] = useState<'boot' | 'login' | 'os' | 'off'>('boot'); const [ready, setReady] = useState(false); const [err, setErr] = useState('');
  const mobile = useMedia('(max-width: 820px)'); const snap = useRef(''); const site = useRef<Record<string, unknown>>({});

  useEffect(() => {
    Promise.all([api.me(), api.settings(), api.content()]).then(([me, st, c]) => { site.current = st; setContent(c); if (me.role === 'admin') { setRole('admin'); adoptSite(st as never); snap.current = JSON.stringify(useS.getState().prefs); } else hydrate(st as never); startTracking(); setReady(true); })
      .catch(e => { setErr(String(e.message || e)); setReady(true); });
  }, []);
  const enter = async (r: 'admin' | 'guest') => { if (r === 'admin') { const st = await api.settings().catch(() => site.current); adoptSite(st as never); snap.current = JSON.stringify(useS.getState().prefs); } setRole(r); setPhase('os'); };
  const power = (k: PowerKind) => { setRole(null); closeAll(); setPhase(k === 'logout' ? 'login' : k === 'restart' ? 'boot' : 'off'); };

  useEffect(() => { // the admin's own changes become the site default for everyone; a guest's changes stay in their tab
    if (role !== 'admin' || phase !== 'os') return; const now = JSON.stringify(prefs); if (now === snap.current) return;
    const t = setTimeout(() => { api.saveSettings(prefs).then(() => { snap.current = now; }).catch(e => useS.getState().say('Could not save site default: ' + e.message)); }, 900); return () => clearTimeout(t);
  }, [prefs, role, phase]);
  useEffect(() => {
    const r = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)'), apply = () => { r.dataset.theme = prefs.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : prefs.theme; };
    apply(); dark.addEventListener('change', apply); audio.volume = prefs.volume;
    r.style.setProperty('--ac', prefs.accent); r.style.setProperty('--r', prefs.radius + 'px'); r.style.setProperty('--glass', String(prefs.glass)); r.style.setProperty('--dock', prefs.dockSize + 'px'); r.style.setProperty('--icon', prefs.iconSize + 'px'); r.style.setProperty('--mb', prefs.menuSize + 'px');
    return () => dark.removeEventListener('change', apply);
  }, [prefs]);

  let screen;
  if (phase === 'boot') screen = <Boot ready={ready} err={err} onDone={() => setPhase(role === 'admin' ? 'os' : 'login')} />;
  else if (phase === 'login') screen = <Login onEnter={enter} />;
  else if (phase === 'off') screen = <div className="scr off"><button className="go" style={{ width: 64, height: 64 }} aria-label="Power on" onClick={() => setPhase('boot')}><Power size={28} /></button><span className="m2">Vishwas OS is off. Press to power on.</span></div>;
  else screen = mobile ? <MobileOS onPower={power} /> : <Desktop onPower={power} />;
  return <>{screen}{role !== 'admin' && phase !== 'boot' && phase !== 'off' && <Consent />}<div className="fx-dim" style={{ opacity: ((100 - prefs.brightness) / 100) * 0.75 }} /><div className="fx-warm" style={{ opacity: prefs.warmth / 100 * 0.4 }} /></>;
}
