import type { Doc, Version } from '../doc';
import { AUDIENCES, TONES, type AudienceId, type NotesDraft, type ToneId } from './notes';

export type DiffMode = 'inline' | 'split';
export interface Saved {
  versions: Version[]; draft: Doc;
  notes: NotesDraft | null; excluded: string[]; mode: DiffMode; audience: AudienceId; tone: ToneId;
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

function readDoc(v: unknown): Doc | null {
  if (!isRec(v) || !Array.isArray(v.sections)) return null;
  const seen = new Set<string>();
  const sections = v.sections.filter(isRec).flatMap((s) => {
    const id = str(s.id);
    if (!id || seen.has(id)) return [];
    seen.add(id);
    return [{ id, heading: str(s.heading), body: str(s.body) }];
  });
  return { title: str(v.title), sections };
}

function readVersion(v: unknown): Version | null {
  const doc = isRec(v) ? readDoc(v.doc) : null;
  if (!isRec(v) || !doc || typeof v.number !== 'number') return null;
  return {
    number: v.number, publishedAt: str(v.publishedAt), doc, summary: str(v.summary), bullets: strings(v.bullets), byAI: v.byAI === true,
    ...(v.edited === true ? { edited: true } : {}),
  };
}

function readNotes(v: unknown): NotesDraft | null {
  if (!isRec(v) || typeof v.key !== 'string') return null;
  const source = v.source === 'ai' || v.source === 'fallback' ? v.source : 'plain';
  return { key: v.key, summary: str(v.summary), points: str(v.points), source, edited: v.edited === true };
}

/** Read saved work, including saves from before notes and settings were stored. Null means start fresh. */
export function parseSaved(json: string | null): Saved | null {
  let raw: unknown;
  try { raw = JSON.parse(json ?? 'null'); } catch { return null; }
  if (!isRec(raw) || !Array.isArray(raw.versions)) return null;
  const draft = readDoc(raw.draft);
  const versions = raw.versions.map(readVersion).filter((v) => v !== null).sort((a, b) => a.number - b.number);
  if (!draft || !versions.length) return null;
  const { audience, tone } = raw;
  return {
    versions, draft, notes: readNotes(raw.notes), excluded: strings(raw.excluded), mode: raw.mode === 'split' ? 'split' : 'inline',
    audience: AUDIENCES.find((a) => a.id === audience)?.id ?? 'readers', tone: TONES.find((t) => t.id === tone)?.id ?? 'plain',
  };
}
