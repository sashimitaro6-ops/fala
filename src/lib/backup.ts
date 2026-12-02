// バックアップ：6つのストアを1つのJSONにまとめて fala-backup-YYYYMMDD.json として保存する。
// 録音を含めるかは選べる（含める場合は base64）。読み込みは件数を確認してから全部置き換える。
import { getAll, replaceAll, type Recording, type StoreName, type Stores } from './db';

export const BACKUP_APP = 'fala';
export const BACKUP_VERSION = 1;
export const STORE_NAMES: StoreName[] = ['userPhrases', 'overrides', 'progress', 'recordings', 'dailyLogs', 'settings'];

export const STORE_LABELS: Record<StoreName, string> = {
  userPhrases: 'メモ',
  overrides: '編集したフレーズ',
  progress: '学習の進み具合',
  recordings: '録音',
  dailyLogs: '学習した日の記録',
  settings: '設定',
};

interface RecordingJson {
  itemId: string;
  createdAt: number;
  type: string;
  data: string; // base64
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  includesRecordings: boolean;
  stores: {
    userPhrases: Stores['userPhrases'][];
    overrides: Stores['overrides'][];
    progress: Stores['progress'][];
    recordings: RecordingJson[];
    dailyLogs: Stores['dailyLogs'][];
    settings: Stores['settings'][];
  };
}

export type Counts = Record<StoreName, number>;

/* ---------- base64 ---------- */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(bin);
}

export function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/* ---------- 書き出し ---------- */
export function backupFileName(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `fala-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.json`;
}

export async function buildBackup(includeRecordings: boolean, now = new Date()): Promise<BackupFile> {
  const [userPhrases, overrides, progress, recordings, dailyLogs, settings] = await Promise.all([
    getAll('userPhrases'),
    getAll('overrides'),
    getAll('progress'),
    includeRecordings ? getAll('recordings') : Promise.resolve([] as Recording[]),
    getAll('dailyLogs'),
    getAll('settings'),
  ]);
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    includesRecordings: includeRecordings,
    stores: {
      userPhrases,
      overrides,
      progress,
      recordings: await Promise.all(
        recordings.map(async (r) => ({
          itemId: r.itemId,
          createdAt: r.createdAt,
          type: r.blob.type || 'audio/mp4',
          data: await blobToBase64(r.blob),
        })),
      ),
      dailyLogs,
      settings,
    },
  };
}

/**
 * 共有シートで保存（iPhoneでは「ファイルに保存」を選ぶ）。共有シートが使えない環境ではダウンロード。
 * 戻り値：'shared' | 'downloaded' | 'cancelled'
 */
export async function saveBackupFile(backup: BackupFile, name = backupFileName()): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const json = JSON.stringify(backup);
  const file = new File([json], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled';
      throw e;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

/* ---------- 読み込み ---------- */
export class BackupError extends Error {}

/** JSONの中身を確かめる。おかしければ BackupError（日本語のメッセージ） */
export function parseBackup(text: string): { backup: BackupFile; counts: Counts } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('JSONとして読めませんでした。Fala! のバックアップファイルを選んでください。');
  }
  const d = data as Partial<BackupFile>;
  if (!d || d.app !== BACKUP_APP || typeof d.stores !== 'object' || !d.stores) {
    throw new BackupError('Fala! のバックアップファイルではないようです。');
  }
  if (typeof d.version !== 'number' || d.version > BACKUP_VERSION) {
    throw new BackupError('新しい版のアプリで作られたバックアップです。アプリを更新してから読み込んでください。');
  }
  const stores = d.stores as Record<string, unknown>;
  for (const name of STORE_NAMES) {
    if (!Array.isArray(stores[name])) throw new BackupError(`バックアップの「${STORE_LABELS[name]}」が壊れています。`);
  }
  // 最低限の形のチェック（キーがないと保存できないため）
  const keyOf: Record<StoreName, string> = {
    userPhrases: 'id',
    overrides: 'phraseId',
    progress: 'itemId',
    recordings: 'itemId',
    dailyLogs: 'date',
    settings: 'key',
  };
  for (const name of STORE_NAMES) {
    for (const row of stores[name] as Record<string, unknown>[]) {
      if (!row || typeof row[keyOf[name]] !== 'string') {
        throw new BackupError(`バックアップの「${STORE_LABELS[name]}」に読めない行があります。`);
      }
    }
  }
  const backup = d as BackupFile;
  const counts = Object.fromEntries(STORE_NAMES.map((n) => [n, backup.stores[n].length])) as Counts;
  return { backup, counts };
}

/** 端末内のデータを、バックアップの内容で全部置き換える */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  await replaceAll({
    userPhrases: backup.stores.userPhrases,
    overrides: backup.stores.overrides,
    progress: backup.stores.progress,
    recordings: backup.stores.recordings.map((r) => ({
      itemId: r.itemId,
      createdAt: r.createdAt,
      blob: base64ToBlob(r.data, r.type),
    })),
    dailyLogs: backup.stores.dailyLogs,
    settings: backup.stores.settings,
  });
}

/** いま端末に入っている件数（読み込み前の比較用） */
export async function currentCounts(): Promise<Counts> {
  const all = await Promise.all(STORE_NAMES.map((n) => getAll(n)));
  return Object.fromEntries(STORE_NAMES.map((n, i) => [n, all[i].length])) as Counts;
}
