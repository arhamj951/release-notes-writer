import { describe, expect, it, vi } from 'vitest';
import { COLLECTIONS, SAMPLE, clone, exampleEdit, type Doc } from '../src/doc';
import { diffDocuments } from '../src/lib/diff';
import { escapeHtml, escapeMarkdown, fileName, htmlPage, isoDay, renderChangelog, renderNotes } from '../src/lib/export';
import { generateChangelog } from '../src/lib/generate';
import { fromNotesDraft, plainNotes, pointsToBullets, selectChanges, toNotesDraft } from '../src/lib/notes';
import { buildPrompt } from '../src/lib/prompt';
import { clipPair } from '../src/lib/text';

const set = diffDocuments(SAMPLE, exampleEdit(clone(SAMPLE)), COLLECTIONS);

describe('choosing changes', () => {
  it('leaves unticked changes out of the notes and the AI prompt', () => {
    const some = selectChanges(set, ['section:s4', 'section:s1']);
    expect(some.stats).toEqual({ added: 1, removed: 0, changed: 1 });
    expect(plainNotes(some)).toEqual({ summary: '1 section added and 1 part edited.', bullets: ['Updated "Accounts and laptop"', 'Added "Parking"'] });
    expect(buildPrompt(some).user).not.toContain('Who to ask');
    expect(selectChanges(set, set.changes.map((c) => `section:${c.id}`)).isEmpty).toBe(true);
  });
  it('words renames plainly', () => {
    const next = clone(SAMPLE);
    next.title = 'Welcome';
    next.sections[2]!.heading = 'Food';
    expect(plainNotes(diffDocuments(SAMPLE, next, COLLECTIONS)).bullets).toEqual(['Renamed the document to "Welcome"', 'Renamed "Lunch" to "Food"']);
  });
});

describe('editing notes', () => {
  it('turns lines into bullets and back', () => {
    expect(pointsToBullets('- one\n\n* two \n  three\n-5 degrees')).toEqual(['one', 'two', 'three', '-5 degrees']);
    const d = toNotesDraft({ summary: ' Hi\nthere ', bullets: ['a\nb', 'c'] }, 'k', 'ai');
    expect(fromNotesDraft(d)).toEqual({ summary: 'Hi there', bullets: ['a b', 'c'] });
  });
  it('treats cleared notes as no notes', () => {
    expect(fromNotesDraft({ key: '', summary: ' ', points: '\n', source: 'ai', edited: true })).toBeNull();
  });
});

describe('prompt', () => {
  const big = (n: number, size: number): Doc => ({ title: 't', sections: Array.from({ length: n }, (_, i) => ({ id: `${i}`, heading: `Heading ${i} ${'h'.repeat(300)}`, body: `${i} `.repeat(size) })) });
  it('stays inside the worker limits however big the edit is', () => {
    const a = big(150, 300), b = { ...a, sections: a.sections.map((s) => ({ ...s, heading: `New ${s.heading}`, body: s.body.replace(/ /g, '\n') })) };
    const p = buildPrompt(diffDocuments(a, b, COLLECTIONS), { maxUserLength: 12_000 });
    expect(p.user.length).toBeLessThanOrEqual(12_000);
    expect(p.system.length).toBeLessThan(4000);
    expect(p.user).toContain('more changes not listed');
  });
  it('shows the model the part that differs when the edit is deep in a long text', () => {
    const lead = 'Some long opening text. '.repeat(40);
    const [x, y] = clipPair(`${lead}Arrive at 9:30.`, `${lead}Arrive at 10:00.`, 120);
    expect(x).toContain('9:30');
    expect(y).toContain('10:00');
    expect(Math.max(x.length, y.length)).toBeLessThanOrEqual(120);
    expect(clipPair('a', 'b', 10)).toEqual(['a', 'b']);
  });
});

describe('when the AI fails', () => {
  const run = (provider: () => Promise<string>, extra = {}) => generateChangelog(set, { provider, onError: () => {}, ...extra });
  it('returns null for errors, nonsense and wrong shapes', async () => {
    expect(await run(async () => { throw new Error('502'); })).toBeNull();
    expect(await run(async () => 'Sure! Here you go')).toBeNull();
    expect(await run(async () => '{"summary":"x","bullets":[1]}')).toBeNull();
  });
  it('accepts JSON wrapped in chatter', async () => {
    expect(await run(async () => 'Here: ```json\n{"summary":"Hi","bullets":["- a"]}\n```')).toMatchObject({ summary: 'Hi', bullets: ['a'] });
  });
  it('passes on the stop signal and the time limit', async () => {
    const hang = ({ signal }: { signal: AbortSignal }) => new Promise<string>((_, no) => {
      if (signal.aborted) no(new Error('stopped'));
      signal.addEventListener('abort', () => no(new Error('stopped')));
    });
    const stop = new AbortController();
    const waiting = generateChangelog(set, { provider: hang, signal: stop.signal });
    stop.abort();
    expect(await waiting).toBeNull();
    vi.useFakeTimers();
    const slow = generateChangelog(set, { provider: hang, timeoutMs: 1000 });
    await vi.advanceTimersByTimeAsync(1001);
    expect(await slow).toBeNull();
    vi.useRealTimers();
  });
});

describe('export', () => {
  const nasty = { title: 'A <b>guide</b>', number: 3, publishedAt: '2026-03-09T12:00:00', summary: '<script>alert("x")</script> & more', bullets: ['# not *a* heading', 'keep snake_case'] };
  it('escapes HTML everywhere, title included', () => {
    const page = htmlPage(nasty);
    expect(page).not.toMatch(/<script|<b>/);
    expect(page).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; more');
    expect(escapeHtml(`'`)).toBe('&#39;');
  });
  it('writes Markdown that shows exactly what was typed', () => {
    expect(renderNotes(nasty, 'md')).toBe('## A \\<b>guide\\</b> v3 (2026-03-09)\n\n\\<script>alert("x")\\</script> & more\n\n- \\# not \\*a\\* heading\n- keep snake_case\n');
    expect(escapeMarkdown('1. first')).toBe('1\\. first');
    expect(escapeMarkdown('[x](javascript:y) &amp; _hi_')).toBe('\\[x\\](javascript:y) \\&amp; \\_hi\\_');
  });
  it('writes plain text and survives empty notes', () => {
    expect(renderNotes({ title: '', number: 1, summary: '', bullets: ['a'] }, 'txt')).toBe('Untitled document v1\n\n- a\n');
    expect(renderNotes({ title: 'T', number: 1, summary: 's', bullets: [] }, 'html')).toBe('<h2>T v1</h2>\n<p>s</p>\n');
  });
  it('builds a changelog of every version, newest first', () => {
    expect(renderChangelog('Guide', [{ title: 'Guide', number: 1, publishedAt: 'broken', summary: 'First.', bullets: [] }, { title: 'Guide', number: 2, publishedAt: '2026-03-09T12:00:00', summary: 'Second.', bullets: ['a', 'b'] }]))
      .toBe('# Changelog\n\nPublished versions of Guide, newest first.\n\n## v2 (2026-03-09)\n\nSecond.\n\n- a\n- b\n\n## v1\n\nFirst.\n');
  });
  it('makes safe file names and dates', () => {
    expect(fileName({ ...nasty, title: 'Café: ../New guide!' }, 'md')).toBe('cafe-new-guide-v3.md');
    expect(fileName({ ...nasty, title: '///' }, 'txt')).toBe('document-v3.txt');
    expect(isoDay(undefined)).toBe('');
  });
});
