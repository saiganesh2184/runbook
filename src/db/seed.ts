import { db } from './db';
import type { Question, Settings, Task, Week } from './types';
import type { SeedWeek } from '@/data/roadmap';
import type { SeedQuestion } from '@/data/questions';
import { addDays, nowISO } from '@/lib/dates';

// Seed data is only needed on first run (and when new starter questions ship), so it is
// loaded with a dynamic import and kept out of the main bundle.
export const PLAN_START = '2026-12-07';
export const SEED_VERSION = 1;

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  name: 'Ganesh',
  planStart: PLAN_START,
  restDays: [0],
  weekdayMinutes: 150,
  studyDayMinutes: 300,
  studyDay: 6,
  focusMinutes: 50,
  shortBreakMinutes: 10,
  longBreakMinutes: 20,
  sessionsBeforeLongBreak: 3,
  reminders: [
    { kind: 'morning', enabled: true, time: '07:10' },
    { kind: 'study', enabled: true, time: '07:20' },
    { kind: 'quiz', enabled: true, time: '21:30' },
    { kind: 'revision', enabled: true, time: '07:15' },
    { kind: 'weekly', enabled: true, time: '10:00' },
    { kind: 'missed', enabled: true, time: '07:05' },
  ],
  browserNotifications: false,
  quietStart: '22:30',
  quietEnd: '06:30',
  seededVersion: 0,
};

export function buildRoadmap(roadmap: SeedWeek[], start = PLAN_START): { weeks: Week[]; tasks: Task[] } {
  const now = nowISO();
  const weeks: Week[] = [];
  const tasks: Task[] = [];
  roadmap.forEach((w, wi) => {
    const weekStart = addDays(start, wi * 7);
    const id = `w${wi + 1}`;
    weeks.push({
      id, number: wi + 1, title: w.title, startDate: weekStart, endDate: addDays(weekStart, 6),
      objectives: w.objectives, techs: w.techs, deliverable: w.deliverable, plannedHours: w.plannedHours, gate: w.gate,
    });
    w.days.forEach((day, di) => {
      const date = addDays(weekStart, di);
      day.forEach(([title, tech, type, min, objective, priority], ti) => {
        tasks.push({
          id: `t-${id}-d${di + 1}-${ti + 1}`, weekId: id, date, originalDate: date, order: ti,
          title, tech, type, description: '', objective, estMinutes: min, priority: priority ?? 'medium',
          status: 'todo', source: 'plan', noteIds: [], createdAt: now, updatedAt: now,
        });
      });
    });
  });
  return { weeks, tasks };
}

export function seedQuestions(questions: SeedQuestion[]): Question[] {
  const now = nowISO();
  return questions.map((q) => ({ ...q, source: 'seed' as const, createdAt: now }));
}

const QUESTIONS_VERSION_KEY = 'runbook.seedQuestions';

/**
 * First-run seeding. Runs once: afterwards the roadmap belongs to the user and seeding never
 * overwrites edits. Seed questions are upserted by id so new starter questions in later app
 * versions appear without touching user-written ones.
 */
export async function ensureSeeded(): Promise<void> {
  const existing = await db.settings.get('app');
  const questionsKnown = typeof localStorage !== 'undefined' && localStorage.getItem(QUESTIONS_VERSION_KEY) === String(SEED_VERSION);
  if (existing && existing.seededVersion >= SEED_VERSION && questionsKnown) return; // fast path: nothing to load

  const [{ ROADMAP }, { QUESTIONS }] = await Promise.all([import('@/data/roadmap'), import('@/data/questions')]);
  await db.transaction('rw', [db.settings, db.weeks, db.tasks, db.questions], async () => {
    const current = await db.settings.get('app');
    if (!current) {
      const { weeks, tasks } = buildRoadmap(ROADMAP);
      await db.weeks.bulkAdd(weeks);
      await db.tasks.bulkAdd(tasks);
      await db.settings.add({ ...DEFAULT_SETTINGS, seededVersion: SEED_VERSION });
    } else if (current.seededVersion < SEED_VERSION) {
      await db.settings.update('app', { seededVersion: SEED_VERSION });
    }
    const seedIds = QUESTIONS.map((q) => q.id);
    const present = new Set((await db.questions.where('id').anyOf(seedIds).primaryKeys()) as string[]);
    const missing = seedQuestions(QUESTIONS).filter((q) => !present.has(q.id));
    if (missing.length) await db.questions.bulkAdd(missing);
  });
  try { localStorage.setItem(QUESTIONS_VERSION_KEY, String(SEED_VERSION)); } catch { /* ignore */ }
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
