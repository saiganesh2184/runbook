/**
 * All writes go through these functions so that the UI never builds records by hand and so
 * that a future sync layer has one place to record changes.
 */
import { db } from './db';
import type {
  Answer, ISODate, Note, Question, QuizAttempt, RevisionGrade, RevisionItem, StickyColor,
  StickyNote, StudySession, Task, Tech, WeeklyReview,
} from './types';
import { uid } from '@/lib/id';
import { nowISO, today } from '@/lib/dates';
import { initialState, review } from '@/lib/srs';
import { markObjective, scoreAttempt, weakConcepts } from '@/lib/quiz';
import type { CatchUpPlan } from '@/lib/schedule';

// ───────── tasks ─────────
export async function setTaskStatus(id: string, status: Task['status'], skipReason?: string) {
  const patch: Partial<Task> = { status, updatedAt: nowISO() };
  if (status === 'done') patch.completedAt = nowISO();
  else patch.completedAt = undefined;
  patch.skipReason = status === 'skipped' ? skipReason : undefined;
  await db.tasks.update(id, patch);
}

export async function updateTask(id: string, patch: Partial<Omit<Task, 'id'>>) {
  await db.tasks.update(id, { ...patch, updatedAt: nowISO() });
}

export async function rescheduleTask(id: string, date: ISODate) {
  const t = await db.tasks.get(id);
  if (!t) return;
  const order = await nextOrder(date);
  await db.tasks.update(id, { date, order, status: t.status === 'in_progress' ? 'todo' : t.status, updatedAt: nowISO() });
}

async function nextOrder(date: ISODate): Promise<number> {
  const last = await db.tasks.where('[date+order]').between([date, -Infinity], [date, Infinity]).last();
  return last ? last.order + 1 : 0;
}

export async function addTask(input: Pick<Task, 'title' | 'tech' | 'type' | 'estMinutes' | 'priority' | 'date'> & Partial<Task>) {
  const now = nowISO();
  const week = await db.weeks.filter((w) => w.startDate <= input.date && w.endDate >= input.date).first();
  const task: Task = {
    id: uid('t'), weekId: week?.id ?? null, originalDate: input.date, order: await nextOrder(input.date),
    description: '', objective: '', status: 'todo', source: 'personal', noteIds: [], createdAt: now, updatedAt: now,
    ...input,
  };
  await db.tasks.add(task);
  return task;
}

export async function deleteTask(id: string) {
  await db.tasks.delete(id);
}

/** Swap a task with its neighbour on the same day. */
export async function moveTask(id: string, dir: -1 | 1) {
  const t = await db.tasks.get(id);
  if (!t) return;
  const day = await db.tasks.where('[date+order]').between([t.date, -Infinity], [t.date, Infinity]).toArray();
  const i = day.findIndex((x) => x.id === id);
  const j = i + dir;
  if (j < 0 || j >= day.length) return;
  // re-number so orders are always 0..n-1 even if older data had gaps or duplicates
  const reordered = [...day];
  [reordered[i], reordered[j]] = [reordered[j], reordered[i]];
  await db.transaction('rw', db.tasks, async () => {
    await Promise.all(reordered.map((x, k) => db.tasks.update(x.id, { order: k })));
  });
}

export async function applyCatchUp(plan: CatchUpPlan, deferReason = 'Deferred by catch-up plan (no capacity)') {
  await db.transaction('rw', db.tasks, async () => {
    for (const m of plan.moves) await db.tasks.update(m.taskId, { date: m.to, status: 'todo', updatedAt: nowISO() });
    for (const id of plan.deferred) await db.tasks.update(id, { status: 'skipped', skipReason: deferReason, updatedAt: nowISO() });
  });
}

// ───────── sessions ─────────
export async function saveSession(s: Omit<StudySession, 'id'>) {
  if (s.focusedSeconds < 60) return; // under a minute is noise, not study
  await db.sessions.add({ ...s, id: uid('s') });
}

// ───────── quiz ─────────
export async function startAttempt(questions: Question[], title: string): Promise<QuizAttempt> {
  const attempt: QuizAttempt = {
    id: uid('qa'), date: today(), title, techs: [...new Set(questions.map((q) => q.tech))],
    questionIds: questions.map((q) => q.id), answers: {}, status: 'in_progress', startedAt: nowISO(),
    activeSeconds: 0, weakConcepts: [],
  };
  await db.attempts.add(attempt);
  return attempt;
}

export async function saveAnswer(attemptId: string, questionId: string, answer: Answer) {
  await db.attempts
    .where('id')
    .equals(attemptId)
    .modify((a) => { a.answers[questionId] = answer; });
}

export async function addActiveSeconds(attemptId: string, seconds: number) {
  await db.attempts.where('id').equals(attemptId).modify((a) => { a.activeSeconds += seconds; });
}

export async function submitAttempt(attemptId: string) {
  const a = await db.attempts.get(attemptId);
  if (!a) return;
  const qs = (await db.questions.bulkGet(a.questionIds)).filter(Boolean) as Question[];
  const answers = { ...a.answers };
  for (const q of qs) answers[q.id] = markObjective(q, answers[q.id] ?? { text: '' });
  await db.attempts.update(attemptId, { answers, status: 'answered', submittedAt: nowISO() });
  await finaliseIfGraded(attemptId);
}

export async function gradeAnswer(attemptId: string, questionId: string, patch: Partial<Answer>) {
  await db.attempts.where('id').equals(attemptId).modify((a) => {
    a.answers[questionId] = { ...(a.answers[questionId] ?? { text: '' }), ...patch };
  });
  await finaliseIfGraded(attemptId);
}

/** Once every written answer has a self-grade, compute the score and queue weak concepts for revision. */
async function finaliseIfGraded(attemptId: string) {
  const a = await db.attempts.get(attemptId);
  if (!a || a.status === 'in_progress') return;
  const qs = (await db.questions.bulkGet(a.questionIds)).filter(Boolean) as Question[];
  const { score } = scoreAttempt(qs, a.answers);
  const weak = weakConcepts(qs, a.answers);
  if (score === null) {
    await db.attempts.update(attemptId, { weakConcepts: weak, score: undefined, status: 'answered' });
    return;
  }
  await db.attempts.update(attemptId, { score, weakConcepts: weak, status: 'graded', gradedAt: a.gradedAt ?? nowISO() });
  for (const q of qs) {
    if (weak.includes(q.concept)) await queueRevisionFromQuestion(q);
  }
}

export async function upsertQuestion(q: Partial<Question> & Pick<Question, 'tech' | 'concept' | 'type' | 'prompt' | 'reference'>) {
  if (q.id) {
    await db.questions.update(q.id, q);
    return q.id;
  }
  const id = uid('q');
  await db.questions.add({ source: 'user', createdAt: nowISO(), ...q, id });
  return id;
}

export async function deleteQuestion(id: string) {
  await db.questions.delete(id);
}

// ───────── revision ─────────
export async function queueRevisionFromQuestion(q: Question) {
  const existing = await db.revision.where('questionId').equals(q.id).first();
  if (existing) {
    // already queued: bring it forward rather than duplicating
    if (existing.due > today()) await db.revision.update(existing.id, { due: today(), status: 'active' });
    return;
  }
  await addRevision({ concept: q.concept, tech: q.tech, prompt: q.prompt, answer: q.reference, questionId: q.id, origin: 'quiz' });
}

export async function addRevision(input: Pick<RevisionItem, 'concept' | 'tech' | 'prompt' | 'answer' | 'origin'> & { questionId?: string }) {
  const item: RevisionItem = { id: uid('r'), ...input, ...initialState(today()), createdAt: nowISO() };
  await db.revision.add(item);
  return item;
}

export async function gradeRevision(id: string, grade: RevisionGrade) {
  const item = await db.revision.get(id);
  if (!item) return;
  await db.revision.update(id, review(item, grade, today()));
}

export async function deleteRevision(id: string) {
  await db.revision.delete(id);
}

// ───────── notes ─────────
export async function createNote(kind: Note['kind'], init: Partial<Note> = {}): Promise<Note> {
  const now = nowISO();
  const note: Note = { id: uid('n'), kind, title: '', body: '', tags: [], pinned: false, createdAt: now, updatedAt: now, ...init };
  await db.notes.add(note);
  return note;
}

export async function updateNote(id: string, patch: Partial<Note>) {
  await db.notes.update(id, { ...patch, updatedAt: nowISO() });
}

export async function deleteNote(id: string) {
  await db.notes.delete(id);
}

export async function noteToQuestion(note: Note, tech: Tech) {
  const title = note.title || note.body.split('\n')[0].slice(0, 80);
  return upsertQuestion({
    tech, concept: title, type: 'short', prompt: `Explain in your own words: ${title}`, reference: note.body, source: 'note', noteId: note.id,
  });
}

export async function noteToRevision(note: Note, tech: Tech) {
  const title = note.title || note.body.split('\n')[0].slice(0, 80);
  return addRevision({ concept: title, tech, prompt: `Explain without looking: ${title}`, answer: note.body, origin: 'note' });
}

// ───────── stickies ─────────
export async function addSticky(color: StickyColor, x = 24, y = 24): Promise<StickyNote> {
  const s: StickyNote = { id: uid('st'), text: '', color, x, y, pinned: false, updatedAt: nowISO() };
  await db.stickies.add(s);
  return s;
}

export async function updateSticky(id: string, patch: Partial<StickyNote>) {
  await db.stickies.update(id, { ...patch, updatedAt: nowISO() });
}

export async function deleteSticky(id: string) {
  await db.stickies.delete(id);
}

// ───────── reviews ─────────
export async function saveReview(weekNumber: number, patch: Partial<WeeklyReview>) {
  const id = `w${weekNumber}`;
  const existing = await db.reviews.get(id);
  if (existing) await db.reviews.update(id, { ...patch, updatedAt: nowISO() });
  else await db.reviews.add({ id, weekNumber, learned: '', struggled: '', independent: '', improve: '', differently: '', ...patch, updatedAt: nowISO() });
}
