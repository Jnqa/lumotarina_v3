import DraftRecovery from '../DraftRecovery'
import { draftKey } from '../../utils/characterWrite'
import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useCharacterSheet } from '../hooks/characterSheetContext'
import type { CharacterType } from '../hooks/useCharacter'
import './CharacterPageEdit.css'
import { Gallery } from '../../modules/Gallery';

export default function CharacterPageEdit() {
  const { character } = useCharacterSheet()
  return character ? <Editor /> : null
}

function Editor() {
  const { charId } = useParams<{ charId: string }>()
  const { character, saving, save, url, master, base } = useCharacterSheet()
  const [snapshot] = useState(() => character!)
  const [draft, setDraft] = useState(() => ({
    name: snapshot.name || '',
    avatar: snapshot.picture || snapshot.avatar || '',
    hp: snapshot.hp ?? 0,
    story: snapshot.story || '',
    level: snapshot.level ?? 0,
    status: snapshot.status || 'alive',
    abilityPoints: snapshot.abilityPoints ?? 0,
    skillpoints: snapshot.skillpoints ?? snapshot.skillPoints ?? 0,
  }))
  const nav = useNavigate()
  const [galleryOpen, setGalleryOpen] = useState<boolean>(false);
  const GALLERY_BASE = 'https://7871309f-1cc3-4e52-b3e7-0092c8fa743f.selstorage.ru/images/';
  


  function valid() {
    if (!draft) return false
    if (!draft.name || String(draft.name).trim().length === 0) return false
    if (Number(draft.hp) < 0) return false
    if (master && [draft.level, draft.abilityPoints, draft.skillpoints].some(value => !Number.isInteger(value) || value < 0)) return false
    return true
  }

  function closeEditor() {
    if (master) nav(`${base}/character`, { replace: true })
    else nav(-1)
  }

  async function handleSave() {
    if (!valid()) return alert('Проверьте поля')
    try {
      const patch: Partial<CharacterType> = {}
      if (!master || draft.name !== (snapshot.name || '')) patch.name = draft.name
      if (!master || draft.hp !== (snapshot.hp ?? 0)) patch.hp = draft.hp
      if (!master || draft.story !== (snapshot.story || '')) patch.story = draft.story
      if (!master || draft.avatar !== (snapshot.picture || snapshot.avatar || '')) {
        patch.picture = draft.avatar
        patch.avatar = draft.avatar
      }
      if (master) {
        if (draft.level !== (snapshot.level ?? 0)) patch.level = draft.level
        if (draft.status !== (snapshot.status || 'alive')) patch.status = draft.status
        if (draft.abilityPoints !== (snapshot.abilityPoints ?? 0)) patch.abilityPoints = draft.abilityPoints
        if (draft.skillpoints !== (snapshot.skillpoints ?? snapshot.skillPoints ?? 0)) patch.skillpoints = draft.skillpoints
      }
      if (Object.keys(patch).length) await save(patch, snapshot)
      closeEditor()
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Ошибка сохранения')
    }
  }

  async function handleGallerySelect(item: { path: string; file?: string }) {
    if (!item) return;
    const pictureUrl = (typeof item.path === 'string' && item.path.startsWith('http')) ? item.path : (GALLERY_BASE + (item.path || item.file || ''));
    setDraft({ ...draft, avatar: pictureUrl });
    setGalleryOpen(false);
  }

  return (
    <main className="cp-edit-root">
      <h1 className="cp-edit-title">{master ? 'Правки мастера' : 'Редактирование персонажа'}</h1>
      <DraftRecovery master={master} storageKey={draftKey(url)} current={draft} apply={fields => setDraft(current => ({...current,...fields}))} />
      <div className="cp-edit-body">
        <div className="cp-edit-left">
          <div className="cp-avatar-preview">
            <img src={draft?.avatar || '/profile_pictures/profile_picture_00.jpg'} alt={draft?.name || 'avatar'} />
          </div>
          <label className="cp-field">
            <div className="name-row">
              <button className="change-image-btn" onClick={() => setGalleryOpen(true)}>Изменить изображение</button>
            </div>
          </label>
        </div>
        <div className="cp-edit-right">          <label className="cp-field">
            Имя Персонажа
            <input value={draft?.name || ''} onChange={e => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <label className="hp-field">
            HP
            <input type="number" value={draft?.hp || 0} onChange={e => setDraft({ ...draft, hp: Number(e.target.value) })} />
          </label>

          {master && <div className="cp-master-fields">
            <label className="cp-field">Уровень
              <input type="number" min={0} value={draft.level} onChange={event => setDraft({ ...draft, level: Number(event.target.value) })} />
            </label>
            <label className="cp-field">Состояние
              <select value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value })}>
                {!['alive', 'dead'].includes(draft.status) && <option value={draft.status}>{draft.status}</option>}
                <option value="alive">Жив</option><option value="dead">Мёртв</option>
              </select>
            </label>
            <label className="cp-field">Очки способностей
              <input type="number" min={0} value={draft.abilityPoints} onChange={event => setDraft({ ...draft, abilityPoints: Number(event.target.value) })} />
            </label>
            <label className="cp-field">Очки навыков
              <input type="number" min={0} value={draft.skillpoints} onChange={event => setDraft({ ...draft, skillpoints: Number(event.target.value) })} />
            </label>
          </div>}

          <label className="cp-field">
            История
            <textarea value={draft?.story || ''} onChange={e => setDraft({ ...draft, story: e.target.value })} rows={16} />
          </label>

          <div className="cp-edit-actions">
            <button className="cp-save" onClick={handleSave} disabled={saving || !valid()}>Сохранить</button>
            <button className="cp-cancel" disabled={saving} onClick={closeEditor}>Отмена</button>
          </div>
        </div>
      </div>
      {galleryOpen && (
        <div className="ability-modal" onClick={() => setGalleryOpen(false)}>
          <div className="gallery-modal-content" onClick={(e) => e.stopPropagation()} style={{ width: 720, maxWidth: '95%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong>Выберите изображение</strong>
              <button className="ability-modal-close" onClick={() => setGalleryOpen(false)}>×</button>
            </div>
            <Gallery onSelect={handleGallerySelect} charId={charId || undefined} />
          </div>
        </div>
      )}
    </main>
  )
}
