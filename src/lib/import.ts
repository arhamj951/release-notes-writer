import type { Doc, Section } from '../doc';

export const MAX_IMPORT_CHARS = 200_000;
export const MAX_IMPORT_SECTIONS = 200;

export type Imported = { ok: true; title: string | null; sections: Omit<Section, 'id'>[] } | { ok: false; error: string };

/** Split Markdown into sections at its headings. The opening # heading becomes the title. */
export function parseMarkdown(source: string): Imported {
  if (source.length > MAX_IMPORT_CHARS) return { ok: false, error: `That's too long. The limit is ${MAX_IMPORT_CHARS / 1000},000 characters.` };
  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l));
    if (end > 0 && lines.slice(1, end).every((l) => !l.trim() || /^(\s|#|-|[\w-]+\s*:)/.test(l))) lines.splice(0, end + 1);
  }

  let title: string | null = null;
  let fence: string | null = null;
  let current: { heading: string; body: string[] } = { heading: '', body: [] };
  const found: (typeof current)[] = [];
  const close = () => { if (current.heading || current.body.some((l) => l.trim())) found.push(current); };
  const open = (level: number, heading: string) => {
    if (level === 1 && title === null && !found.length && !current.heading && !current.body.some((l) => l.trim())) { title = heading; return; }
    close();
    current = { heading, body: [] };
  };

  for (const line of lines) {
    const mark = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (mark && mark[1]![0] === fence[0] && mark[1]!.length >= fence.length && !mark[2]!.trim()) fence = null;
      current.body.push(line);
      continue;
    }
    if (mark) { fence = mark[1]!; current.body.push(line); continue; }
    const atx = line.match(/^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/);
    if (atx) { open(atx[1]!.length, (atx[2] ?? '').replace(/^#+$/, '').trim()); continue; }
    // A one-line paragraph underlined with === or --- is also a heading.
    const prev = current.body[current.body.length - 1];
    const underline = line.match(/^ {0,3}(=+|-{2,})[ \t]*$/);
    if (underline && prev?.trim() && !/^(\s{4}|\s*([-*+>|]|\d+[.)]))/.test(prev) && !current.body[current.body.length - 2]?.trim()) {
      current.body.pop();
      open(underline[1]![0] === '=' ? 1 : 2, prev.trim());
      continue;
    }
    current.body.push(line);
  }
  close();

  const sections = found.map((s) => ({ heading: s.heading, body: s.body.join('\n').replace(/^(\s*\n)+/, '').trimEnd() }));
  if (!sections.length && !title) return { ok: false, error: 'There is no text to import.' };
  if (sections.length > MAX_IMPORT_SECTIONS) return { ok: false, error: `That has ${sections.length} sections. The limit is ${MAX_IMPORT_SECTIONS}.` };
  return { ok: true, title, sections };
}

/**
 * Give imported sections the ids they had in the published version, matched by heading and then by
 * identical text. Without this, re-importing an edited file would read as "everything removed, everything added".
 */
export function matchSections(sections: Omit<Section, 'id'>[], published: Doc, newId: () => string): Section[] {
  const free = new Set(published.sections);
  const ids: (string | undefined)[] = sections.map(() => undefined);
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  const claim = (same: (a: Omit<Section, 'id'>, b: Section) => boolean) => sections.forEach((s, i) => {
    if (ids[i]) return;
    const hit = [...free].find((p) => same(s, p));
    if (hit) { free.delete(hit); ids[i] = hit.id; }
  });
  claim((a, b) => norm(a.heading) === norm(b.heading) && norm(a.body) === norm(b.body));
  claim((a, b) => !!norm(a.heading) && norm(a.heading) === norm(b.heading));
  claim((a, b) => !!norm(a.body) && norm(a.body) === norm(b.body));
  return sections.map((s, i) => ({ id: ids[i] ?? newId(), ...s }));
}
