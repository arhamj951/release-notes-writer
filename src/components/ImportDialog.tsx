import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_IMPORT_CHARS, parseMarkdown } from '../lib/import';
import { Modal } from './Modal';

interface Props { onImport: (title: string | null, sections: { heading: string; body: string }[]) => void; onClose: () => void }

export function ImportDialog({ onImport, onClose }: Props) {
  const [text, setText] = useState('');
  const [file, setFile] = useState('');
  const [problem, setProblem] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const parsed = useMemo(() => parseMarkdown(text), [text]);
  useEffect(() => box.current?.focus(), []);

  async function read(f: File | undefined) {
    if (!f) return;
    if (f.size > MAX_IMPORT_CHARS * 4) { setProblem(`${f.name} is too big to import.`); return; }
    try { setText(await f.text()); setFile(f.name); setProblem(''); } catch { setProblem(`Couldn't read ${f.name}.`); }
  }

  const title = parsed.ok ? parsed.title ?? (file.replace(/\.[^.]*$/, '').replace(/[-_]+/g, ' ').trim() || null) : null;
  const status = problem || (!text.trim() ? 'Each heading starts a new section. An opening # heading becomes the title.'
    : !parsed.ok ? parsed.error
    : `${title ? `"${title}", ` : ''}${parsed.sections.length} ${parsed.sections.length === 1 ? 'section' : 'sections'}. This replaces the draft, and you can undo it.`);

  return (
    <Modal title="Import Markdown" onClose={onClose} actions={
      <button className="btn primary" disabled={!text.trim() || !parsed.ok} onClick={() => parsed.ok && onImport(title, parsed.sections)}>Replace the draft</button>
    }>
      <label className="btn file">Choose a file<input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ''; }} /></label>
      <label className="field"><span>Or paste the text here</span>
        <textarea ref={box} rows={10} value={text} placeholder={'# Office guide\n\n## Opening hours\nWe open at 9.'} onChange={(e) => { setText(e.target.value); setFile(''); setProblem(''); }} />
      </label>
      {!problem && parsed.ok && parsed.sections.length > 0 && (
        <ul className="bullets">{parsed.sections.slice(0, 8).map((s, i) => <li key={i}>{s.heading || 'Untitled section'}</li>)}{parsed.sections.length > 8 && <li>and {parsed.sections.length - 8} more</li>}</ul>
      )}
      <p className={problem || (text.trim() && !parsed.ok) ? 'note' : 'small'} role="status">{status}</p>
    </Modal>
  );
}
