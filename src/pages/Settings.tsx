import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, Upload } from 'lucide-react';
import { db } from '@/db/db';
import type { ReminderKind, Settings as S } from '@/db/types';
import { downloadBackup, importAll } from '@/db/backup';
import { requestPersistentStorage } from '@/db/seed';
import { addDays, diffDays } from '@/lib/dates';
import { applyTheme, getTheme, saveSettings, useSettings, type Theme } from '@/state/hooks';
import { useToast } from '@/state/toast';
import { Badge, Button, Input, Kbd, PageHeader, Panel, Section, Select, Tabs } from '@/components/ui';
import { NAV } from '@/components/nav';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const REMINDER_LABEL: Record<ReminderKind, string> = {
  morning: "Morning: view today's syllabus",
  study: 'Study block hasn\'t started',
  quiz: 'End-of-day quiz',
  revision: 'Revision due',
  weekly: 'Weekly reflection (study day)',
  missed: 'Missed tasks',
};

export default function Settings() {
  const s = useSettings();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" />
      <div className="space-y-10">
        <Profile s={s} />
        <Study s={s} />
        <Reminders s={s} />
        <Appearance />
        <Data s={s} />
        <Integrations />
        <Shortcuts />
      </div>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 border-b border-line px-4 py-3 last:border-0 sm:grid-cols-[220px_1fr] sm:items-center">
      <div><div className="text-[13.5px]">{label}</div>{hint && <div className="text-[12px] text-faint">{hint}</div>}</div>
      <div>{children}</div>
    </div>
  );
}

function Profile({ s }: { s: S }) {
  const [name, setName] = useState(s.name);
  const [start, setStart] = useState(s.planStart);
  const toast = useToast();
  useEffect(() => { setName(s.name); setStart(s.planStart); }, [s.name, s.planStart]);

  const shiftPlan = async () => {
    const delta = diffDays(start, s.planStart);
    if (!delta) return;
    if (!confirm(`Move the plan ${delta > 0 ? 'later' : 'earlier'} by ${Math.abs(delta)} day(s)? Weeks and untouched plan tasks move. Completed and skipped tasks keep their dates.`)) return;
    await db.transaction('rw', [db.weeks, db.tasks, db.settings], async () => {
      for (const w of await db.weeks.toArray()) await db.weeks.update(w.id, { startDate: addDays(w.startDate, delta), endDate: addDays(w.endDate, delta) });
      await db.tasks.filter((t) => t.source === 'plan' && t.status === 'todo').modify((t) => { t.date = addDays(t.date, delta); t.originalDate = addDays(t.originalDate, delta); });
      await db.settings.update('app', { planStart: start });
    });
    toast('Plan moved.');
  };

  return (
    <Section title="Profile and plan">
      <Panel>
        <Row label="Your name" hint="Used in the greeting">
          <Input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => void saveSettings({ name: name.trim() || 'there' })} className="max-w-xs" />
        </Row>
        <Row label="Plan start" hint="Monday of week 1">
          <div className="flex gap-2">
            <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="max-w-[180px]" />
            <Button disabled={start === s.planStart} onClick={() => void shiftPlan()}>Move plan</Button>
          </div>
        </Row>
      </Panel>
    </Section>
  );
}

function Study({ s }: { s: S }) {
  const num = (k: keyof S, min: number, max: number) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = Number(e.target.value);
    if (v >= min && v <= max) void saveSettings({ [k]: v } as Partial<S>);
  };
  return (
    <Section title="Study time and focus timer">
      <Panel>
        <Row label="Rest days" hint="Never scheduled, never break the streak">
          <div className="flex flex-wrap gap-1">
            {DAYS.map((d, i) => {
              const on = s.restDays.includes(i);
              return <button key={d} onClick={() => void saveSettings({ restDays: on ? s.restDays.filter((x) => x !== i) : [...s.restDays, i] })}
                className={`h-7 w-11 rounded-md border text-[12.5px] ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:bg-hover'}`}>{d}</button>;
            })}
          </div>
        </Row>
        <Row label="Weekday study time" hint="Minutes, used by catch-up planning">
          <Input type="number" min={15} max={600} step={15} defaultValue={s.weekdayMinutes} key={`wd${s.weekdayMinutes}`} onChange={num('weekdayMinutes', 15, 600)} className="max-w-[120px]" />
        </Row>
        <Row label="Long study day">
          <div className="flex gap-2">
            <Select value={s.studyDay} onChange={(e) => void saveSettings({ studyDay: Number(e.target.value) })} className="max-w-[120px]">
              {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </Select>
            <Input type="number" min={30} max={720} step={15} defaultValue={s.studyDayMinutes} key={`sd${s.studyDayMinutes}`} onChange={num('studyDayMinutes', 30, 720)} className="max-w-[120px]" />
            <span className="self-center text-[12.5px] text-muted">min</span>
          </div>
        </Row>
        <Row label="Focus block" hint="Minutes">
          <Input type="number" min={10} max={180} defaultValue={s.focusMinutes} key={`f${s.focusMinutes}`} onChange={num('focusMinutes', 10, 180)} className="max-w-[120px]" />
        </Row>
        <Row label="Breaks" hint="Short / long, minutes">
          <div className="flex gap-2">
            <Input type="number" min={1} max={60} defaultValue={s.shortBreakMinutes} key={`sb${s.shortBreakMinutes}`} onChange={num('shortBreakMinutes', 1, 60)} className="max-w-[90px]" />
            <Input type="number" min={1} max={90} defaultValue={s.longBreakMinutes} key={`lb${s.longBreakMinutes}`} onChange={num('longBreakMinutes', 1, 90)} className="max-w-[90px]" />
          </div>
        </Row>
        <Row label="Long break after" hint="Focus blocks">
          <Input type="number" min={2} max={8} defaultValue={s.sessionsBeforeLongBreak} key={`n${s.sessionsBeforeLongBreak}`} onChange={num('sessionsBeforeLongBreak', 2, 8)} className="max-w-[90px]" />
        </Row>
      </Panel>
    </Section>
  );
}

function Reminders({ s }: { s: S }) {
  const toast = useToast();
  const supported = typeof Notification !== 'undefined';
  const [perm, setPerm] = useState(supported ? Notification.permission : 'denied');
  const set = (kind: ReminderKind, patch: Partial<{ enabled: boolean; time: string }>) =>
    void saveSettings({ reminders: s.reminders.map((r) => (r.kind === kind ? { ...r, ...patch } : r)) });

  const enableBrowser = async () => {
    if (!supported) return toast('This browser does not support notifications.', { tone: 'error' });
    const p = await Notification.requestPermission();
    setPerm(p);
    if (p === 'granted') { await saveSettings({ browserNotifications: true }); new Notification('Runbook', { body: 'Notifications are on.' }); }
    else toast('Permission was not granted. You can change it in the browser\'s site settings.', { tone: 'error' });
  };

  return (
    <Section title="Reminders">
      <p className="mb-3 text-[12.5px] text-muted">Each reminder fires at most once a day, only within three hours of its time, only if it is still relevant, and never in quiet hours. Reminders run while Runbook is open in a tab or installed as an app.</p>
      <Panel>
        {s.reminders.map((r) => (
          <Row key={r.kind} label={REMINDER_LABEL[r.kind]}>
            <div className="flex items-center gap-3">
              <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={r.enabled} onChange={(e) => set(r.kind, { enabled: e.target.checked })} aria-label={`Enable ${REMINDER_LABEL[r.kind]}`} />
              <Input type="time" value={r.time} disabled={!r.enabled} onChange={(e) => set(r.kind, { time: e.target.value })} className="max-w-[130px]" />
            </div>
          </Row>
        ))}
        <Row label="Quiet hours">
          <div className="flex items-center gap-2">
            <Input type="time" value={s.quietStart} onChange={(e) => void saveSettings({ quietStart: e.target.value })} className="max-w-[130px]" />
            <span className="text-muted">to</span>
            <Input type="time" value={s.quietEnd} onChange={(e) => void saveSettings({ quietEnd: e.target.value })} className="max-w-[130px]" />
          </div>
        </Row>
        <Row label="Browser notifications" hint="Otherwise reminders appear in the bell only">
          {perm === 'granted' ? (
            <div className="flex items-center gap-3">
              <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={s.browserNotifications} onChange={(e) => void saveSettings({ browserNotifications: e.target.checked })} aria-label="Browser notifications" />
              <Button size="sm" onClick={() => new Notification('Runbook test', { body: 'This is how reminders will look.' })}>Send test</Button>
            </div>
          ) : perm === 'denied' ? <span className="text-[12.5px] text-muted">Blocked in this browser. Allow notifications for this site in browser settings.</span>
            : <Button size="sm" onClick={() => void enableBrowser()}>Allow notifications</Button>}
        </Row>
      </Panel>
    </Section>
  );
}

function Appearance() {
  const [theme, setTheme] = useState<Theme>(getTheme());
  return (
    <Section title="Appearance">
      <Panel>
        <Row label="Theme">
          <Tabs value={theme} onChange={(t) => { setTheme(t); applyTheme(t); }} items={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} />
        </Row>
      </Panel>
    </Section>
  );
}

function Data({ s }: { s: S }) {
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<string>('');
  const counts = useLiveQuery(async () => ({
    tasks: await db.tasks.count(), notes: await db.notes.count(), attempts: await db.attempts.count(), sessions: await db.sessions.count(), revision: await db.revision.count(),
  }), []);

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted);
    void navigator.storage?.estimate?.().then((e) => setUsage(e.usage ? `${(e.usage / 1024 / 1024).toFixed(1)} MB used` : ''));
  }, []);

  const restore = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (!confirm('Restore this backup? All current data on this device is replaced. Download a backup first if unsure.')) return;
      const r = await importAll(data);
      toast(`Restored ${r.rows} records.`);
    } catch (e) {
      toast(`Restore failed, nothing was changed: ${(e as Error).message}`, { tone: 'error' });
    }
  };

  const daysSince = s.lastBackupAt ? Math.floor((Date.now() - new Date(s.lastBackupAt).getTime()) / 86_400_000) : null;

  return (
    <Section title="Data and backup">
      <p className="mb-3 text-[12.5px] text-muted">Your data lives in this browser on this device (IndexedDB). Nothing is sent anywhere. Download a backup regularly and keep it somewhere safe, such as a personal cloud folder; use it to move data between laptop and phone until sync arrives.</p>
      <Panel>
        <Row label="Backup" hint={daysSince == null ? 'Never backed up' : daysSince === 0 ? 'Last backup today' : `Last backup ${daysSince} day(s) ago`}>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => void downloadBackup().then(() => toast('Backup downloaded.'))}><Download size={14} /> Download backup</Button>
            <Button onClick={() => file.current?.click()}><Upload size={14} /> Restore from file</Button>
            <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void restore(f); e.target.value = ''; }} />
          </div>
        </Row>
        <Row label="Persistent storage" hint="Protects data from browser clean-up">
          {persisted ? <Badge tone="accent">Granted</Badge> : (
            <div className="flex items-center gap-2"><Badge tone="warn">Not granted</Badge>
              <Button size="sm" onClick={() => void requestPersistentStorage().then((ok) => { setPersisted(ok); if (!ok) toast('The browser declined. Installing Runbook as an app usually allows it.', { tone: 'error' }); })}>Request</Button></div>
          )}
        </Row>
        <Row label="Stored">
          <span className="text-[13px] text-muted tabular">{counts ? `${counts.tasks} tasks · ${counts.notes} notes · ${counts.attempts} quizzes · ${counts.sessions} sessions · ${counts.revision} revision items` : '…'}{usage && ` · ${usage}`}</span>
        </Row>
        <Row label="Reset everything" hint="Deletes all data on this device">
          <Button variant="danger" onClick={async () => {
            const typed = prompt('This deletes every task, note, quiz and session on this device. Type DELETE to confirm.');
            if (typed !== 'DELETE') return;
            await db.delete();
            localStorage.removeItem('runbook.timer');
            location.reload();
          }}>Reset…</Button>
        </Row>
      </Panel>
    </Section>
  );
}

function Integrations() {
  const items = [
    { name: 'Cross-device sync', status: 'Planned · phase 3', body: 'Spring Boot + PostgreSQL backend. Each record already has an id and updatedAt, so sync can merge by record. Until then, use backup files.' },
    { name: 'AI answer feedback', status: 'Planned · optional', body: 'Optional second opinion on written answers using your own API key. The app will always work without it, and your self-grade stays the score.' },
    { name: 'GitHub', status: 'Planned · phase 3', body: 'Read-only public data for your project repositories (commits, pull requests, releases). No data will be shown until it is connected.' },
  ];
  return (
    <Section title="Integrations">
      <Panel>
        {items.map((i) => (
          <Row key={i.name} label={i.name}>
            <div><Badge>{i.status}</Badge><p className="mt-1 text-[12.5px] text-muted">{i.body}</p></div>
          </Row>
        ))}
      </Panel>
    </Section>
  );
}

function Shortcuts() {
  return (
    <Section title="Keyboard shortcuts">
      <Panel className="p-4">
        <ul className="grid gap-y-1.5 text-[13px] sm:grid-cols-2">
          <li className="flex items-center gap-2"><Kbd>Ctrl</Kbd><Kbd>K</Kbd><span className="text-muted">Command menu and search</span></li>
          <li className="flex items-center gap-2"><Kbd>[</Kbd><span className="text-muted">Collapse sidebar</span></li>
          {NAV.map((n) => <li key={n.to} className="flex items-center gap-2"><Kbd>G</Kbd><Kbd>{n.key.toUpperCase()}</Kbd><span className="text-muted">{n.label}</span></li>)}
        </ul>
      </Panel>
    </Section>
  );
}
