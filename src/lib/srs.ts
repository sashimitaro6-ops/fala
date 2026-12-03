// 復習の間隔（SPEC「今日の10分」）
// 段階0=同じ回の最後、1=1日、2=3日、3=7日、4=14日、5=30日、6=60日
import { addDays } from './date';
import type { ItemResult, Progress } from './db';

export const INTERVAL_DAYS = [0, 1, 3, 7, 14, 30, 60] as const;
export const MAX_STAGE = INTERVAL_DAYS.length - 1;
/** 段階4以上を「使える表現」として数える */
export const USABLE_STAGE = 4;

export interface Applied {
  progress: Progress;
  /** 同じ回の最後にもう一度出すか */
  requeue: boolean;
}

/**
 * 評価を反映する。
 * - その回で初めての評価：言えた・正解=1段階上げる／あやしい=そのまま／言えなかった・不正解=段階1に戻す
 * - 同じ回の出し直し（repeat）：段階は上げない（段階0のものだけ、言えたら1にする）
 * - 段階0のまま、または言えなかったときは同じ回の最後にもう一度
 */
export function applyResult(
  prev: Progress | undefined,
  itemId: string,
  result: ItemResult,
  todayStr: string,
  repeat: boolean,
): Applied {
  const before = prev?.stage ?? 0;
  let stage: number;
  if (!repeat) {
    stage = result === 'good' ? Math.min(before + 1, MAX_STAGE) : result === 'bad' ? 1 : before;
  } else {
    stage = result === 'bad' ? 1 : result === 'good' && before === 0 ? 1 : before;
  }
  return {
    progress: {
      itemId,
      stage,
      due: addDays(todayStr, INTERVAL_DAYS[stage]),
      lastResult: result,
      correct: (prev?.correct ?? 0) + (result === 'good' ? 1 : 0),
      wrong: (prev?.wrong ?? 0) + (result === 'bad' ? 1 : 0),
      lastRatedOn: todayStr,
      lastWrongOn: result === 'bad' ? todayStr : prev?.lastWrongOn,
    },
    requeue: result === 'bad' || stage === 0,
  };
}

export function isDue(p: Progress, todayStr: string): boolean {
  return p.due <= todayStr;
}
