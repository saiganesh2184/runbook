import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, Pin, Play } from 'lucide-react';
import { db } from '@/db/db';
import { addDays, diffDays, formatDay, formatMinutes, greeting } from '@/lib/dates';
import { isRestDay } from '@/lib/schedule';
import { activeDays, streak, sumFocusedMinutes } from '@/lib/stats';
import { useSettings, useToday, useWeekFor } from '@/state/hooks';
import { useDaySessions, useDayTasks, useMissedTasks, useRevisionDueCount } from '@/state/queries';
import { useTimer } from '@/state/timer';
import { CatchUpBanner } from '@/components/CatchUp';
import { TaskRow } from '@/components/TaskRow';
import { Badge, Button, Empty, Panel, Progress, Section, Stat } from '@/components/ui';

/**
 * The daily command centre. It answers one question: what exactly should I do today?
 * Everything here is a small indexed query for today; history is never loaded wholesale.
 */
export default function Overview() {
  const t = useToday();
  const s = useSettings();
  const timer = useTimer();
  const before = t < s.planStart;
  const focusDate = before ? s.planStart : t;
  const week = useWeekFor(focusDate);
  const data = useDayTasks(focusDate);
  const missed = useMissedTasks(t);
  const sessions = useDaySessions(t) ?? [];
  const due = useRevisionDueCount(t) ?? 0;
  const rest = isRestDay(t, s);

  // streak only needs recent history: last 120 days of sessions and completed tasks
  const streakDays = useLiveQuery(async () => {
    const from = addDays(t, -120);
    const [ss, ts] = await Promise.all([
      db.sessions.where('date').between(from, t, true, true).toArray(),
      db.tasks.where('date').between(addDays(from, -14), addDays(t, 14), true, true).filter((x) => x.status === 'done').toArray(),
    ]);
    return streak(activeDays(ts, ss), t, s);
  }, [t, s.restDays.join()]) ?? 0;

  const quizDone = useLiveQuery(() => db.attempts.where('date').equals(t).count(), [t]) ?? 0;
  const pinnedNotes = useLiveQuery(() => db.notes.filter((n) => n.pinned).limit(5).toArray(), []) ?? [];
  const pinnedStickies = useLiveQuery(() => db.stickies.filter((n) => n.pinned).limit(6).toArray(), []) ?? [];
  const weekProgress = useLiveQuery(async () => {
    if (!week) return null;
    const ts = await db.tasks.where('weekId').equals(week.id).toArray();
    const active = ts.filter((x) => x.status !== 'skipped');
    return { done: active.filter((x) => x.status === 'done').length, total: active.length };
  }, [week?.id]);

  const tasks = data?.tasks ?? [];
  const active = tasks.filter((x) => x.status !== 'skipped');
  const done = active.filter((x) => x.status === 'done').length;
  const planned = active.reduce((m, x) => m + x.estMinutes, 0);
  const focused = sumFocusedMinutes(sessions);
  const pct = active.length ? Math.round((done / active.length) * 100) : 0;
  const next = tasks.find((x) => x.status === 'in_progress') ?? tasks.find((x) => x.status === 'todo');
  const dayInWeek = week ? diffDays(focusDate, week.startDate) + 1 : null;

  return (
    <div>
      <header className="mb-6">
        <p className="text-[13px] text-muted">{formatDay(t, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <h1 className="mt-0.5 text-[22px] font-semibold tracking-tight">{greeting()}, {s.name}.</h1>
        <p className="mt-1 text-[13.5px] text-muted">
          {before
            ? <>Your plan starts on <strong className="text-fg">{formatDay(s.planStart, { weekday: 'long', day: 'numeric', month: 'long' })}</strong> — {diffDays(s.planStart, t)} day{diffDays(s.planStart, t) === 1 ? '' : 's'} to go. Here is what day one looks like.</>
            : week ? <>Week <strong className="text-fg">{week.number}</strong> of 12 · day {dayInWeek} · {week.title}</>
            : 'You are outside the 12-week plan dates. Adjust the start date in Settings, or add your own tasks.'}
        </p>
      </header>

      {!before && missed && <CatchUpBanner missed={missed} today={t} />}

      {/* The one thing to do next */}
      {!before && next && !rest && (
        <Panel className="mb-6 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <div className="text-[12px] text-muted">{next.status === 'in_progress' ? 'Continue' : 'Next up'}</div>
            <div className="truncate text-[15px] font-medium">{next.title}</div>
            <div className="mt-0.5 text-[12.5px] text-muted">{next.tech} · {formatMinutes(next.estMinutes)}{next.objective && ` · ${next.objective}`}</div>
          </div>
          {timer.state.taskId === next.id && timer.state.running
            ? <Badge tone="accent">Focusing now</Badge>
            : <Button variant="primary" onClick={() => timer.start({ taskId: next.id })}><Play size={14} /> Start</Button>}
        </Panel>
      )}
      {!before && rest && (
        <Panel className="mb-6 px-4 py-3 text-[13.5px]">
          <strong>Rest day.</strong> <span className="text-muted">Nothing is due. Rest is scheduled on purpose and never breaks your streak.</span>
        </Panel>
      )}

      <div className="mb-8 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Planned today" value={formatMinutes(planned)} />
        <Stat label="Focused today" value={formatMinutes(focused)} hint={`${sessions.length} session${sessions.length === 1 ? '' : 's'}`} />
        <div>
          <Stat label="Tasks" value={`${done} / ${active.length}`} />
          <Progress value={pct} className="mt-1" />
        </div>
        <Stat label="Streak" value={`${streakDays} day${streakDays === 1 ? '' : 's'}`} hint="rest days excluded" />
        <Stat label="Revision due" value={due} hint={due ? <Link className="text-accent" to="/revision">Review now</Link> : 'all clear'} />
        <Stat label="Today's quiz" value={quizDone ? 'Done' : done ? 'Pending' : '—'} hint={!quizDone && done ? <Link className="text-accent" to="/quiz?start=1">Start</Link> : quizDone ? undefined : 'after your first task'} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <Section title={before ? `Day one · ${formatDay(s.planStart)}` : "Today's syllabus"} action={<Link to="/today" className="flex items-center gap-1 text-[12.5px] text-muted hover:text-fg">Open <ArrowRight size={13} /></Link>}>
          {tasks.length === 0 ? (
            <Empty title="Nothing scheduled">{rest ? 'Enjoy the rest day.' : 'Add a task from the Today page.'}</Empty>
          ) : (
            <Panel>{tasks.map((x) => <TaskRow key={x.id} task={x} actualMinutes={data?.actual.get(x.id)} />)}</Panel>
          )}
        </Section>

        <div className="space-y-8">
          {week && (
            <Section title={`Week ${week.number} milestone`}>
              <Panel className="p-3">
                <p className="text-[13.5px] font-medium">{week.deliverable}</p>
                {weekProgress && (
                  <>
                    <div className="mt-2 flex justify-between text-[12px] text-muted"><span>Week tasks</span><span className="tabular">{weekProgress.done} / {weekProgress.total}</span></div>
                    <Progress value={weekProgress.total ? (weekProgress.done / weekProgress.total) * 100 : 0} className="mt-1" />
                  </>
                )}
                {week.gate && <p className="mt-2 text-[12px] text-faint">{week.gate}</p>}
                <Link to={`/roadmap/${week.id}`} className="mt-2 inline-block text-[12.5px] text-accent">View week</Link>
              </Panel>
            </Section>
          )}

          <Section title="Pinned" action={<Link to="/notes?tab=board" className="text-[12.5px] text-muted hover:text-fg">Board</Link>}>
            {pinnedNotes.length + pinnedStickies.length === 0 ? (
              <p className="text-[12.5px] text-faint">Pin a note or sticky to keep it here.</p>
            ) : (
              <div className="space-y-2">
                {pinnedStickies.map((n) => (
                  <div key={n.id} className="rounded-md px-3 py-2 text-[13px] whitespace-pre-wrap" style={{ background: `var(--sticky-${n.color})` }}>{n.text || <span className="text-faint">Empty sticky</span>}</div>
                ))}
                {pinnedNotes.map((n) => (
                  <Link key={n.id} to={`/notes?tab=${n.kind}&id=${n.id}`} className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-[13px] hover:bg-hover">
                    <Pin size={12} className="text-faint" />
                    <span className="truncate">{n.title || n.body.slice(0, 80) || 'Untitled'}</span>
                  </Link>
                ))}
              </div>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
