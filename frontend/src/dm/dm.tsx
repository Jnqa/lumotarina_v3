import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getCharacterApiBase } from '../characterPage/hooks/useCharacter'
import type { CharacterType } from '../characterPage/hooks/useCharacter'
import { makeQuest } from '../characterPage/quests/makeQuest'
import { writeCharacter } from '../utils/characterWrite'
import CharacterCard from './components/CharacterCard'
import QuickModal from './components/QuickModal'
import { masterSheetPath, memberKey, useDMRoom } from './roomState'
import type { RoomFilter, RoomMember } from './roomState'
import './dm.css'

type AvailableCharacter = RoomMember & { ownerDisplayName?: string; picture?: string }

export default function DM() {
  const room = useDMRoom()!
  const { members, setMembers, filter, position, setPosition } = room
  const api = getCharacterApiBase()
  const [characters, setCharacters] = useState<AvailableCharacter[]>([])
  const [sheets, setSheets] = useState<Record<string, CharacterType>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showAvailable, setShowAvailable] = useState(false)
  const [showQuick, setShowQuick] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const cards = useRef<HTMLDivElement>(null)
  const filterControl = useRef<HTMLSelectElement>(null)
  const restored = useRef(false)

  useEffect(() => {
    const request = new AbortController()
    async function load() {
      try {
        const response = await fetch(`${api}/characters/list`, { credentials: 'include', signal: request.signal })
        if (!response.ok) throw new Error('Не удалось загрузить список персонажей.')
        const data: AvailableCharacter[] = await response.json()
        if (!request.signal.aborted) setCharacters(data)
      } catch (cause) {
        if (!request.signal.aborted) {
          setCharacters([])
          setError(cause instanceof Error ? cause.message : 'Не удалось загрузить список персонажей.')
        }
      }
    }
    void load()
    return () => request.abort()
  }, [api, refresh])

  useEffect(() => {
    const request = new AbortController()
    async function load() {
      const entries = await Promise.all(members.map(async member => {
        const key = memberKey(member)
        try {
          const response = await fetch(`${api}/characters/user/${key}`, { credentials: 'include', signal: request.signal })
          if (response.ok) return [key, await response.json()] as const
        } catch { /* Other participants may still be available. */ }
        return null
      }))
      if (request.signal.aborted) return
      setSheets(Object.fromEntries(entries.flatMap(entry => entry ? [entry] : [])))
      setLoading(false)
    }
    void load()
    return () => request.abort()
  }, [api, members, refresh])

  useLayoutEffect(() => {
    if (loading || restored.current || !position) return
    restored.current = true
    const card = Array.from(cards.current?.children ?? []).find(element => element.getAttribute('data-member') === position.key)
    const link = card?.querySelector<HTMLAnchorElement>('a[data-open-sheet]')
    if (card && link) {
      link.focus({ preventScroll: true })
      const top = window.scrollY + card.getBoundingClientRect().top - position.top
      window.scrollTo({ top, behavior: 'instant' })
    } else {
      filterControl.current?.focus({ preventScroll: true })
      window.scrollTo({ top: position.scroll, behavior: 'instant' })
    }
  }, [loading, position])

  function rememberPosition(member: RoomMember, card: HTMLElement | null) {
    setPosition({ key: card ? memberKey(member) : '', top: card?.getBoundingClientRect().top ?? 0, scroll: window.scrollY })
  }

  function toggleMember(character: AvailableCharacter) {
    const key = memberKey(character)
    const inRoom = members.some(member => memberKey(member) === key)
    setMembers(inRoom ? members.filter(member => memberKey(member) !== key) : [...members, {
      ownerId: character.ownerId, charId: character.charId, name: character.name,
    }])
  }

  async function handleCreateQuest(input: { title: string; description: string }) {
    if (!members.length) throw new Error('Добавьте участников в комнату.')
    const quest = makeQuest({ ...input, type: 'team' })
    const failures: string[] = []
    for (const member of members) {
      const key = memberKey(member)
      const character = sheets[key]
      if (!character) {
        failures.push(member.name)
        continue
      }
      try {
        const quests = [...(character.quests || []), quest]
        const response = await writeCharacter(`${api}/characters/user/${key}`, 'PUT', character._revision, { quests })
        if (!response.ok) throw new Error('Не удалось записать квест.')
        const { _revision } = await response.json()
        setSheets(previous => ({ ...previous, [key]: { ...character, quests, _revision } }))
      } catch {
        failures.push(member.name)
      }
    }
    if (failures.length) throw new Error(`Проверьте квесты команды. Запись не подтверждена для: ${failures.join(', ')}.`)
  }

  const visible = members.filter(member => {
    const sheet = sheets[memberKey(member)]
    const max = sheet?.totalMaxHP ?? sheet?.hpMax
    return filter === 'all' || (max !== undefined && sheet?.hp !== undefined && sheet.hp < max)
  })

  return <div className="dm-root">
    <header className="dm-header">
      <h1>Комната Мастера</h1>
      <div className="dm-actions">
        <Link className="dm-btn" to="/">← Назад</Link>
        <button className="dm-btn" onClick={() => setShowQuick(true)}>Магия</button>
        <button className="dm-btn" onClick={() => setShowAvailable(true)}>Участники</button>
        <button className="dm-btn" disabled={loading} onClick={() => { setError(''); setLoading(true); setRefresh(value => value + 1) }}>Обновить</button>
      </div>
    </header>
    <main className="dm-container">
      <div className="dm-list-heading">
        <h2>Персонажи</h2>
        <label>Показать <select ref={filterControl} value={filter} onChange={event => room.setFilter(event.target.value as RoomFilter)}>
          <option value="all">Всех</option>
          <option value="hurt">С неполным HP</option>
        </select></label>
      </div>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Загружаем персонажей…</p>}
      <div className="dm-grid" ref={cards}>
        {visible.map(member => <CharacterCard key={memberKey(member)} member={member} sheet={sheets[memberKey(member)]}
          onOpen={card => rememberPosition(member, card)} />)}
      </div>
      {!loading && !visible.length && <p className="dm-empty">{members.length ? 'Нет персонажей с неполным HP.' : 'Добавьте персонажей через «Участники».'}</p>}
    </main>
    {showAvailable && <div className="dm-modal-backdrop" onClick={() => setShowAvailable(false)}>
      <section className="dm-participants" role="dialog" aria-modal="true" aria-label="Участники" onClick={event => event.stopPropagation()}>
        <div className="dm-list-heading"><h2>Участники</h2><button className="dm-btn" onClick={() => setShowAvailable(false)}>Закрыть</button></div>
        <ul>{characters.map(character => {
          const inRoom = members.some(member => memberKey(member) === memberKey(character))
          return <li key={memberKey(character)}>
            <div><strong>{character.name}</strong><br /><small>{character.ownerDisplayName}</small></div>
            <div className="dm-actions">
              <button className="dm-btn" aria-label={`${inRoom ? 'Убрать' : 'Добавить'}: ${character.name}`} onClick={() => toggleMember(character)}>{inRoom ? 'Убрать' : 'Добавить'}</button>
              <Link className="dm-btn" to={masterSheetPath(character)} onClick={() => rememberPosition(character, null)}>Лист</Link>
            </div>
          </li>
        })}</ul>
      </section>
    </div>}
    {showQuick && <QuickModal apiBase={api} onClose={() => setShowQuick(false)} onCreateQuest={handleCreateQuest} />}
  </div>
}
