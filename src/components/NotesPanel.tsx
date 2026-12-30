import type { NotesDoc } from '../lib/export';
import { AUDIENCES, TONES, type AudienceId, type NotesDraft, type ToneId } from '../lib/notes';
import { ExportNotes } from './ExportNotes';

interface Props {
  next: number; hasChanges: boolean; hasIncluded: boolean; writing: boolean; notes: NotesDraft | null; stale: boolean; preview: NotesDoc;
  audience: AudienceId; tone: ToneId; onAudience: (a: AudienceId) => void; onTone: (t: ToneId) => void;
  onWrite: () => void; onPlain: () => void; onEdit: (patch: Partial<NotesDraft>) => void; onPublish: () => void;
}

const SOURCE = {
  ai: 'Written by AI from the change list. Check it and edit anything before you publish.',
  plain: 'A plain list of the changes, written without AI. Edit anything before you publish.',
  fallback: "The AI didn't respond, so this is a plain list of the changes. You can edit it, or try the AI again.",
};

export function NotesPanel(p: Props) {
  const { next, hasChanges, hasIncluded, writing, notes, stale } = p;
  const ready = hasChanges && notes && !writing ? notes : null;
  const status = writing ? 'Writing notes from the change list. This usually takes a few seconds.'
    : !hasChanges ? 'Notes are written from the change list, so make a change first.'
    : ready && stale ? 'The changes are different from when these notes were written. Check the notes, or write them again.'
    : ready ? SOURCE[ready.source]
    : hasIncluded ? 'Publish without notes and readers get a plain list of the changes.'
    : 'Every change is left out, so there is nothing to write about. Tick at least one.';

  return (
    <section className="panel" aria-labelledby="notes-h">
      <div className="panel-head"><h2 id="notes-h">Release notes for v{next}</h2></div>
      {hasChanges && (
        <div className="choices">
          <label className="field"><span>Written for</span>
            <select value={p.audience} onChange={(e) => p.onAudience(e.target.value as AudienceId)} disabled={writing}>{AUDIENCES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
          </label>
          <label className="field"><span>Style</span>
            <select value={p.tone} onChange={(e) => p.onTone(e.target.value as ToneId)} disabled={writing}>{TONES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
          </label>
        </div>
      )}
      {ready && (
        <div className="notes-edit" data-own-undo>
          <label className="field"><span>Summary</span><textarea rows={2} value={ready.summary} onChange={(e) => p.onEdit({ summary: e.target.value })} /></label>
          <label className="field"><span>Points, one per line</span><textarea rows={4} value={ready.points} onChange={(e) => p.onEdit({ points: e.target.value })} /></label>
        </div>
      )}
      <p className={ready && (stale || ready.source === 'fallback') ? 'note' : 'small'} role="status">{status}</p>
      <div className="actions">
        {ready && <button className="btn primary" onClick={p.onPublish}>Publish v{next}</button>}
        {writing
          ? <button className="btn" onClick={p.onPlain}>Stop and use a plain list</button>
          : <>
              <button className={`btn${ready ? '' : ' primary'}`} onClick={p.onWrite} disabled={!hasIncluded}>{ready ? 'Write again with AI' : 'Write notes with AI'}</button>
              <button className="btn" onClick={p.onPlain} disabled={!hasIncluded}>Use a plain list</button>
            </>}
        {!ready && !writing && <button className="btn" onClick={p.onPublish} disabled={!hasChanges}>Publish v{next}</button>}
      </div>
      {ready && <details><summary>Copy or download these notes</summary><ExportNotes notes={p.preview} /></details>}
    </section>
  );
}
