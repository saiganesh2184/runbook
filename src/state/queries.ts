import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/db';
import type { ISODate, Task } from '@/db/types';

/** Tasks for one day in order, plus focused minutes logged against each task (all dates). */
export function useDayTasks(date: ISODate): { tasks: Task[]; actual: Map<string, number> } | undefined {
  return useLiveQuery(async () => {
    const tasks = await db.tasks.where('[date+order]').between([date, -Infinity], [date, Infinity]).toArray();
    const ids = tasks.map((t) => t.id);
    const sessions = ids.length ? await db.sessions.where('taskId').anyOf(ids).toArray() : [];
    const actual = new Map<string, number>();
    for (const s of sessions) if (s.taskId) actual.set(s.taskId, (actual.get(s.taskId) ?? 0) + s.focusedSeconds / 60);
    return { tasks, actual };
  }, [date]);
}

/** Open tasks scheduled before a date. */
export function useMissedTasks(before: ISODate): Task[] | undefined {
  return useLiveQuery(
    () => db.tasks.where('date').below(before).filter((t) => t.status === 'todo' || t.status === 'in_progress').toArray(),
    [before],
  );
}

export function useDaySessions(date: ISODate) {
  return useLiveQuery(() => db.sessions.where('date').equals(date).toArray(), [date]);
}

export function useRevisionDueCount(on: ISODate): number | undefined {
  return useLiveQuery(() => db.revision.where('due').belowOrEqual(on).count(), [on]);
}
