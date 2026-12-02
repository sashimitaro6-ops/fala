// 教材JSONの読み込み。Service Worker が事前キャッシュするのでオフラインでも読める。
import type { Dialogue, Phrase } from './types';

export interface Content {
  phrases: Phrase[];
  dialogues: Dialogue[];
  byId: Map<string, Phrase>;
}

let cache: Promise<Content> | null = null;

/** 起動中は1回だけ読み込んで使い回す */
export function loadContent(): Promise<Content> {
  cache ??= (async () => {
    const base = import.meta.env.BASE_URL;
    const [phrases, dialogues] = await Promise.all([
      fetchJson<Phrase[]>(`${base}data/phrases.json`),
      fetchJson<Dialogue[]>(`${base}data/dialogues.json`),
    ]);
    return { phrases, dialogues, byId: new Map(phrases.map((p) => [p.id, p])) };
  })();
  cache.catch(() => (cache = null)); // 失敗したら次回やり直せるように
  return cache;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json() as Promise<T>;
}

const BLANK_RE = /\{([^}]+)\}/;

/** 表示用：{…} の印を外した文 */
export function plainText(s: string): string {
  return s.replace(/\{([^}]+)\}/g, '$1');
}

/** 穴埋め表示用：{…} を ＿＿ にした文と答え */
export function splitBlank(s: string): { before: string; answer: string; after: string } | null {
  const m = BLANK_RE.exec(s);
  if (!m) return null;
  return { before: s.slice(0, m.index), answer: m[1], after: s.slice(m.index + m[0].length) };
}
