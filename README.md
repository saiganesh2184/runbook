# Runbook

**Build skills. Prove knowledge. Track growth.**

A local-first study, revision and accountability app for a 12-week transition from application support into DevOps. It turns a mentor's plan into a daily schedule, checks what was learned with quizzes, brings weak concepts back with spaced repetition, and reports evidence rather than activity.

## What it does

- **Overview** — one screen that answers "what should I do today?": next task, planned vs focused time, streak (rest days excluded), revision due, today's quiz, the week's deliverable.
- **Today** — tasks with start / pause / complete / skip-with-reason / reschedule / reorder; a focus timer linked to the task; a catch-up plan for missed work that never overloads a day or touches rest days.
- **Roadmap** — 12 editable weeks (objectives, deliverable, planned hours, reduced-scope gates) and their days. JSON import and export; importing never rewrites past or completed work.
- **Quiz lab** — daily quiz built from what you completed, with MCQ, command, scenario, troubleshooting, architecture, descriptive and interview questions. Answers save as you type. MCQ is auto-scored; written answers are self-graded against a reference. History shows score, weak concepts, time and change since the last comparable quiz. Editable question bank.
- **Revision centre** — spaced repetition (1, 3, 7, 14, 30 days, adjusted by performance). Due, upcoming, struggling and mastered views. Flashcard recall, write-it-first mode, MCQ cards.
- **Notes** — quick capture with #tags, technical notes in Markdown with syntax highlighting, a sticky board with saved positions. Convert a note into a quiz question or a revision item; pin to the overview.
- **Analytics** — weekly report (consistency, planned vs focused hours, completed and missed work, weak concepts, recommended priorities), per-technology skill evidence with a knowledge-gap detector, and a weekly reflection.
- **Reminders** — morning plan, study block, end-of-day quiz, revision, weekly review, missed tasks. In-app and browser notifications, quiet hours, at most once a day each.
- **Everything else** — light and dark themes, works on a phone (installable PWA, offline), Ctrl+K command menu, `G` + key navigation, JSON backup and restore.

## Run it locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev          # http://localhost:5173
```

Other commands:

```bash
npm test             # unit and integration tests (Vitest)
npm run test:e2e     # browser tests (Playwright, uses installed Microsoft Edge)
npm run build        # type-check and production build into dist/
npm run preview      # serve the production build
```

Run with Docker:

```bash
docker build -t runbook .
docker run --rm -p 8080:8080 runbook   # http://localhost:8080 (nginx runs as non-root)
```

## Use it on a phone

The app is deployed to GitHub Pages by `.github/workflows/deploy.yml`. Open the URL on the phone and choose **Add to Home screen** (Android: Chrome menu → *Install app*; iPhone: Safari share → *Add to Home Screen*). It then opens full-screen and works offline.

Data stays on each device. To move it between laptop and phone, use **Settings → Download backup** on one and **Restore from file** on the other. Automatic sync is planned (see the architecture doc).

## Tech

React 19, TypeScript, Vite, Tailwind CSS 4, Dexie (IndexedDB), React Router, Recharts, react-markdown with highlight.js, vite-plugin-pwa (Workbox). Tests use Vitest with fake-indexeddb and Playwright.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design, data model, algorithms and the roadmap to the Spring Boot + PostgreSQL version.

## Project layout

```
src/
  lib/          pure logic: spaced repetition, catch-up planning, quiz, streaks, evidence (unit-tested)
  db/           IndexedDB schema, the single write path (actions.ts), seeding, backup, roadmap import
  data/         starter roadmap and question bank
  state/        timer, reminders, toasts, live queries
  components/   layout, task row, command palette, UI primitives
  pages/        one file per screen
e2e/            Playwright tests (desktop and mobile)
docs/           architecture
```

## Status

| Module | Status |
|---|---|
| Overview, Today, Roadmap, Focus timer, Quiz lab, Revision, Notes, Sticky board, Analytics, Reminders, Backup | Built and tested |
| Projects, Troubleshooting arena, Interview prep, GitHub integration, backend sync | Planned (phase 3), marked "soon" in the app |
