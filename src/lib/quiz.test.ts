import { describe, expect, it } from 'vitest';
import type { Question } from '@/db/types';
import { buildQuiz, questionPoints, scoreAttempt, weakConcepts } from './quiz';

function q(id: string, type: Question['type'], tech: Question['tech'] = 'Linux', extra: Partial<Question> = {}): Question {
  return { id, tech, concept: `c-${id}`, type, prompt: id, reference: 'ref', source: 'seed', createdAt: '', ...extra };
}

const pool: Question[] = [
  q('m1', 'mcq', 'Linux', { options: ['a', 'b'], correctIndex: 1 }),
  q('m2', 'mcq', 'Linux', { options: ['a', 'b'], correctIndex: 0 }),
  q('c1', 'command'),
  q('s1', 'scenario'),
  q('l1', 'long'),
  q('sh1', 'short'),
  q('d1', 'mcq', 'Docker', { options: ['a'], correctIndex: 0 }),
];

describe('building a daily quiz', () => {
  it('only uses today\'s technologies', () => {
    const quiz = buildQuiz({ pool, techs: ['Linux'], revisionQuestionIds: [], recentlySeen: new Set(), seed: 1 });
    expect(quiz.every((x) => x.tech === 'Linux')).toBe(true);
  });

  it('mixes question kinds', () => {
    const quiz = buildQuiz({ pool, techs: ['Linux'], revisionQuestionIds: [], recentlySeen: new Set(), size: 4, seed: 7 });
    const types = new Set(quiz.map((x) => x.type));
    expect(types.has('mcq')).toBe(true);
    expect(types.has('command')).toBe(true);
    expect(quiz).toHaveLength(4);
  });

  it('puts due revision questions first, even from other techs', () => {
    const quiz = buildQuiz({ pool, techs: ['Linux'], revisionQuestionIds: ['d1'], recentlySeen: new Set(), seed: 3 });
    expect(quiz[0].id).toBe('d1');
  });

  it('is stable for the same seed', () => {
    const a = buildQuiz({ pool, techs: ['Linux'], revisionQuestionIds: [], recentlySeen: new Set(), seed: 42 });
    const b = buildQuiz({ pool, techs: ['Linux'], revisionQuestionIds: [], recentlySeen: new Set(), seed: 42 });
    expect(a.map((x) => x.id)).toEqual(b.map((x) => x.id));
  });

  it('avoids recently seen questions when it can', () => {
    const quiz = buildQuiz({ pool, techs: ['Linux'], revisionQuestionIds: [], recentlySeen: new Set(['m1', 'm2']), size: 4, seed: 5 });
    expect(quiz.map((x) => x.id)).not.toContain('m1');
  });
});

describe('scoring', () => {
  const qs = [pool[0], pool[2], pool[4]];

  it('waits for self-grades before giving a score', () => {
    const r = scoreAttempt(qs, { m1: { text: '', choice: 1 }, c1: { text: 'ss -ltnp' }, l1: { text: 'long answer' } });
    expect(r.score).toBeNull();
    expect(r.pendingGrades).toBe(2);
  });

  it('scores mcq automatically and written answers by self-grade', () => {
    const r = scoreAttempt(qs, {
      m1: { text: '', choice: 1 },
      c1: { text: 'ss -ltnp', selfGrade: 2 },
      l1: { text: 'x', selfGrade: 1 },
    });
    expect(r.score).toBe(83); // (1 + 1 + 0.5) / 3
  });

  it('counts a blank written answer as zero without needing a grade', () => {
    expect(questionPoints(pool[2], { text: '   ' })).toBe(0);
  });

  it('marks wrong, partial and flagged answers as weak concepts', () => {
    const weak = weakConcepts(qs, {
      m1: { text: '', choice: 0 },
      c1: { text: 'x', selfGrade: 2, weak: true },
      l1: { text: 'x', selfGrade: 1 },
    });
    expect(weak.sort()).toEqual(['c-c1', 'c-l1', 'c-m1']);
  });
});
