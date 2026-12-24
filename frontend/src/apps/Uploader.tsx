import { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { api } from '../api';
import { useS } from '../store';

/** Drop zone / picker that uploads to an ImageKit folder. Admin only. */
export default function Uploader({ folder, onDone, label }: { folder: string; onDone: () => void; label?: string }) {
  const admin = useS(s => s.role) === 'admin', say = useS(s => s.say);
  const [over, setOver] = useState(false); const [busy, setBusy] = useState<string>('');
  const input = useRef<HTMLInputElement>(null);
  const run = async (files: File[]) => {
    for (const f of files) { setBusy(`${f.name} …`); try { await api.upload(folder, f, p => setBusy(`${f.name} ${p}%`)); } catch (e) { say((e as Error).message); } }
    setBusy(''); onDone();
  };
  if (!admin) return <p className="m2">Sign in as Admin to upload images here.</p>;
  return (
    <div className={'zone ' + (over ? 'over' : '')} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); e.stopPropagation(); setOver(false); run(Array.from(e.dataTransfer.files)); }} onClick={() => input.current?.click()}>
      <UploadCloud size={22} /><span>{busy || label || `Drop images here or click to upload to ${folder}`}</span>
      <input ref={input} type="file" multiple accept="image/*,application/pdf" hidden onChange={e => { run(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
    </div>
  );
}
