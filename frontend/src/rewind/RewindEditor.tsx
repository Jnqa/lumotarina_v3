import { useEffect, useState } from 'react';
import './RewindEditor.css';

type Game = {
  id: string;
  title: string;
  date: string;
  description: string;
  characters: string[];
  charactersID: string[];
  content: string;
  public: boolean;
  allowedUserIds: string[];
  allowedTgIds: string[];
};
type EditorCharacter = { id: string; name: string; picture?: string };
type EditorUser = { tgId: string; displayName: string; username: string; characters: EditorCharacter[] };

const API_BASE = (() => {
  const runtime = (window as any).__RUNTIME__;
  return runtime?.VITE_API_BASE || (import.meta as any).env?.VITE_API_BASE || 'http://localhost:3111';
})();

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

function updateCharactersFrontmatter(raw: string, names: string[]) {
  const value = `characters: [${names.map(name => `"${name.replace(/"/g, '\\"')}"`).join(', ')}]`;
  const frontmatter = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!frontmatter) {
    return `---\ntitle: ${gameTitleFromContent(raw)}\n${value}\n---\n\n${raw.trimStart()}`;
  }
  const metadata = frontmatter[1].match(/^characters:\s*.*$/m)
    ? frontmatter[1].replace(/^characters:\s*.*$/m, value)
    : `${frontmatter[1]}\n${value}`;
  return raw.replace(frontmatter[1], metadata);
}

function gameTitleFromContent(raw: string) {
  return raw.match(/^title:\s*(.*)$/m)?.[1]?.trim() || 'Новая игра';
}

export default function RewindEditor({ onClose }: { onClose: () => void }) {
  const [games, setGames] = useState<Game[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [game, setGame] = useState<Game>(emptyGame());
  const [fileName, setFileName] = useState('game-new.md');
  const [content, setContent] = useState('');
  const [newGame, setNewGame] = useState(false);
  const [loading, setLoading] = useState(true);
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
      if (list[0]) setSelectedId(list[0].id);
    }).catch(err => setError(err.message)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    request('/rewind-editor/users').then(data => setUsers(data.users || [])).catch(err => setError(err.message));
  }, []);

  useEffect(() => {
    if (!selectedId || newGame) return;
    setLoading(true);
    request(`/rewind-editor/games/${encodeURIComponent(selectedId)}`).then(data => {
      setGame(data.game);
      setFileName(data.fileName);
      setContent(data.content);
      setSelectedAccessIds([...new Set([...(data.game.allowedUserIds || []), ...(data.game.allowedTgIds || [])].map(String))]);
      setSelectedCharacterIds((data.game.charactersID || []).map(String));
      setPeopleOpen(false);
      setNotice('');
    }).catch(err => setError(err.message)).finally(() => setLoading(false));
  }, [selectedId, newGame]);

  const update = <K extends keyof Game>(key: K, value: Game[K]) => setGame(current => ({ ...current, [key]: value }));

  const save = async () => {
    setSaving(true); setError(''); setNotice('');
    try {
      const nextGame = { ...game, allowedUserIds: selectedAccessIds, allowedTgIds: [], charactersID: selectedCharacterIds, characters: selectedCharacterIds.map(id => users.flatMap(user => user.characters.map(character => ({ ...character, owner: user.tgId }))).find(character => `${character.owner}.${character.id}` === id)?.name || id) };
      const data = await request(`/rewind-editor/games/${encodeURIComponent(game.id)}`, { method: 'PUT', body: JSON.stringify({ game: nextGame, content }) });
      setGames(current => current.map(item => item.id === game.id ? data.game : item));
      setGame(data.game); setNotice('Игра и rewind.json сохранены в S3');
    } catch (err) { setError((err as Error).message); } finally { setSaving(false); }
  };

  const create = async () => {
    setSaving(true); setError(''); setNotice('');
    try {
      const nextGame = { ...game, id: `game-${game.date}`, allowedUserIds: selectedAccessIds, allowedTgIds: [], charactersID: selectedCharacterIds, characters: selectedCharacterIds.map(id => users.flatMap(user => user.characters.map(character => ({ ...character, owner: user.tgId }))).find(character => `${character.owner}.${character.id}` === id)?.name || id) };
      const data = await request('/rewind-editor/games', { method: 'POST', body: JSON.stringify({ game: nextGame, fileName: `game-${game.date}.md`, content }) });
      setGames(current => [...current, data.game]); setSelectedId(data.game.id); setNewGame(false); setGame(data.game); setNotice('Игра создана и сохранена в S3');
    } catch (err) { setError((err as Error).message); } finally { setSaving(false); }
  };

  const startNew = () => { setNewGame(true); setSelectedId(''); setGame(emptyGame()); setFileName(''); setSelectedAccessIds([]); setSelectedCharacterIds([]); setContent('---\ntitle: Новая игра\ncharacters: []\ndate: 2026-09-10\n---\n\n'); setNotice(''); };
  const isReady = Boolean(game.date && game.title && (!newGame || /^\d{4}-\d{2}-\d{2}$/.test(game.date)));
  const visibleUsers = users.filter(user => `${user.displayName} ${user.username} ${user.tgId}`.toLowerCase().includes(userSearch.toLowerCase()));
  const toggleAccess = (tgId: string) => setSelectedAccessIds(current => current.includes(tgId) ? current.filter(id => id !== tgId) : [...current, tgId]);
  const toggleCharacter = (tgId: string, characterId: string) => {
    const value = `${tgId}.${characterId}`;
    setSelectedCharacterIds(current => current.includes(value) ? current.filter(id => id !== value) : [...current, value]);
    setSelectedAccessIds(current => current.includes(tgId) ? current : [...current, tgId]);
  };
  const selectedCharacterNames = selectedCharacterIds.map(id => users
    .flatMap(user => user.characters.filter(Boolean).map(character => ({ ...character, owner: user.tgId })))
    .find(character => `${character.owner}.${character.id}` === id)?.name || id);
  const applyCharacters = () => {
    setContent(current => updateCharactersFrontmatter(current, selectedCharacterNames));
    setPeopleOpen(false);
    setNotice('Персонажи добавлены в frontmatter');
  };

  return <div className="rewind-editor">
    <header className="rewind-editor__header"><div><h1>Редактор Rewind</h1><p>Манифест и тексты игр хранятся в S3</p></div><button onClick={onClose}>Закрыть</button></header>
    {error && <div className="rewind-editor__error">{error}</div>}
    <div className="rewind-editor__layout">
      <aside className="rewind-editor__list"><button className="rewind-editor__new" onClick={startNew}>+ Новая игра</button>{games.map(item => <button key={item.id} className={!newGame && item.id === selectedId ? 'active' : ''} onClick={() => { setNewGame(false); setSelectedId(item.id); }}>{item.title || item.id}</button>)}</aside>
      <main className="rewind-editor__main">
        {loading && !newGame ? <p>Загрузка...</p> : <>
          <div className="rewind-editor__fields">
            <label>Название<input value={game.title} onChange={event => update('title', event.target.value)} /></label>
            <label>Дата<input type="date" value={game.date} onChange={event => update('date', event.target.value)} /></label>
            <span className="rewind-editor__generated">ID: {newGame ? `game-${game.date || 'YYYY-MM-DD'}` : game.id}<br />Файл: {newGame ? `game-${game.date || 'YYYY-MM-DD'}.md` : fileName}</span>
          </div>
          <label>Описание<textarea className="rewind-editor__short" value={game.description} onChange={event => update('description', event.target.value)} /></label>
          <details className="rewind-editor__people" open={peopleOpen} onToggle={event => setPeopleOpen(event.currentTarget.open)}><summary>Доступ и персонажи <span>{selectedCharacterNames.length} выбрано</span></summary><div className="rewind-editor__people-body"><input className="rewind-editor__search" value={userSearch} onChange={event => setUserSearch(event.target.value)} placeholder="Поиск пользователя..." />{visibleUsers.map(user => <div className="rewind-editor__user" key={user.tgId}><label className="rewind-editor__access"><input type="checkbox" checked={selectedAccessIds.includes(user.tgId)} onChange={() => toggleAccess(user.tgId)} /> {user.displayName} <small>({user.tgId})</small></label>{user.characters.filter(Boolean).map(character => <label className="rewind-editor__character" key={`${user.tgId}.${character.id}`}><input type="checkbox" checked={selectedCharacterIds.includes(`${user.tgId}.${character.id}`)} onChange={() => toggleCharacter(user.tgId, character.id)} /> {character.name}</label>)}</div>)}</div><button type="button" className="rewind-editor__apply-people" onClick={applyCharacters}>Применить персонажей</button></details>
          <label className="rewind-editor__checkbox"><input type="checkbox" checked={game.public} onChange={event => update('public', event.target.checked)} /> Доступна всем</label>
          <label>Текст игры<textarea className="rewind-editor__content" value={content} onChange={event => setContent(event.target.value)} spellCheck={false} /></label>
          <div className="rewind-editor__actions"><span>{notice}</span><button className="rewind-editor__save" disabled={saving || !isReady} onClick={newGame ? create : save}>{saving ? 'Сохранение...' : newGame ? 'Создать игру' : 'Сохранить игру'}</button></div>
        </>}
      </main>
    </div>
  </div>;
}
