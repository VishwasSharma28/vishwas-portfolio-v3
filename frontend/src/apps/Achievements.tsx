import { useEffect, useState } from 'react';
import { api, thumb, type FileItem } from '../api';
import { useS } from '../store';
import type { Entry } from '../api';
import Lightbox from './Lightbox';
import Uploader from './Uploader';

export default function Achievements() {
  const admin = useS(s => s.role) === 'admin';
  const content = useS(s => s.content);
  const records: Entry[] = [...(content?.entries.achievements ?? []), ...(content?.entries.certifications ?? [])];
  const [cats, setCats] = useState<string[]>([]); const [cat, setCat] = useState(''); const [items, setItems] = useState<FileItem[]>([]); const [lb, setLb] = useState(-1); const [err, setErr] = useState('');
  const loadCats = () => api.list('/achievements').then(l => { setCats(l.folders.map(f => f.name)); setCat(c => c || l.folders[0]?.name || ''); if (!l.folders.length) setItems(l.files); }).catch(e => setErr(e.message));
  useEffect(() => { loadCats(); }, []);
  const loadItems = () => cat && api.list('/achievements/' + cat).then(l => setItems(l.files)).catch(e => setErr(e.message));
  useEffect(() => { loadItems(); }, [cat]);
  const folder = cat ? '/achievements/' + cat : '/achievements';
  return (
    <div className="col" style={{ height: '100%' }}>
      <div className="tb"><b>Achievements</b><span className="chips">{cats.map(c => <button key={c} className={'chip2 ' + (c === cat ? 'on' : '')} onClick={() => setCat(c)}>{c}</button>)}</span></div>
      <div className="main">
        {records.length > 0 && <><h3>Records</h3>{records.map((e, i) => <div key={i} className="rw"><div style={{ flex: 1 }}><b>{e.title}</b><div className="m2">{[e.organization, e.credentialId && `ID ${e.credentialId}`].filter(Boolean).join(' · ')}</div></div><span className="m2">{e.date}</span></div>)}<h3>Images</h3></>}
        {err && <p className="errtxt">{err}</p>}
        {!items.length && !err && <p className="m2">{admin ? 'Nothing here yet. Create folders such as “Certificates” under /achievements in Files and upload images.' : 'No items yet.'}</p>}
        <div className="grid cert">{items.map((f, i) => <button key={f.id} className="card" onClick={() => setLb(i)}><img className="certimg" loading="lazy" src={thumb(f.url, 420)} alt={f.name} /><p>{f.name.replace(/\.[^.]+$/, '')}</p></button>)}</div>
        <div style={{ marginTop: 14 }}><Uploader folder={folder} onDone={() => { loadCats(); loadItems(); }} /></div>
      </div>
      {lb >= 0 && <Lightbox items={items} index={lb} onIndex={setLb} onClose={() => setLb(-1)} />}
    </div>
  );
}
