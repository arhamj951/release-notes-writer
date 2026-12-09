import { describe, expect, it } from 'vitest';
import { diffDocuments } from '../src/lib/diff';
import { COLLECTIONS, SAMPLE, clone } from '../src/doc';

describe('what counts as a change', () => {
  it('ignores reordering sections', () => {
    const next = clone(SAMPLE);
    next.sections.reverse();
    expect(diffDocuments(SAMPLE, next, COLLECTIONS).isEmpty).toBe(true);
  });

  it('reports edited text, new sections, removed sections and a renamed title', () => {
    const next = clone(SAMPLE);
    next.title = 'Welcome guide';
    next.sections[0]!.body = 'Arrive at 10:00.';
    next.sections.pop();
    next.sections.push({ id: 'new', heading: 'Parking', body: 'Basement, free.' });
    const set = diffDocuments(SAMPLE, next, COLLECTIONS);
    expect(set.stats).toEqual({ added: 1, removed: 1, changed: 2 });
    expect(set.changes.map((c) => `${c.kind}:${c.label}`)).toEqual([
      'changed:Document title', 'changed:Your first day', 'added:Parking', 'removed:Who to ask',
    ]);
  });
});
