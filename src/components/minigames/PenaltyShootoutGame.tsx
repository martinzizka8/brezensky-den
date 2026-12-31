import React, { useEffect, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface PenaltyShootoutGameProps {
  onWin: (score?: number) => void;
  onCancel: () => void;
}

type Zone = 'left' | 'center' | 'right';
const ZONES: { id: Zone; label: string; pct: number }[] = [
  { id: 'left', label: 'Vlevo', pct: 20 },
  { id: 'center', label: 'Doprostřed', pct: 50 },
  { id: 'right', label: 'Vpravo', pct: 80 },
];

export const PenaltyShootoutGame: React.FC<PenaltyShootoutGameProps> = ({ onWin, onCancel }) => {
  const [aim, setAim] = useState<Zone>('left');
  const [meter, setMeter] = useState(50);
  const [dir, setDir] = useState<1 | -1>(1);
  const [goals, setGoals] = useState(0);
  const [shotsLeft, setShotsLeft] = useState(5);
  const [keeperZone, setKeeperZone] = useState<Zone>('center');
  const [shotResult, setShotResult] = useState<'idle' | 'goal' | 'save' | 'won' | 'lost'>('idle');
  const [feedback, setFeedback] = useState('Vyberte směr střely a zastavte ukazatel v zeleném poli!');

  useEffect(() => {
    if (shotResult !== 'idle') return undefined;
    const id = window.setInterval(() => {
      setMeter((m) => {
        const next = m + dir * 3.4;
        if (next >= 96) {
          setDir(-1);
          return 96;
        }
        if (next <= 4) {
          setDir(1);
          return 4;
        }
        return next;
      });
    }, 28);
    return () => window.clearInterval(id);
  }, [dir, shotResult]);

  const shoot = () => {
    if (shotResult !== 'idle') return;
    soundEngine.playKick();
    const inSweetSpot = meter >= 34 && meter <= 66;
    const possibleZones: Zone[] = ['left', 'center', 'right'];
    const keeperDive = possibleZones[Math.floor(Math.random() * possibleZones.length)];
    setKeeperZone(keeperDive);

    const scored = inSweetSpot && keeperDive !== aim;
    const nextGoals = scored ? goals + 1 : goals;
    const nextShotsLeft = shotsLeft - 1;
    setGoals(nextGoals);
    setShotsLeft(nextShotsLeft);

    if (scored) {
      soundEngine.playGoal();
      setShotResult(nextGoals >= 3 ? 'won' : 'goal');
      setFeedback(
        nextGoals >= 3
          ? 'GÓÓÓL! 3 branky v síti — fanoušci Jiskry skandují vaše jméno!'
          : 'GÓL! Trenér Mirek se marně natahoval po šibenici!',
      );
      if (nextGoals >= 3) {
        soundEngine.playQuestDone();
        window.setTimeout(() => onWin(nextGoals), 1000);
        return;
      }
    } else {
      soundEngine.playSave();
      setShotResult(nextShotsLeft <= 0 && nextGoals < 3 ? 'lost' : 'save');
      setFeedback(
        !inSweetSpot
          ? 'Vedle! Chtělo to trefit zelené pásmo uprostřed.'
          : 'Chytil! Trenér Mirek skočil přesně tam, kam jste mířili.',
      );
    }

    if (nextShotsLeft > 0 || nextGoals >= 3) {
      window.setTimeout(() => {
        setShotResult('idle');
      }, 950);
    }
  };

  const retry = () => {
    setGoals(0);
    setShotsLeft(5);
    setShotResult('idle');
    setFeedback('Nová série penalt! Zkuste trefit 3 góly z 5 kopů.');
  };

  const keeperPct = ZONES.find((z) => z.id === keeperZone)?.pct ?? 50;
  const ballPct = ZONES.find((z) => z.id === aim)?.pct ?? 50;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="hud-chip chip-meadow">⚽ Góly: {goals} / 3</span>
        <span className="hud-chip chip-apricot">Zbývá kopů: {shotsLeft}</span>
      </div>

      <div className="pitch-box">
        <div
          style={{
            position: 'relative',
            height: 185,
            border: '5px solid #fdf8ee',
            borderBottom: 'none',
            borderRadius: '8px 8px 0 0',
            background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.16) 0 18px, rgba(255,255,255,0.04) 18px 36px)',
            margin: '0 auto',
            maxWidth: 460,
          }}
        >
          {/* Aim buttons inside goal */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 6,
              padding: 8,
            }}
          >
            {ZONES.map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => setAim(z.id)}
                disabled={shotResult !== 'idle'}
                style={{
                  borderRadius: 12,
                  border: aim === z.id ? '3px solid #f59e0b' : '2px dashed rgba(255,255,255,0.55)',
                  background: aim === z.id ? 'rgba(245,158,11,0.28)' : 'rgba(255,255,255,0.08)',
                  color: '#fffdf7',
                  fontWeight: 800,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'center',
                  paddingTop: 10,
                }}
              >
                {aim === z.id ? `🎯 ${z.label}` : z.label}
              </button>
            ))}
          </div>

          {/* Goalkeeper Mirek */}
          <div
            style={{
              position: 'absolute',
              bottom: 8,
              left: `${keeperPct}%`,
              transform: 'translateX(-50%)',
              transition: 'left 0.25s ease',
              fontSize: 44,
              lineHeight: 1,
              pointerEvents: 'none',
            }}
          >
            🧤
          </div>

          {/* Ball after shot */}
          {(shotResult === 'goal' || shotResult === 'save' || shotResult === 'won') && (
            <div
              style={{
                position: 'absolute',
                top: 44,
                left: `${ballPct}%`,
                transform: 'translateX(-50%)',
                fontSize: 32,
                transition: 'all 0.2s ease',
                pointerEvents: 'none',
              }}
            >
              ⚽
            </div>
          )}
        </div>

        <div style={{ marginTop: 14, maxWidth: 460, marginInline: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 800, color: '#fffdf7', marginBottom: 4 }}>
            <span>Slabě</span>
            <span>IDEÁLNÍ SÍLA</span>
            <span>Přestřelení</span>
          </div>
          <div className="power-bar-track">
            <div className="power-bar-sweet" style={{ left: '34%', width: '32%' }} />
            <div className="power-bar-cursor" style={{ left: `${meter}%` }} />
          </div>
        </div>
      </div>

      <p style={{ margin: 0, textAlign: 'center', fontSize: 13.5, fontWeight: 600, color: shotResult === 'goal' || shotResult === 'won' ? 'var(--meadow)' : 'var(--ink-soft)' }}>
        {feedback}
      </p>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
        {shotResult === 'lost' ? (
          <button type="button" className="btn-primary" onClick={retry}>
            <span>🔄</span>
            <span>Zkusit novou sérii</span>
          </button>
        ) : (
          <button
            type="button"
            className="btn-primary"
            onClick={shoot}
            disabled={shotResult !== 'idle'}
          >
            <span>⚽</span>
            <span>Vystřelit!</span>
          </button>
        )}
      </div>
    </div>
  );
};
