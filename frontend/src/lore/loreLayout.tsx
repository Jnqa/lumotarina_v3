import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import LoreWiki from './loreWiki';
import EReader from './eReader';
import LoreEditor from './LoreEditor';
import WikiEditor from './WikiEditor';
import type { WikiPage } from './loreWiki';
import './loreLayout.css';
import Chronicle from './Chronicle';

const API_BASE = (() => {
  const runtime = (window as Window & { __RUNTIME__?: { VITE_API_BASE?: string } }).__RUNTIME__;
  return runtime?.VITE_API_BASE || import.meta.env?.VITE_API_BASE || 'http://localhost:3111';
})();

export type Theme = 'light' | 'dark';

interface LoreLayoutProps {
  initialBookId?: string;
}

export default function LoreLayout({ initialBookId }: LoreLayoutProps) {
  const [search, setSearch] = useSearchParams();
  const [tab, setTab] = useState<'world' | 'wiki' | 'stories' | 'editor' | 'wiki-editor'>(initialBookId ? 'stories' : 'world');
  const wikiType = search.get('wikiType');
  const wikiFile = search.get('wikiPage');
  const showWiki = search.get('tab') === 'wiki' || !!(wikiType && wikiFile);
  const activeTab = showWiki && tab !== 'wiki-editor' ? 'wiki' : tab;
  function setActiveTab(next: typeof tab) {
    setTab(next);
    if (showWiki && next !== 'wiki' && next !== 'wiki-editor') {
      setSearch(current => {
        const params = new URLSearchParams(current);
        params.delete('tab');
        params.delete('wikiType');
        params.delete('wikiPage');
        return params;
      }, { replace: true });
    }
  }
  const [theme, setTheme] = useState<Theme>('dark');
  const [bookOpen, setBookOpen] = useState(!!initialBookId);
  const [editorAllowed, setEditorAllowed] = useState(false);
  const [wikiPage, setWikiPage] = useState<WikiPage | null>(null);

  // Синхронизируем data-theme с <html> — CSS-переменные подхватят
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    fetch(`${API_BASE}/lore-editor/access`, { credentials: 'include' })
      .then(response => response.ok && setEditorAllowed(true))
      .catch(() => setEditorAllowed(false));
  }, []);

  const toggleTheme = () => setTheme(t => t === 'dark' ? 'light' : 'dark');

  return (
    <div className="lore-layout" data-theme={theme}>
      {!bookOpen && (
        <div className="lore-layout__header">
          <button aria-label="Назад" className="lore-layout__back" onClick={() => window.history.back()}>
            ←
          </button>

          <div className="lore-layout__tabs">
            <button
              className={`lore-layout__tab ${activeTab === 'world' ? 'active' : ''}`}
              onClick={() => setActiveTab('world')}
            >
              Мир
            </button>
            <button
              className={`lore-layout__tab ${activeTab === 'wiki' ? 'active' : ''}`}
              onClick={() => setActiveTab('wiki')}
            >
              Вики
            </button>
            <button
              className={`lore-layout__tab ${activeTab === 'stories' ? 'active' : ''}`}
              onClick={() => setActiveTab('stories')}
            >
              Истории
            </button>
            {editorAllowed && <button
              className={`lore-layout__tab ${activeTab === 'editor' ? 'active' : ''}`}
              onClick={() => setActiveTab('editor')}
            >
              Редактор
            </button>}
          </div>

          {/* Переключатель темы — в хедере лейаута */}
          <button
            className="lore-layout__theme-toggle"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
          >
            <span className={`lore-layout__theme-knob ${theme === 'dark' ? 'dark' : ''}`}>
              {theme === 'dark' ? '☾' : '☀'}
            </span>
          </button>
        </div>
      )}

      <div className="lore-layout__content">
        {activeTab === 'world' && <Chronicle />}
        {activeTab === 'wiki' && <LoreWiki key={`${wikiType ?? ''}/${wikiFile ?? ''}`}
          requested={wikiType && wikiFile ? { type: wikiType, fileName: wikiFile } : null}
          canEdit={editorAllowed} onEdit={page => { setWikiPage(page); setActiveTab('wiki-editor'); }} />}
        {activeTab === 'stories' && (
          <EReader theme={theme} onBookOpen={setBookOpen} onThemeToggle={toggleTheme} initialBookId={initialBookId} />
        )}
        {activeTab === 'editor' && editorAllowed && <LoreEditor />}
        {activeTab === 'wiki-editor' && editorAllowed && <WikiEditor onClose={() => setActiveTab('wiki')} initialPage={wikiPage} />}
      </div>
    </div>
  );
}
