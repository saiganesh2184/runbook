import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Download, Pencil, Plus, Upload } from 'lucide-react';
import { db } from '@/db/db';
import type { Task, Week } from '@/db/types';
import { exportRoadmap, importRoadmap } from '@/db/roadmapImport';
import { addDays, formatDay, formatMinutes, today } from '@/lib/dates';
import { isRestDay } from '@/lib/schedule';
import { useSettings, useToday } from '@/state/hooks';
import { useToast } from '@/state/toast';
import { TaskRow } from '@/components/TaskRow';
import { TaskEditor } from '@/components/TaskEditor';
import { Badge, Button, cx, Dialog, Empty, IconButton, Input, Label, PageHeader, Panel, Progress, Section, Textarea } from '@/components/ui';

export default function Roadmap() {
  const { weekId } = useParams();
  return weekId ? <WeekView weekId={weekId} /> : <AllWeeks />;
}

function weekStats(tasks: Task[]) {
  const active = tasks.filter((t) => t.status !== 'skipped');
  const done = active.filter((t) => t.status === 'done');
  return {
    total: active.length,
    done: done.length,
    planned: active.reduce((m, t) => m + t.estMinutes, 0),
    doneMin: done.reduce((m, t) => m + t.estMinutes, 0),
    skipped: tasks.length - active.length,
  };
}

function AllWeeks() {
  const t = useToday();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const data = useLiveQuery(async () => {
    const [weeks, tasks] = await Promise.all([db.weeks.orderBy('number').toArray(), db.tasks.toArray()]);
    const byWeek = new Map<string, Task[]>();
    for (const x of tasks) if (x.weekId) byWeek.set(x.weekId, [...(byWeek.get(x.weekId) ?? []), x]);
    return weeks.map((w) => ({ w, s: weekStats(byWeek.get(w.id) ?? []) }));
  }, []);

  const totals = data?.reduce((a, { s }) => ({ done: a.done + s.doneMin, planned: a.planned + s.planned }), { done: 0, planned: 0 });

  const onImport = async (f: File) => {
    try {
      const json = JSON.parse(await f.text());
      if (!confirm('Replace the roadmap with this file? Completed, skipped and past tasks are kept; only future untouched plan tasks are replaced.')) return;
      const r = await importRoadmap(json);
      toast(`Imported ${r.weeks} weeks and ${r.added} tasks. Kept ${r.kept} tasks with history.`);
    } catch (e) {
      toast(`Import failed: ${(e as Error).message}`, { tone: 'error' });
    }
  };

  const onExport = async () => {
    const r = await exportRoadmap();
    const url = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `runbook-roadmap-${today()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div>
      <PageHeader
        title="My roadmap"
        subtitle={totals ? `${formatMinutes(totals.done)} of ${formatMinutes(totals.planned)} planned study completed` : undefined}
        actions={<>
          <Button onClick={() => void onExport()}><Download size={14} /> Export</Button>
          <Button onClick={() => file.current?.click()}><Upload size={14} /> Import</Button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImport(f); e.target.value = ''; }} />
        </>}
      />
      <p className="mb-5 max-w-prose text-[13px] text-muted">
        Starter roadmap built from your mentor's 90-day plan. Every week and task is editable. To load a new plan, export this file, edit it, and import it back. Past work is never overwritten.
      </p>
      <Panel>
        {data?.map(({ w, s }) => {
          const current = w.startDate <= t && w.endDate >= t;
          const pct = s.total ? (s.done / s.total) * 100 : 0;
          return (
            <Link key={w.id} to={`/roadmap/${w.id}`} className={cx('grid grid-cols-[44px_1fr] items-center gap-3 border-b border-line px-3 py-3 last:border-0 hover:bg-hover sm:grid-cols-[44px_1fr_150px_120px]', current && 'bg-accent-soft/40')}>
              <div className="text-[12px] text-muted tabular">W{w.number}</div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[13.5px] font-medium">{w.title}</span>
                  {current && <Badge tone="accent">Current</Badge>}
                </div>
                <div className="mt-0.5 truncate text-[12.5px] text-muted">{formatDay(w.startDate, { day: 'numeric', month: 'short' })} – {formatDay(w.endDate, { day: 'numeric', month: 'short' })} · {w.deliverable}</div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="mb-1 flex justify-between text-[11.5px] text-muted tabular"><span>{s.done}/{s.total} tasks</span><span>{Math.round(pct)}%</span></div>
                <Progress value={pct} />
              </div>
              <div className="hidden text-right text-[12.5px] text-muted tabular sm:block">{formatMinutes(s.planned)} planned</div>
            </Link>
          );
        })}
      </Panel>
    </div>
  );
}

function WeekView({ weekId }: { weekId: string }) {
  const s = useSettings();
  const week = useLiveQuery(() => db.weeks.get(weekId), [weekId]);
  const tasks = useLiveQuery(() => db.tasks.where('weekId').equals(weekId).toArray(), [weekId]);
  const sessionsByTask = useLiveQuery(async () => {
    const ids = (await db.tasks.where('weekId').equals(weekId).primaryKeys()) as string[];
    const ss = ids.length ? await db.sessions.where('taskId').anyOf(ids).toArray() : [];
    const m = new Map<string, number>();
    for (const x of ss) if (x.taskId) m.set(x.taskId, (m.get(x.taskId) ?? 0) + x.focusedSeconds / 60);
    return m;
  }, [weekId]);
  const [editing, setEditing] = useState(false);
  const [addFor, setAddFor] = useState<string | null>(null);
  const neighbours = useLiveQuery(async () => week ? { prev: await db.weeks.where('number').equals(week.number - 1).first(), next: await db.weeks.where('number').equals(week.number + 1).first() } : null, [week?.number]);

  if (week === undefined) return null;
  if (week === null) return <Empty title="Week not found" action={<Link to="/roadmap"><Button size="sm">Back to roadmap</Button></Link>} />;

  const st = weekStats(tasks ?? []);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week.startDate, i));

  return (
    <div>
      <PageHeader
        title={<span>Week {week.number}: <span className="font-normal">{week.title}</span></span>}
        subtitle={`${formatDay(week.startDate, { day: 'numeric', month: 'long' })} – ${formatDay(week.endDate, { day: 'numeric', month: 'long' })} · ${week.plannedHours} h planned · ${st.done}/${st.total} tasks done`}
        actions={<>
          {neighbours?.prev && <Link to={`/roadmap/${neighbours.prev.id}`}><IconButton label="Previous week"><ChevronLeft size={16} /></IconButton></Link>}
          {neighbours?.next && <Link to={`/roadmap/${neighbours.next.id}`}><IconButton label="Next week"><ChevronRight size={16} /></IconButton></Link>}
          <Button onClick={() => setEditing(true)}><Pencil size={13} /> Edit week</Button>
        </>}
      />
      <div className="mb-8 grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2">
          <Label>Objectives</Label>
          <ul className="list-disc space-y-1 pl-5 text-[13.5px]">{week.objectives.map((o, i) => <li key={i}>{o}</li>)}</ul>
          {week.gate && <p className="mt-3 rounded-md border border-line bg-subtle px-3 py-2 text-[12.5px] text-muted"><strong className="text-fg">Gate:</strong> {week.gate}</p>}
        </div>
        <div className="space-y-3">
          <div><Label>Deliverable that closes the week</Label><p className="text-[13.5px] font-medium">{week.deliverable}</p></div>
          <div><Label>Technologies</Label><div className="flex flex-wrap gap-1">{week.techs.map((x) => <Badge key={x}>{x}</Badge>)}</div></div>
          <div><Label>Progress</Label><Progress value={st.total ? (st.done / st.total) * 100 : 0} /><p className="mt-1 text-[12px] text-muted tabular">{formatMinutes(st.doneMin)} of {formatMinutes(st.planned)}{st.skipped ? ` · ${st.skipped} skipped` : ''}</p></div>
        </div>
      </div>

      <div className="space-y-6">
        {days.map((d, i) => {
          const dayTasks = (tasks ?? []).filter((x) => x.date === d).sort((a, b) => a.order - b.order);
          const rest = isRestDay(d, s);
          const mins = dayTasks.filter((x) => x.status !== 'skipped').reduce((m, x) => m + x.estMinutes, 0);
          return (
            <Section key={d}
              title={<span>Day {i + 1} · {formatDay(d)}{rest ? ' · rest' : ''}{mins ? <span className="ml-2 font-normal normal-case text-faint">{formatMinutes(mins)}</span> : null}</span>}
              action={<button className="flex items-center gap-1 text-[12.5px] text-muted hover:text-fg" onClick={() => setAddFor(d)}><Plus size={13} /> Add</button>}>
              {dayTasks.length === 0
                ? <p className="text-[12.5px] text-faint">{rest ? 'Rest day.' : 'No tasks.'}</p>
                : <Panel>{dayTasks.map((x) => <TaskRow key={x.id} task={x} actualMinutes={sessionsByTask?.get(x.id)} reorder />)}</Panel>}
            </Section>
          );
        })}
        {/* tasks moved out of this week's dates still belong to it */}
        {(() => {
          const outside = (tasks ?? []).filter((x) => x.date < week.startDate || x.date > week.endDate);
          return outside.length ? (
            <Section title="Moved to other weeks">
              <Panel>{outside.map((x) => <TaskRow key={x.id} task={x} showDate actualMinutes={sessionsByTask?.get(x.id)} />)}</Panel>
            </Section>
          ) : null;
        })()}
      </div>

      <WeekEditor key={`${week.id}-${editing}`} open={editing} onClose={() => setEditing(false)} week={week} />
      <TaskEditor open={!!addFor} onClose={() => setAddFor(null)} defaultDate={addFor ?? week.startDate} />
    </div>
  );
}

function WeekEditor({ open, onClose, week }: { open: boolean; onClose: () => void; week: Week }) {
  const [title, setTitle] = useState(week.title);
  const [objectives, setObjectives] = useState(week.objectives.join('\n'));
  const [deliverable, setDeliverable] = useState(week.deliverable);
  const [hours, setHours] = useState(String(week.plannedHours));
  const [gate, setGate] = useState(week.gate ?? '');
  const save = async () => {
    await db.weeks.update(week.id, {
      title: title.trim() || week.title,
      objectives: objectives.split('\n').map((x) => x.trim()).filter(Boolean),
      deliverable: deliverable.trim(),
      plannedHours: Math.max(0, Number(hours) || 0),
      gate: gate.trim() || undefined,
    });
    onClose();
  };
  return (
    <Dialog open={open} onClose={onClose} title={`Edit week ${week.number}`} wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => void save()}>Save</Button></>}>
      <div className="grid gap-3">
        <label><Label>Focus</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label><Label hint="one per line">Objectives</Label><Textarea rows={4} value={objectives} onChange={(e) => setObjectives(e.target.value)} /></label>
        <label><Label>Deliverable</Label><Input value={deliverable} onChange={(e) => setDeliverable(e.target.value)} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label><Label>Planned hours</Label><Input type="number" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} /></label>
        </div>
        <label><Label hint="optional reduced-scope rule">Gate</Label><Textarea rows={2} value={gate} onChange={(e) => setGate(e.target.value)} /></label>
      </div>
    </Dialog>
  );
}
