// アプリ全体の状態（オンラインか、学習中か）
import { signal } from '@preact/signals';

export const online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => (online.value = true));
  window.addEventListener('offline', () => (online.value = false));
}

/** 「今日の10分」の途中か（途中で更新の再読み込みをしないため） */
export const sessionActive = signal(false);
