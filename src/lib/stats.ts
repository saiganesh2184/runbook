import type { ISODate, Settings, StudySession, Task } from '@/db/types';
import { addDays } from './dates';
import { isRestDay } from './schedule';

export const ACTIVE_DAY_MIN_SECONDS = 15 * 60;

/** Days with real study evidence: a completed task or at least 15 focused minutes. */
export function activeDays(tasks: Pick<Task, 'status' | 'completedAt'>[], sessions: Pick<StudySession, 'date' | 'focusedSeconds'>[]): Set<ISODate> {
  const days = new Set<ISODate>();
  for (const t of tasks) if (t.status === 'done' && t.completedAt) days.add(localDay(t.completedAt));
  const focus = new Map<ISODate, number>();
  for (const s of sessions) focus.set(s.date, (focus.get(s.date) ?? 0) + s.focusedSeconds);
  for (const [d, secs] of focus) if (secs >= ACTIVE_DAY_MIN_SECONDS) days.add(d);
  return days;
}

function localDay(iso: string): ISODate {
  const d = new Date(iso);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/**
 * Current streak in study days. Scheduled rest days are skipped: they neither break the
 * streak nor add to it. Today only counts once it has activity, so an unfinished morning
 * never shows the streak as broken.
 */
export function streak(active: Set<ISODate>, on: ISODate, s: Pick<Settings, 'restDays'>, limit = 400): number {
  let count = 0;
  let d = on;
  if (!active.has(d)) d = addDays(d, -1);
  for (let i = 0; i < limit; i++) {
    if (active.has(d)) count++;
    else if (!isRestDay(d, s)) break;
    d = addDays(d, -1);
  }
  return count;
}

export function sumFocusedMinutes(sessions: Pick<StudySession, 'focusedSeconds'>[]): number {
  return Math.round(sessions.reduce((m, s) => m + s.focusedSeconds, 0) / 60);
}
