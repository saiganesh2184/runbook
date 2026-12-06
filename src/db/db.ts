import Dexie, { type EntityTable } from 'dexie';
import type {
  AppNotification, Note, Question, QuizAttempt, RevisionItem, Settings, SkillRating, StickyNote,
  StudySession, Task, Week, WeeklyReview,
} from './types';

/**
 * Local-first storage (IndexedDB via Dexie).
 * Index strings list only the fields queries filter or sort on; everything else is stored
 * but not indexed, which keeps writes cheap. Compound indexes such as [date+order] let
 * "today's tasks in order" be a single indexed range read instead of a full scan.
 */
export class RunbookDB extends Dexie {
  weeks!: EntityTable<Week, 'id'>;
  tasks!: EntityTable<Task, 'id'>;
  sessions!: EntityTable<StudySession, 'id'>;
  questions!: EntityTable<Question, 'id'>;
  attempts!: EntityTable<QuizAttempt, 'id'>;
  revision!: EntityTable<RevisionItem, 'id'>;
  notes!: EntityTable<Note, 'id'>;
  stickies!: EntityTable<StickyNote, 'id'>;
  reviews!: EntityTable<WeeklyReview, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  notifications!: EntityTable<AppNotification, 'id'>;
  skills!: EntityTable<SkillRating, 'id'>;

  constructor(name = 'runbook') {
    super(name);
    this.version(1).stores({
      weeks: 'id, number',
      tasks: 'id, date, [date+order], weekId, status, tech, projectId',
      sessions: 'id, date, taskId, startedAt',
      questions: 'id, tech, concept, type, noteId',
      attempts: 'id, date, status, startedAt',
      revision: 'id, due, status, tech, concept, questionId',
      // booleans (pinned, read) are not valid IndexedDB keys, so they are filtered, not indexed
      notes: 'id, kind, tech, updatedAt, *tags',
      stickies: 'id',
      reviews: 'id, weekNumber',
      settings: 'id',
      notifications: 'id, [kind+date], createdAt',
      skills: 'id',
    });
  }
}

export const db = new RunbookDB();

export const ALL_TABLES = [
  'weeks', 'tasks', 'sessions', 'questions', 'attempts', 'revision', 'notes', 'stickies',
  'reviews', 'settings', 'notifications', 'skills',
] as const;
export type TableName = (typeof ALL_TABLES)[number];
