import type { ChangeSet, ChangelogDraft } from './types.js';
import { clip } from './text.js';

/** Deterministic, no-AI changelog. Use it as the fallback when generation returns null. */
export function toMarkdown(set: ChangeSet, opts: { maxValueLength?: number } = {}): string {
  if (set.isEmpty) return '_No meaningful changes._';
  const max = opts.maxValueLength ?? 80;
  const out: string[] = [];
  for (const c of set.changes) {
    if (c.kind === 'added') out.push(`- Added ${c.collection} **${c.label}**`);
    else if (c.kind === 'removed') out.push(`- Removed ${c.collection} **${c.label}**`);
    else out.push(`- Updated ${c.collection} **${c.label}** (${c.fields.map((f) => `${f.field}: ${clip(f.before, max)} → ${clip(f.after, max)}`).join('; ')})`);
  }
  return out.join('\n');
}

/** Render a model draft as markdown. */
export const draftToMarkdown = (d: ChangelogDraft): string => [d.summary, '', ...d.bullets.map((b) => `- ${b}`)].join('\n').trim();
