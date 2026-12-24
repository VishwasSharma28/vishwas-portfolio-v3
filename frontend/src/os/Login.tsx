import { useState } from 'react';
import { ArrowRight, User, Power } from 'lucide-react';
import { api } from '../api';
import { useClock } from '../hooks';
import { useS } from '../store';

export default function Login({ onEnter }: { onEnter: (r: 'admin' | 'guest') => void }) {
  const [sel, setSel] = useState<'admin' | 'guest' | null>(null);
  const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const { time, long } = useClock(useS(s => s.prefs.c24));
  const go = async () => {
    if (sel === 'guest') return onEnter('guest');
    setBusy(true); setErr('');
    try { await api.login(pw); onEnter('admin'); } catch (e) { setErr((e as Error).message); setPw(''); } finally { setBusy(false); }
  };
  return (
    <div className="scr login">
      <div className="lclock"><div className="lt">{time.replace(/ ?[AP]M/, '')}</div><div className="ld">{long}</div></div>
      <div className="users">
        <button className={'us ' + (sel === 'admin' ? 'on' : '')} onClick={() => setSel('admin')}><img className="av" src="/assets/avatar.jpg" alt="" /><span>Admin</span></button>
        <button className={'us ' + (sel === 'guest' ? 'on' : '')} onClick={() => setSel('guest')}><span className="av gs"><User size={44} strokeWidth={1.5} /></span><span>Guest</span></button>
      </div>
      <div className={'auth ' + (err ? 'shake' : '')} key={err}>
        {sel === 'admin' && <input type="password" autoFocus placeholder={err || 'Password'} value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === 'Enter' && pw && go()} aria-label="Admin password" />}
        {sel && <button className="go" disabled={busy || (sel === 'admin' && !pw)} onClick={go} aria-label="Sign in"><ArrowRight size={18} /></button>}
      </div>
      <img className="loginlogo" src="/assets/icon-192.png" alt="Vishwas OS" />
      <button className="go pwr" onClick={() => location.reload()} aria-label="Restart"><Power size={18} /></button>
    </div>
  );
}
