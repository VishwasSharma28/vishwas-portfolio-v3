// Small WebAudio synth for game sounds (no audio files). Volume comes from Settings → Sound.
let ctx: AudioContext | null = null; export const audio = { volume: 0.8 };
function tone(f: number, d: number, type: OscillatorType = 'square', v = 0.05, at = 0, to?: number) {
  if (audio.volume <= 0) return; try { ctx ??= new (window.AudioContext || (window as never as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); if (ctx.state === 'suspended') void ctx.resume();
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(v * audio.volume, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + d + 0.02); } catch { /* audio unavailable */ }
}
export const sfx = (k: 'eat' | 'die' | 'jump' | 'tick' | 'flip' | 'match' | 'win' | 'click') => ({
  eat: () => tone(660, 0.08, 'square', 0.05, 0, 990), die: () => tone(300, 0.3, 'sawtooth', 0.06, 0, 70), jump: () => tone(400, 0.14, 'square', 0.04, 0, 800), tick: () => tone(240, 0.05, 'triangle', 0.05), flip: () => tone(520, 0.06, 'triangle', 0.05),
  match: () => { tone(660, 0.1, 'square', 0.04); tone(880, 0.14, 'square', 0.04, 0.1); }, click: () => tone(700, 0.04, 'triangle', 0.04), win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.15, 'square', 0.05, i * 0.12)),
}[k])();
