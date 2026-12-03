// IndexedDB（端末内保存）。SPEC.md「データ」の6つのストアを最初から全部作っておく。
// 依存ライブラリなしの薄いラッパー。

export type ItemResult = 'good' | 'unsure' | 'bad';

export interface UserPhrase {
  id: string;
  ja: string;
  pt: string;
  ptSpoken: string;
  topic: string;
  createdAt: number;
  status: 'untranslated' | 'translated';
}

/** 組み込みフレーズを編集した分だけ保存する。教材を更新しても残る */
export interface Override {
  phraseId: string;
  ja: string;
  pt: string;
  ptSpoken: string;
  note: string;
}

export interface Progress {
  itemId: string;
  stage: number;
  due: string; // YYYY-MM-DD
  lastResult: ItemResult;
  correct: number;
  wrong: number;
  /** 最後に評価した日（YYYY-MM-DD）。同じ日の再挑戦で段階を上げないために使う。古い記録にはない */
  lastRatedOn?: string;
  /** 最後に「言えなかった・不正解」だった日。その日に1度でも間違えたかを見る（出し直しで正解しても残る） */
  lastWrongOn?: string;
}

export interface Recording {
  itemId: string;
  blob: Blob;
  createdAt: number;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  seconds: number;
  reviewed: number;
  learned: number;
  listeningCorrect: number;
  listeningTotal: number;
  /** その日に「今日の10分」を最後まで（または10分の時間切れまで）やった回数。古い記録にはない */
  completed?: number;
}

export type SpeechRate = 0.6 | 0.8 | 1.0;

export interface Settings {
  speechRate: SpeechRate;
  targetDate: string;
  newPerDay: number;
  familyNotes: string;
  lastBackupAt: number | null;
  /** 話し言葉モード（ptSpoken があるものは話し言葉で表示） */
  spokenMode: boolean;
  /** ミニ会話で日本語訳を表示するか */
  dialogueJa?: boolean;
}

interface Stores {
  userPhrases: UserPhrase;
  overrides: Override;
  progress: Progress;
  recordings: Recording;
  dailyLogs: DailyLog;
  settings: Settings & { key: 'app' };
}
export type StoreName = keyof Stores;

const KEYS: Record<StoreName, string> = {
  userPhrases: 'id',
  overrides: 'phraseId',
  progress: 'itemId',
  recordings: 'itemId',
  dailyLogs: 'date',
  settings: 'key',
};

const DB_NAME = 'fala';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [name, keyPath] of Object.entries(KEYS)) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name: StoreName, mode: IDBTransactionMode) {
  const db = await openDB();
  return db.transaction(name, mode).objectStore(name);
}

export async function getOne<N extends StoreName>(name: N, key: string): Promise<Stores[N] | undefined> {
  return wrap((await store(name, 'readonly')).get(key));
}

export async function getAll<N extends StoreName>(name: N): Promise<Stores[N][]> {
  return wrap((await store(name, 'readonly')).getAll());
}

export async function put<N extends StoreName>(name: N, value: Stores[N]): Promise<void> {
  await wrap((await store(name, 'readwrite')).put(value));
}

export async function remove(name: StoreName, key: string): Promise<void> {
  await wrap((await store(name, 'readwrite')).delete(key));
}

/** すべてのストアの中身を、1つのトランザクションでまとめて置き換える（バックアップの読み込み用） */
export async function replaceAll(data: { [N in StoreName]: Stores[N][] }): Promise<void> {
  const db = await openDB();
  const names = Object.keys(KEYS) as StoreName[];
  const tx = db.transaction(names, 'readwrite');
  for (const name of names) {
    const s = tx.objectStore(name);
    s.clear();
    for (const v of data[name]) s.put(v);
  }
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('読み込みが中断されました'));
  });
}

export type { Stores };
