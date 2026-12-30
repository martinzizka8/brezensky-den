import React, { useEffect } from 'react';
import type { ActiveDialogue, DialogueChoice, HeroId } from '../types/game';
import { HEROES, NPCS } from '../data/worldContent';
import { CharacterAvatar } from './CharacterAvatar';

interface DialogueModalProps {
  dialogue: ActiveDialogue;
  heroId: HeroId;
  onChoose: (choice: DialogueChoice) => void;
  onClose: () => void;
}

const MOOD_LABELS: Record<string, { label: string; emoji: string }> = {
  happy: { label: 'S úsměvem', emoji: '😊' },
  funny: { label: 'Šibalsky', emoji: '😄' },
  surprised: { label: 'Překvapeně', emoji: '😮' },
  proud: { label: 'Hrdě', emoji: '🌟' },
  neutral: { label: 'Klidně', emoji: '💬' },
};

export const DialogueModal: React.FC<DialogueModalProps> = ({
  dialogue,
  heroId,
  onChoose,
  onClose,
}) => {
  const npc = NPCS[dialogue.npcId];
  const hero = HEROES[heroId];
  const node = dialogue.nodes[dialogue.currentNodeId];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!node) return null;

  const isNpcSpeaking = node.speaker === 'npc';
  const isHeroSpeaking = node.speaker === 'hero';
  const moodInfo = node.mood ? MOOD_LABELS[node.mood] : undefined;
  const displayName =
    node.speakerName ??
    (isHeroSpeaking ? hero.name : isNpcSpeaking ? npc.name : 'Z Velkého Března');

  return (
    <div
      className="dialogue-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Rozhovor s ${npc.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialogue-card" style={{ position: 'relative' }}>
        <span className="dialogue-esc-hint">
          <span className="kbd">Esc</span> zavřít
        </span>

        {/* NPC portrait */}
        <div className={`dialogue-speaker-col ${isHeroSpeaking ? 'dimmed' : ''}`}>
          <CharacterAvatar
            src={npc.portrait}
            name={npc.name}
            size={84}
            fallbackColor={npc.shirtColor}
            hairColor={npc.hairColor}
            hatColor={npc.hatColor}
            ring={isNpcSpeaking ? 'enamel' : 'none'}
          />
          <span className="dialogue-speaker-tag">{npc.name}</span>
        </div>

        {/* Text & choices */}
        <div className="dialogue-content">
          <div className="dialogue-header-row">
            <span className="dialogue-name">{displayName}</span>
            {isNpcSpeaking && <span className="dialogue-role">{npc.role}</span>}
            {moodInfo && (
              <span className="dialogue-mood">
                {moodInfo.emoji} {moodInfo.label}
              </span>
            )}
          </div>

          <p className="dialogue-text">{node.text}</p>

          <div className="dialogue-choices">
            {node.choices.map((choice, idx) => (
              <button
                key={`${node.id}-choice-${idx}`}
                type="button"
                className={`choice-btn variant-${choice.variant ?? 'neutral'}`}
                onClick={() => onChoose(choice)}
              >
                {choice.label}
              </button>
            ))}
          </div>
        </div>

        {/* Hero portrait */}
        <div className={`dialogue-speaker-col hero-col ${!isHeroSpeaking ? 'dimmed' : ''}`}>
          <CharacterAvatar
            src={hero.portrait}
            name={hero.name}
            size={76}
            fallbackColor={hero.shirtColor}
            hairColor={hero.hairColor}
            ring={isHeroSpeaking ? 'apricot' : 'none'}
          />
          <span className="dialogue-speaker-tag">{hero.name}</span>
        </div>
      </div>
    </div>
  );
};
