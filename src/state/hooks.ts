import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '@/db/db';
import type { Settings, Week } from '@/db/types';
import { DEFAULT_SETTINGS } from '@/db/seed';
import { today } from '@/lib/dates';

export function useSettings(): Settings {
  return useLiveQuery(() => db.settings.get('app'), []) ?? DEFAULT_SETTINGS;
}

export async function saveSettings(patch: Partial<Settings>) {
  await db.settings.update('app', patch);
}

/** The roadmap week containing a date (or null before/after the plan). */
export function useWeekFor(date: string): Week | null | undefined {
  return useLiveQuery(
    async () => (await db.weeks.filter((w) => w.startDate <= date && w.endDate >= date).first()) ?? null,
    [date],
  );
}

/** Re-renders when the local date changes (app left open overnight). */
export function useToday(): string {
  const [d, setD] = useState(today());
  useEffect(() => {
    const id = setInterval(() => {
      const t = today();
      setD((prev) => (prev === t ? prev : t));
    }, 60_000);
    return () => clearInterval(id);
  }, []);
  return d;
}

export function useDebounced<T>(value: T, ms = 200): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export type Theme = 'light' | 'dark' | 'system';

export function getTheme(): Theme {
  return (localStorage.getItem('runbook.theme') as Theme) || 'system';
}

export function applyTheme(t: Theme) {
  localStorage.setItem('runbook.theme', t);
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1012' : '#fbfbfa');
}
