import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronLeft, ChevronRight, Flag, X } from 'lucide-react';
import { db } from '@/db/db';
import type { Answer, Question, SelfGrade } from '@/db/types';
import { QUESTION_TYPE_LABEL } from '@/db/types';
import { addActiveSeconds, gradeAnswer, saveAnswer, submitAttempt } from '@/db/actions';
import { formatMinutes } from '@/lib/dates';
import { scoreAttempt } from '@/lib/quiz';
import { useToast } from '@/state/toast';
import { Badge, Button, cx, Empty, PageHeader, Panel, Textarea } from '@/components/ui';

export default function QuizRun() {
  const { attemptId = '' } = useParams();
  const attempt = useLiveQuery(() => db.attempts.get(attemptId), [attemptId]);
  const questions = useLiveQuery(async () => {
    const a = await db.attempts.get(attemptId);
    if (!a) return [];
    return (await db.questions.bulkGet(a.questionIds)).filter(Boolean) as Question[];
  }, [attemptId]);

  // count only visible, focused time towards "time taken"
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;
    const id = setInterval(() => { if (document.visibilityState === 'visible') void addActiveSeconds(attemptId, 10); }, 10_000);
    return () => clearInterval(id);
  }, [attemptId, attempt?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (attempt === undefined || questions === undefined) return null;
  if (!attempt) return <Empty title="Quiz not found" action={<Link to="/quiz"><Button size="sm">Back to quiz lab</Button></Link>} />;
  if (questions.length === 0) return <Empty title="This quiz has no questions left">Its questions were deleted from the bank.</Empty>;

  return attempt.status === 'in_progress'
    ? <Answering attemptId={attempt.id} title={attempt.title} questions={questions} answers={attempt.answers} />
    : <Review attemptId={attempt.id} title={attempt.title} questions={questions} answers={attempt.answers} score={attempt.score} activeSeconds={attempt.activeSeconds} weak={attempt.weakConcepts} />;
}

function Answering({ attemptId, title, questions, answers }: { attemptId: string; title: string; questions: Question[]; answers: Record<string, Answer> }) {
  const [i, setI] = useState(0);
  const q = questions[i];
  const answered = questions.filter((x) => (answers[x.id]?.text ?? '').trim() || answers[x.id]?.choice !== undefined).length;
  const [confirming, setConfirming] = useState(false);

  return (
    <div>
      <PageHeader title={title} subtitle={`${answered} of ${questions.length} answered · saved automatically`}
        actions={<Link to="/quiz"><Button variant="ghost">Leave (keeps progress)</Button></Link>} />
      <div className="mb-4 flex flex-wrap gap-1.5">
        {questions.map((x, k) => {
          const has = (answers[x.id]?.text ?? '').trim() || answers[x.id]?.choice !== undefined;
          return (
            <button key={x.id} onClick={() => setI(k)} aria-label={`Question ${k + 1}`}
              className={cx('h-7 w-7 rounded-md border text-[12px] tabular', k === i ? 'border-fg text-fg' : has ? 'border-accent/40 bg-accent-soft text-accent' : 'border-line text-muted hover:bg-hover')}>
              {k + 1}
            </button>
          );
        })}
      </div>
      <QuestionCard key={q.id} q={q} index={i} attemptId={attemptId} answer={answers[q.id]} />
      <div className="mt-4 flex items-center justify-between gap-2">
        <Button variant="ghost" disabled={i === 0} onClick={() => setI(i - 1)}><ChevronLeft size={14} /> Previous</Button>
        {i < questions.length - 1
          ? <Button onClick={() => setI(i + 1)}>Next <ChevronRight size={14} /></Button>
          : confirming
            ? <div className="flex items-center gap-2 text-[12.5px] text-muted">{answered < questions.length && <span>{questions.length - answered} unanswered.</span>}
                <Button variant="ghost" onClick={() => setConfirming(false)}>Back</Button>
                <Button variant="primary" onClick={() => void submitAttempt(attemptId)}>Submit</Button></div>
            : <Button variant="primary" onClick={() => setConfirming(true)}>Finish and see answers</Button>}
      </div>
    </div>
  );
}

function QuestionCard({ q, index, attemptId, answer }: { q: Question; index: number; attemptId: string; answer?: Answer }) {
  const [text, setText] = useState(answer?.text ?? '');
  const [choice, setChoice] = useState<number | undefined>(answer?.choice); // optimistic: show the pick before the write lands
  const [saved, setSaved] = useState(true);
  const latest = useRef(text);
  latest.current = text;

  // debounced autosave, plus a final flush when the card unmounts (switching question / leaving)
  useEffect(() => {
    if (text === (answer?.text ?? '')) return;
    setSaved(false);
    const id = setTimeout(() => { void saveAnswer(attemptId, q.id, { ...(answer ?? {}), text }).then(() => setSaved(true)); }, 400);
    return () => clearTimeout(id);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (latest.current !== (answer?.text ?? '')) void saveAnswer(attemptId, q.id, { ...(answer ?? {}), text: latest.current }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const mono = q.type === 'command';
  return (
    <Panel className="p-4 md:p-5">
      <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
        <span className="tabular">Question {index + 1}</span><Badge>{q.tech}</Badge><span>{QUESTION_TYPE_LABEL[q.type]}</span>
      </div>
      <p className="mb-4 text-[15px] leading-relaxed font-medium whitespace-pre-wrap">{q.prompt}</p>
      {q.type === 'mcq' ? (
        <div className="space-y-2">
          {q.options?.map((o, k) => (
            <label key={k} className={cx('flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2 text-[13.5px]', choice === k ? 'border-accent bg-accent-soft' : 'border-line hover:bg-hover')}>
              <input type="radio" name={q.id} className="mt-1 accent-[var(--accent)]" checked={choice === k} onChange={() => { setChoice(k); void saveAnswer(attemptId, q.id, { text: '', choice: k }); }} />
              <span>{o}</span>
            </label>
          ))}
        </div>
      ) : (
        <>
          <Textarea
            autoFocus autoGrow value={text} onChange={(e) => setText(e.target.value)}
            rows={mono ? 3 : q.type === 'short' ? 5 : 9}
            spellCheck={!mono}
            placeholder={mono ? '$ your command' : 'Explain in your own words, as if to an interviewer…'}
            className={cx(mono && 'font-mono text-[13px]')}
            onKeyDown={(e) => { if (e.key === 'Tab' && mono) { e.preventDefault(); setText(text + '  '); } }}
          />
          <div className="mt-1 text-right text-[11.5px] text-faint">{saved ? 'Saved' : 'Saving…'} · {text.trim() ? text.trim().split(/\s+/).length : 0} words</div>
        </>
      )}
    </Panel>
  );
}

const GRADES: { v: SelfGrade; label: string; tone: string }[] = [
  { v: 0, label: 'Missed', tone: 'border-danger/40 bg-danger-soft text-danger' },
  { v: 1, label: 'Partial', tone: 'border-warn/40 bg-warn-soft text-warn' },
  { v: 2, label: 'Solid', tone: 'border-accent/40 bg-accent-soft text-accent' },
];

function Review({ attemptId, title, questions, answers, score, activeSeconds, weak }: { attemptId: string; title: string; questions: Question[]; answers: Record<string, Answer>; score?: number; activeSeconds: number; weak: string[] }) {
  const toast = useToast();
  const { pendingGrades } = scoreAttempt(questions, answers);
  const prevPending = useRef(pendingGrades);
  useEffect(() => {
    if (prevPending.current > 0 && pendingGrades === 0) toast(weak.length ? `${weak.length} concept${weak.length > 1 ? 's' : ''} added to revision.` : 'Graded. Nothing weak this time.');
    prevPending.current = pendingGrades;
  }, [pendingGrades, weak.length, toast]);

  return (
    <div>
      <PageHeader title={title}
        subtitle={pendingGrades ? `Grade ${pendingGrades} written answer${pendingGrades > 1 ? 's' : ''} against the reference to get your score.` : `Score ${score}% · ${formatMinutes(activeSeconds / 60)} active`}
        actions={<Link to="/quiz?tab=history"><Button>All results</Button></Link>} />
      {!pendingGrades && weak.length > 0 && (
        <Panel className="mb-5 px-4 py-3 text-[13px]">
          <span className="text-muted">Added to revision: </span>{weak.join(', ')}. <Link to="/revision" className="text-accent">Open revision</Link>
        </Panel>
      )}
      <div className="space-y-4">
        {questions.map((q, k) => {
          const a = answers[q.id] ?? { text: '' };
          const blank = q.type !== 'mcq' && !a.text.trim();
          return (
            <Panel key={q.id} className="p-4 md:p-5">
              <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
                <span className="tabular">Question {k + 1}</span><Badge>{q.tech}</Badge><span>{QUESTION_TYPE_LABEL[q.type]}</span><span className="text-faint">· {q.concept}</span>
              </div>
              <p className="mb-3 text-[14.5px] font-medium whitespace-pre-wrap">{q.prompt}</p>

              {q.type === 'mcq' ? (
                <ul className="mb-3 space-y-1.5">
                  {q.options?.map((o, j) => (
                    <li key={j} className={cx('flex items-start gap-2 rounded-md border px-3 py-1.5 text-[13.5px]',
                      j === q.correctIndex ? 'border-accent/40 bg-accent-soft' : j === a.choice ? 'border-danger/40 bg-danger-soft' : 'border-line')}>
                      {j === q.correctIndex ? <Check size={14} className="mt-0.5 text-accent" /> : j === a.choice ? <X size={14} className="mt-0.5 text-danger" /> : <span className="w-3.5" />}
                      {o}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mb-3 grid gap-3 md:grid-cols-2">
                  <div>
                    <div className="mb-1 text-[11.5px] font-medium text-faint uppercase">Your answer</div>
                    <div className={cx('min-h-[3rem] rounded-md border border-line bg-subtle px-3 py-2 text-[13.5px] whitespace-pre-wrap', q.type === 'command' && 'font-mono text-[13px]')}>
                      {a.text.trim() || <span className="text-faint">No answer</span>}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11.5px] font-medium text-faint uppercase">Reference</div>
                    <div className={cx('rounded-md border border-line px-3 py-2 text-[13.5px] whitespace-pre-wrap', q.type === 'command' && 'font-mono text-[13px]')}>{q.reference}</div>
                  </div>
                </div>
              )}
              {q.type === 'mcq' && <p className="mb-3 text-[13px] text-muted">{q.reference}</p>}
              {q.explanation && <p className="mb-3 text-[13px] text-muted"><strong className="text-fg">Why: </strong>{q.explanation}</p>}

              <div className="flex flex-wrap items-center gap-2">
                {q.type !== 'mcq' && !blank && GRADES.map((g) => (
                  <button key={g.v} onClick={() => void gradeAnswer(attemptId, q.id, { selfGrade: g.v })}
                    className={cx('h-7 rounded-md border px-2.5 text-[12.5px] font-medium', a.selfGrade === g.v ? g.tone : 'border-line text-muted hover:bg-hover')}>
                    {g.label}
                  </button>
                ))}
                {blank && <Badge tone="danger">Unanswered · counts as missed</Badge>}
                {q.type === 'mcq' && (a.choice === q.correctIndex ? <Badge tone="accent">Correct</Badge> : <Badge tone="danger">{a.choice === undefined ? 'Unanswered' : 'Incorrect'}</Badge>)}
                <button onClick={() => void gradeAnswer(attemptId, q.id, { weak: !a.weak })}
                  className={cx('ml-auto flex h-7 items-center gap-1 rounded-md border px-2 text-[12.5px]', a.weak ? 'border-warn/40 bg-warn-soft text-warn' : 'border-line text-muted hover:bg-hover')}
                  title="Send this concept to revision even if you got it right">
                  <Flag size={12} /> {a.weak ? 'Marked weak' : 'Mark weak'}
                </button>
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
