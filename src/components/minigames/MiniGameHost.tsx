import React from 'react';
import type { MiniGameId, RadioVariantId } from '../../types/game';
import { AlzaBoxGame } from './AlzaBoxGame';
import { PeacockChaseGame } from './PeacockChaseGame';
import { TrainSwitchGame } from './TrainSwitchGame';
import { FerryCrossingGame } from './FerryCrossingGame';
import { BreznoQuizGame } from './BreznoQuizGame';
import { PenaltyShootoutGame } from './PenaltyShootoutGame';
import { SchoolBellGame } from './SchoolBellGame';
import { SchoolCanteenGame } from './SchoolCanteenGame';
import { ChalkboardGame } from './ChalkboardGame';
import { KindergartenSortGame } from './KindergartenSortGame';
import { InlineRaceGame } from './InlineRaceGame';
import { PanoramaLookoutGame } from './PanoramaLookoutGame';
import { OldShopGame } from './OldShopGame';
import { VillageRadioModal } from './VillageRadioModal';

export interface MiniGameResult {
  radioVariant?: RadioVariantId;
  inlineMs?: number;
  penaltyScore?: number;
  ferryZeroSplash?: boolean;
}

interface MiniGameHostProps {
  miniGame: MiniGameId;
  onComplete: (payload?: MiniGameResult) => void;
  onCancel: () => void;
}

const META: Record<MiniGameId, { title: string; subtitle: string; icon: string }> = {
  alzabox: {
    title: 'AlzaBox u COOPu',
    subtitle: 'Vyluštěte kód podle babiččina ubrousku od kávy',
    icon: '📦',
  },
  peacock: {
    title: 'Nahánění páva Ferdinanda',
    subtitle: 'Zámecký park — krok po kroku s meruňkovým koláčem',
    icon: '🦚',
  },
  trainswitch: {
    title: 'Výhybky pro Hurvínka M131',
    subtitle: 'Nádraží Velké Březno → Zubrnice',
    icon: '🚂',
  },
  ferry: {
    title: 'Přívoz přes Labe',
    subtitle: 'Dovezte cyklisty a plovoucí termosku do přístavu',
    icon: '⛴️',
  },
  quiz: {
    title: 'Březenský kvíz pana Jaroslava',
    subtitle: 'Pivovar & tradice Velkého Března',
    icon: '🍺',
  },
  penalty: {
    title: 'Penalty s trenérem Mirkem',
    subtitle: 'Hřiště TJ Jiskra Velké Březno',
    icon: '⚽',
  },
  schoolbell: {
    title: 'Seřiď školní zvonek',
    subtitle: 'ZŠ Školní 87 — školní rozvaděč ředitele Standy',
    icon: '🔔',
  },
  canteen: {
    title: 'Výdej u okénka',
    subtitle: 'ZŠ Školní 228 — školní jídelna paní Dominiky',
    icon: '🍲',
  },
  chalkboard: {
    title: 'Zelená tabule na Staré národní',
    subtitle: 'Školní 228 — doplňování i / y s paní učitelkou Ivanou',
    icon: '🧑‍🏫',
  },
  kindergarten: {
    title: 'Uklidit třídu Berušek',
    subtitle: 'MŠ Alej sportovců 286 — pořádek s paní ředitelkou Pavlou',
    icon: '🐞',
  },
  inline_race: {
    title: 'In-line časovka v Pískovně',
    subtitle: '500 m asfaltový ovál u Valtířova — 2 kola na čas',
    icon: '🛼',
  },
  panorama: {
    title: 'Vyhlídka z Kozího vrchu',
    subtitle: 'Najděte dalekohledem čtyři dominanty Velkého Března',
    icon: '🔭',
  },
  oldshop: {
    title: 'Kupecký krámek ve skanzenu',
    subtitle: 'Muzeum v přírodě Zubrnice — odvažte nákup na mosazných vahách',
    icon: '⚖️',
  },
  radio: {
    title: 'Hlášení obecního rozhlasu',
    subtitle: 'Děčínská 211 — pozvěte celou obec na slavnost',
    icon: '🎙️',
  },
};

export const MiniGameHost: React.FC<MiniGameHostProps> = ({ miniGame, onComplete, onCancel }) => {
  const info = META[miniGame];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={info.title}>
      <div className="paper-modal" style={{ maxWidth: 740 }}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <span>{info.icon}</span>
              <span>{info.title}</span>
            </h2>
            <p className="modal-subtitle">{info.subtitle}</p>
          </div>
          <button type="button" className="modal-close" onClick={onCancel} aria-label="Zavřít minihru">
            ×
          </button>
        </div>
        <div className="modal-body">
          {miniGame === 'alzabox' && (
            <AlzaBoxGame onWin={() => onComplete()} onCancel={onCancel} />
          )}
          {miniGame === 'peacock' && (
            <PeacockChaseGame onWin={() => onComplete()} onCancel={onCancel} />
          )}
          {miniGame === 'trainswitch' && (
            <TrainSwitchGame onWin={() => onComplete()} onCancel={onCancel} />
          )}
          {miniGame === 'ferry' && (
            <FerryCrossingGame
              onWin={(ferryZeroSplash) => onComplete({ ferryZeroSplash })}
              onCancel={onCancel}
            />
          )}
          {miniGame === 'quiz' && (
            <BreznoQuizGame onWin={() => onComplete()} onCancel={onCancel} />
          )}
          {miniGame === 'penalty' && (
            <PenaltyShootoutGame
              onWin={(penaltyScore) => onComplete({ penaltyScore })}
              onCancel={onCancel}
            />
          )}
          {miniGame === 'schoolbell' && (
            <SchoolBellGame onComplete={() => onComplete()} onCancel={onCancel} />
          )}
          {miniGame === 'canteen' && (
            <SchoolCanteenGame onComplete={() => onComplete()} onCancel={onCancel} />
          )}
          {miniGame === 'chalkboard' && (
            <ChalkboardGame onComplete={() => onComplete()} onCancel={onCancel} />
          )}
          {miniGame === 'kindergarten' && (
            <KindergartenSortGame onComplete={() => onComplete()} onCancel={onCancel} />
          )}
          {miniGame === 'inline_race' && (
            <InlineRaceGame
              onWin={(inlineMs) => onComplete({ inlineMs })}
              onCancel={onCancel}
            />
          )}
          {miniGame === 'panorama' && (
            <PanoramaLookoutGame onWin={() => onComplete()} onCancel={onCancel} />
          )}
          {miniGame === 'oldshop' && (
            <OldShopGame onWin={() => onComplete()} onCancel={onCancel} />
          )}
          {miniGame === 'radio' && (
            <VillageRadioModal
              onWin={(radioVariant) => onComplete({ radioVariant })}
              onCancel={onCancel}
            />
          )}
        </div>
      </div>
    </div>
  );
};
