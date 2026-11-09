import { useEffect, useMemo, useState } from "react"
import "./Gallery.css"

interface GalleryItem {
  id: string
  broken?: boolean
  path: string
  thumb: string
  tags: string[]
  ratio: string
}

interface GalleryProps {
  onSelect?: (item: GalleryItem) => void
  charId?: string
}

type ActiveFilters = {
  race?: string
  gender?: string
  hair?: string
}

const BASE_URL =
  "https://7871309f-1cc3-4e52-b3e7-0092c8fa743f.selstorage.ru/media/images/"

const TAG_GROUPS: Record<keyof ActiveFilters, string[]> = {
  race: ["human", "mait", "regalif", "shadowblood", "animalic"],
  gender: ["male", "female"],
  hair: ["blonde", "brown", "black", "red", "white", "blue"],
}

const TAG_LABELS: Record<string, string> = {
  male: "♂️",
  female: "♀️",
  human: "Человек",
  mait: "Майт",
  regalif: "Регалиф",
  shadowblood: "Луноликий",
  animalic: "Звероликий",
  blonde: "Блонд",
  brown: "Шатен",
  black: "⬛",
  red: "🟥",
  white: "⬜",
  pink: "🌸",
  blue: "🟦",
}

const FALLBACK_IMAGE = BASE_URL + "placeholder_error.jpg"

function normalizePath(path: string) {
  return path.replace(/^\.\//, "")
}

export function Gallery({ onSelect, charId }: GalleryProps) {
  const [items, setItems] = useState<GalleryItem[]>([])
  const [selected, setSelected] = useState<GalleryItem | null>(null)
  const [filters, setFilters] = useState<ActiveFilters>({ race: "human" })
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)

  // Получаем userId один раз при монтировании
  useEffect(() => {
    fetch("/auth/me", { credentials: "include" })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data?.success && data.user) {
          setUserId(data.user.tgId || data.user.userId || null)
        }
      })
      .catch(() => {})
  }, [])

  // Загружаем изображения
  useEffect(() => {
    setLoading(true)
    fetch(`${BASE_URL}images.json`)
      .then((r) => r.json())
      .then((data: GalleryItem[]) => {
        // Дедупликация по id
        const unique = Object.values(
          data.reduce<Record<string, GalleryItem>>((acc, item) => {
            acc[item.id] = {
              ...item,
              path: normalizePath(item.path),
              thumb: normalizePath(item.thumb),
            }
            return acc
          }, {})
        )
        setItems(unique)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  function selectTag(group: keyof ActiveFilters, tag: string) {
    setFilters((prev) => ({
      ...prev,
      [group]: prev[group] === tag ? undefined : tag,
    }))
  }

  const filtered = useMemo(() => {
    return items.filter((item) =>
      Object.values(filters)
        .filter(Boolean)
        .every((tag) => item.tags.includes(tag!))
    )
  }, [items, filters])

  async function handleSelect() {
    if (!selected) return

    onSelect?.(selected)

    let targetUserId = userId
    if (!targetUserId) {
      console.warn("Нет userId — выбор применён только локально")
      return
    }

    let targetCharId = charId
    if (!targetCharId) {
      try {
        const res = await fetch(`/user/${targetUserId}`)
        if (res.ok) {
          const chars = await res.json()
          if (Array.isArray(chars)) {
            const first = chars.find((c: any) => c && (c.id || c.charId))
            if (first) targetCharId = String(first.id || first.charId)
          }
        }
      } catch {}
    }

    if (!targetCharId) {
      console.warn("Не удалось определить charId")
      return
    }

    try {
      await fetch(`/user/${targetUserId}/${targetCharId}/picture`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ picture: BASE_URL + selected.path }),
      })
    } catch (e) {
      console.error("Ошибка при сохранении картинки", e)
    }
  }

  return (
    <div className="gallery-root">
      {/* Фильтры */}
      <div className="gallery-filters">
        {Object.entries(TAG_GROUPS).map(([group, tags]) => (
          <div key={group} className="gallery-filter-row">
            {tags.map((tag) => (
              <button
                key={tag}
                className={`gallery-filter-btn${filters[group as keyof ActiveFilters] === tag ? " active" : ""}`}
                onClick={() => selectTag(group as keyof ActiveFilters, tag)}
              >
                {TAG_LABELS[tag] ?? tag}
              </button>
            ))}
          </div>
        ))}
      </div>

      {loading && (
        <div className="gallery-loading">
          <span className="gallery-rune">✦</span>
          Загрузка...
        </div>
      )}

      {!loading && filtered.length === 0 && (
        <div className="gallery-empty">Нет изображений по выбранным фильтрам</div>
      )}

      {/* Сетка */}
      <div className="gallery-grid">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="gallery-cell"
            onClick={() => setSelected(item)}
          >
            <img
              src={BASE_URL + item.thumb}
              alt={item.id}
              loading="lazy"
              onError={(e) => {
                const img = e.currentTarget
                if (img.src !== FALLBACK_IMAGE) img.src = FALLBACK_IMAGE
              }}
            />
          </div>
        ))}
      </div>

      {/* Модалка */}
      {selected && (
        <div className="gallery-modal-overlay" onClick={() => setSelected(null)}>
          <div className="gallery-modal" onClick={(e) => e.stopPropagation()}>
            <button className="gallery-modal-close" onClick={() => setSelected(null)}>✕</button>
            <img
              src={BASE_URL + selected.path}
              alt={selected.id}
              onError={(e) => {
                const img = e.currentTarget
                if (img.src !== FALLBACK_IMAGE) img.src = FALLBACK_IMAGE
              }}
            />
            <button className="gallery-modal-select" onClick={handleSelect}>
              Выбрать
            </button>
          </div>
        </div>
      )}
    </div>
  )
}