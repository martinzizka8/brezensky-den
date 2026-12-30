import React, { useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface TrainSwitchGameProps {
  onWin: () => void;
  onCancel: () => void;
}

type Branch = 'main' | 'divert';

export const TrainSwitchGame: React.FC<TrainSwitchGameProps> = ({ onWin, onCancel }) => {
  // Goal to reach T3 Zubrnice: V1 = 'divert', V2 = 'main', V3 = 'divert'
  const [v1, setV1] = useState<Branch>('main');
  const [v2, setV2] = useState<Branch>('divert');
  const [v3, setV3] = useState<Branch>('main');
  const [trainStep, setTrainStep] = useState<number>(0);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ kind: 'idle' | 'win' | 'fail'; text: string }>({
    kind: 'idle',
    text: 'Přehoďte výhybky V1, V2 a V3 tak, aby červený Hurvínek M131 bezpečně dojel na kolej T3 (Zubrnice).',
  });

  const getPathPoints = (s1: Branch, s2: Branch, s3: Branch): { x: number; y: number; ok: boolean; endLabel: string }[] => {
    const start = [
      { x: 48, y: 120, ok: false, endLabel: '' },
      { x: 155, y: 120, ok: false, endLabel: '' },
    ];
    if (s1 === 'main') {
      return [
        ...start,
        { x: 315, y: 74, ok: false, endLabel: '' },
        { x: 560, y: 74, ok: false, endLabel: 'T1 Nákladní rampa — tady stojí jen pytle chmele!' },
      ];
    }
    const afterV1 = [...start, { x: 265, y: 168, ok: false, endLabel: '' }];
    if (s2 === 'divert') {
      return [
        ...afterV1,
        { x: 430, y: 230, ok: false, endLabel: '' },
        { x: 560, y: 230, ok: false, endLabel: 'T2 Stará remíza — výpravčí Franta by vás nepustil dál!' },
      ];
    }
    const afterV2 = [...afterV1, { x: 395, y: 158, ok: false, endLabel: '' }];
    if (s3 === 'main') {
      return [
        ...afterV2,
        { x: 560, y: 122, ok: false, endLabel: 'T4 Slepá kolej u zarážedla — bink! Naštěstí jel Hurvínek krokem.' },
      ];
    }
    return [
      ...afterV2,
      { x: 558, y: 184, ok: true, endLabel: 'T3 Zubrnice — Hurvínek píská do údolí a výletníci mávají!' },
    ];
  };

  const route = getPathPoints(v1, v2, v3);
  const currentPos = route[Math.min(trainStep, route.length - 1)] ?? route[0];

  const toggleSwitch = (which: 1 | 2 | 3) => {
    if (running || result.kind === 'win') return;
    soundEngine.playClick();
    if (which === 1) setV1((x) => (x === 'main' ? 'divert' : 'main'));
    if (which === 2) setV2((x) => (x === 'main' ? 'divert' : 'main'));
    if (which === 3) setV3((x) => (x === 'main' ? 'divert' : 'main'));
    setTrainStep(0);
    setResult({
      kind: 'idle',
      text: 'Výhybka přehozena. Zkuste vypravit Hurvínka!',
    });
  };

  const launchTrain = () => {
    if (running || result.kind === 'win') return;
    soundEngine.playTrainHorn();
    setRunning(true);
    setTrainStep(0);
    setResult({ kind: 'idle', text: 'Tůůůů! Hurvínek M131 se rozjíždí ze stanice Velké Březno...' });

    const activeRoute = getPathPoints(v1, v2, v3);
    activeRoute.forEach((_, idx) => {
      if (idx === 0) return;
      window.setTimeout(() => {
        setTrainStep(idx);
        if (idx === activeRoute.length - 1) {
          const finalPoint = activeRoute[idx];
          if (finalPoint.ok) {
            soundEngine.playQuestDone();
            setResult({ kind: 'win', text: finalPoint.endLabel });
            setRunning(false);
            window.setTimeout(() => onWin(), 1050);
          } else {
            soundEngine.playBeep(false);
            setResult({ kind: 'fail', text: finalPoint.endLabel });
            setRunning(false);
          }
        }
      }, idx * 480);
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          borderRadius: 18,
          overflow: 'hidden',
          border: '2px solid rgba(36,28,21,0.16)',
          background: '#e9efe2',
        }}
      >
        <svg viewBox="0 0 640 270" style={{ width: '100%', display: 'block' }} aria-label="Schéma kolejiště Velké Březno">
          {/* Background meadow & sleepers */}
          <rect width="640" height="270" fill="#e6edd9" />
          <rect x="0" y="34" width="640" height="218" fill="#dfd5c1" opacity="0.55" />

          {/* Rails base */}
          <g stroke="#8a7e6e" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M24 120 L155 120" />
            <path d="M155 120 L315 74 L580 74" />
            <path d="M155 120 L265 168 L395 158" />
            <path d="M265 168 L430 230 L580 230" />
            <path d="M395 158 L580 122" />
            <path d="M395 158 L580 184" />
          </g>

          {/* Active route highlight */}
          <polyline
            points={`24,120 ${route.map((p) => `${p.x},${p.y}`).join(' ')}`}
            fill="none"
            stroke="#d97706"
            strokeWidth="5"
            strokeDasharray="10 7"
            opacity="0.9"
          />

          {/* Track labels */}
          <g fontSize="11.5" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">
            <rect x="530" y="54" width="102" height="22" rx="6" fill="#ebe2d3" stroke="#b5a58d" />
            <text x="581" y="69" textAnchor="middle" fill="#6b5e4c">T1 Rampa</text>

            <rect x="530" y="102" width="102" height="22" rx="6" fill="#ebe2d3" stroke="#b5a58d" />
            <text x="581" y="117" textAnchor="middle" fill="#6b5e4c">T4 Zarážedlo</text>

            <rect x="520" y="164" width="112" height="24" rx="7" fill="#d4ecde" stroke="#2d6a4f" strokeWidth="2" />
            <text x="576" y="180" textAnchor="middle" fill="#1e4d38">★ T3 Zubrnice</text>

            <rect x="530" y="214" width="102" height="22" rx="6" fill="#ebe2d3" stroke="#b5a58d" />
            <text x="581" y="229" textAnchor="middle" fill="#6b5e4c">T2 Remíza</text>
          </g>

          {/* Switches V1, V2, V3 */}
          {[
            { id: 1 as const, x: 155, y: 120, val: v1, label: 'V1' },
            { id: 2 as const, x: 265, y: 168, val: v2, label: 'V2' },
            { id: 3 as const, x: 395, y: 158, val: v3, label: 'V3' },
          ].map((sw) => (
            <g
              key={sw.id}
              transform={`translate(${sw.x}, ${sw.y})`}
              style={{ cursor: 'pointer' }}
              onClick={() => toggleSwitch(sw.id)}
            >
              <circle
                r="20"
                fill={sw.val === 'divert' ? '#1f4e79' : '#fdf8ee'}
                stroke="#1f4e79"
                strokeWidth="3"
              />
              <text
                y="4"
                textAnchor="middle"
                fontSize="12"
                fontWeight="800"
                fill={sw.val === 'divert' ? '#fff' : '#1f4e79'}
              >
                {sw.label}
              </text>
              <text
                y="34"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#4d4034"
              >
                {sw.val === 'main' ? 'rovně ↑' : 'odbočka ↘'}
              </text>
            </g>
          ))}

          {/* Railcar Hurvinek M131 */}
          <g
            style={{
              transform: `translate(${currentPos.x}px, ${currentPos.y}px)`,
              transition: 'transform 0.45s cubic-bezier(0.35, 0, 0.25, 1)',
            }}
          >
            <rect x="-26" y="-17" width="52" height="24" rx="7" fill="#b5452e" stroke="#fdf8ee" strokeWidth="2" />
            <rect x="-20" y="-12" width="12" height="9" rx="2" fill="#e6f4fa" />
            <rect x="-5" y="-12" width="12" height="9" rx="2" fill="#e6f4fa" />
            <rect x="10" y="-12" width="12" height="9" rx="2" fill="#e6f4fa" />
            <rect x="-26" y="1" width="52" height="3" fill="#f5d98e" />
            <circle cx="-14" cy="9" r="4" fill="#241c15" />
            <circle cx="14" cy="9" r="4" fill="#241c15" />
          </g>
        </svg>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        <button type="button" className="btn-paper" onClick={() => toggleSwitch(1)} disabled={running}>
          V1: {v1 === 'main' ? 'T1 (rovně)' : 'Směr Zubrnice'}
        </button>
        <button type="button" className="btn-paper" onClick={() => toggleSwitch(2)} disabled={running}>
          V2: {v2 === 'main' ? 'Hlavní větev' : 'T2 Remíza'}
        </button>
        <button type="button" className="btn-paper" onClick={() => toggleSwitch(3)} disabled={running}>
          V3: {v3 === 'main' ? 'T4 Zarážedlo' : 'T3 Zubrnice'}
        </button>
      </div>

      <div
        style={{
          padding: '10px 14px',
          borderRadius: 12,
          fontSize: 13.5,
          fontWeight: 600,
          textAlign: 'center',
          background:
            result.kind === 'win'
              ? 'var(--meadow-soft)'
              : result.kind === 'fail'
                ? 'var(--brick-soft)'
                : 'var(--paper-warm)',
          color:
            result.kind === 'win'
              ? 'var(--meadow)'
              : result.kind === 'fail'
                ? 'var(--brick)'
                : 'var(--ink)',
        }}
      >
        {result.text}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={launchTrain}
          disabled={running || result.kind === 'win'}
        >
          <span>🚂</span>
          <span>Zapískat &amp; Vypravit Hurvínka</span>
        </button>
      </div>
    </div>
  );
};
