import { describe, expect, it } from 'vitest';
import { COLLECTIONS, SAMPLE } from '../src/doc';
import { diffDocuments } from '../src/lib/diff';
import { MAX_IMPORT_CHARS, matchSections, parseMarkdown } from '../src/lib/import';

const ok = (md: string) => { const r = parseMarkdown(md); if (!r.ok) throw new Error(r.error); return r; };

describe('parseMarkdown', () => {
  it('turns headings into sections and the opening # into the title', () => {
    expect(ok('# Guide\r\n\r\nWelcome.\r\n\r\n## One ##\r\nText\r\n\r\n- a\r\n### Two\r\n')).toEqual({
      ok: true, title: 'Guide', sections: [{ heading: '', body: 'Welcome.' }, { heading: 'One', body: 'Text\n\n- a' }, { heading: 'Two', body: '' }],
    });
  });
  it('ignores # inside code blocks and hashtags', () => {
    expect(ok('## Setup\n```sh\n# not a heading\n```\n#hashtag').sections).toEqual([{ heading: 'Setup', body: '```sh\n# not a heading\n```\n#hashtag' }]);
  });
  it('reads underlined headings but not rules, lists or multi-line paragraphs', () => {
    expect(ok('Guide\n=====\n\nOne\n---\ntext\n\n---\n\n- item\n---\nafter')).toEqual({ ok: true, title: 'Guide', sections: [{ heading: 'One', body: 'text\n\n---\n\n- item\n---\nafter' }] });
  });
  it('skips front matter but keeps a leading rule', () => {
    expect(ok('---\ntitle: x\n---\n# Guide\n## A').title).toBe('Guide');
    expect(ok('---\nHello there\n---\nmore').sections[0]!.body).toContain('Hello there');
  });
  it('takes text with no headings as one section', () => {
    expect(ok('just text')).toEqual({ ok: true, title: null, sections: [{ heading: '', body: 'just text' }] });
  });
  it('explains what is wrong with empty or oversized input', () => {
    expect(parseMarkdown(' \n ').ok).toBe(false);
    expect(parseMarkdown('x'.repeat(MAX_IMPORT_CHARS + 1)).ok).toBe(false);
    expect(parseMarkdown('# a\n'.repeat(500)).ok).toBe(false);
  });
});

it('keeps section identity on re-import, so an edited file reads as edits', () => {
  const md = '# New starter guide\n## Your first day\nArrive at noon.\n## Food\nLunch is on us for your first week. Ask your buddy where the team usually goes.\n## Parking\nFree.';
  const r = ok(md);
  let n = 0;
  const sections = matchSections(r.sections, SAMPLE, () => `new${n++}`);
  expect(sections.map((s) => s.id)).toEqual(['s1', 's3', 'new0']);
  expect(diffDocuments(SAMPLE, { title: r.title!, sections }, COLLECTIONS).stats).toEqual({ added: 1, removed: 2, changed: 2 });
});

it('never gives two sections the same id', () => {
  const twice = [{ heading: 'Lunch', body: 'a' }, { heading: 'Lunch', body: 'b' }];
  expect(matchSections(twice, SAMPLE, () => 'fresh').map((s) => s.id)).toEqual(['s3', 'fresh']);
});
