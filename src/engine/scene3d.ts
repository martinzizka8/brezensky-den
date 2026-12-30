import * as THREE from 'three';
import {
  CollectibleId,
  HeroDef,
  HeroId,
  LandmarkId,
  MapRoad,
  NpcId,
  TimeOfDay,
  Vec2,
  WorldMapData,
} from '../types/game';
import { COLLECTIBLES, HEROES, NPCS } from '../data/worldContent';

// ---------------------------------------------------------------------------
// Geometry & Math Helpers (strict TS, zero external util imports)
// ---------------------------------------------------------------------------

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerpLineY(pts: Vec2[], x: number): number {
  if (pts.length === 0) return 300;
  if (x <= pts[0].x) return pts[0].y;
  if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].y;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (x >= a.x && x <= b.x) {
      const span = b.x - a.x || 1;
      return a.y + ((b.y - a.y) * (x - a.x)) / span;
    }
  }
  return pts[pts.length - 1].y;
}

export function getRealLabeShoreY(mapData: WorldMapData, x: number): number {
  if (mapData.labeSouthBank && mapData.labeSouthBank.length >= 2) {
    return lerpLineY(mapData.labeSouthBank, x);
  }
  const poly = mapData.labeRiverPolygon;
  if (poly && poly.length >= 4) {
    const south = [...poly].filter((p) => p.y > 40).sort((a, b) => a.x - b.x);
    if (south.length >= 2) return lerpLineY(south, x);
  }
  return 240;
}

export function getRealLabeNorthY(mapData: WorldMapData, x: number): number {
  if (mapData.labeNorthBank && mapData.labeNorthBank.length >= 2) {
    return lerpLineY(mapData.labeNorthBank, x);
  }
  return getRealLabeShoreY(mapData, x) - 280;
}

export function getTerrainY(mapData: WorldMapData, x: number, z: number): number {
  // Exact diagonal Labe river channel carved slightly below water (water at -1.2)
  const southY = getRealLabeShoreY(mapData, x);
  const northY = getRealLabeNorthY(mapData, x);

  if (z < southY && z > northY) {
    const dSouth = southY - z;
    const dNorth = z - northY;
    const dEdge = Math.min(dSouth, dNorth);
    const t = clamp(dEdge / 26, 0, 1);
    return -2.2 * (t * t * (3 - 2 * t));
  }

  // Gentle rise north of Labe (České středohoří foothills on the Povrly bank)
  if (z <= northY) {
    const d = northY - z;
    if (d < 36) return 0;
    const rise = Math.min(48, (d - 36) * 0.065);
    const undul =
      (Math.sin(x * 0.0045) * 4.5 + Math.cos(z * 0.0052 + x * 0.0021) * 4) *
      clamp((d - 36) / 220, 0, 1);
    return rise + Math.max(0, undul);
  }

  // Keep village valley completely flat (y = 0) across all streets, landmarks & pitch
  if (z > 2020 && x > 0 && x < mapData.width) {
    // Gentle slope toward southern Zámecký park & Zámecký vrch corner
    const t = clamp((z - 2020) / (mapData.height - 2020), 0, 1);
    const smooth = t * t * (3 - 2 * t);
    // Keep peacock zone very gentle (0..3) and corners slightly higher (0..18)
    const eastFactor = clamp((x - 750) / 1400, 0.25, 1);
    return smooth * 18 * eastFactor;
  }

  return 0;
}

// Lightweight typed-array BufferGeometry merger (supports position, normal, optional color)
function mergeGeometries(geos: THREE.BufferGeometry[], includeColor: boolean): THREE.BufferGeometry {
  let totalVerts = 0;
  const normalized: THREE.BufferGeometry[] = [];

  for (const raw of geos) {
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute('position');
    if (pos && pos.count > 0) {
      totalVerts += pos.count;
      normalized.push(g);
    }
    if (raw.index) {
      raw.dispose();
    }
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = includeColor ? new Float32Array(totalVerts * 3) : null;

  let offset = 0;
  for (const g of normalized) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const col = g.getAttribute('color');
    const count = pos.count;

    positions.set(pos.array as Float32Array, offset * 3);
    normals.set(norm.array as Float32Array, offset * 3);
    if (colors) {
      if (col) {
        colors.set(col.array as Float32Array, offset * 3);
      } else {
        for (let i = 0; i < count; i++) {
          colors[(offset + i) * 3] = 1;
          colors[(offset + i) * 3 + 1] = 1;
          colors[(offset + i) * 3 + 2] = 1;
        }
      }
    }
    offset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (colors) {
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  merged.computeBoundingSphere();
  return merged;
}

function paintGeometry(geo: THREE.BufferGeometry, color: THREE.Color): void {
  const nonIdx = geo.index ? geo : geo;
  const count = nonIdx.getAttribute('position').count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = color.r;
    arr[i * 3 + 1] = color.g;
    arr[i * 3 + 2] = color.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

function pointInRect(p: Vec2, r: { x: number; y: number; w: number; h: number }, pad = 0): boolean {
  return p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
}

function polyCentroid(pts: Vec2[]): Vec2 {
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
  }
  const n = pts.length || 1;
  return { x: sx / n, y: sy / n };
}

function signedArea2D(pts: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a * 0.5;
}

// Create a ribbon geometry lying flat along a polyline in XZ at elevation y
function buildRibbonGeometry(
  points: Vec2[],
  width: number,
  y: number,
  colorHex?: number
): THREE.BufferGeometry | null {
  if (points.length < 2) return null;
  const half = width * 0.5;
  const verts: number[] = [];
  const norms: number[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.y - a.y;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const nx = (-dz / len) * half;
    const nz = (dx / len) * half;

    // Slight miter widening using adjacent directions avoids cracks at bends
    let nax = nx;
    let naz = nz;
    if (i > 0) {
      const prev = points[i - 1];
      const pdx = a.x - prev.x;
      const pdz = a.y - prev.y;
      const plen = Math.hypot(pdx, pdz);
      if (plen >= 0.5) {
        const pnx = -pdz / plen;
        const pnz = pdx / plen;
        const mx = pnx + -dz / len;
        const mz = pnz + dx / len;
        const mlen = Math.hypot(mx, mz);
        if (mlen > 0.25) {
          const dot = clamp((mx / mlen) * (-dz / len) + (mz / mlen) * (dx / len), 0.65, 1);
          const scale = half / dot;
          nax = (mx / mlen) * scale;
          naz = (mz / mlen) * scale;
        }
      }
    }
    let nbx = nx;
    let nbz = nz;
    if (i < points.length - 2) {
      const next = points[i + 2];
      const ndx = next.x - b.x;
      const ndz = next.y - b.y;
      const nlen = Math.hypot(ndx, ndz);
      if (nlen >= 0.5) {
        const nnx = -ndz / nlen;
        const nnz = ndx / nlen;
        const mx = nnx + -dz / len;
        const mz = nnz + dx / len;
        const mlen = Math.hypot(mx, mz);
        if (mlen > 0.25) {
          const dot = clamp((mx / mlen) * (-dz / len) + (mz / mlen) * (dx / len), 0.65, 1);
          const scale = half / dot;
          nbx = (mx / mlen) * scale;
          nbz = (mz / mlen) * scale;
        }
      }
    }

    const axL = a.x + nax;
    const azL = a.y + naz;
    const axR = a.x - nax;
    const azR = a.y - naz;
    const bxL = b.x + nbx;
    const bzL = b.y + nbz;
    const bxR = b.x - nbx;
    const bzR = b.y - nbz;

    // Two CCW triangles facing +Y
    verts.push(
      axL, y, azL,
      bxL, y, bzL,
      axR, y, azR,

      axR, y, azR,
      bxL, y, bzL,
      bxR, y, bzR
    );
    for (let k = 0; k < 6; k++) norms.push(0, 1, 0);
  }

  if (verts.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
  if (colorHex !== undefined) {
    paintGeometry(geo, new THREE.Color(colorHex));
  }
  return geo;
}

// Create a flat 3D polygon lying horizontally at elevation y (from XZ points)
function buildFlatPolygonGeometry(points: Vec2[], y: number): THREE.BufferGeometry | null {
  if (points.length < 3) return null;
  const shape = new THREE.Shape();
  // Map (x, z) -> Shape(x, -z) then rotateX(-Math.PI/2) puts it at (x, 0, z) facing +Y!
  shape.moveTo(points[0].x, -points[0].y);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i].x, -points[i].y);
  }
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);
  geo.computeVertexNormals();
  return geo;
}

// Extrude a 2D footprint polygon upward from baseY to baseY + height
function buildExtrudedPolygon(
  points: Vec2[],
  baseY: number,
  height: number
): THREE.BufferGeometry | null {
  if (points.length < 3) return null;
  const shape = new THREE.Shape();
  shape.moveTo(points[0].x, -points[0].y);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i].x, -points[i].y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, baseY, 0);
  geo.computeVertexNormals();
  return geo;
}

// Polyline sampler for train & ambient cyclists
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

function samplePolyline(s: PolylineSampler, dist: number): { x: number; z: number; angle: number } {
  const { points, cumLen, totalLen } = s;
  if (points.length === 0) return { x: 0, z: 0, angle: 0 };
  if (points.length === 1 || totalLen < 1) return { x: points[0].x, z: points[0].y, angle: 0 };
  const d = clamp(dist, 0, totalLen);
  for (let i = 0; i < cumLen.length - 1; i++) {
    if (d >= cumLen[i] && d <= cumLen[i + 1]) {
      const seg = cumLen[i + 1] - cumLen[i] || 1;
      const t = (d - cumLen[i]) / seg;
      const a = points[i];
      const b = points[i + 1];
      return {
        x: lerp(a.x, b.x, t),
        z: lerp(a.y, b.y, t),
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
  }
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  return { x: last.x, z: last.y, angle: Math.atan2(last.y - prev.y, last.x - prev.x) };
}

function buildMainRailSampler(mapData: WorldMapData): PolylineSampler {
  const prefixes = [
    'osm-rail-458676316',
    'osm-rail-230388500',
    'osm-rail-230388505',
    'osm-rail-458676317',
    'osm-rail-458676308',
  ];
  const stitched: Vec2[] = [];
  for (const pre of prefixes) {
    const rail = mapData.rails.find((r) => r.id === pre || r.id.startsWith(pre));
    if (!rail || rail.points.length === 0) continue;
    const ordered =
      rail.points[0].x > rail.points[rail.points.length - 1].x
        ? [...rail.points].reverse()
        : rail.points;
    for (const p of ordered) {
      if (stitched.length === 0) {
        stitched.push(p);
      } else {
        const tail = stitched[stitched.length - 1];
        if (Math.hypot(p.x - tail.x, p.y - tail.y) > 2) {
          stitched.push(p);
        }
      }
    }
  }
  if (stitched.length >= 4) {
    return buildSampler(stitched);
  }
  // Fallback to longest rail segment
  let best = mapData.rails[0];
  let bestLen = 0;
  for (const r of mapData.rails) {
    const len = buildSampler(r.points).totalLen;
    if (len > bestLen) {
      bestLen = len;
      best = r;
    }
  }
  return best ? buildSampler(best.points) : buildSampler([{ x: 0, y: 1450 }, { x: 2400, y: 1350 }]);
}

function buildCyclewaySamplers(mapData: WorldMapData): PolylineSampler[] {
  const picked: PolylineSampler[] = [];
  const candidates = mapData.roads.filter((r) => r.kind === 'cycleway' && r.points.length >= 2);
  // East section near přívoz + west section near řopík
  const east = candidates.find((r) => r.id.includes('126487976')) ?? candidates[0];
  if (east) picked.push(buildSampler(east.points));
  // Smooth scenic fallback along Labská stezka running parallel to south bank
  if (mapData.labeSouthBank && mapData.labeSouthBank.length >= 4) {
    const bankPts = mapData.labeSouthBank
      .filter((p) => p.x >= 200 && p.x <= 2280)
      .map((p) => ({ x: p.x, y: p.y + 42 }));
    if (bankPts.length >= 3) {
      picked.push(buildSampler(bankPts));
    }
  }
  return picked;
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures (zero network load, bright sunlit style)
// ---------------------------------------------------------------------------

function makeGrassTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7bb459';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = hash2(i, 1.3) * size;
    const y = hash2(i, 7.9) * size;
    const r = 3 + hash2(i, 3.7) * 14;
    const warm = hash2(i, 11.1);
    ctx.fillStyle =
      warm > 0.6
        ? 'rgba(154, 198, 92, 0.22)'
        : warm > 0.28
          ? 'rgba(98, 152, 66, 0.18)'
          : 'rgba(182, 206, 110, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle wildflower specks
  for (let i = 0; i < 45; i++) {
    const x = hash2(i + 800, 2.1) * size;
    const y = hash2(i + 800, 5.4) * size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,248,195,0.45)' : 'rgba(255,255,255,0.32)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWaterTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3891c2';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 180; i++) {
    const x = hash2(i, 2.7) * size;
    const y = hash2(i, 9.2) * size;
    const w = 18 + hash2(i, 4.1) * 44;
    const h = 2 + hash2(i, 6.3) * 4;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(175, 232, 255, 0.24)' : 'rgba(28, 92, 138, 0.18)';
    ctx.fillRect(x, y, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = fg;
  ctx.font = 'bold 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Time-of-day Sunlit Palettes (bright, cozy Czech summer)
// ---------------------------------------------------------------------------

interface TimePalette {
  skyTop: number;
  skyBottom: number;
  fog: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunDir: THREE.Vector3;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  exposure: number;
}

const TIME_PALETTES: Record<TimeOfDay, TimePalette> = {
  rano: {
    skyTop: 0x62a8ea,
    skyBottom: 0xffe4c2,
    fog: 0xdfeaf4,
    fogDensity: 0.00044,
    sunColor: 0xfff0cc,
    sunIntensity: 1.9,
    sunDir: new THREE.Vector3(460, 320, 380),
    hemiSky: 0xd9ecff,
    hemiGround: 0x6d9c54,
    hemiIntensity: 1.15,
    exposure: 1.06,
  },
  dopoledne: {
    skyTop: 0x4e9de8,
    skyBottom: 0xd9f0ff,
    fog: 0xcfe8fa,
    fogDensity: 0.00038,
    sunColor: 0xfff8e5,
    sunIntensity: 2.15,
    sunDir: new THREE.Vector3(380, 480, 360),
    hemiSky: 0xd4ecff,
    hemiGround: 0x76a856,
    hemiIntensity: 1.15,
    exposure: 1.08,
  },
  poledne: {
    skyTop: 0x3b8ee0,
    skyBottom: 0xdaf2ff,
    fog: 0xd2ecfc,
    fogDensity: 0.00034,
    sunColor: 0xfffdf5,
    sunIntensity: 2.35,
    sunDir: new THREE.Vector3(180, 620, 260),
    hemiSky: 0xe3f2ff,
    hemiGround: 0x7eb05b,
    hemiIntensity: 1.2,
    exposure: 1.1,
  },
  odpoledne: {
    skyTop: 0x5296dc,
    skyBottom: 0xffecd2,
    fog: 0xe3e8f0,
    fogDensity: 0.00038,
    sunColor: 0xffe8bf,
    sunIntensity: 2.15,
    sunDir: new THREE.Vector3(-340, 430, 340),
    hemiSky: 0xdeeaff,
    hemiGround: 0x749d52,
    hemiIntensity: 1.1,
    exposure: 1.08,
  },
  zlata: {
    skyTop: 0x6280c8,
    skyBottom: 0xffc482,
    fog: 0xf4cfb0,
    fogDensity: 0.00046,
    sunColor: 0xffc278,
    sunIntensity: 2.25,
    sunDir: new THREE.Vector3(-560, 210, 280),
    hemiSky: 0xffd7b5,
    hemiGround: 0x6f7f45,
    hemiIntensity: 1.05,
    exposure: 1.05,
  },
};

// ---------------------------------------------------------------------------
// Character & Vehicle Builders
// ---------------------------------------------------------------------------

interface HeroRig {
  root: THREE.Group;
  walker: THREE.Group;
  biker: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  wheelF: THREE.Mesh;
  wheelR: THREE.Mesh;
  torsoColor: THREE.MeshStandardMaterial;
  accentColor: THREE.MeshStandardMaterial;
  hairColor: THREE.MeshStandardMaterial;
  pantsColor: THREE.MeshStandardMaterial;
  packColor: THREE.MeshStandardMaterial;
  ponytail: THREE.Mesh;
  bikerTorso: THREE.MeshStandardMaterial;
  bikerHair: THREE.MeshStandardMaterial;
  bikerPonytail: THREE.Mesh;
}

function buildHeroRig(hero: HeroDef): HeroRig {
  const root = new THREE.Group();
  const walker = new THREE.Group();
  const biker = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf3cba6, roughness: 0.72 });
  const torsoMat = new THREE.MeshStandardMaterial({ color: hero.shirtColor, roughness: 0.75 });
  const accentMat = new THREE.MeshStandardMaterial({ color: hero.accentColor, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hero.hairColor, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: hero.pantsColor, roughness: 0.85 });
  const packMat = new THREE.MeshStandardMaterial({ color: hero.backpackColor, roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.9 });

  // Legs
  const legGeo = new THREE.BoxGeometry(3.2, 8.2, 3.2);
  legGeo.translate(0, -4.1, 0);
  const legL = new THREE.Mesh(legGeo, pantsMat);
  legL.position.set(-2.3, 8.4, 0);
  legL.castShadow = true;
  const legR = new THREE.Mesh(legGeo, pantsMat);
  legR.position.set(2.3, 8.4, 0);
  legR.castShadow = true;
  const shoeL = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.8, 4.4), shoeMat);
  shoeL.position.set(0, -7.8, 0.7);
  legL.add(shoeL);
  const shoeR = shoeL.clone();
  legR.add(shoeR);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(8.8, 10.2, 5.2), torsoMat);
  torso.position.set(0, 13.5, 0);
  torso.castShadow = true;
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.0, 5.6), accentMat);
  scarf.position.set(0, 17.6, 0);

  // Backpack (behind torso at -Z when facing +Z)
  const pack = new THREE.Mesh(new THREE.BoxGeometry(7.2, 8.6, 3.8), packMat);
  pack.position.set(0, 13.5, -4.0);
  pack.castShadow = true;

  // Arms
  const armGeo = new THREE.BoxGeometry(2.6, 8.0, 2.6);
  armGeo.translate(0, -3.5, 0);
  const armL = new THREE.Mesh(armGeo, torsoMat);
  armL.position.set(-5.7, 17.2, 0);
  armL.castShadow = true;
  const armR = new THREE.Mesh(armGeo, torsoMat);
  armR.position.set(5.7, 17.2, 0);
  armR.castShadow = true;

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(4.4, 12, 10), skinMat);
  head.position.set(0, 22.8, 0);
  head.castShadow = true;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(4.65, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
    hairMat
  );
  hair.position.set(0, 23.3, -0.3);
  const ponytail = new THREE.Mesh(new THREE.ConeGeometry(2.1, 6.2, 7), hairMat);
  ponytail.position.set(0, 21.8, -4.6);
  ponytail.rotation.x = -0.5;
  ponytail.visible = hero.id === 'tereza';

  // Eyes facing +Z
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x221b14 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), eyeMat);
  eyeL.position.set(-1.5, 22.9, 4.0);
  const eyeR = eyeL.clone();
  eyeR.position.x = 1.5;

  walker.add(legL, legR, torso, scarf, pack, armL, armR, head, hair, ponytail, eyeL, eyeR);

  // --- Bicycle mode rig ---
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x232629, roughness: 0.9 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xdc4437, roughness: 0.45, metalness: 0.25 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdde3e8, roughness: 0.3, metalness: 0.7 });

  const wheelGeo = new THREE.TorusGeometry(5.6, 0.9, 8, 18);
  wheelGeo.rotateY(Math.PI / 2);
  const wheelF = new THREE.Mesh(wheelGeo, tireMat);
  wheelF.position.set(0, 6.2, 9.6);
  wheelF.castShadow = true;
  const hubF = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.6, 8), chromeMat);
  hubF.rotation.z = Math.PI / 2;
  wheelF.add(hubF);

  const wheelR = new THREE.Mesh(wheelGeo, tireMat);
  wheelR.position.set(0, 6.2, -9.6);
  wheelR.castShadow = true;
  const hubR = hubF.clone();
  wheelR.add(hubR);

  // Bike frame tubes
  const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 13.5, 6), frameMat);
  topTube.rotation.x = Math.PI / 2 - 0.1;
  topTube.position.set(0, 12.2, 0.4);
  const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 13.8, 6), frameMat);
  downTube.rotation.x = Math.PI / 2 + 0.68;
  downTube.position.set(0, 9.2, 2.2);
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 11.2, 6), frameMat);
  fork.rotation.x = -0.26;
  fork.position.set(0, 10.8, 8.2);
  const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 9.0, 6), chromeMat);
  seatPost.position.set(0, 12.6, -4.6);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 5.2), shoeMat);
  saddle.position.set(0, 16.5, -4.6);
  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 9.8, 6), chromeMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 16.8, 6.8);
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xf5b82e, metalness: 0.7, roughness: 0.25 })
  );
  bell.position.set(2.8, 17.5, 6.9);

  // Rider on bike
  const bikerTorsoMat = torsoMat.clone();
  const bikerHairMat = hairMat.clone();
  const bTorso = new THREE.Mesh(new THREE.BoxGeometry(8.2, 9.6, 4.8), bikerTorsoMat);
  bTorso.position.set(0, 20.6, -2.0);
  bTorso.rotation.x = 0.28;
  bTorso.castShadow = true;
  const bPack = new THREE.Mesh(new THREE.BoxGeometry(6.8, 7.6, 3.6), packMat);
  bPack.position.set(0, 20.8, -5.8);
  bPack.rotation.x = 0.28;
  const bHead = new THREE.Mesh(new THREE.SphereGeometry(4.2, 10, 8), skinMat);
  bHead.position.set(0, 28.4, 0.2);
  bHead.castShadow = true;
  const bHair = new THREE.Mesh(
    new THREE.SphereGeometry(4.45, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
    bikerHairMat
  );
  bHair.position.set(0, 28.8, -0.1);
  const bPonytail = new THREE.Mesh(new THREE.ConeGeometry(2.0, 5.8, 7), bikerHairMat);
  bPonytail.position.set(0, 27.2, -4.4);
  bPonytail.rotation.x = -0.8;
  bPonytail.visible = hero.id === 'tereza';
  const bArmL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.8, 2.2), bikerTorsoMat);
  bArmL.position.set(-4.3, 21.6, 2.8);
  bArmL.rotation.x = -0.95;
  const bArmR = bArmL.clone();
  bArmR.position.x = 4.3;
  const bLegL = new THREE.Mesh(new THREE.BoxGeometry(2.8, 8.4, 2.8), pantsMat);
  bLegL.position.set(-3.2, 12.2, -2.2);
  const bLegR = bLegL.clone();
  bLegR.position.x = 3.2;

  biker.add(
    wheelF,
    wheelR,
    topTube,
    downTube,
    fork,
    seatPost,
    saddle,
    handlebar,
    bell,
    bTorso,
    bPack,
    bHead,
    bHair,
    bPonytail,
    bArmL,
    bArmR,
    bLegL,
    bLegR
  );
  biker.visible = false;

  root.add(walker, biker);
  return {
    root,
    walker,
    biker,
    legL,
    legR,
    armL,
    armR,
    wheelF,
    wheelR,
    torsoColor: torsoMat,
    accentColor: accentMat,
    hairColor: hairMat,
    pantsColor: pantsMat,
    packColor: packMat,
    ponytail,
    bikerTorso: bikerTorsoMat,
    bikerHair: bikerHairMat,
    bikerPonytail: bPonytail,
  };
}

function buildNpcMesh(npcId: NpcId): THREE.Group {
  const npc = NPCS[npcId];
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c7a1, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: npc.shirtColor, roughness: 0.78 });
  const hairMat = new THREE.MeshStandardMaterial({ color: npc.hairColor, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(8.6, 10.6, 5.2), shirtMat);
  body.position.set(0, 12.8, 0);
  body.castShadow = true;

  const legL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 7.6, 3.2), pantsMat);
  legL.position.set(-2.2, 3.8, 0);
  legL.castShadow = true;
  const legR = legL.clone();
  legR.position.x = 2.2;

  const armL = new THREE.Mesh(new THREE.BoxGeometry(2.5, 7.6, 2.5), shirtMat);
  armL.position.set(-5.6, 13.0, 0);
  const armR = armL.clone();
  armR.position.x = 5.6;

  const head = new THREE.Mesh(new THREE.SphereGeometry(4.3, 12, 10), skinMat);
  head.position.set(0, 22.1, 0);
  head.castShadow = true;

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(0, 22.6, -0.3);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x221b14 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.52, 6, 6), eyeMat);
  eyeL.position.set(-1.4, 22.2, 3.9);
  const eyeR = eyeL.clone();
  eyeR.position.x = 1.4;

  g.add(body, legL, legR, armL, armR, head, hair, eyeL, eyeR);

  if (npc.hatColor) {
    const hatMat = new THREE.MeshStandardMaterial({ color: npc.hatColor, roughness: 0.72 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.2, 1.0, 12), hatMat);
    brim.position.set(0, 25.3, 0.2);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 3.0, 12), hatMat);
    crown.position.set(0, 27.0, 0);
    g.add(brim, crown);
  }

  return g;
}

// ---------------------------------------------------------------------------
// 10 Bespoke Detailed 3D Landmarks
// ---------------------------------------------------------------------------

function addLandmarkZamek(
  group: THREE.Group,
  mapData: WorldMapData,
  animated: { fountainWater?: THREE.Mesh }
) {
  const pos = mapData.anchors.zamek.pos;
  const g = new THREE.Group();
  g.position.set(pos.x, getTerrainY(mapData, pos.x, pos.y), pos.y);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6c387, roughness: 0.8 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xfbf2df, roughness: 0.75 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x5c6870, roughness: 0.72 });
  const spireMat = new THREE.MeshStandardMaterial({ color: 0x3b8c7c, roughness: 0.5, metalness: 0.2 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x2b4158, roughness: 0.3, metalness: 0.35 });

  // Main central block (Nový zámek Chotků)
  const main = new THREE.Mesh(new THREE.BoxGeometry(108, 42, 46), wallMat);
  main.position.set(0, 21, 0);
  main.castShadow = true;
  main.receiveShadow = true;
  g.add(main);

  // Side wings protruding slightly south toward courtyard
  for (const sx of [-42, 42]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(30, 38, 66), wallMat);
    wing.position.set(sx, 19, 8);
    wing.castShadow = true;
    wing.receiveShadow = true;
    g.add(wing);

    const wRoof = new THREE.Mesh(new THREE.ConeGeometry(26, 18, 4), roofMat);
    wRoof.rotation.y = Math.PI / 4;
    wRoof.scale.set(0.86, 1, 1.82);
    wRoof.position.set(sx, 47, 8);
    wRoof.castShadow = true;
    g.add(wRoof);
  }

  // Main hipped roof
  const mRoof = new THREE.Mesh(new THREE.ConeGeometry(62, 20, 4), roofMat);
  mRoof.rotation.y = Math.PI / 4;
  mRoof.scale.set(1.22, 1, 0.58);
  mRoof.position.set(0, 52, 0);
  mRoof.castShadow = true;
  g.add(mRoof);

  // Cream cornice & central pediment
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(114, 2.8, 50), trimMat);
  cornice.position.set(0, 41.5, 0);
  g.add(cornice);
  const pediment = new THREE.Mesh(new THREE.ConeGeometry(18, 12, 3), trimMat);
  pediment.scale.set(1.4, 0.85, 0.25);
  pediment.position.set(0, 48, 24.5);
  g.add(pediment);

  // Grand arched portal
  const portal = new THREE.Mesh(new THREE.BoxGeometry(16, 16, 4), trimMat);
  portal.position.set(0, 8, 24);
  const door = new THREE.Mesh(new THREE.BoxGeometry(9.5, 13, 1.5), winMat);
  door.position.set(0, 6.5, 25.8);
  g.add(portal, door);

  // Corner Neo-Renaissance round turret with spire
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.2, 62, 16), wallMat);
  turret.position.set(-55, 31, -18);
  turret.castShadow = true;
  const turretCap = new THREE.Mesh(new THREE.ConeGeometry(13.5, 26, 16), spireMat);
  turretCap.position.set(-55, 74, -18);
  turretCap.castShadow = true;
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(2.0, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xf0b429, metalness: 0.7, roughness: 0.25 })
  );
  finial.position.set(-55, 88, -18);
  g.add(turret, turretCap, finial);

  // Arched windows across front facade
  for (let row = 0; row < 2; row++) {
    for (let col = -4; col <= 4; col++) {
      if (row === 0 && Math.abs(col) <= 0) continue;
      const win = new THREE.Mesh(new THREE.BoxGeometry(5.2, 8.2, 1.2), winMat);
      win.position.set(col * 10.5, 14 + row * 16, 23.2);
      g.add(win);
    }
  }

  // Courtyard fountain in front of castle
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(14, 15.5, 4.2, 20), trimMat);
  basin.position.set(0, 2.1, 56);
  basin.castShadow = true;
  basin.receiveShadow = true;
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(12.2, 20),
    new THREE.MeshStandardMaterial({ color: 0x4db5e6, roughness: 0.15, metalness: 0.1 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 4.3, 56);
  animated.fountainWater = water;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.2, 11, 10), trimMat);
  pillar.position.set(0, 7, 56);
  g.add(basin, water, pillar);

  group.add(g);
}

function addLandmarkPivovar(
  group: THREE.Group,
  mapData: WorldMapData,
  outChimneyTop: THREE.Vector3
) {
  const pos = mapData.anchors.pivovar.pos;
  const g = new THREE.Group();
  g.position.set(pos.x, 0, pos.y);

  const brickMat = new THREE.MeshStandardMaterial({ color: 0xa64a38, roughness: 0.88 });
  const darkBrickMat = new THREE.MeshStandardMaterial({ color: 0x7c3427, roughness: 0.9 });
  const slateMat = new THREE.MeshStandardMaterial({ color: 0x454e56, roughness: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7f4f28, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf1e3c6, roughness: 0.8 });

  // Main brewing hall
  const hall = new THREE.Mesh(new THREE.BoxGeometry(108, 40, 58), brickMat);
  hall.position.set(-8, 20, 0);
  hall.castShadow = true;
  hall.receiveShadow = true;
  g.add(hall);

  // Gable roof via stretched triangular prism (CylinderGeometry 3 sides)
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(35, 35, 116, 3), slateMat);
  roof.rotation.z = Math.PI / 2;
  roof.scale.set(0.65, 1, 1.0);
  roof.position.set(-8, 50, 0);
  roof.castShadow = true;
  g.add(roof);

  // Malt wing
  const wing = new THREE.Mesh(new THREE.BoxGeometry(44, 30, 70), darkBrickMat);
  wing.position.set(40, 15, 6);
  wing.castShadow = true;
  wing.receiveShadow = true;
  g.add(wing);

  // Tall striped brick chimney
  const chimBase = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 12.0, 26, 12), darkBrickMat);
  chimBase.position.set(-48, 13, -18);
  chimBase.castShadow = true;
  const chimShaft = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 8.8, 72, 12), brickMat);
  chimShaft.position.set(-48, 60, -18);
  chimShaft.castShadow = true;
  const stripe1 = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.2, 6, 12), trimMat);
  stripe1.position.set(-48, 76, -18);
  const stripe2 = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 6, 12), darkBrickMat);
  stripe2.position.set(-48, 86, -18);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.0, 5, 12), darkBrickMat);
  rim.position.set(-48, 96, -18);
  g.add(chimBase, chimShaft, stripe1, stripe2, rim);
  outChimneyTop.set(pos.x - 48, 99, pos.y - 18);

  // Signboard "BŘEZŇÁK"
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(44, 11, 1.5),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('PIVOVAR BŘEZŇÁK', '#5c2018', '#fde68a') })
  );
  sign.position.set(-8, 30, 29.8);
  g.add(sign);

  // Wooden beer barrels stacked beside entrance
  for (let i = 0; i < 4; i++) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 10, 10), woodMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(16 + (i % 2) * 10, i < 2 ? 4.2 : 11.5, 36);
    barrel.castShadow = true;
    g.add(barrel);
  }

  group.add(g);
}

function addLandmarkCoop(group: THREE.Group, mapData: WorldMapData) {
  const pos = mapData.anchors.coop.pos;
  const g = new THREE.Group();
  g.position.set(pos.x, 0, pos.y);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3f5e7a, roughness: 0.72 });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0x1d68b8, roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x99d1f2, roughness: 0.2, metalness: 0.3 });

  const box = new THREE.Mesh(new THREE.BoxGeometry(68, 24, 42), wallMat);
  box.position.set(-8, 12, 0);
  box.castShadow = true;
  box.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(73, 4.5, 47), roofMat);
  roof.position.set(-8, 26, 0);
  roof.castShadow = true;
  const awning = new THREE.Mesh(new THREE.BoxGeometry(64, 2.2, 12), awningMat);
  awning.position.set(-8, 14.5, 25);
  awning.rotation.x = 0.22;
  awning.castShadow = true;
  const win = new THREE.Mesh(new THREE.BoxGeometry(46, 11, 1.2), glassMat);
  win.position.set(-8, 7, 21.2);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(42, 8.5, 1.4),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('COOP JEDNOTA', '#166534', '#ffffff') })
  );
  sign.position.set(-8, 21, 21.6);
  g.add(box, roof, awning, win, sign);

  // Unmistakable bright-green 3D AlzaBox locker bank!
  const alzaMat = new THREE.MeshStandardMaterial({ color: 0x45b82e, roughness: 0.38 });
  const alzaDark = new THREE.MeshStandardMaterial({ color: 0x1d3b17, roughness: 0.5 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0xb7f5a6,
    emissive: 0x22c55e,
    emissiveIntensity: 0.35,
  });
  const alza = new THREE.Mesh(new THREE.BoxGeometry(24, 18, 9), alzaMat);
  alza.position.set(36, 9, 10);
  alza.castShadow = true;
  alza.receiveShadow = true;
  const screen = new THREE.Mesh(new THREE.BoxGeometry(4.5, 6.2, 1.0), screenMat);
  screen.position.set(34, 11, 14.7);
  const header = new THREE.Mesh(new THREE.BoxGeometry(24.4, 2.8, 9.4), alzaDark);
  header.position.set(36, 19.2, 10);
  g.add(alza, screen, header);

  group.add(g);
}

function addLandmarkUrad(
  group: THREE.Group,
  mapData: WorldMapData,
  animatedFlags: THREE.Mesh[]
) {
  const pos = mapData.anchors.urad.pos;
  const g = new THREE.Group();
  g.position.set(pos.x, 0, pos.y);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf4e3be, roughness: 0.8 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb54b37, roughness: 0.75 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x324766, roughness: 0.3 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(74, 34, 42), wallMat);
  body.position.set(0, 17, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(44, 18, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.26, 1, 0.74);
  roof.position.set(0, 42, 0);
  roof.castShadow = true;
  const portico = new THREE.Mesh(new THREE.BoxGeometry(20, 16, 10), trimMat);
  portico.position.set(0, 8, 24);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(44, 8.5, 1.4),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('OBECNÍ ÚŘAD', '#2e336b', '#fde68a') })
  );
  sign.position.set(0, 26, 21.6);
  g.add(body, roof, portico, sign);

  for (let col = -3; col <= 3; col++) {
    if (col === 0) continue;
    const w = new THREE.Mesh(new THREE.BoxGeometry(5.5, 7.5, 1.2), winMat);
    w.position.set(col * 9.5, 14, 21.2);
    g.add(w);
  }

  // Flagpoles with Czech tricolor & village flag
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.6, roughness: 0.3 });
  const czCanvas = document.createElement('canvas');
  czCanvas.width = 128;
  czCanvas.height = 84;
  const cx = czCanvas.getContext('2d')!;
  cx.fillStyle = '#ffffff';
  cx.fillRect(0, 0, 128, 42);
  cx.fillStyle = '#d7141a';
  cx.fillRect(0, 42, 128, 42);
  cx.fillStyle = '#11457e';
  cx.beginPath();
  cx.moveTo(0, 0);
  cx.lineTo(64, 42);
  cx.lineTo(0, 84);
  cx.closePath();
  cx.fill();
  const czTex = new THREE.CanvasTexture(czCanvas);
  czTex.colorSpace = THREE.SRGBColorSpace;

  const pole1 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 46, 8), poleMat);
  pole1.position.set(-28, 23, 30);
  const flag1 = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 10.5, 6, 1),
    new THREE.MeshStandardMaterial({ map: czTex, side: THREE.DoubleSide, roughness: 0.8 })
  );
  flag1.position.set(-20, 41, 30);
  animatedFlags.push(flag1);

  const pole2 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 42, 8), poleMat);
  pole2.position.set(28, 21, 30);
  const flag2 = new THREE.Mesh(
    new THREE.PlaneGeometry(15, 9.5, 6, 1),
    new THREE.MeshStandardMaterial({ color: 0x1e8a5c, side: THREE.DoubleSide, roughness: 0.8 })
  );
  flag2.position.set(35.5, 37, 30);
  animatedFlags.push(flag2);

  // Brass obecní rozhlas loudspeaker pole
  const rPole = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.0, 38, 8), poleMat);
  rPole.position.set(-42, 19, 18);
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xc9a350, metalness: 0.5, roughness: 0.35 });
  const hornL = new THREE.Mesh(new THREE.ConeGeometry(4.2, 7.5, 8), hornMat);
  hornL.rotation.z = Math.PI / 2 - 0.25;
  hornL.position.set(-45.5, 36.5, 18);
  const hornR = hornL.clone();
  hornR.rotation.z = -Math.PI / 2 + 0.25;
  hornR.position.x = -38.5;
  g.add(pole1, flag1, pole2, flag2, rPole, hornL, hornR);

  group.add(g);
}

function addLandmarkNadrazi(group: THREE.Group, mapData: WorldMapData) {
  const pos = mapData.anchors.nadrazi.pos;
  const g = new THREE.Group();
  g.position.set(pos.x, 0, pos.y);
  g.rotation.y = 0.22; // Align loosely with track curve near Velké Březno

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xefd59e, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xa33a2c, roughness: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4a2a, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xfbf4e4, roughness: 0.78 });

  const hall = new THREE.Mesh(new THREE.BoxGeometry(82, 28, 36), wallMat);
  hall.position.set(0, 14, 0);
  hall.castShadow = true;
  hall.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 88, 3), roofMat);
  roof.rotation.z = Math.PI / 2;
  roof.scale.set(0.65, 1, 1.0);
  roof.position.set(0, 35, 0);
  roof.castShadow = true;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(84, 2.2, 16), roofMat);
  canopy.position.set(0, 15, 24);
  canopy.castShadow = true;

  for (const px of [-34, -12, 12, 34]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 15, 6), woodMat);
    col.position.set(px, 7.5, 30);
    g.add(col);
  }
  const platform = new THREE.Mesh(new THREE.BoxGeometry(118, 2.8, 26), trimMat);
  platform.position.set(0, 1.4, 28);
  platform.receiveShadow = true;
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(52, 8.0, 1.4),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('VELKÉ BŘEZNO', '#1e3a5f', '#fef3c7') })
  );
  sign.position.set(0, 21.5, 18.6);
  g.add(hall, roof, canopy, platform, sign);

  group.add(g);
}

function addLandmarkTivoli(group: THREE.Group, mapData: WorldMapData) {
  const pos = mapData.anchors.tivoli.pos;
  const g = new THREE.Group();
  g.position.set(pos.x, 0, pos.y);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf7e7cb, roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8e3a28, roughness: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a5832, roughness: 0.86 });

  const hall = new THREE.Mesh(new THREE.BoxGeometry(66, 22, 38), wallMat);
  hall.position.set(0, 11, -8);
  hall.castShadow = true;
  hall.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(42, 15, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.18, 1, 0.72);
  roof.position.set(0, 29, -8);
  roof.castShadow = true;
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(40, 8, 1.4),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('RESTAURACE TIVOLI', '#6b2718', '#fff4d6') })
  );
  sign.position.set(0, 17, 11.6);
  g.add(hall, roof, sign);

  // Beer-garden wooden tables & colorful umbrellas
  const umbColors = [0xd6453a, 0x268255, 0xe8a02e];
  const spots: [number, number][] = [
    [-22, 24],
    [0, 26],
    [22, 24],
  ];
  spots.forEach(([sx, sz], i) => {
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(12, 5.2, 6.5), woodMat);
    tbl.position.set(sx, 2.6, sz);
    tbl.castShadow = true;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 16, 6), woodMat);
    pole.position.set(sx, 8, sz);
    const umb = new THREE.Mesh(
      new THREE.ConeGeometry(10.5, 4.6, 8),
      new THREE.MeshStandardMaterial({ color: umbColors[i % umbColors.length], roughness: 0.65 })
    );
    umb.position.set(sx, 16.5, sz);
    umb.castShadow = true;
    g.add(tbl, pole, umb);
  });

  group.add(g);
}

function addLandmarkJiskra(group: THREE.Group, mapData: WorldMapData) {
  const jp = mapData.jiskraPitch;
  const g = new THREE.Group();
  const cx = jp.x + jp.w / 2;
  const cz = jp.y + jp.h / 2;

  // Mowed grass stripes texture
  const pc = document.createElement('canvas');
  pc.width = 512;
  pc.height = 340;
  const ctx = pc.getContext('2d')!;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3f9d45' : '#49ae4e';
    ctx.fillRect((i * pc.width) / 12, 0, pc.width / 12 + 1, pc.height);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, pc.width - 28, pc.height - 28);
  ctx.beginPath();
  ctx.moveTo(pc.width / 2, 14);
  ctx.lineTo(pc.width / 2, pc.height - 14);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pc.width / 2, pc.height / 2, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(14, pc.height / 2 - 74, 68, 148);
  ctx.strokeRect(pc.width - 82, pc.height / 2 - 74, 68, 148);
  const pitchTex = new THREE.CanvasTexture(pc);
  pitchTex.colorSpace = THREE.SRGBColorSpace;

  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(jp.w, jp.h),
    new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.set(cx, 0.22, cz);
  pitch.receiveShadow = true;
  g.add(pitch);

  // Two 3D white football goal frames with semi-transparent nets
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
  const netMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
  });
  for (const dir of [-1, 1]) {
    const gx = dir === -1 ? jp.x + 8 : jp.x + jp.w - 8;
    const gGroup = new THREE.Group();
    gGroup.position.set(gx, 0, cz);
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 13, 8), postMat);
    p1.position.set(0, 6.5, -18);
    const p2 = p1.clone();
    p2.position.z = 18;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 36.8, 8), postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0, 13, 0);
    const net = new THREE.Mesh(new THREE.BoxGeometry(9, 12.6, 35.6), netMat);
    net.position.set(dir * 4.5, 6.3, 0);
    gGroup.add(p1, p2, bar, net);
    g.add(gGroup);
  }

  // Team dugout bench on north side
  const dugout = new THREE.Mesh(
    new THREE.BoxGeometry(44, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0x1e6b3d, roughness: 0.7 })
  );
  dugout.position.set(cx, 5, jp.y - 10);
  dugout.castShadow = true;
  g.add(dugout);

  // Clay Tennis Courts right next to FK Jiskra if present
  if (mapData.tennisCourts && mapData.tennisCourts.length > 0) {
    const clayMat = new THREE.MeshStandardMaterial({
      color: 0xc96f43,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const tc of mapData.tennisCourts) {
      const court = new THREE.Mesh(new THREE.PlaneGeometry(tc.w, tc.h), clayMat);
      court.rotation.x = -Math.PI / 2;
      court.position.set(tc.x + tc.w / 2, 0.2, tc.y + tc.h / 2);
      court.receiveShadow = true;
      g.add(court);

      // Divider net lines across the strip
      for (let i = 1; i <= 2; i++) {
        const nx = tc.x + (tc.w * i) / 3;
        const net = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.2, tc.h * 0.7), lineMat);
        net.position.set(nx, 2.6, tc.y + tc.h / 2);
        g.add(net);
      }
    }
  }

  group.add(g);
}

function addLandmarkRopik(
  group: THREE.Group,
  mapData: WorldMapData,
  animatedFlags: THREE.Mesh[]
) {
  const pos = mapData.ropikPos;
  const g = new THREE.Group();
  g.position.set(pos.x, 0, pos.y);
  g.rotation.y = -0.35; // Aim embrasures toward Labe

  const concMat = new THREE.MeshStandardMaterial({ color: 0x8e928c, roughness: 0.95 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x262926, roughness: 0.9 });
  const turfMat = new THREE.MeshStandardMaterial({ color: 0x5d8d44, roughness: 0.95 });

  // Earthen mound behind/over pillbox
  const mound = new THREE.Mesh(new THREE.SphereGeometry(28, 12, 8), turfMat);
  mound.scale.set(1.3, 0.46, 1.0);
  mound.position.set(0, 2.5, 10);
  mound.receiveShadow = true;
  g.add(mound);

  // Main reinforced concrete Řopík vz. 37 block
  const core = new THREE.Mesh(new THREE.BoxGeometry(36, 15, 22), concMat);
  core.position.set(0, 7.5, 0);
  core.castShadow = true;
  core.receiveShadow = true;
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(40, 3.6, 26), concMat);
  roofSlab.position.set(0, 16.5, 0);
  roofSlab.castShadow = true;
  const earL = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.5, 15, 10), concMat);
  earL.position.set(-18, 7.5, -2);
  earL.castShadow = true;
  const earR = earL.clone();
  earR.position.x = 18;
  // Gun embrasure slits
  const slitL = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.8, 3.2), darkMat);
  slitL.position.set(-14, 9.2, -10.5);
  const slitR = slitL.clone();
  slitR.position.x = 14;
  // Tiny Czech flag on top
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 18, 6),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.5 })
  );
  pole.position.set(8, 27, 2);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 6.4, 5, 1),
    new THREE.MeshStandardMaterial({ color: 0xd7141a, side: THREE.DoubleSide })
  );
  flag.position.set(13, 33, 2);
  animatedFlags.push(flag);

  g.add(core, roofSlab, earL, earR, slitL, slitR, pole, flag);
  group.add(g);
}

function addLandmarkBabicka(group: THREE.Group, mapData: WorldMapData) {
  const pos = mapData.anchors.babicka.pos;
  const g = new THREE.Group();
  g.position.set(pos.x, 0, pos.y);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xfff5e4, roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xc25138, roughness: 0.75 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x3b6fa8, roughness: 0.7 });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });

  const house = new THREE.Mesh(new THREE.BoxGeometry(52, 22, 34), wallMat);
  house.position.set(0, 11, -4);
  house.castShadow = true;
  house.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(23, 23, 58, 3), roofMat);
  roof.rotation.z = Math.PI / 2;
  roof.scale.set(0.68, 1, 1.0);
  roof.position.set(0, 29, -4);
  roof.castShadow = true;
  const chim = new THREE.Mesh(new THREE.BoxGeometry(6, 14, 6), roofMat);
  chim.position.set(-14, 34, -10);
  chim.castShadow = true;

  // Blue shutters & front door
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(7.5, 13, 1.5),
    new THREE.MeshStandardMaterial({ color: 0x7c4824, roughness: 0.82 })
  );
  door.position.set(0, 6.5, 13.4);
  for (const wx of [-15, 15]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(7, 7, 1.4), shutterMat);
    win.position.set(wx, 11.5, 13.4);
    g.add(win);
  }

  // White picket fence wrapping garden front
  const fenceFrontL = new THREE.Mesh(new THREE.BoxGeometry(24, 5.2, 1.4), fenceMat);
  fenceFrontL.position.set(-22, 2.6, 26);
  const fenceFrontR = new THREE.Mesh(new THREE.BoxGeometry(24, 5.2, 1.4), fenceMat);
  fenceFrontR.position.set(22, 2.6, 26);
  const fenceL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.2, 46), fenceMat);
  fenceL.position.set(-34, 2.6, 3);
  const fenceR = fenceL.clone();
  fenceR.position.x = 34;

  // Blooming apricot tree in garden
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(1.8, 2.5, 14, 7),
    new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 })
  );
  trunk.position.set(28, 7, 16);
  const blossom = new THREE.Mesh(
    new THREE.SphereGeometry(10.5, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffd0da, roughness: 0.82 })
  );
  blossom.position.set(28, 19, 16);
  blossom.castShadow = true;

  g.add(house, roof, chim, door, fenceFrontL, fenceFrontR, fenceL, fenceR, trunk, blossom);
  group.add(g);
}

function addLandmarkPrivoz(group: THREE.Group, mapData: WorldMapData) {
  const south = mapData.ferryDock;
  const north = mapData.ferryNorthDock ?? { x: south.x + 35, y: south.y - 270 };
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8d6139, roughness: 0.88 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.9 });
  const buoyMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 });

  const buildPier = (dock: Vec2, dirNorth: number) => {
    const p = new THREE.Group();
    p.position.set(dock.x, 0, dock.y);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(28, 2.2, 72), woodMat);
    deck.position.set(0, 0.8, dirNorth * 28);
    deck.castShadow = true;
    deck.receiveShadow = true;
    p.add(deck);

    for (const px of [-11, 11]) {
      for (const pz of [2, 28, 56]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.2, 12, 8), darkWood);
        pile.position.set(px, -1.2, dirNorth * pz);
        pile.castShadow = true;
        p.add(pile);
      }
    }
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.8, 8, 12), buoyMat);
    buoy.position.set(-12, 4.8, dirNorth * 48);
    p.add(buoy);
    group.add(p);
  };

  buildPier(south, -1);
  buildPier(north, 1);

  // Small wooden dock hut near south ferry entrance
  const hut = new THREE.Mesh(new THREE.BoxGeometry(18, 13, 14), woodMat);
  hut.position.set(south.x - 24, 6.5, south.y + 8);
  hut.castShadow = true;
  const hRoof = new THREE.Mesh(
    new THREE.ConeGeometry(15, 7, 4),
    new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.72 })
  );
  hRoof.rotation.y = Math.PI / 4;
  hRoof.position.set(south.x - 24, 16.5, south.y + 8);
  hRoof.castShadow = true;
  group.add(hut, hRoof);
}

// ---------------------------------------------------------------------------
// Public Controller Frame Input
// ---------------------------------------------------------------------------

export interface Scene3DFrameInput {
  timeOfDay: TimeOfDay;
  heroId: HeroId;
  playerPos: Vec2;
  playerDir: Vec2;
  isMoving: boolean;
  onBike: boolean;
  npcPositions: Record<NpcId, Vec2>;
  collectiblesFound: CollectibleId[];
  isTitle: boolean;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
  depth: number;
}

// ---------------------------------------------------------------------------
// Main Scene3DController Class
// ---------------------------------------------------------------------------

export class Scene3DController {
  private container: HTMLElement;
  private mapData: WorldMapData;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private skyMat: THREE.ShaderMaterial;

  private waterTex: THREE.CanvasTexture;
  private grassTex: THREE.CanvasTexture;
  private time = 0;
  private currentTod: TimeOfDay;
  private currentHeroId: HeroId;

  private heroRig: HeroRig;
  private npcMeshes: Record<NpcId, THREE.Group>;
  private collectibleMeshes: Partial<Record<CollectibleId, THREE.Group>> = {};

  private ferryMesh: THREE.Group;
  private steamerMesh: THREE.Group;
  private trainGroup: THREE.Group;
  private railSampler: PolylineSampler;
  private stationDist = 0;
  private trainDist = 260;
  private trainDir: 1 | -1 = 1;
  private trainPause = 0;

  private cyclists: { mesh: THREE.Group; sampler: PolylineSampler; dist: number; dir: 1 | -1; speed: number }[] = [];
  private peacockGroup: THREE.Group;
  private peacockTail: THREE.Mesh;
  private peacockPos: Vec2;
  private peacockTarget: Vec2;

  private animatedFlags: THREE.Mesh[] = [];
  private fountainWater: THREE.Mesh | null = null;
  private chimneyTop = new THREE.Vector3(560, 99, 1192);
  private smokePuffs: { mesh: THREE.Mesh; age: number; life: number; vx: number; vz: number }[] = [];
  private smokeTimer = 0;

  private bellRipples: { mesh: THREE.Mesh; age: number; life: number }[] = [];
  private clickRing: THREE.Mesh;
  private clickTargetPos: Vec2 | null = null;

  // Camera orbit parameters (default looking north-west toward Labe & Kozí vrch)
  private camYaw = 0.22;
  private camPitch = 0.56;
  private camDist = 330;
  private smoothTarget = new THREE.Vector3();

  private viewW = 1280;
  private viewH = 720;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private disposed = false;

  constructor(
    container: HTMLElement,
    mapData: WorldMapData,
    initialHero: HeroId,
    initialTimeOfDay: TimeOfDay
  ) {
    this.container = container;
    this.mapData = mapData;
    this.currentHeroId = initialHero;
    this.currentTod = initialTimeOfDay;

    const rect = container.getBoundingClientRect();
    this.viewW = Math.max(320, Math.floor(rect.width));
    this.viewH = Math.max(240, Math.floor(rect.height));

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.viewW, this.viewH);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = TIME_PALETTES[initialTimeOfDay].exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pal = TIME_PALETTES[initialTimeOfDay];
    this.fog = new THREE.FogExp2(pal.fog, pal.fogDensity);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(46, this.viewW / this.viewH, 6, 6500);

    // Gradient sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(pal.skyTop) },
        bottomColor: { value: new THREE.Color(pal.skyBottom) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t = clamp(pow(max(h, 0.0), 0.65), 0.0, 1.0);
          gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(4800, 24, 16), this.skyMat);
    sky.position.set(mapData.width / 2, 0, mapData.height / 2);
    this.scene.add(sky);

    // Sunlit Hemisphere + crisp Shadow DirectionalLight
    this.hemi = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiIntensity);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(pal.sunColor, pal.sunIntensity);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 40;
    this.sun.shadow.camera.far = 1600;
    const sc = 480;
    this.sun.shadow.camera.left = -sc;
    this.sun.shadow.camera.right = sc;
    this.sun.shadow.camera.top = sc;
    this.sun.shadow.camera.bottom = -sc;
    this.sun.shadow.bias = -0.0006;
    this.sun.position.copy(pal.sunDir);
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.grassTex = makeGrassTexture();
    this.waterTex = makeWaterTexture();

    // 1. Terrain & distant České středohoří hills (incl. Kozí vrch!)
    this.buildTerrain();
    this.buildDistantHills();

    // 2. Real Labe River + Zámecký rybník pond + Park polygons
    this.buildWaterAndParks();

    // 3. Roads (merged ribbons) & Railway (ballast + sleepers + rails)
    this.buildRoads();
    this.railSampler = buildMainRailSampler(mapData);
    this.stationDist = this.findNearestRailDist(mapData.anchors.nadrazi.pos);
    this.trainDist = Math.max(120, this.stationDist - 360);
    this.buildRails();

    // 4. 440+ Real OSM 3D Buildings (merged into 2 draw calls!)
    this.buildOsmBuildings();

    // 5. 10 Bespoke Detailed 3D Landmarks
    const lmGroup = new THREE.Group();
    const animFountain: { fountainWater?: THREE.Mesh } = {};
    addLandmarkZamek(lmGroup, mapData, animFountain);
    this.fountainWater = animFountain.fountainWater ?? null;
    addLandmarkPivovar(lmGroup, mapData, this.chimneyTop);
    addLandmarkCoop(lmGroup, mapData);
    addLandmarkUrad(lmGroup, mapData, this.animatedFlags);
    addLandmarkNadrazi(lmGroup, mapData);
    addLandmarkTivoli(lmGroup, mapData);
    addLandmarkJiskra(lmGroup, mapData);
    addLandmarkRopik(lmGroup, mapData, this.animatedFlags);
    addLandmarkBabicka(lmGroup, mapData);
    addLandmarkPrivoz(lmGroup, mapData);
    this.scene.add(lmGroup);

    // 6. Instanced Trees (village + distant hillside trees)
    this.buildTrees();

    // 7. Animated Ferry, Steamer, Hurvínek railcar, Cyclists, Peacock
    this.ferryMesh = this.buildFerryMesh();
    this.scene.add(this.ferryMesh);

    this.steamerMesh = this.buildSteamerMesh();
    this.scene.add(this.steamerMesh);

    this.trainGroup = this.buildHurvinekMesh();
    this.scene.add(this.trainGroup);

    this.buildCyclists();

    const pz = mapData.peacockZone;
    this.peacockPos = { x: pz.x + pz.w * 0.5, y: pz.y + pz.h * 0.5 };
    this.peacockTarget = { x: pz.x + pz.w * 0.72, y: pz.y + pz.h * 0.42 };
    const { group: pg, tail } = this.buildPeacockMesh();
    this.peacockGroup = pg;
    this.peacockTail = tail;
    this.scene.add(this.peacockGroup);

    // 8. Hero, NPCs, Collectibles
    this.heroRig = buildHeroRig(HEROES[initialHero]);
    this.scene.add(this.heroRig.root);

    this.npcMeshes = {} as Record<NpcId, THREE.Group>;
    for (const id of Object.keys(NPCS) as NpcId[]) {
      const m = buildNpcMesh(id);
      this.npcMeshes[id] = m;
      this.scene.add(m);
    }

    this.buildCollectibles();

    // 9. Click-to-walk target ring
    const ringGeo = new THREE.RingGeometry(8, 12.5, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.clickRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf5b82e,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.clickRing.visible = false;
    this.scene.add(this.clickRing);

    // Initialize smooth camera focus at hero start
    const sp = mapData.anchors.babicka.interactPos;
    this.smoothTarget.set(sp.x, 12, sp.y);
  }

  private buildTerrain(): void {
    const pad = 900;
    const minX = -pad;
    const maxX = this.mapData.width + pad;
    const minZ = -pad;
    const maxZ = this.mapData.height + pad;
    const w = maxX - minX;
    const h = maxZ - minZ;
    const segs = 110;
    const geo = new THREE.PlaneGeometry(w, h, segs, segs);
    geo.rotateX(-Math.PI / 2);
    geo.translate(minX + w / 2, 0, minZ + h / 2);

    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, getTerrainY(this.mapData, x, z));
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: this.grassTex,
      roughness: 0.96,
      metalness: 0.0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  private buildDistantHills(): void {
    const hillMat1 = new THREE.MeshStandardMaterial({ color: 0x5c8f4c, roughness: 0.96 });
    const hillMat2 = new THREE.MeshStandardMaterial({ color: 0x4f7f46, roughness: 0.97 });
    const hillMatFar = new THREE.MeshStandardMaterial({ color: 0x6f9468, roughness: 0.98 });

    // Recognizable volcanic cone of Kozí vrch north-west across the Labe!
    const kozi = new THREE.Mesh(new THREE.ConeGeometry(540, 390, 14), hillMat2);
    kozi.position.set(620, 165, -720);
    kozi.scale.set(1.2, 1, 0.95);
    this.scene.add(kozi);

    const hills: { x: number; z: number; r: number; h: number; sx: number; mat: THREE.Material }[] = [
      { x: -380, z: -620, r: 580, h: 250, sx: 1.4, mat: hillMatFar },
      { x: 1420, z: -760, r: 640, h: 280, sx: 1.5, mat: hillMat1 },
      { x: 2350, z: -560, r: 600, h: 240, sx: 1.35, mat: hillMatFar },
      { x: 3080, z: 420, r: 580, h: 210, sx: 1.3, mat: hillMat1 },
      { x: 3120, z: 1680, r: 640, h: 230, sx: 1.25, mat: hillMat2 },
      { x: -720, z: 1320, r: 580, h: 200, sx: 1.2, mat: hillMat1 },
      { x: -580, z: 2680, r: 660, h: 240, sx: 1.35, mat: hillMat2 },
      { x: 960, z: 3160, r: 780, h: 270, sx: 1.65, mat: hillMatFar },
      { x: 2220, z: 3020, r: 680, h: 250, sx: 1.45, mat: hillMat1 },
    ];
    for (const hl of hills) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(hl.r, hl.h, 12), hl.mat);
      m.position.set(hl.x, hl.h * 0.38 - 10, hl.z);
      m.scale.set(hl.sx, 1, 1);
      this.scene.add(m);
    }

    // Soft floating summer cumulus clouds
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
    });
    const cloudSpots: [number, number, number, number][] = [
      [360, 560, -900, 1.3],
      [1350, 620, -1080, 1.6],
      [2260, 540, -760, 1.15],
      [840, 590, 2900, 1.25],
      [-650, 550, 520, 1.1],
    ];
    for (const [cx, cy, cz, sc] of cloudSpots) {
      const cg = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(52 + (i % 2) * 20, 10, 8), cloudMat);
        puff.position.set((i - 1.5) * 48, (i % 2) * 14, (i === 2 ? -18 : 10));
        puff.scale.set(1.3, 0.56, 0.9);
        cg.add(puff);
      }
      cg.position.set(cx, cy, cz);
      cg.scale.setScalar(sc);
      this.scene.add(cg);
    }
  }

  private buildWaterAndParks(): void {
    // Extended Labe water ribbon mesh covering full map + horizon flanks cleanly at y = -1.2
    const waterPts: number[] = [];
    const waterNorms: number[] = [];
    const waterUVs: number[] = [];
    const samples = 48;
    const minX = -880;
    const maxX = this.mapData.width + 880;
    const wy = -1.2;

    for (let i = 0; i < samples; i++) {
      const x0 = lerp(minX, maxX, i / samples);
      const x1 = lerp(minX, maxX, (i + 1) / samples);
      const s0 = getRealLabeShoreY(this.mapData, x0) + 12;
      const n0 = getRealLabeNorthY(this.mapData, x0) - 12;
      const s1 = getRealLabeShoreY(this.mapData, x1) + 12;
      const n1 = getRealLabeNorthY(this.mapData, x1) - 12;
      const u0 = i / samples;
      const u1 = (i + 1) / samples;

      waterPts.push(
        x0, wy, n0,
        x0, wy, s0,
        x1, wy, n1,

        x1, wy, n1,
        x0, wy, s0,
        x1, wy, s1
      );
      for (let k = 0; k < 6; k++) waterNorms.push(0, 1, 0);
      waterUVs.push(u0, 0, u0, 1, u1, 0, u1, 0, u0, 1, u1, 1);
    }

    const riverGeo = new THREE.BufferGeometry();
    riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(waterPts, 3));
    riverGeo.setAttribute('normal', new THREE.Float32BufferAttribute(waterNorms, 3));
    riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(waterUVs, 2));

    const waterMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      color: 0x3ea4d6,
      roughness: 0.22,
      metalness: 0.14,
      transparent: true,
      opacity: 0.94,
    });
    const river = new THREE.Mesh(riverGeo, waterMat);
    river.receiveShadow = true;
    this.scene.add(river);

    // Sandy/pebbly shoreline strip along the south & north bank
    const bankGeoParts: THREE.BufferGeometry[] = [];
    if (this.mapData.labeSouthBank && this.mapData.labeSouthBank.length >= 2) {
      const sb = buildRibbonGeometry(this.mapData.labeSouthBank, 18, -0.05, 0xcfbc8f);
      if (sb) bankGeoParts.push(sb);
    }
    if (this.mapData.labeNorthBank && this.mapData.labeNorthBank.length >= 2) {
      const nb = buildRibbonGeometry(this.mapData.labeNorthBank, 18, -0.05, 0xc9b58a);
      if (nb) bankGeoParts.push(nb);
    }
    if (bankGeoParts.length > 0) {
      const bankMesh = new THREE.Mesh(
        mergeGeometries(bankGeoParts, true),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
      );
      bankMesh.receiveShadow = true;
      this.scene.add(bankMesh);
    }

    // Zámecký rybník (real OSM inland ponds)
    const pondMat = new THREE.MeshStandardMaterial({
      color: 0x4ba5cc,
      roughness: 0.2,
      metalness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const poly of this.mapData.riverPolygons) {
      if (poly.id === 'labe-real' || poly.points.length < 3) continue;
      const g = buildFlatPolygonGeometry(poly.points, 0.18);
      if (g) {
        const m = new THREE.Mesh(g, pondMat);
        m.receiveShadow = true;
        this.scene.add(m);
      }
    }

    // Subtle meadow & park ground patches from OSM
    const parkGeos: THREE.BufferGeometry[] = [];
    for (const p of this.mapData.parkPolygons) {
      if (p.kind === 'pitch' || p.points.length < 3) continue;
      const pg = buildFlatPolygonGeometry(p.points, p.kind === 'park' ? 0.05 : 0.04);
      if (pg) {
        paintGeometry(pg, new THREE.Color(p.kind === 'park' ? 0x5ca14c : 0x73b052));
        parkGeos.push(pg);
      }
    }
    if (parkGeos.length > 0) {
      const pm = new THREE.Mesh(
        mergeGeometries(parkGeos, true),
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.98,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );
      pm.receiveShadow = true;
      this.scene.add(pm);
    }
  }

  private buildRoads(): void {
    const styleByKind: Record<MapRoad['kind'], { w: number; y: number; col: number }> = {
      main: { w: 26, y: 0.16, col: 0x545961 },
      local: { w: 15, y: 0.13, col: 0x7f8286 },
      cycleway: { w: 12, y: 0.14, col: 0xb97c5b }, // Warm Labská cyklostezka terracotta!
      service: { w: 10, y: 0.11, col: 0x9fa09c },
      footway: { w: 7, y: 0.1, col: 0xcab897 },
    };

    const geos: THREE.BufferGeometry[] = [];
    const dashGeos: THREE.BufferGeometry[] = [];

    for (const road of this.mapData.roads) {
      const st = styleByKind[road.kind] ?? styleByKind.local;
      const g = buildRibbonGeometry(road.points, st.w, st.y, st.col);
      if (g) geos.push(g);

      // Subtle dashed center line on main roads (Děčínská / Ústecká)
      if (road.kind === 'main') {
        for (let i = 0; i < road.points.length - 1; i++) {
          const a = road.points[i];
          const b = road.points[i + 1];
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          const step = 34;
          for (let d = 8; d + 14 < len; d += step) {
            const t0 = d / len;
            const t1 = (d + 14) / len;
            const dg = buildRibbonGeometry(
              [
                { x: lerp(a.x, b.x, t0), y: lerp(a.y, b.y, t0) },
                { x: lerp(a.x, b.x, t1), y: lerp(a.y, b.y, t1) },
              ],
              1.6,
              0.2,
              0xf4eedd
            );
            if (dg) dashGeos.push(dg);
          }
        }
      }
    }

    if (geos.length > 0) {
      const roadMesh = new THREE.Mesh(
        mergeGeometries(geos, true),
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.92,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      roadMesh.receiveShadow = true;
      this.scene.add(roadMesh);
    }

    if (dashGeos.length > 0) {
      const dashMesh = new THREE.Mesh(
        mergeGeometries(dashGeos, true),
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      );
      this.scene.add(dashMesh);
    }
  }

  private buildRails(): void {
    const ballastGeos: THREE.BufferGeometry[] = [];
    const sleeperGeos: THREE.BufferGeometry[] = [];
    const railGeos: THREE.BufferGeometry[] = [];

    for (const rail of this.mapData.rails) {
      if (rail.points.length < 2) continue;
      const bg = buildRibbonGeometry(rail.points, 16, 0.19, 0x8f8578);
      if (bg) ballastGeos.push(bg);

      for (let i = 0; i < rail.points.length - 1; i++) {
        const a = rail.points[i];
        const b = rail.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.y - a.y;
        const len = Math.hypot(dx, dz);
        if (len < 1) continue;
        const nx = (-dz / len) * 3.1;
        const nz = (dx / len) * 3.1;

        // Twin metallic rails
        const rL = buildRibbonGeometry(
          [
            { x: a.x + nx, y: a.y + nz },
            { x: b.x + nx, y: b.y + nz },
          ],
          1.1,
          0.42,
          0xc8d0d8
        );
        const rR = buildRibbonGeometry(
          [
            { x: a.x - nx, y: a.y - nz },
            { x: b.x - nx, y: b.y - nz },
          ],
          1.1,
          0.42,
          0xc8d0d8
        );
        if (rL) railGeos.push(rL);
        if (rR) railGeos.push(rR);

        // Wooden sleepers every 11 units
        for (let d = 5; d < len; d += 11) {
          const t = d / len;
          const cx = lerp(a.x, b.x, t);
          const cz = lerp(a.y, b.y, t);
          const sg = buildRibbonGeometry(
            [
              { x: cx + nx * 1.9, y: cz + nz * 1.9 },
              { x: cx - nx * 1.9, y: cz - nz * 1.9 },
            ],
            2.4,
            0.29,
            0x5c432c
          );
          if (sg) sleeperGeos.push(sg);
        }
      }
    }

    if (ballastGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(ballastGeos, true),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 })
      );
      m.receiveShadow = true;
      this.scene.add(m);
    }
    if (sleeperGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(sleeperGeos, true),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })
      );
      this.scene.add(m);
    }
    if (railGeos.length > 0) {
      const m = new THREE.Mesh(
        mergeGeometries(railGeos, true),
        new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.72, roughness: 0.35 })
      );
      this.scene.add(m);
    }
  }

  private buildOsmBuildings(): void {
    const wallPalette = [0xf4e8d2, 0xead4aa, 0xf2d9c2, 0xe8dfd1, 0xf5e2c4, 0xdce4d8];
    const roofPalette = [0xb65239, 0xa84732, 0xc4603f, 0x5c646c, 0x7a4233];

    const wallGeos: THREE.BufferGeometry[] = [];
    const roofGeos: THREE.BufferGeometry[] = [];

    // Skip polygons overlapping our bespoke detailed landmarks or Jiskra pitch
    const skipRects = [
      this.mapData.anchors.zamek.footprint,
      this.mapData.anchors.pivovar.footprint,
      this.mapData.anchors.coop.footprint,
      this.mapData.anchors.urad.footprint,
      this.mapData.anchors.nadrazi.footprint,
      this.mapData.anchors.tivoli.footprint,
      this.mapData.anchors.babicka.footprint,
      this.mapData.anchors.ropik.footprint,
      this.mapData.jiskraPitch,
    ];

    for (let i = 0; i < this.mapData.buildings.length; i++) {
      const b = this.mapData.buildings[i];
      if (!b.points || b.points.length < 3) continue;
      // Ensure CCW non-degenerate ring
      const pts = [...b.points];
      const last = pts[pts.length - 1];
      if (Math.hypot(pts[0].x - last.x, pts[0].y - last.y) < 0.5) pts.pop();
      if (pts.length < 3 || Math.abs(signedArea2D(pts)) < 24) continue;

      const c = polyCentroid(pts);
      // Skip if right on top of a bespoke landmark or pitch
      let skip = false;
      for (const r of skipRects) {
        if (pointInRect(c, r, 10)) {
          skip = true;
          break;
        }
      }
      if (skip) continue;

      // Skip buildings accidentally inside river
      if (c.y < getRealLabeShoreY(this.mapData, c.x) - 5 && c.y > getRealLabeNorthY(this.mapData, c.x) + 5) {
        continue;
      }

      const hRand = hash2(c.x, c.y);
      const height = 14 + hRand * 22;
      const baseY = getTerrainY(this.mapData, c.x, c.y);

      const wallGeo = buildExtrudedPolygon(pts, baseY, height);
      if (!wallGeo) continue;
      const wc = new THREE.Color(wallPalette[Math.floor(hash2(c.y, c.x) * wallPalette.length)]);
      paintGeometry(wallGeo, wc);
      wallGeos.push(wallGeo);

      // Pitched cap/cornice roof slab giving cozy Czech red-tile silhouette
      const roofH = 4 + hash2(c.x + 7, c.y + 3) * 5;
      const roofGeo = buildExtrudedPolygon(pts, baseY + height, roofH);
      if (roofGeo) {
        // Taper top vertices slightly toward centroid for crisp hipped roof silhouette!
        const rPos = roofGeo.getAttribute('position');
        for (let vi = 0; vi < rPos.count; vi++) {
          if (rPos.getY(vi) > baseY + height + roofH * 0.5) {
            rPos.setX(vi, lerp(rPos.getX(vi), c.x, 0.42));
            rPos.setZ(vi, lerp(rPos.getZ(vi), c.y, 0.42));
          }
        }
        roofGeo.computeVertexNormals();
        const rc = new THREE.Color(roofPalette[Math.floor(hash2(c.x * 1.7, c.y) * roofPalette.length)]);
        paintGeometry(roofGeo, rc);
        roofGeos.push(roofGeo);
      }
    }

    if (wallGeos.length > 0) {
      const walls = new THREE.Mesh(
        mergeGeometries(wallGeos, true),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 })
      );
      walls.castShadow = true;
      walls.receiveShadow = true;
      this.scene.add(walls);
    }

    if (roofGeos.length > 0) {
      const roofs = new THREE.Mesh(
        mergeGeometries(roofGeos, true),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })
      );
      roofs.castShadow = true;
      roofs.receiveShadow = true;
      this.scene.add(roofs);
    }
  }

  private buildTrees(): void {
    const spots: { x: number; z: number; s: number; shade: number }[] = [];

    for (const t of this.mapData.trees) {
      // Keep river clear
      if (t.y < getRealLabeShoreY(this.mapData, t.x) + 8 && t.y > getRealLabeNorthY(this.mapData, t.x) - 8) {
        continue;
      }
      // Keep Jiskra pitch clear
      if (pointInRect({ x: t.x, y: t.y }, this.mapData.jiskraPitch, 14)) continue;
      spots.push({ x: t.x, z: t.y, s: clamp(t.r / 18, 0.75, 1.65), shade: t.shade });
    }

    // Add scenic hillside trees across the north bank of Labe
    for (let i = 0; i < 110; i++) {
      const tx = -200 + hash2(i, 4.1) * (this.mapData.width + 400);
      const northBank = getRealLabeNorthY(this.mapData, tx);
      const tz = northBank - 45 - hash2(i, 8.7) * 520;
      spots.push({ x: tx, z: tz, s: 1.0 + hash2(i, 2.3) * 0.9, shade: (hash2(i, 6.2) - 0.5) * 0.4 });
    }

    if (spots.length === 0) return;

    const trunkGeo = new THREE.CylinderGeometry(1.8, 2.6, 14, 7);
    trunkGeo.translate(0, 7, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b472a, roughness: 0.94 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    trunkInst.castShadow = false;
    trunkInst.receiveShadow = true;

    const crown1Geo = new THREE.DodecahedronGeometry(11.5, 0);
    crown1Geo.translate(0, 20, 0);
    const crown2Geo = new THREE.DodecahedronGeometry(8.2, 0);
    crown2Geo.translate(0, 29, 0);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const crown1Inst = new THREE.InstancedMesh(crown1Geo, crownMat, spots.length);
    crown1Inst.castShadow = true;
    crown1Inst.receiveShadow = true;
    const crown2Inst = new THREE.InstancedMesh(crown2Geo, crownMat, spots.length);
    crown2Inst.castShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const palette = [0x4c9a3d, 0x5aa643, 0x3e8938, 0x68ad44, 0x458e3d];

    spots.forEach((sp, i) => {
      const y = getTerrainY(this.mapData, sp.x, sp.z);
      dummy.position.set(sp.x, y, sp.z);
      dummy.rotation.set(0, hash2(sp.x, sp.z) * Math.PI * 2, 0);
      dummy.scale.set(sp.s, sp.s * (0.9 + hash2(sp.z, sp.x) * 0.25), sp.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      crown1Inst.setMatrixAt(i, dummy.matrix);
      crown2Inst.setMatrixAt(i, dummy.matrix);

      col.setHex(palette[Math.floor(hash2(i * 1.3, sp.x) * palette.length)]);
      crown1Inst.setColorAt(i, col);
      col.offsetHSL(0.015, 0.04, 0.05);
      crown2Inst.setColorAt(i, col);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    crown1Inst.instanceMatrix.needsUpdate = true;
    crown2Inst.instanceMatrix.needsUpdate = true;
    if (crown1Inst.instanceColor) crown1Inst.instanceColor.needsUpdate = true;
    if (crown2Inst.instanceColor) crown2Inst.instanceColor.needsUpdate = true;

    this.scene.add(trunkInst, crown1Inst, crown2Inst);
  }

  private buildFerryMesh(): THREE.Group {
    const g = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x7c4e2a, roughness: 0.85 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xc29763, roughness: 0.82 });
    const cabMat = new THREE.MeshStandardMaterial({ color: 0xf8f3e6, roughness: 0.72 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.65 });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(30, 5.2, 54), hullMat);
    hull.position.set(0, 1.8, 0);
    hull.castShadow = true;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(26, 1.2, 48), deckMat);
    deck.position.set(0, 4.6, 0);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 12), cabMat);
    cabin.position.set(8, 10, -4);
    cabin.castShadow = true;
    const cRoof = new THREE.Mesh(new THREE.BoxGeometry(12, 1.6, 14), roofMat);
    cRoof.position.set(8, 15.6, -4);
    // Cute tiny blue car waiting on the ferry!
    const car = new THREE.Mesh(
      new THREE.BoxGeometry(9.5, 5.5, 16),
      new THREE.MeshStandardMaterial({ color: 0x2f7ec4, roughness: 0.45 })
    );
    car.position.set(-4.5, 7.6, 6);
    car.castShadow = true;

    g.add(hull, deck, cabin, cRoof, car);
    return g;
  }

  private buildSteamerMesh(): THREE.Group {
    const g = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const red = new THREE.MeshStandardMaterial({ color: 0xc93832, roughness: 0.55 });
    const win = new THREE.MeshStandardMaterial({ color: 0x2d4b6a, roughness: 0.25 });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(92, 9, 28), white);
    hull.position.set(0, 3.5, 0);
    hull.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(94, 2.2, 29), red);
    stripe.position.set(0, 5.2, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(58, 9, 22), white);
    upper.position.set(-4, 12.5, 0);
    upper.castShadow = true;
    const windows = new THREE.Mesh(new THREE.BoxGeometry(50, 3.2, 22.8), win);
    windows.position.set(-4, 13.5, 0);
    const pilot = new THREE.Mesh(new THREE.BoxGeometry(14, 7.5, 14), white);
    pilot.position.set(16, 20.5, 0);
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 12, 10), red);
    funnel.position.set(-14, 22.5, 0);
    g.add(hull, stripe, upper, windows, pilot, funnel);
    return g;
  }

  private buildHurvinekMesh(): THREE.Group {
    const g = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: 0xb92222, roughness: 0.52 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf6ecd0, roughness: 0.62 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x6b7075, roughness: 0.72 });
    const winMat = new THREE.MeshStandardMaterial({ color: 0x2d445c, roughness: 0.25 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.85 });

    // Classic M131 "Hurvínek" red lower body + cream window band + rounded grey roof
    const lower = new THREE.Mesh(new THREE.BoxGeometry(64, 9.5, 19), redMat);
    lower.position.set(0, 7.2, 0);
    lower.castShadow = true;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(64, 7.8, 19), creamMat);
    upper.position.set(0, 15.8, 0);
    upper.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(65, 3.8, 18.2), roofMat);
    roof.position.set(0, 21.4, 0);
    roof.castShadow = true;
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(52, 4.6, 19.6), winMat);
    winBand.position.set(0, 16.0, 0);
    const windF = new THREE.Mesh(new THREE.BoxGeometry(64.8, 4.6, 14), winMat);
    windF.position.set(0, 16.0, 0);

    for (const wx of [-19, 19]) {
      for (const wz of [-8.5, 8.5]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 2.2, 10), wheelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, 3.4, wz);
        g.add(w);
      }
    }
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
    );
    lamp.position.set(32.5, 8.5, 0);
    g.add(lower, upper, roof, winBand, windF, lamp);
    return g;
  }

  private buildCyclists(): void {
    const samplers = buildCyclewaySamplers(this.mapData);
    const jerseys = [0x2563eb, 0xe11d48, 0x16a34a, 0xd97706];
    for (let i = 0; i < 4; i++) {
      const sampler = samplers[i % samplers.length];
      if (!sampler || sampler.totalLen < 40) continue;
      const g = new THREE.Group();
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
      const wF = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.75, 6, 12), wheelMat);
      wF.rotation.y = Math.PI / 2;
      wF.position.set(0, 4.8, 7.2);
      const wR = wF.clone();
      wR.position.z = -7.2;
      const rider = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 9.2, 4.4),
        new THREE.MeshStandardMaterial({ color: jerseys[i % jerseys.length], roughness: 0.7 })
      );
      rider.position.set(0, 14.5, -1.0);
      rider.rotation.x = 0.25;
      rider.castShadow = true;
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(3.5, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
      );
      helmet.position.set(0, 21.8, 0.6);
      g.add(wF, wR, rider, helmet);
      this.scene.add(g);

      this.cyclists.push({
        mesh: g,
        sampler,
        dist: (i / 4) * sampler.totalLen,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 62 + (i % 3) * 18,
      });
    }
  }

  private buildPeacockMesh(): { group: THREE.Group; tail: THREE.Mesh } {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0f5c99, roughness: 0.35, metalness: 0.25 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(4.5, 10, 8), bodyMat);
    body.scale.set(0.85, 0.9, 1.3);
    body.position.set(0, 5.2, 0);
    body.castShadow = true;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 8, 8), bodyMat);
    neck.position.set(0, 10.2, 3.6);
    const head = new THREE.Mesh(new THREE.SphereGeometry(1.9, 8, 8), bodyMat);
    head.position.set(0, 14.5, 4.2);

    // Colorful fanned tail texture
    const tc = document.createElement('canvas');
    tc.width = 128;
    tc.height = 128;
    const ctx = tc.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 120, 6, 64, 120, 118);
    grad.addColorStop(0, '#0f766e');
    grad.addColorStop(0.55, '#15803d');
    grad.addColorStop(1, '#22c55e');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(64, 120, 118, Math.PI, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + 0.25 + (i / 8) * (Math.PI - 0.5);
      const ex = 64 + Math.cos(a) * 86;
      const ey = 120 + Math.sin(a) * 86;
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.arc(ex, ey, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(ex, ey, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const tailTex = new THREE.CanvasTexture(tc);
    tailTex.colorSpace = THREE.SRGBColorSpace;
    const tail = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 18),
      new THREE.MeshStandardMaterial({
        map: tailTex,
        transparent: true,
        alphaTest: 0.2,
        side: THREE.DoubleSide,
        roughness: 0.55,
      })
    );
    tail.position.set(0, 12, -5.5);
    g.add(body, neck, head, tail);
    return { group: g, tail };
  }

  private buildCollectibles(): void {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd24c,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      metalness: 0.72,
      roughness: 0.22,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    for (const col of COLLECTIBLES) {
      const g = new THREE.Group();
      const baseRing = new THREE.Mesh(new THREE.RingGeometry(10, 14, 24), glowMat);
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.y = 0.6;
      const token = new THREE.Mesh(new THREE.OctahedronGeometry(6.8, 0), goldMat);
      token.position.y = 14;
      token.castShadow = true;
      g.add(baseRing, token);
      g.position.set(col.pos.x, getTerrainY(this.mapData, col.pos.x, col.pos.y), col.pos.y);
      this.scene.add(g);
      this.collectibleMeshes[col.id] = g;
    }
  }

  private findNearestRailDist(pos: Vec2): number {
    let bestD = 0;
    let bestDist = Infinity;
    for (let d = 0; d <= this.railSampler.totalLen; d += 12) {
      const s = samplePolyline(this.railSampler, d);
      const dist = Math.hypot(s.x - pos.x, s.z - pos.y);
      if (dist < bestDist) {
        bestDist = dist;
        bestD = d;
      }
    }
    return bestD;
  }

  // ---------------------------------------------------------------------------
  // Public Control API
  // ---------------------------------------------------------------------------

  public setTimeOfDay(tod: TimeOfDay): void {
    if (this.currentTod === tod) return;
    this.currentTod = tod;
    const p = TIME_PALETTES[tod];
    this.skyMat.uniforms.topColor.value.setHex(p.skyTop);
    this.skyMat.uniforms.bottomColor.value.setHex(p.skyBottom);
    this.fog.color.setHex(p.fog);
    this.fog.density = p.fogDensity;
    this.sun.color.setHex(p.sunColor);
    this.sun.intensity = p.sunIntensity;
    this.hemi.color.setHex(p.hemiSky);
    this.hemi.groundColor.setHex(p.hemiGround);
    this.hemi.intensity = p.hemiIntensity;
    this.renderer.toneMappingExposure = p.exposure;
  }

  public setHero(heroId: HeroId): void {
    if (this.currentHeroId === heroId) return;
    this.currentHeroId = heroId;
    const h = HEROES[heroId];
    this.heroRig.torsoColor.color.set(h.shirtColor);
    this.heroRig.accentColor.color.set(h.accentColor);
    this.heroRig.hairColor.color.set(h.hairColor);
    this.heroRig.pantsColor.color.set(h.pantsColor);
    this.heroRig.packColor.color.set(h.backpackColor);
    this.heroRig.ponytail.visible = heroId === 'tereza';
    this.heroRig.bikerTorso.color.set(h.shirtColor);
    this.heroRig.bikerHair.color.set(h.hairColor);
    this.heroRig.bikerPonytail.visible = heroId === 'tereza';
  }

  public orbitBy(dyaw: number, dpitch: number): void {
    this.camYaw += dyaw;
    this.camPitch = clamp(this.camPitch + dpitch, 0.24, 1.15);
  }

  public zoomBy(delta: number): void {
    this.camDist = clamp(this.camDist + delta, 140, 620);
  }

  public getCameraYaw(): number {
    return this.camYaw;
  }

  public triggerBellRipple(x: number, z: number): void {
    const geo = new THREE.RingGeometry(4, 9, 32);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffc83d,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, getTerrainY(this.mapData, x, z) + 1.2, z);
    this.scene.add(mesh);
    this.bellRipples.push({ mesh, age: 0, life: 0.85 });
  }

  public setClickTarget(pos: Vec2 | null): void {
    this.clickTargetPos = pos ? { ...pos } : null;
    this.clickRing.visible = Boolean(pos);
    if (pos) {
      this.clickRing.position.set(pos.x, getTerrainY(this.mapData, pos.x, pos.y) + 0.6, pos.y);
    }
  }

  public raycastGround(clientX: number, clientY: number): Vec2 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    return { x: hit.x, y: hit.z };
  }

  public projectToScreen(wx: number, wy: number, wz: number): ProjectedPoint {
    const v = new THREE.Vector3(wx, wy, wz);
    v.project(this.camera);
    const visible = v.z >= -1 && v.z <= 1;
    return {
      x: (v.x * 0.5 + 0.5) * this.viewW,
      y: (-v.y * 0.5 + 0.5) * this.viewH,
      visible,
      depth: v.z,
    };
  }

  public snapCameraTo(pos: Vec2): void {
    this.smoothTarget.set(pos.x, getTerrainY(this.mapData, pos.x, pos.y) + 14, pos.y);
  }

  public resize(width: number, height: number): void {
    if (this.disposed) return;
    this.viewW = Math.max(320, Math.floor(width));
    this.viewH = Math.max(240, Math.floor(height));
    this.camera.aspect = this.viewW / this.viewH;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.viewW, this.viewH);
  }

  public update(dt: number, state: Scene3DFrameInput): void {
    if (this.disposed) return;
    this.time += dt;
    this.setTimeOfDay(state.timeOfDay);
    this.setHero(state.heroId);

    // 1. Water shimmer
    this.waterTex.offset.x = (this.time * 0.018) % 1;
    this.waterTex.offset.y = Math.sin(this.time * 0.35) * 0.04;
    if (this.fountainWater) {
      this.fountainWater.scale.setScalar(1 + Math.sin(this.time * 2.8) * 0.02);
    }

    // 2. Waving flags
    this.animatedFlags.forEach((flag, idx) => {
      const pos = flag.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const wave = Math.sin(this.time * 4.2 + lx * 0.45 + idx) * (0.35 + (lx + 8) * 0.06);
        pos.setZ(i, wave);
      }
      pos.needsUpdate = true;
    });

    // 3. Brewery chimney smoke puffs
    this.smokeTimer += dt;
    if (this.smokeTimer > 0.65) {
      this.smokeTimer = 0;
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(5.5, 7, 6),
        new THREE.MeshBasicMaterial({ color: 0xf4f0e8, transparent: true, opacity: 0.46 })
      );
      puff.position.copy(this.chimneyTop);
      this.scene.add(puff);
      this.smokePuffs.push({ mesh: puff, age: 0, life: 4.2, vx: 11 + Math.random() * 5, vz: -4 + Math.random() * 8 });
    }
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const p = this.smokePuffs[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.smokePuffs.splice(i, 1);
      } else {
        const t = p.age / p.life;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += 14 * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.scale.setScalar(1 + t * 2.4);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - t);
      }
    }

    // 4. Přívoz ferry shuttling smoothly between south & north docks
    const south = this.mapData.ferryDock;
    const north = this.mapData.ferryNorthDock ?? { x: south.x + 35, y: south.y - 270 };
    const ferryT = (Math.sin(this.time * 0.24) + 1) * 0.5;
    // Slight pause near docks
    const smoothT = ferryT * ferryT * (3 - 2 * ferryT);
    const fx = lerp(south.x, north.x, smoothT);
    const fz = lerp(south.y - 42, north.y + 42, smoothT);
    this.ferryMesh.position.set(fx, -1.0 + Math.sin(this.time * 2.0) * 0.35, fz);
    this.ferryMesh.rotation.y = Math.atan2(north.x - south.x, north.y - south.y);

    // 5. Sightseeing river steamer gliding along Labe
    const sDist = ((this.time * 42) % (this.mapData.width + 640)) - 320;
    const sNorth = getRealLabeNorthY(this.mapData, sDist);
    const sSouth = getRealLabeShoreY(this.mapData, sDist);
    const sZ = lerp(sNorth, sSouth, 0.38);
    const nextN = getRealLabeNorthY(this.mapData, sDist + 30);
    const nextS = getRealLabeShoreY(this.mapData, sDist + 30);
    const nextZ = lerp(nextN, nextS, 0.38);
    this.steamerMesh.position.set(sDist, -1.0 + Math.sin(this.time * 1.6) * 0.28, sZ);
    this.steamerMesh.rotation.y = -Math.atan2(nextZ - sZ, 30);

    // 6. M131 "Hurvínek" railcar along main track
    if (this.trainPause > 0) {
      this.trainPause -= dt;
    } else {
      const distToStation = Math.abs(this.trainDist - this.stationDist);
      const speed = distToStation < 140 ? lerp(32, 108, distToStation / 140) : 108;
      this.trainDist += this.trainDir * speed * dt;
      if (this.trainDist >= this.railSampler.totalLen - 80) {
        this.trainDir = -1;
        this.trainPause = 2.0;
      } else if (this.trainDist <= 80) {
        this.trainDir = 1;
        this.trainPause = 2.0;
      } else if (distToStation < 6 && Math.sin(this.time * 0.2) > 0.95) {
        this.trainPause = 1.6;
      }
    }
    const ts = samplePolyline(this.railSampler, this.trainDist);
    this.trainGroup.position.set(ts.x, 0.35, ts.z);
    this.trainGroup.rotation.y = -ts.angle + (this.trainDir === -1 ? Math.PI : 0);

    // 7. Ambient cyclists on Labská stezka
    for (const cy of this.cyclists) {
      cy.dist += cy.dir * cy.speed * dt;
      if (cy.dist >= cy.sampler.totalLen) {
        cy.dist = cy.sampler.totalLen;
        cy.dir = -1;
      } else if (cy.dist <= 0) {
        cy.dist = 0;
        cy.dir = 1;
      }
      const sp = samplePolyline(cy.sampler, cy.dist);
      cy.mesh.position.set(sp.x, getTerrainY(this.mapData, sp.x, sp.z), sp.z);
      cy.mesh.rotation.y = -sp.angle + Math.PI / 2 + (cy.dir === -1 ? Math.PI : 0);
    }

    // 8. Peacock Ferdinand strutting in Zámecký park
    const dxP = this.peacockTarget.x - this.peacockPos.x;
    const dzP = this.peacockTarget.y - this.peacockPos.y;
    const dP = Math.hypot(dxP, dzP);
    if (dP < 8) {
      const pz = this.mapData.peacockZone;
      this.peacockTarget = {
        x: pz.x + 28 + Math.random() * (pz.w - 56),
        y: pz.y + 28 + Math.random() * (pz.h - 56),
      };
    } else {
      this.peacockPos.x += (dxP / dP) * 26 * dt;
      this.peacockPos.y += (dzP / dP) * 26 * dt;
      this.peacockGroup.rotation.y = Math.atan2(dxP, dzP);
    }
    this.peacockGroup.position.set(
      this.peacockPos.x,
      getTerrainY(this.mapData, this.peacockPos.x, this.peacockPos.y) + Math.abs(Math.sin(this.time * 5)) * 0.6,
      this.peacockPos.y
    );
    this.peacockTail.scale.set(
      0.85 + Math.sin(this.time * 1.4) * 0.25,
      0.85 + Math.sin(this.time * 1.4) * 0.2,
      1
    );

    // 9. Hero animation (walking OR biking)
    const hy = getTerrainY(this.mapData, state.playerPos.x, state.playerPos.y);
    this.heroRig.root.position.set(state.playerPos.x, hy, state.playerPos.y);
    const dirLen = Math.hypot(state.playerDir.x, state.playerDir.y);
    if (dirLen > 0.01) {
      this.heroRig.root.rotation.y = Math.atan2(state.playerDir.x, state.playerDir.y);
    }
    this.heroRig.walker.visible = !state.onBike;
    this.heroRig.biker.visible = state.onBike;
    if (state.onBike) {
      if (state.isMoving) {
        this.heroRig.wheelF.rotation.x += dt * 13;
        this.heroRig.wheelR.rotation.x += dt * 13;
        this.heroRig.biker.rotation.z = Math.sin(this.time * 9) * 0.04;
      } else {
        this.heroRig.biker.rotation.z = 0;
      }
    } else if (state.isMoving) {
      const swing = Math.sin(this.time * 12) * 0.62;
      this.heroRig.legL.rotation.x = swing;
      this.heroRig.legR.rotation.x = -swing;
      this.heroRig.armL.rotation.x = -swing * 0.7;
      this.heroRig.armR.rotation.x = swing * 0.7;
      this.heroRig.walker.position.y = Math.abs(Math.sin(this.time * 12)) * 1.6;
    } else {
      this.heroRig.legL.rotation.x = 0;
      this.heroRig.legR.rotation.x = 0;
      this.heroRig.armL.rotation.x = 0;
      this.heroRig.armR.rotation.x = 0;
      this.heroRig.walker.position.y = Math.sin(this.time * 2.5) * 0.35;
    }

    // 10. NPC idle bobbing & turning to face nearby player
    for (const id of Object.keys(this.npcMeshes) as NpcId[]) {
      const m = this.npcMeshes[id];
      const np = state.npcPositions[id];
      const ny = getTerrainY(this.mapData, np.x, np.y);
      m.position.set(np.x, ny + Math.sin(this.time * 2.4 + np.x * 0.05) * 0.45, np.y);
      const dist = Math.hypot(state.playerPos.x - np.x, state.playerPos.y - np.y);
      if (dist < 220) {
        m.rotation.y = Math.atan2(state.playerPos.x - np.x, state.playerPos.y - np.y);
      }
    }

    // 11. Floating collectibles
    for (const col of COLLECTIBLES) {
      const m = this.collectibleMeshes[col.id];
      if (!m) continue;
      const found = state.collectiblesFound.includes(col.id);
      m.visible = !found;
      if (!found) {
        const token = m.children[1];
        if (token) {
          token.rotation.y += dt * 1.8;
          token.position.y = 14 + Math.sin(this.time * 3.0 + col.pos.x) * 3.2;
        }
      }
    }

    // 12. Bell ripple rings
    for (let i = this.bellRipples.length - 1; i >= 0; i--) {
      const r = this.bellRipples[i];
      r.age += dt;
      if (r.age >= r.life) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.bellRipples.splice(i, 1);
      } else {
        const t = r.age / r.life;
        r.mesh.scale.setScalar(1 + t * 24);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
      }
    }

    // 13. Click target pulse
    if (this.clickTargetPos && this.clickRing.visible) {
      const s = 0.85 + Math.sin(this.time * 7) * 0.18;
      this.clickRing.scale.setScalar(s);
    }

    // 14. Camera follow (scenic orbit on title screen!)
    if (state.isTitle) {
      const tx = 1180 + Math.sin(this.time * 0.11) * 300;
      const tz = 1160 + Math.cos(this.time * 0.08) * 180;
      this.smoothTarget.lerp(new THREE.Vector3(tx, 18, tz), Math.min(1, dt * 3));
      const yaw = 0.25 + Math.sin(this.time * 0.06) * 0.35;
      const dist = 540;
      const pitch = 0.44;
      this.camera.position.set(
        this.smoothTarget.x + Math.sin(yaw) * Math.cos(pitch) * dist,
        this.smoothTarget.y + Math.sin(pitch) * dist,
        this.smoothTarget.z + Math.cos(yaw) * Math.cos(pitch) * dist
      );
      this.camera.lookAt(this.smoothTarget.x, this.smoothTarget.y, this.smoothTarget.z - 80);
    } else {
      const goal = new THREE.Vector3(state.playerPos.x, hy + 16, state.playerPos.y);
      this.smoothTarget.lerp(goal, Math.min(1, dt * 7.5));
      const cx = this.smoothTarget.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
      const cy = Math.max(
        18,
        this.smoothTarget.y + Math.sin(this.camPitch) * this.camDist
      );
      const cz = this.smoothTarget.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(this.smoothTarget);
    }

    // Keep shadow frustum locked cleanly around camera target for sharp shadows!
    const pal = TIME_PALETTES[this.currentTod];
    this.sun.target.position.copy(this.smoothTarget);
    this.sun.position.copy(this.smoothTarget).add(pal.sunDir);
    this.sun.target.updateMatrixWorld();

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.grassTex.dispose();
    this.waterTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export type LandmarkMapAnchor = Record<LandmarkId, { pos: Vec2; interactPos: Vec2 }>;
