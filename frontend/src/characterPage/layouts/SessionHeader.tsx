import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCharacterSheet } from '../hooks/characterSheetContext'
import Quests from '../quests/Quests'
import type { QuestType } from '../quests/types/quest'
import { showToast } from '../../utils/toast'
import { masterSheetPath, useDMRoom } from '../../dm/roomState'
import MasterQuestForm from '../../dm/components/MasterQuestForm'

export default function SessionHeader({ base, editing }: { base: string; editing: boolean }) {
  const { character, refresh, save, loading, saving, master } = useCharacterSheet()
  const room = useDMRoom()
  const navigate = useNavigate()
  const [questsOpen, setQuestsOpen] = useState(false)
  const [assigning, setAssigning] = useState(false)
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
      {master && <div className="session-master">
        <Link className="session-room-link" to="/dm" aria-disabled={saving}
          onClick={event => { if (saving) event.preventDefault() }}>← К списку персонажей</Link>
        <strong>Режим мастера</strong>
        <select aria-label="Сменить персонажа" value={base} disabled={saving || editing}
          onChange={event => navigate(event.target.value, { replace: true })}>
          {!room?.members.some(member => masterSheetPath(member) === base) &&
            <option value={base}>{character?.name || 'Текущий персонаж'}</option>}
          {room?.members.map(member => {
            const path = masterSheetPath(member)
            return <option key={path} value={path}>{path === base ? character?.name || member.name : member.name}</option>
          })}
        </select>
      </div>}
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
          {!master && <Link to="/" aria-label="Домой" title="Домой"><span aria-hidden="true">⌂</span></Link>}
          <button type="button" disabled={!character} onClick={() => setQuestsOpen(true)}>Квесты</button>
          {master && !editing && <button type="button" disabled={!character || saving} onClick={() => setAssigning(true)}>Назначить квест</button>}
          <button type="button" aria-label="Обновить лист" title="Обновить лист" disabled={loading || saving}
            onClick={() => void refresh()}><span aria-hidden="true">↻</span></button>
          {character && (editing
            ? <Link to={`${base}/character`} aria-label="К листу персонажа" title="К листу персонажа">←</Link>
            : <Link to={`${base}/character/edit`} aria-label={master ? undefined : 'Редактировать персонажа'}
              title="Редактировать персонажа">{master ? 'Правки мастера' : '✎'}</Link>)}
        </div>
      </div>
      {questsOpen && (
        <div className="quests-modal-backdrop" onClick={() => setQuestsOpen(false)}>
          <div className="quests-modal-content" role="dialog" aria-label="Квесты" aria-modal="true" onClick={event => event.stopPropagation()}>
            <Quests quests={quests} onClose={() => setQuestsOpen(false)} onUpdateQuest={updateQuest} />
          </div>
        </div>
      )}
      {assigning && character && <MasterQuestForm character={character} onClose={() => setAssigning(false)} />}
    </header>
  )
}
