import React, { useState } from 'react';
import type { HeroId } from '../types/game';
import { HEROES } from '../data/worldContent';
import { CharacterAvatar } from './CharacterAvatar';

interface TitleScreenProps {
  selectedHero: HeroId;
  onSelectHero: (heroId: HeroId) => void;
  onStartNew: () => void;
  hasSave: boolean;
  savedSummary?: string;
  onContinue: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedHero,
  onSelectHero,
  onStartNew,
  hasSave,
  savedSummary,
  onContinue,
}) => {
  const [coverFailed, setCoverFailed] = useState(false);

  return (
    <div className="title-screen">
      {!coverFailed ? (
        <img
          src={`${import.meta.env.BASE_URL}assets/cover-velke-brezno.jpg`}
          alt="Velké Březno v letním světle"
          className="title-bg"
          onError={() => setCoverFailed(true)}
        />
      ) : (
        <svg
          className="title-bg-fallback"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="vbSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8ecae6" />
              <stop offset="48%" stopColor="#f5e6c8" />
              <stop offset="100%" stopColor="#f7c873" />
            </linearGradient>
            <linearGradient id="vbHill1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5c8d67" />
              <stop offset="100%" stopColor="#3b6e4c" />
            </linearGradient>
            <linearGradient id="vbRiver" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#2e7da3" />
              <stop offset="50%" stopColor="#489ec4" />
              <stop offset="100%" stopColor="#296e91" />
            </linearGradient>
          </defs>
          <rect width="1440" height="900" fill="url(#vbSky)" />
          {/* Warm sun */}
          <circle cx="1090" cy="210" r="95" fill="#fff4cf" opacity="0.9" />
          <circle cx="1090" cy="210" r="150" fill="#ffd166" opacity="0.22" />
          {/* Distant Kozí vrch & České středohoří */}
          <path
            d="M0 540 Q180 390 360 470 Q560 320 790 450 Q1030 280 1240 430 Q1360 390 1440 450 L1440 900 L0 900 Z"
            fill="#7da487"
            opacity="0.72"
          />
          {/* Closer park hillside */}
          <path
            d="M0 600 Q320 495 660 565 Q1020 480 1440 570 L1440 900 L0 900 Z"
            fill="url(#vbHill1)"
          />
          {/* Velké Březno chateau silhouette */}
          <g transform="translate(560, 415)" fill="#fdf4e1" stroke="#b38c5b" strokeWidth="2">
            <rect x="0" y="55" width="240" height="95" rx="4" />
            <rect x="70" y="25" width="100" height="125" rx="4" />
            <polygon points="62,28 120,0 178,28" fill="#b5452e" />
            <rect x="0" y="45" width="240" height="12" fill="#b5452e" />
            {/* Windows */}
            {[20, 42, 86, 112, 138, 182, 204].map((wx) => (
              <rect key={wx} x={wx} y="75" width="13" height="24" rx="2" fill="#365c7d" opacity="0.65" />
            ))}
          </g>
          {/* Brewery chimney */}
          <rect x="945" y="420" width="18" height="120" fill="#a84932" />
          <rect x="942" y="416" width="24" height="7" fill="#fdf8ee" />
          {/* Labe river ribbon */}
          <path
            d="M0 705 Q380 650 760 725 Q1110 785 1440 700 L1440 835 Q1060 895 700 815 Q340 745 0 805 Z"
            fill="url(#vbRiver)"
          />
          {/* Ferry */}
          <g transform="translate(650, 742)">
            <polygon points="0,12 72,12 84,0 -10,0" fill="#fdf8ee" />
            <rect x="14" y="-12" width="28" height="12" rx="2" fill="#1f4e79" />
          </g>
        </svg>
      )}
      <div className="title-scrim" />

      <div className="title-card">
        <div className="title-enamel-plaque">
          <span>Velké Březno</span>
          <span>•</span>
          <span>Valtířov</span>
          <span>•</span>
          <span>Povrly &amp; Kozí vrch</span>
          <span>•</span>
          <span>Zubrnice</span>
        </div>

        <h1 className="title-heading">Velkobřezenský den</h1>
        <p className="title-subtitle">
          Vydej se na slunečný sobotní výlet po čtyřech skutečných místech Velkobřezenska — od
          zámku, pivovaru a škol přes in-line ovál v Pískovně ve Valtířově, přívozem na vyhlídku
          Kozí vrch (379 m n. m.) i Hurvínkem T3 až do skanzenu v Zubrnicích.
        </p>

        <div className="title-zone-strip" aria-label="4 skutečné lokality ve hře">
          <span className="title-zone-pill">🏰 Velké Březno</span>
          <span className="title-zone-pill">🛼 Valtířov · Pískovna</span>
          <span className="title-zone-pill">⛰️ Povrly · Kozí vrch 379 m</span>
          <span className="title-zone-pill">🚂 Zubrnice · Hurvínek T3</span>
        </div>

        <div className="hero-picker" role="radiogroup" aria-label="Výběr postavy">
          {(['matej', 'tereza'] as HeroId[]).map((heroId) => {
            const hero = HEROES[heroId];
            const isSelected = selectedHero === heroId;
            return (
              <button
                key={heroId}
                type="button"
                className={`hero-card ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelectHero(heroId)}
                role="radio"
                aria-checked={isSelected}
              >
                <CharacterAvatar
                  src={hero.portrait}
                  name={hero.name}
                  size={74}
                  fallbackColor={hero.shirtColor}
                  hairColor={hero.hairColor}
                  ring={isSelected ? 'apricot' : 'none'}
                />
                <div className="hero-card-info">
                  <h2 className="hero-card-name">
                    <span>{hero.name}</span>
                    {isSelected && <span className="hero-card-badge">Vybráno</span>}
                  </h2>
                  <p className="hero-card-desc">{hero.shortDesc}</p>
                  <p className="hero-card-quote">„{hero.quote}“</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="title-actions">
          <button type="button" className="btn-primary" onClick={onStartNew}>
            <span>🚲</span>
            <span>Vyrazit do obce</span>
          </button>
          {hasSave && (
            <button type="button" className="btn-enamel" onClick={onContinue}>
              <span>📖</span>
              <span>
                Pokračovat v rozehraném dni{savedSummary ? ` (${savedSummary})` : ''}
              </span>
            </button>
          )}
        </div>

        <div className="title-controls-hint">
          <span>
            <span className="kbd">WASD</span> / <span className="kbd">Šipky</span> pohyb
          </span>
          <span>
            <span className="kbd">E</span> / <span className="kbd">Mezerník</span> interakce
          </span>
          <span>
            <span className="kbd">B</span> kolo
          </span>
          <span>
            <span className="kbd">M</span> mapa
          </span>
          <span>
            <span className="kbd">J</span> deník
          </span>
        </div>
      </div>
    </div>
  );
};
