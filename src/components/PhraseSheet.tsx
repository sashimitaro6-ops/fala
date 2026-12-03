// カード詳細：音声・速度・話し言葉の切り替え・編集
import { useEffect, useRef, useState } from 'preact/hooks';
import { content, resetEdit, saveEdit, type ShownPhrase } from '../data/phrases';
import { CATEGORY_LABELS, TOPIC_LABELS } from '../data/types';
import { settings } from '../lib/settings';
import { speak, speakingId, stopSpeaking } from '../lib/speech';
import { CloseIcon, EditIcon, SpeakerIcon, StopIcon } from '../Icons';
import { PtText, speakable } from './PtText';
import { RecordPanel } from './RecordPanel';



export function PhraseSheet({ phrase: p, onClose }: { phrase: ShownPhrase; onClose: () => void }) {
  // 教科書／話し言葉の切り替えはフレーズ帳の一覧のスイッチだけ（ここでは設定に従う）
  const spoken = settings.value.spokenMode && !!p.ptSpoken;
  const [editing, setEditing] = useState(false);
  // 編集中に変更があるときは、シートの外をタップしても閉じない（入力が消えないように）
  const dirtyRef = useRef(false);
  const [blocked, setBlocked] = useState(false);
  const tryClose = () => (dirtyRef.current ? setBlocked(true) : onClose());

  // 閉じたら読み上げも止める。Escキーでも閉じる
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && tryClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stopSpeaking();
    };
  }, []);

  const text = spoken && p.ptSpoken ? p.ptSpoken : p.pt;
  const playing = speakingId.value === p.id;
  const slowPlaying = speakingId.value === `${p.id}-slow`;
  const topic = p.category === 'verb' ? `${p.verb}` : TOPIC_LABELS[p.topic];

  return (
    <div class="sheet-backdrop" onClick={tryClose}>
      <div
        class="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="フレーズの詳細"
        onClick={(e) => e.stopPropagation()}
      >
        <div class="sheet-head">
          <span class="crumb">
            {CATEGORY_LABELS[p.category]}・{topic}
          </span>
          <button class="icon-btn" aria-label="閉じる" onClick={tryClose}>
            <CloseIcon />
          </button>
        </div>

        {editing ? (
          <EditForm
            phrase={p}
            blocked={blocked}
            onDirty={(d) => {
              dirtyRef.current = d;
              if (!d) setBlocked(false);
            }}
            onDone={() => {
              dirtyRef.current = false;
              setBlocked(false);
              setEditing(false);
            }}
          />
        ) : (
          <>
            <p class="ja big">{p.ja}</p>
            <p class="pt big">
              <PtText text={text} />
            </p>

            {p.ptSpoken && (
              <p class="other-form">
                {spoken ? '教科書の形：' : '話し言葉：'}
                <PtText text={spoken ? p.pt : p.ptSpoken} />
              </p>
            )}

            {/* 速さの切り替えは設定画面だけ。ここは「聞く」と「ゆっくり聞く」の2つ */}
            <div class="listen-pair">
              <button class="btn-primary play-big" onClick={() => speak(p.id, speakable(text), settings.value.speechRate)}>
                {playing ? <StopIcon /> : <SpeakerIcon />}
                {playing ? '止める' : '聞く'}
              </button>
              <button class="btn-secondary play-slow" onClick={() => speak(`${p.id}-slow`, speakable(text), 0.6)}>
                {slowPlaying ? <StopIcon width="22" height="22" /> : <SpeakerIcon width="22" height="22" />}
                ゆっくり
              </button>
            </div>

            <div class="field-label">自分の録音（お手本と聞き比べ）</div>
            <RecordPanel itemId={p.id} modelText={speakable(text)} />

            {p.note && (
              <div class="note">
                <div class="field-label">メモ</div>
                <p>{p.note}</p>
              </div>
            )}

            <button class="btn-secondary" onClick={() => setEditing(true)}>
              <EditIcon width="22" height="22" />
              内容を編集
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function EditForm({
  phrase: p,
  onDone,
  onDirty,
  blocked,
}: {
  phrase: ShownPhrase;
  onDone: () => void;
  onDirty: (dirty: boolean) => void;
  blocked: boolean;
}) {
  const [ja, setJa] = useState(p.ja);
  const [pt, setPt] = useState(p.pt);
  const [ptSpoken, setPtSpoken] = useState(p.ptSpoken ?? '');
  const [note, setNote] = useState(p.note ?? '');
  const dirty = ja !== p.ja || pt !== p.pt || ptSpoken !== (p.ptSpoken ?? '') || note !== (p.note ?? '');
  useEffect(() => onDirty(dirty), [dirty]);
  const [saving, setSaving] = useState(false);
  const isVerb = p.category === 'verb';
  const orig = content.value?.byId.get(p.id);

  const problem = !ja.trim()
    ? '日本語を入力してください'
    : !pt.trim()
      ? 'ポルトガル語を入力してください'
      : isVerb && !/\{[^}]+\}/.test(pt)
        ? '動詞カードは穴埋めの答えを { } で囲んでください'
        : null;

  const save = async () => {
    if (problem) return;
    setSaving(true);
    await saveEdit(p.id, { ja, pt, ptSpoken, note });
    setSaving(false);
    onDone();
  };

  const reset = async () => {
    if (!confirm('編集を取り消して、元の内容に戻しますか？')) return;
    await resetEdit(p.id);
    onDone();
  };

  return (
    <form
      class="edit-form"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label>
        <span class="field-label">日本語</span>
        <textarea rows={2} value={ja} onInput={(e) => setJa(e.currentTarget.value)} />
      </label>
      <label>
        <span class="field-label">ポルトガル語（教科書の形）</span>
        <textarea
          rows={2}
          lang="pt-BR"
          autocapitalize="sentences"
          value={pt}
          onInput={(e) => setPt(e.currentTarget.value)}
        />
        {isVerb && <span class="hint">{'{ }'} で囲んだ部分が穴埋めの答えになります</span>}
      </label>
      <label>
        <span class="field-label">話し言葉（違うときだけ）</span>
        <textarea
          rows={2}
          lang="pt-BR"
          autocapitalize="sentences"
          value={ptSpoken}
          onInput={(e) => setPtSpoken(e.currentTarget.value)}
        />
      </label>
      <label>
        <span class="field-label">メモ</span>
        <textarea rows={2} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
      </label>

      {problem && <p class="err">{problem}</p>}
      {blocked && dirty && (
        <p class="err" role="alert">
          変更が保存されていません。「保存」か「キャンセル」を押してください
        </p>
      )}
      {orig && p.edited && (
        <p class="hint">
          元の内容：{orig.ja} ／ {orig.pt}
        </p>
      )}

      {p.edited && (
        <button type="button" class="btn-text danger" onClick={reset}>
          元の内容に戻す
        </button>
      )}
      <div class="sheet-actions">
        <button type="button" class="btn-secondary" onClick={onDone}>
          キャンセル
        </button>
        <button type="submit" class="btn-primary" disabled={!!problem || saving}>
          保存
        </button>
      </div>
    </form>
  );
}
