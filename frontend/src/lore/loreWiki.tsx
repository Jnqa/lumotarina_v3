import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { mapUrl, readAtlas, readWikiCatalog, readWikiPage, wikiKey, worlds } from './atlas';
import type { Mark, WikiPage, WikiRef } from './atlas';

export type { WikiPage } from './atlas';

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
  html = html.replace(/^[*-] (.*)$/gm, '<li>$1</li>').replace(/(<li>[\s\S]*?<\/li>)(?![\s\S]*?<li>)/g, '<ul>$1</ul>');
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

function WikiArticle({ page }: { page: WikiPage }) {
  const [contentHtml, setContentHtml] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    readWikiPage(page, controller.signal)
      .then(markdown => setContentHtml(markdownToHtml(markdown)))
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [page]);
  if (!contentHtml) return <div className="wiki-empty">{error ? 'Страница недоступна' : 'Загрузка страницы…'}</div>;
  return <div className={`wiki-article${page.type === 'clipping' ? ' wiki-article--newspaper' : ''}`} dangerouslySetInnerHTML={{ __html: contentHtml }} />;
}

export default function LoreWiki({ canEdit = false, onEdit, requested }: {
  canEdit?: boolean; onEdit?: (page: WikiPage | null) => void; requested?: WikiRef | null;
}) {
  const [catalog, setCatalog] = useState<WikiPage[] | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [chosenPage, setChosenPage] = useState<WikiPage | null>(null);
  const [catalogError, setCatalogError] = useState(false);
  const [linkedMarks, setLinkedMarks] = useState<Mark[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    readWikiCatalog(controller.signal).then(setCatalog)
      .catch(() => { if (!controller.signal.aborted) setCatalogError(true); });
    readAtlas(controller.signal).then(atlas => setLinkedMarks(atlas.marks.filter(mark => mark.wiki)))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const requestedPage = requested && catalog?.find(page => wikiKey(page) === wikiKey(requested));
  const activeType = type ?? requestedPage?.type
    ?? (catalog?.find(page => page.type === 'home') || catalog?.find(page => page.type === 'character') || catalog?.[0])?.type;
  const typeOrder = ['home', 'character', 'city', 'building', 'clipping', 'timeline'];
  const availableTypes = [...new Set(catalog?.map(page => page.type) || [])];
  const types = [
    ...typeOrder.filter(type => availableTypes.includes(type)),
    ...availableTypes.filter(type => !typeOrder.includes(type)),
  ];
  const pages = catalog?.filter(page => page.type === activeType) || [];
  const missingPage = requested && !requestedPage && !type;
  const activePage = chosenPage ?? (!type ? requestedPage : null) ?? (missingPage ? null : pages[0]);
  const mapMarks = activePage ? linkedMarks.filter(mark => wikiKey(mark.wiki) === wikiKey(activePage)) : [];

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

  if (!catalog && !catalogError) return <div className="wiki-root"><WikiSkeleton /></div>;

  return <div className="wiki-root">
    <div className="wiki-info">Лор в процессе обновления.</div>
    {catalogError && <div className="wiki-error">Не удалось загрузить каталог Вики.</div>}
    {!catalogError && missingPage && <div className="wiki-error">Статья отсутствует в каталоге Вики.</div>}
    <div className="wiki-topbar">
      <div className="wiki-tabs">
        {types.map(type => <button key={type} className={`wiki-tab ${activeType === type ? 'active' : ''}`} title={typeLabel[type] || type} aria-label={typeLabel[type] || type} onClick={() => { setType(type); setChosenPage(null); }}>{typeIcon[type] ? <span className="wiki-tab__icon" aria-hidden="true">{typeIcon[type]}</span> : typeLabel[type] || type}</button>)}
      </div>
      <div className="wiki-inline-list">
        {pages.map(page => <button key={page.id} className="wiki-link" onClick={() => { setType(page.type); setChosenPage(page); }}>{page.title}</button>)}
      </div>
    </div>
    <hr className="wiki-sep" />
    <main className="wiki-content">
      <div className="wiki-title-row">
        {activePage && <h3 className="wiki-title">{activePage.title}</h3>}
        {canEdit && <button className="wiki-edit-button" onClick={() => onEdit?.(activePage ?? null)}>Редактировать</button>}
      </div>
      {mapMarks.length > 0 && <div className="wiki-map-links">{mapMarks.map(mark => <Link key={`${mark.world}/${mark.id}`} to={mapUrl(mark)}>
        Показать на карте{mapMarks.length > 1 ? ` · ${mark.title}, ${worlds[mark.world]}` : ''}{!mark.visible ? ' · Только мастеру' : ''}
      </Link>)}</div>}
      {activePage && <WikiArticle key={wikiKey(activePage)} page={activePage} />}
    </main>
  </div>;
}
