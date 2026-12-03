// 画面の重なり（設定・ミニ会話・予習・数字の練習など）をブラウザの履歴に積む。
// これで iPhone の左端スワイプやブラウザの「戻る」で閉じられる。
// アプリ内の「戻る」ボタンも history.back() を通すので、履歴と表示がずれない。
// 「今日の10分」は積まない（うっかりスワイプで学習が終わらないように）。

const stack: (() => void)[] = [];

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const close = stack.pop();
    close?.();
  });
}

/** 画面を開き、閉じ方を履歴に登録する */
export function openLayer(open: () => void, close: () => void): void {
  open();
  stack.push(close);
  history.pushState({ falaLayer: stack.length }, '');
}

/** いちばん上の画面を閉じる（アプリ内の戻るボタン用） */
export function closeLayer(): void {
  if (stack.length) history.back();
}
