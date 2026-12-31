import type { LandmarkId, Vec2, WorldMapData, ZoneId, ZonePortal } from '../types/game';
import rawVelkeBrezno from './velkeBreznoMap.json';
import rawValtirov from './valtirovMap.json';
import rawPovrly from './povrlyMap.json';
import rawZubrnice from './zubrniceMap.json';

const vbBase = rawVelkeBrezno as unknown as WorldMapData;

const vbPortals: ZonePortal[] = [];
if (vbBase.anchors.ropik) {
  vbPortals.push({
    id: 'to_valtirov',
    targetZone: 'valtirov',
    pos: {
      x: Math.max(84, vbBase.anchors.ropik.interactPos.x - 165),
      y: Math.max(84, vbBase.anchors.ropik.interactPos.y - 18),
    },
    label: 'Valtířov',
    sublabel: 'Pískovna & hrobka',
    icon: '🚲',
    transport: 'bike',
  });
}
if (vbBase.anchors.privoz) {
  vbPortals.push({
    id: 'to_povrly',
    targetZone: 'povrly',
    pos: {
      x: vbBase.anchors.privoz.interactPos.x + 56,
      y: Math.max(70, vbBase.anchors.privoz.interactPos.y - 12),
    },
    label: 'Povrly & Kozí vrch',
    sublabel: 'Přívoz přes Labe',
    icon: '⛴️',
    transport: 'ferry',
  });
}
if (vbBase.anchors.nadrazi) {
  vbPortals.push({
    id: 'to_zubrnice',
    targetZone: 'zubrnice',
    pos: {
      x: Math.min(vbBase.width - 84, vbBase.anchors.nadrazi.interactPos.x + 76),
      y: vbBase.anchors.nadrazi.interactPos.y + 18,
    },
    label: 'Zubrnice',
    sublabel: 'Hurvínek T3 · skanzen',
    icon: '🚂',
    transport: 'train',
  });
}

const velkeBreznoMap: WorldMapData = {
  ...vbBase,
  zoneId: 'velke_brezno',
  portals: vbPortals,
};

const valtirovMap: WorldMapData = {
  ...(rawValtirov as unknown as WorldMapData),
  zoneId: 'valtirov',
};

const povrlyMap: WorldMapData = {
  ...(rawPovrly as unknown as WorldMapData),
  zoneId: 'povrly',
};

const zubrniceMap: WorldMapData = {
  ...(rawZubrnice as unknown as WorldMapData),
  zoneId: 'zubrnice',
};

export interface ZoneMeta {
  id: ZoneId;
  name: string;
  shortName: string;
  subtitle: string;
  icon: string;
  accentColor: string;
  travelHint: string;
  spawnAnchor: LandmarkId;
  map: WorldMapData;
}

export const ZONES: Record<ZoneId, ZoneMeta> = {
  velke_brezno: {
    id: 'velke_brezno',
    name: 'Velké Březno',
    shortName: 'Velké Březno',
    subtitle: 'Zámek · Pivovar · Školy · Přívoz · Nádraží',
    icon: '🏰',
    accentColor: '#b45309',
    travelHint: 'Centrum našeho sobotního dne',
    spawnAnchor: 'babicka',
    map: velkeBreznoMap,
  },
  valtirov: {
    id: 'valtirov',
    name: 'Valtířov',
    shortName: 'Valtířov',
    subtitle: 'In-line okruh Pískovna · Na Kopečku · Hrobka',
    icon: '🛼',
    accentColor: '#0284c7',
    travelHint: 'Po Labské stezce č. 2 kolem Řopíku',
    spawnAnchor: 'valtirov_piskovna',
    map: valtirovMap,
  },
  povrly: {
    id: 'povrly',
    name: 'Povrly & Kozí vrch',
    shortName: 'Povrly',
    subtitle: 'Přívoz · Neštědice · Vyhlídka 379 m',
    icon: '⛰️',
    accentColor: '#15803d',
    travelHint: 'Přívozem přes Labe na levý břeh',
    spawnAnchor: 'povrly_privoz',
    map: povrlyMap,
  },
  zubrnice: {
    id: 'zubrnice',
    name: 'Zubrnice',
    shortName: 'Zubrnice',
    subtitle: 'Hurvínek T3 · Skanzen · Kostel sv. Maří Magdaleny',
    icon: '🏡',
    accentColor: '#b91c1c',
    travelHint: 'Historickým motoráčkem M131 z nádraží',
    spawnAnchor: 'zubrnice_nadrazi',
    map: zubrniceMap,
  },
};

export const ZONE_ORDER: ZoneId[] = ['velke_brezno', 'valtirov', 'povrly', 'zubrnice'];

export function getZoneMap(zoneId: ZoneId): WorldMapData {
  return ZONES[zoneId].map;
}

export function getZoneForLandmark(landmarkId: LandmarkId): ZoneId {
  if (landmarkId.startsWith('valtirov_')) return 'valtirov';
  if (landmarkId.startsWith('povrly_')) return 'povrly';
  if (landmarkId.startsWith('zubrnice_')) return 'zubrnice';
  return 'velke_brezno';
}

// Compute natural arrival spot right beside the matching portal (never bouncing directly onto the trigger!)
export function getArrivalSpawn(fromZone: ZoneId | null, targetZone: ZoneId): Vec2 {
  const targetMap = getZoneMap(targetZone);
  const matchingPortal = fromZone
    ? targetMap.portals?.find((p) => p.targetZone === fromZone)
    : undefined;

  if (matchingPortal) {
    // Nudge slightly inward toward map center so the player lands cleanly beside the signpost
    const dx = targetMap.width * 0.5 - matchingPortal.pos.x;
    const dy = targetMap.height * 0.5 - matchingPortal.pos.y;
    const len = Math.hypot(dx, dy) || 1;
    return {
      x: Math.round(matchingPortal.pos.x + (dx / len) * 62),
      y: Math.round(matchingPortal.pos.y + (dy / len) * 62),
    };
  }

  const spawnAnchor = targetMap.anchors[ZONES[targetZone].spawnAnchor];
  if (spawnAnchor) {
    return { x: spawnAnchor.interactPos.x, y: spawnAnchor.interactPos.y + 20 };
  }
  const firstAnchor = Object.values(targetMap.anchors)[0];
  return firstAnchor
    ? { x: firstAnchor.interactPos.x, y: firstAnchor.interactPos.y + 20 }
    : { x: targetMap.width / 2, y: targetMap.height / 2 };
}
