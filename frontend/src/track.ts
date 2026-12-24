// Consent-based, first-party analytics. Nothing is sent unless the visitor accepts; the server stores no raw IPs.
const KEY = 'vos.consent';
export const consent = (): 'yes' | 'no' | null => (localStorage.getItem(KEY) as 'yes' | 'no' | null);
let session = sessionStorage.getItem('vos.sid') ?? '';
if (!session) { session = crypto.randomUUID(); sessionStorage.setItem('vos.sid', session); }
const fp = () => [screen.width + 'x' + screen.height, Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.language, navigator.hardwareConcurrency, screen.colorDepth, navigator.platform, 'ontouchstart' in window].join('|');
const post = (body: object) => fetch('/api/track', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session, fp: fp(), ...body }), keepalive: true }).catch(() => undefined);
let timer: number | undefined;
export async function setConsent(accept: boolean) {
  localStorage.setItem(KEY, accept ? 'yes' : 'no');
  await fetch('/api/track/consent', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accept }) }).catch(() => undefined);
  if (accept) start(); else stop();
}
export function start() {
  if (consent() !== 'yes') return; const q = new URLSearchParams(location.search);
  post({ kind: 'visit', path: location.pathname, referrer: document.referrer, utm_source: q.get('utm_source'), utm_medium: q.get('utm_medium'), utm_campaign: q.get('utm_campaign'), c: q.get('c') });
  clearInterval(timer); timer = window.setInterval(() => { if (!document.hidden) post({ kind: 'ping' }); }, 30000);
}
export const stop = () => clearInterval(timer);
export const trackEvent = (name: string) => { if (consent() === 'yes') post({ kind: 'event', name }); };
