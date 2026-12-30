import { useEffect, useState } from 'react';
import { FORMATS, fileName, htmlPage, renderNotes, type Format, type NotesDoc } from '../lib/export';

export function download(name: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ExportNotes({ notes }: { notes: NotesDoc }) {
  const [format, setFormat] = useState<Format>('md');
  const [status, setStatus] = useState('');
  const text = renderNotes(notes, format);
  useEffect(() => setStatus(''), [text]);

  async function copy() {
    try { await navigator.clipboard.writeText(text); setStatus(`Copied as ${FORMATS[format].label}.`); }
    catch { setStatus("This browser blocked copying. Use Download, or select the text above."); }
  }

  return (
    <div className="export">
      <div className="toggle" role="group" aria-label="Format">
        {(Object.keys(FORMATS) as Format[]).map((f) => <button key={f} aria-pressed={f === format} onClick={() => setFormat(f)}>{FORMATS[f].label}</button>)}
      </div>
      <pre tabIndex={0} aria-label={`Notes as ${FORMATS[format].label}`}>{text}</pre>
      <div className="tools">
        <button className="btn" onClick={copy}>Copy</button>
        <button className="btn" onClick={() => { download(fileName(notes, format), format === 'html' ? htmlPage(notes) : text, FORMATS[format].mime); setStatus('Download started.'); }}>Download</button>
        <span className="small" role="status">{status}</span>
      </div>
    </div>
  );
}
