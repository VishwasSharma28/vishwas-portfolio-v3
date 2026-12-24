import { useEffect, useState } from 'react';
import { api, thumb, type FileItem } from '../api';
import { DEFAULTS, PRESETS, useS, type Prefs } from '../store';
import { useBattery, useNetwork } from '../hooks';
import { consent, setConsent } from '../track';
import Uploader from './Uploader';

const CATS = ['Appearance', 'Wallpaper', 'Display', 'Desktop & Dock', 'Sound', 'Battery', 'Network', 'Privacy', 'Room', 'Keyboard', 'Account'];
const ACCENTS = ['#7ee0b5', '#8b7cf6', '#ffb86b', '#ff8fa3', '#6bc5ff', '#ffd23f'];
const SHORT = [['Ctrl/⌘ + K', 'VSearch'], ['Alt + E', 'Files'], ['Alt + B', 'Browser'], ['Alt + T', 'Terminal'], ['Alt + P', 'Projects'], ['Alt + G', 'Arcade'], ['Alt + ,', 'System Settings'], ['Alt + W', 'Close window'], ['Alt + M', 'Minimize window'], ['Alt + F', 'Zoom window'], ['Alt + L', 'Light / dark'], ['Ctrl+C / X / V, F2, Del', 'Files: copy, cut, paste, rename, delete'], ['Right-click the room', 'Customize the room']];
const Row = ({ l, s, children }: { l: string; s?: string; children: React.ReactNode }) => <div className="rw"><div style={{ flex: 1 }}><div>{l}</div>{s && <div className="m2">{s}</div>}</div>{children}</div>;
const Tgl = ({ on, set }: { on: boolean; set: (v: boolean) => void }) => <button className={'tgl ' + (on ? 'on' : '')} role="switch" aria-checked={on} onClick={() => set(!on)}><i /></button>;
const Range = ({ v, min, max, step = 1, set }: { v: number; min: number; max: number; step?: number; set: (n: number) => void }) => <input type="range" min={min} max={max} step={step} value={v} onChange={e => set(+e.target.value)} />;

export default function Settings({ panel }: { panel?: string }) {
  const { prefs: p, setPrefs, role, resetLocal, say } = useS();
  const [cat, setCat] = useState(panel && CATS.includes(panel) ? panel : 'Appearance'); const [walls, setWalls] = useState<FileItem[]>([]); const bat = useBattery(), net = useNetwork(); const [cons, setCons] = useState(consent());
  useEffect(() => { if (panel && CATS.includes(panel)) setCat(panel); }, [panel]);
  const loadWalls = () => api.list('/wallpapers').then(l => setWalls(l.files.filter(f => f.mime?.startsWith('image/')))).catch(() => setWalls([]));
  useEffect(() => { if (cat === 'Wallpaper') loadWalls(); }, [cat]);
  const set = (x: Partial<Prefs>) => setPrefs(x);
  const localWall = (f?: File) => { if (!f) return; if (f.size > 1.5 * 1024 * 1024) return say('Images from this device must be under 1.5 MB (the admin can upload larger ones)'); const r = new FileReader(); r.onload = () => set({ wallpaper: { kind: 'url', value: String(r.result) } }); r.readAsDataURL(f); };
  const reset = async () => { try { resetLocal(role === 'admin' ? undefined : (await api.settings()) as never); say('Preferences reset'); } catch { resetLocal(); } };
  return (
    <div className="row">
      <div className="side" style={{ width: 210 }}><div className="sethead"><img src="/assets/icon-192.png" alt="" width={34} height={34} /><b>Settings</b></div>{CATS.map(c => <div key={c} className={c === cat ? 'on' : ''} onClick={() => setCat(c)}>{c}</div>)}</div>
      <div className="main">
        {role !== 'admin' && <p className="m2" style={{ marginBottom: 8 }}>Guest: your changes last until you close this tab and don’t affect other visitors.</p>}{role === 'admin' && <p className="m2" style={{ marginBottom: 8 }}>Admin: every change here is saved as the site default for all visitors.</p>}
        {cat === 'Appearance' && <><h2>Appearance</h2><Row l="Theme">{(['dark', 'light', 'auto'] as const).map(t => <button key={t} className={'btn g sm ' + (p.theme === t ? 'sel' : '')} onClick={() => set({ theme: t })}>{t}</button>)}</Row>
          <Row l="Accent colour"><span>{ACCENTS.map(c => <span key={c} className={'sw ' + (p.accent === c ? 'on' : '')} style={{ background: c }} onClick={() => set({ accent: c })} />)}<input type="color" value={p.accent} onChange={e => set({ accent: e.target.value })} aria-label="Custom accent" /></span></Row>
          <Row l="Window corner radius"><Range v={p.radius} min={0} max={24} set={radius => set({ radius })} /></Row><Row l="Translucency"><Range v={p.glass} min={0.3} max={1} step={0.05} set={glass => set({ glass })} /></Row><Row l="24-hour clock"><Tgl on={p.c24} set={c24 => set({ c24 })} /></Row></>}
        {cat === 'Wallpaper' && <><h2>Wallpaper</h2><div className="wgrid">{Object.entries(PRESETS).map(([k, v]) => <div key={k} className={'wsw ' + (p.wallpaper.kind === 'preset' && p.wallpaper.value === k ? 'on' : '')} style={{ background: v }} onClick={() => set({ wallpaper: { kind: 'preset', value: k } })} title={k} />)}
          {walls.map(f => <div key={f.id} className={'wsw ' + (p.wallpaper.value === f.url ? 'on' : '')} style={{ background: `center/cover url(${thumb(f.url, 240)})` }} onClick={() => set({ wallpaper: { kind: 'url', value: f.url } })} title={f.name} />)}</div><h3>Upload</h3>
          {role === 'admin' ? <Uploader folder="/wallpapers" onDone={loadWalls} label="Drop a wallpaper here (saved to /wallpapers)" /> : <label className="btn g sm">Use an image from this device<input type="file" accept="image/*" hidden onChange={e => localWall(e.target.files?.[0])} /></label>}
          <Row l="Blur" s="Image wallpapers"><Range v={p.blur} min={0} max={20} set={blur => set({ blur })} /></Row><Row l="Dim"><Range v={p.dim} min={0} max={0.8} step={0.05} set={dim => set({ dim })} /></Row></>}
        {cat === 'Display' && <><h2>Display</h2><Row l="Brightness"><Range v={p.brightness} min={30} max={100} set={brightness => set({ brightness })} /></Row><Row l="Warmth" s="Night-shift style warm tint"><Range v={p.warmth} min={0} max={100} set={warmth => set({ warmth })} /></Row><Row l="Menu bar size" s="Make the top bar taller or smaller"><Range v={p.menuSize} min={28} max={64} set={menuSize => set({ menuSize })} /></Row></>}
        {cat === 'Desktop & Dock' && <><h2>Desktop &amp; Dock</h2><Row l="Dock size"><Range v={p.dockSize} min={36} max={80} set={dockSize => set({ dockSize })} /></Row><Row l="Magnification"><Tgl on={p.dockMag} set={dockMag => set({ dockMag })} /></Row>
          <Row l="Dock position">{(['bottom', 'left'] as const).map(d => <button key={d} className={'btn g sm ' + (p.dockPos === d ? 'sel' : '')} onClick={() => set({ dockPos: d })}>{d}</button>)}</Row><Row l="Desktop icon size"><Range v={p.iconSize} min={40} max={90} set={iconSize => set({ iconSize })} /></Row><Row l="Show desktop icons"><Tgl on={p.showIcons} set={showIcons => set({ showIcons })} /></Row><Row l="Show the room on the desktop"><Tgl on={p.showRoom} set={showRoom => set({ showRoom })} /></Row></>}
        {cat === 'Sound' && <><h2>Sound</h2><Row l="Volume" s="Game sound effects"><Range v={p.volume} min={0} max={1} step={0.05} set={volume => set({ volume })} /></Row></>}
        {cat === 'Battery' && <><h2>Battery</h2>{bat.p === null ? <p className="m2">Battery information isn’t available in this browser (Chrome and Edge provide it).</p> : <><div style={{ fontSize: 44, fontWeight: 600 }}>{bat.p}%</div><div className="pb" style={{ width: '100%', margin: '8px 0' }}><i style={{ width: bat.p + '%' }} /></div><Row l="Status"><span className={'tag ' + (bat.ch ? 'ok' : '')}>{bat.ch ? 'Charging' : 'On battery'}</span></Row></>}</>}
        {cat === 'Network' && <><h2>Network</h2><Row l="Wi-Fi / connection"><span className={'tag ' + (net.online ? 'ok' : '')}>{net.online ? 'Connected' : 'Offline'}</span></Row><Row l="Connection type"><span className="mono">{net.type ?? '—'}</span></Row><Row l="Downlink"><span className="mono">{net.down != null ? net.down + ' Mbps' : '—'}</span></Row><Row l="Latency"><span className="mono">{net.rtt != null ? net.rtt + ' ms' : '—'}</span></Row><Row l="Data saver"><span className="mono">{net.save ? 'On' : 'Off'}</span></Row><p className="m2" style={{ marginTop: 10 }}>Browsers hide network names, so live connection details are shown instead.</p></>}
        {cat === 'Privacy' && <><h2>Privacy</h2><Row l="Allow anonymous visit analytics" s="One first-party cookie + hashed device signals. No IP addresses are stored."><Tgl on={cons === 'yes'} set={async v => { await setConsent(v); setCons(v ? 'yes' : 'no'); }} /></Row></>}
        {cat === 'Room' && <><h2>3D Room</h2><p className="m2">Right-click the room on the desktop to customise it: colours, lighting, scale, position, rotation.</p><Row l="Reset room to defaults"><button className="btn g sm" onClick={() => set({ room: DEFAULTS.room })}>Reset</button></Row></>}
        {cat === 'Keyboard' && <><h2>Keyboard shortcuts</h2>{SHORT.map(s => <Row key={s[1]} l={s[1]}><span className="kbd">{s[0]}</span></Row>)}</>}
        {cat === 'Account' && <><h2>Account</h2><Row l="Signed in as" s={role === 'admin' ? 'Can upload, edit projects, see analytics' : 'Read-only; changes stay in this tab'}><span className="tag ok">{role === 'admin' ? 'Admin' : 'Guest'}</span></Row><Row l="Reset preferences" s={role === 'admin' ? 'Back to factory defaults (saved for everyone)' : 'Back to the site default'}><button className="btn g sm" onClick={reset}>Reset</button></Row></>}
      </div>
    </div>
  );
}
