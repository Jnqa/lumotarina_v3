import { useState } from 'react'
import { Link } from 'react-router-dom'
import CharacterPreview from '../../modules/CharacterPreview'
import ClassSkills from '../../modules/ClassSkills'
import type { CharacterType } from '../../characterPage/hooks/useCharacter'
import { masterSheetPath, memberKey } from '../roomState'
import type { RoomMember } from '../roomState'

export default function CharacterCard({ member, sheet, onOpen }: {
  member: RoomMember
  sheet?: CharacterType
  onOpen: (card: HTMLElement | null) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const path = masterSheetPath(member)
  const name = sheet?.name || sheet?.title || member.name
  const picture = sheet?.picture || sheet?.avatar

  return <article className="dm-card" data-member={memberKey(member)}>
    <div className="dm-card-heading">
      <Link className="dm-portrait" to={path} aria-label={`Открыть лист: ${name}`}
        onClick={event => onOpen(event.currentTarget.closest('article'))}>
        {picture ? <img src={picture} alt="" /> : <span aria-hidden="true">{name.slice(0, 1)}</span>}
      </Link>
      <div>
        <h3>{name}</h3>
        {sheet && <p>{[sheet.classInfo || sheet.class, sheet.level != null ? `Ур. ${sheet.level}` : null, sheet.race].filter(Boolean).join(' · ')}</p>}
      </div>
    </div>
    {sheet && <div className="dm-vitals">
      <span>HP <strong>{sheet.hp ?? '—'}/{sheet.totalMaxHP ?? sheet.hpMax ?? '—'}</strong></span>
      <span>Броня <strong>{sheet.armor ?? '—'}</strong></span>
      {sheet.status === 'dead' && <strong>Мёртв</strong>}
    </div>}
    <Link className="dm-btn dm-open-sheet" to={path} data-open-sheet
      onClick={event => onOpen(event.currentTarget.closest('article'))}>Открыть лист</Link>
    {sheet && <details className="abilities-details" onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary className="summary-btn">Навыки и способности</summary>
      {expanded && <>
        <div className="abilities-map"><CharacterPreview userId={member.ownerId} charId={member.charId} /></div>
        {sheet.class && <div className="skills-map"><ClassSkills CharacterID={{ userId: member.ownerId, characterId: member.charId }} /></div>}
      </>}
    </details>}
  </article>
}
