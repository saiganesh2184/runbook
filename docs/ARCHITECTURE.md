# Runbook — architecture

Runbook is a personal study, revision and accountability app for a 12-week move from application support into DevOps. It is built to be used every day, on a laptop and a phone, and to never lose data.

## Goals that shaped the design

| Goal | Consequence |
|---|---|
| Usable from day one, offline, on a phone | Local-first PWA. All data lives in IndexedDB; the app shell is cached by a service worker. No server is needed to use it. |
| Never lose notes or quiz answers | Every edit is written to IndexedDB as you type (debounced 400–600 ms), plus a flush on unmount. `navigator.storage.persist()` is requested. JSON backup and restore is built in and transactional. |
| No fake progress | Nothing is completed automatically. Only running timer time counts as focus. Skill evidence is shown per signal with sample sizes; there is no single "proficiency %". |
| Fast | Two daily pages ship in the main chunk (~28 kB gzip of app code); every other page, Markdown and charts are lazy chunks. Queries are indexed ranges for one day or week, never "load all history". |
| Room to grow into a full-stack system | The data model mirrors a relational schema 1:1 and every write goes through one module (`src/db/actions.ts`), which is where a sync layer will hook in. |

## Current shape (phase 2: MVP)

```mermaid
flowchart LR
  UI[React pages] -->|useLiveQuery| DB[(IndexedDB via Dexie)]
  UI -->|writes| ACT[db/actions.ts]
  ACT --> DB
  ACT --> LIB[lib: srs, schedule, quiz, stats, evidence]
  SW[Service worker] -.caches app shell.-> UI
  REM[Reminder engine, 1/min] --> DB
  REM --> NOTIF[In-app bell + browser notifications]
```

- **`src/lib`** — pure, unit-tested logic with no I/O: spaced repetition (`srs.ts`), catch-up planning (`schedule.ts`), quiz building and scoring (`quiz.ts`), streaks (`stats.ts`), per-technology evidence (`evidence.ts`).
- **`src/db`** — schema (`db.ts`), types, the only write path (`actions.ts`), seeding, backup, roadmap import/export.
- **`src/state`** — React glue: focus timer, reminders, toasts, live queries.
- **`src/pages`**, **`src/components`** — UI.

### Key algorithms

**Spaced repetition (`lib/srs.ts`).** SM-2 variant. New items follow a 1 → 3 → 7 → 14 → 30 day ladder, scaled by a per-item ease factor (default 2.5, floor 1.3). *Again* resets to one day and counts a lapse; *Hard* lowers ease; *Easy* skips a step. Reaching a 30-day interval marks an item mastered (it still returns, rarely). The due queue is sorted by `overdue days + 2 × lapses + low-ease bonus`, so repeatedly missed concepts come first.

**Catch-up planning (`lib/schedule.ts`).** Missed tasks are placed earliest-first by priority into the next 7 days, never on rest days, and never pushing a day past 115% of its normal capacity. If more than three days of work were missed it becomes a *recovery* plan: a 14-day horizon, and low-priority tasks are deferred up front. Anything that does not fit is listed as deferred rather than piled onto one day. The user sees every move before applying.

**Daily quiz (`lib/quiz.ts`).** Up to two due revision questions first, then questions for the technologies completed today, avoiding questions asked in the last three days, with a deliberate mix of kinds (MCQ, command, scenario, written). Seeded PRNG so the same day gives the same quiz. MCQ is auto-scored; written answers are self-graded *missed / partial / solid* against a reference answer. Wrong, partial or flagged answers go to revision.

**Focus timer (`state/timer.tsx`).** Stores banked seconds plus the start of the current run, so pauses and idle tabs never count, a refresh restores the exact state, and a session left running while the browser was closed is capped at its planned length.

## Data model

IndexedDB stores today; the same entities become PostgreSQL tables in phase 3.

| Entity | Purpose | Indexed on |
|---|---|---|
| `Week` | Roadmap week: dates, objectives, deliverable, planned hours, gate rule | `number` |
| `Task` | A scheduled unit of study. Keeps `originalDate` so rescheduling preserves history | `date`, `[date+order]`, `weekId`, `status`, `tech` |
| `StudySession` | Focused seconds for one timer run, linked to a task | `date`, `taskId` |
| `Question` | Bank entry: type, concept, prompt, reference, options | `tech`, `concept`, `type` |
| `QuizAttempt` | One quiz: question ids, answers, score, weak concepts, active time | `date`, `status`, `startedAt` |
| `RevisionItem` | Spaced-repetition card with full review history | `due`, `status`, `tech`, `questionId` |
| `Note` | Quick or technical (Markdown) note with tags | `kind`, `tech`, `updatedAt`, `*tags` |
| `StickyNote` | Board note with position and colour | — |
| `WeeklyReview` | Five-question reflection per week | `weekNumber` |
| `SkillRating` | Self-assessed R/E/G/I level plus written evidence | — |
| `Settings`, `AppNotification` | Preferences; reminder log (dedupe key `[kind+date]`) | |

Editing the roadmap never rewrites the past: importing a new plan only replaces future, untouched plan tasks.

### Planned PostgreSQL schema (phase 3)

```sql
create table weeks      (id text primary key, user_id uuid not null, number int not null, title text not null,
                         start_date date not null, end_date date not null, objectives jsonb not null default '[]',
                         deliverable text, planned_hours numeric(4,1), gate text, updated_at timestamptz not null,
                         unique (user_id, number));
create table tasks      (id text primary key, user_id uuid not null, week_id text references weeks(id),
                         date date not null, original_date date not null, ord int not null, title text not null,
                         tech text not null, type text not null, est_minutes int not null check (est_minutes between 1 and 600),
                         priority text not null, status text not null, skip_reason text, source text not null,
                         completed_at timestamptz, updated_at timestamptz not null, deleted_at timestamptz);
create index tasks_user_date on tasks (user_id, date, ord);
create table study_sessions (id text primary key, user_id uuid not null, task_id text references tasks(id) on delete set null,
                         date date not null, started_at timestamptz not null, ended_at timestamptz not null,
                         focused_seconds int not null check (focused_seconds >= 0), planned_seconds int not null, completed boolean not null);
create index sessions_user_date on study_sessions (user_id, date);
-- questions, quiz_attempts (answers jsonb), revision_items (history jsonb), notes (tsvector index for search),
-- sticky_notes, weekly_reviews, skill_ratings follow the same pattern: user_id, updated_at, soft delete.
```

## Roadmap to the full-stack version

| Phase | Scope | Status |
|---|---|---|
| 1 | Architecture, data model, seeded roadmap from the mentor plan | Done |
| 2 | MVP: overview, today, roadmap, timer, quiz lab, revision, notes, sticky board, analytics, reminders, backup | Done |
| 3 | Projects, troubleshooting arena, interview prep, adaptive planner, GitHub (read-only public API), Spring Boot + PostgreSQL sync | Next |
| 4 | Security review, Docker Compose for the full stack, AWS deployment, performance budget in CI | Later |

**Sync design (phase 3).** A Spring Boot modular monolith (`auth`, `sync`, `roadmap`, `quiz` modules) with Flyway migrations. The client keeps an outbox of changes written by `actions.ts`; `POST /api/sync` pushes changes since a cursor and pulls server changes. Conflicts resolve per record by `updatedAt` (last writer wins), which is sufficient for a single user on two devices. Deletes become tombstones.

## Decisions and trade-offs

- **IndexedDB first, server later.** The user's real constraint is daily use on two devices with no hosting budget. A static PWA on GitHub Pages costs nothing and works offline. The cost is no automatic cross-device sync until phase 3; backup files bridge the gap.
- **Hash routing.** Works on any static host with no rewrite rules.
- **Self-grading instead of keyword matching.** Keyword matching rewards vocabulary rather than understanding. An optional AI second opinion is planned, but will never be required or be the score.
- **No component library.** A small set of primitives (`components/ui.tsx`) keeps the bundle small and the look consistent.
- **Reminders only while open.** Browsers cannot schedule notifications for a closed app without a push server. Reminders fire at most once a day, inside a three-hour window after their time, only when still relevant, and never in quiet hours.
