import { Github, Instagram, Linkedin, Mail, Twitter, Globe } from 'lucide-react';
import { useS } from '../store';
import { trackEvent } from '../track';
const icon = (n: string) => { const l = n.toLowerCase(); return l.includes('github') ? Github : l.includes('linkedin') ? Linkedin : l.includes('insta') ? Instagram : l === 'x' || l.includes('twitter') ? Twitter : l.includes('mail') ? Mail : Globe; };
export default function Socials() {
  const c = useS(s => s.content); const links = [...(c?.socials ?? [])]; if (c?.profile.email && !links.some(l => l.url.startsWith('mailto:'))) links.push({ name: 'Email', url: 'mailto:' + c.profile.email });
  return <div className="main"><h2>Find me around</h2><p className="m2">Links open in a new tab only when you click them.</p>
    <div className="grid wide" style={{ marginTop: 14 }}>{links.map(l => { const I = icon(l.name); return <a key={l.name} className="card socialcard" href={l.url} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent('outbound:' + l.name)}><div className="th" style={{ aspectRatio: '2/1', color: 'var(--ac)' }}><I size={36} strokeWidth={1.5} /></div><p><b>{l.name}</b><small>{l.url.replace(/^https?:\/\/(www\.)?|^mailto:/, '')}</small></p></a>; })}</div>
    {!links.length && <p className="m2">No social links yet.</p>}</div>;
}
