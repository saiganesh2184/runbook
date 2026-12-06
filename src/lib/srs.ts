import type { ISODate, RevisionGrade, RevisionItem } from '@/db/types';
import { addDays, diffDays } from './dates';

/**
 * Spaced repetition: a small SM-2 variant.
 *
 * - New items start on a fixed ladder of 1, 3, 7, 14, 30 days.
 * - The "ease" factor (default 2.5) scales the ladder per item. Struggling lowers it,
 *   so concepts you keep missing come back sooner; easy recalls raise it.
 * - "Again" resets the item to the start of the ladder and counts a lapse.
 * - An item whose interval reaches 30 days is labelled mastered. It still comes back,
 *   just rarely, and a single "again" makes it active again.
 */
export const LADDER = [1, 3, 7, 14, 30] as const;
export const DEFAULT_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MASTERED_DAYS = 30;

export const GRADE_LABEL: Record<RevisionGrade, string> = { 0: 'Again', 1: 'Hard', 2: 'Good', 3: 'Easy' };

type SrsState = Pick<RevisionItem, 'step' | 'intervalDays' | 'ease' | 'reps' | 'lapses' | 'due' | 'status' | 'history'>;

export function initialState(on: ISODate): SrsState {
  return { step: 0, intervalDays: 1, ease: DEFAULT_EASE, reps: 0, lapses: 0, due: addDays(on, 1), status: 'active', history: [] };
}

function ladderInterval(step: number, ease: number, prev: number): number {
  const base = step < LADDER.length ? LADDER[step] * (ease / DEFAULT_EASE) : prev * ease;
  return Math.max(prev + 1, Math.round(base));
}

export function review(item: SrsState, grade: RevisionGrade, on: ISODate): SrsState {
  let { step, intervalDays, ease, lapses } = item;
  switch (grade) {
    case 0:
      step = 0;
      intervalDays = 1;
      lapses += 1;
      ease = Math.max(MIN_EASE, ease - 0.2);
      break;
    case 1:
      ease = Math.max(MIN_EASE, ease - 0.15);
      intervalDays = Math.max(1, Math.round(intervalDays * 1.2));
      break;
    case 2:
      step += 1;
      intervalDays = ladderInterval(step, ease, intervalDays);
      break;
    case 3:
      step += 2;
      ease = ease + 0.15;
      intervalDays = Math.round(ladderInterval(step, ease, intervalDays) * 1.3);
      break;
  }
  const status = intervalDays >= MASTERED_DAYS && grade >= 2 ? 'mastered' : 'active';
  return {
    step,
    intervalDays,
    ease: Math.round(ease * 100) / 100,
    reps: item.reps + 1,
    lapses,
    due: addDays(on, intervalDays),
    status,
    history: [...item.history, { date: on, grade }],
  };
}

/** Higher = revise first. Overdue items and items you keep failing rise to the top. */
export function priority(item: Pick<RevisionItem, 'due' | 'lapses' | 'ease'>, on: ISODate): number {
  const overdue = Math.max(0, diffDays(on, item.due));
  return overdue + item.lapses * 2 + (item.ease < 2 ? 2 : 0);
}

export function sortByPriority<T extends Pick<RevisionItem, 'due' | 'lapses' | 'ease'>>(items: T[], on: ISODate): T[] {
  return [...items].sort((a, b) => priority(b, on) - priority(a, on));
}
