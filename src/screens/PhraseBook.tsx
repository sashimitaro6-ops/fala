// フレーズ帳：分類・検索・一覧。カードを押すと詳細（音声・速度・話し言葉・編集）
import { useMemo, useState } from 'preact/hooks';
import { phrases, shownPt, type ShownPhrase } from '../data/phrases';
import { CATEGORY_LABELS, TOPIC_LABELS, type PhraseCategory } from '../data/types';
import { settings, updateSettings } from '../lib/settings';
import { hasPtVoice, speak, speakingId } from '../lib/speech';
import { normalize } from '../lib/text';
import { CloseIcon, SearchIcon, SpeakerIcon, StopIcon } from '../Icons';
import { PtText, speakable } from '../components/PtText';
import { PhraseSheet } from '../components/PhraseSheet';
import { VoiceNotice } from '../components/VoiceNotice';

const CATEGORIES: PhraseCategory[] = ['scene', 'aizuchi', 'family', 'verb', 'number'];
const VERB_LABEL: Record<string, string> = { present: '現在', past: '過去', future: '未来' };

export function PhraseBook() {
  const [category, setCategory] = useState<PhraseCategory>('scene');
  const [sub, setSub] = useState<string | null>(null); // 話題（動詞は動詞名）
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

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
      return all.filter((p) =>
        [p.ja, p.pt, p.ptSpoken ?? '', p.note ?? ''].some((s) => normalize(s).includes(q)),
      );
    }
    return sub ? inCategory.filter((p) => subKey(p) === sub) : inCategory;
  }, [all, inCategory, sub, q]);

  const open = openId ? all.find((p) => p.id === openId) : undefined;

  return (
    <div class="book">
      <div class="book-head">
        <h1 class="screen-title">フレーズ帳</h1>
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
                  <span class="n">{counts.get(c) ?? 0}</span>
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

      {hasPtVoice.value === false && <VoiceNotice />}

      {q && <p class="result-count">{list.length}件見つかりました</p>}

      {category === 'number' && !q ? (
        <div class="card empty">
          <p>数字・時刻・値段は第3段階で追加します。</p>
          <p class="sub">アプリがその場で数字を作って読み上げ、聞き取って入力する練習です。</p>
        </div>
      ) : list.length === 0 ? (
        <div class="card empty">
          <p>見つかりませんでした。</p>
          <p class="sub">アクセント記号なし（voce など）でも探せます。</p>
        </div>
      ) : (
        <ul class="phrase-list">
          {list.map((p) => {
            const text = shownPt(p, spoken);
            const playing = speakingId.value === p.id;
            return (
              <li key={p.id} class="phrase-row">
                <button class="row-main" onClick={() => setOpenId(p.id)}>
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
