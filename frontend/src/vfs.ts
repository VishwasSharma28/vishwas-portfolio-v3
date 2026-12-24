import { create } from 'zustand';
// Guest-side virtual files. In memory only: gone on reload, never sent to the server, invisible to other visitors.
export interface Local { id: string; name: string; kind: 'folder' | 'doc'; text?: string }
export interface ClipItem { name: string; kind: 'folder' | 'file' | 'doc'; local: boolean; id: string; path: string; from: string; text?: string }
interface V {
  clip: { mode: 'cut' | 'copy'; items: ClipItem[] } | null; setClip: (c: V['clip']) => void;
  items: Record<string, Local[]>; // folder path -> local entries shown inside it
  add: (path: string, e: Local) => void; remove: (path: string, id: string) => void; rename: (path: string, id: string, name: string) => void;
  move: (from: string, id: string, to: string) => void; text: (path: string, id: string, t: string) => void;
}
export const joinPath = (a: string, b: string) => (a === '/' ? '' : a) + '/' + b;
export const useV = create<V>()((set, get) => ({
  items: {}, clip: null, setClip: clip => set({ clip }),
  add: (path, e) => set(s => ({ items: { ...s.items, [path]: [...(s.items[path] ?? []), e] } })),
  remove: (path, id) => set(s => { const e = (s.items[path] ?? []).find(x => x.id === id), items = { ...s.items, [path]: (s.items[path] ?? []).filter(x => x.id !== id) }; if (e?.kind === 'folder') delete items[joinPath(path, e.name)]; return { items }; }),
  rename: (path, id, name) => set(s => { const e = (s.items[path] ?? []).find(x => x.id === id); if (!e) return s; const items = { ...s.items, [path]: s.items[path].map(x => (x.id === id ? { ...x, name } : x)) }; if (e.kind === 'folder') { const a = joinPath(path, e.name), b = joinPath(path, name); if (items[a]) { items[b] = items[a]; delete items[a]; } } return { items }; }),
  move: (from, id, to) => { const e = (get().items[from] ?? []).find(x => x.id === id); if (!e || from === to) return; const sub = e.kind === 'folder' ? get().items[joinPath(from, e.name)] : undefined; get().remove(from, id); get().add(to, e); if (sub) set(s => ({ items: { ...s.items, [joinPath(to, e.name)]: sub } })); },
  text: (path, id, t) => set(s => ({ items: { ...s.items, [path]: (s.items[path] ?? []).map(x => (x.id === id ? { ...x, text: t } : x)) } })),
}));
