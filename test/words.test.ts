import { describe, expect, it } from 'vitest';
import { condense, diffWords, tokenise, type Segment } from '../src/lib/words';

const side = (s: Segment[], skip: 'del' | 'ins') => s.filter((x) => x.type !== skip).map((x) => x.text).join('');
const show = (s: Segment[]) => s.map((x) => (x.type === 'same' ? x.text : x.type === 'del' ? `[-${x.text}-]` : `{+${x.text}+}`)).join('');

describe('tokenise', () => {
  it('keeps times, decimals and contractions whole', () => {
    expect(tokenise("Don't pay 1,200.50 at 10:30.")).toEqual(["Don't", ' ', 'pay', ' ', '1,200.50', ' ', 'at', ' ', '10:30', '.']);
  });
  it('handles accents, emoji and other alphabets without losing characters', () => {
    const text = 'Café 👩‍💻 مرحبا\n\n日本語';
    expect(tokenise(text).join('')).toBe(text);
    expect(tokenise('Café')).toEqual(['Café']);
  });
});

describe('diffWords', () => {
  it('marks only the words that changed', () => {
    expect(show(diffWords('Arrive at 9:30. Ask reception.', 'Arrive at 10:00. Ask reception.'))).toBe('Arrive at [-9:30-]{+10:00+}. Ask reception.');
    expect(show(diffWords('Lunch is free.', 'Lunch is always free.'))).toBe('Lunch is {+always +}free.');
  });
  it('joins neighbouring swaps into one', () => {
    expect(show(diffWords('We sell the red car here today', 'We sell the blue van here today'))).toBe('We sell the [-red car-]{+blue van+} here today');
  });
  it('shows a full rewrite as a swap instead of matching stray words', () => {
    expect(diffWords('Collect the laptop from the IT desk upstairs.', 'Parking is free, and the basement opens early.').map((s) => s.type)).toEqual(['del', 'ins']);
  });
  it('handles empty and equal text', () => {
    expect(diffWords('', '')).toEqual([]);
    expect(diffWords('a', 'a')).toEqual([{ type: 'same', text: 'a' }]);
    expect(diffWords('', 'new')).toEqual([{ type: 'ins', text: 'new' }]);
    expect(diffWords('old', '')).toEqual([{ type: 'del', text: 'old' }]);
  });
  it('always rebuilds both sides exactly, whatever the budget', () => {
    let seed = 7;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const bits = ['the', 'cat', ' ', ' ', '\n', '. ', '9:30', ',', 'sat', '  ', 'é'];
    for (let i = 0; i < 400; i++) {
      const make = () => Array.from({ length: rand(30) }, () => bits[rand(bits.length)]).join('');
      const a = make(), b = rand(2) ? make() : a.replace('cat', make());
      for (const budget of [1e6, 60, 0]) {
        const out = diffWords(a, b, budget);
        expect(side(out, 'ins')).toBe(a);
        expect(side(out, 'del')).toBe(b);
      }
    }
  });
  it('still finds small edits in very long text, quickly', () => {
    const lines = Array.from({ length: 4000 }, (_, i) => `Sentence number ${i} says something ordinary.`);
    const next = [...lines];
    next[10] = 'Sentence number 10 says something odd.';
    next[3900] = 'Sentence number 3900 says something odd.';
    const long = (l: string[]) => l.join(' ');
    const started = performance.now();
    const out = diffWords(long(lines), long(next), 20_000_000);
    expect(performance.now() - started).toBeLessThan(3000);
    expect(out.filter((s) => s.type === 'ins').map((s) => s.text)).toEqual(['odd', 'odd']);
  });
  it('gives up gracefully on huge unrelated text', () => {
    const a = 'alpha '.repeat(50_000), b = 'beta '.repeat(50_000);
    const started = performance.now();
    expect(diffWords(a, b).map((s) => s.type)).toEqual(['del', 'ins']);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe('condense', () => {
  it('folds long unchanged text but keeps context, and loses nothing', () => {
    const filler = 'plain words that stay the same '.repeat(20);
    const full = diffWords(`${filler}old ${filler}`, `${filler}new ${filler}`);
    const short = condense(full);
    expect(short.map((s) => s.type)).toEqual(['gap', 'same', 'del', 'ins', 'same', 'gap']);
    expect(short.filter((s) => s.type !== 'ins').map((s) => s.text).join('')).toBe(`${filler}old ${filler}`);
    expect(short[1]!.text.length).toBeLessThan(120);
  });
  it('leaves short text alone', () => {
    const s = diffWords('a b c', 'a x c');
    expect(condense(s)).toEqual(s);
  });
});
