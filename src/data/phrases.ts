// 組み込み教材＋自分の編集（overrides）を合わせたフレーズ一覧。
import { computed, signal } from '@preact/signals';
import { getAll, put, remove, type Override } from '../lib/db';
import { loadContent, type Content } from './content';
import type { Phrase } from './types';

export const content = signal<Content | null>(null);
export const contentError = signal<string | null>(null);
export const overrides = signal<Map<string, Override>>(new Map());

/** 表示用：編集した分を上書きしたフレーズ。edited=true は自分で編集したもの */
export type ShownPhrase = Phrase & { edited: boolean; fromMemo?: boolean };

export const phrases = computed<ShownPhrase[]>(() => {
  const c = content.value;
  if (!c) return [];
  const ov = overrides.value;
  return c.phrases.map((p) => {
    const o = ov.get(p.id);
    if (!o) return { ...p, edited: false };
    return {
      ...p,
      ja: o.ja,
      pt: o.pt,
      ptSpoken: o.ptSpoken || undefined,
      note: o.note || undefined,
      edited: true,
    };
  });
});

export async function loadPhrases(): Promise<void> {
  try {
    const [c, ov] = await Promise.all([loadContent(), getAll('overrides')]);
    overrides.value = new Map(ov.map((o) => [o.phraseId, o]));
    content.value = c;
  } catch (e) {
    contentError.value = String(e);
  }
}

export interface PhraseEdit {
  ja: string;
  pt: string;
  ptSpoken: string;
  note: string;
}

/** 編集を保存。元の教材と同じ内容に戻ったら override を消す */
export async function saveEdit(id: string, edit: PhraseEdit): Promise<void> {
  const orig = content.value?.byId.get(id);
  if (!orig) return;
  const clean = {
    ja: edit.ja.trim(),
    pt: edit.pt.trim(),
    ptSpoken: edit.ptSpoken.trim(),
    note: edit.note.trim(),
  };
  const same =
    clean.ja === orig.ja &&
    clean.pt === orig.pt &&
    clean.ptSpoken === (orig.ptSpoken ?? '') &&
    clean.note === (orig.note ?? '');
  const next = new Map(overrides.value);
  if (same) {
    await remove('overrides', id);
    next.delete(id);
  } else {
    const o: Override = { phraseId: id, ...clean };
    await put('overrides', o);
    next.set(id, o);
  }
  overrides.value = next;
}

/** 編集を取り消して元の教材に戻す */
export async function resetEdit(id: string): Promise<void> {
  await remove('overrides', id);
  const next = new Map(overrides.value);
  next.delete(id);
  overrides.value = next;
}

/** 表示する形：話し言葉モードで ptSpoken があればそちら */
export function shownPt(p: Phrase, spoken: boolean): string {
  return spoken && p.ptSpoken ? p.ptSpoken : p.pt;
}
