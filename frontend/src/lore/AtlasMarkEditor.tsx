import { useEffect, useState } from 'react';
import { deleteMark, markIcons, markTypes, readWikiCatalog, saveMark, wikiKey } from './atlas';
import type { Mark, WikiPage } from './atlas';

type Props = {
  draft: Mark;
  placing: boolean;
  onChange: (mark: Mark) => void;
  onPlace: () => void;
  onSaved: (mark: Mark) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
  onReload: () => void;
};

export default function AtlasMarkEditor({ draft, placing, onChange, onPlace, onSaved, onDeleted, onClose, onReload }: Props) {
  const [pages, setPages] = useState<WikiPage[] | null>(null);
  const [wikiError, setWikiError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    readWikiCatalog(controller.signal)
      .then(catalog => { setPages(catalog); setWikiError(false); })
      .catch(() => { if (!controller.signal.aborted) setWikiError(true); });
    return () => controller.abort();
  }, [retry]);

  async function commit(deleting: boolean) {
    setBusy(true);
    setError('');
    try {
      if (deleting) {
        await deleteMark(draft);
        onDeleted(draft.id);
      } else {
        onSaved(await saveMark(draft));
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось сохранить изменения.');
      onReload();
    } finally {
      setBusy(false);
    }
  }

  const currentWiki = wikiKey(draft.wiki);
  return <aside className="atlas-panel atlas-editor" aria-label="Редактор метки" hidden={placing}>
    <div className="atlas-panel-heading"><h2>{draft.revision ? 'Редактировать метку' : 'Новая метка'}</h2>
      <button type="button" disabled={busy} onClick={onClose} aria-label="Закрыть редактор">×</button>
    </div>
    <form onSubmit={event => { event.preventDefault(); if (!busy && !confirmDelete) void commit(false); }}>
      <fieldset disabled={busy}>
        <label>Название<input required maxLength={100} value={draft.title} onChange={event => onChange({ ...draft, title: event.target.value })} /></label>
        <div className="atlas-form-row">
          <label>Тип<select value={draft.type} onChange={event => {
            const type = event.target.value as Mark['type'];
            const minZoom = draft.minZoom === markTypes[draft.type].zoom ? markTypes[type].zoom : draft.minZoom;
            onChange({ ...draft, type, minZoom });
          }}>{Object.entries(markTypes).map(([key, data]) => <option key={key} value={key}>{data.label}</option>)}</select></label>
          <label>Значок<select value={draft.icon} onChange={event => onChange({ ...draft, icon: event.target.value as Mark['icon'] })}>
            {Object.entries(markIcons).map(([key, data]) => <option key={key} value={key}>{data.glyph} {data.label}</option>)}
          </select></label>
        </div>
        <label>Показывать с масштаба, %<input type="number" min={100} max={1000} step={1} required
          value={Number.isNaN(draft.minZoom) ? '' : draft.minZoom}
          onChange={event => onChange({ ...draft, minZoom: event.target.valueAsNumber })} /></label>
        <label>Статья Вики<select value={currentWiki} disabled={!pages && !currentWiki} onChange={event => {
          const page = pages?.find(item => wikiKey(item) === event.target.value);
          onChange({ ...draft, wiki: page ? { type: page.type, fileName: page.fileName } : null });
        }}>
          <option value="">Без статьи</option>
          {currentWiki && !pages?.some(page => wikiKey(page) === currentWiki) && <option value={currentWiki}>{draft.wiki?.fileName}</option>}
          {pages?.map(page => <option key={wikiKey(page)} value={wikiKey(page)}>{page.title} · {page.type}</option>)}
        </select></label>
        {wikiError && <div role="status">Каталог Вики недоступен. <button type="button" onClick={() => setRetry(value => value + 1)}>Повторить</button></div>}
        <label className="atlas-checkbox"><input type="checkbox" checked={draft.visible} onChange={event => onChange({ ...draft, visible: event.target.checked })} /> Видна игрокам</label>
        <button type="button" onClick={onPlace}>Указать место на карте</button>
        <small>Метку также можно перетащить.</small>
      </fieldset>
      {error && <p className="atlas-editor-error" role="alert">{error}</p>}
      {confirmDelete ? <div className="atlas-panel-actions">
        <span>Удалить метку «{draft.title}»?</span>
        <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>Отмена</button>
        <button type="button" disabled={busy} onClick={() => void commit(true)}>Удалить метку</button>
      </div> : <div className="atlas-panel-actions">
        <button type="submit" className="atlas-save" disabled={busy || !draft.title.trim()}>{busy ? 'Сохранение…' : 'Сохранить'}</button>
        {draft.revision > 0 && <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)}>Удалить…</button>}
      </div>}
    </form>
  </aside>;
}
