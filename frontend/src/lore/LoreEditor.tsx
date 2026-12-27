import { useEffect, useRef, useState } from 'react';
import { getStoryFormat, storyFormats, type BookInfo, type StoryFormat } from './types';
import './LoreEditor.css';

const runtime = (window as Window & { __RUNTIME__?: { VITE_API_BASE?: string } }).__RUNTIME__;
const API_BASE = runtime?.VITE_API_BASE || import.meta.env.VITE_API_BASE || 'http://localhost:3111';

type Chapter = { id: string; title: string; url?: string | null; raw?: string };
type Book = { chapters: Chapter[] };
type EditorMode = 'editor' | 'dialogs' | 'preview' | 'raw';
type ExtraField = { key: string; value: string };
type LoreMetadata = { title: string; tags: string[]; type: 'text' | 'newspaper'; colors: Record<string, string>; extra: ExtraField[] };
type DialogueEntry = { lineIndex: number; speaker: string; speech: string; tail: string };

const EMPTY_METADATA: LoreMetadata = { title: '', tags: [], type: 'text', colors: {}, extra: [] };

function getChapterFileName(chapter: Chapter) {
  if (!chapter.url) return chapter.id;
  try {
    const path = new URL(chapter.url, window.location.origin).pathname;
    return decodeURIComponent(path.slice(path.lastIndexOf('/') + 1));
  } catch {
    return chapter.url.slice(chapter.url.lastIndexOf('/') + 1);
  }
}

function parseMetadata(raw: string): { metadata: LoreMetadata; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { metadata: { ...EMPTY_METADATA }, body: raw };
  const lines = match[1].split(/\r?\n/);
  const metadata: LoreMetadata = { ...EMPTY_METADATA, colors: {}, extra: [] };
  let section = '';
  for (const line of lines) {
    const nested = line.match(/^\s{2,}([^:]+):\s*["']?(.+?)["']?\s*$/);
    if (nested && section === 'colors') {
      metadata.colors[nested[1].trim()] = nested[2].trim();
      continue;
    }
    const field = line.match(/^([^:]+):\s*(.*)$/);
    if (!field) continue;
    const key = field[1].trim();
    const value = field[2].trim();
    section = key;
    if (key === 'title') metadata.title = value.replace(/^['"]|['"]$/g, '');
    else if (key === 'tags') metadata.tags = (value.match(/^\[(.*)\]$/)?.[1] || '').split(',').map(tag => tag.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    else if (key === 'type') metadata.type = value.replace(/^['"]|['"]$/g, '') === 'newspaper' ? 'newspaper' : 'text';
    else if (key !== 'colors') metadata.extra.push({ key, value });
  }
  return { metadata, body: match ? raw.slice(match[0].length) : raw };
}

function serializeMetadata(metadata: LoreMetadata, body: string) {
  const lines = ['---', `title: ${metadata.title}`];
  lines.push(`tags: [${metadata.tags.join(', ')}]`);
  lines.push(`type: ${metadata.type}`);
  lines.push('colors:');
  Object.entries(metadata.colors).forEach(([key, value]) => lines.push(`  ${key}: "${value}"`));
  metadata.extra.filter(field => field.key.trim()).forEach(field => lines.push(`${field.key.trim()}: ${field.value}`));
  lines.push('---', '');
  return `${lines.join('\n')}${body.trimStart()}`;
}

function toReaderMarkup(text: string) {
  return text.split(/\n{2,}/).map(block => block.trim()).filter(Boolean).join('\n\n');
}

function splitDialogueBody(body: string) {
  const explicit = body.split('[/]');
  if (explicit.length > 1) return { speech: explicit[0].trim(), tail: explicit.slice(1).join('[/]').trim() };
  const tailMatch = body.match(/^(.+?)\s+—\s+(.+)$/);
  return tailMatch ? { speech: tailMatch[1].trim(), tail: `— ${tailMatch[2].trim()}` } : { speech: body.trim(), tail: '' };
}

function extractDialogues(text: string): DialogueEntry[] {
  return text.split('\n').flatMap((line, lineIndex) => {
    const eReader = line.match(/^\s*\[([^\]]+)\]:\s*(.+)$/);
    const bold = line.match(/^\s*\*\*([^*]+)\*\*:\s*(.+)$/);
    const dash = line.match(/^\s*[—-]\s+(.+)$/);
    const match = eReader || bold || dash;
    if (!match) return [];
    const body = splitDialogueBody(match[match === dash ? 1 : 2]);
    return [{ lineIndex, speaker: eReader?.[1].trim() || bold?.[1].trim() || '', ...body }];
  });
}

function dialogueMarkup(entries: DialogueEntry[], originalText: string) {
  const lines = originalText.split('\n');
  entries.forEach(entry => {
    if (!entry.speaker.trim()) return;
    const tail = entry.tail.trim();
    lines[entry.lineIndex] = `[${entry.speaker.trim()}]: ${entry.speech.trim()}${tail ? `[/] ${tail}` : ''}`;
  });
  return lines.join('\n');
}

function toPlainText(text: string) {
  return text.split('\n').map(line => {
    const dialogue = line.match(/^(\s*)\[([^\]]+)\]:\s*(.+)$/);
    if (!dialogue) return line;
    const body = splitDialogueBody(dialogue[3]);
    return `${dialogue[1]}— ${body.speech}${body.tail ? ` ${body.tail}` : ''}`;
  }).join('\n')
    .replace(/^\s*\*\*([^*]+)\*\*:\s*/gm, '— ')
    .replace(/\[\/\]/g, '')
    .replace(/\[([^\]]+)\]/g, '')
    .replace(/^#{1,3}\s/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-=~]{2,3}$/gm, '')
    .replace(/^::пауза::$/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function request(path: string, options?: RequestInit) {
  const response = await fetch(`${API_BASE}${path}`, { credentials: 'include', ...options, headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Ошибка ${response.status}`);
  return data;
}

function renderEditorMarkup(text: string, metadata: LoreMetadata) {
  return text.split('\n').map((line, index) => {
    const match = line.match(/^(\s*)\[([^\]]+)\]:(.*)$/);
    if (!match) return <div key={index}>{line || ' '}</div>;
    return <div key={index}><span>{match[1]}[{match[2]}]:</span><mark style={{ color: metadata.colors[match[2]] || 'var(--accent)' }}>{match[3]}</mark></div>;
  });
}

function renderPreview(text: string, metadata: LoreMetadata) {
  return text.split(/\n{2,}/).map((block, index) => {
    const value = block.trim();
    if (!value) return null;
    if (/^#{1,3} /.test(value)) {
      const level = value.match(/^#+/)?.[0].length || 1;
      const heading = value.replace(/^#{1,3} /, '');
      if (level === 1) return <h1 key={index}>{heading}</h1>;
      if (level === 2) return <h2 key={index}>{heading}</h2>;
      return <h3 key={index}>{heading}</h3>;
    }
    if (value === '::пауза::') return <div className="lore-editor__preview-pause" key={index}>…</div>;
    if (value === '--' || value === '~~' || value === '---' || value === '~~~') return <hr key={index} />;
    const dialog = value.match(/^\[([^\]]+)\]:\s*([\s\S]*)$/);
    if (dialog) {
      const body = splitDialogueBody(dialog[2]);
      return <p key={index} className="lore-editor__preview-dialog"><span style={{ color: metadata.colors[dialog[1]] || 'var(--accent)' }}>— {body.speech}</span>{body.tail && <span className="lore-editor__preview-tail"> {body.tail}</span>}</p>;
    }
    return <p key={index}>{value}</p>;
  });
}

function renderNewspaperPreview(text: string) {
  return text.split(/\n===\n/).map((section, sectionIndex) => {
    const trimmed = section.trim();
    const header = trimmed.match(/^\[газета:\s*(.+?)\s*\|\s*(.+?)\]/);
    const body = header ? trimmed.replace(/^\[газета:[^\]]+\]\n?/, '').trim() : trimmed;
    return <section className="lore-editor__newspaper-section" key={sectionIndex}>
      {header && <header><strong>{header[1]}</strong><span>{header[2]}</span></header>}
      {body.split(/\n\n+/).map((block, blockIndex) => {
        const value = block.trim();
        if (!value) return null;
        if (value === '---') return <hr key={blockIndex} />;
        if (/^### /.test(value)) return <h3 key={blockIndex}>{value.slice(4)}</h3>;
        if (/^## /.test(value)) return <h2 key={blockIndex}>{value.slice(3)}</h2>;
        if (/^# /.test(value)) return <h1 key={blockIndex}>{value.slice(2)}</h1>;
        if (/^>/.test(value)) return <blockquote key={blockIndex}>{value.replace(/^>\s*/gm, '')}</blockquote>;
        return <p key={blockIndex}>{value}</p>;
      })}
    </section>;
  });
}

function MetadataModal({ metadata, onChange, onClose }: { metadata: LoreMetadata; onChange: (value: LoreMetadata) => void; onClose: () => void }) {
  const update = (patch: Partial<LoreMetadata>) => onChange({ ...metadata, ...patch });
  const updateColor = (index: number, key: string, value: string) => {
    const entries = Object.entries(metadata.colors);
    entries[index] = [key, value];
    update({ colors: Object.fromEntries(entries) });
  };
  return <div className="lore-editor__modal-backdrop" onMouseDown={onClose}>
    <div className="lore-editor__modal" role="dialog" aria-modal="true" onMouseDown={event => event.stopPropagation()}>
      <div className="lore-editor__modal-head"><h2>Metadata</h2><button onClick={onClose}>×</button></div>
      <label>Title<input value={metadata.title} onChange={event => update({ title: event.target.value })} /></label>
      <label>Tags<input value={metadata.tags.join(', ')} onChange={event => update({ tags: event.target.value.split(',').map(tag => tag.trim()).filter(Boolean) })} placeholder="туман, бар, встреча" /></label>
      <label>Type<select value={metadata.type} onChange={event => update({ type: event.target.value === 'newspaper' ? 'newspaper' : 'text' })}><option value="text">text</option><option value="newspaper">newspaper</option></select></label>
      <div className="lore-editor__modal-section"><strong>Colors</strong>{Object.entries(metadata.colors).map(([key, value], index) => <div className="lore-editor__key-row" key={`${key}-${index}`}><input value={key} onChange={event => updateColor(index, event.target.value, value)} /><input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#c9a96e'} onChange={event => updateColor(index, key, event.target.value)} /><input value={value} onChange={event => updateColor(index, key, event.target.value)} /><button onClick={() => { const next = Object.entries(metadata.colors).filter((_, colorIndex) => colorIndex !== index); update({ colors: Object.fromEntries(next) }); }}>×</button></div>)}<button onClick={() => update({ colors: { ...metadata.colors, персонаж: '#c9a96e' } })}>+ Цвет</button></div>
      <div className="lore-editor__modal-section"><strong>Extra</strong>{metadata.extra.map((field, index) => <div className="lore-editor__key-row" key={`${field.key}-${index}`}><input placeholder="ключ" value={field.key} onChange={event => { const extra = [...metadata.extra]; extra[index] = { ...extra[index], key: event.target.value }; update({ extra }); }} /><input placeholder="значение" value={field.value} onChange={event => { const extra = [...metadata.extra]; extra[index] = { ...extra[index], value: event.target.value }; update({ extra }); }} /><button onClick={() => update({ extra: metadata.extra.filter((_, fieldIndex) => fieldIndex !== index) })}>×</button></div>)}<button onClick={() => update({ extra: [...metadata.extra, { key: '', value: '' }] })}>+ Поле</button></div>
      <button className="lore-editor__primary" onClick={onClose}>Готово</button>
    </div>
  </div>;
}

function PlainTextModal({ text, onApply, onClose }: { text: string; onApply: (value: string) => void; onClose: () => void }) {
  const [value, setValue] = useState(text);
  const [copied, setCopied] = useState(false);
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch { setCopied(false); }
  };
  return <div className="lore-editor__modal-backdrop" onMouseDown={onClose}>
    <div className="lore-editor__modal lore-editor__plain-modal" role="dialog" aria-modal="true" onMouseDown={event => event.stopPropagation()}>
      <div className="lore-editor__modal-head"><h2>Обычный текст</h2><button onClick={onClose}>×</button></div>
      <p className="lore-editor__modal-note">Текст без EReader-разметки. Изменения применятся в редакторе после нажатия «Применить».</p>
      <textarea value={value} onChange={event => setValue(event.target.value)} spellCheck={false} />
      <div className="lore-editor__modal-actions"><button onClick={copyText}>{copied ? 'Скопировано' : 'Копировать'}</button><button onClick={onClose}>Отмена</button><button className="lore-editor__primary" onClick={() => { onApply(value); onClose(); }}>Применить</button></div>
    </div>
  </div>;
}

export default function LoreEditor() {
  const [books, setBooks] = useState<BookInfo[]>([]);
  const [bookId, setBookId] = useState('');
  const [book, setBook] = useState<Book | null>(null);
  const [chapterId, setChapterId] = useState('');
  const [content, setContent] = useState('');
  const [mode, setMode] = useState<EditorMode>('editor');
  const [metadata, setMetadata] = useState<LoreMetadata>({ ...EMPTY_METADATA });
  const [metadataOpen, setMetadataOpen] = useState(false);
  const [plainOpen, setPlainOpen] = useState(false);
  const [dialogues, setDialogues] = useState<DialogueEntry[]>([]);
  const [dialogueSource, setDialogueSource] = useState('');
  const highlightRef = useRef<HTMLPreElement>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [newChapter, setNewChapter] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newFileName, setNewFileName] = useState('chapter-new.md');
  const [formatDraft, setFormatDraft] = useState<StoryFormat | '' | null>(null);
  const [formatSaving, setFormatSaving] = useState(false);
  const [formatFeedback, setFormatFeedback] = useState<{ text: string; error?: boolean } | null>(null);

  const savedFormat = getStoryFormat(books.find(item => item.id === bookId)?.format)?.value ?? '';
  const selectedFormat = formatDraft ?? savedFormat;

  async function saveFormat() {
    setFormatSaving(true);
    setFormatFeedback(null);
    try {
      const format: StoryFormat | null = selectedFormat || null;
      await request(`/lore-editor/books/${encodeURIComponent(bookId)}/format`, {
        method: 'PUT',
        body: JSON.stringify({ format }),
      });
      setBooks(current => current.map(item => item.id === bookId ? { ...item, format: format ?? undefined } : item));
      setFormatDraft(null);
      setFormatFeedback({ text: 'Формат сохранён' });
    } catch (error) {
      setFormatFeedback({ text: (error as Error).message, error: true });
    } finally {
      setFormatSaving(false);
    }
  }

  useEffect(() => {
    request('/lore-editor/books').then(data => {
      setBooks(data.books || []);
      if (data.books?.[0]) setBookId(data.books[0].id);
    }).catch(err => setError(err.message)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!bookId) return;
    setChapterId('');
    request(`/lore-editor/books/${encodeURIComponent(bookId)}`).then(data => {
      setBook(data.book);
      const first = data.book?.chapters?.[0];
      if (first) setChapterId(first.id || first.url || '');
    }).catch(err => setError(err.message));
  }, [bookId]);

  useEffect(() => {
    if (!bookId || !chapterId || newChapter) return;
    setLoading(true);
    const chapter = book?.chapters?.find(item => (item.id || item.url) === chapterId);
    const fileName = chapter ? getChapterFileName(chapter) : chapterId;
    request(`/lore-editor/books/${encodeURIComponent(bookId)}/files/${encodeURIComponent(fileName)}`).then(data => { const parsed = parseMetadata(data.content); setMetadata(parsed.metadata); setContent(parsed.body); setMode('editor'); }).catch(err => setError(err.message)).finally(() => setLoading(false));
  }, [book, bookId, chapterId, newChapter]);

  const selectedChapter = book?.chapters?.find(chapter => (chapter.id || chapter.url) === chapterId);

  const save = async () => {
    if (!bookId || !chapterId) return;
    const fileName = selectedChapter ? getChapterFileName(selectedChapter) : chapterId;
    setSaving(true); setError(''); setNotice('');
    try {
      await request(`/lore-editor/books/${encodeURIComponent(bookId)}/files/${encodeURIComponent(fileName)}`, { method: 'PUT', body: JSON.stringify({ content: serializeMetadata(metadata, content) }) });
      setNotice('Сохранено в S3');
    } catch (err) { setError((err as Error).message); } finally { setSaving(false); }
  };

  const createChapter = async () => {
    if (!bookId || !newTitle.trim() || !newFileName.trim()) return;
    setSaving(true); setError('');
    try {
      const data = await request(`/lore-editor/books/${encodeURIComponent(bookId)}/chapters`, { method: 'POST', body: JSON.stringify({ title: newTitle.trim(), fileName: newFileName.trim(), content: serializeMetadata(metadata, content) }) });
      setBook(current => current ? { ...current, chapters: [...current.chapters, data.chapter] } : current);
      setChapterId(data.chapter.id); setNewChapter(false); setNewTitle(''); setNotice('Глава создана и сохранена');
    } catch (err) { setError((err as Error).message); } finally { setSaving(false); }
  };

  const switchMode = (nextMode: EditorMode) => {
    if (nextMode === mode) return;
    if (nextMode === 'preview' || nextMode === 'raw' || nextMode === 'editor') { setMode(nextMode); return; }
    if (nextMode === 'dialogs') {
      setDialogueSource(content);
      setDialogues(extractDialogues(content));
      setMode(nextMode);
      return;
    }
    setContent(toReaderMarkup(content));
    setMode(nextMode);
  };

  const applyDialogues = () => {
    setContent(dialogueMarkup(dialogues, dialogueSource));
    setMode('editor');
  };

  if (loading && !books.length) return <div className="lore-editor"><p>Загрузка редактора...</p></div>;

  return <div className="lore-editor">
    <div className="lore-editor__toolbar">
      <div><h1>Редактор историй</h1><span>{notice || 'Изменения сохраняются только после нажатия «Сохранить»'}</span></div>
      <div className="lore-editor__save-actions"><button onClick={() => setPlainOpen(true)} disabled={saving || !bookId}>Обычный текст</button><button className="lore-editor__primary" onClick={newChapter ? createChapter : save} disabled={saving || !bookId}>{saving ? 'Сохранение...' : newChapter ? 'Создать главу' : 'Сохранить'}</button></div>
    </div>
    {error && <div className="lore-editor__error">{error}</div>}
    <div className="lore-editor__workspace">
      <aside className="lore-editor__sidebar">
        <label>Произведение<select value={bookId} disabled={formatSaving} onChange={event => {
          setBookId(event.target.value);
          setFormatDraft(null);
          setFormatFeedback(null);
        }}>{books.map(bookItem => <option key={bookItem.id} value={bookItem.id}>{bookItem.title}</option>)}</select></label>
        {bookId && <div className="lore-editor__story-format">
          <label>Формат произведения
            <select value={selectedFormat} disabled={formatSaving} onChange={event => {
              setFormatDraft(getStoryFormat(event.target.value)?.value ?? '');
              setFormatFeedback(null);
            }}>
              <option value="">Без формата</option>
              {storyFormats.map(format => <option key={format.value} value={format.value}>{format.label}</option>)}
            </select>
          </label>
          <button type="button" disabled={formatSaving || selectedFormat === savedFormat} onClick={saveFormat}>
            {formatSaving ? 'Сохранение…' : 'Сохранить формат'}
          </button>
          {formatFeedback && <p role={formatFeedback.error ? 'alert' : 'status'}>{formatFeedback.text}</p>}
        </div>}
        <div className="lore-editor__chapter-head"><strong>Главы</strong><button title="Создать новую главу" onClick={() => { setNewChapter(true); setChapterId(''); setContent(''); setMetadata({ ...EMPTY_METADATA }); setMode('editor'); }}>+</button></div>
        {book?.chapters?.map(chapter => <button key={chapter.id || chapter.url} className={chapterId === (chapter.id || chapter.url) && !newChapter ? 'active' : ''} onClick={() => { setNewChapter(false); setChapterId(chapter.id || chapter.url || ''); }}>{chapter.title || chapter.id}</button>)}
      </aside>
      <main className="lore-editor__main">
        {newChapter && <div className="lore-editor__new-fields"><label>Название<input value={newTitle} onChange={event => setNewTitle(event.target.value)} placeholder="Название главы" /></label><label>Имя файла<input value={newFileName} onChange={event => setNewFileName(event.target.value)} /></label></div>}
        <div className="lore-editor__mode"><button className={mode === 'editor' ? 'active' : ''} onClick={() => switchMode('editor')}>Editor</button><button onClick={() => setMetadataOpen(true)}>Metadata</button>{metadata.type === 'text' && <button className={mode === 'dialogs' ? 'active' : ''} onClick={() => switchMode('dialogs')}>Диалоги</button>}<button className={mode === 'preview' ? 'active' : ''} onClick={() => switchMode('preview')}>Предпросмотр</button><button className={mode === 'raw' ? 'active' : ''} onClick={() => switchMode('raw')}>raw</button><span>{metadata.title || selectedChapter?.title || (newChapter ? 'Новая глава' : '')}</span></div>
        {mode === 'raw' ? <div className="lore-editor__raw"><textarea readOnly value={serializeMetadata(metadata, content)} /></div> : mode === 'preview' ? <div className={`lore-editor__preview${metadata.type === 'newspaper' ? ' newspaper' : ''}`}>{metadata.type === 'newspaper' ? renderNewspaperPreview(content) : renderPreview(content, metadata)}</div> : mode === 'dialogs' && metadata.type === 'text' ? <div className="lore-editor__dialogues"><div className="lore-editor__dialogues-head"><strong>Найденные диалоги</strong><button className="lore-editor__primary" onClick={applyDialogues}>Применить</button></div>{dialogues.length ? dialogues.map((dialogue, index) => <div className="lore-editor__dialogue-row" key={`${dialogue.lineIndex}-${index}`}><select value={dialogue.speaker} onChange={event => setDialogues(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, speaker: event.target.value } : item))}><option value="">Кто говорит?</option>{Object.keys(metadata.colors).map(speaker => <option key={speaker} value={speaker}>{speaker}</option>)}</select><textarea value={dialogue.speech} onChange={event => setDialogues(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, speech: event.target.value } : item))} /><input value={dialogue.tail} onChange={event => setDialogues(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, tail: event.target.value } : item))} placeholder="Авторский текст после реплики" /></div>) : <p>Явных диалогов не найдено. Строки с длинным тире внутри обычного абзаца не считаются диалогами.</p>}</div> : <div className={`lore-editor__text-wrap${metadata.type === 'newspaper' ? ' newspaper' : ''}`}><pre ref={highlightRef} aria-hidden="true">{metadata.type === 'newspaper' ? content : renderEditorMarkup(content, metadata)}</pre><textarea value={content} onScroll={event => { if (highlightRef.current) highlightRef.current.scrollTop = event.currentTarget.scrollTop; }} onChange={event => setContent(event.target.value)} spellCheck={false} placeholder={metadata.type === 'newspaper' ? 'Введите газетный текст: [газета: название | дата], ===, цитаты...' : 'Введите текст с разметкой EReader...'} /></div>}
        <p className="lore-editor__hint">{mode === 'editor' && metadata.type === 'text' ? 'Диалоги с [Персонаж]: подсвечиваются цветом из Metadata.' : mode === 'editor' ? 'Газетный редактор: [газета: название | дата], ===, > цитаты и заголовки.' : mode === 'dialogs' ? 'Назначьте говорящего из Metadata и отредактируйте реплику.' : mode === 'raw' ? 'Полный документ, включая metadata, в формате сохранения.' : 'Предпросмотр показывает текст без возможности редактирования.'}</p>
      </main>
    </div>
    {metadataOpen && <MetadataModal metadata={metadata} onChange={setMetadata} onClose={() => setMetadataOpen(false)} />}
    {plainOpen && <PlainTextModal text={toPlainText(content)} onApply={value => { setContent(value); setMode('editor'); }} onClose={() => setPlainOpen(false)} />}
  </div>;
}
