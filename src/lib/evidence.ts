import type { ISODate, Question, QuizAttempt, RevisionItem, Task, Tech } from '@/db/types';
import { questionPoints } from './quiz';

/**
 * Evidence per technology. Deliberately NOT a single proficiency percentage: time spent is
 * never treated as knowledge. Each signal is shown separately with its sample size, and the
 * flags only fire when there is enough evidence to say something.
 */
export interface TechEvidence {
  tech: Tech;
  quizPoints: number;
  quizAnswered: number;
  quizAccuracy: number | null; // 0..100, null if fewer than 3 answers
  practicalDone: number; // hands-on, assignment, troubleshooting, project tasks completed
  practicalDue: number; // same types scheduled up to today (not skipped)
  practicalRate: number | null;
  revisionActive: number;
  revisionMastered: number;
  lapses: number;
  flags: ('knowledge-gap' | 'needs-practice' | 'struggling-recall')[];
}

const PRACTICAL = new Set(['hands-on', 'assignment', 'troubleshooting', 'project']);

export function techEvidence(input: {
  questions: Map<string, Question>;
  attempts: QuizAttempt[];
  tasks: Task[];
  revision: RevisionItem[];
  on: ISODate;
}): TechEvidence[] {
  const by = new Map<Tech, TechEvidence>();
  const get = (tech: Tech) => {
    let e = by.get(tech);
    if (!e) {
      e = { tech, quizPoints: 0, quizAnswered: 0, quizAccuracy: null, practicalDone: 0, practicalDue: 0, practicalRate: null, revisionActive: 0, revisionMastered: 0, lapses: 0, flags: [] };
      by.set(tech, e);
    }
    return e;
  };

  for (const a of input.attempts) {
    if (a.status !== 'graded') continue;
    for (const id of a.questionIds) {
      const q = input.questions.get(id);
      if (!q) continue;
      const p = questionPoints(q, a.answers[id]);
      if (p === null) continue;
      const e = get(q.tech);
      e.quizPoints += p;
      e.quizAnswered += 1;
    }
  }
  for (const t of input.tasks) {
    if (!PRACTICAL.has(t.type) || t.status === 'skipped' || t.date > input.on) continue;
    const e = get(t.tech);
    e.practicalDue += 1;
    if (t.status === 'done') e.practicalDone += 1;
  }
  for (const r of input.revision) {
    const e = get(r.tech);
    if (r.status === 'mastered') e.revisionMastered += 1;
    else e.revisionActive += 1;
    e.lapses += r.lapses;
  }

  for (const e of by.values()) {
    e.quizAccuracy = e.quizAnswered >= 3 ? Math.round((e.quizPoints / e.quizAnswered) * 100) : null;
    e.practicalRate = e.practicalDue >= 2 ? Math.round((e.practicalDone / e.practicalDue) * 100) : null;
    if (e.quizAccuracy !== null && e.practicalRate !== null && e.quizAccuracy >= 75 && e.practicalRate < 50) e.flags.push('knowledge-gap');
    if (e.quizAccuracy !== null && e.quizAccuracy < 60) e.flags.push('needs-practice');
    if (e.lapses >= 3) e.flags.push('struggling-recall');
  }
  return [...by.values()].sort((a, b) => a.tech.localeCompare(b.tech));
}

export const FLAG_LABEL: Record<TechEvidence['flags'][number], string> = {
  'knowledge-gap': 'Knows the theory, little hands-on proof',
  'needs-practice': 'Quiz accuracy under 60%',
  'struggling-recall': 'Keeps forgetting in revision',
};
