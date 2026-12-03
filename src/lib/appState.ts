// アプリ全体の状態（オンラインか、学習中か）
import { signal } from '@preact/signals';

export const online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => (online.value = true));
  window.addEventListener('offline', () => (online.value = false));
}

/** 「今日の10分」の途中か（途中で更新の再読み込みをしないため） */
export const sessionActive = signal(false);

/** 端末内のデータ（設定・記録・メモ・録音）と教材を読み終わったか。終わるまで画面を出さない（上書き事故を防ぐ） */
export const dataReady = signal(false);
/** 読み込みに失敗したときのメッセージ */
export const loadError = signal<string | null>(null);
