// 自分の録音（1項目につき最新の1件だけ保存）
import { signal } from '@preact/signals';
import { getAll, getOne, put, remove } from './db';

/** 録音がある項目のID */
export const recordedIds = signal<Set<string>>(new Set());

export async function loadRecordings(): Promise<void> {
  const all = await getAll('recordings');
  recordedIds.value = new Set(all.map((r) => r.itemId));
}

export async function saveRecording(itemId: string, blob: Blob): Promise<void> {
  await put('recordings', { itemId, blob, createdAt: Date.now() });
  recordedIds.value = new Set([...recordedIds.value, itemId]);
}

export async function getRecording(itemId: string): Promise<Blob | undefined> {
  return (await getOne('recordings', itemId))?.blob;
}

export async function deleteRecording(itemId: string): Promise<void> {
  await remove('recordings', itemId);
  const next = new Set(recordedIds.value);
  next.delete(itemId);
  recordedIds.value = next;
}
