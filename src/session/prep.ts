// 話す前の予習：話題を選ぶと、関連フレーズを2分で確認する
import type { Progress, UserPhrase } from '../lib/db';
import type { Phrase, SceneTopic } from '../data/types';

export const PREP_SECONDS = 120;
export const PREP_MAX_CARDS = 12;

export type PrepTopic = SceneTopic | 'family';

export const PREP_TOPICS: { id: PrepTopic; label: string; hint: string }[] = [
  { id: 'video-call', label: 'ビデオ通話', hint: '電話の前に' },
  { id: 'family-gathering', label: '家族の集まり', hint: '会う前に' },
  { id: 'meal', label: '食事', hint: 'ごはんの前に' },
  { id: 'feelings', label: '気持ち・愛情', hint: '彼女と話す前に' },
  { id: 'family', label: '家族・続柄', hint: '呼び方の確認' },
  { id: 'japan-life', label: '日本の生活紹介', hint: '日本のことを聞かれたら' },
  { id: 'work-study', label: '仕事・大学', hint: '近況を話すとき' },
  { id: 'shopping-travel', label: '買い物・移動', hint: '出かける前に' },
];

/**
 * 予習するカードを選ぶ。順番：
 * ① その話題のメモ（訳済み） ② 学習中のもの（段階が低い＝まだ不安なもの順） ③ まだ学んでいないもの（教材の順）
 */
export function prepItems(
  topic: PrepTopic,
  phrases: Phrase[],
  memos: UserPhrase[],
  progress: Map<string, Progress>,
  memoId: (id: string) => string,
): { id: string; fromMemo: boolean }[] {
  const inTopic = (p: Phrase) => (topic === 'family' ? p.category === 'family' : p.topic === topic);
  const memoItems = memos
    .filter((m) => m.status === 'translated' && (topic === 'family' ? m.topic === 'family-gathering' : m.topic === topic))
    .map((m) => ({ id: memoId(m.id), fromMemo: true }));
  const list = phrases.filter(inTopic);
  const learning = list
    .filter((p) => progress.has(p.id))
    .sort((a, b) => progress.get(a.id)!.stage - progress.get(b.id)!.stage)
    .map((p) => ({ id: p.id, fromMemo: false }));
  const unseen = list.filter((p) => !progress.has(p.id)).map((p) => ({ id: p.id, fromMemo: false }));
  return [...memoItems, ...learning, ...unseen].slice(0, PREP_MAX_CARDS);
}
