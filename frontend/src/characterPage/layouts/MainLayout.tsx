import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useParams } from 'react-router-dom'
import BottomNav from '../shared/BottomNav'
import CharacterPage from '../character/CharacterPage'
import PowersPage from '../powers/PowersPage'
import AbilitiesPage from '../abilities/AbilitiesPage'
import InventoryPage from '../inventory/InventoryPage'
import NotesPage from '../notes/NotesPage'
import SessionHeader from './SessionHeader'
import useCharacter, { getCharacterApiBase } from '../hooks/useCharacter'
import { CharacterSheetContext } from '../hooks/characterSheetContext'
import type { AbilitiesData } from '../../modules/CharacterPreview'
import type { ClassData } from '../../modules/ClassSkills'
import { useDMRoom } from '../../dm/roomState'
import './MainLayout.css'

export default function MainLayout({ master = false }: { master?: boolean }) {
  const { userId, charId } = useParams()
  if (!userId || !charId) return null
  const base = `/${master ? 'dm' : 'app'}/${encodeURIComponent(userId)}/${encodeURIComponent(charId)}`
  return <CharacterSheet key={base} userId={userId} charId={charId} base={base} master={master} />
}

function CharacterSheet({ userId, charId, base, master }: { userId: string; charId: string; base: string; master: boolean }) {
  const sheet = useCharacter(userId, charId)
  const room = useDMRoom()
  const location = useLocation()
  const path = location.pathname.split('/').filter(Boolean).slice(3).join('/').toLowerCase()
  const editing = path === 'edit' || path === 'character/edit'
  const active = path === 'powers' || path === 'abilities' || path === 'inventory' || path === 'notes' ? path : 'character'
  const content = useRef<HTMLElement>(null)
  const [abilitiesData, setAbilitiesData] = useState<AbilitiesData>({})
  const [loadedClass, setLoadedClass] = useState<{ id: string; data: ClassData | null } | null>(null)
  const classId = sheet.character?.class
  const ready = Boolean(sheet.character)
  const api = getCharacterApiBase()

  useEffect(() => {
    const request = new AbortController()
    fetch(`${api}/characters/abilities`, { signal: request.signal })
      .then(response => {
        if (!response.ok) throw new Error('abilities')
        return response.json()
      })
      .then(data => { if (!request.signal.aborted) setAbilitiesData(data) })
      .catch(() => {})
    return () => request.abort()
  }, [api])

  useEffect(() => {
    if (!classId) return
    const request = new AbortController()
    fetch(`${api}/classes/${encodeURIComponent(classId)}`, { signal: request.signal })
      .then(response => {
        if (!response.ok) throw new Error('class')
        return response.json()
      })
      .then(data => { if (!request.signal.aborted) setLoadedClass({ id: classId, data }) })
      .catch(() => { if (!request.signal.aborted) setLoadedClass({ id: classId, data: null }) })
    return () => request.abort()
  }, [api, classId])

  useLayoutEffect(() => {
    const scroller = content.current
    if (!scroller) return
    const desktop = window.matchMedia('(min-width: 1024px)').matches
    const section = !editing && desktop && active !== 'character'
      ? scroller.querySelector<HTMLElement>(`#sheet-${active}`)
      : null
    scroller.scrollTop = section
      ? scroller.scrollTop + section.getBoundingClientRect().top - scroller.getBoundingClientRect().top
      : 0
  }, [active, editing, ready])

  const matchingClass = loadedClass?.id === classId ? loadedClass : null
  return (
    <CharacterSheetContext.Provider value={{
      ...sheet,
      abilitiesData,
      classData: matchingClass?.data ?? null,
      classError: matchingClass && !matchingClass.data ? 'Не удалось загрузить древо умений' : null,
      base,
      master,
      canWriteNote: !master || Boolean(room?.canWriteNote(userId)),
    }}>
      <div className="main-layout">
        <SessionHeader base={base} editing={editing} />
        {sheet.error && ready && <div className="sheet-feedback" role="status">{sheet.error}</div>}
        <main className="main-content" ref={content}>
          {!ready && <p className="sheet-feedback" role="status">{sheet.loading ? 'Загрузка…' : sheet.error}</p>}
          {ready && (
            <div className="sheet-grid" data-active={active} hidden={editing}>
              <div className="sheet-column sheet-overview">
                <section id="sheet-character" aria-label="Карточка персонажа"><CharacterPage /></section>
                <section id="sheet-abilities" aria-label="Навыки и способности"><AbilitiesPage /></section>
              </div>
              <div className="sheet-column sheet-tree">
                <section id="sheet-powers" aria-label="Древо умений"><PowersPage /></section>
              </div>
              <div className="sheet-column sheet-belongings">
                <section id="sheet-inventory" aria-label="Инвентарь"><InventoryPage /></section>
                <section id="sheet-notes" aria-label="Заметки"><NotesPage /></section>
              </div>
            </div>
          )}
          {editing && <div className="sheet-editor"><Outlet /></div>}
        </main>
        {!editing && <BottomNav active={active} base={base} />}
      </div>
    </CharacterSheetContext.Provider>
  )
}
