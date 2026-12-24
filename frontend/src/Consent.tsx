import { useState } from 'react';
import { consent, setConsent } from './track';
export default function Consent() {
  const [v, setV] = useState(consent());
  if (v) return null;
  return <div className="consent" role="dialog" aria-label="Cookie notice"><div><b>Cookies & analytics</b><p>This site uses one first-party cookie and anonymous, hashed device signals to count visits and see where they come from. No IP addresses are stored and nothing is shared with third parties or used for ads.</p></div>
    <div className="cbtn"><button className="btn g sm" onClick={() => { setConsent(false); setV('no'); }}>Decline</button><button className="btn sm" onClick={() => { setConsent(true); setV('yes'); }}>Accept</button></div></div>;
}
