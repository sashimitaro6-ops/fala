// 「今日の10分」のメニューを組む（SPEC「今日の10分」）。件数で組み、時間では組まない。
import type { Phrase, PhraseCategory } from '../data/types';
import type { DailyLog, Progress } from '../lib/db';
import { dayNumber } from '../lib/date';
import { isDue } from '../lib/srs';

export const MAX_REVIEW = 12;
export const OVERDUE_LIMIT = 20; // これを超える日は新規0件
export const LISTENING_COUNT = 6;
/** 日替わりで回す順番 */
export const NEW_ROTATION: PhraseCategory[] = ['scene', 'aizuchi', 'verb', 'family'];
/** メモ由来のカードのIDの頭（ステップ5で使う） */
export const MEMO_PREFIX = 'memo:';

export interface Plan {
  review: string[];
  fresh: string[];
  listening: string[];
  dueCount: number;
  freshCategory: PhraseCategory;
}

export function buildPlan(opts: {
  phrases: Phrase[];
  progress: Map<string, Progress>;
  todayStr: string;
  newPerDay: number;
  todayLog: DailyLog | undefined;
  /** 乱数（テスト用に差し替え可） */
  random?: () => number;
}): Plan {
  const { phrases, progress, todayStr, newPerDay, todayLog, random = Math.random } = opts;
  const known = new Set(phrases.map((p) => p.id));

  // ①復習：期限が来たもの。メモ由来を優先 → 期限が古い順 → 段階が低い順
  const due = [...progress.values()].filter(
    (p) => isDue(p, todayStr) && (known.has(p.itemId) || p.itemId.startsWith(MEMO_PREFIX)),
  );
  due.sort(
    (a, b) =>
      Number(b.itemId.startsWith(MEMO_PREFIX)) - Number(a.itemId.startsWith(MEMO_PREFIX)) ||
      a.due.localeCompare(b.due) ||
      a.stage - b.stage,
  );
  const review = due.slice(0, MAX_REVIEW).map((p) => p.itemId);

  // ②新規：今日すでに覚えた分は差し引く。期限切れが多すぎる日は0件
  const rot = dayNumber(todayStr) % NEW_ROTATION.length;
  const freshCategory = NEW_ROTATION[rot];
  let freshWanted = due.length > OVERDUE_LIMIT ? 0 : Math.max(0, newPerDay - (todayLog?.learned ?? 0));
  const fresh: string[] = [];
  // 挨拶・自己紹介は、まだ学んでいないものがあれば最初に出す（家族と会って最初に言う言葉なので）
  for (const p of phrases) {
    if (freshWanted === 0) break;
    if (p.topic === 'greetings' && !progress.has(p.id)) {
      fresh.push(p.id);
      freshWanted--;
    }
  }
  for (let i = 0; i < NEW_ROTATION.length && freshWanted > 0; i++) {
    const cat = NEW_ROTATION[(rot + i) % NEW_ROTATION.length];
    for (const p of phrases) {
      if (freshWanted === 0) break;
      if (p.category === cat && !progress.has(p.id) && !fresh.includes(p.id)) {
        fresh.push(p.id);
        freshWanted--;
      }
    }
  }

  // ③聞き取り：一度見たものだけを出す（習っていない文を勘で答えさせない）。
  // 以前に学んだもの（今日の復習・新規以外）を優先し、足りなければ今日の復習・新規から
  const used = new Set([...review, ...fresh]);
  const listenable = (p: Phrase) => p.category !== 'verb' && p.category !== 'number';
  const learned = shuffle(
    phrases.filter((p) => listenable(p) && progress.has(p.id) && !used.has(p.id)).map((p) => p.id),
    random,
  );
  const todays = shuffle(
    [...review, ...fresh].filter((id) => {
      const p = phrases.find((x) => x.id === id);
      return p && listenable(p);
    }),
    random,
  );
  const listening = [...new Set([...learned, ...todays])].slice(0, LISTENING_COUNT);

  return { review, fresh, listening, dueCount: due.length, freshCategory };
}

export function shuffle<T>(arr: T[], random: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 聞き取りの4択：正解＋同じ分類から日本語が違うもの3つ（誤答の選択肢は未学習の文でもよい） */
export function listeningChoices(answer: Phrase, phrases: Phrase[], random: () => number = Math.random): string[] {
  const pool = shuffle(
    phrases.filter((p) => p.id !== answer.id && p.category === answer.category && p.ja !== answer.ja),
    random,
  );
  const wrong: string[] = [];
  for (const p of pool) {
    if (!wrong.includes(p.ja)) wrong.push(p.ja);
    if (wrong.length === 3) break;
  }
  return shuffle([answer.ja, ...wrong], random);
}
