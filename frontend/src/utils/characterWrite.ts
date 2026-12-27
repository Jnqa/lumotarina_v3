// The revision must belong to the snapshot being edited, never a fresh preflight GET.
export async function writeCharacter(
  url: string, method: 'PUT' | 'POST' | 'DELETE',
  revision: string | undefined, patch: object = {}
): Promise<Response> {
  const body = JSON.stringify({ ...patch, _revision: revision })
  const response = await fetch(url, {
    credentials: 'include', method, headers: { 'Content-Type': 'application/json' }, body
  })
  if (![404, 409, 428].includes(response.status)) return response

  const reason = response.status === 404
    ? 'Персонаж удалён или недоступен.'
    : 'Версия листа устарела. Перезагрузите страницу и сверьте изменения.'
  const message = 'Изменения не записаны. ' + reason
  const path = new URL(url, window.location.href).pathname
  const draft = JSON.stringify({ path, method, changes: JSON.parse(body) }, null, 2)
  try {
    sessionStorage.setItem('character-draft:' + path, draft)
  } catch { /* Private browsing may disable storage. File export still works. */ }
  if (window.confirm(message + ' Скачать черновик изменений в JSON?')) {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([draft], { type: 'application/json' }))
    link.download = 'character-draft.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return new Response(message, { status: response.status })
}

export function draftKey(url: string) {
  return 'character-draft:' + new URL(url, window.location.href).pathname
}

export function readDraft(key: string, notes: boolean, master = false): Record<string,string | number> {
  const fields: Record<string,string | number> = {}
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (key !== 'character-draft:' + draft?.path || draft.method !== (notes ? 'POST' : 'PUT')) return fields
    const data = draft.changes
    if (notes) return typeof data.note === 'string' ? {note:data.note} : {}
    for (const field of ['name','story']) {
      if (typeof data[field] === 'string') fields[field] = data[field]
    }
    if (Number.isFinite(data.hp) && data.hp >= 0) fields.hp = data.hp
    const avatar = data.picture ?? data.avatar
    if (typeof avatar === 'string') fields.avatar = avatar
    if (master) {
      if (typeof data.status === 'string') fields.status = data.status
      for (const field of ['level', 'abilityPoints', 'skillpoints']) {
        if (Number.isInteger(data[field]) && data[field] >= 0) fields[field] = data[field]
      }
    }
  } catch { /* Unavailable storage or malformed draft */ }
  return fields
}
