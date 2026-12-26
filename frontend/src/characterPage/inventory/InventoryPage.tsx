import { useState } from 'react'
import InventoryItem from './components/InventoryItem'
import Modal from '../shared/Modal'
import { useCharacterSheet } from '../hooks/characterSheetContext'
import type { CharacterType, InventoryEntry } from '../hooks/useCharacter'
import './InventoryPage.css'

const emptyItem = { name: '', qty: 1, description: '' }
type ItemFields = typeof emptyItem
type ItemDraft = { index: number; item: ItemFields; snapshot: CharacterType }

function itemFields(item: string | InventoryEntry): ItemFields {
  return typeof item === 'object' && item
    ? { name: item.name || String(item), qty: item.qty ?? 1, description: item.description || '' }
    : { ...emptyItem, name: String(item) }
}

export default function InventoryPage() {
  const { character, saving, save } = useCharacterSheet()
  const [newItem, setNewItem] = useState(emptyItem)
  const [editing, setEditing] = useState<ItemDraft | null>(null)
  if (!character) return null

  const snapshot = character
  const inventory = Array.isArray(snapshot.inventory) ? snapshot.inventory : []

  async function handleAdd() {
    if (!newItem.name) return
    const item = { ...newItem, id: Date.now().toString(), qty: Number(newItem.qty) || 1 }
    try {
      await save({ inventory: [...inventory, item] }, snapshot)
      setNewItem(emptyItem)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Ошибка сохранения инвентаря')
    }
  }

  async function updateItem(remove: boolean) {
    if (!editing || (!remove && !editing.item.name)) return
    if (remove && !window.confirm('Вы уверены, что хотите удалить этот предмет?')) return

    const previous = editing.snapshot.inventory ?? []
    const next = remove
      ? previous.filter((_, index) => index !== editing.index)
      : previous.map((item, index) => {
        if (index !== editing.index) return item
        const id = typeof item === 'object' && item ? item.id : `legacy-${index}`
        return { ...(typeof item === 'object' ? item : {}), ...editing.item, id, qty: Number(editing.item.qty) || 1 }
      })
    try {
      await save({ inventory: next }, editing.snapshot)
      setEditing(null)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Ошибка сохранения инвентаря')
    }
  }

  return (
    <div className="inventory-page">
      <h1>Инвентарь</h1>
      <ul>
        {inventory.map((entry, index) => {
          const item = itemFields(entry)
          const key = (typeof entry === 'object' && entry?.id) || `item-${index}`
          return (
            <li key={key}>
              <button className="inventory-entry" onClick={() => setEditing({ index, item, snapshot })}>
                <InventoryItem name={item.name} qty={item.qty} />
              </button>
            </li>
          )
        })}
      </ul>
      <form className="add-item" onSubmit={event => { event.preventDefault(); void handleAdd() }}>
        <input aria-label="Название предмета" placeholder="Название" disabled={saving}
          value={newItem.name} onChange={event => setNewItem({ ...newItem, name: event.target.value })} />
        <input aria-label="Количество предметов" type="number" disabled={saving}
          value={newItem.qty} onChange={event => setNewItem({ ...newItem, qty: Number(event.target.value) })} />
        <button aria-label="Добавить предмет" type="submit" disabled={saving}>+</button>
        <textarea className="add-item-desc" aria-label="Описание предмета" placeholder="Описание (необязательно)"
          disabled={saving} value={newItem.description} rows={2}
          onChange={event => setNewItem({ ...newItem, description: event.target.value })} />
      </form>
      <Modal open={Boolean(editing)} onClose={() => { if (!saving) setEditing(null) }}>
        {editing && (
          <div className="item-edit-modal">
            <h2>Редактирование предмета</h2>
            <label className="modal-field">Название
              <input disabled={saving} value={editing.item.name}
                onChange={event => setEditing({ ...editing, item: { ...editing.item, name: event.target.value } })} />
            </label>
            <label className="modal-field">Количество
              <input disabled={saving} type="number" value={editing.item.qty}
                onChange={event => setEditing({ ...editing, item: { ...editing.item, qty: Number(event.target.value) } })} />
            </label>
            <label className="modal-field">Описание
              <textarea disabled={saving} value={editing.item.description} rows={3}
                onChange={event => setEditing({ ...editing, item: { ...editing.item, description: event.target.value } })} />
            </label>
            <div className="modal-actions">
              <button className="btn-delete" disabled={saving} onClick={() => void updateItem(true)}>Удалить</button>
              <button className="btn-save" disabled={saving} onClick={() => void updateItem(false)}>Сохранить</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
