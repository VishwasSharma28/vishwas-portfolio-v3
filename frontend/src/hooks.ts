import { useEffect, useState } from 'react';
export function useMedia(q: string) {
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => { const l = matchMedia(q), f = () => setM(l.matches); l.addEventListener('change', f); return () => l.removeEventListener('change', f); }, [q]);
  return m;
}
export const useClock = (c24: boolean) => {
  const [t, setT] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setT(new Date()), 1000); return () => clearInterval(i); }, []);
  return { time: t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: !c24 }), date: t.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }), long: t.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) };
};
/* eslint-disable @typescript-eslint/no-explicit-any */
export function useBattery() {
  const [b, setB] = useState<{ p: number | null; ch: boolean }>({ p: null, ch: false });
  useEffect(() => { const nav = navigator as any; if (!nav.getBattery) return; let bm: any; const u = () => setB({ p: Math.round(bm.level * 100), ch: bm.charging });
    nav.getBattery().then((x: any) => { bm = x; u(); x.addEventListener('levelchange', u); x.addEventListener('chargingchange', u); }).catch(() => undefined);
    return () => { if (bm) { bm.removeEventListener('levelchange', u); bm.removeEventListener('chargingchange', u); } }; }, []);
  return b;
}
export function useNetwork() {
  const read = () => { const c = (navigator as any).connection ?? {}; return { online: navigator.onLine, type: c.effectiveType as string | undefined, down: c.downlink as number | undefined, rtt: c.rtt as number | undefined, save: !!c.saveData }; };
  const [n, setN] = useState(read);
  useEffect(() => { const u = () => setN(read()); addEventListener('online', u); addEventListener('offline', u); (navigator as any).connection?.addEventListener?.('change', u); return () => { removeEventListener('online', u); removeEventListener('offline', u); (navigator as any).connection?.removeEventListener?.('change', u); }; }, []);
  return n;
}
