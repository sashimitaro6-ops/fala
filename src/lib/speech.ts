// 読み上げ（speechSynthesis・ブラジル・ポルトガル語）。
import { signal } from '@preact/signals';

/** pt-BR の声があるか。null = まだ調べていない */
export const hasPtVoice = signal<boolean | null>(null);
/** いま読み上げている項目のID */
export const speakingId = signal<string | null>(null);

let voice: SpeechSynthesisVoice | null = null;

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices();
  const norm = (l: string) => l.replace('_', '-').toLowerCase();
  const br = voices.filter((v) => norm(v.lang) === 'pt-br');
  // 高音質版（拡張・プレミアム）があれば優先
  return (
    br.find((v) => /enhanced|premium|拡張|プレミアム/i.test(v.name)) ??
    br.find((v) => v.localService) ??
    br[0] ??
    null
  );
}

/** 声の一覧は遅れて届くことがある（iOS）ので、最大1.5秒待つ */
export function initSpeech(): void {
  if (!('speechSynthesis' in window)) {
    hasPtVoice.value = false;
    return;
  }
  const update = () => {
    voice = pickVoice();
    if (voice || speechSynthesis.getVoices().length) hasPtVoice.value = !!voice;
  };
  update();
  speechSynthesis.addEventListener?.('voiceschanged', update);
  setTimeout(() => {
    update();
    if (hasPtVoice.value === null) hasPtVoice.value = false;
  }, 1500);
}

/** 読み上げる。同じ項目をもう一度押すと止める */
export function speak(id: string, text: string, rate: number, pitch = 1): void {
  if (!('speechSynthesis' in window)) return;
  const wasSame = speakingId.value === id;
  speechSynthesis.cancel();
  speakingId.value = null;
  if (wasSame) return;

  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'pt-BR';
  if (voice) u.voice = voice;
  u.rate = rate;
  u.pitch = pitch;
  u.onend = u.onerror = () => {
    if (speakingId.value === id) speakingId.value = null;
  };
  speakingId.value = id;
  speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  speakingId.value = null;
}
