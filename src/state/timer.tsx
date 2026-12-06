import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { saveSession, setTaskStatus } from '@/db/actions';
import { db } from '@/db/db';
import { formatClock, nowISO, today } from '@/lib/dates';
import { useSettings } from './hooks';

/**
 * Focus timer.
 *
 * Only running time counts. We store `elapsedBefore` (seconds banked before the current run)
 * and `runStartedAt` (epoch ms of the current run). Pausing banks the run. This means a
 * paused or idle tab never accrues study time, and a refresh restores the exact state from
 * localStorage. If the page was closed while running, time is capped at the planned length.
 */
export type TimerMode = 'focus' | 'short' | 'long';

interface TimerState {
  mode: TimerMode;
  running: boolean;
  runStartedAt: number | null;
  elapsedBefore: number;
  plannedSeconds: number;
  taskId: string | null;
  sessionStartedAt: string | null;
  focusCount: number; // completed focus blocks since the last long break
}

const KEY = 'runbook.timer';

function load(): TimerState | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as TimerState) : null;
  } catch {
    return null;
  }
}

interface TimerApi {
  state: TimerState;
  elapsed: number;
  remaining: number;
  start: (opts?: { taskId?: string | null; minutes?: number; mode?: TimerMode }) => void;
  pause: () => void;
  resume: () => void;
  stop: (reason: 'interrupted' | 'finished') => Promise<void>;
  reset: () => void;
  setTask: (taskId: string | null) => void;
}

const Ctx = createContext<TimerApi | null>(null);

export function TimerProvider({ children }: { children: ReactNode }) {
  const settings = useSettings();
  const idle = useCallback((mode: TimerMode = 'focus', focusCount = 0): TimerState => ({
    mode, running: false, runStartedAt: null, elapsedBefore: 0,
    plannedSeconds: (mode === 'focus' ? settings.focusMinutes : mode === 'short' ? settings.shortBreakMinutes : settings.longBreakMinutes) * 60,
    taskId: null, sessionStartedAt: null, focusCount,
  }), [settings.focusMinutes, settings.shortBreakMinutes, settings.longBreakMinutes]);

  const [state, setState] = useState<TimerState>(() => load() ?? idle());
  const [now, setNow] = useState(Date.now());
  const finishing = useRef(false);

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(state)); }, [state]);

  // keep idle timer length in sync with settings
  useEffect(() => {
    if (!state.running && state.elapsedBefore === 0) setState((s) => ({ ...idle(s.mode, s.focusCount), taskId: s.taskId }));
  }, [idle]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!state.running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state.running]);

  const elapsed = Math.min(
    state.plannedSeconds,
    state.elapsedBefore + (state.running && state.runStartedAt ? (now - state.runStartedAt) / 1000 : 0),
  );
  const remaining = state.plannedSeconds - elapsed;

  const persistFocus = useCallback(async (s: TimerState, seconds: number, completed: boolean) => {
    if (s.mode !== 'focus' || !s.sessionStartedAt) return;
    await saveSession({
      taskId: s.taskId, date: today(), startedAt: s.sessionStartedAt, endedAt: nowISO(),
      focusedSeconds: Math.round(seconds), plannedSeconds: s.plannedSeconds, completed,
    });
  }, []);

  // natural end of a block
  useEffect(() => {
    if (!state.running || remaining > 0 || finishing.current) return;
    finishing.current = true;
    (async () => {
      const s = state;
      await persistFocus(s, s.plannedSeconds, true);
      let next: TimerState;
      if (s.mode === 'focus') {
        const count = s.focusCount + 1;
        const long = count >= settings.sessionsBeforeLongBreak;
        next = { ...idle(long ? 'long' : 'short', long ? 0 : count), taskId: s.taskId };
        notify('Focus block complete', `Take a ${long ? settings.longBreakMinutes : settings.shortBreakMinutes}-minute break.`);
      } else {
        next = { ...idle('focus', s.focusCount), taskId: s.taskId };
        notify('Break over', 'Ready for the next focus block.');
      }
      setState(next);
      finishing.current = false;
    })();
  }, [remaining, state, persistFocus, idle, settings.sessionsBeforeLongBreak, settings.longBreakMinutes, settings.shortBreakMinutes]);

  useEffect(() => {
    const base = 'Runbook';
    document.title = state.running ? `${formatClock(remaining)} · ${state.mode === 'focus' ? 'Focus' : 'Break'} — ${base}` : base;
  }, [state.running, state.mode, remaining]);

  const api = useMemo<TimerApi>(() => ({
    state, elapsed, remaining,
    start: ({ taskId, minutes, mode = 'focus' } = {}) => {
      setState((s) => {
        const base = idle(mode, s.focusCount);
        return {
          ...base,
          plannedSeconds: minutes ? minutes * 60 : base.plannedSeconds,
          taskId: taskId === undefined ? s.taskId : taskId,
          running: true, runStartedAt: Date.now(), sessionStartedAt: nowISO(),
        };
      });
      setNow(Date.now());
      if (taskId) void db.tasks.get(taskId).then((t) => { if (t && t.status === 'todo') void setTaskStatus(taskId, 'in_progress'); });
    },
    pause: () => setState((s) => (s.running && s.runStartedAt
      ? { ...s, running: false, elapsedBefore: Math.min(s.plannedSeconds, s.elapsedBefore + (Date.now() - s.runStartedAt) / 1000), runStartedAt: null }
      : s)),
    resume: () => { setState((s) => (s.running ? s : { ...s, running: true, runStartedAt: Date.now(), sessionStartedAt: s.sessionStartedAt ?? nowISO() })); setNow(Date.now()); },
    stop: async (reason) => {
      const s = state;
      await persistFocus(s, elapsed, reason === 'finished');
      setState({ ...idle('focus', s.focusCount), taskId: null });
    },
    reset: () => setState((s) => ({ ...idle(s.mode, s.focusCount), taskId: s.taskId })),
    setTask: (taskId) => setState((s) => ({ ...s, taskId })),
  }), [state, elapsed, remaining, idle, persistFocus]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useTimer(): TimerApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTimer outside TimerProvider');
  return v;
}

function notify(title: string, body: string) {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
      new Notification(title, { body, icon: `${import.meta.env.BASE_URL}icon.svg`, tag: 'runbook-timer' });
    }
  } catch { /* notifications are best-effort */ }
}
