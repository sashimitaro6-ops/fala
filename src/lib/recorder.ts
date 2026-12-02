// 録音（MediaRecorder）と再生。iPhone（iOS 17+）では audio/mp4 で録れる。
// 録音が終わったらすぐマイクを解放する（つけっぱなしだと、iPhoneで再生音が受話口から小さく出ることがある）。

export const MAX_RECORD_SEC = 15;

export function isRecordingSupported(): boolean {
  return typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;
}

function pickMime(): string | undefined {
  for (const t of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']) {
    if (MediaRecorder.isTypeSupported?.(t)) return t;
  }
  return undefined;
}

export interface ActiveRecording {
  /** 録音を止めて、録れた音を返す */
  stop(): Promise<Blob>;
  /** 録音を捨てる */
  cancel(): void;
}

export class RecordError extends Error {}

export async function startRecording(onAutoStop?: (blob: Blob) => void): Promise<ActiveRecording> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    const name = (e as DOMException).name;
    throw new RecordError(
      name === 'NotAllowedError'
        ? 'マイクが許可されていません。iPhoneの「設定」→「Safari」→「マイク」で「確認」か「許可」にしてください。'
        : `マイクを使えませんでした（${name}）`,
    );
  }
  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  let resolveStop: (b: Blob) => void;
  const stopped = new Promise<Blob>((r) => (resolveStop = r));
  rec.onstop = () => {
    stream.getTracks().forEach((t) => t.stop()); // マイクを解放
    resolveStop(new Blob(chunks, { type: rec.mimeType || mime || 'audio/mp4' }));
  };
  rec.start();

  // 長すぎる録音は自動で止める
  const timer = setTimeout(() => {
    if (rec.state === 'recording') {
      rec.stop();
      stopped.then((b) => onAutoStop?.(b));
    }
  }, MAX_RECORD_SEC * 1000);

  return {
    stop() {
      clearTimeout(timer);
      if (rec.state === 'recording') rec.stop();
      return stopped;
    },
    cancel() {
      clearTimeout(timer);
      rec.onstop = () => stream.getTracks().forEach((t) => t.stop());
      if (rec.state === 'recording') rec.stop();
      else stream.getTracks().forEach((t) => t.stop());
    },
  };
}

/* ---------- 再生（同時に1つだけ） ---------- */
let current: { audio: HTMLAudioElement; url: string } | null = null;

export function stopPlayback(): void {
  if (!current) return;
  current.audio.pause();
  URL.revokeObjectURL(current.url);
  current = null;
}

export function playBlob(blob: Blob, onEnd?: () => void): void {
  stopPlayback();
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  current = { audio, url };
  const done = () => {
    if (current?.audio === audio) stopPlayback();
    onEnd?.();
  };
  audio.onended = done;
  audio.onerror = done;
  audio.play().catch(done);
}
