import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface FerryCrossingGameProps {
  onWin: () => void;
  onCancel: () => void;
}

interface RiverLog {
  x: number;
  y: number;
  w: number;
  speed: number;
  kind: 'log' | 'buoy';
}

const W = 640;
const H = 300;
const CROSSING_SECONDS = 15;

export const FerryCrossingGame: React.FC<FerryCrossingGameProps> = ({ onWin, onCancel }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boatYRef = useRef(H / 2);
  const keysRef = useRef({ up: false, down: false });
  const [progress, setProgress] = useState(0);
  const [hits, setHits] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won'>('playing');
  const [tip, setTip] = useState('Vyhýbejte se kládám a bójkám na Labi pomocí šipek ↑/↓, W/S nebo myší.');
  const wonRef = useRef(false);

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
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.down = false;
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
    let elapsed = 0;
    let spawnTimer = 0.4;
    let invuln = 0;
    let localHits = 0;
    let waveOffset = 0;
    const logs: RiverLog[] = [
      { x: 420, y: 80, w: 58, speed: 120, kind: 'log' },
      { x: 560, y: 205, w: 46, speed: 145, kind: 'buoy' },
    ];

    const loop = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      waveOffset += dt * 70;

      if (!wonRef.current) {
        elapsed += dt;
        const speedY = 205;
        if (keysRef.current.up) boatYRef.current -= speedY * dt;
        if (keysRef.current.down) boatYRef.current += speedY * dt;
        boatYRef.current = Math.max(46, Math.min(H - 46, boatYRef.current));

        if (invuln > 0) invuln -= dt;

        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          const laneY = 50 + Math.random() * (H - 100);
          logs.push({
            x: W + 40,
            y: laneY,
            w: 44 + Math.random() * 26,
            speed: 125 + Math.random() * 65,
            kind: Math.random() > 0.3 ? 'log' : 'buoy',
          });
          spawnTimer = 0.72 + Math.random() * 0.42;
        }

        for (let i = logs.length - 1; i >= 0; i -= 1) {
          logs[i].x -= logs[i].speed * dt;
          if (logs[i].x < -80) logs.splice(i, 1);
        }

        const boatX = 105;
        const boatY = boatYRef.current;
        for (const item of logs) {
          const dx = Math.abs(item.x - boatX);
          const dy = Math.abs(item.y - boatY);
          if (dx < item.w * 0.45 + 26 && dy < 24 && invuln <= 0) {
            invuln = 0.9;
            localHits += 1;
            setHits(localHits);
            elapsed = Math.max(0, elapsed - 1.2);
            soundEngine.playSplash();
            setTip('Šplouch! Kláda jen lehce ťukla do přídě — jedeme dál k druhému břehu!');
          }
        }

        const pct = Math.min(100, (elapsed / CROSSING_SECONDS) * 100);
        setProgress(pct);

        if (elapsed >= CROSSING_SECONDS) {
          wonRef.current = true;
          setStatus('won');
          setTip('Přistáváme! Cyklisté i plovoucí termoska jsou v suchu na druhém břehu.');
          soundEngine.playQuestDone();
          window.setTimeout(() => onWin(), 950);
        }
      }

      // Draw Labe river
      ctx.fillStyle = '#3687ad';
      ctx.fillRect(0, 0, W, H);

      // Animated currents
      ctx.strokeStyle = 'rgba(220, 244, 255, 0.25)';
      ctx.lineWidth = 3;
      for (let row = 0; row < 8; row += 1) {
        const y = 26 + row * 36;
        const start = -((waveOffset + row * 40) % 120);
        for (let x = start; x < W + 120; x += 120) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + 30, y - 5, x + 60, y);
          ctx.stroke();
        }
      }

      // Top & bottom riverbanks
      ctx.fillStyle = '#7db078';
      ctx.fillRect(0, 0, W, 20);
      ctx.fillRect(0, H - 20, W, 20);
      ctx.fillStyle = '#e7d6b1';
      ctx.fillRect(0, 18, W, 6);
      ctx.fillRect(0, H - 24, W, 6);

      // Finish pier near right side when close
      const progFrac = Math.min(1, elapsed / CROSSING_SECONDS);
      if (progFrac > 0.72) {
        const pierX = W - (progFrac - 0.72) * 320;
        ctx.fillStyle = '#8b5e34';
        ctx.fillRect(pierX, 110, 80, 80);
        ctx.fillStyle = '#fdf8ee';
        ctx.font = 'bold 12px Plus Jakarta Sans, sans-serif';
        ctx.fillText('MOLO', pierX + 20, 154);
      }

      // Obstacles
      for (const item of logs) {
        if (item.kind === 'log') {
          ctx.fillStyle = '#6f4727';
          ctx.beginPath();
          ctx.roundRect(item.x - item.w / 2, item.y - 10, item.w, 20, 8);
          ctx.fill();
          ctx.fillStyle = '#996c43';
          ctx.fillRect(item.x - item.w / 2 + 6, item.y - 5, item.w - 12, 4);
        } else {
          ctx.fillStyle = '#c84b31';
          ctx.beginPath();
          ctx.arc(item.x, item.y, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fffdf7';
          ctx.beginPath();
          ctx.arc(item.x, item.y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Ferry boat
      const bx = 105;
      const by = boatYRef.current;
      ctx.save();
      ctx.translate(bx, by);
      if (invuln > 0 && Math.floor(invuln * 10) % 2 === 0) ctx.globalAlpha = 0.55;
      // Wake
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(-34, 0, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      // Hull
      ctx.fillStyle = '#fdf8ee';
      ctx.strokeStyle = '#1f4e79';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-30, -16);
      ctx.lineTo(18, -16);
      ctx.lineTo(34, 0);
      ctx.lineTo(18, 16);
      ctx.lineTo(-30, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cabin & thermos
      ctx.fillStyle = '#1f4e79';
      ctx.fillRect(-20, -10, 22, 20);
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(12, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [onWin]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
            <span>Velké Březno</span>
            <span>{Math.round(progress)}% plavby</span>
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
        onPointerMove={(e) => {
          if (e.buttons === 1 || e.pointerType === 'mouse') {
            const rect = e.currentTarget.getBoundingClientRect();
            const relY = ((e.clientY - rect.top) / rect.height) * H;
            boatYRef.current = Math.max(46, Math.min(H - 46, relY));
          }
        }}
      />

      <p style={{ margin: 0, fontSize: 13, fontWeight: 600, textAlign: 'center', color: status === 'won' ? 'var(--meadow)' : 'var(--ink-soft)' }}>
        {tip}
      </p>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn-paper"
            onPointerDown={() => { keysRef.current.up = true; }}
            onPointerUp={() => { keysRef.current.up = false; }}
            onPointerLeave={() => { keysRef.current.up = false; }}
          >
            ↑ Nahoru
          </button>
          <button
            type="button"
            className="btn-paper"
            onPointerDown={() => { keysRef.current.down = true; }}
            onPointerUp={() => { keysRef.current.down = false; }}
            onPointerLeave={() => { keysRef.current.down = false; }}
          >
            ↓ Dolů
          </button>
        </div>
      </div>
    </div>
  );
};
