import { useEffect, useState } from 'react';
import { API_BASE } from '../utils/session';

export type WikiPage = { id: string; title: string; type: string; fileName: string };
type WikiIndex = { pages: WikiPage[] };

function markdownToHtml(markdown: string) {
  let html = markdown.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  html = html.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');

  const newspaperHeader = /^(?:(?:🗞|📆|📰|🖊)\s+[^\r\n]+\r?\n?){2,5}/.exec(html);
  if (newspaperHeader) {
    const headerLines = newspaperHeader[0].trim().split(/\r?\n/).map(line => {
      const icon = line.slice(0, 2);
      const text = line.slice(2).trim()
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/_(.*?)_/g, '<em>$1</em>');
      return `<div class="wiki-newspaper-header__line"><span>${icon}</span><span>${text}</span></div>`;
    }).join('');
    html = `<div class="wiki-newspaper-header">${headerLines}</div>${html.slice(newspaperHeader[0].length)}`;
  }

  html = html.replace(/```([\s\S]*?)```/g, (_match, code) => `<pre><code>${code}</code></pre>`);
  html = html.replace(/^### (.*)$/gm, '<h3>$1</h3>').replace(/^## (.*)$/gm, '<h2>$1</h2>').replace(/^# (.*)$/gm, '<h1>$1</h1>');
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>');
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img class="wiki-markdown-image" src="$2" alt="$1" loading="lazy" />');
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  html = html.replace(/^>\s?(.*)$/gm, '<blockquote>$1</blockquote>');
  html = html.replace(/^[\-*] (.*)$/gm, '<li>$1</li>').replace(/(<li>[\s\S]*?<\/li>)(?![\s\S]*?<li>)/g, '<ul>$1</ul>');
  return html.split(/\r?\n\r?\n/).map(block => /^<(h|ul|pre|blockquote|li|div class="wiki-newspaper-header")/.test(block.trim()) ? block : `<p>${block}</p>`).join('');
}

function WikiSkeleton() {
  return <div className="wiki-skeleton" aria-label="Загрузка wiki">
    <div className="wiki-skeleton__notice" />
    <div className="wiki-skeleton__tabs"><span /><span /><span /><span /></div>
    <div className="wiki-skeleton__links"><span /><span /><span /><span /><span /></div>
    <div className="wiki-skeleton__rule" />
    <div className="wiki-skeleton__title" />
    <div className="wiki-skeleton__paragraph" /><div className="wiki-skeleton__paragraph short" />
    <div className="wiki-skeleton__paragraph" /><div className="wiki-skeleton__paragraph medium" />
  </div>;
}

export default function LoreWiki({ canEdit = false, onEdit }: { canEdit?: boolean; onEdit?: (page: WikiPage | null) => void }) {
  const [catalog, setCatalog] = useState<WikiIndex | null>(null);
  const [activeType, setActiveType] = useState('character');
  const [activePage, setActivePage] = useState<WikiPage | null>(null);
  const [contentHtml, setContentHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const openPage = (page: WikiPage) => {
    setActivePage(page);
    setContentHtml(null);
    setError('');
    fetch(`${API_BASE}/get-lore/wiki/${encodeURIComponent(page.type)}/${encodeURIComponent(page.fileName)}`)
      .then(response => response.ok ? response.text() : Promise.reject(new Error(`S3 returned ${response.status}`)))
      .then(markdown => setContentHtml(markdownToHtml(markdown)))
      .catch(loadError => setError(`Не удалось загрузить страницу: ${loadError.message}`));
  };

  useEffect(() => {
    fetch(`${API_BASE}/get-lore/wiki`)
      .then(response => response.ok ? response.json() : Promise.reject(new Error('wiki unavailable')))
      .then((data: WikiIndex) => {
        setCatalog(data);
        const first = data.pages.find(page => page.type === 'home') || data.pages.find(page => page.type === activeType) || data.pages[0];
        if (first) setActiveType(first.type);
      })
      .catch(loadError => { setCatalog({ pages: [] }); setError(`Не удалось загрузить wiki из S3: ${loadError.message}`); })
      .finally(() => setLoading(false));
  }, []);

  const typeOrder = ['home', 'character', 'city', 'building', 'clipping', 'timeline'];
  const availableTypes = [...new Set(catalog?.pages.map(page => page.type) || [])];
  const types = [
    ...typeOrder.filter(type => availableTypes.includes(type)),
    ...availableTypes.filter(type => !typeOrder.includes(type)),
  ];
  const pages = catalog?.pages.filter(page => page.type === activeType) || [];

  useEffect(() => {
    if (!activePage && pages[0]) openPage(pages[0]);
  }, [activeType, catalog]);

  const typeLabel: Record<string, string> = {
    home: 'Главная',
    character: 'Персонажи',
    city: 'Места и города',
    building: 'Здания',
    clipping: 'Вырезки',
    timeline: 'Хронология',
  };
  const typeIcon: Record<string, string> = {
    home: '⌂',
    clipping: '▤',
    timeline: '◷',
  };

  if (loading) return <div className="wiki-root"><WikiSkeleton /></div>;

  return <div className="wiki-root">
    <div className="wiki-info">Лор в процессе обновления.</div>
    {error && <div className="wiki-error">{error}</div>}
    <div className="wiki-topbar">
      <div className="wiki-tabs">
        {types.map(type => <button key={type} className={`wiki-tab ${activeType === type ? 'active' : ''}`} title={typeLabel[type] || type} aria-label={typeLabel[type] || type} onClick={() => { setActiveType(type); setActivePage(null); setContentHtml(null); }}>{typeIcon[type] ? <span className="wiki-tab__icon" aria-hidden="true">{typeIcon[type]}</span> : typeLabel[type] || type}</button>)}
      </div>
      <div className="wiki-inline-list">
        {pages.map(page => <button key={page.id} className="wiki-link" onClick={() => openPage(page)}>{page.title}</button>)}
      </div>
    </div>
    <hr className="wiki-sep" />
    <main className="wiki-content">
      <div className="wiki-title-row">
        {activePage && <h3 className="wiki-title">{activePage.title}</h3>}
        {canEdit && <button className="wiki-edit-button" onClick={() => onEdit?.(activePage)}>Редактировать</button>}
      </div>
      {contentHtml ? <div className={`wiki-article${activeType === 'clipping' ? ' wiki-article--newspaper' : ''}`} dangerouslySetInnerHTML={{ __html: contentHtml }} /> : <div className="wiki-empty">{error ? 'Страница недоступна' : 'Загрузка страницы...'}</div>}
    </main>
  </div>;
}
