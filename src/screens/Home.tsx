// ホーム：入口は「今日の10分」「メモ」「予習」の3つだけ。
// いちばん使う「今日の10分」は、片手で押せるよう画面の下（タブのすぐ上）に置く。
import { phrases } from '../data/phrases';
import { diffDays, toDateStr, today } from '../lib/date';
import { doneToday, logs, progress, streak } from '../lib/progress';
import { settings } from '../lib/settings';
import { buildPlan } from '../session/plan';
import { Logo } from '../components/Logo';
import { GearIcon, MemoIcon } from '../Icons';
import { sortedMemos } from '../data/memos';
import { QuickMemoSheet, useQuickMemo } from '../components/QuickMemo';
import { missedToday } from '../session/Session';

/** 最後のバックアップから7日以上（または一度もしていなくて学習データがある）なら催促 */
const BACKUP_REMIND_DAYS = 7;

export function Home({
  onStart,
  onRetry,
  onMemoTab,
  onSettings,
  onPrep,
}: {
  onStart: () => void;
  /** 今日間違えたものだけをもう一度（段階・記録に反映しない） */
  onRetry: () => void;
  /** 未訳のメモに訳を付けに行く */
  onMemoTab: () => void;
  onSettings: () => void;
  onPrep: () => void;
}) {
  const quick = useQuickMemo();
  const missed = missedToday(today());
  const untranslated = sortedMemos.value.filter((m) => m.status === 'untranslated').length;
  const t = today();
  const plan = buildPlan({
    phrases: phrases.value,
    progress: progress.value,
    todayStr: t,
    newPerDay: settings.value.newPerDay,
    todayLog: logs.value.get(t),
    random: () => 0.5,
  });
  const left = Math.max(0, diffDays(t, settings.value.targetDate));
  const lastBackup = settings.value.lastBackupAt;
  const hasData = progress.value.size > 0 || sortedMemos.value.length > 0;
  const backupDays = lastBackup ? diffDays(toDateStr(new Date(lastBackup)), t) : null;
  const remindBackup = hasData && (backupDays === null || backupDays >= BACKUP_REMIND_DAYS);
  const [, m, d] = settings.value.targetDate.split('-').map(Number);
  // 新しいフレーズは「はじめて見る」と「思い出す」の2回出るので、全問数は 復習＋新規×2＋聞き取り

  return (
    <div class="home">
      <header class="topbar">
        <Logo />
        <button class="icon-btn" aria-label="設定" onClick={onSettings}>
          <GearIcon width="28" height="28" />
        </button>
      </header>
      <p class="home-meta">
        <span>
          連続 <b>{streak.value}</b>日
        </span>
        <span aria-hidden="true">・</span>
        <span>
          {m}/{d}まで <b>{left}</b>日
        </span>
      </p>

      <section class="stack">
        <button class="btn-secondary memo-quick" onClick={quick.show}>
          <MemoIcon />
          <span>言えなかったことをメモ</span>
        </button>
        {untranslated > 0 && (
          <button class="btn-text left untranslated-link" onClick={onMemoTab}>
            未訳のメモが{untranslated}件あります。ポルトガル語を付ける →
          </button>
        )}
        <button class="btn-secondary home-link" onClick={onPrep}>
          <b>話す前の予習</b>
          <small>電話や家族に会う前に、話題を選んで2分</small>
        </button>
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
        {plan.dueCount > 20 && (
          <div class="card notice">
            <p>期限切れの復習が{plan.dueCount}枚たまっているので、今日は新しいフレーズをお休みして復習だけにします。</p>
          </div>
        )}
      </section>

      <QuickMemoSheet open={quick.open} setOpen={quick.setOpen} input={quick.input} />

      {/* 片手で届くよう、いちばん下に固定。今日の分が終わったら控えめにする */}
      <div class="home-start">
        {doneToday.value ? (
          <>
            <p class="done-banner" role="status">
              ✓ 今日の10分は完了！
            </p>
            {missed.length > 0 ? (
              <button class="btn-secondary" onClick={onRetry}>
                今日間違えたものをもう一度（{missed.length}問）
              </button>
            ) : (
              <p class="hint center">今日の間違いはありません。また明日！</p>
            )}
          </>
        ) : (
          <button class="btn-primary big start" onClick={onStart}>
            今日の10分
            <small>
              復習 {plan.review.length}・新しい {plan.fresh.length}・聞き取り {plan.listening.length}（全
              {plan.review.length + plan.fresh.length * 2 + plan.listening.length}問）
            </small>
          </button>
        )}
      </div>
    </div>
  );
}
