import { useEffect, useMemo, useState } from 'react';
import { diffDocuments, stableStringify } from './lib/diff';
import { generateChangelog } from './lib/generate';
import type { Change, ChangeSet } from './lib/types';
import { clip } from './lib/text';
import { COLLECTIONS, SAMPLE, clone, newId, type Doc, type Section, type Version } from './doc';
import { workerProvider } from './ai';

const STORE = 'release-notes-writer:v1';
const REPO = 'https://github.com/arhamj951/release-notes-writer';

type Notes =
  | { state: 'idle' }
  | { state: 'writing'; key: string }
  | { state: 'ready'; key: string; summary: string; bullets: string[]; byAI: boolean };

const firstVersion = (): Version => ({
  number: 1, publishedAt: new Date().toISOString(), doc: clone(SAMPLE),
  summary: 'First published version.', bullets: [], byAI: false,
});

function load(): { versions: Version[]; draft: Doc } {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    if (saved?.versions?.length && saved.draft) return saved;
  } catch { /* start fresh */ }
  const v = firstVersion();
  return { versions: [v], draft: clone(v.doc) };
}

/** Plain-language notes built from the change list alone. Used when the AI is unavailable. */
function plainNotes(set: ChangeSet) {
  const bullets = set.changes.map((c) =>
    c.kind === 'added' ? `Added "${c.label}"` :
    c.kind === 'removed' ? `Removed "${c.label}"` :
    c.collection === 'title' ? `Renamed the document to "${c.fields[0]?.after}"` :
    `Updated "${c.label}"`);
  const { added, removed, changed } = set.stats;
  const parts = [added && `${added} added`, removed && `${removed} removed`, changed && `${changed} updated`].filter(Boolean);
  return { summary: `${parts.join(', ')}.`.replace(/^./, (m) => m.toUpperCase()), bullets };
}

export function App() {
  const [{ versions, draft }, setState] = useState(load);
  const [notes, setNotes] = useState<Notes>({ state: 'idle' });
  const latest = versions[versions.length - 1]!;

  useEffect(() => { localStorage.setItem(STORE, JSON.stringify({ versions, draft })); }, [versions, draft]);

  const changes = useMemo(() => diffDocuments(latest.doc, draft, COLLECTIONS), [latest, draft]);
  const changeKey = useMemo(() => stableStringify(changes.changes), [changes]);
  const current = notes.state !== 'idle' && notes.key === changeKey ? notes : null;

  const setDraft = (fn: (d: Doc) => Doc) => setState((s) => ({ ...s, draft: fn(clone(s.draft)) }));
  const editSection = (id: string, patch: Partial<Section>) =>
    setDraft((d) => ({ ...d, sections: d.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const move = (i: number, by: number) => setDraft((d) => {
    const j = i + by;
    if (j < 0 || j >= d.sections.length) return d;
    [d.sections[i], d.sections[j]] = [d.sections[j]!, d.sections[i]!];
    return d;
  });

  async function writeNotes() {
    const key = changeKey;
    setNotes({ state: 'writing', key });
    const out = await generateChangelog(changes, { provider: workerProvider, audience: 'people who use this guide', subject: 'guide', maxBullets: 5, timeoutMs: 25_000, onError: (e) => console.warn('Release notes: AI unavailable', e) });
    setNotes(out ? { state: 'ready', key, summary: out.summary, bullets: out.bullets, byAI: true } : { state: 'ready', key, ...plainNotes(changes), byAI: false });
  }

  function publish() {
    const n = current?.state === 'ready' ? current : { ...plainNotes(changes), byAI: false };
    const v: Version = { number: latest.number + 1, publishedAt: new Date().toISOString(), doc: clone(draft), summary: n.summary, bullets: n.bullets, byAI: n.byAI };
    setState((s) => ({ ...s, versions: [...s.versions, v] }));
    setNotes({ state: 'idle' });
  }

  function reset() {
    const v = firstVersion();
    setState({ versions: [v], draft: clone(v.doc) });
    setNotes({ state: 'idle' });
  }

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Release Notes Writer</h1>
          <p className="lede">Edit the guide below. The app works out exactly what changed since the last published version, and AI turns that into release notes for readers.</p>
        </div>
        <nav className="top-links">
          <button className="ghost" onClick={reset}>Start over</button>
          <a className="ghost" href={REPO}>Code on GitHub</a>
        </nav>
      </header>

      <main className="grid">
        <section className="panel editor" aria-labelledby="draft-h">
          <div className="panel-head">
            <h2 id="draft-h">Draft</h2>
            <span className="tag">Editing on top of v{latest.number}</span>
          </div>
          <label className="field">
            <span>Title</span>
            <input value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
          </label>
          <ol className="sections">
            {draft.sections.map((s, i) => (
              <li key={s.id} className="section">
                <input className="heading" aria-label="Section heading" value={s.heading} placeholder="Section heading" onChange={(e) => editSection(s.id, { heading: e.target.value })} />
                <textarea aria-label="Section text" value={s.body} rows={3} placeholder="Write something" onChange={(e) => editSection(s.id, { body: e.target.value })} />
                <div className="row-tools">
                  <button onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${s.heading || 'section'} up`}>Move up</button>
                  <button onClick={() => move(i, 1)} disabled={i === draft.sections.length - 1} aria-label={`Move ${s.heading || 'section'} down`}>Move down</button>
                  <button className="danger" onClick={() => setDraft((d) => ({ ...d, sections: d.sections.filter((x) => x.id !== s.id) }))}>Remove</button>
                </div>
              </li>
            ))}
          </ol>
          <button className="add" onClick={() => setDraft((d) => ({ ...d, sections: [...d.sections, { id: newId(), heading: '', body: '' }] }))}>Add a section</button>
        </section>

        <aside className="side">
          <section className="panel" aria-labelledby="changes-h" aria-live="polite">
            <div className="panel-head">
              <h2 id="changes-h">What changed</h2>
              <span className="tag">{changes.changes.length} {changes.changes.length === 1 ? 'change' : 'changes'}</span>
            </div>
            {changes.isEmpty ? (
              <p className="empty">Nothing yet. Edit a section, add one or remove one. Moving sections around doesn't count as a change.</p>
            ) : (
              <ul className="changes">{changes.changes.map((c) => <ChangeRow key={`${c.collection}:${c.id}`} c={c} />)}</ul>
            )}
          </section>

          <section className="panel notes" aria-labelledby="notes-h" aria-live="polite">
            <div className="panel-head">
              <h2 id="notes-h">Release notes for v{latest.number + 1}</h2>
            </div>
            {current?.state === 'ready' ? (
              <div className="draft-notes">
                <p className="summary">{current.summary}</p>
                {current.bullets.length > 0 && <ul>{current.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
                <p className="source">{current.byAI ? 'Written by AI from the change list.' : "The AI didn't respond, so this is a plain list of the changes."}</p>
              </div>
            ) : (
              <p className="empty">{current?.state === 'writing' ? 'Writing…' : changes.isEmpty ? 'Make a change first.' : 'Ready when you are.'}</p>
            )}
            <div className="actions">
              <button className="secondary" onClick={writeNotes} disabled={changes.isEmpty || current?.state === 'writing'}>
                {current?.state === 'ready' ? 'Write them again' : 'Write release notes'}
              </button>
              <button className="primary" onClick={publish} disabled={changes.isEmpty || current?.state === 'writing'}>Publish v{latest.number + 1}</button>
            </div>
          </section>

          <section className="panel" aria-labelledby="history-h">
            <div className="panel-head"><h2 id="history-h">Published versions</h2></div>
            <ol className="history" reversed>
              {[...versions].reverse().map((v) => (
                <li key={v.number}>
                  <div className="v-head"><strong>v{v.number}</strong><time dateTime={v.publishedAt}>{new Date(v.publishedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</time></div>
                  <p>{v.summary}</p>
                  {v.bullets.length > 0 && <ul>{v.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </main>

      <footer className="foot">
        Built by <a href="https://arhamj951.github.io/">Arham Jamshaid</a>. The change list is worked out in code; AI only does the wording.
      </footer>
    </div>
  );
}

function ChangeRow({ c }: { c: Change }) {
  if (c.kind !== 'changed') {
    return <li className={`change ${c.kind}`}><span className="kind">{c.kind === 'added' ? 'Added' : 'Removed'}</span><span className="what">{c.label}</span></li>;
  }
  return (
    <li className="change changed">
      <span className="kind">Edited</span><span className="what">{c.label}</span>
      {c.fields.map((f) => (
        <div key={f.field} className="delta">
          <span className="f">{f.field === 'body' ? 'Text' : f.field === 'heading' ? 'Heading' : 'Title'}</span>
          <del>{clip(f.before ?? '', 140)}</del>
          <ins>{clip(f.after ?? '', 140)}</ins>
        </div>
      ))}
    </li>
  );
}
