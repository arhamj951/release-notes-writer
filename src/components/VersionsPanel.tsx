import type { Version } from '../doc';

export const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'Date unknown' : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
};

interface Props { versions: Version[]; onOpen: (n: number) => void; onCompare: () => void; onChangelog: () => void }

export function VersionsPanel({ versions, onOpen, onCompare, onChangelog }: Props) {
  return (
    <section className="panel" aria-labelledby="history-h">
      <div className="panel-head"><h2 id="history-h">Published versions</h2></div>
      <ol className="history" reversed>
        {[...versions].reverse().map((v) => (
          <li key={v.number}>
            <div className="grow">
              <strong>v{v.number}</strong> <time className="small" dateTime={v.publishedAt}>{when(v.publishedAt)}</time>
              <p>{v.summary || v.bullets[0] || 'No notes for this version.'}</p>
            </div>
            <button className="btn" onClick={() => onOpen(v.number)} aria-label={`Open v${v.number}`}>Open</button>
          </li>
        ))}
      </ol>
      <div className="actions">
        <button className="btn" onClick={onCompare}>Compare versions</button>
        <button className="btn" onClick={onChangelog}>Download CHANGELOG.md</button>
      </div>
    </section>
  );
}
