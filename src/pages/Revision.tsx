import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2 } from 'lucide-react';
import { db } from '@/db/db';
import type { Question, RevisionGrade, RevisionItem, Tech } from '@/db/types';
import { TECHS } from '@/db/types';
import { addRevision, deleteRevision, gradeRevision } from '@/db/actions';
import { addDays, diffDays, formatDay } from '@/lib/dates';
import { GRADE_LABEL, review, sortByPriority } from '@/lib/srs';
import { useToday } from '@/state/hooks';
import { Badge, Button, cx, Dialog, Empty, IconButton, Input, Label, PageHeader, Panel, Select, Tabs, Textarea } from '@/components/ui';

type Tab = 'due' | 'upcoming' | 'struggling' | 'mastered';

export default function Revision() {
  const t = useToday();
  const [tab, setTab] = useState<Tab>('due');
  const [session, setSession] = useState<string[] | null>(null);
  const [adding, setAdding] = useState(false);
  const all = useLiveQuery(() => db.revision.toArray(), []);

  const groups = useMemo(() => {
    const items = all ?? [];
    const due = sortByPriority(items.filter((x) => x.due <= t), t);
    return {
      due,
      overdue: due.filter((x) => x.due < t).length,
      upcoming: items.filter((x) => x.due > t).sort((a, b) => a.due.localeCompare(b.due)),
      struggling: items.filter((x) => x.lapses >= 2 || x.ease < 2).sort((a, b) => b.lapses - a.lapses),
      mastered: items.filter((x) => x.status === 'mastered'),
    };
  }, [all, t]);

  if (session) return <ReviewSession ids={session} onDone={() => setSession(null)} />;

  const list = groups[tab];
  return (
    <div>
      <PageHeader
        title="Revision centre"
        subtitle="Spaced repetition: concepts come back after 1, 3, 7, 14 and 30 days, sooner if you struggle."
        actions={<>
          <Button onClick={() => setAdding(true)}><Plus size={14} /> Add concept</Button>
          <Button variant="primary" disabled={!groups.due.length} onClick={() => setSession(groups.due.map((x) => x.id))}>
            Review {groups.due.length || ''} due
          </Button>
        </>}
      />
      <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Counter label="Due today" value={groups.due.length} hint={groups.overdue ? `${groups.overdue} overdue` : undefined} />
        <Counter label="Upcoming" value={groups.upcoming.length} hint={groups.upcoming[0] ? `next ${formatDay(groups.upcoming[0].due)}` : undefined} />
        <Counter label="Struggling" value={groups.struggling.length} hint="2+ lapses or low ease" />
        <Counter label="Mastered" value={groups.mastered.length} hint="interval 30+ days" />
      </div>
      <div className="mb-4">
        <Tabs value={tab} onChange={setTab} items={[
          { value: 'due', label: 'Due' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'struggling', label: 'Struggling' }, { value: 'mastered', label: 'Mastered' },
        ]} />
      </div>
      {all && list.length === 0 ? (
        <Empty title={tab === 'due' ? 'Nothing due' : 'Nothing here yet'}>
          {tab === 'due' ? 'Wrong or partial quiz answers, concepts you flag, and notes you convert all land here automatically.' : 'Items appear here as you review.'}
        </Empty>
      ) : (
        <Panel>
          {list.map((x) => (
            <div key={x.id} className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-0">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px]">{x.concept}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
                  <Badge>{x.tech}</Badge>
                  <span>{x.due <= t ? (x.due < t ? <span className="text-warn">{diffDays(t, x.due)}d overdue</span> : 'due today') : `due ${formatDay(x.due)}`}</span>
                  <span className="text-faint">· every {x.intervalDays}d · {x.reps} reviews{x.lapses ? ` · ${x.lapses} lapses` : ''}</span>
                </div>
              </div>
              <Button size="sm" onClick={() => setSession([x.id])}>Review</Button>
              <IconButton label="Delete from revision" onClick={() => { if (confirm('Remove this concept from revision?')) void deleteRevision(x.id); }}><Trash2 size={14} /></IconButton>
            </div>
          ))}
        </Panel>
      )}
      <AddRevision open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function Counter({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-lg border border-line px-3 py-2">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="text-[18px] font-semibold tabular">{value}</div>
      {hint && <div className="truncate text-[11.5px] text-faint">{hint}</div>}
    </div>
  );
}

function ReviewSession({ ids, onDone }: { ids: string[]; onDone: () => void }) {
  const t = useToday();
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [write, setWrite] = useState(false);
  const [draft, setDraft] = useState('');
  const [choice, setChoice] = useState<number | null>(null);
  const [graded, setGraded] = useState(0);
  const item = useLiveQuery(() => db.revision.get(ids[i] ?? ''), [ids, i]);
  const q = useLiveQuery(async (): Promise<Question | null> => (item?.questionId ? (await db.questions.get(item.questionId)) ?? null : null), [item?.questionId]);

  if (i >= ids.length) {
    return (
      <div className="mx-auto max-w-lg py-10 text-center">
        <h1 className="text-[20px] font-semibold">Session complete</h1>
        <p className="mt-1 text-[13.5px] text-muted">You reviewed {graded} concept{graded === 1 ? '' : 's'}. Each one is rescheduled based on how well you recalled it.</p>
        <Button className="mt-5" variant="primary" onClick={onDone}>Back to revision</Button>
      </div>
    );
  }
  if (!item) return null;

  const next = (g: RevisionGrade) => {
    void gradeRevision(item.id, g);
    setGraded((n) => n + 1);
    setShown(false); setDraft(''); setChoice(null);
    setI(i + 1);
  };
  const mcq = q?.type === 'mcq' ? q : null;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between text-[12.5px] text-muted">
        <span className="tabular">{i + 1} / {ids.length}</span>
        <button className="hover:text-fg" onClick={onDone}>End session</button>
      </div>
      <Panel className="p-5">
        <div className="mb-2 flex items-center gap-1.5 text-[12px] text-muted"><Badge>{item.tech}</Badge><span>{item.concept}</span></div>
        <p className="mb-4 text-[16px] leading-relaxed font-medium whitespace-pre-wrap">{mcq ? mcq.prompt : item.prompt}</p>

        {mcq && (
          <div className="mb-4 space-y-2">
            {mcq.options?.map((o, k) => (
              <button key={k} disabled={shown} onClick={() => { setChoice(k); setShown(true); }}
                className={cx('block w-full rounded-md border px-3 py-2 text-left text-[13.5px]',
                  shown && k === mcq.correctIndex ? 'border-accent/40 bg-accent-soft' : shown && k === choice ? 'border-danger/40 bg-danger-soft' : 'border-line hover:bg-hover')}>
                {o}
              </button>
            ))}
          </div>
        )}

        {!mcq && !shown && (
          write
            ? <Textarea autoFocus autoGrow rows={5} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Explain it without looking. Then compare." className="mb-3" />
            : <button className="mb-3 text-[12.5px] text-muted underline decoration-dotted hover:text-fg" onClick={() => setWrite(true)}>Write my explanation first</button>
        )}

        {!shown ? (
          !mcq && <Button variant="primary" onClick={() => setShown(true)}>Show answer</Button>
        ) : (
          <>
            {!mcq && draft && (
              <div className="mb-3"><div className="mb-1 text-[11.5px] font-medium text-faint uppercase">You wrote</div>
                <div className="rounded-md border border-line bg-subtle px-3 py-2 text-[13.5px] whitespace-pre-wrap">{draft}</div></div>
            )}
            <div className="mb-4"><div className="mb-1 text-[11.5px] font-medium text-faint uppercase">Reference</div>
              <div className="rounded-md border border-line px-3 py-2 text-[13.5px] whitespace-pre-wrap">{item.answer}</div></div>
            <p className="mb-2 text-[12.5px] text-muted">How well did you recall it?</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([0, 1, 2, 3] as RevisionGrade[]).map((g) => {
                const preview = review(item, g, t);
                return (
                  <button key={g} onClick={() => next(g)} className="rounded-md border border-line px-2 py-2 text-left hover:bg-hover">
                    <div className="text-[13px] font-medium">{GRADE_LABEL[g]}</div>
                    <div className="text-[11.5px] text-faint">again {preview.due === addDays(t, 1) ? 'tomorrow' : `in ${preview.intervalDays}d`}</div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </Panel>
      <p className="mt-3 text-center text-[12px] text-faint">Be honest: "Good" means you could explain it to an interviewer without notes.</p>
    </div>
  );
}

function AddRevision({ open, onClose, preset }: { open: boolean; onClose: () => void; preset?: Partial<RevisionItem> }) {
  const [concept, setConcept] = useState(preset?.concept ?? '');
  const [tech, setTech] = useState<Tech>(preset?.tech ?? 'Linux');
  const [prompt, setPrompt] = useState(preset?.prompt ?? '');
  const [answer, setAnswer] = useState(preset?.answer ?? '');
  const save = async () => {
    if (!concept.trim() || !answer.trim()) return;
    await addRevision({ concept: concept.trim(), tech, prompt: prompt.trim() || `Explain: ${concept.trim()}`, answer: answer.trim(), origin: 'manual' });
    setConcept(''); setPrompt(''); setAnswer('');
    onClose();
  };
  return (
    <Dialog open={open} onClose={onClose} title="Add a concept to revise" wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!concept.trim() || !answer.trim()} onClick={() => void save()}>Add</Button></>}>
      <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
        <label><Label>Concept</Label><Input autoFocus value={concept} onChange={(e) => setConcept(e.target.value)} placeholder="e.g. Kubernetes Service selectors" /></label>
        <label><Label>Technology</Label><Select value={tech} onChange={(e) => setTech(e.target.value as Tech)}>{TECHS.map((x) => <option key={x}>{x}</option>)}</Select></label>
        <label className="sm:col-span-2"><Label hint="optional">Prompt</Label><Input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="What should you be able to explain?" /></label>
        <label className="sm:col-span-2"><Label>Answer / explanation</Label><Textarea rows={5} value={answer} onChange={(e) => setAnswer(e.target.value)} /></label>
      </div>
      <p className="mt-2 text-[12px] text-faint">First review is tomorrow.</p>
    </Dialog>
  );
}
