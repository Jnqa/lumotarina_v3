import { useCharacterSheet } from '../hooks/characterSheetContext'
import CharacterStats from './components/CharacterStats'
import ClassInfo from './components/ClassInfo'
import Backstory from './components/Backstory'
import CharacterHero from './components/CharacterHero'
import './CharacterPage.css'

export default function CharacterPage() {
  const { character, abilitiesData } = useCharacterSheet()
  if (!character) return null

  return (
    <div className="character-page">
      <CharacterHero character={character} abilitiesData={abilitiesData} />
      <CharacterStats stats={character.stats} />
      <ClassInfo classInfo={character.classInfo} />
      <Backstory story={character.backstory} />
    </div>
  )
}
