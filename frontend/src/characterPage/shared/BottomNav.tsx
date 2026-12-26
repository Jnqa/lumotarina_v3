import { Link } from 'react-router-dom'
import characterIcon from '../../assets/icons/character.svg'
import inventoryIcon from '../../assets/icons/inventory.svg'
import powersIcon from '../../assets/icons/powers.svg'
import abilitiesIcon from '../../assets/icons/abilities.svg'
import notesIcon from '../../assets/icons/notebook.svg'
import './BottomNav.css'

const tabs = [
  { icon: characterIcon, label: 'Персонаж', path: 'character' },
  { icon: inventoryIcon, label: 'Инвентарь', path: 'inventory' },
  { icon: powersIcon, label: 'Powers', path: 'powers' },
  { icon: abilitiesIcon, label: 'Навыки', path: 'abilities' },
  { icon: notesIcon, label: 'Заметки', path: 'notes' },
]

export default function BottomNav({ active, base }: { active: string; base: string }) {
  return (
    <nav className="bottom-nav" aria-label="Разделы листа">
      <div className="bottom-nav-inner">
        {tabs.map(tab => (
          <Link key={tab.path} to={`${base}/${tab.path}`} aria-current={active === tab.path ? 'page' : undefined}>
            <span className="bottom-nav-icon" aria-hidden="true" style={{ maskImage: `url("${tab.icon}")` }} />
            <span>{tab.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  )
}
