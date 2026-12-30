import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine';

interface ChalkboardGameProps {
  onComplete: () => void;
  onCancel: () => void;
}

type ChalkLetter = 'i' | 'y';

interface ChalkSentence {
  id: string;
  before: string;
  after: string;
  answer: ChalkLetter;
  hint: string;
  praise: string;
}

const SENTENCES: ChalkSentence[] = [
  {
    id: 'labe',
    before: 'V Lab',
    after: ' plave přívoz až do Povrlů.',
    answer: 'i',
    hint: 'Labe, skloňování moře -> v Labi',
    praise: 'Výborně! Jako „v moři“, tak i „v Labi“ — měkké i!',
  },
  {
    id: 'pav',
    before: 'Zámecký páv se p',
    after: 'šně prochází parkem.',
    answer: 'y',
    hint: 'pýcha — vyjmenované slovo!',
    praise: 'Na jedničku! Ferdinand se opravdu pýší — tvrdé y po P!',
  },
  {
    id: 'babicka',
    before: 'Babička b',
    after: 'dlí kousek od kolejí.',
    answer: 'y',
    hint: 'bydlet — vyjmenované slovo po B!',
    praise: 'Skvěle! Bydlet je hned na začátku vyjmenovaných slov po B!',
  },
  {
    id: 'kopec',
    before: 'Z kopce v',
    after: 'díme Kozí vrch za řekou.',
    answer: 'i',
    hint: 'vidět — ne vy-',
    praise: 'Krása! Tady nejde o předponu vy-, ale o sloveso vidět — měkké i!',
  },
];

export const ChalkboardGame: React.FC<ChalkboardGameProps> = ({ onComplete, onCancel }) => {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [solved, setSolved] = useState<Partial<Record<string, ChalkLetter>>>({});
  const [wrongChoice, setWrongChoice] = useState<ChalkLetter | null>(null);
  const [status, setStatus] = useState<'idle' | 'error' | 'cheer' | 'done'>('idle');
  const [feedback, setFeedback] = useState(
    'Paní učitelka Ivana: „Vezmi si křídu a doplň správné i nebo y na naši starou zelenou tabuli!“',
  );
  const [shakeNonce, setShakeNonce] = useState(0);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const solvedCount = Object.keys(solved).length;
  const activeSentence = SENTENCES[currentIdx];

  const handlePick = (letter: ChalkLetter) => {
    if (!activeSentence || status === 'done' || status === 'cheer') return;
    soundEngine.unlock();

    if (letter === activeSentence.answer) {
      const nextSolved: Partial<Record<string, ChalkLetter>> = {
        ...solved,
        [activeSentence.id]: letter,
      };
      setSolved(nextSolved);
      setWrongChoice(null);
      soundEngine.playBeep(true);

      const doneCount = Object.keys(nextSolved).length;
      if (doneCount >= SENTENCES.length) {
        soundEngine.playQuestDone();
        setStatus('done');
        setFeedback(
          'Paní učitelka Ivana tleská: „Jednička s hvězdičkou! Tady máš bílou křídu ze Staré národní do batohu!“',
        );
        timerRef.current = window.setTimeout(() => onComplete(), 1150);
        return;
      }

      setStatus('cheer');
      setFeedback(`Paní učitelka Ivana: „${activeSentence.praise}“`);
      timerRef.current = window.setTimeout(() => {
        setCurrentIdx((idx) => Math.min(idx + 1, SENTENCES.length - 1));
        setStatus('idle');
        setFeedback('Další věta na tabuli! Která křída tam patří?');
      }, 850);
      return;
    }

    soundEngine.playBeep(false);
    setWrongChoice(letter);
    setShakeNonce((n) => n + 1);
    setStatus('error');
    setFeedback(`Ivana se usmívá: „Ještě jednou se podívej — nápověda: ${activeSentence.hint}“`);
  };

  return (
    <div className="chalk-game">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <span className="hud-chip chip-meadow">🧑‍🏫 Stará národní · Školní 228</span>
        <span className={`hud-chip ${solvedCount === SENTENCES.length ? 'chip-meadow' : ''}`}>
          Doplněno: {solvedCount} / {SENTENCES.length}
        </span>
      </div>

      <div className="chalk-board-frame">
        <div
          key={shakeNonce > 0 && status === 'error' ? `shake-${shakeNonce}` : 'board'}
          className={`chalk-board-surface ${status === 'error' ? 'is-shake' : ''}`}
        >
          <div className="chalk-board-heading">
            <span>Velké Březno — doplň i / y</span>
            <span className="chalk-date">Stará národní škola</span>
          </div>

          <ol className="chalk-lines">
            {SENTENCES.map((s, idx) => {
              const filledLetter = solved[s.id];
              const isActive = status !== 'done' && idx === currentIdx && !filledLetter;
              const isPending = idx > currentIdx && !filledLetter;

              return (
                <li
                  key={s.id}
                  className={`chalk-line ${isActive ? 'is-active' : ''} ${filledLetter ? 'is-solved' : ''} ${isPending ? 'is-pending' : ''}`}
                >
                  <span className="chalk-line-num">{idx + 1}.</span>
                  <span className="chalk-line-text">
                    {s.before}
                    <span
                      className={`chalk-blank ${filledLetter ? 'is-filled' : ''} ${isActive ? 'is-current' : ''}`}
                    >
                      {filledLetter ?? '_'}
                    </span>
                    {s.after}
                  </span>
                  {filledLetter && (
                    <span className="chalk-check" aria-label="Správně">
                      ✓
                    </span>
                  )}
                </li>
              );
            })}
          </ol>

          <div className="chalk-controls" role="group" aria-label="Výběr křídy i nebo y">
            <span className="chalk-prompt-label">
              {status === 'done'
                ? 'Všechno je správně na tabuli!'
                : `Vyber křídu pro větu č. ${currentIdx + 1}:`}
            </span>
            <div className="chalk-btn-row">
              {(['i', 'y'] as ChalkLetter[]).map((letter) => (
                <button
                  key={letter}
                  type="button"
                  className={`chalk-choice-btn ${wrongChoice === letter && status === 'error' ? 'is-wrong' : ''}`}
                  onClick={() => handlePick(letter)}
                  disabled={status === 'cheer' || status === 'done'}
                  aria-label={`Doplnit písmeno ${letter}`}
                >
                  <span className="chalk-choice-letter">{letter}</span>
                  <span className="chalk-choice-sub">{letter === 'i' ? 'měkké i' : 'tvrdé y'}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="chalk-tray" aria-hidden="true">
          <span className="chalk-stick chalk-white" />
          <span className="chalk-stick chalk-yellow" />
          <span className="chalk-stick chalk-white short" />
          <span className="chalk-sponge" />
        </div>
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
        <span className="chalk-hint-pill">
          {status === 'done' ? '⭐ 1* z českého jazyka' : `Tip: Klikni na křídu „i“ nebo „y“`}
        </span>
      </div>
    </div>
  );
};
