import React, { useMemo, useState } from 'react';
import type {
  AchievementId,
  GameState,
  LandmarkId,
  PolaroidPhoto,
  QuestId,
  QuestStatus,
  WorldMapData,
  ZoneId,
} from '../types/game';
import {
  COLLECTIBLES,
  ITEMS,
  LANDMARKS,
  POSTCARDS,
  QUESTS,
  QUEST_ORDER,
} from '../data/worldContent';
import { ZONES, ZONE_ORDER, getZoneForLandmark, getZoneMap } from '../data/zoneMaps';
import { RegionOverviewMap } from './RegionOverviewMap';
import { ACHIEVEMENTS, getRankForFame } from '../data/funContent';

export type JournalTab = 'map' | 'quests' | 'postcards' | 'passport' | 'bag';

interface MapAndJournalModalProps {
  mapData: WorldMapData;
  gameState: GameState;
  initialTab: JournalTab;
  initialPostcardView?: 'postcards' | 'album';
  onClose: () => void;
  onFastTravel: (landmarkId: LandmarkId) => void;
  onTravelZone?: (zoneId: ZoneId) => void;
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
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const p of poly.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return maxX - minX < 900 && maxY - minY < 500;
  });
}

function formatRecordTime(ms: number): string {
  return `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
}

function formatPhotoTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function getAchievementProgress(achId: AchievementId, gs: GameState): string {
  switch (achId) {
    case 'duck_boss':
      return `${Math.min(gs.stats.ducksFed, 3)} / 3`;
    case 'dog_friend':
      return `${Math.min(gs.stats.dogsPetted, 3)} / 3`;
    case 'street_scorer':
      return `${Math.min(gs.stats.streetGoals, 1)} / 1`;
    case 'event_hunter':
      return `${Math.min(gs.stats.eventsWon, 2)} / 2`;
    case 'valley_reporter':
      return `${Math.min(gs.stats.photosTaken, 3)} / 3`;
    case 'local_patron':
      return `${Math.min(gs.ownedShopItems.length, 2)} / 2`;
  }
}

function downloadPolaroid(photo: PolaroidPhoto, index: number) {
  const ext = photo.dataUrl.startsWith('data:image/png') ? 'png' : 'jpg';
  const link = document.createElement('a');
  link.download = `brezno-momentka-${index + 1}.${ext}`;
  link.href = photo.dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export const MapAndJournalModal: React.FC<MapAndJournalModalProps> = ({
  gameState,
  initialTab,
  initialPostcardView,
  onClose,
  onFastTravel,
  onTravelZone,
  onPinQuest,
}) => {
  const [tab, setTab] = useState<JournalTab>(initialTab);
  const [postcardView, setPostcardView] = useState<'postcards' | 'album'>(
    initialPostcardView ?? 'postcards',
  );
  const [inspectedZone, setInspectedZone] = useState<ZoneId | 'region'>(gameState.currentZone);
  const [failedPhotos, setFailedPhotos] = useState<Record<string, boolean>>({});
  const rankInfo = useMemo(() => getRankForFame(gameState.fame), [gameState.fame]);

  const activeTargetId = useMemo<LandmarkId | null>(() => {
    if (!gameState.activeQuestId) return null;
    const q = QUESTS[gameState.activeQuestId];
    const qs = gameState.quests[gameState.activeQuestId];
    if (!q || !qs || qs.status === 'completed') return null;
    if (qs.status === 'ready') return q.landmarkId;
    return q.targetLandmarkId ?? q.landmarkId;
  }, [gameState.activeQuestId, gameState.quests]);

  const initialLandmark = useMemo<LandmarkId>(() => {
    if (activeTargetId && getZoneForLandmark(activeTargetId) === gameState.currentZone) {
      return activeTargetId;
    }
    return ZONES[gameState.currentZone].spawnAnchor;
  }, [activeTargetId, gameState.currentZone]);

  const [selectedLandmark, setSelectedLandmark] = useState<LandmarkId>(initialLandmark);

  const detailZoneId: ZoneId = inspectedZone === 'region' ? gameState.currentZone : inspectedZone;
  const inspectedMapData = useMemo(() => getZoneMap(detailZoneId), [detailZoneId]);
  const landmarkIds = useMemo(
    () => Object.keys(inspectedMapData.anchors) as LandmarkId[],
    [inspectedMapData.anchors],
  );
  const mapWater = useMemo(
    () => filterMapWater(inspectedMapData.riverPolygons),
    [inspectedMapData.riverPolygons],
  );

  const handleSelectZone = (zoneId: ZoneId | 'region') => {
    setInspectedZone(zoneId);
    if (zoneId === 'region') return;
    if (activeTargetId && getZoneForLandmark(activeTargetId) === zoneId) {
      setSelectedLandmark(activeTargetId);
      return;
    }
    const zoneMap = getZoneMap(zoneId);
    const firstLm =
      zoneMap.anchors[ZONES[zoneId].spawnAnchor]
        ? ZONES[zoneId].spawnAnchor
        : ((Object.keys(zoneMap.anchors)[0] as LandmarkId | undefined) ?? 'babicka');
    setSelectedLandmark(firstLm);
  };

  const selectedLmDef = LANDMARKS[selectedLandmark] ?? LANDMARKS.babicka;
  const selectedLmDiscovered = gameState.discoveredLandmarks.includes(selectedLandmark);
  const selectedLmAnchorExists = Boolean(inspectedMapData.anchors[selectedLandmark]);

  const postcardList = useMemo(() => Object.values(POSTCARDS), []);
  const completedQuests = QUEST_ORDER.filter(
    (id) => gameState.quests[id]?.status === 'completed',
  ).length;
  const sortedQuestOrder = useMemo(
    () =>
      [...QUEST_ORDER].sort((a, b) => {
        const diff =
          QUEST_STATUS_PRIORITY[gameState.quests[a]?.status ?? 'available'] -
          QUEST_STATUS_PRIORITY[gameState.quests[b]?.status ?? 'available'];
        if (diff !== 0) return diff;
        return QUEST_ORDER.indexOf(a) - QUEST_ORDER.indexOf(b);
      }),
    [gameState.quests],
  );

  const totalVisited = gameState.visitedZones.length;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Mapa a deník Velkobřezenska"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="paper-modal wide">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <span>📓</span>
              <span>Průvodce Velkobřezenskem</span>
            </h2>
            <p className="modal-subtitle">
              Skutečné mapy z OpenStreetMap • {totalVisited}/{ZONE_ORDER.length} obcí •{' '}
              {completedQuests}/{QUEST_ORDER.length} úkolů • {gameState.unlockedPostcards.length}/
              {postcardList.length} pohlednic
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
            <span>
              Úkoly ({completedQuests}/{QUEST_ORDER.length})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'postcards'}
            className={`journal-tab ${tab === 'postcards' ? 'active' : ''}`}
            onClick={() => setTab('postcards')}
          >
            <span>📮</span>
            <span>
              Pohlednice ({gameState.unlockedPostcards.length}/{postcardList.length})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'passport'}
            className={`journal-tab ${tab === 'passport' ? 'active' : ''}`}
            onClick={() => setTab('passport')}
          >
            <span>🏆</span>
            <span>Pas &amp; Rekordy</span>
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="map-zone-pills" role="group" aria-label="Výběr obce na mapě">
                <button
                  type="button"
                  className={`map-zone-pill ${inspectedZone === 'region' ? 'active' : ''}`}
                  onClick={() => handleSelectZone('region')}
                >
                  <span aria-hidden="true">🗺️</span>
                  <span>Celý region</span>
                </button>
                {ZONE_ORDER.map((zId) => {
                  const z = ZONES[zId];
                  const isSel = inspectedZone === zId;
                  const isHere = gameState.currentZone === zId;
                  const visited = gameState.visitedZones.includes(zId);
                  return (
                    <button
                      key={zId}
                      type="button"
                      className={`map-zone-pill ${isSel ? 'active' : ''}`}
                      onClick={() => handleSelectZone(zId)}
                    >
                      <span aria-hidden="true">{z.icon}</span>
                      <span>{z.name}</span>
                      {isHere && <span className="map-zone-here">tady</span>}
                      {!visited && <span className="hud-zone-dot" aria-label="Nenavštíveno" />}
                    </button>
                  );
                })}
              </div>

              {inspectedZone === 'region' ? (
                <RegionOverviewMap
                  gameState={gameState}
                  onInspectZone={(zId) => handleSelectZone(zId)}
                  onTravelZone={onTravelZone}
                />
              ) : (
              <div className="map-layout">
                <div className="big-map-frame">
                  <svg
                    className="big-map-svg"
                    viewBox={`0 0 ${inspectedMapData.width} ${inspectedMapData.height}`}
                    role="img"
                    aria-label={`Interaktivní mapa: ${ZONES[detailZoneId].name}`}
                  >
                    <rect
                      width={inspectedMapData.width}
                      height={inspectedMapData.height}
                      fill="#dce8cf"
                    />
                    {inspectedMapData.parkPolygons.map((poly) => (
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
                    {inspectedMapData.roads.map((road) => (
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
                        strokeWidth={road.kind === 'main' ? 28 : road.kind === 'local' ? 14 : 7}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                    {inspectedMapData.rails.map((rail) => (
                      <polyline
                        key={rail.id}
                        points={pointsToString(rail.points)}
                        fill="none"
                        stroke="#635b52"
                        strokeWidth="10"
                        strokeDasharray="24 14"
                      />
                    ))}
                    {inspectedMapData.buildings.map((b) => (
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
                      const anchor = inspectedMapData.anchors[lmId];
                      if (!anchor) return null;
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
                            x={anchor.pos.x - 130}
                            y={anchor.pos.y + 62}
                            width={260}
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
                            fontSize="26"
                            fontWeight="800"
                            fill="#241c15"
                            fontFamily="Plus Jakarta Sans, sans-serif"
                          >
                            {def.shortName}
                          </text>
                        </g>
                      );
                    })}

                    {/* Player marker only on current zone */}
                    {detailZoneId === gameState.currentZone && (
                      <g transform={`translate(${gameState.playerPos.x}, ${gameState.playerPos.y})`}>
                        <circle r={44} fill="#b5452e" stroke="#fffdf7" strokeWidth={12} />
                        <circle r={14} fill="#fffdf7" />
                      </g>
                    )}
                  </svg>
                </div>

                <div className="map-landmark-panel">
                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        color: 'var(--enamel)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                      }}
                    >
                      {ZONES[detailZoneId].icon} {ZONES[detailZoneId].name} •{' '}
                      {selectedLmDiscovered ? 'Objeveno' : 'Zatím neprozkoumáno'}
                    </div>
                    <h3
                      style={{
                        margin: '4px 0 2px',
                        fontFamily: 'var(--font-display)',
                        fontSize: 20,
                      }}
                    >
                      {selectedLmDef.icon} {selectedLmDef.name}
                    </h3>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 8 }}>
                      {selectedLmDef.address}
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 12.5,
                        lineHeight: 1.45,
                        color: 'var(--ink-soft)',
                      }}
                    >
                      {selectedLmDiscovered
                        ? selectedLmDef.description
                        : 'Vyrazte sem pěšky, na kole, přívozem nebo Hurvínkem, abyste místo objevili a odemkli rychlý přesun.'}
                    </p>
                  </div>

                  {selectedLmAnchorExists && (
                    <button
                      type="button"
                      className={selectedLmDiscovered ? 'btn-enamel' : 'btn-ghost'}
                      disabled={!selectedLmDiscovered}
                      onClick={() => onFastTravel(selectedLandmark)}
                    >
                      <span>{selectedLmDiscovered ? '🚲' : '🔒'}</span>
                      <span>
                        {selectedLmDiscovered ? 'Rychlý přesun sem' : 'Nejdřív objevte přímo'}
                      </span>
                    </button>
                  )}

                  {detailZoneId !== gameState.currentZone && onTravelZone && (
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '9px 16px', fontSize: 13 }}
                      onClick={() => onTravelZone(detailZoneId)}
                    >
                      <span>{ZONES[detailZoneId].icon}</span>
                      <span>Navštívit obec: {ZONES[detailZoneId].shortName}</span>
                    </button>
                  )}

                  <div style={{ borderTop: '1px solid rgba(36,28,21,0.1)', paddingTop: 10 }}>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        color: 'var(--ink-muted)',
                        marginBottom: 6,
                      }}
                    >
                      Místa v obci (
                      {
                        landmarkIds.filter((id) => gameState.discoveredLandmarks.includes(id))
                          .length
                      }
                      /{landmarkIds.length})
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
            </div>
          )}

          {tab === 'quests' && (
            <div className="quests-list">
              {sortedQuestOrder.map((qId) => {
                const qDef = QUESTS[qId];
                const qState = gameState.quests[qId];
                if (!qDef || !qState) return null;
                const statusInfo = STATUS_META[qState.status];
                const isPinned = gameState.activeQuestId === qId;
                const canPin =
                  qState.status === 'active' ||
                  qState.status === 'available' ||
                  qState.status === 'ready';
                const zoneMeta = ZONES[qDef.zoneId];

                return (
                  <div
                    key={qId}
                    className={`quest-card status-${qState.status} ${isPinned ? 'is-pinned' : ''}`}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 8,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <span
                          className="quest-zone-badge"
                          style={{
                            color: zoneMeta.accentColor,
                            borderColor: `${zoneMeta.accentColor}44`,
                            backgroundColor: `${zoneMeta.accentColor}14`,
                          }}
                        >
                          <span aria-hidden="true">{zoneMeta.icon}</span>
                          <span>{zoneMeta.shortName}</span>
                        </span>
                        <h3
                          style={{
                            margin: '5px 0 0',
                            fontFamily: 'var(--font-display)',
                            fontSize: 17,
                          }}
                        >
                          {qDef.title}
                        </h3>
                      </div>
                      <span className={`quest-status-badge ${statusInfo.className}`}>
                        {statusInfo.label}
                      </span>
                    </div>

                    <p
                      style={{
                        margin: 0,
                        fontSize: 12.5,
                        lineHeight: 1.45,
                        color: 'var(--ink-soft)',
                      }}
                    >
                      {qState.status === 'locked'
                        ? 'Odemkne se po splnění alespoň 6 úkolů po celém Velkobřezensku.'
                        : qDef.summary}
                    </p>

                    {qState.status !== 'locked' && (
                      <ul className="quest-steps">
                        {qDef.steps.map((step, i) => {
                          const stepDone =
                            qState.status === 'completed' ||
                            (qState.status === 'ready' && i < qDef.steps.length - 1) ||
                            i < qState.stage;
                          return (
                            <li key={`${qId}-s-${i}`} className={stepDone ? 'done' : ''}>
                              {stepDone ? '☑ ' : '☐ '}
                              {step}
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        marginTop: 'auto',
                        paddingTop: 6,
                      }}
                    >
                      <span
                        style={{ fontSize: 11.5, color: 'var(--ink-muted)', fontWeight: 600 }}
                      >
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="polaroid-subtoggle" role="tablist" aria-label="Pohlednice nebo fotoalbum">
                <button
                  type="button"
                  role="tab"
                  aria-selected={postcardView === 'postcards'}
                  className={`polaroid-subtoggle-btn ${postcardView === 'postcards' ? 'active' : ''}`}
                  onClick={() => setPostcardView('postcards')}
                >
                  <span>📮 Pohlednice ({gameState.unlockedPostcards.length}/{postcardList.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={postcardView === 'album'}
                  className={`polaroid-subtoggle-btn ${postcardView === 'album' ? 'active' : ''}`}
                  onClick={() => setPostcardView('album')}
                >
                  <span>📸 Fotoalbum ({gameState.photos.length})</span>
                </button>
              </div>

              {postcardView === 'postcards' ? (
                <div className="postcard-grid">
                  {postcardList.map((card) => {
                    const unlocked = gameState.unlockedPostcards.includes(card.id);
                    const zoneMeta = ZONES[card.zoneId];
                    const showPhoto = Boolean(unlocked && card.photo && !failedPhotos[card.id]);
                    return (
                      <div
                        key={card.id}
                        className={`postcard-card ${unlocked ? 'unlocked' : ''}`}
                        style={unlocked ? { borderTop: `5px solid ${card.accentColor}` } : undefined}
                      >
                        <div className="postcard-stamp">
                          <span>{unlocked ? card.icon : '❓'}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingRight: 52, flexWrap: 'wrap' }}>
                          <span
                            className="postcard-badge"
                            style={{ background: unlocked ? card.accentColor : '#9c8e7c' }}
                          >
                            {unlocked ? card.badge : 'Neodemčeno'}
                          </span>
                          <span className="postcard-zone-chip">
                            {zoneMeta.icon} {zoneMeta.shortName}
                          </span>
                        </div>
                        <div style={{ paddingRight: 52 }}>
                          <h3
                            style={{
                              margin: '2px 0 2px',
                              fontFamily: 'var(--font-display)',
                              fontSize: 18,
                            }}
                          >
                            {unlocked ? card.title : 'Tajemná pohlednice'}
                          </h3>
                          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                            {unlocked
                              ? card.subtitle
                              : `Splňte úkol na místě: ${LANDMARKS[card.id].shortName}`}
                          </div>
                        </div>

                        {showPhoto && card.photo && (
                          <div className="postcard-photo-wrap">
                            <img
                              src={card.photo}
                              alt={card.title}
                              className="postcard-photo"
                              loading="lazy"
                              onError={() =>
                                setFailedPhotos((prev) => ({ ...prev, [card.id]: true }))
                              }
                            />
                            {card.photoCredit && (
                              <div className="postcard-credit">{card.photoCredit}</div>
                            )}
                          </div>
                        )}

                        <p
                          style={{
                            margin: '4px 0 0',
                            fontSize: 12.5,
                            lineHeight: 1.45,
                            color: 'var(--ink-soft)',
                          }}
                        >
                          {unlocked
                            ? card.realFact
                            : 'Až tohle místo zažijete na vlastní oči, přidáte si jeho skutečný příběh i fotografii do sbírky.'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : gameState.photos.length === 0 ? (
                <div className="polaroid-empty">
                  <div className="polaroid-empty-icon" aria-hidden="true">📸</div>
                  <div className="polaroid-empty-title">Fotoalbum je zatím prázdné</div>
                  <p className="polaroid-empty-hint">
                    Vyfoťte si momentku tlačítkem 📸 nebo klávesou <strong>C</strong>!
                  </p>
                </div>
              ) : (
                <div className="polaroid-grid">
                  {gameState.photos.map((photo, idx) => {
                    const zoneMeta = ZONES[photo.zoneId] ?? ZONES.velke_brezno;
                    return (
                      <article key={photo.id} className="polaroid-frame">
                        <div className="polaroid-img-wrap">
                          <img
                            src={photo.dataUrl}
                            alt={photo.caption}
                            className="polaroid-img"
                            loading="lazy"
                          />
                        </div>
                        <div className="polaroid-meta">
                          <div className="polaroid-caption">{photo.caption}</div>
                          <div className="polaroid-sub">
                            <span>
                              {zoneMeta.icon} {zoneMeta.shortName}
                            </span>
                            <span>{formatPhotoTime(photo.takenAt)}</span>
                          </div>
                          <button
                            type="button"
                            className="btn-paper polaroid-download-btn"
                            onClick={() => downloadPolaroid(photo, idx)}
                          >
                            <span>📥</span>
                            <span>Stáhnout fotku</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'passport' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <div
                className="rank-banner"
                style={{ '--rank-color': rankInfo.current.color } as React.CSSProperties}
              >
                <div className="rank-banner-icon" aria-hidden="true">
                  {rankInfo.current.icon}
                </div>
                <div className="rank-banner-body">
                  <div className="rank-banner-kicker">
                    Hodnost {rankInfo.current.level} · Březenská sláva
                  </div>
                  <div className="rank-banner-title">{rankInfo.current.title}</div>
                  <div className="rank-progress-track" aria-hidden="true">
                    <div
                      className="rank-progress-fill"
                      style={{ width: `${rankInfo.progressPct}%` }}
                    />
                  </div>
                  <div className="rank-banner-meta">
                    <span>
                      <strong>{gameState.fame}</strong> bodů slávy ·{' '}
                      <strong>{gameState.coins} Kč</strong> v peněžence
                    </span>
                    <span>
                      {rankInfo.next
                        ? `Do „${rankInfo.next.title}“ zbývá ${Math.max(0, rankInfo.next.minFame - gameState.fame)}`
                        : 'Nejvyšší dosažitelná hodnost!'}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="inv-section-title">
                  🛂 Velkobřezenský výletní pas ({totalVisited}/{ZONE_ORDER.length} razítek)
                </h3>
                <div className="passport-grid">
                  {ZONE_ORDER.map((zoneId) => {
                    const zone = ZONES[zoneId];
                    const visited = gameState.visitedZones.includes(zoneId);
                    const isHere = gameState.currentZone === zoneId;
                    const zoneQuests = QUEST_ORDER.filter((qId) => QUESTS[qId]?.zoneId === zoneId);
                    const zoneDone = zoneQuests.filter(
                      (qId) => gameState.quests[qId]?.status === 'completed',
                    ).length;

                    return (
                      <div
                        key={zoneId}
                        className={`passport-stamp ${visited ? 'stamped' : 'unvisited'}`}
                        style={
                          visited
                            ? ({ '--stamp-color': zone.accentColor } as React.CSSProperties)
                            : undefined
                        }
                      >
                        <div className="passport-stamp-seal" aria-hidden="true">
                          <span className="passport-stamp-icon">{zone.icon}</span>
                          <span className="passport-stamp-word">
                            {visited ? 'NAVŠTÍVENO' : 'PRÁZDNÉ'}
                          </span>
                        </div>
                        <div className="passport-stamp-info">
                          <div className="passport-stamp-title">{zone.name}</div>
                          <div className="passport-stamp-sub">{zone.subtitle}</div>
                          <div className="passport-stamp-meta">
                            <span>
                              Úkoly: <strong>{zoneDone} / {zoneQuests.length}</strong>
                            </span>
                            {isHere ? (
                              <span className="passport-here-pill">📍 Jste zde</span>
                            ) : (
                              onTravelZone && (
                                <button
                                  type="button"
                                  className={visited ? 'btn-paper' : 'btn-primary'}
                                  style={{ padding: '5px 12px', fontSize: 11.5 }}
                                  onClick={() => onTravelZone(zoneId)}
                                >
                                  {visited ? 'Cestovat sem' : 'Vyrazit'}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="inv-section-title">🏆 Osobní rekordy</h3>
                <div className="records-grid">
                  <div
                    className={`record-card ${gameState.records.bestInlineMs !== null ? 'achieved' : ''}`}
                  >
                    <div className="record-icon" aria-hidden="true">
                      🛼
                    </div>
                    <div className="record-label">In-line časovka Pískovna</div>
                    <div className="record-value">
                      {gameState.records.bestInlineMs !== null
                        ? formatRecordTime(gameState.records.bestInlineMs)
                        : 'Zatím nezajeto'}
                    </div>
                    <div className="record-hint">2 kola na asfaltu ve Valtířově</div>
                  </div>

                  <div
                    className={`record-card ${gameState.records.bestPenaltyScore > 0 ? 'achieved' : ''}`}
                  >
                    <div className="record-icon" aria-hidden="true">
                      ⚽
                    </div>
                    <div className="record-label">Penalty FK Jiskra</div>
                    <div className="record-value">
                      {gameState.records.bestPenaltyScore} / 5 gólů
                    </div>
                    <div className="record-hint">Nejlepší série na hřišti v Aleji sportovců</div>
                  </div>

                  <div
                    className={`record-card ${gameState.records.ferryZeroSplash ? 'achieved gold' : ''}`}
                  >
                    <div className="record-icon" aria-hidden="true">
                      ⛴️
                    </div>
                    <div className="record-label">Přívoz bez šplouchnutí</div>
                    <div className="record-value">
                      {gameState.records.ferryZeroSplash
                        ? 'Splněno! Zlatý plavčík'
                        : 'Zkuste bez kontaktu'}
                    </div>
                    <div className="record-hint">Přeplujte Labe bez jediného zásahu kládou</div>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="inv-section-title">
                  🌟 Hravé úspěchy ({gameState.achievements.length}/{ACHIEVEMENTS.length})
                </h3>
                <div className="achievements-grid">
                  {ACHIEVEMENTS.map((ach) => {
                    const earned = gameState.achievements.includes(ach.id);
                    return (
                      <div
                        key={ach.id}
                        className={`achievement-card ${earned ? 'earned' : 'locked'}`}
                      >
                        <div className="achievement-icon" aria-hidden="true">
                          {ach.icon}
                        </div>
                        <div className="achievement-body">
                          <div className="achievement-title-row">
                            <span className="achievement-title">{ach.title}</span>
                            <span className="achievement-badge">
                              {earned ? '✓ Splněno' : getAchievementProgress(ach.id, gameState)}
                            </span>
                          </div>
                          <div className="achievement-desc">{ach.description}</div>
                          <div className="achievement-goal">{ach.goalText}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'bag' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <h3 className="inv-section-title">
                  ✨ Tajné poklady Velkobřezenska ({gameState.collectiblesFound.length}/
                  {COLLECTIBLES.length})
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
                          <div
                            style={{
                              fontSize: 11.5,
                              color: 'var(--ink-soft)',
                              marginTop: 2,
                              lineHeight: 1.35,
                            }}
                          >
                            {found ? col.description : `Nápověda: ${col.hint}`}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="inv-section-title">
                  🎒 Předměty v batohu ({gameState.inventory.length})
                </h3>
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
                            <div
                              style={{
                                fontSize: 11.5,
                                color: 'var(--ink-soft)',
                                marginTop: 2,
                                lineHeight: 1.35,
                              }}
                            >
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
