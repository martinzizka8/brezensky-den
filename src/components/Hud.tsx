import React, { useEffect, useMemo, useState } from 'react';
import type {
  GameState,
  LandmarkId,
  LiveEventState,
  ToastMessage,
  WorldMapData,
  ZoneId,
} from '../types/game';
import { HEROES, ITEMS, LANDMARKS, QUESTS, QUEST_ORDER, TIME_LABELS } from '../data/worldContent';
import { ZONES, ZONE_ORDER } from '../data/zoneMaps';
import { getRankForFame } from '../data/funContent';
import { CharacterAvatar } from './CharacterAvatar';

interface HudProps {
  mapData: WorldMapData;
  gameState: GameState;
  muted: boolean;
  musicEnabled: boolean;
  toasts: ToastMessage[];
  liveEvent?: LiveEventState | null;
  onDismissLiveEvent?: () => void;
  onOpenShop: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onTravelZone: (zoneId: ZoneId) => void;
  onOpenMap: () => void;
  onOpenJournal: () => void;
  onToggleBike: () => void;
  onFocusActiveQuest: () => void;
}

function pointsToString(pts: { x: number; y: number }[]): string {
  return pts.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ');
}

function filterMapWater(polys: WorldMapData['riverPolygons']) {
  return polys.filter((poly) => {
    if (poly.id === 'labe-real' || poly.id === 'labe-north-bank') return true;
    if (poly.points.length < 3) return false;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of poly.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return maxX - minX < 900 && maxY - minY < 500;
  });
}

function getQuestTargetLandmark(gameState: GameState): LandmarkId | null {
  if (!gameState.activeQuestId) return null;
  const qDef = QUESTS[gameState.activeQuestId];
  const qState = gameState.quests[gameState.activeQuestId];
  if (!qDef || !qState || qState.status === 'completed') return null;

  if (qState.status === 'ready') return qDef.landmarkId;
  if (qDef.id === 'q_babicka') {
    if (!gameState.inventory.includes('valecek') || !gameState.inventory.includes('tvaroh')) {
      return 'coop';
    }
    return 'babicka';
  }
  if (qDef.id === 'q_jiskra') {
    if (!gameState.inventory.includes('mic_jiskra')) return 'ropik';
    return 'jiskra';
  }
  if (qDef.id === 'q_skola1') return 'skola1';
  if (qDef.id === 'q_jidelna') return 'jidelna';
  if (qDef.id === 'q_skola2') return 'skola2';
  if (qDef.id === 'q_skolka') return 'skolka';
  if (qDef.id === 'q_piskovna') return 'valtirov_piskovna';
  if (qDef.id === 'q_valtirov') {
    if (!gameState.inventory.includes('preclik_kopecek')) return 'valtirov_kopecek';
    return 'valtirov_hrobka';
  }
  if (qDef.id === 'q_kozivrch') return 'povrly_kozivrch';
  if (qDef.id === 'q_povrly') return 'povrly_nestedice';
  if (qDef.id === 'q_zubrnice') return 'zubrnice_skanzen';
  if (qDef.id === 'q_slavnost') {
    if (qState.stage < 2 && !gameState.radioVariant) return 'urad';
    return 'zamek';
  }
  return qDef.targetLandmarkId ?? qDef.landmarkId;
}

export const Hud: React.FC<HudProps> = ({
  mapData,
  gameState,
  muted,
  musicEnabled,
  toasts,
  liveEvent,
  onDismissLiveEvent,
  onOpenShop,
  onToggleMute,
  onToggleMusic,
  onTravelZone,
  onOpenMap,
  onOpenJournal,
  onToggleBike,
  onFocusActiveQuest,
}) => {
  const hero = HEROES[gameState.heroId];
  const rankInfo = useMemo(() => getRankForFame(gameState.fame), [gameState.fame]);
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    if (!liveEvent) return undefined;
    setNowTs(Date.now());
    const timer = window.setInterval(() => {
      setNowTs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [liveEvent]);

  const liveEventSecLeft = liveEvent
    ? Math.max(0, Math.ceil((liveEvent.expiresAt - nowTs) / 1000))
    : 0;
  const completedCount = QUEST_ORDER.filter(
    (qId) => gameState.quests[qId].status === 'completed',
  ).length;
  const activeQuest = gameState.activeQuestId ? QUESTS[gameState.activeQuestId] : null;
  const activeQuestState = gameState.activeQuestId
    ? gameState.quests[gameState.activeQuestId]
    : null;
  const targetLandmarkId = getQuestTargetLandmark(gameState);

  const minimapRoads = useMemo(
    () => mapData.roads.filter((r) => r.kind === 'main' || r.kind === 'local' || r.kind === 'cycleway'),
    [mapData.roads],
  );
  const minimapWater = useMemo(() => filterMapWater(mapData.riverPolygons), [mapData.riverPolygons]);

  const activeStepText = useMemo(() => {
    if (!activeQuest || !activeQuestState) return '';
    if (activeQuestState.status === 'ready') {
      return `Vraťte se na: ${LANDMARKS[activeQuest.landmarkId].shortName}`;
    }
    const idx = Math.min(activeQuestState.stage, activeQuest.steps.length - 1);
    return activeQuest.steps[Math.max(0, idx)] ?? activeQuest.summary;
  }, [activeQuest, activeQuestState]);

  const timeInfo = TIME_LABELS[gameState.timeOfDay];
  const visibleInventory = gameState.inventory.slice(0, 7);
  const extraInvCount = Math.max(0, gameState.inventory.length - visibleInventory.length);

  return (
    <div className="hud-layer" aria-label="Herní lišta">
      {/* Top-left: Hero + Progress + Active Quest */}
      <div className="hud-top-left">
        <div className="hud-hero-card hud-interactive">
          <CharacterAvatar
            src={hero.portrait}
            name={hero.name}
            size={42}
            fallbackColor={hero.shirtColor}
            hairColor={hero.hairColor}
            ring="apricot"
          />
          <div className="hud-hero-meta">
            <div className="hud-hero-name-row">
              <span className="hud-hero-name">{hero.name}</span>
              <span
                className="hud-rank-badge"
                title={`${rankInfo.current.title} (${gameState.fame} slávy)`}
                aria-label={`Hodnost: ${rankInfo.current.title}`}
              >
                {rankInfo.current.icon}
              </span>
            </div>
            <div className="hud-badges">
              <span className="hud-chip chip-apricot">
                <span aria-hidden="true">{timeInfo.icon}</span>{' '}
                <span className="hud-chip-desktop">{timeInfo.label} · </span>
                <span>{timeInfo.hour}</span>
              </span>
              <span className="hud-chip chip-meadow">
                <span aria-hidden="true">✓</span> {completedCount} / {QUEST_ORDER.length}
                <span className="hud-chip-desktop"> úkolů</span>
              </span>
              <button
                type="button"
                className="hud-coin-btn"
                onClick={onOpenShop}
                title="Otevřít Březenský krámek"
                aria-label={`Otevřít Březenský krámek, máte ${gameState.coins} korun`}
              >
                <span aria-hidden="true">🪙</span>
                <span>{gameState.coins} Kč</span>
              </button>
            </div>
          </div>
        </div>

        {activeQuest && activeQuestState && activeQuestState.status !== 'completed' ? (
          <button
            type="button"
            className="hud-quest-chip"
            onClick={onFocusActiveQuest}
            title="Otevřít detail úkolu v deníku"
          >
            <span className="hud-quest-chip-icon" aria-hidden="true">
              {activeQuestState.status === 'ready' ? '⭐' : '🧭'}
            </span>
            <div className="hud-quest-chip-body">
              <div className="hud-quest-chip-label">
                {activeQuestState.status === 'ready' ? 'K odevzdání' : 'Aktivní úkol'}
              </div>
              <div className="hud-quest-chip-title">{activeQuest.shortTitle}</div>
              <div className="hud-quest-chip-step">{activeStepText}</div>
            </div>
          </button>
        ) : (
          <button
            type="button"
            className="hud-quest-chip"
            onClick={onFocusActiveQuest}
            style={{ borderLeftColor: '#2d6a4f' }}
          >
            <span className="hud-quest-chip-icon" aria-hidden="true">🎉</span>
            <div className="hud-quest-chip-body">
              <div className="hud-quest-chip-label" style={{ color: '#2d6a4f' }}>
                Volná procházka
              </div>
              <div className="hud-quest-chip-title">Prozkoumejte Velkobřezensko</div>
              <div className="hud-quest-chip-step">
                {completedCount >= QUEST_ORDER.length
                  ? 'Všechny úkoly jsou splněny!'
                  : 'Otevřete deník (J) a vyberte si další úkol.'}
              </div>
            </div>
          </button>
        )}
      </div>

      {/* Zone Switcher Bar */}
      <nav className="hud-zone-bar hud-interactive" aria-label="Přepínač lokalit">
        {ZONE_ORDER.map((zoneId) => {
          const zone = ZONES[zoneId];
          const isCurrent = gameState.currentZone === zoneId;
          const isVisited = gameState.visitedZones.includes(zoneId);
          return (
            <button
              key={zoneId}
              type="button"
              className={`hud-zone-pill ${isCurrent ? 'active' : ''}`}
              onClick={() => {
                if (!isCurrent) onTravelZone(zoneId);
              }}
              aria-current={isCurrent ? 'page' : undefined}
              title={`${zone.name} — ${zone.subtitle}`}
            >
              <span className="hud-zone-icon" aria-hidden="true">{zone.icon}</span>
              <span className="hud-zone-name">{zone.shortName}</span>
              {!isVisited && <span className="hud-zone-dot" title="Zatím nenavštíveno" />}
            </button>
          );
        })}
      </nav>

      {/* Active Bleskovka Live Event Banner */}
      {liveEvent && (
        <div
          className="bleskovka-banner hud-interactive"
          role="status"
          aria-live="polite"
        >
          <span className="bleskovka-icon" aria-hidden="true">
            {liveEvent.icon}
          </span>
          <div className="bleskovka-body">
            <div className="bleskovka-kicker">
              <span>⚡ Bleskovka</span>
              <span className="bleskovka-timer">{liveEventSecLeft} s</span>
            </div>
            <div className="bleskovka-title">{liveEvent.title}</div>
            <div className="bleskovka-sub">
              {liveEvent.subtitle} · <strong>+{liveEvent.rewardCoins} Kč</strong>
            </div>
          </div>
          {onDismissLiveEvent && (
            <button
              type="button"
              className="bleskovka-close"
              onClick={onDismissLiveEvent}
              aria-label="Zavřít bleskovku"
              title="Zavřít"
            >
              ×
            </button>
          )}
        </div>
      )}

      {/* Top-center: Toasts */}
      {toasts.length > 0 && (
        <div className={`toast-stack ${liveEvent ? 'has-bleskovka' : ''}`} aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast-item kind-${toast.kind}`}>
              <span className="toast-icon">{toast.icon}</span>
              <div>
                <div className="toast-title">{toast.title}</div>
                {toast.body && <div className="toast-body">{toast.body}</div>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Top-right: Minimap + Buttons */}
      <div className="hud-top-right">
        <button
          type="button"
          className="hud-minimap-wrap"
          onClick={onOpenMap}
          title="Otevřít interaktivní mapu (M)"
          aria-label="Otevřít interaktivní mapu"
        >
          <svg
            className="hud-minimap-svg"
            viewBox={`0 0 ${mapData.width} ${mapData.height}`}
            preserveAspectRatio="xMidYMid meet"
          >
            <rect width={mapData.width} height={mapData.height} fill="#dce8cf" />
            {mapData.parkPolygons.map((poly) => (
              <polygon
                key={poly.id}
                points={pointsToString(poly.points)}
                fill={poly.kind === 'forest' ? '#95bf99' : '#b8d9a8'}
                opacity="0.85"
              />
            ))}
            {minimapWater.map((poly) => (
              <polygon
                key={poly.id}
                points={pointsToString(poly.points)}
                fill="#4fa0c7"
              />
            ))}
            {minimapRoads.map((road) => (
              <polyline
                key={road.id}
                points={pointsToString(road.points)}
                fill="none"
                stroke={road.kind === 'main' ? '#e8c488' : '#f7f2e7'}
                strokeWidth={road.kind === 'main' ? 32 : 14}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {mapData.rails.map((rail) => (
              <polyline
                key={rail.id}
                points={pointsToString(rail.points)}
                fill="none"
                stroke="#6b635a"
                strokeWidth="12"
                strokeDasharray="28 18"
              />
            ))}
            {(Object.keys(mapData.anchors) as LandmarkId[]).map((lmId) => {
              const anchor = mapData.anchors[lmId];
              if (!anchor) return null;
              const isTarget = lmId === targetLandmarkId;
              const isDiscovered = gameState.discoveredLandmarks.includes(lmId);
              return (
                <g key={lmId}>
                  {isTarget && (
                    <circle
                      cx={anchor.pos.x}
                      cy={anchor.pos.y}
                      r={105}
                      fill="#f59e0b"
                      opacity="0.4"
                      style={{
                        transformBox: 'fill-box',
                        transformOrigin: 'center',
                        animation: 'pulseRing 1.5s ease-in-out infinite',
                      }}
                    />
                  )}
                  <circle
                    cx={anchor.pos.x}
                    cy={anchor.pos.y}
                    r={isTarget ? 64 : 42}
                    fill={isTarget ? '#f59e0b' : isDiscovered ? '#1f4e79' : '#9c8e7c'}
                    stroke="#fffdf7"
                    strokeWidth={18}
                  />
                </g>
              );
            })}
            {/* Player dot */}
            <circle
              cx={gameState.playerPos.x}
              cy={gameState.playerPos.y}
              r={68}
              fill="#b5452e"
              stroke="#fffdf7"
              strokeWidth={24}
            />
          </svg>
        </button>

        <div className="hud-top-buttons">
          <button
            type="button"
            className="btn-paper hud-btn-icon"
            onClick={onOpenMap}
            aria-label="Otevřít mapu"
            title="Otevřít interaktivní mapu (M)"
          >
            <span className="hud-btn-emoji" aria-hidden="true">🗺️</span>
            <span className="hud-btn-label">Mapa (M)</span>
          </button>
          <button
            type="button"
            className="btn-paper hud-btn-icon"
            onClick={onOpenJournal}
            aria-label="Otevřít deník a batoh"
            title="Otevřít deník a batoh (J)"
          >
            <span className="hud-btn-emoji" aria-hidden="true">📓</span>
            <span className="hud-btn-label">Deník (J)</span>
          </button>
          <button
            type="button"
            className={`btn-paper hud-btn-icon hud-btn-square ${musicEnabled ? 'music-active' : ''}`}
            onClick={onToggleMusic}
            aria-label={musicEnabled ? 'Vypnout hudbu' : 'Zapnout hudbu'}
            aria-pressed={musicEnabled}
            title={musicEnabled ? 'Vypnout doprovodnou hudbu' : 'Zapnout doprovodnou hudbu'}
          >
            <span className="hud-btn-emoji" aria-hidden="true">{musicEnabled ? '🎶' : '🎵'}</span>
          </button>
          <button
            type="button"
            className="btn-paper hud-btn-icon hud-btn-square"
            onClick={onToggleMute}
            aria-label={muted ? 'Zapnout zvuk' : 'Ztlumit zvuk'}
            title={muted ? 'Zapnout zvuk' : 'Ztlumit zvuk'}
          >
            <span className="hud-btn-emoji" aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
          </button>
        </div>
      </div>

      {/* Bottom-center: Controls & Inventory Pills */}
      <div className="hud-bottom-center hud-bottom-dock">
        <div className="hud-action-dock hud-interactive">
          <button
            type="button"
            className={`hud-toggle-btn ${gameState.onBike ? 'active' : ''}`}
            onClick={onToggleBike}
            disabled={!gameState.bikeUnlocked}
            title={
              gameState.bikeUnlocked
                ? 'Přepnout pěšky / kolo (B)'
                : 'Kolo získáte od babičky po upečení koláče'
            }
          >
            <span>{gameState.onBike ? '🚲' : '🥾'}</span>
            <span>{gameState.bikeUnlocked ? (gameState.onBike ? 'Na kole (B)' : 'Pěšky (B)') : 'Kolo 🔒'}</span>
          </button>

          {gameState.inventory.length > 0 && (
            <div className="hud-inv-pills" aria-label="Rychlý náhled batohu">
              {visibleInventory.map((itemId) => {
                const def = ITEMS[itemId];
                if (!def) return null;
                return (
                  <span
                    key={itemId}
                    className={`hud-inv-pill ${def.isCollectible ? 'collectible' : ''}`}
                    title={`${def.name} — ${def.description}`}
                  >
                    {def.icon}
                  </span>
                );
              })}
              {extraInvCount > 0 && (
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '4px 8px', fontSize: 11 }}
                  onClick={onOpenJournal}
                >
                  +{extraInvCount}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
