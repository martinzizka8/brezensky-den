import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface PanoramaLookoutGameProps {
  onWin: () => void;
  onCancel: () => void;
}

type LookoutTargetId = 'zamek' | 'pivovar' | 'privoz' | 'ropik';

interface LookoutTarget {
  id: LookoutTargetId;
  name: string;
  clue: string;
  foundFact: string;
  hint: string;
  cx: number;
  cy: number;
  hitR: number;
}

const TARGETS: ReadonlyArray<LookoutTarget> = [
  {
    id: 'zamek',
    name: 'Státní zámek Velké Březno',
    clue: '„Nejdřív mrkni na svah nad řekou — bílá empírová budova s červenou střechou, kde kdysi vládli Chotkové.“',
    foundFact: 'Přesně! Empírový zámek z 19. století shlíží z parku přímo na údolí Labe.',
    hint: 'Hledej nahoře vlevo na zalesněném kopci.',
    cx: 158,
    cy: 152,
    hitR: 48,
  },
  {
    id: 'pivovar',
    name: 'Pivovar Březňák',
    clue: '„A co ten vysoký cihlový komín v údolí? Tam vaří poctivé Březňákovské už od roku 1753!“',
    foundFact: 'Výborně! Historický červenocihlový pivovar je srdcem Velkého Března.',
    hint: 'Podívej se víc doprava pod kopce u železnice.',
    cx: 452,
    cy: 162,
    hitR: 46,
  },
  {
    id: 'privoz',
    name: 'Přívoz přes Labe',
    clue: '„Teď sjeď čočkou dolů na modrou stuhu Labe. Vidíš bílou loďku zavěšenou na ocelovém laně?“',
    foundFact: 'Máš ho! Přívoz spojuje Velké Březno a Povrly bez jediného mostu.',
    hint: 'Mrkni doprostřed řeky Labe mezi dvě ocelové věže.',
    cx: 320,
    cy: 238,
    hitR: 44,
  },
  {
    id: 'ropik',
    name: 'Bunkr Řopík vz. 37',
    clue: '„Poslední úkol pro ostříží zrak: malý šedý betonový bunkřík hned u cyklostezky na našem břehu!“',
    foundFact: 'Oko jak sokol! Lehké opevnění vz. 37 hlídá Labskou stezku dodnes.',
    hint: 'Prohledej pravý dolní okraj louky u stezky.',
    cx: 508,
    cy: 274,
    hitR: 42,
  },
];

export const PanoramaLookoutGame: React.FC<PanoramaLookoutGameProps> = ({ onWin, onCancel }) => {
  const onWinRef = useRef(onWin);
  onWinRef.current = onWin;

  const [currentIdx, setCurrentIdx] = useState(0);
  const [found, setFound] = useState<LookoutTargetId[]>([]);
  const [misses, setMisses] = useState(0);
  const [wrongPulse, setWrongPulse] = useState<{ x: number; y: number; key: number } | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; kind: 'neutral' | 'success' | 'error' }>({
    text: 'Klepněte do výhledu z dalekohledu na místo, které popisuje Klára.',
    kind: 'neutral',
  });
  const [won, setWon] = useState(false);

  const currentTarget = TARGETS[Math.min(currentIdx, TARGETS.length - 1)];

  useEffect(() => {
    if (!won) return undefined;
    const t = window.setTimeout(() => onWinRef.current(), 1050);
    return () => window.clearTimeout(t);
  }, [won]);

  const handleSpotClick = (id: LookoutTargetId) => {
    if (won) return;
    const target = TARGETS.find((t) => t.id === id);
    if (!target) return;

    if (found.includes(id)) {
      setFeedback({ text: `Tady už máte odškrtnuto: ${target.name}. Hledáme ještě: ${currentTarget.name}!`, kind: 'neutral' });
      soundEngine.playClick();
      return;
    }

    if (id === currentTarget.id) {
      soundEngine.playCollect();
      const nextFound = [...found, id];
      setFound(nextFound);
      setMisses(0);

      if (nextFound.length >= TARGETS.length) {
        setFeedback({
          text: `${target.foundFact} Všechny čtyři dominanty Velkého Března jsou objeveny!`,
          kind: 'success',
        });
        setWon(true);
        soundEngine.playQuestDone();
      } else {
        setFeedback({ text: target.foundFact, kind: 'success' });
        setCurrentIdx((idx) => idx + 1);
      }
    } else {
      soundEngine.playBeep(false);
      const nextMisses = misses + 1;
      setMisses(nextMisses);
      setWrongPulse({ x: target.cx, y: target.cy, key: Date.now() });
      setFeedback({
        text: `Pěkný úlovek, to je ale ${target.name}. ${nextMisses >= 2 ? `Nápověda: ${currentTarget.hint}` : 'Teď zkus jiný kout údolí!'}`,
        kind: 'error',
      });
    }
  };

  const handleBackgroundClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (won) return;
    if ((e.target as Element).closest('[data-landmark]')) return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 640;
    const y = ((e.clientY - rect.top) / rect.height) * 340;
    soundEngine.playBeep(false);
    const nextMisses = misses + 1;
    setMisses(nextMisses);
    setWrongPulse({ x, y, key: Date.now() });
    setFeedback({
      text:
        nextMisses >= 2
          ? `Tady jsou jen louky a kopce Českého středohoří. Nápověda: ${currentTarget.hint}`
          : 'Tady jsou jen louky, lesy a řeka — mrkněte dalekohledem blíž ke stavbám!',
      kind: 'error',
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span className="hud-chip chip-meadow">
          🔭 Objeveno: {found.length} / {TARGETS.length}
        </span>
        <span className="hud-chip chip-apricot">Kozí vrch · 379 m n. m. · směr JZ</span>
      </div>

      {/* Klára's clue card */}
      <div className="mg-note" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <span style={{ fontSize: 24, lineHeight: 1 }} aria-hidden="true">
          {won ? '🎉' : '👩‍🦳'}
        </span>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#9a5100', marginBottom: 2 }}>
            {won ? 'Klára jásá' : `Klářina nápověda (${currentIdx + 1}/${TARGETS.length})`}
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>
            {won
              ? '„Perfektní výhled! Teď už znáš celé Velké Březno z ptačí perspektivy.“'
              : currentTarget.clue}
          </div>
        </div>
      </div>

      {/* Panorama SVG */}
      <div
        style={{
          position: 'relative',
          borderRadius: 20,
          overflow: 'hidden',
          border: '3px solid #57412c',
          boxShadow: '0 10px 26px rgba(36, 28, 21, 0.28)',
          background: '#1e1914',
        }}
      >
        <svg
          viewBox="0 0 640 340"
          role="img"
          aria-label="Panoramatický výhled z Kozího vrchu na Velké Březno"
          onClick={handleBackgroundClick}
          style={{ display: 'block', width: '100%', height: 'auto', cursor: 'crosshair', touchAction: 'manipulation' }}
        >
          <defs>
            <linearGradient id="panSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7dbbe6" />
              <stop offset="52%" stopColor="#cbe6f7" />
              <stop offset="100%" stopColor="#f8edd2" />
            </linearGradient>
            <linearGradient id="panRiver" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#28749c" />
              <stop offset="50%" stopColor="#3b97c2" />
              <stop offset="100%" stopColor="#2d81ab" />
            </linearGradient>
            <linearGradient id="panHillFar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6c8fa0" />
              <stop offset="100%" stopColor="#9ab2b8" />
            </linearGradient>
            <linearGradient id="panHillMid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5e8d5d" />
              <stop offset="100%" stopColor="#89b576" />
            </linearGradient>
            <linearGradient id="panMeadow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8ec06f" />
              <stop offset="100%" stopColor="#689f54" />
            </linearGradient>
            <radialGradient id="binoVignette" cx="50%" cy="50%" r="55%">
              <stop offset="58%" stopColor="rgba(30,22,14,0)" />
              <stop offset="84%" stopColor="rgba(30,22,14,0.38)" />
              <stop offset="100%" stopColor="rgba(20,15,10,0.82)" />
            </radialGradient>
            <clipPath id="binoDoubleClip">
              <circle cx="215" cy="170" r="196" />
              <circle cx="425" cy="170" r="196" />
            </clipPath>
          </defs>

          {/* Clipped binocular scene */}
          <g clipPath="url(#binoDoubleClip)">
            {/* Sky */}
            <rect x="0" y="0" width="640" height="340" fill="url(#panSky)" />

            {/* Soft sun glow */}
            <circle cx="112" cy="58" r="34" fill="#fff6d6" opacity="0.7" />
            <circle cx="112" cy="58" r="18" fill="#fffbe8" opacity="0.95" />

            {/* Clouds */}
            <g fill="#ffffff" opacity="0.82">
              <ellipse cx="265" cy="56" rx="34" ry="12" />
              <ellipse cx="288" cy="48" rx="22" ry="11" />
              <ellipse cx="485" cy="64" rx="40" ry="13" />
              <ellipse cx="515" cy="55" rx="24" ry="11" />
            </g>

            {/* Distant volcanic cones of České středohoří */}
            <path
              d="M0 155 Q70 112 135 128 Q205 92 268 124 Q330 62 396 122 Q458 102 528 118 Q585 88 640 128 L640 200 L0 200 Z"
              fill="url(#panHillFar)"
              opacity="0.86"
            />

            {/* Mid forested ridges */}
            <path
              d="M0 165 Q95 118 205 148 Q315 124 420 144 Q535 118 640 152 L640 240 L0 240 Z"
              fill="url(#panHillMid)"
            />

            {/* Subtle sunlit valley meadow behind river */}
            <path
              d="M0 185 Q180 174 340 188 Q490 178 640 194 L640 246 L0 246 Z"
              fill="#97c47a"
            />

            {/* Winding Labe River */}
            <path
              d="M0 218 Q130 202 260 222 Q390 244 510 216 Q585 200 640 212 L640 258 Q565 246 495 262 Q370 282 245 256 Q125 236 0 252 Z"
              fill="url(#panRiver)"
            />
            {/* River shimmer lines */}
            <g stroke="rgba(255,255,255,0.42)" strokeWidth="2" strokeLinecap="round">
              <path d="M58 232 Q84 228 108 232" fill="none" />
              <path d="M192 238 Q224 234 252 240" fill="none" />
              <path d="M388 250 Q420 246 452 250" fill="none" />
              <path d="M542 228 Q574 224 600 228" fill="none" />
            </g>

            {/* Foreground lush meadow & Labská stezka bike path */}
            <path
              d="M0 250 Q140 236 270 256 Q390 278 510 256 Q585 244 640 254 L640 340 L0 340 Z"
              fill="url(#panMeadow)"
            />
            {/* Labská stezka ribbon */}
            <path
              d="M0 286 Q180 264 345 292 Q475 314 640 280"
              fill="none"
              stroke="#e5d7bd"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M0 286 Q180 264 345 292 Q475 314 640 280"
              fill="none"
              stroke="#cbbba0"
              strokeWidth="1.5"
              strokeDasharray="8 8"
            />

            {/* Scattered village roofs & tiny cottages */}
            <g opacity="0.9">
              <rect x="242" y="170" width="22" height="13" fill="#fdf6e7" stroke="#c8b89a" strokeWidth="1" />
              <polygon points="239,170 253,160 267,170" fill="#c2593f" />
              <rect x="272" y="176" width="18" height="11" fill="#f7edda" stroke="#c8b89a" strokeWidth="1" />
              <polygon points="270,176 281,168 292,176" fill="#a84933" />
              <rect x="372" y="172" width="20" height="12" fill="#fffaf0" stroke="#c8b89a" strokeWidth="1" />
              <polygon points="369,172 382,163 395,172" fill="#b54d34" />
            </g>

            {/* Tree clusters (park around chateau + riverbank) */}
            <g fill="#3a6b3e">
              <circle cx="96" cy="176" r="14" />
              <circle cx="114" cy="180" r="12" />
              <circle cx="212" cy="176" r="14" />
              <circle cx="228" cy="182" r="11" />
              <circle cx="408" cy="182" r="11" />
              <circle cx="516" cy="178" r="13" />
              <circle cx="72" cy="296" r="18" />
              <circle cx="98" cy="306" r="14" />
              <circle cx="578" cy="300" r="16" />
              <circle cx="604" cy="292" r="19" />
            </g>
            <g fill="#538f51">
              <circle cx="92" cy="171" r="9" />
              <circle cx="209" cy="172" r="9" />
              <circle cx="68" cy="291" r="11" />
              <circle cx="575" cy="295" r="10" />
            </g>

            {/* ===== LANDMARK 1: Státní zámek Velké Březno ===== */}
            <g
              data-landmark="zamek"
              onClick={() => handleSpotClick('zamek')}
              style={{ cursor: 'pointer' }}
            >
              {/* Park terrace */}
              <rect x="116" y="172" width="84" height="7" rx="3" fill="#cfc1a5" />
              {/* Main white empire chateau body */}
              <rect x="122" y="138" width="72" height="35" rx="2" fill="#fdfaf2" stroke="#9e8f76" strokeWidth="1.5" />
              {/* Side wings */}
              <rect x="112" y="146" width="14" height="27" fill="#f7f1e3" stroke="#9e8f76" strokeWidth="1.2" />
              <rect x="190" y="146" width="14" height="27" fill="#f7f1e3" stroke="#9e8f76" strokeWidth="1.2" />
              {/* Iconic red hipped roof */}
              <polygon points="116,138 134,124 182,124 200,138" fill="#b9412b" stroke="#7d291a" strokeWidth="1.3" />
              <polygon points="109,146 118,137 126,146" fill="#c74c34" />
              <polygon points="190,146 198,137 207,146" fill="#c74c34" />
              {/* Central pediment */}
              <polygon points="146,138 158,129 170,138" fill="#fdfaf2" stroke="#9e8f76" strokeWidth="1.2" />
              {/* Windows */}
              <g fill="#425d70">
                {[128, 138, 148, 158, 168, 178].map((wx) => (
                  <React.Fragment key={wx}>
                    <rect x={wx} y="144" width="5" height="7" rx="1" />
                    <rect x={wx} y="156" width="5" height="8" rx="1" />
                  </React.Fragment>
                ))}
              </g>
              {/* Generous invisible hit circle */}
              <circle cx="158" cy="152" r="48" fill="transparent" />
            </g>

            {/* ===== LANDMARK 2: Pivovar Březňák ===== */}
            <g
              data-landmark="pivovar"
              onClick={() => handleSpotClick('pivovar')}
              style={{ cursor: 'pointer' }}
            >
              {/* Tall red-brick chimney with gentle smoke */}
              <g fill="#ffffff" opacity="0.55">
                <circle cx="481" cy="108" r="6" />
                <circle cx="490" cy="101" r="8" />
                <circle cx="501" cy="96" r="6" />
              </g>
              <polygon points="471,176 474,114 484,114 487,176" fill="#9c3f2e" stroke="#682418" strokeWidth="1.3" />
              <rect x="472.5" y="114" width="13" height="5" fill="#f3e5c7" />
              {/* Main red-brick brewery halls */}
              <rect x="418" y="152" width="56" height="32" fill="#a84331" stroke="#682418" strokeWidth="1.4" />
              <polygon points="415,152 446,138 477,152" fill="#6b4432" stroke="#452b1f" strokeWidth="1.2" />
              {/* Malt tower */}
              <rect x="424" y="138" width="18" height="46" fill="#b44b37" stroke="#682418" strokeWidth="1.3" />
              <polygon points="421,138 433,128 445,138" fill="#5b3a2b" />
              {/* Arched brewery windows */}
              <g fill="#f5e3be">
                <rect x="447" y="160" width="6" height="10" rx="3" />
                <rect x="458" y="160" width="6" height="10" rx="3" />
                <rect x="430" y="146" width="6" height="9" rx="3" />
              </g>
              {/* Small gold sign plaque */}
              <rect x="444" y="175" width="24" height="5" rx="1" fill="#eab308" />
              <circle cx="452" cy="162" r="46" fill="transparent" />
            </g>

            {/* ===== LANDMARK 3: Přívoz přes Labe ===== */}
            <g
              data-landmark="privoz"
              onClick={() => handleSpotClick('privoz')}
              style={{ cursor: 'pointer' }}
            >
              {/* Both bank steel pylons */}
              <rect x="315" y="196" width="5" height="22" fill="#4b5563" />
              <rect x="322" y="254" width="5" height="22" fill="#4b5563" />
              {/* Overhead steel ferry cable */}
              <line x1="317.5" y1="198" x2="324.5" y2="256" stroke="#1f2937" strokeWidth="2.2" />
              {/* Ferry wake */}
              <ellipse cx="320" cy="247" rx="18" ry="4.5" fill="rgba(255,255,255,0.45)" />
              {/* White ferry boat */}
              <polygon points="298,242 303,233 338,233 344,242 339,248 302,248" fill="#fdfaf2" stroke="#1f4e79" strokeWidth="2" />
              {/* Cabin */}
              <rect x="310" y="226" width="16" height="9" rx="1.5" fill="#1f4e79" />
              <rect x="313" y="228" width="10" height="4" fill="#bae6fd" />
              {/* Tether to cable */}
              <line x1="320" y1="224" x2="321" y2="233" stroke="#b5452e" strokeWidth="1.8" />
              <circle cx="320" cy="238" r="44" fill="transparent" />
            </g>

            {/* ===== LANDMARK 4: Bunkr Řopík vz. 37 ===== */}
            <g
              data-landmark="ropik"
              onClick={() => handleSpotClick('ropik')}
              style={{ cursor: 'pointer' }}
            >
              {/* Shadow */}
              <ellipse cx="508" cy="285" rx="22" ry="6" fill="rgba(30,40,25,0.35)" />
              {/* Concrete bunker body */}
              <path
                d="M489 283 L489 266 Q508 258 527 266 L527 283 Z"
                fill="#8e9499"
                stroke="#4b5258"
                strokeWidth="1.8"
              />
              {/* Grass camouflage tuft on top */}
              <path
                d="M487 267 Q508 256 529 267 Q518 263 508 265 Q497 263 487 267 Z"
                fill="#4d7f48"
              />
              {/* Iconic dark firing embrasure slits */}
              <rect x="496" y="271" width="9" height="4.2" rx="1" fill="#1f2428" />
              <rect x="512" y="271" width="9" height="4.2" rx="1" fill="#1f2428" />
              {/* Heavy concrete entrance ledge */}
              <rect x="504" y="277" width="8" height="6" fill="#687076" />
              <circle cx="508" cy="274" r="42" fill="transparent" />
            </g>

            {/* Found checkmark stamps & enamel tags */}
            {TARGETS.filter((t) => found.includes(t.id)).map((t) => (
              <g key={`found-${t.id}`} transform={`translate(${t.cx}, ${t.cy})`} style={{ pointerEvents: 'none' }}>
                <circle r="26" fill="none" stroke="#4ade80" strokeWidth="3" opacity="0.85">
                  <animate attributeName="r" values="22;30;22" dur="2.2s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.9;0.25;0.9" dur="2.2s" repeatCount="indefinite" />
                </circle>
                <circle cx="20" cy="-20" r="11" fill="#2d6a4f" stroke="#fffdf7" strokeWidth="2" />
                <text x="20" y="-16" textAnchor="middle" fill="#fffdf7" fontSize="12" fontWeight="900">
                  ✓
                </text>
                <g transform="translate(0, 32)">
                  <rect x="-54" y="-9" width="108" height="17" rx="8.5" fill="rgba(21,54,84,0.9)" stroke="#fffdf7" strokeWidth="1.2" />
                  <text textAnchor="middle" y="3" fill="#fffdf7" fontSize="8.8" fontWeight="800">
                    {t.name.replace('Státní ', '').replace(' vz. 37', '')}
                  </text>
                </g>
              </g>
            ))}

            {/* Wrong click gentle ripple */}
            {wrongPulse && (
              <g key={wrongPulse.key} transform={`translate(${wrongPulse.x}, ${wrongPulse.y})`} style={{ pointerEvents: 'none' }}>
                <circle r="8" fill="none" stroke="#ef4444" strokeWidth="3">
                  <animate attributeName="r" from="6" to="28" dur="0.5s" fill="freeze" />
                  <animate attributeName="opacity" from="1" to="0" dur="0.5s" fill="freeze" />
                </circle>
                <text y="5" textAnchor="middle" fill="#fee2e2" fontSize="16" fontWeight="900">
                  <animate attributeName="opacity" from="1" to="0" dur="0.6s" fill="freeze" />
                  ×
                </text>
              </g>
            )}

            {/* Warm binocular vignette */}
            <rect x="0" y="0" width="640" height="340" fill="url(#binoVignette)" style={{ pointerEvents: 'none' }} />
          </g>

          {/* Subtle binocular brass rim */}
          <g fill="none" stroke="#8a6a3f" strokeWidth="4" opacity="0.7" style={{ pointerEvents: 'none' }}>
            <circle cx="215" cy="170" r="196" />
            <circle cx="425" cy="170" r="196" />
          </g>

          {/* Compass degree reticle at top */}
          <g style={{ pointerEvents: 'none' }} opacity="0.88">
            <rect x="242" y="10" width="156" height="22" rx="11" fill="rgba(28, 22, 16, 0.72)" stroke="rgba(255,245,220,0.45)" strokeWidth="1" />
            <text x="320" y="25" textAnchor="middle" fill="#fef3c7" fontSize="10.5" fontWeight="800" letterSpacing="1">
              Z · 225° JZ · V
            </text>
          </g>

          {/* Subtle central crosshair */}
          <g stroke="rgba(255,252,240,0.35)" strokeWidth="1.2" style={{ pointerEvents: 'none' }}>
            <line x1="312" y1="170" x2="328" y2="170" />
            <line x1="320" y1="162" x2="320" y2="178" />
          </g>
        </svg>
      </div>

      {/* Checklist chips */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
        {TARGETS.map((t) => {
          const isFound = found.includes(t.id);
          return (
            <span
              key={t.id}
              className="hud-chip"
              style={{
                background: isFound ? 'var(--meadow-soft)' : 'var(--paper-warm)',
                color: isFound ? 'var(--meadow)' : 'var(--ink-muted)',
                border: isFound ? '1.5px solid var(--meadow)' : '1px dashed rgba(36,28,21,0.2)',
              }}
            >
              {isFound ? '✅' : '○'} {t.name.replace('Státní ', '').replace(' vz. 37', '')}
            </span>
          );
        })}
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

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
        {!won && misses >= 1 && (
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--enamel)' }}>
            💡 {currentTarget.hint}
          </span>
        )}
      </div>
    </div>
  );
};
