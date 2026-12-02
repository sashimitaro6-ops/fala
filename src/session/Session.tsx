// 「今日の10分」（全画面）：復習 → 新しいフレーズ → 聞き取り → 終了画面
// 評価や回答のたびにすぐ保存するので、途中でやめても進んだ分は残る。
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { phrases, shownPt, type ShownPhrase } from '../data/phrases';
import { splitBlank } from '../data/content';
import type { ItemResult } from '../lib/db';
import { today } from '../lib/date';
import { addToLog, logs, progress, saveProgress } from '../lib/progress';
import { settings } from '../lib/settings';
import { speak, stopSpeaking } from '../lib/speech';
import { applyResult } from '../lib/srs';
import { CloseIcon, SpeakerIcon } from '../Icons';
import { PtText, speakable } from '../components/PtText';
import { RateButtons } from '../RateButtons';
import { buildPlan, listeningChoices, shuffle, type Plan } from './plan';
import { Finish, type SessionStats } from './Finish';
import { isRecordingSupported } from '../lib/recorder';
import { RecordPanel } from '../components/RecordPanel';
import { recordedIds } from '../lib/recordings';
import { memoAsPhrase, memos } from '../data/memos';
import { sessionActive } from '../lib/appState';

/** 10分を超えたら、残りは翌日に回す */
const TIME_LIMIT_SEC = 10 * 60;
/** 同じ回の出し直しは2回まで（終わらなくなるのを防ぐ） */
const MAX_REPEAT = 2;

type Phase = 'review' | 'new' | 'listen' | 'compare';
interface Task {
  kind: 'speak' | 'verb' | 'listen' | 'compare';
  id: string;
  phase: Phase;
  repeat: number;
  choices?: string[];
}

/**
 * 動詞カードで正解とする形。表示している文の答えに加え、もう一方の形（教科書／話し言葉）でも
 * 穴の前後がまったく同じ文なら正解にする（例：Eu estou / Eu tô）。
 * 主語が違う文（Nós vamos / A gente vai）では、表示している方だけが正解。
 */
function verbAnswers(p: ShownPhrase, spokenMode: boolean): string[] {
  const shown = splitBlank(shownPt(p, spokenMode));
  if (!shown) return [];
  const otherText = spokenMode ? (p.ptSpoken ? p.pt : undefined) : p.ptSpoken;
  const other = otherText ? splitBlank(otherText) : null;
  const same = other && other.before === shown.before && other.after === shown.after;
  return same && other.answer !== shown.answer ? [shown.answer, other.answer] : [shown.answer];
}

const PHASE_LABEL: Record<Phase, string> = {
  review: '復習',
  new: '新しいフレーズ',
  listen: '聞き取り',
  compare: '発音（録音して聞き比べ）',
};
/** 録音の聞き比べは2問（第2段階） */
const COMPARE_COUNT = 2;

export function Session({ onExit }: { onExit: () => void }) {
  const todayStr = useMemo(today, []);
  // 組み込み教材＋訳済みのメモ（メモは id が memo: で始まる）
  const byId = useMemo(
    () =>
      new Map<string, ShownPhrase>([
        ...phrases.value.map((p): [string, ShownPhrase] => [p.id, p]),
        ...memos.value.filter((m) => m.status === 'translated').map((m): [string, ShownPhrase] => {
          const p = memoAsPhrase(m);
          return [p.id, p];
        }),
      ]),
    [],
  );

  // 開始時に1回だけメニューを組む
  const [queue, setQueue] = useState<Task[]>(() => {
    const plan = buildPlan({
      phrases: phrases.value,
      progress: progress.value,
      todayStr,
      newPerDay: settings.value.newPerDay,
      todayLog: logs.value.get(todayStr),
    });
    const toTask = (id: string, phase: Phase): Task | null => {
      const p = byId.get(id);
      if (!p) return null; // 削除されたメモなど
      if (p.category === 'verb') return { kind: 'verb', id, phase, repeat: 0, choices: shuffle(p.choices ?? []) };
      return { kind: 'speak', id, phase, repeat: 0 };
    };
    return [
      ...plan.review.map((id) => toTask(id, 'review')),
      ...plan.fresh.map((id) => toTask(id, 'new')),
      ...plan.listening.map((id): Task => ({
        kind: 'listen',
        id,
        phase: 'listen',
        repeat: 0,
        choices: listeningChoices(byId.get(id)!, phrases.value),
      })),
      ...compareIds(plan, byId).map((id): Task => ({ kind: 'compare', id, phase: 'compare', repeat: 0 })),
    ].filter((t): t is Task => !!t);
  });

  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [finished, setFinished] = useState<null | 'done' | 'quit' | 'timeup'>(null);
  const [stats, setStats] = useState<SessionStats>({
    reviewed: 0,
    learned: 0,
    good: 0,
    rated: 0,
    listenCorrect: 0,
    listenTotal: 0,
  });
  /** この回で評価済みの項目（聞き取りで二重に段階を上げないため） */
  const rated = useRef(new Set<string>());

  // 経過時間：画面が見えている間だけ数え、回答のたびに記録へ足す
  const elapsed = useRef(0);
  const savedSec = useRef(0);
  const lastTick = useRef(Date.now());
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      if (document.visibilityState === 'visible') elapsed.current += (now - lastTick.current) / 1000;
      lastTick.current = now;
    };
    sessionActive.value = true;
    const id = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      sessionActive.value = false;
      document.removeEventListener('visibilitychange', tick);
      flushSeconds();
      stopSpeaking();
    };
  }, []);
  const flushSeconds = () => {
    const sec = Math.floor(elapsed.current - savedSec.current);
    if (sec > 0) {
      savedSec.current += sec;
      addToLog(todayStr, { seconds: sec });
    }
  };

  const task = queue[index];
  const item = task ? byId.get(task.id) : undefined;
  const spokenMode = settings.value.spokenMode;
  const rate = settings.value.speechRate;

  const say = (p: ShownPhrase) => speak(`${p.id}:${index}`, speakable(shownPt(p, spokenMode)), rate);

  /** 次へ。ボタンを押した流れの中で呼ぶので、聞き取りの音声もここで鳴らせる */
  const next = (q: Task[] = queue) => {
    flushSeconds();
    stopSpeaking();
    setRevealed(false);
    setChosen(null);
    const n = index + 1;
    if (n >= q.length) return setFinished('done');
    if (elapsed.current >= TIME_LIMIT_SEC) return setFinished('timeup');
    setIndex(n);
    const t = q[n];
    if (t.kind === 'listen') {
      const p = byId.get(t.id)!;
      speak(`${p.id}:${n}`, speakable(shownPt(p, spokenMode)), rate);
    }
  };

  /** 出し直しを、聞き取りより前（聞き取りなら一番最後）に入れる */
  const requeue = (t: Task): Task[] => {
    const again = { ...t, repeat: t.repeat + 1 };
    const q = [...queue];
    if (t.kind === 'listen') {
      // 聞き取りの出し直しは、録音の聞き比べより前に入れる
      const firstCompare = q.findIndex((x, i) => i > index && x.kind === 'compare');
      q.splice(firstCompare === -1 ? q.length : firstCompare, 0, again);
    }
    else {
      const firstListen = q.findIndex((x, i) => i > index && x.kind === 'listen');
      q.splice(firstListen === -1 ? q.length : firstListen, 0, again);
    }
    setQueue(q);
    return q;
  };

  /** カード・動詞の評価を反映して保存 */
  const record = (result: ItemResult): Task[] => {
    const t = task!;
    const applied = applyResult(progress.value.get(t.id), t.id, result, todayStr, t.repeat > 0);
    saveProgress(applied.progress);
    rated.current.add(t.id);
    const first = t.repeat === 0;
    if (first) {
      addToLog(todayStr, t.phase === 'review' ? { reviewed: 1 } : { learned: 1 });
      setStats((s) => ({
        ...s,
        reviewed: s.reviewed + (t.phase === 'review' ? 1 : 0),
        learned: s.learned + (t.phase === 'new' ? 1 : 0),
        good: s.good + (result === 'good' ? 1 : 0),
        rated: s.rated + 1,
      }));
    }
    return applied.requeue && t.repeat < MAX_REPEAT ? requeue(t) : queue;
  };

  const onRate = (r: ItemResult) => next(record(r));

  const onVerbChoice = (c: string) => {
    if (chosen) return;
    setChosen(c);
    say(item!);
  };

  const onListenChoice = (c: string) => {
    if (chosen) return;
    const t = task!;
    const correct = c === item!.ja;
    setChosen(c);
    // 正答率は1回目の回答だけで数える（間違えたあとの出し直しは数えない）
    if (t.repeat === 0) {
      addToLog(todayStr, { listeningTotal: 1, listeningCorrect: correct ? 1 : 0 });
      setStats((s) => ({ ...s, listenTotal: s.listenTotal + 1, listenCorrect: s.listenCorrect + (correct ? 1 : 0) }));
    }
    // 以前に学んだ項目で、この回でまだ評価していないものだけ段階に反映
    if (t.repeat === 0 && progress.value.has(t.id) && !rated.current.has(t.id)) {
      const applied = applyResult(progress.value.get(t.id), t.id, correct ? 'good' : 'bad', todayStr, false);
      saveProgress(applied.progress);
      rated.current.add(t.id);
    }
  };

  const afterListen = () => {
    const t = task!;
    const wrong = chosen !== item!.ja;
    next(wrong && t.repeat < 1 ? requeue(t) : queue);
  };

  const quit = () => {
    if (index === 0 && !revealed && !chosen) return onExit();
    if (confirm('ここまでの分は保存されています。終了しますか？')) setFinished('quit');
  };

  if (finished || !task || !item) {
    return <Finish stats={stats} reason={finished ?? 'done'} onClose={onExit} />;
  }

  return (
    <div class="session">
      <header class="session-head">
        <button class="icon-btn" aria-label="やめる" onClick={quit}>
          <CloseIcon />
        </button>
        <div
          class="progress-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={queue.length}
          aria-valuenow={index}
          aria-label="進み具合"
        >
          <div style={{ width: `${(index / queue.length) * 100}%` }} />
        </div>
        <span class="progress-num">
          {index + 1}/{queue.length}
        </span>
      </header>

      <div class="session-body" key={index}>
        <p class="phase">
          {PHASE_LABEL[task.phase]}
          {item.fromMemo && <span class="tag">メモから</span>}
          {task.repeat > 0 && <span class="tag">もう一度</span>}
        </p>

        {task.kind === 'speak' && (
          <SpeakCard
            p={item}
            spokenMode={spokenMode}
            revealed={revealed}
            onReveal={() => {
              setRevealed(true);
              say(item);
            }}
            onPlay={() => say(item)}
            onRate={onRate}
          />
        )}
        {task.kind === 'verb' && (
          <VerbCard
            p={item}
            spokenMode={spokenMode}
            choices={task.choices!}
            chosen={chosen}
            onChoose={onVerbChoice}
            onPlay={() => say(item)}
            onNext={() => next(record(chosen && verbAnswers(item, spokenMode).includes(chosen) ? 'good' : 'bad'))}
          />
        )}
        {task.kind === 'compare' && (
          <CompareCard p={item} spokenMode={spokenMode} onNext={() => next()} />
        )}
        {task.kind === 'listen' && (
          <ListenCard
            p={item}
            spokenMode={spokenMode}
            choices={task.choices!}
            chosen={chosen}
            onChoose={onListenChoice}
            onPlay={() => say(item)}
            onNext={afterListen}
          />
        )}
      </div>
    </div>
  );
}

/* ---------- 形式1：日本語を見て声に出す → 答えと音声 → 自己評価 ---------- */
function SpeakCard(props: {
  p: ShownPhrase;
  spokenMode: boolean;
  revealed: boolean;
  onReveal: () => void;
  onPlay: () => void;
  onRate: (r: ItemResult) => void;
}) {
  const { p, spokenMode, revealed } = props;
  const text = shownPt(p, spokenMode);
  const other = spokenMode ? (p.ptSpoken ? p.pt : null) : p.ptSpoken;

  // 左右スワイプで評価：右=言えた、左=言えなかった
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  const THRESHOLD = 90;
  const swipe = revealed
    ? {
        onPointerDown: (e: PointerEvent) => {
          start.current = e.clientX;
        },
        onPointerMove: (e: PointerEvent) => {
          if (start.current !== null) setDx(e.clientX - start.current);
        },
        onPointerUp: () => {
          const d = dx;
          start.current = null;
          setDx(0);
          if (d > THRESHOLD) props.onRate('good');
          else if (d < -THRESHOLD) props.onRate('bad');
        },
        onPointerCancel: () => {
          start.current = null;
          setDx(0);
        },
      }
    : {};
  const hint = dx > THRESHOLD / 2 ? 'good' : dx < -THRESHOLD / 2 ? 'bad' : '';

  return (
    <>
      <div
        class={`study-card ${revealed ? 'swipeable' : ''} ${hint}`}
        style={dx ? { transform: `translateX(${dx}px) rotate(${dx / 30}deg)` } : undefined}
        {...swipe}
      >
        <p class="ja prompt">{p.ja}</p>
        {!revealed && <p class="hint-line">ポルトガル語で声に出して言ってみよう</p>}
        {revealed && (
          <div class="answer">
            <p class="pt big">
              <PtText text={text} />
            </p>
            {spokenMode && p.ptSpoken && <span class="chip">話し言葉</span>}
            {other && (
              <p class="other-form">
                {spokenMode ? '教科書の形：' : '話し言葉：'}
                <PtText text={other} />
              </p>
            )}
            {p.note && <p class="note-line">{p.note}</p>}
            <button class="btn-secondary listen-again" onClick={props.onPlay}>
              <SpeakerIcon width="22" height="22" />
              もう一度聞く
            </button>
          </div>
        )}
      </div>

      <div class="session-actions">
        {!revealed ? (
          <button class="btn-primary wide" onClick={props.onReveal}>
            答えを見る
          </button>
        ) : (
          <>
            <RateButtons onRate={props.onRate} />
            <p class="swipe-hint" aria-hidden="true">
              ← 言えなかった ／ スワイプでも評価 ／ 言えた →
            </p>
          </>
        )}
      </div>
    </>
  );
}

/* ---------- 形式2：動詞の穴埋め（4択） ---------- */
function VerbCard(props: {
  p: ShownPhrase;
  spokenMode: boolean;
  choices: string[];
  chosen: string | null;
  onChoose: (c: string) => void;
  onPlay: () => void;
  onNext: () => void;
}) {
  const { p, chosen } = props;
  const text = shownPt(p, props.spokenMode);
  const blank = splitBlank(text);
  if (!blank) return null;
  const answers = verbAnswers(p, props.spokenMode);
  const correct = !!chosen && answers.includes(chosen);
  const isRight = (c: string) => answers.includes(c);

  return (
    <>
      <div class="study-card">
        <p class="ja prompt">{p.ja}</p>
        <p class="pt big verb-line">
          {blank.before}
          {chosen ? <mark class="ans">{blank.answer}</mark> : <span class="blank">＿＿＿</span>}
          {blank.after}
        </p>
        <p class="tag-line">
          <span class="tag">
            {p.verb}・{p.tense === 'present' ? '現在' : p.tense === 'past' ? '過去' : '未来'}・{p.person}
          </span>
        </p>
        {chosen && (
          <p class={`verdict ${correct ? 'ok' : 'ng'}`} role="status">
            {correct
              ? chosen === blank.answer
                ? '✓ 正解'
                : `✓ 正解（${props.spokenMode ? '話し言葉では' : '教科書の形では'}「${blank.answer}」）`
              : `✕ 正解は「${answers.join('」または「')}」`}
          </p>
        )}
        {chosen && p.note && <p class="note-line">{p.note}</p>}
      </div>

      <div class="session-actions">
        <div class="choice-grid">
          {props.choices.map((c) => (
            <button
              key={c}
              class={`choice ${chosen ? (isRight(c) ? 'right' : c === chosen ? 'wrong' : 'dim') : ''}`}
              disabled={!!chosen}
              onClick={() => props.onChoose(c)}
              lang="pt-BR"
            >
              {chosen && isRight(c) && <span aria-hidden="true">✓ </span>}
              {chosen && c === chosen && !isRight(c) && <span aria-hidden="true">✕ </span>}
              {c}
            </button>
          ))}
        </div>
        {chosen && (
          <button class="btn-primary wide" onClick={props.onNext}>
            次へ
          </button>
        )}
      </div>
    </>
  );
}

/* ---------- 形式3：聞き取り（音声を聞いて日本語訳を4択） ---------- */
function ListenCard(props: {
  p: ShownPhrase;
  spokenMode: boolean;
  choices: string[];
  chosen: string | null;
  onChoose: (c: string) => void;
  onPlay: () => void;
  onNext: () => void;
}) {
  const { p, chosen } = props;
  const correct = chosen === p.ja;

  return (
    <>
      <div class="study-card">
        <p class="hint-line">音声を聞いて、意味を選んでください</p>
        <button class="play-circle" aria-label="もう一度聞く" onClick={props.onPlay}>
          <SpeakerIcon width="44" height="44" />
        </button>
        {chosen && (
          <>
            <p class="pt big">
              <PtText text={shownPt(p, props.spokenMode)} />
            </p>
            <p class={`verdict ${correct ? 'ok' : 'ng'}`} role="status">
              {correct ? '✓ 正解' : '✕ 不正解'}
            </p>
          </>
        )}
      </div>

      <div class="session-actions">
        <div class="choice-list">
          {props.choices.map((c) => (
            <button
              key={c}
              class={`choice ${chosen ? (c === p.ja ? 'right' : c === chosen ? 'wrong' : 'dim') : ''}`}
              disabled={!!chosen}
              onClick={() => props.onChoose(c)}
            >
              {chosen && c === p.ja && <span aria-hidden="true">✓ </span>}
              {chosen && c === chosen && c !== p.ja && <span aria-hidden="true">✕ </span>}
              {c}
            </button>
          ))}
        </div>
        {chosen && (
          <button class="btn-primary wide" onClick={props.onNext}>
            次へ
          </button>
        )}
      </div>
    </>
  );
}

/** 聞き比べに使う項目：今日の復習・新規の「話す」カード（動詞以外）から2つ。足りなければ聞き取りの項目 */
function compareIds(plan: Plan, byId: Map<string, ShownPhrase>): string[] {
  if (!isRecordingSupported()) return [];
  const ok = (id: string) => {
    const p = byId.get(id);
    return !!p && p.category !== 'verb';
  };
  const pool = [...shuffle([...plan.review, ...plan.fresh].filter(ok)), ...plan.listening.filter(ok)];
  return [...new Set(pool)].slice(0, COMPARE_COUNT);
}

/* ---------- 形式4：録音して、お手本と聞き比べる ---------- */
function CompareCard(props: { p: ShownPhrase; spokenMode: boolean; onNext: () => void }) {
  const { p } = props;
  const text = shownPt(p, props.spokenMode);
  const [done, setDone] = useState(recordedIds.value.has(p.id));
  return (
    <>
      <div class="study-card">
        <p class="ja prompt">{p.ja}</p>
        <p class="pt big">
          <PtText text={text} />
        </p>
        <p class="hint-line">「お手本」を聞いて、まねして録音。「自分の声」で聞き比べよう</p>
        <div style={{ marginTop: 16 }}>
          <RecordPanel itemId={p.id} modelText={speakable(text)} compact onRecorded={() => setDone(true)} />
        </div>
      </div>
      <div class="session-actions">
        <button class={done ? 'btn-primary wide' : 'btn-secondary'} onClick={props.onNext}>
          {done ? '次へ' : 'スキップ'}
        </button>
      </div>
    </>
  );
}
