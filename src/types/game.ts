export type HeroId = 'matej' | 'tereza';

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
  | 'skolka';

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
  | 'lucka';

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
  | 'radio';

export type CollectibleId = 'tacek' | 'zalud' | 'jizdenka';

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
  | 'tacek'
  | 'zalud'
  | 'jizdenka';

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

export interface WorldMapData {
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
  anchors: Record<LandmarkId, LandmarkAnchor>;
  colliders: Rect[];
  ferryDock: Vec2;
  ferryNorthDock?: Vec2;
  labeSouthBank?: Vec2[];
  labeNorthBank?: Vec2[];
  labeRiverPolygon?: Vec2[];
  tennisCourts?: Rect[];
  peacockZone: Rect;
  piskovnaOval: { cx: number; cy: number; rx: number; ry: number };
  ropikPos: Vec2;
  jiskraPitch: Rect;
  signposts: { text: string; sub?: string; x: number; y: number }[];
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
  itemId: InventoryItemId;
  name: string;
  hint: string;
  pos: Vec2;
  icon: string;
  description: string;
}

export interface PostcardDef {
  id: LandmarkId;
  title: string;
  subtitle: string;
  realFact: string;
  accentColor: string;
  badge: string;
  icon: string;
}

export interface QuestDef {
  id: QuestId;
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

export interface GameState {
  phase: 'title' | 'playing' | 'ending';
  heroId: HeroId;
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
