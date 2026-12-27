import { createContext, useContext } from 'react'

export type RoomMember = { ownerId: string; charId: string; name: string }
export type RoomFilter = 'all' | 'hurt'
export type RoomPosition = { key: string; top: number; scroll: number }

export const memberKey = ({ ownerId, charId }: RoomMember) => `${encodeURIComponent(ownerId)}/${encodeURIComponent(charId)}`
export const masterSheetPath = (member: RoomMember) => `/dm/${memberKey(member)}`

export const DMRoomContext = createContext<{
  members: RoomMember[]
  setMembers: (members: RoomMember[]) => void
  filter: RoomFilter
  setFilter: (filter: RoomFilter) => void
  position: RoomPosition | null
  setPosition: (position: RoomPosition | null) => void
  canWriteNote: (ownerId: string) => boolean
} | null>(null)

export const useDMRoom = () => useContext(DMRoomContext)

export function readMembers(key: string): RoomMember[] {
  const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(parsed)) return []
  return parsed.flatMap(value => {
    if (!value || !['string', 'number'].includes(typeof value.ownerId) || !['string', 'number'].includes(typeof value.charId)) return []
    const name = value.name || value.title || 'Персонаж'
    return [{ ownerId: String(value.ownerId), charId: String(value.charId), name: String(name) }]
  })
}
