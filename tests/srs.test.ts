import { describe, expect, it } from 'vitest';
import { applyResult } from '../src/lib/srs';
import { streakOn, emptyLog } from '../src/lib/progress';
import type { Progress } from '../src/lib/db';

const T = '2026-12-02';
const p = (stage: number): Progress => ({ itemId: 'x', stage, due: T, lastResult: 'good', correct: 0, wrong: 0 });

describe('applyResult（SPECの復習の間隔）', () => {
  it('新しいカードを言えた → 段階1・翌日', () => {
    const r = applyResult(undefined, 'x', 'good', T, false);
    expect(r.progress.stage).toBe(1);
    expect(r.progress.due).toBe('2026-12-03');
    expect(r.requeue).toBe(false);
  });
  it('新しいカードがあやしい → 段階0のまま・同じ回の最後にもう一度', () => {
    const r = applyResult(undefined, 'x', 'unsure', T, false);
    expect(r.progress.stage).toBe(0);
    expect(r.requeue).toBe(true);
  });
  it('言えた：段階が1つずつ上がり、間隔は 3/7/14/30/60 日', () => {
    const expected = [
      [1, 2, '2026-12-05'],
      [2, 3, '2026-12-09'],
      [3, 4, '2026-12-16'],
      [4, 5, '2027-01-01'],
      [5, 6, '2027-01-31'],
      [6, 6, '2027-01-31'],
    ] as const;
    for (const [from, to, due] of expected) {
      const r = applyResult(p(from), 'x', 'good', T, false);
      expect(r.progress.stage).toBe(to);
      expect(r.progress.due).toBe(due);
    }
  });
  it('あやしい：同じ段階のまま', () => {
    expect(applyResult(p(3), 'x', 'unsure', T, false).progress.stage).toBe(3);
  });
  it('言えなかった：段階1に戻し、同じ回の最後にもう一度', () => {
    const r = applyResult(p(5), 'x', 'bad', T, false);
    expect(r.progress.stage).toBe(1);
    expect(r.requeue).toBe(true);
    expect(r.progress.wrong).toBe(1);
  });
  it('同じ回の出し直しでは段階を上げない（段階0だけは1にする）', () => {
    expect(applyResult(p(1), 'x', 'good', T, true).progress.stage).toBe(1);
    expect(applyResult(p(0), 'x', 'good', T, true).progress.stage).toBe(1);
    expect(applyResult(p(1), 'x', 'good', T, true).requeue).toBe(false);
  });
});

describe('streakOn（連続日数）', () => {
  const log = (date: string) => ({ ...emptyLog(date), reviewed: 1, completed: 1 });
  it('今日まで3日連続', () => {
    const m = new Map(['2026-11-30', '2026-12-01', '2026-12-02'].map((d) => [d, log(d)]));
    expect(streakOn(T, m)).toBe(3);
  });
  it('今日まだでも、昨日まで続いていれば途切れない', () => {
    const m = new Map(['2026-11-30', '2026-12-01'].map((d) => [d, log(d)]));
    expect(streakOn(T, m)).toBe(2);
  });
  it('一昨日で止まっていたら0', () => {
    const m = new Map([['2026-11-30', log('2026-11-30')]]);
    expect(streakOn(T, m)).toBe(0);
  });
});

describe('isStudyDay（完了判定）', () => {
  it('今日の10分を最後までやった日だけ数える', async () => {
    const { isStudyDay } = await import('../src/lib/progress');
    expect(isStudyDay({ ...emptyLog('2026-12-02'), reviewed: 1, completed: 0 })).toBe(false);
    expect(isStudyDay({ ...emptyLog('2026-12-02'), listeningTotal: 10, completed: 0 })).toBe(false);
    expect(isStudyDay({ ...emptyLog('2026-12-02'), completed: 1 })).toBe(true);
  });
  it('completed のない古い記録は、何か答えていれば数える', async () => {
    const { isStudyDay } = await import('../src/lib/progress');
    const old = { date: '2026-11-30', seconds: 0, reviewed: 3, learned: 0, listeningCorrect: 0, listeningTotal: 0 };
    expect(isStudyDay(old)).toBe(true);
  });
});

describe('lastRatedOn（同じ日の再挑戦で段階を上げない）', () => {
  it('評価した日を記録する', () => {
    expect(applyResult(undefined, 'x', 'good', T, false).progress.lastRatedOn).toBe(T);
  });
});

describe('lastWrongOn（今日1度でも間違えたか）', () => {
  it('間違えた日を残し、そのあと正解しても消えない', () => {
    const bad = applyResult(undefined, 'x', 'bad', T, false).progress;
    expect(bad.lastWrongOn).toBe(T);
    const good = applyResult(bad, 'x', 'good', T, true).progress;
    expect(good.lastWrongOn).toBe(T);
  });
});
