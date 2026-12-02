import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  backupFileName,
  base64ToBlob,
  blobToBase64,
  buildBackup,
  BackupError,
  currentCounts,
  parseBackup,
  restoreBackup,
} from '../src/lib/backup';
import { getAll, getOne, put } from '../src/lib/db';

describe('バックアップのファイル名', () => {
  it('fala-backup-YYYYMMDD.json', () => {
    expect(backupFileName(new Date(2027, 1, 3))).toBe('fala-backup-20270203.json');
  });
});

describe('base64（録音）', () => {
  it('Blob → base64 → Blob で中身と種類が変わらない', async () => {
    const bytes = new Uint8Array(70_000).map((_, i) => i % 251);
    const b64 = await blobToBase64(new Blob([bytes], { type: 'audio/mp4' }));
    const back = base64ToBlob(b64, 'audio/mp4');
    expect(back.type).toBe('audio/mp4');
    expect(new Uint8Array(await back.arrayBuffer())).toEqual(bytes);
  });
});

describe('parseBackup（読み込み前の確認）', () => {
  it('JSONでなければ日本語のエラー', () => {
    expect(() => parseBackup('これはJSONではない')).toThrow(BackupError);
  });
  it('別アプリのJSONは受け付けない', () => {
    expect(() => parseBackup(JSON.stringify({ app: 'other', version: 1, stores: {} }))).toThrow(/Fala!/);
  });
  it('新しい版のバックアップは受け付けない', () => {
    expect(() => parseBackup(JSON.stringify({ app: 'fala', version: 99, stores: {} }))).toThrow(/更新/);
  });
  it('ストアが欠けていたら受け付けない', () => {
    expect(() =>
      parseBackup(JSON.stringify({ app: 'fala', version: 1, stores: { userPhrases: [] } })),
    ).toThrow(BackupError);
  });
});

describe('書き出し → 全部消える → 読み込み で元に戻る', () => {
  it('6つのストアがすべて戻る（録音を含める）', async () => {
    await put('userPhrases', {
      id: 'm1', ja: 'また来ます', pt: 'Volto logo.', ptSpoken: '', topic: '', createdAt: 1, status: 'translated',
    });
    await put('overrides', { phraseId: 'sc-meal-01', ja: 'いただきます', pt: 'Bom apetite!', ptSpoken: '', note: 'x' });
    await put('progress', { itemId: 'sc-meal-01', stage: 3, due: '2026-12-09', lastResult: 'good', correct: 3, wrong: 1 });
    await put('recordings', { itemId: 'sc-meal-01', createdAt: 5, blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mp4' }) });
    await put('dailyLogs', { date: '2026-12-02', seconds: 600, reviewed: 5, learned: 5, listeningCorrect: 4, listeningTotal: 6 });
    await put('settings', {
      key: 'app', speechRate: 0.6, targetDate: '2027-02-23', newPerDay: 5, familyNotes: 'メモ', lastBackupAt: null, spokenMode: true,
    });
    const before = await currentCounts();

    // 書き出し（JSON文字列にして、ファイルとして読み直すのと同じ経路を通す）
    const text = JSON.stringify(await buildBackup(true));

    // アプリを削除した状態を作る
    await restoreBackup({
      app: 'fala', version: 1, exportedAt: '', includesRecordings: false,
      stores: { userPhrases: [], overrides: [], progress: [], recordings: [], dailyLogs: [], settings: [] },
    });
    expect(Object.values(await currentCounts()).every((n) => n === 0)).toBe(true);

    // 読み込み
    const { backup, counts } = parseBackup(text);
    expect(counts).toEqual(before);
    await restoreBackup(backup);

    expect(await currentCounts()).toEqual(before);
    expect((await getOne('progress', 'sc-meal-01'))?.stage).toBe(3);
    expect((await getOne('settings', 'app'))?.familyNotes).toBe('メモ');
    const rec = (await getAll('recordings'))[0];
    expect(rec.blob.type).toBe('audio/mp4');
    expect(new Uint8Array(await rec.blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('録音を含めないと、録音は0件で書き出される', async () => {
    const b = await buildBackup(false);
    expect(b.includesRecordings).toBe(false);
    expect(b.stores.recordings).toHaveLength(0);
    expect(b.stores.progress.length).toBeGreaterThan(0);
  });
});
