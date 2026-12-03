// フレーズ帳：分類・検索・一覧。カードを押すと詳細（音声・速度・話し言葉・編集）
import { useMemo, useState } from 'preact/hooks';
import { phrases, shownPt, type ShownPhrase } from '../data/phrases';
import { CATEGORY_LABELS, TOPIC_LABELS, type PhraseCategory } from '../data/types';
import { settings, updateSettings } from '../lib/settings';
import { hasPtVoice, speak, speakingId } from '../lib/speech';
import { normalize } from '../lib/text';
import { expandQuery, matchesAny } from '../lib/searchAliases';
import { CloseIcon, SearchIcon, SpeakerIcon, StopIcon } from '../Icons';
import { PtText, speakable } from '../components/PtText';
import { PhraseSheet } from '../components/PhraseSheet';
import { VoiceNotice } from '../components/VoiceNotice';
import { numberToPt } from '../lib/ptNumbers';
import { addMemo, memoAsPhrase, memos } from '../data/memos';

const CATEGORIES: PhraseCategory[] = ['scene', 'aizuchi', 'family', 'verb', 'number'];
const VERB_LABEL: Record<string, string> = { present: '現在', past: '過去', future: '未来' };

export function PhraseBook({ onNumbers, onDialogues }: { onNumbers: () => void; onDialogues: () => void }) {
  const [category, setCategory] = useState<PhraseCategory>('scene');
  const [sub, setSub] = useState<string | null>(null); // 話題（動詞は動詞名）
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  const all = phrases.value;
  const spoken = settings.value.spokenMode;
  const q = normalize(query.trim());

  const counts = useMemo(() => {
    const m = new Map<PhraseCategory, number>();
    for (const p of all) m.set(p.category, (m.get(p.category) ?? 0) + 1);
    return m;
  }, [all]);

  const inCategory = useMemo(() => all.filter((p) => p.category === category), [all, category]);
  const subKey = (p: ShownPhrase) => (p.category === 'verb' ? p.verb! : p.topic);
  const subs = useMemo(() => [...new Set(inCategory.map(subKey))], [inCategory]);

  // 検索中は全分類から探す
  const list = useMemo(() => {
    if (q) {
      // 自分で訳したメモも探す（先頭に出す）
      const mine = memos.value.filter((m) => m.status === 'translated').map(memoAsPhrase);
      // 表記ゆれ・言い換え（美味しい／おいしい、電話→ビデオ通話）と、話題名（食事・ビデオ通話など）でも探す
      const terms = expandQuery(query);
      return [...mine, ...all].filter((p) =>
        matchesAny(
          [p.ja, p.pt, p.ptSpoken ?? '', p.note ?? '', TOPIC_LABELS[p.topic as keyof typeof TOPIC_LABELS] ?? ''],
          terms,
        ),
      );
    }
    return sub ? inCategory.filter((p) => subKey(p) === sub) : inCategory;
  }, [all, inCategory, sub, q, memos.value]);

  const open = openId ? all.find((p) => p.id === openId) : undefined;

  return (
    <div class="book">
      <div class="book-head">
        <div class="title-row">
          <h1 class="screen-title">フレーズ帳</h1>
          {/* ミニ会話はここから（分類チップの端だと画面外で見えないため） */}
          <button class="btn-secondary add-btn" onClick={onDialogues}>
            ミニ会話 →
          </button>
        </div>
        <div class="search">
          <SearchIcon width="20" height="20" />
          <input
            type="search"
            placeholder="日本語・ポルトガル語で検索"
            value={query}
            onInput={(e) => setQuery(e.currentTarget.value)}
            enterKeyHint="search"
            autocomplete="off"
            autocorrect="off"
            spellcheck={false}
          />
          {query && (
            <button class="icon-btn" aria-label="検索をクリア" onClick={() => setQuery('')}>
              <CloseIcon width="20" height="20" />
            </button>
          )}
        </div>
        {!q && (
          <>
            <div class="chips" role="tablist" aria-label="分類">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  role="tab"
                  aria-selected={c === category}
                  class={`chip-btn ${c === category ? 'on' : ''}`}
                  onClick={() => {
                    setCategory(c);
                    setSub(null);
                  }}
                >
                  {CATEGORY_LABELS[c]}
                  {c !== 'number' && <span class="n">{counts.get(c) ?? 0}</span>}
                </button>
              ))}

            </div>
            {subs.length > 1 && (
              <div class="chips small" aria-label="話題">
                <button class={`chip-btn ${sub === null ? 'on' : ''}`} onClick={() => setSub(null)}>
                  すべて
                </button>
                {subs.map((s) => (
                  <button key={s} class={`chip-btn ${sub === s ? 'on' : ''}`} onClick={() => setSub(s)}>
                    {category === 'verb' ? s : TOPIC_LABELS[s as keyof typeof TOPIC_LABELS]}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {!(category === 'number' && !q) && (
      <label class="switch-row">
        <span>
          話し言葉で表示
          <small>a gente・tá・cê など、実際の言い方</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          class="switch"
          checked={spoken}
          onChange={(e) => updateSettings({ spokenMode: e.currentTarget.checked })}
        />
      </label>
      )}

      {hasPtVoice.value === false && <VoiceNotice />}

      {q && <p class="result-count">{list.length}件見つかりました</p>}

      {category === 'number' && !q ? (
        <NumberGuide onStart={onNumbers} />
      ) : list.length === 0 ? (
        <div class="card empty">
          <p>見つかりませんでした。</p>
          <p class="sub">アクセント記号なし（voce など）でも探せます。</p>
          {/[\u3040-\u30ff\u4e00-\u9fff]/.test(query) && (
            <>
              <button
                class="btn-secondary"
                style={{ marginTop: 12 }}
                disabled={added === query.trim()}
                onClick={async () => {
                  await addMemo(query.trim(), '');
                  setAdded(query.trim());
                }}
              >
                {added === query.trim() ? '✓ メモに追加しました' : `「${query.trim()}」を言えなかったメモに追加`}
              </button>
              {added === query.trim() && <p class="sub">メモタブでポルトガル語を付けると、復習に入ります。</p>}
            </>
          )}
        </div>
      ) : (
        <ul class="phrase-list">
          {list.map((p) => {
            const text = shownPt(p, spoken);
            const playing = speakingId.value === p.id;
            return (
              <li key={p.id} class="phrase-row">
                <button
                  class="row-main"
                  onClick={() => !p.fromMemo && setOpenId(p.id)}
                  aria-disabled={p.fromMemo ? 'true' : undefined}
                >
                  <span class="ja">{p.ja}</span>
                  <span class="pt">
                    <PtText text={text} />
                  </span>
                  <span class="row-tags">
                    {spoken && p.ptSpoken && <span class="chip">話し言葉</span>}
                    {p.category === 'verb' && (
                      <span class="tag">
                        {p.verb}・{VERB_LABEL[p.tense!]}・{p.person}
                      </span>
                    )}
                    {p.edited && <span class="tag">編集済み</span>}
                    {p.fromMemo && <span class="tag">自分のメモ（編集はメモタブで）</span>}
                  </span>
                </button>
                <button
                  class={`play ${playing ? 'on' : ''}`}
                  aria-label={playing ? '止める' : '読み上げる'}
                  onClick={() => speak(p.id, speakable(text), settings.value.speechRate)}
                >
                  {playing ? <StopIcon /> : <SpeakerIcon />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {open && <PhraseSheet phrase={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/** 「数字」タブ：聞き取り練習への入口と、数の読み方の早見表 */
const NUMBER_TABLE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 30, 40, 50, 60, 70, 80, 90, 100, 101, 200, 300, 500, 1000, 2000];

/** 女性形になる数の例 */
const FEM_EXAMPLE: Record<number, string> = {
  1: 'uma hora',
  2: 'duas horas',
  21: 'vinte e uma pessoas',
  200: 'duzentas pessoas',
  300: 'trezentas páginas',
  500: 'quinhentas pessoas',
};

function NumberGuide({ onStart }: { onStart: () => void }) {
  return (
    <>
      <button class="btn-primary wide" onClick={onStart}>
        聞き取りを練習する
      </button>
      <p class="hint">数字・時刻・値段を、アプリがその場で作って読み上げます</p>
      <h2 class="section-title">数の読み方</h2>
      <ul class="phrase-list">
        {NUMBER_TABLE.map((n) => {
          const id = `num-table-${n}`;
          const word = numberToPt(n);
          return (
            <li key={n} class="phrase-row">
              <div class="row-main num-row">
                <span class="num-digit">{n}</span>
                <span class="pt">{word}</span>
                {FEM_EXAMPLE[n] && (
                  <span class="ja">
                    女性名詞の前では {numberToPt(n, 'f')}（例：{FEM_EXAMPLE[n]}）
                  </span>
                )}
              </div>
              <button
                class={`play ${speakingId.value === id ? 'on' : ''}`}
                aria-label="読み上げる"
                onClick={() => speak(id, word, settings.value.speechRate)}
              >
                <SpeakerIcon />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
