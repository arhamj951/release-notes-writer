import type { ChangeSet } from './types.js';
import { clip, clipPair } from './text.js';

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
  /** Hard limit on the user message. Values are shortened, then changes dropped, until it fits. */
  maxUserLength?: number;
}

/** Build the system and user messages. Deterministic, so it's easy to snapshot-test. */
export function buildPrompt(set: ChangeSet, opts: PromptOptions = {}) {
  const limit = opts.maxUserLength ?? Infinity;
  let { maxChanges = 60, maxValueLength = 240 } = opts;
  let prompt = compose(set, { ...opts, maxChanges, maxValueLength });
  while (prompt.user.length > limit && (maxValueLength > 40 || maxChanges > 1)) {
    if (maxValueLength > 40) maxValueLength = Math.max(40, maxValueLength >> 1);
    else maxChanges = Math.max(1, Math.floor(maxChanges * 0.8));
    prompt = compose(set, { ...opts, maxChanges, maxValueLength });
  }
  return prompt;
}

function compose(set: ChangeSet, opts: PromptOptions = {}) {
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
    if (c.kind === 'added') lines.push(`ADDED ${c.collection} "${clip(c.label, 100)}"`);
    else if (c.kind === 'removed') lines.push(`REMOVED ${c.collection} "${clip(c.label, 100)}"`);
    else {
      lines.push(`CHANGED ${c.collection} "${clip(c.label, 100)}"`);
      c.fields.forEach((f) => {
        const [before, after] = clipPair(f.before, f.after, maxValueLength);
        lines.push(`  ${f.field}: ${before} -> ${after}`);
      });
    }
  });
  const hidden = set.changes.length - Math.min(set.changes.length, maxChanges);
  if (hidden > 0) lines.push(`(+${hidden} more changes not listed)`);

  const user = `Totals: ${set.stats.added} added, ${set.stats.removed} removed, ${set.stats.changed} changed.\n\n${lines.join('\n')}`;
  return { system, user };
}
