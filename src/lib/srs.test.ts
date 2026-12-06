import { describe, expect, it } from 'vitest';
import { initialState, priority, review, sortByPriority } from './srs';

const D = '2027-01-10';

describe('spaced repetition', () => {
  it('starts due one day later', () => {
    expect(initialState(D).due).toBe('2027-01-11');
  });

  it('follows the 1 → 3 → 7 → 14 → 30 ladder on consistent "good"', () => {
    let s = initialState(D);
    const intervals: number[] = [];
    for (let i = 0; i < 4; i++) {
      s = review(s, 2, D);
      intervals.push(s.intervalDays);
    }
    expect(intervals).toEqual([3, 7, 14, 30]);
    expect(s.status).toBe('mastered');
  });

  it('"again" resets to one day, counts a lapse and lowers ease', () => {
    let s = initialState(D);
    s = review(s, 2, D);
    s = review(s, 2, D);
    s = review(s, 0, D);
    expect(s.intervalDays).toBe(1);
    expect(s.lapses).toBe(1);
    expect(s.ease).toBeLessThan(2.5);
    expect(s.due).toBe('2027-01-11');
  });

  it('lowered ease shortens future intervals', () => {
    let weak = initialState(D);
    weak = review(weak, 0, D);
    weak = review(weak, 0, D);
    let strong = initialState(D);
    for (let i = 0; i < 3; i++) {
      weak = review(weak, 2, D);
      strong = review(strong, 2, D);
    }
    expect(strong.intervalDays).toBe(14);
    expect(weak.intervalDays).toBeLessThan(strong.intervalDays);
  });

  it('never drops ease below the floor', () => {
    let s = initialState(D);
    for (let i = 0; i < 20; i++) s = review(s, 0, D);
    expect(s.ease).toBeGreaterThanOrEqual(1.3);
  });

  it('intervals always grow on "good"', () => {
    let s = initialState(D);
    let prev = 0;
    for (let i = 0; i < 8; i++) {
      s = review(s, 2, D);
      expect(s.intervalDays).toBeGreaterThan(prev);
      prev = s.intervalDays;
    }
  });

  it('prioritises overdue and repeatedly failed items', () => {
    const items = [
      { id: 'a', due: '2027-01-10', lapses: 0, ease: 2.5 },
      { id: 'b', due: '2027-01-05', lapses: 0, ease: 2.5 },
      { id: 'c', due: '2027-01-10', lapses: 3, ease: 1.6 },
    ];
    expect(sortByPriority(items, D).map((i) => i.id)).toEqual(['c', 'b', 'a']);
    expect(priority(items[0], D)).toBe(0);
  });
});
