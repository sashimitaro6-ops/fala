// 学習の進み具合（progress）と日ごとの記録（dailyLogs）。signal で持ち、変更はすぐ保存する。
import { computed, signal } from '@preact/signals';
import { getAll, put, type DailyLog, type Progress } from './db';
import { addDays, today } from './date';
import { USABLE_STAGE } from './srs';

export const progress = signal<Map<string, Progress>>(new Map());
export const logs = signal<Map<string, DailyLog>>(new Map());

export async function loadProgress(): Promise<void> {
  const [ps, ls] = await Promise.all([getAll('progress'), getAll('dailyLogs')]);
  progress.value = new Map(ps.map((p) => [p.itemId, p]));
  logs.value = new Map(ls.map((l) => [l.date, l]));
}

export async function saveProgress(p: Progress): Promise<void> {
  const next = new Map(progress.value);
  next.set(p.itemId, p);
  progress.value = next;
  await put('progress', p);
}

export function emptyLog(date: string): DailyLog {
  return { date, seconds: 0, reviewed: 0, learned: 0, listeningCorrect: 0, listeningTotal: 0, completed: 0 };
}

/** 今日の記録に足し込む */
export async function addToLog(date: string, delta: Partial<Omit<DailyLog, 'date'>>): Promise<void> {
  const cur = logs.value.get(date) ?? emptyLog(date);
  const nextLog: DailyLog = { ...cur };
  for (const [k, v] of Object.entries(delta) as [keyof Omit<DailyLog, 'date'>, number][]) {
    nextLog[k] = (nextLog[k] ?? 0) + v;
  }
  const next = new Map(logs.value);
  next.set(date, nextLog);
  logs.value = next;
  await put('dailyLogs', nextLog);
}

/**
 * 「学習した日」か。今日の10分を最後まで（または時間切れまで）やった日だけを数える。
 * 1問だけ答えてやめた日や、数字の聞き取りだけの日は数えない。
 * completed がない古い記録は、以前の基準（何か1つでも答えた日）で判定する。
 */
export function isStudyDay(l: DailyLog | undefined): boolean {
  if (!l) return false;
  if (l.completed !== undefined) return l.completed > 0;
  return l.reviewed + l.learned + l.listeningTotal > 0;
}
const active = isStudyDay;

/** 連続日数。今日まだやっていなくても、昨日まで続いていれば途切れていない扱い */
export function streakOn(date: string, all: Map<string, DailyLog>): number {
  let d = active(all.get(date)) ? date : addDays(date, -1);
  let n = 0;
  while (active(all.get(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export const streak = computed(() => streakOn(today(), logs.value));
export const doneToday = computed(() => active(logs.value.get(today())));
export const usableCount = computed(
  () => [...progress.value.values()].filter((p) => p.stage >= USABLE_STAGE).length,
);
