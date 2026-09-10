import { useEffect, useRef, useState } from 'react';
import { API_BASE } from '../utils/session';
import './WikiEditor.css';

type WikiPage = { id: string; title: string; type: string; fileName: string };
type WikiIndex = { pages: WikiPage[] };
type WikiMetadata = { title: string; tags: string[]; type: string };

function parseDocument(raw: string) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { metadata: { title: '', tags: [], type: 'character' }, body: raw };
  const frontmatter = match[1];
  const title = frontmatter.match(/^title:\s*(.*)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '') || '';
  const tags = (frontmatter.match(/^tags:\s*\[(.*?)\]$/m)?.[1] || '').split(',').map(tag => tag.trim()).filter(Boolean);
  const type = frontmatter.match(/^type:\s*(.*)$/m)?.[1]?.trim() || 'character';
  return { metadata: { title, tags, type }, body: raw.slice(match[0].length) };
}

function serializeDocument(metadata: WikiMetadata, body: string) {
  return `---\ntitle: ${metadata.title}\ntags: [${metadata.tags.join(', ')}]\ntype: ${metadata.type}\n---\n\n${body.trimStart()}`;
}

async function request(path: string, options?: RequestInit) {
  const response = await fetch(`${API_BASE}${path}`, { credentials: 'include', ...options, headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Ошибка ${response.status}`);
  return data;
}

export default function WikiEditor({ initialPage, onClose }: { initialPage: WikiPage | null; onClose: () => void }) {
  const [catalog, setCatalog] = useState<WikiIndex>({ pages: [] });
  const [page, setPage] = useState<WikiPage | null>(initialPage);
  const [metadata, setMetadata] = useState<WikiMetadata>({ title: '', tags: [], type: 'character' });
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [newType, setNewType] = useState('character');
  const [newFileName, setNewFileName] = useState('new-page.md');
  const [newTitle, setNewTitle] = useState('Новая страница');
  const [fullscreen, setFullscreen] = useState(false);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('Описание');
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    request('/lore-editor/wiki').then(data => setCatalog(data.wiki || { pages: [] })).catch(err => setError(err.message));
  }, []);

  useEffect(() => {
    if (!page) { setLoading(false); return; }
    setLoading(true);
    request(`/lore-editor/wiki/${encodeURIComponent(page.type)}/pages/${encodeURIComponent(page.fileName)}`)
      .then(data => { const parsed = parseDocument(data.content); setMetadata(parsed.metadata); setBody(parsed.body); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [page]);

  const save = async () => {
    if (!page) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await request(`/lore-editor/wiki/${encodeURIComponent(page.type)}/pages/${encodeURIComponent(page.fileName)}`, { method: 'PUT', body: JSON.stringify({ content: serializeDocument(metadata, body) }) });
      setNotice('Сохранено в S3');
    } catch (err) { setError((err as Error).message); } finally { setSaving(false); }
  };

  const createPage = async () => {
    setSaving(true); setError(''); setNotice('');
    try {
      const data = await request('/lore-editor/wiki/pages', { method: 'POST', body: JSON.stringify({ type: newType, fileName: newFileName.trim(), content: serializeDocument({ title: newTitle.trim(), tags: [], type: newType }, '') }) });
      setCatalog(current => ({ pages: [...current.pages, data.page] }));
      setPage(data.page); setCreating(false); setNotice('Страница создана в S3');
    } catch (err) { setError((err as Error).message); } finally { setSaving(false); }
  };

  const insertMarkdown = (before: string, after = '') => {
    const textarea = bodyRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = body.slice(start, end) || '✨';
    const nextBody = `${body.slice(0, start)}${before}${selected}${after}${body.slice(end)}`;
    setBody(nextBody);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + before.length + selected.length + after.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const insertImage = () => {
    setImageUrl('');
    setImageAlt('Описание');
    setImageModalOpen(true);
  };

  const applyImage = () => {
    if (!imageUrl.trim()) return;
    insertMarkdown(`![${imageAlt.trim() || 'Описание'}](${imageUrl.trim()})`);
    setImageModalOpen(false);
  };

  const pasteImageUrl = async () => {
    try {
      setImageUrl(await navigator.clipboard.readText());
    } catch {
      setNotice('Не удалось прочитать буфер обмена');
    }
  };

  return <div className={`wiki-editor${fullscreen ? ' is-fullscreen' : ''}`}>
    <div className="wiki-editor__toolbar"><div className="wiki-editor__heading"><h1>Редактор wiki</h1><span>{notice || 'Изменения сохраняются после нажатия «Сохранить»'}</span></div><div className="wiki-editor__format-actions"><button title="Заголовок 1" aria-label="Заголовок 1" onClick={() => insertMarkdown('# ')}>H1</button><button title="Заголовок 2" aria-label="Заголовок 2" onClick={() => insertMarkdown('## ')}>H2</button><button title="Жирный" aria-label="Жирный" onClick={() => insertMarkdown('**', '**')}><strong>B</strong></button><button title="Курсив" aria-label="Курсив" onClick={() => insertMarkdown('*', '*')}><em>I</em></button><button title="Цитата" aria-label="Цитата" onClick={() => insertMarkdown('> ')}>❝</button><button title="Вставить изображение" aria-label="Вставить изображение" onClick={insertImage}>▧</button></div><div className="wiki-editor__actions"><button onClick={onClose}>Назад</button><button className="wiki-editor__create-button" onClick={() => setCreating(true)} disabled={saving}>Создать</button><button className="wiki-editor__fullscreen-button" onClick={() => setFullscreen(value => !value)}>{fullscreen ? 'Обычный вид' : 'На весь экран'}</button><button className="wiki-editor__primary" onClick={save} disabled={!page || saving}>{saving ? 'Сохранение...' : 'Сохранить'}</button></div></div>
    {error && <div className="wiki-editor__error">{error}</div>}
    <div className="wiki-editor__workspace">
      <aside className="wiki-editor__sidebar"><label>Страница<select value={page ? `${page.type}/${page.id}` : ''} onChange={event => setPage(catalog.pages.find(item => `${item.type}/${item.id}` === event.target.value) || null)}><option value="">Выберите страницу</option>{catalog.pages.map(item => <option key={`${item.type}/${item.id}`} value={`${item.type}/${item.id}`}>{item.type}: {item.title}</option>)}</select></label></aside>
      <main className="wiki-editor__main">{loading ? <p>Загрузка...</p> : page ? <><div className="wiki-editor__metadata"><label>Title<input value={metadata.title} onChange={event => setMetadata({ ...metadata, title: event.target.value })} /></label><label>Tags<input value={metadata.tags.join(', ')} onChange={event => setMetadata({ ...metadata, tags: event.target.value.split(',').map(tag => tag.trim()).filter(Boolean) })} /></label><label>Type<input value={metadata.type} onChange={event => setMetadata({ ...metadata, type: event.target.value })} /></label></div><textarea ref={bodyRef} className="wiki-editor__body" value={body} onChange={event => setBody(event.target.value)} spellCheck={false} /></> : <p>Выберите wiki-страницу.</p>}</main>
    </div>
    {creating && <div className="wiki-editor__modal-backdrop"><div className="wiki-editor__modal"><h2>Новая wiki-страница</h2><label>Тип<select value={newType} onChange={event => setNewType(event.target.value)}><option value="home">home</option><option value="character">character</option><option value="city">city</option><option value="building">building</option><option value="clipping">clipping</option><option value="timeline">timeline</option></select></label><label>Название<input value={newTitle} onChange={event => setNewTitle(event.target.value)} /></label><label>Имя файла<input value={newFileName} onChange={event => setNewFileName(event.target.value)} /></label><div className="wiki-editor__actions"><button onClick={() => setCreating(false)}>Отмена</button><button className="wiki-editor__primary" onClick={createPage} disabled={saving}>Создать</button></div></div></div>}
    {imageModalOpen && <div className="wiki-editor__modal-backdrop" onMouseDown={() => setImageModalOpen(false)}><div className="wiki-editor__modal" role="dialog" aria-modal="true" onMouseDown={event => event.stopPropagation()}><h2>Вставить изображение</h2><label>URL изображения<div className="wiki-editor__url-row"><input autoFocus value={imageUrl} onChange={event => setImageUrl(event.target.value)} placeholder="https://.../image.webp" /><button type="button" onClick={pasteImageUrl}>Вставить</button></div></label><label>Описание<input value={imageAlt} onChange={event => setImageAlt(event.target.value)} placeholder="Описание" /></label><div className="wiki-editor__actions"><button onClick={() => setImageModalOpen(false)}>Отмена</button><button className="wiki-editor__primary" onClick={applyImage} disabled={!imageUrl.trim()}>Вставить</button></div></div></div>}
  </div>;
}
