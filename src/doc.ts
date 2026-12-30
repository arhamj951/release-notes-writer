import type { CollectionSpec } from './lib/types';

export interface Section { id: string; heading: string; body: string }
export interface Doc { title: string; sections: Section[] }

export interface Version { number: number; publishedAt: string; doc: Doc; summary: string; bullets: string[]; byAI: boolean; edited?: boolean }

/** What counts as a change: the title, and each section's heading and text. Order does not. */
export const COLLECTIONS: CollectionSpec<Doc>[] = [
  { name: 'title', items: (d) => [{ id: 'doc', title: d.title }], fields: ['title'], label: () => 'Document title' },
  { name: 'section', items: (d) => d.sections, fields: ['heading', 'body'], label: (s) => String(s.heading || 'Untitled section') },
];

export const SAMPLE: Doc = {
  title: 'New starter guide',
  sections: [
    { id: 's1', heading: 'Your first day', body: 'Arrive at 9:30. Your manager meets you at reception and walks you through the office.' },
    { id: 's2', heading: 'Accounts and laptop', body: 'IT sets up your laptop and email before you arrive. Collect it from the IT desk on the second floor.' },
    { id: 's3', heading: 'Lunch', body: 'Lunch is on us for your first week. Ask your buddy where the team usually goes.' },
    { id: 's4', heading: 'Who to ask', body: 'Your manager for work questions, People team for pay and leave.' },
  ],
};

/** A few realistic edits to the sample guide, so a first-time visitor can see the whole flow in one click. */
export function exampleEdit(doc: Doc): Doc {
  const body: Record<string, string> = {
    s1: 'Arrive at 10:00. Your manager meets you at reception, gives you a building pass and walks you through the office.',
    s2: 'IT sets up your laptop and email before you arrive. Collect it from the IT desk on the third floor.',
  };
  const sections = doc.sections.filter((s) => s.id !== 's4').map((s) => ({ ...s, body: body[s.id] ?? s.body }));
  return { ...doc, sections: [...sections, { id: 'example-parking', heading: 'Parking', body: 'Free parking is in the basement. Ask reception for a visitor card for your first week.' }] };
}

export const newId = () => Math.random().toString(36).slice(2, 9);
export const clone = (d: Doc): Doc => JSON.parse(JSON.stringify(d));

export const firstVersion = (): Version => ({
  number: 1, publishedAt: new Date().toISOString(), doc: clone(SAMPLE), summary: 'First published version.', bullets: [], byAI: false,
});
