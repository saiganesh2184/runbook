import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle } from 'lucide-react';
import { db } from '@/db/db';
import type { Task } from '@/db/types';
import { applyCatchUp } from '@/db/actions';
import { addDays, formatDay, formatMinutes } from '@/lib/dates';
import { planCatchUp } from '@/lib/schedule';
import { useSettings } from '@/state/hooks';
import { useToast } from '@/state/toast';
import { Badge, Button, Dialog } from './ui';

/**
 * Banner + preview dialog for missed work. The plan is only a proposal: nothing moves until
 * you press Apply, and you can see every move and every deferral first.
 */
export function CatchUpBanner({ missed, today }: { missed: Task[]; today: string }) {
  const [open, setOpen] = useState(false);
  if (missed.length === 0) return null;
  const mins = missed.reduce((m, t) => m + t.estMinutes, 0);
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn/30 bg-warn-soft px-3 py-2.5 text-[13px]">
      <div className="flex items-center gap-2 text-warn">
        <AlertTriangle size={15} />
        <span><strong>{missed.length}</strong> earlier task{missed.length > 1 ? 's are' : ' is'} still open ({formatMinutes(mins)}).</span>
      </div>
      <Button size="sm" onClick={() => setOpen(true)}>Plan catch-up</Button>
      <CatchUpDialog open={open} onClose={() => setOpen(false)} missed={missed} today={today} />
    </div>
  );
}

function CatchUpDialog({ open, onClose, missed, today }: { open: boolean; onClose: () => void; missed: Task[]; today: string }) {
  const s = useSettings();
  const toast = useToast();
  const [stretch, setStretch] = useState(false);
  const upcoming = useLiveQuery(() => (open ? db.tasks.where('date').between(today, addDays(today, 14), true, false).toArray() : []), [open, today]) ?? [];
  const plan = useMemo(() => planCatchUp(missed, upcoming, today, s, { overload: stretch ? 1.3 : 1.15 }), [missed, upcoming, today, s, stretch]);
  const byId = new Map([...upcoming, ...missed].map((t) => [t.id, t]));

  return (
    <Dialog open={open} onClose={onClose} wide
      title={plan.severity === 'recovery' ? 'Recovery plan' : 'Catch-up plan'}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={async () => { await applyCatchUp(plan); onClose(); toast('Plan applied. Rest days were left free.'); }}>Apply plan</Button>
      </>}>
      <p className="mb-3 text-[13px] text-muted">
        {plan.severity === 'recovery'
          ? 'You missed several days. This plan spreads high- and medium-priority work over the next two weeks without overloading any day, and defers low-priority items. Rest days stay free.'
          : `Missed work is spread over the next week. No day goes more than ${stretch ? '30' : '15'}% over its normal study time, and rest days stay free.`}
      </p>
      <label className="mb-4 flex items-center gap-2 text-[13px]">
        <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={stretch} onChange={(e) => setStretch(e.target.checked)} />
        I can stretch this week (allow up to 30% extra per day)
      </label>
      {plan.moves.length > 0 && (
        <>
          <h3 className="mb-1 text-[12px] font-semibold text-muted uppercase">Rescheduled ({plan.moves.length})</h3>
          <ul className="mb-4 divide-y divide-line rounded-md border border-line">
            {plan.moves.map((m) => {
              const t = byId.get(m.taskId);
              if (!t) return null;
              return (
                <li key={m.taskId} className="flex items-center justify-between gap-3 px-3 py-2 text-[13px]">
                  <span className="min-w-0 truncate">{t.title}</span>
                  <span className="shrink-0 text-muted tabular">{formatDay(m.to)} · {formatMinutes(t.estMinutes)}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {plan.deferred.length > 0 && (
        <>
          <h3 className="mb-1 text-[12px] font-semibold text-muted uppercase">Deferred ({plan.deferred.length})</h3>
          <p className="mb-2 text-[12.5px] text-faint">These are marked skipped with the reason "deferred". Restore any of them from the task menu when you have buffer time (weeks 3, 4 and 11 hold most of it).</p>
          <ul className="divide-y divide-line rounded-md border border-line">
            {plan.deferred.map((id) => {
              const t = byId.get(id);
              if (!t) return null;
              return (
                <li key={id} className="flex items-center justify-between gap-3 px-3 py-2 text-[13px]">
                  <span className="min-w-0 truncate">{t.title}{plan.displaced.includes(id) && <span className="text-faint"> · gives its slot to missed work</span>}</span>
                  <Badge tone={t.priority === 'high' ? 'warn' : 'neutral'}>{t.priority}</Badge>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Dialog>
  );
}
