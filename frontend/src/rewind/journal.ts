export type Hero = { name: string; picture?: string }
export type Game = {
  id: string
  title: string
  date: string
  description: string
  characters: (string | Hero)[]
  charactersID: string[]
  content: string
  public: boolean
  allowedUserIds: string[]
  allowedTgIds: string[]
  cover?: string
  location?: string
  autoIllustration?: boolean
  tags?: string[]
  allowedUsers?: string[]
  name?: string
  summary?: string
  publishedAt?: string
  url?: string
  link?: string
}

const artwork: Record<string, [string, string]> = {
  'красная пирамида': ['pyramid', 'Сауркельм'],
  'невнимательные туннели': ['tunnels', 'Сауркельм'],
  'путь в полусне': ['train', 'Южные пески'],
  'сквозь петлю мёртвых песков': ['doors', 'Южные пески'],
}
const portraits: Record<string, string> = {
  кучкуридзе: '/rewind-art/rogue.webp',
  алита: '/s3/media/images/human/human_female_brown_0002.jpg',
  рэйлин: '/s3/media/images/regalif/regalif_female_blond_0348.jpg',
  нориэлла: '/s3/media/images/human/human_female_red_0049.jpg',
  кириус: '/s3/media/images/custom/Kirius_01.webp',
  сильфиета: '/s3/media/images/regalif/regalif_female_black_0428.jpg',
}

export function imageUrl(value?: string) {
  const src = value?.trim() || ''
  return /^(https?:\/\/|\/(?!\/))[^\\\s]+$/i.test(src) ? src : ''
}

export function normalize(game: Game): Game {
  const title = game.title || game.name || 'Без названия'
  const art = Object.hasOwn(artwork, title.trim().toLowerCase()) ? artwork[title.trim().toLowerCase()] : undefined
  return {
    ...game, title,
    id: String(game.id || game.url || title),
    content: game.content || game.url || game.link || '',
    description: game.description || game.summary || '',
    date: game.date || game.publishedAt || '',
    cover: game.cover ?? (art ? '/rewind-art/' + art[0] + '.webp' : ''),
    location: game.location ?? art?.[1] ?? '',
    characters: Array.isArray(game.characters) ? game.characters : [],
    charactersID: Array.isArray(game.charactersID) ? game.charactersID.map(String) : [],
    allowedUserIds: (game.allowedUserIds || []).map(String),
    allowedTgIds: (game.allowedTgIds || game.allowedUsers || []).map(String),
    public: game.public !== false,
  }
}

export function displayDate(date: string) {
  return date.replace(/^(\d{4})-(\d\d)-(\d\d)(?:T.*)?$/, '$3.$2.$1')
}

export function heroInfo(value: string | Hero): Hero {
  return typeof value === 'string' ? { name: value } : value
}

export function portrait(hero: Hero) {
  const fallback = portraits[hero.name.trim().toLowerCase().split(/\s/)[0]]
  const src = hero.picture || ''
  if (!src || src.includes('profile_picture_00.jpg')) return fallback
  return imageUrl(src) || (/^[\w.-]+\.(jpg|png|webp)$/i.test(src) ? '/profile_pictures/' + src : fallback)
}

export const dressingRoom = '/rewind-art/dressing.webp'
export function illustrate(game: Game, body: string) {
  if (game.autoIllustration === false || game.title.trim().toLowerCase() !== 'красная пирамида' || /!\[.*?\]\(/.test(body)) return body
  const paragraphs = body.split(/\r?\n\s*\r?\n/)
  const at = paragraphs.findIndex(p => /грим[её]р|раздевалк/i.test(p))
  paragraphs.splice(at < 0 ? Math.min(2, paragraphs.length) : at, 0, '![Гримёрная](' + dressingRoom + ')')
  return paragraphs.join('\n\n')
}
