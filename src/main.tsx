import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import './styles.css';
import { App } from './App';
import { loadSettings } from './lib/settings';
import { loadPhrases } from './data/phrases';
import { initSpeech } from './lib/speech';
import { loadProgress } from './lib/progress';
import { loadMemos } from './data/memos';
import { loadRecordings } from './lib/recordings';
import { sessionActive } from './lib/appState';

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

loadSettings().catch((e) => console.error('設定の読み込みに失敗', e));
loadPhrases();
loadProgress().catch((e) => console.error('記録の読み込みに失敗', e));
loadMemos().catch((e) => console.error('メモの読み込みに失敗', e));
loadRecordings().catch((e) => console.error('録音の読み込みに失敗', e));
initSpeech();

render(<App />, document.getElementById('app')!);
