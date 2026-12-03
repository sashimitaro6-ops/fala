// ホームの「言えなかったことをメモ」：その場で入力シートを開く。
// iPhoneのSafariは、タップの処理の中で focus() しないとキーボードを出さない。
// そのためシートは常に置いておき（画面の外）、ボタンを押したその場で focus する。
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { addMemo } from '../data/memos';

/** 下書き：タブを切り替えても消えないよう、画面の外で持つ（アプリを閉じるまで） */
const draft = signal('');
/** 話題（任意）。次に書くときも同じ話題を初期値にする */
const lastTopic = signal('');

const TOPICS: { id: string; label: string }[] = [
  { id: '', label: 'なし' },
  { id: 'video-call', label: 'ビデオ通話' },
  { id: 'family-gathering', label: '家族' },
  { id: 'meal', label: '食事' },
  { id: 'feelings', label: '気持ち' },
  { id: 'japan-life', label: '日本の生活' },
  { id: 'work-study', label: '仕事・大学' },
  { id: 'shopping-travel', label: '買い物・移動' },
];

export function useQuickMemo() {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  /** ボタンの onClick から呼ぶ（同期的に focus する） */
  const show = () => {
    setOpen(true);
    input.current?.focus({ preventScroll: true });
  };
  return { open, setOpen, input, show };
}

export function QuickMemoSheet({
  open,
  setOpen,
  input,
}: {
  open: boolean;
  setOpen: (v: boolean) => void;
  input: { current: HTMLTextAreaElement | null };
}) {
  const ja = draft.value;
  const setJa = (v: string) => (draft.value = v);
  const [saved, setSaved] = useState(false);
  // iPhoneでキーボードが出たら、その高さぶんシートを持ち上げる（ボタンが隠れないように）
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setLift(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    update();
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(t);
  }, [saved]);

  const close = () => {
    input.current?.blur();
    setOpen(false);
  };
  const save = async () => {
    if (!ja.trim()) return;
    await addMemo(ja, lastTopic.value);
    setJa('');
    setSaved(true);
    close();
  };

  return (
    <>
      {open && <div class="quick-backdrop" onClick={() => !ja.trim() && close()} />}
      <div
        class={`quick-memo ${open ? 'open' : ''}`}
        style={open && lift ? { bottom: `${lift}px` } : undefined}
        role="dialog" aria-modal={open} aria-label="言えなかったことをメモ" aria-hidden={!open}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label class="field-label" for="quick-ja" style={{ marginTop: 0 }}>
            言えなかったことを日本語で
          </label>
          <textarea
            id="quick-ja"
            ref={input}
            rows={3}
            tabIndex={open ? 0 : -1}
            placeholder="例：来週また電話するね"
            value={ja}
            onInput={(e) => setJa(e.currentTarget.value)}
          />
          <div class="chips small quick-topics" role="radiogroup" aria-label="話題（なくてもOK）">
            {TOPICS.map((t) => (
              <button
                key={t.id || 'none'}
                type="button"
                role="radio"
                aria-checked={lastTopic.value === t.id}
                tabIndex={open ? 0 : -1}
                class={`chip-btn ${lastTopic.value === t.id ? 'on' : ''}`}
                onClick={() => (lastTopic.value = t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div class="quick-actions">
            <button type="button" class="btn-secondary" tabIndex={open ? 0 : -1} onClick={close}>
              {ja.trim() ? 'あとで' : '閉じる'}
            </button>
            <button type="submit" class="btn-primary" tabIndex={open ? 0 : -1} disabled={!ja.trim()}>
              メモする
            </button>
          </div>
          <p class="hint">ポルトガル語は、あとで「メモ」タブで付けられます。</p>
        </form>
      </div>
      {saved && (
        <p class="toast" role="status">
          ✓ メモしました
        </p>
      )}
    </>
  );
}
