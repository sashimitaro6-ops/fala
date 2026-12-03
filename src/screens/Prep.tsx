// 話す前の予習（ホームから）：話題を選ぶ → 関連カードを2分で確認
import { useEffect, useMemo, useState } from 'preact/hooks';
import { memoAsPhrase, memoItemId, memos } from '../data/memos';
import { content, phrases, shownPt, type ShownPhrase } from '../data/phrases';
import { progress } from '../lib/progress';
import { settings } from '../lib/settings';
import { speak, speakingId, stopSpeaking } from '../lib/speech';
import { BackIcon, CloseIcon, SpeakerIcon, StopIcon } from '../Icons';
import { PtText, speakable } from '../components/PtText';
import { PREP_SECONDS, PREP_TOPICS, prepItems, type PrepTopic } from '../session/prep';
import { closeLayer, openLayer } from '../lib/nav';

export function Prep({
  onBack,
  onDialogue,
  topic,
  setTopic,
}: {
  onBack: () => void;
  onDialogue: (id: string) => void;
  /** 選んだ話題は App 側で持つ（ミニ会話を開いて戻っても予習の続きに戻れるように） */
  topic: PrepTopic | null;
  setTopic: (t: PrepTopic | null) => void;
}) {
  if (topic) return <PrepRun topic={topic} onClose={closeLayer} onDialogue={onDialogue} />;

  const notes = settings.value.familyNotes.trim();
  // 予習は全画面（下のタブなし）
  return (
    <div class="app">
      <main class="screen">
      <header class="page-head">
        <button class="back-btn" onClick={onBack}>
          <BackIcon width="22" height="22" />
          ホーム
        </button>
      </header>
      <h1 class="screen-title">話す前の予習</h1>
      <p class="sub-text">これから話す話題を選ぶと、関連するフレーズを2分で確認できます。</p>
      <div class="topic-grid">
        {PREP_TOPICS.map((t) => (
          <button key={t.id} class="topic-btn" onClick={() => openLayer(() => setTopic(t.id), () => setTopic(null))}>
            <b>{t.label}</b>
            <small>{t.hint}</small>
          </button>
        ))}
      </div>
      {notes && (
        <details class="card family-peek">
          <summary>家族の名前と話題のメモを見る</summary>
          <p class="notes-text">{notes}</p>
        </details>
      )}
      </main>
    </div>
  );
}

function PrepRun({ topic, onClose, onDialogue }: { topic: PrepTopic; onClose: () => void; onDialogue: (id: string) => void }) {
  const label = PREP_TOPICS.find((t) => t.id === topic)!.label;
  const items = useMemo(() => {
    const byId = new Map<string, ShownPhrase>(phrases.value.map((p) => [p.id, p]));
    for (const m of memos.value) if (m.status === 'translated') byId.set(memoItemId(m.id), memoAsPhrase(m));
    return prepItems(topic, phrases.value, memos.value, progress.value, memoItemId)
      .map((x) => byId.get(x.id))
      .filter((p): p is ShownPhrase => !!p);
  }, [topic]);
  const dialogues = (content.value?.dialogues ?? []).filter((d) => topic !== 'family' && d.topic === topic);
  const notes = settings.value.familyNotes.trim();
  const showNotes = notes && (topic === 'family' || topic === 'family-gathering' || topic === 'video-call');

  // 一覧で見る。答えを隠して自分で思い出したいときだけ「答えを隠す」をオンにする
  const [hide, setHide] = useState(false);
  const [shown, setShown] = useState<Set<string>>(new Set());
  const [left, setLeft] = useState(PREP_SECONDS);
  const spokenMode = settings.value.spokenMode;

  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => () => stopSpeaking(), []);

  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const say = (p: ShownPhrase) => speak(`prep-${p.id}`, speakable(shownPt(p, spokenMode)), settings.value.speechRate);

  return (
    <div class="session">
      <header class="session-head">
        <button class="icon-btn" aria-label="閉じる" onClick={onClose}>
          <CloseIcon />
        </button>
        <h1 class="dialogue-head">予習：{label}</h1>
        <span class={`progress-num timer ${left === 0 ? 'over' : ''}`} aria-label={`残り${mm}`}>
          {mm}
        </span>
      </header>

      <div class="session-body">
        <label class="switch-row prep-toggle">
          <span>
            答えを隠す
            <small>オンにすると、行を押したときだけポルトガル語を表示</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            class="switch"
            checked={hide}
            onChange={(e) => {
              setHide(e.currentTarget.checked);
              setShown(new Set());
            }}
          />
        </label>
        {left === 0 && (
          <p class="time-up" role="status">
            2分たちました。いってらっしゃい！
          </p>
        )}

        <ul class="phrase-list">
          {items.map((p) => {
            const hidden = hide && !shown.has(p.id);
            const playing = speakingId.value === `prep-${p.id}`;
            return (
              <li key={p.id} class="phrase-row">
                <button
                  class="row-main"
                  onClick={() => {
                    if (!hidden) return;
                    setShown(new Set([...shown, p.id]));
                    say(p);
                  }}
                >
                  <span class="ja">{p.ja}</span>
                  {hidden ? (
                    <span class="todo">押して答えを見る</span>
                  ) : (
                    <span class="pt">
                      <PtText text={shownPt(p, spokenMode)} />
                    </span>
                  )}
                  {p.fromMemo && (
                    <span class="row-tags">
                      <span class="tag">メモから</span>
                    </span>
                  )}
                </button>
                <button class={`play ${playing ? 'on' : ''}`} aria-label={playing ? '止める' : '読み上げる'} onClick={() => say(p)}>
                  {playing ? <StopIcon /> : <SpeakerIcon />}
                </button>
              </li>
            );
          })}
        </ul>

        {showNotes && (
          <div class="card" style={{ marginTop: 16 }}>
            <h2>家族の名前と話題のメモ</h2>
            <p class="notes-text">{notes}</p>
          </div>
        )}
        {dialogues.length > 0 && (
          <div class="card" style={{ marginTop: 16 }}>
            <h2>この話題のミニ会話</h2>
            {dialogues.map((d) => (
              <button key={d.id} class="btn-text left" onClick={() => onDialogue(d.id)}>
                {d.title} →
              </button>
            ))}
          </div>
        )}
      </div>

      <div class="session-actions">
        <button class="btn-primary wide" onClick={onClose}>
          予習を終える
        </button>
      </div>
    </div>
  );
}
