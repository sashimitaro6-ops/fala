import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { expandQuery, matchesAny } from '../src/lib/searchAliases';
import { TOPIC_LABELS, type Phrase } from '../src/data/types';

const phrases: Phrase[] = JSON.parse(readFileSync('public/data/phrases.json', 'utf8'));
const search = (q: string) => {
  const terms = expandQuery(q);
  return phrases.filter((p) =>
    matchesAny([p.ja, p.pt, p.ptSpoken ?? '', p.note ?? '', TOPIC_LABELS[p.topic] ?? ''], terms),
  );
};

describe('検索の表記ゆれ・言い換え', () => {
  it('レビューで0件だった語がヒットする', () => {
    for (const q of ['美味しい', 'つかれた', 'すき', 'さみしい', '電話']) {
      expect(search(q).length, q).toBeGreaterThan(0);
    }
  });
  it('「電話」でビデオ通話の話題が出る', () => {
    expect(search('電話').some((p) => p.topic === 'video-call')).toBe(true);
  });
  it('話題名でも探せる', () => {
    expect(search('買い物・移動').length).toBeGreaterThan(10);
  });
  it('記号や空白は無視する', () => {
    expect(search('いくら？').length).toBeGreaterThan(0);
  });
  it('ポルトガル語のアクセントなしは従来どおり', () => {
    expect(search('voce').length).toBeGreaterThan(0);
  });
  it('関係のない語では広げない', () => {
    expect(expandQuery('Bom apetite')).toEqual(['bomapetite']);
  });
});
