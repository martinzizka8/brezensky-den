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

export interface GameCanvasProps {
  mapData: WorldMapData;
  gameState: GameState;
  onPlayerMove: (pos: Vec2, dir: Vec2) => void;
  onInteractNpc: (npcId: NpcId) => void;
  onCollectItem: (collectibleId: CollectibleId) => void;
  onDiscoverLandmark: (landmarkId: LandmarkId) => void;
  onRingBell: (hitNpcIds: NpcId[]) => void;
  onToggleBike: () => void;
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

const INTERACT_NPC_DIST = 96;
const INTERACT_COLLECT_DIST = 72;
const DISCOVER_DIST = 190;
const BELL_RANGE = 215;

export const GameCanvas: React.FC<GameCanvasProps> = ({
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
  const camRef = useRef<Vec2>({
    x: gameState.playerPos.x - 600,
    y: gameState.playerPos.y - 360,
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
  const lastPromptKeyRef = useRef<string>('');
  const lastCompassTimeRef = useRef<number>(0);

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
    camRef.current = {
      x: Math.max(0, Math.min(mapData.width - w, teleportTarget.pos.x - w / 2)),
      y: Math.max(0, Math.min(mapData.height - h, teleportTarget.pos.y - h / 2)),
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

  // Clear keys when paused
  useEffect(() => {
    if (paused) {
      keysRef.current.clear();
      clickTargetRef.current = null;
    }
  }, [paused]);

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
      x: playerPosRef.current.x - viewSizeRef.current.w / 2,
      y: playerPosRef.current.y - viewSizeRef.current.h / 2,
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
        const ks = keysRef.current;
        if (ks.has('arrowleft') || ks.has('a')) vx -= 1;
        if (ks.has('arrowright') || ks.has('d')) vx += 1;
        if (ks.has('arrowup') || ks.has('w')) vy -= 1;
        if (ks.has('arrowdown') || ks.has('s')) vy += 1;

        const speed = gs.onBike ? 330 : 196;

        if (vx !== 0 || vy !== 0) {
          const len = Math.hypot(vx, vy);
          vx /= len;
          vy /= len;
          isMoving = true;
          playerDirRef.current = { x: vx, y: vy };
          playerPosRef.current = resolveMove(
            playerPosRef.current,
            vx * speed * dt,
            vy * speed * dt,
            13,
            md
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
            const moved = resolveMove(prev, nx * step, ny * step, 13, md);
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

      // Smoothly follow player (or gently pan on title screen)
      const { w: vw, h: vh } = viewSizeRef.current;
      let targetCamX = playerPosRef.current.x - vw / 2;
      let targetCamY = playerPosRef.current.y - vh / 2;
      if (gs.phase === 'title') {
        targetCamX = 1360 + Math.sin(sim.time * 0.12) * 320 - vw / 2;
        targetCamY = 930 + Math.cos(sim.time * 0.09) * 140 - vh / 2;
      }

      // Clamp camera nicely to world bounds (center if viewport larger than map)
      const clampAxis = (val: number, maxWorld: number, viewLen: number) => {
        if (viewLen >= maxWorld) return (maxWorld - viewLen) / 2;
        return Math.max(0, Math.min(maxWorld - viewLen, val));
      };
      targetCamX = clampAxis(targetCamX, md.width, vw);
      targetCamY = clampAxis(targetCamY, md.height, vh);

      const lerp = 1 - Math.exp(-dt * 7.5);
      camRef.current.x += (targetCamX - camRef.current.x) * lerp;
      camRef.current.y += (targetCamY - camRef.current.y) * lerp;

      const camX = camRef.current.x;
      const camY = camRef.current.y;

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

      // Edge compass update (~10 Hz)
      if (ts - lastCompassTimeRef.current > 110) {
        lastCompassTimeRef.current = ts;
        if (!isPaused && gs.phase === 'playing') {
          setCompass(computeEdgeCompass(gs, md, npcs, camX, camY, vw, vh));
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
      ctx.translate(-camX, -camY);

      // 1. Static cached cartographic world
      renderer.drawBase(ctx, md, gs.timeOfDay, camX, camY, vw, vh);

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
      renderer.drawForegroundWorld(ctx, md, gs.timeOfDay, sim.time, camX, camY, vw, vh);

      // 9. Speech bubbles crisp above trees & tint
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate(-camX, -camY);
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

  // Pointer click/tap handler on canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (paused || gameState.phase !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const wx = e.clientX - rect.left + camRef.current.x;
    const wy = e.clientY - rect.top + camRef.current.y;

    // Clicking directly on an NPC walks there and auto-talks!
    for (const id of Object.keys(npcPositions) as NpcId[]) {
      const np = npcPositions[id];
      if (Math.hypot(wx - np.x, wy - (np.y - 16)) <= 40) {
        if (Math.hypot(playerPosRef.current.x - np.x, playerPosRef.current.y - np.y) <= INTERACT_NPC_DIST) {
          soundEngine.playClick();
          onInteractNpc(id);
        } else {
          clickTargetRef.current = { pos: { x: np.x, y: np.y + 8 }, autoNpc: id };
        }
        return;
      }
    }

    // Clicking directly on an uncollected collectible walks there and picks it up!
    for (const col of COLLECTIBLES) {
      if (gameState.collectiblesFound.includes(col.id)) continue;
      if (Math.hypot(wx - col.pos.x, wy - (col.pos.y - 6)) <= 34) {
        if (
          Math.hypot(playerPosRef.current.x - col.pos.x, playerPosRef.current.y - col.pos.y) <=
          INTERACT_COLLECT_DIST
        ) {
          soundEngine.playClick();
          onCollectItem(col.id);
        } else {
          clickTargetRef.current = { pos: { ...col.pos }, autoCollect: col.id };
        }
        return;
      }
    }

    // Otherwise walk/ride toward clicked spot
    clickTargetRef.current = { pos: { x: wx, y: wy } };
  };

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
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          cursor: paused ? 'default' : 'pointer',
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
            gap: 6,
            background: 'rgba(255, 250, 236, 0.94)',
            border: '2px solid #c98622',
            borderRadius: 999,
            padding: '5px 11px 5px 8px',
            boxShadow: '0 6px 18px rgba(48, 36, 16, 0.22)',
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
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 20,
              height: 20,
              borderRadius: '50%',
              background: '#f2b830',
              color: '#3a2408',
              fontSize: 12,
              fontWeight: 800,
              transform: `rotate(${(compass.angle * 180) / Math.PI}deg)`,
            }}
          >
            ➤
          </span>
          <span>{compass.icon}</span>
          <span>{compass.label}</span>
          <span style={{ color: '#8a6220', fontSize: 11 }}>{compass.distMeters} m</span>
        </div>
      )}

      {/* Sleek Contextual Interaction Pill */}
      {prompt && !paused && gameState.phase === 'playing' && (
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
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
): CompassState | null {
  let targetPos: Vec2 | null = null;
  let label = '';
  let icon = '⭐';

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

  if (!targetPos) return null;

  // Screen coordinates of target
  const sx = targetPos.x - camX;
  const sy = targetPos.y - camY;
  const marginX = 94;
  const marginTop = 88;
  const marginBottom = 104;

  // Hide compass if target is already comfortably inside viewport
  if (sx >= 56 && sx <= viewW - 56 && sy >= 56 && sy <= viewH - 56) {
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
