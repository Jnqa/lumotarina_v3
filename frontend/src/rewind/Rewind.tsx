import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './Rewind.css'
import Reader from './components/reader'
import RewindEditor from './RewindEditor'
import Participants from './Participants'
import { useSession } from '../hooks/useSession'
import { API_BASE } from '../utils/session'
import { displayDate, heroInfo, imageUrl, normalize, type Hero, type Game } from './journal'

async function resolveHero(id: string, signal: AbortSignal) {
  const dot = id.indexOf('.')
  if (dot <= 0) return
  const path = [id.slice(0, dot), id.slice(dot + 1)].map(encodeURIComponent).join('/')
  const response = await fetch(API_BASE + '/characters/user/' + path + '?fields=name,picture', { credentials: 'include', signal })
  if (!response.ok) return
  const hero: Hero = await response.json()
  if (hero.name) return hero
}

function participants(game: Game, records: Record<string, Hero>) {
  const heroes = game.characters.map(heroInfo)
  game.charactersID.forEach((id, i) => {
    const hero = records[id]
    if (hero) heroes[i] = { ...hero, picture: hero.picture || heroes[i]?.picture }
  })
  return heroes.filter(hero => hero?.name)
}

export default function Rewind() {
  const { user, isLoggedIn, loading } = useSession()
  if (loading) return <div className="journal">Загрузка…</div>
  return <Journal key={String(user?.tgId) + ':' + user?.userId} loggedIn={isLoggedIn}
    tgId={String(user?.tgId || '')} userId={String(user?.userId || '')} />
}

function Journal({ loggedIn, tgId, userId }: { loggedIn: boolean; tgId: string; userId: string }) {
  const navigate = useNavigate()
  const [games, setGames] = useState<Game[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [active, setActive] = useState('')
  const [allowed, setAllowed] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [records, setRecords] = useState<Record<string, Hero>>({})
  const [search, setSearch] = useState<string | null>(null)
  const [saved, setSaved] = useState(new Map<string, string>())

  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    fetch(API_BASE + '/rewind-editor/access', { credentials: 'include', signal })
      .then(r => { if (!signal.aborted) setAllowed(r.ok) })
      .catch(() => { if (!signal.aborted) setAllowed(false) })
    fetch(API_BASE + '/get-lore/rewind', { cache: 'no-store', signal })
      .then(async response => {
        if (!response.ok) throw Error('Не удалось загрузить историю игр')
        const data = await response.json()
        if (!signal.aborted) setGames((Array.isArray(data) ? data : data.games || []).map(normalize))
      })
      .catch(err => { if (!signal.aborted) setError(err.message) })
      .finally(() => { if (!signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [])

  const items = useMemo(() => games.filter(game => game.public || allowed ||
    [tgId, userId].some(id => id && (game.allowedTgIds.includes(id) || game.allowedUserIds.includes(id)))
  ), [games, allowed, tgId, userId])

  useEffect(() => {
    const controller = new AbortController()
    const ids = new Set(items.flatMap(game => game.charactersID))
    for (const id of ids) {
      resolveHero(id, controller.signal).then(hero => {
        if (hero && !controller.signal.aborted) setRecords(current => ({ ...current, [id]: hero }))
      }).catch(() => { /* Сохраняем имена из журнала при недоступности профиля. */ })
    }
    return () => controller.abort()
  }, [items])

  const selected = items.find(game => game.id === active)
  const visible = items.filter(game => !search || [game.title, game.location, game.description, displayDate(game.date),
    ...participants(game, records).map(hero => hero.name), ...(game.tags || [])]
    .join(' ').toLowerCase().includes(search.trim().toLowerCase()))

  return <div className="journal">
    <div inert={!!selected || editing !== null}>
      <header className="journal-bar">
        <button aria-label="Назад" onClick={() => navigate('/')}>‹</button>
        <h1>История игр</h1>
        <button aria-label="Поиск" onClick={() => setSearch(search === null ? '' : null)}>
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="10" cy="10" r="7"/><path d="M15 15l7 7"/></svg>
        </button>
        {allowed && <button disabled={loading} aria-label="Новая игра" onClick={() => setEditing('')}>＋</button>}
      </header>
      {search !== null && <input autoFocus type="search" placeholder="Название, дата или участник" value={search} onChange={e => setSearch(e.target.value)} />}
      {!loggedIn && <p>Войдите, чтобы увидеть закрытые игры.</p>}
      {loading ? <p>Загрузка…</p> : error ? <p role="alert">{error}</p> : !visible.length && <p>Игры не найдены.</p>}
      {visible.map(game => {
        const cover = imageUrl(game.cover)
        return <article className="journal-entry" key={game.id}>
          {cover && <img className="journal-cover" src={cover} alt="" loading="lazy" onError={e => e.currentTarget.hidden = true} />}
          <div className="journal-caption">
            <time>{displayDate(game.date)}</time>
            <h2><button onClick={() => setActive(game.id)}>{game.title}<span>›</span></button></h2>
            {game.description && <p>{game.description}</p>}
            {game.tags?.length ? <small>{game.tags.join(' · ')}</small> : null}
          </div>
          <Participants heroes={participants(game, records)} />
        </article>
      })}
    </div>
    {selected && editing === null && <Reader game={selected} heroes={participants(selected, records)}
      draft={saved.get(selected.id)} onClose={() => setActive('')} onEdit={allowed ? () => setEditing(selected.id) : undefined} />}
    {allowed && editing !== null && <RewindEditor initialId={editing} onClose={() => setEditing(null)}
      onSaved={(game, body) => {
        setGames(list => list.some(g => g.id === game.id) ? list.map(g => g.id === game.id ? normalize(game) : g) : [...list, normalize(game)])
        setSaved(current => new Map(current).set(game.id, body))
        setActive(game.id)
        setSearch(null)
      }} />}
  </div>
}
