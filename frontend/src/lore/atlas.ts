import { API_BASE } from '../utils/session';

export const worlds = {
  noktarina: 'Ноктарина',
  lumotarina: 'Люмотарина',
} as const;

export const markTypes = {
  region: { label: 'Регион', zoom: 100, icon: '' },
  sea: { label: 'Море', zoom: 100, icon: '' },
  city: { label: 'Крупный город', zoom: 165, icon: '◆' },
  settlement: { label: 'Поселение', zoom: 260, icon: '●' },
  forest: { label: 'Лес', zoom: 260, icon: '♠' },
  river: { label: 'Река', zoom: 260, icon: '≈' },
  landmark: { label: 'Достопримечательность', zoom: 340, icon: '✦' },
} as const;

export const markIcons = {
  auto: { label: 'По типу', glyph: '' },
  none: { label: 'Без значка', glyph: '' },
  dot: { label: 'Точка', glyph: '●' },
  city: { label: 'Город', glyph: '◆' },
  tree: { label: 'Дерево', glyph: '♠' },
  water: { label: 'Вода', glyph: '≈' },
  star: { label: 'Звезда', glyph: '✦' },
  ruins: { label: 'Руины', glyph: '▧' },
  port: { label: 'Порт', glyph: '⚓︎' },
} as const;

export type World = keyof typeof worlds;
export type Mark = {
  id: string;
  world: World;
  x: number;
  y: number;
  title: string;
  type: keyof typeof markTypes;
  icon: keyof typeof markIcons;
  minZoom: number;
  visible: boolean;
  wiki: WikiRef | null;
  revision: number;
};
export type WikiRef = { type: string; fileName: string };
export type WikiPage = WikiRef & { id: string; title: string };
type Atlas = { canEdit: boolean; marks: Mark[] };

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`${API_BASE}${path}`, init);
  if (!response.ok) {
    if (response.status === 401) throw new Error('Войдите снова, чтобы сохранить изменения.');
    const details = await response.json().catch(() => null);
    throw new Error(details?.error || `Запрос не выполнен (${response.status}).`);
  }
  return response;
}

export async function readAtlas(signal?: AbortSignal): Promise<Atlas> {
  return (await request('/atlas', { credentials: 'include', signal })).json();
}

export async function saveMark(mark: Mark): Promise<Mark> {
  const response = await changeMark('PUT', mark);
  return response.json();
}

export async function deleteMark(mark: Mark) {
  await changeMark('DELETE', mark);
}

function changeMark(method: 'PUT' | 'DELETE', mark: Mark) {
  return request(`/atlas/${mark.world}/${mark.id}`, {
    method, credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(method === 'PUT' ? mark : { revision: mark.revision }),
  });
}

export async function readWikiCatalog(signal?: AbortSignal): Promise<WikiPage[]> {
  const response = await request('/get-lore/wiki', { signal });
  const data = await response.json();
  return data.pages;
}

export async function readWikiPage(page: WikiRef, signal?: AbortSignal) {
  const path = `${encodeURIComponent(page.type)}/${encodeURIComponent(page.fileName)}`;
  return (await request(`/get-lore/wiki/${path}`, { signal })).text();
}

export function wikiKey(page: WikiRef | null) {
  return page ? `${page.type}/${page.fileName}` : '';
}

export function wikiUrl(page: WikiRef) {
  return `/lore?${new URLSearchParams({ wikiType: page.type, wikiPage: page.fileName })}`;
}

export function mapUrl(mark: Mark) {
  return `/lore/map?${new URLSearchParams({ world: mark.world, mark: mark.id })}`;
}

export function wikiExcerpt(markdown: string) {
  const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  const paragraphs = body.split(/\r?\n\s*\r?\n/);
  for (const paragraph of paragraphs) {
    const text = paragraph.split(/\r?\n/)
      .filter(line => !/^\s*(?:[#>|-]|\x60|!\[)/.test(line))
      .join(' ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_`]/g, '')
      .replace(/\s+/g, ' ').trim();
    if (text) return text.length > 220 ? `${text.slice(0, 220).replace(/\s+\S*$/, '')}…` : text;
  }
  return '';
}
