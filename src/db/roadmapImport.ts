import { db } from './db';
import type { Priority, Task, TaskType, Tech, Week } from './types';
import { TASK_TYPES, TECHS } from './types';
import { addDays, nowISO, today } from '@/lib/dates';

/**
 * Roadmap import format (JSON). Lets a mentor's plan replace the starter roadmap.
 *
 * {
 *   "start": "2026-12-07",              // optional, defaults to the current plan start
 *   "weeks": [{
 *     "title": "...", "deliverable": "...", "plannedHours": 17.5,
 *     "objectives": ["..."], "techs": ["Linux"], "gate": "optional",
 *     "days": [ [ { "title": "...", "tech": "Linux", "type": "hands-on", "minutes": 60,
 *                   "objective": "...", "priority": "high" } ], ... ]   // index 0 = Monday
 *   }]
 * }
 *
 * History is preserved: tasks that are done, skipped, in progress or dated before today stay
 * untouched. Only future, untouched plan tasks are replaced.
 */
export interface ImportTask { title: string; tech?: string; type?: string; minutes?: number; objective?: string; description?: string; priority?: string }
export interface ImportWeek { title: string; deliverable?: string; plannedHours?: number; objectives?: string[]; techs?: string[]; gate?: string; days?: ImportTask[][] }
export interface RoadmapFile { start?: string; weeks: ImportWeek[] }

const asTech = (t?: string): Tech => ((TECHS as readonly string[]).includes(t ?? '') ? (t as Tech) : 'General');
const asType = (t?: string): TaskType => ((TASK_TYPES as readonly string[]).includes(t ?? '') ? (t as TaskType) : 'hands-on');
const asPriority = (p?: string): Priority => (p === 'high' || p === 'low' ? p : 'medium');

export function validateRoadmap(data: unknown): asserts data is RoadmapFile {
  const d = data as RoadmapFile;
  if (!d || !Array.isArray(d.weeks) || d.weeks.length === 0) throw new Error('Expected an object with a non-empty "weeks" array.');
  d.weeks.forEach((w, i) => {
    if (!w || typeof w.title !== 'string') throw new Error(`Week ${i + 1} needs a "title".`);
    if (w.days && !Array.isArray(w.days)) throw new Error(`Week ${i + 1}: "days" must be an array of arrays.`);
    w.days?.forEach((day, j) => {
      if (!Array.isArray(day)) throw new Error(`Week ${i + 1}, day ${j + 1} must be an array of tasks.`);
      day.forEach((t, k) => { if (!t || typeof t.title !== 'string') throw new Error(`Week ${i + 1}, day ${j + 1}, task ${k + 1} needs a "title".`); });
    });
  });
  if (d.start && !/^\d{4}-\d{2}-\d{2}$/.test(d.start)) throw new Error('"start" must be YYYY-MM-DD.');
}

export async function importRoadmap(data: unknown): Promise<{ weeks: number; added: number; kept: number }> {
  validateRoadmap(data);
  const settings = await db.settings.get('app');
  const start = data.start ?? settings?.planStart ?? today();
  const t = today();
  const now = nowISO();
  let added = 0;
  let kept = 0;

  await db.transaction('rw', [db.weeks, db.tasks, db.settings], async () => {
    const existing = await db.tasks.filter((x) => x.source === 'plan').toArray();
    const removable = existing.filter((x) => x.status === 'todo' && x.date >= t);
    kept = existing.length - removable.length;
    await db.tasks.bulkDelete(removable.map((x) => x.id));
    await db.weeks.clear();

    const weeks: Week[] = [];
    const tasks: Task[] = [];
    data.weeks.forEach((w, wi) => {
      const ws = addDays(start, wi * 7);
      const id = `w${wi + 1}`;
      weeks.push({
        id, number: wi + 1, title: w.title, startDate: ws, endDate: addDays(ws, 6), objectives: w.objectives ?? [],
        techs: (w.techs ?? []).map(asTech), deliverable: w.deliverable ?? '', plannedHours: w.plannedHours ?? 0, gate: w.gate,
      });
      (w.days ?? []).forEach((day, di) => {
        const date = addDays(ws, di);
        if (date < t) return; // never rewrite the past
        day.forEach((x, ti) => {
          tasks.push({
            id: `t-imp-${id}-d${di + 1}-${ti + 1}-${Date.now().toString(36)}`, weekId: id, date, originalDate: date, order: 100 + ti,
            title: x.title, tech: asTech(x.tech), type: asType(x.type), description: x.description ?? '', objective: x.objective ?? '',
            estMinutes: Math.max(5, Math.min(600, Number(x.minutes) || 30)), priority: asPriority(x.priority), status: 'todo',
            source: 'plan', noteIds: [], createdAt: now, updatedAt: now,
          });
        });
      });
    });
    await db.weeks.bulkAdd(weeks);
    await db.tasks.bulkAdd(tasks);
    added = tasks.length;
    if (data.start) await db.settings.update('app', { planStart: data.start });
  });
  return { weeks: data.weeks.length, added, kept };
}

export async function exportRoadmap(): Promise<RoadmapFile> {
  const [weeks, tasks, settings] = await Promise.all([db.weeks.orderBy('number').toArray(), db.tasks.toArray(), db.settings.get('app')]);
  return {
    start: settings?.planStart,
    weeks: weeks.map((w) => {
      const days: ImportTask[][] = Array.from({ length: 7 }, () => []);
      tasks
        .filter((t) => t.weekId === w.id)
        .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
        .forEach((t) => {
          const i = Math.round((new Date(t.date + 'T12:00').getTime() - new Date(w.startDate + 'T12:00').getTime()) / 86_400_000);
          if (i >= 0 && i < 7) days[i].push({ title: t.title, tech: t.tech, type: t.type, minutes: t.estMinutes, objective: t.objective, priority: t.priority });
        });
      while (days.length && days[days.length - 1].length === 0) days.pop();
      return { title: w.title, deliverable: w.deliverable, plannedHours: w.plannedHours, objectives: w.objectives, techs: w.techs, gate: w.gate, days };
    }),
  };
}
