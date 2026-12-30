import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { DiffView } from '../src/components/DiffView';
import { firstVersion } from '../src/doc';
import { parseSaved } from '../src/lib/storage';

describe('saved work', () => {
  it('loads saves from before notes and settings were stored', () => {
    const v = firstVersion();
    expect(parseSaved(JSON.stringify({ versions: [v], draft: v.doc }))).toEqual({
      versions: [v], draft: v.doc, notes: null, excluded: [], mode: 'inline', audience: 'readers', tone: 'plain',
    });
  });
  it('ignores broken saves', () => {
    for (const bad of [null, '', '{', '5', '{}', '{"versions":[]}', '{"versions":[{}],"draft":{}}', '{"versions":[{"number":1}],"draft":{"title":"x","sections":[]}}']) {
      expect(parseSaved(bad)).toBeNull();
    }
  });
  it('repairs wrong field types instead of crashing on them', () => {
    const v = { ...firstVersion(), summary: 4, bullets: 'no' };
    const s = parseSaved(JSON.stringify({ versions: [v], draft: { title: 1, sections: [null, { id: 'a', body: 2 }, { id: 'a' }] }, notes: 3, excluded: [1, 'x'], tone: 'loud' }))!;
    expect(s.versions[0]).toMatchObject({ summary: '', bullets: [] });
    expect(s.draft).toEqual({ title: '', sections: [{ id: 'a', heading: '', body: '' }] });
    expect(s).toMatchObject({ notes: null, excluded: ['x'], tone: 'plain' });
  });
});

describe('rendering', () => {
  it('starts without any browser storage', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('Try an example edit');
    expect(html).toContain('Publish v2');
  });
  it('marks edits up as del and ins in both views, with text escaped', () => {
    const inline = renderToStaticMarkup(<DiffView before="Open at 9:30 daily" after="Open at <i>10</i> daily" mode="inline" />);
    expect(inline).toContain('<del>9:30</del>');
    expect(inline).not.toContain('<i>');
    expect(renderToStaticMarkup(<DiffView before="Open at 9" after="Open at 10" mode="split" />)).toMatch(/Before.*<del>9<\/del>.*After.*<ins>10<\/ins>/);
  });
});
