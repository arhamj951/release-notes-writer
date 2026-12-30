import { useEffect, useMemo, useRef, useState } from 'react';
import { COLLECTIONS, SAMPLE, clone, exampleEdit, firstVersion, newId, type Doc, type Section } from './doc';
import { workerProvider } from './ai';
import { diffDocuments, stableStringify } from './lib/diff';
import { renderChangelog } from './lib/export';
import { generateChangelog } from './lib/generate';
import { createWorkspace, edit, moveSection, publish as publishVersion, redo, startOver, undo } from './lib/history';
import { matchSections } from './lib/import';
import { AUDIENCES, TONES, fromNotesDraft, plainNotes, selectChanges, toNotesDraft, type NotesDraft } from './lib/notes';
import { parseSaved, type Saved } from './lib/storage';
import { ChangeList } from './components/ChangeList';
import { CompareDialog } from './components/CompareDialog';
import { ModeToggle } from './components/DiffView';
import { DraftEditor } from './components/DraftEditor';
import { download } from './components/ExportNotes';
import { ImportDialog } from './components/ImportDialog';
import { NotesPanel } from './components/NotesPanel';
import { Toast, type ToastMessage } from './components/Toast';
import { VersionDialog } from './components/VersionDialog';
import { VersionsPanel } from './components/VersionsPanel';

const STORE = 'release-notes-writer:v1';
const REPO = 'https://github.com/arhamj951/release-notes-writer';
/** The AI worker refuses longer messages than this. */
const MAX_USER_MESSAGE = 12_000;

type Dialog = { type: 'import' } | { type: 'version'; number: number } | { type: 'compare'; from: string; to: string };

function load(): Saved {
  try {
    const saved = parseSaved(localStorage.getItem(STORE));
    if (saved) return saved;
  } catch { /* storage is blocked: start fresh */ }
  const v = firstVersion();
  return { versions: [v], draft: v.doc, notes: null, excluded: [], mode: 'inline', audience: 'readers', tone: 'plain' };
}

export function App() {
  const [saved] = useState(load);
  const [work, setWork] = useState(() => createWorkspace(saved.versions, saved.draft));
  const [notes, setNotes] = useState(saved.notes);
  const [excluded, setExcluded] = useState(saved.excluded);
  const [mode, setMode] = useState(saved.mode);
  const [audience, setAudience] = useState(saved.audience);
  const [tone, setTone] = useState(saved.tone);
  const [writing, setWriting] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const job = useRef<AbortController | null>(null);
  const toastId = useRef(0);

  const { versions, draft } = work;
  const latest = versions[versions.length - 1]!;
  const next = latest.number + 1;

  useEffect(() => {
    const data: Saved = { versions, draft, notes, excluded, mode, audience, tone };
    try { localStorage.setItem(STORE, JSON.stringify(data)); setSaveFailed(false); } catch { setSaveFailed(true); }
  }, [versions, draft, notes, excluded, mode, audience, tone]);

  const changes = useMemo(() => diffDocuments(latest.doc, draft, COLLECTIONS), [latest, draft]);
  const included = useMemo(() => selectChanges(changes, excluded), [changes, excluded]);
  const notesKey = useMemo(() => stableStringify(included.changes), [included]);
  const isSample = useMemo(() => stableStringify(latest.doc) === stableStringify(SAMPLE), [latest]);

  const say = (text: string, action?: ToastMessage['action']) => setToast({ id: ++toastId.current, text, action });
  const doUndo = () => { setToast(null); setWork(undo); };
  const doRedo = () => { setToast(null); setWork(redo); };

  /** Every draft edit goes through here. A message means the edit is big enough to offer undo on the spot. */
  function change(fn: (d: Doc) => Doc, opts: { field?: string; message?: string } = {}) {
    const now = Date.now();
    setWork((w) => edit(w, fn(w.draft), opts.field, now));
    if (opts.message) say(opts.message, { label: 'Undo', run: doUndo });
    else setToast(null);
  }
  const editSection = (id: string, patch: Partial<Section>) =>
    change((d) => ({ ...d, sections: d.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) }), { field: `${id}:${Object.keys(patch)}` });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || dialog) return;
      if (e.target instanceof Element && e.target.closest('[data-own-undo]')) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && !(key === 'y' && e.ctrlKey)) return;
      e.preventDefault();
      if (key === 'y' || e.shiftKey) doRedo(); else doUndo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog]);

  function stopWriting() {
    const running = job.current;
    job.current = null;
    running?.abort();
    setWriting(false);
  }

  function replaceNotes(fresh: NotesDraft) {
    const old = notes;
    setNotes(fresh);
    if (old?.edited && fromNotesDraft(old)) say('Your edited notes were replaced.', { label: 'Undo', run: () => setNotes(old) });
  }

  async function writeNotes() {
    const mine = new AbortController();
    job.current = mine;
    setWriting(true);
    const out = await generateChangelog(included, {
      provider: workerProvider, signal: mine.signal, timeoutMs: 25_000, maxBullets: 5, maxUserLength: MAX_USER_MESSAGE,
      audience: AUDIENCES.find((a) => a.id === audience)!.audience, styleNotes: TONES.find((t) => t.id === tone)!.style,
      onError: (e) => { if (job.current === mine) console.warn('Release notes: AI unavailable', e); },
    });
    if (job.current !== mine) return;
    job.current = null;
    setWriting(false);
    replaceNotes(out ? toNotesDraft(out, notesKey, 'ai') : toNotesDraft(plainNotes(included), notesKey, 'fallback'));
  }

  function usePlain() {
    stopWriting();
    replaceNotes(toNotesDraft(plainNotes(included), notesKey, 'plain'));
  }

  function publish() {
    const own = notes && fromNotesDraft(notes);
    const text = own ?? plainNotes(included);
    const byAI = !!own && notes?.source === 'ai';
    setWork((w) => publishVersion(w, { publishedAt: new Date().toISOString(), ...text, byAI, ...(byAI && notes?.edited ? { edited: true } : {}) }));
    setNotes(null);
    setExcluded([]);
    say(`Published v${next}.`, { label: `Open v${next}`, run: () => setDialog({ type: 'version', number: next }) });
  }

  function reset() {
    const first = firstVersion();
    stopWriting();
    setWork((w) => startOver(w, first));
    setNotes(null);
    setExcluded([]);
    say('Started over with the sample guide.', { label: 'Undo', run: () => { doUndo(); setNotes(notes); setExcluded(excluded); } });
  }

  function restore(n: number) {
    const v = versions.find((x) => x.number === n)!;
    change(() => clone(v.doc), { message: `v${n} is back in the draft.` });
    setDialog(null);
  }

  function importDoc(title: string | null, sections: { heading: string; body: string }[]) {
    const matched = matchSections(sections, latest.doc, newId);
    change((d) => ({ title: title ?? d.title, sections: matched }), { message: `Imported ${matched.length} ${matched.length === 1 ? 'section' : 'sections'}.` });
    setDialog(null);
  }

  function openCompare(n?: number) {
    const from = n ?? (changes.isEmpty && versions.length > 1 ? versions[versions.length - 2]!.number : latest.number);
    const to = from === latest.number ? 'draft' : String(latest.number);
    setDialog({ type: 'compare', from: String(from), to });
  }

  const count = changes.changes.length;
  const viewed = dialog?.type === 'version' ? versions.find((v) => v.number === dialog.number) : undefined;
  const noteText = notes && fromNotesDraft(notes);

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Release Notes Writer</h1>
          <p>Edit a document, see exactly what changed, and publish it with notes for readers.</p>
        </div>
        <nav className="tools" aria-label="Site">
          <button className="btn" onClick={reset}>Start over</button>
          <a className="btn" href={REPO}>Code on GitHub</a>
          <a className="link" href="https://arhamj951.github.io/">By Arham Jamshaid</a>
        </nav>
      </header>

      <main className="grid">
        <DraftEditor
          draft={draft} base={latest.number} canUndo={work.past.length > 0} canRedo={work.future.length > 0} saveFailed={saveFailed}
          onTitle={(title) => change((d) => ({ ...d, title }), { field: 'title' })}
          onSection={editSection}
          onMove={(id, by) => change((d) => moveSection(d, id, by))}
          onRemove={(s) => change((d) => ({ ...d, sections: d.sections.filter((x) => x.id !== s.id) }), { message: `Removed "${s.heading.trim() || 'untitled section'}".` })}
          onAdd={() => { const id = newId(); change((d) => ({ ...d, sections: [...d.sections, { id, heading: '', body: '' }] })); return id; }}
          onUndo={doUndo} onRedo={doRedo} onImport={() => setDialog({ type: 'import' })}
        />

        <div className="side">
          <section className="panel" aria-labelledby="changes-h">
            <div className="panel-head">
              <div><h2 id="changes-h">What changed</h2><span className="small" role="status">{count ? `${count} ${count === 1 ? 'change' : 'changes'} since v${latest.number}` : `Same as v${latest.number}`}</span></div>
              {count > 0 && <ModeToggle mode={mode} onChange={setMode} />}
            </div>
            {count > 0 ? (
              <>
                <ChangeList changes={changes.changes} mode={mode} excluded={excluded} onToggle={(id) => setExcluded((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))} />
                <p className="small">Untick a change to leave it out of the notes. Moving a section isn't counted as a change.</p>
              </>
            ) : (
              <>
                <p className="soft">Edit the draft and every change shows up here, word by word. Moving a section isn't counted as a change.</p>
                {isSample && <button className="btn primary" onClick={() => change(exampleEdit, { message: 'Made four example changes.' })}>Try an example edit</button>}
              </>
            )}
          </section>

          <NotesPanel
            next={next} hasChanges={count > 0} hasIncluded={!included.isEmpty} writing={writing} notes={notes} stale={notes?.key !== notesKey}
            preview={{ title: draft.title, number: next, summary: noteText?.summary ?? '', bullets: noteText?.bullets ?? [] }}
            audience={audience} tone={tone} onAudience={setAudience} onTone={setTone}
            onWrite={writeNotes} onPlain={usePlain} onPublish={publish}
            onEdit={(patch) => setNotes((n) => n && { ...n, ...patch, edited: true })}
          />

          <VersionsPanel
            versions={versions} onOpen={(number) => setDialog({ type: 'version', number })} onCompare={() => openCompare()}
            onChangelog={() => {
              download('CHANGELOG.md', renderChangelog(latest.doc.title, versions.map((v) => ({ ...v, title: v.doc.title }))), 'text/markdown');
              say('Downloading CHANGELOG.md.');
            }}
          />
        </div>
      </main>

      <footer className="small">Code finds the changes. AI only does the wording. Your document stays in this browser, apart from the change list sent to the AI when you ask for notes.</footer>

      {dialog?.type === 'import' && <ImportDialog onImport={importDoc} onClose={() => setDialog(null)} />}
      {dialog?.type === 'compare' && <CompareDialog versions={versions} draft={draft} from={dialog.from} to={dialog.to} mode={mode} onMode={setMode} onClose={() => setDialog(null)} />}
      {viewed && <VersionDialog version={viewed} isDraft={stableStringify(viewed.doc) === stableStringify(draft)} onRestore={() => restore(viewed.number)} onCompare={() => openCompare(viewed.number)} onClose={() => setDialog(null)} />}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </div>
  );
}
