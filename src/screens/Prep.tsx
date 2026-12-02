// 話す前の予習（ホームから）：話題を選ぶ → 関連カードを2分で確認
import { useEffect, useMemo, useState } from 'preact/hooks';
import { memoAsPhrase, memoItemId, memos } from '../data/memos';
import { content, phrases, shownPt, type ShownPhrase } from '../data/phrases';
import { progress } from '../lib/progress';
import { settings } from '../lib/settings';
import { speak, stopSpeaking } from '../lib/speech';
import { BackIcon, CloseIcon, SpeakerIcon } from '../Icons';
import { PtText, speakable } from '../components/PtText';
import { PREP_SECONDS, PREP_TOPICS, prepItems, type PrepTopic } from '../session/prep';

export function Prep({ onBack, onDialogue }: { onBack: () => void; onDialogue: (id: string) => void }) {
  const [topic, setTopic] = useState<PrepTopic | null>(null);
  if (topic) return <PrepRun topic={topic} onClose={() => setTopic(null)} onDialogue={onDialogue} />;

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
          <button key={t.id} class="topic-btn" onClick={() => setTopic(t.id)}>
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

  const [i, setI] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [left, setLeft] = useState(PREP_SECONDS);
  const done = i >= items.length;
  const notes = settings.value.familyNotes.trim();

  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [done]);
  useEffect(() => () => stopSpeaking(), []);

  const p = items[i];
  const spokenMode = settings.value.spokenMode;
  const say = () => p && speak(`prep-${p.id}`, speakable(shownPt(p, spokenMode)), settings.value.speechRate);
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

  return (
    <div class="session">
      <header class="session-head">
        <button class="icon-btn" aria-label="閉じる" onClick={onClose}>
          <CloseIcon />
        </button>
        <div class="progress-bar" aria-hidden="true">
          <div style={{ width: `${(Math.min(i, items.length) / Math.max(items.length, 1)) * 100}%` }} />
        </div>
        <span class={`progress-num timer ${left === 0 ? 'over' : ''}`} aria-label={`残り${mm}`}>
          {mm}
        </span>
      </header>

      <div class="session-body">
        <p class="phase">予習：{label}</p>
        {left === 0 && !done && (
          <p class="time-up" role="status">
            2分たちました。このまま続けても、ここで終えてもOKです。
          </p>
        )}

        {!done && p && (
          <div class="study-card">
            <p class="ja prompt">{p.ja}</p>
            {revealed && (
              <div class="answer">
                <p class="pt big">
                  <PtText text={shownPt(p, spokenMode)} />
                </p>
                {p.fromMemo && <span class="tag">メモから</span>}
                <button class="btn-secondary listen-again" onClick={say}>
                  <SpeakerIcon width="22" height="22" />
                  もう一度聞く
                </button>
              </div>
            )}
          </div>
        )}

        {done && (
          <div class="stack">
            <div class="card dialogue-end" role="status">
              <b>予習おわり！</b>
              <span>
                {items.length}枚を確認しました。いってらっしゃい！
              </span>
            </div>
            {topic === 'family' || topic === 'family-gathering' || topic === 'video-call'
              ? notes && (
                  <div class="card">
                    <h2>家族の名前と話題のメモ</h2>
                    <p class="notes-text">{notes}</p>
                  </div>
                )
              : null}
            {dialogues.length > 0 && (
              <div class="card">
                <h2>この話題のミニ会話</h2>
                {dialogues.map((d) => (
                  <button key={d.id} class="btn-text left" onClick={() => onDialogue(d.id)}>
                    {d.title} →
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div class="session-actions">
        {done ? (
          <button class="btn-primary wide" onClick={onClose}>
            話題の選択に戻る
          </button>
        ) : !revealed ? (
          <button
            class="btn-primary wide"
            onClick={() => {
              setRevealed(true);
              say();
            }}
          >
            答えを見る
          </button>
        ) : (
          <button
            class="btn-primary wide"
            onClick={() => {
              stopSpeaking();
              setRevealed(false);
              setI(i + 1);
            }}
          >
            次へ（{i + 1}/{items.length}）
          </button>
        )}
      </div>
    </div>
  );
}
