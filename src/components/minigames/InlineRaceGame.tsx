import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface InlineRaceGameProps {
  onWin: (inlineMs: number) => void;
  onCancel: () => void;
}

type TrackItemKind = 'cone' | 'puddle' | 'boost';

interface TrackItem {
  id: string;
  lap: 0 | 1;
  /** Progress along lap from 0 (start/finish) to 1 (back at start/finish). */
  t: number;
  lane: 0 | 1 | 2;
  kind: TrackItemKind;
  triggered: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  r: number;
}

const W = 520;
const H = 300;
const CX = W / 2;
const CY = H / 2;
const TOTAL_LAPS = 2;

// 3 lanes: 0 = inner (shortest), 1 = middle, 2 = outer
const LANE_RADII: ReadonlyArray<{ rx: number; ry: number }> = [
  { rx: 152, ry: 74 },
  { rx: 180, ry: 96 },
  { rx: 208, ry: 118 },
];

const LANE_LABELS = ['Vnitřní', 'Střední', 'Vnější'] as const;

function trackPoint(progressT: number, laneFloat: number): { x: number; y: number; theta: number; tangentAngle: number } {
  const clampedLane = Math.max(0, Math.min(2, laneFloat));
  const i0 = Math.floor(clampedLane);
  const i1 = Math.min(2, i0 + 1);
  const frac = clampedLane - i0;
  const rx = LANE_RADII[i0].rx + (LANE_RADII[i1].rx - LANE_RADII[i0].rx) * frac;
  const ry = LANE_RADII[i0].ry + (LANE_RADII[i1].ry - LANE_RADII[i0].ry) * frac;

  // Start at bottom center (PI/2) and skate counter-clockwise (theta decreasing)
  const theta = Math.PI / 2 - progressT * Math.PI * 2;
  const x = CX + rx * Math.cos(theta);
  const y = CY + ry * Math.sin(theta);

  // Tangent vector as theta decreases: d/d(-theta) = (rx*sin(theta), -ry*cos(theta))
  const tx = rx * Math.sin(theta);
  const ty = -ry * Math.cos(theta);
  return { x, y, theta, tangentAngle: Math.atan2(ty, tx) };
}

function buildTrackItems(): TrackItem[] {
  // Always leave at least 1 clear lane at every progress angle so every lap is fair & fun
  const layout: Array<{ lap: 0 | 1; t: number; lane: 0 | 1 | 2; kind: TrackItemKind }> = [
    // Lap 1
    { lap: 0, t: 0.16, lane: 0, kind: 'cone' },
    { lap: 0, t: 0.24, lane: 1, kind: 'boost' },
    { lap: 0, t: 0.36, lane: 1, kind: 'puddle' },
    { lap: 0, t: 0.38, lane: 2, kind: 'cone' },
    { lap: 0, t: 0.50, lane: 0, kind: 'boost' },
    { lap: 0, t: 0.59, lane: 0, kind: 'cone' },
    { lap: 0, t: 0.67, lane: 2, kind: 'puddle' },
    { lap: 0, t: 0.77, lane: 1, kind: 'cone' },
    { lap: 0, t: 0.85, lane: 2, kind: 'boost' },
    { lap: 0, t: 0.92, lane: 0, kind: 'puddle' },
    // Lap 2 — slightly livelier
    { lap: 1, t: 0.11, lane: 1, kind: 'cone' },
    { lap: 1, t: 0.20, lane: 2, kind: 'boost' },
    { lap: 1, t: 0.27, lane: 0, kind: 'cone' },
    { lap: 1, t: 0.35, lane: 2, kind: 'puddle' },
    { lap: 1, t: 0.44, lane: 1, kind: 'boost' },
    { lap: 1, t: 0.53, lane: 1, kind: 'cone' },
    { lap: 1, t: 0.55, lane: 0, kind: 'puddle' },
    { lap: 1, t: 0.65, lane: 2, kind: 'cone' },
    { lap: 1, t: 0.72, lane: 0, kind: 'boost' },
    { lap: 1, t: 0.80, lane: 1, kind: 'puddle' },
    { lap: 1, t: 0.82, lane: 2, kind: 'cone' },
    { lap: 1, t: 0.91, lane: 0, kind: 'cone' },
  ];
  return layout.map((item, idx) => ({
    ...item,
    id: `ti-${idx}`,
    triggered: false,
  }));
}

function formatCzechTime(ms: number): string {
  return `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
}

export const InlineRaceGame: React.FC<InlineRaceGameProps> = ({ onWin, onCancel }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onWinRef = useRef(onWin);
  onWinRef.current = onWin;

  const targetLaneRef = useRef<0 | 1 | 2>(1);
  const runIdRef = useRef(0);

  const [displayLap, setDisplayLap] = useState(1);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [activeLane, setActiveLane] = useState<0 | 1 | 2>(1);
  const [effect, setEffect] = useState<'normal' | 'boost' | 'slow'>('normal');
  const [status, setStatus] = useState<'racing' | 'finished'>('racing');
  const [finalMs, setFinalMs] = useState<number | null>(null);
  const [tip, setTip] = useState(
    'Ujíždějte 2 kola proti směru hodinek! Vyhýbejte se kuželům a loužím, sbírejte zlaté šipky.',
  );
  const [runKey, setRunKey] = useState(0);

  const shiftLane = useCallback((delta: -1 | 1) => {
    const next = Math.max(0, Math.min(2, targetLaneRef.current + delta)) as 0 | 1 | 2;
    if (next !== targetLaneRef.current) {
      targetLaneRef.current = next;
      setActiveLane(next);
      soundEngine.playClick();
    }
  }, []);

  const handleRestart = () => {
    targetLaneRef.current = 1;
    setActiveLane(1);
    setDisplayLap(1);
    setElapsedMs(0);
    setEffect('normal');
    setStatus('racing');
    setFinalMs(null);
    setTip('Nový start v Pískovně! Držte čistou stopu přes obě kola.');
    soundEngine.playClick();
    setRunKey((k) => k + 1);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        shiftLane(-1);
      } else if (
        e.key === 'ArrowRight' ||
        e.key === 'd' ||
        e.key === 'D' ||
        e.key === 'ArrowDown' ||
        e.key === 's' ||
        e.key === 'S'
      ) {
        e.preventDefault();
        shiftLane(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shiftLane]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const myRunId = runIdRef.current + 1;
    runIdRef.current = myRunId;

    let rafId = 0;
    let winTimer: number | null = null;
    let lastTs = performance.now();
    let totalT = 0; // 0 .. 2.0
    let laneFloat = targetLaneRef.current;
    let elapsed = 0;
    let boostTimer = 0;
    let slowTimer = 0;
    let wobblePhase = 0;
    let skatePhase = 0;
    let finished = false;
    let lastHudSync = 0;
    let lastEffect: 'normal' | 'boost' | 'slow' = 'normal';
    let lastLapShown = 1;
    const items = buildTrackItems();
    const particles: Particle[] = [];

    const spawnBurst = (x: number, y: number, color: string, count: number, speed = 90) => {
      for (let i = 0; i < count; i += 1) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const mag = speed * (0.45 + Math.random() * 0.75);
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * mag,
          vy: Math.sin(ang) * mag,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
          color,
          r: 2.5 + Math.random() * 3,
        });
      }
    };

    const drawBackground = () => {
      // Lush summer meadow surrounding Pískovna oval
      const grassGrad = ctx.createRadialGradient(CX, CY, 40, CX, CY, 320);
      grassGrad.addColorStop(0, '#8ec37a');
      grassGrad.addColorStop(0.65, '#72ab63');
      grassGrad.addColorStop(1, '#588f4c');
      ctx.fillStyle = grassGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle pond corner hint of Pískovna (top-right blue shimmer)
      ctx.save();
      ctx.fillStyle = '#e8d7b2';
      ctx.beginPath();
      ctx.ellipse(W - 22, 18, 72, 40, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4f9ec2';
      ctx.beginPath();
      ctx.ellipse(W - 20, 16, 65, 34, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.beginPath();
      ctx.ellipse(W - 26, 12, 24, 5, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Decorative trees along outer meadow edges
      const trees = [
        [24, 34, 15],
        [48, 22, 11],
        [18, 256, 16],
        [48, 282, 13],
        [486, 266, 15],
        [502, 236, 12],
      ];
      for (const [tx, ty, tr] of trees) {
        ctx.fillStyle = 'rgba(30, 52, 24, 0.22)';
        ctx.beginPath();
        ctx.arc(tx + 3, ty + 4, tr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3f7640';
        ctx.beginPath();
        ctx.arc(tx, ty, tr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5c9a55';
        ctx.beginPath();
        ctx.arc(tx - tr * 0.22, ty - tr * 0.22, tr * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer gravel/curb rim of oval
      ctx.fillStyle = '#d9ccb2';
      ctx.beginPath();
      ctx.ellipse(CX, CY, LANE_RADII[2].rx + 18, LANE_RADII[2].ry + 18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Asphalt surface (3 lanes wide)
      ctx.fillStyle = '#3d454e';
      ctx.beginPath();
      ctx.ellipse(CX, CY, LANE_RADII[2].rx + 14, LANE_RADII[2].ry + 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Painted warm white outer & inner boundary lines
      ctx.strokeStyle = 'rgba(253, 248, 238, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(CX, CY, LANE_RADII[2].rx + 11, LANE_RADII[2].ry + 11, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Dashed lane dividers between lanes 0-1 and 1-2
      ctx.strokeStyle = 'rgba(253, 248, 238, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([10, 9]);
      for (const div of [
        { rx: (LANE_RADII[0].rx + LANE_RADII[1].rx) / 2, ry: (LANE_RADII[0].ry + LANE_RADII[1].ry) / 2 },
        { rx: (LANE_RADII[1].rx + LANE_RADII[2].rx) / 2, ry: (LANE_RADII[1].ry + LANE_RADII[2].ry) / 2 },
      ]) {
        ctx.beginPath();
        ctx.ellipse(CX, CY, div.rx, div.ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Inner curb + mowed grass infield
      ctx.fillStyle = '#d9ccb2';
      ctx.beginPath();
      ctx.ellipse(CX, CY, LANE_RADII[0].rx - 14, LANE_RADII[0].ry - 14, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(253, 248, 238, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(CX, CY, LANE_RADII[0].rx - 11, LANE_RADII[0].ry - 11, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(CX, CY, LANE_RADII[0].rx - 16, LANE_RADII[0].ry - 16, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#7bb86c';
      ctx.fillRect(CX - 150, CY - 75, 300, 150);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      for (let sx = CX - 150; sx < CX + 150; sx += 28) {
        ctx.fillRect(sx, CY - 75, 14, 150);
      }
      ctx.restore();

      // Infield enamel emblem
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(253, 248, 238, 0.9)';
      ctx.font = '800 13px Fraunces, Georgia, serif';
      ctx.fillText('PÍSKOVNA · VALTÍŘOV', CX, CY - 6);
      ctx.fillStyle = 'rgba(253, 248, 238, 0.78)';
      ctx.font = '700 10.5px Plus Jakarta Sans, sans-serif';
      ctx.fillText('500 m asfaltový ovál · ↺', CX, CY + 11);

      // Subtle direction arrows painted on middle lane
      ctx.save();
      for (const arrowT of [0.22, 0.72]) {
        const pt = trackPoint(arrowT, 1);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.tangentAngle);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-5, -5);
        ctx.lineTo(3, 0);
        ctx.lineTo(-5, 5);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // Checkered Start / Finish line at bottom center (t = 0 / 1)
      const lineX = CX;
      const topY = CY + LANE_RADII[0].ry - 13;
      const botY = CY + LANE_RADII[2].ry + 13;
      const sq = 7;
      const rows = Math.ceil((botY - topY) / sq);
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < 2; c += 1) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#fdf8ee' : '#1f2937';
          ctx.fillRect(lineX - sq + c * sq, topY + r * sq, sq, Math.min(sq, botY - (topY + r * sq)));
        }
      }
      ctx.fillStyle = '#fdf8ee';
      ctx.font = '800 9.5px Plus Jakarta Sans, sans-serif';
      ctx.fillText('START / CÍL', CX, botY + 13);
    };

    const drawItem = (item: TrackItem, timeSec: number) => {
      const pt = trackPoint(item.t, item.lane);
      ctx.save();
      ctx.translate(pt.x, pt.y);

      if (item.kind === 'boost') {
        ctx.rotate(pt.tangentAngle);
        const pulse = 0.72 + Math.sin(timeSec * 8 + item.t * 10) * 0.28;
        ctx.globalAlpha = item.triggered ? 0.28 : pulse;
        for (const offset of [-5, 3]) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(offset - 4, -7);
          ctx.lineTo(offset + 3, 0);
          ctx.lineTo(offset - 4, 7);
          ctx.stroke();
        }
      } else if (item.kind === 'puddle') {
        ctx.rotate(pt.tangentAngle);
        ctx.globalAlpha = item.triggered ? 0.4 : 0.92;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 8.5, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath();
        ctx.ellipse(-3, -2.5, 4.5, 2, -0.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Orange traffic cone with white reflective collar
        ctx.globalAlpha = item.triggered ? 0.35 : 1;
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(1.5, 2, 8.5, 6.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.strokeStyle = '#9a3412';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fffdf7';
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.arc(0, 0, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawSkater = () => {
      const lapProgress = totalT % 1;
      const pt = trackPoint(lapProgress, laneFloat);
      const stride = Math.sin(skatePhase) * 4.5;
      const wobble = slowTimer > 0 ? Math.sin(wobblePhase * 28) * 0.28 : 0;

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.tangentAngle + wobble);

      // Golden boost aura
      if (boostTimer > 0) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
        ctx.beginPath();
        ctx.arc(-3, 0, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
      ctx.beginPath();
      ctx.ellipse(-2, 3, 12, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Skates alternating stride
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.roundRect(-7 + stride, -9, 11, 3.6, 1.8);
      ctx.roundRect(-7 - stride, 5.4, 11, 3.6, 1.8);
      ctx.fill();

      // Shoulders / bright Czech jersey
      ctx.fillStyle = '#1f4e79';
      ctx.strokeStyle = '#fffdf7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(-1, 0, 7.5, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Helmet
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#fffdf7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(3, 0, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Helmet visor stripe
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(6.5, 0, 2.2, -Math.PI / 2, Math.PI / 2);
      ctx.fill();

      ctx.restore();
    };

    let timeSec = 0;
    const loop = (ts: number) => {
      if (runIdRef.current !== myRunId) return;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      timeSec += dt;

      if (!finished) {
        elapsed += dt * 1000;
        if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);
        if (slowTimer > 0) {
          slowTimer = Math.max(0, slowTimer - dt);
          wobblePhase += dt;
        }

        // Smooth lane easing
        const laneDiff = targetLaneRef.current - laneFloat;
        laneFloat += laneDiff * Math.min(1, dt * 13);

        // Normalize linear speed across elliptical track curvature + inner lane slight advantage
        const currLap = Math.min(1, Math.floor(totalT)) as 0 | 1;
        const tInLap = totalT % 1;
        const laneRadii = LANE_RADII[Math.round(laneFloat)] ?? LANE_RADII[1];
        const theta = Math.PI / 2 - tInLap * Math.PI * 2;
        const dsPerRad = Math.hypot(laneRadii.rx * Math.sin(theta), laneRadii.ry * Math.cos(theta));
        const basePxPerSec = 188;
        const mult = boostTimer > 0 ? 1.48 : slowTimer > 0 ? 0.52 : 1.0;
        const linearSpeed = basePxPerSec * mult;
        const dTheta = (linearSpeed * dt) / Math.max(85, dsPerRad);
        const dtProgress = dTheta / (Math.PI * 2);

        const prevT = totalT;
        totalT += dtProgress;
        skatePhase += dt * (boostTimer > 0 ? 16 : slowTimer > 0 ? 6 : 11);

        // Boost trail sparkles
        if (boostTimer > 0 && Math.random() < 0.6) {
          const pt = trackPoint(totalT % 1, laneFloat);
          particles.push({
            x: pt.x + (Math.random() - 0.5) * 6,
            y: pt.y + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 28,
            vy: (Math.random() - 0.5) * 28,
            life: 0,
            maxLife: 0.35,
            color: '#fde047',
            r: 2.8,
          });
        }

        // Check track item collisions for current lap
        for (const item of items) {
          if (item.triggered || item.lap !== currLap) continue;
          const prevLocal = prevT - item.lap;
          const currLocal = totalT - item.lap;
          if (currLocal >= item.t - 0.018 && prevLocal <= item.t + 0.018) {
            if (Math.abs(laneFloat - item.lane) < 0.48) {
              item.triggered = true;
              const pt = trackPoint(item.t, item.lane);
              if (item.kind === 'boost') {
                boostTimer = 1.15;
                slowTimer = 0;
                soundEngine.playCollect();
                spawnBurst(pt.x, pt.y, '#fbbf24', 10, 85);
                setTip('Švihy! Zlatá šipka vám dala pořádné tempo!');
              } else if (item.kind === 'puddle') {
                slowTimer = 0.85;
                boostTimer = 0;
                soundEngine.playSplash();
                spawnBurst(pt.x, pt.y, '#38bdf8', 10, 75);
                setTip('Šplouch! Kaluž po letním deštíku vás na chvilku zbrzdila.');
              } else {
                slowTimer = 0.9;
                boostTimer = 0;
                soundEngine.playBeep(false);
                spawnBurst(pt.x, pt.y, '#f97316', 9, 80);
                setTip('Ups, oranžový kužel! Rychle zpět do tempa.');
              }
            }
          }
        }

        const lapNum = Math.min(TOTAL_LAPS, Math.floor(totalT) + 1);
        if (lapNum !== lastLapShown) {
          lastLapShown = lapNum;
          setDisplayLap(lapNum);
          if (lapNum === 2) {
            soundEngine.playBell();
            setTip('Druhé, poslední kolo! Zkuste si pohlídat vnitřní stopu i zlaté šipky.');
          }
        }

        const currEffect = boostTimer > 0 ? 'boost' : slowTimer > 0 ? 'slow' : 'normal';
        if (currEffect !== lastEffect) {
          lastEffect = currEffect;
          setEffect(currEffect);
        }

        if (elapsed - lastHudSync > 45) {
          lastHudSync = elapsed;
          setElapsedMs(elapsed);
        }

        if (totalT >= TOTAL_LAPS) {
          finished = true;
          const rounded = Math.round(elapsed);
          setElapsedMs(rounded);
          setFinalMs(rounded);
          setStatus('finished');
          setDisplayLap(TOTAL_LAPS);
          setTip(`Cíl! Dvě kola kolem Pískovny za skvělých ${formatCzechTime(rounded)}!`);
          soundEngine.playQuestDone();
          const pt = trackPoint(0, laneFloat);
          spawnBurst(pt.x, pt.y, '#fbbf24', 18, 120);
          spawnBurst(pt.x, pt.y, '#4ade80', 14, 110);
          winTimer = window.setTimeout(() => {
            if (runIdRef.current === myRunId) onWinRef.current(rounded);
          }, 1050);
        }
      }

      // Update particles
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        if (p.life >= p.maxLife) particles.splice(i, 1);
      }

      // Render frame
      drawBackground();

      const activeLapToDraw = Math.min(1, Math.floor(totalT)) as 0 | 1;
      for (const item of items) {
        if (item.lap === activeLapToDraw) {
          drawItem(item, timeSec);
        }
      }

      drawSkater();

      for (const p of particles) {
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (winTimer !== null) window.clearTimeout(winTimer);
    };
  }, [runKey]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <span className="hud-chip chip-meadow">
          🏁 Kolo {displayLap} / {TOTAL_LAPS}
        </span>
        <span
          className="hud-chip"
          style={{
            background: '#fffdf7',
            border: '1.5px solid rgba(31, 78, 121, 0.28)',
            color: 'var(--enamel)',
            fontVariantNumeric: 'tabular-nums',
            fontSize: 13,
          }}
        >
          ⏱️ {formatCzechTime(elapsedMs)}
        </span>
        <span
          className="hud-chip"
          style={{
            background:
              effect === 'boost'
                ? '#fef3c7'
                : effect === 'slow'
                  ? 'var(--brick-soft)'
                  : 'var(--paper-deep)',
            color:
              effect === 'boost'
                ? '#92400e'
                : effect === 'slow'
                  ? 'var(--brick)'
                  : 'var(--ink-soft)',
          }}
        >
          {effect === 'boost'
            ? '⚡ Zrychlení!'
            : effect === 'slow'
              ? '💧 Zpomalení'
              : `Stopa: ${LANE_LABELS[activeLane]}`}
        </span>
      </div>

      <div style={{ position: 'relative', width: '100%', maxWidth: W, margin: '0 auto' }}>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          style={{
            display: 'block',
            width: '100%',
            maxWidth: '100%',
            height: 'auto',
            borderRadius: 18,
            border: '2px solid rgba(45, 106, 79, 0.35)',
            boxShadow: 'inset 0 0 18px rgba(0,0,0,0.18), 0 8px 20px rgba(36,28,21,0.12)',
            touchAction: 'manipulation',
          }}
          aria-label="In-line ovál v Pískovně"
        />

        {status === 'finished' && finalMs !== null && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 18,
              background: 'rgba(21, 54, 84, 0.56)',
              backdropFilter: 'blur(2px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
            }}
          >
            <div
              style={{
                background: 'var(--paper)',
                border: '3px solid var(--apricot)',
                borderRadius: 20,
                padding: '16px 26px',
                textAlign: 'center',
                boxShadow: 'var(--shadow-paper)',
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--apricot)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                🏁 Cíl v Pískovně!
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 34,
                  fontWeight: 800,
                  color: 'var(--enamel)',
                  fontVariantNumeric: 'tabular-nums',
                  lineHeight: 1.15,
                  marginTop: 4,
                }}
              >
                {formatCzechTime(finalMs)}
              </div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-soft)', marginTop: 4 }}>
                Medaile za dvě kola je vaše!
              </div>
            </div>
          </div>
        )}
      </div>

      <p
        className={`mg-feedback-box ${
          status === 'finished'
            ? 'status-success'
            : effect === 'slow'
              ? 'status-error'
              : ''
        }`}
        style={{ margin: 0, textAlign: 'center' }}
      >
        {tip}
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 10,
          width: '100%',
          maxWidth: W,
          margin: '0 auto',
        }}
      >
        <button
          type="button"
          className="btn-enamel"
          onClick={() => shiftLane(-1)}
          disabled={status !== 'racing' || activeLane === 0}
          style={{
            minHeight: 54,
            fontSize: 14.5,
            borderRadius: 16,
            opacity: activeLane === 0 ? 0.55 : 1,
          }}
        >
          <span>⬅️</span>
          <span>Vnitřní stopa</span>
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={() => shiftLane(1)}
          disabled={status !== 'racing' || activeLane === 2}
          style={{
            minHeight: 54,
            fontSize: 14.5,
            borderRadius: 16,
            opacity: activeLane === 2 ? 0.55 : 1,
          }}
        >
          <span>Vnější stopa</span>
          <span>➡️</span>
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
        <span style={{ fontSize: 11.5, color: 'var(--ink-muted)', fontWeight: 600 }}>
          Tip: klávesy ← / → nebo A / D
        </span>
        <button type="button" className="btn-paper" onClick={handleRestart} disabled={status === 'finished'}>
          🔄 Znovu
        </button>
      </div>
    </div>
  );
};
