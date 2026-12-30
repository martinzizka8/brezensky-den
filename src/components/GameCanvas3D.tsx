import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CollectibleId,
  GameState,
  LandmarkId,
  NpcId,
  QuestId,
  QuestStatus,
  Rect,
  Vec2,
  WorldMapData,
} from '../types/game';
import { COLLECTIBLES, LANDMARKS, NPCS, QUESTS } from '../data/worldContent';
import { soundEngine } from '../audio/soundEngine';
import { getNpcPositions, getNpcQuestBadge } from '../engine/entities';
import { getRealLabeShoreY, Scene3DController } from '../engine/scene3d';
import type { GameCanvasProps } from './GameCanvas';

export interface GameCanvas3DProps extends GameCanvasProps {
  className?: string;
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

interface FloatingNpcOverlay {
  id: NpcId;
  name: string;
  x: number;
  y: number;
  badge: QuestStatus | null;
  showName: boolean;
  bubble: string | null;
  scale: number;
}

const INTERACT_NPC_DIST = 98;
const INTERACT_COLLECT_DIST = 74;
const DISCOVER_DIST = 190;
const BELL_RANGE = 220;

function resolveCircleRect(pos: Vec2, r: number, rect: Rect) {
  const closestX = Math.max(rect.x, Math.min(pos.x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(pos.y, rect.y + rect.h));
  const dx = pos.x - closestX;
  const dy = pos.y - closestY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= r * r) return;

  if (distSq < 0.0001) {
    const dl = Math.abs(pos.x - rect.x);
    const dr = Math.abs(rect.x + rect.w - pos.x);
    const dt = Math.abs(pos.y - rect.y);
    const db = Math.abs(rect.y + rect.h - pos.y);
    const m = Math.min(dl, dr, dt, db);
    if (m === dl) pos.x = rect.x - r;
    else if (m === dr) pos.x = rect.x + rect.w + r;
    else if (m === dt) pos.y = rect.y - r;
    else pos.y = rect.y + rect.h + r;
    return;
  }
  const dist = Math.sqrt(distSq);
  const push = r - dist;
  pos.x += (dx / dist) * push;
  pos.y += (dy / dist) * push;
}

// Smooth sliding collision resolver using REAL diagonal Labe south shoreline
function resolveMove3D(
  from: Vec2,
  dx: number,
  dy: number,
  radius: number,
  mapData: WorldMapData
): Vec2 {
  const next: Vec2 = { x: from.x + dx, y: from.y };
  for (const rect of mapData.colliders) {
    resolveCircleRect(next, radius, rect);
  }
  next.y = from.y + dy;
  for (const rect of mapData.colliders) {
    resolveCircleRect(next, radius, rect);
  }

  const pad = 28;
  next.x = Math.max(pad, Math.min(mapData.width - pad, next.x));
  next.y = Math.max(pad, Math.min(mapData.height - pad, next.y));

  // Enforce real diagonal Labe shoreline, allowing stepping onto the wooden Přívoz pier!
  const d = mapData.ferryDock;
  const onPierX = Math.abs(next.x - d.x) < 16;
  const shoreY = getRealLabeShoreY(mapData, next.x);
  const minY = onPierX ? d.y - 54 : shoreY + 18;
  if (next.y < minY) {
    next.y = minY;
  }

  return next;
}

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

function computeEdgeCompass3D(
  gs: GameState,
  mapData: WorldMapData,
  npcPositions: Record<NpcId, Vec2>,
  scene: Scene3DController,
  viewW: number,
  viewH: number
): CompassState | null {
  let targetPos: Vec2 | null = null;
  let label = '';
  let icon = '⭐';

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

  if (!targetPos) return null;

  const proj = scene.projectToScreen(targetPos.x, 22, targetPos.y);
  const marginX = 94;
  const marginTop = 88;
  const marginBottom = 104;

  if (
    proj.visible &&
    proj.x >= 56 &&
    proj.x <= viewW - 56 &&
    proj.y >= 56 &&
    proj.y <= viewH - 56
  ) {
    return null;
  }

  const cx = viewW / 2;
  const cy = viewH / 2;
  let dx = proj.x - cx;
  let dy = proj.y - cy;
  // Flip screen direction when target is behind camera plane!
  if (!proj.visible || proj.depth > 1) {
    dx = -dx;
    dy = -dy;
  }
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    dy = 1;
  }
  const angle = Math.atan2(dy, dx);

  const maxX = Math.max(40, cx - marginX);
  const maxYTop = Math.max(40, cy - marginTop);
  const maxYBot = Math.max(40, viewH - marginBottom - cy);
  const scaleX = Math.abs(dx) > 0.001 ? maxX / Math.abs(dx) : Infinity;
  const scaleY = dy < 0 ? maxYTop / Math.abs(dy || 0.001) : maxYBot / Math.abs(dy || 0.001);
  const t = Math.min(scaleX, scaleY);

  const px = Math.max(marginX, Math.min(viewW - marginX, cx + dx * t));
  const py = Math.max(marginTop, Math.min(viewH - marginBottom, cy + dy * t));
  const distMeters = Math.max(
    1,
    Math.round(Math.hypot(targetPos.x - gs.playerPos.x, targetPos.y - gs.playerPos.y) / 6)
  );

  return { x: px, y: py, angle, label, icon, distMeters };
}

export const GameCanvas3D: React.FC<GameCanvas3DProps> = ({
  mapData,
  gameState,
  onPlayerMove,
  onInteractNpc,
  onCollectItem,
  onDiscoverLandmark,
  onRingBell,
  onToggleBike,
  paused,
  teleportTarget,
  bellTriggerNonce,
  bubbleEvent,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<Scene3DController | null>(null);

  const npcPositions = useMemo(() => getNpcPositions(mapData), [mapData]);
  const questGivers = useMemo(() => {
    const out = {} as Record<QuestId, NpcId>;
    for (const qId of Object.keys(QUESTS) as QuestId[]) {
      out[qId] = QUESTS[qId].giver;
    }
    return out;
  }, []);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<PromptState | null>(null);
  const [compass, setCompass] = useState<CompassState | null>(null);
  const [npcOverlays, setNpcOverlays] = useState<FloatingNpcOverlay[]>([]);

  const playerPosRef = useRef<Vec2>({ ...gameState.playerPos });
  const playerDirRef = useRef<Vec2>({ ...gameState.playerDir });
  const keysRef = useRef<Set<string>>(new Set());
  const clickTargetRef = useRef<{
    pos: Vec2;
    autoNpc?: NpcId;
    autoCollect?: CollectibleId;
  } | null>(null);
  const orbitDragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const bubblesRef = useRef<Map<NpcId, { text: string; until: number }>>(new Map());
  const stepAccumRef = useRef(0);
  const lastReportRef = useRef<{ pos: Vec2; time: number }>({
    pos: { ...gameState.playerPos },
    time: 0,
  });
  const discoveredRef = useRef<Set<LandmarkId>>(new Set(gameState.discoveredLandmarks));
  const lastTeleportNonceRef = useRef<number | null>(null);
  const lastBellNonceRef = useRef<number | null>(null);
  const lastBubbleNonceRef = useRef<number | null>(null);
  const lastPromptKeyRef = useRef<string>('');
  const lastOverlayTimeRef = useRef<number>(0);
  const hadOverlaysRef = useRef<boolean>(false);
  const viewSizeRef = useRef<{ w: number; h: number }>({ w: 1280, h: 720 });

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
  };

  useEffect(() => {
    discoveredRef.current = new Set(gameState.discoveredLandmarks);
  }, [gameState.discoveredLandmarks]);

  useEffect(() => {
    const dist = Math.hypot(
      gameState.playerPos.x - playerPosRef.current.x,
      gameState.playerPos.y - playerPosRef.current.y
    );
    if (dist > 140) {
      playerPosRef.current = { ...gameState.playerPos };
      playerDirRef.current = { ...gameState.playerDir };
      clickTargetRef.current = null;
      sceneRef.current?.setClickTarget(null);
      sceneRef.current?.snapCameraTo(gameState.playerPos);
    }
  }, [gameState.playerPos, gameState.playerDir, gameState.phase]);

  const performBellRing = () => {
    const p = playerPosRef.current;
    const { npcPositions: npcs, onRingBell: cb } = propsRef.current;
    soundEngine.playBell();
    sceneRef.current?.triggerBellRipple(p.x, p.y);

    const now = performance.now();
    const hitNpcIds: NpcId[] = [];
    for (const id of Object.keys(npcs) as NpcId[]) {
      const np = npcs[id];
      if (Math.hypot(np.x - p.x, np.y - p.y) <= BELL_RANGE) {
        hitNpcIds.push(id);
        const lines = NPCS[id].bellReactions;
        if (lines && lines.length > 0) {
          const line = lines[Math.floor(Math.random() * lines.length)];
          bubblesRef.current.set(id, { text: line, until: now + 3500 });
        }
      }
    }
    cb(hitNpcIds);
  };

  useEffect(() => {
    if (!teleportTarget || teleportTarget.nonce === lastTeleportNonceRef.current) return;
    lastTeleportNonceRef.current = teleportTarget.nonce;
    playerPosRef.current = { ...teleportTarget.pos };
    clickTargetRef.current = null;
    sceneRef.current?.setClickTarget(null);
    sceneRef.current?.snapCameraTo(teleportTarget.pos);
    propsRef.current.onPlayerMove({ ...playerPosRef.current }, { ...playerDirRef.current });
  }, [teleportTarget]);

  useEffect(() => {
    if (bellTriggerNonce == null || bellTriggerNonce === lastBellNonceRef.current) return;
    const isInitialMount = lastBellNonceRef.current === null;
    lastBellNonceRef.current = bellTriggerNonce;
    if (!isInitialMount && bellTriggerNonce > 0) {
      performBellRing();
    }
  }, [bellTriggerNonce]);

  useEffect(() => {
    if (!bubbleEvent || bubbleEvent.nonce === lastBubbleNonceRef.current) return;
    lastBubbleNonceRef.current = bubbleEvent.nonce;
    bubblesRef.current.set(bubbleEvent.npcId, {
      text: bubbleEvent.text,
      until: performance.now() + 4200,
    });
  }, [bubbleEvent]);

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

  // Keyboard controls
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
        sceneRef.current?.setClickTarget(null);
        return;
      }

      if (k === 'q' || k === 'r') {
        keysRef.current.add(k);
        return;
      }

      if (e.repeat) return;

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
      orbitDragRef.current.active = false;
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

  useEffect(() => {
    if (paused) {
      keysRef.current.clear();
      clickTargetRef.current = null;
      orbitDragRef.current.active = false;
      sceneRef.current?.setClickTarget(null);
    }
  }, [paused]);

  // Main Three.js lifecycle & 60fps simulation loop
  useEffect(() => {
    const mount = mountRef.current;
    const container = containerRef.current;
    if (!mount || !container) return;

    let ctrl: Scene3DController;
    try {
      ctrl = new Scene3DController(
        mount,
        propsRef.current.mapData,
        propsRef.current.gameState.heroId,
        propsRef.current.gameState.timeOfDay
      );
      sceneRef.current = ctrl;
    } catch (err) {
      console.error('WebGL initialization failed:', err);
      setWebglError('3D režim se nepodařilo spustit (WebGL není dostupné). Přepni prosím na 2D pohled.');
      return;
    }

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      viewSizeRef.current = { w, h };
      ctrl.resize(w, h);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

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

      // Q / R camera orbit
      if (!isPaused && gs.phase === 'playing') {
        const ks = keysRef.current;
        if (ks.has('q')) ctrl.orbitBy(-dt * 1.9, 0);
        if (ks.has('r')) ctrl.orbitBy(dt * 1.9, 0);
      }

      // Movement relative to camera's current yaw!
      let isMoving = false;
      if (!isPaused && gs.phase === 'playing') {
        let inRight = 0;
        let inFwd = 0;
        const ks = keysRef.current;
        if (ks.has('arrowleft') || ks.has('a')) inRight -= 1;
        if (ks.has('arrowright') || ks.has('d')) inRight += 1;
        if (ks.has('arrowup') || ks.has('w')) inFwd += 1;
        if (ks.has('arrowdown') || ks.has('s')) inFwd -= 1;

        const speed = gs.onBike ? 330 : 196;

        if (inRight !== 0 || inFwd !== 0) {
          const yaw = ctrl.getCameraYaw();
          const fwdX = -Math.sin(yaw);
          const fwdZ = -Math.cos(yaw);
          const rightX = Math.cos(yaw);
          const rightZ = -Math.sin(yaw);
          let vx = fwdX * inFwd + rightX * inRight;
          let vz = fwdZ * inFwd + rightZ * inRight;
          const len = Math.hypot(vx, vz) || 1;
          vx /= len;
          vz /= len;
          isMoving = true;
          playerDirRef.current = { x: vx, y: vz };
          playerPosRef.current = resolveMove3D(
            playerPosRef.current,
            vx * speed * dt,
            vz * speed * dt,
            13,
            md
          );
        } else if (clickTargetRef.current) {
          const ct = clickTargetRef.current;
          const dx = ct.pos.x - playerPosRef.current.x;
          const dy = ct.pos.y - playerPosRef.current.y;
          const dist = Math.hypot(dx, dy);

          const stopDist = ct.autoNpc ? 68 : ct.autoCollect ? 34 : 12;
          if (dist <= stopDist) {
            const autoNpc = ct.autoNpc;
            const autoCollect = ct.autoCollect;
            clickTargetRef.current = null;
            ctrl.setClickTarget(null);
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
            const moved = resolveMove3D(prev, nx * step, ny * step, 13, md);
            if (Math.hypot(moved.x - prev.x, moved.y - prev.y) < step * 0.12 && dist > 18) {
              clickTargetRef.current = null;
              ctrl.setClickTarget(null);
            }
            playerPosRef.current = moved;
          }
        }

        if (isMoving && !gs.onBike) {
          stepAccumRef.current += dt;
          if (stepAccumRef.current >= 0.32) {
            stepAccumRef.current = 0;
            soundEngine.playStep();
          }
        } else {
          stepAccumRef.current = 0.2;
        }

        // Auto-discover landmarks
        for (const lmId of Object.keys(md.anchors) as LandmarkId[]) {
          if (discoveredRef.current.has(lmId)) continue;
          const ap = md.anchors[lmId].pos;
          if (
            Math.hypot(playerPosRef.current.x - ap.x, playerPosRef.current.y - ap.y) <=
            DISCOVER_DIST
          ) {
            discoveredRef.current.add(lmId);
            emitDiscover(lmId);
          }
        }

        // Throttled onPlayerMove (~10 Hz or > 4 px)
        const dMoved = Math.hypot(
          playerPosRef.current.x - lastReportRef.current.pos.x,
          playerPosRef.current.y - lastReportRef.current.pos.y
        );
        if (dMoved > 4 && ts - lastReportRef.current.time > 95) {
          lastReportRef.current = { pos: { ...playerPosRef.current }, time: ts };
          emitMove({ ...playerPosRef.current }, { ...playerDirRef.current });
        }
      }

      // Render 3D scene
      ctrl.update(dt, {
        timeOfDay: gs.timeOfDay,
        heroId: gs.heroId,
        playerPos: playerPosRef.current,
        playerDir: playerDirRef.current,
        isMoving,
        onBike: gs.onBike,
        npcPositions: npcs,
        collectiblesFound: gs.collectiblesFound,
        isTitle: gs.phase === 'title',
      });

      // Update React overlays cleanly (~20 Hz for smooth projected NPC labels & compass)
      if (gs.phase === 'playing' && !isPaused && ts - lastOverlayTimeRef.current > 45) {
        lastOverlayTimeRef.current = ts;
        const { w: vw, h: vh } = viewSizeRef.current;

        const nearest = findNearestInteractable(
          playerPosRef.current,
          npcs,
          gs.collectiblesFound
        );
        const key = nearest ? `${nearest.kind}:${nearest.id}` : '';
        if (key !== lastPromptKeyRef.current) {
          lastPromptKeyRef.current = key;
          setPrompt(nearest);
        }

        setCompass(computeEdgeCompass3D(gs, md, npcs, ctrl, vw, vh));

        const overlays: FloatingNpcOverlay[] = [];
        for (const id of Object.keys(npcs) as NpcId[]) {
          const np = npcs[id];
          const dist = Math.hypot(np.x - playerPosRef.current.x, np.y - playerPosRef.current.y);
          const bub = bubblesRef.current.get(id);
          const activeBubble = bub && bub.until > ts ? bub.text : null;
          if (bub && bub.until <= ts) {
            bubblesRef.current.delete(id);
          }

          const badge = getNpcQuestBadge(id, gs.quests, qGivers);
          if (dist > 780 && !activeBubble && badge !== 'ready' && badge !== 'available') {
            continue;
          }
          const proj = ctrl.projectToScreen(np.x, 34, np.y);
          if (!proj.visible || proj.x < -80 || proj.x > vw + 80 || proj.y < -60 || proj.y > vh + 40) {
            continue;
          }
          const scale = Math.max(0.75, Math.min(1.05, 1.08 - dist / 1400));
          overlays.push({
            id,
            name: NPCS[id].name,
            x: proj.x,
            y: proj.y,
            badge,
            showName: dist < 440 || Boolean(activeBubble),
            bubble: activeBubble,
            scale,
          });
        }
        hadOverlaysRef.current = overlays.length > 0;
        setNpcOverlays(overlays);
      } else if (gs.phase !== 'playing' && hadOverlaysRef.current) {
        hadOverlaysRef.current = false;
        setNpcOverlays([]);
        setCompass(null);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      ctrl.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Mouse handlers: left-click walk/interact, right/middle drag orbit, wheel zoom
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (paused || gameState.phase !== 'playing') return;
    if (e.button === 2 || e.button === 1) {
      e.preventDefault();
      orbitDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0 || !sceneRef.current) return;

    const hit = sceneRef.current.raycastGround(e.clientX, e.clientY);
    if (!hit) return;

    // Check if player clicked near an NPC or collectible
    const npcs = propsRef.current.npcPositions;
    for (const id of Object.keys(npcs) as NpcId[]) {
      const np = npcs[id];
      if (Math.hypot(hit.x - np.x, hit.y - np.y) <= 46) {
        clickTargetRef.current = { pos: { ...np }, autoNpc: id };
        sceneRef.current.setClickTarget(np);
        return;
      }
    }
    for (const col of COLLECTIBLES) {
      if (propsRef.current.gameState.collectiblesFound.includes(col.id)) continue;
      if (Math.hypot(hit.x - col.pos.x, hit.y - col.pos.y) <= 40) {
        clickTargetRef.current = { pos: { ...col.pos }, autoCollect: col.id };
        sceneRef.current.setClickTarget(col.pos);
        return;
      }
    }

    const clamped: Vec2 = {
      x: Math.max(28, Math.min(mapData.width - 28, hit.x)),
      y: Math.max(28, Math.min(mapData.height - 28, hit.y)),
    };
    clickTargetRef.current = { pos: clamped };
    sceneRef.current.setClickTarget(clamped);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!orbitDragRef.current.active || !sceneRef.current) return;
    const dx = e.clientX - orbitDragRef.current.lastX;
    const dy = e.clientY - orbitDragRef.current.lastY;
    orbitDragRef.current.lastX = e.clientX;
    orbitDragRef.current.lastY = e.clientY;
    sceneRef.current.orbitBy(-dx * 0.007, dy * 0.005);
  };

  const handlePointerUp = () => {
    orbitDragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (paused || !sceneRef.current) return;
    sceneRef.current.zoomBy(e.deltaY * 0.25);
  };

  if (webglError) {
    return (
      <div
        className={className}
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#e9f2e1',
          color: '#2d2418',
          fontFamily: '"Plus Jakarta Sans", sans-serif',
          padding: 24,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            maxWidth: 420,
            padding: 24,
            borderRadius: 16,
            background: '#fffaf0',
            border: '2px solid #b97d22',
            boxShadow: '0 10px 30px rgba(42,32,16,0.16)',
          }}
        >
          <div style={{ fontSize: 32, marginBottom: 8 }}>🗺️</div>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>
            3D pohled není k dispozici
          </div>
          <div style={{ fontSize: 13.5, opacity: 0.85 }}>{webglError}</div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={className}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={(e) => e.preventDefault()}
      onWheel={handleWheel}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        userSelect: 'none',
        touchAction: 'none',
      }}
    >
      {/* WebGL Canvas mount */}
      <div
        ref={mountRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />

      {/* Projected 3D NPC nameplates, quest badges & speech bubbles */}
      {gameState.phase === 'playing' && !paused && (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 5 }}>
          {npcOverlays.map((ov) => (
            <div
              key={ov.id}
              style={{
                position: 'absolute',
                left: ov.x,
                top: ov.y,
                transform: `translate(-50%, -100%) scale(${ov.scale})`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
              }}
            >
              {ov.bubble && (
                <div
                  style={{
                    maxWidth: 210,
                    padding: '6px 10px',
                    borderRadius: 12,
                    background: 'rgba(255, 252, 240, 0.97)',
                    border: '1.5px solid #b97d22',
                    boxShadow: '0 4px 12px rgba(32, 24, 12, 0.22)',
                    color: '#2d2418',
                    fontFamily: '"Plus Jakarta Sans", sans-serif',
                    fontSize: 12,
                    fontWeight: 600,
                    lineHeight: 1.3,
                    textAlign: 'center',
                  }}
                >
                  {ov.bubble}
                </div>
              )}
              {ov.badge && (
                <div
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 999,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: '"Plus Jakarta Sans", sans-serif',
                    fontSize: 13,
                    fontWeight: 800,
                    color: ov.badge === 'available' || ov.badge === 'ready' ? '#2d1c04' : '#ffffff',
                    background:
                      ov.badge === 'ready'
                        ? '#22c55e'
                        : ov.badge === 'available'
                          ? '#f5b82e'
                          : ov.badge === 'active'
                            ? '#0284c7'
                            : '#64748b',
                    border: '2px solid #fffdf4',
                    boxShadow: '0 3px 10px rgba(0,0,0,0.28)',
                  }}
                >
                  {ov.badge === 'available'
                    ? '!'
                    : ov.badge === 'ready'
                      ? '?'
                      : ov.badge === 'completed'
                        ? '✓'
                        : '•'}
                </div>
              )}
              {ov.showName && (
                <div
                  style={{
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'rgba(42, 32, 18, 0.78)',
                    color: '#fffaf0',
                    fontFamily: '"Plus Jakarta Sans", sans-serif',
                    fontSize: 11.5,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.22)',
                  }}
                >
                  {ov.name}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Edge quest compass pointer */}
      {compass && gameState.phase === 'playing' && !paused && (
        <div
          style={{
            position: 'absolute',
            left: compass.x,
            top: compass.y,
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '5px 10px',
            borderRadius: 999,
            background: 'rgba(255, 250, 236, 0.94)',
            border: '2px solid #d49631',
            boxShadow: '0 6px 18px rgba(42, 32, 16, 0.25)',
            color: '#2d2418',
            fontFamily: '"Plus Jakarta Sans", sans-serif',
            fontSize: 12,
            fontWeight: 700,
            zIndex: 8,
            whiteSpace: 'nowrap',
          }}
        >
          <span
            style={{
              display: 'inline-block',
              transform: `rotate(${compass.angle}rad)`,
              color: '#c2593f',
              fontSize: 14,
              lineHeight: 1,
            }}
          >
            ➤
          </span>
          <span>{compass.icon}</span>
          <span>{compass.label}</span>
          <span style={{ color: '#786244', fontWeight: 600 }}>{compass.distMeters} m</span>
        </div>
      )}

      {/* Contextual bottom [E] interaction pill */}
      {prompt && gameState.phase === 'playing' && !paused && (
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
    </div>
  );
};

export default GameCanvas3D;
