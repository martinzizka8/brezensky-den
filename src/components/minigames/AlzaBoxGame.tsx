import React, { useState } from 'react';
import { ALZABOX_CLUES, ALZABOX_CODE } from '../../data/worldContent';
import { soundEngine } from '../../audio/soundEngine';

interface AlzaBoxGameProps {
  onWin: () => void;
  onCancel: () => void;
}

export const AlzaBoxGame: React.FC<AlzaBoxGameProps> = ({ onWin, onCancel }) => {
  const [code, setCode] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<string>('Zadejte 4místný kód podle babiččina ubrousku.');
  const [status, setStatus] = useState<'idle' | 'error' | 'success'>('idle');

  const pressDigit = (d: string) => {
    if (status === 'success' || code.length >= 4) return;
    soundEngine.playBeep(true);
    setCode((prev) => prev + d);
    if (status === 'error') setStatus('idle');
  };

  const clearCode = () => {
    if (status === 'success') return;
    soundEngine.playBeep(false);
    setCode('');
    setStatus('idle');
  };

  const submitCode = () => {
    if (status === 'success') return;
    if (code.length < 4) {
      soundEngine.playBeep(false);
      setFeedback('Chybí ještě nějaká číslice! Kód má přesně 4 čísla.');
      setStatus('error');
      return;
    }
    if (code === ALZABOX_CODE) {
      soundEngine.playQuestDone();
      setStatus('success');
      setFeedback('Cvak! Schránka č. 12 se otevřela. Babiččin váleček je zachráněn!');
      window.setTimeout(() => onWin(), 850);
    } else {
      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);
      setCode('');
      setStatus('error');
      soundEngine.playBeep(false);
      if (nextAttempts >= 2) {
        setFeedback(
          'Paní Zdena se směje od kasy: „Zkus letopočet stavby zámku, zlatíčko — začíná to osmnáctkou a končí pětkou!“',
        );
      } else {
        setFeedback('Tenhle kód AlzaBox nebere. Mrkněte znova na skvrny od kávy na ubrousku.');
      }
    }
  };

  return (
    <div className="mg-alzabox-layout">
      <div className="alzabox-terminal">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 8,
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: '0.04em',
            opacity: 0.92,
          }}
        >
          <span>📦 ALZABOX • COOP</span>
          <span>#12</span>
        </div>

        <div className="alzabox-screen">
          <div className="alzabox-digits">{code.padEnd(4, '•')}</div>
          <div style={{ fontSize: 11, color: status === 'error' ? '#fca5a5' : '#bbf7d0', marginTop: 4 }}>
            {status === 'success' ? 'OTEVŘENO!' : status === 'error' ? 'ŠPATNÝ KÓD' : 'ZADEJTE PIN'}
          </div>
        </div>

        <div className="alzabox-keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button key={digit} type="button" className="alzabox-key" onClick={() => pressDigit(digit)}>
              {digit}
            </button>
          ))}
          <button type="button" className="alzabox-key key-clear" onClick={clearCode}>
            C
          </button>
          <button type="button" className="alzabox-key" onClick={() => pressDigit('0')}>
            0
          </button>
          <button type="button" className="alzabox-key key-ok" onClick={submitCode}>
            OK
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="mg-note">
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: 17,
              marginBottom: 6,
            }}
          >
            ☕ Babiččin umaštěný ubrousek
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
            {ALZABOX_CLUES.map((clue) => (
              <li key={clue.id}>
                {clue.text}
                {attempts >= 1 && (
                  <span style={{ display: 'block', fontSize: 11.5, color: '#8a5a18', marginTop: 1 }}>
                    ↳ {clue.hint}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div
          style={{
            padding: '11px 14px',
            borderRadius: 12,
            background:
              status === 'success'
                ? 'var(--meadow-soft)'
                : status === 'error'
                  ? 'var(--brick-soft)'
                  : 'var(--paper-warm)',
            border: '1.5px solid rgba(36,28,21,0.12)',
            fontSize: 13.5,
            fontWeight: 600,
            color:
              status === 'success'
                ? 'var(--meadow)'
                : status === 'error'
                  ? 'var(--brick)'
                  : 'var(--ink)',
          }}
        >
          {feedback}
        </div>

        {attempts >= 3 && status !== 'success' && (
          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
            Tip od pokladny: když se zadá <strong style={{ color: 'var(--enamel)' }}>{ALZABOX_CODE}</strong>,
            dvířka prý povolí hned napoprvé.
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Zatím odejít
          </button>
        </div>
      </div>
    </div>
  );
};
