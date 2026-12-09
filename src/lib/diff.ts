import type { Change, ChangeSet, CollectionSpec, FieldChange, Item } from './types.js';

const get = (obj: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((acc, key) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[key] : undefined), obj);

/** Key-order-independent serialisation so {a,b} and {b,a} compare equal. */
export const stableStringify = (value: unknown): string => {
  if (value === undefined) return 'undefined';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.keys(value as object)
    .sort()
    .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`);
  return `{${entries.join(',')}}`;
};

const defaultId = (item: Item) => item.id as string | number | undefined;
const defaultLabel = (item: Item): string | undefined => {
  for (const key of ['title', 'name', 'label']) {
    const v = item[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return undefined;
};

function index(items: readonly Item[], spec: CollectionSpec<any>, version: string, warnings: string[]) {
  const map = new Map<string, Item>();
  const idOf = spec.id ?? defaultId;
  items.forEach((item, i) => {
    const raw = idOf(item);
    if (raw === undefined || raw === null || raw === '') {
      warnings.push(`${spec.name} #${i} in the ${version} version has no id and was skipped`);
      return;
    }
    const id = String(raw);
    if (map.has(id)) warnings.push(`duplicate ${spec.name} id "${id}" in the ${version} version; the last one wins`);
    map.set(id, item);
  });
  return map;
}

/**
 * Compare two versions of a document, collection by collection, matching items by stable id.
 * Only the listed fields are compared, so layout and other cosmetic edits are ignored.
 */
export function diffDocuments<Doc>(before: Doc, after: Doc, collections: readonly CollectionSpec<Doc>[]): ChangeSet {
  const changes: Change[] = [];
  const warnings: string[] = [];

  for (const spec of collections) {
    const labelOf = (item: Item, id: string) => (spec.label ?? defaultLabel)(item) ?? id;
    const prev = index((spec.items(before) ?? []) as readonly Item[], spec, 'before', warnings);
    const next = index((spec.items(after) ?? []) as readonly Item[], spec, 'after', warnings);

    for (const [id, item] of next) {
      const old = prev.get(id);
      if (!old) {
        changes.push({ kind: 'added', collection: spec.name, id, label: labelOf(item, id), item });
        continue;
      }
      const fields: FieldChange[] = [];
      for (const field of spec.fields) {
        const a = get(old, field);
        const b = get(item, field);
        if (stableStringify(a) !== stableStringify(b)) fields.push({ field, before: a, after: b });
      }
      if (fields.length) changes.push({ kind: 'changed', collection: spec.name, id, label: labelOf(item, id), fields });
    }
    for (const [id, item] of prev) {
      if (!next.has(id)) changes.push({ kind: 'removed', collection: spec.name, id, label: labelOf(item, id), item });
    }
  }

  const stats = {
    added: changes.filter((c) => c.kind === 'added').length,
    removed: changes.filter((c) => c.kind === 'removed').length,
    changed: changes.filter((c) => c.kind === 'changed').length,
  };
  return { changes, stats, isEmpty: changes.length === 0, warnings };
}
