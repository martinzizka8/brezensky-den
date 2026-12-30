import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface PeacockChaseGameProps {
  onWin: () => void;
  onCancel: () => void;
}

export const PeacockChaseGame: React.FC<PeacockChaseGameProps> = ({ onWin, onCancel }) => {
  const [lookingAtPlayer, setLookingAtPlayer] = useState(false);
  const [steps, setSteps] = useState(0);
  const [peacockX, setPeacockX] = useState(74);
  const [peacockY, setPeacockY] = useState(50);
  const [heroX, setHeroX] = useState(14);
  const [heroY, setHeroY] = useState(56);
  const [status, setStatus] = useState<'playing' | 'spooked' | 'won'>('playing');
  const [message, setMessage] = useState('Když se Ferdinand dívá pryč (zelená), přisuňte se blíž!');
  const targetSteps = 3;
  const phaseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (status === 'won') return undefined;

    const cycle = () => {
      setLookingAtPlayer((prev) => {
        const next = !prev;
        return next;
      });
      const delay = lookingAtPlayer ? 1550 : 2100;
      phaseTimerRef.current = window.setTimeout(cycle, delay);
    };

    phaseTimerRef.current = window.setTimeout(cycle, 2200);
    return () => {
      if (phaseTimerRef.current) window.clearTimeout(phaseTimerRef.current);
    };
  }, [lookingAtPlayer, status]);

  const sneakStep = (targetX?: number, targetY?: number) => {
    if (status === 'won') return;
    if (lookingAtPlayer) {
      soundEngine.playBeep(false);
      setStatus('spooked');
      setMessage('Kvák! Ferdinand vás zahlédl a poodešel o kousek dál. Zůstaňte chvilku v klidu!');
      setHeroX((x) => Math.max(12, x - 10));
      setPeacockX(Math.min(82, peacockX + 4));
      window.setTimeout(() => {
        setStatus((s) => (s === 'spooked' ? 'playing' : s));
      }, 650);
      return;
    }

    soundEngine.playCollect();
    const nextSteps = Math.min(targetSteps, steps + 1);
    setSteps(nextSteps);
    setStatus('playing');

    const progress = nextSteps / targetSteps;
    const nextHeroX = targetX !== undefined ? Math.max(12, Math.min(68, targetX)) : 14 + progress * 50;
    const nextHeroY = targetY !== undefined ? Math.max(24, Math.min(80, targetY)) : 56 + (progress % 2 === 0 ? -4 : 4);
    setHeroX(nextHeroX);
    setHeroY(nextHeroY);

    if (nextSteps >= targetSteps) {
      setStatus('won');
      setPeacockX(nextHeroX + 10);
      setPeacockY(nextHeroY);
      setMessage('Bravo! Ferdinand zobnul meruňkový drobek a nechá se dovést do parku!');
      soundEngine.playQuestDone();
      window.setTimeout(() => onWin(), 900);
    } else {
      setMessage(`Pěkně potichu! Ještě ${targetSteps - nextSteps} ${targetSteps - nextSteps === 1 ? 'krok' : 'kroky'} s drobkem koláče.`);
      setPeacockY(nextSteps === 1 ? 42 : 58);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === ' ') {
        e.preventDefault();
        sneakStep();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <span
          style={{
            padding: '6px 14px',
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 800,
            background:
              status === 'won'
                ? 'var(--meadow-soft)'
                : lookingAtPlayer
                  ? 'var(--brick-soft)'
                  : 'var(--meadow-soft)',
            color:
              status === 'won'
                ? 'var(--meadow)'
                : lookingAtPlayer
                  ? 'var(--brick)'
                  : 'var(--meadow)',
          }}
        >
          {status === 'won'
            ? '🦚 Ferdinand chycen!'
            : lookingAtPlayer
              ? '🔴 POZOR — dívá se na vás! Stát!'
              : '🟢 Dívá se pryč — popojděte blíž!'}
        </span>

        <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--enamel)' }}>
          Drobky: {steps} / {targetSteps}
        </span>
      </div>

      <div
        className="peacock-arena"
        role="button"
        tabIndex={0}
        aria-label="Zámecký park — klikněte pro tichý krok k pávovi"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * 100;
          const py = ((e.clientY - rect.top) / rect.height) * 100;
          sneakStep(px, py);
        }}
      >
        {/* Decorative gravel path & hedges */}
        <svg viewBox="0 0 600 290" style={{ width: '100%', height: '100%', position: 'absolute', inset: 0 }} preserveAspectRatio="none">
          <path d="M0 190 Q180 120 350 175 T600 130 L600 220 Q420 250 220 210 T0 250 Z" fill="#efe2c4" opacity="0.7" />
          <circle cx="95" cy="60" r="34" fill="#4f8f5f" opacity="0.6" />
          <circle cx="520" cy="70" r="42" fill="#4f8f5f" opacity="0.55" />
          <circle cx="290" cy="40" r="24" fill="#63a16e" opacity="0.5" />
          {/* Sight cone when looking */}
          {lookingAtPlayer && status !== 'won' && (
            <polygon
              points={`${peacockX * 6 - 10},${peacockY * 2.9} 0,${peacockY * 2.9 - 90} 0,${peacockY * 2.9 + 90}`}
              fill="rgba(181,69,46,0.18)"
            />
          )}
        </svg>

        {/* Crumb trail */}
        {Array.from({ length: steps }).map((_, i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${18 + i * 16}%`,
              top: `${56 + (i % 2 === 0 ? 4 : -4)}%`,
              fontSize: 16,
              transform: 'translate(-50%, -50%)',
            }}
          >
            🥧
          </div>
        ))}

        {/* Player */}
        <div
          style={{
            position: 'absolute',
            left: `${heroX}%`,
            top: `${heroY}%`,
            transform: 'translate(-50%, -50%)',
            transition: 'left 0.35s ease, top 0.35s ease',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 40, lineHeight: 1 }}>🧺</div>
          <div
            style={{
              fontSize: 10,
              fontWeight: 800,
              background: 'rgba(253,248,238,0.9)',
              padding: '1px 6px',
              borderRadius: 999,
            }}
          >
            Vy
          </div>
        </div>

        {/* Peacock Ferdinand */}
        <div
          style={{
            position: 'absolute',
            left: `${peacockX}%`,
            top: `${peacockY}%`,
            transform: `translate(-50%, -50%) scaleX(${lookingAtPlayer ? -1 : 1})`,
            transition: 'left 0.45s ease, top 0.45s ease, transform 0.2s ease',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 58, lineHeight: 1, filter: 'drop-shadow(0 6px 8px rgba(0,0,0,0.22))' }}>
            🦚
          </div>
        </div>
      </div>

      <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: 'var(--ink-soft)', textAlign: 'center' }}>
        {message}
      </p>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
        <button
          type="button"
          className="btn-meadow"
          onClick={() => sneakStep()}
          disabled={status === 'won'}
        >
          <span>🥧</span>
          <span>Popojít s drobkem (Mezerník)</span>
        </button>
      </div>
    </div>
  );
};
