import { describe, expect, it } from 'vitest';
import { memoAsPhrase, translateLinks } from '../src/data/memos';

describe('translateLinks', () => {
  const links = translateLinks('また会いたい');
  it('Google翻訳・DeepL・Claude の3つ', () => {
    expect(links.map((l) => l.label)).toEqual(['Google翻訳', 'DeepL', 'Claudeに聞く']);
  });
  it('日本語がURLに正しく入る（日本語→ブラジル・ポルトガル語）', () => {
    const enc = encodeURIComponent('また会いたい');
    expect(links[0].url).toBe(`https://translate.google.com/?sl=ja&tl=pt&text=${enc}&op=translate`);
    expect(links[1].url).toBe(`https://www.deepl.com/translator#ja/pt-BR/${enc}`);
    expect(decodeURIComponent(links[2].url)).toContain('「また会いたい」');
    expect(links[2].url.startsWith('https://claude.ai/new?q=')).toBe(true);
  });
  it('& や # を含んでもURLが壊れない', () => {
    const url = translateLinks('A&B #1')[0].url;
    expect(url).toContain('text=A%26B%20%231&op=translate');
  });
});

describe('memoAsPhrase', () => {
  it('memo: で始まるIDの、メモ由来のカードになる', () => {
    const p = memoAsPhrase({
      id: 'abc', ja: 'また来ます', pt: 'Volto logo.', ptSpoken: '', topic: '', createdAt: 0, status: 'translated',
    });
    expect(p.id).toBe('memo:abc');
    expect(p.fromMemo).toBe(true);
    expect(p.ptSpoken).toBeUndefined();
  });
});

describe('parseAiAnswer（AIの答えを2つの欄に分ける）', async () => {
  const { parseAiAnswer } = await import('../src/data/memos');
  it('指定した書式', () => {
    expect(parseAiAnswer('教科書: Nós vamos ligar amanhã.\n話し言葉: A gente liga amanhã.')).toEqual({
      pt: 'Nós vamos ligar amanhã.',
      ptSpoken: 'A gente liga amanhã.',
    });
  });
  it('全角コロン・箇条書き・太字でも読める', () => {
    expect(parseAiAnswer('- **教科書**：Estou cansado.\n- **話し言葉**：Tô cansado.')).toEqual({
      pt: 'Estou cansado.',
      ptSpoken: 'Tô cansado.',
    });
  });
  it('話し言葉が同じなら空にする', () => {
    expect(parseAiAnswer('教科書: Obrigado!\n話し言葉: Obrigado!')).toEqual({ pt: 'Obrigado!', ptSpoken: '' });
  });
  it('書式がなければ1行目を教科書の形に', () => {
    expect(parseAiAnswer('Volto logo.\nこれは「すぐ戻る」という意味です')).toEqual({ pt: 'Volto logo.', ptSpoken: '' });
  });
});
