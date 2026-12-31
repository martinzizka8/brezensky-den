import React from 'react';
import type { GameState, ZoneId } from '../types/game';
import { QUESTS, QUEST_ORDER } from '../data/worldContent';
import { ZONES } from '../data/zoneMaps';

interface RegionOverviewMapProps {
  gameState: GameState;
  onInspectZone: (zoneId: ZoneId) => void;
  onTravelZone?: (zoneId: ZoneId) => void;
}

// True-to-GPS stylized SVG positions of the 4 interconnected villages
// Labe curves from NW (Valtířov) -> center (Velké Březno / Povrly) -> E (past Povrly)
// Zubrnice sits SE up the České středohoří valley along railway T3
const NODES: {
  id: ZoneId;
  x: number;
  y: number;
  sub: string;
}[] = [
  { id: 'valtirov', x: 145, y: 175, sub: 'Pískovna · Na Kopečku · Hrobka' },
  { id: 'povrly', x: 420, y: 105, sub: 'ObÚ Mírová 165 · Neštědice · Kozí vrch' },
  { id: 'velke_brezno', x: 350, y: 270, sub: 'Zámek · Pivovar · Školy · Přívoz · Nádraží' },
  { id: 'zubrnice', x: 645, y: 315, sub: 'Hurvínek T3 · Skanzen · Kostel' },
];

export const RegionOverviewMap: React.FC<RegionOverviewMapProps> = ({
  gameState,
  onInspectZone,
  onTravelZone,
}) => {
  const countQuests = (zId: ZoneId) => {
    const qs = QUEST_ORDER.filter((id) => QUESTS[id].zoneId === zId);
    const done = qs.filter((id) => gameState.quests[id]?.status === 'completed').length;
    return { done, total: qs.length };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="big-map-frame" style={{ padding: 0, overflow: 'hidden' }}>
        <svg
          viewBox="0 0 800 420"
          className="big-map-svg"
          role="img"
          aria-label="Přehledová mapa propojení Velkobřezenska"
          style={{ display: 'block', width: '100%', height: 'auto' }}
        >
          <defs>
            <linearGradient id="regBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#d7e6c3" />
              <stop offset="60%" stopColor="#c9dcad" />
              <stop offset="100%" stopColor="#b2cc94" />
            </linearGradient>
            <linearGradient id="regRiver" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#3c92bc" />
              <stop offset="50%" stopColor="#4ea3cc" />
              <stop offset="100%" stopColor="#3585ad" />
            </linearGradient>
          </defs>
          <rect width="800" height="420" fill="url(#regBg)" />

          {/* České středohoří hill contours */}
          <ellipse cx="320" cy="70" rx="145" ry="52" fill="#8fb37d" opacity="0.55" />
          <ellipse cx="660" cy="295" rx="165" ry="125" fill="#8cb078" opacity="0.52" />
          <ellipse cx="140" cy="360" rx="190" ry="95" fill="#9bc086" opacity="0.48" />

          {/* Kozí vrch marker (north bank, 379 m) */}
          <g transform="translate(278, 88)">
            <polygon points="0,-14 16,12 -16,12" fill="#4b5563" stroke="#1f2937" strokeWidth="2" />
            <text y="26" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1f2937">
              ▲ Kozí vrch (379 m)
            </text>
          </g>

          {/* Real curving Labe river NW -> E */}
          <path
            d="M -20 92 Q 115 110 210 155 Q 310 198 430 182 Q 565 162 820 148"
            fill="none"
            stroke="#e8d8b6"
            strokeWidth="52"
            strokeLinecap="round"
          />
          <path
            d="M -20 92 Q 115 110 210 155 Q 310 198 430 182 Q 565 162 820 148"
            fill="none"
            stroke="url(#regRiver)"
            strokeWidth="40"
            strokeLinecap="round"
          />
          <path
            d="M -20 92 Q 115 110 210 155 Q 310 198 430 182 Q 565 162 820 148"
            fill="none"
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="3"
            strokeDasharray="18 22"
          />
          <text x="595" y="167" fontSize="13" fontWeight="800" fill="#fffdf7" opacity="0.9">
            řeka Labe →
          </text>

          {/* CONNECTION 1: Labská stezka č. 2 (Velké Březno <-> Valtířov) */}
          <path
            d="M 145 175 Q 230 225 350 270"
            fill="none"
            stroke="#2f855a"
            strokeWidth="6"
            strokeDasharray="10 6"
          />
          <rect x="206" y="218" width="122" height="20" rx="10" fill="rgba(253,248,238,0.94)" stroke="#2f855a" strokeWidth="1.5" />
          <text x="267" y="232" textAnchor="middle" fontSize="10" fontWeight="800" fill="#1e563b">
            🚲 Labská stezka č. 2
          </text>

          {/* CONNECTION 2: Přívoz přes Labe (Velké Březno <-> Povrly) */}
          <line x1="350" y1="270" x2="420" y2="105" stroke="#0369a1" strokeWidth="5" strokeDasharray="7 5" />
          <rect x="336" y="176" width="96" height="20" rx="10" fill="rgba(253,248,238,0.94)" stroke="#0369a1" strokeWidth="1.5" />
          <text x="384" y="190" textAnchor="middle" fontSize="10" fontWeight="800" fill="#0c4a6e">
            ⛴️ Přívoz Labe
          </text>

          {/* CONNECTION 3: Valtířov <-> Povrly (north shore / Neštědice) */}
          <path
            d="M 145 175 Q 250 112 420 105"
            fill="none"
            stroke="#d97706"
            strokeWidth="3.5"
            strokeDasharray="6 6"
          />

          {/* CONNECTION 4: Zubrnická museální železnice T3 (Velké Březno <-> Zubrnice) */}
          <path
            d="M 350 270 Q 505 292 645 315"
            fill="none"
            stroke="#991b1b"
            strokeWidth="6"
          />
          <path
            d="M 350 270 Q 505 292 645 315"
            fill="none"
            stroke="#fef3c7"
            strokeWidth="2.5"
            strokeDasharray="10 10"
          />
          <rect x="442" y="294" width="128" height="20" rx="10" fill="rgba(253,248,238,0.94)" stroke="#b91c1c" strokeWidth="1.5" />
          <text x="506" y="308" textAnchor="middle" fontSize="10" fontWeight="800" fill="#7f1d1d">
            🚂 Hurvínek M131 (T3)
          </text>

          {/* CONNECTION 5: Povrly <-> Zubrnice (valley road across hills) */}
          <path
            d="M 420 105 Q 570 140 645 315"
            fill="none"
            stroke="#78716c"
            strokeWidth="3.5"
            strokeDasharray="8 6"
          />
          <rect x="525" y="198" width="108" height="20" rx="10" fill="rgba(253,248,238,0.92)" stroke="#78716c" strokeWidth="1.3" />
          <text x="579" y="212" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#44403c">
            🚲 Údolím středohoří
          </text>

          {/* Compass rose */}
          <g transform="translate(744, 52)">
            <circle r="22" fill="rgba(253,248,238,0.9)" stroke="#6b5c47" strokeWidth="1.5" />
            <text y="-7" textAnchor="middle" fontSize="11" fontWeight="900" fill="#b5452e">S</text>
            <polygon points="0,-5 4,7 0,4 -4,7" fill="#b5452e" />
          </g>

          {/* Village Nodes */}
          {NODES.map((n) => {
            const z = ZONES[n.id];
            const isHere = gameState.currentZone === n.id;
            const visited = gameState.visitedZones.includes(n.id);
            const q = countQuests(n.id);
            return (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                style={{ cursor: 'pointer' }}
                onClick={() => onInspectZone(n.id)}
              >
                {isHere && (
                  <circle r="38" fill="#f59e0b" opacity="0.28" />
                )}
                <circle
                  r={isHere ? 30 : 25}
                  fill={visited ? z.accentColor : '#8c8070'}
                  stroke="#fffdf7"
                  strokeWidth="4"
                />
                <text y="8" textAnchor="middle" fontSize={isHere ? 24 : 20}>
                  {z.icon}
                </text>
                <rect
                  x="-78"
                  y="32"
                  width="156"
                  height="38"
                  rx="10"
                  fill="rgba(253,248,238,0.95)"
                  stroke={isHere ? '#d97706' : 'rgba(36,28,21,0.2)'}
                  strokeWidth={isHere ? 2 : 1.3}
                />
                <text y="47" textAnchor="middle" fontSize="12" fontWeight="800" fill="#241c15">
                  {z.name} {isHere ? '· tady' : ''}
                </text>
                <text y="62" textAnchor="middle" fontSize="10" fontWeight="700" fill="#5c4f41">
                  Úkoly {q.done}/{q.total} · {visited ? 'navštíveno' : 'objevit →'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Quick clickable village jump cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 8 }}>
        {NODES.map((n) => {
          const z = ZONES[n.id];
          const isHere = gameState.currentZone === n.id;
          return (
            <div
              key={n.id}
              style={{
                background: isHere ? '#fff7e6' : '#fffdf8',
                border: `1.5px solid ${isHere ? '#d97706' : 'rgba(36,28,21,0.14)'}`,
                borderRadius: 12,
                padding: '9px 11px',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 13 }}>
                {z.icon} {z.name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--ink-muted)', lineHeight: 1.3 }}>
                {n.sub}
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 4 }}>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ flex: 1, padding: '4px 7px', fontSize: 11 }}
                  onClick={() => onInspectZone(n.id)}
                >
                  Detail mapy
                </button>
                {onTravelZone && !isHere && (
                  <button
                    type="button"
                    className="btn-enamel"
                    style={{ flex: 1, padding: '4px 7px', fontSize: 11 }}
                    onClick={() => onTravelZone(n.id)}
                  >
                    Vyrazit →
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
