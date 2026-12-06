import { useEffect } from 'react';
import { db } from '@/db/db';
import type { AppNotification, ReminderKind, Settings } from '@/db/types';
import { hmToMinutes, inQuietHours, nowISO, today, weekday } from '@/lib/dates';
import { isRestDay } from '@/lib/schedule';
import { uid } from '@/lib/id';

/**
 * Reminder engine. Runs only while the app is open (a browser tab or the installed PWA).
 *
 * Each reminder fires at most once per day, only inside a three-hour window after its time
 * (so opening the app at night does not replay the morning ones), never in quiet hours,
 * never on rest days except the weekly review, and only when its condition is actually true —
 * no quiz reminder if you studied nothing, no revision reminder if nothing is due.
 */
const WINDOW_MIN = 180;

const COPY: Record<ReminderKind, { title: string; link: string }> = {
  morning: { title: "Today's plan is ready", link: '/today' },
  study: { title: 'Study block', link: '/today' },
  quiz: { title: 'End-of-day quiz', link: '/quiz' },
  revision: { title: 'Revision due', link: '/revision' },
  weekly: { title: 'Weekly review', link: '/analytics' },
  missed: { title: 'Missed tasks', link: '/today' },
};

async function condition(kind: ReminderKind, s: Settings, d: string): Promise<string | null> {
  const rest = isRestDay(d, s);
  switch (kind) {
    case 'morning': {
      if (rest) return null;
      const n = await db.tasks.where('date').equals(d).filter((t) => t.status === 'todo').count();
      return n ? `${n} task${n > 1 ? 's' : ''} planned for today.` : null;
    }
    case 'study': {
      if (rest) return null;
      const n = await db.sessions.where('date').equals(d).count();
      return n ? null : 'No focus session yet today. Start with the first task.';
    }
    case 'quiz': {
      const done = await db.tasks.where('date').equals(d).filter((t) => t.status === 'done').count();
      if (!done) return null;
      const attempted = await db.attempts.where('date').equals(d).count();
      return attempted ? null : `You completed ${done} task${done > 1 ? 's' : ''}. Lock it in with a short quiz.`;
    }
    case 'revision': {
      const n = await db.revision.where('due').belowOrEqual(d).count();
      return n ? `${n} concept${n > 1 ? 's' : ''} due for revision.` : null;
    }
    case 'weekly': {
      if (weekday(d) !== s.studyDay) return null;
      const w = await db.weeks.filter((x) => x.startDate <= d && x.endDate >= d).first();
      if (!w) return null;
      const r = await db.reviews.get(`w${w.number}`);
      return r?.learned ? null : `Write the week ${w.number} reflection while it is fresh.`;
    }
    case 'missed': {
      if (rest) return null;
      const n = await db.tasks.where('date').below(d).filter((t) => t.status === 'todo' || t.status === 'in_progress').count();
      return n ? `${n} earlier task${n > 1 ? 's are' : ' is'} still open. Review the catch-up plan.` : null;
    }
  }
}

export async function runReminders(now = new Date()): Promise<AppNotification[]> {
  const s = await db.settings.get('app');
  if (!s) return [];
  const d = today();
  if (inQuietHours(now, s.quietStart, s.quietEnd)) return [];
  const cur = now.getHours() * 60 + now.getMinutes();
  const created: AppNotification[] = [];
  for (const r of s.reminders) {
    if (!r.enabled) continue;
    const t = hmToMinutes(r.time);
    if (cur < t || cur > t + WINDOW_MIN) continue;
    if (await db.notifications.where('[kind+date]').equals([r.kind, d]).count()) continue;
    const body = await condition(r.kind, s, d);
    if (!body) continue;
    const n: AppNotification = { id: uid('nt'), kind: r.kind, title: COPY[r.kind].title, body, link: COPY[r.kind].link, date: d, createdAt: nowISO(), read: false };
    await db.notifications.add(n);
    created.push(n);
    if (s.browserNotifications) showBrowserNotification(n);
  }
  return created;
}

function showBrowserNotification(n: AppNotification) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const note = new Notification(n.title, { body: n.body, tag: `runbook-${n.kind}`, icon: `${import.meta.env.BASE_URL}icon.svg` });
    note.onclick = () => { window.focus(); if (n.link) location.hash = `#${n.link}`; };
  } catch { /* ignore */ }
}

export function useReminderEngine() {
  useEffect(() => {
    const tick = () => { void runReminders(); };
    const first = setTimeout(tick, 3000); // let the first paint finish
    const id = setInterval(tick, 60_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, []);
}
