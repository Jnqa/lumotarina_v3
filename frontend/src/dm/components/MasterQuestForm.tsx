import { useState } from 'react'
import type { CharacterType } from '../../characterPage/hooks/useCharacter'
import { useCharacterSheet } from '../../characterPage/hooks/characterSheetContext'
import { makeQuest } from '../../characterPage/quests/makeQuest'
import { showToast } from '../../utils/toast'

export default function MasterQuestForm({ character, onClose }: { character: CharacterType; onClose: () => void }) {
  const { save, refresh, saving, loading } = useCharacterSheet()
  const [snapshot, setSnapshot] = useState(character)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [review, setReview] = useState(false)

  async function submit() {
    if (!title.trim() || saving || loading || conflict) return
    try {
      const quest = makeQuest({ title: title.trim(), description, type: 'private' })
      await save({ quests: [...(snapshot.quests || []), quest] }, snapshot)
      showToast('Квест назначен', { type: 'success' })
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось назначить квест.')
      setConflict([409, 428].includes((cause as { status?: number } | null)?.status ?? 0))
    }
  }

  async function reviewLatest() {
    const latest = await refresh()
    if (!latest) { setError('Не удалось загрузить актуальный список квестов.'); return }
    setSnapshot(latest)
    setConflict(false)
    setReview(true)
    setError('')
  }

  return <div className="quests-modal-backdrop" onClick={() => { if (!saving && !loading) onClose() }}>
    <form className="quests-modal-content master-quest-form" role="dialog" aria-modal="true"
      aria-label="Назначить квест" onClick={event => event.stopPropagation()}
      onSubmit={event => { event.preventDefault(); void submit() }}>
      <h2>Назначить квест</h2>
      <label>Название<input required value={title} onChange={event => setTitle(event.target.value)} /></label>
      <label>Описание<textarea rows={4} value={description} onChange={event => setDescription(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      {conflict && <button type="button" disabled={loading} onClick={() => void reviewLatest()}>Загрузить и сверить квесты</button>}
      {review && <div aria-label="Актуальные квесты"><strong>Актуальные квесты</strong>
        {snapshot.quests?.length ? <ul>{snapshot.quests.map(quest => <li key={quest.id}>{quest.title}</li>)}</ul> : <p>Квестов пока нет.</p>}
      </div>}
      <div className="session-actions">
        <button type="button" disabled={saving || loading} onClick={onClose}>Отмена</button>
        <button type="submit" disabled={saving || loading || conflict || !title.trim()}>Назначить</button>
      </div>
    </form>
  </div>
}
