import { useState } from 'preact/hooks';
import type { FunctionComponent } from 'preact';
import { BookIcon, CalendarIcon, HomeIcon, MemoIcon } from './Icons';
import { Home } from './screens/Home';
import { PhraseBook } from './screens/PhraseBook';
import { Session } from './session/Session';
import { Memo } from './screens/Memo';
import { Log } from './screens/Log';
import { Settings } from './screens/Settings';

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
  /** ホーム右上から開く設定（タブの外のページ） */
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** ホームの「すぐ書く」から来たときは入力欄にフォーカス */
  const [memoFocus, setMemoFocus] = useState(false);
  const go = (t: Tab) => {
    setMemoFocus(false);
    setSettingsOpen(false);
    setTab(t);
  };

  // 今日の10分は全画面（下のタブを出さない）
  if (inSession) return <Session onExit={() => setInSession(false)} />;

  return (
    <div class="app">
      {/* key でタブごとにスクロール位置をリセット */}
      <main class={`screen ${tab === 'book' && !settingsOpen ? 'flush-top' : ''}`} key={settingsOpen ? 'settings' : tab}>
        {settingsOpen && <Settings onBack={() => setSettingsOpen(false)} />}
        {!settingsOpen && tab === 'home' && (
          <Home
            onStart={() => setInSession(true)}
            onMemo={() => {
              setMemoFocus(true);
              setTab('memo');
            }}
            onSettings={() => setSettingsOpen(true)}
          />
        )}
        {!settingsOpen && tab === 'memo' && <Memo autoFocus={memoFocus} />}
        {!settingsOpen && tab === 'book' && <PhraseBook />}
        {!settingsOpen && tab === 'log' && <Log />}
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
