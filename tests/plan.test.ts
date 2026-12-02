import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildPlan, listeningChoices, MAX_REVIEW, MEMO_PREFIX, NEW_ROTATION } from '../src/session/plan';
import type { Phrase } from '../src/data/types';
import type { Progress } from '../src/lib/db';
import { dayNumber } from '../src/lib/date';

const phrases: Phrase[] = JSON.parse(readFileSync('public/data/phrases.json', 'utf8'));
const T = '2026-12-02';
const prog = (itemId: string, due: string, stage = 2): Progress => ({
  itemId, stage, due, lastResult: 'good', correct: 1, wrong: 0,
});
const base = { phrases, todayStr: T, newPerDay: 5, todayLog: undefined, random: () => 0.3 };

describe('buildPlan', () => {
  it('初日：復習0・新規5（その日の分類）・聞き取り6', () => {
    const plan = buildPlan({ ...base, progress: new Map() });
    expect(plan.review).toHaveLength(0);
    expect(plan.fresh).toHaveLength(5);
    const cat = NEW_ROTATION[dayNumber(T) % 4];
    expect(plan.fresh.every((id) => phrases.find((p) => p.id === id)!.category === cat)).toBe(true);
    expect(plan.listening).toHaveLength(6);
  });

  it('新規の分類は日替わりで 場面別→相づち→動詞→家族', () => {
    const cats = [0, 1, 2, 3].map((i) => {
      const d = new Date(2026, 11, 2 + i);
      const s = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return buildPlan({ ...base, todayStr: s, progress: new Map() }).freshCategory;
    });
    const start = NEW_ROTATION.indexOf(cats[0]);
    expect(cats).toEqual([0, 1, 2, 3].map((i) => NEW_ROTATION[(start + i) % 4]));
  });

  it('復習は最大12枚、メモ由来が先頭', () => {
    const m = new Map<string, Progress>();
    phrases.slice(0, 15).forEach((p) => m.set(p.id, prog(p.id, '2026-11-20')));
    m.set(`${MEMO_PREFIX}abc`, prog(`${MEMO_PREFIX}abc`, T));
    const plan = buildPlan({ ...base, progress: m });
    expect(plan.review).toHaveLength(MAX_REVIEW);
    expect(plan.review[0]).toBe(`${MEMO_PREFIX}abc`);
  });

  it('期限前のカードは復習に入らない', () => {
    const m = new Map([[phrases[0].id, prog(phrases[0].id, '2026-12-03')]]);
    expect(buildPlan({ ...base, progress: m }).review).toHaveLength(0);
  });

  it('期限切れが20枚を超える日は新規0件', () => {
    const m = new Map<string, Progress>();
    phrases.slice(0, 21).forEach((p) => m.set(p.id, prog(p.id, '2026-11-01')));
    const plan = buildPlan({ ...base, progress: m });
    expect(plan.fresh).toHaveLength(0);
    expect(plan.review).toHaveLength(MAX_REVIEW);
  });

  it('今日すでに覚えた分は新規から差し引く', () => {
    const plan = buildPlan({
      ...base,
      progress: new Map(),
      todayLog: { date: T, seconds: 0, reviewed: 0, learned: 3, listeningCorrect: 0, listeningTotal: 0 },
    });
    expect(plan.fresh).toHaveLength(2);
  });

  it('聞き取りに動詞カードは入らず、重複もない', () => {
    const plan = buildPlan({ ...base, progress: new Map() });
    const cats = plan.listening.map((id) => phrases.find((p) => p.id === id)!.category);
    expect(cats).not.toContain('verb');
    expect(new Set(plan.listening).size).toBe(plan.listening.length);
  });
});

describe('listeningChoices', () => {
  it('正解を含む、日本語が重複しない4択', () => {
    for (const p of phrases.filter((x) => x.category !== 'verb').slice(0, 50)) {
      const c = listeningChoices(p, phrases);
      expect(c).toHaveLength(4);
      expect(c).toContain(p.ja);
      expect(new Set(c).size).toBe(4);
    }
  });
});
