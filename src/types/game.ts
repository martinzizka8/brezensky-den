export type HeroId = 'matej' | 'tereza';

export type ZoneId = 'velke_brezno' | 'valtirov' | 'povrly' | 'zubrnice';

export type LandmarkId =
  | 'babicka'
  | 'coop'
  | 'zamek'
  | 'nadrazi'
  | 'privoz'
  | 'pivovar'
  | 'tivoli'
  | 'jiskra'
  | 'ropik'
  | 'urad'
  | 'skola1'
  | 'jidelna'
  | 'skola2'
  | 'skolka'
  | 'valtirov_piskovna'
  | 'valtirov_kopecek'
  | 'valtirov_hrobka'
  | 'povrly_privoz'
  | 'povrly_nestedice'
  | 'povrly_kozivrch'
  | 'zubrnice_nadrazi'
  | 'zubrnice_skanzen'
  | 'zubrnice_kostel';

export type NpcId =
  | 'babicka'
  | 'zdena'
  | 'hana'
  | 'franta'
  | 'pepa'
  | 'jaroslav'
  | 'mirek'
  | 'tomas'
  | 'tajemnice'
  | 'karel'
  | 'jarka'
  | 'jana'
  | 'lucka'
  | 'patrik'
  | 'bozena'
  | 'ondrej'
  | 'dalibor'
  | 'klara'
  | 'vera';

export type QuestId =
  | 'q_babicka'
  | 'q_pav'
  | 'q_hurvinek'
  | 'q_privoz'
  | 'q_cibich'
  | 'q_jiskra'
  | 'q_skola1'
  | 'q_jidelna'
  | 'q_skola2'
  | 'q_skolka'
  | 'q_piskovna'
  | 'q_valtirov'
  | 'q_kozivrch'
  | 'q_povrly'
  | 'q_zubrnice'
  | 'q_slavnost';

export type MiniGameId =
  | 'alzabox'
  | 'peacock'
  | 'trainswitch'
  | 'ferry'
  | 'quiz'
  | 'penalty'
  | 'schoolbell'
  | 'canteen'
  | 'chalkboard'
  | 'kindergarten'
  | 'inline_race'
  | 'panorama'
  | 'oldshop'
  | 'radio';

export type CollectibleId =
  | 'tacek'
  | 'zalud'
  | 'jizdenka'
  | 'kolecko'
  | 'znelce'
  | 'zvonek_skanzen';

export type InventoryItemId =
  | 'ubrousek'
  | 'valecek'
  | 'tvaroh'
  | 'kolac'
  | 'kolo'
  | 'vip_paska'
  | 'pametni_jizdenka'
  | 'plavcik_prukaz'
  | 'cedule_cibich'
  | 'malinovka'
  | 'mic_jiskra'
  | 'sala_jiskra'
  | 'klic_skolnik'
  | 'buchticky'
  | 'krida'
  | 'slunicko_razitko'
  | 'kronika'
  | 'medaile_piskovna'
  | 'preclik_kopecek'
  | 'erb_chotek'
  | 'dalekohled_kozi'
  | 'stuha_povrly'
  | 'balicek_zubrnice'
  | 'tacek'
  | 'zalud'
  | 'jizdenka'
  | 'kolecko'
  | 'znelce'
  | 'zvonek_skanzen';

export type TimeOfDay = 'rano' | 'dopoledne' | 'poledne' | 'odpoledne' | 'zlata';

export type QuestStatus = 'locked' | 'available' | 'active' | 'ready' | 'completed';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type RoadKind = 'main' | 'local' | 'cycleway' | 'footway' | 'service';

export interface MapRoad {
  id: string;
  name?: string;
  kind: RoadKind;
  points: Vec2[];
}

export interface MapRail {
  id: string;
  name?: string;
  points: Vec2[];
}

export interface MapPolygon {
  id: string;
  name?: string;
  kind: 'water' | 'park' | 'forest' | 'meadow' | 'pitch' | 'building';
  points: Vec2[];
}

export interface StreetSign {
  name: string;
  x: number;
  y: number;
  angle?: number;
}

export interface LandmarkAnchor {
  id: LandmarkId;
  pos: Vec2;
  interactPos: Vec2;
  footprint: Rect;
}

export interface ZonePortal {
  id: string;
  targetZone: ZoneId;
  pos: Vec2;
  label: string;
  sublabel: string;
  icon: string;
  transport: 'bike' | 'ferry' | 'train';
}

export interface WorldMapData {
  zoneId?: ZoneId;
  source: 'osm' | 'fallback';
  width: number;
  height: number;
  fetchedAt: string;
  bounds: {
    minLat: number;
    maxLat: number;
    minLon: number;
    maxLon: number;
  };
  riverPolygons: MapPolygon[];
  parkPolygons: MapPolygon[];
  buildings: MapPolygon[];
  roads: MapRoad[];
  rails: MapRail[];
  streetSigns: StreetSign[];
  trees: { x: number; y: number; r: number; shade: number }[];
  anchors: Partial<Record<LandmarkId, LandmarkAnchor>>;
  portals?: ZonePortal[];
  colliders: Rect[];
  ferryDock?: Vec2;
  ferryNorthDock?: Vec2;
  labeSouthBank?: Vec2[];
  labeNorthBank?: Vec2[];
  labeRiverPolygon?: Vec2[];
  tennisCourts?: Rect[];
  peacockZone?: Rect;
  piskovnaOval?: { cx: number; cy: number; rx: number; ry: number };
  ropikPos?: Vec2;
  jiskraPitch?: Rect;
  signposts: { text: string; sub?: string; x: number; y: number }[];
  extraMarks?: { text: string; icon?: string; x: number; y: number }[];
  collectiblePositions?: Partial<Record<CollectibleId, Vec2>>;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  shortDesc: string;
  quote: string;
  portrait: string;
  shirtColor: string;
  hairColor: string;
  pantsColor: string;
  backpackColor: string;
  accentColor: string;
}

export interface LandmarkDef {
  id: LandmarkId;
  zoneId: ZoneId;
  name: string;
  shortName: string;
  address: string;
  description: string;
  icon: string;
  color: string;
  funFact: string;
}

export interface NpcDef {
  id: NpcId;
  zoneId: ZoneId;
  name: string;
  role: string;
  landmarkId: LandmarkId;
  portrait: string;
  shirtColor: string;
  hairColor: string;
  hatColor?: string;
  greetingLines: string[];
  bellReactions: string[];
}

export interface InventoryItemDef {
  id: InventoryItemId;
  name: string;
  icon: string;
  description: string;
  isCollectible?: boolean;
}

export interface CollectibleDef {
  id: CollectibleId;
  zoneId: ZoneId;
  itemId: InventoryItemId;
  name: string;
  hint: string;
  pos: Vec2;
  icon: string;
  description: string;
}

export interface PostcardDef {
  id: LandmarkId;
  zoneId: ZoneId;
  title: string;
  subtitle: string;
  realFact: string;
  accentColor: string;
  badge: string;
  icon: string;
  photo?: string;
  photoCredit?: string;
}

export interface QuestDef {
  id: QuestId;
  zoneId: ZoneId;
  title: string;
  shortTitle: string;
  giver: NpcId;
  landmarkId: LandmarkId;
  targetLandmarkId?: LandmarkId;
  summary: string;
  steps: string[];
  rewardText: string;
  rewardItems: InventoryItemId[];
  unlocksPostcard: LandmarkId;
  miniGame?: MiniGameId;
}

export interface GameRecords {
  bestInlineMs: number | null;
  bestPenaltyScore: number;
  ferryZeroSplash: boolean;
}

export interface DialogueChoice {
  label: string;
  nextId?: string;
  action?:
    | { type: 'startQuest'; questId: QuestId }
    | { type: 'completeQuest'; questId: QuestId }
    | { type: 'startMiniGame'; miniGame: MiniGameId; questId: QuestId }
    | { type: 'giveItem'; itemId: InventoryItemId }
    | { type: 'setFlag'; flag: string; value: boolean | string }
    | { type: 'advanceQuestStage'; questId: QuestId; stage: number }
    | { type: 'finishGame' }
    | { type: 'close' };
  variant?: 'primary' | 'funny' | 'neutral';
}

export interface DialogueNode {
  id: string;
  speaker: 'npc' | 'hero' | 'narrator';
  speakerName?: string;
  text: string;
  mood?: 'happy' | 'funny' | 'surprised' | 'proud' | 'neutral';
  choices: DialogueChoice[];
}

export interface QuestRuntimeState {
  status: QuestStatus;
  stage: number;
  miniGameWon: boolean;
}

export type RadioVariantId = 'slavnostni' | 'babicka' | 'cibich';

export type ShopItemId =
  | 'turbo_bike'
  | 'coin_magnet'
  | 'animal_treats'
  | 'cosmetic_glasses'
  | 'cosmetic_cap'
  | 'cosmetic_crown';

export type AchievementId =
  | 'duck_boss'
  | 'dog_friend'
  | 'street_scorer'
  | 'event_hunter'
  | 'valley_reporter'
  | 'local_patron';

export interface PolaroidPhoto {
  id: string;
  dataUrl: string;
  caption: string;
  zoneId: ZoneId;
  takenAt: number;
}

export type LiveEventKind =
  | 'runaway_peacock'
  | 'fresh_pastries'
  | 'lost_balloon'
  | 'golden_photo';

export interface LiveEventState {
  id: string;
  kind: LiveEventKind;
  zoneId: ZoneId;
  title: string;
  subtitle: string;
  icon: string;
  pos: Vec2;
  rewardCoins: number;
  rewardFame: number;
  expiresAt: number;
}

export interface PlayerFunStats {
  ducksFed: number;
  dogsPetted: number;
  streetGoals: number;
  eventsWon: number;
  photosTaken: number;
}

export interface GameState {
  phase: 'title' | 'playing' | 'ending';
  heroId: HeroId;
  currentZone: ZoneId;
  visitedZones: ZoneId[];
  playerPos: Vec2;
  playerDir: Vec2;
  onBike: boolean;
  bikeUnlocked: boolean;
  timeOfDay: TimeOfDay;
  quests: Record<QuestId, QuestRuntimeState>;
  activeQuestId: QuestId | null;
  inventory: InventoryItemId[];
  collectiblesFound: CollectibleId[];
  discoveredLandmarks: LandmarkId[];
  unlockedPostcards: LandmarkId[];
  flags: Record<string, boolean | string>;
  radioVariant: RadioVariantId | null;
  bellRings: number;
  records: GameRecords;
  coins: number;
  fame: number;
  ownedShopItems: ShopItemId[];
  equippedHat: 'none' | 'cap' | 'crown';
  equippedGlasses: boolean;
  achievements: AchievementId[];
  stats: PlayerFunStats;
  photos: PolaroidPhoto[];
  startedAt: number;
  finishedAt: number | null;
}

export interface ActiveDialogue {
  npcId: NpcId;
  nodes: Record<string, DialogueNode>;
  currentNodeId: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  body?: string;
  icon: string;
  kind: 'info' | 'quest' | 'item' | 'postcard' | 'funny';
}
