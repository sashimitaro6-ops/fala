// 数字・時刻・値段の聞き取り：その場で問題を作る
import { formatPrice, numberToPt, priceToPt, timeToPt } from '../lib/ptNumbers';

export type NumMode = 'number' | 'time' | 'price';
export type NumLevel = 'easy' | 'mid' | 'hard';
export const QUESTIONS_PER_ROUND = 10;

export interface NumQuestion {
  mode: NumMode;
  /** 読み上げる文 */
  speech: string;
  /** 答えの表示 */
  display: string;
  /** 正解の値（数：その数／時刻：h*60+m／値段：セント） */
  value: number;
}

const rand = (min: number, max: number, r: () => number) => min + Math.floor(r() * (max - min + 1));

export function makeQuestion(mode: NumMode, level: NumLevel, spoken: boolean, r: () => number = Math.random): NumQuestion {
  if (mode === 'number') {
    const n =
      level === 'easy' ? rand(0, 20, r) : level === 'mid' ? rand(21, 100, r) : r() < 0.5 ? rand(101, 999, r) : rand(1000, 9999, r);
    return { mode, speech: numberToPt(n), display: String(n), value: n };
  }
  if (mode === 'time') {
    const h = rand(0, 23, r);
    // かんたん：ちょうど・30分、ふつう：15分刻み、むずかしい：5分刻み
    const step = level === 'easy' ? 30 : level === 'mid' ? 15 : 5;
    const m = rand(0, 60 / step - 1, r) * step;
    return { mode, speech: timeToPt(h, m), display: `${h}:${String(m).padStart(2, '0')}`, value: h * 60 + m };
  }
  // 値段：かんたん＝1〜20レアルちょうど、ふつう＝〜100レアル（,50 や ,90 など）、むずかしい＝〜500レアル（センターボは何でも）
  const reais = level === 'easy' ? rand(1, 20, r) : level === 'mid' ? rand(2, 100, r) : rand(10, 500, r);
  const common = [0, 50, 90, 99, 49, 25];
  const cents = level === 'easy' ? 0 : level === 'mid' ? common[rand(0, common.length - 1, r)] : rand(0, 99, r);
  const total = reais * 100 + cents;
  return { mode, speech: priceToPt(total, spoken), display: formatPrice(total), value: total };
}

export function makeRound(mode: NumMode, level: NumLevel, spoken: boolean, r: () => number = Math.random): NumQuestion[] {
  const out: NumQuestion[] = [];
  const seen = new Set<number>();
  for (let tries = 0; out.length < QUESTIONS_PER_ROUND && tries < 200; tries++) {
    const q = makeQuestion(mode, level, spoken, r);
    if (seen.has(q.value)) continue; // 同じ回で同じ問題を出さない
    seen.add(q.value);
    out.push(q);
  }
  return out;
}

export const MODE_LABELS: Record<NumMode, { label: string; hint: string }> = {
  number: { label: '数字', hint: '数を入力' },
  time: { label: '時刻', hint: '時・分を入力' },
  price: { label: '値段', hint: 'R$ を入力' },
};

export const LEVEL_LABELS: Record<NumMode, Record<NumLevel, string>> = {
  number: { easy: '0〜20', mid: '21〜100', hard: '101〜9999' },
  time: { easy: 'ちょうど・半', mid: '15分刻み', hard: '5分刻み' },
  price: { easy: '1〜20レアル', mid: '〜100レアル', hard: '〜500レアル' },
};
