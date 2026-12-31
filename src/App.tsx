import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AchievementId,
  ActiveDialogue,
  CollectibleId,
  DialogueChoice,
  GameState,
  HeroId,
  InventoryItemId,
  LandmarkId,
  LiveEventKind,
  LiveEventState,
  MiniGameId,
  NpcId,
  PlayerFunStats,
  PolaroidPhoto,
  QuestId,
  RadioVariantId,
  ShopItemId,
  TimeOfDay,
  ToastMessage,
  Vec2,
  ZoneId,
} from './types/game';
import { ZONES, getArrivalSpawn, getZoneForLandmark, getZoneMap } from './data/zoneMaps';
import {
  ACHIEVEMENTS,
  SHOP_ITEMS,
  buildPhotoCaption,
  getRankForFame,
} from './data/funContent';
import {
  COLLECTIBLES,
  ITEMS,
  LANDMARKS,
  NPCS,
  POSTCARDS,
  QUESTS,
  QUEST_ORDER,
  RADIO_VARIANTS,
  buildDialogueForNpc,
  createInitialGameState,
} from './data/worldContent';
import { soundEngine } from './audio/soundEngine';
import { GameCanvas } from './components/GameCanvas';
import { TitleScreen } from './components/TitleScreen';
import { Hud } from './components/Hud';
import { DialogueModal } from './components/DialogueModal';
import { MapAndJournalModal, type JournalTab } from './components/MapAndJournalModal';
import { MiniGameHost } from './components/minigames/MiniGameHost';
import { EndingModal } from './components/EndingModal';
import { ShopModal } from './components/ShopModal';
import { PolaroidToast } from './components/PolaroidToast';

const SAVE_KEY = 'velke-brezno-save-v1';
const CURRENT_MAP_VERSION = 10;
const LIVE_EVENT_INITIAL_DELAY_MS = 18_000;
const LIVE_EVENT_REPEAT_DELAY_MS = 48_000;
const LIVE_EVENT_DURATION_MS = 45_000;
type SavedGamePayload = GameState & { mapVersion?: number };
const SIDE_QUESTS: QuestId[] = [
  'q_babicka',
  'q_pav',
  'q_hurvinek',
  'q_privoz',
  'q_cibich',
  'q_jiskra',
  'q_skola1',
  'q_jidelna',
  'q_skola2',
  'q_skolka',
  'q_piskovna',
  'q_valtirov',
  'q_kozivrch',
  'q_povrly',
  'q_zubrnice',
];

function getSafeZoneSpawn(zoneId: ZoneId): Vec2 {
  const zoneMap = getZoneMap(zoneId);
  const spawnAnchorId = ZONES[zoneId].spawnAnchor;
  const anchor = zoneMap.anchors[spawnAnchorId] ?? Object.values(zoneMap.anchors)[0];
  let x = anchor ? anchor.interactPos.x : zoneMap.width * 0.5;
  let y = anchor ? anchor.interactPos.y + 24 : zoneMap.height * 0.5;

  // Nudge gently away from any portal trigger so travel never immediately bounces back
  for (const portal of zoneMap.portals ?? []) {
    const dx = x - portal.pos.x;
    const dy = y - portal.pos.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 90) {
      const nx = dist > 0.1 ? dx / dist : 0;
      const ny = dist > 0.1 ? dy / dist : 1;
      x = portal.pos.x + nx * 105;
      y = portal.pos.y + ny * 105;
    }
  }

  return {
    x: Math.max(60, Math.min(zoneMap.width - 60, x)),
    y: Math.max(60, Math.min(zoneMap.height - 60, y)),
  };
}

function computeTimeOfDay(quests: GameState['quests']): TimeOfDay {
  const done = QUEST_ORDER.filter((id) => quests[id]?.status === 'completed').length;
  if (done <= 0) return 'rano';
  if (done <= 2) return 'dopoledne';
  if (done <= 5) return 'poledne';
  if (done <= 9) return 'odpoledne';
  return 'zlata';
}

function loadSavedGame(): GameState | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedGamePayload>;
    if (!parsed || !parsed.heroId || !parsed.quests || !parsed.playerPos) return null;

    const mergedQuests: GameState['quests'] = { ...parsed.quests } as GameState['quests'];
    const migratedFromBeforeV5 = (parsed.mapVersion ?? 0) < 5;
    for (const qId of QUEST_ORDER) {
      if (!mergedQuests[qId]) {
        mergedQuests[qId] = {
          status: qId === 'q_slavnost' ? 'locked' : 'available',
          stage: 0,
          miniGameWon: false,
        };
      }
    }
    if (migratedFromBeforeV5) {
      // v4 -> v5: canteen moved to q_jidelna; q_skola2 is now chalkboard
      mergedQuests.q_jidelna = {
        status: 'available',
        stage: 0,
        miniGameWon: false,
      };
      mergedQuests.q_skola2 = {
        status: 'available',
        stage: 0,
        miniGameWon: false,
      };
    }

    const safeZone: ZoneId =
      parsed.currentZone && ZONES[parsed.currentZone] ? parsed.currentZone : 'velke_brezno';
    const visitedRaw = Array.isArray(parsed.visitedZones)
      ? parsed.visitedZones.filter((z): z is ZoneId => Boolean(z && ZONES[z]))
      : [];
    const safeVisited: ZoneId[] = visitedRaw.length > 0 ? visitedRaw : ['velke_brezno'];
    if (!safeVisited.includes(safeZone)) safeVisited.push(safeZone);

    const safeRecords = {
      bestInlineMs:
        typeof parsed.records?.bestInlineMs === 'number' ? parsed.records.bestInlineMs : null,
      bestPenaltyScore:
        typeof parsed.records?.bestPenaltyScore === 'number' ? parsed.records.bestPenaltyScore : 0,
      ferryZeroSplash: Boolean(parsed.records?.ferryZeroSplash),
    };

    const safeStats: PlayerFunStats = {
      ducksFed: 0,
      dogsPetted: 0,
      streetGoals: 0,
      eventsWon: 0,
      photosTaken: 0,
      ...(parsed.stats ?? {}),
    };

    const safePhotos: PolaroidPhoto[] = Array.isArray(parsed.photos)
      ? parsed.photos.slice(0, 10)
      : [];

    const safeHat: 'none' | 'cap' | 'crown' =
      parsed.equippedHat === 'cap' || parsed.equippedHat === 'crown' ? parsed.equippedHat : 'none';

    const zoneMap = getZoneMap(safeZone);
    const outOfBounds =
      parsed.playerPos.x < 0 ||
      parsed.playerPos.y < 0 ||
      parsed.playerPos.x > zoneMap.width ||
      parsed.playerPos.y > zoneMap.height;

    const baseMigrated: GameState = {
      ...(parsed as GameState),
      currentZone: safeZone,
      visitedZones: safeVisited,
      records: safeRecords,
      quests: mergedQuests,
      coins: typeof parsed.coins === 'number' ? parsed.coins : 5,
      fame: typeof parsed.fame === 'number' ? parsed.fame : 0,
      ownedShopItems: Array.isArray(parsed.ownedShopItems) ? parsed.ownedShopItems : [],
      equippedHat: safeHat,
      equippedGlasses: Boolean(parsed.equippedGlasses),
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      stats: safeStats,
      photos: safePhotos,
    };

    if (parsed.mapVersion !== CURRENT_MAP_VERSION || outOfBounds) {
      return {
        ...baseMigrated,
        playerPos: getSafeZoneSpawn(safeZone),
        playerDir: { x: 0, y: 1 },
      };
    }

    return baseMigrated;
  } catch {
    return null;
  }
}

function addUnique<T>(arr: T[], item: T): T[] {
  return arr.includes(item) ? arr : [...arr, item];
}

function pickNextActiveQuest(quests: GameState['quests']): QuestId | null {
  const priorityOrder: QuestId[] = [
    'q_slavnost',
    'q_babicka',
    'q_pav',
    'q_hurvinek',
    'q_privoz',
    'q_cibich',
    'q_jiskra',
    'q_skola1',
    'q_jidelna',
    'q_skola2',
    'q_skolka',
    'q_piskovna',
    'q_valtirov',
    'q_kozivrch',
    'q_povrly',
    'q_zubrnice',
  ];
  for (const id of priorityOrder) {
    if (quests[id]?.status === 'ready') return id;
  }
  for (const id of priorityOrder) {
    if (quests[id]?.status === 'active') return id;
  }
  for (const id of QUEST_ORDER) {
    if (quests[id]?.status === 'available') return id;
  }
  return null;
}

function formatSecondsCs(ms: number): string {
  return `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
}

let liveEventSeq = 0;

function pickLiveEventForZone(zoneId: ZoneId): LiveEventState {
  liveEventSeq += 1;
  const zoneMap = getZoneMap(zoneId);
  const anchorList = Object.values(zoneMap.anchors).filter((a): a is NonNullable<typeof a> =>
    Boolean(a),
  );

  const clampPos = (p: Vec2): Vec2 => ({
    x: Math.max(96, Math.min(zoneMap.width - 96, Math.round(p.x))),
    y: Math.max(96, Math.min(zoneMap.height - 96, Math.round(p.y))),
  });

  const roadPoint = (): Vec2 => {
    const candidateRoads = zoneMap.roads.filter((r) => r.points.length >= 2);
    if (candidateRoads.length > 0) {
      const road = candidateRoads[Math.floor(Math.random() * candidateRoads.length)];
      const mid = road.points[Math.floor(road.points.length / 2)];
      return clampPos(mid);
    }
    if (anchorList.length > 0) {
      const a = anchorList[Math.floor(Math.random() * anchorList.length)];
      return clampPos(a.interactPos);
    }
    return clampPos({ x: zoneMap.width * 0.5, y: zoneMap.height * 0.5 });
  };

  const anchorPos = (preferredIds: LandmarkId[]): Vec2 => {
    for (const id of preferredIds) {
      const a = zoneMap.anchors[id];
      if (a) return clampPos({ x: a.interactPos.x + 28, y: a.interactPos.y + 12 });
    }
    return roadPoint();
  };

  const templates: Record<
    LiveEventKind,
    {
      title: string;
      subtitle: string;
      icon: string;
      rewardCoins: number;
      rewardFame: number;
      preferred: LandmarkId[];
    }
  > = {
    runaway_peacock: {
      title: 'Utekl páv Ferdinand!',
      subtitle: 'Dohonit a pohladit u parku',
      icon: '🦚',
      rewardCoins: 10,
      rewardFame: 30,
      preferred: ['zamek', 'zubrnice_skanzen', 'valtirov_hrobka', 'povrly_kozivrch'],
    },
    fresh_pastries: {
      title: 'Čerstvé koláče vytaženy!',
      subtitle: 'Stihni voňavý balíček včas',
      icon: '🥐',
      rewardCoins: 8,
      rewardFame: 25,
      preferred: ['coop', 'babicka', 'valtirov_kopecek', 'zubrnice_skanzen', 'povrly_nestedice'],
    },
    lost_balloon: {
      title: 'Zatoulaný pouťový balónek',
      subtitle: 'Chyť ho dřív, než uletí',
      icon: '🎈',
      rewardCoins: 9,
      rewardFame: 25,
      preferred: ['jiskra', 'privoz', 'valtirov_piskovna', 'povrly_privoz', 'zubrnice_nadrazi'],
    },
    golden_photo: {
      title: 'Zlatý okamžik pro fotku',
      subtitle: 'Zastav se u vyhlídky na snímek',
      icon: '📸',
      rewardCoins: 12,
      rewardFame: 35,
      preferred: ['privoz', 'povrly_kozivrch', 'valtirov_piskovna', 'zubrnice_kostel', 'pivovar'],
    },
  };

  const pool: LiveEventKind[] =
    zoneId === 'velke_brezno'
      ? ['runaway_peacock', 'fresh_pastries', 'lost_balloon', 'golden_photo']
      : ['fresh_pastries', 'lost_balloon', 'golden_photo'];

  const kind = pool[Math.floor(Math.random() * pool.length)];
  const tpl = templates[kind];
  const pos = Math.random() < 0.72 ? anchorPos(tpl.preferred) : roadPoint();

  return {
    id: `ev-${Date.now()}-${liveEventSeq}`,
    kind,
    zoneId,
    title: tpl.title,
    subtitle: tpl.subtitle,
    icon: tpl.icon,
    pos,
    rewardCoins: tpl.rewardCoins,
    rewardFame: tpl.rewardFame,
    expiresAt: Date.now() + LIVE_EVENT_DURATION_MS,
  };
}

function findNearestLandmarkId(zoneId: ZoneId, pos: Vec2): LandmarkId | null {
  const zoneMap = getZoneMap(zoneId);
  let bestId: LandmarkId | null = null;
  let bestDist = Infinity;
  for (const id of Object.keys(zoneMap.anchors) as LandmarkId[]) {
    const a = zoneMap.anchors[id];
    if (!a) continue;
    const d = Math.hypot(a.pos.x - pos.x, a.pos.y - pos.y);
    if (d < bestDist) {
      bestDist = d;
      bestId = id;
    }
  }
  return bestDist <= 380 ? bestId : null;
}

function persistSaveSafely(payload: SavedGamePayload): boolean {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    try {
      const trimmed: SavedGamePayload = {
        ...payload,
        photos: payload.photos.slice(0, Math.max(0, payload.photos.length - 4)),
      };
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(trimmed));
      return true;
    } catch {
      try {
        const noPhotos: SavedGamePayload = { ...payload, photos: [] };
        window.localStorage.setItem(SAVE_KEY, JSON.stringify(noPhotos));
        return true;
      } catch {
        return false;
      }
    }
  }
}

export default function App() {
  const [selectedHero, setSelectedHero] = useState<HeroId>('matej');
  const [savedSnapshot, setSavedSnapshot] = useState<GameState | null>(() => loadSavedGame());
  const [gameState, setGameState] = useState<GameState>(() => ({
    ...createInitialGameState('matej'),
    phase: 'title',
  }));
  const [dialogue, setDialogue] = useState<ActiveDialogue | null>(null);
  const [journalTab, setJournalTab] = useState<JournalTab | null>(null);
  const [postcardInitialView, setPostcardInitialView] = useState<'postcards' | 'album'>('postcards');
  const [shopOpen, setShopOpen] = useState(false);
  const [activeLiveEvent, setActiveLiveEvent] = useState<LiveEventState | null>(null);
  const [latestPhoto, setLatestPhoto] = useState<PolaroidPhoto | null>(null);
  const [celebrationNonce, setCelebrationNonce] = useState(0);
  const [activeMiniGame, setActiveMiniGame] = useState<{
    miniGame: MiniGameId;
    questId: QuestId;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [muted, setMuted] = useState(false);
  const [musicEnabled, setMusicEnabled] = useState(false);
  const [teleportTarget, setTeleportTarget] = useState<{ pos: Vec2; nonce: number } | null>(
    null,
  );
  const [bubbleEvent] = useState<{
    npcId: NpcId;
    text: string;
    nonce: number;
  } | null>(null);

  const toastCounter = useRef(0);
  const lastToastRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const teleportNonceRef = useRef(0);
  const hasSpawnedFirstEventRef = useRef(false);
  const seenAchievementsRef = useRef<Set<AchievementId>>(new Set());
  const seenRankLevelRef = useRef<number>(1);
  const liveEventSpawnTimerRef = useRef<number | null>(null);

  const pushToast = useCallback(
    (title: string, body: string | undefined, icon: string, kind: ToastMessage['kind'] = 'info') => {
      const key = `${title}|${body ?? ''}`;
      const now = Date.now();
      if (lastToastRef.current.key === key && now - lastToastRef.current.at < 700) {
        return;
      }
      lastToastRef.current = { key, at: now };
      toastCounter.current += 1;
      const id = `toast-${toastCounter.current}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, body, icon, kind }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  // Keep sound engine synced with current zone
  useEffect(() => {
    soundEngine.setZone(gameState.currentZone);
  }, [gameState.currentZone]);

  // Keep StrictMode-safe progress refs aligned with loaded/reset state
  useEffect(() => {
    const rankLevel = getRankForFame(gameState.fame).current.level;
    if (rankLevel < seenRankLevelRef.current) {
      seenRankLevelRef.current = rankLevel;
    }
    if (gameState.achievements.length === 0 && seenAchievementsRef.current.size > 0) {
      seenAchievementsRef.current.clear();
    }
  }, [gameState.fame, gameState.achievements.length]);

  // Auto-dismiss latest Polaroid toast after 4.5 s
  useEffect(() => {
    if (!latestPhoto) return undefined;
    const timer = window.setTimeout(() => {
      setLatestPhoto((prev) => (prev?.id === latestPhoto.id ? null : prev));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [latestPhoto]);

  // Autosave when playing or ending (quota-safe)
  useEffect(() => {
    if (gameState.phase === 'title') return;
    const payload: SavedGamePayload = { ...gameState, mapVersion: CURRENT_MAP_VERSION };
    persistSaveSafely(payload);
    setSavedSnapshot(gameState);
  }, [gameState]);

  const isPaused = Boolean(
    dialogue || journalTab || shopOpen || activeMiniGame || gameState.phase === 'ending',
  );

  // Live Event Scheduler ("⚡ Březenské bleskovky")
  useEffect(() => {
    if (liveEventSpawnTimerRef.current !== null) {
      window.clearTimeout(liveEventSpawnTimerRef.current);
      liveEventSpawnTimerRef.current = null;
    }
    if (gameState.phase !== 'playing' || isPaused || activeLiveEvent) {
      return undefined;
    }
    const delayMs = hasSpawnedFirstEventRef.current
      ? LIVE_EVENT_REPEAT_DELAY_MS
      : LIVE_EVENT_INITIAL_DELAY_MS;
    const zoneForSpawn = gameState.currentZone;
    liveEventSpawnTimerRef.current = window.setTimeout(() => {
      liveEventSpawnTimerRef.current = null;
      hasSpawnedFirstEventRef.current = true;
      const ev = pickLiveEventForZone(zoneForSpawn);
      setActiveLiveEvent(ev);
      soundEngine.playCollect();
      pushToast(`⚡ Bleskovka: ${ev.title}`, `${ev.subtitle} (+${ev.rewardCoins} Kč)`, ev.icon, 'funny');
    }, delayMs);

    return () => {
      if (liveEventSpawnTimerRef.current !== null) {
        window.clearTimeout(liveEventSpawnTimerRef.current);
        liveEventSpawnTimerRef.current = null;
      }
    };
  }, [gameState.phase, gameState.currentZone, isPaused, activeLiveEvent, pushToast]);

  // Auto-expire active live event cleanly
  useEffect(() => {
    if (!activeLiveEvent) return undefined;
    const remaining = Math.max(0, activeLiveEvent.expiresAt - Date.now());
    const timer = window.setTimeout(() => {
      setActiveLiveEvent((prev) => (prev?.id === activeLiveEvent.id ? null : prev));
    }, remaining + 50);
    return () => window.clearTimeout(timer);
  }, [activeLiveEvent]);

  const triggerCelebration = useCallback(() => {
    setCelebrationNonce((n) => n + 1);
  }, []);

  const grantRewardsAndCheckProgress = useCallback(
    (
      prev: GameState,
      opts: {
        coins?: number;
        fame?: number;
        statDelta?: Partial<PlayerFunStats>;
        ownedShopItems?: ShopItemId[];
      },
    ): GameState => {
      let nextCoins = prev.coins + (opts.coins ?? 0);
      const nextFame = prev.fame + (opts.fame ?? 0);
      const nextOwned = opts.ownedShopItems ?? prev.ownedShopItems;
      const nextStats: PlayerFunStats = {
        ducksFed: prev.stats.ducksFed + (opts.statDelta?.ducksFed ?? 0),
        dogsPetted: prev.stats.dogsPetted + (opts.statDelta?.dogsPetted ?? 0),
        streetGoals: prev.stats.streetGoals + (opts.statDelta?.streetGoals ?? 0),
        eventsWon: prev.stats.eventsWon + (opts.statDelta?.eventsWon ?? 0),
        photosTaken: prev.stats.photosTaken + (opts.statDelta?.photosTaken ?? 0),
      };

      const nextAchievements = [...prev.achievements];
      const checks: Array<[AchievementId, boolean]> = [
        ['duck_boss', nextStats.ducksFed >= 3],
        ['dog_friend', nextStats.dogsPetted >= 3],
        ['street_scorer', nextStats.streetGoals >= 1],
        ['event_hunter', nextStats.eventsWon >= 2],
        ['valley_reporter', nextStats.photosTaken >= 3],
        ['local_patron', nextOwned.length >= 2],
      ];

      const newlyEarned: AchievementId[] = [];
      for (const [id, ok] of checks) {
        if (ok && !nextAchievements.includes(id)) {
          nextAchievements.push(id);
          nextCoins += 5;
          if (!seenAchievementsRef.current.has(id)) {
            seenAchievementsRef.current.add(id);
            newlyEarned.push(id);
          }
        }
      }

      if (newlyEarned.length > 0) {
        window.setTimeout(() => {
          triggerCelebration();
          soundEngine.playConfetti();
          for (const achId of newlyEarned) {
            const def = ACHIEVEMENTS.find((a) => a.id === achId);
            if (def) {
              pushToast(
                `Úspěch odemčen: ${def.title}!`,
                `${def.description} Bonus +5 Kč.`,
                def.icon,
                'postcard',
              );
            }
          }
        }, 80);
      }

      const prevRank = getRankForFame(prev.fame).current;
      const nextRank = getRankForFame(nextFame).current;
      if (nextRank.level > prevRank.level && nextRank.level > seenRankLevelRef.current) {
        seenRankLevelRef.current = nextRank.level;
        window.setTimeout(() => {
          triggerCelebration();
          soundEngine.playRankUp();
          pushToast(
            `Nová hodnost: ${nextRank.title}!`,
            `Získali jste úroveň ${nextRank.level} Březenské slávy.`,
            nextRank.icon,
            'quest',
          );
        }, 160);
      }

      return {
        ...prev,
        coins: nextCoins,
        fame: nextFame,
        stats: nextStats,
        ownedShopItems: nextOwned,
        achievements: nextAchievements,
      };
    },
    [pushToast, triggerCelebration],
  );

  const startNewDay = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    soundEngine.startAmbience();
    const fresh = createInitialGameState(selectedHero);
    soundEngine.setZone(fresh.currentZone);
    hasSpawnedFirstEventRef.current = false;
    seenAchievementsRef.current.clear();
    seenRankLevelRef.current = getRankForFame(fresh.fame).current.level;
    setGameState(fresh);
    setDialogue(null);
    setJournalTab(null);
    setPostcardInitialView('postcards');
    setShopOpen(false);
    setActiveLiveEvent(null);
    setLatestPhoto(null);
    setActiveMiniGame(null);
    teleportNonceRef.current += 1;
    setTeleportTarget({
      pos: { x: fresh.playerPos.x, y: fresh.playerPos.y },
      nonce: teleportNonceRef.current,
    });
    pushToast(
      'Krásné ráno ve Velkém Březně!',
      'Zajděte za babičkou Květou — čeká u Zahradnictví Kolev v Klášterní 55.',
      '🌻',
      'quest',
    );
  }, [selectedHero, pushToast]);

  const continueSaved = useCallback(() => {
    const loaded = loadSavedGame();
    if (!loaded) return;
    soundEngine.unlock();
    soundEngine.playClick();
    soundEngine.startAmbience();
    soundEngine.setZone(loaded.currentZone);
    hasSpawnedFirstEventRef.current = false;
    seenAchievementsRef.current = new Set(loaded.achievements);
    seenRankLevelRef.current = getRankForFame(loaded.fame).current.level;
    setSelectedHero(loaded.heroId);
    setGameState({ ...loaded, phase: 'playing' });
    setDialogue(null);
    setJournalTab(null);
    setPostcardInitialView('postcards');
    setShopOpen(false);
    setActiveLiveEvent(null);
    setLatestPhoto(null);
    setActiveMiniGame(null);
    teleportNonceRef.current += 1;
    setTeleportTarget({
      pos: { x: loaded.playerPos.x, y: loaded.playerPos.y },
      nonce: teleportNonceRef.current,
    });
    pushToast('Vítejte zpátky!', 'Pokračujete přesně tam, kde jste skončili.', '📖', 'info');
  }, [pushToast]);

  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
    if (!next && gameState.phase === 'playing') {
      soundEngine.startAmbience();
    }
  }, [muted, gameState.phase]);

  const handleToggleMusic = useCallback(() => {
    soundEngine.unlock();
    const next = !musicEnabled;
    setMusicEnabled(next);
    soundEngine.setMusicEnabled(next);
    if (next && muted) {
      setMuted(false);
      soundEngine.setMuted(false);
      if (gameState.phase === 'playing') {
        soundEngine.startAmbience();
      }
    }
    pushToast(
      next ? 'Hudba zapnuta' : 'Hudba ztlumena',
      next ? 'Hraje jemná česká výletní melodie.' : 'Zůstávají jen zvuky přírody a obce.',
      next ? '🎶' : '🎵',
      'info',
    );
  }, [musicEnabled, muted, gameState.phase, pushToast]);

  const handlePlayerMove = useCallback((pos: Vec2, dir: Vec2) => {
    setGameState((prev) => ({
      ...prev,
      playerPos: pos,
      playerDir: dir,
    }));
  }, []);

  const handleToggleBike = useCallback(() => {
    soundEngine.unlock();
    setGameState((prev) => {
      if (!prev.bikeUnlocked) {
        pushToast('Kolo je zatím zamčené', 'Nejdřív pomozte babičce Květě s nákupem!', '🔒', 'info');
        return prev;
      }
      soundEngine.playClick();
      const nextBike = !prev.onBike;
      pushToast(
        nextBike ? 'Nasedli jste na kolo!' : 'Sesedli jste z kola',
        nextBike ? 'Jede se rychleji po všech cestách ve Velkém Březně!' : 'Jdete pěšky.',
        nextBike ? '🚲' : '🥾',
        'info',
      );
      return { ...prev, onBike: nextBike };
    });
  }, [pushToast]);

  const handleDiscoverLandmark = useCallback(
    (landmarkId: LandmarkId) => {
      setGameState((prev) => {
        if (prev.discoveredLandmarks.includes(landmarkId)) return prev;
        const lm = LANDMARKS[landmarkId];
        soundEngine.playCollect();
        pushToast(`Objeveno: ${lm.shortName}`, lm.address, lm.icon, 'info');
        return {
          ...prev,
          discoveredLandmarks: [...prev.discoveredLandmarks, landmarkId],
        };
      });
    },
    [gameState.currentZone, pushToast],
  );

  const handleCollectItem = useCallback(
    (collectibleId: CollectibleId) => {
      setGameState((prev) => {
        if (prev.collectiblesFound.includes(collectibleId)) return prev;
        const col = COLLECTIBLES.find((c) => c.id === collectibleId);
        if (!col) return prev;
        soundEngine.playCollect();
        pushToast(`Tajný poklad: ${col.name}!`, col.description, col.icon, 'postcard');
        return {
          ...prev,
          collectiblesFound: [...prev.collectiblesFound, collectibleId],
          inventory: addUnique(prev.inventory, col.itemId),
        };
      });
    },
    [gameState.currentZone, pushToast],
  );

  const handleInteractNpc = useCallback(
    (npcId: NpcId) => {
      soundEngine.unlock();
      soundEngine.playClick();
      const built = buildDialogueForNpc(npcId, gameState);
      setDialogue({
        npcId,
        nodes: built.nodes,
        currentNodeId: built.startId,
      });
    },
    [gameState],
  );

  const handleTravelZone = useCallback(
    (targetZone: ZoneId, transport?: 'bike' | 'ferry' | 'train') => {
      soundEngine.unlock();
      const effectiveTransport: 'bike' | 'ferry' | 'train' =
        transport ??
        (targetZone === 'zubrnice' ? 'train' : targetZone === 'povrly' ? 'ferry' : 'bike');

      if (effectiveTransport === 'train') {
        soundEngine.playTrainHorn();
      } else if (effectiveTransport === 'ferry') {
        soundEngine.playSplash();
      } else {
        soundEngine.playClick();
      }

      const spawnAnchorId = ZONES[targetZone].spawnAnchor;
      const fromZone = gameState.currentZone;
      const spawnPos = getArrivalSpawn(fromZone, targetZone);
      teleportNonceRef.current += 1;
      setTeleportTarget({ pos: spawnPos, nonce: teleportNonceRef.current });
      setActiveLiveEvent((prev) => (prev && prev.zoneId !== targetZone ? null : prev));

      setGameState((prev) => {
        const nextSpawn = getArrivalSpawn(prev.currentZone, targetZone);
        return {
          ...prev,
          currentZone: targetZone,
          visitedZones: addUnique(prev.visitedZones, targetZone),
          discoveredLandmarks: addUnique(prev.discoveredLandmarks, spawnAnchorId),
          playerPos: nextSpawn,
          playerDir: { x: 0, y: 1 },
        };
      });
      setJournalTab(null);

      if (targetZone === 'valtirov') {
        pushToast(
          'Vítejte ve Valtířově!',
          'Po Labské stezce č. 2 dorazíte rovnou k Pískovně i Chotkovské hrobce.',
          '🚲',
          'info',
        );
      } else if (targetZone === 'povrly') {
        pushToast(
          effectiveTransport === 'ferry' ? 'Přívoz přistál v Povrlech!' : 'Vítejte v Povrlech!',
          'Nad levým břehem se tyčí vyhlídka Kozí vrch (379 m n. m.).',
          '⛴️',
          'info',
        );
      } else if (targetZone === 'zubrnice') {
        pushToast(
          effectiveTransport === 'train' ? 'Hurvínek dorazil do Zubrnic!' : 'Vítejte v Zubrnicích!',
          'Skanzen i barokní kostel sv. Maří Magdaleny jsou jen kousek od nádraží.',
          '🚂',
          'info',
        );
      } else {
        pushToast(
          'Zpátky ve Velkém Březně!',
          'Vítejte doma mezi zámkem, pivovarem, školami a Labem.',
          '🏰',
          'info',
        );
      }
    },
    [gameState.currentZone, pushToast],
  );

  const handleFastTravel = useCallback(
    (landmarkId: LandmarkId) => {
      const targetZone = getZoneForLandmark(landmarkId);
      const targetMap = getZoneMap(targetZone);
      const anchor = targetMap.anchors[landmarkId];
      if (!anchor) return;
      soundEngine.unlock();
      if (targetZone === 'zubrnice' && gameState.currentZone !== 'zubrnice') {
        soundEngine.playTrainHorn();
      } else if (targetZone === 'povrly' && gameState.currentZone !== 'povrly') {
        soundEngine.playSplash();
      } else {
        soundEngine.playClick();
      }
      const destPos: Vec2 = {
        x: Math.max(60, Math.min(targetMap.width - 60, anchor.interactPos.x)),
        y: Math.max(60, Math.min(targetMap.height - 60, anchor.interactPos.y + 24)),
      };
      teleportNonceRef.current += 1;
      setTeleportTarget({
        pos: destPos,
        nonce: teleportNonceRef.current,
      });
      setActiveLiveEvent((prev) => (prev && prev.zoneId !== targetZone ? null : prev));
      setGameState((prev) => ({
        ...prev,
        currentZone: targetZone,
        visitedZones: addUnique(prev.visitedZones, targetZone),
        playerPos: destPos,
      }));
      setJournalTab(null);
      pushToast(
        `Rychlý přesun: ${LANDMARKS[landmarkId].shortName}`,
        `${ZONES[targetZone].shortName} — jste na místě!`,
        LANDMARKS[landmarkId].icon,
        'info',
      );
    },
    [gameState.currentZone, pushToast],
  );

  const handlePinQuest = useCallback(
    (questId: QuestId) => {
      soundEngine.playClick();
      setGameState((prev) => ({
        ...prev,
        activeQuestId: questId,
      }));
      pushToast('Sledovaný úkol změněn', QUESTS[questId].title, '🧭', 'quest');
    },
    [gameState.currentZone, pushToast],
  );

  const completeQuestState = useCallback(
    (prev: GameState, questId: QuestId): GameState => {
      const qDef = QUESTS[questId];
      const nextQuests: GameState['quests'] = {
        ...prev.quests,
        [questId]: {
          ...prev.quests[questId],
          status: 'completed',
          stage: qDef.steps.length,
        },
      };

      let nextInventory = [...prev.inventory];
      for (const rewardItem of qDef.rewardItems) {
        nextInventory = addUnique(nextInventory, rewardItem);
      }

      const nextPostcards = addUnique(prev.unlockedPostcards, qDef.unlocksPostcard);
      const nextBikeUnlocked = prev.bikeUnlocked || questId === 'q_babicka';
      const nextOnBike = questId === 'q_babicka' ? true : prev.onBike;

      // Unlock q_slavnost when >= 6 of the 9 side quests are completed
      const sideDone = SIDE_QUESTS.filter((id) => nextQuests[id]?.status === 'completed').length;
      let slavnostJustUnlocked = false;
      if (sideDone >= 6 && nextQuests.q_slavnost.status === 'locked') {
        nextQuests.q_slavnost = { ...nextQuests.q_slavnost, status: 'available' };
        slavnostJustUnlocked = true;
      }

      const nextTime = computeTimeOfDay(nextQuests);
      const nextActive = pickNextActiveQuest(nextQuests);

      soundEngine.playQuestDone();
      triggerCelebration();
      pushToast(`Úkol splněn: ${qDef.shortTitle}!`, `${qDef.rewardText} (+6 Kč, +35 slávy)`, '🎉', 'quest');

      const postcard = POSTCARDS[qDef.unlocksPostcard];
      if (postcard && !prev.unlockedPostcards.includes(qDef.unlocksPostcard)) {
        window.setTimeout(() => {
          pushToast(`Nová pohlednice: ${postcard.title}`, postcard.subtitle, postcard.icon, 'postcard');
        }, 600);
      }

      if (questId === 'q_babicka' && !prev.bikeUnlocked) {
        window.setTimeout(() => {
          pushToast('Babiččino kolo odemčeno!', 'Přepínejte pěšky / na kole klávesou B.', '🚲', 'item');
        }, 1200);
      }

      if (slavnostJustUnlocked) {
        window.setTimeout(() => {
          pushToast(
            'Finále odemčeno: Obecní rozhlas!',
            'Splnili jste 6 úkolů — zajeďte na Obecní úřad (Děčínská 211) za starostkou Zuzanou.',
            '🎙️',
            'quest',
          );
        }, 1400);
      }

      return grantRewardsAndCheckProgress(
        {
          ...prev,
          quests: nextQuests,
          inventory: nextInventory,
          unlockedPostcards: nextPostcards,
          bikeUnlocked: nextBikeUnlocked,
          onBike: nextOnBike,
          timeOfDay: nextTime,
          activeQuestId: nextActive,
        },
        { coins: 6, fame: 35 },
      );
    },
    [pushToast, triggerCelebration, grantRewardsAndCheckProgress],
  );

  const handleDialogueChoice = useCallback(
    (choice: DialogueChoice) => {
      soundEngine.playClick();
      const action = choice.action;

      if (!action) {
        if (choice.nextId) {
          setDialogue((prev) => (prev ? { ...prev, currentNodeId: choice.nextId! } : null));
        }
        return;
      }

      if (action.type === 'close') {
        setDialogue(null);
        return;
      }

      if (action.type === 'startQuest') {
        const qId = action.questId;
        setGameState((prev) => {
          const nextQuests = {
            ...prev.quests,
            [qId]: { ...prev.quests[qId], status: 'active' as const },
          };
          let nextInv = [...prev.inventory];
          if (qId === 'q_babicka') {
            nextInv = addUnique(nextInv, 'ubrousek');
          }
          pushToast('Nový úkol!', QUESTS[qId].title, '🧭', 'quest');
          return {
            ...prev,
            quests: nextQuests,
            inventory: nextInv,
            activeQuestId: qId,
          };
        });
        setDialogue(null);
        return;
      }

      if (action.type === 'completeQuest') {
        setGameState((prev) => completeQuestState(prev, action.questId));
        setDialogue(null);
        return;
      }

      if (action.type === 'startMiniGame') {
        setDialogue(null);
        setActiveMiniGame({ miniGame: action.miniGame, questId: action.questId });
        return;
      }

      if (action.type === 'giveItem') {
        const itemId: InventoryItemId = action.itemId;
        setGameState((prev) => {
          const nextInv = addUnique(prev.inventory, itemId);
          const nextQuests = { ...prev.quests };
          if (itemId === 'tvaroh') {
            if (nextQuests.q_babicka.status === 'available') {
              nextQuests.q_babicka = { ...nextQuests.q_babicka, status: 'active', stage: 1 };
            } else if (nextQuests.q_babicka.status === 'active') {
              nextQuests.q_babicka = {
                ...nextQuests.q_babicka,
                stage: Math.max(nextQuests.q_babicka.stage, 1),
                status: nextInv.includes('valecek') ? 'ready' : 'active',
              };
            }
          }
          if (itemId === 'mic_jiskra') {
            nextQuests.q_jiskra = {
              ...nextQuests.q_jiskra,
              status: 'active',
              stage: 2,
            };
          }
          if (itemId === 'preclik_kopecek') {
            nextQuests.q_valtirov = {
              ...nextQuests.q_valtirov,
              status: nextQuests.q_valtirov.status === 'completed' ? 'completed' : 'ready',
              stage: Math.max(nextQuests.q_valtirov.stage, 2),
            };
          }
          const itemDef = ITEMS[itemId];
          soundEngine.playCollect();
          pushToast(`Získáno: ${itemDef.name}`, itemDef.description, itemDef.icon, 'item');
          return {
            ...prev,
            inventory: nextInv,
            quests: nextQuests,
          };
        });
        if (choice.nextId) {
          setDialogue((prev) => (prev ? { ...prev, currentNodeId: choice.nextId! } : null));
        } else {
          setDialogue(null);
        }
        return;
      }

      if (action.type === 'setFlag') {
        setGameState((prev) => ({
          ...prev,
          flags: { ...prev.flags, [action.flag]: action.value },
        }));
        if (choice.nextId) {
          setDialogue((prev) => (prev ? { ...prev, currentNodeId: choice.nextId! } : null));
        } else {
          setDialogue(null);
        }
        return;
      }

      if (action.type === 'advanceQuestStage') {
        setGameState((prev) => ({
          ...prev,
          quests: {
            ...prev.quests,
            [action.questId]: {
              ...prev.quests[action.questId],
              stage: Math.max(prev.quests[action.questId].stage, action.stage),
            },
          },
        }));
        if (choice.nextId) {
          setDialogue((prev) => (prev ? { ...prev, currentNodeId: choice.nextId! } : null));
        } else {
          setDialogue(null);
        }
        return;
      }

      if (action.type === 'finishGame') {
        soundEngine.playQuestDone();
        setDialogue(null);
        setGameState((prev) => {
          const completed = completeQuestState(prev, 'q_slavnost');
          return {
            ...completed,
            phase: 'ending',
            timeOfDay: 'zlata',
            finishedAt: Date.now(),
          };
        });
      }
    },
    [completeQuestState, pushToast],
  );

  const handleMiniGameComplete = useCallback(
    (payload?: {
      radioVariant?: RadioVariantId;
      inlineMs?: number;
      penaltyScore?: number;
      ferryZeroSplash?: boolean;
    }) => {
      if (!activeMiniGame) return;
      const { miniGame, questId } = activeMiniGame;
      setActiveMiniGame(null);

      setGameState((prev) => {
        const nextQuests = { ...prev.quests };
        let nextInv = [...prev.inventory];
        let nextRadio = prev.radioVariant;
        let nextActive: QuestId | null = questId;

        const prevBestInline = prev.records?.bestInlineMs ?? null;
        const isNewInlineBest =
          typeof payload?.inlineMs === 'number' &&
          payload.inlineMs > 0 &&
          (prevBestInline === null || payload.inlineMs < prevBestInline);

        const nextRecords = {
          bestInlineMs:
            typeof payload?.inlineMs === 'number' && payload.inlineMs > 0
              ? prevBestInline === null
                ? payload.inlineMs
                : Math.min(prevBestInline, payload.inlineMs)
              : prevBestInline,
          bestPenaltyScore:
            typeof payload?.penaltyScore === 'number'
              ? Math.max(prev.records?.bestPenaltyScore ?? 0, payload.penaltyScore)
              : prev.records?.bestPenaltyScore ?? 0,
          ferryZeroSplash: Boolean(prev.records?.ferryZeroSplash || payload?.ferryZeroSplash),
        };

        if (miniGame === 'alzabox') {
          nextInv = addUnique(nextInv, 'valecek');
          const hasBoth = nextInv.includes('tvaroh') && nextInv.includes('valecek');
          nextQuests.q_babicka = {
            ...nextQuests.q_babicka,
            miniGameWon: true,
            status: hasBoth ? 'ready' : 'active',
            stage: hasBoth ? 2 : Math.max(nextQuests.q_babicka.stage, 1),
          };
          pushToast(
            'AlzaBox otevřen!',
            hasBoth
              ? 'Máte tvaroh i váleček — zpět za babičkou Květou!'
              : 'Teď ještě skočte za paní Zdenou pro tvaroh!',
            '📦',
            'item',
          );
        } else if (miniGame === 'radio') {
          const chosen = payload?.radioVariant ?? 'slavnostni';
          nextRadio = chosen;
          nextInv = addUnique(nextInv, 'kronika');
          nextQuests.q_slavnost = {
            ...nextQuests.q_slavnost,
            miniGameWon: true,
            status: 'ready',
            stage: 2,
          };
          nextActive = 'q_slavnost';
          pushToast(
            `Odvysíláno: ${RADIO_VARIANTS[chosen].title}`,
            'Doručte březenskou kroniku kastelánovi Milošovi na zámek!',
            '🎙️',
            'quest',
          );
        } else if (miniGame === 'schoolbell') {
          nextQuests.q_skola1 = {
            ...nextQuests.q_skola1,
            miniGameWon: true,
            status: nextQuests.q_skola1.status === 'completed' ? 'completed' : 'ready',
            stage: Math.max(nextQuests.q_skola1.stage, 2),
          };
          nextActive = 'q_skola1';
          pushToast(
            'Školní zvonek seřízen!',
            'Vraťte se za ředitelem Standou na ZŠ Školní 87.',
            '🔔',
            'quest',
          );
        } else if (miniGame === 'canteen') {
          nextQuests.q_jidelna = {
            ...nextQuests.q_jidelna,
            miniGameWon: true,
            status: nextQuests.q_jidelna.status === 'completed' ? 'completed' : 'ready',
            stage: Math.max(nextQuests.q_jidelna.stage, 2),
          };
          nextActive = 'q_jidelna';
          pushToast(
            'Všichni žáci obslouženi!',
            'Vraťte se za paní Dominikou u Školní jídelny.',
            '🍲',
            'quest',
          );
        } else if (miniGame === 'chalkboard') {
          nextQuests.q_skola2 = {
            ...nextQuests.q_skola2,
            miniGameWon: true,
            status: nextQuests.q_skola2.status === 'completed' ? 'completed' : 'ready',
            stage: Math.max(nextQuests.q_skola2.stage, 2),
          };
          nextActive = 'q_skola2';
          pushToast(
            'Tabule bez jediné chyby!',
            'Vraťte se za paní učitelkou Ivanou na Starou národní školu.',
            '🧑‍🏫',
            'quest',
          );
        } else if (miniGame === 'kindergarten') {
          nextQuests.q_skolka = {
            ...nextQuests.q_skolka,
            miniGameWon: true,
            status: nextQuests.q_skolka.status === 'completed' ? 'completed' : 'ready',
            stage: Math.max(nextQuests.q_skolka.stage, 2),
          };
          nextActive = 'q_skolka';
          pushToast(
            'Třída Berušek uklizena!',
            'Vraťte se za paní ředitelkou Pavlou do MŠ Alej sportovců 286.',
            '🐞',
            'quest',
          );
        } else if (miniGame === 'inline_race') {
          const timeText =
            typeof payload?.inlineMs === 'number' && payload.inlineMs > 0
              ? `Čas: ${formatSecondsCs(payload.inlineMs)}. `
              : '';
          const alreadyDone = nextQuests.q_piskovna.status === 'completed';
          nextQuests.q_piskovna = {
            ...nextQuests.q_piskovna,
            miniGameWon: true,
            status: alreadyDone ? 'completed' : 'ready',
            stage: Math.max(nextQuests.q_piskovna.stage, 2),
          };
          nextActive = alreadyDone ? prev.activeQuestId : 'q_piskovna';
          pushToast(
            isNewInlineBest ? 'Nový osobní rekord na Pískovně!' : 'Časovka na Pískovně zajeta!',
            alreadyDone
              ? `${timeText}Zapsáno do výletního pasu.`
              : `${timeText}Vyzvedněte si u Patrika bruslařskou medaili!`,
            '🛼',
            'quest',
          );
        } else if (miniGame === 'panorama') {
          const alreadyDone = nextQuests.q_kozivrch.status === 'completed';
          nextQuests.q_kozivrch = {
            ...nextQuests.q_kozivrch,
            miniGameWon: true,
            status: alreadyDone ? 'completed' : 'ready',
            stage: Math.max(nextQuests.q_kozivrch.stage, 2),
          };
          nextActive = alreadyDone ? prev.activeQuestId : 'q_kozivrch';
          pushToast(
            'Rozhled z Kozího vrchu splněn!',
            'Promluvte si s turistkou Klárou pro výletní odznak a pohlednici.',
            '🔭',
            'quest',
          );
        } else if (miniGame === 'oldshop') {
          const alreadyDone = nextQuests.q_zubrnice.status === 'completed';
          nextQuests.q_zubrnice = {
            ...nextQuests.q_zubrnice,
            miniGameWon: true,
            status: alreadyDone ? 'completed' : 'ready',
            stage: Math.max(nextQuests.q_zubrnice.stage, 2),
          };
          nextActive = alreadyDone ? prev.activeQuestId : 'q_zubrnice';
          pushToast(
            'Kupecký krámek zvládnut!',
            'Promluvte si s průvodkyní Věrou ve skanzenu pro kornout křížal.',
            '🛍️',
            'quest',
          );
        } else {
          const alreadyDone = nextQuests[questId].status === 'completed';
          nextQuests[questId] = {
            ...nextQuests[questId],
            miniGameWon: true,
            status: alreadyDone ? 'completed' : 'ready',
            stage: Math.max(nextQuests[questId].stage, 2),
          };
          const qDef = QUESTS[questId];
          const extraNote =
            miniGame === 'ferry' && payload?.ferryZeroSplash
              ? ' Bez jediného šplouchnutí — Zlatý plavčík!'
              : miniGame === 'penalty' && typeof payload?.penaltyScore === 'number'
                ? ` Skóre: ${payload.penaltyScore} / 5 gólů.`
                : '';
          pushToast(
            'Minihra splněna!',
            alreadyDone
              ? `Rekord zapsán.${extraNote}`
              : `Promluvte si s: ${NPCS[qDef.giver].name} pro odměnu!${extraNote}`,
            '⭐',
            'quest',
          );
        }

        return {
          ...prev,
          inventory: nextInv,
          quests: nextQuests,
          radioVariant: nextRadio,
          records: nextRecords,
          activeQuestId: nextActive,
        };
      });
    },
    [activeMiniGame, pushToast],
  );

  const handleEarnCoins = useCallback(
    (coins: number, fame: number) => {
      setGameState((prev) => grantRewardsAndCheckProgress(prev, { coins, fame }));
    },
    [grantRewardsAndCheckProgress],
  );

  const handleAnimalInteract = useCallback(
    (kind: 'duck' | 'dog') => {
      setGameState((prev) => {
        const hasTreats = prev.ownedShopItems.includes('animal_treats');
        const rewardCoins = hasTreats ? 4 : 2;
        const statDelta: Partial<PlayerFunStats> =
          kind === 'duck' ? { ducksFed: 1 } : { dogsPetted: 1 };
        const nextCount = kind === 'duck' ? prev.stats.ducksFed + 1 : prev.stats.dogsPetted + 1;
        if (nextCount === 1 || nextCount % 3 === 0) {
          pushToast(
            kind === 'duck' ? 'Kachny spokojeně kvákají!' : 'Pejsek vrtí ocáskem!',
            `+${rewardCoins} Kč a +10 slávy${hasTreats ? ' (s pamlsky 2×!)' : ''}`,
            kind === 'duck' ? '🦆' : '🐶',
            'funny',
          );
        }
        return grantRewardsAndCheckProgress(prev, {
          coins: rewardCoins,
          fame: 10,
          statDelta,
        });
      });
    },
    [grantRewardsAndCheckProgress, pushToast],
  );

  const handleStreetGoal = useCallback(() => {
    soundEngine.playGoal();
    triggerCelebration();
    pushToast('GÓÓÓL na hřišti FK Jiskra!', 'Parádní trefa z ulice! +5 Kč a +20 slávy.', '⚽', 'quest');
    setGameState((prev) =>
      grantRewardsAndCheckProgress(prev, {
        coins: 5,
        fame: 20,
        statDelta: { streetGoals: 1 },
      }),
    );
  }, [grantRewardsAndCheckProgress, pushToast, triggerCelebration]);

  const handleCompleteLiveEvent = useCallback(
    (event: LiveEventState) => {
      setActiveLiveEvent(null);
      soundEngine.playConfetti();
      triggerCelebration();
      pushToast(
        `Bleskovka splněna: ${event.title}!`,
        `Skvělá reakce! +${event.rewardCoins} Kč a +${event.rewardFame} slávy.`,
        event.icon,
        'quest',
      );
      setGameState((prev) =>
        grantRewardsAndCheckProgress(prev, {
          coins: event.rewardCoins,
          fame: event.rewardFame,
          statDelta: { eventsWon: 1 },
        }),
      );
    },
    [grantRewardsAndCheckProgress, pushToast, triggerCelebration],
  );

  const handleTakePhoto = useCallback(
    (dataUrl: string) => {
      soundEngine.playShutter();
      const nearestLm = findNearestLandmarkId(gameState.currentZone, gameState.playerPos);
      const caption = buildPhotoCaption(
        gameState.currentZone,
        nearestLm,
        Boolean(activeLiveEvent),
      );
      const photo: PolaroidPhoto = {
        id: `photo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        dataUrl,
        caption,
        zoneId: gameState.currentZone,
        takenAt: Date.now(),
      };
      setLatestPhoto(photo);
      setGameState((prev) =>
        grantRewardsAndCheckProgress(
          {
            ...prev,
            photos: [photo, ...prev.photos].slice(0, 10),
          },
          { fame: 10, statDelta: { photosTaken: 1 } },
        ),
      );
    },
    [gameState.currentZone, gameState.playerPos, activeLiveEvent, grantRewardsAndCheckProgress],
  );

  const handleBuyShopItem = useCallback(
    (itemId: ShopItemId) => {
      const def = SHOP_ITEMS.find((i) => i.id === itemId);
      if (!def) return;
      soundEngine.unlock();
      setGameState((prev) => {
        if (prev.ownedShopItems.includes(itemId) || prev.coins < def.price) return prev;
        soundEngine.playCashRegister();
        const nextOwned = [...prev.ownedShopItems, itemId];
        const nextHat =
          def.kind === 'hat' && def.hatStyle ? def.hatStyle : prev.equippedHat;
        const nextGlasses = def.kind === 'glasses' ? true : prev.equippedGlasses;
        pushToast(`Koupeno: ${def.name}!`, def.description, def.icon, 'item');
        return grantRewardsAndCheckProgress(
          {
            ...prev,
            coins: prev.coins - def.price,
            equippedHat: nextHat,
            equippedGlasses: nextGlasses,
          },
          { ownedShopItems: nextOwned },
        );
      });
    },
    [grantRewardsAndCheckProgress, pushToast],
  );

  const handleToggleHat = useCallback((hat: 'cap' | 'crown') => {
    soundEngine.playClick();
    setGameState((prev) => ({
      ...prev,
      equippedHat: prev.equippedHat === hat ? 'none' : hat,
    }));
  }, []);

  const handleToggleGlasses = useCallback(() => {
    soundEngine.playClick();
    setGameState((prev) => ({
      ...prev,
      equippedGlasses: !prev.equippedGlasses,
    }));
  }, []);

  // Global keyboard shortcuts (M, J, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState.phase !== 'playing') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'Escape') {
        if (activeMiniGame) {
          setActiveMiniGame(null);
          return;
        }
        if (dialogue) {
          setDialogue(null);
          return;
        }
        if (shopOpen) {
          setShopOpen(false);
          return;
        }
        if (journalTab) {
          setJournalTab(null);
        }
        return;
      }

      if (activeMiniGame || dialogue || shopOpen) return;

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        soundEngine.playClick();
        setJournalTab((prev) => (prev === 'map' ? null : 'map'));
      } else if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        soundEngine.playClick();
        setPostcardInitialView('postcards');
        setJournalTab((prev) => (prev === 'quests' ? null : 'quests'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState.phase, activeMiniGame, dialogue, shopOpen, journalTab]);

  if (gameState.phase === 'title') {
    const savedDone = savedSnapshot
      ? QUEST_ORDER.filter((q) => savedSnapshot.quests[q]?.status === 'completed').length
      : 0;
    return (
      <TitleScreen
        selectedHero={selectedHero}
        onSelectHero={setSelectedHero}
        onStartNew={startNewDay}
        hasSave={Boolean(savedSnapshot)}
        savedSummary={savedSnapshot ? `${savedDone}/${QUEST_ORDER.length} úkolů` : undefined}
        onContinue={continueSaved}
      />
    );
  }

  const currentMapData = getZoneMap(gameState.currentZone);

  return (
    <div className="game-root">
      <div className="game-canvas-layer">
        <GameCanvas
          mapData={currentMapData}
          gameState={gameState}
          onPlayerMove={handlePlayerMove}
          onInteractNpc={handleInteractNpc}
          onCollectItem={handleCollectItem}
          onDiscoverLandmark={handleDiscoverLandmark}
          onToggleBike={handleToggleBike}
          onPinQuest={handlePinQuest}
          onTravelZone={handleTravelZone}
          onEarnCoins={handleEarnCoins}
          onAnimalInteract={handleAnimalInteract}
          onStreetGoal={handleStreetGoal}
          onCompleteLiveEvent={handleCompleteLiveEvent}
          onTakePhoto={handleTakePhoto}
          liveEvent={activeLiveEvent}
          celebrationNonce={celebrationNonce}
          paused={isPaused}
          teleportTarget={teleportTarget}
          bubbleEvent={bubbleEvent}
        />
      </div>

      <Hud
        mapData={currentMapData}
        gameState={gameState}
        muted={muted}
        musicEnabled={musicEnabled}
        toasts={toasts}
        liveEvent={activeLiveEvent}
        onDismissLiveEvent={() => setActiveLiveEvent(null)}
        onOpenShop={() => {
          soundEngine.playClick();
          setShopOpen(true);
        }}
        onToggleMute={handleToggleMute}
        onToggleMusic={handleToggleMusic}
        onTravelZone={handleTravelZone}
        onOpenMap={() => setJournalTab('map')}
        onOpenJournal={() => {
          setPostcardInitialView('postcards');
          setJournalTab('quests');
        }}
        onToggleBike={handleToggleBike}
        onFocusActiveQuest={() => {
          setPostcardInitialView('postcards');
          setJournalTab('quests');
        }}
      />

      {latestPhoto && !isPaused && (
        <PolaroidToast
          photo={latestPhoto}
          onOpenAlbum={() => {
            setLatestPhoto(null);
            setPostcardInitialView('album');
            setJournalTab('postcards');
          }}
          onDismiss={() => setLatestPhoto(null)}
        />
      )}

      {shopOpen && (
        <ShopModal
          coins={gameState.coins}
          ownedItems={gameState.ownedShopItems}
          equippedHat={gameState.equippedHat}
          equippedGlasses={gameState.equippedGlasses}
          onBuyItem={handleBuyShopItem}
          onToggleHat={handleToggleHat}
          onToggleGlasses={handleToggleGlasses}
          onClose={() => setShopOpen(false)}
        />
      )}

      {dialogue && (
        <DialogueModal
          dialogue={dialogue}
          heroId={gameState.heroId}
          onChoose={handleDialogueChoice}
          onClose={() => setDialogue(null)}
        />
      )}

      {journalTab && (
        <MapAndJournalModal
          mapData={currentMapData}
          gameState={gameState}
          initialTab={journalTab}
          initialPostcardView={postcardInitialView}
          onClose={() => setJournalTab(null)}
          onFastTravel={handleFastTravel}
          onTravelZone={handleTravelZone}
          onPinQuest={handlePinQuest}
        />
      )}

      {activeMiniGame && (
        <MiniGameHost
          miniGame={activeMiniGame.miniGame}
          onComplete={handleMiniGameComplete}
          onCancel={() => setActiveMiniGame(null)}
        />
      )}

      {gameState.phase === 'ending' && (
        <EndingModal
          gameState={gameState}
          onContinueRoam={() => setGameState((prev) => ({ ...prev, phase: 'playing' }))}
          onRestart={() => {
            window.localStorage.removeItem(SAVE_KEY);
            setSavedSnapshot(null);
            setGameState({ ...createInitialGameState(gameState.heroId), phase: 'title' });
          }}
        />
      )}
    </div>
  );
}
