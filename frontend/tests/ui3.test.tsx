import './setup';
import { dom } from './setup';
import React from 'react'; const g = globalThis as any; g.React = React;
import { createRoot } from 'react-dom/client'; import { act } from 'react';
import { useS } from '../src/store'; import Room from '../src/room/Room';
const tick = (ms = 60) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const q = (s: string) => document.querySelector(s) as HTMLElement; const qa = (s: string) => [...document.querySelectorAll(s)] as HTMLElement[];
let ok = 0, bad = 0; const check = (n: string, c: boolean) => { c ? ok++ : bad++; console.log(c ? 'PASS' : 'FAIL', n); };
(async () => {
  for (const role of ['guest', 'admin'] as const) {
    useS.setState({ role }); const host = document.createElement('div'); document.body.innerHTML = ''; document.body.appendChild(host); const r = createRoot(host); await act(async () => r.render(<Room />)); await tick();
    check(`${role}: no always-visible Customize button`, !document.body.textContent!.includes('Customize room'));
    await act(async () => q('.room2').dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 200 })));
    const item = qa('.ctx div').find(d => d.textContent!.startsWith('Customize room')); check(`${role}: right-click shows Customize room…`, !!item);
    await act(async () => item!.click()); check(`${role}: panel opens with scale / rotate / move / flip`, !!q('.rcpanel') && ['Scale', 'Rotate', 'Flip view', 'Move'].every(t => q('.rcpanel').textContent!.includes(t)) && q('.rc-title')!.textContent!.includes(role === 'admin' ? 'saved for everyone' : 'this session only'));
    const s0 = useS.getState().prefs.room.scale; await act(async () => (q('[aria-label="Increase Scale"]') as HTMLElement).click()); check(`${role}: + scale button`, useS.getState().prefs.room.scale > s0);
    const r0 = useS.getState().prefs.room.rot; await act(async () => (q('[aria-label="Increase Rotate"]') as HTMLElement).click()); check(`${role}: rotate button`, useS.getState().prefs.room.rot === r0 + 15);
    check(`${role}: canvas gets the scale/rotate transform`, q('.roomxf').getAttribute('style')!.includes(`rotate(${r0 + 15}deg)`));
    await act(async () => { document.body.dispatchEvent(new dom.window.Event('pointerdown', { bubbles: true })); }); check(`${role}: clicking anywhere outside closes the panel`, !q('.rcpanel'));
    await act(async () => q('.room2').dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 200 }))); await act(async () => qa('.ctx div').find(d => d.textContent!.startsWith('Drag the room'))!.click()); check(`${role}: drag-to-move mode`, q('.rlab')?.textContent?.includes('Drag to move'));
    await act(async () => r.unmount());
  }
  const raw = JSON.stringify(window.sessionStorage.getItem('vos.prefs')); check('guest prefs live in sessionStorage (not localStorage)', raw.length > 4 && !g.localStorage.getItem('vos.prefs'));
  console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
