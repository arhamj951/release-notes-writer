import { useMemo, useState } from 'react';
import { COLLECTIONS, type Doc, type Version } from '../doc';
import { diffDocuments, stableStringify } from '../lib/diff';
import type { DiffMode } from '../lib/storage';
import { ChangeList } from './ChangeList';
import { ModeToggle } from './DiffView';
import { Modal } from './Modal';

interface Props { versions: Version[]; draft: Doc; from: string; to: string; mode: DiffMode; onMode: (m: DiffMode) => void; onClose: () => void }

export function CompareDialog({ versions, draft, mode, onMode, onClose, ...start }: Props) {
  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
  const pick = (id: string): Doc => versions.find((v) => String(v.number) === id)?.doc ?? draft;
  const a = pick(from), b = pick(to);
  const set = useMemo(() => diffDocuments(a, b, COLLECTIONS), [a, b]);
  const options = [...versions.map((v) => <option key={v.number} value={v.number}>v{v.number}</option>), <option key="draft" value="draft">Draft</option>];
  const n = set.changes.length;

  return (
    <Modal title="Compare versions" onClose={onClose}>
      <div className="compare-bar">
        <label className="field"><span>From</span><select value={from} onChange={(e) => setFrom(e.target.value)}>{options}</select></label>
        <label className="field"><span>To</span><select value={to} onChange={(e) => setTo(e.target.value)}>{options}</select></label>
        <ModeToggle mode={mode} onChange={onMode} />
      </div>
      <p className="small" role="status">
        {from === to ? 'Pick two different versions to compare.'
          : n ? `${n} ${n === 1 ? 'change' : 'changes'}`
          : stableStringify(a) === stableStringify(b) ? 'These two are exactly the same.' : 'The text is the same. Only the order of the sections is different.'}
      </p>
      {from !== to && <ChangeList changes={set.changes} mode={mode} />}
    </Modal>
  );
}
