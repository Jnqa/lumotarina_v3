import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AtlasViewport from './lore/AtlasViewport';
import AtlasMarkEditor from './lore/AtlasMarkEditor';
import { markTypes, readAtlas, readWikiPage, wikiExcerpt, wikiUrl, worlds } from './lore/atlas';
import type { Mark, World } from './lore/atlas';
import './LoreMap.css';

function MarkCard({ mark, editing, onEdit, onClose }: { mark: Mark; editing: boolean; onEdit: () => void; onClose: () => void }) {
  const [excerpt, setExcerpt] = useState('');
  useEffect(() => {
    if (!mark.wiki) return;
    const controller = new AbortController();
    readWikiPage(mark.wiki, controller.signal)
      .then(markdown => setExcerpt(wikiExcerpt(markdown)))
      .catch(() => {});
    return () => controller.abort();
  }, [mark.wiki]);

  return <aside className="atlas-panel atlas-card" aria-label={mark.title}>
    <div className="atlas-panel-heading">
      <div><p>{markTypes[mark.type].label}{!mark.visible && ' · Только мастеру'}</p><h2>{mark.title}</h2></div>
      <button type="button" onClick={onClose} aria-label="Закрыть карточку">×</button>
    </div>
    {excerpt && <p>{excerpt}</p>}
    <div className="atlas-panel-actions">
      {mark.wiki && <Link to={wikiUrl(mark.wiki)}>Открыть статью Вики ↗</Link>}
      {editing && <button type="button" onClick={onEdit}>Редактировать</button>}
    </div>
  </aside>;
}

function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const id = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`;
}

type AtlasWorldProps = {
  world: World;
  marks: Mark[];
  canEdit: boolean;
  linkedMark: Mark | null;
  onSaved: (mark: Mark) => void;
  onDeleted: (id: string) => void;
  onReload: () => void;
  onEditing: (locked: boolean) => void;
};

function AtlasWorld({ world, marks, canEdit, linkedMark, onSaved, onDeleted, onReload, onEditing }: AtlasWorldProps) {
  const [editing, setEditing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>();
  const [cameraMark, setCameraMark] = useState<Mark | null>(null);
  const [draft, setDraft] = useState<Mark | null>(null);
  const [placing, setPlacing] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const selected = selectedId === undefined ? linkedMark : marks.find(mark => mark.id === selectedId) ?? null;

  useEffect(() => () => onEditing(false), [onEditing]);

  function placeMark(position: Pick<Mark, 'x' | 'y'>) {
    if (!canEdit) return;
    setDraft(draft ? { ...draft, ...position } : {
      ...position, world, id: newId(), title: '', type: 'landmark', icon: 'auto',
      minZoom: markTypes.landmark.zoom, visible: false, wiki: null, revision: 0,
    });
    setPlacing(false);
  }

  function stopEditingMark() {
    setDraft(null);
    setPlacing(false);
    onEditing(false);
  }

  return <>
    <AtlasViewport world={world} marks={marks} selected={selected} focus={cameraMark ?? linkedMark}
      draft={canEdit ? draft : null} placing={canEdit && placing} onPlace={placeMark}
      onSelect={mark => { if (!draft) { setSelectedId(mark.id); setListOpen(false); } }}
      onDrag={position => setDraft(current => current && { ...current, ...position })} />
    <div className="atlas-tools">
      <button type="button" aria-expanded={listOpen} disabled={!!draft || placing} onClick={() => setListOpen(value => !value)}>Метки</button>
      {canEdit && <button type="button" aria-pressed={editing} disabled={!!draft || placing} onClick={() => setEditing(value => !value)}>✎ Перо</button>}
      {canEdit && editing && !draft && !placing && <button type="button" onClick={() => {
        setSelectedId(null);
        setListOpen(false);
        setPlacing(true);
        onEditing(true);
      }}>Добавить метку</button>}
    </div>
    {listOpen && <aside className="atlas-panel atlas-list" aria-label="Метки мира">
      <div className="atlas-panel-heading"><h2>Метки</h2><button type="button" onClick={() => setListOpen(false)} aria-label="Закрыть список">×</button></div>
      {marks.length ? <ul>{marks.slice().sort((a, b) => a.title.localeCompare(b.title, 'ru')).map(mark => (
        <li key={mark.id}><button type="button" onClick={() => { setSelectedId(mark.id); setCameraMark({ ...mark }); setListOpen(false); }}>
          {mark.title}<small>{markTypes[mark.type].label}{!mark.visible && ' · Только мастеру'}</small>
        </button></li>
      ))}</ul> : <p>На этой карте пока нет меток.</p>}
    </aside>}
    {canEdit && placing && <div className="atlas-placement" role="status">
      Нажмите на карте, чтобы указать место
      <button type="button" onClick={() => { setPlacing(false); if (!draft) onEditing(false); }}>Отмена</button>
    </div>}
    {canEdit && draft && <AtlasMarkEditor draft={draft} onChange={setDraft} placing={placing}
      onPlace={() => setPlacing(true)} onClose={stopEditingMark} onReload={onReload}
      onSaved={mark => { onSaved(mark); setSelectedId(mark.id); stopEditingMark(); }}
      onDeleted={id => { onDeleted(id); setSelectedId(null); stopEditingMark(); }} />}
    {!draft && !placing && !listOpen && selected && <MarkCard key={`${selected.id}/${selected.revision}`}
      mark={selected} editing={canEdit && editing} onClose={() => setSelectedId(null)}
      onEdit={() => { setDraft({ ...selected }); onEditing(true); }} />}
  </>;
}

export default function LoreMap() {
  const [search, setSearch] = useSearchParams();
  const world: World = search.get('world') === 'lumotarina' ? 'lumotarina' : 'noktarina';
  const markId = search.get('mark');
  const [atlas, setAtlas] = useState<{ canEdit: boolean; marks: Mark[] } | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    readAtlas(controller.signal)
      .then(data => { setAtlas(data); setError(''); })
      .catch(() => { if (!controller.signal.aborted) setError('Не удалось загрузить метки.'); });
    return () => controller.abort();
  }, [reload]);

  const marks = atlas?.marks.filter(mark => mark.world === world) ?? [];
  const linkedMark = marks.find(mark => mark.id === markId) ?? null;

  return <div className="lore-map-root">
    <header className="atlas-header">
      <Link className="atlas-home" to="/" aria-label="На главную">← <span>Главная</span></Link>
      <h1>Атлас мира</h1>
      <Link className="atlas-wiki" to="/lore?tab=wiki">Вики</Link>
    </header>
    <div className="atlas-worlds" role="group" aria-label="Выбор мира">
      {(Object.keys(worlds) as World[]).map(id => <button key={id} type="button" aria-pressed={id === world}
        disabled={locked && id !== world} onClick={() => {
          if (id !== world) setSearch({ world: id });
        }}>{worlds[id]}</button>)}
      {error && <span className="atlas-fetch-error" role="status">{error} <button type="button" onClick={() => setReload(value => value + 1)}>Повторить</button></span>}
      {!error && atlas && markId && !linkedMark && <span className="atlas-fetch-error" role="status">Метка недоступна.</span>}
    </div>
    <main className="atlas-map">
      <AtlasWorld key={`${world}/${markId ?? ''}`} world={world} marks={marks} canEdit={atlas?.canEdit ?? false}
        linkedMark={linkedMark} onEditing={setLocked} onReload={() => setReload(value => value + 1)}
        onSaved={saved => setAtlas(current => current && {
          ...current, marks: [...current.marks.filter(mark => mark.world !== saved.world || mark.id !== saved.id), saved],
        })}
        onDeleted={id => setAtlas(current => current && {
          ...current, marks: current.marks.filter(mark => mark.world !== world || mark.id !== id),
        })} />
    </main>
  </div>;
}
