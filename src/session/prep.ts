// 話す前の予習：話題を選ぶと、関連フレーズを2分で確認する
import type { Progress, UserPhrase } from '../lib/db';
import type { Phrase, SceneTopic } from '../data/types';

export const PREP_SECONDS = 120;
export const PREP_MAX_CARDS = 12;
/** どの予習にも先頭に出す聞き返し（ゆっくり言って／わからない／どういうこと？／ポルトガル語で何て言うの？） */
export const PREP_CLARIFY_IDS = ['az-clarify-02', 'az-clarify-05', 'az-clarify-01', 'az-clarify-06'];
/** 話題なしのメモは予習に何件まで出すか */
export const PREP_MAX_UNTAGGED_MEMOS = 3;

export type PrepTopic = SceneTopic | 'family';

export const PREP_TOPICS: { id: PrepTopic; label: string; hint: string }[] = [
  { id: 'video-call', label: 'ビデオ通話', hint: '電話の前に' },
  { id: 'family-gathering', label: '家族の集まり', hint: '会う前に' },
  { id: 'greetings', label: '挨拶・自己紹介', hint: '初めて会う前に' },
  { id: 'meal', label: '食事', hint: 'ごはんの前に' },
  { id: 'feelings', label: '気持ち・愛情', hint: '彼女と話す前に' },
  { id: 'family', label: '家族・続柄', hint: '呼び方の確認' },
  { id: 'japan-life', label: '日本の生活紹介', hint: '日本のことを聞かれたら' },
  { id: 'work-study', label: '仕事・大学', hint: '近況を話すとき' },
  { id: 'shopping-travel', label: '買い物・移動', hint: '出かける前に' },
];

/**
 * 予習するカードを選ぶ。順番：
 * ① その話題のメモ（訳済み）と、話題なしのメモ（新しい順に最大3件） ② 学習中のもの（段階が低い＝まだ不安なもの順） ③ まだ学んでいないもの（教材の順）
 */
export function prepItems(
  topic: PrepTopic,
  phrases: Phrase[],
  memos: UserPhrase[],
  progress: Map<string, Progress>,
  memoId: (id: string) => string,
): { id: string; fromMemo: boolean }[] {
  const inTopic = (p: Phrase) => (topic === 'family' ? p.category === 'family' : p.topic === topic);
  // その話題のメモは全部、話題なしのメモ（ホームの簡易メモなど）は新しい順に最大3件だけ出す。
  // 話題なしを全部出すと、メモがたまったときに予習がメモだけになってしまうため
  const translated = memos.filter((m) => m.status === 'translated').sort((a, b) => b.createdAt - a.createdAt);
  const inTopicMemo = (m: UserPhrase) => (topic === 'family' ? m.topic === 'family-gathering' : m.topic === topic);
  const memoItems = [
    ...translated.filter(inTopicMemo),
    ...translated.filter((m) => m.topic === '').slice(0, PREP_MAX_UNTAGGED_MEMOS),
  ].map((m) => ({ id: memoId(m.id), fromMemo: true }));
  const list = phrases.filter(inTopic);
  const learning = list
    .filter((p) => progress.has(p.id))
    .sort((a, b) => progress.get(a.id)!.stage - progress.get(b.id)!.stage)
    .map((p) => ({ id: p.id, fromMemo: false }));
  // 未学習の文は、教材の並びから満遍なく間引いて選ぶ（先頭から取ると似た文ばかりになるため。
  // 例：ビデオ通話の先頭は回線トラブルの文が続く）
  const room = Math.max(0, PREP_MAX_CARDS - memoItems.length - learning.length);
  const unseen = spread(
    list.filter((p) => !progress.has(p.id)),
    room,
  ).map((p) => ({ id: p.id, fromMemo: false }));
  const topicItems = [...memoItems, ...learning, ...unseen].slice(0, PREP_MAX_CARDS);

  // 通話の前にいちばん要る聞き返しを、どの話題でも先頭に固定で出す（12件とは別枠）
  const known = new Set(phrases.map((p) => p.id));
  const clarify = PREP_CLARIFY_IDS.filter((id) => known.has(id) && !topicItems.some((x) => x.id === id)).map(
    (id) => ({ id, fromMemo: false }),
  );
  return [...clarify, ...topicItems];
}

/** 配列から n 個を、端から端まで均等な間隔で選ぶ */
export function spread<T>(arr: T[], n: number): T[] {
  if (n <= 0) return [];
  if (arr.length <= n) return arr;
  return Array.from({ length: n }, (_, i) => arr[Math.floor((i * arr.length) / n)]);
}
