import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { db } from '@/db/db';
import type { Question, QuestionType, Tech } from '@/db/types';
import { QUESTION_TYPE_LABEL, QUESTION_TYPES, TECHS } from '@/db/types';
import { deleteQuestion, startAttempt, upsertQuestion } from '@/db/actions';
import { addDays, formatDay, formatMinutes } from '@/lib/dates';
import { buildQuiz, seedFrom } from '@/lib/quiz';
import { useDebounced, useToday, useWeekFor } from '@/state/hooks';
import { useToast } from '@/state/toast';
import { Badge, Button, cx, Dialog, Empty, IconButton, Input, Label, PageHeader, Panel, Section, Select, Tabs, Textarea } from '@/components/ui';

type Tab = 'today' | 'history' | 'bank';

export default function QuizLab() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'today';
  return (
    <div>
      <PageHeader title="Quiz lab" subtitle="Daily recall on what you studied. Written answers are graded by you against a reference, never by keyword matching." />
      <div className="mb-6">
        <Tabs value={tab} onChange={(v) => setParams(v === 'today' ? {} : { tab: v })}
          items={[{ value: 'today', label: 'Today' }, { value: 'history', label: 'History' }, { value: 'bank', label: 'Question bank' }]} />
      </div>
      {tab === 'today' && <TodayQuiz autoStart={params.get('start') === '1'} />}
      {tab === 'history' && <History />}
      {tab === 'bank' && <Bank />}
    </div>
  );
}

function TodayQuiz({ autoStart }: { autoStart: boolean }) {
  const t = useToday();
  const nav = useNavigate();
  const toast = useToast();
  const week = useWeekFor(t);
  const info = useLiveQuery(async () => {
    const [doneToday, attemptsToday, pool] = await Promise.all([
      db.tasks.where('date').equals(t).filter((x) => x.status === 'done').toArray(),
      db.attempts.where('date').equals(t).toArray(),
      db.questions.toArray(),
    ]);
    const counts = new Map<Tech, number>();
    for (const q of pool) counts.set(q.tech, (counts.get(q.tech) ?? 0) + 1);
    return { doneToday, attemptsToday, counts };
  }, [t]);
  const [picked, setPicked] = useState<Tech[] | null>(null);
  const [size, setSize] = useState(6);
  const started = useRef(false);

  const studiedTechs = useMemo(() => {
    const s = new Set<Tech>();
    info?.doneToday.forEach((x) => s.add(x.tech));
    return [...s].filter((x) => (info?.counts.get(x) ?? 0) > 0);
  }, [info]);
  const suggested = studiedTechs.length ? studiedTechs : (week?.techs ?? []).filter((x) => (info?.counts.get(x) ?? 0) > 0);
  const techs = picked ?? suggested;
  const open = info?.attemptsToday.find((a) => a.status === 'in_progress');

  const start = async () => {
    if (!techs.length) { toast('Pick at least one technology.', { tone: 'error' }); return; }
    const [pool, due, recent] = await Promise.all([
      db.questions.toArray(),
      db.revision.where('due').belowOrEqual(t).toArray(),
      db.attempts.where('date').aboveOrEqual(addDays(t, -3)).toArray(),
    ]);
    const qs = buildQuiz({
      pool, techs, size,
      revisionQuestionIds: due.filter((r) => r.questionId).map((r) => r.questionId!),
      recentlySeen: new Set(recent.flatMap((a) => a.questionIds)),
      seed: seedFrom(`${t}-${info?.attemptsToday.length ?? 0}-${techs.join()}`),
    });
    if (!qs.length) { toast('No questions for those technologies yet. Add some in the question bank.', { tone: 'error' }); return; }
    const a = await startAttempt(qs, `${techs.join(', ')} · ${formatDay(t)}`);
    nav(`/quiz/${a.id}`);
  };

  useEffect(() => {
    if (!autoStart || started.current || !info) return;
    started.current = true;
    if (open) nav(`/quiz/${open.id}`, { replace: true });
  }, [autoStart, info, open, nav]);

  if (!info) return null;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
      <div>
        {open && (
          <Panel className="mb-4 flex items-center justify-between gap-3 px-4 py-3">
            <div><div className="text-[12px] text-muted">In progress</div><div className="text-[14px] font-medium">{open.title}</div></div>
            <Link to={`/quiz/${open.id}`}><Button variant="primary">Continue</Button></Link>
          </Panel>
        )}
        <Section title="Start a quiz">
          <Panel className="p-4">
            <p className="text-[13px] text-muted">
              {studiedTechs.length
                ? <>Based on what you completed today: <strong className="text-fg">{studiedTechs.join(', ')}</strong>. Due revision questions are included first.</>
                : <>No completed tasks today yet, so this suggests this week's technologies. Pick what you want to be tested on.</>}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {TECHS.filter((x) => (info.counts.get(x) ?? 0) > 0).map((x) => {
                const on = techs.includes(x);
                return (
                  <button key={x} onClick={() => setPicked(on ? techs.filter((y) => y !== x) : [...techs, x])}
                    className={cx('rounded-md border px-2 py-1 text-[12.5px]', on ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:bg-hover')}>
                    {x} <span className="text-faint">{info.counts.get(x)}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex items-end gap-3">
              <label className="w-28"><Label>Questions</Label>
                <Select value={size} onChange={(e) => setSize(Number(e.target.value))}>{[4, 6, 8, 10].map((n) => <option key={n}>{n}</option>)}</Select>
              </label>
              <Button variant="primary" onClick={() => void start()}>Start quiz</Button>
            </div>
          </Panel>
        </Section>
        {info.attemptsToday.filter((a) => a.status !== 'in_progress').length > 0 && (
          <Section title="Today's attempts" className="mt-8">
            <Panel>{info.attemptsToday.filter((a) => a.status !== 'in_progress').map((a) => <AttemptRow key={a.id} a={a} />)}</Panel>
          </Section>
        )}
      </div>
      <Section title="How grading works">
        <ul className="space-y-2 text-[13px] text-muted">
          <li>Multiple choice is scored automatically.</li>
          <li>For written answers you compare yours to the reference and grade it <strong className="text-fg">missed</strong>, <strong className="text-fg">partial</strong> or <strong className="text-fg">solid</strong>. Be strict — it only helps you.</li>
          <li>Anything wrong, partial or flagged goes into the revision queue automatically.</li>
          <li>Answers save as you type. Closing the tab loses nothing.</li>
        </ul>
      </Section>
    </div>
  );
}

function AttemptRow({ a, delta }: { a: { id: string; title: string; date: string; score?: number; status: string; questionIds: string[]; activeSeconds: number; weakConcepts: string[] }; delta?: number | null }) {
  return (
    <Link to={`/quiz/${a.id}`} className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-line px-3 py-2.5 last:border-0 hover:bg-hover sm:grid-cols-[90px_1fr_90px_80px]">
      <span className="hidden text-[12.5px] text-muted sm:block">{formatDay(a.date)}</span>
      <div className="min-w-0">
        <div className="truncate text-[13.5px]">{a.title}</div>
        <div className="truncate text-[12px] text-faint">
          {a.questionIds.length} questions · {formatMinutes(a.activeSeconds / 60)}
          {a.weakConcepts.length > 0 && ` · weak: ${a.weakConcepts.slice(0, 3).join(', ')}${a.weakConcepts.length > 3 ? '…' : ''}`}
        </div>
      </div>
      <span className="text-right text-[13.5px] font-medium tabular">
        {a.status === 'graded' ? `${a.score}%` : a.status === 'answered' ? <Badge tone="warn">To grade</Badge> : <Badge tone="info">Open</Badge>}
      </span>
      <span className="hidden text-right text-[12px] tabular sm:block">
        {delta == null ? '' : <span className={delta >= 0 ? 'text-accent' : 'text-danger'}>{delta >= 0 ? '+' : ''}{delta}</span>}
      </span>
    </Link>
  );
}

function History() {
  const [limit, setLimit] = useState(30);
  const attempts = useLiveQuery(() => db.attempts.orderBy('startedAt').reverse().limit(limit + 1).toArray(), [limit]);
  if (!attempts) return null;
  if (!attempts.length) return <Empty title="No quizzes yet">Your first quiz unlocks after you complete a task. Results, weak concepts and time taken will build up here.</Empty>;
  // improvement: compare with the previous graded attempt that shares a technology
  const graded = [...attempts].reverse().filter((a) => a.status === 'graded');
  const delta = new Map<string, number>();
  graded.forEach((a, i) => {
    const prev = graded.slice(0, i).reverse().find((p) => p.techs.some((x) => a.techs.includes(x)));
    if (prev && a.score != null && prev.score != null) delta.set(a.id, a.score - prev.score);
  });
  return (
    <>
      <Panel>
        <div className="hidden grid-cols-[90px_1fr_90px_80px] gap-3 border-b border-line px-3 py-2 text-[11.5px] font-medium text-faint uppercase sm:grid">
          <span>Date</span><span>Quiz</span><span className="text-right">Score</span><span className="text-right">vs prev</span>
        </div>
        {attempts.slice(0, limit).map((a) => <AttemptRow key={a.id} a={a} delta={delta.get(a.id) ?? null} />)}
      </Panel>
      {attempts.length > limit && <Button className="mt-3" onClick={() => setLimit((l) => l + 30)}>Load more</Button>}
    </>
  );
}

function Bank() {
  const [tech, setTech] = useState<Tech | ''>('');
  const [type, setType] = useState<QuestionType | ''>('');
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim().toLowerCase());
  const [editing, setEditing] = useState<Question | 'new' | null>(null);
  const [limit, setLimit] = useState(50);
  const rows = useLiveQuery(async () => {
    let c = tech ? db.questions.where('tech').equals(tech) : db.questions.toCollection();
    if (type) c = c.filter((x) => x.type === type);
    if (dq) c = c.filter((x) => (x.prompt + ' ' + x.concept).toLowerCase().includes(dq));
    return c.toArray();
  }, [tech, type, dq]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <Input className="w-56" placeholder="Search questions…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select className="w-44" value={tech} onChange={(e) => setTech(e.target.value as Tech | '')}>
          <option value="">All technologies</option>{TECHS.map((x) => <option key={x}>{x}</option>)}
        </Select>
        <Select className="w-44" value={type} onChange={(e) => setType(e.target.value as QuestionType | '')}>
          <option value="">All types</option>{QUESTION_TYPES.map((x) => <option key={x} value={x}>{QUESTION_TYPE_LABEL[x]}</option>)}
        </Select>
        <Button variant="primary" className="ml-auto" onClick={() => setEditing('new')}><Plus size={14} /> New question</Button>
      </div>
      <p className="mb-2 text-[12.5px] text-faint">{rows?.length ?? 0} questions</p>
      {rows && rows.length === 0 ? <Empty title="No questions match">Try another filter, or write your own question.</Empty> : (
        <Panel>
          {rows?.slice(0, limit).map((x) => (
            <div key={x.id} className="flex items-start gap-3 border-b border-line px-3 py-2.5 last:border-0">
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px]">{x.prompt}</div>
                <div className="mt-1 flex flex-wrap gap-1.5 text-[12px] text-muted">
                  <Badge>{x.tech}</Badge><span>{QUESTION_TYPE_LABEL[x.type]}</span><span className="text-faint">· {x.concept}</span>
                  {x.source !== 'seed' && <Badge tone="info">{x.source === 'note' ? 'From note' : 'Yours'}</Badge>}
                </div>
              </div>
              <IconButton label="Edit question" onClick={() => setEditing(x)}><Pencil size={14} /></IconButton>
            </div>
          ))}
        </Panel>
      )}
      {rows && rows.length > limit && <Button className="mt-3" onClick={() => setLimit((l) => l + 50)}>Show more</Button>}
      <QuestionEditor key={editing === 'new' ? 'new' : editing?.id ?? 'none'} open={!!editing} q={editing === 'new' ? undefined : editing ?? undefined} onClose={() => setEditing(null)} />
    </div>
  );
}

export function QuestionEditor({ open, q, onClose, preset }: { open: boolean; q?: Question; onClose: () => void; preset?: Partial<Question> }) {
  const init = q ?? preset;
  const [tech, setTech] = useState<Tech>(init?.tech ?? 'Linux');
  const [type, setType] = useState<QuestionType>(init?.type ?? 'short');
  const [concept, setConcept] = useState(init?.concept ?? '');
  const [prompt, setPrompt] = useState(init?.prompt ?? '');
  const [reference, setReference] = useState(init?.reference ?? '');
  const [explanation, setExplanation] = useState(init?.explanation ?? '');
  const [options, setOptions] = useState((init?.options ?? ['', '', '', '']).join('\n'));
  const [correct, setCorrect] = useState(init?.correctIndex ?? 0);
  const [err, setErr] = useState('');
  const toast = useToast();

  const save = async () => {
    const opts = options.split('\n').map((x) => x.trim()).filter(Boolean);
    if (!prompt.trim() || !concept.trim() || !reference.trim()) return setErr('Prompt, concept and reference answer are required.');
    if (type === 'mcq' && (opts.length < 2 || correct >= opts.length)) return setErr('Multiple choice needs at least two options and a valid correct option.');
    await upsertQuestion({
      ...(q ? { id: q.id } : {}), ...(preset?.noteId ? { noteId: preset.noteId, source: 'note' as const } : {}),
      tech, type, concept: concept.trim(), prompt: prompt.trim(), reference: reference.trim(), explanation: explanation.trim() || undefined,
      options: type === 'mcq' ? opts : undefined, correctIndex: type === 'mcq' ? correct : undefined,
    });
    toast(q ? 'Question saved' : 'Question added');
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} title={q ? 'Edit question' : 'New question'} wide
      footer={<>
        {q && q.source !== 'seed' && <Button variant="danger" className="mr-auto" onClick={async () => { if (confirm('Delete this question? Past quiz answers keep their text.')) { await deleteQuestion(q.id); onClose(); } }}><Trash2 size={13} /> Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={() => void save()}>Save</Button>
      </>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><Label>Technology</Label><Select value={tech} onChange={(e) => setTech(e.target.value as Tech)}>{TECHS.map((x) => <option key={x}>{x}</option>)}</Select></label>
        <label><Label>Type</Label><Select value={type} onChange={(e) => setType(e.target.value as QuestionType)}>{QUESTION_TYPES.map((x) => <option key={x} value={x}>{QUESTION_TYPE_LABEL[x]}</option>)}</Select></label>
        <label className="sm:col-span-2"><Label hint="the one idea this tests; used for revision">Concept</Label><Input value={concept} onChange={(e) => setConcept(e.target.value)} placeholder="e.g. Liveness vs readiness" /></label>
        <label className="sm:col-span-2"><Label>Question</Label><Textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} /></label>
        {type === 'mcq' && (
          <>
            <label className="sm:col-span-2"><Label hint="one per line">Options</Label><Textarea rows={4} value={options} onChange={(e) => setOptions(e.target.value)} /></label>
            <label><Label>Correct option</Label>
              <Select value={correct} onChange={(e) => setCorrect(Number(e.target.value))}>
                {options.split('\n').map((x) => x.trim()).filter(Boolean).map((x, i) => <option key={i} value={i}>{i + 1}. {x.slice(0, 40)}</option>)}
              </Select>
            </label>
          </>
        )}
        <label className="sm:col-span-2"><Label>Reference answer</Label><Textarea rows={4} value={reference} onChange={(e) => setReference(e.target.value)} /></label>
        <label className="sm:col-span-2"><Label hint="optional">Explanation</Label><Textarea rows={2} value={explanation} onChange={(e) => setExplanation(e.target.value)} /></label>
        {err && <p className="text-[12.5px] text-danger sm:col-span-2">{err}</p>}
        {q?.source === 'seed' && <p className="text-[12px] text-faint sm:col-span-2">Starter question: you can edit it, but not delete it.</p>}
      </div>
    </Dialog>
  );
}
