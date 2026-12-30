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
  const resolvedHair =
    hairColor ?? ['#4a3121', '#6c4830', '#9c6e3b', '#c29b61', '#7d7a75'][seed % 5];
  const showGlasses = hasGlasses ?? seed % 3 === 1;
  const ringClass = ring !== 'none' ? `ring-${ring}` : '';

  return (
    <div
      className={`char-avatar ${ringClass} ${className}`.trim()}
      style={{ width: size, height: size }}
      title={name}
      aria-label={name}
    >
      {src && !imgFailed ? (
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
            fill={fallbackColor}
          />
          {/* Collar accent */}
          <path d="M40 66 L50 77 L60 66 Z" fill="#fdf8ee" opacity="0.92" />
          {/* Neck */}
          <rect x="43" y="55" width="14" height="15" rx="6" fill={skinTone} />
          {/* Hair back */}
          <ellipse cx="50" cy="40" rx="22" ry="22" fill={resolvedHair} />
          {/* Ears */}
          <circle cx="29" cy="43" r="4.5" fill={skinTone} />
          <circle cx="71" cy="43" r="4.5" fill={skinTone} />
          {/* Face */}
          <ellipse cx="50" cy="43" rx="19" ry="21" fill={skinTone} />
          {/* Hair fringe */}
          <path
            d="M30 37 C32 22, 68 20, 70 37 C64 30, 56 29, 48 31 C40 33, 35 32, 30 37 Z"
            fill={resolvedHair}
          />
          {/* Rosy cheeks */}
          <circle cx="39" cy="48" r="3.4" fill="#e07a5f" opacity="0.34" />
          <circle cx="61" cy="48" r="3.4" fill="#e07a5f" opacity="0.34" />
          {/* Eyes */}
          <circle cx="43" cy="42" r="2.3" fill="#241c15" />
          <circle cx="57" cy="42" r="2.3" fill="#241c15" />
          <circle cx="43.8" cy="41.2" r="0.8" fill="#fff" />
          <circle cx="57.8" cy="41.2" r="0.8" fill="#fff" />
          {/* Glasses */}
          {showGlasses && (
            <g fill="none" stroke="#241c15" strokeWidth="1.9" opacity="0.85">
              <circle cx="43" cy="42" r="6" />
              <circle cx="57" cy="42" r="6" />
              <line x1="49" y1="42" x2="51" y2="42" />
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
          {/* Optional hat */}
          {hatColor && (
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
