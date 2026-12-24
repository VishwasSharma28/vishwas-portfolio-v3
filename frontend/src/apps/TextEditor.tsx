import { useV } from '../vfs';
export default function TextEditor({ id, path }: { id: string; path: string }) {
  const item = useV(s => (s.items[path] ?? []).find(x => x.id === id)), set = useV(s => s.text);
  if (!item) return <div className="main"><p className="m2">This document was deleted.</p></div>;
  return <div className="col" style={{ height: '100%' }}><div className="tb"><b>{item.name}</b><span className="m2">Stays on this device until you reload</span></div>
    <textarea className="f editor" value={item.text ?? ''} onChange={e => set(path, id, e.target.value)} placeholder="Start typing…" autoFocus /></div>;
}
