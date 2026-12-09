/** Any JSON-like record that lives inside a collection. */
export type Item = Record<string, unknown>;

/** Describes one list of items inside your document (e.g. "steps", "nodes", "sections"). */
export interface CollectionSpec<Doc = unknown> {
  /** Human name used in the changelog, e.g. "step". */
  name: string;
  /** Pull this collection's items out of a document version. Return undefined/[] if absent. */
  items: (doc: Doc) => readonly object[] | undefined | null;
  /** Stable identity for an item across versions. Defaults to `item.id`. */
  id?: (item: Item) => string | number | undefined | null;
  /** Short label for an item, e.g. its title. Defaults to `title`, `name`, `label`, then the id. */
  label?: (item: Item) => string | undefined;
  /**
   * The fields that matter. Dot paths are allowed ("meta.owner").
   * Anything not listed (positions, colours, timestamps) is ignored, so cosmetic edits never reach the changelog.
   */
  fields: readonly string[];
}

export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

export type Change =
  | { kind: 'added'; collection: string; id: string; label: string; item: Item }
  | { kind: 'removed'; collection: string; id: string; label: string; item: Item }
  | { kind: 'changed'; collection: string; id: string; label: string; fields: FieldChange[] };

export interface ChangeSet {
  changes: Change[];
  stats: { added: number; removed: number; changed: number };
  isEmpty: boolean;
  /** Non-fatal problems found while diffing, e.g. duplicate or missing ids. */
  warnings: string[];
}

/** What the model is asked to return. */
export interface ChangelogDraft {
  summary: string;
  bullets: string[];
}

export interface ProviderRequest {
  system: string;
  user: string;
  signal: AbortSignal;
}

/**
 * Bring any model. Return the raw text (JSON is extracted and validated for you)
 * or an already-parsed draft (e.g. from a structured-output API).
 */
export type Provider = (req: ProviderRequest) => Promise<string | ChangelogDraft>;
