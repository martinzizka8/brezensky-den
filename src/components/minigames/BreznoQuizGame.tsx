import React, { useState } from 'react';
import { BREZNO_QUIZ } from '../../data/worldContent';
import { soundEngine } from '../../audio/soundEngine';

interface BreznoQuizGameProps {
  onWin: () => void;
  onCancel: () => void;
}

export const BreznoQuizGame: React.FC<BreznoQuizGameProps> = ({ onWin, onCancel }) => {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [doneCount, setDoneCount] = useState(0);

  const q = BREZNO_QUIZ[index];

  const handlePick = (optIdx: number) => {
    if (!q || isCorrect === true) return;
    setSelected(optIdx);
    const ok = optIdx === q.correctIndex;
    setIsCorrect(ok);
    if (ok) {
      soundEngine.playCollect();
      const nextDone = doneCount + 1;
      setDoneCount(nextDone);
    } else {
      soundEngine.playBeep(false);
    }
  };

  const handleNext = () => {
    if (index + 1 >= BREZNO_QUIZ.length) {
      soundEngine.playQuestDone();
      onWin();
      return;
    }
    setIndex((i) => i + 1);
    setSelected(null);
    setIsCorrect(null);
  };

  if (!q) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="hud-chip chip-apricot">
          🍺 Otázka {index + 1} / {BREZNO_QUIZ.length}
        </span>
        <span className="hud-chip chip-meadow">Správně: {doneCount} / {BREZNO_QUIZ.length}</span>
      </div>

      <div className="mg-note" style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--ink)' }}>
        „{q.question}“
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {q.options.map((opt, i) => {
          const isPicked = selected === i;
          const cls =
            isPicked && isCorrect === true
              ? 'is-correct'
              : isPicked && isCorrect === false
                ? 'is-wrong'
                : '';
          return (
            <button
              key={`${index}-${i}`}
              type="button"
              className={`quiz-option ${cls}`}
              onClick={() => handlePick(i)}
              disabled={isCorrect === true}
            >
              <strong style={{ marginRight: 8, color: 'var(--enamel)' }}>
                {String.fromCharCode(65 + i)})
              </strong>
              {opt}
            </button>
          );
        })}
      </div>

      {isCorrect !== null && (
        <div
          style={{
            padding: '11px 14px',
            borderRadius: 12,
            background: isCorrect ? 'var(--meadow-soft)' : 'var(--brick-soft)',
            color: isCorrect ? 'var(--meadow)' : 'var(--brick)',
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          {isCorrect
            ? `Pan Jaroslav uznale přikyvuje: „${q.rightReply}“`
            : `Pan Jaroslav se chechtá: „${q.wrongReply} Zkus to ještě jednou!“`}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Odejít
        </button>
        {isCorrect === true && (
          <button type="button" className="btn-meadow" onClick={handleNext}>
            {index + 1 >= BREZNO_QUIZ.length ? '🎉 Převzít originální ceduli' : 'Další otázka →'}
          </button>
        )}
      </div>
    </div>
  );
};
