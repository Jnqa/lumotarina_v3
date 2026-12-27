import { useState } from 'react';
import { getStoryFormat, storyFormats, type BookInfo, type StoryFormat } from './types';
import './StoryLibrary.css';

type CatalogFormat = StoryFormat | 'unclassified';
export type StoryFilter = CatalogFormat | 'all';

const unclassified = { value: 'unclassified', label: 'Без формата', plural: 'Без формата' } as const;
const formats = [...storyFormats, unclassified] as const;
const statuses = { completed: 'Завершено', 'in-progress': 'В процессе', draft: 'Черновик' };
const chapterPlural = new Intl.PluralRules('ru');
const chapterWords = { one: 'глава', few: 'главы', many: 'глав', other: 'глав', zero: 'глав', two: 'главы' };

function Cover({ cover }: { cover?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="story-cover" aria-hidden="true">
      <div className="story-cover__front">
        {cover && !failed
          ? <img src={cover} alt="" loading="lazy" onError={() => setFailed(true)} />
          : <span className="story-cover__mark" />}
      </div>
    </div>
  );
}

function StoryCard({ book, format, chapter, opening, onOpen }: {
  book: BookInfo;
  format: typeof formats[number];
  chapter?: number;
  opening: boolean;
  onOpen: () => void;
}) {
  const total = book.chaptersCount;
  const status = statuses[book.status];
  const count = typeof total === 'number' && Number.isInteger(total) && total >= 0
    ? `${total} ${chapterWords[chapterPlural.select(total)]}`
    : null;
  return (
    <article className={`story-card story-card--${format.value}`}>
      <Cover key={book.cover} cover={book.cover} />
      <div className="story-card__body">
        <p className="story-card__format">{format.label}</p>
        <h2>{book.title}</h2>
        {book.author && <p className="story-card__author">{book.author}</p>}
        <div className="story-card__meta">
          {status && <span className={`story-card__status story-card__status--${book.status}`}>{status}</span>}
          {count && <span>{count}</span>}
        </div>
        {book.description && <p className="story-card__description">{book.description}</p>}
        {Array.isArray(book.tags) && book.tags.length > 0 && (
          <ul className="story-card__genres" aria-label="Жанры">
            {[...new Set(book.tags)].map(tag => <li key={tag}>{tag}</li>)}
          </ul>
        )}
        <div className="story-card__actions">
          <button type="button" onClick={onOpen} disabled={opening} aria-label={`${chapter ? 'Продолжить чтение' : 'Читать'} «${book.title}»`}>
            {chapter ? 'Продолжить' : 'Читать'} <span aria-hidden="true">→</span>
          </button>
          {chapter && <span>Глава {chapter}</span>}
        </div>
      </div>
    </article>
  );
}

interface StoryLibraryProps {
  books: BookInfo[];
  filter: StoryFilter;
  onFilter: (filter: StoryFilter) => void;
  loading: boolean;
  loadError: string | null;
  openError: string | null;
  opening: boolean;
  onReload: () => void;
  onOpen: (book: BookInfo) => void;
  getCurrentChapter: (bookId: string) => number | undefined;
}

export default function StoryLibrary({
  books, filter, onFilter, loading, loadError, openError, opening, onReload, onOpen, getCurrentChapter,
}: StoryLibraryProps) {
  const entries = books.map(book => ({ book, format: getStoryFormat(book.format) ?? unclassified }));
  const visible = entries.filter(({ format }) => filter === 'all' || filter === format.value);
  const filters = [
    { value: 'all', plural: 'Все', count: entries.length },
    ...formats.map(format => ({
      ...format,
      count: entries.filter(entry => entry.format.value === format.value).length,
    })).filter(format => format.value !== 'unclassified' || format.count > 0 || filter === format.value),
  ] as const;

  return (
    <main className="story-library">
      <div className="story-library__inner">
        <header className="story-library__header">
          <div>
            <p>Библиотека Люмотарины</p>
            <h1>Истории</h1>
          </div>
          <button type="button" className="story-library__reload" onClick={onReload} disabled={loading || opening}>
            <span aria-hidden="true">↻</span> Обновить
          </button>
        </header>
        <div className="story-library__filters" role="group" aria-label="Формат произведения">
          {filters.map(item => (
            <button type="button" key={item.value} aria-pressed={filter === item.value} onClick={() => onFilter(item.value)}>
              {item.plural} <span>{item.count}</span>
            </button>
          ))}
        </div>
        {opening && <p className="story-library__notice" role="status">Открываем произведение…</p>}
        {openError && <p className="story-library__notice story-library__notice--error" role="alert">{openError}</p>}
        {loading ? (
          <p className="story-library__notice" role="status">Загружаем библиотеку…</p>
        ) : loadError ? (
          <p className="story-library__notice story-library__notice--error" role="alert">{loadError}</p>
        ) : visible.length === 0 ? (
          <p className="story-library__notice" role="status">
            {books.length === 0 ? 'В библиотеке пока нет произведений.' : 'В этом формате пока нет произведений.'}
          </p>
        ) : (
          <div className="story-library__grid">
            {visible.map(({ book, format }) => (
              <StoryCard key={book.id} book={book} format={format} chapter={getCurrentChapter(book.id)}
                opening={opening} onOpen={() => onOpen(book)} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
