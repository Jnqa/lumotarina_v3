import { useId, useLayoutEffect, useRef, useState } from 'react'
import CharacterPreview, { type AbilitiesData } from '../../../modules/CharacterPreview'
import type { CharacterType } from '../../hooks/useCharacter'
import PowersPage from '../../powers/PowersPage'
import './CharacterHero.css'

export default function CharacterHero({ character, abilitiesData }: { character: CharacterType; abilitiesData: AbilitiesData }) {
  const [flipped, setFlipped] = useState(false)
  const portraitButton = useRef<HTMLButtonElement>(null)
  const flipButton = useRef<HTMLButtonElement>(null)
  const focusAfterFlip = useRef(false)
  const backId = useId()

  useLayoutEffect(() => {
    if (!focusAfterFlip.current) return
    focusAfterFlip.current = false
    const button = flipped ? flipButton.current : portraitButton.current
    button?.focus({ preventScroll: true })
  }, [flipped])

  function changeSide(showBack: boolean) {
    focusAfterFlip.current = true
    setFlipped(showBack)
  }

  return (
    <article className="player-card" data-flipped={flipped} aria-label={`Карточка ${character.name}`}>
      {flipped && (
        <button className="card-flip" ref={flipButton} type="button" aria-label="К портрету"
          onClick={() => changeSide(false)}>
          <span aria-hidden="true">⟳</span>
        </button>
      )}
      <div className="player-card-inner">
        <div className="player-card-face player-card-front" inert={flipped}>
          <button className="card-portrait" ref={portraitButton} type="button" aria-label="Перевернуть карточку персонажа"
            aria-controls={backId} onClick={() => changeSide(true)}>
            <img src={character.picture || character.avatar || '/profile_pictures/profile_picture_00.jpg'} alt="" />
          </button>
          <div className="card-name">
            <h1>{character.name}</h1>
            <p>{character.class || character.classInfo || ''}{character.class || character.classInfo ? ' · ' : ''}Уровень {character.level || 1}</p>
          </div>
          <CharacterPreview snapshot={character} definitions={abilitiesData} />
        </div>
        <div id={backId} className="player-card-face player-card-back" inert={!flipped}>
          <h2>История персонажа</h2>
          <div className="card-back-content">
            {character.story && <p className="card-story">{character.story}</p>}
            <PowersPage onCard />
          </div>
        </div>
      </div>
    </article>
  )
}
