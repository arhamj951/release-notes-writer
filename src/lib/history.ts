import type { Doc, Version } from '../doc';
import { stableStringify } from './diff';

/** An undo step. `versions` is only set when the step replaced them too, as "Start over" does. */
interface Step { draft: Doc; versions?: Version[] }
export interface Workspace { versions: Version[]; draft: Doc; past: Step[]; future: Step[]; typing: { field: string; at: number } | null }

const MAX_STEPS = 100;
const TYPING_GAP = 1000;

export const createWorkspace = (versions: Version[], draft: Doc): Workspace => ({ versions, draft, past: [], future: [], typing: null });

/** Replace the draft. Steady typing in one field (same `field`, short gaps) is a single undo step. */
export function edit(w: Workspace, draft: Doc, field: string | null = null, now = 0): Workspace {
  if (stableStringify(w.draft) === stableStringify(draft)) return w;
  const joins = field !== null && w.typing?.field === field && now - w.typing.at < TYPING_GAP;
  return {
    ...w, draft, future: [],
    past: joins ? w.past : [...w.past, { draft: w.draft }].slice(-MAX_STEPS),
    typing: field === null ? null : { field, at: now },
  };
}

function step(w: Workspace, from: 'past' | 'future', to: 'past' | 'future'): Workspace {
  const target = w[from][w[from].length - 1];
  if (!target) return w;
  const back: Step = target.versions ? { draft: w.draft, versions: w.versions } : { draft: w.draft };
  return { ...w, draft: target.draft, versions: target.versions ?? w.versions, typing: null, [from]: w[from].slice(0, -1), [to]: [...w[to], back] };
}
export const undo = (w: Workspace) => step(w, 'past', 'future');
export const redo = (w: Workspace) => step(w, 'future', 'past');

/** Publishing adds a version and leaves the undo steps alone: undo rewinds the draft, never a published version. */
export const publish = (w: Workspace, v: Omit<Version, 'number' | 'doc'>): Workspace => ({
  ...w, typing: null, versions: [...w.versions, { ...v, number: w.versions[w.versions.length - 1]!.number + 1, doc: w.draft }],
});

export const startOver = (w: Workspace, first: Version): Workspace => ({
  versions: [first], draft: first.doc, future: [], typing: null,
  past: [...w.past, { draft: w.draft, versions: w.versions }].slice(-MAX_STEPS),
});

/** Swap a section with its neighbour. Returns the same document when there is nowhere to go. */
export function moveSection(doc: Doc, id: string, by: -1 | 1): Doc {
  const i = doc.sections.findIndex((s) => s.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= doc.sections.length) return doc;
  const sections = [...doc.sections];
  [sections[i], sections[j]] = [sections[j]!, sections[i]!];
  return { ...doc, sections };
}
