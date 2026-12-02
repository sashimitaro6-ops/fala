// ミニ会話の補助：話し手の表示名・声の高さ、穴埋めの選択肢
import type { Dialogue, DialogueTurn } from './types';
import { shuffle } from '../session/plan';

export const SPEAKERS: Record<string, { label: string; pitch: number }> = {
  eu: { label: 'あなた', pitch: 1 },
  namorada: { label: '彼女', pitch: 1.2 },
  sogra: { label: 'お義母さん', pitch: 1.15 },
  sogro: { label: 'お義父さん', pitch: 0.8 },
  cunhado: { label: '義理の兄弟', pitch: 0.9 },
  atendente: { label: '店員', pitch: 1.1 },
  motorista: { label: '運転手', pitch: 0.85 },
  passante: { label: '通りがかりの人', pitch: 1.05 },
};

export function speakerOf(id: string) {
  return SPEAKERS[id] ?? { label: id, pitch: 1 };
}

/** 穴の部分を「＿＿」にした文 */
export function blanked(turn: DialogueTurn): { before: string; after: string } | null {
  if (!turn.blank) return null;
  const i = turn.pt.indexOf(turn.blank);
  if (i < 0) return null;
  return { before: turn.pt.slice(0, i), after: turn.pt.slice(i + turn.blank.length) };
}

/** 穴埋めの4択：正解＋ほかの会話の穴から3つ（長さが近いものを優先） */
export function blankChoices(turn: DialogueTurn, all: Dialogue[], random: () => number = Math.random): string[] {
  const answer = turn.blank!;
  const pool = [
    ...new Set(all.flatMap((d) => d.turns.map((t) => t.blank)).filter((b): b is string => !!b && b !== answer)),
  ];
  const near = shuffle(pool, random).sort(
    (a, b) => Math.abs(a.length - answer.length) - Math.abs(b.length - answer.length),
  );
  // 長さが近い上位8つから3つ選ぶ（毎回同じにならないように）
  const wrong = shuffle(near.slice(0, 8), random).slice(0, 3);
  return shuffle([answer, ...wrong], random);
}
