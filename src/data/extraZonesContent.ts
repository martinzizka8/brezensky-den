import type {
  CollectibleDef,
  DialogueNode,
  GameState,
  InventoryItemDef,
  LandmarkDef,
  NpcDef,
  NpcId,
  PostcardDef,
  QuestDef,
} from '../types/game';
import valtirovMap from './valtirovMap.json';
import povrlyMap from './povrlyMap.json';
import zubrniceMap from './zubrniceMap.json';
import postcardPhotosRaw from './postcardPhotos.json';

const ASSET_BASE = `${import.meta.env.BASE_URL}assets/`;
const PHOTOS = postcardPhotosRaw as Record<string, { file: string; credit: string }>;

function photoProps(id: string): { photo?: string; photoCredit?: string } {
  const entry = PHOTOS[id];
  if (!entry) return {};
  return {
    photo: `${ASSET_BASE}${entry.file}`,
    photoCredit: entry.credit,
  };
}

export const EXTRA_LANDMARKS: Partial<Record<string, LandmarkDef>> = {
  valtirov_piskovna: {
    id: 'valtirov_piskovna',
    zoneId: 'valtirov',
    name: 'Sportovně-rekreační areál Pískovna',
    shortName: 'Pískovna · In-line',
    address: 'Valtířov, Velké Březno',
    description:
      'Skutečný volně přístupný sportovní areál s oblíbeným asfaltovým in-line oválem dlouhým téměř 500 metrů, dětským hřištěm i stánkem.',
    icon: '🛼',
    color: '#0284c7',
    funFact:
      'Asfaltový okruh v areálu Pískovna ve Valtířově měří necelých 500 metrů a sjíždějí se sem bruslaři, děti na koloběžkách i cyklisté z celé Labské stezky.',
  },
  valtirov_kopecek: {
    id: 'valtirov_kopecek',
    zoneId: 'valtirov',
    name: 'Hostinec Na Kopečku',
    shortName: 'Na Kopečku',
    address: 'Valtířov č. p. 8',
    description:
      'Tradiční valtířovská hospoda u křižovatky nad Pískovnou a železniční zastávkou — místo, kde po šlapání do pedálů chutná limonáda i teplý preclík.',
    icon: '🥨',
    color: '#b45309',
    funFact:
      'Hostinec Na Kopečku (Valtířov 8) je přirozeným orientačním bodem pro všechny, kdo odbočují z hlavní silnice směrem k Labské stezce a Pískovně.',
  },
  valtirov_hrobka: {
    id: 'valtirov_hrobka',
    zoneId: 'valtirov',
    name: 'Kostel sv. Václava & Chotkovská hrobka',
    shortName: 'Kostel & Hrobka',
    address: 'Valtířov, nad železniční tratí',
    description:
      'Pozdně gotický kostel sv. Václava s unikátním renesančním epitafem rodu Bocků a novorenesanční hrobka velkobřezenských Chotků.',
    icon: '⛪',
    color: '#4f46e5',
    funFact:
      'Vedle kostela sv. Václava ve Valtířově stojí monumentální rodová hrobka Chotků — stejného šlechtického rodu, který postavil Nový zámek ve Velkém Březně.',
  },
  povrly_privoz: {
    id: 'povrly_privoz',
    zoneId: 'povrly',
    name: 'Přístaviště Povrly–Neštědice',
    shortName: 'Přístav Povrly',
    address: 'Levý břeh Labe, Povrly',
    description:
      'Severní molo přívozu z Velkého Března na levém břehu Labe. Odtud vede cesta do Neštědic i prudkým výstupem na Kozí vrch.',
    icon: '⛴️',
    color: '#0369a1',
    funFact:
      'Levý břeh u Povrlů a Neštědic spojuje s Velkým Březnem tradiční upoutaný přívoz, díky němuž cyklisté nemusí objíždět Labe až přes Ústí.',
  },
  povrly_nestedice: {
    id: 'povrly_nestedice',
    zoneId: 'povrly',
    name: 'Obecní úřad Povrly (Mírová 165/7)',
    shortName: 'Povrly · ObÚ',
    address: 'Mírová 165/7, 403 32 Povrly',
    description:
      'Skutečné centrum obce Povrly nedaleko vlakového nádraží a cesty od Neštědic. Právě tady úřaduje starosta Dalibor s výhledem přes Labe.',
    icon: '🏛️',
    color: '#1d4ed8',
    funFact:
      'Obecní úřad Povrly sídlí na adrese Mírová 165/7 nedaleko nádraží Povrly. Na východě vede údolní cesta do Českého středohoří, na západě leží Neštědice a Kozí vrch (379 m n. m.).',
  },
  povrly_kozivrch: {
    id: 'povrly_kozivrch',
    zoneId: 'povrly',
    name: 'Vyhlídka Kozí vrch (379 m n. m.)',
    shortName: 'Kozí vrch',
    address: 'Přírodní rezervace Kozí vrch',
    description:
      'Dominantní čedičový kužel přímo naproti Velkému Březnu! Z vrcholu 379 m n. m. je celé údolí Labe, zámek i pivovar jako na dlani.',
    icon: '⛰️',
    color: '#15803d',
    funFact:
      'Kozí vrch je výrazný fonolitový (znělcový) suk Českého středohoří a národní přírodní rezervace. Je oblíbeným výletním cílem s nezapomenutelným výhledem na Labe.',
  },
  zubrnice_nadrazi: {
    id: 'zubrnice_nadrazi',
    zoneId: 'zubrnice',
    name: 'Nádraží Zubrnice-Týniště',
    shortName: 'Nádraží Zubrnice',
    address: 'Zubrnice, trať T3',
    description:
      'Konečná zastávka turistické lokálky z Velkého Března. Právě sem s pískáním přijíždí historický motoráček M131 „Hurvínek“!',
    icon: '🚂',
    color: '#b91c1c',
    funFact:
      'Železniční muzeum v Zubrnicích uchovává historickou nádražní budovu, drezíny i sbírku kolejových vozidel na legendární trati z roku 1890.',
  },
  zubrnice_skanzen: {
    id: 'zubrnice_skanzen',
    zoneId: 'zubrnice',
    name: 'Muzeum v přírodě Zubrnice (Skanzen)',
    shortName: 'Skanzen Zubrnice',
    address: 'Zubrnice, památková rezervace',
    description:
      'Jediný skanzen v Ústeckém kraji s roubenými a hrázděnými domy, starou vesnickou školou i voňavým historickým kupeckým krámkem.',
    icon: '🏡',
    color: '#92400e',
    funFact:
      'Muzeum v přírodě Zubrnice pečuje o lidovou architekturu Českého středohoří. Najdete tu historickou usedlost čp. 61, kupecký obchod, školu i sušárnu ovoce.',
  },
  zubrnice_kostel: {
    id: 'zubrnice_kostel',
    zoneId: 'zubrnice',
    name: 'Kostel sv. Maří Magdaleny & náves',
    shortName: 'Kostel Zubrnice',
    address: 'Náves, Zubrnice',
    description:
      'Barokní dominanta Zubrnic obklopená památnými lípami. Právě záchrana tohoto kostela kdysi odstartovala vznik celého skanzenu.',
    icon: '🔔',
    color: '#7c2d12',
    funFact:
      'Kostel sv. Maří Magdaleny stál na počátku záchranného příběhu Zubrnic — bez nadšenců, kteří ho zachránili před demolicí, by dnes slavný skanzen neexistoval.',
  },
};

export const EXTRA_NPCS: Partial<Record<string, NpcDef>> = {
  patrik: {
    id: 'patrik',
    zoneId: 'valtirov',
    name: 'Bruslař Patrik',
    role: 'Místní jezdec na Pískovně (Valtířov)',
    landmarkId: 'valtirov_piskovna',
    portrait: `${ASSET_BASE}portrait-patrik.jpg`,
    shirtColor: '#0284c7',
    hairColor: '#5a3a22',
    greetingLines: [
      'Nazdar! Tak konečně někdo dorazil na opravdovej valtířovskej ovál!',
      'Dvě kola po asfaltu v Pískovně — kdo má nejrychlejší čas, zapisuje se do pasu!',
    ],
    bellReactions: [
      'Písk! V Pískovně maj přednost brusle a dobrá nálada!',
      'Slušný tempo po Labský stezce!',
    ],
  },
  bozena: {
    id: 'bozena',
    zoneId: 'valtirov',
    name: 'Hostinská Božena',
    role: 'Hostinec Na Kopečku (Valtířov 8)',
    landmarkId: 'valtirov_kopecek',
    portrait: `${ASSET_BASE}portrait-bozena.jpg`,
    shirtColor: '#9f1239',
    hairColor: '#7c2d12',
    greetingLines: [
      'Vítej Na Kopečku! U nás se staví půlka Labský stezky pro kofolu a teplý preclík.',
      'Chodí sem i Ondřej z kostela — pořád má plný kapsy starejch kronik!',
    ],
    bellReactions: [
      'Opři si kolo pod lípou, hlavně ať nezvoníš sousedovi do polívky!',
    ],
  },
  ondrej: {
    id: 'ondrej',
    zoneId: 'valtirov',
    name: 'Památkář Ondřej',
    role: 'Kostel sv. Václava & Chotkovská hrobka',
    landmarkId: 'valtirov_hrobka',
    portrait: `${ASSET_BASE}portrait-ondrej.jpg`,
    shirtColor: '#3f6212',
    hairColor: '#5c4033',
    greetingLines: [
      'Ahoj! Právě luštím rodovou historii Chotků tady ve Valtířově.',
      'Jenže mi kručí v břiše tak hlasitě, že mi to přehluší i kostelní zvon!',
    ],
    bellReactions: [
      'Tady u hrobky prosím tišeji — historie má ráda klid!',
    ],
  },
  dalibor: {
    id: 'dalibor',
    zoneId: 'povrly',
    name: 'Starosta Dalibor',
    role: 'Starosta obce Povrly (Mírová 165/7)',
    landmarkId: 'povrly_nestedice',
    portrait: `${ASSET_BASE}portrait-dalibor.jpg`,
    shirtColor: '#1d4ed8',
    hairColor: '#374151',
    greetingLines: [
      'Dobrý den na levém břehu! Jsem rád, že přívoz mezi Povrly a Velkým Březnem frčí naplno.',
      'Když si uděláš chvilku, domluvíme sousedský pozdrav na vaši zámeckou slavnost!',
    ],
    bellReactions: [
      'Příští rok postavíme cyklopruh až k vodě, slibuju!',
    ],
  },
  klara: {
    id: 'klara',
    zoneId: 'povrly',
    name: 'Turistka Klára',
    role: 'Vyhlídka Kozí vrch (379 m n. m.)',
    landmarkId: 'povrly_kozivrch',
    portrait: `${ASSET_BASE}portrait-klara.jpg`,
    shirtColor: '#15803d',
    hairColor: '#78350f',
    greetingLines: [
      'Páni, ten výšlap dal zabrat, co? Ale podívej se dolů na Labe!',
      'Půjčím ti dalekohled — zkus najít všechny památky Velkého Března!',
    ],
    bellReactions: [
      'Sem nahoru se kolo tahá těžko, respekt!',
    ],
  },
  vera: {
    id: 'vera',
    zoneId: 'zubrnice',
    name: 'Průvodkyně Věra',
    role: 'Muzeum v přírodě Zubrnice (Skanzen)',
    landmarkId: 'zubrnice_skanzen',
    portrait: `${ASSET_BASE}portrait-vera.jpg`,
    shirtColor: '#b45309',
    hairColor: '#854d0e',
    greetingLines: [
      'Vítejte ve skanzenu v Zubrnicích! Hurvínek vás vysadil na správné konečné.',
      'Náš historický kupecký krámek potřebuje na chvilku šikovného pomocníka za váhu!',
    ],
    bellReactions: [
      'Do skanzenu se jezdí pomalu — ať nesplašíte slepice u špýcharu!',
    ],
  },
};

export const EXTRA_ITEMS: Partial<Record<string, InventoryItemDef>> = {
  medaile_piskovna: {
    id: 'medaile_piskovna',
    name: 'Bruslařská medaile Pískovna',
    icon: '🥇',
    description: 'Památeční medaile za dvě rychlá kola na 500 m asfaltovém okruhu ve Valtířově.',
  },
  preclik_kopecek: {
    id: 'preclik_kopecek',
    name: 'Teplý preclík Na Kopečku',
    icon: '🥨',
    description: 'Čerstvý slaný preclík od paní Boženy z Hostince Na Kopečku (Valtířov 8).',
  },
  erb_chotek: {
    id: 'erb_chotek',
    name: 'Otisk erbu Chotků',
    icon: '📜',
    description: 'Vzácný frotážní otisk od památkáře Ondřeje z valtířovské hrobky.',
  },
  dalekohled_kozi: {
    id: 'dalekohled_kozi',
    name: 'Výletní odznak Kozí vrch',
    icon: '🔭',
    description: 'Potvrzení, že jsi z 379 m n. m. bezpečně poznal celé Velké Březno.',
  },
  stuha_povrly: {
    id: 'stuha_povrly',
    name: 'Sousedská stuha z Povrlů',
    icon: '🎀',
    description: 'Oficiální pozdrav od starosty Dalibora přes řeku Labe pro zámeckou slavnost.',
  },
  balicek_zubrnice: {
    id: 'balicek_zubrnice',
    name: 'Kornout křížal ze Zubrnic',
    icon: '🛍️',
    description: 'Sladká výslužka z historického kupeckého krámku ve skanzenu.',
  },
  kolecko: {
    id: 'kolecko',
    name: 'Svítící kolečko z Pískovny',
    icon: '🛞',
    description: 'Zatoulané in-line kolečko nalezené nedaleko bunkru O3/20 ve Valtířově.',
    isCollectible: true,
  },
  znelce: {
    id: 'znelce',
    name: 'Úlomek znělce z Kozího vrchu',
    icon: '🪨',
    description: 'Když do něj lehce ťukneš, zazvoní jak malý horský zvon — pravý fonolit!',
    isCollectible: true,
  },
  zvonek_skanzen: {
    id: 'zvonek_skanzen',
    name: 'Mosazný zvoneček ze Zubrnic',
    icon: '🛎️',
    description: 'Starobylý kupecký zvoneček ze zubrnické návsi u Lučního potoka.',
    isCollectible: true,
  },
};

export const EXTRA_COLLECTIBLES: CollectibleDef[] = [
  {
    id: 'kolecko',
    zoneId: 'valtirov',
    itemId: 'kolecko',
    name: 'Svítící kolečko z Pískovny',
    hint: 'Severně od in-line oválu ve Valtířově, kousek od řopíku O3/20.',
    pos: {
      x: (valtirovMap.collectiblePositions as Record<string, { x: number; y: number }>).kolecko?.x ?? 1726,
      y: (valtirovMap.collectiblePositions as Record<string, { x: number; y: number }>).kolecko?.y ?? 349,
    },
    icon: '🛞',
    description: 'Zapomenuté barevné kolečko ze závodu na valtířovské Pískovně.',
  },
  {
    id: 'znelce',
    zoneId: 'povrly',
    itemId: 'znelce',
    name: 'Úlomek znělce z Kozího vrchu',
    hint: 'Na lesní pěšině těsně pod vyhlídkou Kozí vrch nad Labem.',
    pos: {
      x: (povrlyMap.collectiblePositions as Record<string, { x: number; y: number }>).znelce?.x ?? 455,
      y: (povrlyMap.collectiblePositions as Record<string, { x: number; y: number }>).znelce?.y ?? 475,
    },
    icon: '🪨',
    description: 'Slavná fonolitová hornina Českého středohoří zvaná znělec.',
  },
  {
    id: 'zvonek_skanzen',
    zoneId: 'zubrnice',
    itemId: 'zvonek_skanzen',
    name: 'Mosazný zvoneček ze Zubrnic',
    hint: 'U Hostince U Pernekrů a Lučního potoka mezi nádražím a skanzenem.',
    pos: {
      x: (zubrniceMap.collectiblePositions as Record<string, { x: number; y: number }>).zvonek_skanzen?.x ?? 783,
      y: (zubrniceMap.collectiblePositions as Record<string, { x: number; y: number }>).zvonek_skanzen?.y ?? 1106,
    },
    icon: '🛎️',
    description: 'Vzácná památka z dob starého zubrnického kupeckého krámku.',
  },
];

export const EXTRA_POSTCARDS: Partial<Record<string, PostcardDef>> = {
  valtirov_piskovna: {
    id: 'valtirov_piskovna',
    zoneId: 'valtirov',
    title: 'Areál Pískovna — In-line okruh',
    subtitle: 'Valtířov · 500 metrů hladkého asfaltu',
    realFact:
      'Sportovně-rekreační areál Pískovna ve Valtířově patří k nejoblíbenějším místům pro rodinné bruslení v okolí Ústí nad Labem — napojený přímo na Labskou stezku.',
    accentColor: '#0284c7',
    badge: 'IN-LINE OVÁL',
    icon: '🛼',
  },
  valtirov_hrobka: {
    id: 'valtirov_hrobka',
    zoneId: 'valtirov',
    title: 'Kostel sv. Václava & Chotkovská hrobka',
    subtitle: 'Valtířov · historie rodu Chotků',
    realFact:
      'Novorenesanční hrobku u gotického kostela sv. Václava nechali vybudovat velkobřezenští Chotkové. Hned vedle zaujme renesanční epitaf rodu Bocků.',
    accentColor: '#4f46e5',
    badge: 'VALTÍŘOV',
    icon: '⛪',
    ...photoProps('valtirov_hrobka'),
  },
  povrly_kozivrch: {
    id: 'povrly_kozivrch',
    zoneId: 'povrly',
    title: 'Vyhlídka Kozí vrch',
    subtitle: '379 m n. m. · České středohoří',
    realFact:
      'Národní přírodní rezervace Kozí vrch se tyčí přímo naproti Velkému Březnu. Z jeho skalnatého vrcholu je parádní panoramatický rozhled na labské údolí.',
    accentColor: '#15803d',
    badge: 'VYHLÍDKA 379 m',
    icon: '⛰️',
    ...photoProps('povrly_kozivrch'),
  },
  povrly_nestedice: {
    id: 'povrly_nestedice',
    zoneId: 'povrly',
    title: 'Obec Povrly & Neštědice',
    subtitle: 'Levý břeh Labe · sousedé od přívozu',
    realFact:
      'Obec Povrly leží přímo naproti Velkému Březnu přes Labe. Návštěvníci tu ocení klidnou přírodu, zastávku Neštědice i koupaliště v údolí Lužeckého potoka.',
    accentColor: '#1d4ed8',
    badge: 'LEVÝ BŘEH LABE',
    icon: '🚉',
    ...photoProps('povrly_nestedice'),
  },
  zubrnice_skanzen: {
    id: 'zubrnice_skanzen',
    zoneId: 'zubrnice',
    title: 'Muzeum v přírodě Zubrnice',
    subtitle: 'Skanzen · kupecký krámek & roubenky',
    realFact:
      'Skanzen v Zubrnicích je živým muzeem lidové architektury Českého středohoří. Každý dům tu vypráví příběh venkovských řemesel, staré školy i obchůdku.',
    accentColor: '#92400e',
    badge: 'SKANZEN',
    icon: '🏡',
    ...photoProps('zubrnice_skanzen'),
  },
  valtirov_kopecek: {
    id: 'valtirov_kopecek',
    zoneId: 'valtirov',
    title: 'Hostinec Na Kopečku',
    subtitle: 'Valtířov 8 · občerstvení na trase',
    realFact:
      'Tradiční valtířovský Hostinec Na Kopečku (čp. 8) vítá cyklisty z Labské stezky i místní, kteří míří na Pískovnu nebo ke kostelu sv. Václava.',
    accentColor: '#b45309',
    badge: 'VALTÍŘOV',
    icon: '🥨',
  },
  povrly_privoz: {
    id: 'povrly_privoz',
    zoneId: 'povrly',
    title: 'Přístaviště Povrly–Neštědice',
    subtitle: 'Levý břeh Labe · zastávka přívozu',
    realFact:
      'Severní molo upoutaného přívozu v Povrlech navazuje na cestu do Neštědic i výšlap na národní přírodní rezervaci Kozí vrch.',
    accentColor: '#0369a1',
    badge: 'PŘÍVOZ LABE',
    icon: '⛴️',
  },
  zubrnice_nadrazi: {
    id: 'zubrnice_nadrazi',
    zoneId: 'zubrnice',
    title: 'Železniční muzeum Zubrnice',
    subtitle: 'Konečná stanice Hurvínka M131 (T3)',
    realFact:
      'Historické nádraží Zubrnice-Týniště je srdcem Zubrnické museální železnice se sbírkou drezín, návěstidel a ikonických motoráčků.',
    accentColor: '#b91c1c',
    badge: 'NA KOLEJÍCH',
    icon: '🚂',
    ...photoProps('zubrnice_nadrazi'),
  },
  zubrnice_kostel: {
    id: 'zubrnice_kostel',
    zoneId: 'zubrnice',
    title: 'Kostel sv. Maří Magdaleny',
    subtitle: 'Zubrnice · záchrana, která založila skanzen',
    realFact:
      'Barokní kostel na zubrnické návsi obklopují památné lípy. Právě jeho záchrana v 70. letech položila základ celého skanzenu.',
    accentColor: '#7c2d12',
    badge: 'NÁVES ZUBRNICE',
    icon: '🔔',
  },
};

export const EXTRA_QUESTS: Partial<Record<string, QuestDef>> = {
  q_piskovna: {
    id: 'q_piskovna',
    zoneId: 'valtirov',
    title: 'In-line časovka v Pískovně',
    shortTitle: 'In-line Pískovna',
    giver: 'patrik',
    landmarkId: 'valtirov_piskovna',
    summary: 'Vyraz do Valtířova a objeď 2 rychlá kola na skutečném asfaltovém okruhu v Pískovně. Čas se zapisuje do rekordů!',
    steps: [
      'Zajeď po Labské stezce do Valtířova k areálu Pískovna',
      'Zvládni 2 kola na in-line oválu mezi kužely a loužemi',
      'Vyzvedni si od Patrika medaili a zápis rekordu',
    ],
    rewardText: 'Bruslařská medaile Pískovna + záznam času',
    rewardItems: ['medaile_piskovna'],
    unlocksPostcard: 'valtirov_piskovna',
    miniGame: 'inline_race',
  },
  q_valtirov: {
    id: 'q_valtirov',
    zoneId: 'valtirov',
    title: 'Preclík pro památkáře & erb Chotků',
    shortTitle: 'Chotkovská hrobka',
    giver: 'ondrej',
    landmarkId: 'valtirov_hrobka',
    targetLandmarkId: 'valtirov_kopecek',
    summary: 'Památkář Ondřej hlídá Chotkovskou hrobku ve Valtířově, ale má hlad! Skoč mu do Hostince Na Kopečku pro teplý preclík.',
    steps: [
      'Zastav se za Ondřejem u kostela sv. Václava a hrobky',
      'Zajdi za paní Boženou do Hostince Na Kopečku (čp. 8) pro preclík',
      'Přines preclík Ondřejovi a získej otisk erbu Chotků',
    ],
    rewardText: 'Otisk erbu Chotků + pohlednice Valtířov',
    rewardItems: ['erb_chotek'],
    unlocksPostcard: 'valtirov_hrobka',
  },
  q_kozivrch: {
    id: 'q_kozivrch',
    zoneId: 'povrly',
    title: 'Rozhled z Kozího vrchu (379 m)',
    shortTitle: 'Vyhlídka Kozí vrch',
    giver: 'klara',
    landmarkId: 'povrly_kozivrch',
    summary: 'Přepluj Labe do Povrlů, vyšlápni na vyhlídku Kozí vrch a najdi dalekohledem všechny dominanty Velkého Března!',
    steps: [
      'Přepluj přívozem do Povrlů a vyšlápni na Kozí vrch',
      'Dalekohledem s Klárou rozpoznej 4 březenská místa v údolí',
      'Odnes si výletní odznak a fotografickou pohlednici',
    ],
    rewardText: 'Výletní odznak Kozí vrch + pohlednice',
    rewardItems: ['dalekohled_kozi'],
    unlocksPostcard: 'povrly_kozivrch',
    miniGame: 'panorama',
  },
  q_povrly: {
    id: 'q_povrly',
    zoneId: 'povrly',
    title: 'Sousedská stuha z Povrlů',
    shortTitle: 'Pozdrav z Povrlů',
    giver: 'dalibor',
    landmarkId: 'povrly_nestedice',
    summary: 'Starosta Dalibor na levém břehu chce poslat přes přívoz oficiální sousedský pozdrav na velkobřezenskou slavnost!',
    steps: [
      'Najdi starostu Dalibora u zastávky Neštědice / Povrly',
      'Potvrď společnou dohodu obou břehů Labe',
      'Odnes si sousedskou stuhu a pohlednici Povrlů',
    ],
    rewardText: 'Sousedská stuha z Povrlů + pohlednice',
    rewardItems: ['stuha_povrly'],
    unlocksPostcard: 'povrly_nestedice',
  },
  q_zubrnice: {
    id: 'q_zubrnice',
    zoneId: 'zubrnice',
    title: 'Kupecký krámek ve skanzenu Zubrnice',
    shortTitle: 'Skanzen Zubrnice',
    giver: 'vera',
    landmarkId: 'zubrnice_skanzen',
    summary: 'Svez se Hurvínkem M131 do Zubrnic a pomoz průvodkyni Věře odvážit cikorku, cukr i křížaly na starých vahách!',
    steps: [
      'Přijeď vláčkem T3 z nádraží Velké Březno do Zubrnic',
      'Navaž správné gramáže pro 4 zákazníky v kupeckém krámku',
      'Získej kornout křížal a pohlednici skanzenu',
    ],
    rewardText: 'Kornout křížal + pohlednice Skanzen Zubrnice',
    rewardItems: ['balicek_zubrnice'],
    unlocksPostcard: 'zubrnice_skanzen',
    miniGame: 'oldshop',
  },
};

export function buildExtraNpcDialogue(
  npcId: NpcId,
  state: GameState,
): { startId: string; nodes: Record<string, DialogueNode> } | null {
  const has = (id: string) => state.inventory.includes(id as GameState['inventory'][number]);

  if (npcId === 'patrik') {
    const q = state.quests.q_piskovna;
    const bestLabel =
      state.records?.bestInlineMs != null
        ? ` Tvůj dosavadní rekord je ${(state.records.bestInlineMs / 1000).toFixed(2)} s!`
        : '';
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text: `Parádní jízda na Pískovně!${bestLabel} Chceš si dát ještě jedno ostré kolo a zkusit překonat sám sebe?`,
            mood: 'proud',
            choices: [
              {
                label: 'Jasně, vylepším svůj rekord! 🛼',
                action: { type: 'startMiniGame', miniGame: 'inline_race', questId: 'q_piskovna' },
                variant: 'primary',
              },
              { label: 'Díky, jedu dál po stezce.', action: { type: 'close' }, variant: 'neutral' },
            ],
          },
        },
      };
    }
    if (q.status === 'ready') {
      return {
        startId: 'reward',
        nodes: {
          reward: {
            id: 'reward',
            speaker: 'npc',
            text: `Čistej průjezd obou kol!${bestLabel} Tady máš medaili z valtířovský Pískovny a zapiš si to do výletního pasu!`,
            mood: 'proud',
            choices: [
              {
                label: 'Převzít medaili z Pískovny',
                action: { type: 'completeQuest', questId: 'q_piskovna' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }
    return {
      startId: 'intro',
      nodes: {
        intro: {
          id: 'intro',
          speaker: 'npc',
          text: 'Vítej na Pískovně ve Valtířově! Tenhle skoro 500metrový asfaltový ovál je rájem bruslařů. Objeď 2 kola, vyhni se kuželům a loužím!',
          mood: 'happy',
          choices: [
            {
              label: 'Rozjet časovku! 🛼',
              action: { type: 'startMiniGame', miniGame: 'inline_race', questId: 'q_piskovna' },
              variant: 'primary',
            },
            {
              label: 'Beru úkol, jen si zavážu tkaničky.',
              action: { type: 'startQuest', questId: 'q_piskovna' },
              variant: 'neutral',
            },
          ],
        },
      },
    };
  }

  if (npcId === 'bozena') {
    const q = state.quests.q_valtirov;
    if (has('preclik_kopecek') || q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text: 'Pozdravuj Ondřeje u hrobky! Až se budete vracet z cyklovýletu, stavte se zase na malinovku.',
            mood: 'happy',
            choices: [{ label: 'Rádi, díky!', action: { type: 'close' }, variant: 'primary' }],
          },
        },
      };
    }
    return {
      startId: 'offer',
      nodes: {
        offer: {
          id: 'offer',
          speaker: 'npc',
          text: 'Ahoj v Hostinci Na Kopečku čp. 8! Všichni, kdo jedou na Pískovnu nebo k Chotkovský hrobce, u nás doplňují energii. Neseš vzkaz od Ondřeje?',
          mood: 'happy',
          choices: [
            {
              label: 'Jo, má u hrobky hlad — prosím jeden preclík! 🥨',
              action: { type: 'giveItem', itemId: 'preclik_kopecek' },
              variant: 'primary',
            },
            { label: 'Jen se kochám Valtířovem.', action: { type: 'close' }, variant: 'neutral' },
          ],
        },
      },
    };
  }

  if (npcId === 'ondrej') {
    const q = state.quests.q_valtirov;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text: 'Ten preclík mi zachránil celé dopoledne! Nezapomeň se podívat na renesanční epitaf rodu Bocků v kostele sv. Václava.',
            mood: 'proud',
            choices: [{ label: 'Díky za tip!', action: { type: 'close' }, variant: 'primary' }],
          },
        },
      };
    }
    if (has('preclik_kopecek')) {
      return {
        startId: 'deliver',
        nodes: {
          deliver: {
            id: 'deliver',
            speaker: 'npc',
            text: 'Ještě teplý! Ty jsi můj zachránce. Za odměnu ti dávám pečlivý otisk erbu rodu Chotků a pohlednici Valtířova.',
            mood: 'proud',
            choices: [
              {
                label: 'Předat preclík & vzít erb 📜',
                action: { type: 'completeQuest', questId: 'q_valtirov' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }
    return {
      startId: 'ask',
      nodes: {
        ask: {
          id: 'ask',
          speaker: 'npc',
          text: 'Dobrý den! Tady u kostela sv. Václava stojí hrobka Chotků — předků pánů velkobřezenského zámku. Jenže já od rána nejedl! Skočil bys mi k paní Boženě do Hostince Na Kopečku (čp. 8) pro teplý preclík?',
          mood: 'funny',
          choices: [
            {
              label: 'Jasně, běžím Na Kopeček! 🥨',
              action: { type: 'startQuest', questId: 'q_valtirov' },
              variant: 'primary',
            },
            { label: 'Chvilku vydrž, hned jsem zpátky.', action: { type: 'close' }, variant: 'neutral' },
          ],
        },
      },
    };
  }

  if (npcId === 'dalibor') {
    const q = state.quests.q_povrly;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text: 'Ať se zámecká slavnost vydaří! My v Povrlech budeme mávat z levého břehu i od koupaliště.',
            mood: 'proud',
            choices: [{ label: 'Mávneme zpátky!', action: { type: 'close' }, variant: 'primary' }],
          },
        },
      };
    }
    return {
      startId: 'greet',
      nodes: {
        greet: {
          id: 'greet',
          speaker: 'npc',
          text: 'Vítej v Neštědicích a v Povrlech! To je skvělé, že jsi přejel přívozem přes Labe. Když už tu jsi, vezmeš na druhou stranu sousedskou stuhu jako náš pozdrav na velkobřezenskou slavnost?',
          mood: 'happy',
          choices: [
            {
              label: 'Moc rád! Dovezu pozdrav přes Labe 🎀',
              action: { type: 'completeQuest', questId: 'q_povrly' },
              variant: 'primary',
            },
            {
              label: 'Mrknu ještě na Kozí vrch nad obcí.',
              action: { type: 'startQuest', questId: 'q_povrly' },
              variant: 'neutral',
            },
          ],
        },
      },
    };
  }

  if (npcId === 'klara') {
    const q = state.quests.q_kozivrch;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text: 'Výhled z 379 metrů se nikdy neomrzí, viď? Klidně si dalekohled půjč ještě jednou!',
            mood: 'happy',
            choices: [
              {
                label: 'Rozhlédnout se znovu 🔭',
                action: { type: 'startMiniGame', miniGame: 'panorama', questId: 'q_kozivrch' },
                variant: 'primary',
              },
              { label: 'Díky, jdu dolů k přívozu.', action: { type: 'close' }, variant: 'neutral' },
            ],
          },
        },
      };
    }
    if (q.status === 'ready') {
      return {
        startId: 'reward',
        nodes: {
          reward: {
            id: 'reward',
            speaker: 'npc',
            text: 'Ostrý zrak! Trefil jsi zámek, pivovar, přívoz i řopík přesně přes celé Labe. Tady máš odznak z Kozího vrchu!',
            mood: 'proud',
            choices: [
              {
                label: 'Převzít odznak z Kozího vrchu ⛰️',
                action: { type: 'completeQuest', questId: 'q_kozivrch' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }
    return {
      startId: 'intro',
      nodes: {
        intro: {
          id: 'intro',
          speaker: 'npc',
          text: 'Dobrý den z Kozího vrchu (379 m n. m.)! Dole pod námi leží celé Velké Březno jako model ze stavebnice. Zkusíš dalekohledem najít 4 známá místa?',
          mood: 'happy',
          choices: [
            {
              label: 'Půjčit dalekohled! 🔭',
              action: { type: 'startMiniGame', miniGame: 'panorama', questId: 'q_kozivrch' },
              variant: 'primary',
            },
            {
              label: 'Chvilku se vydýchám.',
              action: { type: 'startQuest', questId: 'q_kozivrch' },
              variant: 'neutral',
            },
          ],
        },
      },
    };
  }

  if (npcId === 'vera') {
    const q = state.quests.q_zubrnice;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text: 'Děkujeme za pomoc v kupeckém krámku! Kdykoliv tě sem Hurvínek zase přiveze, můžeš si vážení zopakovat.',
            mood: 'proud',
            choices: [
              {
                label: 'Zkusit krámek znovu ⚖️',
                action: { type: 'startMiniGame', miniGame: 'oldshop', questId: 'q_zubrnice' },
                variant: 'primary',
              },
              { label: 'Díky, jdu na nádraží.', action: { type: 'close' }, variant: 'neutral' },
            ],
          },
        },
      };
    }
    if (q.status === 'ready') {
      return {
        startId: 'reward',
        nodes: {
          reward: {
            id: 'reward',
            speaker: 'npc',
            text: 'Přesně na gram! Jako bys za pultem stál už před sto lety. Tady máš sladké zubrnické křížaly a pohlednici skanzenu!',
            mood: 'proud',
            choices: [
              {
                label: 'Převzít kornout křížal 🛍️',
                action: { type: 'completeQuest', questId: 'q_zubrnice' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }
    return {
      startId: 'intro',
      nodes: {
        intro: {
          id: 'intro',
          speaker: 'npc',
          text: 'Vítej v Muzeu v přírodě Zubrnice! V kupeckém krámku nám stojí fronta čtyř zákazníků a naše stará paní prodavačka si odskočila pro závaží. Pomůžeš jí odvážit cikorku, cukr, křížaly a koření?',
          mood: 'happy',
          choices: [
            {
              label: 'Postavit se za pult! ⚖️',
              action: { type: 'startMiniGame', miniGame: 'oldshop', questId: 'q_zubrnice' },
              variant: 'primary',
            },
            {
              label: 'Mrknu nejdřív na kostel.',
              action: { type: 'startQuest', questId: 'q_zubrnice' },
              variant: 'neutral',
            },
          ],
        },
      },
    };
  }

  return null;
}
