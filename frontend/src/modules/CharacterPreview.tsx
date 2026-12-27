import { useEffect, useId, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import "./uni-style.css";

type AbilityMap = Record<string, number>;

type CharacterData = {
  abilities?: AbilityMap;
};

type AbilityInfo = {
  name: string;
  description: string;
  abbreviation: string;
  abbreviation_RU: string;
  color: string;
  icon: string;
};

export type AbilitiesData = Record<string, AbilityInfo>;

const RADAR_STATS = [
  "Charisma",
  "Strength",
  "Dexterity",
  "Perception",
  "Willpower",
  "Intelligence",
  "Lumion",
];

const DexterityStats = ["Acrobatics", "Stealth", "Lockpicking"];
const PerceptionStats = ["Survival"];
const IntelligenceStats = ["Engineering", "Medicine", "History", "Crafting", "Nature"];
const StrengthStats = ["Athletics"];

const MAX_VALUE = 75; // верхняя граница для нормализации
const MIN_VALUE = -25;

type PreviewProps =
  | { userId: string; charId: string; snapshot?: never; definitions?: never }
  | { snapshot: CharacterData; definitions: AbilitiesData; userId?: never; charId?: never };

export default function CharacterPreview({ userId, charId, snapshot, definitions }: PreviewProps) {
  const [loadedCharacter, setData] = useState<CharacterData | null>(null);
  const [loadedAbilities, setAbilitiesData] = useState<AbilitiesData>({});
  const data = snapshot ?? loadedCharacter;
  const abilitiesData = definitions ?? loadedAbilities;
  const hasDefinitions = definitions !== undefined;
  const glowId = useId();
  const [selectedStat, setSelectedStat] = useState<string | null>(null);
  const [useRU, setUseRU] = useState<boolean>(false);
  const [showABBR, setShowABBR] = useState<boolean>(true);
  const ABBR_KEY = 'characterPreview.abbreviation_RU';
  const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:3111';

  useEffect(() => {
    try {
      const v = localStorage.getItem(ABBR_KEY);
      if (v === 'true') setUseRU(true);
    } catch { /* Storage is optional. */ }
  }, []);

  useEffect(() => {
    if (hasDefinitions) return;
    fetch(`${API_BASE}/characters/abilities`)
      .then(r => r.json())
      .then(setAbilitiesData)
      .catch(() => {});
  }, [API_BASE, hasDefinitions]);

  useEffect(() => {
    if (!userId || !charId) return;
    fetch(`${API_BASE}/characters/user/${encodeURIComponent(userId)}/${encodeURIComponent(charId)}`, { credentials: 'include' })
      .then(r => r.json())
      .then(setData)
      .catch(() => {});
  }, [API_BASE, userId, charId]);

  if (!data) return null;

  const abilities: AbilityMap = data.abilities || {};

  const radarStats = RADAR_STATS.filter(stat => stat === "Lumion" ? (abilities[stat] ?? 0) >= 10 : true);

  const size = 180;
  const center = size / 2;
  const radius = 50;

  const angleStep = (Math.PI * 2) / radarStats.length;

  const normalize = (value: number) => {
    const clamped = Math.max(MIN_VALUE, Math.min(MAX_VALUE, value));
    return (clamped - MIN_VALUE) / (MAX_VALUE - MIN_VALUE);
  };

  const pointsZero = radarStats.map((_stat, i) => {
    const r = normalize(0) * radius;
    const angle = i * angleStep - Math.PI / 2;

    const x = center + Math.cos(angle) * r;
    const y = center + Math.sin(angle) * r;

    return `${x},${y}`;
  }).join(" ");

  const points = radarStats.map((stat, i) => {
    const value = abilities[stat] ?? 0;
    const r = normalize(value) * radius;
    const angle = i * angleStep - Math.PI / 2;

    const x = center + Math.cos(angle) * r;
    const y = center + Math.sin(angle) * r;

    return `${x},${y}`;
  }).join(" ");

  return (
    <div className={snapshot ? 'character-radar sheet-radar' : 'character-radar'}>
      <button
        onClick={() => {
          setShowABBR(previous => !previous);
        }}
        className="radar-toggle radar-toggle-labels"
        aria-label="Показать сокращения характеристик"
        aria-pressed={showABBR}
      >
        {showABBR ? '⊷' : '⊶'}
      </button>
      <button
        onClick={() => {
          try {
            const next = !useRU;
            setUseRU(next);
            localStorage.setItem(ABBR_KEY, next ? 'true' : 'false');
          } catch { /* Storage is optional. */ }
        }}
        className="radar-toggle radar-toggle-language"
        aria-label="Русские сокращения"
        aria-pressed={useRU}
      >
        {useRU ? '🇷🇺' : '🇬🇧'}
      </button>
      <div className="radar-side radar-side-left">
        {/* Left: Intelligence skills */}
        {IntelligenceStats.map(stat => {
          const ab = abilitiesData[stat];
          const value = abilities[stat] ?? 0;
          const mod = Math.floor((value / 10));
          const getAbbr = (a?: AbilityInfo) => a ? (useRU ? (a.abbreviation_RU || a.abbreviation) : (a.abbreviation || a.abbreviation_RU)) : '';
          return <button key={stat} type="button" aria-label={ab?.name || stat} style={{ '--radar-label': ab?.color } as CSSProperties} onClick={() => setSelectedStat(stat)}>{mod} {showABBR ? getAbbr(ab) : ''} {ab?.icon}</button>;
        })}
      </div>
      
      <div className="radar-plot">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-label="Радар характеристик">
        {/* Сияние */}
        <defs>
          <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>
        {/* Сетка */}
        {[0.25, 0.5, 0.75, 1].map((k, i) => (
          <polygon
            key={i}
            points={radarStats.map((_, j) => {
              const angle = j * angleStep - Math.PI / 2;
              const x = center + Math.cos(angle) * radius * k;
              const y = center + Math.sin(angle) * radius * k;
              return `${x},${y}`;
            }).join(" ")}
            fill="none"
            stroke={snapshot ? "#396051" : "rgba(139, 115, 85, 0.2)"}
            strokeWidth="1"
          />
        ))}

        {/* Оси */}
        {radarStats.map((stat, i) => {
          const angle = i * angleStep - Math.PI / 2;
          const x = center + Math.cos(angle) * radius;
          const y = center + Math.sin(angle) * radius;

          return (
            <line
              key={stat}
              x1={center}
              y1={center}
              x2={x}
              y2={y}
              stroke={snapshot ? "#517d6c" : "rgba(139, 115, 85, 0.3)"}
              strokeDasharray="2,2"
            />
          );
        })}

        {/* Значения */}
        <polygon
          points={pointsZero}
          fill={snapshot ? "#306b5040" : "rgba(139, 115, 85, 0.3)"}
          stroke={snapshot ? "#517d6c" : "rgba(139, 115, 85, 0.3)"}
          strokeWidth="1"
        />
        <polygon
          points={points}
          fill={snapshot ? "#dfb76b42" : "rgba(255, 215, 0, 0.15)"}
          stroke={snapshot ? "#ebc476" : "#ffd700"}
          strokeWidth="2"
          filter={`url(#${glowId})`}
        />


        {/* Подписи */}
        {radarStats.map((stat, i) => {
          const angle = i * angleStep - Math.PI / 2;
          const offset = showABBR ? 12 : 10; 
          const x = center + Math.cos(angle) * (radius + offset);
          const y = center + Math.sin(angle) * (radius + offset + 3);
          const x_icon = center + Math.cos(angle) * (radius + offset + 12);
          // const y_icon = center + Math.sin(angle) * (radius + offset + 7);
          const value = abilities[stat] ?? 0;
          const mod = Math.floor((value / 10));
          const ab = abilitiesData[stat];

          if (ab) {
            return (
              <g key={stat} role="button" tabIndex={0} aria-label={ab.name}
                onClick={() => setSelectedStat(stat)}
                onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelectedStat(stat);
                  }
                }}
                style={{ cursor: 'pointer' }}>
                {/* Невидимый круг для легкого попадания пальцем */}
                <circle cx={x} cy={y} r="25" fill="transparent" /> 
                <text 
                  x={x} 
                  y={y} 
                  textAnchor="middle" 
                  dominantBaseline="middle" 
                  fill={ab.color} 
                  fontWeight={700} 
                  style={{ fontFamily: 'Cinzel, serif', transition: 'all 0.3s' }} 
                >
                  <tspan 
                    className="abilities-text-center" 
                    x={x_icon} 
                    dy="-0.2em" 
                    fontSize={showABBR ? "12" : "18"} 
                    fontWeight="900"
                  >
                    {showABBR ? (ab ? `${ab.icon} ${useRU ? ab.abbreviation_RU : ab.abbreviation}` : stat) : `${ab.icon}`}
                  </tspan>
                  <tspan 
                    x={x} 
                    dy={showABBR ? "1.4em" : "0.8em" }
                    fontSize={showABBR ? "14" : "20"}  
                    fontWeight="900"
                  >
                    {mod}
                  </tspan>
                </text>
              </g>
            );
          } else {
            return (
              <text
                key={stat}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#ccc"
                fontSize="12"
              >
                {stat} ({mod})
              </text>
            );
          }
        })}
      </svg>
      </div>

      {selectedStat && createPortal(
        <div style={{ 
          position: 'fixed', 
          top: 0, 
          left: 0, 
          width: '100%', 
          height: '100%', 
          background: 'rgba(0,0,0,0.5)', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          zIndex: 1500
          }} 
          onClick={() => setSelectedStat(null)}>
          <div className={snapshot ? 'info-modal sheet-radar-dialog' : 'info-modal'} role="dialog" aria-modal="true" aria-label={abilitiesData[selectedStat]?.name || selectedStat} onClick={e => e.stopPropagation()}>
            <h3>{abilitiesData[selectedStat]?.icon} {abilitiesData[selectedStat]?.name}</h3>
            <p>{abilitiesData[selectedStat]?.description}</p>
            <button onClick={() => setSelectedStat(null)} className="btn-gold-ok">ОК</button>
          </div>
        </div>, document.body
      )}

      <div className="radar-side radar-side-right">
        {/* Right: other skills */}
        {[...StrengthStats, ...DexterityStats, ...PerceptionStats].map(stat => {
          const ab = abilitiesData[stat];
          const value = abilities[stat] ?? 0;
          const mod = Math.floor((value / 10));
          return <button key={stat} type="button" aria-label={ab?.name || stat} style={{ '--radar-label': ab?.color } as CSSProperties} onClick={() => setSelectedStat(stat)}>{ab?.icon} {showABBR ? (ab ? (useRU ? (ab.abbreviation_RU || ab.abbreviation) : (ab.abbreviation || ab.abbreviation_RU)) : '') : ''} {mod}</button>;
        })}
      </div>
    </div>
  );
}



