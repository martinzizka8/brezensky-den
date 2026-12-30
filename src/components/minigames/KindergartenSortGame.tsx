import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface KindergartenSortGameProps {
  onComplete: () => void;
  onCancel: () => void;
}

type BoxId = 'vytvarka' | 'hracky' | 'satna';

interface SortItem {
  id: string;
  label: string;
  icon: string;
  box: BoxId;
  okQuip: string;
  wrongQuip: string;
}

const ITEMS_TO_SORT: SortItem[] = [
  {
    id: 'pastelky',
    label: 'Pastelky',
    icon: '🖍️',
    box: 'vytvarka',
    okQuip: '„Hurá! Ať můžeme dál malovat zámek!“',
    wrongQuip: '„Jéé, pastelky do jiný krabice? Tam by nám nakreslily knírek!“',
  },
  {
    id: 'krtecek',
    label: 'Plyšový krteček',
    icon: '🦔',
    box: 'hracky',
    okQuip: '„Krteček si lebedí mezi kamarády!“',
    wrongQuip: '„Auvajs, krteček se nechce přilepit k temperám ani bydlet v bačkůrce!“',
  },
  {
    id: 'backurky',
    label: 'Bačkůrky',
    icon: '🥿',
    box: 'satna',
    okQuip: '„Hezky do páru! V šatně je pořádek jak v pohádce.“',
    wrongQuip: '„Teda, bačkůrky mezi plyšáky? Tomík by v nich zítra nenašel prsty!“',
  },
  {
    id: 'tempery',
    label: 'Tempery',
    icon: '🎨',
    box: 'vytvarka',
    okQuip: '„Šup s barvičkama do Výtvarky, ať není celá třída modrá!“',
    wrongQuip: '„Pozor, rozlijí se! Tempery patří jedině do Výtvarky!“',
  },
  {
    id: 'medvidek',
    label: 'Medvídek',
    icon: '🧸',
    box: 'hracky',
    okQuip: '„Méďa děkuje a posílá pusinku!“',
    wrongQuip: '„Méďa se tam bojí — chce zpátky k plyšákům a hračkám!“',
  },
  {
    id: 'ctvrtka',
    label: 'Čtvrtka',
    icon: '📄',
    box: 'vytvarka',
    okQuip: '„Nepomačkaná čtvrtka — hotový poklad pro paní učitelku!“',
    wrongQuip: '„Když dáme čtvrtku jinam, bude z ní harmonika! Zkus Výtvarku.“',
  },
  {
    id: 'sandalky',
    label: 'Sandálky',
    icon: '👡',
    box: 'satna',
    okQuip: '„Sandálky srovnané, přezky cvakly — paráda!“',
    wrongQuip: '„Sandálky přece nepatří na poličku s hračkama! Šup s nimi do šatny.“',
  },
  {
    id: 'skladacka',
    label: 'Dřevěná skládačka',
    icon: '🧩',
    box: 'hracky',
    okQuip: '„Ani jeden dílek se neztratil! Rekord třídy Berušek!“',
    wrongQuip: '„Dřevěná skládačka by se tam cítila osamělá — patří k hračkám!“',
  },
];

const BOXES: { id: BoxId; label: string; icon: string; tone: string }[] = [
  { id: 'vytvarka', label: 'Výtvarka', icon: '🎨', tone: 'box-art' },
  { id: 'hracky', label: 'Plyšáci & hračky', icon: '🧸', tone: 'box-toys' },
  { id: 'satna', label: 'Šatna & bačkůrky', icon: '👟', tone: 'box-cloak' },
];

export const KindergartenSortGame: React.FC<KindergartenSortGameProps> = ({
  onComplete,
  onCancel,
}) => {
  const [placed, setPlaced] = useState<Record<string, BoxId>>({});
  const [selectedId, setSelectedId] = useState<string>(ITEMS_TO_SORT[0].id);
  const [shakeBox, setShakeBox] = useState<BoxId | null>(null);
  const [status, setStatus] = useState<'idle' | 'error' | 'success'>('idle');
  const [feedback, setFeedback] = useState(
    'Paní ředitelka Pavla: „Berušky právě běžely na zahradu a nechaly tu veselý nepořádek. Klikni na správnou krabici!“',
  );

  const shakeTimerRef = useRef<number | null>(null);
  const winTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      if (winTimerRef.current !== null) window.clearTimeout(winTimerRef.current);
    };
  }, []);

  const sortedCount = Object.keys(placed).length;
  const remaining = ITEMS_TO_SORT.filter((item) => !placed[item.id]);
  const activeItem =
    remaining.find((item) => item.id === selectedId) ?? remaining[0] ?? null;
  const isDone = sortedCount === ITEMS_TO_SORT.length;

  const handleBoxClick = (boxId: BoxId) => {
    if (!activeItem || isDone) return;
    soundEngine.unlock();

    if (activeItem.box === boxId) {
      const nextPlaced = { ...placed, [activeItem.id]: boxId };
      setPlaced(nextPlaced);
      soundEngine.playBeep(true);
      soundEngine.playCollect();

      const nextRemaining = ITEMS_TO_SORT.filter((it) => !nextPlaced[it.id]);
      if (nextRemaining.length === 0) {
        soundEngine.playQuestDone();
        setStatus('success');
        setFeedback(
          'Paní ředitelka Pavla tleská: „Třída Berušek se leskne jak sluníčko! Tady máš zasloužené razítko!“',
        );
        winTimerRef.current = window.setTimeout(() => onComplete(), 1000);
        return;
      }

      setSelectedId(nextRemaining[0].id);
      setStatus('success');
      setFeedback(`${activeItem.icon} ${activeItem.label}: ${activeItem.okQuip}`);
      return;
    }

    soundEngine.playBeep(false);
    setStatus('error');
    setFeedback(`${activeItem.icon} ${activeItem.label}: ${activeItem.wrongQuip}`);
    setShakeBox(boxId);
    if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => setShakeBox(null), 420);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <span className="hud-chip chip-apricot">🐞 MŠ Alej sportovců 286 · Třída Berušek</span>
        <span className={`hud-chip ${isDone ? 'chip-meadow' : ''}`}>
          Uklizeno: {sortedCount} / {ITEMS_TO_SORT.length}
        </span>
      </div>

      {activeItem ? (
        <div className="kg-spotlight">
          <div className="kg-spotlight-badge">Kam patří tahle věc?</div>
          <div className="kg-spotlight-item">
            <span className="kg-spotlight-icon" aria-hidden="true">{activeItem.icon}</span>
            <span className="kg-spotlight-label">{activeItem.label}</span>
          </div>
          {remaining.length > 1 && (
            <div className="kg-chip-strip" aria-label="Další neuklizené věci">
              {remaining.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`kg-chip ${item.id === activeItem.id ? 'active' : ''}`}
                  onClick={() => {
                    soundEngine.playClick();
                    setSelectedId(item.id);
                    if (status === 'error') setStatus('idle');
                  }}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="kg-spotlight is-done">
          <div className="kg-spotlight-icon" aria-hidden="true">🐞☀️</div>
          <div className="kg-spotlight-label">Všechno uklizeno do posledního dílku!</div>
        </div>
      )}

      <div className="kg-boxes">
        {BOXES.map((box) => {
          const itemsHere = ITEMS_TO_SORT.filter((it) => placed[it.id] === box.id);
          const totalForBox = ITEMS_TO_SORT.filter((it) => it.box === box.id).length;
          return (
            <button
              key={box.id}
              type="button"
              className={`kg-box ${box.tone} ${shakeBox === box.id ? 'is-shake' : ''}`}
              onClick={() => handleBoxClick(box.id)}
              disabled={isDone}
            >
              <div className="kg-box-head">
                <span className="kg-box-icon" aria-hidden="true">{box.icon}</span>
                <span className="kg-box-title">{box.label}</span>
                <span className="kg-box-count">
                  {itemsHere.length}/{totalForBox}
                </span>
              </div>
              <div className="kg-box-items">
                {itemsHere.length === 0 ? (
                  <span className="kg-box-empty">Klikni pro vložení</span>
                ) : (
                  itemsHere.map((it) => (
                    <span key={it.id} className="kg-placed-chip" title={it.label}>
                      {it.icon} {it.label}
                    </span>
                  ))
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className={`mg-feedback-box status-${status}`} role="status" aria-live="polite">
        {feedback}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
      </div>
    </div>
  );
};
