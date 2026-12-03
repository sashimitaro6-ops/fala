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
import { buildPlan, listeningChoices, shuffle } from './plan';
import { Finish, type SessionStats } from './Finish';
import { isRecordingSupported } from '../lib/recorder';
import { RecordPanel } from '../components/RecordPanel';
import { memoAsPhrase, memos } from '../data/memos';
import { sessionActive } from '../lib/appState';

/** 10分を超えたら、残りは翌日に回す */
const TIME_LIMIT_SEC = 10 * 60;
/** 同じ回の出し直しは2回まで（終わらなくなるのを防ぐ） */
const MAX_REPEAT = 2;

type Phase = 'review' | 'new' | 'listen';
interface Task {
  /** intro = 新しいフレーズを初めて見る（答えと音声を最初から出す。評価はしない） */
  kind: 'intro' | 'speak' | 'verb' | 'listen';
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
};

/** 今日1度でも間違えた項目（出し直しで正解したものも含む） */
export function missedToday(todayStr: string): string[] {
  return [...progress.value.values()].filter((p) => p.lastWrongOn === todayStr).map((p) => p.itemId);
}

/**
 * mode='retry'：完了後の「今日間違えたものをもう一度」。その日に間違えたものだけを出し、
 * 段階・日ごとの記録には一切反映しない（練習だけ）。
 */
export function Session({ onExit, mode = 'normal' }: { onExit: () => void; mode?: 'normal' | 'retry' }) {
  const retry = mode === 'retry';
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
    if (retry) {
      return missedToday(todayStr)
        .filter((id) => byId.has(id))
        .map((id): Task => {
          const p = byId.get(id)!;
          return p.category === 'verb'
            ? { kind: 'verb', id, phase: 'review', repeat: 0, choices: shuffle(p.choices ?? []) }
            : { kind: 'speak', id, phase: 'review', repeat: 0 };
        });
    }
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
    // 新しいフレーズは、まず答えと音声を見せて（intro）、思い出せるかは聞き取りのあとで確かめる。
    // 見た直後に思い出させても記憶の確認にならないため、間に聞き取りを挟む
    const fresh = plan.fresh.filter((id) => byId.has(id));
    return [
      ...plan.review.map((id) => toTask(id, 'review')),
      ...fresh.map((id): Task => ({ kind: 'intro', id, phase: 'new', repeat: 0 })),
      ...plan.listening.map((id): Task => ({
        kind: 'listen',
        id,
        phase: 'listen',
        repeat: 0,
        choices: listeningChoices(byId.get(id)!, phrases.value),
      })),
      ...shuffle(fresh).map((id) => toTask(id, 'new')),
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
  /** この回で「言えなかった」・不正解だった項目（終了画面で聞き直せるように） */
  const [missed, setMissed] = useState<string[]>([]);
  const addMissed = (id: string) => setMissed((m) => (m.includes(id) ? m : [...m, id]));
  /** 今日すでに評価した項目か（この回で、または今日の前の回で）。そうなら段階を上げない */
  const ratedToday = (id: string) => rated.current.has(id) || progress.value.get(id)?.lastRatedOn === todayStr;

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
    // 最初が新しいフレーズか聞き取りなら読み上げる（ホームの開始ボタンを押した直後なので、たいてい鳴る）
    const first = queue[0];
    if (first?.kind === 'intro' || first?.kind === 'listen') {
      const p = byId.get(first.id);
      if (p) speak(`${p.id}:0`, speakable(shownPt(p, settings.value.spokenMode)), settings.value.speechRate);
    }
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
  // 進み具合：出し直し（もう一度）は分母に入れない。間違えてもゴールが遠ざからないように
  const total = queue.filter((t) => t.repeat === 0).length;
  const doneCount = queue.slice(0, index).filter((t) => t.repeat === 0).length;
  const shownNum = Math.min(doneCount + (task?.repeat === 0 ? 1 : 0), total);
  const spokenMode = settings.value.spokenMode;
  const rate = settings.value.speechRate;

  const say = (p: ShownPhrase) => speak(`${p.id}:${index}`, speakable(shownPt(p, spokenMode)), rate);

  /** 10分を過ぎたか（過ぎたら出し直しを足さない） */
  const timeUp = useRef(false);

  /** 最後まで（または10分の時間切れまで）やった → この日を「学習した日」として記録 */
  const complete = (reason: 'done' | 'timeup') => {
    if (!retry) addToLog(todayStr, { completed: 1 });
    setFinished(reason);
  };

  /** 次へ。ボタンを押した流れの中で呼ぶので、聞き取りの音声もここで鳴らせる */
  const next = (queueNow: Task[] = queue) => {
    let q = queueNow;
    flushSeconds();
    stopSpeaking();
    setRevealed(false);
    setChosen(null);
    const n = index + 1;
    if (n >= q.length) return complete(timeUp.current ? 'timeup' : 'done');
    if (elapsed.current >= TIME_LIMIT_SEC && !timeUp.current) {
      // 10分を超えたら残りは明日へ。ただし新しいフレーズの「思い出す」だけは残す
      // （残さないと、見ただけの新規が評価されず、翌日また「はじめて」から出直してしまう）
      timeUp.current = true;
      const recall = q.slice(n).filter((t) => t.phase === 'new' && t.kind !== 'intro' && t.repeat === 0);
      if (!recall.length) return complete('timeup');
      q = [...q.slice(0, n), ...recall];
      setQueue(q);
    }
    setIndex(n);
    const t = q[n];
    if (t.kind === 'listen' || t.kind === 'intro') {
      const p = byId.get(t.id)!;
      speak(`${p.id}:${n}`, speakable(shownPt(p, spokenMode)), rate);
    }
  };

  /** 出し直しを、聞き取りより前（聞き取りなら一番最後）に入れる */
  const requeue = (t: Task): Task[] => {
    if (timeUp.current) return queue;
    // 選択肢は並べ替え直す（位置を覚えて当てられないように）
    const again = { ...t, repeat: t.repeat + 1, choices: t.choices ? shuffle(t.choices) : undefined };
    const q = [...queue];
    if (t.kind === 'listen') q.push(again);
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
    // この回ですでに評価した項目（聞き取りで間違えたものなど）は、出し直し扱いで段階を上げない
    const again = t.repeat > 0 || ratedToday(t.id);
    const applied = applyResult(progress.value.get(t.id), t.id, result, todayStr, again);
    if (!retry) saveProgress(applied.progress); // 「もう一度」の練習では段階に反映しない
    rated.current.add(t.id);
    if (result === 'bad') addMissed(t.id);
    const first = t.repeat === 0;
    if (first) {
      if (!retry) addToLog(todayStr, t.phase === 'review' ? { reviewed: 1 } : { learned: 1 });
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
    if (!correct) addMissed(t.id);
    // 正答率は1回目の回答だけで数える（間違えたあとの出し直しは数えない）
    if (t.repeat === 0) {
      addToLog(todayStr, { listeningTotal: 1, listeningCorrect: correct ? 1 : 0 });
      setStats((s) => ({ ...s, listenTotal: s.listenTotal + 1, listenCorrect: s.listenCorrect + (correct ? 1 : 0) }));
    }
    if (t.repeat === 0) {
      if (!correct) {
        // 聞き取れなかったものは、今日の新規や未学習のものも含めて、明日の復習に入れる（段階1・期限は明日）
        const applied = applyResult(progress.value.get(t.id), t.id, 'bad', todayStr, ratedToday(t.id));
        saveProgress(applied.progress);
        rated.current.add(t.id);
      } else if (progress.value.has(t.id) && !ratedToday(t.id)) {
        // 以前に学んだ項目で、この回でまだ評価していないものは、正解なら1段階上げる
        const applied = applyResult(progress.value.get(t.id), t.id, 'good', todayStr, false);
        saveProgress(applied.progress);
        rated.current.add(t.id);
      }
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
    return (
      <Finish
        stats={stats}
        reason={finished ?? 'done'}
        onClose={onExit}
        missed={missed.map((id) => byId.get(id)).filter((p): p is ShownPhrase => !!p)}
      />
    );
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
          aria-valuemax={total}
          aria-valuenow={doneCount}
          aria-label="進み具合"
        >
          <div style={{ width: `${(doneCount / Math.max(total, 1)) * 100}%` }} />
        </div>
        <span class="progress-num">
          {task.repeat > 0 ? `もう一度 残り${queue.length - index}` : `${shownNum}/${total}`}
        </span>
      </header>

      <div class="session-body" key={index}>
        <p class="phase">
          {retry
            ? '今日間違えたもの'
            : task.kind === 'intro'
              ? '新しいフレーズ（はじめて）'
              : task.phase === 'new'
                ? '新しいフレーズ（思い出す）'
                : PHASE_LABEL[task.phase]}
          {item.fromMemo && <span class="tag">メモから</span>}
          {task.repeat > 0 && <span class="tag">もう一度</span>}
        </p>

        {task.kind === 'intro' && <IntroCard p={item} spokenMode={spokenMode} onPlay={() => say(item)} onNext={() => next()} />}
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

/* ---------- 新しいフレーズを初めて見る：答えと音声を最初から出し、まねして言う ---------- */
function IntroCard(props: { p: ShownPhrase; spokenMode: boolean; onPlay: () => void; onNext: () => void }) {
  const { p, spokenMode } = props;
  const text = shownPt(p, spokenMode);
  const other = spokenMode ? (p.ptSpoken ? p.pt : null) : p.ptSpoken;
  return (
    <>
      <div class="study-card">
        <p class="ja prompt">{p.ja}</p>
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
          <OptionalRecord p={p} text={text} />
        </div>
        <p class="hint-line">音声をまねして、声に出して言ってみよう。このあと思い出せるか確かめます</p>
      </div>
      <div class="session-actions">
        <button class="btn-primary wide" onClick={props.onNext}>
          まねして言った → 次へ
        </button>
      </div>
    </>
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
            <OptionalRecord p={p} text={text} />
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

/** 答えの下の録音（任意）。押したときだけ開くので、マイクを使えない場所でも邪魔にならない */
function OptionalRecord({ p, text }: { p: ShownPhrase; text: string }) {
  const [open, setOpen] = useState(false);
  if (!isRecordingSupported()) return null;
  return open ? (
    <div class="optional-record" onPointerDown={(e) => e.stopPropagation()}>
      <RecordPanel itemId={p.id} modelText={speakable(text)} compact />
    </div>
  ) : (
    <button class="btn-text small" onClick={() => setOpen(true)}>
      録音してお手本と聞き比べる
    </button>
  );
}
