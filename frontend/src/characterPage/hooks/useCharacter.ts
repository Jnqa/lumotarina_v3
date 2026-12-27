import { writeCharacter } from '../../utils/characterWrite'
import { useEffect, useState, useCallback, useRef } from 'react'

type StatType = { name: string; value: number }
export type QuestStatus = 'active' | 'completed' | 'frozen' | 'forgotten' | 'available'
type QuestType = { id: string; type: 'team' | 'private'; title: string; description: string; status: QuestStatus | boolean }
export type InventoryEntry = { id: string; name: string; qty?: number; description?: string }
export type CharacterType = {
  _revision?: string
  id?: string
  name: string
  title?: string
  race?: string
  avatar?: string
  hp?: number
  armor?: number
  lum?: number
  stats?: StatType[]
  classInfo?: string
  backstory?: string
  inventory?: Array<InventoryEntry | string>
  abilities?: Record<string, number>
  abilityPoints?: number
  class?: string
  picture?: string
  level?: number
  status?: string
  skillPoints?: number
  note?: string
  hpMax?: number
  story?: string
  skillpoints?: number
  skills?: Partial<Record<string, Array<{ name: string }>>>
  selectedElement?: string
  element?: string
  totalMaxHP?: number
  quests?: QuestType[]
}

export function getCharacterApiBase() {
  const runtime = (window as Window & { __RUNTIME__?: { VITE_API_BASE?: string } }).__RUNTIME__
  return runtime?.VITE_API_BASE || import.meta.env.VITE_API_BASE || 'http://localhost:3111'
}

export default function useCharacter(userId: string, charId: string) {
  const [character, setCharacter] = useState<CharacterType | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const read = useRef<AbortController | null>(null)
  const writing = useRef(false)
  const url = `${getCharacterApiBase()}/characters/user/${encodeURIComponent(userId)}/${encodeURIComponent(charId)}`

  const refresh = useCallback(async () => {
    if (writing.current) return
    read.current?.abort()
    const request = new AbortController()
    read.current = request
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(url, { signal: request.signal, credentials: 'include' })
      if (!res.ok) {
        const message = res.status === 401 ? 'Войдите, чтобы открыть лист.'
          : res.status === 403 ? 'У вас нет доступа к этому листу.'
          : res.status === 404 ? 'Персонаж не найден.' : 'Не удалось загрузить персонажа.'
        if (!request.signal.aborted) {
          if ([401, 403, 404].includes(res.status)) setCharacter(null)
          setError(message)
        }
        return null
      }
      const data: CharacterType = await res.json()
      data.name ||= data.title || 'Персонаж'
      if (!request.signal.aborted) setCharacter(data)
      return request.signal.aborted ? null : data
    } catch {
      if (!request.signal.aborted) setError('Не удалось загрузить персонажа')
      return null
    } finally {
      if (read.current === request && !request.signal.aborted) {
        read.current = null
        setLoading(false)
      }
    }
  }, [url])

  useEffect(() => {
    void refresh()
    return () => read.current?.abort()
  }, [refresh])

  const save = useCallback(async (patch: Partial<CharacterType>, snapshot: Pick<CharacterType, '_revision'>, method: 'PUT' | 'POST' = 'PUT') => {
    if (writing.current) throw new Error('Дождитесь окончания сохранения')
    writing.current = true
    read.current?.abort()
    read.current = null
    setLoading(false)
    setSaving(true)
    try {
      const res = await writeCharacter(method === 'POST' ? `${url}/note` : url, method, snapshot._revision, patch)
      if (!res.ok) {
        const message = [404, 409, 428].includes(res.status) ? await res.text()
          : res.status === 401 ? 'Сессия завершена. Войдите снова.'
          : res.status === 403 ? 'У вас нет права изменить этого персонажа.' : 'Не удалось сохранить изменения.'
        throw Object.assign(new Error(message), { status: res.status })
      }
      const { _revision } = await res.json()
      setCharacter(previous => {
        if (!previous) return previous
        const next = { ...previous, ...patch, _revision }
        // The character response derives max HP from the raw Constitution score.
        next.totalMaxHP = (next.hpMax || 0) + (next.abilities?.Constitution || 0)
        return next
      })
    } finally {
      writing.current = false
      setSaving(false)
    }
  }, [url])

  return { url, character, loading, saving, error, refresh, save }
}
