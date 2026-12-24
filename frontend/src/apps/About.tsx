import { useS } from '../store';
import type { Entry } from '../api';
import { trackEvent } from '../track';

const Block = ({ title, items }: { title: string; items: Entry[] }) => items.length ? (
  <><h3>{title}</h3>{items.map((e, i) => <div key={i} className="rw ent"><div style={{ flex: 1 }}><b>{e.title}</b>{e.organization && <div className="m2">{e.organization}</div>}{e.description && <div className="m2">{e.description}</div>}</div><span className="m2">{e.period || e.date}</span></div>)}</>
) : null;

export default function About() {
  const c = useS(s => s.content);
  if (!c) return null;
  const cats = [...new Set(c.skills.map(s => s.category))];
  return (
    <div className="main">
      <div className="center">
        <img className="avatar" src={c.profile.avatar || '/assets/avatar.jpg'} alt={c.profile.name} />
        <h2>{c.profile.name}</h2><p className="m2">{[c.profile.location, c.profile.role].filter(Boolean).join(' · ')}</p>
        {c.profile.bio && <p style={{ margin: '10px 0' }}>{c.profile.bio}</p>}
      </div>
      <Block title="Education" items={c.entries.education} /><Block title="Experience" items={[...c.entries.experience, ...c.entries.internships]} />
      <Block title="Leadership & community" items={c.entries.leadership} /><Block title="Achievements" items={c.entries.achievements} /><Block title="Certifications" items={c.entries.certifications} />
      {cats.length > 0 && <><h3>Skills</h3>{cats.map(k => <div key={k}><span className="m2">{k}: </span>{c.skills.filter(s => s.category === k).map(s => <span key={s.name} className="tag">{s.name}</span>)}</div>)}</>}
      {c.socials.length > 0 && <><h3>Elsewhere</h3>{c.socials.map(s => <a key={s.name} className="tag ok" href={s.url} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent('outbound:' + s.name)}>{s.name}</a>)}</>}
      {c.profile.email && <div className="center"><a className="btn" style={{ marginTop: 16 }} href={`mailto:${c.profile.email}`}>Connect with me</a></div>}
      <div className="center"><div className="monocard"><img src="/assets/monogram.png" alt="VS monogram" /></div></div>
    </div>
  );
}
