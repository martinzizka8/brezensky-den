import type { AchievementId, LandmarkId, ShopItemId, ZoneId } from '../types/game';

export interface ShopItemDef {
  id: ShopItemId;
  name: string;
  icon: string;
  price: number;
  kind: 'upgrade' | 'hat' | 'glasses';
  hatStyle?: 'cap' | 'crown';
  description: string;
}

export const SHOP_ITEMS: ShopItemDef[] = [
  {
    id: 'turbo_bike',
    name: 'Turbo přehazovačka',
    icon: '⚙️',
    price: 12,
    kind: 'upgrade',
    description: 'Trvale +35 % vyšší rychlost jízdy i při sprintu po všech obcích.',
  },
  {
    id: 'coin_magnet',
    name: 'Magnet na koruny',
    icon: '🧲',
    price: 10,
    kind: 'upgrade',
    description: 'Zdvojnásobí dosah přitahování zlatých korun na ulici (135 px).',
  },
  {
    id: 'animal_treats',
    name: 'Pamlsky pro zvířata',
    icon: '🦴',
    price: 8,
    kind: 'upgrade',
    description: 'Každé pohlazení pejska nebo nakrmení kachen vynese dvojnásobnou odměnu.',
  },
  {
    id: 'cosmetic_glasses',
    name: 'Cool sluneční brýle',
    icon: '🕶️',
    price: 8,
    kind: 'glasses',
    description: 'Stylové letní brýle přímo na postavě — ať oslníš celé nábřeží!',
  },
  {
    id: 'cosmetic_cap',
    name: 'Březenská kšiltovka',
    icon: '🧢',
    price: 10,
    kind: 'hat',
    hatStyle: 'cap',
    description: 'Modro-zlatá sportovní kšiltovka z Aleje sportovců.',
  },
  {
    id: 'cosmetic_crown',
    name: 'Květinový věnec z Kolevu',
    icon: '🌼',
    price: 15,
    kind: 'hat',
    hatStyle: 'crown',
    description: 'Slavnostní věneček ze zahradnictví Kolev pro pravé šampiony údolí.',
  },
];

export interface RankDef {
  level: number;
  title: string;
  minFame: number;
  icon: string;
  color: string;
}

export const RANKS: RankDef[] = [
  { level: 1, title: 'Nováček od Labe', minFame: 0, icon: '🌱', color: '#4d7c0f' },
  { level: 2, title: 'Cyklista z Labské stezky', minFame: 60, icon: '🚲', color: '#0284c7' },
  { level: 3, title: 'Hrdina Pískovny', minFame: 160, icon: '🛼', color: '#7c3aed' },
  { level: 4, title: 'Znalec Velkobřezenska', minFame: 320, icon: '🧭', color: '#b45309' },
  { level: 5, title: 'Legenda Velkého Března', minFame: 520, icon: '👑', color: '#b91c1c' },
];

export function getRankForFame(fame: number): {
  current: RankDef;
  next: RankDef | null;
  progressPct: number;
} {
  let idx = 0;
  for (let i = 0; i < RANKS.length; i += 1) {
    if (fame >= RANKS[i].minFame) idx = i;
  }
  const current = RANKS[idx];
  const next = RANKS[idx + 1] ?? null;
  if (!next) {
    return { current, next: null, progressPct: 100 };
  }
  const span = Math.max(1, next.minFame - current.minFame);
  const progressPct = Math.max(0, Math.min(100, Math.round(((fame - current.minFame) / span) * 100)));
  return { current, next, progressPct };
}

export interface AchievementDef {
  id: AchievementId;
  title: string;
  icon: string;
  description: string;
  goalText: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'duck_boss',
    title: 'Kachní šéf',
    icon: '🦆',
    description: 'Nakrm kachny u Labe nebo u potoka alespoň 3×.',
    goalText: '3× krmení',
  },
  {
    id: 'dog_friend',
    title: 'Nejlepší kamarád psů',
    icon: '🐶',
    description: 'Pohlaď místní pejsky v obcích alespoň 3×.',
    goalText: '3× pohlazení',
  },
  {
    id: 'street_scorer',
    title: 'Pouliční kanonýr',
    icon: '⚽',
    description: 'Vstřel gól s fyzickým míčem přímo na hřišti FK Jiskra!',
    goalText: '1× live gól',
  },
  {
    id: 'event_hunter',
    title: 'Lovec bleskovek',
    icon: '⚡',
    description: 'Chyť nebo splň 2 rychlé březenské bleskovky.',
    goalText: '2× bleskovka',
  },
  {
    id: 'valley_reporter',
    title: 'Reportér údolí',
    icon: '📸',
    description: 'Vyfoť si 3 momentky na Polaroid foťák.',
    goalText: '3× fotka',
  },
  {
    id: 'local_patron',
    title: 'Místní mecenáš',
    icon: '🛍️',
    description: 'Pořiď si alespoň 2 vylepšení nebo doplňky v krámku.',
    goalText: '2× nákup',
  },
];

export const VILLAGE_CHATTER: Record<ZoneId, string[]> = {
  velke_brezno: [
    'Viděl někdo toho páva?!',
    'Babička Květa prej peče!',
    'Zase nestíhám přívoz!',
    'U Coopu došly rohlíky!',
    'Hurvínek už zase houká!',
    'Dneska je krásně u Labe.',
    'Prej bude sraz veteránů!',
    'Ta meruna letěla až k Řopíku!',
  ],
  valtirov: [
    'Na Pískovně to dneska fičí!',
    'Zajdem na preclík Na Kopeček?',
    'Ten asfalt má parádní grip!',
    'Hrobka Chotků je krásně opravená.',
    'Cyklisti jedou jak o závod!',
  ],
  povrly: [
    'Z Kozího vrchu je boží výhled!',
    'Přívoz pluje bez šplouchnutí!',
    'V Neštědicích už brzdí vlak.',
    'Pozdravuj ve Velkém Březně!',
    'Vzduch od řeky krásně voní.',
  ],
  zubrnice: [
    'Hurvínek píská do celého údolí!',
    'V krámku maj čerstvý křížaly!',
    'Ty lípy u kostela pamatujou!',
    'Krásný starý roubenky, viď?',
    'Dneska tu voní dřevo a bylinky.',
  ],
};

const ZONE_CAPTION_PREFIX: Record<ZoneId, string> = {
  velke_brezno: 'Velké Březno',
  valtirov: 'Valtířov',
  povrly: 'Povrly & Kozí vrch',
  zubrnice: 'Zubrnice',
};

const LANDMARK_CAPTIONS: Partial<Record<LandmarkId, string[]>> = {
  babicka: ['U babičky Květy v Kolevu', 'Muškáty jak z pohádky'],
  coop: ['Fronta na rohlíky u Coopu', 'Záhada zeleného AlzaBoxu'],
  zamek: ['Zámecká pohoda u Chotků', 'Ferdinand se zase předvádí'],
  pivovar: ['Knír pana Cibicha žije dál', 'Pivovarská v letním slunci'],
  nadrazi: ['Hurvínek připraven k odjezdu', 'Lokálka T3 ve formě'],
  privoz: ['Přes Labe suchou nohou', 'Kapitán Tomáš na vlnách'],
  jiskra: ['Sobotní derby na Jiskře', 'Gól do šibenice u Labe'],
  valtirov_piskovna: ['Rychlá kola na Pískovně', 'Nejlepší asfalt široko daleko'],
  valtirov_hrobka: ['Tichý kout u sv. Václava', 'Stopy rodu Chotků'],
  povrly_kozivrch: ['Celé údolí jako na dlani', '379 metrů čisté radosti'],
  zubrnice_skanzen: ['Návrat o sto let zpátky', 'Křížaly ze zubrnického krámku'],
};

export function buildPhotoCaption(
  zoneId: ZoneId,
  nearestLandmarkId: LandmarkId | null,
  hasEvent: boolean,
): string {
  if (hasEvent) {
    return `${ZONE_CAPTION_PREFIX[zoneId]} · Bleskovka v akci! ⚡`;
  }
  const pool = nearestLandmarkId ? LANDMARK_CAPTIONS[nearestLandmarkId] : undefined;
  if (pool && pool.length > 0) {
    return pool[Math.floor(Math.random() * pool.length)];
  }
  const fallbacks = [
    `Léto v ${ZONE_CAPTION_PREFIX[zoneId]}`,
    `Momentka z ${ZONE_CAPTION_PREFIX[zoneId]}`,
    `Sobotní jízda · ${ZONE_CAPTION_PREFIX[zoneId]}`,
  ];
  return fallbacks[Math.floor(Math.random() * fallbacks.length)];
}
