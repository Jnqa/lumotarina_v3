import { useRef, useEffect, useState } from 'react';
import './RewindEditor.css';

import { API_BASE } from '../utils/session'
import { heroInfo, imageUrl, normalize, illustrate, type Game } from './journal'
import Reader from './components/reader'

type EditorCharacter = { id: string; name: string; picture?: string };
type EditorUser = { tgId: string; displayName: string; username: string; characters: EditorCharacter[] };

async function request(path: string, options?: RequestInit) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Ошибка ${response.status}`);
  return data;
}

function emptyGame(): Game {
  return { id: '', title: '', date: '', description: '', characters: [], charactersID: [], content: '', public: false, allowedUserIds: [], allowedTgIds: [] };
}

function withMetadata(raw: string, game: Game) {
  const match = raw.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  const fields = { title: game.title, date: game.date, characters: JSON.stringify(game.characters.map(c => heroInfo(c).name)) }
  let meta = match?.[1] || ''
  for (const [key, value] of Object.entries(fields)) {
    const field = new RegExp('^' + key + ':.*$', 'm')
    const line = key + ': ' + value
    meta = field.test(meta) ? meta.replace(field, () => line) : meta + '\n' + line
  }
  return '---\n' + meta.trim() + '\n---\n' + (match ? raw.slice(match[0].length) : '\n' + raw)
}

type Props = { initialId: string; onClose: () => void; onSaved: (game: Game, content: string) => void }

export default function RewindEditor({ initialId, onClose, onSaved }: Props) {
  const textarea = useRef<HTMLTextAreaElement>(null)
  const [preview, setPreview] = useState(false)
  const [link, setLink] = useState('')
  const [caption, setCaption] = useState('')
  const [games, setGames] = useState<Game[]>([]);
  const [selectedId, setSelectedId] = useState(initialId);
  const [game, setGame] = useState<Game>(emptyGame());
  const [fileName, setFileName] = useState('game-new.md');
  const [content, setContent] = useState('');
  const [newGame, setNewGame] = useState(!initialId);
  const [loading, setLoading] = useState(!!initialId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [users, setUsers] = useState<EditorUser[]>([]);
  const [selectedAccessIds, setSelectedAccessIds] = useState<string[]>([]);
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<string[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [peopleOpen, setPeopleOpen] = useState(false);

  useEffect(() => {
    request('/rewind-editor/games').then(data => {
      const list = data.games || [];
      setGames(list);
    }).catch(err => setError(err.message));
  }, []);

  useEffect(() => {
    request('/rewind-editor/users').then(data => setUsers(data.users || [])).catch(err => setError(err.message));
  }, []);

  useEffect(() => {
    if (!selectedId || newGame) return;
    let stale = false
    setLoading(true);
    setGame(emptyGame())
    setContent('')
    setError('')
    setLink('')
    setCaption('')
    request(`/rewind-editor/games/${encodeURIComponent(selectedId)}`).then(data => {
      if (stale) return
      const loaded = normalize(data.game)
      setGame(loaded);
      setFileName(data.fileName);
      const header = data.content.match(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0] || ''
      const body = data.content.slice(header.length)
      setContent(header + (body.trim() ? illustrate(loaded, body) : body))
      setSelectedAccessIds([...new Set([...(data.game.allowedUserIds || []), ...loaded.allowedTgIds].map(String))]);
      setSelectedCharacterIds((data.game.charactersID || []).map(String));
      setPeopleOpen(false);

    }).catch(err => { if (!stale) setError(err.message) }).finally(() => { if (!stale) setLoading(false) });
    return () => { stale = true }
  }, [selectedId, newGame]);

  const update = <K extends keyof Game>(key: K, value: Game[K]) => setGame(current => ({ ...current, [key]: value }));


  const chosen = selectedCharacterIds.map(id => {
    const user = users.find(u => id.startsWith(u.tgId + '.'))
    const hero = user?.characters.find(c => c && user.tgId + '.' + c.id === id)
    const old = game.characters[game.charactersID.indexOf(id)]
    return hero || (old ? heroInfo(old) : { name: id })
  })
  const extra = game.characters.slice(game.charactersID.length)
  let newId = 'game-' + game.date
  for (let n = 2; games.some(g => g.id === newId); n++) newId = 'game-' + game.date + '-' + n
  const nextGame = {
    ...game, id: newGame ? newId : game.id, autoIllustration: false,
    allowedUserIds: selectedAccessIds, allowedTgIds: [], charactersID: selectedCharacterIds,
    characters: [...chosen.map((hero, i) => {
      const old = game.characters[game.charactersID.indexOf(selectedCharacterIds[i])]
      return typeof old === 'object' && old.picture ? { ...old, name: hero.name } : hero.name
    }), ...extra],
  }
  const save = async () => {
    setSaving(true); setError(''); setNotice('')
    try {
      const body = withMetadata(content, nextGame)
      const data = await request('/rewind-editor/games' + (newGame ? '' : '/' + encodeURIComponent(game.id)), {
        method: newGame ? 'POST' : 'PUT',
        body: JSON.stringify({ game: nextGame, fileName: nextGame.id + '.md', content: body }),
      })
      if (!data.game?.id) throw Error('Нет подтверждения сохранения')
      setGames(list => newGame ? [...list, data.game] : list.map(g => g.id === game.id ? data.game : g))
      setGame(normalize(data.game))
      setContent(body)
      setSelectedId(data.game.id)
      setNewGame(false)
      setNotice('Игра сохранена')
      onSaved(data.game, body)
    } catch (err) { setError((err as Error).message) } finally { setSaving(false) }
  }

  function insert(url: string) {
    const header = content.match(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0] || ''
    const cursor = textarea.current?.selectionStart ?? content.length
    const at = cursor < header.length ? content.length : cursor
    const markdown = '\n\n![' + caption.replace(/[[\]]/g, '') + '](' + url + ')\n\n'
    setContent(content.slice(0, at) + markdown + content.slice(at))
    setLink('')
    setCaption('')
    requestAnimationFrame(() => {
      textarea.current?.focus()
      textarea.current?.setSelectionRange(at + markdown.length, at + markdown.length)
    })
  }

  async function upload(file: File, cover: boolean) {
    setError('')
    if (file.size > 6 * 1024 * 1024) return setError('Файл больше 6 МБ')
    setSaving(true)
    try {
      const result: { url: string } = await request('/rewind-editor/images', {
        method: 'POST', headers: { 'Content-Type': file.type }, body: file,
      })
      if (!imageUrl(result.url)) throw Error('Ссылка на изображение не получена')
      if (cover) update('cover', result.url)
      else insert(result.url)
    } catch (err) { setError((err as Error).message) } finally { setSaving(false) }
  }

  const fileInput = (cover: boolean) => <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void upload(file, cover)
  }} />
  const startNew = () => {
    setLoading(false); setNewGame(true); setSelectedId(''); setGame(emptyGame()); setFileName('')
    setSelectedAccessIds([]); setSelectedCharacterIds([]); setContent(''); setNotice('')
    setLink(''); setCaption(''); setError(''); setPeopleOpen(false)
  }
  const isReady = !!(game.date && game.title.trim() && (newGame || game.id) && (!game.cover || imageUrl(game.cover)))
  const visibleUsers = users.filter(user => `${user.displayName} ${user.username} ${user.tgId}`.toLowerCase().includes(userSearch.toLowerCase()));
  const toggleAccess = (tgId: string) => setSelectedAccessIds(current => current.includes(tgId) ? current.filter(id => id !== tgId) : [...current, tgId]);
  const toggleCharacter = (tgId: string, characterId: string) => {
    const value = `${tgId}.${characterId}`;
    setSelectedCharacterIds(current => current.includes(value) ? current.filter(id => id !== value) : [...current, value]);
    setSelectedAccessIds(current => current.includes(tgId) ? current : [...current, tgId]);
  };

  return <>
    {preview && <Reader game={nextGame} heroes={[...chosen, ...extra.map(heroInfo)]} draft={content} onClose={() => setPreview(false)} />}
    <div className="rewind-editor" inert={preview || saving}>
    <header className="rewind-editor__header"><div><h1>Редактор истории</h1><p>Игра и материалы</p></div><button onClick={onClose}>Закрыть</button></header>
    {error && <div className="rewind-editor__error">{error}</div>}
    <div className="rewind-editor__layout">
      <aside className="rewind-editor__list"><button className="rewind-editor__new" onClick={startNew}>+ Новая игра</button>{games.map(item => <button key={item.id} className={!newGame && item.id === selectedId ? 'active' : ''} onClick={() => { setNotice(''); setNewGame(false); setSelectedId(item.id); }}>{item.title || item.id}</button>)}</aside>
      <main className="rewind-editor__main">
        {loading && !newGame ? <p>Загрузка...</p> : <>
          <div className="rewind-editor__fields">
            <label>Название<input value={game.title} onChange={event => update('title', event.target.value)} /></label>
            <label>Дата<input type="date" value={game.date} onChange={event => update('date', event.target.value)} /></label>
          <span className="rewind-editor__generated">{newGame && !game.date ? 'Выберите дату игры' : <>ID: {newGame ? newId : game.id}<br />Файл: {newGame ? newId + '.md' : fileName}</>}</span>
          </div>
          <label>Место действия<input value={game.location || ''} onChange={e => update('location', e.target.value)} /></label>
          <label>Обложка<input placeholder="https://… или /путь" value={game.cover || ''} onChange={e => update('cover', e.target.value)} /></label>
          {game.cover && !imageUrl(game.cover) && <span>Введите ссылку без пробелов или путь от корня сайта.</span>}
          {imageUrl(game.cover) && <img className="rewind-editor__cover" src={game.cover} alt="Обложка" />}
          <small>Загруженные изображения доступны по прямой ссылке даже у закрытых игр. Только игровые иллюстрации, до 6 МБ.</small>
          <label>Загрузить обложку{fileInput(true)}</label>
          <label>Описание<textarea className="rewind-editor__short" value={game.description} onChange={event => update('description', event.target.value)} /></label>
          <details className="rewind-editor__people" open={peopleOpen} onToggle={event => setPeopleOpen(event.currentTarget.open)}><summary>Доступ и персонажи <span>{chosen.length} выбрано</span></summary><div className="rewind-editor__people-body"><input className="rewind-editor__search" value={userSearch} onChange={event => setUserSearch(event.target.value)} placeholder="Поиск пользователя..." />{visibleUsers.map(user => <div className="rewind-editor__user" key={user.tgId}><label className="rewind-editor__access"><input type="checkbox" checked={selectedAccessIds.includes(user.tgId)} onChange={() => toggleAccess(user.tgId)} /> {user.displayName} <small>({user.tgId})</small></label>{user.characters.filter(Boolean).map(character => <label className="rewind-editor__character" key={`${user.tgId}.${character.id}`}><input type="checkbox" checked={selectedCharacterIds.includes(`${user.tgId}.${character.id}`)} onChange={() => toggleCharacter(user.tgId, character.id)} /> {character.name}</label>)}</div>)}</div></details>
          <label className="rewind-editor__checkbox"><input type="checkbox" checked={game.public} onChange={event => update('public', event.target.checked)} /> Доступна всем</label>
          <label>Текст игры<textarea ref={textarea} className="rewind-editor__content" value={content} onChange={event => setContent(event.target.value)} spellCheck={false} /></label>
          <small>Поставьте курсор между абзацами. Загрузите иллюстрацию или вставьте ссылку. Для удаления уберите строку ![…](…) из текста.</small>
          <label>Описание изображения<input value={caption} onChange={e => setCaption(e.target.value)} /></label>
          <label>Загрузить в текст{fileInput(false)}</label>
          <label>Ссылка на иллюстрацию<input value={link} onChange={e => setLink(e.target.value)} /></label>
          <button disabled={!imageUrl(link)} onClick={() => insert(imageUrl(link))}>Вставить по ссылке</button>
          <button onClick={() => setPreview(true)}>Предпросмотр</button>
          {error && <div role="alert" className="rewind-editor__error">{error}</div>}
          <div className="rewind-editor__actions"><span>{notice}</span><button className="rewind-editor__save" disabled={saving || !isReady} onClick={save}>{saving ? 'Сохранение...' : newGame ? 'Создать игру' : 'Сохранить игру'}</button></div>
        </>}
      </main>
    </div>
  </div></>;
}
