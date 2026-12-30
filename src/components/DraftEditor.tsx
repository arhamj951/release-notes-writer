import { useLayoutEffect, useRef } from 'react';
import type { Doc, Section } from '../doc';

interface Props {
  draft: Doc; base: number; canUndo: boolean; canRedo: boolean; saveFailed: boolean;
  onTitle: (title: string) => void;
  onSection: (id: string, patch: Partial<Section>) => void;
  onMove: (id: string, by: -1 | 1) => void;
  onRemove: (s: Section) => void;
  onAdd: () => string;
  onUndo: () => void; onRedo: () => void; onImport: () => void;
}

export function DraftEditor({ draft, base, canUndo, canRedo, saveFailed, onTitle, onSection, onMove, onRemove, onAdd, onUndo, onRedo, onImport }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<string | null>(null);
  useSlide(list, draft.sections.map((s) => s.id).join());

  // Moving or adding a section re-orders the page under the keyboard, so put focus back where it was going.
  useLayoutEffect(() => {
    if (!focusNext.current) return;
    const spots = [...document.querySelectorAll<HTMLButtonElement | HTMLInputElement>(focusNext.current)];
    focusNext.current = null;
    spots.find((el) => !el.disabled)?.focus();
  });

  const move = (id: string, by: -1 | 1) => {
    const [want, other] = by < 0 ? ['up', 'down'] : ['down', 'up'];
    const atEnd = draft.sections[by < 0 ? 1 : draft.sections.length - 2]?.id === id;
    focusNext.current = `[data-move="${CSS.escape(id)}:${atEnd ? other : want}"]`;
    onMove(id, by);
  };

  return (
    <section className="panel" aria-labelledby="draft-h">
      <div className="panel-head">
        <div><h2 id="draft-h" ref={heading} tabIndex={-1}>Draft</h2><span className="small">Editing on top of v{base}</span></div>
        <div className="tools">
          <button className="btn" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl or Cmd+Z)">Undo</button>
          <button className="btn" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl or Cmd+Shift+Z)">Redo</button>
          <button className="btn" onClick={onImport}>Import Markdown</button>
        </div>
      </div>
      {saveFailed && <p className="note" role="status">This browser isn't saving your work, so it will be gone if you close the page.</p>}
      <label className="field"><span>Title</span><input className="title" value={draft.title} onChange={(e) => onTitle(e.target.value)} /></label>
      {draft.sections.length === 0 && <p className="small">No sections yet. Add one, or import a Markdown file.</p>}
      <ol className="sections" ref={list}>
        {draft.sections.map((s, i) => {
          const name = s.heading.trim() || 'untitled section';
          return (
            <li key={s.id} className="section" data-id={s.id}>
              <input className="heading" data-heading={s.id} aria-label={`Heading of section ${i + 1}`} value={s.heading} placeholder="Section heading" onChange={(e) => onSection(s.id, { heading: e.target.value })} />
              <textarea aria-label={`Text of ${name}`} value={s.body} rows={2} placeholder="Write something" onChange={(e) => onSection(s.id, { body: e.target.value })} />
              <div className="tools">
                <button className="btn quiet" data-move={`${s.id}:up`} onClick={() => move(s.id, -1)} disabled={i === 0} aria-label={`Move up: ${name}`}>Move up</button>
                <button className="btn quiet" data-move={`${s.id}:down`} onClick={() => move(s.id, 1)} disabled={i === draft.sections.length - 1} aria-label={`Move down: ${name}`}>Move down</button>
                <button className="btn quiet danger" onClick={() => { onRemove(s); heading.current?.focus({ preventScroll: true }); }} aria-label={`Remove: ${name}`}>Remove</button>
              </div>
            </li>
          );
        })}
      </ol>
      <button className="btn wide" onClick={() => { focusNext.current = `[data-heading="${CSS.escape(onAdd())}"]`; }}>Add a section</button>
    </section>
  );
}

/** When sections change places, slide them from where they were so the move is easy to follow. */
function useSlide(list: React.RefObject<HTMLOListElement | null>, order: string) {
  const tops = useRef(new Map<string, number>());
  const shown = useRef(order);
  useLayoutEffect(() => {
    const moved = shown.current !== order && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const next = new Map<string, number>();
    for (const el of list.current?.children ?? []) {
      if (!(el instanceof HTMLElement)) continue;
      const id = el.dataset.id!, was = tops.current.get(id);
      next.set(id, el.offsetTop);
      if (!moved) continue;
      if (was === undefined) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
      else if (was !== el.offsetTop) el.animate([{ transform: `translateY(${was - el.offsetTop}px)` }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
    }
    tops.current = next;
    shown.current = order;
  });
}
