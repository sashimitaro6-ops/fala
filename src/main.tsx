import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import './styles.css';
import { App } from './App';
import { loadSettings } from './lib/settings';
import { contentError, loadPhrases } from './data/phrases';
import { initSpeech } from './lib/speech';
import { loadProgress } from './lib/progress';
import { loadMemos } from './data/memos';
import { loadRecordings } from './lib/recordings';
import { dataReady, loadError, sessionActive } from './lib/appState';

// 端末内データが勝手に消されないよう、永続化を要求（iOS 17+ はホーム画面起動で許可されやすい）
if (navigator.storage?.persist) {
  navigator.storage.persist().catch(() => {});
}

// Service Worker：画面と教材JSONをすべてキャッシュ（機内モードでも動く）。
// 新しい版が届いても、学習の途中で画面が再読み込みされないよう、
// アプリが裏に回ったとき（学習中以外）にだけ更新を適用する。
let updateReady = false;
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    updateReady = true;
  },
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && updateReady && !sessionActive.value) updateSW(true);
});

// 設定・記録・メモ・録音・教材をすべて読み終わってから画面を出す。
// 途中で学習を始めると、読み込み前の空の状態で記録を上書きしてしまうため。
Promise.all([loadSettings(), loadPhrases(), loadProgress(), loadMemos(), loadRecordings()])
  .then(() => {
    if (contentError.value) throw new Error(`教材：${contentError.value}`);
    dataReady.value = true;
  })
  .catch((e) => {
    console.error('読み込みに失敗', e);
    loadError.value = String(e);
  });
initSpeech();

render(<App />, document.getElementById('app')!);
