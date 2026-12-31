import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface OldShopGameProps {
  onWin: () => void;
  onCancel: () => void;
}

interface CustomerOrder {
  id: string;
  customer: string;
  avatar: string;
  request: string;
  targetGrams: number;
  itemIcon: string;
  itemLabel: string;
  thanks: string;
}

const ORDERS: ReadonlyArray<CustomerOrder> = [
  {
    id: 'cikorka',
    customer: 'Babička Anička',
    avatar: '👵',
    request: '„Prosím pěkně, čtvrt kila cikorky do hrníčku na nedělní snídaně.“',
    targetGrams: 250,
    itemIcon: '☕',
    itemLabel: 'Cikorka',
    thanks: '„Děkuju, zlatíčko! Ta bude vonět po celé chalupě.“',
  },
  {
    id: 'cukr',
    customer: 'Pekařka Lidka',
    avatar: '👩‍🍳',
    request: '„Kilo? Ne, jen homole cukru na koláč — přesně půl kila.“',
    targetGrams: 500,
    itemIcon: '🧁',
    itemLabel: 'Homole cukru',
    thanks: '„Rovnou do pečení! Na odpoledne upeču meruňkový!“',
  },
  {
    id: 'krizaly',
    customer: 'Tatínek Josífek',
    avatar: '👨‍🌾',
    request: '„Sušené křížaly pro děti na cestu domů, tři sta padesát gramů.“',
    targetGrams: 350,
    itemIcon: '🍎',
    itemLabel: 'Křížaly',
    thanks: '„Výborně, to nám do večera určitě zmizí!“',
  },
  {
    id: 'koreni',
    customer: 'Hospodyně Rozálie',
    avatar: '🧣',
    request: '„Koření na perník a mák — sto padesát gramů, ani o zrnko víc!“',
    targetGrams: 150,
    itemIcon: '✨',
    itemLabel: 'Koření a mák',
    thanks: '„Váha jak z lékárny! Pozdravujte v celém Březně!“',
  },
];

const WEIGHT_OPTIONS: ReadonlyArray<50 | 100 | 250 | 500> = [50, 100, 250, 500];

const WEIGHT_VISUALS: Record<50 | 100 | 250 | 500, { w: number; h: number; label: string }> = {
  50: { w: 24, h: 16, label: '50' },
  100: { w: 30, h: 20, label: '100' },
  250: { w: 38, h: 24, label: '250' },
  500: { w: 46, h: 29, label: '500' },
};

export const OldShopGame: React.FC<OldShopGameProps> = ({ onWin, onCancel }) => {
  const onWinRef = useRef(onWin);
  onWinRef.current = onWin;

  const [orderIdx, setOrderIdx] = useState(0);
  const [weights, setWeights] = useState<Array<50 | 100 | 250 | 500>>([]);
  const [served, setServed] = useState(0);
  const [won, setWon] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; kind: 'neutral' | 'success' | 'error' }>({
    text: 'Naskládejte mosazná závaží na pravou misku tak, aby se váha srovnala!',
    kind: 'neutral',
  });

  const order = ORDERS[Math.min(orderIdx, ORDERS.length - 1)];
  const currentGrams = weights.reduce((sum, w) => sum + w, 0);
  const diff = currentGrams - order.targetGrams;
  const isBalanced = diff === 0;

  // Tilt angle in radians: negative = left pan heavier/lower; positive = right pan heavier/lower
  const rawAngleDeg = Math.max(-14, Math.min(14, (diff / 220) * 14));
  const angleRad = (rawAngleDeg * Math.PI) / 180;

  // Balance beam geometry
  const pivotX = 260;
  const pivotY = 66;
  const armLen = 132;
  const leftX = pivotX - Math.cos(angleRad) * armLen;
  const leftY = pivotY - Math.sin(angleRad) * armLen;
  const rightX = pivotX + Math.cos(angleRad) * armLen;
  const rightY = pivotY + Math.sin(angleRad) * armLen;
  const hangH = 68;

  useEffect(() => {
    if (!won) return undefined;
    const t = window.setTimeout(() => onWinRef.current(), 1050);
    return () => window.clearTimeout(t);
  }, [won]);

  const addWeight = (g: 50 | 100 | 250 | 500) => {
    if (won || transitioning) return;
    if (weights.length >= 10) {
      setFeedback({ text: 'Už je na misce pořádně těsno! Zkuste nějaké závaží ubrat.', kind: 'error' });
      soundEngine.playBeep(false);
      return;
    }
    const next = [...weights, g];
    setWeights(next);
    soundEngine.playClick();
    const sum = next.reduce((s, w) => s + w, 0);
    if (sum === order.targetGrams) {
      setFeedback({ text: 'Cvak! Jazýček vah stojí přesně na nule — klikněte „Zvážit a předat“.', kind: 'success' });
    } else if (sum > order.targetGrams) {
      setFeedback({ text: `Pravá miska převažuje o ${sum - order.targetGrams} g.`, kind: 'neutral' });
    } else {
      setFeedback({ text: `Ještě zbývá dovážit ${order.targetGrams - sum} g.`, kind: 'neutral' });
    }
  };

  const removeWeightAt = (idx: number) => {
    if (won || transitioning) return;
    setWeights((prev) => prev.filter((_, i) => i !== idx));
    soundEngine.playClick();
  };

  const clearWeights = () => {
    if (won || transitioning) return;
    setWeights([]);
    setFeedback({ text: 'Miska je čistá. Zkuste to znovu po svém!', kind: 'neutral' });
    soundEngine.playClick();
  };

  const handleServe = () => {
    if (won || transitioning) return;
    if (isBalanced) {
      soundEngine.playCollect();
      const nextServed = served + 1;
      setServed(nextServed);
      setTransitioning(true);

      if (nextServed >= ORDERS.length) {
        setFeedback({
          text: `${order.thanks} Všichni čtyři zákazníci ze Zubrnic odcházejí spokojeni!`,
          kind: 'success',
        });
        setWon(true);
        soundEngine.playQuestDone();
      } else {
        setFeedback({ text: `${order.thanks} Přichází další zákazník!`, kind: 'success' });
        window.setTimeout(() => {
          setOrderIdx((i) => i + 1);
          setWeights([]);
          setTransitioning(false);
          setFeedback({
            text: 'Naskládejte závaží tak, aby jazýček vah mířil přesně na střed.',
            kind: 'neutral',
          });
        }, 850);
      }
    } else {
      soundEngine.playBeep(false);
      setFeedback({
        text:
          diff < 0
            ? `Ještě malinko přidejte — chybí přesně ${Math.abs(diff)} g!`
            : `Té váhy už je moc — uberte ${diff} g, ať zákazník nepřeplácí!`,
        kind: 'error',
      });
    }
  };

  // Compute stacked visual layout for weights on right pan (up to 2 rows neatly centered)
  const sortedWeights = [...weights].sort((a, b) => b - a);
  const stackPositions: Array<{ idx: number; g: 50 | 100 | 250 | 500; dx: number; dy: number }> = [];
  let rowX = 0;
  let rowIdx = 0;
  const maxRowW = 92;
  const rowItems: Array<Array<{ idx: number; g: 50 | 100 | 250 | 500; w: number; h: number }>> = [[]];
  sortedWeights.forEach((g, idx) => {
    const spec = WEIGHT_VISUALS[g];
    if (rowX + spec.w > maxRowW && rowItems[rowIdx].length > 0) {
      rowIdx += 1;
      rowItems[rowIdx] = [];
      rowX = 0;
    }
    rowItems[rowIdx].push({ idx, g, w: spec.w, h: spec.h });
    rowX += spec.w + 3;
  });
  let accumY = 0;
  rowItems.forEach((row) => {
    const totalW = row.reduce((s, r) => s + r.w, 0) + Math.max(0, row.length - 1) * 3;
    const maxH = row.reduce((m, r) => Math.max(m, r.h), 0);
    let cursor = -totalW / 2;
    row.forEach((item) => {
      stackPositions.push({
        idx: item.idx,
        g: item.g,
        dx: cursor + item.w / 2,
        dy: accumY + item.h / 2,
      });
      cursor += item.w + 3;
    });
    accumY += maxH + 2;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span className="hud-chip chip-meadow">
          🛍️ Obslouženo: {served} / {ORDERS.length}
        </span>
        <span className="hud-chip chip-apricot">Požadavek: {order.targetGrams} g</span>
        <span
          className="hud-chip"
          style={{
            background: isBalanced ? 'var(--meadow-soft)' : 'var(--paper-deep)',
            color: isBalanced ? 'var(--meadow)' : 'var(--ink-soft)',
            border: isBalanced ? '1.5px solid var(--meadow)' : '1px solid transparent',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          Na misce: {currentGrams} g {isBalanced ? '✓' : ''}
        </span>
      </div>

      {/* Customer card */}
      <div className={`canteen-pupil-card ${isBalanced && !won ? '' : won ? 'is-happy' : ''}`}>
        <div className="canteen-pupil-avatar">{order.avatar}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 800, color: 'var(--ink)' }}>
            {order.customer}
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--ink-soft)', marginTop: 2 }}>
            {order.request}
          </div>
        </div>
      </div>

      {/* Brass balance scale SVG */}
      <div
        style={{
          borderRadius: 18,
          overflow: 'hidden',
          border: '2px solid #9a6c20',
          background: 'linear-gradient(180deg, #faf0d8 0%, #f0e1be 72%, #c99e6b 72.5%, #a97a46 100%)',
          boxShadow: 'inset 0 2px 10px rgba(84, 54, 12, 0.14)',
        }}
      >
        <svg viewBox="0 0 520 220" role="img" aria-label="Mosazné kupecké váhy" style={{ display: 'block', width: '100%', height: 'auto' }}>
          <defs>
            <linearGradient id="brassGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#9e6d1d" />
              <stop offset="35%" stopColor="#f2d179" />
              <stop offset="65%" stopColor="#c9932c" />
              <stop offset="100%" stopColor="#7a5111" />
            </linearGradient>
            <linearGradient id="brassPan" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f7df94" />
              <stop offset="55%" stopColor="#d19d34" />
              <stop offset="100%" stopColor="#8a5e16" />
            </linearGradient>
          </defs>

          {/* Subtle vintage shop shelf tins in background */}
          <g opacity="0.32">
            <rect x="28" y="34" width="38" height="44" rx="4" fill="#b5452e" />
            <rect x="74" y="42" width="30" height="36" rx="4" fill="#1f4e79" />
            <rect x="416" y="36" width="36" height="42" rx="4" fill="#2d6a4f" />
            <rect x="460" y="44" width="30" height="34" rx="4" fill="#c97d1d" />
            <rect x="18" y="78" width="102" height="5" rx="2" fill="#7d532a" />
            <rect x="404" y="78" width="102" height="5" rx="2" fill="#7d532a" />
          </g>

          {/* Equilibrium indicator dial arc behind pivot */}
          <path
            d="M 218 118 A 46 46 0 0 1 302 118"
            fill="none"
            stroke="rgba(112, 75, 17, 0.35)"
            strokeWidth="4"
          />
          <circle cx="260" cy="72" r="5" fill={isBalanced ? '#2d6a4f' : '#b5452e'} />
          <text x="260" y="196" textAnchor="middle" fill={isBalanced ? '#164430' : '#4a3110'} fontSize="11.5" fontWeight="800">
            {isBalanced ? '⚖️ ROVNOVÁHA!' : diff < 0 ? '← Zboží táhne dolů' : 'Závaží převažují →'}
          </text>

          {/* Base & vertical brass pillar */}
          <rect x="208" y="168" width="104" height="14" rx="5" fill="url(#brassGrad)" stroke="#6e4a0f" strokeWidth="1.5" />
          <rect x="224" y="158" width="72" height="12" rx="4" fill="url(#brassGrad)" stroke="#6e4a0f" strokeWidth="1.2" />
          <rect x="251" y="64" width="18" height="96" rx="4" fill="url(#brassGrad)" stroke="#6e4a0f" strokeWidth="1.4" />
          {/* Top decorative finial */}
          <circle cx="260" cy="50" r="8" fill="url(#brassGrad)" stroke="#6e4a0f" strokeWidth="1.4" />

          {/* Moving beam */}
          <g
            style={{
              transition: 'all 0.34s cubic-bezier(0.3, 1.35, 0.5, 1)',
            }}
          >
            {/* Pointer needle tilting with beam */}
            <line
              x1={pivotX}
              y1={pivotY}
              x2={pivotX + Math.sin(angleRad) * 44}
              y2={pivotY + Math.cos(angleRad) * 44}
              stroke={isBalanced ? '#2d6a4f' : '#b5452e'}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            {/* Main horizontal balance beam */}
            <line
              x1={leftX}
              y1={leftY}
              x2={rightX}
              y2={rightY}
              stroke="#6e4a0f"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <line
              x1={leftX}
              y1={leftY}
              x2={rightX}
              y2={rightY}
              stroke="url(#brassGrad)"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <circle cx={pivotX} cy={pivotY} r="9" fill="url(#brassGrad)" stroke="#6e4a0f" strokeWidth="1.8" />
            <circle cx={leftX} cy={leftY} r="5" fill="#7a5111" />
            <circle cx={rightX} cy={rightY} r="5" fill="#7a5111" />

            {/* Left hanging pan (commodity) */}
            <g transform={`translate(${leftX}, ${leftY})`}>
              <line x1="0" y1="0" x2="-46" y2={hangH} stroke="#8c6422" strokeWidth="1.8" />
              <line x1="0" y1="0" x2="46" y2={hangH} stroke="#8c6422" strokeWidth="1.8" />
              <line x1="0" y1="0" x2="0" y2={hangH - 2} stroke="#8c6422" strokeWidth="1.4" opacity="0.7" />
              {/* Paper parcel / commodity */}
              <rect x="-34" y={hangH - 36} width="68" height="36" rx="8" fill="#fdf6e7" stroke="#c89d54" strokeWidth="1.6" />
              <text x="0" y={hangH - 18} textAnchor="middle" fontSize="22">
                {order.itemIcon}
              </text>
              <text x="0" y={hangH - 5} textAnchor="middle" fill="#4f3a1c" fontSize="10" fontWeight="800">
                {order.targetGrams} g
              </text>
              {/* Brass saucer pan */}
              <path
                d={`M -52 ${hangH} Q 0 ${hangH + 18} 52 ${hangH} Z`}
                fill="url(#brassPan)"
                stroke="#6e4a0f"
                strokeWidth="1.6"
              />
            </g>

            {/* Right hanging pan (player brass weights) */}
            <g transform={`translate(${rightX}, ${rightY})`}>
              <line x1="0" y1="0" x2="-48" y2={hangH} stroke="#8c6422" strokeWidth="1.8" />
              <line x1="0" y1="0" x2="48" y2={hangH} stroke="#8c6422" strokeWidth="1.8" />
              <line x1="0" y1="0" x2="0" y2={hangH - 2} stroke="#8c6422" strokeWidth="1.4" opacity="0.7" />

              {/* Stacked brass weights */}
              {stackPositions.map((p) => {
                const spec = WEIGHT_VISUALS[p.g];
                const wy = hangH - 2 - p.dy;
                return (
                  <g
                    key={`w-${p.idx}-${p.g}`}
                    transform={`translate(${p.dx}, ${wy})`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => removeWeightAt(p.idx)}
                  >
                    <title>Odebrat {p.g} g</title>
                    {/* Tiny knob */}
                    <circle cx="0" cy={-spec.h / 2 - 2.5} r="3" fill="#d19d34" stroke="#6e4a0f" strokeWidth="1" />
                    {/* Weight body */}
                    <rect
                      x={-spec.w / 2}
                      y={-spec.h / 2}
                      width={spec.w}
                      height={spec.h}
                      rx="3"
                      fill="url(#brassGrad)"
                      stroke="#5e3e0c"
                      strokeWidth="1.3"
                    />
                    <text
                      textAnchor="middle"
                      y="3.5"
                      fill="#2b1b05"
                      fontSize={p.g >= 250 ? '10' : '8.5'}
                      fontWeight="900"
                    >
                      {spec.label}
                    </text>
                  </g>
                );
              })}

              {/* Brass saucer pan */}
              <path
                d={`M -54 ${hangH} Q 0 ${hangH + 18} 54 ${hangH} Z`}
                fill="url(#brassPan)"
                stroke="#6e4a0f"
                strokeWidth="1.6"
              />
            </g>
          </g>
        </svg>
      </div>

      {/* Brass weight selector buttons */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 8,
          }}
        >
          {WEIGHT_OPTIONS.map((g) => (
            <button
              key={g}
              type="button"
              className="btn-paper"
              onClick={() => addWeight(g)}
              disabled={won || transitioning}
              style={{
                minHeight: 48,
                padding: '8px 6px',
                borderRadius: 14,
                background: 'linear-gradient(180deg, #fae7a7 0%, #dda942 100%)',
                border: '2px solid #8a5e16',
                color: '#382204',
                fontSize: 14,
                fontWeight: 800,
                boxShadow: '0 3px 0 #7a5111',
              }}
            >
              +{g} g
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={clearWeights}
            disabled={won || transitioning || weights.length === 0}
          >
            🧹 Odebrat vše
          </button>
          {weights.length > 0 && (
            <span style={{ fontSize: 11.5, color: 'var(--ink-muted)', alignSelf: 'center' }}>
              (nebo klikněte na závaží na misce)
            </span>
          )}
        </div>
      </div>

      <p
        className={`mg-feedback-box ${
          feedback.kind === 'success'
            ? 'status-success'
            : feedback.kind === 'error'
              ? 'status-error'
              : ''
        }`}
        style={{ margin: 0, textAlign: 'center' }}
      >
        {feedback.text}
      </p>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
        <button
          type="button"
          className={isBalanced ? 'btn-meadow' : 'btn-primary'}
          onClick={handleServe}
          disabled={won || transitioning}
          style={{ minHeight: 46 }}
        >
          <span>⚖️</span>
          <span>Zvážit a předat</span>
        </button>
      </div>
    </div>
  );
};
