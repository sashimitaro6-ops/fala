// ミニ会話：一覧 → 1往復ずつ進める。自分のセリフは穴埋め（4択）で答える
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { blankChoices, blanked, speakerOf } from '../data/dialogues';
import { content } from '../data/phrases';
import { TOPIC_LABELS, type Dialogue, type SceneTopic } from '../data/types';
import { settings, updateSettings } from '../lib/settings';
import { speak, stopSpeaking } from '../lib/speech';
import { BackIcon, CloseIcon, SpeakerIcon } from '../Icons';

export function DialogueList({ onBack, onOpen, topic }: { onBack: () => void; onOpen: (id: string) => void; topic?: SceneTopic }) {
  const all = content.value?.dialogues ?? [];
  const groups = useMemo(() => {
    const m = new Map<SceneTopic, Dialogue[]>();
    for (const d of all) if (!topic || d.topic === topic) m.set(d.topic, [...(m.get(d.topic) ?? []), d]);
    return [...m];
  }, [all, topic]);

  return (
    <>
      <header class="page-head">
        <button class="back-btn" onClick={onBack}>
          <BackIcon width="22" height="22" />
          フレーズ帳
        </button>
      </header>
      <h1 class="screen-title">ミニ会話</h1>
      <p class="sub-text">相手のセリフを聞いて、自分のセリフの空欄を選んで進めます。</p>
      {groups.map(([t, ds]) => (
        <section key={t}>
          <h2 class="section-title">{TOPIC_LABELS[t]}</h2>
          <ul class="phrase-list">
            {ds.map((d) => (
              <li key={d.id} class="phrase-row">
                <button class="row-main" onClick={() => onOpen(d.id)}>
                  <span class="pt dialogue-title">{d.title}</span>
                  <span class="ja">{d.turns[0].pt}</span>
                  <span class="row-tags">
                    <span class="tag">{Math.ceil(d.turns.length / 2)}往復</span>
                    <span class="tag">相手：{speakerOf(d.turns.find((x) => x.speaker !== 'eu')!.speaker).label}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export function DialoguePlayer({ id, onClose }: { id: string; onClose: () => void }) {
  const d = content.value?.dialogues.find((x) => x.id === id);
  const [step, setStep] = useState(0); // いま見えている最後のセリフの番号
  const [answered, setAnswered] = useState<Record<number, string>>({});
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const showJa = settings.value.dialogueJa ?? true;
  const endRef = useRef<HTMLDivElement>(null);
  const choices = useMemo(
    () => (d ? d.turns.map((t) => (t.blank && t.speaker === 'eu' ? blankChoices(t, content.value!.dialogues) : [])) : []),
    [id],
  );

  const sayTurn = (i: number) => {
    if (!d) return;
    const t = d.turns[i];
    speak(`dl-${id}-${i}`, t.pt, settings.value.speechRate, speakerOf(t.speaker).pitch);
  };

  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), [step, answered, revealed]);

  if (!d) return null;
  const turn = d.turns[step];
  const isMe = turn.speaker === 'eu';
  const needsAnswer = isMe && (turn.blank ? !answered[step] : !revealed[step]);
  const finished = step === d.turns.length - 1 && !needsAnswer;
  const blanks = d.turns.map((t, i) => (t.blank && t.speaker === 'eu' ? i : -1)).filter((i) => i >= 0);
  const correct = blanks.filter((i) => answered[i] === d.turns[i].blank).length;

  const advance = () => {
    const n = step + 1;
    setStep(n);
    // 相手のセリフは自動で読み上げる（ボタンを押した流れの中なのでiPhoneでも鳴る）
    if (d.turns[n].speaker !== 'eu') sayTurn(n);
  };

  const restart = () => {
    setAnswered({});
    setRevealed({});
    setStep(0);
    if (d.turns[0].speaker !== 'eu') sayTurn(0);
  };

  return (
    <div class="session dialogue">
      <header class="session-head">
        <button class="icon-btn" aria-label="閉じる" onClick={onClose}>
          <CloseIcon />
        </button>
        <h1 class="dialogue-head">{d.title}</h1>
        <label class="ja-toggle">
          <input
            type="checkbox"
            checked={showJa}
            onChange={(e) => updateSettings({ dialogueJa: e.currentTarget.checked })}
          />
          訳
        </label>
      </header>

      <div class="session-body chat">
        {step === 0 && !isMe && !revealed[-1] && (
          <button
            class="btn-secondary start-dialogue"
            onClick={() => {
              setRevealed({ ...revealed, [-1]: true });
              sayTurn(0);
            }}
          >
            <SpeakerIcon /> 会話をはじめる
          </button>
        )}
        {d.turns.slice(0, step + 1).map((t, i) => {
          if (i === 0 && !isMe && step === 0 && !revealed[-1]) return null;
          const me = t.speaker === 'eu';
          const b = me ? blanked(t) : null;
          const ans = answered[i];
          const hideMine = me && (t.blank ? !ans : !revealed[i]);
          return (
            <div key={i} class={`bubble-row ${me ? 'me' : 'them'}`}>
              <span class="who">{speakerOf(t.speaker).label}</span>
              <div class="bubble">
                {hideMine ? (
                  b ? (
                    <p class="pt" lang="pt-BR">
                      {b.before}
                      <span class="blank">＿＿＿</span>
                      {b.after}
                    </p>
                  ) : (
                    <p class="ja prompt-small">「{t.ja}」と言ってみよう</p>
                  )
                ) : (
                  <p class="pt" lang="pt-BR">
                    {b ? (
                      <>
                        {b.before}
                        <mark class="ans">{t.blank}</mark>
                        {b.after}
                      </>
                    ) : (
                      t.pt
                    )}
                  </p>
                )}
                {(showJa || hideMine) && !(hideMine && !b) && <p class="ja">{t.ja}</p>}
                {!hideMine && (
                  <button class="icon-btn bubble-play" aria-label="読み上げる" onClick={() => sayTurn(i)}>
                    <SpeakerIcon width="22" height="22" />
                  </button>
                )}
                {me && ans && t.blank && (
                  <p class={`verdict ${ans === t.blank ? 'ok' : 'ng'}`}>
                    {ans === t.blank ? '✓ 正解' : `✕ 「${ans}」ではなく「${t.blank}」`}
                  </p>
                )}
              </div>
            </div>
          );
        })}
        {finished && (
          <div class="card dialogue-end" role="status">
            <b>おしまい！</b>
            {blanks.length > 0 && (
              <span>
                穴埋め {correct}/{blanks.length} 問正解
              </span>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div class="session-actions">
        {step === 0 && !isMe && !revealed[-1] ? null : needsAnswer && turn.blank ? (
          <div class="choice-grid">
            {choices[step].map((c) => (
              <button
                key={c}
                class="choice"
                lang="pt-BR"
                onClick={() => {
                  setAnswered({ ...answered, [step]: c });
                  sayTurn(step);
                }}
              >
                {c}
              </button>
            ))}
          </div>
        ) : needsAnswer ? (
          <button
            class="btn-primary wide"
            onClick={() => {
              setRevealed({ ...revealed, [step]: true });
              sayTurn(step);
            }}
          >
            答えを見る
          </button>
        ) : finished ? (
          <>
            <button class="btn-primary wide" onClick={onClose}>
              一覧に戻る
            </button>
            <button class="btn-secondary" onClick={restart}>
              もう一度
            </button>
          </>
        ) : (
          <button class="btn-primary wide" onClick={advance}>
            次へ
          </button>
        )}
      </div>
    </div>
  );
}
