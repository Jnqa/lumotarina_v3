import { useState } from 'react'
import { useCharacterSheet } from '../hooks/characterSheetContext'
import type { CharacterType } from '../hooks/useCharacter'
import './AbilitiesPage.css'

const DEFAULT_ORDER = [
  'Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Charisma', 'Perception', 'Willpower',
  'Engineering', 'Medicine', 'Lockpicking', 'Stealth', 'Lumion', 'Nature', 'Survival',
  'Crafting', 'Athletics', 'Acrobatics', 'History',
]

export default function AbilitiesPage() {
  const { character, abilitiesData, save, saving } = useCharacterSheet()
  const [draft, setDraft] = useState<{ snapshot: CharacterType; additions: Record<string, number> } | null>(null)
  if (!character) return null

  const snapshot = draft?.snapshot ?? character
  const base = snapshot.abilities ?? {}
  const adds = draft?.additions ?? {}
  const usedPoints = Object.values(adds).reduce((sum, value) => sum + value, 0)
  const remaining = Math.max((snapshot.abilityPoints ?? 0) - usedPoints, 0)

  function addPoint(key: string) {
    if (remaining <= 0) return
    setDraft({ snapshot, additions: { ...adds, [key]: (adds[key] || 0) + 1 } })
  }

  async function handleSave() {
    const abilities = { ...base }
    for (const [key, value] of Object.entries(adds)) {
      abilities[key] = (abilities[key] || 0) + value
    }
    try {
      await save({ abilities, abilityPoints: remaining }, snapshot)
      setDraft(null)
      alert('Сохранено')
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Ошибка сохранения')
    }
  }

  const keys = Object.keys(abilitiesData)
  const order = keys.length === 0 ? DEFAULT_ORDER : [
    ...DEFAULT_ORDER.filter(key => keys.includes(key)),
    ...keys.filter(key => !DEFAULT_ORDER.includes(key)).sort((a, b) => a.localeCompare(b)),
  ]

  return (
    <div className="abilities-page">
      <h1>Навыки и способности</h1>
      <div className="points-remaining">Осталось очков: <strong>{remaining}</strong></div>
      <div className="abilities-grid">
        {order.map(key => {
          const info = abilitiesData[key] || { name: key, description: '', color: '#444', icon: '' }
          return (
            <div className="ability-card" key={key} style={{ borderLeftColor: info.color }}>
              <div className="ability-header">
                <div className="ability-name">
                  <span className="ability-icon" style={{ color: info.color }}>{info.icon}</span>
                  <span className="ability-name-text">{info.name}</span>
                </div>
                <div className="ability-controls">
                  <span className="ability-current">{base[key] || 0}</span>
                  {adds[key] > 0 && <span className="ability-add">+{adds[key]}</span>}
                  <button disabled={saving || remaining <= 0} aria-label={`Добавить очко: ${info.name}`} onClick={() => addPoint(key)}>+</button>
                </div>
              </div>
              {info.description && <div className="ability-desc">{info.description}</div>}
            </div>
          )
        })}
      </div>
      <div className="save-row">
        <button disabled={!draft || saving} onClick={handleSave}>Сохранить распределение</button>
        {draft && <button disabled={saving} onClick={() => setDraft(null)}>Сбросить</button>}
      </div>
    </div>
  )
}
