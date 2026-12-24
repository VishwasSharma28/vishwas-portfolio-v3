import { useEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
export interface Clip { url: string; name: string; mime: string }
const MSG: Record<number, string> = { 1: 'Playback was cancelled.', 2: 'A network error stopped the download.', 3: 'The file could not be decoded (often an HEVC/H.265 video from a phone).', 4: 'This browser cannot play this file format.' };
export default function VideoPlayer({ list = [], index = 0 }: { list?: Clip[]; index?: number }) {
  const [i, setI] = useState(index), [err, setErr] = useState(''), v = useRef<HTMLVideoElement>(null); useEffect(() => setI(index), [index, list.length]); useEffect(() => setErr(''), [i]);
  const clip = list[i]; if (!clip) return <div className="main"><p className="m2">Nothing to play. Open a video from Files.</p></div>;
  return (
    <div className="row vp"><div className="col"><div className="vstage">
      <video key={clip.url} ref={v} src={clip.url} controls autoPlay playsInline preload="auto" onError={e => setErr(MSG[e.currentTarget.error?.code ?? 0] ?? 'Playback failed.')} onEnded={() => i < list.length - 1 && setI(i + 1)} />
      {err && <div className="gover" style={{ position: 'absolute' }}><div>{err}</div><a className="btn sm" href={clip.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open the file directly</a></div>}</div>
      <div className="vbar"><b>{clip.name}</b> <span className="m2">{list.length > 1 ? `${i + 1} / ${list.length}` : ''}</span></div></div>
      {list.length > 1 && <div className="side vlist">{list.map((c, k) => <div key={c.url} className={k === i ? 'on' : ''} onClick={() => setI(k)}>{c.name}</div>)}</div>}</div>
  );
}
