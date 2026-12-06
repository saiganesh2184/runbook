import type { ISODate, Priority, Settings, Task } from '@/db/types';
import { addDays, diffDays, weekday } from './dates';

export type CapacitySettings = Pick<Settings, 'restDays' | 'weekdayMinutes' | 'studyDay' | 'studyDayMinutes'>;

export function isRestDay(date: ISODate, s: Pick<Settings, 'restDays'>): boolean {
  return s.restDays.includes(weekday(date));
}

/** Study minutes available on a date. Rest days have zero capacity and are never filled. */
export function capacityFor(date: ISODate, s: CapacitySettings): number {
  const wd = weekday(date);
  if (s.restDays.includes(wd)) return 0;
  return wd === s.studyDay ? s.studyDayMinutes : s.weekdayMinutes;
}

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

export interface CatchUpPlan {
  moves: { taskId: string; from: ISODate; to: ISODate }[];
  /** Tasks that do not fit without overloading days, plus displaced low-priority tasks. */
  deferred: string[];
  /** Upcoming low-priority tasks that gave their slot to missed important work (subset of deferred). */
  displaced: string[];
  horizonDays: number;
  severity: 'none' | 'catch-up' | 'recovery';
}

/**
 * Builds a realistic catch-up plan for missed tasks.
 *
 * Rules (from the product spec):
 * - never schedule on a rest day;
 * - never push a day past capacity x overload (default 15% over);
 * - place high-priority work first and earliest;
 * - whatever does not fit inside the horizon is listed as deferred, not piled onto one day.
 *
 * More than three study days of missed work counts as "recovery": the horizon widens to two
 * weeks and low-priority tasks are deferred up front so the plan stays achievable.
 */
export function planCatchUp(
  missed: Task[],
  upcoming: Task[],
  from: ISODate,
  s: CapacitySettings,
  opts: { overload?: number } = {},
): CatchUpPlan {
  const overload = opts.overload ?? 1.15;
  if (missed.length === 0) return { moves: [], deferred: [], displaced: [], horizonDays: 0, severity: 'none' };

  const missedMinutes = missed.reduce((m, t) => m + t.estMinutes, 0);
  const avgDay = Math.max(1, (s.weekdayMinutes * 5 + s.studyDayMinutes) / 6);
  const severity: CatchUpPlan['severity'] = missedMinutes > avgDay * 3 ? 'recovery' : 'catch-up';
  const horizonDays = severity === 'recovery' ? 14 : 7;

  const load = new Map<ISODate, number>();
  for (const t of upcoming) {
    if (t.status === 'done' || t.status === 'skipped') continue;
    const d = diffDays(t.date, from);
    if (d < 0 || d >= horizonDays) continue;
    load.set(t.date, (load.get(t.date) ?? 0) + t.estMinutes);
  }

  const ordered = [...missed].sort(
    (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.date.localeCompare(b.date) || a.order - b.order,
  );

  // upcoming low-priority work (buffer sessions, nice-to-haves) can give way to missed important work
  const displaceable = upcoming
    .filter((t) => t.priority === 'low' && t.status === 'todo' && diffDays(t.date, from) >= 0 && diffDays(t.date, from) < horizonDays)
    .sort((a, b) => a.date.localeCompare(b.date));

  const moves: CatchUpPlan['moves'] = [];
  const deferred: string[] = [];
  const displaced: string[] = [];
  for (const t of ordered) {
    if (severity === 'recovery' && t.priority === 'low') {
      deferred.push(t.id);
      continue;
    }
    let placed = false;
    for (let i = 0; i < horizonDays; i++) {
      const day = addDays(from, i);
      const cap = capacityFor(day, s);
      if (cap === 0) continue;
      const used = load.get(day) ?? 0;
      if (used + t.estMinutes <= cap * overload) {
        load.set(day, used + t.estMinutes);
        moves.push({ taskId: t.id, from: t.date, to: day });
        placed = true;
        break;
      }
    }
    if (!placed && t.priority !== 'low') {
      // second chance: take the slot of a low-priority task on a day where that frees enough room
      for (const low of displaceable) {
        if (displaced.includes(low.id)) continue;
        const used = (load.get(low.date) ?? 0) - low.estMinutes;
        if (used + t.estMinutes <= capacityFor(low.date, s) * overload) {
          load.set(low.date, used + t.estMinutes);
          displaced.push(low.id);
          moves.push({ taskId: t.id, from: t.date, to: low.date });
          placed = true;
          break;
        }
      }
    }
    if (!placed) deferred.push(t.id);
  }
  return { moves, deferred: [...deferred, ...displaced], displaced, horizonDays, severity };
}

/** Planned minutes per day for a range, used by the roadmap day view. */
export function dailyLoad(tasks: Task[]): Map<ISODate, number> {
  const m = new Map<ISODate, number>();
  for (const t of tasks) {
    if (t.status === 'skipped') continue;
    m.set(t.date, (m.get(t.date) ?? 0) + t.estMinutes);
  }
  return m;
}
