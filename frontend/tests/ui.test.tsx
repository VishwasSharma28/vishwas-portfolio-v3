import './setup';
import { dom, calls } from './setup';

import React from 'react'; const g = globalThis as any; g.React = React;
import { createRoot } from 'react-dom/client'; import { act } from 'react'; 
import { useS } from '../src/store'; import { adapt } from '../src/api'; import FileManager from '../src/apps/FileManager'; import Terminal from '../src/apps/Terminal';
const tick = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const q = (s: string) => document.querySelector(s) as HTMLElement; const qa = (s: string) => [...document.querySelectorAll(s)] as HTMLElement[];
const ctxItem = (t: string) => qa('.ctx div').find(d => d.textContent!.startsWith(t));
const fire = (el: Element, type: string, init: any = {}) => act(async () => { el.dispatchEvent(new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, ...init })); });
const type = (el: HTMLInputElement, val: string) => act(async () => { const set = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!; set.call(el, val); el.dispatchEvent(new dom.window.Event('input', { bubbles: true })); });
const key = (el: Element, k: string) => act(async () => { el.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: k, bubbles: true })); });
let ok = 0, bad = 0; const check = (n: string, c: boolean) => { c ? ok++ : bad++; console.log(c ? 'PASS' : 'FAIL', n); };
(async () => {
  useS.setState({ content: adapt({ profileFields: [{ key: 'name', value: 'Vishwas Sharma' }, { key: 'githubUsername', value: 'VishwasSharma28' }], projects: [{ id: 'a', title: 'FERRET', description: 'd', stack: ['Go'], links: [], published: true }], skills: [{ name: 'Go', category: 'Languages' }], socialLinks: [], education: [] }) });
  for (const role of ['guest', 'admin'] as const) {
    useS.setState({ role }); calls.length = 0; const root = createRoot(q('#root')); await act(async () => root.render(<FileManager />)); await tick(80);
    check(`${role}: lists remote folder + video + Socials${role === 'admin' ? ' + Analytics' : ''}`, qa('.fo').length === (role === 'admin' ? 4 : 3));
    await fire(q('.main'), 'contextmenu', { clientX: 50, clientY: 50 }); check(`${role}: background menu`, !!ctxItem('New Folder'));
    check(`${role}: upload only in admin menu`, role === 'admin' ? !!ctxItem('Upload') : !ctxItem('Upload') && !!ctxItem('New Text Document'));
    await act(async () => ctxItem('New Folder')!.click()); await type(q('input.rn') as HTMLInputElement, 'Docs'); await key(q('input.rn'), 'Enter'); await tick(50);
    if (role === 'guest') { check('guest: local folder appears, no server call', qa('.fo').some(f => f.textContent!.includes('Docs')) && !calls.some(c => c.startsWith('POST /api/folders'))); }
    else check('admin: POST /api/folders sent', calls.some(c => c === 'POST /api/folders'));
    if (role === 'guest') {
      const item = qa('.fo').find(f => f.textContent!.includes('Docs'))!; await fire(item, 'contextmenu'); await act(async () => ctxItem('Rename')!.click());
      await type(q('input.rn') as HTMLInputElement, 'Notes'); await key(q('input.rn'), 'Enter'); check('guest: rename local folder', qa('.fo').some(f => f.textContent!.includes('Notes')));
      const it2 = qa('.fo').find(f => f.textContent!.includes('Notes'))!; await fire(it2, 'click'); await act(async () => { q('.fm').dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true })); }); await tick(); check('guest: delete local folder', !qa('.fo').some(f => f.textContent!.includes('Notes')));
      const remote = qa('.fo').find(f => f.textContent!.includes('demo.mp4'))!; await fire(remote, 'contextmenu'); check('guest: remote files cannot be renamed/deleted', ctxItem('Rename')!.className.includes('off') && ctxItem('Delete')!.className.includes('off'));
    } else { const remote = qa('.fo').find(f => f.textContent!.includes('demo.mp4'))!; await fire(remote, 'contextmenu'); check('admin: can rename/delete remote', !ctxItem('Rename')!.className.includes('off')); await act(async () => ctxItem('Delete')!.click()); await tick(); check('admin: DELETE /api/files/v1 sent', calls.includes('DELETE /api/files/v1')); }
    await act(async () => root.unmount());
  }
  useS.setState({ role: 'guest' }); const root = createRoot(q('#root')); await act(async () => root.render(<Terminal />)); await tick(1500);
  check('terminal: welcome banner + info box', q('#o').innerHTML.includes('Vishwas Sharma') && q('#o').innerHTML.includes('┌'));
  for (const [cmd, expect] of [['projects', 'FERRET'], ['whoami', 'read-only'], ['help', 'Commands'], ['sudo x', 'sudoers'], ['nope', 'command not found'], ['ls', 'projects/']]) { await type(q('.term input') as HTMLInputElement, cmd); await key(q('.term input'), 'Enter'); await tick(60); check(`terminal: ${cmd}`, q('#o').innerHTML.includes(expect)); }
  console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
