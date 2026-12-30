import React, { useMemo, useState } from 'react';
import type { GameState, LandmarkId, QuestId, QuestStatus, WorldMapData } from '../types/game';
import {
  COLLECTIBLES,
  ITEMS,
  LANDMARKS,
  POSTCARDS,
  QUESTS,
  QUEST_ORDER,
} from '../data/worldContent';

export type JournalTab = 'map' | 'quests' | 'postcards' | 'bag';

interface MapAndJournalModalProps {
  mapData: WorldMapData;
  gameState: GameState;
  initialTab: JournalTab;
  onClose: () => void;
  onFastTravel: (landmarkId: LandmarkId) => void;
  onPinQuest: (questId: QuestId) => void;
}

const QUEST_STATUS_PRIORITY: Record<QuestStatus, number> = {
  ready: 0,
  active: 1,
  available: 2,
  locked: 3,
  completed: 4,
};

const STATUS_META: Record<QuestStatus, { label: string; className: string }> = {
  completed: { label: 'Splněno', className: 'badge-completed' },
  ready: { label: 'K odevzdání', className: 'badge-ready' },
  active: { label: 'Aktivní', className: 'badge-active' },
  available: { label: 'K dispozici', className: 'badge-available' },
  locked: { label: 'Zamčeno', className: 'badge-locked' },
};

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

export const MapAndJournalModal: React.FC<MapAndJournalModalProps> = ({
  mapData,
  gameState,
  initialTab,
  onClose,
  onFastTravel,
  onPinQuest,
}) => {
  const [tab, setTab] = useState<JournalTab>(initialTab);
  const [selectedLandmark, setSelectedLandmark] = useState<LandmarkId>(
    gameState.activeQuestId ? QUESTS[gameState.activeQuestId].landmarkId : 'babicka',
  );

  const landmarkIds = useMemo(() => Object.keys(mapData.anchors) as LandmarkId[], [mapData.anchors]);
  const mapWater = useMemo(() => filterMapWater(mapData.riverPolygons), [mapData.riverPolygons]);
  const selectedLmDef = LANDMARKS[selectedLandmark];
  const selectedLmDiscovered = gameState.discoveredLandmarks.includes(selectedLandmark);

  const activeTargetId = useMemo<LandmarkId | null>(() => {
    if (!gameState.activeQuestId) return null;
    const q = QUESTS[gameState.activeQuestId];
    const qs = gameState.quests[gameState.activeQuestId];
    if (qs.status === 'completed') return null;
    if (qs.status === 'ready') return q.landmarkId;
    return q.targetLandmarkId ?? q.landmarkId;
  }, [gameState.activeQuestId, gameState.quests]);

  const postcardList = useMemo(() => Object.values(POSTCARDS), []);
  const completedQuests = QUEST_ORDER.filter((id) => gameState.quests[id].status === 'completed').length;
  const sortedQuestOrder = useMemo(
    () =>
      [...QUEST_ORDER].sort(
        (a, b) =>
          QUEST_STATUS_PRIORITY[gameState.quests[a].status] -
          QUEST_STATUS_PRIORITY[gameState.quests[b].status],
      ),
    [gameState.quests],
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Mapa a deník Velkého Března"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="paper-modal wide">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <span>📓</span>
              <span>Průvodce Velkým Březnem</span>
            </h2>
            <p className="modal-subtitle">
              Skutečná mapa obce z OpenStreetMap • {completedQuests} / {QUEST_ORDER.length} úkolů •{' '}
              {gameState.unlockedPostcards.length} / {postcardList.length} pohlednic
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Zavřít">
            ×
          </button>
        </div>

        <div className="journal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'map'}
            className={`journal-tab ${tab === 'map' ? 'active' : ''}`}
            onClick={() => setTab('map')}
          >
            <span>🗺️</span>
            <span>Mapa obce</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'quests'}
            className={`journal-tab ${tab === 'quests' ? 'active' : ''}`}
            onClick={() => setTab('quests')}
          >
            <span>🧭</span>
            <span>Úkoly ({completedQuests}/{QUEST_ORDER.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'postcards'}
            className={`journal-tab ${tab === 'postcards' ? 'active' : ''}`}
            onClick={() => setTab('postcards')}
          >
            <span>📮</span>
            <span>Pohlednice ({gameState.unlockedPostcards.length}/{postcardList.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'bag'}
            className={`journal-tab ${tab === 'bag' ? 'active' : ''}`}
            onClick={() => setTab('bag')}
          >
            <span>🎒</span>
            <span>Batoh ({gameState.inventory.length})</span>
          </button>
        </div>

        <div className="modal-body">
          {tab === 'map' && (
            <div className="map-layout">
              <div className="big-map-frame">
                <svg
                  className="big-map-svg"
                  viewBox={`0 0 ${mapData.width} ${mapData.height}`}
                  role="img"
                  aria-label="Interaktivní mapa Velkého Března"
                >
                  <rect width={mapData.width} height={mapData.height} fill="#dce8cf" />
                  {mapData.parkPolygons.map((poly) => (
                    <polygon
                      key={poly.id}
                      points={pointsToString(poly.points)}
                      fill={
                        poly.kind === 'forest'
                          ? '#91bb95'
                          : poly.kind === 'pitch'
                            ? '#8cc78a'
                            : '#b8d9a8'
                      }
                      opacity="0.9"
                    />
                  ))}
                  {mapWater.map((poly) => (
                    <polygon
                      key={poly.id}
                      points={pointsToString(poly.points)}
                      fill="#4ba0c8"
                    />
                  ))}
                  {mapData.roads.map((road) => (
                    <polyline
                      key={road.id}
                      points={pointsToString(road.points)}
                      fill="none"
                      stroke={
                        road.kind === 'main'
                          ? '#e6bf7e'
                          : road.kind === 'cycleway'
                            ? '#8cb989'
                            : '#fbf6ec'
                      }
                      strokeWidth={
                        road.kind === 'main' ? 28 : road.kind === 'local' ? 14 : 7
                      }
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                  {mapData.rails.map((rail) => (
                    <polyline
                      key={rail.id}
                      points={pointsToString(rail.points)}
                      fill="none"
                      stroke="#635b52"
                      strokeWidth="10"
                      strokeDasharray="24 14"
                    />
                  ))}
                  {mapData.buildings.map((b) => (
                    <polygon
                      key={b.id}
                      points={pointsToString(b.points)}
                      fill="#d6c5ad"
                      stroke="#a9947b"
                      strokeWidth="3"
                    />
                  ))}

                  {/* Landmarks */}
                  {landmarkIds.map((lmId) => {
                    const anchor = mapData.anchors[lmId];
                    const def = LANDMARKS[lmId];
                    const isDiscovered = gameState.discoveredLandmarks.includes(lmId);
                    const isSelected = selectedLandmark === lmId;
                    const isTarget = activeTargetId === lmId;
                    return (
                      <g
                        key={lmId}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setSelectedLandmark(lmId)}
                      >
                        {isTarget && (
                          <circle
                            cx={anchor.pos.x}
                            cy={anchor.pos.y}
                            r={95}
                            fill="#f59e0b"
                            opacity="0.32"
                          />
                        )}
                        <circle
                          cx={anchor.pos.x}
                          cy={anchor.pos.y}
                          r={isSelected ? 64 : 50}
                          fill={isSelected ? '#1f4e79' : isDiscovered ? def.color : '#8b7f70'}
                          stroke="#fffdf7"
                          strokeWidth={14}
                        />
                        <text
                          x={anchor.pos.x}
                          y={anchor.pos.y + 18}
                          textAnchor="middle"
                          fontSize="54"
                        >
                          {isDiscovered ? def.icon : '?'}
                        </text>
                        <rect
                          x={anchor.pos.x - 125}
                          y={anchor.pos.y + 62}
                          width={250}
                          height={44}
                          rx={14}
                          fill="rgba(253,248,238,0.92)"
                          stroke="rgba(36,28,21,0.16)"
                          strokeWidth={4}
                        />
                        <text
                          x={anchor.pos.x}
                          y={anchor.pos.y + 92}
                          textAnchor="middle"
                          fontSize="28"
                          fontWeight="800"
                          fill="#241c15"
                          fontFamily="Plus Jakarta Sans, sans-serif"
                        >
                          {def.shortName}
                        </text>
                      </g>
                    );
                  })}

                  {/* Player marker */}
                  <g transform={`translate(${gameState.playerPos.x}, ${gameState.playerPos.y})`}>
                    <circle r={44} fill="#b5452e" stroke="#fffdf7" strokeWidth={12} />
                    <circle r={14} fill="#fffdf7" />
                  </g>
                </svg>
              </div>

              <div className="map-landmark-panel">
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--enamel)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {selectedLmDiscovered ? 'Objevené místo' : 'Zatím neprozkoumáno'}
                  </div>
                  <h3 style={{ margin: '4px 0 2px', fontFamily: 'var(--font-display)', fontSize: 20 }}>
                    {selectedLmDef.icon} {selectedLmDef.name}
                  </h3>
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 8 }}>
                    {selectedLmDef.address}
                  </div>
                  <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45, color: 'var(--ink-soft)' }}>
                    {selectedLmDiscovered
                      ? selectedLmDef.description
                      : 'Dojeďte na toto místo pěšky nebo na kole, abyste ho objevili a odemkli rychlý přesun.'}
                  </p>
                </div>

                <button
                  type="button"
                  className={selectedLmDiscovered ? 'btn-enamel' : 'btn-ghost'}
                  disabled={!selectedLmDiscovered}
                  onClick={() => onFastTravel(selectedLandmark)}
                >
                  <span>{selectedLmDiscovered ? '🚲' : '🔒'}</span>
                  <span>
                    {selectedLmDiscovered ? 'Rychlý přesun sem' : 'Nejdřív objevte pěšky'}
                  </span>
                </button>

                <div style={{ borderTop: '1px solid rgba(36,28,21,0.1)', paddingTop: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-muted)', marginBottom: 6 }}>
                    Místa v obci ({gameState.discoveredLandmarks.length}/{landmarkIds.length})
                  </div>
                  <div className="landmark-quick-list">
                    {landmarkIds.map((lmId) => {
                      const def = LANDMARKS[lmId];
                      const disc = gameState.discoveredLandmarks.includes(lmId);
                      return (
                        <button
                          key={lmId}
                          type="button"
                          className={`landmark-quick-item ${selectedLandmark === lmId ? 'selected' : ''} ${!disc ? 'undiscovered' : ''}`}
                          onClick={() => setSelectedLandmark(lmId)}
                        >
                          <span>
                            {disc ? def.icon : '❔'} {def.shortName}
                          </span>
                          {activeTargetId === lmId && <span title="Cíl aktivního úkolu">⭐</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'quests' && (
            <div className="quests-list">
              {sortedQuestOrder.map((qId) => {
                const qDef = QUESTS[qId];
                const qState = gameState.quests[qId];
                const statusInfo = STATUS_META[qState.status];
                const isPinned = gameState.activeQuestId === qId;
                const canPin = qState.status === 'active' || qState.status === 'available' || qState.status === 'ready';

                return (
                  <div
                    key={qId}
                    className={`quest-card status-${qState.status} ${isPinned ? 'is-pinned' : ''}`}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 17 }}>
                        {qDef.title}
                      </h3>
                      <span className={`quest-status-badge ${statusInfo.className}`}>
                        {statusInfo.label}
                      </span>
                    </div>

                    <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45, color: 'var(--ink-soft)' }}>
                      {qState.status === 'locked'
                        ? 'Odemkne se po splnění alespoň 5 obecních úkolů.'
                        : qDef.summary}
                    </p>

                    {qState.status !== 'locked' && (
                      <ul className="quest-steps">
                        {qDef.steps.map((step, i) => {
                          const stepDone = qState.status === 'completed' || (qState.status === 'ready' && i < qDef.steps.length - 1) || i < qState.stage;
                          return (
                            <li key={`${qId}-s-${i}`} className={stepDone ? 'done' : ''}>
                              {stepDone ? '☑ ' : '☐ '}
                              {step}
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 6 }}>
                      <span style={{ fontSize: 11.5, color: 'var(--ink-muted)', fontWeight: 600 }}>
                        {LANDMARKS[qDef.landmarkId].icon} {LANDMARKS[qDef.landmarkId].shortName}
                      </span>
                      {canPin && (
                        <button
                          type="button"
                          className={isPinned ? 'btn-meadow' : 'btn-ghost'}
                          style={{ padding: '5px 11px', fontSize: 11.5 }}
                          onClick={() => onPinQuest(qId)}
                        >
                          {isPinned ? '🧭 Sledováno' : 'Sledovat'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'postcards' && (
            <div className="postcard-grid">
              {postcardList.map((card) => {
                const unlocked = gameState.unlockedPostcards.includes(card.id);
                return (
                  <div
                    key={card.id}
                    className={`postcard-card ${unlocked ? 'unlocked' : ''}`}
                    style={unlocked ? { borderTop: `5px solid ${card.accentColor}` } : undefined}
                  >
                    <div className="postcard-stamp">
                      <span>{unlocked ? card.icon : '❓'}</span>
                    </div>
                    <span
                      className="postcard-badge"
                      style={{ background: unlocked ? card.accentColor : '#9c8e7c' }}
                    >
                      {unlocked ? card.badge : 'Neodemčeno'}
                    </span>
                    <div style={{ paddingRight: 52 }}>
                      <h3 style={{ margin: '2px 0 2px', fontFamily: 'var(--font-display)', fontSize: 18 }}>
                        {unlocked ? card.title : 'Tajemná pohlednice'}
                      </h3>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {unlocked ? card.subtitle : `Splňte úkol na místě: ${LANDMARKS[card.id].shortName}`}
                      </div>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: 12.5, lineHeight: 1.45, color: 'var(--ink-soft)' }}>
                      {unlocked
                        ? card.realFact
                        : 'Až tohle místo zažijete na vlastní oči, přidáte si jeho skutečný příběh do sbírky.'}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'bag' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <h3 className="inv-section-title">
                  ✨ Tajné březenské poklady ({gameState.collectiblesFound.length}/{COLLECTIBLES.length})
                </h3>
                <div className="inv-grid">
                  {COLLECTIBLES.map((col) => {
                    const found = gameState.collectiblesFound.includes(col.id);
                    return (
                      <div
                        key={col.id}
                        className={`inv-card ${found ? 'treasure-found' : 'treasure-locked'}`}
                      >
                        <div className="inv-card-icon">{found ? col.icon : '❓'}</div>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 13 }}>
                            {found ? col.name : 'Skrytý poklad'}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', marginTop: 2, lineHeight: 1.35 }}>
                            {found ? col.description : `Nápověda: ${col.hint}`}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="inv-section-title">🎒 Předměty v batohu ({gameState.inventory.length})</h3>
                {gameState.inventory.length === 0 ? (
                  <p style={{ fontSize: 13.5, color: 'var(--ink-muted)', margin: 0 }}>
                    Batoh je zatím prázdný. Zajděte si pro první úkol k babičce!
                  </p>
                ) : (
                  <div className="inv-grid">
                    {gameState.inventory.map((itemId) => {
                      const def = ITEMS[itemId];
                      if (!def) return null;
                      return (
                        <div key={itemId} className="inv-card">
                          <div className="inv-card-icon">{def.icon}</div>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: 13 }}>{def.name}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', marginTop: 2, lineHeight: 1.35 }}>
                              {def.description}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
