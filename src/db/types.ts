// Domain types. These mirror the future PostgreSQL schema (see docs/ARCHITECTURE.md)
// so that sync can map one row to one record without reshaping.

export type ISODate = string; // 'YYYY-MM-DD' in the user's local time zone
export type ISODateTime = string; // full ISO timestamp

export const TECHS = [
  'Linux', 'Networking', 'Bash', 'Git', 'Python', 'Docker', 'Compose', 'GitHub Actions',
  'Kubernetes', 'AWS', 'Terraform', 'Ansible', 'Jenkins', 'Monitoring', 'Security',
  'Troubleshooting', 'Projects', 'Career', 'General',
] as const;
export type Tech = (typeof TECHS)[number];

export const TASK_TYPES = [
  'concept', 'hands-on', 'assignment', 'troubleshooting', 'project', 'revision', 'interview',
] as const;
export type TaskType = (typeof TASK_TYPES)[number];
export const TASK_TYPE_LABEL: Record<TaskType, string> = {
  concept: 'Concept',
  'hands-on': 'Hands-on',
  assignment: 'Independent assignment',
  troubleshooting: 'Troubleshooting',
  project: 'Project',
  revision: 'Revision',
  interview: 'Interview prep',
};

export type Priority = 'high' | 'medium' | 'low';
export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'skipped';

export interface Week {
  id: string;
  number: number;
  title: string;
  startDate: ISODate;
  endDate: ISODate;
  objectives: string[];
  techs: Tech[];
  deliverable: string;
  plannedHours: number;
  gate?: string; // reduced-scope rule if behind at this week
  selfAssessment?: string;
}

export interface Task {
  id: string;
  weekId: string | null;
  date: ISODate; // scheduled day
  originalDate: ISODate; // first scheduled day; kept so history survives rescheduling
  order: number;
  title: string;
  tech: Tech;
  type: TaskType;
  description: string;
  objective: string;
  estMinutes: number;
  priority: Priority;
  status: TaskStatus;
  skipReason?: string;
  source: 'plan' | 'personal' | 'recovery';
  projectId?: string;
  noteIds: string[];
  completedAt?: ISODateTime;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface StudySession {
  id: string;
  taskId: string | null;
  date: ISODate;
  startedAt: ISODateTime;
  endedAt: ISODateTime;
  focusedSeconds: number; // only time the timer was running, pauses excluded
  plannedSeconds: number;
  completed: boolean; // false = interrupted before the planned length
}

export const QUESTION_TYPES = [
  'mcq', 'short', 'long', 'command', 'scenario', 'troubleshooting', 'architecture', 'interview',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  mcq: 'Multiple choice',
  short: 'Short answer',
  long: 'Descriptive',
  command: 'Command',
  scenario: 'Scenario',
  troubleshooting: 'Troubleshooting',
  architecture: 'Architecture',
  interview: 'Interview',
};

export interface Question {
  id: string;
  tech: Tech;
  concept: string; // the single idea this question tests; used by revision
  type: QuestionType;
  prompt: string;
  options?: string[]; // mcq only
  correctIndex?: number; // mcq only
  reference: string; // model answer
  explanation?: string;
  source: 'seed' | 'user' | 'note';
  noteId?: string;
  createdAt: ISODateTime;
}

/** Self-assessment for written answers: 0 missed, 1 partial, 2 solid. */
export type SelfGrade = 0 | 1 | 2;

export interface Answer {
  text: string;
  choice?: number;
  correct?: boolean; // mcq, computed
  selfGrade?: SelfGrade; // written types, set by the user after seeing the reference
  weak?: boolean; // user flagged concept as weak
}

export interface QuizAttempt {
  id: string;
  date: ISODate;
  title: string;
  techs: Tech[];
  questionIds: string[];
  answers: Record<string, Answer>;
  status: 'in_progress' | 'answered' | 'graded';
  startedAt: ISODateTime;
  submittedAt?: ISODateTime;
  gradedAt?: ISODateTime;
  activeSeconds: number;
  score?: number; // 0..100
  weakConcepts: string[];
}

export type RevisionGrade = 0 | 1 | 2 | 3; // again, hard, good, easy

export interface RevisionItem {
  id: string;
  concept: string;
  tech: Tech;
  prompt: string; // what to explain / recall
  answer: string; // reference
  questionId?: string;
  origin: 'quiz' | 'manual' | 'note' | 'troubleshooting';
  step: number; // index into the base ladder
  intervalDays: number;
  ease: number;
  due: ISODate;
  reps: number;
  lapses: number;
  status: 'active' | 'mastered';
  history: { date: ISODate; grade: RevisionGrade }[];
  createdAt: ISODateTime;
}

export interface Note {
  id: string;
  kind: 'quick' | 'tech';
  title: string;
  body: string; // markdown
  tech?: Tech;
  tags: string[];
  pinned: boolean;
  projectId?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export const STICKY_COLORS = ['sand', 'sage', 'sky', 'rose', 'stone'] as const;
export type StickyColor = (typeof STICKY_COLORS)[number];

export interface StickyNote {
  id: string;
  text: string;
  color: StickyColor;
  x: number;
  y: number;
  pinned: boolean; // shown on the overview
  updatedAt: ISODateTime;
}

export interface WeeklyReview {
  id: string; // `w${number}`
  weekNumber: number;
  learned: string;
  struggled: string;
  independent: string;
  improve: string;
  differently: string;
  updatedAt: ISODateTime;
}

/** Mentor-plan levels: Recognise, Explain, Guided, Independent. */
export type SkillLevel = 'R' | 'E' | 'G' | 'I';
export const SKILL_LEVEL_LABEL: Record<SkillLevel, string> = {
  R: 'Recognise it', E: 'Can explain it', G: 'Implement with guidance', I: 'Implement and troubleshoot independently',
};

export interface SkillRating {
  id: Tech;
  level: SkillLevel;
  evidence: string; // what you did that justifies the level
  updatedAt: ISODateTime;
}

export type ReminderKind = 'morning' | 'study' | 'quiz' | 'revision' | 'weekly' | 'missed';

export interface ReminderSetting {
  kind: ReminderKind;
  enabled: boolean;
  time: string; // 'HH:MM'
}

export interface Settings {
  id: 'app';
  name: string;
  planStart: ISODate;
  restDays: number[]; // 0 = Sunday
  weekdayMinutes: number;
  studyDayMinutes: number; // the long weekend study day
  studyDay: number; // weekday index of the long day
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
  reminders: ReminderSetting[];
  browserNotifications: boolean;
  quietStart: string;
  quietEnd: string;
  lastBackupAt?: ISODateTime;
  seededVersion: number;
}

export interface AppNotification {
  id: string;
  kind: ReminderKind | 'system';
  title: string;
  body: string;
  link?: string;
  date: ISODate; // de-duplication key with kind
  createdAt: ISODateTime;
  read: boolean;
}
