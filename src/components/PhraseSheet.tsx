// カード詳細：音声・速度・話し言葉の切り替え・編集
import { useEffect, useState } from 'preact/hooks';
import { content, resetEdit, saveEdit, type ShownPhrase } from '../data/phrases';
import { CATEGORY_LABELS, TOPIC_LABELS } from '../data/types';
import type { SpeechRate } from '../lib/db';
import { settings, updateSettings } from '../lib/settings';
import { speak, speakingId, stopSpeaking } from '../lib/speech';
import { CloseIcon, EditIcon, SpeakerIcon, StopIcon } from '../Icons';
import { PtText, speakable } from './PtText';
import { RecordPanel } from './RecordPanel';

const RATES: { v: SpeechRate; label: string }[] = [
  { v: 0.6, label: 'ゆっくり' },
  { v: 0.8, label: 'ふつう' },
  { v: 1.0, label: '速い' },
];

export function PhraseSheet({ phrase: p, onClose }: { phrase: ShownPhrase; onClose: () => void }) {
  const [spoken, setSpoken] = useState(settings.value.spokenMode && !!p.ptSpoken);
  const [editing, setEditing] = useState(false);

  // 閉じたら読み上げも止める。Escキーでも閉じる
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stopSpeaking();
    };
  }, []);

  const text = spoken && p.ptSpoken ? p.ptSpoken : p.pt;
  const playing = speakingId.value === p.id;
  const topic = p.category === 'verb' ? `${p.verb}` : TOPIC_LABELS[p.topic];

  return (
    <div class="sheet-backdrop" onClick={onClose}>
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
          <button class="icon-btn" aria-label="閉じる" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        {editing ? (
          <EditForm phrase={p} onDone={() => setEditing(false)} />
        ) : (
          <>
            <p class="ja big">{p.ja}</p>
            <p class="pt big">
              <PtText text={text} />
            </p>

            {p.ptSpoken && (
              <div class="seg" role="radiogroup" aria-label="表示する形">
                <button role="radio" aria-checked={!spoken} class={!spoken ? 'on' : ''} onClick={() => setSpoken(false)}>
                  教科書
                </button>
                <button role="radio" aria-checked={spoken} class={spoken ? 'on' : ''} onClick={() => setSpoken(true)}>
                  話し言葉
                </button>
              </div>
            )}
            {p.ptSpoken && (
              <p class="other-form">
                {spoken ? '教科書の形：' : '話し言葉：'}
                <PtText text={spoken ? p.pt : p.ptSpoken} />
              </p>
            )}

            <button class="btn-primary play-big" onClick={() => speak(p.id, speakable(text), settings.value.speechRate)}>
              {playing ? <StopIcon /> : <SpeakerIcon />}
              {playing ? '止める' : '聞く'}
            </button>

            <div class="field-label">読み上げの速さ</div>
            <div class="seg" role="radiogroup" aria-label="読み上げの速さ">
              {RATES.map((r) => (
                <button
                  key={r.v}
                  role="radio"
                  aria-checked={settings.value.speechRate === r.v}
                  class={settings.value.speechRate === r.v ? 'on' : ''}
                  onClick={() => updateSettings({ speechRate: r.v })}
                >
                  {r.label}
                  <small>{r.v.toFixed(1)}</small>
                </button>
              ))}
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

function EditForm({ phrase: p, onDone }: { phrase: ShownPhrase; onDone: () => void }) {
  const [ja, setJa] = useState(p.ja);
  const [pt, setPt] = useState(p.pt);
  const [ptSpoken, setPtSpoken] = useState(p.ptSpoken ?? '');
  const [note, setNote] = useState(p.note ?? '');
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
      {orig && p.edited && (
        <p class="hint">
          元の内容：{orig.ja} ／ {orig.pt}
        </p>
      )}

      <button type="submit" class="btn-primary" disabled={!!problem || saving}>
        保存
      </button>
      <button type="button" class="btn-secondary" onClick={onDone}>
        キャンセル
      </button>
      {p.edited && (
        <button type="button" class="btn-text danger" onClick={reset}>
          元の内容に戻す
        </button>
      )}
    </form>
  );
}
