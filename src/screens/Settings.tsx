// 設定（ホーム右上から）：バックアップ、読み上げ、学習、家族の名前と話題のメモ、オフラインの状態
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  backupFileName,
  BackupError,
  buildBackup,
  currentCounts,
  parseBackup,
  restoreBackup,
  saveBackupFile,
  STORE_LABELS,
  STORE_NAMES,
  type BackupFile,
  type Counts,
} from '../lib/backup';
import { getAll, type SpeechRate } from '../lib/db';
import { diffDays, toDateStr, today } from '../lib/date';
import { settings, updateSettings } from '../lib/settings';
import { hasPtVoice, speak, speakingId } from '../lib/speech';
import { BackIcon, SpeakerIcon, StopIcon } from '../Icons';
import { VoiceNotice } from '../components/VoiceNotice';

const RATES: { v: SpeechRate; label: string }[] = [
  { v: 0.6, label: 'ゆっくり' },
  { v: 0.8, label: 'ふつう' },
  { v: 1.0, label: '速い' },
];

export function Settings({ onBack }: { onBack: () => void }) {
  return (
    <>
      <header class="page-head">
        <button class="back-btn" onClick={onBack}>
          <BackIcon width="22" height="22" />
          ホーム
        </button>
      </header>
      <h1 class="screen-title">設定</h1>
      <div class="stack">
        <BackupSection />
        <SpeechSection />
        <StudySection />
        <FamilySection />
        <OfflineSection />
        <ShortcutSection />
      </div>
    </>
  );
}

/* ---------- バックアップ ---------- */
function BackupSection() {
  const [recCount, setRecCount] = useState(0);
  const [withRec, setWithRec] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<{ backup: BackupFile; counts: Counts; now: Counts; name: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getAll('recordings').then((r) => setRecCount(r.length));
  }, []);

  const last = settings.value.lastBackupAt;
  const lastText = last
    ? (() => {
        const d = toDateStr(new Date(last));
        const ago = diffDays(d, today());
        return `${new Date(last).getMonth() + 1}/${new Date(last).getDate()}（${ago === 0 ? '今日' : `${ago}日前`}）`;
      })()
    : 'まだありません';

  const exportNow = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const backup = await buildBackup(withRec && recCount > 0);
      const result = await saveBackupFile(backup, backupFileName());
      if (result !== 'cancelled') {
        updateSettings({ lastBackupAt: Date.now() });
        setMsg({ ok: true, text: '書き出しました。「ファイル」アプリなど、アプリの外に保存されたか確かめてください。' });
      }
    } catch (e) {
      setMsg({ ok: false, text: `書き出しに失敗しました：${String(e)}` });
    }
    setBusy(false);
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setMsg(null);
    try {
      const { backup, counts } = parseBackup(await file.text());
      setPending({ backup, counts, now: await currentCounts(), name: file.name });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof BackupError ? e.message : `読み込みに失敗しました：${String(e)}` });
    }
    if (fileInput.current) fileInput.current.value = '';
  };

  const restore = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await restoreBackup(pending.backup);
      location.reload(); // 読み込んだ内容で画面を作り直す
    } catch (e) {
      setBusy(false);
      setPending(null);
      setMsg({ ok: false, text: `読み込みに失敗しました。いまのデータはそのままです：${String(e)}` });
    }
  };

  return (
    <section class="card">
      <h2>バックアップ</h2>
      <p class="sub-text">
        データはこのiPhoneの中にしかありません。アプリを削除すると消えるので、ときどき書き出してください。
      </p>
      <p class="kv">
        <span>最後のバックアップ</span>
        <b>{lastText}</b>
      </p>

      {recCount > 0 && (
        <label class="switch-row">
          <span>
            録音も含める
            <small>{recCount}件。ファイルが大きくなります</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            class="switch"
            checked={withRec}
            onChange={(e) => setWithRec(e.currentTarget.checked)}
          />
        </label>
      )}

      <button class="btn-primary wide" disabled={busy} onClick={exportNow}>
        バックアップを書き出す
      </button>
      <p class="hint">共有シートが開いたら「"ファイル"に保存」を選びます。ファイル名：{backupFileName()}</p>

      <button class="btn-secondary" disabled={busy} onClick={() => fileInput.current?.click()} style={{ marginTop: 12 }}>
        バックアップを読み込む
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => pick(e.currentTarget.files?.[0])}
      />

      {msg && (
        <p class={msg.ok ? 'saved' : 'err'} role="status">
          {msg.text}
        </p>
      )}

      {pending && (
        <div class="sheet-backdrop" onClick={() => !busy && setPending(null)}>
          <div class="sheet" role="dialog" aria-modal="true" aria-label="読み込みの確認" onClick={(e) => e.stopPropagation()}>
            <h2 class="sheet-title">この内容で置き換えますか？</h2>
            <p class="sub-text">
              {pending.name}（{new Date(pending.backup.exportedAt).toLocaleString('ja-JP')} に書き出し）
            </p>
            <table class="count-table">
              <thead>
                <tr>
                  <th></th>
                  <th>バックアップ</th>
                  <th>いま</th>
                </tr>
              </thead>
              <tbody>
                {STORE_NAMES.map((n) => (
                  <tr key={n}>
                    <th>{STORE_LABELS[n]}</th>
                    <td>{pending.counts[n]}件</td>
                    <td>{pending.now[n]}件</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!pending.backup.includesRecordings && pending.now.recordings > 0 && (
              <p class="err">このバックアップには録音が入っていません。いまある録音は消えます。</p>
            )}
            <p class="warn">いまこのiPhoneにあるデータは、すべてバックアップの内容に置き換わります。元には戻せません。</p>
            <button class="btn-primary wide danger-bg" disabled={busy} onClick={restore}>
              置き換える
            </button>
            <button class="btn-secondary" disabled={busy} onClick={() => setPending(null)} style={{ marginTop: 8 }}>
              やめる
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------- 読み上げ ---------- */
function SpeechSection() {
  const rate = settings.value.speechRate;
  const playing = speakingId.value === 'settings-test';
  return (
    <section class="card">
      <h2>読み上げ</h2>
      <div class="field-label" style={{ marginTop: 0 }}>
        速さ
      </div>
      <div class="seg" role="radiogroup" aria-label="読み上げの速さ">
        {RATES.map((r) => (
          <button
            key={r.v}
            role="radio"
            aria-checked={rate === r.v}
            class={rate === r.v ? 'on' : ''}
            onClick={() => updateSettings({ speechRate: r.v })}
          >
            {r.label}
            <small>{r.v.toFixed(1)}</small>
          </button>
        ))}
      </div>
      <button
        class="btn-secondary"
        style={{ marginTop: 12 }}
        onClick={() => speak('settings-test', 'Oi! Tudo bem? A gente se fala amanhã.', rate)}
      >
        {playing ? <StopIcon width="22" height="22" /> : <SpeakerIcon width="22" height="22" />}
        試しに聞く
      </button>
      {hasPtVoice.value === true && <p class="saved">✓ ブラジル・ポルトガル語の声が使えます</p>}
      {hasPtVoice.value === false && (
        <div style={{ marginTop: 12 }}>
          <VoiceNotice />
        </div>
      )}
    </section>
  );
}

/* ---------- 学習 ---------- */
function StudySection() {
  const n = settings.value.newPerDay;
  const set = (v: number) => updateSettings({ newPerDay: Math.max(0, Math.min(10, v)) });
  return (
    <section class="card">
      <h2>学習</h2>
      <div class="kv">
        <span>1日の新しいフレーズ</span>
        <div class="stepper">
          <button aria-label="減らす" onClick={() => set(n - 1)} disabled={n <= 0}>
            −
          </button>
          <b aria-live="polite">{n}件</b>
          <button aria-label="増やす" onClick={() => set(n + 1)} disabled={n >= 10}>
            ＋
          </button>
        </div>
      </div>
      <label class="kv">
        <span>目標日</span>
        <input
          type="date"
          value={settings.value.targetDate}
          onChange={(e) => e.currentTarget.value && updateSettings({ targetDate: e.currentTarget.value })}
        />
      </label>
    </section>
  );
}

/* ---------- 家族の名前と話題のメモ ---------- */
function FamilySection() {
  const [text, setText] = useState(settings.value.familyNotes);
  const [saved, setSaved] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const onInput = (v: string) => {
    setText(v);
    setSaved(false);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      updateSettings({ familyNotes: v });
      setSaved(true);
    }, 600);
  };
  return (
    <section class="card">
      <h2>家族の名前と話題のメモ</h2>
      <p class="sub-text">名前の読み方、好きなもの、最近の出来事など。このiPhoneの中だけに保存されます。</p>
      <textarea
        class="family-notes"
        rows={6}
        value={text}
        placeholder={'例：\nお義母さん：〇〇さん。料理が得意\nお義兄さん：サッカー好き'}
        onInput={(e) => onInput(e.currentTarget.value)}
        onBlur={() => {
          clearTimeout(timer.current);
          if (text !== settings.value.familyNotes) {
            updateSettings({ familyNotes: text });
            setSaved(true);
          }
        }}
      />
      {saved && <p class="saved">✓ 保存しました</p>}
    </section>
  );
}

/* ---------- オフライン ---------- */
function OfflineSection() {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return setReady(false);
    navigator.serviceWorker.getRegistration().then((r) => setReady(!!r?.active));
  }, []);
  return (
    <section class="card">
      <h2>オフライン</h2>
      {ready === true && <p class="saved">✓ 機内モードでも使えます（画面と教材はこのiPhoneに保存済み）</p>}
      {ready === false && (
        <p class="sub-text">
          まだオフラインの準備ができていません。インターネットにつながった状態で、一度アプリを開き直してください。
        </p>
      )}
      <p class="sub-text">翻訳サイトやClaudeを開くボタンだけは、インターネットが必要です。</p>
    </section>
  );
}

/* ---------- 毎日の起動（ショートカットのオートメーション） ---------- */
function ShortcutSection() {
  // ホーム画面のWebアプリを開くには URL の前に webapp:// を付ける（Apple公式ではない方法）
  const appUrl = `${location.origin}${import.meta.env.BASE_URL}`;
  const openUrl = `webapp://${appUrl}`;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(openUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section class="card">
      <h2>毎日の起動（ショートカット）</h2>
      <p class="sub-text">
        iPhoneの「ショートカット」アプリのオートメーションで、毎日決まった時刻に Fala! を開きます。iOSのバージョンによって表示が少し違うことがあります。
      </p>

      <div class="field-label">開くURL</div>
      <div class="copy-row">
        <code class="url">{openUrl}</code>
        <button class="btn-secondary copy-btn" onClick={copy}>
          {copied ? '✓ コピー済み' : 'コピー'}
        </button>
      </div>

      <details class="steps" open>
        <summary>設定の手順</summary>
        <ol>
          <li>
            まず動くか確かめる：「ショートカット」アプリ →「ショートカット」タブ →「＋」→「アクションを追加」→「URLを開く」を追加し、上のURLを貼り付けて ▶ を押す。<b>ホーム画面の Fala! が開けばOK</b>
          </li>
          <li>下の「オートメーション」タブ →「＋」（初めてなら「新規オートメーション」）</li>
          <li>「時刻」を選び、時刻（例：21:00）と「毎日」を設定。「すぐに実行」を選んで「次へ」</li>
          <li>「新規の空のオートメーション」→「アクションを追加」→「URLを開く」を追加</li>
          <li>上のURLを貼り付けて「完了」</li>
        </ol>
      </details>

      <p class="warn-soft">
        <b>https:// のまま使わないでください。</b>Safariで開いてしまい、ホーム画面の Fala!
        とはデータ（進み具合・メモ）が別になります。
      </p>

      <details class="steps">
        <summary>手順1で Safari が開いた・何も起きなかったとき</summary>
        <p>
          webapp:// はAppleの公式な機能ではないため、iOSによっては動きません。その場合は、手順4で「URLを開く」の代わりに「通知を表示」を追加し、本文を「Fala!
          の時間です」にしてください。通知が来たら、ホーム画面の Fala! から開きます。
        </p>
      </details>
    </section>
  );
}
