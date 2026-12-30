export interface NotesDoc { title: string; number: number; publishedAt?: string; summary: string; bullets: string[] }
export type Format = 'md' | 'txt' | 'html';

export const FORMATS: Record<Format, { label: string; mime: string }> = {
  md: { label: 'Markdown', mime: 'text/markdown' },
  txt: { label: 'Plain text', mime: 'text/plain' },
  html: { label: 'HTML', mime: 'text/html' },
};

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Notes are plain text, so anything Markdown would treat as formatting is escaped to show as typed. */
export const escapeMarkdown = (s: string) => s
  .replace(/[\\`*[\]<]/g, '\\$&')
  .replace(/&(?=#?\w+;)/g, '\\&')
  .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_')
  .replace(/^(\s*)([#>+=~-])/, '$1\\$2')
  .replace(/^(\s*\d+)([.)])(?=\s|$)/, '$1\\$2');

/** The reader's own calendar date, as 2026-03-09. Empty when the date is missing or broken. */
export function isoDay(value?: string): string {
  const d = new Date(value ?? NaN);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const name = (n: NotesDoc) => n.title.replace(/\s+/g, ' ').trim() || 'Untitled document';
const dated = (n: NotesDoc) => { const day = isoDay(n.publishedAt); return `v${n.number}${day ? ` (${day})` : ''}`; };
const mdBody = (n: NotesDoc) => [n.summary && escapeMarkdown(n.summary), n.bullets.map((b) => `- ${escapeMarkdown(b)}`).join('\n')].filter(Boolean).join('\n\n');

export function renderNotes(n: NotesDoc, format: Format): string {
  if (format === 'md') return `## ${escapeMarkdown(name(n))} ${dated(n)}\n\n${mdBody(n)}\n`;
  if (format === 'txt') return [`${name(n)} ${dated(n)}`, n.summary, n.bullets.map((b) => `- ${b}`).join('\n')].filter(Boolean).join('\n\n') + '\n';
  const list = n.bullets.length ? `<ul>\n${n.bullets.map((b) => `  <li>${escapeHtml(b)}</li>`).join('\n')}\n</ul>` : '';
  return [`<h2>${escapeHtml(`${name(n)} ${dated(n)}`)}</h2>`, n.summary && `<p>${escapeHtml(n.summary)}</p>`, list].filter(Boolean).join('\n') + '\n';
}

/** A downloaded HTML file needs a charset and title; copied HTML is just the fragment. */
export const htmlPage = (n: NotesDoc): string =>
  `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>${escapeHtml(`${name(n)} v${n.number}`)}</title>\n</head>\n<body>\n${renderNotes(n, 'html')}</body>\n</html>\n`;

/** Every version, newest first. */
export function renderChangelog(title: string, versions: NotesDoc[]): string {
  const doc = escapeMarkdown(title.replace(/\s+/g, ' ').trim() || 'Untitled document');
  const entries = [...versions].sort((a, b) => b.number - a.number).map((v) => `## ${dated(v)}\n\n${mdBody(v)}`);
  return `# Changelog\n\nPublished versions of ${doc}, newest first.\n\n${entries.join('\n\n')}\n`;
}

export function fileName(n: NotesDoc, format: Format): string {
  const slug = n.title.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${slug || 'document'}-v${n.number}.${format}`;
}
