import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownAZ, ChevronLeft, ChevronRight, ChevronUp, FileText, Film, Grid, List, Music, Search, UploadCloud } from 'lucide-react';
import { api, fmtSize, thumb, type FileItem, type Folder, type Listing } from '../api';
import { useS } from '../store';
import { joinPath, useV, type ClipItem } from '../vfs';
import { ContextMenu, type Menu } from '../ui';
import Lightbox from './Lightbox';

const ADMIN_FAV: [string, string][] = [['/', 'All files'], ['/projects', 'Projects'], ['/achievements', 'Achievements'], ['/wallpapers', 'Wallpapers'], ['/uploads', 'Uploads']];
const GUEST_FAV: [string, string][] = [['/', 'Home'], ['/projects', 'Projects'], ['/achievements', 'Achievements']];
const parent = (p: string) => p.split('/').slice(0, -1).join('/') || '/';
const inUploads = (p: string) => p === '/uploads' || p.startsWith('/uploads/');
const FolderIcon = ({ s = 54 }: { s?: number }) => <svg width={s} height={s * 0.82} viewBox="0 0 64 52"><path d="M4 8a4 4 0 0 1 4-4h14l5 5h29a4 4 0 0 1 4 4v3H4z" fill="#2a8fd9" /><rect x="4" y="14" width="56" height="34" rx="4" fill="#4db3f5" /></svg>;
type Row = { key: string; name: string; kind: 'folder' | 'file' | 'doc'; local: boolean; id: string; path: string; remote?: FileItem; fol?: Folder; size: number; created: string; mime: string; app?: string };
const isVideo = (m: string) => m?.startsWith('video/'), isAudio = (m: string) => m?.startsWith('audio/'), isImg = (m: string) => m?.startsWith('image/');

function Tree({ path, go, depth, drop }: { path: string; go: (p: string) => void; depth: number; drop: (e: React.DragEvent, to: string) => void }) {
  const admin = useS(s => s.role) === 'admin'; const [kids, setKids] = useState<Folder[] | null>(null);
  useEffect(() => { api.list(path).then(l => setKids(l.folders)).catch(() => setKids([])); }, []);
  return <div>{(kids ?? []).filter(f => admin || path !== '/' || ['projects', 'achievements'].includes(f.name.toLowerCase())).map(f => <TreeNode key={f.id} f={f} go={go} depth={depth} drop={drop} />)}</div>;
}
function TreeNode({ f, go, depth, drop }: { f: Folder; go: (p: string) => void; depth: number; drop: (e: React.DragEvent, to: string) => void }) {
  const [open, setOpen] = useState(false);
  return <div><div className="tn" style={{ paddingLeft: 8 + depth * 12 }} onDragOver={e => e.preventDefault()} onDrop={e => drop(e, f.path)}><span onClick={() => setOpen(o => !o)} className="tw">{open ? '▾' : '▸'}</span><span onClick={() => go(f.path)}>{f.name}</span></div>{open && <Tree path={f.path} go={go} depth={depth + 1} drop={drop} />}</div>;
}

export default function FileManager({ start = '/' }: { start?: string }) {
  const admin = useS(s => s.role) === 'admin', say = useS(s => s.say), openApp = useS(s => s.open), v = useV(), FAV = admin ? ADMIN_FAV : GUEST_FAV;
  const [hist, setHist] = useState<string[]>([start]); const [hi, setHi] = useState(0); const path = hist[hi];
  const [data, setData] = useState<Listing | null>(null); const [err, setErr] = useState(''); const [view, setView] = useState<'grid' | 'list'>('grid');
  const [sort, setSort] = useState<'name' | 'size' | 'date' | 'type'>('name'); const [q, setQ] = useState(''); const [sel, setSel] = useState<Set<string>>(new Set()); const anchor = useRef('');
  const [lb, setLb] = useState(-1); const [menu, setMenu] = useState<Menu | null>(null); const [ren, setRen] = useState<{ key: string; val: string } | null>(null);
  const [newF, setNewF] = useState<string | null>(null); const [dropKey, setDropKey] = useState(''); const [drag, setDrag] = useState(false); const [jobs, setJobs] = useState<{ id: string; name: string; pct: number }[]>([]);
  const fileIn = useRef<HTMLInputElement>(null), ensured = useRef(false); const upDir = admin && inUploads(path);
  useEffect(() => { go(start); }, [start]);
  const go = (p: string) => { setHist(h => [...h.slice(0, hi + 1), p]); setHi(h => h + 1); setSel(new Set()); setQ(''); };
  const load = useCallback(() => { setErr(''); api.list(path).then(setData).catch(e => { setData(null); setErr(e.message); }); }, [path]);
  useEffect(load, [load]);
  useEffect(() => { if (admin && path === '/' && data && !ensured.current && !data.folders.some(f => f.name.toLowerCase() === 'uploads')) { ensured.current = true; api.mkdir('/', 'uploads').then(load).catch(() => undefined); } }, [data, admin, path]);

  const virt: Row[] = path === '/' ? [{ key: 'a:socials', name: 'Socials', kind: 'folder', local: false, id: 'socials', path: '', size: 0, created: '', mime: 'folder', app: 'socials' }, ...(admin ? [{ key: 'a:analytics', name: 'Analytics', kind: 'folder' as const, local: false, id: 'analytics', path: '', size: 0, created: '', mime: 'folder', app: 'analytics' }] : [])] : [];
  const rows: Row[] = ([...virt,
    ...(data?.folders ?? []).map(f => ({ key: 'r:' + f.id, name: f.name, kind: 'folder' as const, local: false, id: f.id, path: f.path, fol: f, size: 0, created: '', mime: 'folder' })),
    ...(v.items[path] ?? []).map(l => ({ key: 'l:' + l.id, name: l.name, kind: l.kind, local: true, id: l.id, path: joinPath(path, l.name), size: l.text?.length ?? 0, created: '', mime: l.kind === 'folder' ? 'folder' : 'text/plain' })),
    ...(data?.files ?? []).map(f => ({ key: 'r:' + f.id, name: f.name, kind: 'file' as const, local: false, id: f.id, path: f.path, remote: f, size: f.size, created: (f as FileItem & { created?: string }).created ?? '', mime: f.mime })),
  ] as Row[]).filter(r => r.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => (a.app ? -1 : 0) - (b.app ? -1 : 0) || (a.kind === 'folder' ? 0 : 1) - (b.kind === 'folder' ? 0 : 1) || (sort === 'size' ? b.size - a.size : sort === 'date' ? b.created.localeCompare(a.created) : sort === 'type' ? a.mime.localeCompare(b.mime) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name, undefined, { numeric: true })));
  const byKey = (k: string) => rows.find(r => r.key === k);
  const canEdit = (r: Row) => !r.app && (r.local ? true : admin);
  const media = rows.filter(r => r.remote && (isImg(r.mime) || r.mime === 'application/pdf')).map(r => r.remote!);
  const fail = (e: unknown) => say((e as Error).message);

  const open = (r: Row) => {
    if (r.app) return openApp(r.app); if (r.kind === 'folder') return go(r.path); if (r.local) return openApp('text', { id: r.id, path });
    const f = r.remote!, av = rows.filter(x => x.remote && (isVideo(x.mime) || isAudio(x.mime)));
    if (isVideo(f.mime) || isAudio(f.mime)) return openApp('video', { list: av.map(x => ({ url: x.remote!.url, name: x.name, mime: x.mime })), index: av.findIndex(x => x.id === r.id) });
    if (isImg(f.mime) || f.mime === 'application/pdf') return setLb(media.findIndex(m => m.id === f.id));
    window.open(f.url, '_blank', 'noopener');
  };
  const upload = async (files: File[], to = path) => {
    if (!admin) return say('Only the admin can upload files'); if (!inUploads(to)) return say('Uploads are only allowed in the Uploads folder. Drop files there, then cut/paste or drag them where they belong.');
    for (const f of files) { const id = crypto.randomUUID(); setJobs(j => [...j, { id, name: f.name, pct: 0 }]); try { await api.upload(to, f, pct => setJobs(j => j.map(x => (x.id === id ? { ...x, pct } : x)))); } catch (e) { fail(e); } setJobs(j => j.filter(x => x.id !== id)); }
    load();
  };
  const newFolder = async (name: string) => { setNewF(null); name = name.trim(); if (!name) return; if (admin) { try { await api.mkdir(path, name); load(); } catch (e) { fail(e); } } else v.add(path, { id: crypto.randomUUID(), name, kind: 'folder' }); };
  const newDoc = () => { const id = crypto.randomUUID(); v.add(path, { id, name: 'untitled.txt', kind: 'doc', text: '' }); setRen({ key: 'l:' + id, val: 'untitled.txt' }); };
  const doRename = async () => { if (!ren) return; const r = byKey(ren.key), name = ren.val.trim(); setRen(null); if (!r || !name || name === r.name) return; if (r.local) return v.rename(path, r.id, name); try { r.kind === 'folder' ? await api.renameFolder(r.path, name) : await api.renameFile(r.path, name); setTimeout(load, r.kind === 'folder' ? 1500 : 0); } catch (e) { fail(e); } };
  const del = async (keys: string[]) => {
    const rs = keys.map(byKey).filter((r): r is Row => !!r && canEdit(r)); if (!rs.length) return;
    if (!confirm(`Delete ${rs.length === 1 ? '“' + rs[0].name + '”' : rs.length + ' items'}?${admin && rs.some(r => !r.local) ? ' This removes it from ImageKit and cannot be undone.' : ''}`)) return;
    for (const r of rs) { if (r.local) v.remove(path, r.id); else try { r.kind === 'folder' ? await api.rmdir(r.path) : await api.rm(r.id); } catch (e) { fail(e); } } setSel(new Set()); load();
  };
  /* cut / copy / paste, like a desktop OS */
  const clipOf = (keys: string[], mode: 'cut' | 'copy') => { const items: ClipItem[] = keys.map(byKey).filter((r): r is Row => !!r && !r.app && (r.local || admin)).map(r => ({ name: r.name, kind: r.kind, local: r.local, id: r.id, path: r.path, from: path, text: v.items[path]?.find(x => x.id === r.id)?.text })); if (!items.length) { say(mode === 'cut' ? 'Nothing here you can cut' : 'Nothing here you can copy'); return; } v.setClip({ mode, items }); say(`${items.length} item${items.length > 1 ? 's' : ''} ${mode === 'cut' ? 'cut' : 'copied'}`); };
  const paste = async () => {
    const c = v.clip; if (!c) return; const here = path;
    for (const it of c.items) {
      if (it.local) { if (c.mode === 'cut') v.move(it.from, it.id, here); else v.add(here, { id: crypto.randomUUID(), name: it.from === here ? it.name.replace(/(\.[^.]*)?$/, ' copy$1') : it.name, kind: it.kind === 'folder' ? 'folder' : 'doc', text: it.text }); continue; }
      if (!admin) continue; if (it.from === here) { say(c.mode === 'cut' ? 'Already in this folder' : 'Choose a different folder to paste a copy'); continue; } if (it.kind === 'folder' && (here === it.path || here.startsWith(it.path + '/'))) { say('A folder can’t go inside itself'); continue; }
      try { if (c.mode === 'cut') it.kind === 'folder' ? await api.moveFolder(it.path, here) : await api.moveFile(it.path, here); else it.kind === 'folder' ? await api.copyFolder(it.path, here) : await api.copyFile(it.path, here); } catch (e) { fail(e); }
    }
    if (c.mode === 'cut') v.setClip(null); setTimeout(load, 700);
  };
  const dropOn = async (e: React.DragEvent, to: string) => {
    e.preventDefault(); e.stopPropagation(); setDropKey(''); const raw = e.dataTransfer.getData('text/x-vos');
    if (!raw) { if (e.dataTransfer.files.length) upload(Array.from(e.dataTransfer.files), to); return; }
    const { keys, from } = JSON.parse(raw) as { keys: string[]; from: string };
    for (const k of keys) { const loc = k.startsWith('l:') ? (v.items[from] ?? []).find(x => 'l:' + x.id === k) : null;
      if (loc) { if (loc.kind === 'folder' && to.startsWith(joinPath(from, loc.name))) continue; v.move(from, loc.id, to); }
      else if (admin && k.startsWith('r:')) { const row = rows.find(x => x.key === k); if (!row || row.path === to || to.startsWith(row.path + '/')) continue; try { row.kind === 'folder' ? await api.moveFolder(row.path, to) : await api.moveFile(row.path, to); } catch (er) { fail(er); } } }
    setTimeout(load, 700);
  };
  const dragStart = (e: React.DragEvent, r: Row) => { if (!canEdit(r)) { e.preventDefault(); return; } const keys = sel.has(r.key) ? [...sel].filter(k => canEdit(byKey(k)!)) : [r.key]; e.dataTransfer.setData('text/x-vos', JSON.stringify({ keys, from: path })); e.dataTransfer.effectAllowed = 'move'; };
  const click = (e: React.MouseEvent, r: Row) => { e.stopPropagation(); const n = new Set(sel);
    if (e.shiftKey && anchor.current) { const a = rows.findIndex(x => x.key === anchor.current), b = rows.findIndex(x => x.key === r.key); rows.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => n.add(x.key)); }
    else if (e.ctrlKey || e.metaKey) { n.has(r.key) ? n.delete(r.key) : n.add(r.key); anchor.current = r.key; } else { n.clear(); n.add(r.key); anchor.current = r.key; } setSel(n); };
  const itemMenu = (e: React.MouseEvent, r: Row) => {
    e.preventDefault(); e.stopPropagation(); const keys = sel.has(r.key) ? [...sel] : [r.key]; if (!sel.has(r.key)) setSel(new Set([r.key]));
    const items: Menu['items'] = [['Open', () => open(r)]]; if (r.remote) items.push(['Copy link', () => { navigator.clipboard?.writeText(r.remote!.url); say('Link copied'); }]);
    if (r.app) return setMenu({ x: e.clientX, y: e.clientY, items });
    const can = canEdit(r); items.push('-', ['Cut   Ctrl+X', () => clipOf(keys, 'cut'), !can], ['Copy   Ctrl+C', () => clipOf(keys, 'copy'), !can], ...(r.kind === 'folder' && v.clip ? [['Paste into folder', async () => { const old = hist; void old; setHist(h => [...h.slice(0, hi + 1), r.path]); setHi(h => h + 1); setTimeout(paste, 50); }] as Menu['items'][number]] : []), '-', ['Rename   F2', () => setRen({ key: r.key, val: r.name }), !can], ['Delete   Del', () => del(keys), !can]);
    setMenu({ x: e.clientX, y: e.clientY, items });
  };
  const bgMenu = (e: React.MouseEvent) => { e.preventDefault(); setSel(new Set());
    const items: Menu['items'] = admin ? [['New Folder', () => setNewF('')], [upDir ? 'Upload files…' : 'Upload files… (only inside Uploads)', () => fileIn.current?.click(), !upDir], '-', [`Paste${v.clip ? ` (${v.clip.items.length} ${v.clip.mode})` : ''}   Ctrl+V`, paste, !v.clip], '-', ['Refresh', load]] : [['New Folder', () => setNewF('')], ['New Text Document', newDoc], '-', [`Paste${v.clip ? ` (${v.clip.items.length})` : ''}   Ctrl+V`, paste, !v.clip], '-', ['Refresh', load], '-', ['Items you create stay in this tab only', () => undefined, true]];
    setMenu({ x: e.clientX, y: e.clientY, items }); };
  const keys = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return; const one = [...sel][0] ? byKey([...sel][0]) : null, mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Delete' || e.key === 'Backspace') del([...sel]); else if (e.key === 'F2' && one && canEdit(one)) setRen({ key: one.key, val: one.name }); else if (e.key === 'Enter' && one) open(one);
    else if (mod && e.key === 'a') { e.preventDefault(); setSel(new Set(rows.filter(r => !r.app).map(r => r.key))); } else if (mod && e.key === 'x') { e.preventDefault(); clipOf([...sel], 'cut'); } else if (mod && e.key === 'c') { e.preventDefault(); clipOf([...sel], 'copy'); } else if (mod && e.key === 'v') { e.preventDefault(); paste(); }
    else if (e.key === 'Escape') setSel(new Set()); else if (e.altKey && e.key === 'ArrowLeft') setHi(h => Math.max(0, h - 1)); else if (e.altKey && e.key === 'ArrowRight') setHi(h => Math.min(hist.length - 1, h + 1)); else if (e.altKey && e.key === 'ArrowUp') go(parent(path));
  };
  const crumbs = path.split('/').filter(Boolean);
  const label = (r: Row) => ren?.key === r.key ? <input className="f rn" autoFocus value={ren.val} onFocus={e => e.target.select()} onChange={e => setRen({ key: r.key, val: e.target.value })} onBlur={doRename} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') doRename(); if (e.key === 'Escape') setRen(null); }} onClick={e => e.stopPropagation()} /> : <span>{r.name}</span>;
  const icon = (r: Row) => r.kind === 'folder' ? <FolderIcon /> : r.local ? <FileText size={44} /> : isImg(r.mime) ? <img className="thumb" loading="lazy" src={thumb(r.remote!.url, 240)} alt="" /> : isVideo(r.mime) ? (r.remote!.thumbnail ? <div className="thumb vid"><img src={r.remote!.thumbnail} alt="" /><Film size={22} /></div> : <Film size={44} />) : isAudio(r.mime) ? <Music size={44} /> : <FileText size={44} />;
  const cut = new Set(v.clip?.mode === 'cut' ? v.clip.items.map(i => (i.local ? 'l:' : 'r:') + i.id) : []);

  return (
    <div tabIndex={0} className={'row fm ' + (drag ? 'dragging' : '')} onKeyDown={keys} onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDrag(true); } }} onDragLeave={e => { if (e.currentTarget === e.target) setDrag(false); }} onDrop={e => { setDrag(false); if (e.dataTransfer.files.length) { e.preventDefault(); upload(Array.from(e.dataTransfer.files)); } }}>
      <div className="side"><small>Favourites</small>{FAV.map(([p, n]) => <div key={p} className={path === p ? 'on' : ''} onClick={() => go(p)} onDragOver={e => e.preventDefault()} onDrop={e => dropOn(e, p)}>{n}</div>)}<div onClick={() => openApp('socials')}>Socials</div>{admin && <div onClick={() => openApp('analytics')}>Analytics</div>}
        <small>Folders</small><Tree path="/" go={go} depth={0} drop={dropOn} /></div>
      <div className="col">
        <div className="tb">
          <button className="ib" disabled={hi === 0} onClick={() => setHi(hi - 1)} aria-label="Back"><ChevronLeft size={16} /></button><button className="ib" disabled={hi >= hist.length - 1} onClick={() => setHi(hi + 1)} aria-label="Forward"><ChevronRight size={16} /></button><button className="ib" disabled={path === '/'} onClick={() => go(parent(path))} aria-label="Up"><ChevronUp size={16} /></button>
          <div className="crumbs"><span onClick={() => go('/')} onDragOver={e => e.preventDefault()} onDrop={e => dropOn(e, '/')}>{admin ? 'Files' : 'Home'}</span>{crumbs.map((c, i) => { const p = '/' + crumbs.slice(0, i + 1).join('/'); return <span key={p} onClick={() => go(p)} onDragOver={e => e.preventDefault()} onDrop={e => dropOn(e, p)}> › {c}</span>; })}</div>
          <select className="sortsel" value={sort} onChange={e => setSort(e.target.value as typeof sort)} aria-label="Sort by"><option value="name">Name</option><option value="size">Size</option><option value="date">Date</option><option value="type">Kind</option></select><ArrowDownAZ size={14} />
          <div className="seg"><i className={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')}><Grid size={14} /></i><i className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}><List size={14} /></i></div>
          <div className="srch"><Search size={13} /><input placeholder="Search" value={q} onChange={e => setQ(e.target.value)} /></div>
        </div>
        <div className="main" onClick={() => setSel(new Set())} onContextMenu={bgMenu}>
          {err && <p className="errtxt">{err}</p>}
          {newF !== null && <div className="rw"><FolderIcon s={34} /><input className="f rn" autoFocus placeholder="Folder name" value={newF} onChange={e => setNewF(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') newFolder(newF); if (e.key === 'Escape') setNewF(null); }} onBlur={() => newFolder(newF)} /></div>}
          {data && !rows.length && newF === null && <p className="m2 empty">{q ? 'No matches.' : 'This folder is empty.'}{!q && <><br />Right-click for options{upDir ? ' or drag files in from your computer.' : '.'}</>}</p>}
          <div className={view === 'grid' ? 'grid' : 'listv'}>
            {rows.map(r => (
              <div key={r.key} draggable={canEdit(r)} className={'fo ' + (sel.has(r.key) ? 'sel ' : '') + (dropKey === r.key ? 'dropt ' : '') + (cut.has(r.key) ? 'cutd' : '')} onClick={e => click(e, r)} onDoubleClick={() => open(r)} onContextMenu={e => itemMenu(e, r)} onDragStart={e => dragStart(e, r)}
                onDragOver={e => { if (r.kind === 'folder' && !r.app) { e.preventDefault(); setDropKey(r.key); } }} onDragLeave={() => setDropKey('')} onDrop={e => (r.kind === 'folder' && !r.app ? dropOn(e, r.path) : undefined)}>
                {icon(r)}{label(r)}{view === 'list' && <small className="m2">{r.kind === 'folder' ? 'Folder' : fmtSize(r.size)}</small>}{r.local && <small className="tag">local</small>}</div>))}
          </div>
        </div>
        {jobs.length > 0 && <div className="jobs">{jobs.map(j => <div key={j.id}><span>{j.name}</span><div className="pb"><i style={{ width: j.pct + '%' }} /></div></div>)}</div>}
        <div className="status m2">{rows.length} items{sel.size ? ` · ${sel.size} selected` : ''}{v.clip ? ` · clipboard: ${v.clip.items.length} (${v.clip.mode})` : ''}{admin ? ' · Admin: changes are saved to ImageKit' : ' · Guest: your changes last until you close this tab'}</div>
      </div>
      <input ref={fileIn} type="file" multiple accept="image/*,video/*,audio/*,application/pdf" hidden onChange={e => { upload(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      {drag && <div className="dropov">{!admin ? 'Read-only: sign in as Admin to upload' : upDir ? <><UploadCloud size={28} /> Drop to upload to {path}</> : 'Uploads are only allowed inside the Uploads folder'}</div>}
      {lb >= 0 && <Lightbox items={media} index={lb} onIndex={setLb} onClose={() => setLb(-1)} />}
      <ContextMenu m={menu} onClose={() => setMenu(null)} />
    </div>
  );
}
