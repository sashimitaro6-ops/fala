import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blankChoices, blanked, SPEAKERS } from '../src/data/dialogues';
import { PREP_CLARIFY_IDS, PREP_MAX_CARDS, PREP_TOPICS, prepItems, spread } from '../src/session/prep';
import type { Dialogue, Phrase } from '../src/data/types';
import type { Progress, UserPhrase } from '../src/lib/db';

const dialogues: Dialogue[] = JSON.parse(readFileSync('public/data/dialogues.json', 'utf8'));
const phrases: Phrase[] = JSON.parse(readFileSync('public/data/phrases.json', 'utf8'));

describe('ミニ会話', () => {
  it('話し手はすべて表示名がある', () => {
    for (const d of dialogues) for (const t of d.turns) expect(SPEAKERS[t.speaker], `${d.id} ${t.speaker}`).toBeDefined();
  });
  it('自分の穴埋めは、正解を含む重複なしの4択', () => {
    for (const d of dialogues) {
      for (const t of d.turns.filter((x) => x.speaker === 'eu' && x.blank)) {
        const c = blankChoices(t, dialogues);
        expect(c).toHaveLength(4);
        expect(c).toContain(t.blank);
        expect(new Set(c).size).toBe(4);
      }
    }
  });
  it('穴の前後を組み直すと元の文に戻る', () => {
    for (const d of dialogues) {
      for (const t of d.turns.filter((x) => x.blank)) {
        const b = blanked(t)!;
        expect(b.before + t.blank + b.after).toBe(t.pt);
      }
    }
  });
});

describe('予習のカード選び', () => {
  const memoId = (id: string) => `memo:${id}`;
  const memo = (id: string, topic: string, status: UserPhrase['status'] = 'translated'): UserPhrase => ({
    id, ja: 'x', pt: 'y', ptSpoken: '', topic, createdAt: 0, status,
  });
  const prog = (itemId: string, stage: number): Progress => ({
    itemId, stage, due: '2026-12-10', lastResult: 'good', correct: 1, wrong: 0,
  });

  it('全話題で、聞き返し4件＋話題の最大12枚・重複なし', () => {
    for (const t of PREP_TOPICS) {
      const items = prepItems(t.id, phrases, [], new Map(), memoId);
      expect(items.slice(0, 4).map((x) => x.id)).toEqual(PREP_CLARIFY_IDS);
      expect(items.length).toBeLessThanOrEqual(PREP_MAX_CARDS + PREP_CLARIFY_IDS.length);
      expect(new Set(items.map((x) => x.id)).size).toBe(items.length);
    }
  });
  it('メモ（訳済み）→ 学習中（段階が低い順）→ 未学習 の順', () => {
    const calls = phrases.filter((p) => p.topic === 'video-call');
    const progress = new Map([
      [calls[5].id, prog(calls[5].id, 3)],
      [calls[7].id, prog(calls[7].id, 1)],
    ]);
    const items = prepItems(
      'video-call',
      phrases,
      [memo('a', 'video-call'), memo('b', 'video-call', 'untranslated'), memo('c', 'meal'), memo('d', '')],
      progress,
      memoId,
    );
    const ids = items.map((x) => x.id).slice(PREP_CLARIFY_IDS.length);
    expect(ids).toContain('memo:d'); // 話題なしのメモはどの話題にも出る
    expect(ids).not.toContain('memo:c');
    expect(ids).not.toContain('memo:b');
    expect(ids.slice(2, 5)).toEqual([calls[7].id, calls[5].id, calls[0].id]);
  });
  it('話題なしのメモは最大3件（新しい順）で、話題のフレーズを押し出さない', () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ ...memo(`n${i}`, ''), createdAt: i }));
    const items = prepItems('video-call', phrases, many, new Map(), memoId);
    const memoIds = items.filter((x) => x.fromMemo).map((x) => x.id);
    expect(memoIds).toEqual(['memo:n14', 'memo:n13', 'memo:n12']);
    expect(items.length).toBe(PREP_MAX_CARDS + PREP_CLARIFY_IDS.length);
  });
  it('未学習の文は話題の端から端まで満遍なく選ぶ', () => {
    expect(spread([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5)).toEqual([1, 3, 5, 7, 9]);
    const items = prepItems('video-call', phrases, [], new Map(), memoId).slice(PREP_CLARIFY_IDS.length);
    const calls = phrases.filter((p) => p.topic === 'video-call');
    const last = calls.indexOf(calls.find((p) => p.id === items.at(-1)!.id)!);
    expect(last).toBeGreaterThan(18); // 先頭12件だけで終わらない
  });
  it('「家族・続柄」は家族の分類から選ぶ', () => {
    const items = prepItems('family', phrases, [], new Map(), memoId).slice(PREP_CLARIFY_IDS.length);
    const cats = items.map((x) => phrases.find((p) => p.id === x.id)!.category);
    expect(new Set(cats)).toEqual(new Set(['family']));
  });
});
