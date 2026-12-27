import { useState } from 'react'
import { Link } from 'react-router-dom'
import DraftRecovery from '../DraftRecovery'
import { useCharacterSheet } from '../hooks/characterSheetContext'
import type { CharacterType } from '../hooks/useCharacter'
import { draftKey } from '../../utils/characterWrite'
import { showToast } from '../../utils/toast'
import './NotesPage.css'

export default function NotesPage() {
  const { character, saving, save, url, base, canWriteNote } = useCharacterSheet()
  const [draft, setDraft] = useState<{ text: string; snapshot: CharacterType } | null>(null)
  if (!character) return null
  const snapshot = character
  const noteText = draft?.text ?? snapshot.note ?? ''

  function updateNote(text: string) {
    setDraft(current => ({ text, snapshot: current?.snapshot ?? snapshot }))
  }

  async function saveNote() {
    try {
      await save({ note: noteText }, draft?.snapshot ?? snapshot, 'POST')
      setDraft(null)
      showToast('Заметка сохранена', { type: 'success' })
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Не удалось сохранить заметку', { type: 'error' })
    }
  }

  return (
    <div className="notes-page">
      <div className="notes-header">
        <h1>Заметки</h1>
        <Link className="btn-back" to={`${base}/character`} aria-label="К карточке персонажа">×</Link>
      </div>
      <div className="notes-container">
        {!canWriteNote && <p>Только чтение</p>}
        {canWriteNote && snapshot._revision && <DraftRecovery notes storageKey={draftKey(`${url}/note`)} current={{ note: noteText }} apply={fields => updateNote(String(fields.note))} />}
        <textarea
          className="notes-textarea"
          aria-label="Текст заметки"
          value={noteText}
          disabled={saving}
          readOnly={!canWriteNote}
          onChange={event => updateNote(event.target.value)}
          placeholder="Запишите свои подвиги здесь..."
        />
        {canWriteNote && <button className="btn-save" onClick={saveNote} disabled={saving}>
          Запечатать запись
        </button>}
      </div>
    </div>
  )
}
