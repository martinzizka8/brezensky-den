import React, { useState } from 'react';
import type { RadioVariantId } from '../../types/game';
import { RADIO_VARIANTS } from '../../data/worldContent';
import { soundEngine } from '../../audio/soundEngine';

interface VillageRadioModalProps {
  onWin: (variant: RadioVariantId) => void;
  onCancel: () => void;
}

export const VillageRadioModal: React.FC<VillageRadioModalProps> = ({ onWin, onCancel }) => {
  const variantList = Object.values(RADIO_VARIANTS);
  const [selected, setSelected] = useState<RadioVariantId>(
    variantList[0]?.id ?? 'slavnostni',
  );
  const [broadcasting, setBroadcasting] = useState(false);

  const chosen = RADIO_VARIANTS[selected] ?? variantList[0];

  const handleBroadcast = () => {
    if (broadcasting) return;
    setBroadcasting(true);
    soundEngine.playRadioChime();
    window.setTimeout(() => {
      onWin(selected);
    }, 1050);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          background: 'linear-gradient(135deg, #1f4e79 0%, #2d6a4f 100%)',
          color: '#fffdf7',
          borderRadius: 16,
          padding: '14px 18px',
        }}
      >
        <div style={{ fontSize: 38, lineHeight: 1 }}>🎙️</div>
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.85 }}>
            Obecní úřad Velké Březno • Děčínská 211
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700 }}>
            {broadcasting ? '🔴 PRÁVĚ VYSÍLÁME DO OBCE…' : 'Místní rozhlas je připraven'}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {variantList.map((variant) => {
          const isSel = variant.id === selected;
          return (
            <button
              key={variant.id}
              type="button"
              className={`radio-card ${isSel ? 'selected' : ''}`}
              onClick={() => setSelected(variant.id)}
              disabled={broadcasting}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 14.5 }}>{variant.title}</strong>
                {isSel && (
                  <span className="hud-chip chip-apricot">Vybráno</span>
                )}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--enamel)', marginTop: 2 }}>
                {variant.styleLabel}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 3 }}>
                {variant.preview}
              </div>
            </button>
          );
        })}
      </div>

      {chosen && (
        <div className="mg-note">
          <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
            Náhled hlášení:
          </div>
          <div style={{ fontStyle: 'italic', fontSize: 14, lineHeight: 1.5 }}>
            {chosen.fullText}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" className="btn-ghost" onClick={onCancel} disabled={broadcasting}>
          Odejít
        </button>
        <button type="button" className="btn-primary" onClick={handleBroadcast} disabled={broadcasting}>
          <span>📢</span>
          <span>{broadcasting ? 'Cink… vysíláme!' : 'Odvysílat do obce'}</span>
        </button>
      </div>
    </div>
  );
};
