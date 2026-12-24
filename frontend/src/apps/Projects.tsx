import { useEffect, useState } from 'react';
import { ExternalLink, FolderOpen, Github, Plus } from 'lucide-react';
import { api, thumb, type FileItem, type Project } from '../api';
import { useS } from '../store';
import { ContextMenu, type Menu } from '../ui';
import { trackEvent } from '../track';

type Media = { banner?: FileItem; logo?: FileItem };
const hue = (s: string) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
const grad = (n: string) => `linear-gradient(135deg,hsl(${hue(n)} 70% 55%),hsl(${hue(n) + 70} 70% 40%))`;
const blank = { name: '', description: '', stack: '', repo: '', live: '', published: true };

export default function Projects() {
  const { content, role, open, setContent, say } = useS(); const admin = role === 'admin';
  const [media, setMedia] = useState<Record<string, Media>>({}); const [cur, setCur] = useState<Project | null>(null); const [q, setQ] = useState('');
  const [form, setForm] = useState<(typeof blank & { id?: string }) | null>(null); const [menu, setMenu] = useState<Menu | null>(null); const [busy, setBusy] = useState(false);
  const projects = (content?.projects ?? []).filter(p => (admin || p.published) && (p.name + p.description + p.stack.join(' ')).toLowerCase().includes(q.toLowerCase()));
  useEffect(() => {
    (content?.projects ?? []).forEach(p => api.list('/projects/' + p.name).then(l => {
      const imgs = l.files.filter(f => f.mime?.startsWith('image/'));
      setMedia(m => ({ ...m, [p.name]: { banner: imgs.find(f => /^banner/i.test(f.name)) ?? imgs.find(f => !/^logo/i.test(f.name)), logo: imgs.find(f => /^logo/i.test(f.name)) } }));
    }).catch(() => undefined));
  }, [content]);

  /* admin: edit the portfolio_content document in the database */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mutate = async (fn: (raw: any) => void, ok: string) => { setBusy(true); try { const raw = await api.adminContent(); fn(raw); await api.saveContent(raw); setContent(await api.content()); say(ok); } catch (e) { say((e as Error).message); } finally { setBusy(false); } };
  const save = async () => {
    const f = form!; const name = f.name.trim(); if (!/^[A-Za-z0-9 _.-]{1,80}$/.test(name)) return say('Use letters, numbers, spaces, dots, dashes (max 80)');
    const links = [f.repo && { id: 'l-' + crypto.randomUUID(), label: 'GitHub', url: f.repo, kind: 'github', published: true }, f.live && { id: 'l-' + crypto.randomUUID(), label: 'Live site', url: f.live, kind: 'demo', published: true }].filter(Boolean).map((l, i) => ({ ...(l as object), order: i }));
    const stack = f.stack.split(',').map(s => s.trim()).filter(Boolean);
    await mutate(raw => {
      raw.projects = raw.projects ?? [];
      if (f.id) raw.projects = raw.projects.map((p: { id: string }) => (p.id === f.id ? { ...p, title: name, description: f.description, stack, links, published: f.published } : p));
      else raw.projects.push({ id: 'project-' + crypto.randomUUID(), title: name, description: f.description, folderId: raw.projectFolders?.[0]?.id ?? 'projects', stack, links, screenshots: [], featured: false, order: raw.projects.length, published: f.published });
    }, f.id ? 'Project updated' : 'Project added');
    if (!f.id) api.mkdir('/projects', name).catch(() => undefined); // images folder (ignored if ImageKit isn't set up or it already exists)
    setForm(null);
  };
  const remove = async (p: Project) => { if (!confirm(`Delete “${p.name}” from the portfolio? Its images in ImageKit are kept.`)) return; await mutate(raw => { raw.projects = raw.projects.filter((x: { id: string }) => x.id !== p.id); raw.displayedProjectIds = (raw.displayedProjectIds ?? []).filter((id: string) => id !== p.id); }, 'Project deleted'); setCur(null); };
  const toggle = (p: Project) => mutate(raw => { raw.projects = raw.projects.map((x: { id: string }) => (x.id === p.id ? { ...x, published: !p.published } : x)); }, p.published ? 'Unpublished' : 'Published');
  const edit = (p: Project) => setForm({ id: p.id, name: p.name, description: p.description, stack: p.stack.join(', '), repo: p.repo, live: p.live, published: p.published });
  const cardMenu = (e: React.MouseEvent, p: Project) => { if (!admin) return; e.preventDefault(); e.stopPropagation(); setMenu({ x: e.clientX, y: e.clientY, items: [['Open', () => setCur(p)], ['Edit…', () => edit(p)], [p.published ? 'Unpublish' : 'Publish', () => toggle(p)], ['Manage images', () => open('files', { start: '/projects/' + p.name })], '-', ['Delete', () => remove(p)]] }); };
  const bgMenu = (e: React.MouseEvent) => { if (!admin) return; e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, items: [['New project…', () => setForm({ ...blank })], ['Open Files', () => open('files', { start: '/projects' })]] }); };

  const Banner = ({ p, h }: { p: Project; h: number }) => { const b = media[p.name]?.banner; return <div className="banner" style={{ height: h, background: b ? `center/cover url(${thumb(b.url, 900)})` : grad(p.name) }}>{!b && <span className="mono">{p.name}</span>}</div>; };
  const Logo = ({ p, s }: { p: Project; s: number }) => { const l = media[p.name]?.logo; return <div className="plogo" style={{ width: s, height: s, background: l ? `center/cover url(${thumb(l.url, 160)})` : grad(p.name) }}>{!l && p.name[0]}</div>; };
  const F = (k: keyof typeof blank, l: string, ta = false) => <label className="rc-row col2">{l}{ta ? <textarea className="f" rows={3} value={String(form![k])} onChange={e => setForm({ ...form!, [k]: e.target.value })} /> : <input className="f" value={String(form![k])} onChange={e => setForm({ ...form!, [k]: e.target.value })} />}</label>;

  const formModal = form && <div className="modal" onClick={e => e.target === e.currentTarget && setForm(null)}><div className="dlg" onClick={e => e.stopPropagation()}>
    <h2>{form.id ? 'Edit project' : 'New project'}</h2>{F('name', 'Name')}{F('description', 'Description', true)}{F('stack', 'Stack (comma separated)')}{F('repo', 'GitHub repository URL')}{F('live', 'Live site URL')}
    <label className="rc-row">Published<input type="checkbox" checked={form.published} onChange={e => setForm({ ...form, published: e.target.checked })} /></label>
    <div className="rc-btns"><button className="btn g sm" onClick={() => setForm(null)}>Cancel</button><button className="btn sm" disabled={busy || !form.name.trim()} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></div></div></div>;

  if (cur) return (
    <div className="main pd" onContextMenu={e => cardMenu(e, cur)}>
      <button className="btn g sm" onClick={() => setCur(null)}>‹ All projects</button>
      <Banner p={cur} h={170} /><div className="pdhead"><Logo p={cur} s={64} /></div>
      <h2>{cur.name} {!cur.published && <span className="tag">Draft</span>}</h2><p className="m2">{cur.description}</p>
      <h3>Stack</h3>{cur.stack.length ? cur.stack.map(t => <span key={t} className="tag ok">{t}</span>) : <span className="m2">Not specified</span>}
      <div className="btns">
        {cur.repo ? <a className="btn" href={cur.repo} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent('outbound:github-' + cur.name)}><Github size={15} /> GitHub repository</a> : <button className="btn g" disabled>No repository link</button>}
        {cur.live ? <a className="btn g" href={cur.live} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent('outbound:live-' + cur.name)}><ExternalLink size={15} /> Live site</a> : <button className="btn g" disabled>Live site · not deployed</button>}
        {admin && <><button className="btn g" onClick={() => open('files', { start: '/projects/' + cur.name })}><FolderOpen size={15} /> Manage images</button><button className="btn g" onClick={() => edit(cur)}>Edit</button><button className="btn g" onClick={() => remove(cur)}>Delete</button></>}
      </div>{formModal}<ContextMenu m={menu} onClose={() => setMenu(null)} />
    </div>
  );
  return (
    <div className="col" style={{ height: '100%' }} onContextMenu={bgMenu}>
      <div className="tb"><b>Projects</b><div className="srch"><input placeholder="Filter" value={q} onChange={e => setQ(e.target.value)} /></div><span style={{ flex: 1 }} />{admin && <button className="btn sm" onClick={() => setForm({ ...blank })}><Plus size={14} /> New project</button>}</div>
      <div className="main"><div className="grid wide">{projects.map(p => (
        <button key={p.id} className="card pj" onClick={() => { setCur(p); trackEvent('project_view:' + p.name); }} onContextMenu={e => cardMenu(e, p)}><Banner p={p} h={92} /><div className="pl"><Logo p={p} s={42} /></div>
          <p><b>{p.name}</b>{!p.published && <span className="tag"> Draft</span>}<small>{p.description}</small>{p.stack.slice(0, 3).map(t => <span key={t} className="tag ok">{t}</span>)}</p></button>))}</div>
        {!projects.length && <p className="m2">{admin ? 'No projects yet. Right-click or use “New project”.' : 'No projects yet.'}</p>}
        {admin && <p className="m2" style={{ marginTop: 14 }}>Right-click a project to edit, publish or delete it. Images: right-click → Manage images (name a file <code>banner</code> or <code>logo</code>).</p>}</div>
      {formModal}<ContextMenu m={menu} onClose={() => setMenu(null)} />
    </div>
  );
}
