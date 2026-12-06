import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { ensureSeeded } from './seed';
import { exportAll, importAll } from './backup';
import { gradeAnswer, saveAnswer, startAttempt, submitAttempt, updateTask } from './actions';
import { ROADMAP } from '@/data/roadmap';
import { buildRoadmap } from './seed';
import { weekday } from '@/lib/dates';

describe('starter roadmap', () => {
  it('matches the mentor plan dates: Mon 7 Dec 2026 to Sun 28 Feb 2027', () => {
    const { weeks } = buildRoadmap(ROADMAP);
    expect(weeks[0].startDate).toBe('2026-12-07');
    expect(weekday(weeks[0].startDate)).toBe(1);
    expect(weeks[11].endDate).toBe('2027-02-28');
  });
});

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('seeding', () => {
  it('creates 12 weeks with tasks on Mon–Sat only', async () => {
    await ensureSeeded();
    expect(await db.weeks.count()).toBe(12);
    const tasks = await db.tasks.toArray();
    expect(tasks.length).toBe(ROADMAP.flatMap((w) => w.days.flat()).length);
    for (const t of tasks) expect(new Date(t.date + 'T12:00').getDay()).not.toBe(0);
  });

  it('never overwrites user edits on a second run', async () => {
    await ensureSeeded();
    await updateTask('t-w1-d1-1', { title: 'My edited title' });
    await ensureSeeded();
    expect((await db.tasks.get('t-w1-d1-1'))?.title).toBe('My edited title');
  });

  it('plan hours per week match the mentor plan within 15 minutes', async () => {
    await ensureSeeded();
    const weeks = await db.weeks.toArray();
    for (const w of weeks) {
      const mins = (await db.tasks.where('weekId').equals(w.id).toArray()).reduce((m, t) => m + t.estMinutes, 0);
      expect(Math.abs(mins - w.plannedHours * 60)).toBeLessThanOrEqual(15);
    }
  });
});

describe('backup', () => {
  it('round-trips all data', async () => {
    await ensureSeeded();
    await updateTask('t-w1-d1-1', { status: 'done' });
    const backup = await exportAll();
    await db.tasks.clear();
    await importAll(JSON.parse(JSON.stringify(backup)));
    expect((await db.tasks.get('t-w1-d1-1'))?.status).toBe('done');
  });

  it('rejects files that are not backups, and changes nothing', async () => {
    await ensureSeeded();
    const before = await db.tasks.count();
    await expect(importAll({ hello: 'world' })).rejects.toThrow(/not a Runbook backup/);
    expect(await db.tasks.count()).toBe(before);
  });
});

describe('quiz flow', () => {
  it('scores after self-grading and queues weak concepts for revision', async () => {
    await ensureSeeded();
    const qs = await db.questions.bulkGet(['q-linux-chmod-750', 'q-linux-process-service']);
    const attempt = await startAttempt(qs.filter((x) => !!x), 'Test');
    await saveAnswer(attempt.id, 'q-linux-chmod-750', { text: '', choice: 0 }); // wrong
    await saveAnswer(attempt.id, 'q-linux-process-service', { text: 'a process is a running program' });
    await submitAttempt(attempt.id);
    expect((await db.attempts.get(attempt.id))?.status).toBe('answered');
    await gradeAnswer(attempt.id, 'q-linux-process-service', { selfGrade: 2 });
    const done = await db.attempts.get(attempt.id);
    expect(done?.status).toBe('graded');
    expect(done?.score).toBe(50);
    const rev = await db.revision.toArray();
    expect(rev.map((r) => r.questionId)).toEqual(['q-linux-chmod-750']);
  });
});
