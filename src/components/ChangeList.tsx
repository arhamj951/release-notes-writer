import type { Change } from '../lib/types';
import type { DiffMode } from '../lib/storage';
import { changeId } from '../lib/notes';
import { clip } from '../lib/text';
import { DiffView } from './DiffView';

const KIND = { added: 'Added', removed: 'Removed', changed: 'Edited' };
const FIELD: Record<string, string> = { body: 'Text', heading: 'Heading', title: 'Title' };

interface Props { changes: Change[]; mode: DiffMode; excluded?: string[]; onToggle?: (id: string) => void }

export function ChangeList({ changes, mode, excluded = [], onToggle }: Props) {
  return (
    <ul className="changes">
      {changes.map((c) => {
        const id = changeId(c), off = excluded.includes(id);
        const head = <><span className={`kind ${c.kind}`}>{KIND[c.kind]}</span><span className="what">{c.label}</span></>;
        return (
          <li key={id} className={`change${off ? ' off' : ''}`}>
            {onToggle ? (
              <label className="change-head">
                <input type="checkbox" checked={!off} onChange={() => onToggle(id)} />
                {head}
                {off ? <span className="small">Not in notes</span> : <span className="sr">, in the notes</span>}
              </label>
            ) : <div className="change-head">{head}</div>}
            {c.kind === 'changed' ? c.fields.map((f) => (
              <div key={f.field} className="delta">
                <span className="small">{FIELD[f.field] ?? f.field}</span>
                <DiffView before={String(f.before ?? '')} after={String(f.after ?? '')} mode={mode} />
              </div>
            )) : String(c.item.body ?? '').trim() && <p className="diff delta soft">{clip(String(c.item.body), 240)}</p>}
          </li>
        );
      })}
    </ul>
  );
}
