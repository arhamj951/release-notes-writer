import type { Version } from '../doc';
import { ExportNotes } from './ExportNotes';
import { Modal } from './Modal';
import { when } from './VersionsPanel';

interface Props { version: Version; isDraft: boolean; onRestore: () => void; onCompare: () => void; onClose: () => void }

export function VersionDialog({ version: v, isDraft, onRestore, onCompare, onClose }: Props) {
  return (
    <Modal title={`Version ${v.number}`} onClose={onClose} actions={<>
      <button className="btn primary" onClick={onRestore} disabled={isDraft}>{isDraft ? 'The draft already matches this' : `Put v${v.number} back in the draft`}</button>
      <button className="btn" onClick={onCompare}>Compare with another</button>
    </>}>
      <p className="small">Published {when(v.publishedAt)}</p>
      <h3>Release notes</h3>
      {v.summary && <p>{v.summary}</p>}
      {v.bullets.length > 0 && <ul className="bullets">{v.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
      {!v.summary && !v.bullets.length && <p className="small">No notes for this version.</p>}
      {v.byAI && <p className="small">{v.edited ? 'Written by AI, then edited by hand.' : 'Written by AI.'}</p>}
      <details><summary>Copy or download these notes</summary>
        <ExportNotes notes={{ title: v.doc.title, number: v.number, publishedAt: v.publishedAt, summary: v.summary, bullets: v.bullets }} />
      </details>
      <article className="reader">
        <h3>{v.doc.title || 'Untitled document'}</h3>
        {v.doc.sections.map((s) => <section key={s.id}><h4>{s.heading || 'Untitled section'}</h4><p className="diff">{s.body}</p></section>)}
      </article>
    </Modal>
  );
}
