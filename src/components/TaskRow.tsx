import { memo, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarClock, Check, ChevronDown, MoreHorizontal, Pause, Pencil, Play, SkipForward, Undo2 } from 'lucide-react';
import type { Task } from '@/db/types';
import { TASK_TYPE_LABEL } from '@/db/types';
import { moveTask, rescheduleTask, setTaskStatus } from '@/db/actions';
import { addDays, formatMinutes, today } from '@/lib/dates';
import { useTimer } from '@/state/timer';
import { useToast } from '@/state/toast';
import { Badge, Button, cx, Dialog, IconButton, Input, Label, Select } from './ui';
import { TaskEditor } from './TaskEditor';

const PRIORITY_TONE = { high: 'warn', medium: 'neutral', low: 'neutral' } as const;

/**
 * One task with all its actions. Start links the focus timer to the task; Complete stops the
 * timer and logs the session. Nothing is ever completed automatically.
 */
export const TaskRow = memo(function TaskRow({ task, actualMinutes = 0, showDate, reorder }: { task: Task; actualMinutes?: number; showDate?: boolean; reorder?: boolean }) {
  const timer = useTimer();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [skip, setSkip] = useState(false);
  const [resched, setResched] = useState(false);
  const [edit, setEdit] = useState(false);
  const [menu, setMenu] = useState(false);

  const isTimed = timer.state.taskId === task.id;
  const running = isTimed && timer.state.running;
  const done = task.status === 'done';
  const skipped = task.status === 'skipped';

  const start = () => {
    if (isTimed && !timer.state.running && timer.elapsed > 0) timer.resume();
    else timer.start({ taskId: task.id });
  };
  const complete = async () => {
    if (isTimed && timer.elapsed > 0) await timer.stop('finished');
    await setTaskStatus(task.id, 'done');
    toast('Task completed', { action: { label: 'Undo', run: () => void setTaskStatus(task.id, 'todo') } });
  };

  return (
    <div className={cx('group border-b border-line last:border-0', running && 'bg-accent-soft/40')}>
      <div className="flex items-start gap-3 px-3 py-2.5">
        <button
          aria-label={done ? 'Mark as not done' : 'Mark as done'}
          onClick={() => (done ? void setTaskStatus(task.id, 'todo') : void complete())}
          className={cx('mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors',
            done ? 'border-accent bg-accent text-accent-fg' : 'border-line-strong hover:border-accent')}
        >
          {done && <Check size={12} strokeWidth={3} />}
        </button>

        <div className="min-w-0 flex-1">
          <button className="flex w-full items-start gap-1 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            <span className={cx('text-[13.5px] leading-5', (done || skipped) && 'text-muted line-through decoration-faint')}>{task.title}</span>
            <ChevronDown size={14} className={cx('mt-0.5 shrink-0 text-faint transition-transform', open && 'rotate-180')} />
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
            <Badge>{task.tech}</Badge>
            <span>{TASK_TYPE_LABEL[task.type]}</span>
            <span className="text-faint">·</span>
            <span className="tabular">{actualMinutes > 0 ? `${formatMinutes(actualMinutes)} / ` : ''}{formatMinutes(task.estMinutes)}</span>
            {task.priority === 'high' && <Badge tone={PRIORITY_TONE.high}>High</Badge>}
            {task.status === 'in_progress' && <Badge tone="info">In progress</Badge>}
            {skipped && <Badge tone="neutral">Skipped{task.skipReason ? `: ${task.skipReason}` : ''}</Badge>}
            {task.source !== 'plan' && <Badge tone="neutral">{task.source === 'personal' ? 'Personal' : 'Catch-up'}</Badge>}
            {task.date !== task.originalDate && !done && <span className="text-faint">moved from {task.originalDate}</span>}
            {showDate && <span className="text-faint">{task.date}</span>}
          </div>
          {open && (
            <div className="mt-2 space-y-1.5 text-[13px]">
              {task.objective && <p><span className="text-muted">Objective: </span>{task.objective}</p>}
              {task.description && <p className="whitespace-pre-wrap text-muted">{task.description}</p>}
              {!task.objective && !task.description && <p className="text-faint">No objective written yet. Edit the task to add one.</p>}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {!done && !skipped && (
            running
              ? <Button size="sm" variant="secondary" onClick={timer.pause}><Pause size={13} /> Pause</Button>
              : <Button size="sm" variant={isTimed ? 'primary' : 'secondary'} onClick={start}><Play size={13} /> {isTimed && timer.elapsed > 0 ? 'Resume' : 'Start'}</Button>
          )}
          {skipped && <IconButton label="Restore task" onClick={() => void setTaskStatus(task.id, 'todo')}><Undo2 size={15} /></IconButton>}
          <div className="relative">
            <IconButton label="More actions" onClick={() => setMenu((m) => !m)}><MoreHorizontal size={16} /></IconButton>
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-md border border-line bg-surface py-1 text-[13px] shadow-lg">
                  <MenuItem icon={<Pencil size={14} />} onClick={() => { setMenu(false); setEdit(true); }}>Edit</MenuItem>
                  {!done && <MenuItem icon={<CalendarClock size={14} />} onClick={() => { setMenu(false); setResched(true); }}>Reschedule</MenuItem>}
                  {!done && !skipped && <MenuItem icon={<SkipForward size={14} />} onClick={() => { setMenu(false); setSkip(true); }}>Skip with reason</MenuItem>}
                  {reorder && <MenuItem icon={<ArrowUp size={14} />} onClick={() => { setMenu(false); void moveTask(task.id, -1); }}>Move up</MenuItem>}
                  {reorder && <MenuItem icon={<ArrowDown size={14} />} onClick={() => { setMenu(false); void moveTask(task.id, 1); }}>Move down</MenuItem>}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <SkipDialog open={skip} onClose={() => setSkip(false)} onSkip={async (reason) => {
        if (isTimed && timer.elapsed > 0) await timer.stop('interrupted');
        await setTaskStatus(task.id, 'skipped', reason);
        setSkip(false);
      }} />
      <RescheduleDialog open={resched} task={task} onClose={() => setResched(false)} />
      <TaskEditor open={edit} onClose={() => setEdit(false)} task={task} defaultDate={task.date} />
    </div>
  );
});

function MenuItem({ icon, children, onClick }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void }) {
  return (
    <button className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-hover" onClick={onClick}>
      <span className="text-muted">{icon}</span>{children}
    </button>
  );
}

const SKIP_REASONS = ['Work overran', 'Not feeling well', 'Already know this', 'Blocked by setup issue', 'Deprioritised'];

function SkipDialog({ open, onClose, onSkip }: { open: boolean; onClose: () => void; onSkip: (reason: string) => void }) {
  const [reason, setReason] = useState(SKIP_REASONS[0]);
  const [other, setOther] = useState('');
  return (
    <Dialog open={open} onClose={onClose} title="Skip task"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => onSkip(reason === 'Other' ? other.trim() || 'Other' : reason)}>Skip</Button></>}>
      <p className="mb-3 text-[13px] text-muted">Skipped tasks stay visible in your history and analytics. Reschedule instead if you still plan to do it.</p>
      <Label>Reason</Label>
      <Select value={reason} onChange={(e) => setReason(e.target.value)}>
        {[...SKIP_REASONS, 'Other'].map((r) => <option key={r}>{r}</option>)}
      </Select>
      {reason === 'Other' && <Input className="mt-2" value={other} onChange={(e) => setOther(e.target.value)} placeholder="Reason" autoFocus />}
    </Dialog>
  );
}

function RescheduleDialog({ open, task, onClose }: { open: boolean; task: Task; onClose: () => void }) {
  const t = today();
  const [date, setDate] = useState(addDays(t, 1));
  const quick = [
    { label: 'Tomorrow', d: addDays(t, 1) },
    { label: 'In 2 days', d: addDays(t, 2) },
    { label: 'Next week', d: addDays(t, 7) },
  ];
  const go = async (d: string) => { await rescheduleTask(task.id, d); onClose(); };
  return (
    <Dialog open={open} onClose={onClose} title="Reschedule"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => void go(date)}>Move</Button></>}>
      <div className="mb-3 flex flex-wrap gap-2">
        {quick.map((q) => <Button key={q.label} size="sm" onClick={() => void go(q.d)}>{q.label}</Button>)}
      </div>
      <Label>Or pick a date</Label>
      <Input type="date" value={date} min={t} onChange={(e) => setDate(e.target.value)} />
      <p className="mt-2 text-[12px] text-faint">The original date ({task.originalDate}) is kept for history.</p>
    </Dialog>
  );
}
