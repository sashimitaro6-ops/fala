// 設定。signal で持ち、変更すると IndexedDB に保存する。
import { signal } from '@preact/signals';
import { getOne, put, type Settings } from './db';

export const DEFAULT_SETTINGS: Settings = {
  speechRate: 0.8,
  targetDate: '2027-02-23',
  newPerDay: 5,
  familyNotes: '',
  lastBackupAt: null,
  spokenMode: true,
};

export const settings = signal<Settings>(DEFAULT_SETTINGS);

export async function loadSettings(): Promise<void> {
  const saved = await getOne('settings', 'app');
  if (saved) {
    const { key: _key, ...rest } = saved;
    settings.value = { ...DEFAULT_SETTINGS, ...rest };
  }
}

export function updateSettings(patch: Partial<Settings>): void {
  settings.value = { ...settings.value, ...patch };
  put('settings', { key: 'app', ...settings.value }).catch((e) => console.error('設定の保存に失敗', e));
}
