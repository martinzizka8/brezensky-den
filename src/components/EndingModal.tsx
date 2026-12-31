import React, { useCallback } from 'react';
import type { GameState, RadioVariantId } from '../types/game';
import {
  COLLECTIBLES,
  HEROES,
  LANDMARKS,
  POSTCARDS,
  QUEST_ORDER,
  RADIO_VARIANTS,
} from '../data/worldContent';
import { ZONES, ZONE_ORDER } from '../data/zoneMaps';
import { ACHIEVEMENTS, getRankForFame } from '../data/funContent';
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

function formatInlineRecord(ms: number | null): string {
  if (ms === null) return 'Zatím nezajeto';
  return `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
}

function getRadioTitle(variantId: RadioVariantId | null): string {
  if (!variantId) return 'Zatím nevysíláno';
  return RADIO_VARIANTS[variantId]?.title ?? variantId;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export const EndingModal: React.FC<EndingModalProps> = ({
  gameState,
  onContinueRoam,
  onRestart,
}) => {
  const hero = HEROES[gameState.heroId];
  const questsDone = QUEST_ORDER.filter((q) => gameState.quests[q]?.status === 'completed').length;
  const elapsed = (gameState.finishedAt ?? Date.now()) - gameState.startedAt;
  const totalLandmarks = Object.keys(LANDMARKS).length;
  const totalPostcards = Object.keys(POSTCARDS).length;
  const rankInfo = getRankForFame(gameState.fame);
  const rankTitle = rankInfo.current.title;
  const earnedAchievements = gameState.achievements.length;
  const totalAchievements = ACHIEVEMENTS.length;

  const handleDownloadDiploma = useCallback(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Warm parchment background
    const bg = ctx.createRadialGradient(600, 360, 80, 600, 400, 740);
    bg.addColorStop(0, '#fffdf5');
    bg.addColorStop(0.6, '#f8eed7');
    bg.addColorStop(1, '#e7d2a8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 800);

    // Subtle parchment grain
    for (let i = 0; i < 420; i++) {
      const gx = (i * 197.3) % 1200;
      const gy = (i * 311.7) % 800;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(120, 86, 40, 0.045)' : 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(gx, gy, 3 + (i % 4), 2);
    }

    // Outer deep enamel frame
    ctx.strokeStyle = '#1f4e79';
    ctx.lineWidth = 10;
    drawRoundedRect(ctx, 28, 28, 1144, 744, 24);
    ctx.stroke();

    // Inner antique gold border
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, 44, 44, 1112, 712, 16);
    ctx.stroke();

    // Subtle inner dashed rule
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(180, 83, 9, 0.42)';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, 56, 56, 1088, 688, 12);
    ctx.stroke();
    ctx.restore();

    // Corner ornamental dots
    const corners: [number, number][] = [
      [68, 68],
      [1132, 68],
      [68, 732],
      [1132, 732],
    ];
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#b45309';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#fffdf5';
      ctx.fill();
    }

    // Top enamel plaque
    ctx.fillStyle = '#1f4e79';
    drawRoundedRect(ctx, 355, 86, 490, 40, 12);
    ctx.fill();
    ctx.strokeStyle = '#fffdf5';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fffdf5';
    ctx.font = '800 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VELKÉ BŘEZNO • 403 23 • ČESKÉ STŘEDOHOŘÍ', 600, 106);

    // Main title
    ctx.fillStyle = '#241c15';
    ctx.font = '800 54px "Fraunces", Georgia, serif';
    ctx.fillText('Diplom znalce Velkobřezenska', 600, 182);

    // Decorative gold divider
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(280, 218);
    ctx.lineTo(920, 218);
    ctx.stroke();
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(600, 218, 6, 0, Math.PI * 2);
    ctx.fill();

    // Subtitle & Hero name
    ctx.fillStyle = '#57483b';
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Tímto se osvědčuje, že výletník', 600, 256);

    ctx.fillStyle = '#1f4e79';
    ctx.font = '800 46px "Fraunces", Georgia, serif';
    ctx.fillText(hero.name, 600, 308);

    ctx.fillStyle = '#92400e';
    ctx.font = '700 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`získává březenskou hodnost ${rankInfo.current.icon} „${rankTitle}“`, 600, 344);

    // Subtle coins / fame / achievements ribbon
    drawRoundedRect(ctx, 315, 360, 570, 26, 13);
    ctx.fillStyle = 'rgba(254, 243, 220, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#78350f';
    ctx.font = '700 13.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      `🪙 ${gameState.coins} Kč   •   ✨ ${gameState.fame} slávy   •   🌟 Úspěchy: ${earnedAchievements} / ${totalAchievements}`,
      600,
      373,
    );

    // Village badge strip (4 villages)
    const stripY = 398;
    const badgeW = 228;
    const badgeH = 54;
    const gap = 16;
    const stripStartX = (1200 - (badgeW * 4 + gap * 3)) / 2;

    ZONE_ORDER.forEach((zId, idx) => {
      const z = ZONES[zId];
      const visited = gameState.visitedZones.includes(zId);
      const bx = stripStartX + idx * (badgeW + gap);
      drawRoundedRect(ctx, bx, stripY, badgeW, badgeH, 14);
      ctx.fillStyle = visited ? '#fffdf7' : 'rgba(255, 253, 247, 0.5)';
      ctx.fill();
      ctx.lineWidth = visited ? 2.5 : 1.5;
      ctx.strokeStyle = visited ? z.accentColor : 'rgba(120, 100, 70, 0.35)';
      if (!visited) ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = visited ? '#241c15' : '#8b7f70';
      ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${z.icon} ${z.shortName}`, bx + badgeW / 2, stripY + 21);

      ctx.fillStyle = visited ? z.accentColor : '#9c8e7c';
      ctx.font = '700 11.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(visited ? '✓ NAVŠTÍVENO' : 'ZATÍM NENAVŠTÍVENO', bx + badgeW / 2, stripY + 40);
    });

    // Stats grid (2 rows x 3 cols)
    const stats = [
      { label: 'Navštívené obce', value: `${gameState.visitedZones.length} / ${ZONE_ORDER.length}` },
      { label: 'Splněných úkolů', value: `${questsDone} / ${QUEST_ORDER.length}` },
      { label: 'Pohlednic', value: `${gameState.unlockedPostcards.length} / ${totalPostcards}` },
      { label: 'Tajných pokladů', value: `${gameState.collectiblesFound.length} / ${COLLECTIBLES.length}` },
      { label: 'Objevených míst', value: `${gameState.discoveredLandmarks.length} / ${totalLandmarks}` },
      { label: 'Čas výletu', value: formatDuration(elapsed) },
    ];

    const gridW = 940;
    const gridStartX = (1200 - gridW) / 2;
    const cellW = 296;
    const cellH = 68;
    const colGap = 26;
    const rowGap = 14;
    const gridY = 472;

    stats.forEach((st, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const sx = gridStartX + col * (cellW + colGap);
      const sy = gridY + row * (cellH + rowGap);

      drawRoundedRect(ctx, sx, sy, cellW, cellH, 14);
      ctx.fillStyle = 'rgba(255, 253, 248, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(36, 28, 21, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#1f4e79';
      ctx.font = '800 26px "Fraunces", Georgia, serif';
      ctx.fillText(st.value, sx + cellW / 2, sy + 28);

      ctx.fillStyle = '#57483b';
      ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(st.label, sx + cellW / 2, sy + 51);
    });

    // Personal records bar
    const recY = 636;
    drawRoundedRect(ctx, 130, recY, 800, 44, 12);
    ctx.fillStyle = 'rgba(254, 243, 220, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#78350f';
    ctx.font = '700 14.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    const recLine = `🛼 Pískovna: ${formatInlineRecord(gameState.records.bestInlineMs)}   •   ⚽ Penalty: ${gameState.records.bestPenaltyScore}/5   •   ⛴️ Přívoz: ${gameState.records.ferryZeroSplash ? 'Zlatý plavčík!' : 'Bez rekordu'}`;
    ctx.fillText(recLine, 158, recY + 23);

    // Date & signature left/center
    const today = new Date().toLocaleDateString('cs-CZ', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    ctx.fillStyle = '#57483b';
    ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Ve Velkém Březně dne ${today}`, 130, 712);

    ctx.font = 'italic 15px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#7c6b5b';
    ctx.fillText(`Hlášení obecního rozhlasu: ${getRadioTitle(gameState.radioVariant)}`, 130, 736);

    // Crimson wax seal bottom-right
    const sealX = 1045;
    const sealY = 682;

    // Ribbons under seal
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.moveTo(sealX - 18, sealY + 12);
    ctx.lineTo(sealX - 36, sealY + 76);
    ctx.lineTo(sealX - 12, sealY + 62);
    ctx.lineTo(sealX + 2, sealY + 76);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(sealX + 6, sealY + 12);
    ctx.lineTo(sealX + 2, sealY + 78);
    ctx.lineTo(sealX + 24, sealY + 64);
    ctx.lineTo(sealX + 42, sealY + 76);
    ctx.closePath();
    ctx.fill();

    // Irregular wax outer ring
    ctx.beginPath();
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * Math.PI * 2;
      const rad = 46 + (a % 2 === 0 ? 4 : -2) + Math.sin(a * 3) * 2;
      const px = sealX + Math.cos(ang) * rad;
      const py = sealY + Math.sin(ang) * rad;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const waxGrad = ctx.createRadialGradient(sealX - 14, sealY - 14, 6, sealX, sealY, 50);
    waxGrad.addColorStop(0, '#dc2626');
    waxGrad.addColorStop(0.65, '#991b1b');
    waxGrad.addColorStop(1, '#6b0f0f');
    ctx.fillStyle = waxGrad;
    ctx.fill();

    // Inner embossed circle
    ctx.beginPath();
    ctx.arc(sealX, sealY, 34, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 224, 178, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#fef2f2';
    ctx.textAlign = 'center';
    ctx.font = '800 13px "Fraunces", Georgia, serif';
    ctx.fillText('VELKÉ', sealX, sealY - 9);
    ctx.fillText('BŘEZNO', sealX, sealY + 8);
    ctx.font = '700 9.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('403 23', sealX, sealY + 23);

    // Download
    const link = document.createElement('a');
    link.download = 'diplom-velkobrezensky-den.png';
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [
    gameState,
    hero.name,
    questsDone,
    elapsed,
    totalLandmarks,
    totalPostcards,
    rankInfo.current.icon,
    rankTitle,
    earnedAchievements,
    totalAchievements,
  ]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Zámecká slavnost">
      <div className="paper-modal compact" style={{ maxWidth: 720 }}>
        <div
          style={{
            padding: '24px 24px 18px',
            background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 42%, #1f4e79 100%)',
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
              fontSize: 32,
              margin: '0 0 6px',
              lineHeight: 1.08,
            }}
          >
            🎉 Zámecká slavnost je zachráněna!
          </h2>
          <p style={{ margin: 0, fontSize: 14, opacity: 0.94 }}>
            Celé Velkobřezensko vám tleská — od Valtířova a Pískovny přes Povrly s Kozím vrchem až
            po skanzen v Zubrnicích.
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
                {rankInfo.current.icon} {rankTitle}
              </div>
            </div>
          </div>

          <div className="ending-fame-strip">
            <span>
              🪙 <strong>{gameState.coins} Kč</strong>
            </span>
            <span>
              ✨ <strong>{gameState.fame}</strong> slávy
            </span>
            <span>
              🌟 <strong>{earnedAchievements} / {totalAchievements}</strong> úspěchů
            </span>
          </div>

          <div className="ending-stats">
            <div className="ending-stat">
              <div className="ending-stat-value">
                {gameState.visitedZones.length} / {ZONE_ORDER.length}
              </div>
              <div className="ending-stat-label">Navštívené obce</div>
            </div>
            <div className="ending-stat">
              <div className="ending-stat-value">
                {questsDone} / {QUEST_ORDER.length}
              </div>
              <div className="ending-stat-label">Splněných úkolů</div>
            </div>
            <div className="ending-stat">
              <div className="ending-stat-value">{formatDuration(elapsed)}</div>
              <div className="ending-stat-label">Čas v regionu</div>
            </div>
            <div className="ending-stat">
              <div className="ending-stat-value">
                {gameState.unlockedPostcards.length} / {totalPostcards}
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
                {gameState.discoveredLandmarks.length} / {totalLandmarks}
              </div>
              <div className="ending-stat-label">Objevených míst</div>
            </div>
          </div>

          <div className="ending-records-strip">
            <span>
              🛼 <strong>Pískovna:</strong> {formatInlineRecord(gameState.records.bestInlineMs)}
            </span>
            <span>
              ⚽ <strong>Penalty:</strong> {gameState.records.bestPenaltyScore} / 5
            </span>
            <span>
              ⛴️ <strong>Přívoz:</strong>{' '}
              {gameState.records.ferryZeroSplash ? 'Zlatý plavčík!' : 'Zkuste bez šplouchnutí'}
            </span>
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
            <button type="button" className="btn-enamel" onClick={handleDownloadDiploma}>
              <span>📥</span>
              <span>Stáhnout diplom jako obrázek</span>
            </button>
            <button type="button" className="btn-meadow" onClick={onContinueRoam}>
              <span>🚲</span>
              <span>Procházet se dál</span>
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
