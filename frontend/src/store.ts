import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { trackEvent } from './track';
import type { Content } from './api';

export interface RoomCfg { theme: string; wall: string; floor: string; rgb: string; fx: { rain: boolean; rgb: boolean; rgbCycle: boolean; monitorGlow: boolean; lampLight: boolean; daynight: 'day' | 'night' | 'auto' }; character: boolean; activity: 'auto' | 'computer' | 'relax' | 'sleep' | 'walk'; scale: number; ox: number; oy: number; rot: number; flip: boolean }
export interface Prefs { theme: 'dark' | 'light' | 'auto'; accent: string; wallpaper: { kind: 'preset' | 'url'; value: string }; blur: number; dim: number; dockSize: number; dockMag: boolean; dockPos: 'bottom' | 'left'; iconSize: number; menuSize: number; brightness: number; warmth: number; volume: number; radius: number; glass: number; showIcons: boolean; c24: boolean; showRoom: boolean; room: RoomCfg }
export const DEFAULTS: Prefs = {
  theme: 'dark', accent: '#7ee0b5', wallpaper: { kind: 'preset', value: 'aurora' }, blur: 0, dim: 0.15, dockSize: 52, dockMag: true, dockPos: 'bottom',
  iconSize: 60, menuSize: 40, brightness: 100, warmth: 0, volume: 0.8, radius: 12, glass: 0.6, showIcons: true, c24: false, showRoom: true,
  room: { theme: 'dark_gaming', wall: '', floor: '', rgb: '', fx: { rain: false, rgb: true, rgbCycle: true, monitorGlow: true, lampLight: true, daynight: 'night' }, character: true, activity: 'auto', scale: 1, ox: 0, oy: 0, rot: 0, flip: false },
};
export const PRESETS: Record<string, string> = {
  aurora: 'radial-gradient(900px 600px at 20% 15%,#8b7cf64d,transparent 60%),radial-gradient(800px 600px at 85% 90%,#7ee0b538,transparent 60%),#0b0e13',
  sunset: 'radial-gradient(900px 600px at 70% 20%,#ff7a5966,transparent 60%),radial-gradient(800px 600px at 20% 90%,#8b2fd666,transparent 60%),#12071a',
  ocean: 'radial-gradient(900px 600px at 30% 20%,#2ee6c533,transparent 60%),radial-gradient(900px 600px at 80% 90%,#0a84ff44,transparent 60%),#06121c',
  graphite: 'linear-gradient(160deg,#1c2230,#0b0e13)',
  forest: 'radial-gradient(900px 600px at 50% 10%,#7ee0b544,transparent 60%),#07140f',
  dusk: 'radial-gradient(800px 600px at 80% 20%,#ffd36b44,transparent 60%),radial-gradient(900px 600px at 10% 80%,#ff8fa355,transparent 60%),#17101a',
};
export const SIZES: Record<string, [number, number]> = { socials: [560, 480], browser: [1000, 620], arcade: [640, 440], snake: [440, 560], dino: [660, 360], g2048: [440, 600], memory: [460, 560], analytics: [980, 640], files: [900, 560], projects: [900, 580], achievements: [860, 560], settings: [780, 560], terminal: [760, 500], about: [560, 560], room: [780, 600], video: [860, 540], text: [600, 440] };
export interface Win { id: string; app: string; x: number; y: number; w: number; h: number; z: number; min: boolean; max: boolean; props?: Record<string, unknown> }

interface State {
  role: 'admin' | 'guest' | null; setRole: (r: State['role']) => void;
  content: Content | null; setContent: (c: Content) => void;
  prefs: Prefs; local: boolean; setPrefs: (p: Partial<Prefs>) => void; setRoom: (p: Partial<RoomCfg>) => void; hydrate: (s: Partial<Prefs>) => void; adoptSite: (s: Partial<Prefs>) => void; loadVisitor: (s: Partial<Prefs>) => void; resetLocal: (s?: Partial<Prefs>) => void;
  wins: Win[]; zc: number; open: (app: string, props?: Record<string, unknown>) => void; close: (id: string) => void; focus: (id: string) => void; toggleMin: (id: string) => void; toggleMax: (id: string) => void; move: (id: string, x: number, y: number) => void; closeAll: () => void;
  hover: string; setHover: (h: string) => void; logout?: () => void; setLogout: (f: () => void) => void; toast: string; say: (m: string) => void;
}
const merge = (s: Partial<Prefs> = {}): Prefs => ({ ...DEFAULTS, ...s, wallpaper: { ...DEFAULTS.wallpaper, ...s.wallpaper }, room: { ...DEFAULTS.room, ...s.room, fx: { ...DEFAULTS.room.fx, ...(s.room?.fx ?? {}) } } });
let tt: number | undefined;

export const useS = create<State>()(persist((set, get) => ({
  role: null, setRole: role => set({ role }),
  content: null, setContent: content => set({ content }),
  prefs: DEFAULTS, local: false,
  setPrefs: p => set(s => ({ prefs: { ...s.prefs, ...p }, local: true })),
  setRoom: p => set(s => ({ prefs: { ...s.prefs, room: { ...s.prefs.room, ...p } }, local: true })),
  hydrate: srv => { if (!get().local) set({ prefs: merge(srv) }); },
  adoptSite: srv => set({ prefs: merge(srv), local: false }),
  loadVisitor: p => { if (p && Object.keys(p).length) set({ prefs: merge(p), local: true }); },
  resetLocal: srv => set({ prefs: merge(srv), local: false }),
  wins: [], zc: 10,
  open: (app, props) => { if (!['text', 'video'].includes(app)) trackEvent('app_open:' + app); set(s => {
    const ex = s.wins.find(w => w.app === app);
    if (ex) return { zc: s.zc + 1, wins: s.wins.map(w => (w.id === ex.id ? { ...w, min: false, z: s.zc + 1, props: props ?? w.props } : w)) };
    const [w, h] = SIZES[app] ?? [640, 440], n = s.wins.length % 6;
    return { zc: s.zc + 1, wins: [...s.wins, { id: app + Date.now(), app, x: Math.max(12, (innerWidth - w) / 2 + n * 28 - 60), y: 60 + n * 28, w: Math.min(w, innerWidth - 24), h: Math.min(h, innerHeight - 120), z: s.zc + 1, min: false, max: false, props }] };
  }); },
  close: id => set(s => ({ wins: s.wins.filter(w => w.id !== id) })),
  closeAll: () => set({ wins: [] }),
  focus: id => set(s => ({ zc: s.zc + 1, wins: s.wins.map(w => (w.id === id ? { ...w, z: s.zc + 1 } : w)) })),
  toggleMin: id => set(s => ({ wins: s.wins.map(w => (w.id === id ? { ...w, min: !w.min } : w)) })),
  toggleMax: id => set(s => ({ wins: s.wins.map(w => (w.id === id ? { ...w, max: !w.max } : w)) })),
  move: (id, x, y) => set(s => ({ wins: s.wins.map(w => (w.id === id ? { ...w, x, y } : w)) })),
  hover: '', setHover: hover => set({ hover }), setLogout: logout => set({ logout }),
  toast: '', say: m => { set({ toast: m }); clearTimeout(tt); tt = window.setTimeout(() => set({ toast: '' }), 3000); },
}), { name: 'vos.prefs', storage: createJSONStorage(() => sessionStorage), partialize: s => ({ prefs: s.prefs, local: s.local }), merge: (p, cur) => ({ ...cur, ...(p as object), prefs: merge((p as State)?.prefs) }) }));
