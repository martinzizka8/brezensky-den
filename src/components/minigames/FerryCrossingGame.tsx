import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface FerryCrossingGameProps {
  onWin: (zeroSplash?: boolean) => void;
  onCancel: () => void;
}

interface RiverObstacle {
  x: number;
  y: number;
  lane: number;
  w: number;
  h: number;
  speed: number;
  kind: 'log' | 'buoy' | 'barge';
  bobPhase: number;
}

const W = 520;
const H = 380;
const BANK_H = 36;
const START_Y = H - BANK_H - 22;
const FINISH_Y = BANK_H + 18;
const MIN_X = 42;
const MAX_X = W - 42;
const MAX_Y = H - BANK_H - 18;
const MIN_Y = BANK_H + 14;
const LANE_YS = [96, 158, 220, 282];
const LANE_SPEEDS = [98, 128, 76, 114];
const KNOCKBACK_PX = 34;

export const FerryCrossingGame: React.FC<FerryCrossingGameProps> = ({ onWin, onCancel }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boatPosRef = useRef({ x: W / 2, y: START_Y });
  const keysRef = useRef({ up: false, down: false, left: false, right: false });
  const dragTargetRef = useRef<{ x: number; y: number } | null>(null);
  const wonRef = useRef(false);
  const winTimerRef = useRef<number | null>(null);

  const [progress, setProgress] = useState(0);
  const [hits, setHits] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won'>('playing');
  const [tip, setTip] = useState(
    'Plujete NAPŘÍČ proudem Labe z Velkého Března do Povrlů! Ovládání: šipky / WASD, tah myší či prstem nebo tlačítka dole.',
  );

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        keysRef.current.up = true;
      }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        keysRef.current.down = true;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        keysRef.current.left = true;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        keysRef.current.right = true;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.down = false;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let lastTs = performance.now();
    let invuln = 0;
    let localHits = 0;
    let currentOffset = 0;
    let time = 0;
    let lastPct = -1;
    let bargeCooldown = 3.2;
    const laneTimers = [0.2, 0.85, 0.5, 1.1];

    const obstacles: RiverObstacle[] = [
      { x: 110, y: LANE_YS[0], lane: 0, w: 62, h: 18, speed: LANE_SPEEDS[0], kind: 'log', bobPhase: 0.4 },
      { x: 350, y: LANE_YS[1], lane: 1, w: 28, h: 28, speed: LANE_SPEEDS[1], kind: 'buoy', bobPhase: 1.7 },
      { x: 190, y: LANE_YS[2], lane: 2, w: 108, h: 30, speed: LANE_SPEEDS[2], kind: 'barge', bobPhase: 2.5 },
      { x: 400, y: LANE_YS[3], lane: 3, w: 58, h: 18, speed: LANE_SPEEDS[3], kind: 'log', bobPhase: 0.9 },
    ];

    const spawnInLane = (lane: number) => {
      const canSpawnBarge = lane === 2 && bargeCooldown <= 0;
      const roll = Math.random();
      let kind: RiverObstacle['kind'] = 'log';
      if (canSpawnBarge && roll < 0.45) {
        kind = 'barge';
        bargeCooldown = 5.5 + Math.random() * 2.5;
      } else if (roll < 0.34) {
        kind = 'buoy';
      }

      const w =
        kind === 'barge'
          ? 104 + Math.random() * 18
          : kind === 'log'
            ? 48 + Math.random() * 26
            : 28;
      const h = kind === 'barge' ? 30 : kind === 'buoy' ? 28 : 18;
      const speedJitter = (Math.random() - 0.5) * 14;
      const speed =
        kind === 'barge'
          ? Math.max(58, LANE_SPEEDS[lane] - 10 + speedJitter * 0.5)
          : Math.max(76, LANE_SPEEDS[lane] + speedJitter);

      // Keep clear spacing behind the newest obstacle in the same lane
      const nearestLeft = obstacles
        .filter((o) => o.lane === lane)
        .reduce((minX, o) => Math.min(minX, o.x - o.w / 2), W + 200);
      if (nearestLeft < 70) {
        laneTimers[lane] = 0.65;
        return;
      }

      obstacles.push({
        x: -w / 2 - 20,
        y: LANE_YS[lane],
        lane,
        w,
        h,
        speed,
        kind,
        bobPhase: Math.random() * Math.PI * 2,
      });

      laneTimers[lane] =
        kind === 'barge'
          ? 2.8 + Math.random() * 1.1
          : 1.9 + Math.random() * 1.2;
    };

    const drawPier = (cx: number, yStart: number, height: number, isTop: boolean) => {
      const pierW = 104;
      const x = cx - pierW / 2;
      // Pilings
      ctx.fillStyle = '#4e331c';
      for (const px of [x + 8, cx - 28, cx + 28, x + pierW - 8]) {
        ctx.beginPath();
        ctx.arc(px, isTop ? yStart + height - 2 : yStart + 2, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Deck
      ctx.fillStyle = '#8b5e34';
      ctx.fillRect(x, yStart, pierW, height);
      ctx.strokeStyle = '#5c3c1e';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, yStart, pierW, height);
      // Planks
      ctx.strokeStyle = 'rgba(255, 240, 214, 0.25)';
      ctx.lineWidth = 1.5;
      for (let px = x + 12; px < x + pierW; px += 12) {
        ctx.beginPath();
        ctx.moveTo(px, yStart + 2);
        ctx.lineTo(px, yStart + height - 2);
        ctx.stroke();
      }
    };

    const drawPylon = (cx: number, cy: number, isTop: boolean) => {
      // Concrete base
      ctx.fillStyle = '#6f7378';
      ctx.fillRect(cx - 12, cy - 8, 24, 16);
      ctx.strokeStyle = '#3b4046';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 12, cy - 8, 24, 16);
      // Steel truss frame
      ctx.fillStyle = '#d1d5db';
      ctx.fillRect(cx - 6, isTop ? cy - 22 : cy - 10, 12, 32);
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(cx - 6, isTop ? cy - 22 : cy - 10, 12, 32);
      // Cross-bracing
      ctx.beginPath();
      const topY = isTop ? cy - 20 : cy - 8;
      ctx.moveTo(cx - 6, topY);
      ctx.lineTo(cx + 6, topY + 14);
      ctx.moveTo(cx + 6, topY);
      ctx.lineTo(cx - 6, topY + 14);
      ctx.stroke();
      // Pulley cap
      ctx.fillStyle = '#b5452e';
      ctx.beginPath();
      ctx.arc(cx, isTop ? cy + 8 : cy - 8, 5, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawObstacle = (item: RiverObstacle) => {
      const bob = Math.sin(time * 3.4 + item.bobPhase) * 1.8;
      const y = item.y + bob;

      // Water ripple shadow
      ctx.fillStyle = 'rgba(18, 58, 82, 0.28)';
      ctx.beginPath();
      ctx.ellipse(item.x, y + item.h * 0.42, item.w * 0.48, item.h * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();

      if (item.kind === 'log') {
        // Wake behind drifting log (left side)
        ctx.strokeStyle = 'rgba(225, 246, 255, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(item.x - item.w / 2 - 4, y - 5);
        ctx.lineTo(item.x - item.w / 2 - 14, y - 8);
        ctx.moveTo(item.x - item.w / 2 - 4, y + 5);
        ctx.lineTo(item.x - item.w / 2 - 14, y + 8);
        ctx.stroke();

        ctx.fillStyle = '#6f4727';
        ctx.beginPath();
        ctx.roundRect(item.x - item.w / 2, y - 9, item.w, 18, 7);
        ctx.fill();
        ctx.fillStyle = '#9b6f47';
        ctx.fillRect(item.x - item.w / 2 + 6, y - 5, item.w - 14, 4);
        // Cut wood ring on right end
        ctx.fillStyle = '#d9b98b';
        ctx.beginPath();
        ctx.ellipse(item.x + item.w / 2 - 3, y, 3.5, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.kind === 'buoy') {
        ctx.strokeStyle = 'rgba(225, 246, 255, 0.5)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(item.x, y, 16, 0.2, Math.PI - 0.2);
        ctx.stroke();

        ctx.fillStyle = '#c84b31';
        ctx.beginPath();
        ctx.arc(item.x, y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fffdf7';
        ctx.beginPath();
        ctx.arc(item.x, y, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c84b31';
        ctx.beginPath();
        ctx.arc(item.x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Blue-white river barge sailing left -> right
        const left = item.x - item.w / 2;
        const top = y - item.h / 2;
        // Stern wake (left)
        ctx.fillStyle = 'rgba(235, 249, 255, 0.42)';
        ctx.beginPath();
        ctx.moveTo(left, y - 8);
        ctx.lineTo(left - 24, y - 14);
        ctx.lineTo(left - 20, y);
        ctx.lineTo(left - 24, y + 14);
        ctx.lineTo(left, y + 8);
        ctx.closePath();
        ctx.fill();

        // Hull
        ctx.fillStyle = '#1d4f7c';
        ctx.strokeStyle = '#0f2d4a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(left, top + 2);
        ctx.lineTo(left + item.w - 16, top);
        ctx.lineTo(left + item.w, y);
        ctx.lineTo(left + item.w - 16, top + item.h);
        ctx.lineTo(left, top + item.h - 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // White trim stripe
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(left + 6, top + 5, item.w - 24, item.h - 10);

        // Cargo bay
        ctx.fillStyle = '#3b82b6';
        ctx.fillRect(left + 26, top + 7, item.w - 48, item.h - 14);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(left + 44, top + 7);
        ctx.lineTo(left + 44, top + item.h - 7);
        ctx.moveTo(left + 62, top + 7);
        ctx.lineTo(left + 62, top + item.h - 7);
        ctx.stroke();

        // Small wheelhouse at stern
        ctx.fillStyle = '#fffdf7';
        ctx.fillRect(left + 6, top + 6, 16, item.h - 12);
        ctx.fillStyle = '#1e3a5f';
        ctx.fillRect(left + 16, top + 9, 4, item.h - 18);
      }
    };

    const loop = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      time += dt;
      currentOffset += dt * 58;

      if (!wonRef.current) {
        let vx = 0;
        let vy = 0;
        const speedX = 195;
        const speedY = 175;

        if (keysRef.current.left) vx -= speedX;
        if (keysRef.current.right) vx += speedX;
        if (keysRef.current.up) vy -= speedY;
        if (keysRef.current.down) vy += speedY;

        if (dragTargetRef.current && vx === 0 && vy === 0) {
          const dx = dragTargetRef.current.x - boatPosRef.current.x;
          const dy = dragTargetRef.current.y - boatPosRef.current.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 4) {
            const dragSpeed = Math.min(235, dist * 7);
            vx = (dx / dist) * dragSpeed;
            vy = (dy / dist) * dragSpeed;
          }
        }

        // Gentle real-life current nudge left -> right when not strongly holding left
        const driftX = 18;
        boatPosRef.current.x += (vx + driftX) * dt;
        boatPosRef.current.y += vy * dt;
        boatPosRef.current.x = Math.max(MIN_X, Math.min(MAX_X, boatPosRef.current.x));
        boatPosRef.current.y = Math.max(MIN_Y, Math.min(MAX_Y, boatPosRef.current.y));

        if (invuln > 0) invuln -= dt;
        if (bargeCooldown > 0) bargeCooldown -= dt;

        for (let lane = 0; lane < LANE_YS.length; lane += 1) {
          laneTimers[lane] -= dt;
          if (laneTimers[lane] <= 0) {
            spawnInLane(lane);
          }
        }

        for (let i = obstacles.length - 1; i >= 0; i -= 1) {
          obstacles[i].x += obstacles[i].speed * dt;
          if (obstacles[i].x - obstacles[i].w / 2 > W + 50) {
            obstacles.splice(i, 1);
          }
        }

        // Check collisions with ferry hull (~36x42)
        const bx = boatPosRef.current.x;
        const by = boatPosRef.current.y;
        if (invuln <= 0) {
          for (const item of obstacles) {
            const dx = Math.abs(item.x - bx);
            const dy = Math.abs(item.y - by);
            const hitX = item.w * 0.44 + 17;
            const hitY = item.h * 0.44 + 17;
            if (dx < hitX && dy < hitY) {
              invuln = 1.05;
              localHits += 1;
              setHits(localHits);
              boatPosRef.current.y = Math.min(MAX_Y, boatPosRef.current.y + KNOCKBACK_PX);
              soundEngine.playSplash();
              setTip(
                item.kind === 'barge'
                  ? 'Šplouch! Vlna od nákladní lodi vás lehce postrčila zpátky — naberte kurz na Povrly!'
                  : 'Šplouch! Jen malé ťuknutí do přídě — jedeme dál přes Labe!',
              );
              break;
            }
          }
        }

        const pct = Math.max(
          0,
          Math.min(100, ((START_Y - boatPosRef.current.y) / (START_Y - FINISH_Y)) * 100),
        );
        const roundedPct = Math.round(pct);
        if (roundedPct !== lastPct) {
          lastPct = roundedPct;
          setProgress(pct);
        }

        if (boatPosRef.current.y <= FINISH_Y) {
          wonRef.current = true;
          dragTargetRef.current = null;
          setProgress(100);
          setStatus('won');
          setTip('Přistáváme v Povrlech! Převozník Tomáš mává z mola a termoska je v suchu.');
          soundEngine.playQuestDone();
          const zeroSplash = localHits === 0;
          winTimerRef.current = window.setTimeout(() => onWin(zeroSplash), 900);
        }
      } else {
        // Gentle glide to center of Povrly pier during celebration
        boatPosRef.current.x += (W / 2 - boatPosRef.current.x) * Math.min(1, dt * 6);
        boatPosRef.current.y += (FINISH_Y + 4 - boatPosRef.current.y) * Math.min(1, dt * 6);
      }

      // Draw river water
      const waterGrad = ctx.createLinearGradient(0, BANK_H, 0, H - BANK_H);
      waterGrad.addColorStop(0, '#2a769c');
      waterGrad.addColorStop(0.5, '#3489b2');
      waterGrad.addColorStop(1, '#2b7aa1');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, BANK_H, W, H - BANK_H * 2);

      // Subtle horizontal lane dividers
      ctx.strokeStyle = 'rgba(220, 245, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([10, 12]);
      for (const laneY of [127, 189, 251]) {
        ctx.beginPath();
        ctx.moveTo(0, laneY);
        ctx.lineTo(W, laneY);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Animated horizontal currents flowing left -> right
      ctx.strokeStyle = 'rgba(225, 247, 255, 0.25)';
      ctx.lineWidth = 2.4;
      for (let row = 0; row < 4; row += 1) {
        const y = LANE_YS[row];
        const rowSpeedMult = 0.8 + (LANE_SPEEDS[row] - 75) / 100;
        const start = ((currentOffset * rowSpeedMult + row * 48) % 130) - 130;
        for (let x = start; x < W + 130; x += 130) {
          ctx.beginPath();
          ctx.moveTo(x, y - 4);
          ctx.quadraticCurveTo(x + 28, y - 9, x + 56, y - 4);
          ctx.stroke();
          // Tiny flow chevron pointing right
          ctx.beginPath();
          ctx.moveTo(x + 76, y + 6);
          ctx.lineTo(x + 83, y + 9);
          ctx.lineTo(x + 76, y + 12);
          ctx.stroke();
        }
      }

      // Top bank: POVRLY / NEŠTĚDICE
      ctx.fillStyle = '#6da36a';
      ctx.fillRect(0, 0, W, BANK_H);
      ctx.fillStyle = '#e7d5af';
      ctx.fillRect(0, BANK_H - 6, W, 6);
      // Destination grass tufts
      ctx.fillStyle = '#5a8f58';
      ctx.beginPath();
      ctx.arc(62, 16, 11, 0, Math.PI * 2);
      ctx.arc(92, 14, 9, 0, Math.PI * 2);
      ctx.arc(430, 15, 11, 0, Math.PI * 2);
      ctx.arc(462, 17, 9, 0, Math.PI * 2);
      ctx.fill();

      // Bottom bank: VELKÉ BŘEZNO
      ctx.fillStyle = '#73ab70';
      ctx.fillRect(0, H - BANK_H, W, BANK_H);
      ctx.fillStyle = '#e7d5af';
      ctx.fillRect(0, H - BANK_H, W, 6);
      ctx.fillStyle = '#5a8f58';
      ctx.beginPath();
      ctx.arc(54, H - 15, 11, 0, Math.PI * 2);
      ctx.arc(82, H - 13, 9, 0, Math.PI * 2);
      ctx.arc(440, H - 15, 12, 0, Math.PI * 2);
      ctx.arc(470, H - 14, 9, 0, Math.PI * 2);
      ctx.fill();

      // Destination & Start Wooden Piers
      drawPier(W / 2, BANK_H - 8, 22, true);
      drawPier(W / 2, H - BANK_H - 14, 22, false);

      // Bank labels
      ctx.fillStyle = '#fdf8ee';
      ctx.font = '800 12px Plus Jakarta Sans, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('POVRLY / NEŠTĚDICE', W / 2, 18);
      ctx.fillText('VELKÉ BŘEZNO', W / 2, H - 11);
      // Small current direction pill
      ctx.fillStyle = 'rgba(20, 62, 92, 0.5)';
      ctx.beginPath();
      ctx.roundRect(12, BANK_H + 8, 98, 20, 10);
      ctx.fill();
      ctx.fillStyle = '#e6f6ff';
      ctx.font = '700 10.5px Plus Jakarta Sans, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('proud Labe →', 22, BANK_H + 22);

      // Iconic vertical steel ferry cable (upoutané lano) from pylon to pylon
      const cableX = W / 2;
      const bx = boatPosRef.current.x;
      const by = boatPosRef.current.y;

      // Cable shadow on water
      ctx.strokeStyle = 'rgba(15, 45, 70, 0.28)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cableX + 3, BANK_H - 2);
      ctx.lineTo(cableX + 3, H - BANK_H + 2);
      ctx.stroke();

      // Obstacles (drawn under the overhead steel cable!)
      for (const item of obstacles) {
        drawObstacle(item);
      }

      // Main overhead steel guide cable
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cableX, 24);
      ctx.lineTo(cableX, H - 24);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cableX - 0.8, 24);
      ctx.lineTo(cableX - 0.8, H - 24);
      ctx.stroke();

      // Tether line from sliding trolley on main cable to the ferry bow
      const pulleyY = Math.max(BANK_H + 6, by - 30);
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cableX, pulleyY);
      ctx.lineTo(bx, by - 16);
      ctx.stroke();
      // Pulley carriage on cable
      ctx.fillStyle = '#b5452e';
      ctx.beginPath();
      ctx.arc(cableX, pulleyY, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Ferry Pylons on both banks
      drawPylon(cableX, 20, true);
      drawPylon(cableX, H - 20, false);

      // Ferry boat (pointing north across Labe, slightly angled into the current)
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(-0.14);
      if (invuln > 0 && Math.floor(invuln * 11) % 2 === 0) ctx.globalAlpha = 0.5;

      // Wake behind stern (south side)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, 26, 13, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hull
      ctx.fillStyle = '#fdf8ee';
      ctx.strokeStyle = '#1f4e79';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-17, 20);
      ctx.lineTo(-17, -10);
      ctx.lineTo(0, -25);
      ctx.lineTo(17, -10);
      ctx.lineTo(17, 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Wooden deck
      ctx.fillStyle = '#c89e6b';
      ctx.fillRect(-13, -7, 26, 23);

      // Cabin & iconic thermos
      ctx.fillStyle = '#1f4e79';
      ctx.fillRect(-11, 2, 16, 12);
      ctx.fillStyle = '#e6f6ff';
      ctx.fillRect(-8, 4, 10, 4);
      // Warm orange thermos on deck
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(9, -2, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(9, -2, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Friendly waving ferryman at Povrly pier when won
      if (wonRef.current) {
        ctx.save();
        ctx.font = '20px serif';
        ctx.textAlign = 'center';
        ctx.fillText('👋', W / 2 + 34, BANK_H - 6);
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (winTimerRef.current !== null) window.clearTimeout(winTimerRef.current);
    };
  }, [onWin]);

  const updateDragTarget = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const relY = ((e.clientY - rect.top) / rect.height) * H;
    dragTargetRef.current = {
      x: Math.max(MIN_X, Math.min(MAX_X, relX)),
      y: Math.max(MIN_Y, Math.min(MAX_Y, relY)),
    };
  };

  const setDir = (dir: keyof typeof keysRef.current, active: boolean) => {
    keysRef.current[dir] = active;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
            <span>Velké Březno</span>
            <span>{Math.round(progress)}% přes Labe</span>
            <span>Povrly</span>
          </div>
          <div style={{ height: 10, borderRadius: 999, background: 'var(--paper-deep)', overflow: 'hidden' }}>
            <div
              style={{
                width: `${progress}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #2b6cb0, #2d6a4f)',
                transition: 'width 0.1s linear',
              }}
            />
          </div>
        </div>
        <span className="hud-chip chip-apricot">Šplouchnutí: {hits}</span>
      </div>

      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        className="ferry-canvas"
        style={{ maxWidth: 520, touchAction: 'none', cursor: 'grab' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updateDragTarget(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1 || e.pointerType === 'touch') {
            updateDragTarget(e);
          }
        }}
        onPointerUp={() => {
          dragTargetRef.current = null;
        }}
        onPointerCancel={() => {
          dragTargetRef.current = null;
        }}
      />

      <p
        style={{
          margin: 0,
          fontSize: 13,
          fontWeight: 600,
          textAlign: 'center',
          color: status === 'won' ? 'var(--meadow)' : 'var(--ink-soft)',
        }}
      >
        {tip}
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            justifyContent: 'center',
            width: '100%',
          }}
        >
          <button
            type="button"
            className="btn-paper"
            style={{ minWidth: 56, minHeight: 46, fontSize: 18, touchAction: 'none' }}
            aria-label="Vlevo"
            onPointerDown={() => setDir('left', true)}
            onPointerUp={() => setDir('left', false)}
            onPointerLeave={() => setDir('left', false)}
            onPointerCancel={() => setDir('left', false)}
          >
            ⬅️
          </button>
          <button
            type="button"
            className="btn-enamel"
            style={{ minWidth: 168, minHeight: 46, fontSize: 14, touchAction: 'none' }}
            onPointerDown={() => setDir('up', true)}
            onPointerUp={() => setDir('up', false)}
            onPointerLeave={() => setDir('up', false)}
            onPointerCancel={() => setDir('up', false)}
          >
            ⬆️ Vpřed přes Labe
          </button>
          <button
            type="button"
            className="btn-paper"
            style={{ minWidth: 56, minHeight: 46, fontSize: 18, touchAction: 'none' }}
            aria-label="Zpět"
            onPointerDown={() => setDir('down', true)}
            onPointerUp={() => setDir('down', false)}
            onPointerLeave={() => setDir('down', false)}
            onPointerCancel={() => setDir('down', false)}
          >
            ⬇️
          </button>
          <button
            type="button"
            className="btn-paper"
            style={{ minWidth: 56, minHeight: 46, fontSize: 18, touchAction: 'none' }}
            aria-label="Vpravo"
            onPointerDown={() => setDir('right', true)}
            onPointerUp={() => setDir('right', false)}
            onPointerLeave={() => setDir('right', false)}
            onPointerCancel={() => setDir('right', false)}
          >
            ➡️
          </button>
        </div>

        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
      </div>
    </div>
  );
};
