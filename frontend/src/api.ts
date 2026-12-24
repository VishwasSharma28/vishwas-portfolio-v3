export interface FileItem { id: string; name: string; url: string; thumbnail: string; path: string; size: number; type: string; mime: string }
export interface Folder { id: string; name: string; path: string }
export interface Listing { path: string; folders: Folder[]; files: FileItem[] }
export interface Project { id: string; name: string; language: string; stack: string[]; description: string; repo: string; live: string; published: boolean }
export interface Entry { title: string; organization?: string; period?: string; date?: string; description?: string; category?: string; location?: string; credentialId?: string }
export interface Content {
  profile: { name: string; handle: string; location: string; role: string; focus: string[]; bio: string; email: string; avatar: string };
  socials: { name: string; url: string }[]; projects: Project[];
  entries: Record<'education' | 'experience' | 'internships' | 'leadership' | 'certifications' | 'achievements', Entry[]>;
  skills: { name: string; category: string }[]; notes: string;
}
/* The database stores one rich PortfolioContent document; this maps it onto what the UI needs. */
/* eslint-disable @typescript-eslint/no-explicit-any */
export function adapt(raw: any): Content {
  const byOrder = (a: any[] = []) => [...a].sort((x, y) => (x.order ?? 0) - (y.order ?? 0));
  const field = (k: string) => (raw.profileFields ?? []).find((f: any) => f.key === k)?.value ?? '';
  const link = (links: any[], ...kinds: string[]) => byOrder(links).find(l => kinds.includes(l.kind))?.url ?? '';
  const entries = (k: string): Entry[] => byOrder(raw[k]).map((e: any) => ({ title: e.title, organization: e.organization, period: e.period, date: e.date, description: e.description, category: e.category, location: e.location, credentialId: e.credentialId }));
  return {
    profile: { name: field('name'), handle: field('githubUsername'), location: field('location'), role: field('role'), focus: [], bio: [field('introduction'), field('bio')].filter(Boolean).join(' '), email: field('email'), avatar: field('avatarUrl') },
    socials: byOrder(raw.socialLinks).map((l: any) => ({ name: l.label, url: l.url })),
    projects: byOrder(raw.projects).map((p: any) => ({ id: p.id, name: p.title, language: (p.stack ?? [])[0] ?? '', stack: p.stack ?? [], description: p.description ?? '', repo: link(p.links ?? [], 'github'), live: link(p.links ?? [], 'demo', 'website'), published: p.published !== false })),
    entries: { education: entries('education'), experience: entries('experience'), internships: entries('internships'), leadership: entries('leadership'), certifications: entries('certifications'), achievements: entries('achievements') },
    skills: byOrder(raw.skills).map((s: any) => ({ name: s.name, category: s.category })), notes: raw.notes ?? '',
  };
}

async function j<T>(r: Response): Promise<T> {
  if (!r.ok) { let m = r.statusText; try { m = (await r.json()).error || m; } catch { /* ignore */ } throw new Error(m); }
  return r.json() as Promise<T>;
}
const send = (method: string, url: string, body?: unknown) =>
  fetch(url, { method, credentials: 'include', headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  me: () => fetch('/api/auth/me', { credentials: 'include' }).then(r => j<{ role: 'admin' | 'guest' }>(r)),
  login: (password: string) => send('POST', '/api/auth/login', { password }).then(r => j<{ role: 'admin' }>(r)),
  logout: () => send('POST', '/api/auth/logout'),
  list: (path: string) => fetch('/api/files?path=' + encodeURIComponent(path)).then(r => j<Listing>(r)),
  mkdir: (parent: string, name: string) => send('POST', '/api/folders', { parent, name }).then(r => j<unknown>(r)),
  rmdir: (path: string) => send('DELETE', '/api/folders', { path }).then(r => j<unknown>(r)),
  rm: (id: string) => send('DELETE', '/api/files/' + id).then(r => j<unknown>(r)),
  copyFile: (from: string, to: string) => send('POST', '/api/files/copy', { from, to }).then(r => j<unknown>(r)),
  copyFolder: (from: string, to: string) => send('POST', '/api/folders/copy', { from, to }).then(r => j<unknown>(r)),
  analytics: (days = 30) => fetch('/api/admin/analytics?days=' + days, { credentials: 'include' }).then(r => j<Record<string, any>>(r)),
  analyticsConfig: (v: unknown) => send('POST', '/api/admin/analytics/config', v).then(r => j<unknown>(r)),
  newLink: (v: unknown) => send('POST', '/api/admin/links', v).then(r => j<{ code: string }>(r)),
  delLink: (c: string) => send('DELETE', '/api/admin/links/' + c).then(r => j<unknown>(r)),
  moveFile: (from: string, to: string) => send('POST', '/api/files/move', { from, to }).then(r => j<unknown>(r)),
  moveFolder: (from: string, to: string) => send('POST', '/api/folders/move', { from, to }).then(r => j<unknown>(r)),
  renameFile: (path: string, name: string) => send('POST', '/api/files/rename', { path, name }).then(r => j<unknown>(r)),
  renameFolder: (path: string, name: string) => send('POST', '/api/folders/rename', { path, name }).then(r => j<unknown>(r)),
  settings: () => fetch('/api/settings').then(r => j<Record<string, unknown>>(r)),
  saveSettings: (v: unknown) => send('PUT', '/api/settings', v).then(r => j<unknown>(r)),
  content: () => fetch('/api/content').then(r => j<unknown>(r)).then(adapt),
  adminContent: () => fetch('/api/admin/content', { credentials: 'include' }).then(r => j<unknown>(r)),
  saveContent: (v: unknown) => send('PUT', '/api/admin/content', v).then(r => j<unknown>(r)),
  preferences: () => fetch('/api/preferences', { credentials: 'include' }).then(r => j<Record<string, unknown> | null>(r)),
  savePreferences: (v: unknown) => send('PUT', '/api/preferences', v).then(r => j<unknown>(r)),
  upload: (folder: string, file: File, onProgress?: (pct: number) => void) =>
    new Promise<FileItem>((res, rej) => {
      const x = new XMLHttpRequest(), fd = new FormData();
      fd.append('file', file);
      x.open('POST', '/api/files/upload?folder=' + encodeURIComponent(folder));
      x.withCredentials = true;
      x.upload.onprogress = e => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
      x.onload = () => { try { const b = JSON.parse(x.responseText); x.status < 300 ? res(b) : rej(new Error(b.error || x.statusText)); } catch { rej(new Error('Upload failed')); } };
      x.onerror = () => rej(new Error('Network error'));
      x.send(fd);
    }),
};
export const thumb = (url: string, w = 400) => (url ? `${url}${url.includes('?') ? '&' : '?'}tr=w-${w}` : '');
export const fmtSize = (n: number) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
