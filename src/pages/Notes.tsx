import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { BrainCircuit, FileQuestion, Pin, PinOff, Plus, Trash2 } from 'lucide-react';
import { db } from '@/db/db';
import type { Note, StickyColor, StickyNote, Tech } from '@/db/types';
import { STICKY_COLORS, TECHS } from '@/db/types';
import { addSticky, createNote, deleteNote, deleteSticky, noteToRevision, updateNote, updateSticky } from '@/db/actions';
import { useDebounced } from '@/state/hooks';
import { useToast } from '@/state/toast';
import { Badge, Button, cx, Empty, IconButton, Input, PageHeader, Panel, Select, Tabs, Textarea } from '@/components/ui';
import { QuestionEditor } from './QuizLab';

const Markdown = lazy(() => import('@/components/Markdown'));

type Tab = 'quick' | 'tech' | 'board';

export default function Notes() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'quick';
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim().toLowerCase(), 200);
  return (
    <div>
      <PageHeader title="Notes" subtitle="Everything saves as you type." actions={<Input className="w-56" placeholder="Search all notes…" value={q} onChange={(e) => setQ(e.target.value)} />} />
      <div className="mb-5">
        <Tabs value={tab} onChange={(v) => setParams({ tab: v })} items={[{ value: 'quick', label: 'Quick notes' }, { value: 'tech', label: 'Technical notes' }, { value: 'board', label: 'Sticky board' }]} />
      </div>
      {tab === 'quick' && <QuickNotes query={dq} />}
      {tab === 'tech' && <TechNotes query={dq} selected={params.get('id')} onSelect={(id) => setParams(id ? { tab: 'tech', id } : { tab: 'tech' })} />}
      {tab === 'board' && <Board query={dq} />}
    </div>
  );
}

function matches(n: Note, q: string) {
  return !q || (n.title + ' ' + n.body + ' ' + n.tags.join(' ')).toLowerCase().includes(q);
}

function parseTags(s: string): string[] {
  return [...new Set(s.split(/[,\s]+/).map((x) => x.replace(/^#/, '').trim().toLowerCase()).filter(Boolean))];
}

// ───────── quick notes ─────────
function QuickNotes({ query }: { query: string }) {
  const [draft, setDraft] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const notes = useLiveQuery(() => db.notes.where('kind').equals('quick').reverse().sortBy('updatedAt'), []);
  const tags = useMemo(() => [...new Set((notes ?? []).flatMap((n) => n.tags))].sort(), [notes]);
  const shown = (notes ?? []).filter((n) => matches(n, query) && (!tag || n.tags.includes(tag)))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));

  const capture = async () => {
    const text = draft.trim();
    if (!text) return;
    const found = text.match(/#[\w-]+/g)?.map((x) => x.slice(1).toLowerCase()) ?? [];
    await createNote('quick', { body: text, tags: found });
    setDraft('');
  };

  return (
    <div>
      <Panel className="mb-5 p-2">
        <Textarea autoGrow rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} className="border-0 focus:border-0"
          placeholder="Capture a thought, command or question… use #tags. Enter to save, Shift+Enter for a new line."
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void capture(); } }} />
      </Panel>
      {tags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {tags.map((x) => (
            <button key={x} onClick={() => setTag(tag === x ? null : x)} className={cx('rounded border px-1.5 py-px text-[12px]', tag === x ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:bg-hover')}>#{x}</button>
          ))}
        </div>
      )}
      {notes && shown.length === 0 ? <Empty title={query || tag ? 'No matching notes' : 'No quick notes yet'}>Quick notes are for fast capture. Move anything worth keeping into a technical note.</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((n) => <QuickNote key={n.id} n={n} />)}
        </div>
      )}
    </div>
  );
}

function QuickNote({ n }: { n: Note }) {
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(n.body);
  const toast = useToast();
  useEffect(() => { if (!editing) setBody(n.body); }, [n.body, editing]);
  useEffect(() => {
    if (!editing || body === n.body) return;
    const id = setTimeout(() => void updateNote(n.id, { body, tags: body.match(/#[\w-]+/g)?.map((x) => x.slice(1).toLowerCase()) ?? n.tags }), 400);
    return () => clearTimeout(id);
  }, [body]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Panel className="group flex flex-col p-3">
      {editing
        ? <Textarea autoFocus autoGrow value={body} onChange={(e) => setBody(e.target.value)} onBlur={() => setEditing(false)} className="min-h-24" />
        : <button className="flex-1 text-left text-[13.5px] whitespace-pre-wrap" onClick={() => setEditing(true)}>{n.body || <span className="text-faint">Empty</span>}</button>}
      <div className="mt-2 flex items-center gap-1 text-[11.5px] text-faint">
        <span className="flex-1">{new Date(n.updatedAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
        <IconButton label={n.pinned ? 'Unpin from overview' : 'Pin to overview'} onClick={() => void updateNote(n.id, { pinned: !n.pinned })}>{n.pinned ? <PinOff size={13} /> : <Pin size={13} />}</IconButton>
        <IconButton label="Move to technical notes" onClick={() => { void updateNote(n.id, { kind: 'tech', title: n.body.split('\n')[0].slice(0, 80) }); toast('Moved to technical notes'); }}><Plus size={13} /></IconButton>
        <IconButton label="Delete note" onClick={() => { void deleteNote(n.id); toast('Note deleted', { action: { label: 'Undo', run: () => void db.notes.add(n) } }); }}><Trash2 size={13} /></IconButton>
      </div>
    </Panel>
  );
}

// ───────── technical notes ─────────
function TechNotes({ query, selected, onSelect }: { query: string; selected: string | null; onSelect: (id: string | null) => void }) {
  const [tech, setTech] = useState<Tech | ''>('');
  const notes = useLiveQuery(() => db.notes.where('kind').equals('tech').reverse().sortBy('updatedAt'), []);
  const shown = (notes ?? []).filter((n) => matches(n, query) && (!tech || n.tech === tech));
  const grouped = useMemo(() => {
    const m = new Map<string, Note[]>();
    for (const n of shown) m.set(n.tech ?? 'General', [...(m.get(n.tech ?? 'General') ?? []), n]);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [shown]);
  const current = notes?.find((n) => n.id === selected);

  const create = async () => {
    const n = await createNote('tech', { title: 'Untitled', tech: tech || 'Linux' });
    onSelect(n.id);
  };

  return (
    <div className="grid gap-5 md:grid-cols-[260px_1fr]">
      <div className={cx(current && 'hidden md:block')}>
        <div className="mb-3 flex gap-2">
          <Select value={tech} onChange={(e) => setTech(e.target.value as Tech | '')}>
            <option value="">All technologies</option>{TECHS.map((x) => <option key={x}>{x}</option>)}
          </Select>
          <Button variant="primary" onClick={() => void create()}><Plus size={14} /></Button>
        </div>
        {notes && shown.length === 0 && <Empty title="No technical notes">Organise what you learn by technology, with Markdown and code blocks.</Empty>}
        <div className="space-y-4">
          {grouped.map(([g, list]) => (
            <div key={g}>
              <div className="mb-1 text-[11.5px] font-semibold text-faint uppercase">{g}</div>
              <ul className="space-y-px">
                {list.map((n) => (
                  <li key={n.id}>
                    <button onClick={() => onSelect(n.id)} className={cx('flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[13px]', n.id === selected ? 'bg-hover font-medium' : 'text-muted hover:bg-hover hover:text-fg')}>
                      {n.pinned && <Pin size={11} className="shrink-0 text-faint" />}
                      <span className="truncate">{n.title || 'Untitled'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="min-w-0">
        {current ? <TechEditor key={current.id} note={current} onBack={() => onSelect(null)} />
          : <div className="hidden md:block"><Empty title="Select a note" action={<Button size="sm" onClick={() => void create()}><Plus size={13} /> New note</Button>}>Notes can become quiz questions or revision items with one click.</Empty></div>}
      </div>
    </div>
  );
}

function TechEditor({ note, onBack }: { note: Note; onBack: () => void }) {
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [tags, setTags] = useState(note.tags.join(', '));
  const [mode, setMode] = useState<'write' | 'preview' | 'split'>(() => (note.body ? 'preview' : 'write'));
  const [qOpen, setQOpen] = useState(false);
  const [saved, setSaved] = useState(true);
  const toast = useToast();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setSaved(false);
    const id = setTimeout(() => { void updateNote(note.id, { title, body, tags: parseTags(tags) }).then(() => setSaved(true)); }, 500);
    return () => clearTimeout(id);
  }, [title, body, tags]); // eslint-disable-line react-hooks/exhaustive-deps

  const tech = note.tech ?? 'General';
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" className="md:hidden" onClick={onBack}>← Notes</Button>
        <Select className="w-40" value={tech} onChange={(e) => void updateNote(note.id, { tech: e.target.value as Tech })}>{TECHS.map((x) => <option key={x}>{x}</option>)}</Select>
        <Tabs value={mode} onChange={setMode} items={[{ value: 'write', label: 'Write' }, { value: 'split', label: 'Split' }, { value: 'preview', label: 'Preview' }]} />
        <span className="text-[11.5px] text-faint">{saved ? 'Saved' : 'Saving…'}</span>
        <div className="ml-auto flex items-center gap-0.5">
          <IconButton label={note.pinned ? 'Unpin from overview' : 'Pin to overview'} onClick={() => void updateNote(note.id, { pinned: !note.pinned })}>{note.pinned ? <PinOff size={15} /> : <Pin size={15} />}</IconButton>
          <IconButton label="Turn into a quiz question" onClick={() => setQOpen(true)}><FileQuestion size={15} /></IconButton>
          <IconButton label="Add to revision" onClick={async () => { await noteToRevision({ ...note, title, body }, tech); toast('Added to revision. First review tomorrow.'); }}><BrainCircuit size={15} /></IconButton>
          <IconButton label="Delete note" onClick={() => { if (confirm('Delete this note?')) { void deleteNote(note.id); onBack(); } }}><Trash2 size={15} /></IconButton>
        </div>
      </div>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="mb-2 w-full bg-transparent text-[20px] font-semibold tracking-tight outline-none placeholder:text-faint" />
      <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="tags, comma separated" className="mb-3 h-7 border-transparent bg-transparent px-0 text-[12.5px] text-muted focus:border-transparent" />
      <div className={cx('grid gap-4', mode === 'split' && 'lg:grid-cols-2')}>
        {mode !== 'preview' && (
          <Textarea autoGrow value={body} onChange={(e) => setBody(e.target.value)} rows={18} spellCheck
            placeholder={'## Heading\n\nWrite in Markdown.\n\n```bash\nsystemctl status nginx\n```'}
            className="min-h-[360px] font-mono text-[13px]"
            onKeyDown={(e) => {
              if (e.key === 'Tab') {
                e.preventDefault();
                const el = e.currentTarget; const s = el.selectionStart; const en = el.selectionEnd;
                const v = body.slice(0, s) + '  ' + body.slice(en);
                setBody(v);
                requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = s + 2; });
              }
            }} />
        )}
        {mode !== 'write' && (
          <Panel className="min-h-[200px] px-4 py-3">
            <Suspense fallback={<p className="text-[13px] text-faint">Rendering…</p>}>
              {body.trim() ? <Markdown>{body}</Markdown> : <p className="text-[13px] text-faint">Nothing to preview.</p>}
            </Suspense>
          </Panel>
        )}
      </div>
      {note.tags.length > 0 && <div className="mt-3 flex gap-1">{note.tags.map((x) => <Badge key={x}>#{x}</Badge>)}</div>}
      <QuestionEditor key={qOpen ? 'open' : 'closed'} open={qOpen} onClose={() => setQOpen(false)} preset={{ tech, concept: title, type: 'short', prompt: `Explain: ${title}`, reference: body, noteId: note.id }} />
    </div>
  );
}

// ───────── sticky board ─────────
const BOARD_W = 1400;
const BOARD_H = 900;
const STICKY_W = 200;

function Board({ query }: { query: string }) {
  const stickies = useLiveQuery(() => db.stickies.toArray(), []);
  const [color, setColor] = useState<StickyColor>('sand');
  const [filter, setFilter] = useState<StickyColor | ''>('');
  const board = useRef<HTMLDivElement>(null);

  const add = async () => {
    const el = board.current;
    const x = (el?.scrollLeft ?? 0) + 24 + Math.random() * 40;
    const y = (el?.scrollTop ?? 0) + 24 + Math.random() * 40;
    await addSticky(color, Math.round(x), Math.round(y));
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex gap-1">
          {STICKY_COLORS.map((c) => (
            <button key={c} aria-label={`Colour ${c}`} onClick={() => setColor(c)} className={cx('h-6 w-6 rounded border', color === c ? 'border-fg' : 'border-line')} style={{ background: `var(--sticky-${c})` }} />
          ))}
        </div>
        <Button variant="primary" onClick={() => void add()}><Plus size={14} /> Sticky</Button>
        <Select className="ml-auto w-40" value={filter} onChange={(e) => setFilter(e.target.value as StickyColor | '')}>
          <option value="">All colours</option>{STICKY_COLORS.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
      </div>
      <div ref={board} className="relative h-[70vh] overflow-auto rounded-lg border border-line bg-subtle">
        <div className="relative" style={{ width: BOARD_W, height: BOARD_H, backgroundImage: 'radial-gradient(var(--border) 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
          {stickies?.length === 0 && <p className="absolute top-6 left-6 text-[13px] text-faint">Drag notes anywhere. Positions are saved. Pin one to show it on the overview.</p>}
          {stickies?.map((s) => (
            <Sticky key={s.id} s={s} dim={(!!query && !s.text.toLowerCase().includes(query)) || (!!filter && s.color !== filter)} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Sticky({ s, dim }: { s: StickyNote; dim: boolean }) {
  const [pos, setPos] = useState({ x: s.x, y: s.y });
  const [text, setText] = useState(s.text);
  const drag = useRef<{ dx: number; dy: number; id: number } | null>(null);
  const toast = useToast();

  useEffect(() => { if (!drag.current) setPos({ x: s.x, y: s.y }); }, [s.x, s.y]);
  useEffect(() => {
    if (text === s.text) return;
    const id = setTimeout(() => void updateSticky(s.id, { text }), 400);
    return () => clearTimeout(id);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const onDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, id: e.pointerId };
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    setPos({
      x: Math.max(0, Math.min(BOARD_W - STICKY_W, e.clientX - drag.current.dx)),
      y: Math.max(0, Math.min(BOARD_H - 60, e.clientY - drag.current.dy)),
    });
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    void updateSticky(s.id, { x: Math.round(pos.x), y: Math.round(pos.y) });
  };

  return (
    <div className={cx('absolute flex flex-col rounded-md border border-black/5 shadow-sm transition-opacity', dim && 'opacity-30')}
      style={{ left: pos.x, top: pos.y, width: STICKY_W, background: `var(--sticky-${s.color})` }}>
      <div className="flex h-6 cursor-grab touch-none items-center justify-end gap-0.5 px-1 active:cursor-grabbing"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <button aria-label="Change colour" className="h-4 w-4 rounded-sm border border-black/10" style={{ background: `var(--sticky-${STICKY_COLORS[(STICKY_COLORS.indexOf(s.color) + 1) % STICKY_COLORS.length]})` }}
          onPointerDown={(e) => e.stopPropagation()} onClick={() => void updateSticky(s.id, { color: STICKY_COLORS[(STICKY_COLORS.indexOf(s.color) + 1) % STICKY_COLORS.length] })} />
        <button aria-label={s.pinned ? 'Unpin from overview' : 'Pin to overview'} className={cx('rounded p-0.5', s.pinned ? 'text-fg' : 'text-faint hover:text-fg')}
          onPointerDown={(e) => e.stopPropagation()} onClick={() => void updateSticky(s.id, { pinned: !s.pinned })}><Pin size={12} /></button>
        <button aria-label="Delete sticky" className="rounded p-0.5 text-faint hover:text-danger"
          onPointerDown={(e) => e.stopPropagation()} onClick={() => { void deleteSticky(s.id); toast('Sticky deleted', { action: { label: 'Undo', run: () => void db.stickies.add(s) } }); }}><Trash2 size={12} /></button>
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Write…" rows={4}
        className="resize-none bg-transparent px-2.5 pb-2.5 text-[13px] leading-snug outline-none placeholder:text-faint" />
    </div>
  );
}
