import { useEffect, useState } from 'react';
import type { Priority, Task, TaskType, Tech } from '@/db/types';
import { TASK_TYPE_LABEL, TASK_TYPES, TECHS } from '@/db/types';
import { addTask, deleteTask, updateTask } from '@/db/actions';
import { Button, Dialog, Input, Label, Select, Textarea } from './ui';

type Draft = Pick<Task, 'title' | 'tech' | 'type' | 'priority' | 'estMinutes' | 'date' | 'objective' | 'description'>;

export function TaskEditor({ open, onClose, task, defaultDate }: { open: boolean; onClose: () => void; task?: Task; defaultDate: string }) {
  const blank: Draft = { title: '', tech: 'Linux', type: 'hands-on', priority: 'medium', estMinutes: 45, date: defaultDate, objective: '', description: '' };
  const [d, setD] = useState<Draft>(blank);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (open) {
      setErr('');
      setD(task ? { title: task.title, tech: task.tech, type: task.type, priority: task.priority, estMinutes: task.estMinutes, date: task.date, objective: task.objective, description: task.description } : { ...blank, date: defaultDate });
    }
  }, [open, task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!d.title.trim()) return setErr('Give the task a title.');
    if (!(d.estMinutes > 0 && d.estMinutes <= 600)) return setErr('Estimated minutes must be between 1 and 600.');
    if (!d.date) return setErr('Pick a date.');
    if (task) await updateTask(task.id, { ...d, title: d.title.trim() });
    else await addTask({ ...d, title: d.title.trim() });
    onClose();
  };

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={task ? 'Edit task' : 'Add a task'}
      wide
      footer={
        <>
          {task && (
            <Button variant="danger" className="mr-auto" onClick={async () => {
              if (confirm('Delete this task? Its study sessions stay in your history.')) { await deleteTask(task.id); onClose(); }
            }}>Delete</Button>
          )}
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()}>{task ? 'Save' : 'Add task'}</Button>
        </>
      }
    >
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="sm:col-span-2">
          <Label>Title</Label>
          <Input autoFocus value={d.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Write a systemd unit for the backup script" />
        </label>
        <label>
          <Label>Technology</Label>
          <Select value={d.tech} onChange={(e) => set('tech', e.target.value as Tech)}>
            {TECHS.map((t) => <option key={t}>{t}</option>)}
          </Select>
        </label>
        <label>
          <Label>Type</Label>
          <Select value={d.type} onChange={(e) => set('type', e.target.value as TaskType)}>
            {TASK_TYPES.map((t) => <option key={t} value={t}>{TASK_TYPE_LABEL[t]}</option>)}
          </Select>
        </label>
        <label>
          <Label>Date</Label>
          <Input type="date" value={d.date} onChange={(e) => set('date', e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <Label>Minutes</Label>
            <Input type="number" min={5} max={600} step={5} value={d.estMinutes} onChange={(e) => set('estMinutes', Number(e.target.value))} />
          </label>
          <label>
            <Label>Priority</Label>
            <Select value={d.priority} onChange={(e) => set('priority', e.target.value as Priority)}>
              <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
            </Select>
          </label>
        </div>
        <label className="sm:col-span-2">
          <Label hint="what you should be able to do afterwards">Learning objective</Label>
          <Textarea rows={2} value={d.objective} onChange={(e) => set('objective', e.target.value)} />
        </label>
        <label className="sm:col-span-2">
          <Label>Description / notes</Label>
          <Textarea rows={3} value={d.description} onChange={(e) => set('description', e.target.value)} />
        </label>
        {err && <p className="text-[12.5px] text-danger sm:col-span-2">{err}</p>}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
