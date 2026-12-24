import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useS } from '../store';
import { BAN, rowc } from '../os/banner';
import { APPS } from '.';

// Port of the original prototype terminal: same prompt, banner, info box, colours, commands, history and Tab completion.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const box = (rows: ([string, string] | '-')[], W = 54) => { const bar = '─'.repeat(W + 2); return `<span class="m">┌${bar}┐</span>\n` + rows.map(r => (r === '-' ? `<span class="m">├${bar}┤</span>\n` : `<span class="m">│</span> ${r[1]}${' '.repeat(Math.max(0, W - r[0].length))} <span class="m">│</span>\n`)).join('') + `<span class="m">└${bar}┘</span>`; };
const KV = (k: string, v: string): [string, string] => [k.padEnd(10) + v, `<span class="v">${k.padEnd(10)}</span>${esc(v)}`];
const HIDDEN = /^(text|video)$/;

export default function Terminal() {
  const { content, role, open, setPrefs, prefs } = useS();
  const [out, setOut] = useState<string[]>([]); const [v, setV] = useState(''); const hist = useRef<string[]>([]); const hi = useRef(0); const [face, setFace] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null), inp = useRef<HTMLInputElement>(null); const user = role === 'admin' ? 'admin' : 'guest';
  const PR = `<span class="g">${user}</span><span class="m">@</span><span class="v">vishwas-os</span> <span class="b">~</span> <span class="y">❯</span>&nbsp;`;
  const P = content?.profile, langs = (content?.skills ?? []).filter(s => s.category === 'Languages').map(s => s.name);
  const edu = content?.entries.education[0];
  const info = () => box([[`${P?.name}  @${P?.handle}`, `<span class="w">${esc(P?.name ?? '')}</span>  <span class="g">@${esc(P?.handle ?? '')}</span>`], '-', KV('Location', P?.location ?? ''), KV('Role', P?.role ?? ''), ...(edu ? [KV('Education', `${edu.organization ?? ''} ${edu.period ?? ''}`.trim())] : []), KV('Status', 'Building in silence.'), KV('Languages', langs.join(' · ') || '—'), KV('Pinned', `${content?.projects.length ?? 0} repositories`), KV('Badges', 'Pull Shark · Quickdraw')]);
  const add = (...h: string[]) => { setOut(o => [...o, ...h]); setTimeout(() => end.current?.scrollIntoView(), 0); };
  const art = (t: string[]) => t.map((r, i) => `<div style="color:${rowc(i, t.length)}${face ? ';font-size:6.2px;line-height:1.05' : ''}">${esc(r)}</div>`).join('');

  useEffect(() => { fetch('/assets/face.txt').then(r => (r.ok ? r.text() : '')).then(t => setFace(t.trim() ? t.replace(/\s+$/, '') : '')).catch(() => setFace('')); }, []);
  useEffect(() => { // welcome screen: typed banner rows, then the info box
    if (face === null || !content) return; let dead = false;
    (async () => { add(`<div class="m">Last login: ${new Date().toDateString()} on ttys001</div><br>`); const t = face ? face.split('\n') : BAN;
      for (let n = 0; n < t.length && !dead; n++) { add(`<div style="color:${rowc(n, t.length)}${face ? ';font-size:6.2px;line-height:1.05' : ''}">${esc(t[n])}</div>`); await sleep(face ? 25 : 70); }
      if (!dead) add(`<br><pre>${info()}</pre><br><div class="m">Type <span class="g">help</span> to explore · <span class="g">Tab</span> completes · <span class="g">↑</span> history</div><br>`); })();
    return () => { dead = true; };
  }, [face, !!content]);
  useEffect(() => inp.current?.focus(), []);

  const CM = ['help', 'whoami', 'neofetch', 'banner', 'ls', 'projects', 'socials', 'contact', 'date', 'cat', 'repo', 'open', 'theme', 'logout', 'clear', 'history', 'sudo'];
  const run = async (raw: string): Promise<string> => {
    const [c, ...a] = raw.trim().split(/\s+/);
    switch (c) {
      case 'help': return `<span class="w">Commands</span>\n  <span class="g">whoami</span>      who is this\n  <span class="g">neofetch</span>    system &amp; identity\n  <span class="g">banner</span>      replay the welcome screen\n  <span class="g">projects</span>    pinned repositories\n  <span class="g">repo</span> <span class="m">&lt;name&gt;</span>  open a repository\n  <span class="g">socials</span>     profiles\n  <span class="g">contact</span>     get in touch\n  <span class="g">logout</span> · <span class="g">ls</span> [path] · <span class="g">cat readme</span> · <span class="g">open</span> <span class="m">&lt;app&gt;</span> · <span class="g">theme</span> <span class="m">&lt;dark|light&gt;</span> · <span class="g">date</span> · <span class="g">history</span> · <span class="g">clear</span>`;
      case 'whoami': return `${user} <span class="m">(${role === 'admin' ? 'administrator' : 'read-only visitor'})</span>\n<span class="v">portfolio of</span> <span class="w">${esc(P?.name ?? '')}</span> <span class="g">@${esc(P?.handle ?? '')}</span>\n<span class="m">${esc([P?.role, P?.location].filter(Boolean).join(' · '))}</span>`;
      case 'neofetch': return `<div style="display:flex;gap:18px"><div style="color:var(--ac)">${['    ◆◆    ', '  ◆◆◆◆◆◆  ', ' ◆◆◆◆◆◆◆◆ ', '◆◆◆◆◆◆◆◆◆◆', ' ◆◆◆◆◆◆◆◆ ', '  ◆◆◆◆◆◆  ', '    ◆◆    '].map(x => `<div>${x}</div>`).join('')}</div><pre>${[[`${user}@vishwas-os`, 'w'], ['─────────────────', 'm'], ['OS      ', 'v', 'Vishwas OS 1.0'], ['Host    ', 'v', 'Browser tab'], ['Shell   ', 'v', 'vsh (zsh-style)'], ['Theme   ', 'v', prefs.theme], ['Windows ', 'v', `${useS.getState().wins.length} open`], ['Repos   ', 'v', `${content?.projects.length ?? 0} · github.com/${P?.handle}`]].map(r => (r[2] ? `<span class="${r[1]}">${r[0]}</span>${esc(r[2])}` : `<span class="${r[1]}">${r[0]}</span>`)).join('\n')}\n<span style="background:#ff6b7a">  </span><span style="background:#ffb86b">  </span><span style="background:#7ee0b5">  </span><span style="background:#6bc5ff">  </span><span style="background:#8b7cf6">  </span></pre></div>`;
      case 'banner': return art(face ? face.split('\n') : BAN) + `<br><pre>${info()}</pre>`;
      case 'ls': { try { const l = await api.list(a[0] ?? '/'); const names = [...l.folders.map(f => `<span class="b">${esc(f.name)}/</span>`), ...l.files.map(f => `<span class="${f.mime === 'application/pdf' ? 'r' : 'w'}">${esc(f.name)}</span>`)]; return names.join('  ') || '<span class="m">(empty)</span>'; } catch { return ['projects/', 'achievements/', 'wallpapers/', 'room/'].map(x => `<span class="b">${x}</span>`).join('  '); } }
      case 'projects': return (content?.projects ?? []).map(p => `<span class="g">▸</span> <span class="w">${esc(p.name.padEnd(26))}</span><span class="y">${esc((p.stack[0] || '—').padEnd(12))}</span><span class="m">${esc(p.description)}</span>`).join('\n');
      case 'socials': return (content?.socials ?? []).map(s => `<span class="v">${esc(s.name.padEnd(10))}</span><span class="b">${esc(s.url)}</span>`).join('\n');
      case 'contact': return `<span class="v">email</span>     ${esc(P?.email ?? '')}\n<span class="v">linkedin</span>  ${esc(content?.socials.find(s => /linkedin/i.test(s.name))?.url.replace('https://www.', '') ?? '')}`;
      case 'date': return new Date().toString();
      case 'cat': if (a[0] === 'readme') return `<span class="w">whoami</span>\nName   : ${esc(P?.name ?? '')}\nRole   : ${esc(P?.role ?? '')}\nStatus : Building in silence.\n<span class="m">— ${esc(P?.bio ?? '')}</span>`; return `cat: ${esc(a[0] ?? '')}: No such file`;
      case 'repo': { const p = content?.projects.find(x => x.name.toLowerCase() === (a[0] ?? '').toLowerCase()); if (p?.repo) { window.open(p.repo, '_blank', 'noopener'); return `<span class="g">✔</span> ${esc(p.repo)}`; } return `<span class="r">repo: not found.</span> <span class="m">try: ${(content?.projects ?? []).map(x => esc(x.name)).join(' ')}</span>`; }
      case 'open': { const k = ({ certs: 'achievements', browser: 'files' } as Record<string, string>)[a[0]] ?? a[0]; if (k && APPS[k] && !HIDDEN.test(k)) { open(k); return `<span class="g">✔</span> opening ${esc(k)}…`; } return `<span class="r">open: no such app: ${esc(a[0] ?? '')}</span> <span class="m">(${Object.keys(APPS).filter(x => !HIDDEN.test(x)).join(' ')})</span>`; }
      case 'theme': if (a[0] === 'dark' || a[0] === 'light') { setPrefs({ theme: a[0] }); return `theme: ${a[0]}`; } return 'usage: theme dark|light';
      case 'sudo': return role === 'admin' ? '<span class="g">✔</span> admin privileges active' : '<span class="r">guest is not in the sudoers file. This incident will be reported.</span>';
      case 'logout': useS.getState().logout?.(); return 'logging out…';
      default: return `<span class="r">zsh: command not found:</span> ${esc(c)}`;
    }
  };
  const submit = async () => {
    const cmd = v.trim(); setV(''); if (cmd) { hist.current.push(cmd); hi.current = hist.current.length; }
    add(`<div class="L">${PR}${esc(v)}</div>`); if (!cmd) return;
    if (cmd === 'clear') return setOut([]);
    if (cmd === 'history') return add('<pre>' + hist.current.map((h, n) => `<span class="m">${String(n + 1).padStart(3)}</span>  ${esc(h)}`).join('\n') + '</pre>');
    const r = await run(cmd); add(r.startsWith('<div') ? r : `<pre>${r}</pre>`);
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') submit();
    else if (e.key === 'ArrowUp') { e.preventDefault(); hi.current = Math.max(0, hi.current - 1); setV(hist.current[hi.current] ?? ''); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); hi.current = Math.min(hist.current.length, hi.current + 1); setV(hist.current[hi.current] ?? ''); }
    else if (e.key === 'Tab') { e.preventDefault(); const m = CM.filter(c => c.startsWith(v)); if (m.length === 1) setV(m[0]); }
    else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); setOut([]); }
  };
  return (
    <div className="term" onClick={() => inp.current?.focus()}>
      <div id="o" dangerouslySetInnerHTML={{ __html: out.join('') }} />
      <div className="L"><span dangerouslySetInnerHTML={{ __html: PR }} /><input ref={inp} value={v} spellCheck={false} autoCapitalize="off" autoComplete="off" aria-label="terminal input" onChange={e => setV(e.target.value)} onKeyDown={key} /></div>
      <div ref={end} />
    </div>
  );
}
