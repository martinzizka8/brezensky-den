import type { PolaroidPhoto } from '../types/game';

export interface PolaroidToastProps {
  photo: PolaroidPhoto;
  onOpenAlbum: () => void;
  onDismiss: () => void;
}

export function PolaroidToast({ photo, onOpenAlbum, onDismiss }: PolaroidToastProps) {
  return (
    <aside
      className="polaroid-toast"
      role="status"
      aria-live="polite"
      aria-label={`Nová fotka: ${photo.caption}`}
      style={{
        position: 'fixed',
        right: 'calc(16px + env(safe-area-inset-right))',
        bottom: 'calc(84px + env(safe-area-inset-bottom))',
        zIndex: 42,
        width: 224,
        pointerEvents: 'auto',
      }}
    >
      <div
        className="polaroid-card"
        style={{
          position: 'relative',
          background: '#fffdf8',
          border: '1.5px solid rgba(36, 28, 21, 0.14)',
          borderRadius: 6,
          padding: '9px 9px 11px',
          boxShadow: '0 14px 32px rgba(24, 18, 12, 0.28), 0 2px 6px rgba(24, 18, 12, 0.12)',
          transform: 'rotate(-2.4deg)',
          transformOrigin: 'center bottom',
          transition: 'transform 0.18s ease',
        }}
      >
        <button
          type="button"
          className="polaroid-close"
          onClick={onDismiss}
          aria-label="Zavřít náhled fotky"
          style={{
            position: 'absolute',
            top: -10,
            right: -10,
            width: 26,
            height: 26,
            borderRadius: '50%',
            border: '1.5px solid rgba(36, 28, 21, 0.2)',
            background: 'var(--paper, #fdf8ee)',
            color: 'var(--ink-soft, #57483b)',
            fontSize: 16,
            fontWeight: 800,
            lineHeight: 1,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 10px rgba(24, 18, 12, 0.18)',
            padding: 0,
          }}
        >
          ×
        </button>

        <div
          className="polaroid-frame"
          style={{
            borderRadius: 2,
            overflow: 'hidden',
            background: '#241c15',
            border: '1px solid rgba(36, 28, 21, 0.12)',
            aspectRatio: '4 / 3',
          }}
        >
          <img
            src={photo.dataUrl}
            alt={photo.caption}
            className="polaroid-photo"
            style={{
              display: 'block',
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        </div>

        <p
          className="polaroid-caption"
          style={{
            margin: '8px 2px 9px',
            fontFamily: "'Fraunces', Georgia, 'Times New Roman', serif",
            fontStyle: 'italic',
            fontSize: 13,
            fontWeight: 600,
            lineHeight: 1.28,
            color: 'var(--ink, #241c15)',
            textAlign: 'center',
          }}
        >
          {photo.caption}
        </p>

        <div className="polaroid-actions" style={{ display: 'flex', justifyContent: 'center' }}>
          <button
            type="button"
            className="btn-paper polaroid-album-btn"
            onClick={onOpenAlbum}
            style={{
              padding: '5px 12px',
              fontSize: 11.5,
              borderColor: 'rgba(31, 78, 121, 0.28)',
              color: 'var(--enamel, #1f4e79)',
            }}
          >
            📸 Otevřít album
          </button>
        </div>
      </div>
    </aside>
  );
}
