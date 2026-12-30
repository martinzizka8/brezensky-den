import React from 'react';
import type { GameState, RadioVariantId } from '../types/game';
import { COLLECTIBLES, HEROES, POSTCARDS, QUEST_ORDER, RADIO_VARIANTS } from '../data/worldContent';
import { CharacterAvatar } from './CharacterAvatar';

interface EndingModalProps {
  gameState: GameState;
  onContinueRoam: () => void;
  onRestart: () => void;
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min === 0) return `${sec} s`;
  return `${min} min ${sec} s`;
}

function getRadioTitle(variantId: RadioVariantId | null): string {
  if (!variantId) return 'Zatím nevysíláno';
  return RADIO_VARIANTS[variantId]?.title ?? variantId;
}

export const EndingModal: React.FC<EndingModalProps> = ({
  gameState,
  onContinueRoam,
  onRestart,
}) => {
  const hero = HEROES[gameState.heroId];
  const questsDone = QUEST_ORDER.filter((q) => gameState.quests[q].status === 'completed').length;
  const elapsed = (gameState.finishedAt ?? Date.now()) - gameState.startedAt;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Zámecká slavnost">
      <div className="paper-modal compact" style={{ maxWidth: 680 }}>
        <div
          style={{
            padding: '26px 26px 18px',
            background:
              'linear-gradient(135deg, #f59e0b 0%, #d97706 42%, #1f4e79 100%)',
            color: '#fffdf7',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 12px',
              borderRadius: 999,
              background: 'rgba(255,253,247,0.2)',
              fontSize: 11.5,
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: 8,
            }}
          >
            Zlatá hodinka nad Labem
          </div>
          <h2
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 34,
              margin: '0 0 6px',
              lineHeight: 1.08,
            }}
          >
            🎉 Zámecká slavnost je zachráněna!
          </h2>
          <p style={{ margin: 0, fontSize: 14.5, opacity: 0.94 }}>
            Celé Velké Březno vám tleská. Babička nese meruňkový koláč, Hurvínek píská do údolí a
            Ferdinand konečně pózuje fotografům.
          </p>
        </div>

        <div className="modal-body" style={{ textAlign: 'center' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 12,
              background: 'var(--paper-warm)',
              borderRadius: 999,
              padding: '6px 18px 6px 6px',
              border: 'var(--border-paper)',
              marginBottom: 8,
            }}
          >
            <CharacterAvatar
              src={hero.portrait}
              name={hero.name}
              size={48}
              fallbackColor={hero.shirtColor}
              hairColor={hero.hairColor}
              ring="apricot"
            />
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>{hero.name}</div>
              <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>
                Čestný zvoník a posel Velkého Března
              </div>
            </div>
          </div>

          <div className="ending-stats">
            <div className="ending-stat">
              <div className="ending-stat-value">
                {questsDone} / {QUEST_ORDER.length}
              </div>
              <div className="ending-stat-label">Splněných úkolů</div>
            </div>
            <div className="ending-stat">
              <div className="ending-stat-value">{formatDuration(elapsed)}</div>
              <div className="ending-stat-label">Čas v obci</div>
            </div>
            <div className="ending-stat">
              <div className="ending-stat-value">
                {gameState.unlockedPostcards.length} / {Object.keys(POSTCARDS).length}
              </div>
              <div className="ending-stat-label">Pohlednic</div>
            </div>
            <div className="ending-stat">
              <div className="ending-stat-value">
                {gameState.collectiblesFound.length} / {COLLECTIBLES.length}
              </div>
              <div className="ending-stat-label">Tajných pokladů</div>
            </div>
            <div className="ending-stat">
              <div className="ending-stat-value">
                {gameState.discoveredLandmarks.length} / {Object.keys(POSTCARDS).length}
              </div>
              <div className="ending-stat-label">Objevených míst</div>
            </div>
            <div className="ending-stat">
              <div className="ending-stat-value" style={{ fontSize: 15, paddingTop: 6 }}>
                {getRadioTitle(gameState.radioVariant)}
              </div>
              <div className="ending-stat-label">Hlášení rozhlasu</div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 10,
              justifyContent: 'center',
              marginTop: 18,
            }}
          >
            <button type="button" className="btn-meadow" onClick={onContinueRoam}>
              <span>🚲</span>
              <span>Procházet se dál po Březně</span>
            </button>
            <button type="button" className="btn-primary" onClick={onRestart}>
              <span>☀️</span>
              <span>Začít nový den</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
