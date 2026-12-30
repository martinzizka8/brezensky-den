import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface SchoolCanteenGameProps {
  onComplete: () => void;
  onCancel: () => void;
}

type MainDishId = 'buchticky' | 'kase' | 'rajska';
type SideId = 'caj' | 'kakao' | 'jablko';

const MAINS: { id: MainDishId; label: string; icon: string }[] = [
  { id: 'buchticky', label: 'Buchtičky se šodó', icon: '🥐' },
  { id: 'kase', label: 'Krupicová kaše', icon: '🥣' },
  { id: 'rajska', label: 'Rajská s knedlíkem', icon: '🍲' },
];

const SIDES: { id: SideId; label: string; icon: string }[] = [
  { id: 'caj', label: 'Čaj z várnice', icon: '🍵' },
  { id: 'kakao', label: 'Kakao', icon: '☕' },
  { id: 'jablko', label: 'Jablko', icon: '🍎' },
];

interface PupilOrder {
  name: string;
  grade: string;
  avatar: string;
  line: string;
  main: MainDishId;
  side: SideId;
  happyLine: string;
}

const ORDERS: PupilOrder[] = [
  {
    name: 'Anička',
    grade: '3.A',
    avatar: '👧',
    line: '„Prosím hodně šodó, ať to pěkně plave!“',
    main: 'buchticky',
    side: 'kakao',
    happyLine: '„Jupí, přesně moje nejoblíbenější! Děkuju!“',
  },
  {
    name: 'Tomášek',
    grade: '5.B',
    avatar: '👦',
    line: '„Tady se prý dneska nešetří omáčkou, tak prosím!“',
    main: 'rajska',
    side: 'caj',
    happyLine: '„Mňam, babiččina je skoro stejně dobrá!“',
  },
  {
    name: 'Eliška',
    grade: '2.A',
    avatar: '👧',
    line: '„Voňavou se skořicí, ať ji cítí celá chodba.“',
    main: 'kase',
    side: 'jablko',
    happyLine: '„Ještě zamíchám a je to jako na zámku!“',
  },
  {
    name: 'Kuba',
    grade: '4.A',
    avatar: '🧑',
    line: '„Po tělocviku bych snědl snad i ten tác!“',
    main: 'buchticky',
    side: 'caj',
    happyLine: '„Zachránili jste mě! Uvidíme se na slavnosti!“',
  },
];

export const SchoolCanteenGame: React.FC<SchoolCanteenGameProps> = ({ onComplete, onCancel }) => {
  const [pupilIdx, setPupilIdx] = useState(0);
  const [pickedMain, setPickedMain] = useState<MainDishId | null>(null);
  const [pickedSide, setPickedSide] = useState<SideId | null>(null);
  const [servedCount, setServedCount] = useState(0);
  const [status, setStatus] = useState<'idle' | 'error' | 'cheer' | 'done'>('idle');
  const [feedback, setFeedback] = useState(
    'Paní Dominika: „Fronta se táhne až na dvůr! Dej na tác hlavní jídlo a pití nebo jablko.“',
  );

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const order = ORDERS[pupilIdx];
  const mainLabel = (id: MainDishId) => MAINS.find((m) => m.id === id)?.label ?? id;
  const sideLabel = (id: SideId) => SIDES.find((s) => s.id === id)?.label ?? id;
  const mainIcon = (id: MainDishId) => MAINS.find((m) => m.id === id)?.icon ?? '';
  const sideIcon = (id: SideId) => SIDES.find((s) => s.id === id)?.icon ?? '';

  const handleServe = () => {
    if (status === 'cheer' || status === 'done' || !order) return;
    soundEngine.unlock();

    if (!pickedMain || !pickedSide) {
      soundEngine.playBeep(false);
      setStatus('error');
      setFeedback('Paní Dominika mává naběračkou: „Počkej, na tác patří jedno hlavní jídlo a k tomu jedno pití nebo ovoce!“');
      return;
    }

    const okMain = pickedMain === order.main;
    const okSide = pickedSide === order.side;

    if (okMain && okSide) {
      const nextServed = servedCount + 1;
      setServedCount(nextServed);
      soundEngine.playBeep(true);
      soundEngine.playCollect();

      if (nextServed >= ORDERS.length) {
        soundEngine.playQuestDone();
        setStatus('done');
        setFeedback(`Paní Dominika se směje: „Všichni žáci jsou nasycení! Tady máš čerstvou porci buchtiček do batohu.“`);
        timerRef.current = window.setTimeout(() => onComplete(), 1000);
        return;
      }

      setStatus('cheer');
      setFeedback(`${order.name} (${order.grade}): ${order.happyLine}`);
      timerRef.current = window.setTimeout(() => {
        setPupilIdx((idx) => idx + 1);
        setPickedMain(null);
        setPickedSide(null);
        setStatus('idle');
        setFeedback('Další hladový strávník u okénka! Co si asi dá?');
      }, 800);
      return;
    }

    soundEngine.playBeep(false);
    setStatus('error');
    if (!okMain && !okSide) {
      setFeedback(
        `Paní Dominika se chytá za zástěru: „Takhle by nám ${order.name} utekla do COOPu! Chtěla něco úplně jiného.“`,
      );
    } else if (!okMain) {
      setFeedback(
        `Paní Dominika mrká: „Pití trefíš na jedničku, ale hlavní jídlo si ${order.name} přála jiný — zkus ${mainLabel(order.main)}!“`,
      );
    } else {
      setFeedback(
        `Paní Dominika se směje: „Hlavní jídlo sedí, jen k tomu ještě přehoď ${sideLabel(order.side)}!“`,
      );
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <span className="hud-chip chip-apricot">🍲 ZŠ Školní 228 · Výdejní okénko</span>
        <span className={`hud-chip ${servedCount === ORDERS.length ? 'chip-meadow' : ''}`}>
          Obslouženo: {servedCount} / {ORDERS.length}
        </span>
      </div>

      {order && (
        <div className={`canteen-pupil-card ${status === 'cheer' || status === 'done' ? 'is-happy' : ''}`}>
          <div className="canteen-pupil-avatar" aria-hidden="true">
            {order.avatar}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 15, color: 'var(--ink)' }}>
              {order.name} <span className="hud-chip" style={{ marginLeft: 4 }}>{order.grade}</span>
            </div>
            <div style={{ fontSize: 13, color: 'var(--ink-soft)', margin: '2px 0 8px' }}>
              {order.line}
            </div>
            <div className="canteen-order-pills">
              <span className="canteen-order-pill">
                {mainIcon(order.main)} {mainLabel(order.main)}
              </span>
              <span className="canteen-order-plus">+</span>
              <span className="canteen-order-pill">
                {sideIcon(order.side)} {sideLabel(order.side)}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="canteen-columns">
        <div>
          <div className="canteen-col-title">1. Hlavní jídlo</div>
          <div className="canteen-grid">
            {MAINS.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`canteen-dish-btn ${pickedMain === m.id ? 'selected' : ''}`}
                onClick={() => {
                  soundEngine.playClick();
                  setPickedMain(m.id);
                  if (status === 'error') setStatus('idle');
                }}
                disabled={status === 'cheer' || status === 'done'}
              >
                <span className="canteen-dish-icon">{m.icon}</span>
                <span>{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="canteen-col-title">2. Pití / ovoce</div>
          <div className="canteen-grid">
            {SIDES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`canteen-dish-btn ${pickedSide === s.id ? 'selected' : ''}`}
                onClick={() => {
                  soundEngine.playClick();
                  setPickedSide(s.id);
                  if (status === 'error') setStatus('idle');
                }}
                disabled={status === 'cheer' || status === 'done'}
              >
                <span className="canteen-dish-icon">{s.icon}</span>
                <span>{s.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="canteen-tray" aria-label="Aktuální tác">
        <span className="canteen-tray-label">Tác:</span>
        <span className={`canteen-tray-slot ${pickedMain ? 'filled' : ''}`}>
          {pickedMain ? `${mainIcon(pickedMain)} ${mainLabel(pickedMain)}` : '— vyber jídlo —'}
        </span>
        <span>+</span>
        <span className={`canteen-tray-slot ${pickedSide ? 'filled' : ''}`}>
          {pickedSide ? `${sideIcon(pickedSide)} ${sideLabel(pickedSide)}` : '— vyber pití/ovoce —'}
        </span>
      </div>

      <div
        className={`mg-feedback-box status-${status === 'cheer' || status === 'done' ? 'success' : status}`}
        role="status"
        aria-live="polite"
      >
        {feedback}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
        <button
          type="button"
          className="btn-meadow"
          onClick={handleServe}
          disabled={status === 'cheer' || status === 'done'}
        >
          <span>🍽️</span>
          <span>Vydat tác</span>
        </button>
      </div>
    </div>
  );
};
