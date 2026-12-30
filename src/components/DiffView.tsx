import { useMemo, useState } from 'react';
import { condense, diffWords, type ViewSegment } from '../lib/words';
import type { DiffMode } from '../lib/storage';

const Part = ({ s }: { s: ViewSegment }) =>
  s.type === 'del' ? <del>{s.text}</del> :
  s.type === 'ins' ? <ins>{s.text}</ins> :
  s.type === 'gap' ? <span className="gap"><span aria-hidden="true"> … </span><span className="sr">(unchanged text hidden)</span></span> : <>{s.text}</>;

export function DiffView({ before, after, mode }: { before: string; after: string; mode: DiffMode }) {
  const [full, setFull] = useState(false);
  const segments = useMemo(() => diffWords(before, after), [before, after]);
  const short = useMemo(() => condense(segments), [segments]);
  const folds = short.some((s) => s.type === 'gap');
  const shown: ViewSegment[] = full ? segments : short;
  const side = (skip: 'del' | 'ins') => shown.map((s, i) => (s.type === skip ? null : <Part key={i} s={s} />));

  return (
    <>
      {mode === 'inline' ? (
        <p className="diff">{shown.map((s, i) => <Part key={i} s={s} />)}</p>
      ) : (
        <div className="split">
          <div><span className="small">Before</span><p className="diff">{before ? side('ins') : <span className="small">Empty</span>}</p></div>
          <div><span className="small">After</span><p className="diff">{after ? side('del') : <span className="small">Empty</span>}</p></div>
        </div>
      )}
      {folds && <button className="btn quiet" aria-expanded={full} onClick={() => setFull(!full)}>{full ? 'Show only the changed parts' : 'Show the full text'}</button>}
    </>
  );
}

export function ModeToggle({ mode, onChange }: { mode: DiffMode; onChange: (m: DiffMode) => void }) {
  return (
    <div className="toggle" role="group" aria-label="How to show edits">
      <button aria-pressed={mode === 'inline'} onClick={() => onChange('inline')}>Inline</button>
      <button aria-pressed={mode === 'split'} onClick={() => onChange('split')}>Side by side</button>
    </div>
  );
}
