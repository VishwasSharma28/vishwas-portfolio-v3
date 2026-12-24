import { useEffect, useRef, useState } from 'react';
import { useS } from '../store';
import { BAN, rowc } from './banner';

// Same cinematic boot as the original prototype: ASCII banner, spinner → [ OK ] logs, progress bar, any key skips.
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';

export default function Boot({ ready, onDone, err }: { ready: boolean; onDone: () => void; err: string }) {
  const content = useS(s => s.content);
  const [rows, setRows] = useState(0); const [tag, setTag] = useState(false);
  const [logs, setLogs] = useState<{ t: string; text: string; ok: boolean; f: number }[]>([]);
  const [pct, setPct] = useState(0); const [fade, setFade] = useState(false);
  const skip = useRef(false), readyRef = useRef(ready), errRef = useRef(err), repos = useRef<string[]>([]);
  readyRef.current = ready; errRef.current = err; repos.current = content?.projects.map(p => p.name) ?? [];

  useEffect(() => {
    const k = () => { skip.current = true; };
    addEventListener('keydown', k); addEventListener('pointerdown', k);
    let dead = false;
    (async () => {
      for (let i = 0; i < 6 && !skip.current && !dead; i++) { setRows(i + 1); await sleep(130); }
      setRows(6); if (!skip.current) { setTag(true); await sleep(500); } else setTag(true);
      const steps = () => [
        'BOOT_IMAGE=/vishwas-os/kernel.js quiet splash', 'Reached target: Basic System', 'Mounted /home/vishwas', 'Started window-server.service',
        'Loaded fonts: system stack + JetBrains Mono', 'Connected to image storage', 'Opened portfolio database (read-only for guests)',
        `Indexed repositories: ${repos.current.join(' ') || '…'}`, 'Started idea-engine.service', 'Initialized desktop environment',
      ];
      const n = steps().length;
      for (let i = 0; i < n && !dead; i++) {
        const t = (0.002 + i * 0.113 + Math.random() * 0.03).toFixed(3).padStart(8);
        const idx = i;
        setLogs(l => [...l, { t, text: steps()[idx], ok: false, f: 0 }]);
        if (!skip.current) for (let f = 0; f < 4; f++) { setLogs(l => l.map((x, j) => (j === idx ? { ...x, f } : x))); await sleep(45); }
        setLogs(l => l.map((x, j) => (j === idx ? { ...x, text: steps()[idx], ok: true } : x)));
        setPct(Math.round(((i + 1) / n) * 100));
        if (!skip.current) await sleep(60 + Math.random() * 90);
      }
      while (!readyRef.current && !dead) await sleep(100); // wait for the API if it is slow
      if (errRef.current || dead) return;
      await sleep(skip.current ? 100 : 600); setFade(true); await sleep(700); if (!dead) onDone();
    })();
    return () => { dead = true; removeEventListener('keydown', k); removeEventListener('pointerdown', k); };
  }, []);

  return (
    <div className={'scr boot ' + (fade ? 'fadeout' : '')}>
      <pre className="bootasc mono">{BAN.slice(0, rows).map((r, i) => <div key={i} style={{ color: rowc(i, 6) }}>{r}</div>)}
        {tag && <div className="m" style={{ textAlign: 'center', letterSpacing: '.3em', marginTop: 6, color: '#8a95a8' }}>P E R S O N A L &nbsp; O P E R A T I N G &nbsp; S Y S T E M</div>}</pre>
      <div className="bootlogs mono">{logs.map((l, i) => (
        <div key={i}><span style={{ color: '#7c8799' }}>[{l.t}]</span> {l.ok ? <span style={{ color: 'var(--ac)' }}>[ OK ]</span> : <span style={{ color: '#ffb86b' }}>{SPIN[l.f % 10]}</span>} {l.text}</div>))}
        {err && <div style={{ color: 'var(--err)' }}>[FAILED] {err}</div>}</div>
      <div className="pb"><i style={{ width: pct + '%' }} /></div>
      <div className="mono" style={{ fontSize: 11, color: '#7c8799' }}>{err ? 'Start the API (see README), then reload' : pct < 100 ? 'press any key to skip' : `${pct}%`}</div>
    </div>
  );
}
