import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { db } from '@/db/db';
import type { Question, SkillLevel, Tech, WeeklyReview } from '@/db/types';
import { SKILL_LEVEL_LABEL, TASK_TYPE_LABEL } from '@/db/types';
import { saveReview } from '@/db/actions';
import { addDays, formatDay, formatMinutes, nowISO } from '@/lib/dates';
import { FLAG_LABEL, techEvidence } from '@/lib/evidence';
import { capacityFor, isRestDay } from '@/lib/schedule';
import { useSettings, useToday } from '@/state/hooks';
import { Badge, cx, Empty, IconButton, Label, PageHeader, Panel, Section, Select, Stat, Tabs, Textarea } from '@/components/ui';

type Tab = 'week' | 'skills' | 'review';

export default function Analytics() {
  const [tab, setTab] = useState<Tab>('week');
  const t = useToday();
  const weeks = useLiveQuery(() => db.weeks.orderBy('number').toArray(), []);
  const [weekNo, setWeekNo] = useState<number | null>(null);
  const current = weeks?.find((w) => w.startDate <= t && w.endDate >= t) ?? (weeks && (t < (weeks[0]?.startDate ?? t) ? weeks[0] : weeks[weeks.length - 1]));
  const week = weeks?.find((w) => w.number === (weekNo ?? current?.number));

  return (
    <div>
      <PageHeader
        title="Analytics"
        subtitle="Evidence, not activity. Time spent is shown, but never counted as proof of knowledge."
        actions={week && tab !== 'skills' && (
          <div className="flex items-center gap-1">
            <IconButton label="Previous week" disabled={week.number <= 1} onClick={() => setWeekNo(week.number - 1)}><ChevronLeft size={16} /></IconButton>
            <span className="text-[13px] tabular">Week {week.number}</span>
            <IconButton label="Next week" disabled={week.number >= (weeks?.length ?? 0)} onClick={() => setWeekNo(week.number + 1)}><ChevronRight size={16} /></IconButton>
          </div>
        )}
      />
      <div className="mb-6"><Tabs value={tab} onChange={setTab} items={[{ value: 'week', label: 'Weekly report' }, { value: 'skills', label: 'Skill evidence' }, { value: 'review', label: 'Reflection' }]} /></div>
      {tab === 'week' && week && <WeekReport weekId={week.id} />}
      {tab === 'skills' && <Skills />}
      {tab === 'review' && week && <Reflection key={week.number} weekNumber={week.number} />}
    </div>
  );
}

function WeekReport({ weekId }: { weekId: string }) {
  const s = useSettings();
  const t = useToday();
  const data = useLiveQuery(async () => {
    const week = await db.weeks.get(weekId);
    if (!week) return null;
    const [tasks, sessions, attempts, nextWeek] = await Promise.all([
      db.tasks.where('weekId').equals(weekId).toArray(),
      db.sessions.where('date').between(week.startDate, week.endDate, true, true).toArray(),
      db.attempts.where('date').between(week.startDate, week.endDate, true, true).toArray(),
      db.weeks.where('number').equals(week.number + 1).first(),
    ]);
    const qIds = [...new Set(attempts.flatMap((a) => a.questionIds))];
    const questions = new Map((await db.questions.bulkGet(qIds)).filter(Boolean).map((q) => [q!.id, q!] as [string, Question]));
    return { week, tasks, sessions, attempts, nextWeek, questions };
  }, [weekId]);

  const view = useMemo(() => {
    if (!data) return null;
    const { week, tasks, sessions, attempts } = data;
    const days = Array.from({ length: 7 }, (_, i) => addDays(week.startDate, i));
    const daily = days.map((d) => ({
      day: formatDay(d, { weekday: 'short' }),
      date: d,
      Planned: tasks.filter((x) => x.date === d && x.status !== 'skipped').reduce((m, x) => m + x.estMinutes, 0) / 60,
      Focused: sessions.filter((x) => x.date === d).reduce((m, x) => m + x.focusedSeconds, 0) / 3600,
    }));
    const studyDays = days.filter((d) => !isRestDay(d, s) && d <= t);
    const activeDays = studyDays.filter((d) => sessions.some((x) => x.date === d) || tasks.some((x) => x.status === 'done' && x.completedAt?.startsWith(d)));
    const done = tasks.filter((x) => x.status === 'done');
    const open = tasks.filter((x) => (x.status === 'todo' || x.status === 'in_progress') && x.date <= t);
    const skipped = tasks.filter((x) => x.status === 'skipped');
    const byType = Object.entries(TASK_TYPE_LABEL).map(([k, label]) => {
      const of = tasks.filter((x) => x.type === k && x.status !== 'skipped');
      return { label, done: of.filter((x) => x.status === 'done').length, total: of.length };
    }).filter((x) => x.total);
    const graded = attempts.filter((a) => a.status === 'graded');
    const weak = new Map<string, number>();
    graded.forEach((a) => a.weakConcepts.forEach((c) => weak.set(c, (weak.get(c) ?? 0) + 1)));
    const focusedMin = sessions.reduce((m, x) => m + x.focusedSeconds, 0) / 60;
    const plannedMin = tasks.filter((x) => x.status !== 'skipped').reduce((m, x) => m + x.estMinutes, 0);
    const capacity = days.reduce((m, d) => m + capacityFor(d, s), 0);
    return { daily, studyDays, activeDays, done, open, skipped, byType, graded, weak: [...weak.entries()].sort((a, b) => b[1] - a[1]), focusedMin, plannedMin, capacity, interrupted: sessions.filter((x) => !x.completed).length, sessions };
  }, [data, s, t]);

  if (!data || !view) return null;
  const { week, nextWeek } = data;
  const avgScore = view.graded.length ? Math.round(view.graded.reduce((m, a) => m + (a.score ?? 0), 0) / view.graded.length) : null;

  return (
    <div className="space-y-8">
      <p className="text-[13px] text-muted">{formatDay(week.startDate, { day: 'numeric', month: 'long' })} – {formatDay(week.endDate, { day: 'numeric', month: 'long' })} · {week.title}</p>
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-5">
        <Stat label="Consistency" value={view.studyDays.length ? `${view.activeDays.length} / ${view.studyDays.length} days` : '—'} hint="study days with real activity" />
        <Stat label="Focused" value={formatMinutes(view.focusedMin)} hint={`of ${formatMinutes(view.plannedMin)} planned`} />
        <Stat label="Tasks done" value={`${view.done.length} / ${view.done.length + view.open.length}`} hint={view.skipped.length ? `${view.skipped.length} skipped` : 'due so far'} />
        <Stat label="Quiz average" value={avgScore == null ? '—' : `${avgScore}%`} hint={`${view.graded.length} graded quiz${view.graded.length === 1 ? '' : 'zes'}`} />
        <Stat label="Sessions" value={view.sessions.length} hint={view.interrupted ? `${view.interrupted} stopped early` : undefined} />
      </div>

      <Section title="Planned vs focused hours">
        <Panel className="p-3">
          {view.focusedMin === 0 && view.plannedMin === 0 ? <p className="py-8 text-center text-[13px] text-faint">No planned or focused time this week.</p> : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={view.daily} barGap={2} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} unit="h" />
                  <Tooltip cursor={{ fill: 'var(--hover)' }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} formatter={(v) => `${Number(v).toFixed(1)} h`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Planned" fill="var(--border-strong)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="Focused" fill="var(--accent)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </Section>

      <div className="grid gap-8 md:grid-cols-2">
        <Section title="Completed">
          {view.done.length === 0 ? <p className="text-[13px] text-faint">Nothing completed yet.</p> : (
            <ul className="space-y-1 text-[13px]">{view.done.map((x) => <li key={x.id} className="flex gap-2"><span className="text-accent">✓</span><span className="min-w-0 truncate">{x.title}</span></li>)}</ul>
          )}
        </Section>
        <Section title="Not completed">
          {view.open.length + view.skipped.length === 0 ? <p className="text-[13px] text-faint">Nothing outstanding.</p> : (
            <ul className="space-y-1 text-[13px]">
              {view.open.map((x) => <li key={x.id} className="flex gap-2"><span className="text-warn">○</span><span className="min-w-0 truncate">{x.title}</span></li>)}
              {view.skipped.map((x) => <li key={x.id} className="flex gap-2 text-muted"><span>–</span><span className="min-w-0 truncate">{x.title}{x.skipReason && <span className="text-faint"> · {x.skipReason}</span>}</span></li>)}
            </ul>
          )}
        </Section>
        <Section title="By task type">
          <ul className="space-y-1.5 text-[13px]">
            {view.byType.map((x) => (
              <li key={x.label} className="grid grid-cols-[1fr_60px] items-center gap-3">
                <span>{x.label}</span><span className="text-right text-muted tabular">{x.done}/{x.total}</span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Weakest concepts this week">
          {view.weak.length === 0 ? <p className="text-[13px] text-faint">{view.graded.length ? 'No weak concepts in graded quizzes.' : 'Grade a quiz to see weak concepts.'}</p> : (
            <ul className="space-y-1 text-[13px]">{view.weak.slice(0, 8).map(([c, n]) => <li key={c} className="flex justify-between gap-2"><span className="truncate">{c}</span>{n > 1 && <span className="text-muted">×{n}</span>}</li>)}</ul>
          )}
        </Section>
      </div>

      <Section title="Recommended priorities for next week">
        <Panel className="p-4 text-[13.5px]">
          <ol className="list-decimal space-y-1.5 pl-5">
            {view.open.filter((x) => x.priority === 'high').length > 0 && <li>Finish {view.open.filter((x) => x.priority === 'high').length} high-priority task(s) still open from this week — use the catch-up plan on the Today page.</li>}
            {view.weak.length > 0 && <li>Revise: {view.weak.slice(0, 3).map(([c]) => c).join(', ')}.</li>}
            {view.studyDays.length > 0 && view.activeDays.length < view.studyDays.length && <li>Consistency: {view.studyDays.length - view.activeDays.length} study day(s) had no activity. Protect the morning block.</li>}
            {nextWeek && <li>Week {nextWeek.number}: {nextWeek.deliverable}.</li>}
            {week.gate && <li className="text-muted">Gate rule: {week.gate}</li>}
          </ol>
          <p className="mt-3 text-[12px] text-faint">Built from this week's data: open tasks, graded quizzes and session history. Add your own view in the Reflection tab.</p>
        </Panel>
      </Section>

      <QuizTrend />
    </div>
  );
}

function QuizTrend() {
  const data = useLiveQuery(async () => {
    const a = await db.attempts.orderBy('startedAt').reverse().filter((x) => x.status === 'graded').limit(30).toArray();
    return a.reverse().map((x, i) => ({ n: i + 1, date: formatDay(x.date, { day: 'numeric', month: 'short' }), Score: x.score ?? 0 }));
  }, []);
  if (!data || data.length < 2) return null;
  return (
    <Section title="Quiz scores (last 30)">
      <Panel className="h-48 p-3">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} />
            <Line type="monotone" dataKey="Score" stroke="var(--accent)" strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </Panel>
    </Section>
  );
}

function Skills() {
  const t = useToday();
  const data = useLiveQuery(async () => {
    const since = addDays(t, -90);
    const [attempts, tasks, revision, skills] = await Promise.all([
      db.attempts.where('date').aboveOrEqual(since).toArray(),
      db.tasks.toArray(),
      db.revision.toArray(),
      db.skills.toArray(),
    ]);
    const qIds = [...new Set(attempts.flatMap((a) => a.questionIds))];
    const questions = new Map((await db.questions.bulkGet(qIds)).filter(Boolean).map((q) => [q!.id, q!] as [string, Question]));
    return { evidence: techEvidence({ questions, attempts, tasks, revision, on: t }), skills: new Map(skills.map((s) => [s.id, s])) };
  }, [t]);
  if (!data) return null;
  const rows = data.evidence.filter((e) => !['Career', 'General', 'Projects'].includes(e.tech));
  if (!rows.length) return <Empty title="No evidence yet">Complete hands-on tasks and graded quizzes; this table fills from them.</Empty>;

  return (
    <div>
      <p className="mb-4 max-w-prose text-[13px] text-muted">
        Each row shows separate evidence for one technology. Quiz accuracy needs at least 3 graded answers and practical completion needs at least 2 tasks due, otherwise it shows —. Your level (R/E/G/I) is your own call: write down what justifies it.
      </p>
      <Panel className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11.5px] font-medium text-faint uppercase">
              <th className="px-3 py-2">Technology</th><th className="px-3 py-2 text-right">Quiz accuracy</th><th className="px-3 py-2 text-right">Practical done</th><th className="px-3 py-2 text-right">Revision</th><th className="px-3 py-2">Signals</th><th className="px-3 py-2">Your level</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.tech} className="border-b border-line last:border-0 align-top">
                <td className="px-3 py-2.5 font-medium">{e.tech}</td>
                <td className="px-3 py-2.5 text-right tabular">{e.quizAccuracy == null ? <span className="text-faint">—</span> : `${e.quizAccuracy}%`}<div className="text-[11.5px] text-faint">{e.quizAnswered} answers</div></td>
                <td className="px-3 py-2.5 text-right tabular">{e.practicalRate == null ? <span className="text-faint">—</span> : `${e.practicalRate}%`}<div className="text-[11.5px] text-faint">{e.practicalDone}/{e.practicalDue} tasks</div></td>
                <td className="px-3 py-2.5 text-right tabular">{e.revisionMastered} mastered<div className="text-[11.5px] text-faint">{e.revisionActive} active · {e.lapses} lapses</div></td>
                <td className="px-3 py-2.5">{e.flags.length ? <div className="flex flex-col items-start gap-1">{e.flags.map((f) => <Badge key={f} tone={f === 'knowledge-gap' ? 'info' : 'warn'}>{FLAG_LABEL[f]}</Badge>)}</div> : <span className="text-faint">—</span>}</td>
                <td className="px-3 py-2.5"><SkillCell tech={e.tech} current={data.skills.get(e.tech)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}

function SkillCell({ tech, current }: { tech: Tech; current?: { level: SkillLevel; evidence: string } }) {
  const [evidence, setEvidence] = useState(current?.evidence ?? '');
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const id = setTimeout(() => void db.skills.put({ id: tech, level: current?.level ?? 'R', evidence, updatedAt: nowISO() }), 500);
    return () => clearTimeout(id);
  }, [evidence]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="w-56 space-y-1">
      <Select value={current?.level ?? ''} onChange={(e) => void db.skills.put({ id: tech, level: e.target.value as SkillLevel, evidence, updatedAt: nowISO() })}>
        <option value="" disabled>Not rated</option>
        {(Object.keys(SKILL_LEVEL_LABEL) as SkillLevel[]).map((l) => <option key={l} value={l}>{l} · {SKILL_LEVEL_LABEL[l]}</option>)}
      </Select>
      <input value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="Evidence: what did you do?" className="h-7 w-full rounded border border-line bg-transparent px-2 text-[12px] placeholder:text-faint" />
    </div>
  );
}

const PROMPTS: { key: keyof Pick<WeeklyReview, 'learned' | 'struggled' | 'independent' | 'improve' | 'differently'>; label: string }[] = [
  { key: 'learned', label: 'What did I learn this week?' },
  { key: 'struggled', label: 'What did I struggle with?' },
  { key: 'independent', label: 'What can I now do independently?' },
  { key: 'improve', label: 'What do I need to improve?' },
  { key: 'differently', label: 'What will I do differently next week?' },
];

function Reflection({ weekNumber }: { weekNumber: number }) {
  const existing = useLiveQuery(() => db.reviews.get(`w${weekNumber}`), [weekNumber]);
  const [draft, setDraft] = useState<Partial<WeeklyReview> | null>(null);
  const [saved, setSaved] = useState(true);
  useEffect(() => { if (existing !== undefined && draft === null) setDraft(existing ?? {}); }, [existing, draft]);
  useEffect(() => {
    if (!draft || draft === existing) return;
    setSaved(false);
    const id = setTimeout(() => { void saveReview(weekNumber, draft).then(() => setSaved(true)); }, 600);
    return () => clearTimeout(id);
  }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!draft) return null;
  return (
    <div className="max-w-2xl space-y-5">
      <p className="text-[13px] text-muted">Week {weekNumber} reflection · <span className={cx(saved ? 'text-faint' : 'text-muted')}>{saved ? 'Saved' : 'Saving…'}</span></p>
      {PROMPTS.map((p) => (
        <label key={p.key} className="block">
          <Label>{p.label}</Label>
          <Textarea autoGrow rows={3} value={draft[p.key] ?? ''} onChange={(e) => setDraft({ ...draft, [p.key]: e.target.value })} />
        </label>
      ))}
    </div>
  );
}
