import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { addDays, diffDays, formatDay, formatMinutes } from '@/lib/dates';
import { capacityFor, isRestDay } from '@/lib/schedule';
import { sumFocusedMinutes } from '@/lib/stats';
import { useSettings, useToday, useWeekFor } from '@/state/hooks';
import { useDaySessions, useDayTasks, useMissedTasks } from '@/state/queries';
import { useTimer } from '@/state/timer';
import { TaskRow } from '@/components/TaskRow';
import { TaskEditor } from '@/components/TaskEditor';
import { CatchUpBanner } from '@/components/CatchUp';
import { Button, Empty, IconButton, PageHeader, Panel, Progress, Section, Stat } from '@/components/ui';

export default function Today() {
  const t = useToday();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? t;
  const [adding, setAdding] = useState(params.get('add') === '1');
  const s = useSettings();
  const week = useWeekFor(date);
  const data = useDayTasks(date);
  const missed = useMissedTasks(t);
  const sessions = useDaySessions(date) ?? [];

  useEffect(() => {
    if (params.get('add')) { params.delete('add'); setParams(params, { replace: true }); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (d: string) => setParams(d === t ? {} : { date: d });
  const tasks = data?.tasks ?? [];
  const active = tasks.filter((x) => x.status !== 'skipped');
  const planned = active.reduce((m, x) => m + x.estMinutes, 0);
  const doneCount = active.filter((x) => x.status === 'done').length;
  const pct = active.length ? Math.round((doneCount / active.length) * 100) : 0;
  const focused = sumFocusedMinutes(sessions);
  const rest = isRestDay(date, s);
  const dayInWeek = week ? diffDays(date, week.startDate) + 1 : null;

  return (
    <div>
      <PageHeader
        title={date === t ? "Today's learning" : formatDay(date, { weekday: 'long', day: 'numeric', month: 'long' })}
        subtitle={<>
          {formatDay(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          {week && <> · <Link className="hover:text-fg" to={`/roadmap/${week.id}`}>Week {week.number}, day {dayInWeek}</Link></>}
          {rest && ' · Rest day'}
        </>}
        actions={<>
          <div className="flex items-center">
            <IconButton label="Previous day" onClick={() => go(addDays(date, -1))}><ChevronLeft size={16} /></IconButton>
            {date !== t && <Button size="sm" variant="ghost" onClick={() => go(t)}>Today</Button>}
            <IconButton label="Next day" onClick={() => go(addDays(date, 1))}><ChevronRight size={16} /></IconButton>
          </div>
          <Button onClick={() => setAdding(true)}><Plus size={14} /> Add task</Button>
        </>}
      />

      {date === t && missed && <CatchUpBanner missed={missed} today={t} />}

      <div className="mb-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        <Stat label="Planned" value={formatMinutes(planned)} hint={rest ? 'Rest day' : `capacity ${formatMinutes(capacityFor(date, s))}`} />
        <Stat label="Focused" value={formatMinutes(focused)} hint={`${sessions.length} session${sessions.length === 1 ? '' : 's'}`} />
        <Stat label="Tasks done" value={`${doneCount} / ${active.length}`} hint={tasks.length - active.length ? `${tasks.length - active.length} skipped` : undefined} />
        <div>
          <Stat label="Completion" value={`${pct}%`} />
          <Progress value={pct} className="mt-1" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <Section title="Tasks">
          {!data ? null : tasks.length === 0 ? (
            <Empty title={rest ? 'Rest day' : 'Nothing planned for this day'} action={<Button size="sm" onClick={() => setAdding(true)}><Plus size={13} /> Add a task</Button>}>
              {rest ? 'Rest days are part of the plan and never break your streak.' : 'Add a personal task, or move one here from the roadmap.'}
            </Empty>
          ) : (
            <Panel>
              {tasks.map((task) => <TaskRow key={task.id} task={task} actualMinutes={data.actual.get(task.id)} reorder />)}
            </Panel>
          )}
          {doneCount > 0 && date === t && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5 text-[13px]">
              <span className="text-muted">You completed {doneCount} task{doneCount > 1 ? 's' : ''}. A short quiz turns that into evidence.</span>
              <Link to="/quiz?start=1"><Button size="sm" variant="primary">Take today's quiz</Button></Link>
            </div>
          )}
        </Section>

        <FocusPanel sessions={sessions} />
      </div>

      <TaskEditor open={adding} onClose={() => setAdding(false)} defaultDate={date} />
    </div>
  );
}

function FocusPanel({ sessions }: { sessions: { id: string; focusedSeconds: number; completed: boolean; startedAt: string; taskId: string | null }[] }) {
  const timer = useTimer();
  const s = useSettings();
  const [mins, setMins] = useState<string>(String(s.focusMinutes));
  const interrupted = sessions.filter((x) => !x.completed).length;
  return (
    <Section title="Focus">
      <Panel className="p-3">
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" disabled={timer.state.running} onClick={() => timer.start({ mode: 'focus' })}>Focus {s.focusMinutes}m</Button>
          <Button size="sm" disabled={timer.state.running} onClick={() => timer.start({ mode: 'short', taskId: null })}>Break {s.shortBreakMinutes}m</Button>
          <Button size="sm" disabled={timer.state.running} onClick={() => timer.start({ mode: 'long', taskId: null })}>Long break {s.longBreakMinutes}m</Button>
        </div>
        <p className="mt-3 text-[12.5px] text-muted">
          Press <strong>Start</strong> on a task to link the timer to it. Only running time is counted; pauses and idle tabs are not.
        </p>
        <div className="mt-3 flex items-end gap-2">
          <label className="flex-1">
            <span className="mb-1 block text-[12px] text-muted">Custom length (min)</span>
            <input type="number" min={5} max={180} value={mins} onChange={(e) => setMins(e.target.value)} className="h-8 w-full rounded-md border border-line bg-surface px-2 text-[13px]" />
          </label>
          <Button disabled={timer.state.running} onClick={() => timer.start({ minutes: Math.max(5, Math.min(180, Number(mins) || s.focusMinutes)) })}>Start</Button>
        </div>
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-1 flex justify-between text-[12px] text-muted">
            <span>Sessions today</span>
            {interrupted > 0 && <span>{interrupted} interrupted</span>}
          </div>
          {sessions.length === 0 ? <p className="text-[12.5px] text-faint">None yet.</p> : (
            <ul className="space-y-1 text-[12.5px]">
              {sessions.map((x) => (
                <li key={x.id} className="flex justify-between tabular">
                  <span className="text-muted">{new Date(x.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  <span>{formatMinutes(x.focusedSeconds / 60)}{!x.completed && <span className="text-faint"> · stopped early</span>}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>
    </Section>
  );
}
