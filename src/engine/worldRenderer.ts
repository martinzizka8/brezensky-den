import {
  LandmarkId,
  MapPolygon,
  MapRoad,
  TimeOfDay,
  Vec2,
  WorldMapData,
} from '../types/game';
import { LANDMARKS, TIME_LABELS } from '../data/worldContent';

// Deterministic pseudo-random helper so foliage flecks, flowers, and textures stay rock-steady
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Helper to linearly interpolate Y along a bank polyline sorted left-to-right
function interpolateBankY(bank: Vec2[], x: number): number {
  const sorted = [...bank].sort((a, b) => a.x - b.x);
  if (sorted.length === 0) return 240;
  if (x <= sorted[0].x) return sorted[0].y;
  if (x >= sorted[sorted.length - 1].x) return sorted[sorted.length - 1].y;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (x >= a.x && x <= b.x) {
      const span = b.x - a.x || 1;
      const t = (x - a.x) / span;
      return a.y + (b.y - a.y) * t;
    }
  }
  return sorted[sorted.length - 1].y;
}

// Extract real Labe river polygon (prefers top-level labeRiverPolygon, falls back to riverPolygons)
function getLabeRiverPoints(mapData: WorldMapData): Vec2[] | null {
  if (mapData.labeRiverPolygon && mapData.labeRiverPolygon.length >= 3) {
    return mapData.labeRiverPolygon;
  }
  const poly = mapData.riverPolygons.find(
    (p) => p.id === 'labe-real' || p.id === 'labe-north-bank'
  );
  return poly && poly.points.length >= 3 ? poly.points : null;
}

// Compute the Labe river southern shoreline Y for any world X coordinate
export function getLabeShoreY(mapData: WorldMapData, x: number): number {
  if (mapData.labeSouthBank && mapData.labeSouthBank.length >= 2) {
    return interpolateBankY(mapData.labeSouthBank, x);
  }
  const labe = mapData.riverPolygons.find(
    (p) => p.id === 'labe-real' || p.id === 'labe-north-bank'
  );
  if (!labe || labe.points.length < 4) return 240;

  // Fallback: take lower (higher Y) boundary vertices when polygon lacks explicit bank array
  const shorePts = labe.points.filter((p) => p.y > 40);
  if (shorePts.length === 0) return 240;
  return interpolateBankY(shorePts, x);
}

// Compute the Labe river northern shoreline Y for any world X coordinate
export function getLabeNorthY(mapData: WorldMapData, x: number): number {
  if (mapData.labeNorthBank && mapData.labeNorthBank.length >= 2) {
    return interpolateBankY(mapData.labeNorthBank, x);
  }
  return getLabeShoreY(mapData, x) - 240;
}

// Extract small inland ponds (filtering out oversized clamped OSM river relation bounds)
function getInlandWaterPolygons(mapData: WorldMapData): MapPolygon[] {
  return mapData.riverPolygons.filter((poly) => {
    if (poly.id === 'labe-real' || poly.id === 'labe-north-bank') return false;
    if (poly.points.length < 3) return false;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of poly.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return maxX - minX < 900 && maxY - minY < 500;
  });
}

function getPolygonBounds(points: Vec2[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let cx = 0;
  let cy = 0;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    cx += p.x;
    cy += p.y;
  }
  const n = points.length || 1;
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY, cx: cx / n, cy: cy / n };
}

function tracePoly(ctx: CanvasRenderingContext2D, points: Vec2[]) {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.closePath();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  kind: 'czech' | 'village' | 'pennant',
  poleH = 38
) {
  ctx.save();
  // Pole shadow
  ctx.strokeStyle = 'rgba(55, 45, 30, 0.22)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + poleH * 0.42, y + poleH * 0.25);
  ctx.stroke();

  // Pole
  ctx.strokeStyle = '#6c685e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - poleH);
  ctx.stroke();

  // Brass finial
  ctx.fillStyle = '#e0b341';
  ctx.beginPath();
  ctx.arc(x, y - poleH - 1.5, 2.3, 0, Math.PI * 2);
  ctx.fill();

  const w1 = Math.sin(time * 3.4 + x * 0.05) * 2.2;
  const w2 = Math.sin(time * 3.4 + x * 0.05 + 1.4) * 3.2;
  const top = y - poleH + 2;

  if (kind === 'czech') {
    const fw = 22;
    const fh = 14;
    // White top stripe
    ctx.fillStyle = '#f8f7f2';
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.quadraticCurveTo(x + fw * 0.5, top + w1, x + fw, top + w2);
    ctx.lineTo(x + fw, top + fh * 0.5 + w2);
    ctx.quadraticCurveTo(x + fw * 0.5, top + fh * 0.5 + w1, x, top + fh * 0.5);
    ctx.closePath();
    ctx.fill();

    // Red bottom stripe
    ctx.fillStyle = '#d33b3b';
    ctx.beginPath();
    ctx.moveTo(x, top + fh * 0.5);
    ctx.quadraticCurveTo(x + fw * 0.5, top + fh * 0.5 + w1, x + fw, top + fh * 0.5 + w2);
    ctx.lineTo(x + fw, top + fh + w2);
    ctx.quadraticCurveTo(x + fw * 0.5, top + fh + w1, x, top + fh);
    ctx.closePath();
    ctx.fill();

    // Blue wedge
    ctx.fillStyle = '#1f4f9c';
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + fw * 0.45, top + fh * 0.5 + w1 * 0.7);
    ctx.lineTo(x, top + fh);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(40,35,28,0.28)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.quadraticCurveTo(x + fw * 0.5, top + w1, x + fw, top + w2);
    ctx.lineTo(x + fw, top + fh + w2);
    ctx.quadraticCurveTo(x + fw * 0.5, top + fh + w1, x, top + fh);
    ctx.closePath();
    ctx.stroke();
  } else if (kind === 'village') {
    const fw = 20;
    const fh = 13;
    ctx.fillStyle = '#2d6b4e';
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.quadraticCurveTo(x + fw * 0.5, top + w1, x + fw, top + w2);
    ctx.lineTo(x + fw, top + fh * 0.5 + w2);
    ctx.quadraticCurveTo(x + fw * 0.5, top + fh * 0.5 + w1, x, top + fh * 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e7b844';
    ctx.beginPath();
    ctx.moveTo(x, top + fh * 0.5);
    ctx.quadraticCurveTo(x + fw * 0.5, top + fh * 0.5 + w1, x + fw, top + fh * 0.5 + w2);
    ctx.lineTo(x + fw, top + fh + w2);
    ctx.quadraticCurveTo(x + fw * 0.5, top + fh + w1, x, top + fh);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(40,35,28,0.24)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + fw, top + w2);
    ctx.lineTo(x + fw, top + fh + w2);
    ctx.lineTo(x, top + fh);
    ctx.closePath();
    ctx.stroke();
  } else {
    // Festive gold-red pennant
    ctx.fillStyle = '#b93b2f';
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + 20, top + 5 + w2);
    ctx.lineTo(x, top + 10);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export class WorldRenderer {
  private staticCanvas: HTMLCanvasElement;
  private staticCtx: CanvasRenderingContext2D;
  private cachedMap: WorldMapData | null = null;
  private cachedTime: TimeOfDay | null = null;

  constructor() {
    this.staticCanvas = document.createElement('canvas');
    const ctx = this.staticCanvas.getContext('2d');
    if (!ctx) throw new Error('Unable to create offscreen canvas context');
    this.staticCtx = ctx;
  }

  private ensureCache(mapData: WorldMapData, timeOfDay: TimeOfDay) {
    if (this.cachedMap === mapData && this.cachedTime === timeOfDay) return;
    this.cachedMap = mapData;
    this.cachedTime = timeOfDay;
    this.staticCanvas.width = mapData.width;
    this.staticCanvas.height = mapData.height;
    this.renderStaticWorld(this.staticCtx, mapData, timeOfDay);
  }

  private renderStaticWorld(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    timeOfDay: TimeOfDay
  ) {
    const { width, height } = mapData;
    const tInfo = TIME_LABELS[timeOfDay];
    const shAngle = tInfo.shadowAngle;
    const shLen = tInfo.shadowLen;
    const shDx = Math.cos(shAngle) * shLen;
    const shDy = Math.sin(shAngle) * shLen;

    // 1. Warm sunlit summer meadow base
    const baseGrad = ctx.createLinearGradient(0, 0, 0, height);
    baseGrad.addColorStop(0, '#c8daa1');
    baseGrad.addColorStop(0.28, '#bed492');
    baseGrad.addColorStop(0.65, '#b2cb84');
    baseGrad.addColorStop(1, '#9fb874');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle sunlit warmth patch over village center
    const sunCx = width * 0.52;
    const sunCy = height * 0.56;
    const sunPatch = ctx.createRadialGradient(
      sunCx,
      sunCy,
      80,
      sunCx,
      sunCy,
      Math.max(width, height) * 0.52
    );
    sunPatch.addColorStop(0, 'rgba(248, 240, 198, 0.38)');
    sunPatch.addColorStop(0.65, 'rgba(235, 228, 178, 0.14)');
    sunPatch.addColorStop(1, 'rgba(235, 228, 178, 0)');
    ctx.fillStyle = sunPatch;
    ctx.fillRect(0, 0, width, height);

    // Subtle contour hills (Zámecký vrch / České středohoří slopes on south & west)
    this.drawContourHills(ctx, width, height);

    // Gentle grass tufts & wildflowers across meadow
    this.drawMeadowFlecks(ctx, width, height);

    // 2. Park, meadow & pitch polygons
    this.drawParkPolygons(ctx, mapData);

    // 3. Small inland ponds (chateau park pond etc.)
    this.drawInlandPonds(ctx, mapData);

    // 5. Roads (layered: curbs first, then surfaces, then markings)
    this.drawRoads(ctx, mapData.roads);

    // 6. Railways (Trať 072 + Zubrnická museální železnice T3)
    this.drawRailways(ctx, mapData);

    // 7. OSM Buildings (skip footprints directly under bespoke landmarks)
    this.drawOsmBuildings(ctx, mapData, shDx, shDy);

    // 8. 14 Bespoke Detailed Landmark Structures (+ real tennis courts beside Tivoli/Jiskra)
    this.drawAllLandmarks(ctx, mapData, shDx, shDy);
  }

  private drawContourHills(ctx: CanvasRenderingContext2D, width: number, height: number) {
    ctx.save();
    // South-eastern rolling hills (České středohoří hint)
    const hillBands = [
      { cy: height + 180, cx: width * 0.88, rx: width * 0.42, ry: 440, fill: 'rgba(138, 168, 98, 0.25)' },
      { cy: height + 140, cx: width * 0.86, rx: width * 0.32, ry: 340, fill: 'rgba(128, 158, 88, 0.20)' },
      { cy: height + 170, cx: width * 0.24, rx: width * 0.38, ry: 410, fill: 'rgba(132, 162, 92, 0.22)' },
      { cy: height + 120, cx: width * 0.23, rx: width * 0.28, ry: 290, fill: 'rgba(122, 150, 82, 0.16)' },
    ];
    for (const h of hillBands) {
      ctx.fillStyle = h.fill;
      ctx.beginPath();
      ctx.ellipse(h.cx, h.cy, h.rx, h.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(112, 134, 72, 0.18)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 8]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Gentle southern meadow slope lines
    ctx.strokeStyle = 'rgba(116, 138, 78, 0.22)';
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      const yBase = height * 0.78 + k * 78;
      ctx.moveTo(0, yBase + Math.sin(k) * 20);
      for (let x = 200; x <= width; x += 200) {
        const y = yBase + Math.sin(x * 0.0022 + k * 1.1) * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawMeadowFlecks(ctx: CanvasRenderingContext2D, width: number, height: number) {
    ctx.save();
    for (let gx = 40; gx < width; gx += 68) {
      for (let gy = 40; gy < height - 30; gy += 68) {
        const h = hash2(gx, gy);
        const x = gx + (h - 0.5) * 44;
        const y = gy + (hash2(gy, gx) - 0.5) * 44;
        if (h < 0.48) {
          ctx.strokeStyle = h < 0.24 ? 'rgba(98, 128, 60, 0.28)' : 'rgba(130, 158, 78, 0.30)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x - 3, y + 2);
          ctx.lineTo(x - 5, y - 3);
          ctx.moveTo(x, y + 2);
          ctx.lineTo(x, y - 4);
          ctx.moveTo(x + 3, y + 2);
          ctx.lineTo(x + 5, y - 2);
          ctx.stroke();
        } else if (h > 0.88) {
          ctx.fillStyle = h > 0.94 ? '#f9f2cf' : '#f4cf58';
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  private drawParkPolygons(ctx: CanvasRenderingContext2D, mapData: WorldMapData) {
    for (const poly of mapData.parkPolygons) {
      if (poly.points.length < 3) continue;
      ctx.save();
      tracePoly(ctx, poly.points);

      if (poly.kind === 'park') {
        // Zámecký park Velké Březno — manicured lush lawn
        ctx.fillStyle = '#9fc47a';
        ctx.fill();
        ctx.save();
        ctx.clip();
        const b = getPolygonBounds(poly.points);
        // Subtle mowing stripes
        ctx.fillStyle = 'rgba(255, 252, 224, 0.08)';
        for (let sx = b.minX - 60; sx < b.maxX + 60; sx += 38) {
          ctx.fillRect(sx, b.minY - 20, 19, b.h + 40);
        }
        // Scatter tiny white & lavender park blooms
        for (let x = b.minX + 20; x < b.maxX; x += 48) {
          for (let y = b.minY + 20; y < b.maxY; y += 48) {
            const h = hash2(x * 0.7, y * 0.9);
            if (h > 0.72) {
              ctx.fillStyle = h > 0.88 ? '#f7f3da' : h > 0.8 ? '#f1ca52' : '#d8c2ea';
              ctx.beginPath();
              ctx.arc(x + (h - 0.5) * 26, y + (hash2(y, x) - 0.5) * 26, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        ctx.restore();
        ctx.strokeStyle = '#7ea35c';
        ctx.lineWidth = 3;
        tracePoly(ctx, poly.points);
        ctx.stroke();
      } else if (poly.kind === 'pitch') {
        ctx.fillStyle = '#8db868';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        // meadow / forest
        ctx.fillStyle = poly.kind === 'forest' ? '#8cad6c' : '#b7cf86';
        ctx.fill();
        ctx.strokeStyle = 'rgba(116, 142, 78, 0.30)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawInlandPonds(ctx: CanvasRenderingContext2D, mapData: WorldMapData) {
    const ponds = getInlandWaterPolygons(mapData);
    for (const pond of ponds) {
      ctx.save();
      tracePoly(ctx, pond.points);
      ctx.fillStyle = '#a89f7c'; // soft embankment rim
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#97b26d';
      ctx.stroke();
      ctx.fill();

      const b = getPolygonBounds(pond.points);
      const grad = ctx.createRadialGradient(b.cx, b.cy, 4, b.cx, b.cy, Math.max(b.w, b.h) * 0.6);
      grad.addColorStop(0, '#5a9ec2');
      grad.addColorStop(0.75, '#72b4d3');
      grad.addColorStop(1, '#92c9de');
      tracePoly(ctx, pond.points);
      ctx.fillStyle = grad;
      ctx.fill();

      // Tiny lily pads if large enough
      if (b.w > 45) {
        ctx.fillStyle = '#5f9a4b';
        ctx.beginPath();
        ctx.arc(b.cx - 24, b.cy + 2, 4.5, 0.2, Math.PI * 1.9);
        ctx.lineTo(b.cx - 24, b.cy + 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(b.cx + 28, b.cy - 4, 4, 0.5, Math.PI * 2.1);
        ctx.lineTo(b.cx + 28, b.cy - 4);
        ctx.fill();
        ctx.fillStyle = '#f8e6ea';
        ctx.beginPath();
        ctx.arc(b.cx - 24, b.cy - 1, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private strokeRoadList(
    ctx: CanvasRenderingContext2D,
    roads: MapRoad[],
    width: number,
    color: string,
    dash?: number[]
  ) {
    if (roads.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    for (const r of roads) {
      if (r.points.length < 2) continue;
      ctx.moveTo(r.points[0].x, r.points[0].y);
      for (let i = 1; i < r.points.length; i++) {
        ctx.lineTo(r.points[i].x, r.points[i].y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawRoads(ctx: CanvasRenderingContext2D, roads: MapRoad[]) {
    const footways = roads.filter((r) => r.kind === 'footway' || r.kind === 'service');
    const locals = roads.filter((r) => r.kind === 'local');
    const cycleways = roads.filter((r) => r.kind === 'cycleway');
    const mains = roads.filter((r) => r.kind === 'main');

    // Curb / border pass (underlay so junctions blend smoothly)
    this.strokeRoadList(ctx, footways, 11, 'rgba(130, 114, 78, 0.35)');
    this.strokeRoadList(ctx, locals, 20, '#9e9786');
    this.strokeRoadList(ctx, mains, 34, '#6e6d68');
    this.strokeRoadList(ctx, cycleways, 19, '#935b43');

    // Surface fill pass
    this.strokeRoadList(ctx, footways, 7.5, '#e2d4b4');
    this.strokeRoadList(ctx, locals, 16, '#d3ccbc');
    this.strokeRoadList(ctx, mains, 28, '#95989b');
    this.strokeRoadList(ctx, cycleways, 14, '#cc896b');

    // Crisp subtle road markings
    this.strokeRoadList(ctx, mains, 2, 'rgba(248, 243, 224, 0.72)', [18, 16]);
    this.strokeRoadList(ctx, cycleways, 1.5, 'rgba(255, 246, 232, 0.65)', [10, 12]);

    // Tiny white painted bicycle icons along major cycleway segments
    ctx.save();
    for (const cw of cycleways) {
      for (let i = 0; i < cw.points.length - 1; i++) {
        const a = cw.points[i];
        const b = cw.points[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 160) continue;
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const count = Math.max(1, Math.floor(len / 340));
        for (let k = 1; k <= count; k++) {
          const t = k / (count + 1);
          const x = a.x + (b.x - a.x) * t;
          const y = a.y + (b.y - a.y) * t;
          this.drawTinyBikeGlyph(ctx, x, y, angle);
        }
      }
    }
    ctx.restore();
  }

  private drawTinyBikeGlyph(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = 'rgba(255, 250, 238, 0.85)';
    ctx.lineWidth = 1.4;
    // Two wheels
    ctx.beginPath();
    ctx.arc(-5, 1.5, 2.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(5, 1.5, 2.8, 0, Math.PI * 2);
    ctx.stroke();
    // Simple frame triangle
    ctx.beginPath();
    ctx.moveTo(-5, 1.5);
    ctx.lineTo(-1, -2.5);
    ctx.lineTo(4, -2.5);
    ctx.lineTo(5, 1.5);
    ctx.moveTo(-1, -2.5);
    ctx.lineTo(0, 1.5);
    ctx.stroke();
    ctx.restore();
  }

  private drawRailways(ctx: CanvasRenderingContext2D, mapData: WorldMapData) {
    ctx.save();
    // Filter out clamped vertical edge artifacts (x >= mapData.width+20 with huge dy)
    const cleanSegments: { a: Vec2; b: Vec2 }[] = [];
    for (const rail of mapData.rails) {
      for (let i = 0; i < rail.points.length - 1; i++) {
        const a = rail.points[i];
        const b = rail.points[i + 1];
        const onRightEdge = a.x >= mapData.width + 10 && b.x >= mapData.width + 10;
        const onLeftEdge = a.x <= -10 && b.x <= -10;
        if (onRightEdge || onLeftEdge) continue;
        cleanSegments.push({ a, b });
      }
    }

    // Gravel ballast bed
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(134, 123, 102, 0.72)';
    ctx.lineWidth = 16;
    ctx.beginPath();
    for (const s of cleanSegments) {
      ctx.moveTo(s.a.x, s.a.y);
      ctx.lineTo(s.b.x, s.b.y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#c0b299';
    ctx.lineWidth = 12;
    ctx.stroke();

    // Wooden sleepers perpendicular to track
    ctx.strokeStyle = '#6c513a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    for (const s of cleanSegments) {
      const dx = s.b.x - s.a.x;
      const dy = s.b.y - s.a.y;
      const len = Math.hypot(dx, dy);
      if (len < 6) continue;
      const nx = -dy / len;
      const ny = dx / len;
      const step = 11;
      for (let d = 5; d < len - 2; d += step) {
        const px = s.a.x + (dx / len) * d;
        const py = s.a.y + (dy / len) * d;
        ctx.moveTo(px - nx * 5.2, py - ny * 5.2);
        ctx.lineTo(px + nx * 5.2, py + ny * 5.2);
      }
    }
    ctx.stroke();

    // Twin steel rails
    ctx.strokeStyle = '#4e545c';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    for (const s of cleanSegments) {
      const dx = s.b.x - s.a.x;
      const dy = s.b.y - s.a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const nx = (-dy / len) * 3.1;
      const ny = (dx / len) * 3.1;
      ctx.moveTo(s.a.x + nx, s.a.y + ny);
      ctx.lineTo(s.b.x + nx, s.b.y + ny);
      ctx.moveTo(s.a.x - nx, s.a.y - ny);
      ctx.lineTo(s.b.x - nx, s.b.y - ny);
    }
    ctx.stroke();
    ctx.restore();
  }

  private overlapsAnyLandmark(poly: MapPolygon, mapData: WorldMapData): boolean {
    const b = getPolygonBounds(poly.points);
    const pad = 10;
    const ids = Object.keys(mapData.anchors) as LandmarkId[];
    for (const id of ids) {
      if (id === 'jiskra' || id === 'privoz' || id === 'povrly_privoz' || id === 'valtirov_piskovna') {
        continue; // open areas
      }
      const anchor = mapData.anchors[id];
      if (!anchor) continue;
      const fp = anchor.footprint;
      if (
        b.cx >= fp.x - pad &&
        b.cx <= fp.x + fp.w + pad &&
        b.cy >= fp.y - pad &&
        b.cy <= fp.y + fp.h + pad
      ) {
        return true;
      }
    }
    return false;
  }

  private drawOsmBuildings(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const roofs = ['#c86f4c', '#be6241', '#d07d57', '#b55b3d', '#867872', '#a86048'];
    const walls = ['#efe4cc', '#f3e7c6', '#ebdac2', '#e8dfcd', '#f0dec4'];

    ctx.save();
    // Pass 1: ground shadows
    ctx.fillStyle = 'rgba(54, 58, 36, 0.23)';
    for (const b of mapData.buildings) {
      if (b.points.length < 3 || this.overlapsAnyLandmark(b, mapData)) continue;
      ctx.save();
      ctx.translate(shDx * 0.72, shDy * 0.72);
      tracePoly(ctx, b.points);
      ctx.fill();
      ctx.restore();
    }

    // Pass 2: subtle 2.5D wall base + painted roofs
    for (const b of mapData.buildings) {
      if (b.points.length < 3 || this.overlapsAnyLandmark(b, mapData)) continue;
      const bounds = getPolygonBounds(b.points);
      const h = hash2(bounds.cx, bounds.cy);
      const wallCol = walls[Math.floor(h * walls.length)];
      const roofCol = roofs[Math.floor(hash2(bounds.cy, bounds.cx) * roofs.length)];

      // Slight south extrusion for warm Czech plaster walls
      ctx.save();
      ctx.translate(0, 5);
      tracePoly(ctx, b.points);
      ctx.fillStyle = wallCol;
      ctx.fill();
      ctx.strokeStyle = 'rgba(92, 74, 56, 0.32)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Roof polygon
      tracePoly(ctx, b.points);
      ctx.fillStyle = roofCol;
      ctx.fill();
      ctx.strokeStyle = 'rgba(72, 42, 30, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Subtle sunlit ridge line for larger houses
      if (bounds.w > 18 || bounds.h > 18) {
        ctx.strokeStyle = 'rgba(255, 232, 198, 0.34)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        if (bounds.w >= bounds.h) {
          ctx.moveTo(bounds.cx - bounds.w * 0.28, bounds.cy);
          ctx.lineTo(bounds.cx + bounds.w * 0.28, bounds.cy);
        } else {
          ctx.moveTo(bounds.cx, bounds.cy - bounds.h * 0.28);
          ctx.lineTo(bounds.cx, bounds.cy + bounds.h * 0.28);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawAllLandmarks(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const a = mapData.anchors;
    const zoneId = mapData.zoneId ?? 'velke_brezno';

    // Velké Březno core landmarks (strictly guarded)
    if (a.zamek) this.drawZamek(ctx, mapData, shDx, shDy);
    if (a.pivovar) this.drawPivovar(ctx, mapData, shDx, shDy);
    if (a.coop) this.drawCoopAndAlzaBox(ctx, mapData, shDx, shDy);
    if (a.urad) this.drawUrad(ctx, mapData, shDx, shDy);
    if (a.nadrazi) this.drawNadrazi(ctx, mapData, shDx, shDy);
    if (a.tivoli) this.drawTivoli(ctx, mapData, shDx, shDy);
    if (a.babicka) this.drawBabicka(ctx, mapData, shDx, shDy);
    if (a.skola1) this.drawSkola1(ctx, mapData, shDx, shDy);
    if (a.jidelna) this.drawJidelna(ctx, mapData, shDx, shDy);
    if (a.skola2) this.drawSkola2(ctx, mapData, shDx, shDy);
    if (a.skolka) this.drawSkolka(ctx, mapData, shDx, shDy);
    if (mapData.jiskraPitch) this.drawJiskra(ctx, mapData);
    if (mapData.tennisCourts && mapData.tennisCourts.length > 0) {
      this.drawTennisCourts(ctx, mapData);
    }
    if (a.ropik || mapData.ropikPos) this.drawRopik(ctx, mapData, shDx, shDy);
    if (a.privoz && mapData.ferryDock) this.drawPrivozPier(ctx, mapData);

    // Valtířov landmarks (inline oval ONLY in Valtířov!)
    if (zoneId === 'valtirov' && mapData.piskovnaOval) {
      this.drawValtirovPiskovna(ctx, mapData);
    }
    if (a.valtirov_kopecek) this.drawValtirovKopecek(ctx, mapData, shDx, shDy);
    if (a.valtirov_hrobka) this.drawValtirovHrobka(ctx, mapData, shDx, shDy);

    // Povrly / Neštědice landmarks
    if (a.povrly_privoz) this.drawPovrlyPrivoz(ctx, mapData);
    if (a.povrly_nestedice) this.drawPovrlyNestedice(ctx, mapData, shDx, shDy);
    if (a.povrly_kozivrch) this.drawPovrlyKozivrch(ctx, mapData, shDx, shDy);

    // Zubrnice landmarks
    if (a.zubrnice_nadrazi) this.drawZubrniceNadrazi(ctx, mapData, shDx, shDy);
    if (a.zubrnice_skanzen) this.drawZubrniceSkanzen(ctx, mapData, shDx, shDy);
    if (a.zubrnice_kostel) this.drawZubrniceKostel(ctx, mapData, shDx, shDy);
  }

  private drawZamek(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.zamek;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Sunlit gravel courtyard in front (south/east)
    ctx.fillStyle = '#e7d9b6';
    roundRect(ctx, fp.x - 16, fp.y - 8, fp.w + 38, fp.h + 46, 18);
    ctx.fill();
    ctx.strokeStyle = '#c4b187';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Ornamental courtyard fountain ring
    ctx.fillStyle = '#cfc5ab';
    ctx.beginPath();
    ctx.arc(cx + 22, fp.y + fp.h + 18, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6db6d6';
    ctx.beginPath();
    ctx.arc(cx + 22, fp.y + fp.h + 18, 8.5, 0, Math.PI * 2);
    ctx.fill();

    // Tiny orange-white vintage car slalom cones hint!
    const coneCoords = [
      { x: fp.x + 8, y: fp.y + fp.h + 22 },
      { x: fp.x + 28, y: fp.y + fp.h + 26 },
      { x: fp.x + 48, y: fp.y + fp.h + 20 },
    ];
    for (const c of coneCoords) {
      ctx.fillStyle = '#e35d2c';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff9f0';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shadow
    ctx.fillStyle = 'rgba(48, 52, 34, 0.28)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w, fp.h - 8, 6);
    ctx.fill();

    // Main Neo-Renaissance ochre wings & walls
    ctx.fillStyle = '#e5be6a';
    roundRect(ctx, fp.x, fp.y + 18, fp.w, fp.h - 20, 4);
    ctx.fill();
    ctx.strokeStyle = '#9a7838';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Central projecting risalit facade
    ctx.fillStyle = '#edd086';
    ctx.fillRect(cx - 32, fp.y + 20, 64, fp.h - 20);

    // Arched windows across front facade
    ctx.fillStyle = '#4c5f6e';
    for (let wx = fp.x + 16; wx < fp.x + fp.w - 14; wx += 18) {
      if (Math.abs(wx - cx) < 10) continue;
      ctx.fillRect(wx - 4, fp.y + fp.h - 22, 8, 12);
    }
    // Arched main entrance
    ctx.fillStyle = '#6c4930';
    roundRect(ctx, cx - 10, fp.y + fp.h - 24, 20, 22, 6);
    ctx.fill();

    // Terracotta hipped roof (main block)
    ctx.fillStyle = '#be5636';
    roundRect(ctx, fp.x - 4, fp.y + 2, fp.w + 8, fp.h - 32, 4);
    ctx.fill();
    ctx.strokeStyle = '#7e331f';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Roof sunlit bevel triangles
    ctx.fillStyle = '#d16b46';
    ctx.beginPath();
    ctx.moveTo(fp.x - 4, fp.y + 2);
    ctx.lineTo(fp.x + fp.w + 4, fp.y + 2);
    ctx.lineTo(cx + 42, fp.y + 38);
    ctx.lineTo(cx - 42, fp.y + 38);
    ctx.closePath();
    ctx.fill();

    // Ridge line with decorative crest finials
    ctx.strokeStyle = '#f2caa2';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 48, fp.y + 38);
    ctx.lineTo(cx + 48, fp.y + 38);
    ctx.stroke();

    // Side corner turret (iconic chateau silhouette!)
    const tx = fp.x + 18;
    const ty = fp.y + fp.h - 22;
    ctx.fillStyle = '#e7c473';
    ctx.beginPath();
    ctx.arc(tx, ty, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8b6830';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#a8442a';
    ctx.beginPath();
    ctx.arc(tx, ty - 4, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c85a3a';
    ctx.beginPath();
    ctx.arc(tx - 4, ty - 8, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8c456';
    ctx.beginPath();
    ctx.arc(tx, ty - 4, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Small tasteful plaque sign
    this.drawBuildingBadge(ctx, cx, fp.y - 10, 'ZÁMEK VELKÉ BŘEZNO', '#96562e');
    ctx.restore();
  }

  private drawPivovar(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.pivovar;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Cobblestone brewery yard
    ctx.fillStyle = '#cbc1ac';
    roundRect(ctx, fp.x - 14, fp.y - 10, fp.w + 28, fp.h + 34, 10);
    ctx.fill();
    ctx.strokeStyle = '#9a8f7a';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Building shadow
    ctx.fillStyle = 'rgba(48, 46, 36, 0.28)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w, fp.h - 4, 4);
    ctx.fill();

    // Red-brick industrial hall walls
    ctx.fillStyle = '#9d4332';
    roundRect(ctx, fp.x, fp.y + 18, fp.w, fp.h - 18, 3);
    ctx.fill();
    ctx.strokeStyle = '#68261b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle brick courses
    ctx.strokeStyle = 'rgba(255, 224, 198, 0.16)';
    ctx.lineWidth = 1;
    for (let y = fp.y + 28; y < fp.y + fp.h; y += 9) {
      ctx.beginPath();
      ctx.moveTo(fp.x + 4, y);
      ctx.lineTo(fp.x + fp.w - 4, y);
      ctx.stroke();
    }

    // Arched brew-hall windows
    ctx.fillStyle = '#e5cf93';
    for (let wx = fp.x + 22; wx < fp.x + fp.w - 18; wx += 26) {
      roundRect(ctx, wx - 6, fp.y + fp.h - 24, 12, 14, 5);
      ctx.fill();
      ctx.strokeStyle = '#6c291d';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Slate brewery gable roof
    ctx.fillStyle = '#5c5856';
    roundRect(ctx, fp.x - 4, fp.y + 4, fp.w + 8, fp.h - 32, 3);
    ctx.fill();
    ctx.fillStyle = '#6e6966';
    ctx.fillRect(fp.x - 2, fp.y + 6, fp.w + 4, (fp.h - 32) * 0.45);
    ctx.strokeStyle = '#3b3735';
    ctx.lineWidth = 2;
    ctx.strokeRect(fp.x - 4, fp.y + 4, fp.w + 8, fp.h - 32);

    // Tall striped red-and-cream brewery chimney!
    const chX = fp.x + fp.w - 26;
    const chY = fp.y + 20;
    // Chimney long shadow
    ctx.strokeStyle = 'rgba(42, 42, 32, 0.25)';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(chX, chY);
    ctx.lineTo(chX + shDx * 2.5, chY + shDy * 2.5);
    ctx.stroke();

    // Chimney shaft
    ctx.fillStyle = '#aa4332';
    ctx.beginPath();
    ctx.arc(chX, chY, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f2e8d0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(chX, chY, 9.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#3a2b28';
    ctx.beginPath();
    ctx.arc(chX, chY, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Wooden beer barrels by loading bay
    const barrels = [
      { x: fp.x + 18, y: fp.y + fp.h + 10 },
      { x: fp.x + 32, y: fp.y + fp.h + 11 },
      { x: fp.x + 25, y: fp.y + fp.h + 4 },
    ];
    for (const b of barrels) {
      ctx.fillStyle = '#9c6b3a';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4e3319';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Iconic brewery sign "BŘEZŇÁK"
    ctx.fillStyle = '#f7ebd1';
    roundRect(ctx, cx - 42, fp.y + 18, 84, 21, 5);
    ctx.fill();
    ctx.strokeStyle = '#b0862e';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#8b261b';
    ctx.font = '800 12px "Fraunces", serif';
    ctx.textAlign = 'center';
    ctx.fillText('BŘEZŇÁK', cx, fp.y + 33);

    ctx.restore();
  }

  private drawCoopAndAlzaBox(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.coop;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Paved shop forecourt
    ctx.fillStyle = '#ddd6c5';
    roundRect(ctx, fp.x - 10, fp.y - 6, fp.w + 46, fp.h + 30, 8);
    ctx.fill();

    // Shadow
    ctx.fillStyle = 'rgba(48, 52, 34, 0.25)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w - 4, fp.h - 4, 4);
    ctx.fill();

    // Cream village shop walls
    ctx.fillStyle = '#f3ebd8';
    roundRect(ctx, fp.x, fp.y + 16, fp.w - 4, fp.h - 16, 4);
    ctx.fill();
    ctx.strokeStyle = '#998d77';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Terracotta-gray flat pitched roof
    ctx.fillStyle = '#828b92';
    roundRect(ctx, fp.x - 4, fp.y + 2, fp.w + 4, fp.h - 28, 4);
    ctx.fill();
    ctx.strokeStyle = '#50575e';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Shop signage band
    ctx.fillStyle = '#1f64ad';
    ctx.fillRect(fp.x + 8, fp.y + fp.h - 32, fp.w - 20, 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COOP POTRAVINY', cx - 2, fp.y + fp.h - 22.5);

    // Blue-and-white striped storefront awning
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2472c8' : '#f7f5ee';
      ctx.fillRect(fp.x + 8 + i * 11.5, fp.y + fp.h - 19, 11.5, 11);
    }
    ctx.strokeStyle = 'rgba(30, 54, 86, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(fp.x + 8, fp.y + fp.h - 19, 92, 11);

    // Storefront glass door
    ctx.fillStyle = '#7bb4d4';
    ctx.fillRect(cx - 10, fp.y + fp.h - 8, 20, 8);

    // UNMISTAKABLE bright-green AlzaBox locker cabinet right next to COOP!
    const ax = fp.x + fp.w + 2;
    const ay = fp.y + 20;
    ctx.fillStyle = 'rgba(38, 52, 30, 0.25)';
    roundRect(ctx, ax + 5, ay + 6, 30, 48, 3);
    ctx.fill();

    // Bright Alza green body
    ctx.fillStyle = '#6ec22d';
    roundRect(ctx, ax, ay, 30, 48, 3);
    ctx.fill();
    ctx.strokeStyle = '#3c7a12';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // White header strip with "Alza" hint
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ax + 3, ay + 3, 24, 9);
    ctx.fillStyle = '#2d6812';
    ctx.font = '800 6.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ALZABOX', ax + 15, ay + 10);

    // Individual locker doors + touchscreen
    ctx.strokeStyle = '#3f7f16';
    ctx.lineWidth = 1;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = r === 1 && c === 1 ? '#1e3444' : '#85d642';
        ctx.fillRect(ax + 3 + c * 8, ay + 15 + r * 10, 7, 8.5);
        ctx.strokeRect(ax + 3 + c * 8, ay + 15 + r * 10, 7, 8.5);
      }
    }

    this.drawBuildingBadge(ctx, cx + 10, fp.y - 10, 'COOP & ALZABOX', '#1f64ad');
    ctx.restore();
  }

  private drawUrad(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.urad;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Municipal stone plaza
    ctx.fillStyle = '#d9d2c2';
    roundRect(ctx, fp.x - 12, fp.y - 8, fp.w + 24, fp.h + 32, 8);
    ctx.fill();

    // Shadow
    ctx.fillStyle = 'rgba(48, 52, 34, 0.27)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w, fp.h - 4, 4);
    ctx.fill();

    // Dignified cream-ivory facade
    ctx.fillStyle = '#f5ecd7';
    roundRect(ctx, fp.x, fp.y + 18, fp.w, fp.h - 18, 4);
    ctx.fill();
    ctx.strokeStyle = '#9b8d72';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Classic slate/terracotta roof
    ctx.fillStyle = '#a85038';
    roundRect(ctx, fp.x - 4, fp.y + 2, fp.w + 8, fp.h - 32, 4);
    ctx.fill();
    ctx.strokeStyle = '#6c2f20';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Central gable triangle
    ctx.fillStyle = '#f5ecd7';
    ctx.beginPath();
    ctx.moveTo(cx - 28, fp.y + 42);
    ctx.lineTo(cx, fp.y + 18);
    ctx.lineTo(cx + 28, fp.y + 42);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#9b8d72';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Municipal green-gold crest on gable
    ctx.fillStyle = '#2d6b4e';
    ctx.beginPath();
    ctx.arc(cx, fp.y + 33, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e7b844';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Entry steps & arched double doors
    ctx.fillStyle = '#c4baa4';
    ctx.fillRect(cx - 16, fp.y + fp.h - 4, 32, 8);
    ctx.fillStyle = '#6e492e';
    roundRect(ctx, cx - 10, fp.y + fp.h - 22, 20, 20, 4);
    ctx.fill();

    // Symmetrical windows
    ctx.fillStyle = '#4e6474';
    for (const wx of [fp.x + 18, fp.x + 36, fp.x + fp.w - 44, fp.x + fp.w - 26]) {
      ctx.fillRect(wx, fp.y + fp.h - 22, 9, 12);
    }

    // Pole base for Obecní rozhlas (brass horn speaker!)
    const spX = fp.x + fp.w + 8;
    const spY = fp.y + fp.h - 6;
    ctx.strokeStyle = '#5f5b52';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(spX, spY + 12);
    ctx.lineTo(spX, spY - 30);
    ctx.stroke();
    // Dual brass horn cones
    ctx.fillStyle = '#e0b341';
    ctx.beginPath();
    ctx.moveTo(spX, spY - 28);
    ctx.lineTo(spX - 9, spY - 34);
    ctx.lineTo(spX - 9, spY - 22);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(spX, spY - 28);
    ctx.lineTo(spX + 9, spY - 34);
    ctx.lineTo(spX + 9, spY - 22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7c5d19';
    ctx.lineWidth = 1;
    ctx.stroke();

    this.drawBuildingBadge(ctx, cx, fp.y - 26, 'OBECNÍ ÚŘAD', '#2d6b4e');
    ctx.restore();
  }

  private drawNadrazi(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.nadrazi;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Platform concrete/gravel strip along the tracks (south side facing railway!)
    ctx.fillStyle = '#c8c1b0';
    roundRect(ctx, fp.x - 18, fp.y + fp.h - 8, fp.w + 36, 26, 4);
    ctx.fill();
    ctx.strokeStyle = '#e8dfc4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fp.x - 14, fp.y + fp.h + 15);
    ctx.lineTo(fp.x + fp.w + 14, fp.y + fp.h + 15);
    ctx.stroke();

    // Shadow
    ctx.fillStyle = 'rgba(48, 52, 34, 0.28)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w, fp.h - 10, 4);
    ctx.fill();

    // Austro-Hungarian ochre-cream station walls
    ctx.fillStyle = '#ead3a2';
    roundRect(ctx, fp.x, fp.y + 18, fp.w, fp.h - 28, 3);
    ctx.fill();
    ctx.strokeStyle = '#8b6f47';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Terracotta station roof
    ctx.fillStyle = '#b44c34';
    roundRect(ctx, fp.x - 5, fp.y + 2, fp.w + 10, fp.h - 36, 3);
    ctx.fill();
    ctx.strokeStyle = '#712b1c';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Covered wooden platform canopy
    ctx.fillStyle = '#8a6642';
    roundRect(ctx, fp.x - 8, fp.y + fp.h - 16, fp.w + 16, 15, 2);
    ctx.fill();
    ctx.strokeStyle = '#4e351e';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Classic blue ČD-style station name plaque "VELKÉ BŘEZNO"
    ctx.fillStyle = '#1f4f9c';
    roundRect(ctx, cx - 50, fp.y + 20, 100, 18, 3);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VELKÉ BŘEZNO', cx, fp.y + 32.5);

    // Waiting bench on platform
    ctx.fillStyle = '#a06c3b';
    ctx.fillRect(fp.x + 18, fp.y + fp.h + 4, 24, 5);
    ctx.fillRect(fp.x + fp.w - 42, fp.y + fp.h + 4, 24, 5);

    this.drawBuildingBadge(ctx, cx, fp.y - 10, 'NÁDRAŽÍ • TRAŤ 072 / T3', '#9d3228');
    ctx.restore();
  }

  private drawTivoli(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.tivoli;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Warm sunlit excursion beer-garden gravel terrace
    ctx.fillStyle = '#e5d5b0';
    roundRect(ctx, fp.x - 14, fp.y - 6, fp.w + 28, fp.h + 48, 16);
    ctx.fill();
    ctx.strokeStyle = '#bfa878';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Shadow
    ctx.fillStyle = 'rgba(48, 52, 34, 0.24)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w, fp.h - 20, 8);
    ctx.fill();

    // Art Nouveau cream & pale sage pavilion
    ctx.fillStyle = '#f4edd9';
    roundRect(ctx, fp.x + 6, fp.y + 16, fp.w - 12, fp.h - 32, 6);
    ctx.fill();
    ctx.strokeStyle = '#6c8d74';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Ornamental sage green curved veranda roof
    ctx.fillStyle = '#6c9c7d';
    roundRect(ctx, fp.x + 2, fp.y + 4, fp.w - 4, fp.h - 40, 8);
    ctx.fill();
    ctx.strokeStyle = '#40664e';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Roof skylight stripe
    ctx.fillStyle = 'rgba(255, 250, 224, 0.35)';
    roundRect(ctx, cx - 34, fp.y + 12, 68, 16, 4);
    ctx.fill();

    // Wooden beer-garden picnic tables + cream/green parasols
    const umbrellas = [
      { x: fp.x + 24, y: fp.y + fp.h + 14, col: '#2d7656' },
      { x: cx, y: fp.y + fp.h + 22, col: '#c95c3c' },
      { x: fp.x + fp.w - 24, y: fp.y + fp.h + 14, col: '#e3b948' },
    ];
    for (const u of umbrellas) {
      // Table shadow
      ctx.fillStyle = 'rgba(54, 48, 34, 0.22)';
      ctx.beginPath();
      ctx.arc(u.x + 4, u.y + 5, 16, 0, Math.PI * 2);
      ctx.fill();
      // Umbrella canopy
      ctx.fillStyle = u.col;
      ctx.beginPath();
      ctx.arc(u.x, u.y, 15, 0, Math.PI * 2);
      ctx.fill();
      // Cream stripes
      ctx.fillStyle = '#faf3e0';
      for (let a = 0; a < 4; a++) {
        ctx.beginPath();
        ctx.moveTo(u.x, u.y);
        ctx.arc(u.x, u.y, 15, a * (Math.PI / 2), a * (Math.PI / 2) + Math.PI / 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(50, 44, 34, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(u.x, u.y, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#6c4930';
      ctx.beginPath();
      ctx.arc(u.x, u.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawBuildingBadge(ctx, cx, fp.y - 10, 'TIVOLI • VÝLETNÍ PAVILON', '#4e7d5d');
    ctx.restore();
  }

  private drawBabicka(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.babicka;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Zahradnictví Kolev (Klášterní 55) — warm gravel yard with flower beds
    ctx.fillStyle = '#e7dcc2';
    roundRect(ctx, fp.x - 18, fp.y - 10, fp.w + 36, fp.h + 34, 10);
    ctx.fill();
    ctx.strokeStyle = '#9b8b6d';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Low wooden garden fence with open west entrance toward Pivovarská street
    ctx.strokeStyle = '#8b623b';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 4]);
    ctx.strokeRect(fp.x - 16, fp.y - 8, fp.w + 32, fp.h + 30);
    ctx.setLineDash([]);
    ctx.fillStyle = '#e7dcc2';
    ctx.fillRect(fp.x - 19, fp.y + fp.h / 2 - 16, 8, 32);

    // Greenhouse shadow
    ctx.fillStyle = 'rgba(46, 56, 40, 0.22)';
    roundRect(ctx, fp.x + 4 + shDx, fp.y + 4 + shDy, fp.w * 0.62, fp.h - 14, 4);
    ctx.fill();

    // Glass greenhouse (skleník) with sunny sky reflections!
    const gx = fp.x + 2;
    const gy = fp.y + 2;
    const gw = fp.w * 0.62;
    const gh = fp.h - 14;
    ctx.fillStyle = '#cce8f4';
    roundRect(ctx, gx, gy, gw, gh, 4);
    ctx.fill();
    // Diagonal sunlight sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.moveTo(gx + 10, gy + 2);
    ctx.lineTo(gx + 26, gy + 2);
    ctx.lineTo(gx + 12, gy + gh - 2);
    ctx.lineTo(gx + 2, gy + gh - 2);
    ctx.closePath();
    ctx.fill();
    // Greenhouse mullions & ridge
    ctx.strokeStyle = '#f8fbfe';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      const mx = gx + (gw * i) / 4;
      ctx.beginPath();
      ctx.moveTo(mx, gy);
      ctx.lineTo(mx, gy + gh);
      ctx.stroke();
    }
    ctx.strokeStyle = '#47768c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, gy + gh * 0.5);
    ctx.lineTo(gx + gw, gy + gh * 0.5);
    ctx.stroke();
    roundRect(ctx, gx, gy, gw, gh, 4);
    ctx.stroke();

    // Little green plants visible through glass roof
    for (let px = gx + 10; px < gx + gw - 6; px += 14) {
      for (const py of [gy + 16, gy + gh - 15]) {
        ctx.fillStyle = 'rgba(67, 148, 72, 0.55)';
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Wooden garden shop shed next to greenhouse
    const sx = gx + gw + 6;
    const sw = fp.w - gw - 8;
    const sh = fp.h - 18;
    ctx.fillStyle = 'rgba(46, 52, 34, 0.24)';
    roundRect(ctx, sx + shDx, gy + 4 + shDy, sw, sh, 3);
    ctx.fill();
    ctx.fillStyle = '#c97b3c';
    roundRect(ctx, sx, gy + 4, sw, sh, 3);
    ctx.fill();
    ctx.fillStyle = '#4d7c3f';
    roundRect(ctx, sx - 1, gy + 2, sw + 2, sh * 0.52, 3);
    ctx.fill();
    ctx.strokeStyle = '#2d4d23';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(sx - 1, gy + 2, sw + 2, sh * 0.52);

    // Rows of colorful flower pots & geraniums in front of greenhouse!
    const potColors = ['#e11d48', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444', '#facc15'];
    for (let i = 0; i < 6; i++) {
      const fx = fp.x - 6 + i * 18;
      const fy = fp.y + fp.h + 4 + (i % 2) * 3;
      ctx.fillStyle = '#b45309';
      ctx.fillRect(fx - 5, fy - 1, 10, 6);
      ctx.fillStyle = '#4d9c48';
      ctx.beginPath();
      ctx.arc(fx, fy - 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = potColors[i % potColors.length];
      ctx.beginPath();
      ctx.arc(fx - 2, fy - 3, 2.8, 0, Math.PI * 2);
      ctx.arc(fx + 2, fy - 1, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sunflower accent by the gate
    ctx.fillStyle = '#5a8f3d';
    ctx.beginPath();
    ctx.arc(fp.x + fp.w + 8, fp.y + 18, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(fp.x + fp.w + 8, fp.y + 18, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#713f12';
    ctx.beginPath();
    ctx.arc(fp.x + fp.w + 8, fp.y + 18, 2.4, 0, Math.PI * 2);
    ctx.fill();

    this.drawBuildingBadge(ctx, cx, fp.y - 16, 'ZAHRADNICTVÍ KOLEV', '#2d6a4f');
    ctx.restore();
  }

  private drawSkola1(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.skola1;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Neat school courtyard & front stone walkway
    ctx.fillStyle = '#ddd3bc';
    roundRect(ctx, fp.x - 14, fp.y - 8, fp.w + 28, fp.h + 22, 10);
    ctx.fill();
    ctx.strokeStyle = '#b4a585';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Front granite steps leading to main portal
    ctx.fillStyle = '#bfb8a8';
    ctx.fillRect(cx - 18, fp.y + fp.h - 2, 36, 12);
    ctx.strokeStyle = '#8b8372';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cx - 18, fp.y + fp.h - 2, 36, 12);
    ctx.beginPath();
    ctx.moveTo(cx - 18, fp.y + fp.h + 4);
    ctx.lineTo(cx + 18, fp.y + fp.h + 4);
    ctx.stroke();

    // Cast shadow
    ctx.fillStyle = 'rgba(48, 52, 34, 0.28)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w, fp.h - 4, 4);
    ctx.fill();

    // Stately warm-ochre school facade
    ctx.fillStyle = '#ecc57a';
    roundRect(ctx, fp.x, fp.y + 18, fp.w, fp.h - 20, 3);
    ctx.fill();
    ctx.strokeStyle = '#9c7432';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle cream ground-floor rustication band
    ctx.fillStyle = '#f5e1b0';
    ctx.fillRect(fp.x + 2, fp.y + fp.h - 20, fp.w - 4, 18);
    ctx.strokeStyle = '#b9934c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(fp.x + 2, fp.y + fp.h - 20);
    ctx.lineTo(fp.x + fp.w - 2, fp.y + fp.h - 20);
    ctx.stroke();

    // Tidy rows of arched/tall classroom windows
    const winXs = [
      fp.x + 12,
      fp.x + 28,
      fp.x + fp.w - 36,
      fp.x + fp.w - 20,
    ];
    for (const wx of winXs) {
      // Upper floor classroom window
      ctx.fillStyle = '#536f82';
      ctx.fillRect(wx, fp.y + 24, 9, 13);
      ctx.strokeStyle = '#f8f3e4';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(wx, fp.y + 24, 9, 13);
      ctx.beginPath();
      ctx.moveTo(wx + 4.5, fp.y + 24);
      ctx.lineTo(wx + 4.5, fp.y + 37);
      ctx.stroke();

      // Lower floor classroom window
      ctx.fillStyle = '#4a6476';
      ctx.fillRect(wx, fp.y + fp.h - 17, 9, 11);
      ctx.strokeStyle = '#f8f3e4';
      ctx.strokeRect(wx, fp.y + fp.h - 17, 9, 11);
    }

    // Arched oak entrance door
    ctx.fillStyle = '#704728';
    roundRect(ctx, cx - 10, fp.y + fp.h - 20, 20, 19, 5);
    ctx.fill();
    ctx.strokeStyle = '#472a15';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Little brass plaque beside entrance
    ctx.fillStyle = '#e5b94c';
    ctx.fillRect(cx + 13, fp.y + fp.h - 16, 7, 5);

    // Pitched terracotta roof
    ctx.fillStyle = '#ba5335';
    roundRect(ctx, fp.x - 4, fp.y + 2, fp.w + 8, fp.h - 32, 3);
    ctx.fill();
    ctx.fillStyle = '#cf6846';
    ctx.fillRect(fp.x - 2, fp.y + 4, fp.w + 4, (fp.h - 32) * 0.45);
    ctx.strokeStyle = '#752d1a';
    ctx.lineWidth = 2;
    ctx.strokeRect(fp.x - 4, fp.y + 2, fp.w + 8, fp.h - 32);

    // Central classic school gable
    ctx.fillStyle = '#f2d38c';
    ctx.beginPath();
    ctx.moveTo(cx - 24, fp.y + 34);
    ctx.lineTo(cx, fp.y + 8);
    ctx.lineTo(cx + 24, fp.y + 34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8b6426';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Iconic round clock dial in the gable!
    ctx.fillStyle = '#fffdf5';
    ctx.beginPath();
    ctx.arc(cx, fp.y + 25, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4c3818';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Clock hands (8:00 AM school bell time!)
    ctx.strokeStyle = '#2d2418';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx, fp.y + 25);
    ctx.lineTo(cx, fp.y + 19.5);
    ctx.moveTo(cx, fp.y + 25);
    ctx.lineTo(cx - 4, fp.y + 27);
    ctx.stroke();

    this.drawBuildingBadge(ctx, cx, fp.y - 12, 'ZŠ ŠKOLNÍ 87', '#9c621c');
    ctx.restore();
  }

  // ==================== VALTÍŘOV LANDMARKS ====================

  private drawValtirovPiskovna(ctx: CanvasRenderingContext2D, mapData: WorldMapData) {
    const oval = mapData.piskovnaOval;
    if (!oval) return;
    const { cx, cy, rx, ry } = oval;
    const trackW = 30;
    ctx.save();

    // Soft grassy embankment around the 500 m asphalt in-line oval
    ctx.fillStyle = '#8eb56c';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + trackW * 0.5 + 22, ry + trackW * 0.5 + 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 102, 48, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Outer gravel curb rim
    ctx.strokeStyle = '#c8bea4';
    ctx.lineWidth = trackW + 10;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Smooth slate-gray asphalt in-line track
    ctx.strokeStyle = '#5c646c';
    ctx.lineWidth = trackW;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle sunlit asphalt sheen
    ctx.strokeStyle = 'rgba(130, 140, 150, 0.32)';
    ctx.lineWidth = trackW - 8;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp outer & inner white track edge markings
    ctx.strokeStyle = 'rgba(250, 250, 245, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + trackW * 0.42, ry + trackW * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx - trackW * 0.42, ry - trackW * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Dashed center lane line
    ctx.strokeStyle = 'rgba(255, 252, 240, 0.7)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Green manicured center lawn with mowed stripes
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx - trackW * 0.5 - 5, ry - trackW * 0.5 - 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#75b052';
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 252, 224, 0.1)';
    for (let sx = cx - rx; sx < cx + rx; sx += 24) {
      ctx.fillRect(sx, cy - ry, 12, ry * 2);
    }
    ctx.restore();
    ctx.strokeStyle = '#4e7c38';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx - trackW * 0.5 - 5, ry - trackW * 0.5 - 5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle wooden benches inside center lawn
    for (const bx of [cx - 32, cx + 10]) {
      ctx.fillStyle = 'rgba(42, 52, 28, 0.22)';
      roundRect(ctx, bx + 2, cy - 10, 26, 8, 2);
      ctx.fill();
      ctx.fillStyle = '#9e6b38';
      roundRect(ctx, bx, cy - 12, 26, 8, 2);
      ctx.fill();
      ctx.strokeStyle = '#5a3a1a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Center Pískovna 500 m badge inside oval
    ctx.fillStyle = 'rgba(255, 250, 232, 0.9)';
    roundRect(ctx, cx - 44, cy + 8, 88, 18, 9);
    ctx.fill();
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#0369a1';
    ctx.font = '800 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('OKRUH 500 m', cx, cy + 17.5);

    // Red-and-white checkered Start/Finish line on the south straight
    const sfY = cy + ry;
    const rows = 2;
    const cols = 6;
    const cellW = 4;
    const cellH = trackW / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#d6332e';
        ctx.fillRect(
          cx - cellW + r * cellW,
          sfY - trackW * 0.5 + c * cellH,
          cellW,
          cellH
        );
      }
    }

    // Bright orange corner cones along outer curves
    const coneAngles = [0, 0.45, -0.45, Math.PI, Math.PI + 0.45, Math.PI - 0.45];
    for (const ang of coneAngles) {
      const kx = cx + Math.cos(ang) * (rx + trackW * 0.5 + 7);
      const ky = cy + Math.sin(ang) * (ry + trackW * 0.5 + 7);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(kx, ky, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(kx, ky, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wooden Pískovna signpost on the north side
    this.drawBuildingBadge(ctx, cx, cy - ry - trackW * 0.5 - 18, 'PÍSKOVNA · IN-LINE OVÁL', '#0284c7');
    ctx.restore();
  }

  private drawValtirovKopecek(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.valtirov_kopecek;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Cozy gravel beer-garden courtyard
    ctx.fillStyle = '#e5d6b4';
    roundRect(ctx, fp.x - 16, fp.y - 8, fp.w + 34, fp.h + 44, 14);
    ctx.fill();
    ctx.strokeStyle = '#bda87c';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Ground shadow
    ctx.fillStyle = 'rgba(48, 46, 34, 0.28)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w, fp.h - 4, 4);
    ctx.fill();

    // Warm cream inn facade
    ctx.fillStyle = '#f6ecd4';
    roundRect(ctx, fp.x, fp.y + 18, fp.w, fp.h - 18, 4);
    ctx.fill();
    ctx.strokeStyle = '#9a7e56';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Arched pub doorway & warm amber windows
    ctx.fillStyle = '#6c4226';
    roundRect(ctx, cx - 9, fp.y + fp.h - 20, 18, 20, 5);
    ctx.fill();
    ctx.fillStyle = '#e6b85c';
    for (const wx of [fp.x + 14, fp.x + 30, fp.x + fp.w - 38, fp.x + fp.w - 22]) {
      ctx.fillRect(wx, fp.y + fp.h - 20, 9, 10);
      ctx.strokeStyle = '#704b28';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(wx, fp.y + fp.h - 20, 9, 10);
    }

    // Terracotta pitched pub roof
    ctx.fillStyle = '#b94e32';
    roundRect(ctx, fp.x - 5, fp.y + 2, fp.w + 10, fp.h - 32, 4);
    ctx.fill();
    ctx.fillStyle = '#d16745';
    ctx.fillRect(fp.x - 3, fp.y + 4, fp.w + 6, (fp.h - 32) * 0.45);
    ctx.strokeStyle = '#712b1a';
    ctx.lineWidth = 2;
    ctx.strokeRect(fp.x - 5, fp.y + 2, fp.w + 10, fp.h - 32);

    // Beer-garden wooden tables & striped umbrellas
    const umbrellas = [
      { x: fp.x + 16, y: fp.y + fp.h + 18, col: '#b45309' },
      { x: fp.x + fp.w - 16, y: fp.y + fp.h + 18, col: '#2d6b4e' },
    ];
    for (const u of umbrellas) {
      ctx.fillStyle = 'rgba(48, 42, 30, 0.2)';
      ctx.beginPath();
      ctx.arc(u.x + 3, u.y + 4, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = u.col;
      ctx.beginPath();
      ctx.arc(u.x, u.y, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#faf3e0';
      for (let a = 0; a < 4; a++) {
        ctx.beginPath();
        ctx.moveTo(u.x, u.y);
        ctx.arc(u.x, u.y, 12.5, a * (Math.PI / 2), a * (Math.PI / 2) + Math.PI / 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(54, 42, 28, 0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(u.x, u.y, 12.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Wooden hanging pub sign on iron bracket
    ctx.strokeStyle = '#3f3830';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fp.x + fp.w, fp.y + fp.h - 24);
    ctx.lineTo(fp.x + fp.w + 13, fp.y + fp.h - 24);
    ctx.stroke();
    ctx.fillStyle = '#7c3f18';
    roundRect(ctx, fp.x + fp.w + 3, fp.y + fp.h - 22, 14, 10, 2);
    ctx.fill();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1;
    ctx.stroke();

    this.drawBuildingBadge(ctx, cx, fp.y - 12, 'HOSTINEC NA KOPEČKU · ČP. 8', '#9a3412');
    ctx.restore();
  }

  private drawValtirovHrobka(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.valtirov_hrobka;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Stone cemetery terrace & low perimeter wall
    ctx.fillStyle = '#cfcbb8';
    roundRect(ctx, fp.x - 16, fp.y - 12, fp.w + 36, fp.h + 28, 12);
    ctx.fill();
    ctx.strokeStyle = '#8b8672';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Gothic Kostel sv. Václava (left block with tall red-tile steeple)
    const kx = fp.x + 2;
    const ky = fp.y + 8;
    const kw = fp.w * 0.48;
    const kh = fp.h - 14;
    ctx.fillStyle = 'rgba(42, 46, 36, 0.28)';
    roundRect(ctx, kx + shDx, ky + shDy, kw, kh, 3);
    ctx.fill();
    // Cream church nave
    ctx.fillStyle = '#f2e8cf';
    roundRect(ctx, kx, ky + 14, kw, kh - 14, 3);
    ctx.fill();
    ctx.strokeStyle = '#8e8064';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Red-tile gable roof
    ctx.fillStyle = '#b44830';
    roundRect(ctx, kx - 2, ky + 4, kw + 4, kh - 28, 3);
    ctx.fill();
    ctx.strokeStyle = '#6c2416';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Gothic steeple tower & red spire
    const sx = kx + kw * 0.5;
    const sy = ky + 16;
    ctx.fillStyle = '#ece0c4';
    ctx.fillRect(sx - 11, sy - 16, 22, 24);
    ctx.strokeStyle = '#7e7156';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(sx - 11, sy - 16, 22, 24);
    ctx.fillStyle = '#9e3320';
    ctx.beginPath();
    ctx.moveTo(sx - 13, sy - 15);
    ctx.lineTo(sx, sy - 38);
    ctx.lineTo(sx + 13, sy - 15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5e1d12';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Tiny brass cross
    ctx.strokeStyle = '#d4a026';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 38);
    ctx.lineTo(sx, sy - 46);
    ctx.moveTo(sx - 3.5, sy - 43);
    ctx.lineTo(sx + 3.5, sy - 43);
    ctx.stroke();

    // Neoclassical Chotkovská hrobka (right stone tomb with triangular pediment & columns)
    const hx = kx + kw + 10;
    const hy = fp.y + 18;
    const hw = fp.w * 0.44;
    const hh = fp.h - 24;
    ctx.fillStyle = 'rgba(42, 46, 36, 0.28)';
    roundRect(ctx, hx + shDx, hy + shDy, hw, hh, 2);
    ctx.fill();
    ctx.fillStyle = '#dcd6c6';
    roundRect(ctx, hx, hy + 10, hw, hh - 10, 2);
    ctx.fill();
    ctx.strokeStyle = '#747064';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Stone portico columns
    ctx.fillStyle = '#ebe6da';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(hx + 5 + i * ((hw - 14) / 3), hy + 20, 4, hh - 22);
    }
    // Neoclassical stone pediment triangle
    ctx.fillStyle = '#cfcab8';
    ctx.beginPath();
    ctx.moveTo(hx - 3, hy + 16);
    ctx.lineTo(hx + hw * 0.5, hy);
    ctx.lineTo(hx + hw + 3, hy + 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6c685c';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Iron crest door
    ctx.fillStyle = '#3b3c3a';
    roundRect(ctx, hx + hw * 0.5 - 6, hy + hh - 16, 12, 16, 3);
    ctx.fill();

    // Tall dark-green cypresses framing the tomb!
    const cypresses = [
      { x: hx - 3, y: hy + hh + 2 },
      { x: hx + hw + 8, y: hy + 18 },
      { x: hx + hw + 8, y: hy + hh + 2 },
      { x: kx - 8, y: ky + kh + 2 },
    ];
    for (const c of cypresses) {
      ctx.fillStyle = 'rgba(32, 42, 24, 0.24)';
      ctx.beginPath();
      ctx.ellipse(c.x + 3, c.y + 4, 7, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#234a30';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y - 8, 5.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#336642';
      ctx.beginPath();
      ctx.ellipse(c.x - 1.5, c.y - 10, 2.5, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawBuildingBadge(ctx, cx, fp.y - 36, 'KOSTEL SV. VÁCLAVA & HROBKA', '#57534e');
    ctx.restore();
  }

  // ==================== POVRLY / NEŠTĚDICE LANDMARKS ====================

  private drawPovrlyPrivoz(ctx: CanvasRenderingContext2D, mapData: WorldMapData) {
    const anchor = mapData.anchors.povrly_privoz;
    if (!anchor) return;
    const p = anchor.pos;
    ctx.save();

    // Gravel embankment landing pad
    ctx.fillStyle = '#d3c5a6';
    roundRect(ctx, p.x - 34, p.y - 18, 68, 36, 8);
    ctx.fill();
    ctx.strokeStyle = '#9c8c6c';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Northern wooden ferry pier extending south into the Labe
    ctx.fillStyle = '#a07242';
    ctx.fillRect(p.x - 20, p.y, 40, 62);
    ctx.strokeStyle = '#5a3d20';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - 20, p.y, 40, 62);
    ctx.strokeStyle = 'rgba(72, 48, 24, 0.45)';
    ctx.lineWidth = 1.2;
    for (let y = p.y + 7; y < p.y + 60; y += 7) {
      ctx.beginPath();
      ctx.moveTo(p.x - 19, y);
      ctx.lineTo(p.x + 19, y);
      ctx.stroke();
    }

    // Steel ferry pylon & overhead cable stub
    ctx.fillStyle = '#475569';
    ctx.fillRect(p.x - 28, p.y - 14, 7, 26);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(p.x - 28, p.y - 14, 7, 26);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - 24, p.y - 10);
    ctx.lineTo(p.x + 8, p.y + 68);
    ctx.stroke();

    // Red-and-white life buoy
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x + 13, p.y + 30, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Mooring bollards
    for (const bx of [p.x - 14, p.x + 14]) {
      for (const by of [p.y + 8, p.y + 52]) {
        ctx.fillStyle = '#4e351d';
        ctx.beginPath();
        ctx.arc(bx, by, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    this.drawBuildingBadge(ctx, p.x, p.y - 30, 'PŘÍVOZ POVRLY · LABE', '#0369a1');
    ctx.restore();
  }

  private drawPovrlyNestedice(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.povrly_nestedice;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Paved municipal square
    ctx.fillStyle = '#ddd3c0';
    roundRect(ctx, fp.x - 16, fp.y - 8, fp.w + 32, fp.h + 24, 8);
    ctx.fill();
    ctx.strokeStyle = '#b9ad97';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Building shadow
    ctx.fillStyle = 'rgba(42, 46, 36, 0.24)';
    roundRect(ctx, fp.x + 6 + shDx, fp.y + 8 + shDy, fp.w - 12, fp.h - 14, 5);
    ctx.fill();

    // Obecní úřad Povrly (Mírová 165/7) — stately cream & blue-slate Czech town hall
    ctx.fillStyle = '#f5eedc';
    roundRect(ctx, fp.x + 6, fp.y + 12, fp.w - 12, fp.h - 18, 4);
    ctx.fill();
    ctx.strokeStyle = '#756858';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Terracotta hipped roof
    ctx.fillStyle = '#a84732';
    ctx.beginPath();
    ctx.moveTo(fp.x + 2, fp.y + 18);
    ctx.lineTo(fp.x + 14, fp.y + 2);
    ctx.lineTo(fp.x + fp.w - 14, fp.y + 2);
    ctx.lineTo(fp.x + fp.w - 2, fp.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#702d1e';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Windows
    ctx.fillStyle = '#335c81';
    for (let i = 0; i < 4; i++) {
      const wx = fp.x + 18 + i * ((fp.w - 36 - 10) / 3);
      ctx.fillRect(wx, fp.y + 24, 10, 13);
      ctx.strokeStyle = '#f5eedc';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(wx, fp.y + 24, 10, 13);
    }

    // Entry arch & coat of arms plaque
    ctx.fillStyle = '#5c4028';
    roundRect(ctx, cx - 8, fp.y + fp.h - 24, 16, 18, 5);
    ctx.fill();
    ctx.fillStyle = '#1d4f9c';
    roundRect(ctx, cx - 34, fp.y + 4, 68, 13, 3);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 7.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MÍROVÁ 165/7', cx, fp.y + 10.5);

    this.drawBuildingBadge(ctx, cx, fp.y - 18, 'OBECNÍ ÚŘAD POVRLY', '#1d4ed8');
    ctx.restore();
  }

  private drawPovrlyKozivrch(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.povrly_kozivrch;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    const cy = fp.y + fp.h / 2;
    ctx.save();

    // Rocky grassy summit plateau
    ctx.fillStyle = '#8aa862';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, fp.w * 0.72, fp.h * 0.72, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 92, 48, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Cast shadow of volcanic basalt crag
    ctx.fillStyle = 'rgba(34, 38, 30, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx + shDx * 0.9, cy + shDy * 0.9 + 6, fp.w * 0.48, fp.h * 0.4, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Dark volcanic phonolite/basalt crag (Kozí vrch)
    ctx.fillStyle = '#4b5563';
    ctx.beginPath();
    ctx.moveTo(cx - 42, cy + 20);
    ctx.lineTo(cx - 32, cy - 18);
    ctx.lineTo(cx - 8, cy - 32);
    ctx.lineTo(cx + 22, cy - 26);
    ctx.lineTo(cx + 42, cy - 2);
    ctx.lineTo(cx + 34, cy + 22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Angular sunlit basalt rock facets
    ctx.fillStyle = '#6b7280';
    ctx.beginPath();
    ctx.moveTo(cx - 32, cy - 18);
    ctx.lineTo(cx - 8, cy - 32);
    ctx.lineTo(cx + 6, cy - 4);
    ctx.lineTo(cx - 24, cy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#9ca3af';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 32);
    ctx.lineTo(cx + 22, cy - 26);
    ctx.lineTo(cx + 6, cy - 4);
    ctx.closePath();
    ctx.fill();

    // Wooden lookout terrace & railing on south-east side
    ctx.fillStyle = '#a67642';
    roundRect(ctx, cx - 22, cy + 12, 44, 14, 3);
    ctx.fill();
    ctx.strokeStyle = '#5c3c1e';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(cx - 22, cy + 12, 44, 14);

    // Tourist binocular post
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 12, cy + 16);
    ctx.lineTo(cx + 12, cy - 2);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(cx + 6, cy - 5, 13, 6);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cx + 6, cy - 5, 13, 6);

    // Elevation marker board "379 m n. m."
    ctx.fillStyle = '#facc15';
    roundRect(ctx, cx - 50, cy + 4, 38, 13, 2);
    ctx.fill();
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.font = '800 7px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('379 m', cx - 31, cy + 10.5);

    this.drawBuildingBadge(ctx, cx, fp.y - 16, 'KOZÍ VRCH · 379 m n. m.', '#15803d');
    ctx.restore();
  }

  // ==================== ZUBRNICE LANDMARKS ====================

  private drawZubrniceNadrazi(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.zubrnice_nadrazi;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Wooden platform along tracks
    ctx.fillStyle = '#b98f5c';
    roundRect(ctx, fp.x - 18, fp.y + fp.h - 10, fp.w + 36, 20, 3);
    ctx.fill();
    ctx.strokeStyle = '#6c4928';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Parked historic red-and-cream M131 "Hurvínek" railcar on the south side!
    const hx = cx + 6;
    const hy = fp.y + fp.h + 22;
    ctx.fillStyle = 'rgba(32, 30, 24, 0.3)';
    roundRect(ctx, hx - 32, hy - 8, 66, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#a82d26';
    roundRect(ctx, hx - 34, hy - 11, 68, 22, 6);
    ctx.fill();
    ctx.strokeStyle = '#5c1814';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#f2e6c8';
    roundRect(ctx, hx - 30, hy - 8, 60, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#b4b2a8';
    roundRect(ctx, hx - 26, hy - 6, 52, 12, 4);
    ctx.fill();
    ctx.fillStyle = '#7a1f1a';
    ctx.font = '800 6.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('M131', hx, hy + 0.5);

    // Building shadow
    ctx.fillStyle = 'rgba(48, 46, 34, 0.28)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w, fp.h - 8, 4);
    ctx.fill();

    // Historic ochre station walls
    ctx.fillStyle = '#e7c676';
    roundRect(ctx, fp.x, fp.y + 16, fp.w, fp.h - 24, 3);
    ctx.fill();
    ctx.strokeStyle = '#8b682e';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Terracotta gable roof
    ctx.fillStyle = '#b44c34';
    roundRect(ctx, fp.x - 5, fp.y + 2, fp.w + 10, fp.h - 32, 3);
    ctx.fill();
    ctx.strokeStyle = '#702b1c';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Vintage blue station name plaque
    ctx.fillStyle = '#1f4f9c';
    roundRect(ctx, cx - 44, fp.y + 18, 88, 16, 3);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 8px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ZUBRNICE', cx, fp.y + 26);

    // Classic mechanical semaphore arm next to station
    const semX = fp.x + fp.w + 14;
    const semY = fp.y + fp.h + 4;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(semX, semY);
    ctx.lineTo(semX, semY - 40);
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(semX - 2, semY - 38, 18, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(semX + 6, semY - 38, 4, 6);

    this.drawBuildingBadge(ctx, cx, fp.y - 12, 'NÁDRAŽÍ ZUBRNICE · T3', '#b91c1c');
    ctx.restore();
  }

  private drawZubrniceSkanzen(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.zubrnice_skanzen;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Cobble & meadow farmyard with picket fence
    ctx.fillStyle = '#d9cfb2';
    roundRect(ctx, fp.x - 16, fp.y - 10, fp.w + 32, fp.h + 28, 10);
    ctx.fill();
    ctx.strokeStyle = '#8b5f35';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 4]);
    ctx.strokeRect(fp.x - 14, fp.y - 8, fp.w + 28, fp.h + 24);
    ctx.setLineDash([]);

    // Main half-timbered (hrázděný) farmhouse + smaller Kupecký krámek wing
    const wings = [
      { x: fp.x + 2, y: fp.y + 8, w: fp.w * 0.56, h: fp.h - 14, roof: '#8f6b46' },
      { x: fp.x + fp.w * 0.62, y: fp.y + 18, w: fp.w * 0.36, h: fp.h - 24, roof: '#a85334' },
    ];
    for (const w of wings) {
      ctx.fillStyle = 'rgba(42, 42, 28, 0.25)';
      roundRect(ctx, w.x + shDx, w.y + shDy, w.w, w.h, 3);
      ctx.fill();
      // Limewashed wall
      ctx.fillStyle = '#f5eedc';
      roundRect(ctx, w.x, w.y + 14, w.w, w.h - 14, 2);
      ctx.fill();
      // Dark timber frame beams (hrázdění!)
      ctx.strokeStyle = '#4e331c';
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x, w.y + 14, w.w, w.h - 14);
      ctx.beginPath();
      ctx.moveTo(w.x, w.y + 28);
      ctx.lineTo(w.x + w.w, w.y + 28);
      ctx.moveTo(w.x + w.w * 0.33, w.y + 14);
      ctx.lineTo(w.x + w.w * 0.33, w.y + w.h);
      ctx.moveTo(w.x + w.w * 0.66, w.y + 14);
      ctx.lineTo(w.x + w.w * 0.66, w.y + w.h);
      ctx.moveTo(w.x, w.y + 14);
      ctx.lineTo(w.x + w.w * 0.33, w.y + 28);
      ctx.moveTo(w.x + w.w, w.y + 14);
      ctx.lineTo(w.x + w.w * 0.66, w.y + 28);
      ctx.stroke();

      // Steep shingle/thatched folk roof
      ctx.fillStyle = w.roof;
      roundRect(ctx, w.x - 4, w.y, w.w + 8, w.h - 24, 3);
      ctx.fill();
      ctx.strokeStyle = '#4a311a';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // Little "Kupecký krámek" signboard
    ctx.fillStyle = '#fdf6e2';
    roundRect(ctx, fp.x + fp.w * 0.62 - 2, fp.y + fp.h + 2, 54, 12, 2);
    ctx.fill();
    ctx.strokeStyle = '#7c4a1e';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#5c3110';
    ctx.font = '800 6.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KRÁMEK', fp.x + fp.w * 0.62 + 25, fp.y + fp.h + 8);

    this.drawBuildingBadge(ctx, cx, fp.y - 16, 'SKANZEN ZUBRNICE', '#854d0e');
    ctx.restore();
  }

  private drawZubrniceKostel(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.zubrnice_kostel;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Village green lawn around the baroque church
    ctx.fillStyle = '#9ac074';
    ctx.beginPath();
    ctx.ellipse(cx, fp.y + fp.h * 0.55, fp.w * 0.8, fp.h * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shadow
    ctx.fillStyle = 'rgba(42, 46, 34, 0.28)';
    roundRect(ctx, fp.x + 8 + shDx, fp.y + 8 + shDy, fp.w - 16, fp.h - 14, 6);
    ctx.fill();

    // Baroque pale-cream church nave
    ctx.fillStyle = '#f6efd8';
    roundRect(ctx, fp.x + 8, fp.y + 18, fp.w - 16, fp.h - 22, 5);
    ctx.fill();
    ctx.strokeStyle = '#9c8c6c';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Terracotta church roof
    ctx.fillStyle = '#b94e32';
    roundRect(ctx, fp.x + 5, fp.y + 8, fp.w - 10, fp.h - 32, 6);
    ctx.fill();
    ctx.strokeStyle = '#702b1a';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Rounded Baroque onion steeple cap!
    const tx = cx;
    const ty = fp.y + 20;
    ctx.fillStyle = '#f2e8cf';
    ctx.fillRect(tx - 10, ty - 14, 20, 22);
    ctx.strokeStyle = '#8b7b5c';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(tx - 10, ty - 14, 20, 22);
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(tx, ty - 20, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tx - 4, ty - 28);
    ctx.lineTo(tx, ty - 40);
    ctx.lineTo(tx + 4, ty - 28);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d4a026';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tx, ty - 40);
    ctx.lineTo(tx, ty - 47);
    ctx.moveTo(tx - 3, ty - 44);
    ctx.lineTo(tx + 3, ty - 44);
    ctx.stroke();

    // Leafy lime trees (lípy) framing the church green
    const limes = [
      { x: fp.x - 4, y: fp.y + fp.h - 4, r: 14 },
      { x: fp.x + fp.w + 4, y: fp.y + fp.h - 6, r: 13 },
    ];
    for (const l of limes) {
      ctx.fillStyle = 'rgba(38, 52, 26, 0.22)';
      ctx.beginPath();
      ctx.ellipse(l.x + 3, l.y + 4, l.r, l.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4f863c';
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#75b254';
      ctx.beginPath();
      ctx.arc(l.x - 3, l.y - 4, l.r * 0.58, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawBuildingBadge(ctx, cx, fp.y - 26, 'KOSTEL SV. MAŘÍ MAGDALENY', '#7c2d12');
    ctx.restore();
  }

  private drawJidelna(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.jidelna;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Cozy paved patio connecting visually with ZŠ Školní 87
    ctx.fillStyle = '#e0d3ba';
    roundRect(ctx, fp.x - 10, fp.y - 6, fp.w + 38, fp.h + 20, 8);
    ctx.fill();
    ctx.strokeStyle = '#b7a582';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Tiny outdoor lunch picnic table with benches on the east side
    const tbX = fp.x + fp.w + 13;
    const tbY = fp.y + 26;
    ctx.fillStyle = 'rgba(48, 44, 30, 0.22)';
    roundRect(ctx, tbX - 7, tbY - 12, 16, 26, 2);
    ctx.fill();
    // Side benches
    ctx.fillStyle = '#9c6a38';
    ctx.fillRect(tbX - 9, tbY - 12, 3, 24);
    ctx.fillRect(tbX + 6, tbY - 12, 3, 24);
    // Warm wooden tabletop + tiny ceramic bowl hint
    ctx.fillStyle = '#c48f54';
    ctx.fillRect(tbX - 5, tbY - 11, 10, 22);
    ctx.strokeStyle = '#6c4522';
    ctx.lineWidth = 1;
    ctx.strokeRect(tbX - 5, tbY - 11, 10, 22);
    ctx.fillStyle = '#fff9ec';
    ctx.beginPath();
    ctx.arc(tbX, tbY - 4, 2.3, 0, Math.PI * 2);
    ctx.arc(tbX, tbY + 5, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Building shadow
    ctx.fillStyle = 'rgba(48, 52, 34, 0.25)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w, fp.h - 4, 4);
    ctx.fill();

    // Warm cream serving-wing walls
    ctx.fillStyle = '#fbf2de';
    roundRect(ctx, fp.x, fp.y + 14, fp.w, fp.h - 14, 3);
    ctx.fill();
    // Warm orange lower wainscot strip
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(fp.x + 1, fp.y + fp.h - 13, fp.w - 2, 13);
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 1.8;
    roundRect(ctx, fp.x, fp.y + 14, fp.w, fp.h - 14, 3);
    ctx.stroke();

    // Warm terracotta-orange pitched roof
    ctx.fillStyle = '#d96b27';
    roundRect(ctx, fp.x - 4, fp.y + 2, fp.w + 8, fp.h - 28, 3);
    ctx.fill();
    ctx.fillStyle = '#eb843c';
    ctx.fillRect(fp.x - 2, fp.y + 4, fp.w + 4, (fp.h - 28) * 0.45);
    ctx.strokeStyle = '#8b3e12';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(fp.x - 4, fp.y + 2, fp.w + 8, fp.h - 28);

    // Kitchen stainless roof vent cap
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(fp.x + 14, fp.y + 8, 9, 8);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(fp.x + 14, fp.y + 8, 9, 8);

    // Serving window ("výdejní okénko") with crisp orange-and-cream striped awning!
    ctx.fillStyle = '#fff9eb';
    ctx.fillRect(cx - 22, fp.y + fp.h - 18, 44, 10);
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(cx - 22, fp.y + fp.h - 18, 44, 10);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ea580c' : '#fff8e8';
      ctx.fillRect(cx - 24 + i * 8, fp.y + fp.h - 25, 8, 8);
    }
    ctx.strokeStyle = 'rgba(124, 45, 18, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 24, fp.y + fp.h - 25, 48, 8);

    // Side dining windows
    ctx.fillStyle = '#648599';
    ctx.fillRect(fp.x + 8, fp.y + fp.h - 19, 10, 10);
    ctx.fillRect(fp.x + fp.w - 18, fp.y + fp.h - 19, 10, 10);
    ctx.strokeStyle = '#fef6e2';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(fp.x + 8, fp.y + fp.h - 19, 10, 10);
    ctx.strokeRect(fp.x + fp.w - 18, fp.y + fp.h - 19, 10, 10);

    // Badge placed cleanly BELOW so it never collides with ZŠ ŠKOLNÍ 87 badge above!
    this.drawBuildingBadge(ctx, cx, fp.y + fp.h + 18, 'ŠKOLNÍ JÍDELNA', '#c25926');
    ctx.restore();
  }

  private drawSkola2(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.skola2;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Historic cobblestone & gravel forecourt for Stará národní škola (1.–5. třída)
    ctx.fillStyle = '#dcd0b4';
    roundRect(ctx, fp.x - 14, fp.y - 8, fp.w + 28, fp.h + 30, 10);
    ctx.fill();
    ctx.strokeStyle = '#ad9b77';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Small manicured boxwood hedges framing the stone steps
    for (const hx of [fp.x + 8, fp.x + fp.w - 18]) {
      ctx.fillStyle = '#5e8c46';
      roundRect(ctx, hx, fp.y + fp.h + 1, 10, 7, 3);
      ctx.fill();
      ctx.strokeStyle = '#3f6230';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Front granite stone steps leading to arched school doorway
    ctx.fillStyle = '#c4baa4';
    ctx.fillRect(cx - 18, fp.y + fp.h - 2, 36, 12);
    ctx.strokeStyle = '#877d68';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cx - 18, fp.y + fp.h - 2, 36, 12);
    ctx.beginPath();
    ctx.moveTo(cx - 18, fp.y + fp.h + 4);
    ctx.lineTo(cx + 18, fp.y + fp.h + 4);
    ctx.stroke();

    // Ground shadow
    ctx.fillStyle = 'rgba(48, 52, 34, 0.27)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w, fp.h - 4, 4);
    ctx.fill();

    // Warm antique yellow/cream stucco historic walls
    ctx.fillStyle = '#f2da92';
    roundRect(ctx, fp.x, fp.y + 18, fp.w, fp.h - 20, 3);
    ctx.fill();
    // Cream stone plinth at bottom
    ctx.fillStyle = '#d6c8a8';
    ctx.fillRect(fp.x + 1, fp.y + fp.h - 9, fp.w - 2, 7);
    ctx.strokeStyle = '#9c7f42';
    ctx.lineWidth = 2;
    roundRect(ctx, fp.x, fp.y + 18, fp.w, fp.h - 20, 3);
    ctx.stroke();

    // Decorative cream cornice horizontal molding under eaves
    ctx.fillStyle = '#fcf4dc';
    ctx.fillRect(fp.x - 1, fp.y + 18, fp.w + 2, 4);
    ctx.strokeStyle = '#a88c4f';
    ctx.lineWidth = 1;
    ctx.strokeRect(fp.x - 1, fp.y + 18, fp.w + 2, 4);

    // Tall arched historic school windows with white mullions
    for (const wx of [fp.x + 14, fp.x + 30, fp.x + fp.w - 39, fp.x + fp.w - 23]) {
      ctx.fillStyle = '#4f6d80';
      ctx.beginPath();
      ctx.moveTo(wx, fp.y + fp.h - 10);
      ctx.lineTo(wx, fp.y + fp.h - 22);
      ctx.arc(wx + 4.5, fp.y + fp.h - 22, 4.5, Math.PI, 0, false);
      ctx.lineTo(wx + 9, fp.y + fp.h - 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fcf6e8';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // White cross mullions
      ctx.beginPath();
      ctx.moveTo(wx + 4.5, fp.y + fp.h - 26.5);
      ctx.lineTo(wx + 4.5, fp.y + fp.h - 10);
      ctx.moveTo(wx, fp.y + fp.h - 18);
      ctx.lineTo(wx + 9, fp.y + fp.h - 18);
      ctx.stroke();
    }

    // Arched historic timber entrance door
    ctx.fillStyle = '#6c4226';
    roundRect(ctx, cx - 10, fp.y + fp.h - 22, 20, 20, 7);
    ctx.fill();
    ctx.strokeStyle = '#422614';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Little door panel seam
    ctx.beginPath();
    ctx.moveTo(cx, fp.y + fp.h - 20);
    ctx.lineTo(cx, fp.y + fp.h - 2);
    ctx.stroke();

    // Terracotta gable roof with historic cornice edging
    ctx.fillStyle = '#b44e32';
    roundRect(ctx, fp.x - 4, fp.y + 2, fp.w + 8, fp.h - 32, 3);
    ctx.fill();
    ctx.fillStyle = '#cc6344';
    ctx.fillRect(fp.x - 2, fp.y + 4, fp.w + 4, (fp.h - 32) * 0.45);
    ctx.strokeStyle = '#702a18';
    ctx.lineWidth = 2;
    ctx.strokeRect(fp.x - 4, fp.y + 2, fp.w + 8, fp.h - 32);

    // Classic historic gable pediment with decorative cream cornice
    ctx.fillStyle = '#f6e2a2';
    ctx.beginPath();
    ctx.moveTo(cx - 26, fp.y + 34);
    ctx.lineTo(cx, fp.y + 6);
    ctx.lineTo(cx + 26, fp.y + 34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fcf6e4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 27, fp.y + 34);
    ctx.lineTo(cx, fp.y + 5);
    ctx.lineTo(cx + 27, fp.y + 34);
    ctx.stroke();
    ctx.strokeStyle = '#8e7134';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 26, fp.y + 34);
    ctx.lineTo(cx, fp.y + 6);
    ctx.lineTo(cx + 26, fp.y + 34);
    ctx.closePath();
    ctx.stroke();

    // Little arched attic louver/medallion window in pediment
    ctx.fillStyle = '#4e6878';
    ctx.beginPath();
    ctx.ellipse(cx, fp.y + 23, 5.5, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fcf6e6';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Tiny green chalkboard icon plaque next to entrance
    ctx.fillStyle = '#1f5e4b';
    ctx.fillRect(cx + 14, fp.y + fp.h - 17, 7, 5);
    ctx.strokeStyle = '#8b5a2b';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 14, fp.y + fp.h - 17, 7, 5);

    this.drawBuildingBadge(ctx, cx, fp.y - 12, 'STARÁ NÁRODNÍ · 228', '#a16207');
    ctx.restore();
  }

  private drawSkolka(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const anchor = mapData.anchors.skolka;
    if (!anchor) return;
    const fp = anchor.footprint;
    const cx = fp.x + fp.w / 2;
    ctx.save();

    // Cheerful sunny kindergarten lawn yard
    ctx.fillStyle = '#9fd072';
    roundRect(ctx, fp.x - 18, fp.y - 10, fp.w + 54, fp.h + 44, 12);
    ctx.fill();

    // Colorful rainbow-picket fence around yard!
    const fenceColors = ['#e11d48', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7'];
    const fx0 = fp.x - 16;
    const fy0 = fp.y - 8;
    const fx1 = fp.x + fp.w + 34;
    const fy1 = fp.y + fp.h + 32;
    ctx.strokeStyle = '#fff9ec';
    ctx.lineWidth = 2;
    ctx.strokeRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
    let picketIdx = 0;
    for (let x = fx0; x <= fx1; x += 9) {
      ctx.fillStyle = fenceColors[picketIdx % fenceColors.length];
      ctx.fillRect(x - 2, fy0 - 3, 4, 7);
      // Leave open gate on south side near center
      if (x < cx - 14 || x > cx + 14) {
        ctx.fillStyle = fenceColors[(picketIdx + 2) % fenceColors.length];
        ctx.fillRect(x - 2, fy1 - 3, 4, 7);
      }
      picketIdx++;
    }
    for (let y = fy0 + 9; y < fy1; y += 9) {
      ctx.fillStyle = fenceColors[picketIdx % fenceColors.length];
      ctx.fillRect(fx0 - 3, y - 2, 7, 4);
      ctx.fillStyle = fenceColors[(picketIdx + 3) % fenceColors.length];
      ctx.fillRect(fx1 - 3, y - 2, 7, 4);
      picketIdx++;
    }

    // Little stone path to gate
    ctx.fillStyle = '#e6dac0';
    ctx.fillRect(cx - 10, fp.y + fp.h - 2, 20, 36);

    // Tiny sandbox with colorful toys!
    const sbX = fp.x - 8;
    const sbY = fp.y + fp.h + 6;
    ctx.fillStyle = '#a06a38';
    roundRect(ctx, sbX, sbY, 34, 21, 3);
    ctx.fill();
    ctx.fillStyle = '#f2d88b';
    roundRect(ctx, sbX + 3, sbY + 3, 28, 15, 2);
    ctx.fill();
    // Toy bucket & ball
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(sbX + 11, sbY + 10, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.arc(sbX + 22, sbY + 12, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(sbX + 17, sbY + 7, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Small playful blue/red slide on east side of yard!
    const slX = fp.x + fp.w + 8;
    const slY = fp.y + 18;
    ctx.fillStyle = 'rgba(40, 50, 28, 0.22)';
    roundRect(ctx, slX + 2, slY + 4, 18, 42, 4);
    ctx.fill();
    // Red ladder platform
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(slX + 2, slY, 16, 12);
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(slX + 2, slY, 16, 12);
    // Blue chute
    ctx.fillStyle = '#2563eb';
    roundRect(ctx, slX + 3, slY + 11, 14, 28, 4);
    ctx.fill();
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(slX + 6, slY + 14);
    ctx.lineTo(slX + 6, slY + 35);
    ctx.moveTo(slX + 14, slY + 14);
    ctx.lineTo(slX + 14, slY + 35);
    ctx.stroke();

    // Building shadow
    ctx.fillStyle = 'rgba(48, 52, 34, 0.25)';
    roundRect(ctx, fp.x + shDx, fp.y + shDy, fp.w, fp.h - 4, 5);
    ctx.fill();

    // Sunny-yellow kindergarten walls
    ctx.fillStyle = '#fde047';
    roundRect(ctx, fp.x, fp.y + 16, fp.w, fp.h - 16, 4);
    ctx.fill();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Bright playful sky-blue & white windows
    for (const wx of [fp.x + 14, fp.x + 30, fp.x + fp.w - 40, fp.x + fp.w - 24]) {
      ctx.fillStyle = '#bae6fd';
      roundRect(ctx, wx, fp.y + fp.h - 21, 11, 12, 3);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Cheerful red entrance door with tiny ladybug dot
    ctx.fillStyle = '#e11d48';
    roundRect(ctx, cx - 9, fp.y + fp.h - 20, 18, 20, 4);
    ctx.fill();
    ctx.strokeStyle = '#9f1239';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx + 5, fp.y + fp.h - 9, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Warm terracotta-coral pitched roof with playful skylight dot
    ctx.fillStyle = '#ea580c';
    roundRect(ctx, fp.x - 4, fp.y + 2, fp.w + 8, fp.h - 32, 4);
    ctx.fill();
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(fp.x - 2, fp.y + 4, fp.w + 4, (fp.h - 32) * 0.45);
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 2;
    ctx.strokeRect(fp.x - 4, fp.y + 2, fp.w + 8, fp.h - 32);

    // Cute ladybug emblem medallion on roof ridge
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(cx, fp.y + 18, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(cx - 2.5, fp.y + 17, 1.4, 0, Math.PI * 2);
    ctx.arc(cx + 2.5, fp.y + 19.5, 1.4, 0, Math.PI * 2);
    ctx.fill();

    this.drawBuildingBadge(ctx, cx + 8, fp.y - 16, 'MŠ ŠKOLKA 286', '#ca8a04');
    ctx.restore();
  }

  private drawJiskra(ctx: CanvasRenderingContext2D, mapData: WorldMapData) {
    const p = mapData.jiskraPitch;
    if (!p) return;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const penW = Math.round(p.w * 0.16);
    const penH = Math.round(p.h * 0.56);
    const goalBoxW = Math.round(p.w * 0.055);
    const goalBoxH = Math.round(p.h * 0.25);
    const circleR = Math.round(Math.min(p.w, p.h) * 0.16);
    const goalH = Math.round(p.h * 0.22);
    ctx.save();

    // Outer lush border
    ctx.fillStyle = '#6e9a4e';
    roundRect(ctx, p.x - 10, p.y - 10, p.w + 20, p.h + 20, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(66, 94, 46, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Crisp mowed stripes
    const stripes = 10;
    const sw = p.w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#5c9e47' : '#6cb055';
      ctx.fillRect(p.x + i * sw, p.y, sw, p.h);
    }

    // Crisp white football pitch markings
    ctx.strokeStyle = 'rgba(255, 255, 250, 0.92)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    // Halfway line
    ctx.beginPath();
    ctx.moveTo(cx, p.y);
    ctx.lineTo(cx, p.y + p.h);
    ctx.stroke();
    // Center circle & spot
    ctx.beginPath();
    ctx.arc(cx, cy, circleR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes & penalty spots
    ctx.strokeRect(p.x, cy - penH / 2, penW, penH);
    ctx.strokeRect(p.x + p.w - penW, cy - penH / 2, penW, penH);
    ctx.beginPath();
    ctx.arc(p.x + Math.round(penW * 0.68), cy, 2, 0, Math.PI * 2);
    ctx.arc(p.x + p.w - Math.round(penW * 0.68), cy, 2, 0, Math.PI * 2);
    ctx.fill();
    // Small goal boxes
    ctx.strokeRect(p.x, cy - goalBoxH / 2, goalBoxW, goalBoxH);
    ctx.strokeRect(p.x + p.w - goalBoxW, cy - goalBoxH / 2, goalBoxW, goalBoxH);

    // Corner arcs
    for (const [ax, ay, a0, a1] of [
      [p.x, p.y, 0, Math.PI / 2],
      [p.x + p.w, p.y, Math.PI / 2, Math.PI],
      [p.x + p.w, p.y + p.h, Math.PI, Math.PI * 1.5],
      [p.x, p.y + p.h, Math.PI * 1.5, Math.PI * 2],
    ]) {
      ctx.beginPath();
      ctx.arc(ax, ay, 7, a0, a1);
      ctx.stroke();
    }

    // Wooden goals with subtle net crosshatch
    for (const gx of [p.x - 8, p.x + p.w]) {
      ctx.fillStyle = 'rgba(248, 248, 246, 0.45)';
      ctx.fillRect(gx, cy - goalH / 2, 8, goalH);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(gx, cy - goalH / 2, 8, goalH);
    }

    // Small club dugout on south edge
    ctx.fillStyle = '#1f5396';
    roundRect(ctx, cx - 28, p.y + p.h + 4, 56, 12, 3);
    ctx.fill();
    ctx.strokeStyle = '#f8f6f0';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    this.drawBuildingBadge(ctx, cx, p.y - 16, 'FK JISKRA VELKÉ BŘEZNO', '#1f5396');
    ctx.restore();
  }

  private drawTennisCourts(ctx: CanvasRenderingContext2D, mapData: WorldMapData) {
    const courts = mapData.tennisCourts;
    if (!courts || courts.length === 0) return;

    for (const area of courts) {
      ctx.save();
      // Green club fenced perimeter
      ctx.fillStyle = '#6f9c58';
      roundRect(ctx, area.x - 6, area.y - 6, area.w + 12, area.h + 12, 6);
      ctx.fill();
      ctx.strokeStyle = '#3f6234';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Divide horizontally into 3 authentic clay courts
      const count = area.w > 180 ? 3 : area.w > 100 ? 2 : 1;
      const gap = 8;
      const cw = (area.w - gap * (count + 1)) / count;
      const ch = area.h - 16;
      const cyTop = area.y + 8;

      for (let i = 0; i < count; i++) {
        const cxLeft = area.x + gap + i * (cw + gap);
        // Terracotta clay surface
        ctx.fillStyle = '#c86a44';
        ctx.fillRect(cxLeft, cyTop, cw, ch);

        // White court lines
        ctx.strokeStyle = 'rgba(255, 250, 240, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cxLeft + 4, cyTop + 4, cw - 8, ch - 8);
        // Doubles alleys
        const alley = Math.max(5, Math.round((cw - 8) * 0.12));
        ctx.beginPath();
        ctx.moveTo(cxLeft + 4 + alley, cyTop + 4);
        ctx.lineTo(cxLeft + 4 + alley, cyTop + ch - 4);
        ctx.moveTo(cxLeft + cw - 4 - alley, cyTop + 4);
        ctx.lineTo(cxLeft + cw - 4 - alley, cyTop + ch - 4);
        // Service lines
        const sTop = cyTop + ch * 0.28;
        const sBot = cyTop + ch * 0.72;
        ctx.moveTo(cxLeft + 4 + alley, sTop);
        ctx.lineTo(cxLeft + cw - 4 - alley, sTop);
        ctx.moveTo(cxLeft + 4 + alley, sBot);
        ctx.lineTo(cxLeft + cw - 4 - alley, sBot);
        // Center service line
        const midX = cxLeft + cw / 2;
        ctx.moveTo(midX, sTop);
        ctx.lineTo(midX, sBot);
        ctx.stroke();

        // Net across the middle
        const midY = cyTop + ch / 2;
        ctx.strokeStyle = '#383634';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cxLeft + 2, midY);
        ctx.lineTo(cxLeft + cw - 2, midY);
        ctx.stroke();
        ctx.strokeStyle = '#f8f8f5';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cxLeft + 2, midY);
        ctx.lineTo(cxLeft + cw - 2, midY);
        ctx.stroke();
      }

      this.drawBuildingBadge(ctx, area.x + area.w / 2, area.y + area.h + 12, 'TENISOVÉ KURTY', '#a84d2c');
      ctx.restore();
    }
  }

  private drawRopik(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    shDx: number,
    shDy: number
  ) {
    const pos = mapData.anchors.ropik?.pos ?? mapData.ropikPos;
    if (!pos) return;
    ctx.save();

    // Grassy earthen embankment around bunker
    ctx.fillStyle = '#8aa862';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 4, 48, 34, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(92, 112, 62, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Shadow
    ctx.fillStyle = 'rgba(42, 46, 32, 0.30)';
    ctx.beginPath();
    ctx.ellipse(pos.x + shDx * 0.85, pos.y + shDy * 0.85, 32, 22, -0.08, 0, Math.PI * 2);
    ctx.fill();

    // Iconic concrete Řopík vz. 37 pillbox trapezoid/hex
    ctx.fillStyle = '#9aa09a';
    ctx.beginPath();
    ctx.moveTo(pos.x - 30, pos.y + 12);
    ctx.lineTo(pos.x - 22, pos.y - 18);
    ctx.lineTo(pos.x + 22, pos.y - 18);
    ctx.lineTo(pos.x + 30, pos.y + 12);
    ctx.lineTo(pos.x + 18, pos.y + 20);
    ctx.lineTo(pos.x - 18, pos.y + 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#585e58';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Camouflage moss spots on roof
    ctx.fillStyle = 'rgba(116, 134, 78, 0.42)';
    ctx.beginPath();
    ctx.ellipse(pos.x - 10, pos.y - 5, 11, 7, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(pos.x + 11, pos.y + 2, 9, 6, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Dark embrasure firing slits facing east/west
    ctx.fillStyle = '#252925';
    ctx.fillRect(pos.x - 22, pos.y + 6, 10, 4);
    ctx.fillRect(pos.x + 12, pos.y + 6, 10, 4);

    // Subtle "vz. 37" concrete stamp
    ctx.fillStyle = '#40453e';
    ctx.font = '800 8px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VZ. 37', pos.x, pos.y + 2);

    this.drawBuildingBadge(ctx, pos.x, pos.y - 36, 'BUNKR ŘOPÍK VZ. 37', '#55604d');
    ctx.restore();
  }

  private drawPrivozPier(ctx: CanvasRenderingContext2D, mapData: WorldMapData) {
    const d = mapData.ferryDock;
    if (!d || !mapData.anchors.privoz) return;
    ctx.save();
    // Wooden landing approach on shore
    ctx.fillStyle = '#c5b89a';
    roundRect(ctx, d.x - 28, d.y - 12, 56, 40, 6);
    ctx.fill();

    // Wooden pier extending north into the Labe
    ctx.fillStyle = '#a67a48';
    ctx.fillRect(d.x - 20, d.y - 72, 40, 74);
    ctx.strokeStyle = '#5c3f22';
    ctx.lineWidth = 2;
    ctx.strokeRect(d.x - 20, d.y - 72, 40, 74);

    // Plank seams
    ctx.strokeStyle = 'rgba(72, 48, 24, 0.45)';
    ctx.lineWidth = 1.2;
    for (let y = d.y - 66; y < d.y + 2; y += 7) {
      ctx.beginPath();
      ctx.moveTo(d.x - 19, y);
      ctx.lineTo(d.x + 19, y);
      ctx.stroke();
    }

    // Mooring bollards
    for (const bx of [d.x - 15, d.x + 15]) {
      for (const by of [d.y - 66, d.y - 36, d.y - 6]) {
        ctx.fillStyle = '#4e351d';
        ctx.beginPath();
        ctx.arc(bx, by, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d3b98e';
        ctx.beginPath();
        ctx.arc(bx - 1, by - 1, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Red-and-white life buoy hanging on the pier
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(d.x + 12, d.y - 48, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d33b3b';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Painted blue-white sign "PŘÍVOZ"
    this.drawBuildingBadge(ctx, d.x, d.y + 18, 'PŘÍVOZ • LABE', '#1f648e');

    // Opposite north bank pier at Neštědice / Povrly
    if (mapData.ferryNorthDock) {
      const nd = mapData.ferryNorthDock;
      // Landing approach on north bank
      ctx.fillStyle = '#c5b89a';
      roundRect(ctx, nd.x - 24, nd.y - 24, 48, 30, 6);
      ctx.fill();

      // Pier extending south into the Labe
      ctx.fillStyle = '#9c7143';
      ctx.fillRect(nd.x - 16, nd.y - 4, 32, 48);
      ctx.strokeStyle = '#5c3f22';
      ctx.lineWidth = 2;
      ctx.strokeRect(nd.x - 16, nd.y - 4, 32, 48);

      ctx.strokeStyle = 'rgba(72, 48, 24, 0.45)';
      ctx.lineWidth = 1.2;
      for (let y = nd.y + 4; y < nd.y + 42; y += 7) {
        ctx.beginPath();
        ctx.moveTo(nd.x - 15, y);
        ctx.lineTo(nd.x + 15, y);
        ctx.stroke();
      }
      for (const bx of [nd.x - 12, nd.x + 12]) {
        for (const by of [nd.y + 4, nd.y + 38]) {
          ctx.fillStyle = '#4e351d';
          ctx.beginPath();
          ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      this.drawBuildingBadge(ctx, nd.x, nd.y - 22, 'NEŠTĚDICE / POVRLY', '#1f648e');
    }
    ctx.restore();
  }

  private drawBuildingBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    accent: string
  ) {
    ctx.save();
    ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
    const tw = ctx.measureText(text).width;
    const pw = tw + 16;
    const ph = 18;
    ctx.fillStyle = 'rgba(255, 250, 236, 0.92)';
    roundRect(ctx, x - pw / 2, y - ph / 2, pw, ph, 9);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  // Render static cached world onto viewport
  public drawBase(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    timeOfDay: TimeOfDay,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number
  ) {
    this.ensureCache(mapData, timeOfDay);
    const sx = Math.max(0, Math.floor(camX));
    const sy = Math.max(0, Math.floor(camY));
    const sw = Math.min(mapData.width - sx, Math.ceil(viewW) + 4);
    const sh = Math.min(mapData.height - sy, Math.ceil(viewH) + 4);
    if (sw > 0 && sh > 0) {
      ctx.drawImage(this.staticCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
    }
  }

  // Animated Řeka Labe + inland pond sun-glints drawn BEFORE boats/ferry/ducks!
  public drawRiver(ctx: CanvasRenderingContext2D, mapData: WorldMapData, time: number) {
    // Shimmering sparkles on inland ponds (Zubrnice, Valtířov, Zámecký park)
    const ponds = getInlandWaterPolygons(mapData);
    for (let pi = 0; pi < ponds.length; pi++) {
      const pond = ponds[pi];
      const b = getPolygonBounds(pond.points);
      if (b.w < 18 || b.h < 18) continue;
      ctx.save();
      tracePoly(ctx, pond.points);
      ctx.clip();
      for (let s = 0; s < 5; s++) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 2.8 + pi * 1.9 + s * 2.1);
        const sx = b.minX + b.w * (0.2 + ((s * 29 + pi * 13) % 62) / 100);
        const sy = b.minY + b.h * (0.22 + ((s * 41 + pi * 7) % 56) / 100);
        ctx.fillStyle = `rgba(255, 252, 224, ${pulse * 0.6})`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 2.5 + pulse * 2.8, 1.2, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const riverPts = getLabeRiverPoints(mapData);
    if (!riverPts || riverPts.length < 3) return;
    ctx.save();

    // Soft sandy/pebble shoreline rim under the water edge
    tracePoly(ctx, riverPts);
    ctx.strokeStyle = '#d9caa2';
    ctx.lineWidth = 18;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Compute diagonal river bounds & flow angle (WNW -> ESE)
    const rBounds = getPolygonBounds(riverPts);
    let flowAngle = 0.29;
    if (mapData.labeSouthBank && mapData.labeSouthBank.length >= 2) {
      const a = mapData.labeSouthBank[0];
      const b = mapData.labeSouthBank[mapData.labeSouthBank.length - 1];
      flowAngle = Math.atan2(b.y - a.y, b.x - a.x);
    }
    const nx = -Math.sin(flowAngle);
    const ny = Math.cos(flowAngle);

    // Layered cerulean gradient perpendicular to diagonal river flow
    const rGrad = ctx.createLinearGradient(
      rBounds.cx - nx * 160,
      rBounds.cy - ny * 160,
      rBounds.cx + nx * 160,
      rBounds.cy + ny * 160
    );
    rGrad.addColorStop(0, '#3a7fa8');
    rGrad.addColorStop(0.55, '#4b98bf');
    rGrad.addColorStop(0.88, '#6bb3d1');
    rGrad.addColorStop(1, '#98d0de');
    tracePoly(ctx, riverPts);
    ctx.fillStyle = rGrad;
    ctx.fill();

    // Clip animated current streaks & sun glints inside real river polygon
    ctx.save();
    tracePoly(ctx, riverPts);
    ctx.clip();

    // Flowing current streaks drifting diagonally WNW -> ESE along the river
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.30)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const fx = Math.cos(flowAngle);
    const fy = Math.sin(flowAngle);
    for (let i = 0; i < 48; i++) {
      const lane = ((i % 7) / 6) * 0.82 + 0.09; // across river width (0..1)
      const speed = 26 + (i % 5) * 9;
      const sx = ((i * 195 + time * speed) % (mapData.width + 240)) - 120;
      const northY = getLabeNorthY(mapData, sx);
      const southY = getLabeShoreY(mapData, sx);
      const sy = northY + (southY - northY) * lane + Math.sin(i * 1.9 + time * 1.5) * 4;
      const len = 36 + (i % 4) * 18;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(
        sx + fx * len * 0.5 + nx * Math.sin(time * 2 + i) * 3,
        sy + fy * len * 0.5 + ny * Math.sin(time * 2 + i) * 3,
        sx + fx * len,
        sy + fy * len
      );
      ctx.stroke();
    }

    // Dancing golden sun glints & crisp 4-point sparkles inside the diagonal channel
    for (let i = 0; i < 44; i++) {
      const gx = 160 + ((i * 157 + 43) % Math.max(200, mapData.width - 200));
      const northY = getLabeNorthY(mapData, gx);
      const southY = getLabeShoreY(mapData, gx);
      const gy = northY + (southY - northY) * (0.14 + ((i * 37) % 72) / 100);
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.1 + i * 2.3);
      ctx.fillStyle = `rgba(255, 249, 214, ${pulse * 0.48})`;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 5 + pulse * 4, 1.8, flowAngle, 0, Math.PI * 2);
      ctx.fill();

      // Crisp 4-point water diamond sparkle on alternating glints
      if (i % 3 === 0 && pulse > 0.55) {
        const sr = 2.8 + (pulse - 0.55) * 9;
        ctx.fillStyle = `rgba(255, 255, 240, ${(pulse - 0.45) * 1.4})`;
        ctx.beginPath();
        ctx.moveTo(gx, gy - sr);
        ctx.lineTo(gx + sr * 0.28, gy - sr * 0.28);
        ctx.lineTo(gx + sr, gy);
        ctx.lineTo(gx + sr * 0.28, gy + sr * 0.28);
        ctx.lineTo(gx, gy + sr);
        ctx.lineTo(gx - sr * 0.28, gy + sr * 0.28);
        ctx.lineTo(gx - sr, gy);
        ctx.lineTo(gx - sr * 0.28, gy - sr * 0.28);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();

    // Gentle foam line along real south & north banks
    if (mapData.labeSouthBank && mapData.labeSouthBank.length >= 2) {
      ctx.strokeStyle = 'rgba(238, 250, 255, 0.55)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      mapData.labeSouthBank.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y - 2);
        else ctx.lineTo(p.x, p.y - 2);
      });
      ctx.stroke();
    }
    if (mapData.labeNorthBank && mapData.labeNorthBank.length >= 2) {
      ctx.strokeStyle = 'rgba(238, 250, 255, 0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      mapData.labeNorthBank.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y + 2);
        else ctx.lineTo(p.x, p.y + 2);
      });
      ctx.stroke();
    }

    // Reeds clusters along the real curved south bank (skip ferry pier opening)
    const isVelkeBrezno = !mapData.zoneId || mapData.zoneId === 'velke_brezno';
    if (isVelkeBrezno && mapData.ferryDock && mapData.anchors.privoz) {
      for (let x = 260; x < mapData.width - 40; x += 92) {
        if (Math.abs(x - mapData.ferryDock.x) < 55) continue;
        const sy = getLabeShoreY(mapData, x);
        if (sy < 12 || sy > mapData.height - 20) continue;
        const sway = Math.sin(time * 2.1 + x * 0.04) * 2.5;
        ctx.strokeStyle = '#5c8241';
        ctx.lineWidth = 2;
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(x + k * 5, sy + 4);
          ctx.lineTo(x + k * 6 + sway, sy - 9 - Math.abs(k) * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#6f4e2e';
        ctx.beginPath();
        ctx.ellipse(x + sway, sy - 9, 2, 4.5, 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      // Repaint wooden piers over shoreline edge so they extend cleanly into water
      this.drawPrivozPier(ctx, mapData);
    } else if (mapData.anchors.povrly_privoz) {
      this.drawPovrlyPrivoz(ctx, mapData);
    }

    // Subtle river name lettering angled along the diagonal centerline
    ctx.fillStyle = 'rgba(235, 248, 255, 0.62)';
    ctx.font = 'italic 700 24px "Fraunces", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelXs = isVelkeBrezno ? [920, 2060] : [Math.round(mapData.width * 0.45)];
    for (const lx of labelXs) {
      if (lx < 80 || lx > mapData.width - 80) continue;
      const ly = (getLabeNorthY(mapData, lx) + getLabeShoreY(mapData, lx)) * 0.5;
      if (ly < 24 || ly > mapData.height - 24) continue;
      const localAngle = Math.atan2(
        (getLabeNorthY(mapData, lx + 40) + getLabeShoreY(mapData, lx + 40)) * 0.5 - ly,
        40
      );
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(localAngle);
      ctx.fillText('Řeka Labe', 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  // Animated flags, chimney smoke, trees, street signs, signposts, and atmospheric glaze
  public drawForegroundWorld(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    timeOfDay: TimeOfDay,
    time: number,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number
  ) {
    const tInfo = TIME_LABELS[timeOfDay];
    const shDx = Math.cos(tInfo.shadowAngle) * tInfo.shadowLen;
    const shDy = Math.sin(tInfo.shadowAngle) * tInfo.shadowLen;

    // 1. Waving flags on municipal hall, school, chateau & Řopík bunker (guarded per zone)
    if (mapData.anchors.urad) {
      const uradFp = mapData.anchors.urad.footprint;
      drawFlag(ctx, uradFp.x + 12, uradFp.y + 18, time, 'czech', 42);
      drawFlag(ctx, uradFp.x + uradFp.w - 12, uradFp.y + 18, time + 0.8, 'village', 40);
    }
    if (mapData.anchors.skola1) {
      const skola1Fp = mapData.anchors.skola1.footprint;
      drawFlag(ctx, skola1Fp.x - 6, skola1Fp.y + skola1Fp.h + 10, time + 1.1, 'czech', 36);
    }
    const ropikPos = mapData.anchors.ropik?.pos ?? mapData.ropikPos;
    if (ropikPos) {
      drawFlag(ctx, ropikPos.x + 2, ropikPos.y - 12, time + 1.4, 'czech', 34);
    }
    if (mapData.anchors.zamek) {
      const zFp = mapData.anchors.zamek.footprint;
      drawFlag(ctx, zFp.x + 18, zFp.y + zFp.h - 28, time + 0.4, 'pennant', 28);
    }

    // 2. Gentle summer steam/smoke puffs from brewery chimney & cottage (guarded)
    if (mapData.anchors.pivovar) {
      this.drawSmokePuff(
        ctx,
        mapData.anchors.pivovar.footprint.x + mapData.anchors.pivovar.footprint.w - 26,
        mapData.anchors.pivovar.footprint.y + 14,
        time,
        1.1
      );
    }
    if (mapData.anchors.babicka) {
      this.drawSmokePuff(
        ctx,
        mapData.anchors.babicka.footprint.x + 28,
        mapData.anchors.babicka.footprint.y + 12,
        time + 2.3,
        0.55
      );
    }
    if (mapData.anchors.zubrnice_skanzen) {
      this.drawSmokePuff(
        ctx,
        mapData.anchors.zubrnice_skanzen.footprint.x + 28,
        mapData.anchors.zubrnice_skanzen.footprint.y + 8,
        time + 1.2,
        0.65
      );
    }

    // 3. Trees from mapData.trees gently swaying in summer breeze
    const pad = 60;
    for (const tree of mapData.trees) {
      if (
        tree.x < camX - pad ||
        tree.x > camX + viewW + pad ||
        tree.y < camY - pad ||
        tree.y > camY + viewH + pad
      ) {
        continue;
      }
      const swayX = Math.sin(time * 1.45 + tree.x * 0.02 + tree.y * 0.01) * 1.8;
      const swayY = Math.cos(time * 1.2 + tree.x * 0.015) * 0.9;
      const r = tree.r;

      // Ground shadow
      ctx.fillStyle = 'rgba(42, 54, 28, 0.22)';
      ctx.beginPath();
      ctx.ellipse(tree.x + shDx * 0.78, tree.y + shDy * 0.78 + 4, r * 1.05, r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();

      // Trunk stub
      ctx.fillStyle = '#6f4c30';
      ctx.fillRect(tree.x - 2.5, tree.y - 2, 5, 9);

      // Base foliage shade
      const baseGreen =
        tree.shade > 0.6 ? '#4e813c' : tree.shade > 0.35 ? '#5d9444' : '#6ea44e';
      const lightGreen =
        tree.shade > 0.6 ? '#6ca34f' : tree.shade > 0.35 ? '#7eb55b' : '#92c86a';

      ctx.fillStyle = baseGreen;
      ctx.beginPath();
      ctx.arc(tree.x + swayX, tree.y - 5 + swayY, r, 0, Math.PI * 2);
      ctx.fill();

      // Secondary painted canopy lobes
      ctx.beginPath();
      ctx.arc(tree.x - r * 0.48 + swayX, tree.y - 2 + swayY, r * 0.62, 0, Math.PI * 2);
      ctx.arc(tree.x + r * 0.46 + swayX, tree.y - 1 + swayY, r * 0.58, 0, Math.PI * 2);
      ctx.fill();

      // Sunlit upper-left crown highlight
      ctx.fillStyle = lightGreen;
      ctx.beginPath();
      ctx.arc(tree.x - r * 0.22 + swayX, tree.y - r * 0.36 + swayY, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(220, 240, 148, 0.32)';
      ctx.beginPath();
      ctx.arc(tree.x - r * 0.32 + swayX, tree.y - r * 0.46 + swayY, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Authentic blue Czech street signs
    for (const s of mapData.streetSigns) {
      if (
        s.x < camX - 120 ||
        s.x > camX + viewW + 120 ||
        s.y < camY - 60 ||
        s.y > camY + viewH + 60
      ) {
        continue;
      }
      this.drawStreetSign(ctx, s.x, s.y, s.name);
    }

    // 5. Yellow-and-white Czech tourist/cycle signposts
    for (const sp of mapData.signposts) {
      if (
        sp.x < camX - 160 ||
        sp.x > camX + viewW + 160 ||
        sp.y < camY - 80 ||
        sp.y > camY + viewH + 80
      ) {
        continue;
      }
      this.drawTouristSignpost(ctx, sp.x, sp.y, sp.text, sp.sub);
    }

    // 5a. Extra real-world station/inn plaques (Valtířov žst., Neštědice žst., Nádraží Povrly, U Pernekrů)
    if (mapData.extraMarks && mapData.extraMarks.length > 0) {
      for (const em of mapData.extraMarks) {
        if (em.x < camX - 160 || em.x > camX + viewW + 160 || em.y < camY - 80 || em.y > camY + viewH + 80) {
          continue;
        }
        this.drawBuildingBadge(ctx, em.x, em.y, `${em.icon ? em.icon + ' ' : ''}${em.text}`, '#1d4f9c');
      }
    }

    // 5b. Animated Golden-Hour Lighting (warm windows, street lamp pools, festoon lights at Zámek)
    if (timeOfDay === 'odpoledne' || timeOfDay === 'zlata') {
      this.drawGoldenHourLights(ctx, mapData, timeOfDay, time, camX, camY, viewW, viewH);
    }

    // 5c. Animated Zone Portal Signposts so exits are unmistakable!
    if (mapData.portals && mapData.portals.length > 0) {
      for (const portal of mapData.portals) {
        if (
          portal.pos.x < camX - 180 ||
          portal.pos.x > camX + viewW + 180 ||
          portal.pos.y < camY - 180 ||
          portal.pos.y > camY + viewH + 180
        ) {
          continue;
        }
        this.drawPortalSignpost(ctx, portal.pos.x, portal.pos.y, portal.icon, portal.label, portal.sublabel, time);
      }
    }

    // 5d. Slow drifting summer cloud shadows across the valley
    this.drawCloudShadows(ctx, mapData, time, camX, camY, viewW, viewH);

    // 6. Subtle dynamic time-of-day atmospheric tint + warm soft vignette
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const dprW = ctx.canvas.width;
    const dprH = ctx.canvas.height;
    if (tInfo.tint) {
      ctx.fillStyle = tInfo.tint;
      ctx.fillRect(0, 0, dprW, dprH);
    }
    const vig = ctx.createRadialGradient(
      dprW * 0.5,
      dprH * 0.5,
      Math.min(dprW, dprH) * 0.34,
      dprW * 0.5,
      dprH * 0.5,
      Math.max(dprW, dprH) * 0.72
    );
    vig.addColorStop(0, 'rgba(255, 248, 224, 0)');
    vig.addColorStop(
      1,
      timeOfDay === 'zlata' ? 'rgba(128, 72, 24, 0.22)' : 'rgba(66, 56, 36, 0.14)'
    );
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, dprW, dprH);
    ctx.restore();
  }

  private drawCloudShadows(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    time: number,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number
  ) {
    ctx.save();
    ctx.fillStyle = 'rgba(28, 48, 66, 0.06)';
    const spanW = mapData.width + 900;
    const spanH = mapData.height + 600;
    const cloudCount = 6;
    for (let i = 0; i < cloudCount; i++) {
      const seed = i * 371.7 + 91.3;
      const speedX = 11 + (i % 3) * 4.5;
      const speedY = 3.2 + (i % 2) * 1.6;
      const cx = (((seed * 5.3 + time * speedX) % spanW) + spanW) % spanW - 450;
      const cy = (((seed * 3.1 + time * speedY) % spanH) + spanH) % spanH - 300;
      const rx = 180 + (i % 3) * 65;
      const ry = 86 + ((i + 1) % 3) * 28;
      if (
        cx + rx * 1.6 < camX ||
        cx - rx * 1.6 > camX + viewW ||
        cy + ry * 1.6 < camY ||
        cy - ry * 1.6 > camY + viewH
      ) {
        continue;
      }
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, -0.18, 0, Math.PI * 2);
      ctx.ellipse(cx + rx * 0.42, cy - ry * 0.28, rx * 0.68, ry * 0.72, -0.12, 0, Math.PI * 2);
      ctx.ellipse(cx - rx * 0.45, cy + ry * 0.16, rx * 0.62, ry * 0.66, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPortalSignpost(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    icon: string,
    label: string,
    sublabel: string,
    time: number
  ) {
    ctx.save();
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.1 + x * 0.02);

    // Pulsing soft golden ground halo
    const haloR = 34 + pulse * 14;
    const halo = ctx.createRadialGradient(x, y, 4, x, y, haloR);
    halo.addColorStop(0, `rgba(255, 214, 88, ${0.46 + pulse * 0.16})`);
    halo.addColorStop(0.6, `rgba(245, 178, 42, ${0.18 + pulse * 0.08})`);
    halo.addColorStop(1, 'rgba(245, 178, 42, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, haloR, haloR * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp outer animated ring
    ctx.strokeStyle = `rgba(234, 179, 8, ${0.65 + pulse * 0.25})`;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 28 + pulse * 5, 17 + pulse * 3, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Charming golden-rimmed archway posts
    ctx.fillStyle = '#5c3c1e';
    ctx.fillRect(x - 20, y - 34, 5, 40);
    ctx.fillRect(x + 15, y - 34, 5, 40);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y - 34, 20, Math.PI, Math.PI * 2);
    ctx.stroke();

    // Hanging wooden directional plaque with icon, label & sublabel
    const bob = Math.sin(time * 2.6 + x * 0.03) * 2.4;
    const py = y - 50 + bob;
    ctx.font = '800 11.5px "Plus Jakarta Sans", sans-serif';
    const tw1 = ctx.measureText(`${icon} ${label}`).width;
    ctx.font = '600 9px "Plus Jakarta Sans", sans-serif';
    const tw2 = ctx.measureText(sublabel).width;
    const pw = Math.max(tw1, tw2) + 22;
    const ph = 34;

    ctx.fillStyle = 'rgba(38, 28, 12, 0.26)';
    roundRect(ctx, x - pw / 2 + 2, py - ph / 2 + 3, pw, ph, 10);
    ctx.fill();

    const pGrad = ctx.createLinearGradient(0, py - ph / 2, 0, py + ph / 2);
    pGrad.addColorStop(0, '#fff9e6');
    pGrad.addColorStop(1, '#f7e5b4');
    ctx.fillStyle = pGrad;
    roundRect(ctx, x - pw / 2, py - ph / 2, pw, ph, 10);
    ctx.fill();
    ctx.strokeStyle = '#b47412';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = '#2d200c';
    ctx.font = '800 11.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${icon} ${label}`, x, py - 5.5);

    ctx.fillStyle = '#6c4f1d';
    ctx.font = '600 9px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sublabel, x, py + 7.5);
    ctx.restore();
  }

  private drawGoldenHourLights(
    ctx: CanvasRenderingContext2D,
    mapData: WorldMapData,
    timeOfDay: TimeOfDay,
    time: number,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number
  ) {
    const isGolden = timeOfDay === 'zlata';
    const intensity = isGolden ? 1.0 : 0.48;
    ctx.save();

    // 1. Warm amber glowing windows on visible buildings near landmarks/center
    const pad = 80;
    for (const b of mapData.buildings) {
      if (b.points.length < 3) continue;
      const bounds = getPolygonBounds(b.points);
      if (
        bounds.cx < camX - pad ||
        bounds.cx > camX + viewW + pad ||
        bounds.cy < camY - pad ||
        bounds.cy > camY + viewH + pad
      ) {
        continue;
      }
      if (bounds.w < 14 && bounds.h < 14) continue;
      if (hash2(bounds.cx, bounds.cy) < 0.35) continue;
      const flicker = 0.85 + 0.15 * Math.sin(time * 2.2 + bounds.cx * 0.07);
      const glow = ctx.createRadialGradient(bounds.cx, bounds.cy + 4, 1, bounds.cx, bounds.cy + 4, 14);
      glow.addColorStop(0, `rgba(255, 208, 96, ${0.42 * intensity * flicker})`);
      glow.addColorStop(1, 'rgba(255, 190, 64, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(bounds.cx, bounds.cy + 4, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 228, 128, ${0.88 * intensity * flicker})`;
      ctx.fillRect(bounds.cx - 3.5, bounds.cy + 2, 3, 3.5);
      if (bounds.w > 22) {
        ctx.fillRect(bounds.cx + 2, bounds.cy + 2, 3, 3.5);
      }
    }

    // 2. Soft golden radial light pools under street lamps spaced along main roads
    ctx.globalCompositeOperation = 'lighter';
    for (const r of mapData.roads) {
      if (r.kind !== 'main' || r.points.length < 2) continue;
      let acc = 110;
      for (let i = 1; i < r.points.length; i++) {
        const a = r.points[i - 1];
        const b = r.points[i];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y);
        if (segLen < 1) continue;
        while (acc <= segLen) {
          const t = acc / segLen;
          const lx = a.x + (b.x - a.x) * t;
          const ly = a.y + (b.y - a.y) * t;
          if (
            lx >= camX - 90 &&
            lx <= camX + viewW + 90 &&
            ly >= camY - 90 &&
            ly <= camY + viewH + 90
          ) {
            const rad = isGolden ? 64 : 44;
            const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, rad);
            g.addColorStop(0, `rgba(255, 220, 125, ${0.24 * intensity})`);
            g.addColorStop(0.5, `rgba(255, 190, 88, ${0.1 * intensity})`);
            g.addColorStop(1, 'rgba(255, 175, 65, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(lx, ly, rad, 0, Math.PI * 2);
            ctx.fill();
            // Tiny warm bulb core
            ctx.fillStyle = `rgba(255, 245, 196, ${0.82 * intensity})`;
            ctx.beginPath();
            ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
            ctx.fill();
          }
          acc += 240;
        }
        acc -= segLen;
      }
    }

    // 3. Warm twinkling festoon string lights around Státní zámek Velké Březno!
    if (mapData.anchors.zamek) {
      const fp = mapData.anchors.zamek.footprint;
      const festoonPts: Vec2[] = [];
      for (let x = fp.x - 14; x <= fp.x + fp.w + 20; x += 22) {
        festoonPts.push({ x, y: fp.y + fp.h + 32 });
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = `rgba(92, 68, 34, ${0.55 * intensity})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      festoonPts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y + (idx % 2 === 1 ? 4 : 0));
      });
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      festoonPts.forEach((p, idx) => {
        const tw = 0.65 + 0.35 * Math.sin(time * 4.2 + idx * 1.3);
        const by = p.y + (idx % 2 === 1 ? 4 : 0);
        const fg = ctx.createRadialGradient(p.x, by, 1, p.x, by, 16);
        fg.addColorStop(0, `rgba(255, 224, 128, ${0.65 * intensity * tw})`);
        fg.addColorStop(1, 'rgba(255, 190, 72, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(p.x, by, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 248, 210, ${0.95 * intensity * tw})`;
        ctx.beginPath();
        ctx.arc(p.x, by, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    ctx.restore();
  }

  private drawSmokePuff(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number,
    scale: number
  ) {
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const p = (time * 0.26 + i * 0.25) % 1;
      const px = x + p * 26 * scale + Math.sin(time + i * 2) * 3;
      const py = y - p * 42 * scale;
      const r = (5 + p * 11) * scale;
      ctx.fillStyle = `rgba(252, 248, 238, ${(1 - p) * 0.44})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawStreetSign(ctx: CanvasRenderingContext2D, x: number, y: number, name: string) {
    ctx.save();
    ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
    const w = ctx.measureText(name).width + 14;
    const h = 17;
    // Soft shadow
    ctx.fillStyle = 'rgba(30, 32, 24, 0.24)';
    roundRect(ctx, x - w / 2 + 2, y - h / 2 + 2, w, h, 3);
    ctx.fill();
    // Czech municipal blue plaque
    ctx.fillStyle = '#1f539c';
    roundRect(ctx, x - w / 2, y - h / 2, w, h, 3);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, x, y + 0.5);
    ctx.restore();
  }

  private drawTouristSignpost(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    sub?: string
  ) {
    ctx.save();
    // Wooden post below sign
    ctx.strokeStyle = '#6c5032';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y + 6);
    ctx.lineTo(x, y + 24);
    ctx.stroke();

    ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
    const w1 = ctx.measureText(text).width;
    ctx.font = '600 8.5px "Plus Jakarta Sans", sans-serif';
    const w2 = sub ? ctx.measureText(sub).width : 0;
    const w = Math.max(w1, w2) + 18;
    const h = sub ? 27 : 18;

    ctx.fillStyle = 'rgba(36, 36, 24, 0.26)';
    roundRect(ctx, x - w / 2 + 2, y - h / 2 + 2, w, h, 4);
    ctx.fill();

    // KČT yellow tourist sign
    ctx.fillStyle = '#f2c938';
    roundRect(ctx, x - w / 2, y - h / 2, w, h, 4);
    ctx.fill();
    ctx.strokeStyle = '#8b6a12';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#2d2410';
    ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, sub ? y - 4.5 : y + 0.5);
    if (sub) {
      ctx.font = '600 8.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#4a3d18';
      ctx.fillText(sub, x, y + 7);
    }
    ctx.restore();
  }
}

export { LANDMARKS };
