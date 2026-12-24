import { PRESETS, useS } from '../store';
export default function Wallpaper() {
  const { wallpaper, blur, dim } = useS(s => s.prefs);
  const url = wallpaper.kind === 'url' && wallpaper.value;
  return (
    <div className="wall" style={{ background: url ? '#000' : PRESETS[wallpaper.value] ?? PRESETS.aurora }}>
      {url && <img src={wallpaper.value} alt="" style={{ filter: `blur(${blur}px)` }} />}
      <div className="dim" style={{ opacity: dim }} />
    </div>
  );
}
