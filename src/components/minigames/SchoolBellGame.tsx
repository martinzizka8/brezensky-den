import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface SchoolBellGameProps {
  onComplete: () => void;
  onCancel: () => void;
}

const FIRST_LESSON_OPTIONS = ['07:30', '08:00', '08:30'] as const;
const BIG_BREAK_OPTIONS = ['09:00', '09:40', '10:15'] as const;
const FOURTH_END_OPTIONS = ['11:00', '11:40', '12:30'] as const;

const CORRECT = {
  firstLesson: '08:00',
  bigBreak: '09:40',
  fourthEnd: '11:40',
  weekendOn: false,
} as const;

export const SchoolBellGame: React.FC<SchoolBellGameProps> = ({ onComplete, onCancel }) => {
  const [firstLesson, setFirstLesson] = useState<string>('07:30');
  const [bigBreak, setBigBreak] = useState<string>('10:15');
  const [fourthEnd, setFourthEnd] = useState<string>('12:30');
  const [weekendOn, setWeekendOn] = useState<boolean>(true);
  const [checked, setChecked] = useState(false);
  const [ringing, setRinging] = useState(false);
  const [status, setStatus] = useState<'idle' | 'error' | 'success'>('idle');
  const [feedback, setFeedback] = useState<string>(
    'Pan školník Karel: „Přes noc se ten rozvaděč celý rozladil! Nastav časy a zkus ho cinknout.“',
  );

  const ringTimerRef = useRef<number | null>(null);
  const winTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (ringTimerRef.current !== null) window.clearTimeout(ringTimerRef.current);
      if (winTimerRef.current !== null) window.clearTimeout(winTimerRef.current);
    };
  }, []);

  const okFirst = firstLesson === CORRECT.firstLesson;
  const okBreak = bigBreak === CORRECT.bigBreak;
  const okFourth = fourthEnd === CORRECT.fourthEnd;
  const okWeekend = weekendOn === CORRECT.weekendOn;
  const correctCount = [okFirst, okBreak, okFourth, okWeekend].filter(Boolean).length;

  const triggerRingAnim = () => {
    setRinging(false);
    window.requestAnimationFrame(() => {
      setRinging(true);
      if (ringTimerRef.current !== null) window.clearTimeout(ringTimerRef.current);
      ringTimerRef.current = window.setTimeout(() => setRinging(false), 750);
    });
  };

  const handleTestBell = () => {
    if (status === 'success') return;
    soundEngine.unlock();
    soundEngine.playBell();
    triggerRingAnim();
    setChecked(true);

    if (okFirst && okBreak && okFourth && okWeekend) {
      soundEngine.playBeep(true);
      soundEngine.playQuestDone();
      setStatus('success');
      setFeedback(
        'Pan školník Karel září: „Crrrr! Přesně takhle to má znít! Jako ze slabikáře. Vem si klíč, ať máš památku!“',
      );
      winTimerRef.current = window.setTimeout(() => onComplete(), 1050);
      return;
    }

    soundEngine.playBeep(false);
    setStatus('error');

    if (!okWeekend) {
      setFeedback('Pan školník Karel se chytá za čepici: „V neděli by mě sousedé ze Školní hnali koštětem!“');
    } else if (!okFirst) {
      setFeedback(
        firstLesson === '07:30'
          ? '„V půl osmý? To by prvňáci usnuli na aktovkách! V Březně začínáme pěkně v celou osmou.“'
          : '„V půl devátý by se nám smáli až v Zubrnicích! První hodina je od 08:00.“',
      );
    } else if (!okBreak) {
      setFeedback(
        bigBreak === '09:00'
          ? '„Devátá hodina je moc brzo, svačina by se nestihla ani vybalit! Velká přestávka začíná v 09:40.“'
          : '„Čtvrt na jedenáct? To by břicha kručela jako parní lokomotiva! Zkus 09:40.“',
      );
    } else {
      setFeedback(
        fourthEnd === '11:00'
          ? '„V jedenáct ještě nejsme u konce čtvrté hodiny! Konec zvoní až v 11:40.“'
          : '„Ve dvanáct třicet už by v jídelně vystydly buchtičky! Konec čtvrté hodiny je v 11:40.“',
      );
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <span className="hud-chip chip-apricot">🔔 ZŠ Školní 87 · Rozvaděč zvonku</span>
        <span className={`hud-chip ${checked && correctCount === 4 ? 'chip-meadow' : ''}`}>
          Správně: {checked ? correctCount : '—'} / 4
        </span>
      </div>

      <div className="bell-board">
        <span className="bell-screw screw-tl" aria-hidden="true" />
        <span className="bell-screw screw-tr" aria-hidden="true" />
        <span className="bell-screw screw-bl" aria-hidden="true" />
        <span className="bell-screw screw-br" aria-hidden="true" />

        <div className="bell-board-header">
          <div className={`bell-svg-wrap ${ringing ? 'is-ringing' : ''}`} aria-hidden="true">
            <svg viewBox="0 0 64 64" width="52" height="52">
              <defs>
                <linearGradient id="brassBell" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="45%" stopColor="#d99a26" />
                  <stop offset="100%" stopColor="#925d0f" />
                </linearGradient>
              </defs>
              <circle cx="32" cy="10" r="5" fill="#78490a" />
              <path
                d="M32 13 C19 13 14 25 14 38 L8 46 H56 L50 38 C50 25 45 13 32 13 Z"
                fill="url(#brassBell)"
                stroke="#6c4209"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <ellipse cx="32" cy="46" rx="24" ry="4" fill="#b7791f" stroke="#6c4209" strokeWidth="2" />
              <circle cx="32" cy="53" r="5.5" fill="#78490a" />
              <path d="M22 25 C22 21 25 18 28 17" fill="none" stroke="#fff8d6" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
            </svg>
          </div>
          <div>
            <div className="bell-plaque-title">ŠKOLNÍ ZVONEC · TYP VB-1954</div>
            <div className="bell-plaque-sub">Mosazný rozvaděč · ZŠ Školní 87</div>
          </div>
        </div>

        <div className="bell-controls-grid">
          <div className="bell-row">
            <div className="bell-row-label">
              {checked && (
                <span className={`bell-status-dot ${okFirst ? 'ok' : 'bad'}`} aria-hidden="true" />
              )}
              <span>1. hodina (začátek)</span>
            </div>
            <div className="bell-options">
              {FIRST_LESSON_OPTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`bell-option ${firstLesson === t ? 'selected' : ''}`}
                  onClick={() => {
                    soundEngine.playClick();
                    setFirstLesson(t);
                    if (status === 'error') setStatus('idle');
                  }}
                  disabled={status === 'success'}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="bell-row">
            <div className="bell-row-label">
              {checked && (
                <span className={`bell-status-dot ${okBreak ? 'ok' : 'bad'}`} aria-hidden="true" />
              )}
              <span>Velká přestávka</span>
            </div>
            <div className="bell-options">
              {BIG_BREAK_OPTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`bell-option ${bigBreak === t ? 'selected' : ''}`}
                  onClick={() => {
                    soundEngine.playClick();
                    setBigBreak(t);
                    if (status === 'error') setStatus('idle');
                  }}
                  disabled={status === 'success'}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="bell-row">
            <div className="bell-row-label">
              {checked && (
                <span className={`bell-status-dot ${okFourth ? 'ok' : 'bad'}`} aria-hidden="true" />
              )}
              <span>Konec 4. hodiny</span>
            </div>
            <div className="bell-options">
              {FOURTH_END_OPTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`bell-option ${fourthEnd === t ? 'selected' : ''}`}
                  onClick={() => {
                    soundEngine.playClick();
                    setFourthEnd(t);
                    if (status === 'error') setStatus('idle');
                  }}
                  disabled={status === 'success'}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="bell-row">
            <div className="bell-row-label">
              {checked && (
                <span className={`bell-status-dot ${okWeekend ? 'ok' : 'bad'}`} aria-hidden="true" />
              )}
              <span>Víkendový režim</span>
            </div>
            <div className="bell-options">
              <button
                type="button"
                className={`bell-option weekend-on ${weekendOn ? 'selected' : ''}`}
                onClick={() => {
                  soundEngine.playClick();
                  setWeekendOn(true);
                  if (status === 'error') setStatus('idle');
                }}
                disabled={status === 'success'}
              >
                ZAP (zvonit i v neděli)
              </button>
              <button
                type="button"
                className={`bell-option weekend-off ${!weekendOn ? 'selected' : ''}`}
                onClick={() => {
                  soundEngine.playClick();
                  setWeekendOn(false);
                  if (status === 'error') setStatus('idle');
                }}
                disabled={status === 'success'}
              >
                VYP (klid o víkendu)
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        className={`mg-feedback-box status-${status}`}
        role="status"
        aria-live="polite"
      >
        {feedback}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
        <button
          type="button"
          className="btn-primary bell-test-btn"
          onClick={handleTestBell}
          disabled={status === 'success'}
        >
          <span>🔔</span>
          <span>Otestovat zvonek (crrrr!)</span>
        </button>
      </div>
    </div>
  );
};
