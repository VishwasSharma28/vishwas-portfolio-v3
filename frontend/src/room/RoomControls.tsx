import { useEffect, useRef } from 'react';
import { DEFAULTS, useS, type RoomCfg } from '../store';
import { THEMES } from './iso';

/** Customisation popover. Opens from the room's right-click menu; any click outside (or Esc) closes it. */
export default function RoomPanel({ at, onClose }: { at: { x: number; y: number }; onClose: () => void }) {
  const { prefs, setRoom, role } = useS(); const c = prefs.room, ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const d = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); }, k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('pointerdown', d, true); addEventListener('keydown', k); return () => { removeEventListener('pointerdown', d, true); removeEventListener('keydown', k); }; }, []);
  const fx = (k: keyof RoomCfg['fx'], v: boolean | string) => setRoom({ fx: { ...c.fx, [k]: v } });
  const Chk = ({ l, k }: { l: string; k: 'rain' | 'rgb' | 'rgbCycle' | 'monitorGlow' | 'lampLight' }) => <label className="rc-row">{l}<input type="checkbox" checked={c.fx[k]} onChange={e => fx(k, e.target.checked)} /></label>;
  const Step = ({ l, v, min, max, step, k, unit = '' }: { l: string; v: number; min: number; max: number; step: number; k: 'scale' | 'rot' | 'ox' | 'oy'; unit?: string }) =>
    <div className="rc-row">{l}<span className="stepper"><button className="ib" aria-label={'Decrease ' + l} onClick={() => setRoom({ [k]: +Math.max(min, v - step).toFixed(2) })}>−</button><input type="range" min={min} max={max} step={step / 5} value={v} onChange={e => setRoom({ [k]: +e.target.value })} /><button className="ib" aria-label={'Increase ' + l} onClick={() => setRoom({ [k]: +Math.min(max, v + step).toFixed(2) })}>+</button><em>{v}{unit}</em></span></div>;
  return (
    <div ref={ref} className="rcpanel" style={{ left: Math.max(8, Math.min(at.x, innerWidth - 340)), top: Math.max(8, Math.min(at.y, innerHeight - 560)) }} onContextMenu={e => e.preventDefault()}>
      <div className="rc-title">Customize room <span className="m2">{role === 'admin' ? 'saved for everyone' : 'this session only'}</span></div>
      <div className="rc-body">
        <h4>Size & position</h4><Step l="Scale" v={c.scale} min={0.4} max={2} step={0.1} k="scale" unit="×" /><Step l="Rotate" v={c.rot} min={-180} max={180} step={15} k="rot" unit="°" />
        <label className="rc-row">Flip view<input type="checkbox" checked={c.flip} onChange={e => setRoom({ flip: e.target.checked })} /></label>
        <Step l="Move ←→" v={c.ox} min={-400} max={400} step={20} k="ox" /><Step l="Move ↑↓" v={c.oy} min={-300} max={300} step={20} k="oy" />
        <div className="m2">Tip: right-click the room → “Drag the room to move it”.</div>
        <h4>Look</h4>
        <label className="rc-row">Theme<select value={c.theme} onChange={e => setRoom({ theme: e.target.value, wall: '', floor: '', rgb: '' })}>{Object.entries(THEMES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select></label>
        <label className="rc-row">Time of day<select value={c.fx.daynight} onChange={e => fx('daynight', e.target.value)}><option value="night">Night</option><option value="day">Day</option><option value="auto">Follow clock</option></select></label>
        {(['wall', 'floor', 'rgb'] as const).map(k => <label key={k} className="rc-row">{k === 'rgb' ? 'RGB colour' : k[0].toUpperCase() + k.slice(1) + ' colour'}<input type="color" value={c[k] || THEMES[c.theme]?.[k] || '#888888'} onChange={e => setRoom({ [k]: e.target.value })} /></label>)}
        <Chk l="RGB lighting" k="rgb" /><Chk l="RGB colour cycle" k="rgbCycle" /><Chk l="Monitor glow" k="monitorGlow" /><Chk l="Lamp light" k="lampLight" /><Chk l="Rain" k="rain" />
        <h4>Character</h4><label className="rc-row">Show character<input type="checkbox" checked={c.character} onChange={e => setRoom({ character: e.target.checked })} /></label>
        <label className="rc-row">Activity<select value={c.activity} onChange={e => setRoom({ activity: e.target.value as RoomCfg['activity'] })}><option value="auto">Daily routine</option><option value="computer">At the computer</option><option value="relax">Relaxing</option><option value="sleep">Sleeping</option><option value="walk">Wandering</option></select></label>
        <div className="rc-btns"><button className="btn g sm" onClick={() => setRoom(DEFAULTS.room)}>Reset all</button><button className="btn sm" onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}
