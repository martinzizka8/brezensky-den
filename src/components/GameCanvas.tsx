import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CollectibleDef,
  CollectibleId,
  GameState,
  LandmarkId,
  LiveEventState,
  NpcId,
  QuestId,
  Vec2,
  WorldMapData,
  ZoneId,
  ZonePortal,
} from '../types/game';
import { COLLECTIBLES, HEROES, LANDMARKS, NPCS, QUESTS } from '../data/worldContent';
import { soundEngine } from '../audio/soundEngine';
import { CharacterAvatar } from './CharacterAvatar';
import { WorldRenderer } from '../engine/worldRenderer';
import {
  drawBreadcrumbArrow,
  drawClickTarget,
  drawCollectible,
  drawLiveEvent,
  drawNpc,
  drawPlayer,
  FriendlyAnimal,
  getLiveEventDrawPos,
  getNpcPositions,
  getNpcQuestBadge,
  resolveMove,
  WorldSim,
} from '../engine/entities';
import type { QuestStatus } from '../types/game';

export interface GameCanvasProps {
  mapData: WorldMapData;
  gameState: GameState;
  onPlayerMove: (pos: Vec2, dir: Vec2) => void;
  onInteractNpc: (npcId: NpcId) => void;
  onCollectItem: (collectibleId: CollectibleId) => void;
  onDiscoverLandmark: (landmarkId: LandmarkId) => void;
  onToggleBike: () => void;
  onPinQuest?: (questId: QuestId) => void;
  onTravelZone?: (targetZone: ZoneId, transport: 'bike' | 'ferry' | 'train') => void;
  liveEvent?: LiveEventState | null;
  celebrationNonce?: number;
  onEarnCoins?: (coins: number, fame: number) => void;
  onAnimalInteract?: (kind: 'dog' | 'duck') => void;
  onStreetGoal?: () => void;
  onCompleteLiveEvent?: (event: LiveEventState) => void;
  onTakePhoto?: (dataUrl: string) => void;
  paused: boolean;
  teleportTarget?: { pos: Vec2; nonce: number } | null;
  bubbleEvent?: { npcId: NpcId; text: string; nonce: number } | null;
}

interface PromptState {
  kind: 'npc' | 'collectible' | 'portal' | 'animal';
  id: NpcId | CollectibleId | string;
  label: string;
  icon: string;
  portal?: ZonePortal;
  animalKind?: 'dog' | 'duck';
}

interface CompassState {
  x: number;
  y: number;
  angle: number;
  label: string;
  icon: string;
  distMeters: number;
}

const INTERACT_NPC_DIST = 145;
const INTERACT_COLLECT_DIST = 72;
const INTERACT_PORTAL_DIST = 88;
const INTERACT_ANIMAL_DIST = 80;
const ANIMAL_TAP_RADIUS = 48;
const PORTAL_TAP_RADIUS = 64;
const DISCOVER_DIST = 190;
const NPC_TAP_RADIUS = 58;
const LIVE_EVENT_COMPLETE_DIST = 58;

function getCollectiblePos(mapData: WorldMapData, col: CollectibleDef): Vec2 {
  return mapData.collectiblePositions?.[col.id] ?? col.pos;
}

function formatPortalLabel(portal: ZonePortal): string {
  if (portal.targetZone === 'velke_brezno') {
    return `← ${portal.label}`;
  }
  if (portal.transport === 'bike') {
    return `Do: ${portal.label}`;
  }
  if (portal.transport === 'ferry') {
    return `Přívozem: ${portal.label}`;
  }
  return `Hurvínkem: ${portal.label}`;
}

const QUEST_STATUS_BADGES: Record<
  QuestStatus,
  { label: string; bg: string; border: string; color: string }
> = {
  available: { label: 'K dispozici', bg: '#fef3c7', border: '#d97706', color: '#92400e' },
  active: { label: 'Aktivní', bg: '#e0f2fe', border: '#0284c7', color: '#075985' },
  ready: { label: 'K odevzdání', bg: '#ccfbf1', border: '#0d9488', color: '#115e59' },
  completed: { label: 'Splněno', bg: '#dcfce7', border: '#16a34a', color: '#166534' },
  locked: { label: 'Zamčeno', bg: '#f1f5f9', border: '#94a3b8', color: '#475569' },
};

function findQuestIdForNpc(npcId: NpcId, gs: GameState): QuestId | null {
  const allIds = Object.keys(QUESTS) as QuestId[];
  // Prefer finale delivery banner on Kastelán Miloš when kronika is carried
  if (npcId === 'hana' && gs.inventory.includes('kronika') && gs.quests.q_slavnost?.status !== 'completed') {
    return 'q_slavnost';
  }
  const given = allIds.find((qId) => QUESTS[qId].giver === npcId);
  if (given) return given;
  // Support helper NPCs who host a quest target (zdena -> q_babicka, tomas -> q_jiskra)
  const landmarkId = NPCS[npcId].landmarkId;
  const targeted = allIds.find((qId) => QUESTS[qId].targetLandmarkId === landmarkId);
  return targeted ?? null;
}

const JOY_SIZE = 114;
const JOY_KNOB_SIZE = 48;
const JOY_MAX_RADIUS = 34;
const JOY_DEADZONE = 0.12;

function computeAdaptiveZoom(vw: number): number {
  return vw < 520 ? 0.78 : vw < 760 ? 0.86 : 1.0;
}

function detectTouchMode(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 820;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  mapData,
  gameState,
  onPlayerMove,
  onInteractNpc,
  onCollectItem,
  onDiscoverLandmark,
  onToggleBike,
  onPinQuest,
  onTravelZone,
  liveEvent = null,
  celebrationNonce = 0,
  onEarnCoins,
  onAnimalInteract,
  onStreetGoal,
  onCompleteLiveEvent,
  onTakePhoto,
  paused,
  teleportTarget,
  bubbleEvent,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const rendererRef = useRef<WorldRenderer | null>(null);
  const simRef = useRef<WorldSim | null>(null);

  const currentZone: ZoneId = mapData.zoneId ?? 'velke_brezno';
  const npcPositions = useMemo(() => getNpcPositions(mapData), [mapData]);
  const zoneCollectibles = useMemo(
    () => COLLECTIBLES.filter((c) => c.zoneId === currentZone),
    [currentZone]
  );
  const questGivers = useMemo(() => {
    const out = {} as Record<QuestId, NpcId>;
    for (const qId of Object.keys(QUESTS) as QuestId[]) {
      out[qId] = QUESTS[qId].giver;
    }
    return out;
  }, []);

  // Mutable simulation refs so canvas runs at silky 60fps without React re-renders
  const playerPosRef = useRef<Vec2>({ ...gameState.playerPos });
  const playerDirRef = useRef<Vec2>({ ...gameState.playerDir });
  // Camera ref stores world-space camera CENTER (zoom-independent)
  const camRef = useRef<Vec2>({
    x: gameState.playerPos.x,
    y: gameState.playerPos.y,
  });
  const keysRef = useRef<Set<string>>(new Set());
  const clickTargetRef = useRef<{
    pos: Vec2;
    autoNpc?: NpcId;
    autoCollect?: CollectibleId;
  } | null>(null);
  const stepAccumRef = useRef(0);
  const lastReportRef = useRef<{ pos: Vec2; time: number }>({
    pos: { ...gameState.playerPos },
    time: 0,
  });
  const discoveredRef = useRef<Set<LandmarkId>>(new Set(gameState.discoveredLandmarks));
  const lastTeleportNonceRef = useRef<number | null>(null);
  const lastBubbleNonceRef = useRef<number | null>(null);
  const viewSizeRef = useRef<{ w: number; h: number }>({ w: 1280, h: 720 });
  const zoomRef = useRef<number>(1.0);
  const userZoomedRef = useRef<boolean>(false);
  const activePointersRef = useRef<Map<number, Vec2>>(new Map());
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const MIN_ZOOM = 0.45;
  const MAX_ZOOM = 1.85;

  // Touch / mobile mode & virtual joystick refs (zero re-renders during drag)
  const [isTouchMode, setIsTouchMode] = useState<boolean>(detectTouchMode);
  const isTouchModeRef = useRef<boolean>(isTouchMode);
  isTouchModeRef.current = isTouchMode;

  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyVecRef = useRef<Vec2>({ x: 0, y: 0 });
  const joyPointerIdRef = useRef<number | null>(null);
  const joyCenterRef = useRef<Vec2>({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);

  // Boost / Stamina refs & lightweight UI mirror
  const staminaRef = useRef<number>(100);
  const boostKeyRef = useRef<boolean>(false);
  const boostBtnRef = useRef<boolean>(false);
  const boostExhaustedRef = useRef<boolean>(false);
  const wasBoostingRef = useRef<boolean>(false);
  const boostPuffTimerRef = useRef<number>(0);
  const lastStaminaSyncRef = useRef<number>(0);
  const [staminaPct, setStaminaPct] = useState<number>(100);
  const [isBoostingUi, setIsBoostingUi] = useState<boolean>(false);

  // Camera flash & live event completion guard
  const [cameraFlash, setCameraFlash] = useState<boolean>(false);
  const flashTimerRef = useRef<number | null>(null);
  const completedEventIdRef = useRef<string | null>(null);
  const lastCelebrationNonceRef = useRef<number>(celebrationNonce);

  const resetJoystick = () => {
    joyPointerIdRef.current = null;
    joyVecRef.current = { x: 0, y: 0 };
    setJoyActive(false);
    const knob = joyKnobRef.current;
    if (knob) {
      knob.style.transition = 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)';
      knob.style.transform = 'translate3d(0px, 0px, 0)';
    }
  };

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const update = () => {
      const next = mq.matches || window.innerWidth <= 820;
      setIsTouchMode(next);
      isTouchModeRef.current = next;
    };
    update();
    window.addEventListener('resize', update);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => {
        window.removeEventListener('resize', update);
        mq.removeEventListener('change', update);
      };
    }
    mq.addListener(update);
    return () => {
      window.removeEventListener('resize', update);
      mq.removeListener(update);
    };
  }, []);

  // Latest props mirrored in refs for the RAF loop
  const propsRef = useRef({
    mapData,
    gameState,
    paused,
    npcPositions,
    zoneCollectibles,
    questGivers,
    liveEvent,
    onPlayerMove,
    onInteractNpc,
    onCollectItem,
    onDiscoverLandmark,
    onToggleBike,
    onPinQuest,
    onTravelZone,
    onEarnCoins,
    onAnimalInteract,
    onStreetGoal,
    onCompleteLiveEvent,
    onTakePhoto,
  });
  propsRef.current = {
    mapData,
    gameState,
    paused,
    npcPositions,
    zoneCollectibles,
    questGivers,
    liveEvent,
    onPlayerMove,
    onInteractNpc,
    onCollectItem,
    onDiscoverLandmark,
    onToggleBike,
    onPinQuest,
    onTravelZone,
    onEarnCoins,
    onAnimalInteract,
    onStreetGoal,
    onCompleteLiveEvent,
    onTakePhoto,
  };

  // Sync discovered set when React adds landmarks (or resets on new game)
  useEffect(() => {
    discoveredRef.current = new Set(gameState.discoveredLandmarks);
  }, [gameState.discoveredLandmarks]);

  // Sync player/camera cleanly on zone switch
  const lastZoneRef = useRef<ZoneId>(currentZone);
  useEffect(() => {
    if (lastZoneRef.current !== currentZone) {
      lastZoneRef.current = currentZone;
      playerPosRef.current = { ...gameState.playerPos };
      playerDirRef.current = { ...gameState.playerDir };
      camRef.current = { ...gameState.playerPos };
      clickTargetRef.current = null;
      setNpcPreviewId(null);
      setPrompt(null);
      lastPromptKeyRef.current = '';
      zoneEnteredAtRef.current = performance.now();
      portalAutoTriggeredRef.current = false;
    }
  }, [currentZone, gameState.playerPos, gameState.playerDir]);

  // Sync position when game switches from title or resets
  useEffect(() => {
    const dist = Math.hypot(
      gameState.playerPos.x - playerPosRef.current.x,
      gameState.playerPos.y - playerPosRef.current.y
    );
    if (dist > 140) {
      playerPosRef.current = { ...gameState.playerPos };
      playerDirRef.current = { ...gameState.playerDir };
      clickTargetRef.current = null;
    }
  }, [gameState.playerPos, gameState.playerDir, gameState.phase]);

  // Minimal React overlay states updated cleanly only when changed
  const [prompt, setPrompt] = useState<PromptState | null>(null);
  const [compass, setCompass] = useState<CompassState | null>(null);
  const [npcPreviewId, setNpcPreviewId] = useState<NpcId | null>(null);
  const [previewInRange, setPreviewInRange] = useState(false);
  const [localPinnedNpcId, setLocalPinnedNpcId] = useState<NpcId | null>(null);
  const npcPreviewIdRef = useRef<NpcId | null>(null);
  npcPreviewIdRef.current = npcPreviewId;
  const previewInRangeRef = useRef<boolean>(false);
  const localPinnedNpcIdRef = useRef<NpcId | null>(null);
  localPinnedNpcIdRef.current = localPinnedNpcId;
  const lastPromptKeyRef = useRef<string>('');
  const lastCompassTimeRef = useRef<number>(0);
  const zoneEnteredAtRef = useRef<number>(performance.now());
  const portalAutoTriggeredRef = useRef<boolean>(false);

  // Clear local fallback compass pin whenever parent updates activeQuestId
  useEffect(() => {
    setLocalPinnedNpcId(null);
  }, [gameState.activeQuestId]);

  // Respond to external teleportTarget nonce
  useEffect(() => {
    if (!teleportTarget || teleportTarget.nonce === lastTeleportNonceRef.current) return;
    lastTeleportNonceRef.current = teleportTarget.nonce;
    playerPosRef.current = { ...teleportTarget.pos };
    clickTargetRef.current = null;
    const { w, h } = viewSizeRef.current;
    const zoom = zoomRef.current;
    const halfW = w / zoom / 2;
    const halfH = h / zoom / 2;
    camRef.current = {
      x:
        halfW * 2 >= mapData.width
          ? mapData.width / 2
          : Math.max(halfW, Math.min(mapData.width - halfW, teleportTarget.pos.x)),
      y:
        halfH * 2 >= mapData.height
          ? mapData.height / 2
          : Math.max(halfH, Math.min(mapData.height - halfH, teleportTarget.pos.y)),
    };
    propsRef.current.onPlayerMove({ ...playerPosRef.current }, { ...playerDirRef.current });
  }, [teleportTarget, mapData.width, mapData.height]);

  // Respond to external bubbleEvent nonce
  useEffect(() => {
    if (!bubbleEvent || bubbleEvent.nonce === lastBubbleNonceRef.current) return;
    lastBubbleNonceRef.current = bubbleEvent.nonce;
    simRef.current?.showBubble(bubbleEvent.npcId, bubbleEvent.text, 4.0);
  }, [bubbleEvent]);

  // Respond to external celebrationNonce (rank ups, quests, achievements, purchases)
  useEffect(() => {
    if (celebrationNonce <= lastCelebrationNonceRef.current) return;
    lastCelebrationNonceRef.current = celebrationNonce;
    const sim = simRef.current;
    if (sim) {
      sim.spawnConfetti(playerPosRef.current.x, playerPosRef.current.y - 24, 54);
      soundEngine.playConfetti();
    }
  }, [celebrationNonce]);

  // Reset flash timer on unmount
  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  // Capture instant Polaroid snapshot (360×240 JPEG quality 0.64)
  const capturePolaroid = () => {
    const srcCanvas = canvasRef.current;
    if (!srcCanvas || propsRef.current.paused || propsRef.current.gameState.phase !== 'playing') {
      return;
    }
    soundEngine.playShutter();
    setCameraFlash(true);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setCameraFlash(false);
      flashTimerRef.current = null;
    }, 180);

    try {
      const targetW = 360;
      const targetH = 240;
      const off = document.createElement('canvas');
      off.width = targetW;
      off.height = targetH;
      const octx = off.getContext('2d');
      if (!octx) return;

      // Center cover-crop so Polaroid framing never distorts
      const srcW = srcCanvas.width;
      const srcH = srcCanvas.height;
      if (srcW <= 0 || srcH <= 0) return;
      const srcAspect = srcW / srcH;
      const dstAspect = targetW / targetH;
      let sx = 0;
      let sy = 0;
      let sw = srcW;
      let sh = srcH;
      if (srcAspect > dstAspect) {
        sw = srcH * dstAspect;
        sx = (srcW - sw) / 2;
      } else {
        sh = srcW / dstAspect;
        sy = (srcH - sh) / 2;
      }
      octx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, targetW, targetH);
      const dataUrl = off.toDataURL('image/jpeg', 0.64);
      propsRef.current.onTakePhoto?.(dataUrl);
    } catch {
      // ignore if canvas export fails
    }
  };
  const capturePolaroidRef = useRef(capturePolaroid);
  capturePolaroidRef.current = capturePolaroid;

  const triggerAnimalInteract = (animalId: string) => {
    const sim = simRef.current;
    if (!sim) return;
    const hasTreats = propsRef.current.gameState.ownedShopItems.includes('animal_treats');
    const interacted = sim.interactAnimal(animalId, hasTreats);
    if (!interacted) return;
    if (interacted.kind === 'dog') {
      soundEngine.playDogBark();
    } else {
      soundEngine.playDuckQuack();
    }
    propsRef.current.onAnimalInteract?.(interacted.kind);
  };

  // Helper to trigger nearest contextual interaction
  const triggerInteract = (target?: PromptState | null) => {
    const p = target ?? prompt;
    if (!p) return;
    if (p.kind === 'animal') {
      triggerAnimalInteract(p.id);
      return;
    }
    soundEngine.playClick();
    if (p.kind === 'portal' && p.portal) {
      propsRef.current.onTravelZone?.(p.portal.targetZone, p.portal.transport);
    } else if (p.kind === 'npc') {
      propsRef.current.onInteractNpc(p.id as NpcId);
    } else if (p.kind === 'collectible') {
      propsRef.current.onCollectItem(p.id as CollectibleId);
    }
  };

  // Recenter camera & reset zoom cleanly on player
  const handleRecenter = () => {
    soundEngine.playClick();
    const { w, h } = viewSizeRef.current;
    const nextZoom = computeAdaptiveZoom(w);
    zoomRef.current = nextZoom;
    userZoomedRef.current = false;
    const halfW = w / nextZoom / 2;
    const halfH = h / nextZoom / 2;
    const md = propsRef.current.mapData;
    camRef.current = {
      x:
        halfW * 2 >= md.width
          ? md.width / 2
          : Math.max(halfW, Math.min(md.width - halfW, playerPosRef.current.x)),
      y:
        halfH * 2 >= md.height
          ? md.height / 2
          : Math.max(halfH, Math.min(md.height - halfH, playerPosRef.current.y)),
    };
  };

  // Keyboard listeners
  useEffect(() => {
    const isTyping = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target) || propsRef.current.paused) return;
      const k = e.key.toLowerCase();

      if (
        k === 'arrowup' ||
        k === 'arrowdown' ||
        k === 'arrowleft' ||
        k === 'arrowright' ||
        k === 'w' ||
        k === 'a' ||
        k === 's' ||
        k === 'd'
      ) {
        e.preventDefault();
        keysRef.current.add(k);
        clickTargetRef.current = null;
        return;
      }

      if (k === 'shift') {
        boostKeyRef.current = true;
        return;
      }

      if (e.repeat) return;

      if (k === 'c' && propsRef.current.gameState.phase === 'playing') {
        e.preventDefault();
        capturePolaroidRef.current();
        return;
      }

      if (k === 'escape' && npcPreviewIdRef.current) {
        setNpcPreviewId(null);
        return;
      }

      if (k === 'e' || k === ' ' || k === 'enter') {
        const nearest = findNearestInteractable(
          playerPosRef.current,
          propsRef.current.mapData,
          propsRef.current.npcPositions,
          propsRef.current.zoneCollectibles,
          propsRef.current.gameState.collectiblesFound,
          simRef.current?.getNearestAnimal(playerPosRef.current, INTERACT_ANIMAL_DIST) ?? null
        );
        if (nearest) {
          e.preventDefault();
          if (nearest.kind === 'animal') {
            triggerAnimalInteract(nearest.id);
          } else {
            soundEngine.playClick();
            if (nearest.kind === 'portal' && nearest.portal) {
              propsRef.current.onTravelZone?.(nearest.portal.targetZone, nearest.portal.transport);
            } else if (nearest.kind === 'npc') {
              propsRef.current.onInteractNpc(nearest.id as NpcId);
            } else if (nearest.kind === 'collectible') {
              propsRef.current.onCollectItem(nearest.id as CollectibleId);
            }
          }
        }
      } else if (k === 'b') {
        if (propsRef.current.gameState.bikeUnlocked) {
          e.preventDefault();
          soundEngine.playClick();
          propsRef.current.onToggleBike();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.delete(k);
      if (k === 'shift') {
        boostKeyRef.current = false;
      }
    };

    const onBlur = () => {
      keysRef.current.clear();
      boostKeyRef.current = false;
      boostBtnRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Clear keys & joystick when paused, not playing, or leaving touch mode
  useEffect(() => {
    if (paused || gameState.phase !== 'playing' || !isTouchMode) {
      resetJoystick();
    }
    if (paused) {
      keysRef.current.clear();
      boostKeyRef.current = false;
      boostBtnRef.current = false;
      clickTargetRef.current = null;
      activePointersRef.current.clear();
      pinchRef.current = null;
      setNpcPreviewId(null);
    }
  }, [paused, gameState.phase, isTouchMode]);

  // Prevent browser page zoom during two-finger pinch on the game canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const preventNativePinch = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };
    canvas.addEventListener('touchmove', preventNativePinch, { passive: false });
    return () => {
      canvas.removeEventListener('touchmove', preventNativePinch);
    };
  }, []);

  // Main 60fps simulation & rendering loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    rendererRef.current = new WorldRenderer();
    simRef.current = new WorldSim(mapData);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      viewSizeRef.current = { w, h };
      if (!userZoomedRef.current) {
        zoomRef.current = computeAdaptiveZoom(w);
      }
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Center camera immediately on spawn
    camRef.current = {
      x: playerPosRef.current.x,
      y: playerPosRef.current.y,
    };

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const {
        mapData: md,
        gameState: gs,
        paused: isPaused,
        npcPositions: npcs,
        zoneCollectibles: zCollectibles,
        questGivers: qGivers,
        liveEvent: activeLiveEvent,
        onPlayerMove: emitMove,
        onDiscoverLandmark: emitDiscover,
        onInteractNpc: emitNpc,
        onCollectItem: emitCollect,
        onEarnCoins: emitEarnCoins,
        onStreetGoal: emitStreetGoal,
        onCompleteLiveEvent: emitCompleteEvent,
      } = propsRef.current;

      const sim = simRef.current!;
      const renderer = rendererRef.current!;

      // Movement & Turbo Boost update (only when active and not paused)
      let isMoving = false;
      let isBoosting = false;
      if (!isPaused && gs.phase === 'playing') {
        let vx = 0;
        let vy = 0;
        let moveMag = 1;
        const ks = keysRef.current;
        const joy = joyVecRef.current;
        if (ks.has('arrowleft') || ks.has('a')) vx -= 1;
        if (ks.has('arrowright') || ks.has('d')) vx += 1;
        if (ks.has('arrowup') || ks.has('w')) vy -= 1;
        if (ks.has('arrowdown') || ks.has('s')) vy += 1;

        if (vx !== 0 || vy !== 0) {
          const len = Math.hypot(vx, vy);
          vx /= len;
          vy /= len;
        } else if (joy.x !== 0 || joy.y !== 0) {
          const jLen = Math.hypot(joy.x, joy.y);
          vx = joy.x / jLen;
          vy = joy.y / jLen;
          moveMag = Math.min(1, jLen);
          clickTargetRef.current = null;
        }

        const wantsBoost = boostKeyRef.current || boostBtnRef.current;
        if (wantsBoost && (vx !== 0 || vy !== 0) && !boostExhaustedRef.current && staminaRef.current > 0) {
          isBoosting = true;
          staminaRef.current = Math.max(0, staminaRef.current - 38 * dt);
          if (staminaRef.current === 0) {
            boostExhaustedRef.current = true;
          }
        } else {
          staminaRef.current = Math.min(100, staminaRef.current + 28 * dt);
          if (boostExhaustedRef.current && staminaRef.current >= 14) {
            boostExhaustedRef.current = false;
          }
        }

        if (isBoosting && !wasBoostingRef.current) {
          soundEngine.playBoost();
        }
        wasBoostingRef.current = isBoosting;

        let speed = gs.onBike ? 330 : 196;
        if (gs.ownedShopItems.includes('turbo_bike')) {
          speed *= 1.35;
        }
        if (isBoosting) {
          speed *= 1.65;
        }

        if (vx !== 0 || vy !== 0) {
          isMoving = true;
          playerDirRef.current = { x: vx, y: vy };
          playerPosRef.current = resolveMove(
            playerPosRef.current,
            vx * speed * moveMag * dt,
            vy * speed * moveMag * dt,
            13,
            md,
            sim.walkMask
          );
          if (isBoosting) {
            boostPuffTimerRef.current -= dt;
            if (boostPuffTimerRef.current <= 0) {
              boostPuffTimerRef.current = 0.045;
              sim.spawnBoostPuff(playerPosRef.current.x, playerPosRef.current.y, playerDirRef.current);
            }
          }
        } else if (clickTargetRef.current) {
          const ct = clickTargetRef.current;
          const dx = ct.pos.x - playerPosRef.current.x;
          const dy = ct.pos.y - playerPosRef.current.y;
          const dist = Math.hypot(dx, dy);

          const stopDist = ct.autoNpc ? 68 : ct.autoCollect ? 34 : 10;
          if (dist <= stopDist) {
            const autoNpc = ct.autoNpc;
            const autoCollect = ct.autoCollect;
            clickTargetRef.current = null;
            if (autoNpc) {
              soundEngine.playClick();
              emitNpc(autoNpc);
            } else if (autoCollect && !gs.collectiblesFound.includes(autoCollect)) {
              soundEngine.playClick();
              emitCollect(autoCollect);
            }
          } else {
            const nx = dx / dist;
            const ny = dy / dist;
            isMoving = true;
            playerDirRef.current = { x: nx, y: ny };
            const step = Math.min(dist, speed * dt);
            const prev = playerPosRef.current;
            const moved = resolveMove(prev, nx * step, ny * step, 13, md, sim.walkMask);
            // If stuck against a wall for a tick, gently abort click target
            if (Math.hypot(moved.x - prev.x, moved.y - prev.y) < step * 0.12 && dist > 18) {
              clickTargetRef.current = null;
            }
            playerPosRef.current = moved;
          }
        }

        // Play soft footstep sound
        if (isMoving && !gs.onBike) {
          stepAccumRef.current += dt;
          if (stepAccumRef.current >= 0.32) {
            stepAccumRef.current = 0;
            soundEngine.playStep();
          }
        } else {
          stepAccumRef.current = 0.2;
        }

        // Auto-discover landmarks when entering ~190 px radius (guarded for current zone)
        for (const lmId of Object.keys(md.anchors) as LandmarkId[]) {
          if (discoveredRef.current.has(lmId)) continue;
          const anchor = md.anchors[lmId];
          if (!anchor) continue;
          const ap = anchor.pos;
          if (Math.hypot(playerPosRef.current.x - ap.x, playerPosRef.current.y - ap.y) <= DISCOVER_DIST) {
            discoveredRef.current.add(lmId);
            emitDiscover(lmId);
          }
        }

        // Throttle onPlayerMove callback (~10 Hz or > 4 px moved)
        const dMoved = Math.hypot(
          playerPosRef.current.x - lastReportRef.current.pos.x,
          playerPosRef.current.y - lastReportRef.current.pos.y
        );
        if (dMoved > 4 && ts - lastReportRef.current.time > 95) {
          lastReportRef.current = { pos: { ...playerPosRef.current }, time: ts };
          emitMove({ ...playerPosRef.current }, { ...playerDirRef.current });
        }

        // Sync stamina arc UI smoothly (~18 Hz)
        if (ts - lastStaminaSyncRef.current > 55) {
          lastStaminaSyncRef.current = ts;
          const pct = Math.round(staminaRef.current);
          setStaminaPct((prev) => (prev === pct ? prev : pct));
          setIsBoostingUi((prev) => (prev === isBoosting ? prev : isBoosting));
        }
      } else {
        wasBoostingRef.current = false;
      }

      // Advance world life simulation (coins, soccer ball, animals, butterflies, fireflies, ambient chatter!)
      const simRes = sim.update(dt, playerPosRef.current, {
        hasMagnet: gs.ownedShopItems.includes('coin_magnet'),
        hasTreats: gs.ownedShopItems.includes('animal_treats'),
        timeOfDay: gs.timeOfDay,
        playerDir: playerDirRef.current,
        onBike: gs.onBike,
        boosting: isBoosting,
        npcPositions: npcs,
      });

      if (!isPaused && gs.phase === 'playing') {
        for (const c of simRes.collectedCoins) {
          soundEngine.playCoin(c.combo);
          emitEarnCoins?.(c.amount, c.amount * 4);
        }
        if (simRes.ballKicked) {
          soundEngine.playKick();
        }
        if (simRes.goalScored) {
          soundEngine.playGoal();
          emitStreetGoal?.();
        }

        // Check active live mini-emergency completion
        if (
          activeLiveEvent &&
          activeLiveEvent.zoneId === (md.zoneId ?? 'velke_brezno') &&
          completedEventIdRef.current !== activeLiveEvent.id
        ) {
          const ep = getLiveEventDrawPos(activeLiveEvent, sim.time);
          if (Math.hypot(playerPosRef.current.x - ep.x, playerPosRef.current.y - ep.y) <= LIVE_EVENT_COMPLETE_DIST) {
            completedEventIdRef.current = activeLiveEvent.id;
            sim.spawnConfetti(ep.x, ep.y - 16, 48);
            sim.spawnFloatText(ep.x, ep.y - 38, `+${activeLiveEvent.rewardCoins} Kč ⚡!`, '#fde047');
            soundEngine.playConfetti();
            emitCompleteEvent?.(activeLiveEvent);
          }
        }
      }

      // Smoothly follow player (or gently pan on title screen) using zoomed camera center
      const { w: vw, h: vh } = viewSizeRef.current;
      const zoom = zoomRef.current;
      const visW = vw / zoom;
      const visH = vh / zoom;
      const halfW = visW / 2;
      const halfH = visH / 2;

      let targetCenterX = playerPosRef.current.x;
      let targetCenterY = playerPosRef.current.y;
      if (gs.phase === 'title') {
        targetCenterX = md.width * 0.5 + Math.sin(sim.time * 0.12) * Math.min(320, md.width * 0.14);
        targetCenterY = md.height * 0.54 + Math.cos(sim.time * 0.09) * Math.min(140, md.height * 0.1);
      }

      // Clamp camera center cleanly to world bounds (center if zoomed view >= world)
      const clampCenterAxis = (val: number, maxWorld: number, halfView: number) => {
        if (halfView * 2 >= maxWorld) return maxWorld / 2;
        return Math.max(halfView, Math.min(maxWorld - halfView, val));
      };
      targetCenterX = clampCenterAxis(targetCenterX, md.width, halfW);
      targetCenterY = clampCenterAxis(targetCenterY, md.height, halfH);

      const lerp = 1 - Math.exp(-dt * 7.5);
      camRef.current.x += (targetCenterX - camRef.current.x) * lerp;
      camRef.current.y += (targetCenterY - camRef.current.y) * lerp;

      const camCenterX = camRef.current.x;
      const camCenterY = camRef.current.y;
      const camLeft = camCenterX - halfW;
      const camTop = camCenterY - halfH;

      // Nearest interactive prompt check
      const nearestAnimal =
        !isPaused && gs.phase === 'playing'
          ? sim.getNearestAnimal(playerPosRef.current, INTERACT_ANIMAL_DIST)
          : null;
      const nearest =
        !isPaused && gs.phase === 'playing'
          ? findNearestInteractable(
              playerPosRef.current,
              md,
              npcs,
              zCollectibles,
              gs.collectiblesFound,
              nearestAnimal
            )
          : null;
      const promptKey = nearest ? `${nearest.kind}:${nearest.id}` : '';
      if (promptKey !== lastPromptKeyRef.current) {
        lastPromptKeyRef.current = promptKey;
        setPrompt(nearest);
      }

      // Seamless auto-cross when walking/biking right onto a border portal (after 3.2 s arrival grace)
      if (
        !isPaused &&
        gs.phase === 'playing' &&
        !portalAutoTriggeredRef.current &&
        md.portals &&
        ts - zoneEnteredAtRef.current > 3200
      ) {
        for (const portal of md.portals) {
          if (Math.hypot(playerPosRef.current.x - portal.pos.x, playerPosRef.current.y - portal.pos.y) <= 38) {
            portalAutoTriggeredRef.current = true;
            propsRef.current.onTravelZone?.(portal.targetZone, portal.transport);
            break;
          }
        }
      }

      // Keep NPC preview banner "Mluvit" state in sync with live player distance
      if (npcPreviewIdRef.current) {
        const pNpc = npcs[npcPreviewIdRef.current];
        const inRange = pNpc
          ? Math.hypot(playerPosRef.current.x - pNpc.x, playerPosRef.current.y - pNpc.y) <=
            INTERACT_NPC_DIST
          : false;
        if (inRange !== previewInRangeRef.current) {
          previewInRangeRef.current = inRange;
          setPreviewInRange(inRange);
        }
      }

      // Edge compass update (~10 Hz)
      if (ts - lastCompassTimeRef.current > 110) {
        lastCompassTimeRef.current = ts;
        if (!isPaused && gs.phase === 'playing') {
          setCompass(
            computeEdgeCompass(
              gs,
              md,
              npcs,
              camCenterX,
              camCenterY,
              vw,
              vh,
              zoom,
              isTouchModeRef.current,
              localPinnedNpcIdRef.current
            )
          );
        } else {
          setCompass(null);
        }
      }

      // ===== RENDER FRAME =====
      const dpr = canvas.width / vw;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Fill safe warm background outside clamped edges (if any ultrawide screen)
      ctx.fillStyle = '#9fb874';
      ctx.fillRect(0, 0, vw, vh);

      ctx.save();
      ctx.translate(vw / 2 - camCenterX * zoom, vh / 2 - camCenterY * zoom);
      ctx.scale(zoom, zoom);

      // 1. Static cached cartographic world (clamped safely when zoomed far out)
      const safeLeft = Math.max(0, camLeft);
      const safeTop = Math.max(0, camTop);
      const safeVisW = Math.min(md.width - safeLeft, camLeft + visW - safeLeft);
      const safeVisH = Math.min(md.height - safeTop, camTop + visH - safeTop);
      renderer.drawBase(ctx, md, gs.timeOfDay, safeLeft, safeTop, safeVisW, safeVisH);

      // 2. Animated Labe river + ferry + steamer + swimming ducks!
      renderer.drawRiver(ctx, md, sim.time);
      sim.drawRiverTraffic(ctx);
      sim.drawDucks(ctx, playerPosRef.current);

      // 3. Click-to-walk ground marker
      if (clickTargetRef.current && gs.phase === 'playing') {
        drawClickTarget(ctx, clickTargetRef.current.pos, sim.time);
      }

      // 4. Expanding bell ripples & summer pollen
      sim.drawRipplesAndPollen(ctx);

      // 5. Ambient cyclists, pedestrians, slow cars, M131 "Hurvínek" & peacock Ferdinand
      sim.drawVehiclesAndWildlife(ctx, gs.timeOfDay);

      // 5b. Spinning street coins, friendly dogs & kickable soccer ball
      sim.drawCoinsAndBallAndDogs(ctx, playerPosRef.current);

      // 5c. Active live village mini-emergency ("Březenská bleskovka")
      const zoneEvent =
        activeLiveEvent &&
        activeLiveEvent.zoneId === (md.zoneId ?? 'velke_brezno') &&
        completedEventIdRef.current !== activeLiveEvent.id
          ? activeLiveEvent
          : null;
      if (zoneEvent && gs.phase === 'playing') {
        drawLiveEvent(ctx, zoneEvent, sim.time);
      }

      // 6. Hidden sparkling collectibles (strictly filtered to current zone)
      for (const col of zCollectibles) {
        if (gs.collectiblesFound.includes(col.id)) continue;
        drawCollectible(
          ctx,
          col,
          sim.time,
          nearest?.kind === 'collectible' && nearest.id === col.id,
          getCollectiblePos(md, col)
        );
      }

      // 7. Y-sorted Player & NPCs for natural 2.5D overlap!
      const drawables: { y: number; draw: () => void }[] = [];
      for (const npcId of Object.keys(npcs) as NpcId[]) {
        const np = npcs[npcId];
        if (!np) continue;
        const npcDef = NPCS[npcId];
        if (!npcDef) continue;
        const dist = Math.hypot(playerPosRef.current.x - np.x, playerPosRef.current.y - np.y);
        const badge = getNpcQuestBadge(npcId, gs.quests, qGivers);
        drawables.push({
          y: np.y,
          draw: () =>
            drawNpc(
              ctx,
              npcDef,
              np,
              sim.time,
              badge,
              dist < 165,
              nearest?.kind === 'npc' && nearest.id === npcId
            ),
        });
      }

      if (gs.phase !== 'title') {
        drawables.push({
          y: playerPosRef.current.y,
          draw: () =>
            drawPlayer(
              ctx,
              HEROES[gs.heroId],
              playerPosRef.current,
              playerDirRef.current,
              isMoving,
              gs.onBike,
              sim.time,
              isBoosting,
              { hat: gs.equippedHat, glasses: gs.equippedGlasses }
            ),
        });
      }

      drawables.sort((a, b) => a.y - b.y);
      for (const d of drawables) d.draw();

      // 7b. Subtle glowing golden breadcrumb arrow orbiting player toward liveEvent OR active quest target
      if (gs.phase === 'playing' && !isPaused) {
        const breadcrumbTarget = zoneEvent
          ? { pos: getLiveEventDrawPos(zoneEvent, sim.time), isEvent: true }
          : (() => {
              const qt = resolveActiveTargetInfo(gs, md, npcs, localPinnedNpcIdRef.current);
              return qt ? { pos: qt.targetPos, isEvent: false } : null;
            })();
        if (breadcrumbTarget) {
          drawBreadcrumbArrow(
            ctx,
            playerPosRef.current,
            breadcrumbTarget.pos,
            sim.time,
            breadcrumbTarget.isEvent
          );
        }
      }

      // 7c. Butterflies & golden-hour fireflies
      sim.drawButterfliesAndFireflies(ctx, gs.timeOfDay);

      // 8. Swaying trees, waving flags, chimney smoke, cloud shadows, street signs & atmospheric glaze
      renderer.drawForegroundWorld(ctx, md, gs.timeOfDay, sim.time, safeLeft, safeTop, safeVisW, safeVisH);

      // 9. Crisp FX particles, floating reward text & speech bubbles above trees/tint
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate(vw / 2 - camCenterX * zoom, vh / 2 - camCenterY * zoom);
      ctx.scale(zoom, zoom);
      sim.drawFxParticlesAndText(ctx);
      sim.drawBubbles(ctx, npcs);
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [mapData, currentZone]);

  // Pointer handler on canvas: two-finger pinch-to-zoom + direct tap only on nearby NPC/collectible (no tap-to-walk!)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }

    const pt = { x: e.clientX, y: e.clientY };
    activePointersRef.current.set(e.pointerId, pt);

    if (activePointersRef.current.size === 2) {
      const [p1, p2] = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      pinchRef.current = {
        startDist: Math.max(10, dist),
        startZoom: zoomRef.current,
      };
      return;
    }

    if (activePointersRef.current.size > 2) return;
    if (paused || gameState.phase !== 'playing') return;

    // Single tap/click on NPC: instant dialogue if nearby (<= INTERACT_NPC_DIST),
    // otherwise instant NPC Quest Banner (zero hold, zero delay; click-to-walk stays disabled!)
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const { w: vw, h: vh } = viewSizeRef.current;
    const zoom = zoomRef.current;
    const wx = camRef.current.x + (sx - vw / 2) / zoom;
    const wy = camRef.current.y + (sy - vh / 2) / zoom;

    // Single tap/click on a ZonePortal (<= 64 px) travels directly to the target zone
    if (mapData.portals && mapData.portals.length > 0 && onTravelZone) {
      for (const portal of mapData.portals) {
        if (Math.hypot(wx - portal.pos.x, wy - (portal.pos.y - 24)) <= PORTAL_TAP_RADIUS) {
          soundEngine.playClick();
          setNpcPreviewId(null);
          onTravelZone(portal.targetZone, portal.transport);
          return;
        }
      }
    }

    // Single tap/click on a friendly dog or duck (<= 48 px)
    const hitAnimal = simRef.current?.getAnimalAtPoint(wx, wy, ANIMAL_TAP_RADIUS) ?? null;
    if (hitAnimal) {
      if (hitAnimal.cooldown <= 0) {
        setNpcPreviewId(null);
        triggerAnimalInteract(hitAnimal.id);
      }
      return;
    }

    let hitNpc: NpcId | null = null;
    let bestHitDist = Infinity;
    for (const id of Object.keys(npcPositions) as NpcId[]) {
      const np = npcPositions[id];
      if (!np) continue;
      const hitDist = Math.hypot(wx - np.x, wy - (np.y - 16));
      if (hitDist <= NPC_TAP_RADIUS && hitDist < bestHitDist) {
        bestHitDist = hitDist;
        hitNpc = id;
      }
    }

    if (hitNpc) {
      const np = npcPositions[hitNpc];
      if (!np) return;
      const playerDist = Math.hypot(playerPosRef.current.x - np.x, playerPosRef.current.y - np.y);
      soundEngine.playClick();
      if (playerDist <= INTERACT_NPC_DIST) {
        setNpcPreviewId(null);
        onInteractNpc(hitNpc);
      } else {
        previewInRangeRef.current = false;
        setPreviewInRange(false);
        setNpcPreviewId(hitNpc);
      }
      return;
    }

    for (const col of zoneCollectibles) {
      if (gameState.collectiblesFound.includes(col.id)) continue;
      const cp = getCollectiblePos(mapData, col);
      if (Math.hypot(wx - cp.x, wy - (cp.y - 6)) <= 36) {
        if (
          Math.hypot(playerPosRef.current.x - cp.x, playerPosRef.current.y - cp.y) <=
          INTERACT_COLLECT_DIST
        ) {
          soundEngine.playClick();
          setNpcPreviewId(null);
          onCollectItem(col.id);
        }
        return;
      }
    }

    // Tapping anywhere else closes any open NPC preview banner cleanly
    if (npcPreviewIdRef.current) {
      setNpcPreviewId(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2 && pinchRef.current) {
      const [p1, p2] = Array.from(activePointersRef.current.values());
      const curDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const nextZoom = pinchRef.current.startZoom * (curDist / pinchRef.current.startDist);
      zoomRef.current = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
      userZoomedRef.current = true;
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture?.(e.pointerId)) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (paused) return;
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    zoomRef.current = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomRef.current * factor));
    userZoomedRef.current = true;
  };

  // Virtual analog joystick pointer handlers (DOM-ref transform for silky 60fps)
  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const cx = joyCenterRef.current.x;
    const cy = joyCenterRef.current.y;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_MAX_RADIUS) {
      dx = (dx / dist) * JOY_MAX_RADIUS;
      dy = (dy / dist) * JOY_MAX_RADIUS;
    }

    const knob = joyKnobRef.current;
    if (knob) {
      knob.style.transition = 'none';
      knob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }

    const rawMag = Math.min(1, dist / JOY_MAX_RADIUS);
    if (rawMag < JOY_DEADZONE || dist < 0.001) {
      joyVecRef.current = { x: 0, y: 0 };
    } else {
      const scaled = (rawMag - JOY_DEADZONE) / (1 - JOY_DEADZONE);
      joyVecRef.current = {
        x: ((clientX - cx) / dist) * scaled,
        y: ((clientY - cy) / dist) * scaled,
      };
    }
  };

  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    if (joyPointerIdRef.current !== null) return;
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    joyCenterRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    joyPointerIdRef.current = e.pointerId;
    clickTargetRef.current = null;
    setJoyActive(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.pointerId !== joyPointerIdRef.current) return;
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyPointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.pointerId !== joyPointerIdRef.current) return;
    resetJoystick();
  };

  const stopControlEvent = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const showTouchControls = isTouchMode && gameState.phase === 'playing' && !paused;

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        userSelect: 'none',
        touchAction: 'none',
        backgroundColor: '#9fb874',
      }}
    >
      <style>{`
        @keyframes vbActionPulse {
          0%, 100% { box-shadow: 0 8px 24px rgba(45, 107, 78, 0.34), 0 0 0 0 rgba(242, 184, 48, 0.55); transform: scale(1); }
          50% { box-shadow: 0 10px 28px rgba(45, 107, 78, 0.42), 0 0 0 8px rgba(242, 184, 48, 0); transform: scale(1.045); }
        }
        @keyframes vbCameraFlash {
          0% { opacity: 0.94; }
          100% { opacity: 0; }
        }
        .camera-flash {
          position: absolute;
          inset: 0;
          background: #ffffff;
          pointer-events: none;
          z-index: 40;
          animation: vbCameraFlash 180ms ease-out forwards;
        }
        .canvas-action-cluster {
          position: absolute;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 8px;
          pointer-events: none;
          z-index: 12;
        }
        .canvas-action-btn {
          position: relative;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: rgba(255, 250, 236, 0.9);
          border: 2px solid rgba(130, 96, 52, 0.45);
          box-shadow: 0 6px 18px rgba(36, 28, 16, 0.22);
          color: #2d2418;
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          cursor: pointer;
          pointer-events: auto;
          padding: 0;
          touch-action: none;
          user-select: none;
          transition: transform 90ms ease, background 120ms ease, border-color 120ms ease;
        }
        .canvas-action-btn:active {
          transform: scale(0.93);
        }
      `}</style>

      {cameraFlash && <div className="camera-flash" aria-hidden="true" />}

      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onLostPointerCapture={handlePointerUpOrCancel}
        onWheel={handleWheel}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          touchAction: 'none',
          cursor: paused ? 'default' : 'grab',
        }}
      />

      {/* Edge Compass Pointer toward active quest target when off-screen */}
      {compass && !paused && gameState.phase === 'playing' && (
        <div
          style={{
            position: 'absolute',
            left: compass.x,
            top: compass.y,
            transform:
              compass.x > viewSizeRef.current.w * 0.62
                ? 'translate(-100%, -50%)'
                : compass.x < viewSizeRef.current.w * 0.38
                  ? 'translate(0%, -50%)'
                  : 'translate(-50%, -50%)',
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: isTouchMode ? 5 : 6,
            background: 'rgba(255, 250, 236, 0.94)',
            border: '2px solid #c98622',
            borderRadius: 999,
            padding: isTouchMode ? '4px 9px 4px 6px' : '5px 11px 5px 8px',
            boxShadow: '0 6px 18px rgba(48, 36, 16, 0.22)',
            color: '#2d2418',
            fontFamily: '"Plus Jakarta Sans", sans-serif',
            fontSize: isTouchMode ? 11 : 12,
            fontWeight: 700,
            zIndex: 8,
            whiteSpace: 'nowrap',
            maxWidth: 'calc(100% - 28px)',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: isTouchMode ? 18 : 20,
              height: isTouchMode ? 18 : 20,
              borderRadius: '50%',
              background: '#f2b830',
              color: '#3a2408',
              fontSize: isTouchMode ? 11 : 12,
              fontWeight: 800,
              transform: `rotate(${(compass.angle * 180) / Math.PI}deg)`,
              flexShrink: 0,
            }}
          >
            ➤
          </span>
          <span>{compass.icon}</span>
          <span>{compass.label}</span>
          <span style={{ color: '#8a6220', fontSize: isTouchMode ? 10 : 11 }}>
            {compass.distMeters} m
          </span>
        </div>
      )}

      {/* Instant NPC Quest Banner when tapping a distant NPC */}
      {(() => {
        if (!npcPreviewId || paused || gameState.phase !== 'playing') return null;
        const npc = NPCS[npcPreviewId];
        const npPos = npcPositions[npcPreviewId];
        if (!npc || !npPos) return null;
        const lm = LANDMARKS[npc.landmarkId];
        const qId = findQuestIdForNpc(npcPreviewId, gameState);
        const quest = qId ? QUESTS[qId] : null;
        const qStatus: QuestStatus | null = qId ? (gameState.quests[qId]?.status ?? null) : null;
        const badgeStyle = qStatus ? QUEST_STATUS_BADGES[qStatus] : null;
        const liveDistMeters = Math.max(
          1,
          Math.round(Math.hypot(npPos.x - playerPosRef.current.x, npPos.y - playerPosRef.current.y) / 6)
        );
        return (
          <div
            onPointerDown={stopControlEvent}
            role="dialog"
            aria-label={npc.name}
            style={{
              position: 'absolute',
              left: '50%',
              bottom: isTouchMode ? 'max(158px, calc(env(safe-area-inset-bottom) + 158px))' : 24,
              transform: 'translateX(-50%)',
              width: 'min(390px, calc(100% - 28px))',
              background: 'rgba(255, 250, 236, 0.97)',
              border: '2px solid #b97d22',
              borderRadius: 18,
              boxShadow: '0 14px 36px rgba(36, 28, 16, 0.28)',
              padding: '12px 14px',
              color: '#2d2418',
              fontFamily: '"Plus Jakarta Sans", sans-serif',
              zIndex: 18,
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 11 }}>
              <div style={{ flexShrink: 0 }}>
                <CharacterAvatar
                  src={npc.portrait}
                  name={npc.name}
                  size={52}
                  fallbackColor={npc.shirtColor}
                  hairColor={npc.hairColor}
                  hatColor={npc.hatColor}
                  ring="enamel"
                />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 800,
                        lineHeight: 1.2,
                        color: '#241c15',
                      }}
                    >
                      {npc.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#6b5740', fontWeight: 600, marginTop: 2 }}>
                      {lm?.icon} {npc.role}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Zavřít"
                    onClick={() => {
                      soundEngine.playClick();
                      setNpcPreviewId(null);
                    }}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      border: '1.5px solid rgba(130, 96, 52, 0.35)',
                      background: 'rgba(255, 255, 255, 0.85)',
                      color: '#5a4630',
                      fontSize: 16,
                      fontWeight: 800,
                      lineHeight: 1,
                      cursor: 'pointer',
                      flexShrink: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 0,
                    }}
                  >
                    ×
                  </button>
                </div>

                {quest && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: '8px 10px',
                      borderRadius: 12,
                      background: 'rgba(244, 234, 210, 0.72)',
                      border: '1px solid rgba(168, 128, 66, 0.28)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12.5, fontWeight: 800, color: '#2d2418' }}>
                        {quest.title}
                      </span>
                      {badgeStyle && (
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: badgeStyle.bg,
                            border: `1px solid ${badgeStyle.border}`,
                            color: badgeStyle.color,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {badgeStyle.label}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#4d3e2d', marginTop: 4, lineHeight: 1.35 }}>
                      {quest.summary}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 9 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#7d623c' }}>
                    📍 {previewInRange ? 'Jsi na dosah' : `${liveDistMeters} m odsud`}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {previewInRange ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          const targetId = npcPreviewId;
                          setNpcPreviewId(null);
                          onInteractNpc(targetId);
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '7px 13px',
                          borderRadius: 999,
                          border: '2px solid #22543d',
                          background: '#2d6b4e',
                          color: '#fffdf4',
                          fontSize: 12.5,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        💬 Mluvit
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          if (qId && onPinQuest) {
                            onPinQuest(qId);
                          } else {
                            setLocalPinnedNpcId(npcPreviewId);
                          }
                          setNpcPreviewId(null);
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '7px 13px',
                          borderRadius: 999,
                          border: '2px solid #9c6614',
                          background: 'linear-gradient(180deg, #ffd76a 0%, #eab02a 100%)',
                          color: '#2d1e06',
                          fontSize: 12.5,
                          fontWeight: 800,
                          cursor: 'pointer',
                          boxShadow: '0 3px 10px rgba(180, 120, 20, 0.25)',
                        }}
                      >
                        🧭 Navigovat
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Desktop: Classic Sleek Contextual [E] Interaction Pill */}
      {!isTouchMode && prompt && !npcPreviewId && !paused && gameState.phase === 'playing' && (
        <button
          type="button"
          onClick={() => triggerInteract(prompt)}
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 146,
            transform: 'translateX(-50%)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 9,
            padding: '10px 18px',
            background: 'rgba(255, 250, 236, 0.96)',
            border: '2px solid #b97d22',
            borderRadius: 999,
            boxShadow: '0 8px 24px rgba(42, 32, 16, 0.24)',
            color: '#2d2418',
            fontFamily: '"Plus Jakarta Sans", sans-serif',
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
            zIndex: 9,
            transition: 'transform 120ms ease',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: 24,
              height: 24,
              padding: '0 6px',
              borderRadius: 7,
              background: '#2d6b4e',
              color: '#fffdf4',
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            E
          </span>
          <span style={{ fontSize: 16 }}>{prompt.icon}</span>
          <span>{prompt.label}</span>
        </button>
      )}

      {/* Clean Ergonomic Bottom-Right Utility Cluster: 📸 Camera, ⚡ Boost (with SVG stamina arc), 🎯 Recenter */}
      {!paused && gameState.phase === 'playing' && (
        <div
          className="canvas-action-cluster"
          onPointerDown={stopControlEvent}
          style={{
            right: isTouchMode ? 'max(14px, env(safe-area-inset-right))' : 20,
            bottom: isTouchMode ? 'max(100px, calc(env(safe-area-inset-bottom) + 100px))' : 84,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="canvas-action-btn"
              title="Vyfotit momentku (C)"
              aria-label="Vyfotit momentku"
              onClick={(e) => {
                e.stopPropagation();
                capturePolaroid();
              }}
              style={{
                width: isTouchMode ? 40 : 40,
                height: isTouchMode ? 40 : 40,
                fontSize: 18,
              }}
            >
              📸
            </button>

            <button
              type="button"
              className="canvas-action-btn"
              title="Turbo Boost (Shift)"
              aria-label="Turbo Boost"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                boostBtnRef.current = true;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                boostBtnRef.current = false;
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                boostBtnRef.current = false;
              }}
              onLostPointerCapture={() => {
                boostBtnRef.current = false;
              }}
              onContextMenu={(e) => e.preventDefault()}
              style={{
                width: 44,
                height: 44,
                fontSize: 19,
                background: isBoostingUi
                  ? 'linear-gradient(145deg, #fef08a 0%, #facc15 100%)'
                  : 'rgba(255, 250, 236, 0.9)',
                borderColor: isBoostingUi ? '#b45309' : 'rgba(130, 96, 52, 0.45)',
              }}
            >
              <svg
                width={44}
                height={44}
                viewBox="0 0 44 44"
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: -2,
                  transform: 'rotate(-90deg)',
                  pointerEvents: 'none',
                }}
              >
                <circle
                  cx={22}
                  cy={22}
                  r={19}
                  fill="none"
                  stroke="rgba(180, 130, 40, 0.22)"
                  strokeWidth={3}
                />
                <circle
                  cx={22}
                  cy={22}
                  r={19}
                  fill="none"
                  stroke={staminaPct < 20 ? '#ef4444' : isBoostingUi ? '#d97706' : '#16a34a'}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 19}
                  strokeDashoffset={(2 * Math.PI * 19) * (1 - staminaPct / 100)}
                />
              </svg>
              <span style={{ position: 'relative', zIndex: 1 }}>⚡</span>
            </button>

            <button
              type="button"
              className="canvas-action-btn"
              title="Vycentrovat kameru"
              aria-label="Vycentrovat kameru"
              onClick={(e) => {
                e.stopPropagation();
                handleRecenter();
              }}
              style={{
                width: isTouchMode ? 40 : 40,
                height: isTouchMode ? 40 : 40,
                fontSize: 18,
              }}
            >
              🎯
            </button>
          </div>
        </div>
      )}

      {/* Mobile / Touch: Virtual Analog Joystick (bottom-left) */}
      {showTouchControls && (
        <div
          ref={joyBaseRef}
          onPointerDown={handleJoyPointerDown}
          onPointerMove={handleJoyPointerMove}
          onPointerUp={handleJoyPointerUpOrCancel}
          onPointerCancel={handleJoyPointerUpOrCancel}
          onLostPointerCapture={handleJoyPointerUpOrCancel}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Ovládání pohybu"
          style={{
            position: 'absolute',
            left: 'max(16px, env(safe-area-inset-left))',
            bottom: 'max(18px, env(safe-area-inset-bottom))',
            width: JOY_SIZE,
            height: JOY_SIZE,
            borderRadius: '50%',
            background: joyActive
              ? 'rgba(255, 250, 236, 0.84)'
              : 'rgba(255, 250, 236, 0.68)',
            border: '2px solid rgba(36, 28, 21, 0.2)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            boxShadow: '0 8px 24px rgba(36, 28, 21, 0.2), inset 0 1px 0 rgba(255,255,255,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            touchAction: 'none',
            zIndex: 12,
            transition: 'background 120ms ease',
          }}
        >
          {/* Subtle inner guide ring */}
          <div
            style={{
              position: 'absolute',
              inset: 18,
              borderRadius: '50%',
              border: '1px dashed rgba(36, 28, 21, 0.14)',
              pointerEvents: 'none',
            }}
          />
          {/* Subtle compass cross ticks */}
          <div
            style={{
              position: 'absolute',
              top: 7,
              left: '50%',
              width: 2,
              height: 8,
              marginLeft: -1,
              borderRadius: 2,
              background: 'rgba(36, 28, 21, 0.24)',
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              bottom: 7,
              left: '50%',
              width: 2,
              height: 8,
              marginLeft: -1,
              borderRadius: 2,
              background: 'rgba(36, 28, 21, 0.24)',
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: 7,
              top: '50%',
              width: 8,
              height: 2,
              marginTop: -1,
              borderRadius: 2,
              background: 'rgba(36, 28, 21, 0.24)',
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              right: 7,
              top: '50%',
              width: 8,
              height: 2,
              marginTop: -1,
              borderRadius: 2,
              background: 'rgba(36, 28, 21, 0.24)',
              pointerEvents: 'none',
            }}
          />
          {/* Draggable Thumb Knob */}
          <div
            ref={joyKnobRef}
            style={{
              width: JOY_KNOB_SIZE,
              height: JOY_KNOB_SIZE,
              borderRadius: '50%',
              background: joyActive
                ? 'radial-gradient(circle at 35% 32%, #ffffff 0%, #dbeaf5 48%, #8fb9d6 100%)'
                : 'radial-gradient(circle at 35% 32%, #fffdf7 0%, #eaf2f8 52%, #bfd6e8 100%)',
              border: '2.5px solid #2b6496',
              boxShadow: joyActive
                ? '0 6px 14px rgba(27, 62, 92, 0.34), inset 0 2px 3px rgba(255,255,255,0.85)'
                : '0 4px 10px rgba(36, 28, 21, 0.24), inset 0 2px 3px rgba(255,255,255,0.85)',
              transform: 'translate3d(0px, 0px, 0)',
              willChange: 'transform',
              pointerEvents: 'none',
            }}
          />
        </div>
      )}

      {/* Mobile / Touch: Right-thumb Ergonomic Action Cluster (bottom-right) */}
      {showTouchControls && (
        <div
          onPointerDown={stopControlEvent}
          style={{
            position: 'absolute',
            right: 'max(16px, env(safe-area-inset-right))',
            bottom: 'max(18px, env(safe-area-inset-bottom))',
            width: 132,
            height: 132,
            pointerEvents: 'none',
            zIndex: 12,
          }}
        >
          {/* Short label pill right above active interaction cluster */}
          {prompt && !npcPreviewId && (
            <div
              style={{
                position: 'absolute',
                right: 0,
                bottom: 130,
                maxWidth: 168,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(255, 250, 236, 0.95)',
                border: '1.5px solid #2d6b4e',
                boxShadow: '0 4px 14px rgba(42, 32, 16, 0.22)',
                color: '#241c15',
                fontFamily: '"Plus Jakarta Sans", sans-serif',
                fontSize: 11,
                fontWeight: 800,
                pointerEvents: 'none',
              }}
            >
              {prompt.label}
            </div>
          )}

          {/* Secondary: Bike Toggle button (left arc) */}
          <button
            type="button"
            onPointerDown={stopControlEvent}
            onClick={(e) => {
              e.stopPropagation();
              if (!gameState.bikeUnlocked) return;
              soundEngine.playClick();
              onToggleBike();
            }}
            aria-label={
              !gameState.bikeUnlocked
                ? 'Kolo zatím zamčené'
                : gameState.onBike
                  ? 'Sesednout z kola'
                  : 'Nasednout na kolo'
            }
            style={{
              position: 'absolute',
              right: 76,
              bottom: 6,
              width: 48,
              height: 48,
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 21,
              background: gameState.bikeUnlocked
                ? gameState.onBike
                  ? 'rgba(219, 234, 245, 0.92)'
                  : 'rgba(255, 250, 236, 0.8)'
                : 'rgba(240, 235, 224, 0.56)',
              border: gameState.bikeUnlocked
                ? gameState.onBike
                  ? '2px solid #2b6496'
                  : '2px solid rgba(36, 28, 21, 0.25)'
                : '2px solid rgba(36, 28, 21, 0.14)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              boxShadow: gameState.bikeUnlocked
                ? '0 6px 16px rgba(36, 28, 21, 0.2)'
                : '0 4px 10px rgba(36, 28, 21, 0.12)',
              opacity: gameState.bikeUnlocked ? 1 : 0.58,
              cursor: gameState.bikeUnlocked ? 'pointer' : 'default',
              pointerEvents: 'auto',
              touchAction: 'none',
              padding: 0,
            }}
          >
            {gameState.bikeUnlocked ? (gameState.onBike ? '🚲' : '🥾') : '🔒'}
          </button>

          {/* Primary: Large Action / Talk button */}
          <button
            type="button"
            onPointerDown={stopControlEvent}
            onClick={(e) => {
              e.stopPropagation();
              if (prompt) triggerInteract(prompt);
            }}
            aria-label={prompt ? prompt.label : 'Interakce'}
            style={{
              position: 'absolute',
              right: 0,
              bottom: 0,
              width: 64,
              height: 64,
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: prompt ? 26 : 23,
              background: prompt
                ? 'linear-gradient(145deg, #ffe17d 0%, #f0b12a 58%, #348a5f 140%)'
                : 'rgba(255, 250, 236, 0.56)',
              border: prompt ? '3px solid #2d6b4e' : '2px solid rgba(36, 28, 21, 0.18)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              boxShadow: prompt
                ? '0 8px 24px rgba(45, 107, 78, 0.34)'
                : '0 4px 12px rgba(36, 28, 21, 0.14)',
              color: prompt ? '#241c15' : '#6c604c',
              opacity: prompt ? 1 : 0.62,
              cursor: prompt ? 'pointer' : 'default',
              pointerEvents: 'auto',
              touchAction: 'none',
              padding: 0,
              animation: prompt ? 'vbActionPulse 1.7s ease-in-out infinite' : 'none',
              transition: 'background 140ms ease, border-color 140ms ease, opacity 140ms ease',
            }}
          >
            {prompt ? prompt.icon : '💬'}
          </button>
        </div>
      )}
    </div>
  );
};

function findNearestInteractable(
  playerPos: Vec2,
  mapData: WorldMapData,
  npcPositions: Partial<Record<NpcId, Vec2>>,
  zoneCollectibles: CollectibleDef[],
  collectiblesFound: CollectibleId[],
  nearestAnimal?: FriendlyAnimal | null
): PromptState | null {
  let bestDist = Infinity;
  let best: PromptState | null = null;

  if (mapData.portals && mapData.portals.length > 0) {
    for (const portal of mapData.portals) {
      const d = Math.hypot(playerPos.x - portal.pos.x, playerPos.y - portal.pos.y);
      if (d <= INTERACT_PORTAL_DIST && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'portal',
          id: portal.id,
          label: formatPortalLabel(portal),
          icon: portal.icon,
          portal,
        };
      }
    }
  }

  for (const col of zoneCollectibles) {
    if (collectiblesFound.includes(col.id)) continue;
    const cp = getCollectiblePos(mapData, col);
    const d = Math.hypot(playerPos.x - cp.x, playerPos.y - cp.y);
    if (d <= INTERACT_COLLECT_DIST && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'collectible',
        id: col.id,
        label: `Sebrat: ${col.name}`,
        icon: col.icon,
      };
    }
  }

  if (nearestAnimal && nearestAnimal.cooldown <= 0) {
    const ad = Math.hypot(playerPos.x - nearestAnimal.pos.x, playerPos.y - nearestAnimal.pos.y);
    if (ad <= INTERACT_ANIMAL_DIST && ad < bestDist) {
      bestDist = ad;
      best = {
        kind: 'animal',
        id: nearestAnimal.id,
        label: nearestAnimal.kind === 'dog' ? '🐶 Pohladit pejska' : '🦆 Nakrmit kachny',
        icon: nearestAnimal.kind === 'dog' ? '🐶' : '🦆',
        animalKind: nearestAnimal.kind,
      };
    }
  }

  for (const id of Object.keys(npcPositions) as NpcId[]) {
    const np = npcPositions[id];
    if (!np) continue;
    const d = Math.hypot(playerPos.x - np.x, playerPos.y - np.y);
    if (d <= INTERACT_NPC_DIST && d < bestDist) {
      bestDist = d;
      const npc = NPCS[id];
      if (!npc) continue;
      const lm = LANDMARKS[npc.landmarkId];
      best = {
        kind: 'npc',
        id,
        label: npc.name,
        icon: lm?.icon ?? '💬',
      };
    }
  }

  return best;
}

function resolveActiveTargetInfo(
  gs: GameState,
  mapData: WorldMapData,
  npcPositions: Partial<Record<NpcId, Vec2>>,
  localPinnedNpcId: NpcId | null
): { targetPos: Vec2; label: string; icon: string } | null {
  let targetPos: Vec2 | null = null;
  let label = '';
  let icon = '⭐';
  const zoneId = mapData.zoneId ?? 'velke_brezno';

  const resolveCrossZonePortal = (targetZone: ZoneId): ZonePortal | null => {
    if (!mapData.portals || mapData.portals.length === 0) return null;
    return (
      mapData.portals.find((p) => p.targetZone === targetZone) ??
      mapData.portals.find((p) => p.targetZone === 'velke_brezno') ??
      null
    );
  };

  if (localPinnedNpcId && npcPositions[localPinnedNpcId]) {
    const npc = NPCS[localPinnedNpcId];
    targetPos = npcPositions[localPinnedNpcId] ?? null;
    label = npc.name;
    icon = LANDMARKS[npc.landmarkId]?.icon ?? '⭐';
  } else {
    const activeQ = gs.activeQuestId ? QUESTS[gs.activeQuestId] : null;
    if (activeQ && gs.quests[activeQ.id]?.status !== 'completed') {
      const st = gs.quests[activeQ.id].status;
      if (st === 'active' && activeQ.targetLandmarkId) {
        const anchor = mapData.anchors[activeQ.targetLandmarkId];
        const lm = LANDMARKS[activeQ.targetLandmarkId];
        if (anchor) {
          targetPos = anchor.interactPos;
          label = lm?.shortName ?? '';
          icon = lm?.icon ?? '⭐';
        } else if (lm && lm.zoneId !== zoneId) {
          const portal = resolveCrossZonePortal(lm.zoneId);
          if (portal) {
            targetPos = portal.pos;
            label = formatPortalLabel(portal);
            icon = portal.icon;
          }
        }
      } else {
        const giverPos = npcPositions[activeQ.giver];
        const giver = NPCS[activeQ.giver];
        if (giverPos && giver) {
          targetPos = giverPos;
          label = giver.name;
          icon = LANDMARKS[activeQ.landmarkId]?.icon ?? '⭐';
        } else if (activeQ.zoneId !== zoneId) {
          const portal = resolveCrossZonePortal(activeQ.zoneId);
          if (portal) {
            targetPos = portal.pos;
            label = formatPortalLabel(portal);
            icon = portal.icon;
          }
        }
      }
    } else {
      const order = Object.keys(QUESTS) as QuestId[];
      const localNextQ =
        order.find((id) => QUESTS[id].zoneId === zoneId && gs.quests[id]?.status === 'ready') ??
        order.find((id) => QUESTS[id].zoneId === zoneId && gs.quests[id]?.status === 'available');
      const nextQ =
        localNextQ ??
        order.find((id) => gs.quests[id]?.status === 'ready') ??
        order.find((id) => gs.quests[id]?.status === 'available');
      if (nextQ) {
        const q = QUESTS[nextQ];
        const gPos = npcPositions[q.giver];
        if (gPos) {
          targetPos = gPos;
          label = NPCS[q.giver].name;
          icon = LANDMARKS[q.landmarkId]?.icon ?? '⭐';
        } else if (q.zoneId !== zoneId) {
          const portal = resolveCrossZonePortal(q.zoneId);
          if (portal) {
            targetPos = portal.pos;
            label = formatPortalLabel(portal);
            icon = portal.icon;
          }
        }
      }
    }
  }

  return targetPos ? { targetPos, label, icon } : null;
}

function computeEdgeCompass(
  gs: GameState,
  mapData: WorldMapData,
  npcPositions: Partial<Record<NpcId, Vec2>>,
  camCenterX: number,
  camCenterY: number,
  viewW: number,
  viewH: number,
  zoom: number,
  isTouchMode: boolean,
  localPinnedNpcId: NpcId | null
): CompassState | null {
  const info = resolveActiveTargetInfo(gs, mapData, npcPositions, localPinnedNpcId);
  if (!info) return null;
  const { targetPos, label, icon } = info;

  // Screen coordinates of target using zoomed viewport bounds (halfW = vw / zoom / 2)
  const halfW = viewW / zoom / 2;
  const halfH = viewH / zoom / 2;
  const relX = targetPos.x - camCenterX;
  const relY = targetPos.y - camCenterY;
  const sx = viewW / 2 + relX * zoom;
  const sy = viewH / 2 + relY * zoom;

  const marginX = isTouchMode ? 18 : 26;
  const marginTop = isTouchMode ? 178 : 102;
  const marginBottom = isTouchMode ? 202 : 162;

  // Hide compass if target is already comfortably inside visible zoomed viewport
  const padX = isTouchMode ? 44 / zoom : 56 / zoom;
  const padTop = isTouchMode ? 88 / zoom : 56 / zoom;
  const padBottom = isTouchMode ? 154 / zoom : 56 / zoom;
  if (
    relX >= -halfW + padX &&
    relX <= halfW - padX &&
    relY >= -halfH + padTop &&
    relY <= halfH - padBottom
  ) {
    return null;
  }

  const cx = viewW / 2;
  const cy = viewH / 2;
  const dx = sx - cx;
  const dy = sy - cy;
  const angle = Math.atan2(dy, dx);

  // Project ray to safe screen edge box
  const maxX = Math.max(40, cx - marginX);
  const maxYTop = Math.max(40, cy - marginTop);
  const maxYBot = Math.max(40, viewH - marginBottom - cy);
  const scaleX = Math.abs(dx) > 0.001 ? maxX / Math.abs(dx) : Infinity;
  const scaleY = dy < 0 ? maxYTop / Math.abs(dy || 0.001) : maxYBot / Math.abs(dy || 0.001);
  const t = Math.min(scaleX, scaleY);

  const px = Math.max(marginX, Math.min(viewW - marginX, cx + dx * t));
  const py = Math.max(marginTop, Math.min(viewH - marginBottom, cy + dy * t));
  const distMeters = Math.max(1, Math.round(Math.hypot(targetPos.x - gs.playerPos.x, targetPos.y - gs.playerPos.y) / 6));

  return { x: px, y: py, angle, label, icon, distMeters };
}

export default GameCanvas;
