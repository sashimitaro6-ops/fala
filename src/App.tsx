import { useState } from 'preact/hooks';
import type { FunctionComponent } from 'preact';
import { BookIcon, CalendarIcon, HomeIcon, MemoIcon } from './Icons';
import { Home } from './screens/Home';
import { PhraseBook } from './screens/PhraseBook';
import { Session } from './session/Session';
import { Memo } from './screens/Memo';
import { Log } from './screens/Log';
import { Settings } from './screens/Settings';
import { Prep } from './screens/Prep';
import type { PrepTopic } from './session/prep';
import { DialogueList, DialoguePlayer } from './screens/Dialogues';
import { Numbers } from './screens/Numbers';
import { dataReady, loadError } from './lib/appState';
import { Logo } from './components/Logo';
import { closeLayer, openLayer } from './lib/nav';

type Tab = 'home' | 'memo' | 'book' | 'log';
const TABS: { id: Tab; label: string; Icon: FunctionComponent<{ filled?: boolean }> }[] = [
  { id: 'home', label: 'ホーム', Icon: HomeIcon },
  { id: 'memo', label: 'メモ', Icon: MemoIcon },
  { id: 'book', label: 'フレーズ帳', Icon: BookIcon },
  { id: 'log', label: '記録', Icon: CalendarIcon },
];

export function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [inSession, setInSession] = useState<false | 'normal' | 'retry'>(false);
  /** タブの外のページ（ホームから開く） */
  const [page, setPage] = useState<null | 'settings' | 'dialogues'>(null);
  const pageOpen = page !== null;
  const openSettings = () => openLayer(() => setPage('settings'), () => setPage(null));
  /** 全画面（下のタブなし） */
  const [prepOpen, setPrepOpen] = useState(false);
  const [prepTopic, setPrepTopic] = useState<PrepTopic | null>(null);
  const [numbersOpen, setNumbersOpen] = useState(false);
  const [dialogueId, setDialogueId] = useState<string | null>(null);
  const go = (t: Tab) => {
    if (page) closeLayer(); // タブを移るときは、開いているページを履歴ごと閉じる
    setTab(t);
  };

  if (loadError.value) {
    return (
      <div class="app">
        <main class="screen">
          <Logo />
          <div class="card notice" role="alert" style={{ marginTop: 24 }}>
            <p class="notice-title">データを読み込めませんでした</p>
            <p>{loadError.value}</p>
          </div>
          <button class="btn-primary wide" style={{ marginTop: 16 }} onClick={() => location.reload()}>
            もう一度読み込む
          </button>
        </main>
      </div>
    );
  }
  if (!dataReady.value) {
    return (
      <div class="app loading" aria-busy="true">
        <Logo />
        <p>読み込み中…</p>
      </div>
    );
  }

  // 今日の10分は全画面（下のタブを出さない）
  if (inSession) return <Session mode={inSession} onExit={() => setInSession(false)} />;
  const openDialogue = (id: string) => openLayer(() => setDialogueId(id), () => setDialogueId(null));
  if (dialogueId) return <DialoguePlayer id={dialogueId} onClose={closeLayer} />;
  if (numbersOpen) return <Numbers onBack={closeLayer} />;
  if (prepOpen)
    return <Prep onBack={closeLayer} onDialogue={openDialogue} topic={prepTopic} setTopic={setPrepTopic} />;

  return (
    <div class="app">
      {/* key でタブごとにスクロール位置をリセット */}
      <main class={`screen ${tab === 'book' && !pageOpen ? 'flush-top' : ''}`} key={page ?? tab}>
        {page === 'settings' && <Settings onBack={closeLayer} />}
        {page === 'dialogues' && <DialogueList onBack={closeLayer} onOpen={openDialogue} />}
        {!pageOpen && tab === 'home' && (
          <Home
            onStart={() => setInSession('normal')}
            onRetry={() => setInSession('retry')}
            onMemoTab={() => setTab('memo')}
            onSettings={openSettings}
            onPrep={() => openLayer(() => setPrepOpen(true), () => setPrepOpen(false))}
          />
        )}
        {!pageOpen && tab === 'memo' && <Memo />}
        {!pageOpen && tab === 'book' && <PhraseBook
            onNumbers={() => openLayer(() => setNumbersOpen(true), () => setNumbersOpen(false))}
            onDialogues={() => openLayer(() => setPage('dialogues'), () => setPage(null))}
          />}
        {!pageOpen && tab === 'log' && <Log />}
      </main>

      <nav class="tabbar">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            class={tab === id ? 'active' : ''}
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => go(id)}
          >
            <Icon filled={tab === id} />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
