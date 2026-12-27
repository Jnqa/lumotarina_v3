import type { QuestType } from './types/quest'

export function makeQuest(input: Pick<QuestType, 'title' | 'description' | 'type'>): QuestType {
  const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join('')
  return { ...input, id, status: 'active' }
}
