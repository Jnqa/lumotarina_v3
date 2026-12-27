import { useState } from 'react'
import { readDraft } from '../utils/characterWrite'

const labels: Record<string,string> = {
  name:'Имя', hp:'Здоровье', story:'История', avatar:'Портрет', note:'Заметка',
  level:'Уровень', status:'Состояние', abilityPoints:'Очки способностей', skillpoints:'Очки навыков',
}

export default function DraftRecovery({storageKey, current, apply, notes = false, master = false}: {
  storageKey: string
  current: Record<string,unknown>
  apply: (changes: Record<string,string | number>) => void
  notes?: boolean
  master?: boolean
}) {
  const [fields, setFields] = useState(() => readDraft(storageKey, notes, master))
  const entries = Object.entries(fields)
  if (!entries.length) return null
  function discard() {
    if (!window.confirm('Удалить весь локальный черновик для этого запроса?')) return
    try { sessionStorage.removeItem(storageKey) } catch { return }
    setFields({})
  }
  return <details style={{padding:'0.7rem', border:'1px solid var(--sheet-line, #a88847)',borderRadius:10,
    marginBottom:12, maxHeight:'40vh',overflow:'auto',overflowWrap:'anywhere'}}>
    <summary style={{cursor:'pointer'}}>Найден черновик · Сравнить</summary>
    <p>Перенесите нужные поля и сохраните форму. Черновик останется до удаления или закрытия вкладки.</p>
    {entries.map(([field,value]) => <section key={field} style={{marginBottom:12}}>
      <strong>{labels[field]}</strong>
      {current[field] === value ? ' — совпадает' : <>
        <div style={{whiteSpace:'pre-wrap'}}>В форме — {String(current[field] ?? '') || 'пусто'}</div>
        <div style={{whiteSpace:'pre-wrap'}}>В черновике — {String(value) || 'пусто'}</div>
        <button type="button" onClick={()=>apply({[field]:value})}>Перенести в форму</button>
      </>}
    </section>)}
    <button type="button" onClick={discard}>Удалить черновик</button>
  </details>
}
