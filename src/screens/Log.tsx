// 記録：連続日数・使える表現の数・苦手一覧・日ごとの学習カレンダー
import { useMemo, useState } from 'preact/hooks';
import { memoAsPhrase, memos } from '../data/memos';
import { phrases, shownPt, type ShownPhrase } from '../data/phrases';
import { toDateStr, today } from '../lib/date';
import { logs, progress, streak, usableCount } from '../lib/progress';
import { settings } from '../lib/settings';
import { speak, speakingId } from '../lib/speech';
import { BackIcon, SpeakerIcon, StopIcon } from '../Icons';
import { PtText, speakable } from '../components/PtText';

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

export function Log() {
  const allLogs = [...logs.value.values()];
  const studiedDays = allLogs.filter((l) => l.reviewed + l.learned + l.listeningTotal > 0).length;
  const minutes = Math.round(allLogs.reduce((s, l) => s + l.seconds, 0) / 60);
  const learning = progress.value.size;

  return (
    <>
      <h1 class="screen-title">記録</h1>
      <dl class="home-stats">
        <div class="card stat">
          <dt>連続日数</dt>
          <dd>
            {streak.value}
            <small>日</small>
          </dd>
        </div>
        <div class="card stat">
          <dt>使える表現</dt>
          <dd>
            {usableCount.value}
            <small>個</small>
          </dd>
        </div>
        <div class="card stat">
          <dt>学習中のフレーズ</dt>
          <dd>
            {learning}
            <small>個</small>
          </dd>
        </div>
        <div class="card stat">
          <dt>学習した日・時間</dt>
          <dd>
            {studiedDays}
            <small>日・{minutes}分</small>
          </dd>
        </div>
      </dl>
      <p class="hint" style={{ margin: '8px 0 20px' }}>
        「使える表現」は、復習を重ねて、次の復習が2週間後以降になったフレーズです。
      </p>

      <Calendar />
      <Weak />
    </>
  );
}

/* ---------- 日ごとの学習カレンダー ---------- */
function Calendar() {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const t = today();
  const first = new Date(ym.y, ym.m, 1);
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array(first.getDay()).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => toDateStr(new Date(ym.y, ym.m, i + 1))),
  ];
  const move = (d: number) => setYm(({ y, m }) => ({ y: m + d < 0 ? y - 1 : m + d > 11 ? y + 1 : y, m: (m + d + 12) % 12 }));
  const isCurrent = ym.y === now.getFullYear() && ym.m === now.getMonth();
  const monthDays = cells.filter((d) => d && active(d)).length;

  function active(d: string) {
    const l = logs.value.get(d);
    return !!l && l.reviewed + l.learned + l.listeningTotal > 0;
  }

  return (
    <section class="card calendar">
      <div class="cal-head">
        <button class="icon-btn" aria-label="前の月" onClick={() => move(-1)}>
          <BackIcon width="22" height="22" />
        </button>
        <h2>
          {ym.y}年{ym.m + 1}月<small>　{monthDays}日学習</small>
        </h2>
        <button class="icon-btn flip" aria-label="次の月" onClick={() => move(1)} disabled={isCurrent}>
          <BackIcon width="22" height="22" />
        </button>
      </div>
      <div class="cal-grid" role="grid" aria-label={`${ym.y}年${ym.m + 1}月の学習`}>
        {WEEK.map((w) => (
          <div key={w} class="cal-week" role="columnheader">
            {w}
          </div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={`e${i}`} />;
          const on = active(d);
          const l = logs.value.get(d);
          const label = `${Number(d.slice(8))}日${on ? `：学習 ${Math.round((l?.seconds ?? 0) / 60)}分` : ''}`;
          return (
            <div key={d} role="gridcell" aria-label={label} class={`cal-day ${on ? 'on' : ''} ${d === t ? 'today' : ''}`}>
              {Number(d.slice(8))}
              {on && <span class="cal-mark" aria-hidden="true">✓</span>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- 苦手一覧 ---------- */
function Weak() {
  const spokenMode = settings.value.spokenMode;
  const list = useMemo(() => {
    const byId = new Map<string, ShownPhrase>(phrases.value.map((p) => [p.id, p]));
    for (const m of memos.value) if (m.status === 'translated') byId.set(memoAsPhrase(m).id, memoAsPhrase(m));
    return [...progress.value.values()]
      .filter((p) => p.wrong > 0 && (p.lastResult === 'bad' || p.wrong >= 2) && byId.has(p.itemId))
      .sort((a, b) => b.wrong - a.wrong || a.stage - b.stage)
      .slice(0, 30)
      .map((p) => ({ p: byId.get(p.itemId)!, wrong: p.wrong, correct: p.correct }));
  }, [progress.value, phrases.value, memos.value]);

  return (
    <section class="weak">
      <h2 class="section-title">苦手なフレーズ</h2>
      {list.length === 0 ? (
        <div class="card empty">
          <p>苦手なフレーズはまだありません。</p>
          <p class="sub">「言えなかった」や不正解が続いたものがここに出ます。</p>
        </div>
      ) : (
        <ul class="phrase-list">
          {list.map(({ p, wrong, correct }) => {
            const text = shownPt(p, spokenMode);
            const playing = speakingId.value === `weak-${p.id}`;
            return (
              <li key={p.id} class="phrase-row weak-row">
                <div class="row-main">
                  <span class="ja">{p.ja}</span>
                  <span class="pt">
                    <PtText text={text} />
                  </span>
                  <span class="row-tags">
                    <span class="tag miss">✕ {wrong}回</span>
                    <span class="tag">✓ {correct}回</span>
                    {p.fromMemo && <span class="tag">メモから</span>}
                  </span>
                </div>
                <button
                  class={`play ${playing ? 'on' : ''}`}
                  aria-label={playing ? '止める' : '読み上げる'}
                  onClick={() => speak(`weak-${p.id}`, speakable(text), settings.value.speechRate)}
                >
                  {playing ? <StopIcon /> : <SpeakerIcon />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
