import { describe, expect, it } from 'vitest';
import { SAMPLE, clone, exampleEdit, firstVersion } from '../src/doc';
import { createWorkspace, edit, moveSection, publish, redo, startOver, undo } from '../src/lib/history';

const start = () => { const v = firstVersion(); return createWorkspace([v], v.doc); };
const titled = (title: string) => ({ ...clone(SAMPLE), title });
const meta = { publishedAt: '', summary: 'x', bullets: [], byAI: false };

describe('undo and redo', () => {
  it('treats steady typing in one field as one step', () => {
    let w = start();
    w = edit(w, titled('A'), 'title', 0);
    w = edit(w, titled('AB'), 'title', 300);
    w = edit(w, titled('ABC'), 'title', 5000);
    expect(undo(w).draft.title).toBe('AB');
    expect(undo(undo(w)).draft).toEqual(SAMPLE);
    expect(redo(undo(w)).draft.title).toBe('ABC');
  });
  it('starts a new step after an undo, in another field, and drops redo after a new edit', () => {
    let w = edit(start(), titled('A'), 'title', 0);
    w = undo(edit(w, exampleEdit(titled('A')), 's1:body', 10));
    expect(w.draft).toEqual(titled('A'));
    w = edit(w, titled('AB'), 'title', 20);
    expect(w.future).toEqual([]);
    expect(undo(w).draft.title).toBe('A');
  });
  it('ignores edits that change nothing, and undo with nothing to undo', () => {
    const w = start();
    expect(edit(w, clone(SAMPLE))).toBe(w);
    expect(undo(w)).toBe(w);
    expect(redo(w)).toBe(w);
  });
  it('rewinds the draft after publishing but never the published version', () => {
    let w = publish(edit(start(), titled('A')), meta);
    expect(w.versions.map((v) => [v.number, v.doc.title])).toEqual([[1, SAMPLE.title], [2, 'A']]);
    w = undo(w);
    expect(w.draft).toEqual(SAMPLE);
    expect(w.versions).toHaveLength(2);
  });
  it('brings back versions and draft after starting over', () => {
    const before = publish(edit(start(), titled('A')), meta);
    const fresh = startOver(before, firstVersion());
    expect(fresh.versions).toHaveLength(1);
    const back = undo(fresh);
    expect(back.versions).toEqual(before.versions);
    expect(back.draft.title).toBe('A');
    expect(redo(back).versions).toEqual(fresh.versions);
  });
  it('keeps at most 100 steps', () => {
    let w = start();
    for (let i = 0; i < 130; i++) w = edit(w, titled(`t${i}`));
    expect(w.past).toHaveLength(100);
  });
});

it('moves sections without going past the ends', () => {
  expect(moveSection(SAMPLE, 's1', 1).sections.map((s) => s.id)).toEqual(['s2', 's1', 's3', 's4']);
  expect(moveSection(SAMPLE, 's1', -1)).toBe(SAMPLE);
  expect(moveSection(SAMPLE, 's4', 1)).toBe(SAMPLE);
  expect(moveSection(SAMPLE, 'nope', 1)).toBe(SAMPLE);
});
