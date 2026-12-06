import type { Answer, Question, QuizAttempt, Tech } from '@/db/types';

export const WRITTEN_TYPES = new Set(['short', 'long', 'command', 'scenario', 'troubleshooting', 'architecture', 'interview']);

export function isObjective(q: Pick<Question, 'type'>): boolean {
  return q.type === 'mcq';
}

/** Mulberry32: tiny seeded PRNG so a day's quiz is stable across reloads. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFrom(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface BuildQuizInput {
  pool: Question[];
  techs: Tech[]; // technologies studied today
  revisionQuestionIds: string[]; // due revision items that have a question
  recentlySeen: Set<string>; // asked in the last few days
  size?: number;
  seed: number;
}

/**
 * Picks a balanced daily quiz:
 * - up to 2 questions you are due to revise;
 * - the rest from today's technologies, avoiding questions asked recently;
 * - a mix of objective and written types, so it is not all multiple choice.
 */
export function buildQuiz({ pool, techs, revisionQuestionIds, recentlySeen, size = 6, seed }: BuildQuizInput): Question[] {
  const rand = rng(seed);
  const byId = new Map(pool.map((q) => [q.id, q]));
  const chosen: Question[] = [];
  const used = new Set<string>();
  const take = (q: Question) => { chosen.push(q); used.add(q.id); };

  for (const id of revisionQuestionIds) {
    const q = byId.get(id);
    if (q && chosen.length < Math.min(2, size)) take(q);
  }

  const techSet = new Set(techs);
  const fresh = (q: Question) => !used.has(q.id) && !recentlySeen.has(q.id);
  let candidates = shuffle(pool.filter((q) => techSet.has(q.tech) && fresh(q)), rand);
  if (candidates.length < size - chosen.length) {
    // fall back to recently seen questions of today's techs before going off-topic
    candidates = candidates.concat(shuffle(pool.filter((q) => techSet.has(q.tech) && !used.has(q.id) && recentlySeen.has(q.id)), rand));
  }

  // first pass: one of each broad kind for variety
  const kinds: ((q: Question) => boolean)[] = [
    (q) => q.type === 'mcq',
    (q) => q.type === 'command',
    (q) => q.type === 'scenario' || q.type === 'troubleshooting',
    (q) => q.type === 'short' || q.type === 'long' || q.type === 'interview' || q.type === 'architecture',
  ];
  for (const k of kinds) {
    if (chosen.length >= size) break;
    const q = candidates.find((c) => !used.has(c.id) && k(c));
    if (q) take(q);
  }
  for (const q of candidates) {
    if (chosen.length >= size) break;
    if (!used.has(q.id)) take(q);
  }
  return chosen;
}

export function markObjective(q: Question, a: Answer): Answer {
  if (q.type !== 'mcq') return a;
  return { ...a, correct: a.choice !== undefined && a.choice === q.correctIndex };
}

/** Points earned for one question, out of 1. Returns null if it still needs self-grading. */
export function questionPoints(q: Question, a: Answer | undefined): number | null {
  if (!a) return 0;
  if (q.type === 'mcq') return a.choice === q.correctIndex ? 1 : 0;
  if (!a.text.trim()) return 0;
  if (a.selfGrade === undefined) return null;
  return a.selfGrade / 2;
}

export function scoreAttempt(questions: Question[], answers: QuizAttempt['answers']): { score: number | null; pendingGrades: number } {
  let total = 0;
  let pending = 0;
  for (const q of questions) {
    const p = questionPoints(q, answers[q.id]);
    if (p === null) pending++;
    else total += p;
  }
  if (pending > 0 || questions.length === 0) return { score: null, pendingGrades: pending };
  return { score: Math.round((total / questions.length) * 100), pendingGrades: 0 };
}

/** A concept is weak if the answer was wrong, missed, only partial, or you flagged it. */
export function weakConcepts(questions: Question[], answers: QuizAttempt['answers']): string[] {
  const out = new Set<string>();
  for (const q of questions) {
    const a = answers[q.id];
    const p = questionPoints(q, a);
    if (a?.weak || (p !== null && p < 1)) out.add(q.concept);
  }
  return [...out];
}
