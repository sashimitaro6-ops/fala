// 数字・時刻・値段の聞き取り：アプリがその場で作って読み上げ、聞き取った数を入力する
import { useEffect, useRef, useState } from 'preact/hooks';
import { today } from '../lib/date';
import { addToLog } from '../lib/progress';
import { parseNumber, timeMatches } from '../lib/ptNumbers';
import { settings } from '../lib/settings';
import { speak, stopSpeaking } from '../lib/speech';
import { BackIcon, CloseIcon, SpeakerIcon } from '../Icons';
import {
  LEVEL_LABELS,
  makeRound,
  MODE_LABELS,
  QUESTIONS_PER_ROUND,
  type NumLevel,
  type NumMode,
  type NumQuestion,
} from '../session/numbers';

const MODES: NumMode[] = ['number', 'time', 'price'];
const LEVELS: NumLevel[] = ['easy', 'mid', 'hard'];

export function Numbers({ onBack }: { onBack: () => void }) {
  const [mode, setMode] = useState<NumMode>('number');
  const [level, setLevel] = useState<NumLevel>('easy');
  const [round, setRound] = useState<NumQuestion[] | null>(null);

  if (round) {
    return <NumberRound key={round[0].speech + round.length} questions={round} onClose={() => setRound(null)} />;
  }

  const start = () => {
    const qs = makeRound(mode, level, settings.value.spokenMode);
    setRound(qs);
    // ボタンを押した流れの中で1問目を読み上げる（iPhoneで鳴らすため）
    speak('num-0', qs[0].speech, settings.value.speechRate);
  };

  return (
    <div class="app">
      <main class="screen">
        <header class="page-head">
          <button class="back-btn" onClick={onBack}>
            <BackIcon width="22" height="22" />
            戻る
          </button>
        </header>
        <h1 class="screen-title">数字の聞き取り</h1>
        <p class="sub-text">
          アプリがその場で問題を作って読み上げます。聞き取った数を入力してください（1回{QUESTIONS_PER_ROUND}問）。
        </p>

        <div class="field-label">種類</div>
        <div class="seg" role="radiogroup" aria-label="種類">
          {MODES.map((m) => (
            <button key={m} role="radio" aria-checked={mode === m} class={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
              {MODE_LABELS[m].label}
              <small>{MODE_LABELS[m].hint}</small>
            </button>
          ))}
        </div>

        <div class="field-label">難しさ</div>
        <div class="seg" role="radiogroup" aria-label="難しさ">
          {LEVELS.map((l) => (
            <button key={l} role="radio" aria-checked={level === l} class={level === l ? 'on' : ''} onClick={() => setLevel(l)}>
              {l === 'easy' ? 'かんたん' : l === 'mid' ? 'ふつう' : 'むずかしい'}
              <small>{LEVEL_LABELS[mode][l]}</small>
            </button>
          ))}
        </div>

        {mode === 'price' && (
          <p class="hint">
            {settings.value.spokenMode
              ? '話し言葉モード：「vinte e cinco e noventa」のように reais・centavos を省いて読みます'
              : '教科書の形：「vinte e cinco reais e noventa centavos」のように読みます'}
          </p>
        )}

        <button class="btn-primary wide" style={{ marginTop: 24 }} onClick={start}>
          はじめる
        </button>
      </main>
    </div>
  );
}

function NumberRound({ questions, onClose }: { questions: NumQuestion[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [a, setA] = useState(''); // 数・時・レアル
  const [b, setB] = useState(''); // 分・センターボ
  const [result, setResult] = useState<null | boolean>(null);
  const [score, setScore] = useState(0);
  const first = useRef<HTMLInputElement>(null);
  const todayStr = today();
  const q = questions[i];
  const done = i >= questions.length;
  const rate = settings.value.speechRate;

  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => {
    if (!done) first.current?.focus();
  }, [i]);

  const say = (slow = false) => q && speak(`num-${i}${slow ? '-slow' : ''}`, q.speech, slow ? 0.6 : rate);

  const check = () => {
    if (result !== null || !q) return;
    let ok = false;
    if (q.mode === 'number') ok = parseNumber(a) === q.value;
    else if (q.mode === 'time') {
      const h = Math.floor(q.value / 60);
      const m = q.value % 60;
      ok = timeMatches(`${a}:${(b || '0').padStart(2, '0')}`, h, m);
    } else {
      const reais = parseNumber(a);
      // センターボが1桁なら十の位として読む（25,9 → 25,90。値段の書き方と同じ）
      const cents = b ? (b.trim().length === 1 ? (parseNumber(b) ?? NaN) * 10 : parseNumber(b)) : 0;
      ok = reais !== null && cents !== null && cents < 100 && reais * 100 + cents === q.value;
    }
    setResult(ok);
    if (ok) setScore((s) => s + 1);
    addToLog(todayStr, { listeningTotal: 1, listeningCorrect: ok ? 1 : 0 });
  };

  const next = () => {
    const n = i + 1;
    setI(n);
    setA('');
    setB('');
    setResult(null);
    if (n < questions.length) speak(`num-${n}`, questions[n].speech, rate);
  };

  const canCheck = a.trim() !== '' && (q?.mode !== 'time' || b.trim() !== '');

  return (
    <div class="session">
      <header class="session-head">
        <button class="icon-btn" aria-label="閉じる" onClick={onClose}>
          <CloseIcon />
        </button>
        <div class="progress-bar" aria-hidden="true">
          <div style={{ width: `${(i / questions.length) * 100}%` }} />
        </div>
        <span class="progress-num">{done ? `${questions.length}/${questions.length}` : `${i + 1}/${questions.length}`}</span>
      </header>

      <div class="session-body">
        {done ? (
          <div class="card dialogue-end" role="status">
            <b>おしまい！</b>
            <span>
              {questions.length}問中 {score}問 正解
            </span>
          </div>
        ) : (
          <>
            <p class="phase">{MODE_LABELS[q.mode].label}の聞き取り</p>
            <div class="study-card">
              <button class="play-circle" aria-label="もう一度聞く" onClick={() => say()}>
                <SpeakerIcon width="44" height="44" />
              </button>
              <button class="btn-text" onClick={() => say(true)}>
                ゆっくり聞く
              </button>

              <form
                class="num-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  result === null ? canCheck && check() : next();
                }}
              >
                {q.mode === 'number' && (
                  <label class="num-field">
                    <span class="sr-only">聞いた数</span>
                    <input
                      ref={first}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autocomplete="off"
                      value={a}
                      disabled={result !== null}
                      onInput={(e) => setA(e.currentTarget.value)}
                      placeholder="例：42"
                    />
                  </label>
                )}
                {q.mode === 'time' && (
                  <div class="num-pair">
                    <input
                      ref={first}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="時"
                      maxLength={2}
                      value={a}
                      disabled={result !== null}
                      onInput={(e) => setA(e.currentTarget.value)}
                    />
                    <span>時</span>
                    <input
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="分"
                      maxLength={2}
                      value={b}
                      disabled={result !== null}
                      onInput={(e) => setB(e.currentTarget.value)}
                    />
                    <span>分</span>
                  </div>
                )}
                {q.mode === 'price' && (
                  <div class="num-pair">
                    <span>R$</span>
                    <input
                      ref={first}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="レアル"
                      value={a}
                      disabled={result !== null}
                      onInput={(e) => setA(e.currentTarget.value)}
                    />
                    <span>,</span>
                    <input
                      inputMode="numeric"
                      pattern="[0-9]*"
                      aria-label="センターボ"
                      maxLength={2}
                      placeholder="00"
                      value={b}
                      disabled={result !== null}
                      onInput={(e) => setB(e.currentTarget.value)}
                    />
                  </div>
                )}
                {q.mode === 'time' && <p class="hint">午後3時は「3」でも「15」でもOK</p>}
                <button type="submit" hidden />
              </form>

              {result !== null && (
                <div class="answer">
                  <p class={`verdict ${result ? 'ok' : 'ng'}`} role="status">
                    {result ? '✓ 正解' : `✕ 正解は ${q.display}`}
                  </p>
                  <p class="pt big" lang="pt-BR">
                    {q.speech}
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div class="session-actions">
        {done ? (
          <button class="btn-primary wide" onClick={onClose}>
            種類の選択に戻る
          </button>
        ) : result === null ? (
          <button class="btn-primary wide" disabled={!canCheck} onClick={check}>
            答え合わせ
          </button>
        ) : (
          <button class="btn-primary wide" onClick={next}>
            次へ
          </button>
        )}
      </div>
    </div>
  );
}
