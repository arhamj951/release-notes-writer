import type { ChangeSet, ChangelogDraft, Provider } from './types.js';
import { buildPrompt, type PromptOptions } from './prompt.js';

export interface GenerateOptions extends PromptOptions {
  provider: Provider;
  /** Abort the model call after this many ms (default 20000). */
  timeoutMs?: number;
  /** Lets the caller give up early. */
  signal?: AbortSignal;
  /** Called with the reason when generation fails. Generation itself never throws. */
  onError?: (error: unknown) => void;
}

export type ChangelogResult =
  | (ChangelogDraft & { source: 'model' })
  | (ChangelogDraft & { source: 'empty' });

/** Pull the first JSON object out of model text (handles ```json fences and chatter). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced?.[1] ?? text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('no JSON object in model output');
  return JSON.parse(body.slice(start, end + 1));
}

/** Validate and tidy a draft. Throws if the shape is wrong. */
export function validateDraft(value: unknown, maxBullets: number): ChangelogDraft {
  if (!value || typeof value !== 'object') throw new Error('draft is not an object');
  const { summary, bullets } = value as Record<string, unknown>;
  if (typeof summary !== 'string' || !summary.trim()) throw new Error('summary missing');
  if (!Array.isArray(bullets) || bullets.some((b) => typeof b !== 'string')) throw new Error('bullets must be strings');
  const clean = (bullets as string[]).map((b) => b.replace(/^[-*•\s]+/, '').trim()).filter(Boolean);
  return { summary: summary.trim(), bullets: clean.slice(0, maxBullets) };
}

/**
 * Ask the model to word a changelog for a ChangeSet.
 * Returns null on any failure (timeout, bad JSON, provider error) so callers can fall back
 * to `plainNotes()` or ship without notes, never a half-written changelog or a thrown error.
 */
export async function generateChangelog(set: ChangeSet, opts: GenerateOptions): Promise<ChangelogResult | null> {
  const maxBullets = opts.maxBullets ?? 6;
  if (set.isEmpty) return { summary: 'No meaningful changes.', bullets: [], source: 'empty' };

  const { system, user } = buildPrompt(set, opts);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 20_000);
  const giveUp = () => controller.abort();
  opts.signal?.addEventListener('abort', giveUp);
  if (opts.signal?.aborted) giveUp();
  try {
    const out = await opts.provider({ system, user, signal: controller.signal });
    const draft = validateDraft(typeof out === 'string' ? extractJson(out) : out, maxBullets);
    return { ...draft, source: 'model' };
  } catch (error) {
    opts.onError?.(error);
    return null;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', giveUp);
  }
}
