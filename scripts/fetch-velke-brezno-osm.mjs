import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_FILE = path.resolve(__dirname, '../src/data/velkeBreznoMap.json');

// Exact 1:1 metric bounding box covering real Velké Březno core
// dX ≈ 1016 m, dY ≈ 1024 m -> 2400 x 2420 px (~2.36 px/m, zero distortion!)
const BBOX = {
  minLat: 50.6606,
  maxLat: 50.6698,
  minLon: 14.1352,
  maxLon: 14.1496,
};

const REF_LAT = 50.665;
const COS_LAT = Math.cos((REF_LAT * Math.PI) / 180);
const METERS_PER_DEG_LAT = 111320;
const METERS_PER_DEG_LON = METERS_PER_DEG_LAT * COS_LAT;

const REAL_W_M = (BBOX.maxLon - BBOX.minLon) * METERS_PER_DEG_LON;
const REAL_H_M = (BBOX.maxLat - BBOX.minLat) * METERS_PER_DEG_LAT;
const WORLD_W = 2400;
const SCALE = WORLD_W / REAL_W_M; // px per meter (~2.362)
const WORLD_H = Math.round(REAL_H_M * SCALE); // ~2420

console.log(
  `1:1 metric projection: ${REAL_W_M.toFixed(1)}m x ${REAL_H_M.toFixed(1)}m -> ${WORLD_W} x ${WORLD_H} px (scale=${SCALE.toFixed(3)} px/m)`
);

function project(lat, lon) {
  const x = (lon - BBOX.minLon) * METERS_PER_DEG_LON * SCALE;
  const y = (BBOX.maxLat - lat) * METERS_PER_DEG_LAT * SCALE;
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function roundPt(p) {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// ---------- Exact Liang-Barsky polyline clipping ----------
function clipSegment(p0, p1, xmin, ymin, xmax, ymax) {
  let t0 = 0;
  let t1 = 1;
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const checks = [
    [-dx, p0.x - xmin],
    [dx, xmax - p0.x],
    [-dy, p0.y - ymin],
    [dy, ymax - p0.y],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return [
    { x: p0.x + t0 * dx, y: p0.y + t0 * dy },
    { x: p0.x + t1 * dx, y: p0.y + t1 * dy },
  ];
}

function clipPolyline(pts, xmin = 0, ymin = 0, xmax = WORLD_W, ymax = WORLD_H) {
  const chains = [];
  let cur = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = clipSegment(pts[i], pts[i + 1], xmin, ymin, xmax, ymax);
    if (!seg) {
      if (cur && cur.length >= 2) chains.push(cur.map(roundPt));
      cur = null;
      continue;
    }
    const [a, b] = seg;
    if (!cur) {
      cur = [a, b];
    } else if (dist(cur[cur.length - 1], a) < 2) {
      cur.push(b);
    } else {
      if (cur.length >= 2) chains.push(cur.map(roundPt));
      cur = [a, b];
    }
  }
  if (cur && cur.length >= 2) chains.push(cur.map(roundPt));
  return chains;
}

// ---------- Exact Sutherland-Hodgman polygon clipping ----------
function clipPolygon(subject, xmin = 0, ymin = 0, xmax = WORLD_W, ymax = WORLD_H) {
  const edges = [
    { inside: (p) => p.x >= xmin, intersect: (a, b) => ({ x: xmin, y: a.y + ((b.y - a.y) * (xmin - a.x)) / (b.x - a.x || 1e-9) }) },
    { inside: (p) => p.x <= xmax, intersect: (a, b) => ({ x: xmax, y: a.y + ((b.y - a.y) * (xmax - a.x)) / (b.x - a.x || 1e-9) }) },
    { inside: (p) => p.y >= ymin, intersect: (a, b) => ({ x: a.x + ((b.x - a.x) * (ymin - a.y)) / (b.y - a.y || 1e-9), y: ymin }) },
    { inside: (p) => p.y <= ymax, intersect: (a, b) => ({ x: a.x + ((b.x - a.x) * (ymax - a.y)) / (b.y - a.y || 1e-9), y: ymax }) },
  ];

  let output = subject.slice();
  for (const edge of edges) {
    if (output.length === 0) break;
    const input = output;
    output = [];
    for (let i = 0; i < input.length; i++) {
      const curr = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      const currIn = edge.inside(curr);
      const prevIn = edge.inside(prev);
      if (currIn) {
        if (!prevIn) output.push(edge.intersect(prev, curr));
        output.push(curr);
      } else if (prevIn) {
        output.push(edge.intersect(prev, curr));
      }
    }
  }
  // Remove consecutive near-duplicates
  const cleaned = [];
  for (const p of output) {
    const rp = roundPt(p);
    if (cleaned.length === 0 || dist(cleaned[cleaned.length - 1], rp) > 1.5) {
      cleaned.push(rp);
    }
  }
  if (cleaned.length >= 2 && dist(cleaned[0], cleaned[cleaned.length - 1]) < 1.5) {
    cleaned.pop();
  }
  return cleaned;
}

function pointInPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function classifyRoad(tags = {}) {
  const hw = tags.highway || '';
  const name = (tags.name || '').toLowerCase();
  if (hw === 'cycleway' || tags.bicycle === 'designated' || name.includes('labsk')) {
    return 'cycleway';
  }
  if (['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'trunk'].includes(hw)) {
    return 'main';
  }
  if (['footway', 'path', 'pedestrian', 'steps', 'track'].includes(hw)) {
    return 'footway';
  }
  if (hw === 'service') return 'service';
  return 'local';
}

// Verified exact real-world Labe bank coordinates around Velké Březno (fallback if Overpass fails way 30788644)
const VERIFIED_LABE_SOUTH = [
  [50.67089, 14.13494],
  [50.66950, 14.13694],
  [50.66869, 14.13886],
  [50.66790, 14.14182],
  [50.66761, 14.14367],
  [50.66722, 14.14536],
  [50.66717, 14.14584],
  [50.66678, 14.14869],
  [50.66657, 14.15138],
];
const VERIFIED_LABE_NORTH = [
  [50.67125, 14.13660],
  [50.67024, 14.13830],
  [50.66951, 14.13982],
  [50.66886, 14.14223],
  [50.66822, 14.14606],
  [50.66817, 14.14636],
  [50.66789, 14.14919],
  [50.66776, 14.15082],
];

function buildVerifiedAnchors(pitchRect) {
  // Exact real-world GPS coordinates verified directly against OpenStreetMap
  const zamekP = project(50.66248, 14.13854);   // Nový Zámek Velké Březno, Zámecká 63
  const pivovarP = project(50.66520, 14.13885); // Pivovar Březňák, Pivovarská (near Starý zámek 50.66636, 14.13983)
  const babickaP = project(50.66460, 14.14057); // Zahradnictví Kolev, Klášterní 55 (OSM node 2295164811)
  const coopP = project(50.66402, 14.14196);    // Coop Jednota & AlzaBox (OSM node)
  const uradP = project(50.66403, 14.14280);    // Obecní úřad, Děčínská 211 (OSM node)
  const tivoliP = project(50.66606, 14.14402);  // Restaurace Tivoli, Alej sportovců 148 (OSM node)
  const jiskraCenter = pitchRect
    ? { x: pitchRect.x + pitchRect.w / 2, y: pitchRect.y + pitchRect.h / 2 }
    : project(50.66648, 14.14557);              // FK Jiskra Velké Březno (OSM way 113804818)
  const privozP = project(50.66717, 14.14584);  // Přívoz Velké Březno (OSM ferry_terminal south)
  const nadraziP = project(50.66423, 14.14630); // Žst. Velké Březno & ZMŽ T3 (OSM station)
  const ropikP = project(50.66750, 14.14135);   // Bunkr Řopík O3/23/A-160 Z na Labské stezce (OSM way)
  const skola1P = project(50.66251, 14.14200);  // ZŠ Velké Březno, hlavní budova, Školní 87 (OSM node 2295165177)
  const jidelnaP = project(50.66222, 14.14232); // Školní jídelna hned u ZŠ Školní 87 (vedlejší pavilon / Školní 439)
  const skola2P = project(50.66148, 14.14178);  // Stará národní škola (nižší stupeň), Školní 228 (OSM node 2295164131)
  const skolkaP = project(50.66490, 14.14290);  // MŠ Velké Březno, Alej sportovců 286 (OSM node 2295164358)

  function makeAnchor(id, pos, w, h, offsetX, offsetY) {
    return {
      id,
      pos: roundPt(pos),
      interactPos: {
        x: Math.round(clamp(pos.x + offsetX, 80, WORLD_W - 80)),
        y: Math.round(clamp(pos.y + offsetY, 80, WORLD_H - 80)),
      },
      footprint: {
        x: Math.round(pos.x - w / 2),
        y: Math.round(pos.y - h / 2),
        w: Math.round(w),
        h: Math.round(h),
      },
    };
  }

  return {
    zamek: makeAnchor('zamek', zamekP, 150, 102, 40, 78),
    pivovar: makeAnchor('pivovar', pivovarP, 156, 100, 96, 12),
    babicka: makeAnchor('babicka', babickaP, 104, 72, -76, 0),
    coop: makeAnchor('coop', coopP, 96, 68, -10, 56),
    urad: makeAnchor('urad', uradP, 104, 72, 10, 58),
    tivoli: makeAnchor('tivoli', tivoliP, 108, 72, -10, 56),
    jiskra: pitchRect
      ? {
          id: 'jiskra',
          pos: roundPt(jiskraCenter),
          interactPos: {
            x: Math.round(clamp(pitchRect.x - 16, 80, WORLD_W - 80)),
            y: Math.round(clamp(jiskraCenter.y + 18, 80, WORLD_H - 80)),
          },
          footprint: {
            x: Math.round(pitchRect.x),
            y: Math.round(pitchRect.y),
            w: Math.round(pitchRect.w),
            h: Math.round(pitchRect.h),
          },
        }
      : makeAnchor('jiskra', jiskraCenter, 220, 145, -124, 22),
    privoz: makeAnchor('privoz', privozP, 86, 48, -18, 52),
    nadrazi: makeAnchor('nadrazi', nadraziP, 128, 72, -62, 54),
    ropik: makeAnchor('ropik', ropikP, 62, 50, -6, 52),
    skola1: makeAnchor('skola1', skola1P, 114, 70, -76, -6),
    jidelna: makeAnchor('jidelna', jidelnaP, 88, 56, 60, 26),
    skola2: makeAnchor('skola2', skola2P, 108, 66, -68, 20),
    skolka: makeAnchor('skolka', skolkaP, 106, 68, -64, 18),
  };
}

function rectIntersects(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function pointInRect(p, r, pad = 0) {
  return p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
}

function getPolygonBounds(pts) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: Math.round(minX), y: Math.round(minY), w: Math.round(maxX - minX), h: Math.round(maxY - minY) };
}

function ensureSafeInteractPos(pos, colliders, labePoly) {
  let candidate = { x: pos.x, y: pos.y };
  const isBlocked = (pt) => {
    if (pt.x < 50 || pt.x > WORLD_W - 50 || pt.y < 50 || pt.y > WORLD_H - 50) return true;
    if (labePoly && labePoly.length >= 3 && pointInPolygon(pt, labePoly)) return true;
    return colliders.some((c) => pointInRect(pt, c, 20));
  };
  if (!isBlocked(candidate)) return roundPt(candidate);

  // Spiral search for nearest guaranteed walkable spot
  for (let r = 18; r <= 180; r += 14) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const test = {
        x: Math.round(pos.x + Math.cos(ang) * r),
        y: Math.round(pos.y + Math.sin(ang) * r),
      };
      if (!isBlocked(test)) return test;
    }
  }
  return roundPt(candidate);
}

function computeStreetSigns(roads, anchors) {
  const wanted = ['Ústecká', 'Děčínská', 'Zámecká', 'Pivovarská', 'Klášterní', 'Školní', 'Alej sportovců'];
  const signs = [];
  const used = [];

  for (const targetName of wanted) {
    const matches = roads.filter((r) => (r.name || '').trim() === targetName && r.points.length >= 2);
    if (matches.length === 0) continue;

    // Pick longest segment midpoint that avoids landmark labels/interactPos
    let bestPt = null;
    let bestScore = -Infinity;
    for (const r of matches) {
      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const segLen = dist(a, b);
        if (segLen < 25) continue;
        const mid = { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) };
        if (mid.x < 110 || mid.x > WORLD_W - 110 || mid.y < 110 || mid.y > WORLD_H - 110) continue;

        let minAnchorDist = Infinity;
        for (const anc of Object.values(anchors)) {
          minAnchorDist = Math.min(minAnchorDist, dist(mid, anc.interactPos), dist(mid, anc.pos));
        }
        let minSignDist = Infinity;
        for (const s of used) {
          minSignDist = Math.min(minSignDist, dist(mid, s));
        }
        const score = Math.min(segLen, 180) + Math.min(minAnchorDist, 140) * 1.4 + Math.min(minSignDist, 180);
        if (score > bestScore) {
          bestScore = score;
          bestPt = mid;
        }
      }
    }
    if (bestPt) {
      signs.push({ name: targetName, x: bestPt.x, y: bestPt.y });
      used.push(bestPt);
    }
  }

  // Add Labská stezka near the real river bank
  const labskaPt = project(50.6673, 14.1426);
  signs.push({ name: 'Labská stezka', x: Math.round(labskaPt.x), y: Math.round(labskaPt.y + 30) });

  return signs;
}

function buildColliders(anchors, buildings, labePoly) {
  const colliders = [];
  for (const anc of Object.values(anchors)) {
    // Allow walking onto football pitch, ferry dock, and around ropik freely
    if (anc.id === 'jiskra' || anc.id === 'privoz') continue;
    const f = anc.footprint;
    const pad = anc.id === 'ropik' ? 10 : 8;
    colliders.push({
      x: f.x + pad,
      y: f.y + pad,
      w: Math.max(20, f.w - pad * 2),
      h: Math.max(20, f.h - pad * 2),
    });
  }

  // Add clipped OSM buildings as real colliders, skipping those right on top of landmarks or interact spots
  for (const b of buildings) {
    if (!b.points || b.points.length < 3) continue;
    const rect = getPolygonBounds(b.points);
    if (rect.w < 18 || rect.h < 18 || rect.w > 260 || rect.h > 220) continue;
    // Skip buildings overlapping bespoke landmarks or Jiskra pitch
    const overlapsLandmark = Object.values(anchors).some((anc) =>
      rectIntersects(rect, {
        x: anc.footprint.x - 10,
        y: anc.footprint.y - 10,
        w: anc.footprint.w + 20,
        h: anc.footprint.h + 20,
      })
    );
    if (overlapsLandmark) continue;
    const blocksInteract = Object.values(anchors).some((anc) => pointInRect(anc.interactPos, rect, 28));
    if (blocksInteract) continue;
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    if (labePoly && labePoly.length >= 3 && pointInPolygon({ x: cx, y: cy }, labePoly)) continue;
    colliders.push({
      x: rect.x + 3,
      y: rect.y + 3,
      w: Math.max(12, rect.w - 6),
      h: Math.max(12, rect.h - 6),
    });
    if (colliders.length >= 160) break;
  }
  return colliders;
}

function generateTrees(parkPolygons, riverPolygons, buildings, roads, anchors, jiskraPitch) {
  const trees = [];
  let seed = 18450624;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function nearRoad(pt, threshold = 32) {
    for (const r of roads) {
      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i], b = r.points[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len2 = dx * dx + dy * dy || 1;
        const t = clamp(((pt.x - a.x) * dx + (pt.y - a.y) * dy) / len2, 0, 1);
        if (Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy)) < threshold) return true;
      }
    }
    return false;
  }

  for (let i = 0; i < 900; i++) {
    const pt = {
      x: 40 + rand() * (WORLD_W - 80),
      y: 40 + rand() * (WORLD_H - 80),
    };
    const inPark = parkPolygons.some(
      (p) => (p.kind === 'park' || p.kind === 'forest' || p.kind === 'meadow') && pointInPolygon(pt, p.points)
    );
    if (!inPark && rand() > 0.22) continue;
    if (riverPolygons.some((w) => pointInPolygon(pt, w.points))) continue;
    if (buildings.some((b) => pointInPolygon(pt, b.points))) continue;
    if (pointInRect(pt, jiskraPitch, 20)) continue;
    if (Object.values(anchors).some((a) => pointInRect(pt, a.footprint, 26) || dist(pt, a.interactPos) < 44)) continue;
    if (nearRoad(pt, 30)) continue;
    if (trees.some((t) => Math.hypot(t.x - pt.x, t.y - pt.y) < 36)) continue;

    trees.push({
      x: Math.round(pt.x),
      y: Math.round(pt.y),
      r: Math.round(14 + rand() * 14),
      shade: Math.round(rand() * 100) / 100,
    });
    if (trees.length >= 210) break;
  }
  return trees;
}

async function fetchOverpass() {
  const query = `[out:json][timeout:30];
(
  way["highway"](${BBOX.minLat - 0.002},${BBOX.minLon - 0.003},${BBOX.maxLat + 0.002},${BBOX.maxLon + 0.003});
  way["railway"="rail"](${BBOX.minLat - 0.002},${BBOX.minLon - 0.003},${BBOX.maxLat + 0.002},${BBOX.maxLon + 0.003});
  way["building"](${BBOX.minLat - 0.001},${BBOX.minLon - 0.001},${BBOX.maxLat + 0.001},${BBOX.maxLon + 0.001});
  way["leisure"="park"](${BBOX.minLat - 0.002},${BBOX.minLon - 0.002},${BBOX.maxLat + 0.002},${BBOX.maxLon + 0.002});
  way["leisure"="pitch"](${BBOX.minLat - 0.001},${BBOX.minLon - 0.001},${BBOX.maxLat + 0.001},${BBOX.maxLon + 0.001});
  way["landuse"~"grass|forest|meadow|wood"](${BBOX.minLat - 0.001},${BBOX.minLon - 0.001},${BBOX.maxLat + 0.001},${BBOX.maxLon + 0.001});
  way["natural"="water"](${BBOX.minLat - 0.001},${BBOX.minLon - 0.001},${BBOX.maxLat + 0.001},${BBOX.maxLon + 0.001});
  way(30788644);
);
out geom;`;

  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];
  for (const url of endpoints) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 28000);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'VelkeBreznoExactMap/2.0',
        },
        body: 'data=' + encodeURIComponent(query),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json && Array.isArray(json.elements) && json.elements.length > 50) {
        console.log(`Fetched ${json.elements.length} OSM elements from ${url}`);
        return json.elements;
      }
    } catch (err) {
      console.warn(`Overpass ${url} failed:`, err.message);
    }
  }
  return null;
}

function buildFallbackRiver() {
  const south = VERIFIED_LABE_SOUTH.map(([lat, lon]) => project(lat, lon));
  const north = VERIFIED_LABE_NORTH.map(([lat, lon]) => project(lat, lon));
  const raw = [...south, ...north.slice().reverse()];
  return {
    south: south.map(roundPt),
    north: north.map(roundPt),
    poly: clipPolygon(raw),
  };
}

function extractRealLabe(elements) {
  const labeWay = elements.find((el) => el.id === 30788644 && el.geometry && el.geometry.length > 20);
  if (!labeWay) {
    console.warn('Way 30788644 not found in response, using verified bank coordinates.');
    return buildFallbackRiver();
  }
  const projected = labeWay.geometry.map((g) => project(g.lat, g.lon));
  const clipped = clipPolygon(projected);

  // Extract south and north banks cleanly from verified coordinates projected + clipped for shoreline collision
  const southPts = VERIFIED_LABE_SOUTH.map(([lat, lon]) => project(lat, lon));
  const northPts = VERIFIED_LABE_NORTH.map(([lat, lon]) => project(lat, lon));

  return {
    south: southPts.map(roundPt),
    north: northPts.map(roundPt),
    poly: clipped.length >= 4 ? clipped : buildFallbackRiver().poly,
  };
}

async function main() {
  const elements = await fetchOverpass();
  if (!elements) {
    throw new Error('Could not fetch real OSM data from Overpass API.');
  }

  const realLabe = extractRealLabe(elements);

  const roads = [];
  const rails = [];
  const buildings = [];
  const parkPolygons = [];
  const riverPolygons = [
    {
      id: 'labe-real',
      name: 'Řeka Labe',
      kind: 'water',
      points: realLabe.poly,
    },
  ];
  let jiskraPitch = null;
  const tennisCourts = [];

  for (const el of elements) {
    if (!el.geometry || el.geometry.length < 2) continue;
    const tags = el.tags || {};
    const projected = el.geometry.map((g) => project(g.lat, g.lon));

    if (tags.highway) {
      const chains = clipPolyline(projected);
      chains.forEach((chain, idx) => {
        roads.push({
          id: `osm-r-${el.id}-${idx}`,
          name: tags.name,
          kind: classifyRoad(tags),
          points: chain,
        });
      });
    } else if (tags.railway === 'rail') {
      const chains = clipPolyline(projected);
      chains.forEach((chain, idx) => {
        rails.push({
          id: `osm-rail-${el.id}-${idx}`,
          name: tags.name || (idx === 0 ? 'Železniční trať' : undefined),
          points: chain,
        });
      });
    } else if (tags.building && projected.length >= 3) {
      const clipped = clipPolygon(projected);
      if (clipped.length >= 3) {
        buildings.push({
          id: `osm-b-${el.id}`,
          name: tags.name,
          kind: 'building',
          points: clipped,
        });
      }
    } else if (el.id === 113804818 || (tags.leisure === 'pitch' && tags.sport === 'soccer' && !jiskraPitch)) {
      const clipped = clipPolygon(projected);
      if (clipped.length >= 3) {
        const b = getPolygonBounds(clipped);
        if (b.w > 120 && b.h > 80) {
          jiskraPitch = b;
          parkPolygons.push({ id: `osm-pi-${el.id}`, name: 'Hřiště FK Jiskra Velké Březno', kind: 'pitch', points: clipped });
        }
      }
    } else if (tags.leisure === 'pitch' && tags.sport === 'tennis') {
      const clipped = clipPolygon(projected);
      if (clipped.length >= 3) {
        tennisCourts.push(getPolygonBounds(clipped));
        parkPolygons.push({ id: `osm-ten-${el.id}`, name: 'Tenisové kurty', kind: 'pitch', points: clipped });
      }
    } else if (tags.leisure === 'pitch') {
      const clipped = clipPolygon(projected);
      if (clipped.length >= 3) {
        parkPolygons.push({ id: `osm-pi-${el.id}`, name: tags.name, kind: 'pitch', points: clipped });
      }
    } else if (tags.natural === 'water' && el.id !== 30788644 && projected.length >= 3) {
      const clipped = clipPolygon(projected);
      if (clipped.length >= 3) {
        const b = getPolygonBounds(clipped);
        if (b.w < 900 && b.h < 600) {
          riverPolygons.push({
            id: `osm-w-${el.id}`,
            name: tags.name || 'Zámecký rybník',
            kind: 'water',
            points: clipped,
          });
        }
      }
    } else if (tags.leisure === 'park' && projected.length >= 3) {
      const clipped = clipPolygon(projected);
      if (clipped.length >= 3) {
        parkPolygons.push({ id: `osm-p-${el.id}`, name: tags.name, kind: 'park', points: clipped });
      }
    } else if ((tags.landuse === 'forest' || tags.landuse === 'wood') && projected.length >= 3) {
      const clipped = clipPolygon(projected);
      if (clipped.length >= 3) {
        parkPolygons.push({ id: `osm-f-${el.id}`, name: tags.name, kind: 'forest', points: clipped });
      }
    } else if ((tags.landuse === 'grass' || tags.landuse === 'meadow') && projected.length >= 3) {
      const clipped = clipPolygon(projected);
      if (clipped.length >= 3) {
        parkPolygons.push({ id: `osm-m-${el.id}`, name: tags.name, kind: 'meadow', points: clipped });
      }
    }
  }

  // Fallback Jiskra pitch strictly at its real verified coordinates (50.66648, 14.14557, 111x73 m)
  if (!jiskraPitch) {
    const jc = project(50.66648, 14.14557);
    const pw = Math.round(111 * SCALE);
    const ph = Math.round(73 * SCALE);
    jiskraPitch = { x: Math.round(jc.x - pw / 2), y: Math.round(jc.y - ph / 2), w: pw, h: ph };
  }

  const anchors = buildVerifiedAnchors(jiskraPitch);
  const colliders = buildColliders(anchors, buildings, realLabe.poly);

  // Guarantee EVERY anchor interactPos is strictly walkable & out of Labe water
  for (const anc of Object.values(anchors)) {
    anc.interactPos = ensureSafeInteractPos(anc.interactPos, colliders, realLabe.poly);
  }

  const ferryDock = roundPt(project(50.66717, 14.14584));
  const ferryNorthDock = roundPt(project(50.66822, 14.14606));
  const zamekParkCenter = project(50.6620, 14.1380);
  const peacockZone = {
    x: Math.round(zamekParkCenter.x - 160),
    y: Math.round(zamekParkCenter.y - 40),
    w: 360,
    h: 220,
  };

  // Match exact collectible spots from src/data/worldContent.ts
  const collectibleSpots = [
    {
      id: 'tacek',
      pos: { x: Math.round(anchors.pivovar.interactPos.x + 88), y: Math.round(anchors.pivovar.interactPos.y - 160) },
    },
    {
      id: 'zalud',
      pos: { x: Math.round(anchors.zamek.interactPos.x + 160), y: Math.round(anchors.zamek.interactPos.y + 70) },
    },
    {
      id: 'jizdenka',
      pos: { x: Math.round(anchors.nadrazi.interactPos.x - 105), y: Math.round(anchors.nadrazi.interactPos.y - 135) },
    },
  ];

  // Helper: nearest point on any existing road segment
  function findNearestRoadPoint(pt) {
    let best = null;
    let bestDist = Infinity;
    for (const r of roads) {
      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy || 1;
        const t = clamp(((pt.x - a.x) * dx + (pt.y - a.y) * dy) / l2, 0, 1);
        const cand = { x: a.x + t * dx, y: a.y + t * dy };
        const d = dist(pt, cand);
        if (d < bestDist) {
          bestDist = d;
          best = cand;
        }
      }
    }
    return best ? { pt: roundPt(best), dist: bestDist } : null;
  }

  // 1) Add short visible access footpaths for every landmark & collectible > 12 px from a road
  for (const [id, anc] of Object.entries(anchors)) {
    const near = findNearestRoadPoint(anc.interactPos);
    if (near && near.dist > 12) {
      roads.push({
        id: `access-${id}`,
        kind: 'footway',
        points: [near.pt, roundPt(anc.interactPos)],
      });
    }
  }
  for (const col of collectibleSpots) {
    const near = findNearestRoadPoint(col.pos);
    if (near && near.dist > 12) {
      roads.push({
        id: `access-col-${col.id}`,
        kind: 'footway',
        points: [near.pt, roundPt(col.pos)],
      });
    }
  }

  // 2) Drop tiny obstructing spec colliders sitting directly on access paths / interact nodes, then run BFS!
  const CELL = 4;
  const GW = Math.ceil(WORLD_W / CELL);
  const GH = Math.ceil(WORLD_H / CELL);

  function roadHalfWidth(kind) {
    if (kind === 'main') return 26;
    if (kind === 'local') return 20;
    if (kind === 'cycleway') return 18;
    return 16; // footway / service
  }

  function stampCircle(mask, cx, cy, r) {
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor((cx - r) / CELL));
    const x1 = Math.min(GW - 1, Math.ceil((cx + r) / CELL));
    const y0 = Math.max(0, Math.floor((cy - r) / CELL));
    const y1 = Math.min(GH - 1, Math.ceil((cy + r) / CELL));
    for (let gy = y0; gy <= y1; gy++) {
      const wy = gy * CELL + CELL * 0.5;
      const dy = wy - cy;
      for (let gx = x0; gx <= x1; gx++) {
        const wx = gx * CELL + CELL * 0.5;
        const dx = wx - cx;
        if (dx * dx + dy * dy <= r2) mask[gy * GW + gx] = 1;
      }
    }
  }

  function stampSegment(mask, a, b, halfW) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(len / (CELL * 0.9)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      stampCircle(mask, a.x + dx * t, a.y + dy * t, halfW);
    }
  }

  function buildWalkGrid() {
    const mask = new Uint8Array(GW * GH);
    for (const r of roads) {
      const hw = roadHalfWidth(r.kind);
      for (let i = 0; i < r.points.length - 1; i++) {
        stampSegment(mask, r.points[i], r.points[i + 1], hw);
      }
    }
    for (const anc of Object.values(anchors)) {
      stampCircle(mask, anc.interactPos.x, anc.interactPos.y, 38);
    }
    for (const col of collectibleSpots) {
      stampCircle(mask, col.pos.x, col.pos.y, 26);
    }
    stampCircle(mask, ferryDock.x, ferryDock.y, 24);
    // Walkable football pitch clearing
    const px0 = Math.max(0, Math.floor(jiskraPitch.x / CELL));
    const px1 = Math.min(GW - 1, Math.ceil((jiskraPitch.x + jiskraPitch.w) / CELL));
    const py0 = Math.max(0, Math.floor(jiskraPitch.y / CELL));
    const py1 = Math.min(GH - 1, Math.ceil((jiskraPitch.y + jiskraPitch.h) / CELL));
    for (let gy = py0; gy <= py1; gy++) {
      for (let gx = px0; gx <= px1; gx++) mask[gy * GW + gx] = 1;
    }

    // Carve out solid buildings (except tiny player clearance right at anchor interactPos)
    for (const c of colliders) {
      const x0 = Math.max(0, Math.floor((c.x + 2) / CELL));
      const x1 = Math.min(GW - 1, Math.ceil((c.x + c.w - 2) / CELL));
      const y0 = Math.max(0, Math.floor((c.y + 2) / CELL));
      const y1 = Math.min(GH - 1, Math.ceil((c.y + c.h - 2) / CELL));
      for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) mask[gy * GW + gx] = 0;
      }
    }
    // Re-stamp guaranteed interact bubbles
    for (const anc of Object.values(anchors)) {
      stampCircle(mask, anc.interactPos.x, anc.interactPos.y, 18);
    }
    return mask;
  }

  function runBfs(mask, startPt) {
    const visited = new Uint8Array(GW * GH);
    const sx = clamp(Math.floor(startPt.x / CELL), 0, GW - 1);
    const sy = clamp(Math.floor(startPt.y / CELL), 0, GH - 1);
    const q = new Int32Array(GW * GH);
    let head = 0;
    let tail = 0;
    const startIdx = sy * GW + sx;
    mask[startIdx] = 1;
    visited[startIdx] = 1;
    q[tail++] = startIdx;
    while (head < tail) {
      const idx = q[head++];
      const gx = idx % GW;
      const gy = (idx - gx) / GW;
      if (gx > 0) {
        const n = idx - 1;
        if (mask[n] && !visited[n]) { visited[n] = 1; q[tail++] = n; }
      }
      if (gx + 1 < GW) {
        const n = idx + 1;
        if (mask[n] && !visited[n]) { visited[n] = 1; q[tail++] = n; }
      }
      if (gy > 0) {
        const n = idx - GW;
        if (mask[n] && !visited[n]) { visited[n] = 1; q[tail++] = n; }
      }
      if (gy + 1 < GH) {
        const n = idx + GW;
        if (mask[n] && !visited[n]) { visited[n] = 1; q[tail++] = n; }
      }
    }
    return visited;
  }

  function isReached(visited, pt) {
    const cx = Math.floor(pt.x / CELL);
    const cy = Math.floor(pt.y / CELL);
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const gx = cx + dx;
        const gy = cy + dy;
        if (gx >= 0 && gx < GW && gy >= 0 && gy < GH && visited[gy * GW + gx]) return true;
      }
    }
    return false;
  }

  const allTargets = [
    ...Object.entries(anchors).map(([id, a]) => ({ label: `landmark:${id}`, pos: a.interactPos })),
    ...collectibleSpots.map((c) => ({ label: `collectible:${c.id}`, pos: c.pos })),
  ];

  // Iteratively bridge any disconnected landmark or collectible into the main Babička BFS component
  for (let round = 0; round < 20; round++) {
    const mask = buildWalkGrid();
    const visited = runBfs(mask, anchors.babicka.interactPos);
    const unreached = allTargets.filter((t) => !isReached(visited, t.pos));
    if (unreached.length === 0) {
      console.log(`BFS verified: ${Object.keys(anchors).length}/${Object.keys(anchors).length} landmarks reachable, ${collectibleSpots.length}/${collectibleSpots.length} collectibles reachable`);
      break;
    }
    const target = unreached[0];
    // Find nearest reached walkable pixel
    let bestPt = anchors.babicka.interactPos;
    let bestD = Infinity;
    for (let gy = 0; gy < GH; gy += 2) {
      const wy = gy * CELL + CELL * 0.5;
      for (let gx = 0; gx < GW; gx += 2) {
        if (!visited[gy * GW + gx]) continue;
        const wx = gx * CELL + CELL * 0.5;
        const d = Math.hypot(wx - target.pos.x, wy - target.pos.y);
        if (d < bestD) {
          bestD = d;
          bestPt = { x: wx, y: wy };
        }
      }
    }
    roads.push({
      id: `bridge-${target.label}-${round}`,
      kind: 'footway',
      points: [roundPt(bestPt), roundPt(target.pos)],
    });
    // Also remove any non-anchor building collider directly crossing this emergency bridge segment
    for (let i = colliders.length - 1; i >= Object.keys(anchors).length - 2; i--) {
      const c = colliders[i];
      if (!c) continue;
      let blocks = false;
      const steps = Math.max(4, Math.ceil(bestD / 12));
      for (let s = 1; s < steps; s++) {
        const px = bestPt.x + ((target.pos.x - bestPt.x) * s) / steps;
        const py = bestPt.y + ((target.pos.y - bestPt.y) * s) / steps;
        if (pointInRect({ x: px, y: py }, c, 2)) { blocks = true; break; }
      }
      if (blocks) colliders.splice(i, 1);
    }
    console.log(`Auto-bridged ${target.label} (dist=${Math.round(bestD)}px)`);
  }

  const streetSigns = computeStreetSigns(roads, anchors);
  const signposts = [
    { text: '↑ Neštědice / Povrly', sub: 'Přívoz přes Labe', x: ferryDock.x + 76, y: ferryDock.y + 18 },
    { text: '← Valtířov', sub: 'Labská stezka č. 2', x: anchors.ropik.pos.x - 108, y: anchors.ropik.pos.y + 12 },
    { text: 'Zubrnice ↘', sub: 'Museální železnice T3', x: Math.min(WORLD_W - 140, anchors.nadrazi.pos.x + 110), y: anchors.nadrazi.pos.y + 82 },
  ];

  const trees = generateTrees(parkPolygons, riverPolygons, buildings, roads, anchors, jiskraPitch);

  const output = {
    source: 'osm',
    width: WORLD_W,
    height: WORLD_H,
    fetchedAt: new Date().toISOString(),
    bounds: BBOX,
    riverPolygons,
    labeSouthBank: realLabe.south,
    labeNorthBank: realLabe.north,
    labeRiverPolygon: realLabe.poly,
    parkPolygons,
    buildings,
    roads,
    rails,
    streetSigns,
    trees,
    anchors,
    colliders,
    ferryDock,
    ferryNorthDock,
    tennisCourts,
    peacockZone,
    piskovnaOval: { cx: Math.round(anchors.ropik.pos.x - 140), cy: Math.round(anchors.ropik.pos.y + 120), rx: 75, ry: 42 },
    ropikPos: anchors.ropik.pos,
    jiskraPitch,
    signposts,
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(output, null, 2), 'utf8');
  console.log(`Saved EXACT 1:1 map ${OUT_FILE}`);
  console.log(`  roads=${roads.length}, rails=${rails.length}, buildings=${buildings.length}, parks=${parkPolygons.length}, riverPts=${realLabe.poly.length}, trees=${trees.length}, colliders=${colliders.length}`);
  console.log('  jiskraPitch:', jiskraPitch, 'ferryDock:', ferryDock, 'ferryNorthDock:', ferryNorthDock);
  console.log('  anchors:');
  for (const [k, a] of Object.entries(anchors)) {
    console.log(`    ${k}: pos=(${a.pos.x},${a.pos.y}) interact=(${a.interactPos.x},${a.interactPos.y})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
