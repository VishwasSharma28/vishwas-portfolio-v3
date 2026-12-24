import { Award, BarChart3, Box, Briefcase, FileText, Film, FolderOpen, Gamepad2, Globe, Share2, Terminal as Term, User, Settings as Cog, type LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import FileManager from './FileManager';
import Projects from './Projects';
import Achievements from './Achievements';
import SettingsApp from './Settings';
import TerminalApp from './Terminal';
import About from './About';
import RoomApp from './RoomApp';
import VideoPlayer from './VideoPlayer';
import TextEditor from './TextEditor';
import Socials from './Socials';
import Browser from './Browser';
import Analytics from './Analytics';
import { Arcade, Dino, Game2048, Memory, Snake } from './Arcade';

export interface AppDef { title: string; icon: LucideIcon; grad: [string, string]; comp: ComponentType<any>; img?: string; hidden?: boolean; admin?: boolean }
export const APPS: Record<string, AppDef> = {
  files: { title: 'Files', icon: FolderOpen, grad: ['#58b8ff', '#1e6fe0'], comp: FileManager },
  projects: { title: 'Projects', icon: Briefcase, grad: ['#a18cff', '#5b3fd9'], comp: Projects },
  achievements: { title: 'Achievements', icon: Award, grad: ['#ffd36b', '#f08a1c'], comp: Achievements },
  socials: { title: 'Socials', icon: Share2, grad: ['#4cc2ff', '#0a6cff'], comp: Socials },
  browser: { title: 'Browser', icon: Globe, grad: ['#5ac8fa', '#2563eb'], comp: Browser },
  arcade: { title: 'Arcade', icon: Gamepad2, grad: ['#ff7a8a', '#d6284a'], comp: Arcade },
  room: { title: '3D Room', icon: Box, grad: ['#7ee0b5', '#1f9e6e'], comp: RoomApp },
  terminal: { title: 'Terminal', icon: Term, grad: ['#2b3240', '#0b0e13'], comp: TerminalApp },
  about: { title: 'About', icon: User, grad: ['#ff8fb0', '#d6336c'], comp: About },
  analytics: { title: 'Analytics', icon: BarChart3, grad: ['#8b7cf6', '#4338ca'], comp: Analytics, admin: true },
  settings: { title: 'System Settings', icon: Cog, grad: ['#0b0e13', '#0b0e13'], comp: SettingsApp, img: '/assets/icon-192.png' },
  video: { title: 'Video Player', icon: Film, grad: ['#ff7a8a', '#d6284a'], comp: VideoPlayer, hidden: true },
  text: { title: 'Text Editor', icon: FileText, grad: ['#c9d2e0', '#7d8aa3'], comp: TextEditor, hidden: true },
  snake: { title: 'Snake', icon: Gamepad2, grad: ['#7ee0b5', '#1f9e6e'], comp: Snake, hidden: true },
  dino: { title: 'Dino Run', icon: Gamepad2, grad: ['#7ee0b5', '#1f9e6e'], comp: Dino, hidden: true },
  g2048: { title: '2048', icon: Gamepad2, grad: ['#ffb86b', '#e0731c'], comp: Game2048, hidden: true },
  memory: { title: 'Memory', icon: Gamepad2, grad: ['#8b7cf6', '#5b3fd9'], comp: Memory, hidden: true },
};
export const DOCK = ['files', 'projects', 'achievements', 'socials', 'browser', 'arcade', 'terminal', 'about', 'analytics', 'settings'];
export const ICONS = ['files', 'projects', 'achievements', 'socials'];
export function AppIcon({ id, size = 52 }: { id: string; size?: number }) {
  const a = APPS[id], I = a.icon;
  if (a.img) return <div className="gl" style={{ width: size, height: size, background: '#0b0e13', overflow: 'hidden' }}><img src={a.img} alt="" style={{ width: '100%', height: '100%' }} /></div>;
  return <div className="gl" style={{ width: size, height: size, background: `linear-gradient(160deg,${a.grad[0]},${a.grad[1]})`, color: id === 'terminal' ? 'var(--ac)' : '#fff' }}><I size={size * 0.5} strokeWidth={1.7} /></div>;
}
