import type { Change, ChangeSet, ChangelogDraft } from './types';

export const changeId = (c: Change) => `${c.collection}:${c.id}`;

/** The change list without the changes someone chose to leave out of the notes. */
export function selectChanges(set: ChangeSet, excluded: readonly string[]): ChangeSet {
  const changes = set.changes.filter((c) => !excluded.includes(changeId(c)));
  const count = (kind: Change['kind']) => changes.filter((c) => c.kind === kind).length;
  return { ...set, changes, isEmpty: changes.length === 0, stats: { added: count('added'), removed: count('removed'), changed: count('changed') } };
}

function plainLine(c: Change): string {
  if (c.kind === 'added') return `Added "${c.label}"`;
  if (c.kind === 'removed') return `Removed "${c.label}"`;
  if (c.collection === 'title') {
    const title = String(c.fields[0]?.after ?? '').trim();
    return title ? `Renamed the document to "${title}"` : 'Removed the document title';
  }
  const heading = c.fields.find((f) => f.field === 'heading');
  if (heading && String(heading.before).trim() && String(heading.after).trim()) {
    return `Renamed "${heading.before}" to "${heading.after}"${c.fields.length > 1 ? ' and updated its text' : ''}`;
  }
  return `Updated "${c.label}"`;
}

/** Notes built from the change list alone, for when the AI is unavailable or not wanted. */
export function plainNotes(set: ChangeSet): ChangelogDraft {
  if (set.isEmpty) return { summary: 'No notes for this version.', bullets: [] };
  const { added, removed, changed } = set.stats;
  const many = (n: number, noun: string, verb: string) => (n ? [`${n} ${noun}${n === 1 ? '' : 's'} ${verb}`] : []);
  const parts = [...many(added, 'section', 'added'), ...many(removed, 'section', 'removed'), ...many(changed, 'part', 'edited')];
  const last = parts.pop()!;
  return { summary: `${parts.length ? `${parts.join(', ')} and ` : ''}${last}.`, bullets: set.changes.map(plainLine) };
}

/** Notes are edited as a summary plus one point per line. */
export interface NotesDraft { key: string; summary: string; points: string; source: 'ai' | 'plain' | 'fallback'; edited: boolean }

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
export const pointsToBullets = (points: string): string[] => points.split('\n').map((l) => oneLine(l.replace(/^\s*[-*•]\s+/, ''))).filter(Boolean);
export const toNotesDraft = (d: ChangelogDraft, key: string, source: NotesDraft['source']): NotesDraft =>
  ({ key, summary: oneLine(d.summary), points: d.bullets.map(oneLine).join('\n'), source, edited: false });
/** What gets published. Null when the notes were cleared, so the caller can fall back to plain ones. */
export function fromNotesDraft(n: NotesDraft): ChangelogDraft | null {
  const summary = oneLine(n.summary), bullets = pointsToBullets(n.points);
  return summary || bullets.length ? { summary, bullets } : null;
}

export const AUDIENCES = [
  { id: 'readers', label: 'Readers', audience: 'people who use this document' },
  { id: 'team', label: 'My team', audience: 'colleagues who maintain this document' },
  { id: 'customers', label: 'Customers', audience: 'customers who have never seen how this document is made' },
] as const;
export const TONES = [
  { id: 'plain', label: 'Plain', style: undefined },
  { id: 'friendly', label: 'Friendly', style: 'Use a warm, friendly tone, without jokes or exclamation marks.' },
  { id: 'brief', label: 'Very short', style: 'Keep the summary under 12 words and every bullet under 10 words.' },
] as const;
export type AudienceId = (typeof AUDIENCES)[number]['id'];
export type ToneId = (typeof TONES)[number]['id'];
