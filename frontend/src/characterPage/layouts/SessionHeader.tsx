import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCharacterSheet } from '../hooks/characterSheetContext'
import Quests from '../quests/Quests'
import type { QuestType } from '../quests/types/quest'
import { showToast } from '../../utils/toast'

export default function SessionHeader({ base, editing }: { base: string; editing: boolean }) {
  const { character, refresh, save, loading, saving } = useCharacterSheet()
  const [questsOpen, setQuestsOpen] = useState(false)
  const hp = character?.hp ?? 0
  const maxHP = character?.totalMaxHP ?? character?.hpMax ?? 0
  const percent = maxHP > 0 ? Math.max(0, Math.min(100, hp / maxHP * 100)) : 0
  const quests: QuestType[] = (character?.quests || []).map(quest => ({
    ...quest,
    status: typeof quest.status === 'boolean' ? (quest.status ? 'completed' : 'active') : quest.status,
  }))

  async function updateQuest(updated: QuestType) {
    if (!character || saving) return
    try {
      await save({ quests: quests.map(quest => quest.id === updated.id ? updated : quest) }, character)
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Не удалось сохранить квест', { type: 'error' })
    }
  }

  return (
    <header className="session-header">
      <div className="session-inner">
        {character && (
          <div className="session-vitals">
            <div className="session-hp" aria-label={`Здоровье ${hp} из ${maxHP}`}>
              <span>HP</span> <strong>{hp}/{maxHP}</strong>
              <div className="session-hp-track" aria-hidden="true"><i style={{ width: `${percent}%` }} /></div>
            </div>
            <div className="session-armor" aria-label={`Броня ${character.armor ?? 'не указана'}`}>
              <span aria-hidden="true">🛡</span> <strong>{character.armor ?? '—'}</strong>
            </div>
          </div>
        )}
        <div className="session-actions">
          <Link to="/" aria-label="Домой" title="Домой"><span aria-hidden="true">⌂</span></Link>
          <button type="button" disabled={!character} onClick={() => setQuestsOpen(true)}>Квесты</button>
          <button type="button" aria-label="Обновить лист" title="Обновить лист" disabled={loading || saving}
            onClick={() => void refresh()}><span aria-hidden="true">↻</span></button>
          {character && (editing
            ? <Link to={`${base}/character`} aria-label="К листу персонажа" title="К листу персонажа">←</Link>
            : <Link to={`${base}/character/edit`} aria-label="Редактировать персонажа" title="Редактировать персонажа">✎</Link>)}
        </div>
      </div>
      {questsOpen && (
        <div className="quests-modal-backdrop" onClick={() => setQuestsOpen(false)}>
          <div className="quests-modal-content" role="dialog" aria-label="Квесты" aria-modal="true" onClick={event => event.stopPropagation()}>
            <Quests quests={quests} onClose={() => setQuestsOpen(false)} onUpdateQuest={updateQuest} />
          </div>
        </div>
      )}
    </header>
  )
}
