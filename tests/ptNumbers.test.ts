import { describe, expect, it } from 'vitest';
import { formatPrice, numberToPt, parseNumber, parsePrice, priceToPt, timeMatches, timeToPt } from '../src/lib/ptNumbers';

describe('numberToPt', () => {
  const cases: [number, string][] = [
    [0, 'zero'], [1, 'um'], [2, 'dois'], [14, 'catorze'], [16, 'dezesseis'], [19, 'dezenove'],
    [20, 'vinte'], [21, 'vinte e um'], [35, 'trinta e cinco'], [99, 'noventa e nove'],
    [100, 'cem'], [101, 'cento e um'], [110, 'cento e dez'], [123, 'cento e vinte e três'],
    [200, 'duzentos'], [345, 'trezentos e quarenta e cinco'], [500, 'quinhentos'], [999, 'novecentos e noventa e nove'],
    [1000, 'mil'], [1001, 'mil e um'], [1100, 'mil e cem'], [1200, 'mil e duzentos'],
    [1250, 'mil duzentos e cinquenta'], [2000, 'dois mil'], [2026, 'dois mil e vinte e seis'],
    [21000, 'vinte e um mil'], [100000, 'cem mil'], [123456, 'cento e vinte e três mil quatrocentos e cinquenta e seis'],
  ];
  for (const [n, s] of cases) it(`${n} → ${s}`, () => expect(numberToPt(n)).toBe(s));
  it('女性形（horas）', () => {
    expect(numberToPt(1, 'f')).toBe('uma');
    expect(numberToPt(2, 'f')).toBe('duas');
    expect(numberToPt(22, 'f')).toBe('vinte e duas');
    expect(numberToPt(200, 'f')).toBe('duzentas');
  });
  it('範囲外はエラー', () => expect(() => numberToPt(-1)).toThrow());
});

describe('timeToPt', () => {
  const cases: [number, number, string][] = [
    [1, 0, 'É uma hora da madrugada'],
    [7, 15, 'São sete e quinze da manhã'],
    [12, 0, 'É meio-dia'],
    [12, 30, 'É meio-dia e meia'],
    [13, 5, 'É uma e cinco da tarde'],
    [14, 0, 'São duas horas da tarde'],
    [15, 30, 'São três e meia da tarde'],
    [21, 45, 'São nove e quarenta e cinco da noite'],
    [0, 0, 'É meia-noite'],
  ];
  for (const [h, m, s] of cases) it(`${h}:${m} → ${s}`, () => expect(timeToPt(h, m)).toBe(s));
});

describe('timeMatches', () => {
  it('24時間・12時間の両方を受け付ける', () => {
    expect(timeMatches('15:30', 15, 30)).toBe(true);
    expect(timeMatches('3:30', 15, 30)).toBe(true);
    expect(timeMatches('0330', 15, 30)).toBe(true);
    expect(timeMatches('３:30'.replace('３', '3'), 15, 30)).toBe(true);
    expect(timeMatches('4:30', 15, 30)).toBe(false);
    expect(timeMatches('15:35', 15, 30)).toBe(false);
  });
  it('正午と真夜中', () => {
    expect(timeMatches('12:00', 12, 0)).toBe(true);
    expect(timeMatches('0:00', 0, 0)).toBe(true);
    expect(timeMatches('24:00', 0, 0)).toBe(true);
  });
});

describe('値段', () => {
  it('丁寧な形と話し言葉', () => {
    expect(priceToPt(2590, false)).toBe('vinte e cinco reais e noventa centavos');
    expect(priceToPt(2590, true)).toBe('vinte e cinco e noventa');
    expect(priceToPt(100, false)).toBe('um real');
    expect(priceToPt(3000, true)).toBe('trinta reais');
    expect(priceToPt(101, false)).toBe('um real e um centavo');
  });
  it('表示と入力の読み取り', () => {
    expect(formatPrice(2590)).toBe('R$ 25,90');
    expect(formatPrice(3005)).toBe('R$ 30,05');
    expect(parsePrice('25,90')).toBe(2590);
    expect(parsePrice('R$ 25.9')).toBe(2590);
    expect(parsePrice('30')).toBe(3000);
    expect(parsePrice('abc')).toBeNull();
  });
  it('数の入力は区切り記号を無視', () => {
    expect(parseNumber('1.250')).toBe(1250);
    expect(parseNumber(' 42 ')).toBe(42);
    expect(parseNumber('x')).toBeNull();
  });
});
