import { describe, expect, it } from 'vitest';
import type { Question, QuizAttempt, Task } from '@/db/types';
import { techEvidence } from './evidence';

const q = (id: string, tech: Question['tech']): Question => ({ id, tech, concept: id, type: 'mcq', options: ['a', 'b'], correctIndex: 0, prompt: '', reference: '', source: 'seed', createdAt: '' });
const task = (id: string, tech: Task['tech'], type: Task['type'], status: Task['status'], date = '2027-01-01'): Task => ({
  id, weekId: null, date, originalDate: date, order: 0, title: id, tech, type, description: '', objective: '', estMinutes: 30, priority: 'medium', status, source: 'plan', noteIds: [], createdAt: '', updatedAt: '',
});

describe('tech evidence', () => {
  const questions = new Map(['a', 'b', 'c', 'd'].map((id) => [id, q(id, 'Docker')]));
  const attempt: QuizAttempt = {
    id: 'x', date: '2027-01-01', title: '', techs: ['Docker'], questionIds: ['a', 'b', 'c', 'd'], status: 'graded', startedAt: '', activeSeconds: 0, weakConcepts: [],
    answers: { a: { text: '', choice: 0 }, b: { text: '', choice: 0 }, c: { text: '', choice: 0 }, d: { text: '', choice: 0 } },
  };

  it('flags a knowledge gap: strong quiz, weak practical work', () => {
    const tasks = [task('1', 'Docker', 'hands-on', 'todo'), task('2', 'Docker', 'hands-on', 'todo'), task('3', 'Docker', 'hands-on', 'done')];
    const [e] = techEvidence({ questions, attempts: [attempt], tasks, revision: [], on: '2027-01-05' });
    expect(e.quizAccuracy).toBe(100);
    expect(e.practicalRate).toBe(33);
    expect(e.flags).toContain('knowledge-gap');
  });

  it('does not judge with too little evidence', () => {
    const [e] = techEvidence({ questions, attempts: [], tasks: [task('1', 'Docker', 'hands-on', 'todo')], revision: [], on: '2027-01-05' });
    expect(e.quizAccuracy).toBeNull();
    expect(e.practicalRate).toBeNull();
    expect(e.flags).toEqual([]);
  });

  it('ignores concept tasks, future tasks and skipped tasks for practical rate', () => {
    const tasks = [
      task('1', 'Docker', 'concept', 'done'),
      task('2', 'Docker', 'hands-on', 'todo', '2027-02-01'),
      task('3', 'Docker', 'hands-on', 'skipped'),
      task('4', 'Docker', 'hands-on', 'done'),
      task('5', 'Docker', 'assignment', 'done'),
    ];
    const [e] = techEvidence({ questions, attempts: [], tasks, revision: [], on: '2027-01-05' });
    expect(e.practicalDue).toBe(2);
    expect(e.practicalRate).toBe(100);
  });
});
