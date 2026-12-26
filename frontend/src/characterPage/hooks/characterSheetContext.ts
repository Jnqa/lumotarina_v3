import { createContext, useContext } from 'react'
import type useCharacter from './useCharacter'
import type { AbilitiesData } from '../../modules/CharacterPreview'
import type { ClassData } from '../../modules/ClassSkills'

export const CharacterSheetContext = createContext<(ReturnType<typeof useCharacter> & {
  abilitiesData: AbilitiesData
  classData: ClassData | null
  classError: string | null
}) | null>(null)

export function useCharacterSheet() {
  const sheet = useContext(CharacterSheetContext)
  if (!sheet) throw new Error('Character sheet must be rendered within MainLayout')
  return sheet
}
