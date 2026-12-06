import { describe, expect, it } from 'vitest';
import { streak } from './stats';

const S = { restDays: [0] }; // Sunday rest

describe('streak', () => {
  it('counts consecutive active study days', () => {
    const active = new Set(['2027-01-11', '2027-01-12', '2027-01-13']); // Mon-Wed
    expect(streak(active, '2027-01-13', S)).toBe(3);
  });

  it('does not break on a scheduled rest day', () => {
    const active = new Set(['2027-01-09', '2027-01-11']); // Sat, (Sun rest), Mon
    expect(streak(active, '2027-01-11', S)).toBe(2);
  });

  it('does not show a broken streak before today\'s work is done', () => {
    const active = new Set(['2027-01-11', '2027-01-12']);
    expect(streak(active, '2027-01-13', S)).toBe(2);
  });

  it('breaks on a missed study day', () => {
    const active = new Set(['2027-01-11', '2027-01-13']);
    expect(streak(active, '2027-01-13', S)).toBe(1);
  });
});
