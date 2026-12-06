import {
  BarChart3, BookOpenCheck, BrainCircuit, CalendarCheck2, FolderKanban, LayoutDashboard, Map, MessagesSquare,
  NotebookPen, Settings, Siren, type LucideIcon,
} from 'lucide-react';

export interface NavItem { to: string; label: string; icon: LucideIcon; key: string; phase?: 3 }

// `key` is the second key of the "g <key>" shortcut.
export const NAV: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, key: 'o' },
  { to: '/today', label: "Today's learning", icon: CalendarCheck2, key: 't' },
  { to: '/roadmap', label: 'My roadmap', icon: Map, key: 'm' },
  { to: '/quiz', label: 'Quiz lab', icon: BookOpenCheck, key: 'q' },
  { to: '/revision', label: 'Revision centre', icon: BrainCircuit, key: 'r' },
  { to: '/notes', label: 'Notes', icon: NotebookPen, key: 'n' },
  { to: '/projects', label: 'Projects', icon: FolderKanban, key: 'p', phase: 3 },
  { to: '/arena', label: 'Troubleshooting arena', icon: Siren, key: 'x', phase: 3 },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, key: 'a' },
  { to: '/interview', label: 'Interview prep', icon: MessagesSquare, key: 'i', phase: 3 },
  { to: '/settings', label: 'Settings', icon: Settings, key: 's' },
];

export const MOBILE_NAV = ['/', '/today', '/quiz', '/revision', '/notes'];
