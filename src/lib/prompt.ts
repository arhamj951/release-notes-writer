import type { ChangeSet } from './types.js';
import { clip } from './text.js';

export interface PromptOptions {
  /** Who reads the changelog, e.g. "end users", "the support team". */
  audience?: string;
  /** What the document is, e.g. "onboarding checklist", "pricing page". */
  subject?: string;
  maxBullets?: number;
  /** Cap on changes sent to the model; the rest are counted, not listed. */
  maxChanges?: number;
  /** Cap on characters per field value. */
  maxValueLength?: number;
  /** Extra house-style rules appended to the system prompt. */
  styleNotes?: string;
}

/** Build the system and user messages. Deterministic, so it's easy to snapshot-test. */
export function buildPrompt(set: ChangeSet, opts: PromptOptions = {}) {
  const { audience = 'readers of this document', subject = 'document', maxBullets = 6, maxChanges = 60, maxValueLength = 240 } = opts;

  const system = [
    `You write short, plain-language changelogs for ${audience}.`,
    `You are given a precise list of changes between two versions of a ${subject}.`,
    'Rules:',
    '- Describe only the changes listed. Never invent, guess or generalise beyond them.',
    `- Write a one-sentence summary and at most ${maxBullets} bullets, most important first.`,
    '- Group related small edits into one bullet. Skip trivial wording tweaks unless nothing else changed.',
    '- No internal ids, field names or JSON. Use the item labels and everyday words.',
    '- Return JSON only: {"summary": string, "bullets": string[]}.',
    opts.styleNotes ? `- ${opts.styleNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const lines: string[] = [];
  set.changes.slice(0, maxChanges).forEach((c) => {
    if (c.kind === 'added') lines.push(`ADDED ${c.collection} "${c.label}"`);
    else if (c.kind === 'removed') lines.push(`REMOVED ${c.collection} "${c.label}"`);
    else {
      lines.push(`CHANGED ${c.collection} "${c.label}"`);
      c.fields.forEach((f) => lines.push(`  ${f.field}: ${clip(f.before, maxValueLength)} -> ${clip(f.after, maxValueLength)}`));
    }
  });
  const hidden = set.changes.length - Math.min(set.changes.length, maxChanges);
  if (hidden > 0) lines.push(`(+${hidden} more changes not listed)`);

  const user = `Totals: ${set.stats.added} added, ${set.stats.removed} removed, ${set.stats.changed} changed.\n\n${lines.join('\n')}`;
  return { system, user };
}
