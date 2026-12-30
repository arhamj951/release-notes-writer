/** Shorten long values so one huge field can't blow up a prompt. */
export const clip = (value: unknown, max: number): string => {
  const text = typeof value === 'string' ? value : value === undefined ? '(none)' : JSON.stringify(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

/**
 * Shorten a before/after pair around the first place they differ. Clipping both from the start
 * would show two identical strings whenever the edit is deep inside a long text.
 */
export function clipPair(before: unknown, after: unknown, max: number): [string, string] {
  if (typeof before !== 'string' || typeof after !== 'string') return [clip(before, max), clip(after, max)];
  if (before.length <= max && after.length <= max) return [before, after];
  let same = 0;
  while (same < before.length && same < after.length && before[same] === after[same]) same++;
  let start = Math.max(0, same - Math.min(40, max >> 2));
  if (start > 0) {
    const space = before.indexOf(' ', start);
    start = space >= 0 && space < same ? space + 1 : start;
  }
  const cut = (s: string) => clip(start > 0 ? `…${s.slice(start)}` : s, max);
  return [cut(before), cut(after)];
}
