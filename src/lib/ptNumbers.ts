// 数字・時刻・値段をブラジル・ポルトガル語の言い方にする（聞き取り練習用）
// 読み上げはこの文をそのまま speechSynthesis に渡す（数字のままより読み方が確実なため）。

const UNITS = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove',
  'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const TENS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const HUNDREDS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

export type Gender = 'm' | 'f';

function fem(word: string, g: Gender): string {
  if (g === 'm') return word;
  if (word === 'um') return 'uma';
  if (word === 'dois') return 'duas';
  return word.replace(/entos$/, 'entas'); // duzentos → duzentas
}

/** 1〜999 */
function below1000(n: number, g: Gender): string {
  if (n === 100) return 'cem';
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (h) parts.push(fem(HUNDREDS[h], g));
  if (rest) {
    if (rest < 20) parts.push(fem(UNITS[rest], g));
    else {
      const t = Math.floor(rest / 10);
      const u = rest % 10;
      parts.push(u ? `${TENS[t]} e ${fem(UNITS[u], g)}` : TENS[t]);
    }
  }
  return parts.join(' e ');
}

/** 0〜999999 をポルトガル語に。g='f' は女性形（horas など） */
export function numberToPt(n: number, g: Gender = 'm'): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999) throw new RangeError(`対応していない数: ${n}`);
  if (n === 0) return 'zero';
  if (n < 1000) return below1000(n, g);
  const th = Math.floor(n / 1000);
  const rest = n % 1000;
  const thousands = th === 1 ? 'mil' : `${below1000(th, g)} mil`;
  if (!rest) return thousands;
  // 「e」を入れるのは、残りが100未満か、ちょうど百の倍数のとき（mil e cinco / mil e duzentos / mil duzentos e cinquenta）
  const joiner = rest < 100 || rest % 100 === 0 ? ' e ' : ' ';
  return thousands + joiner + below1000(rest, g);
}

/* ---------- 時刻 ---------- */
function period(h: number): string {
  if (h >= 1 && h <= 4) return 'da madrugada';
  if (h >= 5 && h <= 11) return 'da manhã';
  if (h >= 13 && h <= 17) return 'da tarde';
  if (h >= 18 && h <= 23) return 'da noite';
  return '';
}

/**
 * 時刻の言い方（24時間の h:m）。例：15:30 → "São três e meia da tarde"、12:00 → "É meio-dia"
 * 分は 0〜59。30分は "meia"。
 */
export function timeToPt(h: number, m: number): string {
  const minutes = m === 0 ? '' : m === 30 ? ' e meia' : ` e ${numberToPt(m)}`;
  if (h === 12) return `É meio-dia${minutes}`;
  if (h === 0) return `É meia-noite${minutes}`;
  const h12 = h % 12 || 12;
  const verb = h12 === 1 ? 'É' : 'São';
  const hour = numberToPt(h12, 'f');
  const p = period(h);
  return m === 0 ? `${verb} ${hour} ${h12 === 1 ? 'hora' : 'horas'} ${p}` : `${verb} ${hour}${minutes} ${p}`;
}

/** 入力された時刻が正しいか。午前・午後の言い方をしているので、12時間表記（3:30）でも24時間表記（15:30）でもよい */
export function timeMatches(input: string, h: number, m: number): boolean {
  const t = input.trim().replace(/[：.]/g, ':').replace(/\s/g, '');
  const mt = /^(\d{1,2}):?(\d{2})$/.exec(t);
  if (!mt) return false;
  const ih = Number(mt[1]);
  const im = Number(mt[2]);
  if (im !== m) return false;
  if (h === 0) return ih === 0 || ih === 24 || ih === 12;
  if (h === 12) return ih === 12;
  return ih === h || ih === (h % 12 || 12);
}

/* ---------- 値段 ---------- */
/**
 * 値段の言い方。spoken=true は話し言葉（"vinte e cinco e noventa"）、false は丁寧な形（"vinte e cinco reais e noventa centavos"）
 */
export function priceToPt(cents: number, spoken: boolean): string {
  const reais = Math.floor(cents / 100);
  const c = cents % 100;
  if (spoken && reais > 0 && c > 0) return `${numberToPt(reais)} e ${numberToPt(c)}`;
  const r = reais === 0 ? '' : `${numberToPt(reais)} ${reais === 1 ? 'real' : 'reais'}`;
  const cc = c === 0 ? '' : `${numberToPt(c)} ${c === 1 ? 'centavo' : 'centavos'}`;
  return [r, cc].filter(Boolean).join(' e ');
}

/** 表示用：R$ 25,90 */
export function formatPrice(cents: number): string {
  return `R$ ${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;
}

/** 入力された値段（25,90 / 25.90 / R$25,90 / 25）をセントにする。読めなければ null */
export function parsePrice(input: string): number | null {
  const t = input.replace(/R\$|\s/gi, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [r, c = '0'] = t.split('.');
  return Number(r) * 100 + Number(c.padEnd(2, '0'));
}

/** 入力された数（1.250 や 1 250 も可）を数にする */
export function parseNumber(input: string): number | null {
  const t = input.replace(/[\s.,]/g, '');
  return /^\d+$/.test(t) ? Number(t) : null;
}
