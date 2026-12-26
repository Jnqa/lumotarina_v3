import ClassSkills from '../../modules/ClassSkills'
import { useCharacterSheet } from '../hooks/characterSheetContext'
import './PowersPage.css'

export default function PowersPage({ onCard = false }: { onCard?: boolean }) {
  const { character, classData, classError, save, saving } = useCharacterSheet()
  if (!character) return null

  return (
    <div className={onCard ? 'card-powers' : 'powers-page'}>
      <h2>Древо умений</h2>
      {classError ? <p role="status">{classError}</p> : character.class ? (
        <ClassSkills
          isNoTitle={onCard}
          sheet={{ character, classData, save, saving }}
        />
      ) : <p>У персонажа нет класса.</p>}
    </div>
  )
}
