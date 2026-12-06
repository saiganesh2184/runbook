import { useLiveQuery } from 'dexie-react-hooks';
import { Pause, Play, Square, Timer } from 'lucide-react';
import { db } from '@/db/db';
import { formatClock } from '@/lib/dates';
import { useTimer } from '@/state/timer';
import { cx, IconButton } from './ui';

/** Compact timer shown in the sidebar (desktop) and the top bar (mobile). */
export function TimerWidget({ compact }: { compact?: boolean }) {
  const { state, remaining, elapsed, start, pause, resume, stop } = useTimer();
  const task = useLiveQuery(() => (state.taskId ? db.tasks.get(state.taskId) : undefined), [state.taskId]);
  const active = state.running || elapsed > 0;
  const label = state.mode === 'focus' ? 'Focus' : state.mode === 'short' ? 'Short break' : 'Long break';

  if (compact) {
    return (
      <div className="flex items-center gap-1">
        <span className={cx('tabular font-mono text-[13px]', state.running ? 'text-fg' : 'text-muted')}>{formatClock(remaining)}</span>
        {state.running
          ? <IconButton label="Pause timer" onClick={pause}><Pause size={15} /></IconButton>
          : <IconButton label={active ? 'Resume timer' : 'Start focus'} onClick={() => (active ? resume() : start())}><Play size={15} /></IconButton>}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[12px] text-muted">
          <Timer size={13} /> {label}
          {state.running && <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />}
        </div>
        <span className={cx('tabular font-mono text-[15px] font-medium', state.running ? 'text-fg' : 'text-muted')}>{formatClock(remaining)}</span>
      </div>
      <div className="mt-1 truncate text-[12px] text-faint" title={task?.title}>{task ? task.title : 'No task linked'}</div>
      <div className="mt-2 flex gap-1">
        {state.running ? (
          <button className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-line text-[12px] hover:bg-hover" onClick={pause}><Pause size={13} /> Pause</button>
        ) : (
          <button className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-line text-[12px] hover:bg-hover" onClick={() => (active ? resume() : start())}>
            <Play size={13} /> {active ? 'Resume' : state.mode === 'focus' ? 'Focus' : 'Start break'}
          </button>
        )}
        {active && (
          <button className="flex h-7 items-center justify-center gap-1 rounded-md border border-line px-2 text-[12px] text-muted hover:bg-hover" onClick={() => void stop('interrupted')} title="Stop and log the time so far as an interrupted session">
            <Square size={12} /> Stop
          </button>
        )}
      </div>
    </div>
  );
}
