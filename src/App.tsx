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
import { DialogueList, DialoguePlayer } from './screens/Dialogues';
import { Numbers } from './screens/Numbers';

type Tab = 'home' | 'memo' | 'book' | 'log';
const TABS: { id: Tab; label: string; Icon: FunctionComponent<{ filled?: boolean }> }[] = [
  { id: 'home', label: 'ホーム', Icon: HomeIcon },
  { id: 'memo', label: 'メモ', Icon: MemoIcon },
  { id: 'book', label: 'フレーズ帳', Icon: BookIcon },
  { id: 'log', label: '記録', Icon: CalendarIcon },
];

export function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [inSession, setInSession] = useState(false);
  /** タブの外のページ（ホームから開く） */
  const [page, setPage] = useState<null | 'settings' | 'dialogues'>(null);
  const pageOpen = page !== null;
  const openSettings = () => setPage('settings');
  /** 全画面（下のタブなし） */
  const [prepOpen, setPrepOpen] = useState(false);
  const [numbersOpen, setNumbersOpen] = useState(false);
  const [dialogueId, setDialogueId] = useState<string | null>(null);
  /** ホームの「すぐ書く」から来たときは入力欄にフォーカス */
  const [memoFocus, setMemoFocus] = useState(false);
  const go = (t: Tab) => {
    setMemoFocus(false);
    setPage(null);
    setTab(t);
  };

  // 今日の10分は全画面（下のタブを出さない）
  if (inSession) return <Session onExit={() => setInSession(false)} />;
  if (dialogueId) return <DialoguePlayer id={dialogueId} onClose={() => setDialogueId(null)} />;
  if (numbersOpen) return <Numbers onBack={() => setNumbersOpen(false)} />;
  if (prepOpen) return <Prep onBack={() => setPrepOpen(false)} onDialogue={(id) => setDialogueId(id)} />;

  return (
    <div class="app">
      {/* key でタブごとにスクロール位置をリセット */}
      <main class={`screen ${tab === 'book' && !pageOpen ? 'flush-top' : ''}`} key={page ?? tab}>
        {page === 'settings' && <Settings onBack={() => setPage(null)} />}
        {page === 'dialogues' && <DialogueList onBack={() => setPage(null)} onOpen={(id) => setDialogueId(id)} />}
        {!pageOpen && tab === 'home' && (
          <Home
            onStart={() => setInSession(true)}
            onMemo={() => {
              setMemoFocus(true);
              setTab('memo');
            }}
            onSettings={openSettings}
            onPrep={() => setPrepOpen(true)}
            onDialogues={() => setPage('dialogues')}
            onNumbers={() => setNumbersOpen(true)}
          />
        )}
        {!pageOpen && tab === 'memo' && <Memo autoFocus={memoFocus} />}
        {!pageOpen && tab === 'book' && <PhraseBook onNumbers={() => setNumbersOpen(true)} />}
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
