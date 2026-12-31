import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../src/data');

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const METERS_PER_DEG_LAT = 111320;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function roundPt(p) {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

function clipPolyline(pts, w, h) {
  const chains = [];
  let cur = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = clipSegment(pts[i], pts[i + 1], 0, 0, w, h);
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
function clipPolygon(subject, w, h) {
  const edges = [
    { inside: (p) => p.x >= 0, intersect: (a, b) => ({ x: 0, y: a.y + ((b.y - a.y) * (0 - a.x)) / (b.x - a.x || 1e-9) }) },
    { inside: (p) => p.x <= w, intersect: (a, b) => ({ x: w, y: a.y + ((b.y - a.y) * (w - a.x)) / (b.x - a.x || 1e-9) }) },
    { inside: (p) => p.y >= 0, intersect: (a, b) => ({ x: a.x + ((b.x - a.x) * (0 - a.y)) / (b.y - a.y || 1e-9), y: 0 }) },
    { inside: (p) => p.y <= h, intersect: (a, b) => ({ x: a.x + ((b.x - a.x) * (h - a.y)) / (b.y - a.y || 1e-9), y: h }) },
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
    const intersect = yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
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

function classifyRoad(tags = {}) {
  const hw = tags.highway || '';
  const name = (tags.name || '').toLowerCase();
  if (hw === 'cycleway' || tags.bicycle === 'designated' || name.includes('labsk')) return 'cycleway';
  if (['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'trunk'].includes(hw)) return 'main';
  if (['footway', 'path', 'pedestrian', 'steps', 'track', 'bridleway'].includes(hw)) return 'footway';
  if (hw === 'service') return 'service';
  return 'local';
}

async function queryOverpass(query) {
  let lastErr = null;
  for (const ep of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(ep, {
        method: 'POST',
        headers: {
          'User-Agent': 'VelkobrezenskyDen/2.0',
          Accept: '*/*',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'data=' + encodeURIComponent(query),
      });
      const txt = await res.text();
      if (res.ok && txt.trim().startsWith('{')) {
        console.log(`  Overpass OK from ${new URL(ep).hostname}`);
        return JSON.parse(txt);
      }
      console.warn(`  WARN ${new URL(ep).hostname} -> HTTP ${res.status}`);
      lastErr = new Error(`${ep} -> HTTP ${res.status}`);
    } catch (err) {
      console.warn(`  WARN ${new URL(ep).hostname} -> ${err.message}`);
      lastErr = err;
    }
    await sleep(1000);
  }
  throw lastErr || new Error('All Overpass mirrors failed');
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function generateTrees(w, h, parkPolygons, riverPolygons, buildings, roads, anchors, oval, seed) {
  const rng = seededRand(seed);
  const trees = [];
  const nearRoad = (pt, maxD) => {
    for (const r of roads) {
      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy || 1;
        const t = clamp(((pt.x - a.x) * dx + (pt.y - a.y) * dy) / l2, 0, 1);
        if (dist(pt, { x: a.x + t * dx, y: a.y + t * dy }) < maxD) return true;
      }
    }
    return false;
  };

  for (let i = 0; i < 820 && trees.length < 155; i++) {
    const x = Math.round(50 + rng() * (w - 100));
    const y = Math.round(50 + rng() * (h - 100));
    const pt = { x, y };
    if (riverPolygons.some((rp) => pointInPolygon(pt, rp.points))) continue;
    if (Object.values(anchors).some((a) => dist(pt, a.interactPos) < 62 || pointInRect(pt, a.footprint, 20))) continue;
    if (oval && Math.hypot((x - oval.cx) / (oval.rx + 28), (y - oval.cy) / (oval.ry + 28)) < 1) continue;
    if (buildings.some((b) => pointInPolygon(pt, b.points))) continue;
    if (nearRoad(pt, 28)) continue;
    if (trees.some((t) => dist(pt, t) < 38)) continue;
    const inPark = parkPolygons.some((p) => (p.kind === 'forest' || p.kind === 'park') && pointInPolygon(pt, p.points));
    if (!inPark && rng() > 0.34) continue;
    trees.push({ x, y, r: Math.round(13 + rng() * 14), shade: Math.round((rng() * 0.4 + 0.7) * 100) / 100 });
  }
  return trees;
}

// Compute real north/south Labe bank arrays from clipped polygon vertices
function extractLabeBanks(poly, w, h) {
  if (!poly || poly.length < 4) return { south: [], north: [] };
  const bins = 12;
  const north = [];
  const south = [];
  for (let i = 0; i <= bins; i++) {
    const tx = (w * i) / bins;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k];
      const b = poly[(k + 1) % poly.length];
      if ((a.x <= tx && b.x >= tx) || (b.x <= tx && a.x >= tx)) {
        const dx = b.x - a.x;
        const y = Math.abs(dx) < 1e-6 ? (a.y + b.y) / 2 : a.y + ((b.y - a.y) * (tx - a.x)) / dx;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (minY < Infinity && maxY > -Infinity && maxY - minY > 8) {
      north.push(roundPt({ x: tx, y: clamp(minY, 0, h) }));
      south.push(roundPt({ x: tx, y: clamp(maxY, 0, h) }));
    }
  }
  return { north, south };
}

// Extended verified Labe bank fallback (NW Valtířov -> E Povrly) in case way 30788644 fails
const FALLBACK_LABE_NORTH = [
  [50.6776, 14.1170],
  [50.6766, 14.1225],
  [50.6758, 14.1278],
  [50.6749, 14.1318],
  [50.6728, 14.1342],
  [50.67125, 14.13660],
  [50.67024, 14.13830],
  [50.66951, 14.13982],
  [50.66886, 14.14223],
  [50.66822, 14.14606],
  [50.66789, 14.14919],
  [50.66760, 14.15500],
  [50.66730, 14.16450],
];
const FALLBACK_LABE_SOUTH = [
  [50.6764, 14.1170],
  [50.6754, 14.1225],
  [50.6746, 14.1278],
  [50.6738, 14.1318],
  [50.6718, 14.1338],
  [50.6700, 14.1355],
  [50.66880, 14.13860],
  [50.66790, 14.14182],
  [50.66722, 14.14536],
  [50.66678, 14.14869],
  [50.66640, 14.15500],
  [50.66620, 14.16450],
];

async function fetchSharedLabeWay() {
  try {
    console.log('Fetching real OSM Labe polygon (way 30788644)...');
    const data = await queryOverpass('[out:json][timeout:30];way(30788644);out body;>;out skel qt;');
    const nodes = new Map();
    let way = null;
    for (const el of data.elements || []) {
      if (el.type === 'node') nodes.set(el.id, { lat: el.lat, lon: el.lon });
      if (el.type === 'way' && el.id === 30788644) way = el;
    }
    if (way && Array.isArray(way.nodes) && way.nodes.length > 20) {
      const coords = way.nodes.map((id) => nodes.get(id)).filter(Boolean);
      console.log(`  Real Labe polygon loaded: ${coords.length} vertices!`);
      return coords;
    }
  } catch (err) {
    console.warn(`  WARN: Could not fetch Labe way 30788644 (${err.message}), using verified bank fallback`);
  }
  return null;
}

async function buildZone(cfg, sharedLabeCoords) {
  console.log(`\n=== Building accurate zone: ${cfg.zoneId} ===`);
  const { bbox, worldW } = cfg;
  const refLat = (bbox.minLat + bbox.maxLat) / 2;
  const cosLat = Math.cos((refLat * Math.PI) / 180);
  const mPerLon = METERS_PER_DEG_LAT * cosLat;
  const realW = (bbox.maxLon - bbox.minLon) * mPerLon;
  const realH = (bbox.maxLat - bbox.minLat) * METERS_PER_DEG_LAT;
  const scale = worldW / realW;
  const worldH = Math.round(realH * scale);
  console.log(`  1:1 metric: ${realW.toFixed(1)}m x ${realH.toFixed(1)}m -> ${worldW} x ${worldH} px (scale=${scale.toFixed(3)} px/m)`);

  const project = (lat, lon) => ({
    x: Math.round((lon - bbox.minLon) * mPerLon * scale * 10) / 10,
    y: Math.round((bbox.maxLat - lat) * METERS_PER_DEG_LAT * scale * 10) / 10,
  });

  const bbStr = `${bbox.minLat},${bbox.minLon},${bbox.maxLat},${bbox.maxLon}`;
  const query = `[out:json][timeout:45];(
    way["highway"](${bbStr});
    way["railway"="rail"](${bbStr});
    way["building"](${bbStr});
    way["leisure"~"park|pitch|track|playground|sports_centre"](${bbStr});
    way["landuse"~"forest|wood|grass|meadow"](${bbStr});
    way["natural"="water"](${bbStr});
    way["waterway"~"stream|river"](${bbStr});
  );out body;>;out skel qt;`;

  const data = await queryOverpass(query);
  const elements = data.elements || [];

  const nodes = new Map();
  for (const el of elements) {
    if (el.type === 'node') nodes.set(el.id, { lat: el.lat, lon: el.lon });
  }

  const roads = [];
  const rails = [];
  const buildings = [];
  const parkPolygons = [];
  const riverPolygons = [];
  const streams = [];
  const seenNames = new Map();

  for (const el of elements) {
    if (el.type !== 'way' || !Array.isArray(el.nodes) || el.nodes.length < 2) continue;
    const rawPts = el.nodes
      .map((nid) => nodes.get(nid))
      .filter(Boolean)
      .map((n) => project(n.lat, n.lon));
    if (rawPts.length < 2) continue;
    const tags = el.tags || {};

    if (tags.highway && !['proposed', 'construction', 'razed', 'abandoned'].includes(tags.highway)) {
      const chains = clipPolyline(rawPts, worldW, worldH);
      const kind = classifyRoad(tags);
      chains.forEach((pts, idx) => {
        roads.push({ id: `osm-rd-${el.id}-${idx}`, name: tags.name || undefined, kind, points: pts });
        if (tags.name && pts.length >= 2) {
          const mid = pts[Math.floor(pts.length / 2)];
          if (!seenNames.has(tags.name) && mid.x > 110 && mid.x < worldW - 110 && mid.y > 100 && mid.y < worldH - 100) {
            seenNames.set(tags.name, { name: tags.name, x: mid.x, y: mid.y });
          }
        }
      });
    } else if (tags.railway === 'rail') {
      const chains = clipPolyline(rawPts, worldW, worldH);
      chains.forEach((pts, idx) => {
        rails.push({ id: `osm-rail-${el.id}-${idx}`, name: tags.name || undefined, points: pts });
      });
    } else if (tags.waterway === 'stream' || tags.waterway === 'river') {
      const chains = clipPolyline(rawPts, worldW, worldH);
      chains.forEach((pts, idx) => {
        if (tags.waterway === 'stream') {
          streams.push({ id: `osm-str-${el.id}-${idx}`, name: tags.name || undefined, points: pts });
        }
      });
    } else if (tags.building && rawPts.length >= 3) {
      const clipped = clipPolygon(rawPts, worldW, worldH);
      if (clipped.length >= 3) {
        const b = getPolygonBounds(clipped);
        if (b.w >= 8 && b.h >= 8 && b.w < 550 && b.h < 550) {
          buildings.push({ id: `osm-b-${el.id}`, name: tags.name || undefined, kind: 'building', points: clipped });
        }
      }
    } else if (tags.leisure && rawPts.length >= 3) {
      const clipped = clipPolygon(rawPts, worldW, worldH);
      if (clipped.length >= 3) {
        const kind = tags.leisure === 'park' ? 'park' : 'pitch';
        parkPolygons.push({ id: `osm-l-${el.id}`, name: tags.name || undefined, kind, points: clipped });
      }
    } else if ((tags.landuse === 'forest' || tags.landuse === 'wood') && rawPts.length >= 3) {
      const clipped = clipPolygon(rawPts, worldW, worldH);
      if (clipped.length >= 3) {
        parkPolygons.push({ id: `osm-f-${el.id}`, name: tags.name || undefined, kind: 'forest', points: clipped });
      }
    } else if ((tags.landuse === 'grass' || tags.landuse === 'meadow') && rawPts.length >= 3) {
      const clipped = clipPolygon(rawPts, worldW, worldH);
      if (clipped.length >= 3) {
        parkPolygons.push({ id: `osm-m-${el.id}`, name: tags.name || undefined, kind: 'meadow', points: clipped });
      }
    } else if (tags.natural === 'water' && el.id !== 30788644 && rawPts.length >= 3) {
      const clipped = clipPolygon(rawPts, worldW, worldH);
      if (clipped.length >= 3) {
        const b = getPolygonBounds(clipped);
        if (b.w < worldW * 0.92 && b.h < worldH * 0.78) {
          riverPolygons.push({ id: `osm-w-${el.id}`, name: tags.name || undefined, kind: 'water', points: clipped });
        }
      }
    }
  }

  // Streams as crisp thin water ribbons
  for (const s of streams) {
    if (s.points.length < 2) continue;
    const left = [];
    const right = [];
    const hw = 7;
    for (let i = 0; i < s.points.length; i++) {
      const prev = s.points[Math.max(0, i - 1)];
      const next = s.points[Math.min(s.points.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * hw;
      const ny = (dx / len) * hw;
      left.push(roundPt({ x: s.points[i].x + nx, y: s.points[i].y + ny }));
      right.unshift(roundPt({ x: s.points[i].x - nx, y: s.points[i].y - ny }));
    }
    const poly = clipPolygon([...left, ...right], worldW, worldH);
    if (poly.length >= 3) {
      riverPolygons.push({ id: s.id, name: s.name || 'Potok', kind: 'water', points: poly });
    }
  }

  // Real clipped OSM Labe polygon (for Valtířov & Povrly!)
  let labeRiverPolygon;
  let labeSouthBank;
  let labeNorthBank;
  if (cfg.includeLabe) {
    let rawLabe = null;
    if (sharedLabeCoords) {
      const projected = sharedLabeCoords.map((c) => project(c.lat, c.lon));
      const clipped = clipPolygon(projected, worldW, worldH);
      if (clipped.length >= 4) {
        rawLabe = clipped;
      }
    }
    if (!rawLabe) {
      const north = FALLBACK_LABE_NORTH.map(([la, lo]) => project(la, lo));
      const south = FALLBACK_LABE_SOUTH.map(([la, lo]) => project(la, lo));
      rawLabe = clipPolygon([...north, ...south.slice().reverse()], worldW, worldH);
    }
    if (rawLabe && rawLabe.length >= 4) {
      labeRiverPolygon = rawLabe;
      const banks = extractLabeBanks(rawLabe, worldW, worldH);
      labeNorthBank = banks.north;
      labeSouthBank = banks.south;
      riverPolygons.unshift({ id: 'labe-real', name: 'Labe', kind: 'water', points: rawLabe });
      console.log(`  Labe clipped: ${rawLabe.length} pts (north=${banks.north.length}, south=${banks.south.length})`);
    }
  }

  // Build anchors
  const anchors = {};
  for (const a of cfg.anchors) {
    const pos = roundPt(project(a.lat, a.lon));
    const interactPos = {
      x: Math.round(clamp(pos.x + (a.ox ?? 0), 75, worldW - 75)),
      y: Math.round(clamp(pos.y + (a.oy ?? 54), 75, worldH - 75)),
    };
    const w = a.w ?? 96;
    const h = a.h ?? 68;
    anchors[a.id] = {
      id: a.id,
      pos,
      interactPos,
      footprint: {
        x: Math.round(pos.x - w / 2),
        y: Math.round(pos.y - h / 2),
        w,
        h,
      },
    };
  }

  // Extra real-world station markers (rendered neatly on map)
  const extraMarks = (cfg.extraMarks || []).map((em) => ({
    ...em,
    ...roundPt(project(em.lat, em.lon)),
  }));

  // Portals
  const portals = cfg.portals.map((p) => {
    const pos = roundPt(project(p.lat, p.lon));
    return {
      id: p.id,
      targetZone: p.targetZone,
      pos: { x: Math.round(clamp(pos.x, 76, worldW - 76)), y: Math.round(clamp(pos.y, 76, worldH - 76)) },
      label: p.label,
      sublabel: p.sublabel,
      icon: p.icon,
      transport: p.transport,
    };
  });

  // Optional real Valtířov Pískovna oval
  const piskovnaOval = cfg.oval
    ? {
        cx: Math.round(project(cfg.oval.lat, cfg.oval.lon).x),
        cy: Math.round(project(cfg.oval.lat, cfg.oval.lon).y),
        rx: Math.round(cfg.oval.rxM * scale),
        ry: Math.round(cfg.oval.ryM * scale),
      }
    : undefined;

  // Collectibles
  const collectiblePositions = {};
  for (const col of cfg.collectibles) {
    collectiblePositions[col.id] = roundPt(project(col.lat, col.lon));
  }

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

  // Short access footpaths only when anchor/portal/collectible sits slightly off a real road
  for (const [id, anc] of Object.entries(anchors)) {
    const near = findNearestRoadPoint(anc.interactPos);
    if (near && near.dist > 14) {
      roads.push({ id: `access-${id}`, kind: 'footway', points: [near.pt, roundPt(anc.interactPos)] });
    }
  }
  for (const portal of portals) {
    const near = findNearestRoadPoint(portal.pos);
    if (near && near.dist > 14) {
      roads.push({ id: `access-portal-${portal.id}`, kind: 'footway', points: [near.pt, roundPt(portal.pos)] });
    }
  }
  for (const [cid, cpos] of Object.entries(collectiblePositions)) {
    const near = findNearestRoadPoint(cpos);
    if (near && near.dist > 14) {
      roads.push({ id: `access-col-${cid}`, kind: 'footway', points: [near.pt, cpos] });
    }
  }

  // BFS walkability verification & minimal nearest-component bridging
  const CELL = 4;
  const GW = Math.ceil(worldW / CELL);
  const GH = Math.ceil(worldH / CELL);
  const targets = [
    ...Object.entries(anchors).map(([id, a]) => ({ label: `landmark:${id}`, pos: a.interactPos })),
    ...Object.entries(collectiblePositions).map(([id, pos]) => ({ label: `collectible:${id}`, pos })),
    ...portals.map((p) => ({ label: `portal:${p.id}`, pos: p.pos })),
  ];
  const startPt = portals[0]?.pos ?? Object.values(anchors)[0].interactPos;

  const stampCircle = (mask, cx, cy, r) => {
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor((cx - r) / CELL));
    const x1 = Math.min(GW - 1, Math.ceil((cx + r) / CELL));
    const y0 = Math.max(0, Math.floor((cy - r) / CELL));
    const y1 = Math.min(GH - 1, Math.ceil((cy + r) / CELL));
    for (let gy = y0; gy <= y1; gy++) {
      const dy = gy * CELL + CELL * 0.5 - cy;
      for (let gx = x0; gx <= x1; gx++) {
        const dx = gx * CELL + CELL * 0.5 - cx;
        if (dx * dx + dy * dy <= r2) mask[gy * GW + gx] = 1;
      }
    }
  };
  const stampSeg = (mask, a, b, hw) => {
    const len = dist(a, b);
    const steps = Math.max(1, Math.ceil(len / (CELL * 0.9)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      stampCircle(mask, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, hw);
    }
  };

  for (let round = 0; round < 16; round++) {
    const mask = new Uint8Array(GW * GH);
    for (const r of roads) {
      const hw = r.kind === 'main' ? 38 : r.kind === 'local' ? 34 : r.kind === 'cycleway' ? 32 : 28;
      for (let i = 0; i < r.points.length - 1; i++) stampSeg(mask, r.points[i], r.points[i + 1], hw);
    }
    for (const anc of Object.values(anchors)) stampCircle(mask, anc.interactPos.x, anc.interactPos.y, 48);
    for (const p of portals) stampCircle(mask, p.pos.x, p.pos.y, 48);
    for (const cpos of Object.values(collectiblePositions)) stampCircle(mask, cpos.x, cpos.y, 34);

    const visited = new Uint8Array(GW * GH);
    const sx = clamp(Math.floor(startPt.x / CELL), 0, GW - 1);
    const sy = clamp(Math.floor(startPt.y / CELL), 0, GH - 1);
    const q = new Int32Array(GW * GH);
    let head = 0;
    let tail = 0;
    const sIdx = sy * GW + sx;
    mask[sIdx] = 1;
    visited[sIdx] = 1;
    q[tail++] = sIdx;
    while (head < tail) {
      const idx = q[head++];
      const gx = idx % GW;
      const gy = (idx - gx) / GW;
      if (gx > 0 && mask[idx - 1] && !visited[idx - 1]) { visited[idx - 1] = 1; q[tail++] = idx - 1; }
      if (gx + 1 < GW && mask[idx + 1] && !visited[idx + 1]) { visited[idx + 1] = 1; q[tail++] = idx + 1; }
      if (gy > 0 && mask[idx - GW] && !visited[idx - GW]) { visited[idx - GW] = 1; q[tail++] = idx - GW; }
      if (gy + 1 < GH && mask[idx + GW] && !visited[idx + GW]) { visited[idx + GW] = 1; q[tail++] = idx + GW; }
    }

    const reached = (pt) => {
      const cx = clamp(Math.floor(pt.x / CELL), 0, GW - 1);
      const cy = clamp(Math.floor(pt.y / CELL), 0, GH - 1);
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const gx = cx + dx;
          const gy = cy + dy;
          if (gx >= 0 && gx < GW && gy >= 0 && gy < GH && visited[gy * GW + gx]) return true;
        }
      }
      return false;
    };

    const unreached = targets.filter((t) => !reached(t.pos));
    if (unreached.length === 0) {
      console.log(`  BFS verified: ${Object.keys(anchors).length}/${Object.keys(anchors).length} landmarks, ${Object.keys(collectiblePositions).length}/${Object.keys(collectiblePositions).length} collectibles, ${portals.length}/${portals.length} portals reachable`);
      break;
    }
    const target = unreached[0];
    // Find nearest reached real road vertex first (looks much cleaner than arbitrary cell)
    let bestPt = startPt;
    let bestD = Infinity;
    for (const r of roads) {
      for (const p of r.points) {
        if (reached(p)) {
          const d = dist(p, target.pos);
          if (d < bestD) { bestD = d; bestPt = p; }
        }
      }
    }
    roads.push({ id: `bridge-${target.label}-${round}`, kind: 'footway', points: [roundPt(bestPt), roundPt(target.pos)] });
    console.log(`  Auto-bridged ${target.label} (${Math.round(bestD)}px)`);
  }

  // Building colliders (compact)
  const colliders = [];
  for (const b of buildings) {
    const r = getPolygonBounds(b.points);
    if (r.w < 20 || r.h < 20) continue;
    if (Object.values(anchors).some((a) => dist(a.interactPos, { x: r.x + r.w / 2, y: r.y + r.h / 2 }) < 40)) continue;
    colliders.push(r);
  }

  const trees = generateTrees(worldW, worldH, parkPolygons, riverPolygons, buildings, roads, anchors, piskovnaOval, cfg.seed);
  const streetSigns = Array.from(seenNames.values()).slice(0, 8);
  const signposts = cfg.signposts.map((sp) => {
    const p = roundPt(project(sp.lat, sp.lon));
    return { text: sp.text, sub: sp.sub, x: Math.round(clamp(p.x, 120, worldW - 120)), y: Math.round(clamp(p.y, 90, worldH - 90)) };
  });

  const output = {
    zoneId: cfg.zoneId,
    source: 'osm',
    width: worldW,
    height: worldH,
    fetchedAt: new Date().toISOString(),
    bounds: bbox,
    riverPolygons,
    ...(labeRiverPolygon ? { labeRiverPolygon, labeNorthBank, labeSouthBank } : {}),
    parkPolygons,
    buildings,
    roads,
    rails,
    streetSigns,
    trees,
    anchors,
    portals,
    colliders,
    ...(piskovnaOval ? { piskovnaOval } : {}),
    ferryDock: portals[0]?.pos ?? Object.values(anchors)[0].interactPos,
    signposts,
    extraMarks,
    collectiblePositions,
  };

  const outFile = path.join(DATA_DIR, `${cfg.zoneId}Map.json`);
  fs.writeFileSync(outFile, JSON.stringify(output, null, 2), 'utf8');
  console.log(`  Saved ${outFile}: roads=${roads.length}, rails=${rails.length}, buildings=${buildings.length}, parks=${parkPolygons.length}, river=${riverPolygons.length}, trees=${trees.length}`);
  for (const [k, a] of Object.entries(anchors)) {
    console.log(`    ${k}: pos=(${a.pos.x},${a.pos.y}) interact=(${a.interactPos.x},${a.interactPos.y})`);
  }
  for (const p of portals) {
    console.log(`    portal ${p.id} -> ${p.targetZone}: pos=(${p.pos.x},${p.pos.y})`);
  }
}

const ZONES_CFG = [
  {
    zoneId: 'valtirov',
    bbox: { minLat: 50.6704, maxLat: 50.6768, minLon: 14.1180, maxLon: 14.1362 },
    worldW: 2400,
    seed: 202611,
    includeLabe: true,
    anchors: [
      { id: 'valtirov_piskovna', lat: 50.67346, lon: 14.13106, w: 120, h: 80, ox: -92, oy: 16 },
      { id: 'valtirov_kopecek', lat: 50.67287, lon: 14.12145, w: 100, h: 68, ox: 0, oy: 56 },
      { id: 'valtirov_hrobka', lat: 50.67324, lon: 14.12005, w: 112, h: 86, ox: 74, oy: 22 },
    ],
    portals: [
      {
        id: 'to_velke_brezno',
        targetZone: 'velke_brezno',
        lat: 50.67135,
        lon: 14.13490,
        label: 'Velké Březno',
        sublabel: 'Labská stezka č. 2',
        icon: '🚲',
        transport: 'bike',
      },
      {
        id: 'to_povrly',
        targetZone: 'povrly',
        lat: 50.67410,
        lon: 14.13335,
        label: 'Povrly & Kozí vrch',
        sublabel: 'Přes Labe / Neštědice',
        icon: '⛰️',
        transport: 'ferry',
      },
    ],
    oval: { lat: 50.67346, lon: 14.13106, rxM: 64, ryM: 36 },
    collectibles: [
      { id: 'kolecko', lat: 50.67417, lon: 14.13071 },
    ],
    signposts: [
      { lat: 50.67252, lon: 14.12188, text: 'Valtířov žst.', sub: 'Trať Ústí – Děčín' },
    ],
    extraMarks: [
      { text: 'Valtířov žst.', icon: '🚉', lat: 50.67241, lon: 14.12193 },
    ],
  },
  {
    zoneId: 'povrly',
    bbox: { minLat: 50.6672, maxLat: 50.6772, minLon: 14.1348, maxLon: 14.1632 },
    worldW: 2800,
    seed: 202612,
    includeLabe: true,
    anchors: [
      { id: 'povrly_privoz', lat: 50.66828, lon: 14.14606, w: 86, h: 52, ox: 0, oy: -48 },
      { id: 'povrly_nestedice', lat: 50.67254, lon: 14.16071, w: 120, h: 74, ox: -82, oy: 24 },
      { id: 'povrly_kozivrch', lat: 50.67582, lon: 14.13684, w: 100, h: 72, ox: 56, oy: 44 },
    ],
    portals: [
      {
        id: 'to_velke_brezno',
        targetZone: 'velke_brezno',
        lat: 50.66838,
        lon: 14.14765,
        label: 'Velké Březno',
        sublabel: 'Přívoz přes Labe',
        icon: '⛴️',
        transport: 'ferry',
      },
      {
        id: 'to_valtirov',
        targetZone: 'valtirov',
        lat: 50.67019,
        lon: 14.13815,
        label: 'Valtířov',
        sublabel: 'Pískovna & hrobka',
        icon: '🚲',
        transport: 'bike',
      },
      {
        id: 'to_zubrnice',
        targetZone: 'zubrnice',
        lat: 50.67058,
        lon: 14.15680,
        label: 'Zubrnice',
        sublabel: 'Údolím na T3 / skanzen',
        icon: '🚂',
        transport: 'train',
      },
    ],
    collectibles: [
      { id: 'znelce', lat: 50.67525, lon: 14.13775 },
    ],
    signposts: [
      { lat: 50.67595, lon: 14.13745, text: 'Kozí vrch · 379 m', sub: 'Vyhlídka na Labe' },
      { lat: 50.67055, lon: 14.14015, text: 'Neštědice žst.', sub: 'Zastávka pod Kozím vrchem' },
    ],
    extraMarks: [
      { text: 'Neštědice žst.', icon: '🚉', lat: 50.67019, lon: 14.13999 },
      { text: 'Nádraží Povrly', icon: '🚉', lat: 50.67058, lon: 14.15680 },
    ],
  },
  {
    zoneId: 'zubrnice',
    bbox: { minLat: 50.6460, maxLat: 50.6514, minLon: 14.2158, maxLon: 14.2250 },
    worldW: 1900,
    seed: 202613,
    includeLabe: false,
    anchors: [
      { id: 'zubrnice_nadrazi', lat: 50.64698, lon: 14.21755, w: 120, h: 68, ox: 74, oy: 12 },
      { id: 'zubrnice_skanzen', lat: 50.64884, lon: 14.22125, w: 126, h: 80, ox: -10, oy: 62 },
      { id: 'zubrnice_kostel', lat: 50.64903, lon: 14.21988, w: 96, h: 72, ox: 58, oy: 36 },
    ],
    portals: [
      {
        id: 'to_velke_brezno',
        targetZone: 'velke_brezno',
        lat: 50.64688,
        lon: 14.21810,
        label: 'Velké Březno',
        sublabel: 'Hurvínek T3',
        icon: '🚂',
        transport: 'train',
      },
      {
        id: 'to_povrly',
        targetZone: 'povrly',
        lat: 50.65045,
        lon: 14.22115,
        label: 'Povrly & Kozí vrch',
        sublabel: 'Údolím přes středohoří',
        icon: '⛰️',
        transport: 'bike',
      },
    ],
    collectibles: [
      { id: 'zvonek_skanzen', lat: 50.64785, lon: 14.21994 },
    ],
    signposts: [
      { lat: 50.64955, lon: 14.22060, text: 'Muzeum v přírodě', sub: 'Lidová architektura' },
      { lat: 50.64799, lon: 14.22399, text: 'Kaple sv. Trojice', sub: 'Směr Týniště' },
    ],
    extraMarks: [
      { text: 'Hostinec U Pernekrů', icon: '🍽️', lat: 50.64785, lon: 14.21994 },
    ],
  },
];

async function main() {
  const sharedLabeCoords = await fetchSharedLabeWay();
  await sleep(900);
  for (const cfg of ZONES_CFG) {
    await buildZone(cfg, sharedLabeCoords);
    await sleep(1200);
  }
  console.log('\nAll 3 accurate interconnected village maps generated!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
