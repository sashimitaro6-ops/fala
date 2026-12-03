// 検索用の文字列の正規化：アクセント記号を外し（você→voce）、小文字にし、カタカナをひらがなにする
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[{}]/g, '')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    // 記号と空白は無視する（？ ！ 、 。 ・ ／ 「」 など）
    .replace(/[\s「」『』（）()？?！!、。・／/,.:：…〜~]/g, '');
}
