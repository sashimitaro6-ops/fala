// 終了画面：今日覚えた数・正答率・連続日数。連続7・30・100日でバッジ。緑と黄の紙吹雪。
import { useMemo } from 'preact/hooks';
import { streak } from '../lib/progress';
import { shownPt, type ShownPhrase } from '../data/phrases';
import { settings } from '../lib/settings';
import { speak, speakingId } from '../lib/speech';
import { SpeakerIcon, StopIcon } from '../Icons';
import { PtText, speakable } from '../components/PtText';

export interface SessionStats {
  reviewed: number;
  learned: number;
  good: number;
  rated: number;
  listenCorrect: number;
  listenTotal: number;
}

const BADGES: Record<number, string> = { 7: '1週間', 30: '1か月', 100: '100日' };

export function Finish(props: {
  stats: SessionStats;
  reason: 'done' | 'quit' | 'timeup';
  onClose: () => void;
  /** 今日言えなかった・間違えたフレーズ */
  missed: ShownPhrase[];
}) {
  const { stats, reason } = props;
  const days = streak.value;
  const badge = BADGES[days];
  const did = stats.rated + stats.listenTotal > 0;
  const accuracy = stats.listenTotal ? Math.round((stats.listenCorrect / stats.listenTotal) * 100) : null;

  return (
    <div class="session finish">
      {did && <Confetti />}
      <div class="finish-body">
        <h1 class="finish-title">{did ? 'おつかれさま！' : 'また今度！'}</h1>
        {reason === 'timeup' && <p class="finish-note">10分たったので、残りは明日に回しました。</p>}
        {reason === 'quit' && did && <p class="finish-note">ここまでの分は保存しました。</p>}

        {badge && (
          <div class="badge" role="status">
            <span class="badge-medal" aria-hidden="true">
              {days}
            </span>
            <span>
              <b>連続{BADGES[days]}達成！</b>
              <small>毎日続けています</small>
            </span>
          </div>
        )}

        <dl class="stat-grid">
          <div class="stat">
            <dt>新しく見た数</dt>
            <dd>{stats.learned}</dd>
          </div>
          <div class="stat">
            <dt>復習した数</dt>
            <dd>{stats.reviewed}</dd>
          </div>
          <div class="stat">
            <dt>聞き取りの正答率</dt>
            <dd>{accuracy === null ? '—' : `${accuracy}%`}</dd>
          </div>
          <div class="stat">
            <dt>連続日数</dt>
            <dd>
              {days}
              <small>日</small>
            </dd>
          </div>
        </dl>

        {props.missed.length > 0 && (
          <section class="missed">
            <h2 class="section-title">今日言えなかったフレーズ</h2>
            <ul class="phrase-list">
              {props.missed.map((p) => {
                const text = shownPt(p, settings.value.spokenMode);
                const id = `missed-${p.id}`;
                const playing = speakingId.value === id;
                return (
                  <li key={p.id} class="phrase-row">
                    <div class="row-main">
                      <span class="ja">{p.ja}</span>
                      <span class="pt">
                        <PtText text={text} />
                      </span>
                    </div>
                    <button
                      class={`play ${playing ? 'on' : ''}`}
                      aria-label={playing ? '止める' : '読み上げる'}
                      onClick={() => speak(id, speakable(text), settings.value.speechRate)}
                    >
                      {playing ? <StopIcon /> : <SpeakerIcon />}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p class="hint">ここにあるフレーズは、明日の復習にもう一度出ます。</p>
          </section>
        )}
      </div>
      <div class="session-actions">
        <button class="btn-primary wide" onClick={props.onClose}>
          ホームに戻る
        </button>
      </div>
    </div>
  );
}

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 48 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.8,
        duration: 2.2 + Math.random() * 1.6,
        color: i % 2 ? '#009C3B' : '#FFDF00',
        size: 6 + Math.random() * 6,
        rotate: Math.random() * 360,
      })),
    [],
  );
  return (
    <div class="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          style={{
            left: `${p.left}%`,
            width: `${p.size}px`,
            height: `${p.size * 1.6}px`,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            transform: `rotate(${p.rotate}deg)`,
          }}
        />
      ))}
    </div>
  );
}
