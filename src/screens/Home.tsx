// ホーム：大きな「今日の10分」ボタン、連続日数、目標日までの日数
import { content, contentError, phrases } from '../data/phrases';
import { diffDays, toDateStr, today } from '../lib/date';
import { doneToday, logs, progress, streak } from '../lib/progress';
import { settings } from '../lib/settings';
import { buildPlan } from '../session/plan';
import { Logo } from '../components/Logo';
import { GearIcon, MemoIcon } from '../Icons';
import { sortedMemos } from '../data/memos';

/** 最後のバックアップから7日以上（または一度もしていなくて学習データがある）なら催促 */
const BACKUP_REMIND_DAYS = 7;

export function Home({
  onStart,
  onMemo,
  onSettings,
  onPrep,
  onDialogues,
  onNumbers,
}: {
  onStart: () => void;
  onMemo: () => void;
  onSettings: () => void;
  onPrep: () => void;
  onDialogues: () => void;
  onNumbers: () => void;
}) {
  const untranslated = sortedMemos.value.filter((m) => m.status === 'untranslated').length;
  const t = today();
  const ready = !!content.value;
  const plan = ready
    ? buildPlan({
        phrases: phrases.value,
        progress: progress.value,
        todayStr: t,
        newPerDay: settings.value.newPerDay,
        todayLog: logs.value.get(t),
        random: () => 0.5,
      })
    : null;
  const left = diffDays(t, settings.value.targetDate);
  const lastBackup = settings.value.lastBackupAt;
  const hasData = progress.value.size > 0 || sortedMemos.value.length > 0;
  const backupDays = lastBackup ? diffDays(toDateStr(new Date(lastBackup)), t) : null;
  const remindBackup = hasData && (backupDays === null || backupDays >= BACKUP_REMIND_DAYS);
  const [, m, d] = settings.value.targetDate.split('-').map(Number);

  return (
    <>
      <header class="topbar">
        <Logo />
        <button class="icon-btn" aria-label="設定" onClick={onSettings}>
          <GearIcon width="28" height="28" />
        </button>
      </header>
      <section class="stack">
        <button class="btn-primary big start" disabled={!ready} onClick={onStart}>
          {doneToday.value ? 'もう一度やる' : '今日の10分'}
          {plan && (
            <small>
              {doneToday.value && '今日の分は完了！　'}
              復習 {plan.review.length}・新しい {plan.fresh.length}・聞き取り {plan.listening.length}
            </small>
          )}
        </button>
        <button class="btn-secondary memo-quick" onClick={onMemo}>
          <MemoIcon />
          <span>
            言えなかったことをメモ
            {untranslated > 0 && <small>未訳 {untranslated}件</small>}
          </span>
        </button>
        <div class="home-links">
          <button class="btn-secondary home-link" onClick={onPrep}>
            <b>話す前の予習</b>
            <small>話題を選んで2分</small>
          </button>
          <button class="btn-secondary home-link" onClick={onDialogues}>
            <b>ミニ会話</b>
            <small>穴埋めで進める</small>
          </button>
          <button class="btn-secondary home-link wide-link" onClick={onNumbers}>
            <b>数字・時刻・値段の聞き取り</b>
            <small>読み上げを聞いて数を入力</small>
          </button>
        </div>
        {contentError.value && <p class="err">教材の読み込みエラー：{contentError.value}</p>}

        <dl class="home-stats">
          <div class="card stat">
            <dt>連続日数</dt>
            <dd>
              {streak.value}
              <small>日</small>
            </dd>
          </div>
          <div class="card stat">
            <dt>
              {m}/{d}まで
            </dt>
            <dd>
              {left >= 0 ? left : 0}
              <small>日</small>
            </dd>
          </div>
        </dl>
        {remindBackup && (
          <button class="card remind" onClick={onSettings}>
            <b>バックアップしましょう</b>
            <span>
              {backupDays === null ? 'まだ一度も書き出していません。' : `最後のバックアップから${backupDays}日たちました。`}
              アプリを消すとデータも消えます。
            </span>
            <span class="remind-go">設定で書き出す →</span>
          </button>
        )}
        {plan && plan.dueCount > 20 && (
          <div class="card notice">
            <p>期限切れの復習が{plan.dueCount}枚たまっているので、今日は新しいフレーズをお休みして復習だけにします。</p>
          </div>
        )}
      </section>
    </>
  );
}
