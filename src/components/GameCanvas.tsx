import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CollectibleId,
  GameState,
  LandmarkId,
  NpcId,
  QuestId,
  Vec2,
  WorldMapData,
} from '../types/game';
import { COLLECTIBLES, HEROES, LANDMARKS, NPCS, QUESTS } from '../data/worldContent';
import { soundEngine } from '../audio/soundEngine';
import { CharacterAvatar } from './CharacterAvatar';
import { WorldRenderer } from '../engine/worldRenderer';
import {
  drawClickTarget,
  drawCollectible,
  drawNpc,
  drawPlayer,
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
  onRingBell: (hitNpcIds: NpcId[]) => void;
  onToggleBike: () => void;
  onPinQuest?: (questId: QuestId) => void;
  paused: boolean;
  teleportTarget?: { pos: Vec2; nonce: number } | null;
  bellTriggerNonce?: number;
  bubbleEvent?: { npcId: NpcId; text: string; nonce: number } | null;
}

interface PromptState {
  kind: 'npc' | 'collectible';
  id: NpcId | CollectibleId;
  label: string;
  icon: string;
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
const DISCOVER_DIST = 190;
const BELL_RANGE = 215;
const NPC_TAP_RADIUS = 58;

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
  onRingBell,
  onToggleBike,
  onPinQuest,
  paused,
  teleportTarget,
  bellTriggerNonce,
  bubbleEvent,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const rendererRef = useRef<WorldRenderer | null>(null);
  const simRef = useRef<WorldSim | null>(null);

  const npcPositions = useMemo(() => getNpcPositions(mapData), [mapData]);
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
  const lastBellNonceRef = useRef<number | null>(null);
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
    questGivers,
    onPlayerMove,
    onInteractNpc,
    onCollectItem,
    onDiscoverLandmark,
    onRingBell,
    onToggleBike,
    onPinQuest,
  });
  propsRef.current = {
    mapData,
    gameState,
    paused,
    npcPositions,
    questGivers,
    onPlayerMove,
    onInteractNpc,
    onCollectItem,
    onDiscoverLandmark,
    onRingBell,
    onToggleBike,
    onPinQuest,
  };

  // Sync discovered set when React adds landmarks (or resets on new game)
  useEffect(() => {
    discoveredRef.current = new Set(gameState.discoveredLandmarks);
  }, [gameState.discoveredLandmarks]);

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

  // Clear local fallback compass pin whenever parent updates activeQuestId
  useEffect(() => {
    setLocalPinnedNpcId(null);
  }, [gameState.activeQuestId]);

  // Trigger bell ring action (shared by `F` key and HUD bell button)
  const performBellRing = () => {
    const sim = simRef.current;
    const p = playerPosRef.current;
    const { npcPositions: npcs, onRingBell: cb } = propsRef.current;
    soundEngine.playBell();
    sim?.triggerBell(p.x, p.y);

    const hitNpcIds: NpcId[] = [];
    for (const id of Object.keys(npcs) as NpcId[]) {
      const np = npcs[id];
      if (Math.hypot(np.x - p.x, np.y - p.y) <= BELL_RANGE) {
        hitNpcIds.push(id);
        const lines = NPCS[id].bellReactions;
        if (lines && lines.length > 0 && sim) {
          const line = lines[Math.floor(Math.random() * lines.length)];
          sim.showBubble(id, line, 3.2);
        }
      }
    }
    cb(hitNpcIds);
  };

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

  // Respond to external bellTriggerNonce
  useEffect(() => {
    if (bellTriggerNonce == null || bellTriggerNonce === lastBellNonceRef.current) return;
    const isInitialMount = lastBellNonceRef.current === null;
    lastBellNonceRef.current = bellTriggerNonce;
    if (!isInitialMount && bellTriggerNonce > 0) {
      performBellRing();
    }
  }, [bellTriggerNonce]);

  // Respond to external bubbleEvent nonce
  useEffect(() => {
    if (!bubbleEvent || bubbleEvent.nonce === lastBubbleNonceRef.current) return;
    lastBubbleNonceRef.current = bubbleEvent.nonce;
    simRef.current?.showBubble(bubbleEvent.npcId, bubbleEvent.text, 4.0);
  }, [bubbleEvent]);

  // Helper to trigger nearest contextual interaction
  const triggerInteract = (target?: PromptState | null) => {
    const p = target ?? prompt;
    if (!p) return;
    soundEngine.playClick();
    if (p.kind === 'npc') {
      propsRef.current.onInteractNpc(p.id as NpcId);
    } else {
      propsRef.current.onCollectItem(p.id as CollectibleId);
    }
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

      if (e.repeat) return;

      if (k === 'escape' && npcPreviewIdRef.current) {
        setNpcPreviewId(null);
        return;
      }

      if (k === 'e' || k === ' ' || k === 'enter') {
        const nearest = findNearestInteractable(
          playerPosRef.current,
          propsRef.current.npcPositions,
          propsRef.current.gameState.collectiblesFound
        );
        if (nearest) {
          e.preventDefault();
          soundEngine.playClick();
          if (nearest.kind === 'npc') {
            propsRef.current.onInteractNpc(nearest.id as NpcId);
          } else {
            propsRef.current.onCollectItem(nearest.id as CollectibleId);
          }
        }
      } else if (k === 'f') {
        e.preventDefault();
        performBellRing();
      } else if (k === 'b') {
        if (propsRef.current.gameState.bikeUnlocked) {
          e.preventDefault();
          soundEngine.playClick();
          propsRef.current.onToggleBike();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    const onBlur = () => {
      keysRef.current.clear();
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
        questGivers: qGivers,
        onPlayerMove: emitMove,
        onDiscoverLandmark: emitDiscover,
        onInteractNpc: emitNpc,
        onCollectItem: emitCollect,
      } = propsRef.current;

      const sim = simRef.current!;
      const renderer = rendererRef.current!;

      // Movement update (only when active and not paused)
      let isMoving = false;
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

        const speed = gs.onBike ? 330 : 196;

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

        // Auto-discover landmarks when entering ~190 px radius
        for (const lmId of Object.keys(md.anchors) as LandmarkId[]) {
          if (discoveredRef.current.has(lmId)) continue;
          const ap = md.anchors[lmId].pos;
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
      }

      // Advance world life simulation (even on title screen for living village diorama!)
      sim.update(dt, playerPosRef.current);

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
        targetCenterX = 1360 + Math.sin(sim.time * 0.12) * 320;
        targetCenterY = 930 + Math.cos(sim.time * 0.09) * 140;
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
      const nearest =
        !isPaused && gs.phase === 'playing'
          ? findNearestInteractable(playerPosRef.current, npcs, gs.collectiblesFound)
          : null;
      const promptKey = nearest ? `${nearest.kind}:${nearest.id}` : '';
      if (promptKey !== lastPromptKeyRef.current) {
        lastPromptKeyRef.current = promptKey;
        setPrompt(nearest);
      }

      // Keep NPC preview banner "Mluvit" state in sync with live player distance
      if (npcPreviewIdRef.current) {
        const pNpc = npcs[npcPreviewIdRef.current];
        const inRange =
          Boolean(pNpc) &&
          Math.hypot(playerPosRef.current.x - pNpc.x, playerPosRef.current.y - pNpc.y) <=
            INTERACT_NPC_DIST;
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

      // 2. Animated Labe river + ferry + steamer
      renderer.drawRiver(ctx, md, sim.time);
      sim.drawRiverTraffic(ctx);

      // 3. Click-to-walk ground marker
      if (clickTargetRef.current && gs.phase === 'playing') {
        drawClickTarget(ctx, clickTargetRef.current.pos, sim.time);
      }

      // 4. Expanding bell ripples & summer pollen
      sim.drawRipplesAndPollen(ctx);

      // 5. Ambient cyclists, M131 "Hurvínek" & peacock Ferdinand
      sim.drawVehiclesAndWildlife(ctx);

      // 6. Hidden sparkling collectibles
      for (const col of COLLECTIBLES) {
        if (gs.collectiblesFound.includes(col.id)) continue;
        drawCollectible(
          ctx,
          col,
          sim.time,
          nearest?.kind === 'collectible' && nearest.id === col.id
        );
      }

      // 7. Y-sorted Player & NPCs for natural 2.5D overlap!
      const drawables: { y: number; draw: () => void }[] = [];
      for (const npcId of Object.keys(npcs) as NpcId[]) {
        const np = npcs[npcId];
        const dist = Math.hypot(playerPosRef.current.x - np.x, playerPosRef.current.y - np.y);
        const badge = getNpcQuestBadge(npcId, gs.quests, qGivers);
        drawables.push({
          y: np.y,
          draw: () =>
            drawNpc(
              ctx,
              NPCS[npcId],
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
              sim.time
            ),
        });
      }

      drawables.sort((a, b) => a.y - b.y);
      for (const d of drawables) d.draw();

      // 8. Swaying trees, waving flags, chimney smoke, street signs & atmospheric glaze
      renderer.drawForegroundWorld(ctx, md, gs.timeOfDay, sim.time, safeLeft, safeTop, safeVisW, safeVisH);

      // 9. Speech bubbles crisp above trees & tint (using exact zoomed transform)
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate(vw / 2 - camCenterX * zoom, vh / 2 - camCenterY * zoom);
      ctx.scale(zoom, zoom);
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
  }, [mapData]);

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

    let hitNpc: NpcId | null = null;
    let bestHitDist = Infinity;
    for (const id of Object.keys(npcPositions) as NpcId[]) {
      const np = npcPositions[id];
      const hitDist = Math.hypot(wx - np.x, wy - (np.y - 16));
      if (hitDist <= NPC_TAP_RADIUS && hitDist < bestHitDist) {
        bestHitDist = hitDist;
        hitNpc = id;
      }
    }

    if (hitNpc) {
      const np = npcPositions[hitNpc];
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

    for (const col of COLLECTIBLES) {
      if (gameState.collectiblesFound.includes(col.id)) continue;
      if (Math.hypot(wx - col.pos.x, wy - (col.pos.y - 6)) <= 36) {
        if (
          Math.hypot(playerPosRef.current.x - col.pos.x, playerPosRef.current.y - col.pos.y) <=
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
      `}</style>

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
            transform: 'translate(-50%, -50%)',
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
        const lm = LANDMARKS[npc.landmarkId];
        const qId = findQuestIdForNpc(npcPreviewId, gameState);
        const quest = qId ? QUESTS[qId] : null;
        const qStatus: QuestStatus | null = qId ? (gameState.quests[qId]?.status ?? null) : null;
        const badgeStyle = qStatus ? QUEST_STATUS_BADGES[qStatus] : null;
        const npPos = npcPositions[npcPreviewId];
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
            bottom: 84,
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
          {prompt && (
            <div
              style={{
                position: 'absolute',
                right: 0,
                bottom: 122,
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

          {/* Secondary: Bell Ring button (upper-left arc) */}
          <button
            type="button"
            onPointerDown={stopControlEvent}
            onClick={(e) => {
              e.stopPropagation();
              performBellRing();
            }}
            aria-label="Zazvonit na zvonek"
            style={{
              position: 'absolute',
              right: 64,
              bottom: 66,
              width: 48,
              height: 48,
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 21,
              background: 'rgba(255, 250, 236, 0.8)',
              border: '2px solid rgba(185, 125, 34, 0.45)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              boxShadow: '0 6px 16px rgba(36, 28, 21, 0.2)',
              cursor: 'pointer',
              pointerEvents: 'auto',
              touchAction: 'none',
              padding: 0,
            }}
          >
            🔔
          </button>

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
  npcPositions: Record<NpcId, Vec2>,
  collectiblesFound: CollectibleId[]
): PromptState | null {
  let bestDist = Infinity;
  let best: PromptState | null = null;

  for (const col of COLLECTIBLES) {
    if (collectiblesFound.includes(col.id)) continue;
    const d = Math.hypot(playerPos.x - col.pos.x, playerPos.y - col.pos.y);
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

  for (const id of Object.keys(npcPositions) as NpcId[]) {
    const np = npcPositions[id];
    const d = Math.hypot(playerPos.x - np.x, playerPos.y - np.y);
    if (d <= INTERACT_NPC_DIST && d < bestDist) {
      bestDist = d;
      const npc = NPCS[id];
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

function computeEdgeCompass(
  gs: GameState,
  mapData: WorldMapData,
  npcPositions: Record<NpcId, Vec2>,
  camCenterX: number,
  camCenterY: number,
  viewW: number,
  viewH: number,
  zoom: number,
  isTouchMode: boolean,
  localPinnedNpcId: NpcId | null
): CompassState | null {
  let targetPos: Vec2 | null = null;
  let label = '';
  let icon = '⭐';

  if (localPinnedNpcId && npcPositions[localPinnedNpcId]) {
    const npc = NPCS[localPinnedNpcId];
    targetPos = npcPositions[localPinnedNpcId];
    label = npc.name;
    icon = LANDMARKS[npc.landmarkId].icon;
  } else {
    // Prefer explicit activeQuestId
    const activeQ = gs.activeQuestId ? QUESTS[gs.activeQuestId] : null;
    if (activeQ && gs.quests[activeQ.id]?.status !== 'completed') {
      const st = gs.quests[activeQ.id].status;
      if (st === 'active' && activeQ.targetLandmarkId) {
        const lm = LANDMARKS[activeQ.targetLandmarkId];
        targetPos = mapData.anchors[activeQ.targetLandmarkId].interactPos;
        label = lm.shortName;
        icon = lm.icon;
      } else {
        targetPos = npcPositions[activeQ.giver];
        label = NPCS[activeQ.giver].name;
        icon = LANDMARKS[activeQ.landmarkId].icon;
      }
    } else {
      // Fallback to next ready or available quest giver
      const order = Object.keys(QUESTS) as QuestId[];
      const nextQ =
        order.find((id) => gs.quests[id]?.status === 'ready') ??
        order.find((id) => gs.quests[id]?.status === 'available');
      if (nextQ) {
        const q = QUESTS[nextQ];
        targetPos = npcPositions[q.giver];
        label = NPCS[q.giver].name;
        icon = LANDMARKS[q.landmarkId].icon;
      }
    }
  }

  if (!targetPos) return null;

  // Screen coordinates of target using zoomed viewport bounds (halfW = vw / zoom / 2)
  const halfW = viewW / zoom / 2;
  const halfH = viewH / zoom / 2;
  const relX = targetPos.x - camCenterX;
  const relY = targetPos.y - camCenterY;
  const sx = viewW / 2 + relX * zoom;
  const sy = viewH / 2 + relY * zoom;

  const marginX = isTouchMode ? 68 : 94;
  const marginTop = isTouchMode ? 104 : 88;
  const marginBottom = isTouchMode ? 174 : 104;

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
