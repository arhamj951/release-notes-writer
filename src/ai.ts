import type { Provider } from './lib/types';

/** Free Cloudflare Workers AI endpoint (see /worker). Override with VITE_AI_URL. */
export const AI_URL: string = import.meta.env.VITE_AI_URL ?? 'https://release-notes-writer.arhamj951.workers.dev';

const SCHEMA = {
  type: 'object',
  properties: { summary: { type: 'string' }, bullets: { type: 'array', items: { type: 'string' } } },
  required: ['summary', 'bullets'],
};

export const workerProvider: Provider = async ({ system, user, signal }) => {
  const res = await fetch(AI_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ system, user, schema: SCHEMA }),
    signal,
  });
  if (!res.ok) throw new Error(`AI service returned ${res.status}`);
  const data = (await res.json()) as { text?: string };
  if (!data.text) throw new Error('AI service returned no text');
  return data.text;
};
