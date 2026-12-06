import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search } from 'lucide-react';
import { db } from '@/db/db';
import { createNote, addSticky } from '@/db/actions';
import { downloadBackup } from '@/db/backup';
import { useTimer } from '@/state/timer';
import { applyTheme, useDebounced } from '@/state/hooks';
import { NAV } from './nav';
import { cx, Kbd } from './ui';

interface Cmd { id: string; label: string; hint?: string; run: () => void | Promise<void> }

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const timer = useTimer();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const iq = q.trim().toLowerCase(); // commands filter instantly, so Enter always runs what you see
  const dq = useDebounced(iq, 120); // only the database search is debounced

  useEffect(() => { if (open) { setQ(''); setSel(0); setTimeout(() => input.current?.focus(), 0); } }, [open]);

  const noteHits = useLiveQuery(async () => {
    if (dq.length < 2) return [];
    const all = await db.notes.orderBy('updatedAt').reverse().limit(500).toArray();
    return all.filter((n) => (n.title + ' ' + n.body).toLowerCase().includes(dq)).slice(0, 6);
  }, [dq]) ?? [];

  const taskHits = useLiveQuery(async () => {
    if (dq.length < 2) return [];
    return db.tasks.filter((t) => t.title.toLowerCase().includes(dq)).limit(6).toArray();
  }, [dq]) ?? [];

  const commands = useMemo<Cmd[]>(() => {
    const go = (to: string) => () => { nav(to); };
    const base: Cmd[] = [
      ...NAV.map((n) => ({ id: `nav-${n.to}`, label: `Go to ${n.label}`, hint: `G ${n.key.toUpperCase()}`, run: go(n.to) })),
      { id: 'focus', label: timer.state.running ? 'Pause focus timer' : 'Start focus timer', run: () => (timer.state.running ? timer.pause() : timer.start()) },
      { id: 'quick', label: 'New quick note', run: async () => { const n = await createNote('quick'); nav(`/notes?tab=quick&id=${n.id}`); } },
      { id: 'tech', label: 'New technical note', run: async () => { const n = await createNote('tech', { title: 'Untitled' }); nav(`/notes?tab=tech&id=${n.id}`); } },
      { id: 'sticky', label: 'New sticky note', run: async () => { await addSticky('sand'); nav('/notes?tab=board'); } },
      { id: 'task', label: 'Add a personal task for today', run: go('/today?add=1') },
      { id: 'quiz', label: "Start today's quiz", run: go('/quiz?start=1') },
      { id: 'backup', label: 'Download a backup now', run: () => downloadBackup() },
      { id: 'light', label: 'Theme: light', run: () => applyTheme('light') },
      { id: 'dark', label: 'Theme: dark', run: () => applyTheme('dark') },
      { id: 'system', label: 'Theme: follow system', run: () => applyTheme('system') },
    ];
    const filtered = iq ? base.filter((c) => c.label.toLowerCase().includes(iq)) : base;
    return [
      ...filtered,
      ...taskHits.map((t) => ({ id: `t-${t.id}`, label: t.title, hint: `Task · ${t.date}`, run: go(`/today?date=${t.date}`) })),
      ...noteHits.map((n) => ({ id: `n-${n.id}`, label: n.title || n.body.slice(0, 60) || 'Untitled note', hint: n.kind === 'tech' ? 'Technical note' : 'Quick note', run: go(`/notes?tab=${n.kind}&id=${n.id}`) })),
    ];
  }, [iq, nav, timer, taskHits, noteHits]);

  useEffect(() => { setSel(0); }, [iq]);

  if (!open) return null;
  const runAt = async (i: number) => {
    const c = commands[i];
    if (!c) return;
    onClose();
    await c.run();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 px-4 pt-[12vh]" onMouseDown={onClose}>
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-line bg-surface shadow-2xl" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Command palette">
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search size={15} className="text-faint" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(commands.length - 1, s + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              else if (e.key === 'Enter') { e.preventDefault(); void runAt(sel); }
            }}
            placeholder="Type a command, or search tasks and notes…"
            className="h-11 flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint"
          />
          <Kbd>Esc</Kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto py-1" role="listbox">
          {commands.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-muted">No matches.</li>}
          {commands.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === sel}>
              <button
                className={cx('flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-[13.5px]', i === sel ? 'bg-hover' : '')}
                onMouseEnter={() => setSel(i)}
                onClick={() => void runAt(i)}
              >
                <span className="truncate">{c.label}</span>
                {c.hint && <span className="shrink-0 text-[11.5px] text-faint">{c.hint}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
