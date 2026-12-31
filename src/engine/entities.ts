import {
  CollectibleDef,
  HeroDef,
  LiveEventState,
  NpcDef,
  NpcId,
  QuestId,
  QuestRuntimeState,
  QuestStatus,
  Rect,
  TimeOfDay,
  Vec2,
  WorldMapData,
} from '../types/game';
import { COLLECTIBLES } from '../data/worldContent';
import { VILLAGE_CHATTER } from '../data/funContent';
import { getLabeNorthY, getLabeShoreY } from './worldRenderer';

export interface PlayerCosmetics {
  hat: 'none' | 'cap' | 'crown';
  glasses: boolean;
}

export interface StreetCoinCollectEvent {
  amount: number;
  combo: number;
  pos: Vec2;
}

export interface WorldSimUpdateOptions {
  hasMagnet?: boolean;
  hasTreats?: boolean;
  timeOfDay?: TimeOfDay;
  playerDir?: Vec2;
  onBike?: boolean;
  boosting?: boolean;
  npcPositions?: Partial<Record<NpcId, Vec2>>;
}

export interface WorldSimUpdateResult {
  collectedCoins: StreetCoinCollectEvent[];
  goalScored: boolean;
  ballKicked: boolean;
}

export interface FriendlyAnimal {
  id: string;
  kind: 'dog' | 'duck';
  pos: Vec2;
  home: Vec2;
  radius: number;
  phase: number;
  cooldown: number;
  facing: 1 | -1;
  color: string;
  label: string;
}

const ROAD_WALK_CELL = 4;
const ROAD_HALF_WIDTHS: Record<string, number> = {
  main: 38,
  local: 34,
  cycleway: 32,
  service: 30,
  footway: 28,
};

// Precomputed fast raster mask of walkable roads, paths, squares & landmark clearings
export class RoadWalkMask {
  public readonly cell = ROAD_WALK_CELL;
  public readonly cols: number;
  public readonly rows: number;
  public readonly width: number;
  public readonly height: number;
  public readonly data: Uint8Array;

  constructor(mapData: WorldMapData) {
    this.width = mapData.width;
    this.height = mapData.height;
    this.cols = Math.ceil(mapData.width / this.cell);
    this.rows = Math.ceil(mapData.height / this.cell);
    this.data = new Uint8Array(this.cols * this.rows);

    // 1. Stamp all real roads & paths with exact matching half-widths
    for (const road of mapData.roads) {
      const r = ROAD_HALF_WIDTHS[road.kind] ?? 16;
      const pts = road.points;
      for (let i = 1; i < pts.length; i++) {
        this.stampCapsule(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, r, 1);
      }
      if (pts.length === 1) {
        this.stampDisk(pts[0].x, pts[0].y, r, 1);
      }
    }

    // 2. Stamp generous interaction plazas at every landmark anchor
    for (const anchor of Object.values(mapData.anchors)) {
      if (!anchor) continue;
      this.stampDisk(anchor.interactPos.x, anchor.interactPos.y, 54, 1);
    }

    // 2b. Stamp all zone portals so exits are always smoothly reachable
    if (mapData.portals) {
      for (const portal of mapData.portals) {
        this.stampDisk(portal.pos.x, portal.pos.y, 52, 1);
      }
    }

    // 3. Stamp zone collectibles, ferry pier clearing, Jiskra football pitch, and Valtířov oval ring
    const zoneId = mapData.zoneId ?? 'velke_brezno';
    for (const col of COLLECTIBLES) {
      if (col.zoneId !== zoneId) continue;
      const cp = mapData.collectiblePositions?.[col.id] ?? col.pos;
      this.stampDisk(cp.x, cp.y, 40, 1);
    }
    if (mapData.ferryDock) {
      this.stampDisk(mapData.ferryDock.x, mapData.ferryDock.y, 34, 1);
    }

    const jp = mapData.jiskraPitch;
    if (jp) {
      this.stampRect(jp.x - 10, jp.y - 10, jp.x + jp.w + 10, jp.y + jp.h + 10, 1);
    }

    const oval = mapData.piskovnaOval;
    if (oval && zoneId === 'valtirov') {
      const steps = 60;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        this.stampDisk(
          oval.cx + Math.cos(a) * oval.rx,
          oval.cy + Math.sin(a) * oval.ry,
          28,
          1
        );
      }
    }
  }

  private stampDisk(cx: number, cy: number, r: number, val: number) {
    const c = this.cell;
    const x0 = Math.max(0, Math.floor((cx - r) / c));
    const x1 = Math.min(this.cols - 1, Math.floor((cx + r) / c));
    const y0 = Math.max(0, Math.floor((cy - r) / c));
    const y1 = Math.min(this.rows - 1, Math.floor((cy + r) / c));
    const r2 = r * r;
    for (let gy = y0; gy <= y1; gy++) {
      const wy = gy * c + c * 0.5;
      const dy = wy - cy;
      const rowOff = gy * this.cols;
      for (let gx = x0; gx <= x1; gx++) {
        const wx = gx * c + c * 0.5;
        const dx = wx - cx;
        if (dx * dx + dy * dy <= r2) {
          this.data[rowOff + gx] = val;
        }
      }
    }
  }

  private stampRect(xMin: number, yMin: number, xMax: number, yMax: number, val: number) {
    if (xMax <= xMin || yMax <= yMin) return;
    const c = this.cell;
    const x0 = Math.max(0, Math.floor(xMin / c));
    const x1 = Math.min(this.cols - 1, Math.floor(xMax / c));
    const y0 = Math.max(0, Math.floor(yMin / c));
    const y1 = Math.min(this.rows - 1, Math.floor(yMax / c));
    for (let gy = y0; gy <= y1; gy++) {
      const rowOff = gy * this.cols;
      for (let gx = x0; gx <= x1; gx++) {
        this.data[rowOff + gx] = val;
      }
    }
  }

  private stampCapsule(ax: number, ay: number, bx: number, by: number, r: number, val: number) {
    const c = this.cell;
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - r) / c));
    const x1 = Math.min(this.cols - 1, Math.floor((Math.max(ax, bx) + r) / c));
    const y0 = Math.max(0, Math.floor((Math.min(ay, by) - r) / c));
    const y1 = Math.min(this.rows - 1, Math.floor((Math.max(ay, by) + r) / c));
    const vx = bx - ax;
    const vy = by - ay;
    const len2 = vx * vx + vy * vy;
    const r2 = r * r;
    for (let gy = y0; gy <= y1; gy++) {
      const wy = gy * c + c * 0.5;
      const rowOff = gy * this.cols;
      for (let gx = x0; gx <= x1; gx++) {
        const wx = gx * c + c * 0.5;
        let t = len2 > 0 ? ((wx - ax) * vx + (wy - ay) * vy) / len2 : 0;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const dx = wx - (ax + t * vx);
        const dy = wy - (ay + t * vy);
        if (dx * dx + dy * dy <= r2) {
          this.data[rowOff + gx] = val;
        }
      }
    }
  }

  public isWalkableRoad(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    const gx = Math.floor(x / this.cell);
    const gy = Math.floor(y / this.cell);
    if (gx < 0 || gy < 0 || gx >= this.cols || gy >= this.rows) return false;
    return this.data[gy * this.cols + gx] === 1;
  }

  public findNearestWalkable(x: number, y: number, maxCells = 48): Vec2 | null {
    const cx = Math.max(0, Math.min(this.cols - 1, Math.floor(x / this.cell)));
    const cy = Math.max(0, Math.min(this.rows - 1, Math.floor(y / this.cell)));
    if (this.data[cy * this.cols + cx] === 1) {
      return { x: cx * this.cell + this.cell * 0.5, y: cy * this.cell + this.cell * 0.5 };
    }
    let bestDistSq = Infinity;
    let best: Vec2 | null = null;
    for (let r = 1; r <= maxCells; r++) {
      const y0 = Math.max(0, cy - r);
      const y1 = Math.min(this.rows - 1, cy + r);
      const x0 = Math.max(0, cx - r);
      const x1 = Math.min(this.cols - 1, cx + r);
      for (let gx = x0; gx <= x1; gx++) {
        for (const gy of [y0, y1]) {
          if (this.data[gy * this.cols + gx] === 1) {
            const d2 = (gx - cx) * (gx - cx) + (gy - cy) * (gy - cy);
            if (d2 < bestDistSq) {
              bestDistSq = d2;
              best = { x: gx * this.cell + this.cell * 0.5, y: gy * this.cell + this.cell * 0.5 };
            }
          }
        }
      }
      for (let gy = y0 + 1; gy < y1; gy++) {
        for (const gx of [x0, x1]) {
          if (this.data[gy * this.cols + gx] === 1) {
            const d2 = (gx - cx) * (gx - cx) + (gy - cy) * (gy - cy);
            if (d2 < bestDistSq) {
              bestDistSq = d2;
              best = { x: gx * this.cell + this.cell * 0.5, y: gy * this.cell + this.cell * 0.5 };
            }
          }
        }
      }
      if (best) return best;
    }
    return best;
  }
}

interface PolylineSampler {
  points: Vec2[];
  cumLen: number[];
  totalLen: number;
}

function buildSampler(points: Vec2[]): PolylineSampler {
  const cumLen: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < points.length; i++) {
    totalLen += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    cumLen.push(totalLen);
  }
  return { points, cumLen, totalLen };
}

function samplePolyline(
  sampler: PolylineSampler,
  dist: number
): { x: number; y: number; angle: number } {
  const { points, cumLen, totalLen } = sampler;
  if (points.length === 0) return { x: 0, y: 0, angle: 0 };
  if (points.length === 1 || totalLen < 1) return { x: points[0].x, y: points[0].y, angle: 0 };
  const d = Math.max(0, Math.min(totalLen, dist));
  for (let i = 0; i < cumLen.length - 1; i++) {
    if (d >= cumLen[i] && d <= cumLen[i + 1]) {
      const segLen = cumLen[i + 1] - cumLen[i] || 1;
      const t = (d - cumLen[i]) / segLen;
      const a = points[i];
      const b = points[i + 1];
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
  }
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  return { x: last.x, y: last.y, angle: Math.atan2(last.y - prev.y, last.x - prev.x) };
}

// Build a continuous railway polyline straight through Velké Březno station
function buildMainRailPath(mapData: WorldMapData): PolylineSampler {
  const idCandidates = [
    [
      'osm-rail-230388500-0',
      'osm-rail-230388505-0',
      'osm-rail-458676317-0',
      'osm-rail-458676308-0',
    ],
    [
      'osm-rail-458676316',
      'osm-rail-230388500',
      'osm-rail-230388505',
      'osm-rail-458676317',
      'osm-rail-458676308',
    ],
  ];

  let stitched: Vec2[] = [];
  for (const ids of idCandidates) {
    stitched = [];
    for (const id of ids) {
      const rail = mapData.rails.find((r) => r.id === id);
      if (!rail || rail.points.length === 0) continue;
      const clean = rail.points.filter((p, idx) => {
        if (p.x >= mapData.width + 10) {
          const next = rail.points[idx + 1];
          const prev = rail.points[idx - 1];
          return Boolean(
            (next && next.x < mapData.width + 10) || (prev && prev.x < mapData.width + 10)
          );
        }
        return true;
      });
      if (clean.length === 0) continue;
      if (stitched.length === 0) {
        const pts = clean[0].x > clean[clean.length - 1].x ? [...clean].reverse() : clean;
        stitched.push(...pts);
      } else {
        const tail = stitched[stitched.length - 1];
        const dStart = Math.hypot(clean[0].x - tail.x, clean[0].y - tail.y);
        const dEnd = Math.hypot(
          clean[clean.length - 1].x - tail.x,
          clean[clean.length - 1].y - tail.y
        );
        const ordered = dEnd < dStart ? [...clean].reverse() : clean;
        for (const p of ordered) {
          const curTail = stitched[stitched.length - 1];
          if (Math.hypot(p.x - curTail.x, p.y - curTail.y) > 3) {
            stitched.push(p);
          }
        }
      }
    }
    if (stitched.length >= 6) break;
  }

  // Fallback to longest rail passing nearest to Velké Březno station
  if (stitched.length < 4 && mapData.rails.length > 0 && mapData.anchors.nadrazi) {
    const st = mapData.anchors.nadrazi.pos;
    let best = mapData.rails[0];
    let bestScore = -Infinity;
    for (const r of mapData.rails) {
      const len = buildSampler(r.points).totalLen;
      const minDist = Math.min(...r.points.map((p) => Math.hypot(p.x - st.x, p.y - st.y)));
      const score = len - minDist * 1.5;
      if (score > bestScore) {
        bestScore = score;
        best = r;
      }
    }
    return buildSampler(best.points);
  }
  return buildSampler(stitched);
}

// Pick longest real cycleway segment for ambient cyclists
function buildCyclePath(mapData: WorldMapData): PolylineSampler | null {
  const cws = mapData.roads.filter((r) => r.kind === 'cycleway' && r.points.length >= 2);
  if (cws.length > 0) {
    let best = cws[0];
    let bestLen = 0;
    for (const r of cws) {
      const len = buildSampler(r.points).totalLen;
      if (len > bestLen) {
        bestLen = len;
        best = r;
      }
    }
    return bestLen > 120 ? buildSampler(best.points) : null;
  }
  if ((!mapData.zoneId || mapData.zoneId === 'velke_brezno') && mapData.ferryDock) {
    const sd = mapData.ferryDock;
    return buildSampler([
      { x: Math.max(80, sd.x - 360), y: getLabeShoreY(mapData, Math.max(80, sd.x - 360)) + 42 },
      {
        x: Math.min(mapData.width - 80, sd.x + 360),
        y: getLabeShoreY(mapData, Math.min(mapData.width - 80, sd.x + 360)) + 42,
      },
    ]);
  }
  return null;
}

// Pick real road polylines of given kinds sorted longest-first for ambient pedestrians/cars
function pickRoadPaths(mapData: WorldMapData, kinds: string[], minLen: number): PolylineSampler[] {
  const out: PolylineSampler[] = [];
  for (const r of mapData.roads) {
    if (!kinds.includes(r.kind) || r.points.length < 2) continue;
    const s = buildSampler(r.points);
    if (s.totalLen >= minLen) out.push(s);
  }
  out.sort((a, b) => b.totalLen - a.totalLen);
  return out;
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

// Map every NPC present in the current zone neatly to their home landmark interact position
export function getNpcPositions(mapData: WorldMapData): Partial<Record<NpcId, Vec2>> {
  const a = mapData.anchors;
  const out: Partial<Record<NpcId, Vec2>> = {};
  if (a.babicka) out.babicka = { x: a.babicka.interactPos.x, y: a.babicka.interactPos.y + 4 };
  if (a.coop) out.zdena = { x: a.coop.interactPos.x + 12, y: a.coop.interactPos.y + 2 };
  if (a.zamek) out.hana = { x: a.zamek.interactPos.x + 4, y: a.zamek.interactPos.y + 2 };
  if (a.nadrazi) out.franta = { x: a.nadrazi.interactPos.x, y: a.nadrazi.interactPos.y - 12 };
  if (a.privoz) out.pepa = { x: a.privoz.interactPos.x, y: a.privoz.interactPos.y - 18 };
  if (a.pivovar) out.jaroslav = { x: a.pivovar.interactPos.x, y: a.pivovar.interactPos.y };
  if (a.jiskra) out.mirek = { x: a.jiskra.interactPos.x, y: a.jiskra.interactPos.y - 2 };
  if (a.ropik) out.tomas = { x: a.ropik.interactPos.x + 4, y: a.ropik.interactPos.y + 4 };
  if (a.urad) out.tajemnice = { x: a.urad.interactPos.x, y: a.urad.interactPos.y + 2 };
  if (a.skola1) out.karel = { x: a.skola1.interactPos.x, y: a.skola1.interactPos.y + 2 };
  if (a.jidelna) out.jarka = { x: a.jidelna.interactPos.x, y: a.jidelna.interactPos.y + 2 };
  if (a.skola2) out.jana = { x: a.skola2.interactPos.x, y: a.skola2.interactPos.y + 2 };
  if (a.skolka) out.lucka = { x: a.skolka.interactPos.x, y: a.skolka.interactPos.y + 2 };
  // New zone NPCs
  if (a.valtirov_piskovna) {
    out.patrik = { x: a.valtirov_piskovna.interactPos.x, y: a.valtirov_piskovna.interactPos.y + 2 };
  }
  if (a.valtirov_kopecek) {
    out.bozena = { x: a.valtirov_kopecek.interactPos.x, y: a.valtirov_kopecek.interactPos.y + 2 };
  }
  if (a.valtirov_hrobka) {
    out.ondrej = { x: a.valtirov_hrobka.interactPos.x, y: a.valtirov_hrobka.interactPos.y + 2 };
  }
  if (a.povrly_nestedice) {
    out.dalibor = { x: a.povrly_nestedice.interactPos.x, y: a.povrly_nestedice.interactPos.y + 2 };
  }
  if (a.povrly_kozivrch) {
    out.klara = { x: a.povrly_kozivrch.interactPos.x, y: a.povrly_kozivrch.interactPos.y + 2 };
  }
  if (a.zubrnice_skanzen) {
    out.vera = { x: a.zubrnice_skanzen.interactPos.x, y: a.zubrnice_skanzen.interactPos.y + 2 };
  }
  return out;
}

// Circle vs AABB collision check & pushout
function resolveCircleRect(pos: Vec2, r: number, rect: Rect) {
  const closestX = Math.max(rect.x, Math.min(pos.x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(pos.y, rect.y + rect.h));
  const dx = pos.x - closestX;
  const dy = pos.y - closestY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= r * r) return;

  if (distSq < 0.0001) {
    // Center inside rect — push out nearest edge
    const dl = Math.abs(pos.x - rect.x);
    const dr = Math.abs(rect.x + rect.w - pos.x);
    const dt = Math.abs(pos.y - rect.y);
    const db = Math.abs(rect.y + rect.h - pos.y);
    const m = Math.min(dl, dr, dt, db);
    if (m === dl) pos.x = rect.x - r;
    else if (m === dr) pos.x = rect.x + rect.w + r;
    else if (m === dt) pos.y = rect.y - r;
    else pos.y = rect.y + rect.h + r;
    return;
  }
  const dist = Math.sqrt(distSq);
  const push = r - dist;
  pos.x += (dx / dist) * push;
  pos.y += (dy / dist) * push;
}

function clampAndResolveColliders(pos: Vec2, radius: number, mapData: WorldMapData): Vec2 {
  const out: Vec2 = { x: pos.x, y: pos.y };
  for (const rect of mapData.colliders) {
    if (rect.w < 20 && rect.h < 20) continue;
    resolveCircleRect(out, radius, rect);
  }
  const pad = 28;
  out.x = Math.max(pad, Math.min(mapData.width - pad, out.x));
  out.y = Math.max(pad, Math.min(mapData.height - pad, out.y));

  // Enforce real diagonal Labe shoreline ONLY in Velké Březno (north bank boundary),
  // allowing stepping onto the wooden Přívoz pier!
  const isVelkeBrezno = !mapData.zoneId || mapData.zoneId === 'velke_brezno';
  if (isVelkeBrezno && mapData.ferryDock && mapData.labeRiverPolygon) {
    const d = mapData.ferryDock;
    const onPierX = Math.abs(out.x - d.x) < 26;
    const shoreY = getLabeShoreY(mapData, out.x);
    const minY = onPierX ? d.y - 54 : shoreY + 14;
    if (out.y < minY) {
      out.y = minY;
    }
  }
  return out;
}

const TURN_ANGLES_RAD = [
  (15 * Math.PI) / 180,
  (-15 * Math.PI) / 180,
  (30 * Math.PI) / 180,
  (-30 * Math.PI) / 180,
  (45 * Math.PI) / 180,
  (-45 * Math.PI) / 180,
  (60 * Math.PI) / 180,
  (-60 * Math.PI) / 180,
  (75 * Math.PI) / 180,
  (-75 * Math.PI) / 180,
  (82 * Math.PI) / 180,
  (-82 * Math.PI) / 180,
];

function rotateVec(dx: number, dy: number, angle: number, scale = 1): Vec2 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    x: (dx * c - dy * s) * scale,
    y: (dx * s + dy * c) * scale,
  };
}

// Smooth forgiving sliding movement resolver keeping player on roads & paths without snagging
export function resolveMove(
  from: Vec2,
  dx: number,
  dy: number,
  radius: number,
  mapData: WorldMapData,
  walkMask?: RoadWalkMask
): Vec2 {
  const stepLen = Math.hypot(dx, dy);
  if (stepLen < 0.0001) return from;

  // Slightly slimmer collision radius prevents snagging in tight village lanes
  const bodyR = Math.min(radius, 7);

  // Classic collider + river check helper (used directly if off-mask or no mask passed)
  const freeSlide = (): Vec2 => {
    const next: Vec2 = { x: from.x + dx, y: from.y };
    for (const rect of mapData.colliders) {
      if (rect.w < 20 && rect.h < 20) continue;
      resolveCircleRect(next, bodyR, rect);
    }
    next.y = from.y + dy;
    return clampAndResolveColliders(next, bodyR, mapData);
  };

  if (!walkMask) {
    return freeSlide();
  }

  // Fallback safety: if player somehow starts outside the road mask (e.g. old save),
  // allow normal collider-checked movement so they can walk straight back onto a road.
  if (!walkMask.isWalkableRoad(from.x, from.y)) {
    return freeSlide();
  }

  const dirX = dx / stepLen;
  const dirY = dy / stepLen;
  const minProgress = Math.min(0.18, stepLen * 0.08);
  const tryCandidate = (cx: number, cy: number): Vec2 | null => {
    const resolved = clampAndResolveColliders({ x: cx, y: cy }, bodyR, mapData);
    if (!walkMask.isWalkableRoad(resolved.x, resolved.y)) return null;
    if (Math.hypot(resolved.x - from.x, resolved.y - from.y) < minProgress) return null;
    return resolved;
  };

  // 1. Direct full step
  const direct = tryCandidate(from.x + dx, from.y + dy);
  if (direct) return direct;

  // 2. Gather axis slides + smooth steering fan (±15°..±82°) and pick best progress along player input
  const candidates: Vec2[] = [];
  if (Math.abs(dx) > 0.01) {
    const slideX = tryCandidate(from.x + dx, from.y);
    if (slideX) candidates.push(slideX);
  }
  if (Math.abs(dy) > 0.01) {
    const slideY = tryCandidate(from.x, from.y + dy);
    if (slideY) candidates.push(slideY);
  }
  for (const ang of TURN_ANGLES_RAD) {
    const rv = rotateVec(dx, dy, ang, 0.96);
    const steered = tryCandidate(from.x + rv.x, from.y + rv.y);
    if (steered) candidates.push(steered);
  }

  let best: Vec2 | null = null;
  let bestScore = stepLen * 0.08;
  for (const cand of candidates) {
    const dot = (cand.x - from.x) * dirX + (cand.y - from.y) * dirY;
    if (dot > bestScore) {
      bestScore = dot;
      best = cand;
    }
  }
  if (best) return best;

  // 3. Half-step gentle fallback so edges & tight corners never freeze the player
  const halfDirect = tryCandidate(from.x + dx * 0.5, from.y + dy * 0.5);
  if (halfDirect) return halfDirect;
  for (const ang of TURN_ANGLES_RAD) {
    const rv = rotateVec(dx, dy, ang, 0.55);
    const steered = tryCandidate(from.x + rv.x, from.y + rv.y);
    if (steered) {
      const dot = (steered.x - from.x) * dirX + (steered.y - from.y) * dirY;
      if (dot > 0) return steered;
    }
  }

  return from;
}

interface Cyclist {
  dist: number;
  dir: 1 | -1;
  speed: number;
  jersey: string;
  helmet: string;
}

interface BellRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface SpeechBubble {
  npcId: NpcId;
  text: string;
  timer: number;
  duration: number;
}

interface PollenSpeck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
}

interface SteamPuff {
  x: number;
  y: number;
  age: number;
  life: number;
}

interface AmbientPedestrian {
  path: PolylineSampler;
  dist: number;
  dir: 1 | -1;
  speed: number;
  shirt: string;
  hair: string;
  hasDog: boolean;
  phase: number;
}

interface VillageCar {
  path: PolylineSampler;
  dist: number;
  dir: 1 | -1;
  maxSpeed: number;
  curSpeed: number;
  bodyColor: string;
  roofColor: string;
}

interface StreetCoin {
  id: number;
  homePos: Vec2;
  pos: Vec2;
  collectedAt: number | null;
  phase: number;
}

interface SoccerBall {
  pos: Vec2;
  vel: Vec2;
  home: Vec2;
  spin: number;
  active: boolean;
  goalCooldown: number;
  hasGoals: boolean;
  kickCooldown: number;
}

interface Butterfly {
  home: Vec2;
  pos: Vec2;
  phase: number;
  speed: number;
  color: string;
  orbitR: number;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  radius: number;
}

interface FxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
  kind: 'confetti' | 'sparkle' | 'heart' | 'crumb' | 'dust' | 'leaf';
  rot: number;
  rotSpeed: number;
  gravity: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  life: number;
}

interface PedBubble {
  pedIndex: number;
  text: string;
  timer: number;
  duration: number;
}

export class WorldSim {
  public readonly walkMask: RoadWalkMask;
  private railPath: PolylineSampler | null = null;
  private cyclePath: PolylineSampler | null = null;
  private stationDist = 0;
  private hasTrain = false;
  private hasRiverTraffic = false;
  private hasPeacock = false;

  // M131 "Hurvínek" railcar
  private trainDist = 120;
  private trainDir: 1 | -1 = 1;
  private trainSpeed = 95;
  private trainPause = 0;
  private trainPuffs: SteamPuff[] = [];
  private puffTimer = 0;

  // Ferry & river steamer
  private ferryPhase = 0;
  private steamerX = 480;

  // Ambient cyclists on Labská stezka (scaled cleanly to actual cycleway length in ctor)
  private cyclists: Cyclist[] = [
    { dist: 80, dir: 1, speed: 62, jersey: '#d84f3c', helmet: '#f4efe2' },
    { dist: 280, dir: -1, speed: 56, jersey: '#2a809c', helmet: '#f2c94c' },
    { dist: 480, dir: 1, speed: 70, jersey: '#4e9649', helmet: '#e8e4d8' },
  ];

  // Living village: 4 strolling pedestrians (at least 1 with a dog on a leash!) & 2-3 slow retro Czech cars
  private pedestrians: AmbientPedestrian[] = [];
  private cars: VillageCar[] = [];

  // Peacock Ferdinand in Zámecký park
  private peacockPos: Vec2 = { x: 0, y: 0 };
  private peacockTarget: Vec2 = { x: 0, y: 0 };
  private peacockWait = 0;
  private peacockFan = 0.25;
  private peacockDir = 1;

  // Street coins (20 per zone) + combo streak
  private coins: StreetCoin[] = [];
  private comboCount = 0;
  private comboTimer = 0;

  // Kickable physics soccer ball
  private ball: SoccerBall | null = null;

  // Interactive village dogs & swimming ducks
  public animals: FriendlyAnimal[] = [];

  // Storybook wildlife & ambient life
  private butterflies: Butterfly[] = [];
  private fireflies: Firefly[] = [];
  private chatterTimer = 4.5;
  private pedBubbles: Map<number, PedBubble> = new Map();

  // Tactile particles & floating reward text
  private particles: FxParticle[] = [];
  private floatTexts: FloatText[] = [];

  // Effects
  private ripples: BellRipple[] = [];
  private bubbles: Map<NpcId, SpeechBubble> = new Map();
  private pollen: PollenSpeck[] = [];
  public time = 0;

  constructor(private mapData: WorldMapData) {
    this.walkMask = new RoadWalkMask(mapData);

    // Guard Velké-Březno-only train actor
    if (mapData.rails.length > 0 && mapData.anchors.nadrazi) {
      const rp = buildMainRailPath(mapData);
      if (rp.totalLen > 120) {
        this.railPath = rp;
        this.hasTrain = true;
        const st = mapData.anchors.nadrazi.pos;
        let bestD = Infinity;
        for (let d = 0; d < rp.totalLen; d += 18) {
          const p = samplePolyline(rp, d);
          const dist = Math.hypot(p.x - st.x, p.y - (st.y + 34));
          if (dist < bestD) {
            bestD = dist;
            this.stationDist = d;
          }
        }
        this.trainDist = Math.max(40, this.stationDist - 420);
      }
    }

    // Guard river traffic (only when full Labe geometry + both docks exist)
    this.hasRiverTraffic = Boolean(
      mapData.labeRiverPolygon &&
        mapData.labeRiverPolygon.length >= 3 &&
        mapData.ferryNorthDock &&
        mapData.ferryDock
    );

    // Guard cyclists (only when a real cycleway exists)
    this.cyclePath = buildCyclePath(mapData);
    if (this.cyclePath) {
      const len = this.cyclePath.totalLen;
      this.cyclists.forEach((c, idx) => {
        c.dist = Math.max(
          20,
          Math.min(Math.max(24, len - 20), (len * (idx + 0.5)) / this.cyclists.length)
        );
      });
    } else {
      this.cyclists = [];
    }

    // Guard peacock Ferdinand inside peacockZone
    const pz = mapData.peacockZone;
    if (pz) {
      this.hasPeacock = true;
      this.peacockPos = { x: pz.x + pz.w * 0.45, y: pz.y + pz.h * 0.45 };
      this.peacockTarget = { x: pz.x + pz.w * 0.65, y: pz.y + pz.h * 0.55 };
    }

    // Init 4 ambient strolling pedestrians on local/footway paths (1st walks a tiny dog on a leash!)
    const pedPaths = pickRoadPaths(mapData, ['local', 'footway'], 110);
    const pedPalette = [
      { shirt: '#3b82f6', hair: '#5b3a29', hasDog: true },
      { shirt: '#e11d48', hair: '#92400e', hasDog: false },
      { shirt: '#16a34a', hair: '#475569', hasDog: false },
      { shirt: '#d97706', hair: '#3f2818', hasDog: false },
    ];
    if (pedPaths.length > 0) {
      for (let i = 0; i < 4; i++) {
        const path = pedPaths[i % pedPaths.length];
        const pal = pedPalette[i];
        this.pedestrians.push({
          path,
          dist: Math.min(path.totalLen - 12, Math.max(12, path.totalLen * (0.2 + i * 0.18))),
          dir: i % 2 === 0 ? 1 : -1,
          speed: pal.hasDog ? 26 : 30 + (i % 3) * 4,
          shirt: pal.shirt,
          hair: pal.hair,
          hasDog: pal.hasDog,
          phase: i * 1.7,
        });
      }
    }

    // Init 2-3 slow retro Czech village cars on main roads
    const mainPaths = pickRoadPaths(mapData, ['main'], 240);
    const carPalette = [
      { body: '#4fa394', roof: '#e6f2ef' }, // mint Škoda
      { body: '#c84b3e', roof: '#f7ebe8' }, // red Škoda
      { body: '#d9a441', roof: '#faf3e0' }, // ochre Škoda
      { body: '#5a94c4', roof: '#edf5fb' }, // sky-blue Škoda
    ];
    if (mainPaths.length > 0) {
      const carCount = Math.min(3, Math.max(2, mainPaths.length));
      for (let i = 0; i < carCount; i++) {
        const path = mainPaths[i % mainPaths.length];
        const col = carPalette[(i + (mapData.zoneId === 'valtirov' ? 1 : mapData.zoneId === 'zubrnice' ? 2 : 0)) % carPalette.length];
        this.cars.push({
          path,
          dist: Math.min(path.totalLen - 30, Math.max(30, path.totalLen * (0.18 + i * 0.31))),
          dir: i % 2 === 0 ? 1 : -1,
          maxSpeed: 64 + (i % 2) * 14,
          curSpeed: 64,
          bodyColor: col.body,
          roofColor: col.roof,
        });
      }
    }

    // Init sunlit drifting summer pollen/dandelion specks
    for (let i = 0; i < 42; i++) {
      this.pollen.push({
        x: Math.random() * mapData.width,
        y: Math.random() * mapData.height,
        vx: 8 + Math.random() * 14,
        vy: -4 + Math.random() * 9,
        r: 1.5 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Init 20 sparkling golden street coins ("Březenské koruny") along real walkable roads
    this.initStreetCoins(mapData);

    // Init kickable physics soccer ball
    this.initSoccerBall(mapData);

    // Init friendly village dogs & swimming ducks
    this.initAnimals(mapData);

    // Init fluttering butterflies around parks & meadows
    this.initButterflies(mapData);

    // Init warm glowing fireflies (shown during odpoledne / zlata)
    for (let i = 0; i < 24; i++) {
      this.fireflies.push({
        x: 60 + Math.random() * Math.max(200, mapData.width - 120),
        y: 60 + Math.random() * Math.max(200, mapData.height - 120),
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 12,
        phase: Math.random() * Math.PI * 2,
        radius: 2 + Math.random() * 2.2,
      });
    }
  }

  private initStreetCoins(mapData: WorldMapData) {
    const samplers = pickRoadPaths(
      mapData,
      ['cycleway', 'local', 'footway', 'main', 'service'],
      85
    );
    const placed: Vec2[] = [];
    const targetCount = 20;
    const minSpacing = 62;

    const tryAdd = (raw: Vec2) => {
      if (placed.length >= targetCount) return;
      const safe = clampAndResolveColliders(raw, 8, mapData);
      const snapped = this.walkMask.isWalkableRoad(safe.x, safe.y)
        ? safe
        : this.walkMask.findNearestWalkable(safe.x, safe.y, 20);
      if (!snapped) return;
      if (placed.some((p) => Math.hypot(p.x - snapped.x, p.y - snapped.y) < minSpacing)) return;
      placed.push(snapped);
    };

    if (samplers.length > 0) {
      const totalLen = samplers.reduce((sum, s) => sum + s.totalLen, 0);
      const targetStep = Math.max(85, totalLen / (targetCount * 1.15));
      for (let pass = 0; pass < 3 && placed.length < targetCount; pass++) {
        const step = pass === 0 ? targetStep : Math.max(52, targetStep * (pass === 1 ? 0.65 : 0.4));
        for (const s of samplers) {
          for (let d = 35 + pass * 19; d < s.totalLen - 35; d += step) {
            const p = samplePolyline(s, d);
            tryAdd({ x: p.x, y: p.y });
            if (placed.length >= targetCount) break;
          }
          if (placed.length >= targetCount) break;
        }
      }
    }

    // Fallback scatter near landmark plazas if road segments were sparse
    if (placed.length < targetCount) {
      const anchors = Object.values(mapData.anchors).filter(Boolean);
      for (let i = 0; i < 60 && placed.length < targetCount; i++) {
        const anc = anchors[i % Math.max(1, anchors.length)];
        if (!anc) break;
        const ang = (i * 2.39996) % (Math.PI * 2);
        const dist = 36 + (i % 4) * 34;
        tryAdd({
          x: anc.interactPos.x + Math.cos(ang) * dist,
          y: anc.interactPos.y + Math.sin(ang) * dist,
        });
      }
    }

    this.coins = placed.map((pos, id) => ({
      id,
      homePos: { ...pos },
      pos: { ...pos },
      collectedAt: null,
      phase: id * 0.72,
    }));
  }

  private initSoccerBall(mapData: WorldMapData) {
    const zoneId = mapData.zoneId ?? 'velke_brezno';
    if (zoneId === 'velke_brezno' && mapData.jiskraPitch) {
      const jp = mapData.jiskraPitch;
      const home = { x: jp.x + jp.w / 2, y: jp.y + jp.h / 2 };
      this.ball = {
        pos: { ...home },
        vel: { x: 0, y: 0 },
        home,
        spin: 0,
        active: true,
        goalCooldown: 0,
        hasGoals: true,
        kickCooldown: 0,
      };
      return;
    }
    if (zoneId === 'valtirov' && mapData.piskovnaOval) {
      const ov = mapData.piskovnaOval;
      const home = { x: ov.cx, y: ov.cy };
      this.ball = {
        pos: { ...home },
        vel: { x: 0, y: 0 },
        home,
        spin: 0,
        active: true,
        goalCooldown: 0,
        hasGoals: false,
        kickCooldown: 0,
      };
      return;
    }
    if (zoneId === 'zubrnice' && mapData.anchors.zubrnice_kostel) {
      const kp = mapData.anchors.zubrnice_kostel.interactPos;
      const home = { x: kp.x + 18, y: kp.y + 18 };
      this.ball = {
        pos: { ...home },
        vel: { x: 0, y: 0 },
        home,
        spin: 0,
        active: true,
        goalCooldown: 0,
        hasGoals: false,
        kickCooldown: 0,
      };
    }
  }

  private initAnimals(mapData: WorldMapData) {
    const zoneId = mapData.zoneId ?? 'velke_brezno';
    const a = mapData.anchors;
    const list: FriendlyAnimal[] = [];

    const addDog = (id: string, anchorPos: Vec2 | undefined, off: Vec2, color: string) => {
      if (!anchorPos) return;
      const safe = clampAndResolveColliders(
        { x: anchorPos.x + off.x, y: anchorPos.y + off.y },
        9,
        mapData
      );
      list.push({
        id,
        kind: 'dog',
        pos: { ...safe },
        home: { ...safe },
        radius: 10,
        phase: list.length * 1.4,
        cooldown: 0,
        facing: list.length % 2 === 0 ? 1 : -1,
        color,
        label: 'Pohladit pejska',
      });
    };

    const addDuck = (id: string, pos: Vec2, color: string) => {
      list.push({
        id,
        kind: 'duck',
        pos: { ...pos },
        home: { ...pos },
        radius: 12,
        phase: list.length * 1.9,
        cooldown: 0,
        facing: list.length % 2 === 0 ? 1 : -1,
        color,
        label: 'Nakrmit kachny',
      });
    };

    if (zoneId === 'velke_brezno') {
      addDog('dog_vb_1', a.babicka?.interactPos, { x: -34, y: 12 }, '#c98a4a');
      addDog('dog_vb_2', a.pivovar?.interactPos, { x: 38, y: 12 }, '#a06f48');
      if (mapData.ferryDock) {
        const fd = mapData.ferryDock;
        const offsets = [-122, -78, -42, 62];
        offsets.forEach((ox, idx) => {
          const dx = fd.x + ox;
          const dy = getLabeShoreY(mapData, dx) - (20 + (idx % 2) * 14);
          addDuck(`duck_vb_${idx}`, { x: dx, y: dy }, idx % 2 === 0 ? '#1f6f54' : '#b89468');
        });
      }
    } else if (zoneId === 'valtirov') {
      addDog('dog_val_1', a.valtirov_kopecek?.interactPos, { x: 34, y: 10 }, '#d49a56');
      addDog('dog_val_2', a.valtirov_hrobka?.interactPos, { x: -34, y: 10 }, '#8f6342');
      const pond = mapData.riverPolygons.find((p) => p.id === 'osm-w-140567082');
      if (pond && pond.points.length >= 3) {
        const cx = pond.points.reduce((s, p) => s + p.x, 0) / pond.points.length;
        const cy = pond.points.reduce((s, p) => s + p.y, 0) / pond.points.length;
        addDuck('duck_val_0', { x: cx - 7, y: cy - 5 }, '#1f6f54');
        addDuck('duck_val_1', { x: cx + 9, y: cy + 1 }, '#b89468');
        addDuck('duck_val_2', { x: cx - 1, y: cy + 8 }, '#f8f6f0');
      }
    } else if (zoneId === 'povrly') {
      addDog('dog_pov_1', a.povrly_nestedice?.interactPos, { x: -34, y: 12 }, '#c4834c');
      addDog('dog_pov_2', a.povrly_kozivrch?.interactPos, { x: 36, y: 12 }, '#9b7252');
      if (a.povrly_privoz) {
        const px = a.povrly_privoz.interactPos.x;
        const offsets = [-90, -44, 44, 88];
        offsets.forEach((ox, idx) => {
          const dx = px + ox;
          const dy = getLabeNorthY(mapData, dx) + (24 + (idx % 2) * 14);
          addDuck(`duck_pov_${idx}`, { x: dx, y: dy }, idx % 2 === 0 ? '#1f6f54' : '#f4f2eb');
        });
      }
    } else if (zoneId === 'zubrnice') {
      addDog('dog_zub_1', a.zubrnice_skanzen?.interactPos, { x: -34, y: 12 }, '#b87a44');
      addDog('dog_zub_2', a.zubrnice_kostel?.interactPos, { x: -32, y: 10 }, '#7d5a3b');
      const pond = mapData.riverPolygons.find((p) => p.id === 'osm-w-50999404');
      if (pond && pond.points.length >= 3) {
        const cx = pond.points.reduce((s, p) => s + p.x, 0) / pond.points.length;
        const cy = pond.points.reduce((s, p) => s + p.y, 0) / pond.points.length;
        addDuck('duck_zub_0', { x: cx - 4, y: cy - 16 }, '#1f6f54');
        addDuck('duck_zub_1', { x: cx - 14, y: cy + 4 }, '#b89468');
        addDuck('duck_zub_2', { x: cx + 12, y: cy + 10 }, '#f8f6f0');
      }
    }

    this.animals = list;
  }

  private initButterflies(mapData: WorldMapData) {
    const colors = ['#fde047', '#7dd3fc', '#fb923c', '#f9a8d4', '#fff7ed'];
    const hubs: Vec2[] = [];
    for (const poly of mapData.parkPolygons) {
      if (poly.points.length < 3) continue;
      const cx = poly.points.reduce((s, p) => s + p.x, 0) / poly.points.length;
      const cy = poly.points.reduce((s, p) => s + p.y, 0) / poly.points.length;
      hubs.push({ x: cx, y: cy });
    }
    if (hubs.length === 0) {
      for (const anc of Object.values(mapData.anchors)) {
        if (anc) hubs.push({ ...anc.interactPos });
      }
    }
    if (hubs.length === 0) return;
    const count = 16;
    for (let i = 0; i < count; i++) {
      const h = hubs[i % hubs.length];
      const home = {
        x: h.x + (Math.random() - 0.5) * 140,
        y: h.y + (Math.random() - 0.5) * 120,
      };
      this.butterflies.push({
        home,
        pos: { ...home },
        phase: Math.random() * Math.PI * 2,
        speed: 0.7 + Math.random() * 0.65,
        color: colors[i % colors.length],
        orbitR: 22 + Math.random() * 34,
      });
    }
  }

  public spawnConfetti(x: number, y: number, count = 42) {
    const palette = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#f97316', '#ec4899', '#fffbeb'];
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const spd = 95 + Math.random() * 195;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * spd + (Math.random() - 0.5) * 70,
        vy: Math.sin(ang) * spd - 45,
        age: 0,
        life: 1.1 + Math.random() * 0.9,
        size: 4 + Math.random() * 4,
        color: palette[i % palette.length],
        kind: 'confetti',
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 14,
        gravity: 245,
      });
    }
  }

  public spawnFloatText(x: number, y: number, text: string, color = '#fffbeb') {
    this.floatTexts.push({
      x,
      y,
      text,
      color,
      age: 0,
      life: 1.35,
    });
  }

  public spawnSparkles(x: number, y: number, count = 10, color = '#fde047') {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 38 + Math.random() * 75;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        age: 0,
        life: 0.45 + Math.random() * 0.35,
        size: 3 + Math.random() * 3.5,
        color: i % 3 === 0 ? '#fffdf0' : color,
        kind: 'sparkle',
        rot: Math.random() * Math.PI,
        rotSpeed: 5,
        gravity: 40,
      });
    }
  }

  public spawnHearts(x: number, y: number, count = 6) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y - 8 + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 28,
        vy: -38 - Math.random() * 40,
        age: 0,
        life: 0.95 + Math.random() * 0.45,
        size: 9 + Math.random() * 4,
        color: i % 2 === 0 ? '#f43f5e' : '#fb7185',
        kind: 'heart',
        rot: 0,
        rotSpeed: 0,
        gravity: -10,
      });
    }
  }

  public spawnCrumbs(x: number, y: number, count = 10) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y - 10,
        vx: (Math.random() - 0.5) * 65,
        vy: -28 - Math.random() * 45,
        age: 0,
        life: 0.55 + Math.random() * 0.35,
        size: 2.2 + Math.random() * 2.2,
        color: i % 2 === 0 ? '#eab308' : '#fef08a',
        kind: 'crumb',
        rot: 0,
        rotSpeed: 0,
        gravity: 170,
      });
    }
    this.ripples.push({ x, y: y + 4, radius: 6, maxRadius: 48, alpha: 0.65 });
  }

  public spawnBoostPuff(x: number, y: number, dir: Vec2) {
    const isLeaf = Math.random() < 0.36;
    const bx = x - dir.x * 10 + (Math.random() - 0.5) * 8;
    const by = y + 2 - dir.y * 6 + (Math.random() - 0.5) * 6;
    this.particles.push({
      x: bx,
      y: by,
      vx: -dir.x * (22 + Math.random() * 28) + (Math.random() - 0.5) * 26,
      vy: -dir.y * 12 - (isLeaf ? 16 : 6) + (Math.random() - 0.5) * 16,
      age: 0,
      life: isLeaf ? 0.65 : 0.42,
      size: isLeaf ? 4.2 : 5 + Math.random() * 4,
      color: isLeaf ? (Math.random() < 0.5 ? '#65a30d' : '#eab308') : '#f4e9cf',
      kind: isLeaf ? 'leaf' : 'dust',
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 8,
      gravity: isLeaf ? 38 : -14,
    });
  }

  public getNearestAnimal(playerPos: Vec2, maxDist = 80): FriendlyAnimal | null {
    let best: FriendlyAnimal | null = null;
    let bestD = Infinity;
    for (const an of this.animals) {
      if (an.cooldown > 0) continue;
      const d = Math.hypot(playerPos.x - an.pos.x, playerPos.y - an.pos.y);
      if (d <= maxDist && d < bestD) {
        bestD = d;
        best = an;
      }
    }
    return best;
  }

  public getAnimalAtPoint(wx: number, wy: number, maxDist = 48): FriendlyAnimal | null {
    let best: FriendlyAnimal | null = null;
    let bestD = Infinity;
    for (const an of this.animals) {
      const d = Math.hypot(wx - an.pos.x, wy - (an.pos.y - 6));
      if (d <= maxDist && d < bestD) {
        bestD = d;
        best = an;
      }
    }
    return best;
  }

  public interactAnimal(id: string, hasTreats: boolean): FriendlyAnimal | null {
    const an = this.animals.find((a) => a.id === id);
    if (!an || an.cooldown > 0) return null;
    an.cooldown = 5.0;
    const bonus = hasTreats ? 4 : 2;
    if (an.kind === 'dog') {
      this.spawnHearts(an.pos.x, an.pos.y - 12, 7);
      this.spawnFloatText(an.pos.x, an.pos.y - 32, `+${bonus} Kč ❤️`, '#fda4af');
    } else {
      this.spawnCrumbs(an.pos.x, an.pos.y - 4, 12);
      this.spawnFloatText(an.pos.x, an.pos.y - 30, `+${bonus} Kč 🦆`, '#fde047');
    }
    return an;
  }

  public getBallPosition(): Vec2 | null {
    return this.ball ? this.ball.pos : null;
  }

  public triggerBell(x: number, y: number) {
    this.ripples.push({ x, y, radius: 14, maxRadius: 215, alpha: 0.92 });
    this.ripples.push({ x, y, radius: 4, maxRadius: 155, alpha: 0.7 });

    // Startle Ferdinand the peacock into showing off his gorgeous tail!
    if (this.hasPeacock && Math.hypot(this.peacockPos.x - x, this.peacockPos.y - y) < 260) {
      this.peacockFan = 1;
    }
  }

  public showBubble(npcId: NpcId, text: string, duration = 3.8) {
    this.bubbles.set(npcId, { npcId, text, timer: 0, duration });
  }

  public update(dt: number, playerPos: Vec2, opts?: WorldSimUpdateOptions): WorldSimUpdateResult {
    this.time += dt;
    const collectedCoins: StreetCoinCollectEvent[] = [];
    let goalScored = false;
    let ballKicked = false;

    const hasMagnet = Boolean(opts?.hasMagnet);
    const magnetRadius = hasMagnet ? 135 : 65;

    // Combo decay timer
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.comboCount = 0;
    }

    // 1. Update M131 "Hurvínek" railcar (guarded)
    if (this.hasTrain && this.railPath) {
      if (this.trainPause > 0) {
        this.trainPause -= dt;
        this.trainSpeed *= Math.max(0, 1 - dt * 5);
      } else {
        const distToStation = Math.abs(this.trainDist - this.stationDist);
        const targetSpeed = distToStation < 160 ? 38 + (distToStation / 160) * 65 : 108;
        this.trainSpeed += (targetSpeed - this.trainSpeed) * Math.min(1, dt * 3);

        const prevDist = this.trainDist;
        this.trainDist += this.trainDir * this.trainSpeed * dt;

        // Trigger cozy pause when crossing station center
        if (
          (prevDist < this.stationDist && this.trainDist >= this.stationDist) ||
          (prevDist > this.stationDist && this.trainDist <= this.stationDist)
        ) {
          this.trainPause = 3.6;
          this.trainSpeed = 0;
        }

        if (this.trainDist >= this.railPath.totalLen - 40) {
          this.trainDir = -1;
        } else if (this.trainDist <= 40) {
          this.trainDir = 1;
        }
      }

      // Little diesel/exhaust puffs from Hurvínek roof pipe
      this.puffTimer -= dt;
      if (this.puffTimer <= 0) {
        const tp = samplePolyline(this.railPath, this.trainDist);
        this.trainPuffs.push({ x: tp.x, y: tp.y - 12, age: 0, life: 1.5 });
        this.puffTimer = this.trainPause > 0 ? 0.55 : 0.24;
      }
      for (let i = this.trainPuffs.length - 1; i >= 0; i--) {
        const p = this.trainPuffs[i];
        p.age += dt;
        p.x += dt * 8;
        p.y -= dt * 20;
        if (p.age >= p.life) this.trainPuffs.splice(i, 1);
      }
    }

    // 2. Ferry & sightseeing river steamer (guarded)
    if (this.hasRiverTraffic) {
      this.ferryPhase += dt * 0.28;
      this.steamerX += dt * 32;
      if (this.steamerX > this.mapData.width + 120) this.steamerX = 180;
    }

    // 3. Recreational cyclists along Labská stezka
    if (this.cyclePath) {
      for (const c of this.cyclists) {
        c.dist += c.dir * c.speed * dt;
        if (c.dist >= this.cyclePath.totalLen - 20) {
          c.dist = this.cyclePath.totalLen - 20;
          c.dir = -1;
        } else if (c.dist <= 20) {
          c.dist = 20;
          c.dir = 1;
        }
      }
    }

    // 3b. Ambient strolling pedestrians along real local/footway roads
    for (const ped of this.pedestrians) {
      ped.dist += ped.dir * ped.speed * dt;
      if (ped.dist >= ped.path.totalLen - 10) {
        ped.dist = ped.path.totalLen - 10;
        ped.dir = -1;
      } else if (ped.dist <= 10) {
        ped.dist = 10;
        ped.dir = 1;
      }
    }

    // 3c. Slow retro village cars on main roads — smoothly yield when player is within 95 px!
    for (const car of this.cars) {
      const cp = samplePolyline(car.path, car.dist);
      const distToPlayer = Math.hypot(playerPos.x - cp.x, playerPos.y - cp.y);
      const targetSpd = distToPlayer < 95 ? 0 : car.maxSpeed;
      const accel = distToPlayer < 95 ? 6.5 : 2.8;
      car.curSpeed += (targetSpd - car.curSpeed) * Math.min(1, dt * accel);
      if (car.curSpeed < 1.2 && targetSpd === 0) car.curSpeed = 0;

      car.dist += car.dir * car.curSpeed * dt;
      if (car.dist >= car.path.totalLen - 24) {
        car.dist = car.path.totalLen - 24;
        car.dir = -1;
      } else if (car.dist <= 24) {
        car.dist = 24;
        car.dir = 1;
      }
    }

    // 4. Peacock Ferdinand strutting in Zámecký park (guarded)
    const pz = this.mapData.peacockZone;
    if (this.hasPeacock && pz) {
      const playerNearPeacock =
        Math.hypot(playerPos.x - this.peacockPos.x, playerPos.y - this.peacockPos.y) < 120;
      const targetFan = playerNearPeacock ? 0.96 : 0.28 + 0.14 * Math.sin(this.time * 1.4);
      this.peacockFan += (targetFan - this.peacockFan) * Math.min(1, dt * 3.2);

      if (this.peacockWait > 0) {
        this.peacockWait -= dt;
      } else {
        const dx = this.peacockTarget.x - this.peacockPos.x;
        const dy = this.peacockTarget.y - this.peacockPos.y;
        const d = Math.hypot(dx, dy);
        if (d < 8) {
          this.peacockWait = 1.6 + Math.random() * 2.2;
          this.peacockTarget = {
            x: pz.x + 36 + Math.random() * Math.max(40, pz.w - 72),
            y: pz.y + 30 + Math.random() * Math.max(40, pz.h - 60),
          };
        } else {
          const sp = 24;
          this.peacockPos.x += (dx / d) * sp * dt;
          this.peacockPos.y += (dy / d) * sp * dt;
          this.peacockDir = dx >= 0 ? 1 : -1;
        }
      }
    }

    // 5. Bell ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += dt * 285;
      r.alpha = Math.max(0, 1 - r.radius / r.maxRadius);
      if (r.radius >= r.maxRadius) this.ripples.splice(i, 1);
    }

    // 6. Speech bubbles (NPCs & pedestrians)
    for (const [id, b] of this.bubbles) {
      b.timer += dt;
      if (b.timer >= b.duration) this.bubbles.delete(id);
    }
    for (const [idx, b] of this.pedBubbles) {
      b.timer += dt;
      if (b.timer >= b.duration) this.pedBubbles.delete(idx);
    }

    // 6b. Organic ambient village chatter every ~8 s
    this.chatterTimer -= dt;
    if (this.chatterTimer <= 0) {
      this.chatterTimer = 7.5 + Math.random() * 2.5;
      const zoneId = this.mapData.zoneId ?? 'velke_brezno';
      const lines = VILLAGE_CHATTER[zoneId] ?? VILLAGE_CHATTER.velke_brezno;
      if (lines.length > 0) {
        const line = lines[Math.floor(Math.random() * lines.length)];
        const nearbyNpcs: NpcId[] = [];
        if (opts?.npcPositions) {
          for (const id of Object.keys(opts.npcPositions) as NpcId[]) {
            const np = opts.npcPositions[id];
            if (!np || this.bubbles.has(id)) continue;
            if (Math.hypot(np.x - playerPos.x, np.y - playerPos.y) <= 520) {
              nearbyNpcs.push(id);
            }
          }
        }
        const nearbyPeds: number[] = [];
        this.pedestrians.forEach((ped, idx) => {
          if (this.pedBubbles.has(idx)) return;
          const pp = samplePolyline(ped.path, ped.dist);
          if (Math.hypot(pp.x - playerPos.x, pp.y - playerPos.y) <= 460) {
            nearbyPeds.push(idx);
          }
        });
        if (nearbyNpcs.length > 0 && (nearbyPeds.length === 0 || Math.random() < 0.6)) {
          const picked = nearbyNpcs[Math.floor(Math.random() * nearbyNpcs.length)];
          this.showBubble(picked, line, 3.6);
        } else if (nearbyPeds.length > 0) {
          const picked = nearbyPeds[Math.floor(Math.random() * nearbyPeds.length)];
          this.pedBubbles.set(picked, { pedIndex: picked, text: line, timer: 0, duration: 3.4 });
        }
      }
    }

    // 7. Drifting summer pollen specks
    for (const s of this.pollen) {
      s.x += (s.vx + Math.sin(this.time + s.phase) * 5) * dt;
      s.y += (s.vy + Math.cos(this.time * 0.8 + s.phase) * 4) * dt;
      if (s.x > this.mapData.width) s.x -= this.mapData.width;
      if (s.y < 0) s.y += this.mapData.height;
      if (s.y > this.mapData.height) s.y -= this.mapData.height;
    }

    // 8. Street Coins (magnet pull, collect, combo streak, 40 s respawn)
    for (const coin of this.coins) {
      if (coin.collectedAt !== null) {
        if (this.time - coin.collectedAt >= 40) {
          coin.collectedAt = null;
          coin.pos.x = coin.homePos.x;
          coin.pos.y = coin.homePos.y;
          this.spawnSparkles(coin.pos.x, coin.pos.y - 6, 4, '#fde047');
        }
        continue;
      }
      const dx = playerPos.x - coin.pos.x;
      const dy = playerPos.y - 6 - coin.pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= magnetRadius && dist > 1) {
        const pull = (hasMagnet ? 320 : 210) * (1.25 - Math.min(1, dist / magnetRadius));
        coin.pos.x += (dx / dist) * pull * dt;
        coin.pos.y += (dy / dist) * pull * dt;
      } else {
        // Gentle settle back home if player walks away
        coin.pos.x += (coin.homePos.x - coin.pos.x) * Math.min(1, dt * 2.5);
        coin.pos.y += (coin.homePos.y - coin.pos.y) * Math.min(1, dt * 2.5);
      }

      if (Math.hypot(playerPos.x - coin.pos.x, playerPos.y - 6 - coin.pos.y) <= 22) {
        coin.collectedAt = this.time;
        this.comboCount = this.comboTimer > 0 ? this.comboCount + 1 : 1;
        this.comboTimer = 3.5;
        const amount = this.comboCount >= 2 ? 2 : 1;
        const text =
          this.comboCount >= 2 ? `+${amount} Kč COMBO!` : `+${amount} Kč`;
        this.spawnSparkles(coin.pos.x, coin.pos.y - 8, this.comboCount >= 2 ? 12 : 8, '#facc15');
        this.spawnFloatText(coin.pos.x, coin.pos.y - 26, text, this.comboCount >= 2 ? '#fde047' : '#fef9c3');
        collectedCoins.push({
          amount,
          combo: this.comboCount,
          pos: { x: coin.pos.x, y: coin.pos.y },
        });
      }
    }

    // 9. Kickable physics soccer ball & LIVE goals
    if (this.ball) {
      const b = this.ball;
      if (b.kickCooldown > 0) b.kickCooldown = Math.max(0, b.kickCooldown - dt);
      if (b.goalCooldown > 0) {
        b.goalCooldown -= dt;
        if (b.goalCooldown <= 0) {
          b.goalCooldown = 0;
          b.pos = { ...b.home };
          b.vel = { x: 0, y: 0 };
          b.spin = 0;
          this.spawnSparkles(b.pos.x, b.pos.y - 4, 8, '#fffdf4');
        }
      } else {
        const dx = b.pos.x - playerPos.x;
        const dy = b.pos.y - playerPos.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 22 && dist > 0.01 && b.kickCooldown <= 0) {
          const nx = dx / dist;
          const ny = dy / dist;
          const kickPower = (opts?.onBike ? 290 : 215) * (opts?.boosting ? 1.38 : 1);
          const pdx = opts?.playerDir?.x ?? 0;
          const pdy = opts?.playerDir?.y ?? 0;
          const mixX = nx * 0.72 + pdx * 0.28;
          const mixY = ny * 0.72 + pdy * 0.28;
          const mLen = Math.hypot(mixX, mixY) || 1;
          b.vel.x = (mixX / mLen) * kickPower;
          b.vel.y = (mixY / mLen) * kickPower;
          b.pos.x = playerPos.x + nx * 24;
          b.pos.y = playerPos.y + ny * 24;
          b.kickCooldown = 0.16;
          ballKicked = true;
          this.spawnSparkles(b.pos.x, b.pos.y, 5, '#fef3c7');
        }

        // Integrate physics + friction
        b.pos.x += b.vel.x * dt;
        b.pos.y += b.vel.y * dt;
        const drag = Math.exp(-dt * 2.05);
        b.vel.x *= drag;
        b.vel.y *= drag;
        const speed = Math.hypot(b.vel.x, b.vel.y);
        if (speed < 4) {
          b.vel.x = 0;
          b.vel.y = 0;
        }
        b.spin += speed * dt * 0.14;

        // Bounds & live goal detection
        if (b.hasGoals && this.mapData.jiskraPitch) {
          const jp = this.mapData.jiskraPitch;
          const midY = jp.y + jp.h / 2;
          const inGoalMouthY = Math.abs(b.pos.y - midY) <= 30;
          if (inGoalMouthY && (b.pos.x <= jp.x + 8 || b.pos.x >= jp.x + jp.w - 8)) {
            goalScored = true;
            b.goalCooldown = 1.6;
            b.vel = { x: b.vel.x * 0.15, y: b.vel.y * 0.15 };
            this.spawnConfetti(b.pos.x, b.pos.y - 14, 52);
            this.spawnFloatText(b.pos.x, b.pos.y - 34, 'GÓÓÓL! +5 Kč', '#fde047');
          } else {
            const minX = jp.x + 8;
            const maxX = jp.x + jp.w - 8;
            const minY = jp.y + 8;
            const maxY = jp.y + jp.h - 8;
            if (b.pos.x < minX) {
              b.pos.x = minX;
              b.vel.x = Math.abs(b.vel.x) * 0.72;
            } else if (b.pos.x > maxX) {
              b.pos.x = maxX;
              b.vel.x = -Math.abs(b.vel.x) * 0.72;
            }
            if (b.pos.y < minY) {
              b.pos.y = minY;
              b.vel.y = Math.abs(b.vel.y) * 0.72;
            } else if (b.pos.y > maxY) {
              b.pos.y = maxY;
              b.vel.y = -Math.abs(b.vel.y) * 0.72;
            }
          }
        } else {
          const leash = 260;
          const hdx = b.pos.x - b.home.x;
          const hdy = b.pos.y - b.home.y;
          const hDist = Math.hypot(hdx, hdy);
          if (hDist > leash) {
            b.pos.x = b.home.x + (hdx / hDist) * leash;
            b.pos.y = b.home.y + (hdy / hDist) * leash;
            b.vel.x *= -0.58;
            b.vel.y *= -0.58;
          }
        }
      }
    }

    // 10. Friendly dogs & swimming ducks
    for (const an of this.animals) {
      if (an.cooldown > 0) an.cooldown = Math.max(0, an.cooldown - dt);
      if (an.kind === 'duck') {
        const prevX = an.pos.x;
        an.pos.x = an.home.x + Math.sin(this.time * 0.55 + an.phase) * 14;
        an.pos.y = an.home.y + Math.cos(this.time * 0.8 + an.phase * 1.3) * 5;
        an.facing = an.pos.x >= prevX ? 1 : -1;
      } else {
        const dPlayer = Math.hypot(playerPos.x - an.pos.x, playerPos.y - an.pos.y);
        if (dPlayer < 130) {
          an.facing = playerPos.x >= an.pos.x ? 1 : -1;
        }
      }
    }

    // 11. Fluttering butterflies
    for (const bf of this.butterflies) {
      bf.pos.x = bf.home.x + Math.sin(this.time * bf.speed + bf.phase) * bf.orbitR;
      bf.pos.y =
        bf.home.y +
        Math.cos(this.time * bf.speed * 1.3 + bf.phase) * (bf.orbitR * 0.55) +
        Math.sin(this.time * 4.5 + bf.phase) * 5;
    }

    // 12. Warm fireflies (always gently drift, rendered in odpoledne/zlata)
    for (const ff of this.fireflies) {
      ff.x += (ff.vx + Math.sin(this.time * 1.4 + ff.phase) * 9) * dt;
      ff.y += (ff.vy + Math.cos(this.time * 1.1 + ff.phase) * 7) * dt;
      if (ff.x < 30) ff.x = this.mapData.width - 40;
      if (ff.x > this.mapData.width - 30) ff.x = 40;
      if (ff.y < 30) ff.y = this.mapData.height - 40;
      if (ff.y > this.mapData.height - 30) ff.y = 40;
    }

    // 13. Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      if (p.kind === 'confetti') {
        p.vx *= Math.exp(-dt * 1.9);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.rotSpeed * dt;
    }

    // 14. Floating texts
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.age += dt;
      ft.y -= dt * 34;
      if (ft.age >= ft.life) this.floatTexts.splice(i, 1);
    }

    return { collectedCoins, goalScored, ballKicked };
  }

  public isWalkableRoad(x: number, y: number): boolean {
    return this.walkMask.isWalkableRoad(x, y);
  }

  // River vessels (drawn right after the animated Labe water, guarded per zone)
  public drawRiverTraffic(ctx: CanvasRenderingContext2D) {
    if (!this.hasRiverTraffic || !this.mapData.ferryDock || !this.mapData.ferryNorthDock) {
      return;
    }
    // 1. White sightseeing steamer cruising diagonally along the real Labe centerline
    const sx = this.steamerX;
    const northY = getLabeNorthY(this.mapData, sx);
    const southY = getLabeShoreY(this.mapData, sx);
    const sy = northY + (southY - northY) * 0.44 + Math.sin(this.time * 1.6) * 2.2;
    if (sy > -40 && sy < this.mapData.height + 40) {
      const nextNorthY = getLabeNorthY(this.mapData, sx + 30);
      const nextSouthY = getLabeShoreY(this.mapData, sx + 30);
      const nextSy = nextNorthY + (nextSouthY - nextNorthY) * 0.44;
      const heading = Math.atan2(nextSy - sy, 30);
      this.drawSteamer(ctx, sx, sy, heading);
    }

    // 2. Wooden Přívoz ferry shuttling between real ferryDock (south) & ferryNorthDock (north)
    const southDock = this.mapData.ferryDock;
    const northDock = this.mapData.ferryNorthDock;
    const startX = southDock.x;
    const startY = southDock.y - 78;
    const endX = northDock.x;
    const endY = northDock.y + 48;
    const shuttle = 0.5 - 0.5 * Math.cos(this.ferryPhase); // 0 = south pier, 1 = north pier
    const fx = startX + (endX - startX) * shuttle + Math.sin(this.time * 1.9) * 2.2;
    const fy = startY + (endY - startY) * shuttle;
    this.drawFerryBoat(ctx, fx, fy);
  }

  public drawDucks(ctx: CanvasRenderingContext2D, playerPos: Vec2) {
    for (const an of this.animals) {
      if (an.kind !== 'duck') continue;
      this.drawDuck(ctx, an, playerPos);
    }
  }

  private drawDuck(ctx: CanvasRenderingContext2D, an: FriendlyAnimal, playerPos: Vec2) {
    ctx.save();
    ctx.translate(an.pos.x, an.pos.y);
    const bob = Math.sin(this.time * 4.2 + an.phase) * 1.1;

    // Gentle expanding water ripple ring
    const rr = 11 + Math.sin(this.time * 2.6 + an.phase) * 2.4;
    ctx.strokeStyle = 'rgba(232, 248, 255, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 2, rr, rr * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.scale(an.facing, 1);
    // Body
    ctx.fillStyle = an.color === '#1f6f54' ? '#d4d0c5' : an.color;
    ctx.beginPath();
    ctx.ellipse(0, bob, 7.5, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 42, 48, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Wing feather accent
    ctx.fillStyle = an.color === '#1f6f54' ? '#7a7568' : '#efe7d6';
    ctx.beginPath();
    ctx.ellipse(-1.5, -0.4 + bob, 4.2, 2.5, -0.1, 0, Math.PI * 2);
    ctx.fill();
    // Head
    ctx.fillStyle = an.color === '#1f6f54' ? '#1f6f54' : an.color;
    ctx.beginPath();
    ctx.arc(6.5, -3.5 + bob, 3.6, 0, Math.PI * 2);
    ctx.fill();
    // Beak
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(9.2, -4 + bob);
    ctx.lineTo(13.2, -2.8 + bob);
    ctx.lineTo(9.2, -1.8 + bob);
    ctx.closePath();
    ctx.fill();
    // Eye
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(7.8, -4.3 + bob, 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle cue when player is nearby and duck can be fed
    if (an.cooldown <= 0 && Math.hypot(playerPos.x - an.pos.x, playerPos.y - an.pos.y) <= 95) {
      const cy = -17 + Math.sin(this.time * 5 + an.phase) * 2.5;
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🍞', 0, cy);
    }
    ctx.restore();
  }

  public drawCoinsAndBallAndDogs(ctx: CanvasRenderingContext2D, playerPos: Vec2) {
    // 1. Spinning golden Březenské koruny
    for (const coin of this.coins) {
      if (coin.collectedAt !== null) continue;
      this.drawStreetCoin(ctx, coin);
    }

    // 2. Friendly village dogs
    for (const an of this.animals) {
      if (an.kind !== 'dog') continue;
      this.drawFriendlyDog(ctx, an, playerPos);
    }

    // 3. Kickable physics soccer ball
    if (this.ball) {
      this.drawSoccerBall(ctx, this.ball);
    }
  }

  private drawStreetCoin(ctx: CanvasRenderingContext2D, coin: StreetCoin) {
    ctx.save();
    ctx.translate(coin.pos.x, coin.pos.y);
    const bob = Math.sin(this.time * 4.2 + coin.phase) * 2.6;
    const spin = 0.28 + 0.72 * Math.abs(Math.cos(this.time * 3.8 + coin.phase));

    // Soft ground shadow
    ctx.fillStyle = 'rgba(42, 34, 14, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 6.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle golden sparkle halo
    const glow = ctx.createRadialGradient(0, -6 + bob, 1, 0, -6 + bob, 14);
    glow.addColorStop(0, 'rgba(255, 224, 96, 0.48)');
    glow.addColorStop(1, 'rgba(255, 214, 72, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -6 + bob, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -6 + bob);
    ctx.scale(spin, 1);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.9;
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-1.2, -1.2, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#92400e';
    ctx.font = '800 7.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Kč', 0, 0.6);
    ctx.restore();
  }

  private drawFriendlyDog(ctx: CanvasRenderingContext2D, an: FriendlyAnimal, playerPos: Vec2) {
    ctx.save();
    ctx.translate(an.pos.x, an.pos.y);
    const wag = Math.sin(this.time * (an.cooldown > 0 ? 18 : 11) + an.phase) * 4;
    const bounce = Math.abs(Math.sin(this.time * (an.cooldown > 0 ? 9 : 3.2) + an.phase)) * (an.cooldown > 0 ? 2.5 : 1);

    // Shadow
    ctx.fillStyle = 'rgba(34, 40, 24, 0.25)';
    ctx.beginPath();
    ctx.ellipse(1, 5, 11, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.scale(an.facing, 1);
    ctx.translate(0, -bounce);

    // Wagging tail
    ctx.strokeStyle = an.color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -3);
    ctx.quadraticCurveTo(-13, -7, -14 + wag * 0.4, -12 + Math.abs(wag) * 0.3);
    ctx.stroke();

    // Paws
    ctx.fillStyle = '#6c4528';
    ctx.fillRect(-6, -1, 3.2, 5.5);
    ctx.fillRect(3, -1, 3.2, 5.5);

    // Warm furry body
    ctx.fillStyle = an.color;
    ctx.beginPath();
    ctx.ellipse(0, -5, 9, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(58, 34, 18, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Cute red collar
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(4, -9.5);
    ctx.lineTo(6.5, -2.2);
    ctx.stroke();

    // Head + floppy ear + snout
    ctx.fillStyle = an.color;
    ctx.beginPath();
    ctx.arc(8.5, -10.5, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(58, 34, 18, 0.38)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = '#7c4a24';
    ctx.beginPath();
    ctx.ellipse(5.5, -9, 2.5, 4.4, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(13.5, -10, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(10.5, -11.5, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Gentle paw/heart cue when player is near and ready to pet
    if (an.cooldown <= 0 && Math.hypot(playerPos.x - an.pos.x, playerPos.y - an.pos.y) <= 95) {
      const cy = -24 + Math.sin(this.time * 5 + an.phase) * 2.5;
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🐾', 0, cy);
    }
    ctx.restore();
  }

  private drawSoccerBall(ctx: CanvasRenderingContext2D, ball: SoccerBall) {
    ctx.save();
    ctx.translate(ball.pos.x, ball.pos.y);

    // Shadow
    ctx.fillStyle = 'rgba(28, 36, 20, 0.28)';
    ctx.beginPath();
    ctx.ellipse(1.5, 5.5, 8.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(ball.spin);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, -1, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Classic black pentagon patches
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, -1, 2.8, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 6.2, -1 + Math.sin(a) * 6.2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  public drawButterfliesAndFireflies(ctx: CanvasRenderingContext2D, timeOfDay?: TimeOfDay) {
    // Fluttering colorful butterflies
    ctx.save();
    for (const bf of this.butterflies) {
      const flap = Math.abs(Math.sin(this.time * 16 + bf.phase));
      ctx.save();
      ctx.translate(bf.pos.x, bf.pos.y);
      ctx.fillStyle = bf.color;
      ctx.beginPath();
      ctx.ellipse(-3 * flap - 1, -1, 3.6 * flap + 0.8, 2.4, -0.35, 0, Math.PI * 2);
      ctx.ellipse(3 * flap + 1, -1, 3.6 * flap + 0.8, 2.4, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Warm glowing fireflies in afternoon / golden hour
    if (timeOfDay === 'odpoledne' || timeOfDay === 'zlata') {
      const intensity = timeOfDay === 'zlata' ? 1 : 0.55;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const ff of this.fireflies) {
        const pulse = 0.45 + 0.55 * Math.sin(this.time * 3.4 + ff.phase);
        const r = ff.radius * 4.2;
        const g = ctx.createRadialGradient(ff.x, ff.y, 0.5, ff.x, ff.y, r);
        g.addColorStop(0, `rgba(255, 246, 150, ${0.75 * intensity * pulse})`);
        g.addColorStop(1, 'rgba(255, 224, 72, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ff.x, ff.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 252, 208, ${0.95 * intensity * pulse})`;
        ctx.beginPath();
        ctx.arc(ff.x, ff.y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  public drawFxParticlesAndText(ctx: CanvasRenderingContext2D) {
    // 1. Confetti, sparkles, hearts, crumbs, boost dust & leaves
    for (const p of this.particles) {
      const t = p.age / p.life;
      const alpha = Math.max(0, 1 - t * t);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.kind === 'confetti') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      } else if (p.kind === 'sparkle') {
        ctx.fillStyle = p.color;
        const s = p.size * (1 - t * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.3, -s * 0.3);
        ctx.lineTo(s, 0);
        ctx.lineTo(s * 0.3, s * 0.3);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.3, s * 0.3);
        ctx.lineTo(-s, 0);
        ctx.lineTo(-s * 0.3, -s * 0.3);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'heart') {
        ctx.font = `${Math.round(p.size)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('❤️', 0, 0);
      } else if (p.kind === 'crumb') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'leaf') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (0.7 + t * 0.8), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Floating reward text
    for (const ft of this.floatTexts) {
      const t = ft.age / ft.life;
      const alpha = t < 0.72 ? 1 : Math.max(0, (1 - t) / 0.28);
      const scale = t < 0.14 ? 0.75 + (t / 0.14) * 0.38 : 1.04 - t * 0.08;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ft.x, ft.y);
      ctx.scale(scale, scale);
      ctx.font = '800 14px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(36, 24, 10, 0.88)';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
  }

  private drawFerryBoat(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.save();
    ctx.translate(x, y);
    // Gentle water wake ripple
    const wakeR = 24 + Math.sin(this.time * 3.5) * 4;
    ctx.strokeStyle = 'rgba(232, 248, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, wakeR, wakeR * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Soft water shadow
    ctx.fillStyle = 'rgba(28, 62, 86, 0.34)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wooden flat-bottom hull
    ctx.fillStyle = '#9c6a38';
    ctx.beginPath();
    ctx.moveTo(-20, -10);
    ctx.quadraticCurveTo(0, -15, 20, -10);
    ctx.lineTo(18, 10);
    ctx.quadraticCurveTo(0, 14, -18, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#533519';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner deck planks
    ctx.fillStyle = '#c89b62';
    ctx.fillRect(-14, -7, 28, 14);
    ctx.strokeStyle = 'rgba(82, 52, 24, 0.4)';
    ctx.lineWidth = 1;
    for (let px = -9; px <= 9; px += 6) {
      ctx.beginPath();
      ctx.moveTo(px, -7);
      ctx.lineTo(px, 7);
      ctx.stroke();
    }

    // Blue-and-white ferry cabin awning
    ctx.fillStyle = '#1f5a96';
    roundRect(ctx, -10, -5, 16, 10, 2);
    ctx.fill();
    ctx.strokeStyle = '#f8f6f0';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  private drawSteamer(ctx: CanvasRenderingContext2D, x: number, y: number, angle = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    // V-shaped trailing wake
    ctx.strokeStyle = 'rgba(235, 249, 255, 0.48)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-42, 0);
    ctx.lineTo(-98, -14);
    ctx.moveTo(-42, 0);
    ctx.lineTo(-98, 14);
    ctx.stroke();

    // Shadow
    ctx.fillStyle = 'rgba(26, 60, 84, 0.32)';
    ctx.beginPath();
    ctx.ellipse(4, 5, 48, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sleek white hull
    ctx.fillStyle = '#f8f7f2';
    ctx.beginPath();
    ctx.moveTo(-44, -10);
    ctx.lineTo(26, -12);
    ctx.quadraticCurveTo(50, 0, 26, 12);
    ctx.lineTo(-44, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2d5c84';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Upper sun deck & red-white funnel stripe
    ctx.fillStyle = '#dce8f2';
    roundRect(ctx, -30, -8, 48, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#d34635';
    ctx.beginPath();
    ctx.arc(-8, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
  }

  // Ambient cyclists + pedestrians + slow Czech cars + M131 "Hurvínek" + Peacock Ferdinand
  public drawVehiclesAndWildlife(ctx: CanvasRenderingContext2D, timeOfDay?: TimeOfDay) {
    const headlightsOn = timeOfDay === 'odpoledne' || timeOfDay === 'zlata';

    // 1. Slow retro Czech village cars on main roads
    for (const car of this.cars) {
      const p = samplePolyline(car.path, car.dist);
      const angle = car.dir === 1 ? p.angle : p.angle + Math.PI;
      this.drawVillageCar(ctx, p.x, p.y, angle, car.bodyColor, car.roofColor, headlightsOn);
    }

    // 2. Strolling ambient pedestrians on local/footway roads (one walks a tiny dog!)
    for (const ped of this.pedestrians) {
      const p = samplePolyline(ped.path, ped.dist);
      const angle = ped.dir === 1 ? p.angle : p.angle + Math.PI;
      this.drawAmbientPedestrian(ctx, p.x, p.y, angle, ped);
    }

    // 3. Recreational cyclists on Labská stezka (guarded)
    if (this.cyclePath) {
      for (const c of this.cyclists) {
        const p = samplePolyline(this.cyclePath, c.dist);
        const angle = c.dir === 1 ? p.angle : p.angle + Math.PI;
        this.drawAmbientCyclist(ctx, p.x, p.y, angle, c.jersey, c.helmet);
      }
    }

    // 4. Historic red-and-cream M131 "Hurvínek" railcar (guarded)
    if (this.hasTrain && this.railPath) {
      const tp = samplePolyline(this.railPath, this.trainDist);
      const tAngle = this.trainDir === 1 ? tp.angle : tp.angle + Math.PI;
      this.drawHurvinek(ctx, tp.x, tp.y, tAngle);

      // Exhaust puffs
      for (const pf of this.trainPuffs) {
        const alpha = (1 - pf.age / pf.life) * 0.48;
        ctx.fillStyle = `rgba(248, 244, 232, ${alpha})`;
        ctx.beginPath();
        ctx.arc(pf.x, pf.y, 4 + pf.age * 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. Peacock Ferdinand in Zámecký park (guarded)
    if (this.hasPeacock) {
      this.drawPeacock(ctx, this.peacockPos.x, this.peacockPos.y);
    }
  }

  private drawVillageCar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    bodyColor: string,
    roofColor: string,
    headlightsOn: boolean
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Offset slightly to right lane so oncoming cars pass naturally
    ctx.translate(0, 5.5);

    // Warm headlight cones in afternoon / golden hour
    if (headlightsOn) {
      const beam = ctx.createLinearGradient(16, 0, 62, 0);
      beam.addColorStop(0, 'rgba(255, 240, 175, 0.45)');
      beam.addColorStop(1, 'rgba(255, 240, 175, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(15, -6);
      ctx.lineTo(62, -16);
      ctx.lineTo(62, 16);
      ctx.lineTo(15, 6);
      ctx.closePath();
      ctx.fill();
    }

    // Shadow
    ctx.fillStyle = 'rgba(32, 34, 26, 0.28)';
    roundRect(ctx, -16, -7, 34, 17, 5);
    ctx.fill();

    // Retro Škoda-like body silhouette
    ctx.fillStyle = bodyColor;
    roundRect(ctx, -17, -8.5, 34, 17, 5.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 32, 28, 0.48)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Windshield & rear glass
    ctx.fillStyle = '#384c5c';
    roundRect(ctx, -9, -6.5, 19, 13, 3.5);
    ctx.fill();

    // Pale retro roof panel
    ctx.fillStyle = roofColor;
    roundRect(ctx, -7, -5.8, 12.5, 11.6, 3);
    ctx.fill();

    // Round vintage headlights & tiny tail lights
    ctx.fillStyle = headlightsOn ? '#fff9c4' : '#f3f0e0';
    ctx.beginPath();
    ctx.arc(15.5, -5.2, 2, 0, Math.PI * 2);
    ctx.arc(15.5, 5.2, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d33b3b';
    ctx.fillRect(-17, -6.5, 2, 3.2);
    ctx.fillRect(-17, 3.3, 2, 3.2);
    ctx.restore();
  }

  private drawAmbientPedestrian(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    ped: AmbientPedestrian
  ) {
    const stride = Math.sin(this.time * 5.2 + ped.phase);
    const bob = Math.abs(stride) * 1.4;
    ctx.save();
    // Slight sidewalk offset
    const nx = -Math.sin(angle) * 6;
    const ny = Math.cos(angle) * 6;
    const px = x + nx;
    const py = y + ny;

    // Optional tiny animated dog on a leash!
    if (ped.hasDog) {
      const fx = Math.cos(angle);
      const fy = Math.sin(angle);
      const wag = Math.sin(this.time * 12 + ped.phase) * 2;
      const dx = px + fx * 15 - fy * 3;
      const dy = py + fy * 15 + fx * 3;

      // Leash line
      ctx.strokeStyle = '#7c4a1e';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(px + fx * 3, py - 8 - bob);
      ctx.quadraticCurveTo((px + dx) * 0.5, (py + dy) * 0.5 - 3, dx, dy - 3);
      ctx.stroke();

      // Tiny dog shadow + body + wagging tail
      ctx.fillStyle = 'rgba(34, 40, 26, 0.22)';
      ctx.beginPath();
      ctx.ellipse(dx + 1, dy + 3, 5.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(dx, dy - Math.abs(stride) * 1.2);
      ctx.rotate(angle);
      ctx.strokeStyle = '#a06834';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(-7, wag * 0.7);
      ctx.stroke();
      ctx.fillStyle = '#c98a4a';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.8, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(4.2, -1, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5a3518';
      ctx.beginPath();
      ctx.arc(6.2, -0.8, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Pedestrian shadow & mini top-down/2.5D villager silhouette
    ctx.translate(px, py);
    ctx.fillStyle = 'rgba(36, 42, 26, 0.24)';
    ctx.beginPath();
    ctx.ellipse(1.5, 4, 8, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f4754';
    ctx.fillRect(-4, -3 + stride * 2, 3.2, 7);
    ctx.fillRect(1, -3 - stride * 2, 3.2, 7);
    ctx.fillStyle = ped.shirt;
    roundRect(ctx, -6, -15 - bob, 12, 12, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(36, 28, 18, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f3cba6';
    ctx.beginPath();
    ctx.arc(0, -20 - bob, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ped.hair;
    ctx.beginPath();
    ctx.arc(0, -22 - bob, 5.2, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawAmbientCyclist(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    jersey: string,
    helmet: string
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    // Shadow
    ctx.fillStyle = 'rgba(42, 48, 28, 0.25)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheels
    ctx.strokeStyle = '#2d2f33';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(-4, 0);
    ctx.moveTo(4, 0);
    ctx.lineTo(11, 0);
    ctx.stroke();
    // Jersey torso
    ctx.fillStyle = jersey;
    roundRect(ctx, -6, -4.5, 11, 9, 3);
    ctx.fill();
    // Helmeted head
    ctx.fillStyle = helmet;
    ctx.beginPath();
    ctx.arc(4, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#40444a';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  private drawHurvinek(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Subtle warm headlight beam ahead
    const beam = ctx.createLinearGradient(34, 0, 96, 0);
    beam.addColorStop(0, 'rgba(255, 240, 170, 0.42)');
    beam.addColorStop(1, 'rgba(255, 240, 170, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(33, -5);
    ctx.lineTo(96, -24);
    ctx.lineTo(96, 24);
    ctx.lineTo(33, 5);
    ctx.closePath();
    ctx.fill();

    // Soft railcar shadow
    ctx.fillStyle = 'rgba(32, 30, 24, 0.34)';
    roundRect(ctx, -32, -8, 68, 22, 8);
    ctx.fill();

    // Iconic M131 crimson lower body
    ctx.fillStyle = '#a82d26';
    roundRect(ctx, -34, -12, 68, 24, 7);
    ctx.fill();
    ctx.strokeStyle = '#5c1814';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Warm cream upper band
    ctx.fillStyle = '#f2e6c8';
    roundRect(ctx, -30, -9, 60, 18, 5);
    ctx.fill();

    // Vintage rounded silver-gray roof
    ctx.fillStyle = '#b4b2a8';
    roundRect(ctx, -26, -7, 52, 14, 5);
    ctx.fill();
    ctx.strokeStyle = '#75736c';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Roof vents & exhaust stack
    ctx.fillStyle = '#5f5e58';
    ctx.beginPath();
    ctx.arc(-10, 0, 2.5, 0, Math.PI * 2);
    ctx.arc(8, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Warm brass headlight dot
    ctx.fillStyle = '#fff5b8';
    ctx.beginPath();
    ctx.arc(32, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Tiny golden "M131" roof badge when upright
    ctx.fillStyle = '#7a1f1a';
    ctx.font = '800 6px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('M131', 0, 0.5);

    ctx.restore();
  }

  private drawPeacock(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.save();
    ctx.translate(x, y);
    const bob = Math.sin(this.time * 5.2) * 1.1;

    // Ground shadow
    ctx.fillStyle = 'rgba(38, 48, 28, 0.24)';
    ctx.beginPath();
    ctx.ellipse(2, 6, 10 + this.peacockFan * 6, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iridescent tail fan!
    ctx.save();
    ctx.scale(this.peacockDir, 1);
    const spread = 0.5 + this.peacockFan * 1.15;
    const rays = 7;
    for (let i = 0; i < rays; i++) {
      const a = Math.PI + ((i / (rays - 1)) - 0.5) * spread * 1.3;
      const len = 12 + this.peacockFan * 10;
      const tx = -4 + Math.cos(a) * len;
      const ty = -2 + Math.sin(a) * len + bob * 0.6;
      ctx.strokeStyle = i % 2 === 0 ? '#1b8c7c' : '#2aa68a';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-2, 0);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Golden-blue eye spot
      ctx.fillStyle = '#f2c94c';
      ctx.beginPath();
      ctx.arc(tx, ty, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#184290';
      ctx.beginPath();
      ctx.arc(tx, ty, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Royal blue body & neck
    ctx.fillStyle = '#1954a6';
    ctx.beginPath();
    ctx.ellipse(1, 0 + bob, 6.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(6.5, -5.5 + bob, 3.3, 0, Math.PI * 2);
    ctx.fill();
    // Tiny beak & crest
    ctx.fillStyle = '#e5a93c';
    ctx.beginPath();
    ctx.moveTo(9, -5.5 + bob);
    ctx.lineTo(13, -4.5 + bob);
    ctx.lineTo(9, -3.5 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1954a6';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(6, -8.5 + bob);
    ctx.lineTo(4.5, -12 + bob);
    ctx.moveTo(6.5, -8.5 + bob);
    ctx.lineTo(7, -12.5 + bob);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  public drawRipplesAndPollen(ctx: CanvasRenderingContext2D) {
    // Expanding golden bell ripples
    for (const r of this.ripples) {
      ctx.save();
      ctx.strokeStyle = `rgba(242, 190, 52, ${r.alpha * 0.85})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 246, 200, ${r.alpha * 0.65})`;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(2, r.radius - 10), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Tiny rising musical note near inner expansion
      if (r.radius < 120) {
        ctx.fillStyle = `rgba(180, 114, 18, ${r.alpha})`;
        ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('♪', r.x + r.radius * 0.48, r.y - 22 - r.radius * 0.25);
        ctx.fillText('♫', r.x - r.radius * 0.42, r.y - 16 - r.radius * 0.2);
      }
      ctx.restore();
    }

    // Drifting sunlit dandelion / pollen specks
    ctx.save();
    for (const s of this.pollen) {
      const a = 0.28 + 0.2 * Math.sin(this.time * 2 + s.phase);
      ctx.fillStyle = `rgba(255, 252, 232, ${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  public drawBubbles(ctx: CanvasRenderingContext2D, npcPositions: Partial<Record<NpcId, Vec2>>) {
    for (const [npcId, b] of this.bubbles) {
      const pos = npcPositions[npcId];
      if (!pos) continue;
      const fadeIn = Math.min(1, b.timer / 0.18);
      const fadeOut = Math.min(1, (b.duration - b.timer) / 0.45);
      const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
      drawBubble(ctx, pos.x, pos.y - 48, b.text, alpha);
    }
    for (const [idx, b] of this.pedBubbles) {
      const ped = this.pedestrians[idx];
      if (!ped) continue;
      const pp = samplePolyline(ped.path, ped.dist);
      const fadeIn = Math.min(1, b.timer / 0.18);
      const fadeOut = Math.min(1, (b.duration - b.timer) / 0.45);
      const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
      drawBubble(ctx, pp.x, pp.y - 36, b.text, alpha);
    }
  }
}

export function drawBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  const maxW = 210;
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);

  let boxW = 0;
  for (const ln of lines) {
    boxW = Math.max(boxW, ctx.measureText(ln).width);
  }
  boxW += 22;
  const lineH = 16;
  const boxH = lines.length * lineH + 12;
  const left = x - boxW / 2;
  const top = y - boxH;

  // Shadow
  ctx.fillStyle = 'rgba(42, 34, 22, 0.2)';
  roundRect(ctx, left + 2, top + 3, boxW, boxH, 10);
  ctx.fill();

  // Warm cream parchment bubble
  ctx.fillStyle = '#fffaf0';
  roundRect(ctx, left, top, boxW, boxH, 10);
  ctx.fill();
  ctx.strokeStyle = '#9c6e3b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Tail triangle
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  ctx.moveTo(x - 6, top + boxH - 1);
  ctx.lineTo(x, top + boxH + 8);
  ctx.lineTo(x + 6, top + boxH - 1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#9c6e3b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 6, top + boxH);
  ctx.lineTo(x, top + boxH + 8);
  ctx.lineTo(x + 6, top + boxH);
  ctx.stroke();

  // Text
  ctx.fillStyle = '#2d2418';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  lines.forEach((ln, i) => {
    ctx.fillText(ln, x, top + 7 + i * lineH);
  });
  ctx.restore();
}

export function drawClickTarget(ctx: CanvasRenderingContext2D, pos: Vec2, time: number) {
  ctx.save();
  const pulse = (time * 1.8) % 1;
  ctx.strokeStyle = `rgba(218, 128, 36, ${(1 - pulse) * 0.85})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(pos.x, pos.y, 8 + pulse * 18, 5 + pulse * 11, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(245, 198, 66, 0.85)';
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawCollectible(
  ctx: CanvasRenderingContext2D,
  c: CollectibleDef,
  time: number,
  isHighlighted: boolean,
  overridePos?: Vec2
) {
  ctx.save();
  const pos = overridePos ?? c.pos;
  const bob = Math.sin(time * 3.4 + pos.x) * 4;
  const x = pos.x;
  const y = pos.y;

  // Ground golden halo
  const haloR = 19 + Math.sin(time * 4) * 3;
  const halo = ctx.createRadialGradient(x, y + 6, 2, x, y + 6, haloR);
  halo.addColorStop(0, isHighlighted ? 'rgba(255, 224, 96, 0.72)' : 'rgba(255, 214, 72, 0.48)');
  halo.addColorStop(1, 'rgba(255, 214, 72, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.ellipse(x, y + 6, haloR, haloR * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isHighlighted) {
    ctx.strokeStyle = '#f5b82e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 22, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Painted medallion badge
  ctx.fillStyle = '#fff9e6';
  ctx.beginPath();
  ctx.arc(x, y - 6 + bob, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d48f1e';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Icon glyph
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(c.icon, x, y - 5 + bob);

  // Twinkling sparkle stars
  for (let i = 0; i < 2; i++) {
    const a = time * 2.2 + i * Math.PI;
    const sx = x + Math.cos(a) * 16;
    const sy = y - 10 + bob + Math.sin(a * 1.3) * 8;
    const s = 2.5 + Math.sin(time * 6 + i * 2) * 1.5;
    ctx.fillStyle = '#fffbe0';
    ctx.beginPath();
    ctx.moveTo(sx, sy - s);
    ctx.lineTo(sx + s * 0.35, sy - s * 0.35);
    ctx.lineTo(sx + s, sy);
    ctx.lineTo(sx + s * 0.35, sy + s * 0.35);
    ctx.lineTo(sx, sy + s);
    ctx.lineTo(sx - s * 0.35, sy + s * 0.35);
    ctx.lineTo(sx - s, sy);
    ctx.lineTo(sx - s * 0.35, sy - s * 0.35);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Compute crisp quest marker status above an NPC
export function getNpcQuestBadge(
  npcId: NpcId,
  quests: Record<QuestId, QuestRuntimeState>,
  questGivers: Record<QuestId, NpcId>
): QuestStatus | null {
  let hasReady = false;
  let hasAvailable = false;
  let hasActive = false;
  let hasCompleted = false;

  for (const qId of Object.keys(quests) as QuestId[]) {
    if (questGivers[qId] !== npcId) continue;
    const st = quests[qId].status;
    if (st === 'ready') hasReady = true;
    else if (st === 'available') hasAvailable = true;
    else if (st === 'active') hasActive = true;
    else if (st === 'completed') hasCompleted = true;
  }

  if (hasReady) return 'ready';
  if (hasAvailable) return 'available';
  if (hasActive) return 'active';
  if (hasCompleted) return 'completed';
  return null;
}

export function drawNpc(
  ctx: CanvasRenderingContext2D,
  npc: NpcDef,
  pos: Vec2,
  time: number,
  badge: QuestStatus | null,
  showName: boolean,
  isHighlighted: boolean
) {
  ctx.save();
  ctx.translate(pos.x, pos.y);
  const bob = Math.sin(time * 2.8 + pos.x * 0.05) * 1.4;

  // Interactive highlight ring on ground
  if (isHighlighted) {
    ctx.strokeStyle = 'rgba(232, 166, 36, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 6, 22, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(38, 42, 26, 0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 6, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  ctx.fillStyle = '#3d4554';
  roundRect(ctx, -6.5, -5, 5, 11, 2);
  ctx.fill();
  roundRect(ctx, 1.5, -5, 5, 11, 2);
  ctx.fill();

  // Torso / shirt
  ctx.fillStyle = npc.shirtColor;
  roundRect(ctx, -9.5, -21 + bob, 19, 17, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40, 32, 22, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Role-specific tiny details so every villager pops!
  if (npc.id === 'pepa') {
    // Sailor stripes
    ctx.fillStyle = '#f8f6f0';
    ctx.fillRect(-8, -16 + bob, 16, 2.5);
    ctx.fillRect(-8, -11 + bob, 16, 2.5);
  } else if (npc.id === 'babicka' || npc.id === 'jaroslav' || npc.id === 'zdena') {
    // Apron
    ctx.fillStyle = npc.id === 'zdena' ? '#2472c8' : '#f8f4e8';
    roundRect(ctx, -6.5, -13 + bob, 13, 9, 2);
    ctx.fill();
  } else if (npc.id === 'hana') {
    // Kastelán Miloš: tailored tweed/dark-brown jacket, cream collar & burgundy bow-tie
    ctx.fillStyle = '#4e3629';
    roundRect(ctx, -9.5, -21 + bob, 19, 17, 4.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 24, 18, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Subtle tweed vertical lapel shading
    ctx.fillStyle = 'rgba(255, 245, 224, 0.08)';
    ctx.fillRect(-7.5, -20 + bob, 1.4, 14);
    ctx.fillRect(6.1, -20 + bob, 1.4, 14);
    // Cream shirt collar V-neck
    ctx.fillStyle = '#f8f1e0';
    ctx.beginPath();
    ctx.moveTo(-4.8, -20.5 + bob);
    ctx.lineTo(0, -11 + bob);
    ctx.lineTo(4.8, -20.5 + bob);
    ctx.closePath();
    ctx.fill();
    // Tailored lapels
    ctx.strokeStyle = '#312018';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-4.8, -20.5 + bob);
    ctx.lineTo(-1.2, -13 + bob);
    ctx.moveTo(4.8, -20.5 + bob);
    ctx.lineTo(1.2, -13 + bob);
    ctx.stroke();
    // Subtle burgundy bow-tie / scarf knot
    ctx.fillStyle = '#881337';
    ctx.beginPath();
    ctx.moveTo(0, -18.2 + bob);
    ctx.lineTo(-3.4, -19.6 + bob);
    ctx.lineTo(-3.4, -16.8 + bob);
    ctx.closePath();
    ctx.moveTo(0, -18.2 + bob);
    ctx.lineTo(3.4, -19.6 + bob);
    ctx.lineTo(3.4, -16.8 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6b0f2a';
    ctx.beginPath();
    ctx.arc(0, -18.2 + bob, 1.1, 0, Math.PI * 2);
    ctx.fill();
    // Brass buttons
    ctx.fillStyle = '#e7b844';
    ctx.beginPath();
    ctx.arc(0, -10.2 + bob, 1.05, 0, Math.PI * 2);
    ctx.arc(0, -6.8 + bob, 1.05, 0, Math.PI * 2);
    ctx.fill();
  } else if (npc.id === 'mirek') {
    // Jiskra tracksuit stripe
    ctx.fillStyle = '#f8f6f0';
    ctx.fillRect(-2, -20 + bob, 4, 15);
  } else if (npc.id === 'karel') {
    // Blue caretaker overalls bib, straps & brass buttons
    ctx.fillStyle = '#1e40af';
    roundRect(ctx, -7, -14 + bob, 14, 10, 2);
    ctx.fill();
    ctx.fillRect(-6, -20 + bob, 3, 7);
    ctx.fillRect(3, -20 + bob, 3, 7);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(-4.5, -14 + bob, 1.1, 0, Math.PI * 2);
    ctx.arc(4.5, -14 + bob, 1.1, 0, Math.PI * 2);
    ctx.fill();
    // Pocket tool handle peek
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(1, -11 + bob, 2.2, 4);
  } else if (npc.id === 'jarka') {
    // Crisp white kitchen apron & warm collar trim
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, -7.5, -15 + bob, 15, 11, 2);
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.strokeRect(-7.5, -15 + bob, 15, 11);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-5, -19 + bob, 10, 2);
  } else if (npc.id === 'jana') {
    // Warm teal cardigan over cream collar & gold brooch button
    ctx.fillStyle = '#fdf6e7';
    ctx.beginPath();
    ctx.moveTo(-4.5, -20.5 + bob);
    ctx.lineTo(0, -11.5 + bob);
    ctx.lineTo(4.5, -20.5 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(0, -15 + bob, 1.3, 0, Math.PI * 2);
    ctx.fill();
    // Small green notebook/chalkboard held in hand + tiny chalk stick
    ctx.fillStyle = '#14532d';
    ctx.fillRect(6.5, -15 + bob, 6.5, 8.5);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(6.5, -15 + bob, 6.5, 8.5);
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(-10.8, -13 + bob, 2.2, 4.5);
  } else if (npc.id === 'lucka') {
    // Cheerful coral/red teacher cardigan over cream blouse
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath();
    ctx.moveTo(-4, -20 + bob);
    ctx.lineTo(0, -10 + bob);
    ctx.lineTo(4, -20 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, -13 + bob, 1.2, 0, Math.PI * 2);
    ctx.arc(0, -8.5 + bob, 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (npc.id === 'patrik') {
    // In-line skating sporty white stripe & bright stopwatch lanyard
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-8, -14 + bob, 16, 2.5);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, -12 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (npc.id === 'bozena' || npc.id === 'vera') {
    // Cozy folk/innkeeper apron
    ctx.fillStyle = npc.id === 'vera' ? '#fef3c7' : '#f8f4e8';
    roundRect(ctx, -6.5, -13 + bob, 13, 9, 2);
    ctx.fill();
  } else if (npc.id === 'ondrej' || npc.id === 'klara') {
    // Outdoor scarf / tourist strap
    ctx.fillStyle = npc.id === 'klara' ? '#fde047' : '#e5e7eb';
    ctx.fillRect(-7, -20 + bob, 14, 3);
  } else if (npc.id === 'dalibor') {
    // Railway halt uniform stripe
    ctx.fillStyle = '#f8f6f0';
    ctx.fillRect(-2, -20 + bob, 4, 15);
  }

  // Head
  ctx.fillStyle = '#f3cba6';
  ctx.beginPath();
  ctx.arc(0, -28 + bob, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(72, 48, 30, 0.4)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Hair cap
  ctx.fillStyle = npc.hairColor;
  ctx.beginPath();
  ctx.arc(0, -30.5 + bob, 8.2, Math.PI, Math.PI * 2);
  ctx.fill();
  if (npc.id === 'hana') {
    // Kastelán Miloš: neat short side-parted hair with clean temples
    ctx.fillStyle = npc.hairColor;
    ctx.beginPath();
    ctx.arc(0, -31.2 + bob, 8.4, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();
    ctx.fillRect(-8.1, -31.2 + bob, 2.2, 4.2);
    ctx.fillRect(5.9, -31.2 + bob, 2.2, 4.2);
    // Subtle silver temple highlights
    ctx.fillStyle = '#a1a1aa';
    ctx.fillRect(-7.8, -28.8 + bob, 1.4, 2.2);
    ctx.fillRect(6.4, -28.8 + bob, 1.4, 2.2);
    // Crisp side part
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-2.8, -36.5 + bob);
    ctx.lineTo(-1.2, -31.5 + bob);
    ctx.stroke();
  }
  if (npc.id === 'jana') {
    // Soft teacher side bun hair silhouette
    ctx.fillStyle = npc.hairColor;
    ctx.beginPath();
    ctx.arc(7.8, -28 + bob, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-6.8, -27.5 + bob, 2.4, 4.5, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  if (npc.id === 'lucka') {
    // Cheerful teacher side ponytail & matching coral hair ribbon bow!
    ctx.fillStyle = npc.hairColor;
    ctx.beginPath();
    ctx.ellipse(-8.5, -26 + bob, 3.4, 5.2, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(-6, -34 + bob);
    ctx.lineTo(-10, -37 + bob);
    ctx.lineTo(-10, -31 + bob);
    ctx.closePath();
    ctx.moveTo(-6, -34 + bob);
    ctx.lineTo(-2, -37 + bob);
    ctx.lineTo(-2, -31 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(-6, -34 + bob, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hat (station master Franta, ferryman Pepa, caretaker Karel, chef Jarka, scout Tomáš, etc.)
  if (npc.hatColor) {
    if (npc.id === 'jarka') {
      // Tall puffy white chef hat (toque)
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, -7.5, -39.5 + bob, 15, 7, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-4.2, -40 + bob, 4.4, 0, Math.PI * 2);
      ctx.arc(0, -42 + bob, 4.8, 0, Math.PI * 2);
      ctx.arc(4.2, -40 + bob, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-7.5, -39.5 + bob, 15, 7);
    } else {
      ctx.fillStyle = npc.hatColor;
      roundRect(ctx, -9.5, -36.5 + bob, 19, 5.5, 2.5);
      ctx.fill();
      if (npc.id === 'franta') {
        // Iconic red ČD/ČSD stationmaster cap band
        ctx.fillStyle = '#c8342d';
        ctx.fillRect(-8, -32.5 + bob, 16, 2);
      } else if (npc.id === 'karel') {
        // Navy caretaker visor cap brim
        ctx.fillStyle = '#0f172a';
        roundRect(ctx, -1, -33 + bob, 11, 2.8, 1.4);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(30, 28, 24, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-8, -36.5 + bob, 16, 5);
    }
  }

  // Eyes & warm smile
  ctx.fillStyle = '#2d2418';
  ctx.beginPath();
  ctx.arc(-2.8, -27.5 + bob, 1.2, 0, Math.PI * 2);
  ctx.arc(2.8, -27.5 + bob, 1.2, 0, Math.PI * 2);
  ctx.fill();
  if (npc.id === 'jana') {
    // Subtle round gold-rimmed reading glasses hint
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(-2.8, -27.5 + bob, 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(2.8, -27.5 + bob, 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.3, -27.5 + bob);
    ctx.lineTo(0.3, -27.5 + bob);
    ctx.stroke();
  }

  // Floating crisp Quest indicator above NPC
  if (badge === 'available' || badge === 'ready' || badge === 'active' || badge === 'completed') {
    const qBob = Math.sin(time * 4.5 + pos.y) * 3;
    const by = -50 + qBob;
    if (badge === 'available') {
      ctx.fillStyle = '#f5b82e';
      ctx.beginPath();
      ctx.arc(0, by, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7c4c0a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fffdf4';
      ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, by + 0.5);
    } else if (badge === 'ready') {
      ctx.fillStyle = '#1f8ea8';
      ctx.beginPath();
      ctx.arc(0, by, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0d4454';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, by + 0.5);
    } else if (badge === 'active') {
      ctx.fillStyle = 'rgba(245, 224, 168, 0.92)';
      ctx.beginPath();
      ctx.arc(0, by, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9c7824';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#6c5210';
      ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('…', 0, by - 1);
    } else if (badge === 'completed') {
      ctx.fillStyle = '#3c9658';
      ctx.beginPath();
      ctx.arc(0, by, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1d522e';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', 0, by + 0.5);
    }
  }

  // Name pill when player is close
  if (showName) {
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    const nw = ctx.measureText(npc.name).width + 14;
    const ny = 22;
    ctx.fillStyle = 'rgba(255, 250, 236, 0.94)';
    roundRect(ctx, -nw / 2, ny - 9, nw, 18, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 96, 52, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#2d2418';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(npc.name, 0, ny + 0.5);
  }
  ctx.restore();
}

export function getLiveEventDrawPos(event: LiveEventState, time: number): Vec2 {
  if (event.kind === 'runaway_peacock') {
    return {
      x: event.pos.x + Math.sin(time * 2.1) * 18,
      y: event.pos.y + Math.cos(time * 3.1) * 9,
    };
  }
  return event.pos;
}

export function drawLiveEvent(ctx: CanvasRenderingContext2D, event: LiveEventState, time: number) {
  const ep = getLiveEventDrawPos(event, time);
  const pulse = 0.5 + 0.5 * Math.sin(time * 4.5);
  const bob = Math.sin(time * 3.8) * 4.5;

  ctx.save();
  ctx.translate(ep.x, ep.y);

  // Pulsing golden beacon ring
  const ringR = 26 + pulse * 16;
  ctx.strokeStyle = `rgba(250, 204, 21, ${0.85 - pulse * 0.4})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 6, ringR, ringR * 0.62, 0, 0, Math.PI * 2);
  ctx.stroke();

  const glow = ctx.createRadialGradient(0, -6, 3, 0, -6, 34 + pulse * 8);
  glow.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
  glow.addColorStop(1, 'rgba(250, 204, 21, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -6, 34 + pulse * 8, 0, Math.PI * 2);
  ctx.fill();

  // Ground shadow
  ctx.fillStyle = 'rgba(42, 30, 12, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 7, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Special playful balloon string animation
  if (event.kind === 'lost_balloon') {
    const sway = Math.sin(time * 2.8) * 5;
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.quadraticCurveTo(sway * 0.6, -12, sway, -24 + bob);
    ctx.stroke();
    ctx.fillStyle = '#fff9e6';
    ctx.beginPath();
    ctx.arc(sway, -28 + bob, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(event.icon, sway, -27 + bob);
  } else {
    // Medallion badge with bobbing icon
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(0, -10 + bob, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(event.icon, 0, -9 + bob);
  }

  // Sparkle satellites
  for (let i = 0; i < 3; i++) {
    const ang = time * 2.6 + (i * Math.PI * 2) / 3;
    const sx = Math.cos(ang) * 23;
    const sy = -12 + bob + Math.sin(ang) * 12;
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Compact reward badge label
  const tag = `${event.title} · +${event.rewardCoins} Kč`;
  ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
  const tw = ctx.measureText(tag).width + 14;
  ctx.fillStyle = 'rgba(42, 26, 8, 0.88)';
  roundRect(ctx, -tw / 2, 16, tw, 18, 9);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, 0, 25.5);
  ctx.restore();
}

export function drawBreadcrumbArrow(
  ctx: CanvasRenderingContext2D,
  playerPos: Vec2,
  targetPos: Vec2,
  time: number,
  isEvent: boolean
) {
  const dx = targetPos.x - playerPos.x;
  const dy = targetPos.y - playerPos.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 95) return;

  const angle = Math.atan2(dy, dx);
  const pulse = Math.sin(time * 5.2) * 3.5;
  const orbitR = 52 + pulse;
  const ax = playerPos.x + Math.cos(angle) * orbitR;
  const ay = playerPos.y - 10 + Math.sin(angle) * orbitR;

  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);

  // Soft golden halo
  ctx.fillStyle = isEvent ? 'rgba(250, 204, 21, 0.34)' : 'rgba(253, 224, 71, 0.24)';
  ctx.beginPath();
  ctx.arc(0, 0, isEvent ? 12 : 10, 0, Math.PI * 2);
  ctx.fill();

  // Crisp glowing chevron arrow
  ctx.fillStyle = isEvent ? '#facc15' : '#fef08a';
  ctx.strokeStyle = isEvent ? '#92400e' : '#854d0e';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-5, -6.5);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-5, 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  hero: HeroDef,
  pos: Vec2,
  dir: Vec2,
  moving: boolean,
  onBike: boolean,
  time: number,
  boosting = false,
  cosmetics?: PlayerCosmetics
) {
  ctx.save();
  ctx.translate(pos.x, pos.y);
  const facingRight = dir.x >= -0.05;
  const hat = cosmetics?.hat ?? 'none';
  const glasses = Boolean(cosmetics?.glasses);

  // Lively squash-and-stretch bounce when walking / boosting!
  const freq = boosting ? 19 : onBike ? 14 : 12;
  const bounceWave = moving ? Math.sin(time * freq) : 0;
  const stretchAmp = boosting ? 0.085 : moving ? 0.045 : 0.014;
  const sx = 1 - bounceWave * stretchAmp;
  const sy = 1 + bounceWave * stretchAmp;
  ctx.scale(sx, sy);

  const drawHatAndGlasses = (
    hx: number,
    hy: number,
    eyeXLeft: number,
    eyeXRight: number,
    eyeY: number,
    singleSideView: boolean
  ) => {
    if (glasses) {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.1;
      if (singleSideView) {
        roundRect(ctx, eyeXRight - 2.6, eyeY - 2, 5.2, 3.6, 1.2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(eyeXRight - 2.6, eyeY - 0.6);
        ctx.lineTo(hx - 4, eyeY - 1.2);
        ctx.stroke();
      } else {
        roundRect(ctx, eyeXLeft - 2.4, eyeY - 1.8, 4.8, 3.5, 1.1);
        ctx.fill();
        ctx.stroke();
        roundRect(ctx, eyeXRight - 2.4, eyeY - 1.8, 4.8, 3.5, 1.1);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(eyeXLeft + 2.4, eyeY - 0.5);
        ctx.lineTo(eyeXRight - 2.4, eyeY - 0.5);
        ctx.stroke();
      }
      // Subtle lens glint
      ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
      ctx.fillRect(eyeXRight - 1.4, eyeY - 1.1, 1.8, 1.1);
    }

    if (hat === 'cap') {
      // Blue-and-gold baseball cap!
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(hx, hy - 3, 8.7, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // Gold visor brim facing right (bike view flips via parent scale)
      const brimDir = singleSideView ? 1 : facingRight ? 1 : -1;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(hx + brimDir * 5.8, hy - 3.2, 6.2, 2.3, brimDir * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Golden emblem dot
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(hx + brimDir * 2.5, hy - 7.5, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (hat === 'crown') {
      // Cheerful daisy / marigold flower crown!
      ctx.strokeStyle = '#4d7c0f';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(hx, hy - 4.2, 8.8, 2.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      const blooms = [-6.5, -2.2, 2.2, 6.5];
      blooms.forEach((bx, idx) => {
        const by = hy - 5.2 - (idx === 1 || idx === 2 ? 1.4 : 0);
        const isMarigold = idx % 2 === 1;
        ctx.fillStyle = isMarigold ? '#f59e0b' : '#ffffff';
        ctx.beginPath();
        ctx.arc(hx + bx, by, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isMarigold ? '#fef08a' : '#facc15';
        ctx.beginPath();
        ctx.arc(hx + bx, by, 1.1, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  };

  if (onBike) {
    // Detailed Czech touring bicycle mode!
    const pedal = moving ? Math.sin(time * (boosting ? 20 : 14)) * 3 : 0;
    const bob = moving ? Math.abs(Math.sin(time * (boosting ? 20 : 14))) * 1.6 : 0;

    // Ground shadow
    ctx.fillStyle = 'rgba(34, 42, 24, 0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 8, 22, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    if (!facingRight) ctx.scale(-1, 1);
    const lean = boosting ? 0.14 : moving ? 0.08 : 0;
    ctx.rotate(lean);

    // Spinning spoked wheels
    const wheelAngle = moving ? time * (boosting ? 22 : 14) : 0;
    for (const wx of [-13, 13]) {
      ctx.fillStyle = '#2d2f33';
      ctx.beginPath();
      ctx.arc(wx, 2, 8.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#2a2d32';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      // Cream sidewall
      ctx.strokeStyle = '#eae2cc';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(wx, 2, 6.2, 0, Math.PI * 2);
      ctx.stroke();
      // Rotating spokes
      ctx.strokeStyle = 'rgba(190, 194, 198, 0.85)';
      ctx.lineWidth = 1;
      for (let s = 0; s < 4; s++) {
        const a = wheelAngle + s * (Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(wx + Math.cos(a) * 6, 2 + Math.sin(a) * 6);
        ctx.lineTo(wx - Math.cos(a) * 6, 2 - Math.sin(a) * 6);
        ctx.stroke();
      }
    }

    // Painted vintage frame
    ctx.strokeStyle = hero.accentColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-13, 2);
    ctx.lineTo(-2, 2);
    ctx.lineTo(9, -8);
    ctx.lineTo(-6, -8);
    ctx.closePath();
    ctx.moveTo(13, 2);
    ctx.lineTo(8, -13);
    ctx.stroke();

    // Handlebars + tiny chrome bell + headlight
    ctx.strokeStyle = '#6c727a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(5, -13);
    ctx.lineTo(12, -13);
    ctx.stroke();
    ctx.fillStyle = '#e8c448';
    ctx.beginPath();
    ctx.arc(8, -15, 2, 0, Math.PI * 2);
    ctx.fill();

    // Rider backpack
    ctx.fillStyle = hero.backpackColor;
    roundRect(ctx, -14, -25 - bob, 8, 12, 3);
    ctx.fill();

    // Pedaling leg
    ctx.strokeStyle = hero.pantsColor;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-4, -10 - bob);
    ctx.lineTo(0, -2 + pedal);
    ctx.stroke();

    // Leaning torso
    ctx.fillStyle = hero.shirtColor;
    roundRect(ctx, -9, -27 - bob, 14, 17, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(38, 30, 20, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Arm reaching handlebars
    ctx.strokeStyle = hero.shirtColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(1, -22 - bob);
    ctx.lineTo(10, -13);
    ctx.stroke();

    // Head & hair
    ctx.fillStyle = '#f3cba6';
    ctx.beginPath();
    ctx.arc(1, -35 - bob, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(62, 42, 26, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = hero.hairColor;
    ctx.beginPath();
    ctx.arc(0, -37.5 - bob, 8, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();

    // Expressive eye
    ctx.fillStyle = '#2d2418';
    ctx.beginPath();
    ctx.arc(4.8, -34.5 - bob, 1.3, 0, Math.PI * 2);
    ctx.fill();

    drawHatAndGlasses(1, -35 - bob, 4.8, 4.8, -34.5 - bob, true);
    ctx.restore();
  } else {
    // Animated walking hero with backpack
    const stride = moving ? Math.sin(time * (boosting ? 18 : 12)) : 0;
    const bob = moving ? Math.abs(Math.sin(time * (boosting ? 18 : 12))) * (boosting ? 3.2 : 2.4) : Math.sin(time * 3) * 0.8;

    // Ground shadow
    ctx.fillStyle = 'rgba(34, 42, 24, 0.3)';
    ctx.beginPath();
    ctx.ellipse(2, 6, 13, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Backpack peeking behind torso
    const packOffset = facingRight ? -7 : 7;
    ctx.fillStyle = hero.backpackColor;
    roundRect(ctx, packOffset - 5, -21 - bob, 10, 14, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(36, 28, 18, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Stepping legs
    ctx.fillStyle = hero.pantsColor;
    roundRect(ctx, -6.5, -6 + stride * 4, 5.2, 11.5, 2);
    ctx.fill();
    roundRect(ctx, 1.5, -6 - stride * 4, 5.2, 11.5, 2);
    ctx.fill();

    // Torso shirt
    ctx.fillStyle = hero.shirtColor;
    roundRect(ctx, -9.5, -22 - bob, 19, 17.5, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(36, 28, 18, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Subtle hero accent scarf/stripe
    ctx.fillStyle = hero.accentColor;
    ctx.fillRect(-7, -21 - bob, 14, 3.5);

    // Head
    ctx.fillStyle = '#f3cba6';
    ctx.beginPath();
    ctx.arc(0, -30 - bob, 8.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(66, 44, 28, 0.4)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Hair
    ctx.fillStyle = hero.hairColor;
    ctx.beginPath();
    ctx.arc(0, -32.5 - bob, 8.6, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    if (hero.id === 'tereza') {
      // Cute side ponytail fluttering gently
      ctx.beginPath();
      ctx.ellipse(facingRight ? -9 : 9, -28 - bob, 4, 6.5, facingRight ? 0.3 : -0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eyes following facing direction
    const eyeShift = Math.max(-2.2, Math.min(2.2, dir.x * 2.2));
    ctx.fillStyle = '#2d2418';
    ctx.beginPath();
    ctx.arc(-2.8 + eyeShift, -29.5 - bob, 1.3, 0, Math.PI * 2);
    ctx.arc(2.8 + eyeShift, -29.5 - bob, 1.3, 0, Math.PI * 2);
    ctx.fill();

    drawHatAndGlasses(0, -30 - bob, -2.8 + eyeShift, 2.8 + eyeShift, -29.5 - bob, false);
  }

  ctx.restore();
}
