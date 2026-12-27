import { useEffect, useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { getCharacterApiBase } from '../characterPage/hooks/useCharacter'
import { DMRoomContext, readMembers } from './roomState'
import type { RoomFilter, RoomPosition } from './roomState'

type Access = { id: string; isAdmin: boolean; isMaster: boolean }

export default function DMRoomRoute() {
  const [access, setAccess] = useState<Access | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const request = new AbortController()
    async function verify() {
      try {
        const response = await fetch(`${getCharacterApiBase()}/auth/me`, { credentials: 'include', signal: request.signal })
        if (response.status === 401) throw new Error('Войдите, чтобы открыть Комнату Мастера.')
        if (!response.ok) throw new Error('Не удалось проверить доступ к комнате.')
        const session = await response.json()
        const id = session.user?.tgId
        if (!['string', 'number'].includes(typeof id) || (!session.isMaster && !session.isAdmin)) {
          throw new Error('Комната доступна мастеру и администраторам.')
        }
        if (!request.signal.aborted) setAccess({ id: String(id), isAdmin: session.isAdmin, isMaster: session.isMaster })
      } catch (cause) {
        if (!request.signal.aborted) setError(cause instanceof Error ? cause.message : 'Не удалось проверить доступ к комнате.')
      }
    }
    void verify()
    return () => request.abort()
  }, [])

  if (!access) return <main className="dm-root dm-access">
    <p role="status">{error || 'Проверяем доступ к Комнате Мастера…'}</p>
    <Link to="/">На главную</Link>
  </main>
  return <Room key={access.id} access={access} />
}

function Room({ access }: { access: Access }) {
  const lobbyKey = `dm_lobby:${access.id}`
  const viewKey = `dm_view:${access.id}`
  const [members, setMembers] = useState(() => {
    try {
      if (localStorage.getItem(lobbyKey) !== null || !access.isMaster) return readMembers(lobbyKey)
      return readMembers('dm_lobby')
    } catch { return [] }
  })
  useEffect(() => {
    try {
      localStorage.setItem(lobbyKey, JSON.stringify(members))
      if (access.isMaster) localStorage.removeItem('dm_lobby')
    } catch { /* The roster still works in the current tab. */ }
  }, [access.isMaster, lobbyKey, members])

  const [view, setView] = useState<{ filter: RoomFilter; position: RoomPosition | null }>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(viewKey) ?? 'null')
      return { filter: saved?.filter === 'hurt' ? 'hurt' : 'all', position: saved?.position ?? null }
    } catch { return { filter: 'all', position: null } }
  })
  useEffect(() => {
    try { sessionStorage.setItem(viewKey, JSON.stringify(view)) }
    catch { /* The view can still be restored while the room is mounted. */ }
  }, [viewKey, view])

  return <DMRoomContext.Provider value={{
    members, setMembers,
    filter: view.filter, setFilter: filter => setView({ filter, position: null }),
    position: view.position, setPosition: position => setView(previous => ({ ...previous, position })),
    canWriteNote: ownerId => access.isAdmin || access.id === ownerId,
  }}>
    <Outlet />
  </DMRoomContext.Provider>
}
