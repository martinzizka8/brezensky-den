import { useEffect } from 'react';
import { SHOP_ITEMS, type ShopItemDef } from '../data/funContent';
import type { ShopItemId } from '../types/game';

export interface ShopModalProps {
  coins: number;
  ownedItems: ShopItemId[];
  equippedHat: 'none' | 'cap' | 'crown';
  equippedGlasses: boolean;
  onBuyItem: (itemId: ShopItemId) => void;
  onToggleHat: (hat: 'cap' | 'crown') => void;
  onToggleGlasses: () => void;
  onClose: () => void;
}

export function ShopModal({
  coins,
  ownedItems,
  equippedHat,
  equippedGlasses,
  onBuyItem,
  onToggleHat,
  onToggleGlasses,
  onClose,
}: ShopModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const upgrades = SHOP_ITEMS.filter((item) => item.kind === 'upgrade');
  const cosmetics = SHOP_ITEMS.filter((item) => item.kind !== 'upgrade');

  const isEquipped = (item: ShopItemDef): boolean => {
    if (item.kind === 'glasses') return equippedGlasses;
    if (item.kind === 'hat' && item.hatStyle) return equippedHat === item.hatStyle;
    return false;
  };

  const handleToggleCosmetic = (item: ShopItemDef) => {
    if (item.kind === 'glasses') {
      onToggleGlasses();
    } else if (item.kind === 'hat' && item.hatStyle) {
      onToggleHat(item.hatStyle);
    }
  };

  const renderCard = (item: ShopItemDef) => {
    const owned = ownedItems.includes(item.id);
    const equipped = isEquipped(item);
    const canAfford = coins >= item.price;

    return (
      <article
        key={item.id}
        className={`shop-card${owned ? ' is-owned' : ''}${equipped ? ' is-equipped' : ''}`}
      >
        <div className="shop-card-head">
          <div className="shop-card-icon" aria-hidden="true">
            {item.icon}
          </div>
          <div className="shop-card-titles">
            <h4 className="shop-card-name">{item.name}</h4>
            <p className="shop-card-desc">{item.description}</p>
          </div>
        </div>

        <div className="shop-card-footer">
          {!owned ? (
            <button
              type="button"
              className="btn-primary shop-action-btn"
              disabled={!canAfford}
              onClick={() => onBuyItem(item.id)}
              title={canAfford ? `Koupit ${item.name}` : `Potřebuješ ještě ${item.price - coins} Kč`}
            >
              Koupit · {item.price} Kč
            </button>
          ) : item.kind === 'upgrade' ? (
            <span className="shop-active-badge">✓ Aktivní</span>
          ) : (
            <button
              type="button"
              className={equipped ? 'btn-ghost shop-action-btn' : 'btn-meadow shop-action-btn'}
              onClick={() => handleToggleCosmetic(item)}
            >
              {equipped ? 'Sundat' : 'Nasadit'}
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Březenský krámek & Dílna"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="paper-modal compact shop-modal">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">🛍️ Březenský krámek &amp; Dílna</h2>
            <p className="modal-subtitle">
              Utrať nastřádané koruny za chytrá vylepšení a letní doplňky pro svého hrdinu.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="hud-chip chip-apricot shop-balance-chip" aria-label={`Zůstatek ${coins} korun`}>
              🪙 {coins} Kč
            </span>
            <button
              type="button"
              className="modal-close"
              onClick={onClose}
              aria-label="Zavřít krámek"
            >
              ×
            </button>
          </div>
        </div>

        <div className="modal-body">
          <section className="shop-section">
            <h3 className="shop-section-title">Vylepšení</h3>
            <div className="shop-grid">{upgrades.map(renderCard)}</div>
          </section>

          <section className="shop-section" style={{ marginTop: 18 }}>
            <h3 className="shop-section-title">Doplňky pro hrdinu</h3>
            <div className="shop-grid">{cosmetics.map(renderCard)}</div>
          </section>
        </div>
      </div>
    </div>
  );
}
