// 自分の声を録音して、お手本と聞き比べる
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  isRecordingSupported,
  MAX_RECORD_SEC,
  playBlob,
  RecordError,
  startRecording,
  stopPlayback,
  type ActiveRecording,
} from '../lib/recorder';
import { deleteRecording, getRecording, recordedIds, saveRecording } from '../lib/recordings';
import { settings } from '../lib/settings';
import { speak, speakingId, stopSpeaking } from '../lib/speech';
import { MicIcon, PlayIcon, SpeakerIcon, StopIcon } from '../Icons';

type State = 'idle' | 'recording' | 'playing';

export function RecordPanel({
  itemId,
  modelText,
  onRecorded,
  compact,
}: {
  itemId: string;
  /** お手本として読み上げる文 */
  modelText: string;
  onRecorded?: () => void;
  compact?: boolean;
}) {
  const [state, setState] = useState<State>('idle');
  const [sec, setSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const active = useRef<ActiveRecording | null>(null);
  const has = recordedIds.value.has(itemId);
  const modelId = `model-${itemId}`;

  // 画面を離れたら録音・再生を止める
  useEffect(
    () => () => {
      active.current?.cancel();
      stopPlayback();
    },
    [],
  );

  useEffect(() => {
    if (state !== 'recording') return;
    setSec(0);
    const t = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state]);

  if (!isRecordingSupported()) {
    return <p class="hint">この端末・ブラウザでは録音が使えません。</p>;
  }

  const finish = async (blob: Blob) => {
    active.current = null;
    setState('idle');
    if (blob.size === 0) return setError('録音できませんでした。もう一度試してください。');
    await saveRecording(itemId, blob);
    onRecorded?.();
  };

  const toggleRecord = async () => {
    setError(null);
    if (state === 'recording') {
      const rec = active.current;
      if (rec) finish(await rec.stop());
      return;
    }
    stopSpeaking();
    stopPlayback();
    try {
      active.current = await startRecording((blob) => finish(blob));
      setState('recording');
    } catch (e) {
      setError(e instanceof RecordError ? e.message : String(e));
    }
  };

  const playMine = async () => {
    if (state === 'playing') {
      stopPlayback();
      return setState('idle');
    }
    const blob = await getRecording(itemId);
    if (!blob) return;
    stopSpeaking();
    setState('playing');
    playBlob(blob, () => setState('idle'));
  };

  const modelPlaying = speakingId.value === modelId;

  return (
    <div class={`record-panel ${compact ? 'compact' : ''}`}>
      <div class="record-row">
        <button
          class="rec-btn model"
          disabled={state === 'recording'}
          onClick={() => {
            stopPlayback();
            if (state === 'playing') setState('idle');
            speak(modelId, modelText, settings.value.speechRate);
          }}
        >
          {modelPlaying ? <StopIcon /> : <SpeakerIcon />}
          お手本
        </button>
        <button class={`rec-btn mic ${state === 'recording' ? 'on' : ''}`} onClick={toggleRecord}>
          {state === 'recording' ? <StopIcon /> : <MicIcon />}
          {state === 'recording' ? `止める ${sec}秒` : has ? '録り直す' : '録音'}
        </button>
        <button class="rec-btn mine" disabled={!has || state === 'recording'} onClick={playMine}>
          {state === 'playing' ? <StopIcon /> : <PlayIcon />}
          自分の声
        </button>
      </div>
      {state === 'recording' && (
        <p class="rec-live" role="status">
          <span class="rec-dot" aria-hidden="true" /> 録音中…（最大{MAX_RECORD_SEC}秒）
        </p>
      )}
      {error && <p class="err">{error}</p>}
      {has && !compact && state === 'idle' && (
        <button
          class="btn-text danger small"
          onClick={() => confirm('自分の録音を削除しますか？') && deleteRecording(itemId)}
        >
          録音を削除
        </button>
      )}
    </div>
  );
}
