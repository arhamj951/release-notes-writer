export type Segment = { type: 'same' | 'del' | 'ins'; text: string };
export type ViewSegment = Segment | { type: 'gap'; text: string };

type Block = { same: string } | { del: string; ins: string };

/** Largest comparison table we'll fill. Keeps the diff to a few milliseconds while someone types. */
const MAX_CELLS = 1_000_000;

/** Words, runs of spaces and single punctuation marks. "10:30", "don't" and "1,200.50" stay whole. */
const WORD = /\s+|[\p{L}\p{M}\p{N}]+(?:(?:['’-]|(?<=\p{N})[.,:/](?=\p{N}))[\p{L}\p{M}\p{N}]+)*|[^]/gu;
const SENTENCE = /[^.!?\n]*(?:[.!?\n]+\s*|$)/g;

export const tokenise = (text: string): string[] => text.match(WORD) ?? [];
const sentences = (text: string): string[] => (text.match(SENTENCE) ?? []).filter(Boolean);

/** Longest common subsequence of two token lists, as same/del/ins steps. */
function lcs(a: string[], b: string[]): Segment[] {
  const n = a.length, m = b.length, w = m + 1;
  const ids = new Map<string, number>();
  const id = (t: string) => ids.get(t) ?? (ids.set(t, ids.size), ids.size - 1);
  const x = a.map(id), y = b.map(id);
  const len = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      len[i * w + j] = x[i] === y[j] ? len[(i + 1) * w + j + 1]! + 1 : Math.max(len[(i + 1) * w + j]!, len[i * w + j + 1]!);
    }
  }
  const out: Segment[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { out.push({ type: 'same', text: a[i++]! }); j++; }
    else if (len[(i + 1) * w + j]! >= len[i * w + j + 1]!) out.push({ type: 'del', text: a[i++]! });
    else out.push({ type: 'ins', text: b[j++]! });
  }
  while (i < n) out.push({ type: 'del', text: a[i++]! });
  while (j < m) out.push({ type: 'ins', text: b[j++]! });
  return out;
}

/** Join neighbouring steps, so what's left alternates between shared text and one before/after pair. */
function toBlocks(steps: Segment[]): Block[] {
  const out: Block[] = [];
  for (const { type, text } of steps) {
    if (!text) continue;
    let last = out[out.length - 1];
    if (type === 'same') {
      if (last && 'same' in last) last.same += text;
      else out.push({ same: text });
      continue;
    }
    if (!last || 'same' in last) out.push((last = { del: '', ins: '' }));
    (last as { del: string; ins: string })[type] += text;
  }
  return out;
}

/** "red car" to "blue van" should read as one swap, not two swaps around a shared space. */
function bridgeSpaces(blocks: Block[]): Block[] {
  const out: Block[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]!, prev = out[out.length - 1], next = blocks[i + 1];
    if ('same' in block && !block.same.trim() && prev && next && 'del' in prev && 'del' in next && (prev.del + next.del).trim() && (prev.ins + next.ins).trim()) {
      prev.del += block.same + next.del;
      prev.ins += block.same + next.ins;
      i++;
    } else out.push({ ...block });
  }
  return out;
}

const flatten = (blocks: Block[]): Segment[] => blocks.flatMap((b): Segment[] =>
  'same' in b ? [{ type: 'same', text: b.same }] : [{ type: 'del' as const, text: b.del }, { type: 'ins' as const, text: b.ins }].filter((s) => s.text));

const letters = (s: string) => s.replace(/\s/g, '').length;

/**
 * Word-level diff. Joining same+del gives back `before`, joining same+ins gives back `after`.
 * Shared ends are trimmed first. Text too long to compare word by word is compared sentence by
 * sentence, and only the sentences that differ are opened up, so cost stays bounded.
 */
export function diffWords(before: string, after: string, maxCells = MAX_CELLS): Segment[] {
  const whole: Segment[] = [{ type: 'del' as const, text: before }, { type: 'ins' as const, text: after }].filter((s) => s.text);
  if (before === after) return before ? [{ type: 'same', text: before }] : [];
  if (!before || !after) return whole;

  const a = tokenise(before), b = tokenise(after);
  let head = 0, tail = 0;
  const most = Math.min(a.length, b.length);
  while (head < most && a[head] === b[head]) head++;
  while (tail < most - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const midA = a.slice(head, a.length - tail), midB = b.slice(head, b.length - tail);

  const steps: Segment[] = [{ type: 'same', text: a.slice(0, head).join('') }];
  let budget = maxCells;
  const compare = (x: string[], y: string[]): Segment[] | null => {
    const cells = x.length * y.length;
    if (cells > budget) return null;
    budget -= cells;
    return lcs(x, y);
  };
  const replace = (x: string, y: string): Segment[] => [{ type: 'del', text: x }, { type: 'ins', text: y }];

  const words = compare(midA, midB);
  if (words) steps.push(...words);
  else {
    const textA = midA.join(''), textB = midB.join('');
    const coarse = compare(sentences(textA), sentences(textB));
    if (!coarse) steps.push(...replace(textA, textB));
    else for (const block of toBlocks(coarse)) {
      if ('same' in block) steps.push({ type: 'same', text: block.same });
      else steps.push(...(compare(tokenise(block.del), tokenise(block.ins)) ?? replace(block.del, block.ins)));
    }
  }
  steps.push({ type: 'same', text: a.slice(a.length - tail).join('') });

  const result = flatten(bridgeSpaces(toBlocks(steps)));
  // A rewrite shares a few stray words like "the". Showing those as matches is noise, so swap the lot.
  const shared = letters(result.filter((s) => s.type === 'same').map((s) => s.text).join(''));
  return shared < 0.35 * Math.min(letters(before), letters(after)) ? whole : result;
}

/** Hide long unchanged stretches, keeping about `keep` characters of context next to each change. */
export function condense(segments: Segment[], keep = 70): ViewSegment[] {
  return segments.flatMap((s, i): ViewSegment[] => {
    const first = i === 0, last = i === segments.length - 1;
    const left = first ? 0 : keep, right = last ? 0 : keep;
    if (s.type !== 'same' || (first && last) || s.text.length <= left + right + 40) return [s];
    let from = left, to = s.text.length - right;
    if (left) { const at = s.text.lastIndexOf(' ', from); if (at > 0) from = at; }
    if (right) { const at = s.text.indexOf(' ', to); if (at >= 0 && at < s.text.length - 1) to = at + 1; }
    return ([
      { type: 'same', text: s.text.slice(0, from) }, { type: 'gap', text: s.text.slice(from, to) }, { type: 'same', text: s.text.slice(to) },
    ] as ViewSegment[]).filter((x) => x.text);
  });
}
