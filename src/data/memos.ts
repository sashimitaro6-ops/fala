// 「言えなかった」メモ（userPhrases）。日本語だけで書き、あとでポルトガル語を付けると復習に入る。
import { computed, signal } from '@preact/signals';
import { getAll, put, remove, type UserPhrase } from '../lib/db';
import { today } from '../lib/date';
import { progress, saveProgress } from '../lib/progress';
import { MEMO_PREFIX } from '../session/plan';
import type { ShownPhrase } from './phrases';
import type { Topic } from './types';

export const memos = signal<UserPhrase[]>([]);

/** 新しい順 */
export const sortedMemos = computed(() => [...memos.value].sort((a, b) => b.createdAt - a.createdAt));

export async function loadMemos(): Promise<void> {
  memos.value = await getAll('userPhrases');
}

export const memoItemId = (id: string) => `${MEMO_PREFIX}${id}`;

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function addMemo(ja: string, topic: string): Promise<UserPhrase> {
  const m: UserPhrase = {
    id: newId(),
    ja: ja.trim(),
    pt: '',
    ptSpoken: '',
    topic,
    createdAt: Date.now(),
    status: 'untranslated',
  };
  await put('userPhrases', m);
  memos.value = [...memos.value, m];
  return m;
}

/**
 * メモを更新。ポルトガル語が入ったら「訳済み」にし、初めて訳したときは今日の復習に入れる
 * （段階0・期限は今日。今日の10分で「メモ由来」として最優先で出る）
 */
export async function updateMemo(id: string, patch: Pick<UserPhrase, 'ja' | 'pt' | 'ptSpoken' | 'topic'>): Promise<void> {
  const cur = memos.value.find((m) => m.id === id);
  if (!cur) return;
  const pt = patch.pt.trim();
  const ptSpoken = patch.ptSpoken.trim();
  const next: UserPhrase = {
    ...cur,
    ja: patch.ja.trim(),
    pt,
    // 教科書の形と同じなら空にする（違うときだけ持つ）
    ptSpoken: ptSpoken === pt ? '' : ptSpoken,
    topic: patch.topic,
    status: pt ? 'translated' : 'untranslated',
  };
  await put('userPhrases', next);
  memos.value = memos.value.map((m) => (m.id === id ? next : m));

  const itemId = memoItemId(id);
  if (next.status === 'translated' && !progress.value.has(itemId)) {
    await saveProgress({ itemId, stage: 0, due: today(), lastResult: 'unsure', correct: 0, wrong: 0 });
  } else if (next.status === 'untranslated') {
    await dropProgress(itemId); // ポルトガル語を消したら復習から外す
  }
}

async function dropProgress(itemId: string): Promise<void> {
  if (!progress.value.has(itemId)) return;
  await remove('progress', itemId);
  const next = new Map(progress.value);
  next.delete(itemId);
  progress.value = next;
}

/** メモを削除（復習の記録も消す） */
export async function deleteMemo(id: string): Promise<void> {
  await remove('userPhrases', id);
  memos.value = memos.value.filter((m) => m.id !== id);
  await dropProgress(memoItemId(id));
}

/** 今日の10分で使う形に変換（訳済みのものだけ） */
export function memoAsPhrase(m: UserPhrase): ShownPhrase {
  return {
    id: memoItemId(m.id),
    category: 'scene',
    topic: (m.topic || 'feelings') as Topic,
    ja: m.ja,
    pt: m.pt,
    ptSpoken: m.ptSpoken || undefined,
    edited: false,
    fromMemo: true,
  };
}

/** 翻訳サイト・Claude を日本語入りで開くURL */
export function translateLinks(ja: string): { label: string; url: string }[] {
  const q = encodeURIComponent(ja);
  const prompt = encodeURIComponent(
    `次の日本語を、ブラジルの家族や恋人との日常会話で自然なブラジル・ポルトガル語にしてください。\n` +
      `アプリに貼り付けるので、説明は付けず、次の2行の書式だけで答えてください（話し言葉が教科書の形と同じなら同じ文を書く）。\n` +
      `教科書: （ポルトガル語）\n話し言葉: （a gente・tá・cê などを使った実際の言い方）\n\n「${ja}」`,
  );
  return [
    { label: 'Google翻訳', url: `https://translate.google.com/?sl=ja&tl=pt&text=${q}&op=translate` },
    { label: 'DeepL', url: `https://www.deepl.com/translator#ja/pt-BR/${q}` },
    { label: 'Claudeに聞く', url: `https://claude.ai/new?q=${prompt}` },
  ];
}

/**
 * AIの答えを「教科書」「話し言葉」に分ける。
 * 「教科書: …」「話し言葉: …」の行があればそれぞれへ。なければ最初の1行を教科書の形に入れる。
 */
export function parseAiAnswer(text: string): { pt: string; ptSpoken: string } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-*•]\s*/, '').replace(/\*\*/g, ''))
    .filter(Boolean);
  const pick = (label: RegExp) => {
    const line = lines.find((l) => label.test(l));
    return line ? line.replace(label, '').trim().replace(/^["「“]|["」”]$/g, '') : '';
  };
  const pt = pick(/^(教科書(の形)?|標準)\s*[:：]\s*/);
  const spoken = pick(/^(話し言葉|口語)\s*[:：]\s*/);
  if (pt || spoken) return { pt: pt || spoken, ptSpoken: spoken && spoken !== pt ? spoken : '' };
  return { pt: (lines[0] ?? '').replace(/^["「“]|["」”]$/g, ''), ptSpoken: '' };
}
