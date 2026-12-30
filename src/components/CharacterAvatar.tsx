import React, { useEffect, useState } from 'react';

export interface CharacterAvatarProps {
  src?: string;
  name: string;
  size?: number;
  fallbackColor?: string;
  hairColor?: string;
  hatColor?: string;
  initials?: string;
  ring?: 'none' | 'enamel' | 'apricot' | 'meadow';
  hasGlasses?: boolean;
  className?: string;
}

function getInitials(name: string): string {
  const parts = name
    .replace(/^(Paní|Pan|Bc\.|Ing\.)\s+/i, '')
    .trim()
    .split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  src,
  name,
  size = 64,
  fallbackColor = '#d97706',
  hairColor,
  hatColor,
  initials,
  ring = 'none',
  hasGlasses,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const seed = hashSeed(name);
  const labelInitials = initials ?? getInitials(name);
  const skinTone = ['#f5d0b5', '#efc4a4', '#f7d8c2', '#e8b996'][seed % 4];
  const isSvgPortrait = !src || src.startsWith('svg:');
  const svgKind = src?.startsWith('svg:') ? src.slice(4) : null;
  const resolvedHair =
    hairColor ??
    (svgKind === 'milos'
      ? '#6b7280'
      : ['#4a3121', '#6c4830', '#9c6e3b', '#c29b61', '#7d7a75'][seed % 5]);
  const showGlasses =
    hasGlasses ??
    (svgKind === 'karel' || svgKind === 'jana'
      ? true
      : svgKind === 'lucka' || svgKind === 'milos'
        ? false
        : seed % 3 === 1);
  const ringClass = ring !== 'none' ? `ring-${ring}` : '';

  return (
    <div
      className={`char-avatar ${ringClass} ${className}`.trim()}
      style={{ width: size, height: size }}
      title={name}
      aria-label={name}
    >
      {!isSvgPortrait && !imgFailed ? (
        <img
          src={src}
          alt={name}
          onError={() => setImgFailed(true)}
          draggable={false}
        />
      ) : (
        <svg viewBox="0 0 100 100" role="img" aria-label={name}>
          <defs>
            <linearGradient id={`bg-${seed}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fdf8ee" />
              <stop offset="100%" stopColor={fallbackColor} stopOpacity="0.34" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" fill={`url(#bg-${seed})`} />
          {/* Warm Czech summer sun halo */}
          <circle cx="76" cy="24" r="14" fill="#f59e0b" opacity="0.24" />
          {/* Shoulders / shirt */}
          <path
            d="M14 100 C18 74, 34 66, 50 66 C66 66, 82 74, 86 100 Z"
            fill={svgKind === 'jana' ? '#2c7a7b' : svgKind === 'milos' ? '#463932' : fallbackColor}
          />
          {/* Miloš: tailored charcoal/brown castellan jacket, crisp white collar & burgundy scarf/bow-tie */}
          {svgKind === 'milos' && (
            <g>
              {/* Crisp white shirt V */}
              <path d="M40 66 L50 96 L60 66 Z" fill="#fdf8ee" />
              {/* Tailored jacket lapels */}
              <path d="M35 68 L47 99 L38 100 L28 73 Z" fill="#322823" />
              <path d="M65 68 L53 99 L62 100 L72 73 Z" fill="#322823" />
              {/* Subtle tweed pocket square */}
              <path d="M63 85 L68 81 L72 85 Z" fill="#9f2b42" />
              <rect x="62" y="85" width="11" height="2" rx="1" fill="#2b221d" />
              {/* Crisp white shirt collar points */}
              <path d="M39 65 L49 75 L42 76 L37 68 Z" fill="#ffffff" stroke="#e4ded3" strokeWidth="0.7" />
              <path d="M61 65 L51 75 L58 76 L63 68 Z" fill="#ffffff" stroke="#e4ded3" strokeWidth="0.7" />
              {/* Burgundy scarf / bow-tie */}
              <path d="M42 71 L50 74 L42 78 Q39 74.5 42 71 Z" fill="#7f1d32" />
              <path d="M58 71 L50 74 L58 78 Q61 74.5 58 71 Z" fill="#7f1d32" />
              <path d="M47 72 L53 72 L52.5 77 L47.5 77 Z" fill="#9f2b42" />
              {/* Scarf drape tuck */}
              <path d="M46 77 L49 92 L51 92 L54 77 Z" fill="#7f1d32" opacity="0.92" />
            </g>
          )}
          {/* Jana: warm teal cardigan lapel & white blouse */}
          {svgKind === 'jana' && (
            <g>
              <path d="M40 66 L50 96 L60 66 Z" fill="#fdf8ee" opacity="0.96" />
              <path
                d="M36 69 L44 100 M64 69 L56 100"
                stroke="#1d5b5c"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle cx="44" cy="84" r="1.4" fill="#d9a441" />
              <circle cx="44" cy="92" r="1.4" fill="#d9a441" />
              {/* Tiny white chalk smudge on cardigan */}
              <path
                d="M27 83 L33 81.5 M29 86.5 L34.5 85.2"
                stroke="#ffffff"
                strokeWidth="1.9"
                strokeLinecap="round"
                opacity="0.72"
              />
            </g>
          )}
          {/* Collar accent */}
          {svgKind !== 'jana' && svgKind !== 'milos' && (
            <path d="M40 66 L50 77 L60 66 Z" fill="#fdf8ee" opacity="0.92" />
          )}
          {/* Neck */}
          <rect x="43" y="55" width="14" height="15" rx="6" fill={skinTone} />
          {/* Jana: neat hair bun */}
          {svgKind === 'jana' && (
            <g>
              <circle cx="50" cy="14" r="10.5" fill={resolvedHair} />
              <path d="M42 20 Q50 16 58 20" stroke="#e07a5f" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            </g>
          )}
          {/* Hair back */}
          <ellipse cx="50" cy="40" rx="22" ry="22" fill={resolvedHair} />
          {/* Ears */}
          <circle cx="29" cy="43" r="4.5" fill={skinTone} />
          <circle cx="71" cy="43" r="4.5" fill={skinTone} />
          {/* Face */}
          <ellipse cx="50" cy="43" rx="19" ry="21" fill={skinTone} />
          {/* Hair fringe */}
          {svgKind === 'milos' ? (
            <g>
              {/* Neat graying side-parted hair with silver temple streaks */}
              <path
                d="M29 39 C29 20, 44 15, 58 18 C67 20, 72 28, 71 39 C67 30, 59 26, 46 27 C39 28, 33 31, 29 39 Z"
                fill="#5e6570"
              />
              <path
                d="M31 35 C34 25, 43 21, 52 22 C44 24, 37 28, 32 36 Z"
                fill="#9ca3af"
                opacity="0.75"
              />
              <path
                d="M66 30 C69 33, 70 38, 69 43"
                stroke="#9ca3af"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
                opacity="0.8"
              />
              <path
                d="M31 31 C29.5 34, 29.5 38, 30.5 42"
                stroke="#9ca3af"
                strokeWidth="2.2"
                strokeLinecap="round"
                fill="none"
                opacity="0.8"
              />
            </g>
          ) : (
            <path
              d="M30 37 C32 22, 68 20, 70 37 C64 30, 56 29, 48 31 C40 33, 35 32, 30 37 Z"
              fill={resolvedHair}
            />
          )}
          {/* Rosy cheeks */}
          <circle cx="39" cy="48" r="3.4" fill="#e07a5f" opacity="0.34" />
          <circle cx="61" cy="48" r="3.4" fill="#e07a5f" opacity="0.34" />
          {/* Miloš: distinguished graying eyebrows */}
          {svgKind === 'milos' && (
            <g stroke="#5b626c" strokeWidth="2" strokeLinecap="round" fill="none">
              <path d="M38 36 Q43 34 47 36" />
              <path d="M53 36 Q57 34 62 36" />
            </g>
          )}
          {/* Eyes */}
          <circle cx="43" cy="42" r="2.3" fill="#241c15" />
          <circle cx="57" cy="42" r="2.3" fill="#241c15" />
          <circle cx="43.8" cy="41.2" r="0.8" fill="#fff" />
          <circle cx="57.8" cy="41.2" r="0.8" fill="#fff" />
          {/* Glasses */}
          {showGlasses && (
            <g
              fill="none"
              stroke={svgKind === 'jana' ? '#5a3921' : '#241c15'}
              strokeWidth={svgKind === 'jana' ? '2.1' : '1.9'}
              opacity={svgKind === 'jana' ? '0.92' : '0.85'}
            >
              <circle cx="43" cy="42" r={svgKind === 'jana' ? 6.6 : 6} />
              <circle cx="57" cy="42" r={svgKind === 'jana' ? 6.6 : 6} />
              <line x1="49.5" y1="42" x2="50.5" y2="42" />
            </g>
          )}
          {/* Friendly smile */}
          <path
            d="M42 51 Q50 57 58 51"
            fill="none"
            stroke="#5a3324"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          {/* Karel: navy caretaker cap & subtle mustache */}
          {svgKind === 'karel' && (
            <g>
              <path
                d="M41 49.5 Q50 47.2 59 49.5 Q55 51.8 50 50.8 Q45 51.8 41 49.5 Z"
                fill={resolvedHair}
                opacity="0.9"
              />
              <path
                d="M27 30 C29 14, 71 14, 73 30 Z"
                fill="#1e3a5f"
                stroke="#132640"
                strokeWidth="1.5"
              />
              <ellipse cx="50" cy="30.5" rx="25" ry="4.5" fill="#172d4a" />
              <path
                d="M34 31 C40 35, 62 35, 74 32 L72 29 C60 30, 44 30, 34 31 Z"
                fill="#112238"
              />
              <rect x="30" y="25.5" width="40" height="3.2" rx="1.4" fill="#d9a441" opacity="0.9" />
              <circle cx="50" cy="21" r="2.8" fill="#f5c542" stroke="#925d0f" strokeWidth="1" />
            </g>
          )}
          {/* Jarka: tall white chef hat */}
          {svgKind === 'jarka' && (
            <g>
              <circle cx="37" cy="18" r="10.5" fill="#fffdf7" stroke="#d9cfc0" strokeWidth="1.5" />
              <circle cx="50" cy="14" r="12" fill="#fffdf7" stroke="#d9cfc0" strokeWidth="1.5" />
              <circle cx="63" cy="18" r="10.5" fill="#fffdf7" stroke="#d9cfc0" strokeWidth="1.5" />
              <rect x="31" y="19" width="38" height="12" rx="3" fill="#fffdf7" stroke="#d9cfc0" strokeWidth="1.5" />
              <line x1="33" y1="26" x2="67" y2="26" stroke="#e5dbcc" strokeWidth="1.5" />
            </g>
          )}
          {/* Lucka: cheerful beruška / flower hairpin */}
          {svgKind === 'lucka' && (
            <g transform="translate(65,25) rotate(14)">
              <circle cx="0" cy="0" r="6.2" fill="#d63b2f" stroke="#241c15" strokeWidth="1.3" />
              <circle cx="-4.6" cy="-2.2" r="2.4" fill="#241c15" />
              <line x1="-1.5" y1="-5.2" x2="3.8" y2="4.2" stroke="#241c15" strokeWidth="1.2" />
              <circle cx="2" cy="-2.2" r="1.15" fill="#241c15" />
              <circle cx="-1" cy="2.6" r="1.15" fill="#241c15" />
              <circle cx="3.3" cy="1.1" r="0.95" fill="#241c15" />
            </g>
          )}
          {/* Optional generic hat */}
          {!svgKind && hatColor && (
            <g>
              <ellipse cx="50" cy="25" rx="25" ry="5" fill={hatColor} />
              <path d="M32 25 C34 11, 66 11, 68 25 Z" fill={hatColor} />
              <rect x="33" y="21" width="34" height="3.5" rx="1.5" fill="#fdf8ee" opacity="0.7" />
            </g>
          )}
          {/* Tiny initials pill */}
          <g transform="translate(65,73)">
            <rect width="26" height="17" rx="8.5" fill="#fdf8ee" opacity="0.92" />
            <text
              x="13"
              y="12"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="800"
              fill="#241c15"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              {labelInitials}
            </text>
          </g>
        </svg>
      )}
    </div>
  );
};
