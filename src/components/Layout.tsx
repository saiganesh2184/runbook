import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bell, ChevronsLeft, ChevronsRight, Command, Menu, X } from 'lucide-react';
import { db } from '@/db/db';
import { useReminderEngine } from '@/state/reminders';
import { MOBILE_NAV, NAV } from './nav';
import { TimerWidget } from './TimerWidget';
import { CommandPalette } from './CommandPalette';
import { cx, IconButton, Kbd } from './ui';

function isTyping(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

export function Layout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('runbook.sidebar') === 'collapsed');
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [bell, setBell] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();
  const gPressed = useRef(0);
  useReminderEngine();

  useEffect(() => { localStorage.setItem('runbook.sidebar', collapsed ? 'collapsed' : 'open'); }, [collapsed]);
  useEffect(() => { setDrawer(false); setBell(false); }, [loc.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); return; }
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'g') { gPressed.current = Date.now(); return; }
      if (Date.now() - gPressed.current < 1200) {
        const item = NAV.find((n) => n.key === e.key.toLowerCase());
        if (item) { nav(item.to); gPressed.current = 0; }
      }
      if (e.key === '[') setCollapsed((c) => !c);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav]);

  // IndexedDB cannot index booleans, so this is a filter over a small table (one row per reminder per day).
  const unreadCount = useLiveQuery(() => db.notifications.filter((n) => !n.read).count(), []) ?? 0;

  return (
    <div className="flex h-full">
      {/* Desktop sidebar */}
      <aside className={cx('hidden shrink-0 flex-col border-r border-line bg-subtle md:flex', collapsed ? 'w-[52px]' : 'w-[232px]')}>
        <div className={cx('flex h-12 items-center border-b border-line', collapsed ? 'justify-center' : 'justify-between px-3')}>
          {!collapsed && <Brand />}
          <IconButton label={collapsed ? 'Expand sidebar ([)' : 'Collapse sidebar ([)'} onClick={() => setCollapsed((c) => !c)}>
            {collapsed ? <ChevronsRight size={15} /> : <ChevronsLeft size={15} />}
          </IconButton>
        </div>
        <SideNav collapsed={collapsed} />
        {!collapsed && (
          <div className="space-y-2 border-t border-line p-2.5">
            <TimerWidget />
            <button onClick={() => setPalette(true)} className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[12px] text-muted hover:bg-hover">
              <span className="flex items-center gap-1.5"><Command size={13} /> Command menu</span>
              <span className="flex gap-0.5"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
            </button>
          </div>
        )}
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setDrawer(false)}>
          <aside className="flex h-full w-[260px] flex-col border-r border-line bg-subtle" onClick={(e) => e.stopPropagation()}>
            <div className="flex h-12 items-center justify-between border-b border-line px-3">
              <Brand />
              <IconButton label="Close menu" onClick={() => setDrawer(false)}><X size={16} /></IconButton>
            </div>
            <SideNav collapsed={false} />
            <div className="border-t border-line p-2.5"><TimerWidget /></div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line bg-bg px-3 md:px-6" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="flex items-center gap-1 md:hidden">
            <IconButton label="Open menu" onClick={() => setDrawer(true)}><Menu size={17} /></IconButton>
            <Brand />
          </div>
          <div className="hidden text-[12.5px] text-faint md:block">
            {NAV.find((n) => (n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to)))?.label}
          </div>
          <div className="flex items-center gap-1">
            <div className="md:hidden"><TimerWidget compact /></div>
            <div className="relative">
              <IconButton label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ''}`} onClick={() => setBell((b) => !b)}>
                <Bell size={16} />
                {unreadCount > 0 && <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-accent" />}
              </IconButton>
              {bell && <NotificationPanel onClose={() => setBell(false)} />}
            </div>
            <IconButton label="Command menu (Ctrl+K)" onClick={() => setPalette(true)} className="md:hidden"><Command size={16} /></IconButton>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto pb-20 md:pb-0" id="main">
          <div className="mx-auto w-full max-w-[1120px] px-4 py-6 md:px-8 md:py-8">
            <Suspense fallback={<div className="text-[13px] text-faint">Loading…</div>}>
              <Outlet />
            </Suspense>
          </div>
        </main>

        {/* Mobile bottom nav */}
        <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface md:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          {NAV.filter((n) => MOBILE_NAV.includes(n.to)).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cx('flex flex-1 flex-col items-center gap-0.5 py-2 text-[10.5px]', isActive ? 'text-accent' : 'text-muted')}>
              <n.icon size={19} strokeWidth={1.8} />
              {n.label.replace("Today's learning", 'Today').replace(' centre', '').replace(' lab', '')}
            </NavLink>
          ))}
        </nav>
      </div>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2">
      <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-5 w-5" />
      <span className="text-[14px] font-semibold tracking-tight">Runbook</span>
    </div>
  );
}

function SideNav({ collapsed }: { collapsed: boolean }) {
  return (
    <nav className="flex-1 overflow-y-auto p-2" aria-label="Main">
      <ul className="space-y-px">
        {NAV.map((n) => (
          <li key={n.to}>
            <NavLink
              to={n.to}
              end={n.to === '/'}
              title={collapsed ? n.label : undefined}
              className={({ isActive }) => cx(
                'group flex h-8 items-center gap-2.5 rounded-md text-[13.5px] transition-colors',
                collapsed ? 'justify-center' : 'px-2',
                isActive ? 'bg-hover font-medium text-fg' : 'text-muted hover:bg-hover hover:text-fg',
              )}
            >
              <n.icon size={16} strokeWidth={1.8} className="shrink-0" />
              {!collapsed && <span className="flex-1 truncate">{n.label}</span>}
              {!collapsed && n.phase && <span className="text-[10.5px] text-faint">soon</span>}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function NotificationPanel({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const items = useLiveQuery(() => db.notifications.orderBy('createdAt').reverse().limit(20).toArray(), []) ?? [];
  useEffect(() => {
    // opening the panel marks everything read
    void db.notifications.filter((n) => !n.read).modify({ read: true });
  }, []);
  return (
    <div className="absolute right-0 z-40 mt-1 w-[320px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-lg border border-line bg-surface shadow-xl">
      <div className="flex items-center justify-between border-b border-line px-3 py-2 text-[12.5px] font-medium">
        Notifications
        <IconButton label="Close" onClick={onClose}><X size={14} /></IconButton>
      </div>
      <ul className="max-h-[360px] overflow-y-auto">
        {items.length === 0 && <li className="px-3 py-6 text-center text-[12.5px] text-muted">Nothing yet. Reminders appear here at the times set in Settings.</li>}
        {items.map((n) => (
          <li key={n.id}>
            <button className="w-full border-b border-line px-3 py-2.5 text-left last:border-0 hover:bg-hover" onClick={() => { if (n.link) nav(n.link); onClose(); }}>
              <div className="text-[13px] font-medium">{n.title}</div>
              <div className="text-[12.5px] text-muted">{n.body}</div>
              <div className="mt-0.5 text-[11px] text-faint">{new Date(n.createdAt).toLocaleString()}</div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
