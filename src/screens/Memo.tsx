// 「言えなかった」メモ：日本語で書く → あとでポルトガル語を付けると復習に入る
import { useEffect, useRef, useState } from 'preact/hooks';
import { deleteMemo, parseAiAnswer, sortedMemos, translateLinks, updateMemo } from '../data/memos';
import { QuickMemoSheet, useQuickMemo } from '../components/QuickMemo';
import { TOPIC_LABELS, type SceneTopic } from '../data/types';
import type { UserPhrase } from '../lib/db';
import { settings } from '../lib/settings';
import { speak, speakingId, stopSpeaking } from '../lib/speech';
import { CloseIcon, SpeakerIcon, StopIcon } from '../Icons';
import { online } from '../lib/appState';

const SCENE_TOPICS: SceneTopic[] = [
  'meal',
  'family-gathering',
  'video-call',
  'feelings',
  'japan-life',
  'work-study',
  'shopping-travel',
];

type Filter = 'untranslated' | 'translated';

export function Memo() {
  const [filter, setFilter] = useState<Filter>('untranslated');
  const [openId, setOpenId] = useState<string | null>(null);
  // 新しいメモはホームと同じ入力シートで書く（入力の入口を1つにする）
  const quick = useQuickMemo();

  const all = sortedMemos.value;
  const untranslated = all.filter((m) => m.status === 'untranslated');
  const translated = all.filter((m) => m.status === 'translated');
  const list = filter === 'untranslated' ? untranslated : translated;
  const open = openId ? all.find((m) => m.id === openId) : undefined;

  return (
    <>
      <div class="title-row">
        <h1 class="screen-title">メモ</h1>
        <button class="btn-secondary add-btn" onClick={quick.show}>
          ＋ 新しいメモ
        </button>
      </div>
      <QuickMemoSheet open={quick.open} setOpen={quick.setOpen} input={quick.input} />

      <div class="seg memo-filter" role="tablist" aria-label="メモの一覧">
        <button
          role="tab"
          aria-selected={filter === 'untranslated'}
          class={filter === 'untranslated' ? 'on' : ''}
          onClick={() => setFilter('untranslated')}
        >
          未訳 {untranslated.length}
        </button>
        <button
          role="tab"
          aria-selected={filter === 'translated'}
          class={filter === 'translated' ? 'on' : ''}
          onClick={() => setFilter('translated')}
        >
          訳済み {translated.length}
        </button>
      </div>

      {list.length === 0 ? (
        <div class="card empty">
          {filter === 'untranslated' ? (
            <>
              <p>未訳のメモはありません。</p>
              <p class="sub">会話で言えなかったことを、日本語のままメモしておきましょう。</p>
            </>
          ) : (
            <>
              <p>訳済みのメモはまだありません。</p>
              <p class="sub">ポルトガル語を付けたメモは、今日の10分の復習に優先して出ます。</p>
            </>
          )}
        </div>
      ) : (
        <ul class="phrase-list">
          {list.map((m) => (
            <MemoRow key={m.id} m={m} onOpen={() => setOpenId(m.id)} />
          ))}
        </ul>
      )}

      {open && <MemoSheet memo={open} onClose={() => setOpenId(null)} />}
    </>
  );
}

function shown(m: UserPhrase, spokenMode: boolean) {
  return spokenMode && m.ptSpoken ? m.ptSpoken : m.pt;
}

function MemoRow({ m, onOpen }: { m: UserPhrase; onOpen: () => void }) {
  const spokenMode = settings.value.spokenMode;
  const text = shown(m, spokenMode);
  const playing = speakingId.value === m.id;
  const date = new Date(m.createdAt);
  return (
    <li class="phrase-row">
      <button class="row-main" onClick={onOpen}>
        <span class="ja">{m.ja}</span>
        {m.pt ? (
          <span class="pt">{text}</span>
        ) : (
          <span class="todo">ポルトガル語を付ける →</span>
        )}
        <span class="row-tags">
          <span class="tag">
            {date.getMonth() + 1}/{date.getDate()}
          </span>
          {m.topic && <span class="tag">{TOPIC_LABELS[m.topic as SceneTopic]}</span>}
          {spokenMode && m.ptSpoken && <span class="chip">話し言葉</span>}
        </span>
      </button>
      {m.pt && (
        <button
          class={`play ${playing ? 'on' : ''}`}
          aria-label={playing ? '止める' : '読み上げる'}
          onClick={() => speak(m.id, text, settings.value.speechRate)}
        >
          {playing ? <StopIcon /> : <SpeakerIcon />}
        </button>
      )}
    </li>
  );
}

function MemoSheet({ memo: m, onClose }: { memo: UserPhrase; onClose: () => void }) {
  const [ja, setJa] = useState(m.ja);
  const [pt, setPt] = useState(m.pt);
  const [ptSpoken, setPtSpoken] = useState(m.ptSpoken);
  const [topic, setTopic] = useState(m.topic);
  const [saving, setSaving] = useState(false);
  const [blocked, setBlocked] = useState(false);
  // 未保存の変更があるときは、シートの外をタップしても閉じない（入力が消えないように）
  const dirty = ja !== m.ja || pt !== m.pt || ptSpoken !== m.ptSpoken || topic !== m.topic;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const tryClose = () => (dirtyRef.current ? setBlocked(true) : onClose());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && tryClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stopSpeaking();
    };
  }, []);

  const save = async () => {
    if (!ja.trim()) return;
    setSaving(true);
    await updateMemo(m.id, { ja, pt, ptSpoken, topic });
    setSaving(false);
    onClose();
  };

  const del = async () => {
    if (!confirm('このメモを削除しますか？復習の記録も消えます。')) return;
    await deleteMemo(m.id);
    onClose();
  };

  const becomesTranslated = m.status === 'untranslated' && pt.trim();

  // 「Claudeに聞く」の答え（教科書: … / 話し言葉: …）をクリップボードから2つの欄に分けて入れる
  const [pasteMsg, setPasteMsg] = useState<string | null>(null);
  const pasteAnswer = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const r = parseAiAnswer(text);
      if (!r.pt) return setPasteMsg('クリップボードが空です。答えをコピーしてから押してください');
      setPt(r.pt);
      setPtSpoken(r.ptSpoken);
      setPasteMsg(r.ptSpoken ? '✓ 教科書の形と話し言葉に分けて入れました' : '✓ 貼り付けました（話し言葉は見つかりませんでした）');
    } catch {
      setPasteMsg('貼り付けできませんでした。欄を長押しして「ペースト」してください');
    }
  };

  return (
    <div class="sheet-backdrop" onClick={tryClose}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="メモの編集" onClick={(e) => e.stopPropagation()}>
        <div class="sheet-head">
          <span class="crumb">{m.status === 'untranslated' ? '未訳のメモ' : '訳済みのメモ'}</span>
          <button class="icon-btn" aria-label="閉じる" onClick={tryClose}>
            <CloseIcon />
          </button>
        </div>

        <form
          class="edit-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label>
            <span class="field-label" style={{ marginTop: 0 }}>
              日本語
            </span>
            <textarea rows={2} value={ja} onInput={(e) => setJa(e.currentTarget.value)} />
          </label>

          <span class="field-label">調べる</span>
          <div class="link-row">
            {translateLinks(ja).map((l) =>
              online.value ? (
                <a key={l.label} class="link-btn" href={l.url} target="_blank" rel="noopener noreferrer">
                  {l.label}
                </a>
              ) : (
                <span key={l.label} class="link-btn off" aria-disabled="true">
                  {l.label}
                </span>
              ),
            )}
          </div>
          <span class="hint">
            {online.value
              ? '押すと、この日本語を入れた状態で各サイトを開きます（その時だけ外部に送られます）'
              : 'オフラインのため使えません。メモは保存できるので、つながったときに調べましょう'}
          </span>

          <button type="button" class="btn-secondary paste-btn" onClick={pasteAnswer}>
            答えを貼り付け（2つの欄に分ける）
          </button>
          {pasteMsg && <p class="hint">{pasteMsg}</p>}

          <label>
            <span class="field-label">ポルトガル語</span>
            <textarea
              rows={2}
              lang="pt-BR"
              autocapitalize="sentences"
              placeholder="上の「答えを貼り付け」か、ここに入力"
              value={pt}
              onInput={(e) => setPt(e.currentTarget.value)}
            />
          </label>
          <label>
            <span class="field-label">話し言葉（違うときだけ）</span>
            <textarea
              rows={2}
              lang="pt-BR"
              autocapitalize="sentences"
              placeholder="教科書の形と違うときだけ入力"
              value={ptSpoken}
              onInput={(e) => setPtSpoken(e.currentTarget.value)}
            />
          </label>
          <label>
            <span class="field-label">話題</span>
            <select value={topic} onChange={(e) => setTopic(e.currentTarget.value)}>
              <option value="">指定しない</option>
              {SCENE_TOPICS.map((t) => (
                <option key={t} value={t}>
                  {TOPIC_LABELS[t]}
                </option>
              ))}
            </select>
          </label>

          {pt.trim() && (
            <button
              type="button"
              class="btn-secondary listen-check"
              onClick={() => speak(`memo-edit-${m.id}`, ptSpoken.trim() || pt.trim(), settings.value.speechRate)}
            >
              <SpeakerIcon width="22" height="22" />
              読み上げて確かめる
            </button>
          )}

          {blocked && dirty && (
            <p class="err" role="alert">
              変更が保存されていません。「保存」か「キャンセル」を押してください
            </p>
          )}
          {becomesTranslated && <p class="hint">保存すると「訳済み」になり、今日の10分の復習に入ります。</p>}

          <button type="button" class="btn-text danger" onClick={del}>
            このメモを削除
          </button>
          {/* 保存・キャンセルはシートの下に固定（長いシートでも見えるように） */}
          <div class="sheet-actions">
            <button type="button" class="btn-secondary" onClick={onClose}>
              キャンセル
            </button>
            <button type="submit" class="btn-primary" disabled={!ja.trim() || saving}>
              保存
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
