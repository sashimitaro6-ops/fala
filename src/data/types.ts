// 組み込み教材（public/data/*.json）の型。読み取り専用。

export type PhraseCategory = 'scene' | 'aizuchi' | 'family' | 'verb' | 'number';

export const CATEGORY_LABELS: Record<PhraseCategory, string> = {
  scene: '場面別',
  aizuchi: '相づち',
  family: '家族',
  verb: '動詞',
  number: '数字',
};

/** 場面別フレーズの話題 */
export type SceneTopic =
  | 'greetings' // 挨拶・自己紹介
  | 'meal' // 食事
  | 'family-gathering' // 家族の集まり
  | 'video-call' // ビデオ通話
  | 'feelings' // 気持ち・愛情
  | 'japan-life' // 日本の生活紹介
  | 'work-study' // 仕事・大学
  | 'shopping-travel'; // 買い物・移動

export type OtherTopic =
  | 'reaction' // 相づち：反応
  | 'clarify' // 相づち：聞き返し
  | 'filler' // 相づち：つなぎ言葉
  | 'relatives' // 家族：続柄
  | 'family-talk' // 家族：続柄を使った一言
  | 'verb'; // 動詞

export type Topic = SceneTopic | OtherTopic;

export const TOPIC_LABELS: Record<Topic, string> = {
  greetings: '挨拶・自己紹介',
  meal: '食事',
  'family-gathering': '家族の集まり',
  'video-call': 'ビデオ通話',
  feelings: '気持ち・愛情',
  'japan-life': '日本の生活紹介',
  'work-study': '仕事・大学',
  'shopping-travel': '買い物・移動',
  reaction: '反応',
  clarify: '聞き返し',
  filler: 'つなぎ言葉',
  relatives: '続柄',
  'family-talk': '家族の話',
  verb: '動詞',
};

export type Tense = 'present' | 'past' | 'future';
export type Person = 'eu' | 'você' | 'a gente' | 'eles';

export interface Phrase {
  id: string;
  category: PhraseCategory;
  topic: Topic;
  /** 日本語（これを見て声に出す） */
  ja: string;
  /** 教科書の形 */
  pt: string;
  /** 実際の話し言葉。教科書の形と違うときだけ */
  ptSpoken?: string;
  note?: string;
  /**
   * 動詞カード：pt / ptSpoken の中で {…} に囲まれた部分が穴埋めの答え。
   * choices は答えを含む4択（先頭が正解とは限らない）。
   */
  choices?: string[];
  /** 動詞カードのみ */
  verb?: string;
  tense?: Tense;
  person?: Person;
}

export interface DialogueTurn {
  /** 'eu' = 自分、それ以外は相手役（家族の名前は入れない）。表示名は src/data/dialogues.ts */
  speaker: string;
  pt: string;
  ja: string;
  /** 穴埋めにする語句（pt に含まれる文字列）。ミニ会話で自分が埋める */
  blank?: string;
}

export interface Dialogue {
  id: string;
  topic: SceneTopic;
  title: string;
  turns: DialogueTurn[];
}
