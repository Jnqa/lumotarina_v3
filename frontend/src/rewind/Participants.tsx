import { useState } from 'react'
import { portrait, type Hero } from './journal'

function Person({ hero }: { hero: Hero }) {
  const [broken, setBroken] = useState('')
  const src = portrait(hero)
  const fallback = portrait({ name: hero.name })
  const url = src === broken ? fallback : src
  return <div className="journal-hero">
    {url && url !== broken
      ? <img src={url} alt="" loading="lazy" onError={() => setBroken(url)} />
      : <b>{hero.name.slice(0, 1)}</b>}
    <span>{hero.name.trim().replace(/\s+/, '\n')}</span>
  </div>
}

export default function Participants({ heroes }: { heroes: Hero[] }) {
  return heroes.length ? <div className="journal-party" aria-label="Участники">
    {heroes.map((hero, i) => <Person key={hero.name + i} hero={hero} />)}
  </div> : null
}
