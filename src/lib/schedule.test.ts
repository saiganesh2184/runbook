import { describe, expect, it } from 'vitest';
import type { Task } from '@/db/types';
import { capacityFor, planCatchUp } from './schedule';
import { weekday } from './dates';

const S = { restDays: [0], weekdayMinutes: 150, studyDay: 6, studyDayMinutes: 300 };

function task(id: string, date: string, est: number, priority: Task['priority'] = 'medium'): Task {
  return {
    id, weekId: null, date, originalDate: date, order: 0, title: id, tech: 'Linux', type: 'concept',
    description: '', objective: '', estMinutes: est, priority, status: 'todo', source: 'plan', noteIds: [],
    createdAt: '', updatedAt: '',
  };
}

describe('capacity', () => {
  it('gives zero on rest days and more on the study day', () => {
    expect(capacityFor('2027-01-10', S)).toBe(0); // Sunday
    expect(capacityFor('2027-01-09', S)).toBe(300); // Saturday
    expect(capacityFor('2027-01-11', S)).toBe(150); // Monday
  });
});

describe('catch-up planning', () => {
  it('returns nothing when nothing was missed', () => {
    expect(planCatchUp([], [], '2027-01-11', S).severity).toBe('none');
  });

  it('never schedules onto a rest day', () => {
    const missed = Array.from({ length: 6 }, (_, i) => task(`m${i}`, '2027-01-08', 60));
    const plan = planCatchUp(missed, [], '2027-01-09', S);
    for (const m of plan.moves) expect(weekday(m.to)).not.toBe(0);
  });

  it('never overloads a day beyond capacity × 1.15', () => {
    const upcoming = [task('u1', '2027-01-11', 150), task('u2', '2027-01-12', 150)];
    const missed = [task('m1', '2027-01-08', 60), task('m2', '2027-01-08', 60)];
    const plan = planCatchUp(missed, upcoming, '2027-01-11', S);
    const perDay = new Map<string, number>([['2027-01-11', 150], ['2027-01-12', 150]]);
    for (const m of plan.moves) perDay.set(m.to, (perDay.get(m.to) ?? 0) + 60);
    for (const [d, load] of perDay) expect(load).toBeLessThanOrEqual(capacityFor(d, S) * 1.15);
  });

  it('places high priority first and earliest', () => {
    const missed = [task('low', '2027-01-08', 100, 'low'), task('high', '2027-01-08', 100, 'high')];
    const plan = planCatchUp(missed, [task('u', '2027-01-11', 100)], '2027-01-11', S);
    expect(plan.moves[0].taskId).toBe('high');
  });

  it('switches to recovery after many missed days and defers low priority up front', () => {
    const missed = [
      ...Array.from({ length: 5 }, (_, i) => task(`h${i}`, '2027-01-04', 150, 'high')),
      task('l1', '2027-01-05', 60, 'low'),
    ];
    const plan = planCatchUp(missed, [], '2027-01-11', S);
    expect(plan.severity).toBe('recovery');
    expect(plan.horizonDays).toBe(14);
    expect(plan.deferred).toContain('l1');
  });

  it('lets missed important work take the slot of an upcoming low-priority task', () => {
    const upcoming = [task('u1', '2027-01-11', 150), task('buffer', '2027-01-12', 60, 'low'), task('u2', '2027-01-12', 90)];
    const full = [...upcoming, ...['13', '14', '15'].map((d) => task(`f${d}`, `2027-01-${d}`, 150)), task('sat', '2027-01-16', 300)];
    const plan = planCatchUp([task('m', '2027-01-08', 60, 'high')], full, '2027-01-11', S);
    expect(plan.moves).toEqual([{ taskId: 'm', from: '2027-01-08', to: '2027-01-12' }]);
    expect(plan.displaced).toEqual(['buffer']);
    expect(plan.deferred).toEqual(['buffer']);
  });

  it('a stretch overload fits more without touching rest days', () => {
    const full = ['11', '12', '13', '14', '15'].map((d) => task(`f${d}`, `2027-01-${d}`, 150));
    const missed = [task('m1', '2027-01-08', 40), task('m2', '2027-01-08', 40)];
    expect(planCatchUp(missed, full, '2027-01-11', S).moves.filter((m) => m.to < '2027-01-16')).toHaveLength(0);
    const stretched = planCatchUp(missed, full, '2027-01-11', S, { overload: 1.3 });
    expect(stretched.moves.filter((m) => m.to < '2027-01-16')).toHaveLength(2);
  });

  it('defers rather than piling work onto one day', () => {
    const fullWeek = Array.from({ length: 7 }, (_, i) => task(`u${i}`, `2027-01-${String(11 + i).padStart(2, '0')}`, 300));
    const plan = planCatchUp([task('m', '2027-01-08', 90)], fullWeek, '2027-01-11', S);
    expect(plan.moves).toHaveLength(0);
    expect(plan.deferred).toEqual(['m']);
  });
});
