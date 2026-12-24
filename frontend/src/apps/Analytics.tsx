import { useCallback, useEffect, useState } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { api } from '../api';
import { useS } from '../store';
import { consent } from '../track';

/* eslint-disable @typescript-eslint/no-explicit-any */
const Bars = ({ rows, k = 'sessions', label = 'name' }: { rows: any[]; k?: string; label?: string }) => { const mx = Math.max(1, ...rows.map(r => r[k])); return rows.length ? <div className="abars">{rows.map((r, i) => <div key={i}><span>{r[label]}{r.medium ? <small className="m2"> · {r.medium}</small> : null}</span><i><b style={{ width: (r[k] / mx) * 100 + '%' }} /></i><em>{r[k]}</em></div>)}</div> : <p className="m2">No data yet.</p>; };
const SOURCES = ['linkedin', 'instagram', 'whatsapp', 'x', 'facebook', 'github', 'email', 'telegram', 'youtube', 'other'];
export default function Analytics() {
  const say = useS(s => s.say); const [d, setD] = useState<any>(null); const [days, setDays] = useState(30); const [tab, setTab] = useState('Overview'); const [err, setErr] = useState('');
  const [lk, setLk] = useState({ label: '', source: 'linkedin', campaign: '' }); const [dom, setDom] = useState(''); const [on, setOn] = useState(true);
  const load = useCallback(() => api.analytics(days).then(x => { setD(x); setDom(x.config?.domain ?? ''); setOn(x.config?.enabled !== false); setErr(''); }).catch(e => setErr(e.message)), [days]);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  const base = (dom ? (dom.startsWith('http') ? dom : 'https://' + dom) : location.origin).replace(/\/$/, '');
  const mkLink = async () => { if (!lk.label.trim()) return say('Give the link a label'); try { await api.newLink({ ...lk, medium: lk.source === 'email' ? 'email' : 'social' }); setLk({ ...lk, label: '', campaign: '' }); load(); } catch (e) { say((e as Error).message); } };
  const t = d?.totals ?? {}, fmt = (s: number) => (s >= 60 ? Math.floor(s / 60) + 'm ' + (s % 60) + 's' : s + 's');
  return (
    <div className="col" style={{ height: '100%' }}>
      <div className="tb"><b>Analytics</b>{['Overview', 'Sources', 'Links', 'Sessions', 'Settings'].map(n => <button key={n} className={'chip2 ' + (tab === n ? 'on' : '')} onClick={() => setTab(n)}>{n}</button>)}<span style={{ flex: 1 }} />
        <select className="sortsel" value={days} onChange={e => setDays(+e.target.value)}>{[1, 7, 30, 90, 365].map(n => <option key={n} value={n}>{n === 1 ? 'Last 24 h' : `Last ${n} days`}</option>)}</select></div>
      <div className="main">
        {err && <p className="errtxt">{err}</p>}{!d && !err && <p className="m2">Loading…</p>}
        {d && tab === 'Overview' && <>
          <div className="astats">{[['Unique visitors', t.visitors], ['Sessions', t.sessions], ['Returning', t.returning], ['Avg. time', fmt(t.avg_seconds ?? 0)], ['Active now', t.active_now]].map(([a, b]) => <div key={String(a)} className="card" style={{ padding: 12, cursor: 'default' }}><small className="m2">{a}</small><h2>{b ?? 0}</h2></div>)}</div>
          <h3>Traffic (sessions per day)</h3><div className="adaily">{d.daily.map((x: any) => <div key={x.day} title={`${x.day}: ${x.sessions} sessions, ${x.visitors} visitors`}><i style={{ height: Math.max(2, (x.sessions / Math.max(1, ...d.daily.map((y: any) => y.sessions))) * 100) + '%' }} /></div>)}</div>
          <div className="agrid"><div><h3>Where visitors come from</h3><Bars rows={d.sources.slice(0, 8).map((s: any) => ({ ...s, name: s.source }))} /></div><div><h3>Devices</h3><Bars rows={d.devices} /><h3>Browsers</h3><Bars rows={d.browsers} /></div>
            <div><h3>In-app browsers</h3><Bars rows={d.in_app} /><h3>Operating systems</h3><Bars rows={d.os} /></div><div><h3>Apps opened</h3><Bars rows={d.apps} k="count" /><h3>Projects viewed</h3><Bars rows={d.projects} k="count" /></div>
            <div><h3>Outbound clicks</h3><Bars rows={d.outbound} k="count" /><h3>Games played</h3><Bars rows={d.games} k="count" /></div><div><h3>Countries</h3><Bars rows={d.countries} /></div></div></>}
        {d && tab === 'Sources' && <><p className="m2">Source = campaign link or UTM → referrer (Google, LinkedIn, Instagram…) → in-app browser → direct. Google no longer shares search terms, so only the number of visits from search is known.</p><h3>Sessions by source / medium</h3><Bars rows={d.sources.map((s: any) => ({ ...s, name: s.source }))} /><h3>Referring sites</h3><Bars rows={d.referrers} /></>}
        {d && tab === 'Links' && <><p className="m2">Create a tracked link per place you share your portfolio. Each visit through it is counted under that source, even when the app strips the referrer (WhatsApp, Instagram, LinkedIn apps).</p>
          <div className="rw" style={{ flexWrap: 'wrap' }}><input className="f" placeholder="Label, e.g. LinkedIn bio" value={lk.label} onChange={e => setLk({ ...lk, label: e.target.value })} style={{ flex: 1, minWidth: 160 }} /><select className="sortsel" value={lk.source} onChange={e => setLk({ ...lk, source: e.target.value })}>{SOURCES.map(s => <option key={s}>{s}</option>)}</select><input className="f" placeholder="Campaign (optional)" value={lk.campaign} onChange={e => setLk({ ...lk, campaign: e.target.value })} style={{ width: 160 }} /><button className="btn sm" onClick={mkLink}>Create link</button></div>
          {d.links.map((l: any) => <div key={l.code} className="rw"><div style={{ flex: 1, minWidth: 0 }}><b>{l.label}</b> <span className="tag">{l.source}</span>{l.campaign && <span className="tag ok">{l.campaign}</span>}<div className="m2 mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{base}/?c={l.code}</div></div><span className="m2">{l.visitors} visitors · {l.sessions} visits</span>
            <button className="ib" aria-label="Copy" onClick={() => { navigator.clipboard?.writeText(`${base}/?c=${l.code}`); say('Link copied'); }}><Copy size={15} /></button><button className="ib" aria-label="Delete" onClick={async () => { if (confirm('Delete this link? Past visits stay in the stats.')) { await api.delLink(l.code); load(); } }}><Trash2 size={15} /></button></div>)}
          {!d.links.length && <p className="m2">No tracked links yet.</p>}<p className="m2" style={{ marginTop: 10 }}>UTM links also work: <span className="mono">{base}/?utm_source=linkedin&amp;utm_medium=social&amp;utm_campaign=launch</span></p></>}
        {d && tab === 'Sessions' && <div className="listv">{d.recent.map((r: any, i: number) => <div key={i} className="rw"><div style={{ flex: 1 }}><b>{r.source}</b> <span className="m2">{r.medium}{r.campaign ? ' · ' + r.campaign : ''}{r.in_app ? ' · in-app ' + r.in_app : ''}</span><div className="m2">{r.device} · {r.browser} · {r.os}{r.country ? ' · ' + r.country : ''}{r.returning ? ' · returning' : ' · new'}</div></div><span className="m2">{new Date(r.started_at).toLocaleString()} · {fmt(r.seconds)}</span></div>)}{!d.recent.length && <p className="m2">No sessions in this period.</p>}</div>}
        {d && tab === 'Settings' && <><h3>Your domain</h3><p className="m2">Used to build shareable links and to ignore your own site as a referrer. Set it after you deploy.</p><div className="rw"><input className="f" style={{ flex: 1 }} placeholder="portfolio.example.com" value={dom} onChange={e => setDom(e.target.value)} /><button className="btn sm" onClick={async () => { try { await api.analyticsConfig({ domain: dom, enabled: on }); say('Saved'); load(); } catch (e) { say((e as Error).message); } }}>Save</button></div>
          <div className="rw"><div style={{ flex: 1 }}>Collect analytics<div className="m2">Turn off to stop recording new visits.</div></div><button className={'tgl ' + (on ? 'on' : '')} role="switch" aria-checked={on} onClick={() => setOn(!on)}><i /></button></div>
          <h3>How visitors are counted</h3><p className="m2" style={{ lineHeight: 1.6 }}>Only visitors who accept the cookie notice are recorded. A first-party cookie identifies the browser; if it is cleared, the same IP address + same device (browser, screen, timezone, language, CPU cores) maps back to the same visitor, while a different device on the same IP counts as a new visitor. IP addresses are never stored, only a keyed hash. Your own visits (while signed in as Admin) are not counted. Country appears only when your host adds a country header (Cloudflare, Vercel, CloudFront). Your own consent here: <b>{consent() ?? 'not asked'}</b>.</p></>}
      </div>
    </div>
  );
}
