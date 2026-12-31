import type {
  CollectibleDef,
  DialogueChoice,
  DialogueNode,
  GameState,
  HeroDef,
  HeroId,
  InventoryItemDef,
  InventoryItemId,
  LandmarkDef,
  LandmarkId,
  NpcDef,
  NpcId,
  PostcardDef,
  QuestDef,
  QuestId,
  RadioVariantId,
  TimeOfDay,
} from '../types/game';
import mapData from './velkeBreznoMap.json';
import postcardPhotosRaw from './postcardPhotos.json';
import {
  EXTRA_COLLECTIBLES,
  EXTRA_ITEMS,
  EXTRA_LANDMARKS,
  EXTRA_NPCS,
  EXTRA_POSTCARDS,
  EXTRA_QUESTS,
  buildExtraNpcDialogue,
} from './extraZonesContent';

const ASSET_BASE = `${import.meta.env.BASE_URL}assets/`;
const POSTCARD_PHOTOS = postcardPhotosRaw as Record<string, { file: string; credit: string }>;

export const HEROES: Record<HeroId, HeroDef> = {
  matej: {
    id: 'matej',
    name: 'Matěj',
    shortDesc: '16 let · brigádník na kole a kronikářský učeň',
    quote: 'V Březně dojedu dřív než Hurvínek, teda pokud nefouká od Labe.',
    portrait: `${ASSET_BASE}portrait-matej.jpg`,
    shirtColor: '#2c6fb8',
    hairColor: '#5a3a22',
    pantsColor: '#2d3748',
    backpackColor: '#d97706',
    accentColor: '#38bdf8',
  },
  tereza: {
    id: 'tereza',
    name: 'Tereza',
    shortDesc: '16 let · cyklistka, sběračka pohlednic a řešitelka záhad',
    quote: 'Babiččin koláč je nejvyšší motivace. Pak teprve sláva u rozhlasu.',
    portrait: `${ASSET_BASE}portrait-tereza.jpg`,
    shirtColor: '#c94a5b',
    hairColor: '#3f2818',
    pantsColor: '#1f2937',
    backpackColor: '#2f855a',
    accentColor: '#f59e0b',
  },
};

export const LANDMARKS: Record<LandmarkId, LandmarkDef> = {
  babicka: {
    id: 'babicka',
    zoneId: 'velke_brezno',
    name: 'Zahradnictví Kolev (babička Květa)',
    shortName: 'Zahradnictví Kolev',
    address: 'Klášterní 55, Velké Březno',
    description: 'Voňavé velkobřezenské zahradnictví se skleníky, muškáty a sazenicemi, kde si babička Květa zrovna vybírá kytky do truhlíků.',
    icon: '🌻',
    color: '#2d6a4f',
    funFact: 'Zahradnictví Kolev sídlí přímo v Klášterní 55 mezi pivovarem a centrem obce — místní sem chodí na sazenice a muškáty každé jaro i léto.',
  },
  coop: {
    id: 'coop',
    zoneId: 'velke_brezno',
    name: 'Coop Jednota & AlzaBox',
    shortName: 'Coop & AlzaBox',
    address: 'Centrum obce, Velké Březno',
    description: 'Srdce sobotních nákupů: čerstvé rohlíky, tvaroh i záludná zelená skříňka, která vydá balík jen těm, kdo znají historii.',
    icon: '🛒',
    color: '#1e8a5c',
    funFact: 'Když se u březenského Coopu potkají tři sousedé, vznikne spolehlivější zpravodajství než večerní zprávy.',
  },
  zamek: {
    id: 'zamek',
    zoneId: 'velke_brezno',
    name: 'Státní zámek Velké Březno',
    shortName: 'Zámek',
    address: 'Zámecká 63, Velké Březno',
    description: 'Elegantní empírový Nový zámek obklopený rozlehlým anglickým parkem, pávem Ferdinandem a srazy veteránů.',
    icon: '🏰',
    color: '#b45309',
    funFact: 'Nový zámek byl dokončen roku 1845 pro nejvyššího purkrabího Karla Chotka. Ráda zde pobývala jeho vnučka Žofie Chotková, choť Františka Ferdinanda d’Este.',
  },
  nadrazi: {
    id: 'nadrazi',
    zoneId: 'velke_brezno',
    name: 'Nádraží & Zubrnická železnice',
    shortName: 'Nádraží',
    address: 'Nádražní ulice, Velké Březno',
    description: 'Výchozí bod legendární lokálky do Zubrnic, odkud vyjíždí červený motoráček M131 „Hurvínek“ vstříc kopcům Českého středohoří.',
    icon: '🚂',
    color: '#b91c1c',
    funFact: 'Trať z Velkého Března do Lovečkovic a Verneřic byla otevřena roku 1890. Dnes ji oživuje turistická linka T3 Zubrnické museální železnice.',
  },
  privoz: {
    id: 'privoz',
    zoneId: 'velke_brezno',
    name: 'Přívoz Velké Březno–Povrly',
    shortName: 'Přívoz',
    address: 'Labské nábřeží, Velké Březno',
    description: 'Malebný přívoz přes řeku Labe, kde se potkávají místní, rybáři i cyklisté z Labské stezky.',
    icon: '⛴️',
    color: '#0369a1',
    funFact: 'Přívoz spojuje pravobřežní Velké Březno s levým břehem u Povrlů a patří k nejoblíbenějším přeplavbám na celé severočeské Labské stezce.',
  },
  pivovar: {
    id: 'pivovar',
    zoneId: 'velke_brezno',
    name: 'Pivovar Březňák',
    shortName: 'Pivovar',
    address: 'Pivovarská ulice, Velké Březno',
    description: 'Historický areál, který dal světu ikonickou tvář přednosty Viktora Cibicha s nejznámějším knírem v Čechách.',
    icon: '🍺',
    color: '#92400e',
    funFact: 'Pivovar byl založen už roku 1753 a jeho etiketě dominuje portrét skutečného přednosty stanice Viktora Cibicha. Průmyslová výroba zde nedávno skončila, ale tradice i příběh kníru žijí dál.',
  },
  tivoli: {
    id: 'tivoli',
    zoneId: 'velke_brezno',
    name: 'Restaurace Tivoli',
    shortName: 'Tivoli',
    address: 'Alej sportovců, Velké Březno',
    description: 'Oblíbený hostinec v Aleji sportovců, kde se probírají výsledky FK Jiskra, rybářské úlovky i ztracené cedule.',
    icon: '🍽️',
    color: '#7c2d12',
    funFact: 'Alej sportovců vede od centra až k labskému zázemí a je přirozenou spojnicí mezi restaurací, fotbalem a výlety podél řeky.',
  },
  jiskra: {
    id: 'jiskra',
    zoneId: 'velke_brezno',
    name: 'Hřiště FK Jiskra Velké Březno',
    shortName: 'FK Jiskra',
    address: 'Alej sportovců u Tivoli a Přívozu',
    description: 'Skutečné hřiště FK Jiskra hned vedle Restaurace Tivoli a tenisových kurtů — jen pár kroků od přívozu přes Labe!',
    icon: '⚽',
    color: '#15803d',
    funFact: 'Místní fotbalový klub FK Jiskra Velké Březno sídlí přímo v Aleji sportovců mezi restaurací Tivoli a labským břehem.',
  },
  ropik: {
    id: 'ropik',
    zoneId: 'velke_brezno',
    name: 'Bunkr Řopík vz. 37 (O3/23)',
    shortName: 'Bunkr Řopík',
    address: 'Labská stezka, severně od Starého zámku',
    description: 'Skutečný železobetonový řopík vz. 37 (objekt O3/23/A-160 Z) přímo u Labské cyklostezky na cestě směrem k Valtířovu.',
    icon: '🛡️',
    color: '#4b5563',
    funFact: 'Podél velkobřezenského břehu Labe stojí celá linie lehkého opevnění vz. 37 z roku 1938 (objekty O3/22, O3/23, O3/24) — známá jako řopíky.',
  },
  urad: {
    id: 'urad',
    zoneId: 'velke_brezno',
    name: 'Obecní úřad Velké Březno',
    shortName: 'Obecní úřad',
    address: 'Děčínská 211, Velké Březno',
    description: 'Správní centrum obce s legendárním mikrofonem obecního rozhlasu, který slyší celé údolí od Kozího vrchu po Labe.',
    icon: '🏛️',
    color: '#4338ca',
    funFact: 'Děčínská ulice spojuje obec směrem na Ústí i Děčín a hlášení místního rozhlasu začíná nezaměnitelnou znělkou, při níž ztichne i štěkot psů.',
  },
  skola1: {
    id: 'skola1',
    zoneId: 'velke_brezno',
    name: 'ZŠ Velké Březno — hlavní budova',
    shortName: 'ZŠ Školní 87',
    address: 'Školní 87, Velké Březno',
    description: 'Hlavní budova školy pro vyšší stupeň s ciferníkem na štítě — a hned vedle ní voní školní jídelna.',
    icon: '🏫',
    color: '#c27829',
    funFact: 'Základní škola ve Velkém Březně sídlí ve Školní ulici č. 87 a soustředí vyšší ročníky. Hned po boku hlavní budovy stojí školní jídelna, odkud se před polednem line vůně obědů.',
  },
  jidelna: {
    id: 'jidelna',
    zoneId: 'velke_brezno',
    name: 'Školní jídelna',
    shortName: 'Školní jídelna',
    address: 'u ZŠ Školní 87, Velké Březno',
    description: 'Voňavé zázemí hned vedle hlavní budovy ZŠ Školní 87 — království buchtiček se šodó a rychlých výdejních táců.',
    icon: '🍲',
    color: '#c25926',
    funFact: 'Školní jídelna sousedí přímo s hlavní budovou na Školní 87. Traduje se, že když se podávají teplé buchtičky se šodó, fronta u okénka předběhne i sprinterské finále na Jiskře.',
  },
  skola2: {
    id: 'skola2',
    zoneId: 'velke_brezno',
    name: 'Stará národní škola — nižší stupeň',
    shortName: 'Stará národní',
    address: 'Školní 228, Velké Březno',
    description: 'Historická budova pro 1.–5. třídu, kde generace malých Březeňáků objevují první písmena, násobilku i kouzlo křídy na zelené tabuli.',
    icon: '📖',
    color: '#a16207',
    funFact: 'Stará národní škola na Školní 228 je tradičním útočištěm nižšího stupně (1.–5. třída). Její oblouková okna, kamenné schody a dřevěné dveře pamatují už bezpočet slabikářů i první diktáty.',
  },
  skolka: {
    id: 'skolka',
    zoneId: 'velke_brezno',
    name: 'Mateřská škola Velké Březno',
    shortName: 'MŠ Školka',
    address: 'Alej sportovců 286, Velké Březno',
    description: 'Veselá žlutá školka u Aleje sportovců se zahrádkou, pískovištěm a nejspolehlivějším týmem malých pomocníků ve třídě Berušek.',
    icon: '🧸',
    color: '#ca8a04',
    funFact: 'Mateřská škola stojí přímo u Aleje sportovců nedaleko hřiště a labské zeleně, takže si tu předškoláci užívají procházky i pohyb na čerstvém vzduchu.',
  },
  ...(EXTRA_LANDMARKS as Record<string, LandmarkDef>),
} as Record<LandmarkId, LandmarkDef>;

export const NPCS: Record<NpcId, NpcDef> = {
  babicka: {
    id: 'babicka',
    zoneId: 'velke_brezno',
    name: 'Babička Květa',
    role: 'U Zahradnictví Kolev (Klášterní 55)',
    landmarkId: 'babicka',
    portrait: `${ASSET_BASE}portrait-babicka.jpg`,
    shirtColor: '#9f4f6b',
    hairColor: '#d1d5db',
    hatColor: '#f3f4f6',
    greetingLines: [
      'Ahoj zlatíčko, už jsi vzhůru! V sobotu se přece nesmí zaspat.',
      'Kolo ti půjčím hned, jak mi seženeš věci na koláč. Bez paliva se nejezdí!',
    ],
    bellReactions: [
      'Jéžišmarjá, nezvoň mi pod oknem, zkazíš mi kynutý těsto!',
      'To cinkáš jak pošťák za první republiky! Pozdravuj v Coopu!',
      'Bacha na zatáčku u zámecký zdi, ať nepřijdeš s odřeným kolenem!',
    ],
  },
  zdena: {
    id: 'zdena',
    zoneId: 'velke_brezno',
    name: 'Paní Zdena',
    role: 'Vedoucí Coop Jednota & znalkyně všech klepů',
    landmarkId: 'coop',
    portrait: `${ASSET_BASE}portrait-zdena.jpg`,
    shirtColor: '#0f766e',
    hairColor: '#7c2d12',
    greetingLines: [
      'Nazdar! Rohlíky ještě křupou, tvaroh je čerstvej.',
      'Jestli bojuješ s tím zeleným AlzaBoxem venku, radši si vzpomeň na dějepis!',
    ],
    bellReactions: [
      'Zase jedeš jak o závod! Máš aspoň helmu?',
      'Cinkni ještě jednou a odložím ti poslední dva makovce!',
      'Pozdravuj babičku Květu — a řekni, že máslo bude až v úterý!',
    ],
  },
  hana: {
    id: 'hana',
    zoneId: 'velke_brezno',
    name: 'Kastelán Miloš',
    role: 'Kastelán Státního zámku Velké Březno',
    landmarkId: 'zamek',
    portrait: `${ASSET_BASE}portrait-milos.jpg`,
    shirtColor: '#4b5563',
    hairColor: '#52525b',
    greetingLines: [
      'Vítejte na zámku! Dnes nás čeká sraz veteránů O pohár hraběte Chotka.',
      'Kdyby jen Ferdinand nevyrazil na soukromou procházku bez dovolení…',
    ],
    bellReactions: [
      'Pst! Zvoneček plaší zámecké pávy — tedy hlavně Ferdinanda!',
      'Elegantní příjezd, skoro jako hraběcí kočár!',
      'Po zámeckém parku prosím piánko, ať nesjedeš anglický trávník.',
    ],
  },
  franta: {
    id: 'franta',
    zoneId: 'velke_brezno',
    name: 'Strojvůdce Radek',
    role: 'Zubrnická museální železnice T3',
    landmarkId: 'nadrazi',
    portrait: `${ASSET_BASE}portrait-franta.jpg`,
    shirtColor: '#1d4ed8',
    hairColor: '#6b7280',
    hatColor: '#1e3a8a',
    greetingLines: [
      'Ahoj, příznivče kolejí! Na Zubrnické musí výhybky cvakat jak švýcary.',
      'Můj Hurvínek už netrpělivě bublá, ale na vedlejší koleji nikam nedojedem.',
    ],
    bellReactions: [
      'Zvonek dobrý, ale proti naší houkačce to nemá šanci!',
      'Hlavně mi nebrzdi na přejezdu, nebo tě vezmu do depa na brigádu!',
      'Třikrát cink znamená „volno do Zubrnic“? Ne, to platí až se zelenou!',
    ],
  },
  pepa: {
    id: 'pepa',
    zoneId: 'velke_brezno',
    name: 'Převozník Tomáš',
    role: 'Převozník (Velké Březno – Povrly)',
    landmarkId: 'privoz',
    portrait: `${ASSET_BASE}portrait-pepa.jpg`,
    shirtColor: '#0369a1',
    hairColor: '#9ca3af',
    hatColor: '#fef3c7',
    greetingLines: [
      'Ahój ze souše! Na Labi to dneska slušně teče.',
      'Cyklisti z Labské stezky se řadí jak husy a moje termoska s kafem je v tahu!',
    ],
    bellReactions: [
      'Bacha na ty kachny u můstku! Maj přednost i před jízdním kolem!',
      'Kolo se nakládá až na můj pokyn, námořníku!',
      'Nezvoň, nebo si místní racek bude myslet, že rozdávám housky!',
    ],
  },
  jaroslav: {
    id: 'jaroslav',
    zoneId: 'velke_brezno',
    name: 'Pan Jaroslav',
    role: 'Místní kronikář & sběratel pivovarské historie',
    landmarkId: 'pivovar',
    portrait: `${ASSET_BASE}portrait-jaroslav.jpg`,
    shirtColor: '#92400e',
    hairColor: '#e5e7eb',
    hatColor: '#451a03',
    greetingLines: [
      'Zdar a sílu! Věděl jsi, že nejznámější knír Čech patřil tady přednostovi?',
      'Když si projdeš Pivovarskou a mrkneš k Tivoli, dýchne na tebe celá historie.',
    ],
    bellReactions: [
      'Kdyby takhle cinkal pan Cibich, nestihl by ani výpravu rychlíku!',
      'Pěkný zvonek! Má zvuk skoro jak stará smaltovaná cedule.',
      'Pomaleji po kostkách, ať si nevytřepeš moudrosti z hlavy!',
    ],
  },
  mirek: {
    id: 'mirek',
    zoneId: 'velke_brezno',
    name: 'Trenér Mirek',
    role: 'Trenér FK Jiskra Velké Březno',
    landmarkId: 'jiskra',
    portrait: `${ASSET_BASE}portrait-mirek.jpg`,
    shirtColor: '#15803d',
    hairColor: '#374151',
    greetingLines: [
      'Čau, posilo! V neděli hrajem derby a předseda David už chystá celej areál.',
      'Jeden odkop nám dokonce opustil katastr. Doslova!',
    ],
    bellReactions: [
      'Kardio dobrý, ale bez míče tě do základu nedám!',
      'Nevjížděj mi s plášťama do vápna, zrovna jsem lajnoval!',
      'Za to cinkání by byla žlutá karta — rozhodčí je citlivej!',
    ],
  },
  tomas: {
    id: 'tomas',
    zoneId: 'velke_brezno',
    name: 'Průvodce Honza',
    role: 'Průvodce muzea Řopík vz. 37',
    landmarkId: 'ropik',
    portrait: `${ASSET_BASE}portrait-tomas.jpg`,
    shirtColor: '#4b5563',
    hairColor: '#5c4033',
    hatColor: '#3f6212',
    greetingLines: [
      'Stůj, kdo tam! Aha, jenom další výletník po Labské stezce. Pojď dál!',
      'Ten beton tu stojí od roku 1938. Odolal vodě, větru i občasným turistům.',
    ],
    bellReactions: [
      'Co to je za signál? Mobilizace cyklistické divize?',
      'Na pískovně se jezdí opatrně, je tu hodně rybářů a žab!',
      'Skvělé tempo! Z Března až sem bez píchnuté duše, to je výkon!',
    ],
  },
  tajemnice: {
    id: 'tajemnice',
    zoneId: 'velke_brezno',
    name: 'Starostka Zuzana',
    role: 'Starostka obce Velké Březno',
    landmarkId: 'urad',
    portrait: `${ASSET_BASE}portrait-tajemnice.jpg`,
    shirtColor: '#4338ca',
    hairColor: '#581c87',
    greetingLines: [
      'Dobrý den na úřadě! Děčínská 211 je připravena ke všem velkým hlášením.',
      'Obecní rozhlas má větší dosah než místní drbárna — tak vážit každé slovo!',
    ],
    bellReactions: [
      'Při vjezdu k úřadu se zvoní slušně a jen jednou!',
      'Zvonek hezký, ale naši obecní znělku nenahradí.',
      'Pozdravuj babičku a řekni jí, že formulář má pořád platný!',
    ],
  },
  karel: {
    id: 'karel',
    zoneId: 'velke_brezno',
    name: 'Ředitel Standa',
    role: 'Ředitel ZŠ Velké Březno (Školní 87)',
    landmarkId: 'skola1',
    portrait: `${ASSET_BASE}portrait-standa.jpg`,
    shirtColor: '#2563eb',
    hairColor: '#6b7280',
    hatColor: '#1e3a8a',
    greetingLines: [
      'Nazdar! Tady na Školní 87 drží všechno pohromadě dobrá nálada, organizace — a občas i ten šroubovák.',
      'Jenže dneska si z nás školní zvonek dělá legraci — cinká si, jak chce!',
    ],
    bellReactions: [
      'Cinkej si, ale o hodině ne!',
      'Počkej, to je lepší zvuk než ta moje splašená ústředna!',
      'Žádný driftování po schodech, zrovna se vytírala chodba!',
    ],
  },
  jarka: {
    id: 'jarka',
    zoneId: 'velke_brezno',
    name: 'Paní Dominika',
    role: 'Vedoucí školní jídelny',
    landmarkId: 'jidelna',
    portrait: `${ASSET_BASE}portrait-dominika.jpg`,
    shirtColor: '#f8fafc',
    hairColor: '#92400e',
    hatColor: '#ffffff',
    greetingLines: [
      'Ahoj, hladovče! V jídelně hned vedle ZŠ Školní 87 se dneska pečou buchtičky se šodó.',
      'Ale u výdejního okénka to teď lítá rychleji než v pátek po páté hodině!',
    ],
    bellReactions: [
      'Už to cinká na přestávku, nebo na oběd?',
      'Přidám ti lžíci šodó navíc, ale ruce nejdřív pod vodu!',
      'Jestli jedeš na kole bez snídaně, dostaneš aspoň tác na cestu!',
    ],
  },
  jana: {
    id: 'jana',
    zoneId: 'velke_brezno',
    name: 'Paní učitelka Ivana',
    role: 'Učitelka 1. stupně (Stará národní)',
    landmarkId: 'skola2',
    portrait: `${ASSET_BASE}portrait-ivana.jpg`,
    shirtColor: '#0f766e',
    hairColor: '#5b3a29',
    greetingLines: [
      'Dobrý den, vítej na Staré národní! Tady na Školní 228 začíná každé velké čtení i počítání.',
      'Prvňáčci až páťáci mají zrovna přestávku — ale na zelené tabuli na nás čeká malá křídová záhada!',
    ],
    bellReactions: [
      'Pozor na pravopis i na řídítka!',
      'Krásně cinkáš — skoro jako začátek hodiny češtiny!',
      'Jízda na jedničku s hvězdičkou, jen prosím nebrzdi na schodech!',
    ],
  },
  lucka: {
    id: 'lucka',
    zoneId: 'velke_brezno',
    name: 'Paní ředitelka Pavla',
    role: 'Ředitelka MŠ (třída Berušek)',
    landmarkId: 'skolka',
    portrait: `${ASSET_BASE}portrait-pavla.jpg`,
    shirtColor: '#e11d48',
    hairColor: '#78350f',
    greetingLines: [
      'Ahoj! Vítej u Berušek na Aleji sportovců — tady se pořád něco děje!',
      'Děti zrovna vyrazily na zahrádku a uvnitř zůstal po hračkách pořádný tajfun.',
    ],
    bellReactions: [
      'Děti, pozor, jede cyklista z Berušek!',
      'Cink-cink! Ještě jednou a složíme o tobě písničku do kroužku!',
      'Sluníčkový pozdrav na cestu, hlavně opatrně kolem pískoviště!',
    ],
  },
  ...(EXTRA_NPCS as Record<string, NpcDef>),
} as Record<NpcId, NpcDef>;

export const ITEMS: Record<InventoryItemId, InventoryItemDef> = {
  ubrousek: {
    id: 'ubrousek',
    name: 'Babiččin ubrousek s hádankou',
    icon: '🧻',
    description: 'Mírně pocintaný kávou. Jsou na něm čtyři stopy ke kódu od AlzaBoxu.',
  },
  valecek: {
    id: 'valecek',
    name: 'Zázračný váleček',
    icon: '🥖',
    description: 'Balík z AlzaBoxu. Babička přísahá, že bez něj těsto nevykyne.',
  },
  tvaroh: {
    id: 'tvaroh',
    name: 'Čerstvý tvaroh a rohlíky',
    icon: '🧈',
    description: 'Uloveno u paní Zdeny v Coopu dřív, než přišli chataři.',
  },
  kolac: {
    id: 'kolac',
    name: 'Teplý babiččin koláč',
    icon: '🥧',
    description: 'Ještě voní máslem a drobenkou. Morální vzpruha pro celý okres.',
  },
  kolo: {
    id: 'kolo',
    name: 'Babiččino parádní kolo',
    icon: '🚲',
    description: 'Svižný stroj s funkčním zvonkem. Stiskni B pro nasednutí a zvoneček!',
  },
  vip_paska: {
    id: 'vip_paska',
    name: 'VIP páska na veterány',
    icon: '🎗️',
    description: 'Propustka na sraz O pohár hraběte Chotka od kastelána Miloše.',
  },
  pametni_jizdenka: {
    id: 'pametni_jizdenka',
    name: 'Pamětní jízdenka ZMŽ',
    icon: '🎫',
    description: 'Speciální jízdenka pro trať T3 do Zubrnic od strojvůdce Radka.',
  },
  plavcik_prukaz: {
    id: 'plavcik_prukaz',
    name: 'Průkaz pomocného plavčíka',
    icon: '⚓',
    description: 'Podepsáno převozníkem Tomášem. Platí na Labe i rozbouřenou louži.',
  },
  cedule_cibich: {
    id: 'cedule_cibich',
    name: 'Ztracená cedule pana Cibicha',
    icon: '🪧',
    description: 'Starý smaltovaný příběh o přednostovi stanice s legendárním knírem.',
  },
  malinovka: {
    id: 'malinovka',
    name: 'Vychlazená malinovka',
    icon: '🥤',
    description: 'Poctivá limonáda z Tivoli — ideální odměna za správný kvíz.',
  },
  mic_jiskra: {
    id: 'mic_jiskra',
    name: 'Zápasová meruna FK Jiskra',
    icon: '⚽',
    description: 'Trochu od valtířovského písku, ale pořád kulatá jak z učebnice.',
  },
  sala_jiskra: {
    id: 'sala_jiskra',
    name: 'Fanouškovská šála Jiskry',
    icon: '🧣',
    description: 'Zeleno-bílá chlouba ze sportovního areálu u Labe.',
  },
  klic_skolnik: {
    id: 'klic_skolnik',
    name: 'Náhradní klíč od školní ústředny',
    icon: '🔑',
    description: 'Památeční přívěsek od ředitele Standy. Prý odemkne i tajemství přestávky.',
  },
  buchticky: {
    id: 'buchticky',
    name: 'Teplé buchtičky se šodó',
    icon: '🥐',
    description: 'Krabička voňavého štěstí od paní Dominiky z jídelny u ZŠ Školní 87.',
  },
  krida: {
    id: 'krida',
    name: 'Barevné křídy ze Staré národní',
    icon: '🖍️',
    description: 'Kouzelné křídy od paní učitelky Ivany ze Školní 228 — na vyjmenovaná slova, násobilku i dráhu po chodníku.',
  },
  slunicko_razitko: {
    id: 'slunicko_razitko',
    name: 'Sluníčkové razítko od Berušek',
    icon: '🌞',
    description: 'Nejvyšší vyznamenání třídy Berušek za bleskový úklid všech hraček.',
  },
  kronika: {
    id: 'kronika',
    name: 'Březenská kronika slavnosti',
    icon: '📕',
    description: 'Vzácná kniha z obecního úřadu určená kastelánovi panu Milošovi na zámek.',
  },
  tacek: {
    id: 'tacek',
    name: 'Cibichův smaltovaný tácek',
    icon: '🏅',
    description: 'Vzácný pivní tácek se slavným knírem. Poklad ze staré Pivovarské.',
    isCollectible: true,
  },
  zalud: {
    id: 'zalud',
    name: 'Zlatý žalud hraběte Chotka',
    icon: '🌰',
    description: 'Nalezeno ve stínu staletých dubů zámeckého parku.',
    isCollectible: true,
  },
  jizdenka: {
    id: 'jizdenka',
    name: 'Stará kartonová jízdenka',
    icon: '🎟️',
    description: 'Edmondsonova jízdenka směr Zubrnice z dob prvních výletních vlaků.',
    isCollectible: true,
  },
  ...(EXTRA_ITEMS as Record<string, InventoryItemDef>),
} as Record<InventoryItemId, InventoryItemDef>;

export const COLLECTIBLES: CollectibleDef[] = [
  {
    id: 'tacek',
    zoneId: 'velke_brezno',
    itemId: 'tacek',
    name: 'Cibichův smaltovaný tácek',
    hint: 'Severně od Pivovaru, cestou ke Starému zámku a ulici Klášterní.',
    pos: {
      x: Math.round(mapData.anchors.pivovar!.interactPos.x + 88),
      y: Math.round(mapData.anchors.pivovar!.interactPos.y - 160),
    },
    icon: '🏅',
    description: 'Zapomenutý sběratelský kousek z pivovarské tradice kolem Pivovarské ulice.',
  },
  {
    id: 'zalud',
    zoneId: 'velke_brezno',
    itemId: 'zalud',
    name: 'Zlatý žalud hraběte Chotka',
    hint: 'Jihovýchodně od zámku, v klidnějším cípu Zámeckého parku.',
    pos: {
      x: Math.round(mapData.anchors.zamek!.interactPos.x + 160),
      y: Math.round(mapData.anchors.zamek!.interactPos.y + 70),
    },
    icon: '🌰',
    description: 'Pozlacená kuriozita ze zámeckého parku, kterou snad upustil samotný páv Ferdinand.',
  },
  {
    id: 'jizdenka',
    zoneId: 'velke_brezno',
    itemId: 'jizdenka',
    name: 'Stará kartonová jízdenka',
    hint: 'U železničních kolejí mezi nádražím a cestou k restauraci Tivoli.',
    pos: {
      x: Math.round(mapData.anchors.nadrazi!.interactPos.x - 105),
      y: Math.round(mapData.anchors.nadrazi!.interactPos.y - 135),
    },
    icon: '🎟️',
    description: 'Pravý kousek nostalgie z lokálky Velké Březno – Zubrnice.',
  },
  ...EXTRA_COLLECTIBLES,
];

export const POSTCARDS: Record<LandmarkId, PostcardDef> = {
  babicka: {
    id: 'babicka',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['babicka'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['babicka'].file}`, photoCredit: POSTCARD_PHOTOS['babicka'].credit } : {}),
    title: 'Zahradnictví Kolev na Klášterní',
    subtitle: 'Muškáty, skleníky a sobotní ráno',
    realFact: 'Zahradnictví Kolev na Klášterní 55 patří k oblíbeným zastávkám místních — jen pár kroků od Pivovaru i centra Velkého Března.',
    accentColor: '#2d6a4f',
    badge: 'DOMOVSKÁ POHLEDNICE',
    icon: '🌻',
  },
  coop: {
    id: 'coop',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['coop'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['coop'].file}`, photoCredit: POSTCARD_PHOTOS['coop'].credit } : {}),
    title: 'Coop Jednota & AlzaBox',
    subtitle: 'Křižovatka sousedského života',
    realFact: 'Moderní obec spojuje tradiční prodejnu s chytrými výdejními boxy — sobotní fronta na čerstvé rohlíky ale zůstává neoficiálním obecním fórem.',
    accentColor: '#1e8a5c',
    badge: 'CENTRUM OBCE',
    icon: '🛒',
  },
  zamek: {
    id: 'zamek',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['zamek'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['zamek'].file}`, photoCredit: POSTCARD_PHOTOS['zamek'].credit } : {}),
    title: 'Státní zámek Velké Březno',
    subtitle: 'Empír roku 1845 & rod Chotků',
    realFact: 'Nový zámek nechal v letech 1842–1845 vystavět hrabě Karel Chotek, slavný nejvyšší purkrabí Českého království. Vyrůstala zde a ráda se vracela i Žofie Chotková, pozdější choť Františka Ferdinanda d’Este.',
    accentColor: '#b45309',
    badge: 'NÁRODNÍ PAMÁTKA',
    icon: '🏰',
  },
  nadrazi: {
    id: 'nadrazi',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['nadrazi'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['nadrazi'].file}`, photoCredit: POSTCARD_PHOTOS['nadrazi'].credit } : {}),
    title: 'Zubrnická museální železnice',
    subtitle: 'Lokálka T3 & motoráček M131',
    realFact: 'Trať z Velkého Března do Lovečkovic a Verneřic byla otevřena roku 1890. Dnes je živým muzeem a oblíbenou turistickou linkou T3 směřující ke skanzenu v Zubrnicích.',
    accentColor: '#b91c1c',
    badge: 'NA KOLEJÍCH',
    icon: '🚂',
  },
  privoz: {
    id: 'privoz',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['privoz'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['privoz'].file}`, photoCredit: POSTCARD_PHOTOS['privoz'].credit } : {}),
    title: 'Přívoz Velké Březno–Povrly',
    subtitle: 'Přes vody Labe s větrem ve vlasech',
    realFact: 'Historický labský přívoz spojuje pravý břeh u Velkého Března s obcí Povrly na levém břehu. Patří k nejkouzelnějším zastávkám podél mezinárodní Labské stezky.',
    accentColor: '#0369a1',
    badge: 'LABSKÁ STEZKA',
    icon: '⛴️',
  },
  pivovar: {
    id: 'pivovar',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['pivovar'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['pivovar'].file}`, photoCredit: POSTCARD_PHOTOS['pivovar'].credit } : {}),
    title: 'Pivovar Březňák & Viktor Cibich',
    subtitle: 'Pivovarská ulice a slavný knír',
    realFact: 'Pivovar má kořeny v roce 1753 a jeho etiketě dal nezapomenutelnou tvář skutečný přednosta stanice Viktor Cibich (1856–1916). Průmyslové vaření piva přímo v historickém areálu nedávno skončilo, ale jeho dědictví je v obci pořád živé.',
    accentColor: '#92400e',
    badge: 'LEGENDA OBCE',
    icon: '🍺',
  },
  tivoli: {
    id: 'tivoli',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['tivoli'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['tivoli'].file}`, photoCredit: POSTCARD_PHOTOS['tivoli'].credit } : {}),
    title: 'Restaurace Tivoli',
    subtitle: 'Posezení v Aleji sportovců',
    realFact: 'Restaurace Tivoli leží v Aleji sportovců nedaleko labského nábřeží a nádraží. Je tradičním místem pro srazy místních sportovců i žíznivých výletníků z Kozího vrchu.',
    accentColor: '#7c2d12',
    badge: 'HOSTINEC',
    icon: '🍽️',
  },
  jiskra: {
    id: 'jiskra',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['jiskra'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['jiskra'].file}`, photoCredit: POSTCARD_PHOTOS['jiskra'].credit } : {}),
    title: 'FK Jiskra Velké Březno',
    subtitle: 'Zeleno-bílé fotbalové srdce',
    realFact: 'Klub FK Jiskra Velké Březno sdružuje generace místních hráčů i fanoušků. Hřiště leží u Labe s malebnou kulisou kopců Českého středohoří, včetně blízkého Kozího vrchu (379 m n. m.).',
    accentColor: '#15803d',
    badge: 'SPORT & DERBY',
    icon: '⚽',
  },
  ropik: {
    id: 'ropik',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['ropik'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['ropik'].file}`, photoCredit: POSTCARD_PHOTOS['ropik'].credit } : {}),
    title: 'Valtířov — Řopík vz. 37 & Pískovna',
    subtitle: 'Betonová vzpomínka na rok 1938',
    realFact: 'V místní části Valtířov leží rekreační pískovna i dochovaný objekt lehkého opevnění vz. 37 zvaný „řopík“. Je součástí československé obranné linie budované před druhou světovou válkou.',
    accentColor: '#4b5563',
    badge: 'HISTORIE 1938',
    icon: '🛡️',
  },
  urad: {
    id: 'urad',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['urad'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['urad'].file}`, photoCredit: POSTCARD_PHOTOS['urad'].credit } : {}),
    title: 'Obecní úřad & Kozí vrch nad obcí',
    subtitle: 'Děčínská 211 · hlas údolí',
    realFact: 'Obecní úřad sídlí na adrese Děčínská 211 v okrese Ústí nad Labem. Nad Velkým Březnem se tyčí čedičový Kozí vrch (379 m n. m.), odkud za jasného dne uvidíte celé údolí Labe.',
    accentColor: '#4338ca',
    badge: 'SRDCE OBCE',
    icon: '🏛️',
  },
  skola1: {
    id: 'skola1',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['skola1'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['skola1'].file}`, photoCredit: POSTCARD_PHOTOS['skola1'].credit } : {}),
    title: 'ZŠ Velké Březno — Školní 87',
    subtitle: 'Hlavní budova (vyšší stupeň) & ranní zvonění',
    realFact: 'Hlavní budova základní školy ve Školní ulici č. 87 slouží vyššímu stupni a vychovala už několik generací Velkobřezeňáků. Hned vedle ní najdeš školní jídelnu.',
    accentColor: '#c27829',
    badge: 'ŠKOLNÍ ULICÍ',
    icon: '🏫',
  },
  jidelna: {
    id: 'jidelna',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['jidelna'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['jidelna'].file}`, photoCredit: POSTCARD_PHOTOS['jidelna'].credit } : {}),
    title: 'Školní jídelna',
    subtitle: 'hned u ZŠ Školní 87 · království buchtiček',
    realFact: 'Školní jídelna stojí přímo vedle hlavní budovy základní školy na adrese Školní 87. Místní klasika v čele s buchtičkami se šodó tu spolehlivě dobije baterky každému školákovi.',
    accentColor: '#c25926',
    badge: 'VÝDEJNÍ OKÉNKO',
    icon: '🍲',
  },
  skola2: {
    id: 'skola2',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['skola2'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['skola2'].file}`, photoCredit: POSTCARD_PHOTOS['skola2'].credit } : {}),
    title: 'Stará národní škola',
    subtitle: 'Školní 228 · nižší stupeň (1.–5. třída)',
    realFact: 'Historická budova Staré národní školy na adrese Školní 228 patří nejmladším školákům z 1. až 5. třídy. Za jejími klenutými okny voní křída, slabikáře i první školní přátelství.',
    accentColor: '#a16207',
    badge: '1. STUPEŇ',
    icon: '📖',
  },
  skolka: {
    id: 'skolka',
    zoneId: 'velke_brezno',
    ...(POSTCARD_PHOTOS['skolka'] ? { photo: `${ASSET_BASE}${POSTCARD_PHOTOS['skolka'].file}`, photoCredit: POSTCARD_PHOTOS['skolka'].credit } : {}),
    title: 'Mateřská škola Velké Březno',
    subtitle: 'Alej sportovců 286 · třída Berušek',
    realFact: 'Mateřská škola stojí v Aleji sportovců č. 286 jen kousek od sportovního areálu a cesty k Labi. Je to jedno z nejveselejších míst v celé obci — obklopené zahradou, pískovištěm a dětským smíchem.',
    accentColor: '#ca8a04',
    badge: 'TŘÍDA BERUŠEK',
    icon: '🧸',
  },
  ...(EXTRA_POSTCARDS as Record<string, PostcardDef>),
} as Record<LandmarkId, PostcardDef>;

export const QUESTS: Record<QuestId, QuestDef> = {
  q_babicka: {
    id: 'q_babicka',
    zoneId: 'velke_brezno',
    title: 'Babiččin sobotní bojový plán',
    shortTitle: 'Koláč & AlzaBox',
    giver: 'babicka',
    landmarkId: 'babicka',
    targetLandmarkId: 'coop',
    summary: 'Sežeň u paní Zdeny čerstvý tvaroh s rohlíky a vyber z AlzaBoxu tajemný zázračný váleček.',
    steps: [
      'Promluv si s paní Zdenou v Coop Jednota a vyzvedni tvaroh',
      'Otevři AlzaBox u Coopu pomocí babiččina kódu',
      'Vrať se za babičkou Květou na Ústeckou pro koláč a kolo',
    ],
    rewardText: 'Teplý babiččin koláč + půjčené kolo',
    rewardItems: ['kolac', 'kolo'],
    unlocksPostcard: 'babicka',
    miniGame: 'alzabox',
  },
  q_pav: {
    id: 'q_pav',
    zoneId: 'velke_brezno',
    title: 'Uprchlý zámecký páv Ferdinand',
    shortTitle: 'Páv Ferdinand',
    giver: 'hana',
    landmarkId: 'zamek',
    summary: 'Kastelán Miloš chystá sraz veteránů, ale páv Ferdinand zdrhl do parku. Pochytej ho dřív, než sedne na kapotu!',
    steps: [
      'Zastihni kastelána pana Miloše u zámku',
      'Odchytávej v parku neposedného páva Ferdinanda',
      'Vyzvedni si VIP pásku a zámeckou pohlednici',
    ],
    rewardText: 'VIP páska na veterány + pohlednice Zámek',
    rewardItems: ['vip_paska'],
    unlocksPostcard: 'zamek',
    miniGame: 'peacock',
  },
  q_hurvinek: {
    id: 'q_hurvinek',
    zoneId: 'velke_brezno',
    title: 'Hurvínek na vedlejší koleji',
    shortTitle: 'Výhybky do Zubrnic',
    giver: 'franta',
    landmarkId: 'nadrazi',
    summary: 'Strojvůdce Radek potřebuje správně přehodit výhybky, aby mohl motoráček M131 vyrazit směr Zubrnice.',
    steps: [
      'Stav se u strojvůdce Radka na nádraží',
      'Přehoď správně výhybky pro linku T3',
      'Převezmi pamětní jízdenku ZMŽ',
    ],
    rewardText: 'Pamětní jízdenka ZMŽ + pohlednice Nádraží',
    rewardItems: ['pametni_jizdenka'],
    unlocksPostcard: 'nadrazi',
    miniGame: 'trainswitch',
  },
  q_privoz: {
    id: 'q_privoz',
    zoneId: 'velke_brezno',
    title: 'Převozníkova káva a rozbouřené Labe',
    shortTitle: 'Přívoz do Povrlů',
    giver: 'pepa',
    landmarkId: 'privoz',
    summary: 'Na Labské stezce se hromadí cyklisté a proud je dneska ostrý. Pomoz převozníkovi Tomášovi bezpečně přepravit posádku!',
    steps: [
      'Zaskoč k přívozu za Tomášem',
      'Prokličkuj lodí mezi vlnami, kachnami a kládami',
      'Získej průkaz pomocného plavčíka',
    ],
    rewardText: 'Průkaz pomocného plavčíka + pohlednice Přívoz',
    rewardItems: ['plavcik_prukaz'],
    unlocksPostcard: 'privoz',
    miniGame: 'ferry',
  },
  q_cibich: {
    id: 'q_cibich',
    zoneId: 'velke_brezno',
    title: 'Záhada kníru pana Cibicha',
    shortTitle: 'Cibichův kvíz',
    giver: 'jaroslav',
    landmarkId: 'pivovar',
    targetLandmarkId: 'tivoli',
    summary: 'Kronikář Jaroslav hledá příběh ztracené cedule od Tivoli a chce ověřit, jestli znáš největší březenské legendy.',
    steps: [
      'Popovídej si s panem Jaroslavem u pivovaru',
      'Zvládni historický kvíz o Cibichovi, Chotkovi a lokálce',
      'Odnes si vychlazenou malinovku a pohlednici',
    ],
    rewardText: 'Vychlazená malinovka + pohlednice Pivovar',
    rewardItems: ['malinovka'],
    unlocksPostcard: 'pivovar',
    miniGame: 'quiz',
  },
  q_jiskra: {
    id: 'q_jiskra',
    zoneId: 'velke_brezno',
    title: 'Zakopnutá meruna a tajemství Řopíku',
    shortTitle: 'Meruna z Valtířova',
    giver: 'mirek',
    landmarkId: 'jiskra',
    targetLandmarkId: 'ropik',
    summary: 'Zápasový míč FK Jiskra doputoval až k bunkru Řopík vz. 37 ve Valtířově. Přivez ho od Honzy a proměň penaltu!',
    steps: [
      'Zastav se u trenéra Mirka na hřišti FK Jiskra',
      'Zajeď po Labské stezce za Honzou k Řopíku pro míč',
      'Vrať se na hřiště a proměň rozhodující penaltu',
    ],
    rewardText: 'Fanouškovská šála Jiskry + pohlednice Řopík',
    rewardItems: ['sala_jiskra'],
    unlocksPostcard: 'ropik',
    miniGame: 'penalty',
  },
  q_skola1: {
    id: 'q_skola1',
    zoneId: 'velke_brezno',
    title: 'Zblázněný školní zvonek',
    shortTitle: 'Školní zvonek',
    giver: 'karel',
    landmarkId: 'skola1',
    summary: 'Ředitel Standa zápasí se splašenou ústřednou na Školní 87 — srovnej zvonění, než dostane celá škola záchvat smíchu!',
    steps: [
      'Zajdi za ředitelem Standou ke ZŠ Školní 87',
      'Zkroť bláznivý školní zvonek podle správného rytmu',
      'Vyzvedni si památeční klíč a pohlednici školy',
    ],
    rewardText: 'Náhradní klíč od školní ústředny + pohlednice ZŠ',
    rewardItems: ['klic_skolnik'],
    unlocksPostcard: 'skola1',
    miniGame: 'schoolbell',
  },
  q_jidelna: {
    id: 'q_jidelna',
    zoneId: 'velke_brezno',
    title: 'Buchtičky se šodó u výdejního okénka',
    shortTitle: 'Školní jídelna',
    giver: 'jarka',
    landmarkId: 'jidelna',
    summary: 'Ve školní jídelně hned vedle ZŠ Školní 87 se strhl polední nával! Pomoz paní Dominice vydat obědy bez jediného zmatku.',
    steps: [
      'Zaskoč za paní Dominikou k jídelně u Školní 87',
      'Obsluž výdejní okénko a nerozlij šodó',
      'Odnes si teplé buchtičky a pohlednici jídelny',
    ],
    rewardText: 'Teplé buchtičky se šodó + pohlednice Jídelna',
    rewardItems: ['buchticky'],
    unlocksPostcard: 'jidelna',
    miniGame: 'canteen',
  },
  q_skola2: {
    id: 'q_skola2',
    zoneId: 'velke_brezno',
    title: 'Zelená tabule na Staré národní',
    shortTitle: 'Stará národní',
    giver: 'jana',
    landmarkId: 'skola2',
    summary: 'Na Staré národní škole (Školní 228) se před začátkem hodiny pomíchaly příklady i vyjmenovaná slova! Pomoz paní učitelce Ivaně zachránit zelenou tabuli.',
    steps: [
      'Zastav se za paní učitelkou Ivanou před Starou národní (Školní 228)',
      'Sprav příklady a pravopis na zelené tabuli',
      'Odnes si barevné křídy a pohlednici Staré národní školy',
    ],
    rewardText: 'Barevné křídy ze Staré národní + pohlednice 1. stupeň',
    rewardItems: ['krida'],
    unlocksPostcard: 'skola2',
    miniGame: 'chalkboard',
  },
  q_skolka: {
    id: 'q_skolka',
    zoneId: 'velke_brezno',
    title: 'Velký zmatek u Berušek',
    shortTitle: 'Úklid ve školce',
    giver: 'lucka',
    landmarkId: 'skolka',
    summary: 'Po ranním hraní ve třídě Berušek vypadá školka na Aleji sportovců jak po vichřici. Pomoz paní ředitelce Pavle všechno roztřídit!',
    steps: [
      'Stav se za paní ředitelkou Pavlou v MŠ na Aleji sportovců',
      'Ukliď a roztřiď rozházené hračky u Berušek',
      'Získej sluníčkové razítko a pohlednici školky',
    ],
    rewardText: 'Sluníčkové razítko od Berušek + pohlednice MŠ',
    rewardItems: ['slunicko_razitko'],
    unlocksPostcard: 'skolka',
    miniGame: 'kindergarten',
  },
  q_slavnost: {
    id: 'q_slavnost',
    zoneId: 'velke_brezno',
    title: 'Hlášení obecního rozhlasu a Zámecká slavnost',
    shortTitle: 'Rozhlas & Kronika',
    giver: 'tajemnice',
    landmarkId: 'urad',
    targetLandmarkId: 'zamek',
    summary: 'Splň alespoň 6 z 10 úkolů po celé obci, vyhlaš slavnost obecním rozhlasem na úřadě a dones kroniku panu Milošovi na zámek!',
    steps: [
      'Dokonči 6 úkolů po celém Velkém Březně',
      'Vyber styl hlášení v obecním rozhlasu na Děčínské 211',
      'Doruč kroniku kastelánovi Milošovi na zámek',
    ],
    rewardText: 'Velká zámecká slavnost & titul Legendy Března',
    rewardItems: ['kronika'],
    unlocksPostcard: 'urad',
    miniGame: 'radio',
  },
  ...(EXTRA_QUESTS as Record<string, QuestDef>),
} as Record<QuestId, QuestDef>;

export const QUEST_ORDER: QuestId[] = [
  'q_babicka',
  'q_pav',
  'q_hurvinek',
  'q_privoz',
  'q_cibich',
  'q_jiskra',
  'q_skola1',
  'q_jidelna',
  'q_skola2',
  'q_skolka',
  'q_piskovna',
  'q_valtirov',
  'q_kozivrch',
  'q_povrly',
  'q_zubrnice',
  'q_slavnost',
];

export const TIME_LABELS: Record<
  TimeOfDay,
  {
    label: string;
    icon: string;
    hour: string;
    tint: string;
    shadowAngle: number;
    shadowLen: number;
  }
> = {
  rano: {
    label: 'Ráno',
    icon: '🌅',
    hour: '08:15',
    tint: 'rgba(255, 226, 178, 0.14)',
    shadowAngle: -0.9,
    shadowLen: 1.35,
  },
  dopoledne: {
    label: 'Dopoledne',
    icon: '☀️',
    hour: '10:30',
    tint: 'rgba(255, 248, 220, 0.05)',
    shadowAngle: -0.45,
    shadowLen: 0.95,
  },
  poledne: {
    label: 'Poledne',
    icon: '🌤️',
    hour: '12:45',
    tint: 'rgba(255, 255, 245, 0.0)',
    shadowAngle: 0.1,
    shadowLen: 0.55,
  },
  odpoledne: {
    label: 'Odpoledne',
    icon: '🌇',
    hour: '15:20',
    tint: 'rgba(255, 200, 128, 0.12)',
    shadowAngle: 0.65,
    shadowLen: 1.1,
  },
  zlata: {
    label: 'Zlatá hodinka',
    icon: '✨',
    hour: '17:50',
    tint: 'rgba(249, 136, 62, 0.24)',
    shadowAngle: 1.05,
    shadowLen: 1.55,
  },
};

export const RADIO_VARIANTS: Record<
  RadioVariantId,
  {
    id: RadioVariantId;
    title: string;
    styleLabel: string;
    preview: string;
    fullText: string;
    reaction: string;
  }
> = {
  slavnostni: {
    id: 'slavnostni',
    title: 'Slavnostní úřední fanfára',
    styleLabel: 'Vznešeně jako hrabě Chotek',
    preview: '„Vážení spoluobčané, zámecká slavnost právě začíná…“',
    fullText:
      '„Try-li-linka! Vážené dámy, pánové a vážení cyklisté! Oznamuje se, že v parku Státního zámku Velké Březno začíná sraz veteránů O pohár hraběte Chotka. Páv Ferdinand je již zajištěn, Hurvínek jede načas a nálada je vzorová. Přijďte všichni!“',
    reaction:
      '„To bylo tak vznešené, že se snad narovnaly i růže před úřadem!“',
  },
  babicka: {
    id: 'babicka',
    title: 'Hlášení přes babiččin koláč',
    styleLabel: 'Teplé, lidové a hladové',
    preview: '„Pozor, pozor! Kdo dojde na zámek, možná si přivoní ke Květinu koláči…“',
    fullText:
      '„Try-li-linka! Haló, Velké Březno i Valtířov! Babička Květa vzkazuje, že tvarohový koláč právě vyšel z trouby, přívoz jede přes Labe bez šplouchání a na zámku vypuká slavnost! Kdo nepřijde, bude se to jen vyprávět v Coopu!“',
    reaction:
      '„Babička Květa prý u sporáku dojetím málem shodila váleček!“',
  },
  cibich: {
    id: 'cibich',
    title: 'Ve jménu Cibichova kníru',
    styleLabel: 'S nadhledem a šarmem přednosty',
    preview: '„Vlak zpoždění nemá, knír drží tvar a zábava na zámku čeká…“',
    fullText:
      '„Try-li-linka! Hlásí se stanice Velké Březno! Po dohodě s duchem pana přednosty Viktora Cibicha se dnes povoluje radost, smích i pískání Hurvínka. FK Jiskra má zpátky merunu a na zámku startuje velká slavnost. Kníry uhladit a všichni vpřed!“',
    reaction:
      '„Pan Jaroslav málem začal mávat výpravkou přímo z Pivovarské!“',
  },
};

export const ALZABOX_CODE = '1845';

export const ALZABOX_CLUES: { id: string; text: string; hint: string }[] = [
  {
    id: 'c1',
    text: '1. číslice: Tolik je nových zámků nad březenským parkem. Stačí jediný.',
    hint: 'První číslice je 1.',
  },
  {
    id: 'c2',
    text: '2. číslice: Počet koutů na světě krát dvě — ležatá osmička jak po nedělním obědě.',
    hint: 'Druhá číslice je 8.',
  },
  {
    id: 'c3',
    text: '3. číslice: Kolik kol má babiččin nákupní košík na kolečkách? Přesně dvě a dvě.',
    hint: 'Třetí číslice je 4.',
  },
  {
    id: 'c4',
    text: '4. číslice: Půlka desítky — i letopočet dokončení Nového zámku Karla Chotka!',
    hint: 'Poslední číslice je 5 → celý rok 1845.',
  },
];

export const BREZNO_QUIZ: {
  question: string;
  options: string[];
  correctIndex: number;
  rightReply: string;
  wrongReply: string;
}[] = [
  {
    question: 'Kdo je skutečný pán se slavným knírem z etikety místního pivovaru?',
    options: [
      'Viktor Cibich, přednosta železniční stanice Velké Březno',
      'Karel Chotek, hrabě a stavitel silnic',
      'Vymyšlený maskot ze soutěže malířů v Ústí',
    ],
    correctIndex: 0,
    rightReply: 'Přesně tak! Přednosta Viktor Cibich je nezapomenutelná tvář Března.',
    wrongReply: 'Kdepak — na etiketě je opravdický přednosta stanice Viktor Cibich!',
  },
  {
    question: 'Který slavný rod dal v roce 1845 postavit empírový Nový zámek ve Velkém Březně?',
    options: [
      'Rod Valdštejnů',
      'Rod Chotků (Karel Chotek a jeho potomci)',
      'Rod Kinských z Děčína',
    ],
    correctIndex: 1,
    rightReply: 'Výborně! Hrabě Karel Chotek — a vyrůstala tu i Žofie Chotková.',
    wrongReply: 'Těsně vedle! Zámek je chloubou rodu Chotků.',
  },
  {
    question: 'Kam vede legendární lokálka Zubrnické museální železnice (linka T3) z Velkého Března?',
    options: [
      'Přímo na vrchol Kozího vrchu lanovkou',
      'Do Zubrnic za skanzenem a historickým motoráčkem',
      'Pod Labem tunelem až do Teplic',
    ],
    correctIndex: 1,
    rightReply: 'Paráda! Vlak míří údolím do Zubrnic — Hurvínek by na tebe byl pyšný.',
    wrongReply: 'Škoda, tunelem pod Labem zatím nejezdíme — vede do Zubrnic!',
  },
];

function countCompletedSideQuests(state: GameState): number {
  const ids: QuestId[] = [
    'q_babicka',
    'q_pav',
    'q_hurvinek',
    'q_privoz',
    'q_cibich',
    'q_jiskra',
    'q_skola1',
    'q_jidelna',
    'q_skola2',
    'q_skolka',
  ];
  return ids.filter((id) => state.quests[id]?.status === 'completed').length;
}

function radioAfterword(state: GameState): string | null {
  if (!state.radioVariant) return null;
  if (state.radioVariant === 'babicka') {
    return 'A slyšel/a jsi ten rozhlas? Celá vesnice teď hledá babiččin tvarohový koláč!';
  }
  if (state.radioVariant === 'cibich') {
    return 'Parádní hlášení do rozhlasu — pan Cibich by ti za to sám zasalutoval!';
  }
  return 'To hlášení obecním rozhlasem bylo fakt důstojné, úplně jako otevírání zámku!';
}

function makeCloseNode(id: string, text: string, mood: DialogueNode['mood'] = 'happy'): DialogueNode {
  return {
    id,
    speaker: 'npc',
    text,
    mood,
    choices: [{ label: 'Jasný, jdu na to!', action: { type: 'close' }, variant: 'primary' }],
  };
}

export function buildDialogueForNpc(
  npcId: NpcId,
  state: GameState,
): { startId: string; nodes: Record<string, DialogueNode> } {
  const afterRadio = radioAfterword(state);
  const completedSide = countCompletedSideQuests(state);
  const has = (item: InventoryItemId) => state.inventory.includes(item);

  // 1) BABIČKA KVĚTA (q_babicka)
  const extraDlg = buildExtraNpcDialogue(npcId, state);
  if (extraDlg) return extraDlg;

  if (npcId === 'babicka') {
    const q = state.quests.q_babicka;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text:
              afterRadio ||
              'Koláč už voní na stole a kolo ti sluší! Kdybys chtěl/a ještě vyvětrat duši, objeď celou ves — u úřadu bude dneska ještě veselo.',
            mood: 'proud',
            choices: [
              { label: 'Děkuju, babi! Koláč byl boží.', action: { type: 'close' }, variant: 'primary' },
              {
                label: 'Neboj, zvonek používám jen v nejvyšší nouzi!',
                nextId: 'bell_joke',
                variant: 'funny',
              },
            ],
          },
          bell_joke: makeCloseNode(
            'bell_joke',
            'V nejvyšší nouzi? Na Ústecký tě bylo slyšet až za zatáčkou! Ale jen jeď, hlavně s úsměvem.',
            'funny',
          ),
        },
      };
    }

    if (q.status === 'active' || q.status === 'ready') {
      if (has('tvaroh') && has('valecek')) {
        return {
          startId: 'ready',
          nodes: {
            ready: {
              id: 'ready',
              speaker: 'npc',
              text: 'Máš tvaroh od Zdeny i můj zázračný váleček! No to je rychlost, snad tě honila celá vesnice!',
              mood: 'proud',
              choices: [
                {
                  label: 'Tady to máš! A teď ten slíbený stroj?',
                  action: { type: 'completeQuest', questId: 'q_babicka' },
                  variant: 'primary',
                },
                {
                  label: 'Na AlzaBox stačila trocha dějepisu.',
                  action: { type: 'completeQuest', questId: 'q_babicka' },
                  variant: 'funny',
                },
              ],
            },
          },
        };
      }

      const missing: string[] = [];
      if (!has('tvaroh')) missing.push('čerstvý tvaroh a rohlíky od paní Zdeny v Coopu');
      if (!has('valecek')) missing.push('balík ze zeleného AlzaBoxu (kód máš na ubrousku!)');

      return {
        startId: 'remind',
        nodes: {
          remind: {
            id: 'remind',
            speaker: 'npc',
            text: `Ještě mi chybí: ${missing.join(' a ')}. Neboj, jakmile to doneseš, půjčím ti svoje parádní kolo!`,
            mood: 'neutral',
            choices: [
              { label: 'Běžím ke Coopu!', action: { type: 'close' }, variant: 'primary' },
              {
                label: 'Nápověda k AlzaBoxu?',
                nextId: 'hint',
                variant: 'funny',
              },
            ],
          },
          hint: makeCloseNode(
            'hint',
            'Kód je letopočet, kdy u nás dokončili Nový zámek hraběte Chotka. Podívej se na můj ubrousek v batohu — nebo ti to napoví přímo zámek!',
            'happy',
          ),
        },
      };
    }

    // available
    return {
      startId: 'intro',
      nodes: {
        intro: {
          id: 'intro',
          speaker: 'npc',
          text: 'Dobré ráno, zlato! Já si tady v Zahradnictví Kolev ještě vybírám muškáty do truhlíků, jenže na sobotní slavnost nám chybí tvaroh na koláč!',
          mood: 'happy',
          choices: [
            { label: 'Jasně, co mám sehnat?', nextId: 'plan', variant: 'primary' },
            { label: 'Už se bojím… je to dlouhý seznam?', nextId: 'plan_funny', variant: 'funny' },
          ],
        },
        plan_funny: {
          id: 'plan_funny',
          speaker: 'npc',
          text: 'Žádný román! Jen dvě věci u Coopu, kousek odsud. Navíc ti pak půjčím svoje rychlý kolo, ať se nemusíš plahočit pěšky!',
          mood: 'funny',
          choices: [{ label: 'Domluveno, beru ubrousek!', nextId: 'plan', variant: 'primary' }],
        },
        plan: {
          id: 'plan',
          speaker: 'npc',
          text: 'Zajdi za paní Zdenou do Coop Jednota pro tvaroh a rohlíky. A vedle v AlzaBoxu čeká můj zázračný váleček. Tady máš ubrousek s nápovědou ke kódu!',
          mood: 'happy',
          choices: [
            {
              label: 'Beru úkol! Běžím do Coopu.',
              action: { type: 'startQuest', questId: 'q_babicka' },
              variant: 'primary',
            },
            {
              label: '„Zázračný váleček“ zní podezřele… ale jdu!',
              action: { type: 'startQuest', questId: 'q_babicka' },
              variant: 'funny',
            },
          ],
        },
      },
    };
  }

  // 2) PANÍ ZDENA (Coop & AlzaBox)
  if (npcId === 'zdena') {
    const needTvaroh = !has('tvaroh') && state.quests.q_babicka.status !== 'completed';
    const needValecek = !has('valecek') && state.quests.q_babicka.status !== 'completed';

    if (needTvaroh || needValecek) {
      const choices: DialogueChoice[] = [];
      if (needTvaroh) {
        choices.push({
          label: 'Prosím čerstvý tvaroh a rohlíky pro babičku!',
          action: { type: 'giveItem', itemId: 'tvaroh' },
          variant: 'primary',
        });
      }
      if (needValecek) {
        choices.push({
          label: 'Otevřít AlzaBox (zázračný váleček)',
          action: { type: 'startMiniGame', miniGame: 'alzabox', questId: 'q_babicka' },
          variant: needTvaroh ? 'funny' : 'primary',
        });
      }
      choices.push({ label: 'Zatím jen koukám, díky!', action: { type: 'close' }, variant: 'neutral' });

      return {
        startId: 'shop',
        nodes: {
          shop: {
            id: 'shop',
            speaker: 'npc',
            text: needTvaroh
              ? 'Nazdárek! Babička Květa volala, že přijdeš. Poslední poctivej tvaroh jsem ti schovala za pult — a ten její balík vrčí v AlzaBoxu hned venku.'
              : 'Tvaroh už máš v batohu! Teď už jen vybojovat kód od toho chytrého AlzaBoxu vedle dveří.',
            mood: 'happy',
            choices,
          },
        },
      };
    }

    return {
      startId: 'chat',
      nodes: {
        chat: {
          id: 'chat',
          speaker: 'npc',
          text:
            afterRadio ||
            'Už jsi všechno pořešil/a? Šikula! Jestli máš chuť, stav se u nádraží nebo na zámku — dneska tam každej něco shání.',
          mood: 'happy',
          choices: [
            { label: 'Díky, paní Zdeno!', action: { type: 'close' }, variant: 'primary' },
            { label: 'A co místní drby?', nextId: 'gossip', variant: 'funny' },
          ],
        },
        gossip: makeCloseNode(
          'gossip',
          'Prý páv Ferdinand zas utekl na zámku, Hurvínek čeká na výhybky a fotbalisti zakopali míč až do Valtířova. Normální klidná sobota!',
          'funny',
        ),
      },
    };
  }

  // 3) KASTELÁN MILOŠ (zamek — q_pav & finale of q_slavnost)
  if (npcId === 'hana') {
    // Finale handoff when player has kronika!
    if (has('kronika') && state.quests.q_slavnost.status !== 'completed') {
      const radioLine = state.radioVariant
        ? RADIO_VARIANTS[state.radioVariant].reaction
        : 'Hlášení rozhlasem se neslo celým údolím!';
      return {
        startId: 'finale',
        nodes: {
          finale: {
            id: 'finale',
            speaker: 'npc',
            text: `Kronika je na místě a celé Velké Březno míří k zámku! ${radioLine} Připraven/a zahájit Zámeckou slavnost?`,
            mood: 'proud',
            choices: [
              {
                label: 'Zahájit velkou Zámeckou slavnost! 🎉',
                action: { type: 'finishGame' },
                variant: 'primary',
              },
              {
                label: 'Chci se ještě chvilku projet po vsi',
                action: { type: 'close' },
                variant: 'neutral',
              },
            ],
          },
        },
      };
    }

    const q = state.quests.q_pav;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text:
              afterRadio ||
              'Ferdinand sedí uraženě na římse a veteráni se už lesknou jak zrcadla. Děkuju za záchranu! Až bude obecní rozhlas hotov, dones mi z úřadu kroniku.',
            mood: 'proud',
            choices: [{ label: 'Spolehněte se, pane kasteláne!', action: { type: 'close' }, variant: 'primary' }],
          },
        },
      };
    }

    if (q.status === 'ready' || (q.status === 'active' && q.miniGameWon)) {
      return {
        startId: 'won',
        nodes: {
          won: {
            id: 'won',
            speaker: 'npc',
            text: 'Dokázal/a jsi to! Ferdinand je zpátky v zámecké zahradě a nepoškodil ani jeden chromovaný nárazník!',
            mood: 'proud',
            choices: [
              {
                label: 'Přijmout VIP pásku a pohlednici',
                action: { type: 'completeQuest', questId: 'q_pav' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }

    if (q.status === 'active') {
      return {
        startId: 'retry',
        nodes: {
          retry: {
            id: 'retry',
            speaker: 'npc',
            text: 'Ferdinand se pořád prohání mezi keři v zámeckém parku! Zkusíš ho lapit?',
            mood: 'surprised',
            choices: [
              {
                label: 'Jdu chytit páva Ferdinanda!',
                action: { type: 'startMiniGame', miniGame: 'peacock', questId: 'q_pav' },
                variant: 'primary',
              },
              { label: 'Vrátím se za chvilku', action: { type: 'close' }, variant: 'neutral' },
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
          text: 'Jé, zachránce jak na zavolanou! Připravujeme sraz veteránů O pohár hraběte Chotka — jenže náš páv Ferdinand se rozhodl, že dneska nebude pózovat.',
          mood: 'surprised',
          choices: [
            {
              label: 'Pochytám ho! Pusťte mě do parku.',
              action: { type: 'startMiniGame', miniGame: 'peacock', questId: 'q_pav' },
              variant: 'primary',
            },
            {
              label: 'Kde ho mám hledat?',
              nextId: 'info',
              variant: 'funny',
            },
          ],
        },
        info: {
          id: 'info',
          speaker: 'npc',
          text: 'Lítá hned dole v anglickém parku! Přijmeš úkol a skočíš na něj?',
          mood: 'happy',
          choices: [
            {
              label: 'Přijímám a vyrážím za pávem!',
              action: { type: 'startMiniGame', miniGame: 'peacock', questId: 'q_pav' },
              variant: 'primary',
            },
            {
              label: 'Beru úkol, za chvíli se vrátím.',
              action: { type: 'startQuest', questId: 'q_pav' },
              variant: 'neutral',
            },
          ],
        },
      },
    };
  }

  // 4) STROJVŮDCE RADEK (nadrazi — q_hurvinek)
  if (npcId === 'franta') {
    const q = state.quests.q_hurvinek;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text:
              afterRadio ||
              'Zelená svítí a Hurvínek M131 už si to brumlá směrem do Zubrnic! Kdykoli se chceš svézt historií, trať T3 je tvoje.',
            mood: 'proud',
            choices: [{ label: 'Šťastnou cestu, Radku!', action: { type: 'close' }, variant: 'primary' }],
          },
        },
      };
    }

    if (q.status === 'ready' || (q.status === 'active' && q.miniGameWon)) {
      return {
        startId: 'won',
        nodes: {
          won: {
            id: 'won',
            speaker: 'npc',
            text: 'Výhybky klaply jak hodinky! Cesta na Zubrnice je volná. Tady máš pamětní jízdenku ZMŽ — kdyby ses někdy nudil/a u skanzenu!',
            mood: 'proud',
            choices: [
              {
                label: 'Paráda, díky za jízdenku!',
                action: { type: 'completeQuest', questId: 'q_hurvinek' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }

    if (q.status === 'active') {
      return {
        startId: 'retry',
        nodes: {
          retry: {
            id: 'retry',
            speaker: 'npc',
            text: 'Hurvínek čeká na odjezd, koleje ještě nejsou srovnané! Mrkneš na výhybky?',
            mood: 'neutral',
            choices: [
              {
                label: 'Jasně, přepnu výhybky!',
                action: { type: 'startMiniGame', miniGame: 'trainswitch', questId: 'q_hurvinek' },
                variant: 'primary',
              },
              { label: 'Zatím ne', action: { type: 'close' }, variant: 'neutral' },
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
          text: 'Nazdar na nádraží! Můj červený motoráček M131 „Hurvínek“ chce vyrazit linkou T3 do Zubrnic, ale výhybky nám tu někdo přeházel na vedlejší kolej.',
          mood: 'surprised',
          choices: [
            {
              label: 'Srovnám to! Jdem na výhybky.',
              action: { type: 'startMiniGame', miniGame: 'trainswitch', questId: 'q_hurvinek' },
              variant: 'primary',
            },
            {
              label: 'Beru úkol, hned přijdu pomoct',
              action: { type: 'startQuest', questId: 'q_hurvinek' },
              variant: 'neutral',
            },
          ],
        },
      },
    };
  }

  // 5) PŘEVOZNÍK TOMÁŠ (privoz — q_privoz)
  if (npcId === 'pepa') {
    const q = state.quests.q_privoz;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text:
              afterRadio ||
              'Po tomhle přeplutí si zasloužím dvojitý kafe! Díky tobě se cyklisti z Labské stezky dostali do Povrlů se suchýma ponožkama.',
            mood: 'proud',
            choices: [{ label: 'Dobrou plavbu, Tomáši!', action: { type: 'close' }, variant: 'primary' }],
          },
        },
      };
    }

    if (q.status === 'ready' || (q.status === 'active' && q.miniGameWon)) {
      return {
        startId: 'won',
        nodes: {
          won: {
            id: 'won',
            speaker: 'npc',
            text: 'Klobouk dolů, kormidelníku! Ani jedna kachna nepřišla k úhoně a kafe už taky zas hřeje. Zasloužíš si průkaz pomocného plavčíka!',
            mood: 'proud',
            choices: [
              {
                label: 'Beru průkaz i pohlednici!',
                action: { type: 'completeQuest', questId: 'q_privoz' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }

    if (q.status === 'active') {
      return {
        startId: 'retry',
        nodes: {
          retry: {
            id: 'retry',
            speaker: 'npc',
            text: 'Fronta do Povrlů čeká! Chceš si zkusit převézt loď přes proud Labe?',
            mood: 'happy',
            choices: [
              {
                label: 'Jdu ke kormidlu!',
                action: { type: 'startMiniGame', miniGame: 'ferry', questId: 'q_privoz' },
                variant: 'primary',
              },
              { label: 'Chvilku strpení', action: { type: 'close' }, variant: 'neutral' },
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
          text: 'Ahój! Ztratil jsem termosku s kafem, zvedl se proud a na břehu už stepuje půlka Labské stezky. Nepomůžeš mi převézt přívoz do Povrlů?',
          mood: 'funny',
          choices: [
            {
              label: 'Na palubu! Dáme to bez šplouchnutí.',
              action: { type: 'startMiniGame', miniGame: 'ferry', questId: 'q_privoz' },
              variant: 'primary',
            },
            {
              label: 'Beru úkol, jen si protáhnu ruce',
              action: { type: 'startQuest', questId: 'q_privoz' },
              variant: 'neutral',
            },
          ],
        },
      },
    };
  }

  // 6) PAN JAROSLAV (pivovar — q_cibich)
  if (npcId === 'jaroslav') {
    const q = state.quests.q_cibich;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text:
              afterRadio ||
              'Výborný přehled o historii! Pivovarská má sice nedávno po velkém vaření, ale jméno pana přednosty Cibicha tady bude žít dál.',
            mood: 'proud',
            choices: [{ label: 'Na zdraví historii — malinovkou!', action: { type: 'close' }, variant: 'primary' }],
          },
        },
      };
    }

    if (q.status === 'ready' || (q.status === 'active' && q.miniGameWon)) {
      return {
        startId: 'won',
        nodes: {
          won: {
            id: 'won',
            speaker: 'npc',
            text: 'Bravurní znalosti! Takovou hlavu bych potřeboval do obecní kroniky. Tady máš vychlazenou malinovku z Tivoli a památeční pohlednici!',
            mood: 'proud',
            choices: [
              {
                label: 'Díky, pane Jaroslave!',
                action: { type: 'completeQuest', questId: 'q_cibich' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }

    if (q.status === 'active') {
      const signNote =
        state.flags.found_cedule || has('cedule_cibich')
          ? 'A vidím, že ses mrknul/a i k Tivoli! '
          : 'Ceduli prý někdo zahlédl směrem k Tivoli, ale podklady ke kvízu mám už u sebe. ';
      return {
        startId: 'retry',
        nodes: {
          retry: {
            id: 'retry',
            speaker: 'npc',
            text: `${signNote}Tak co, zkusíš můj malý březenský kvíz o Cibichovi a Chotkovi?`,
            mood: 'happy',
            choices: [
              {
                label: 'Spusťte kvíz!',
                action: { type: 'startMiniGame', miniGame: 'quiz', questId: 'q_cibich' },
                variant: 'primary',
              },
              { label: 'Chci se ještě porozhlédnout kolem', action: { type: 'close' }, variant: 'neutral' },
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
          text: 'Dobrý den u pivovaru! Právě dávám dohromady vyprávění o slavném kníru přednosty Viktora Cibicha. Ceduli jsem sice naposledy viděl až směrem u restaurace Tivoli… ale napřed mě zajímá, jak dobře znáš naše Březno!',
          mood: 'happy',
          choices: [
            {
              label: 'Dám váš kvíz hned teď!',
              action: { type: 'startMiniGame', miniGame: 'quiz', questId: 'q_cibich' },
              variant: 'primary',
            },
            {
              label: 'Beru úkol, mrknu nejdřív kolem Tivoli',
              action: { type: 'startQuest', questId: 'q_cibich' },
              variant: 'funny',
            },
          ],
        },
      },
    };
  }

  // 7) TRENÉR MIREK (jiskra — q_jiskra)
  if (npcId === 'mirek') {
    const q = state.quests.q_jiskra;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text:
              afterRadio ||
              'Ta penalta byla nechytatelná! Předseda David už tě zapisuje na soupisku — šálu nos hrdě, v neděli tě čeká čestný výkop na Jiskře!',
            mood: 'proud',
            choices: [{ label: 'Jiskra do toho!', action: { type: 'close' }, variant: 'primary' }],
          },
        },
      };
    }

    if (q.status === 'ready' || (q.status === 'active' && q.miniGameWon)) {
      return {
        startId: 'won',
        nodes: {
          won: {
            id: 'won',
            speaker: 'npc',
            text: 'GÓÓÓL! Přesně k tyči, gólman jen koukal! Míč zpátky z Valtířova, sebevědomí nahoře — tady máš šálu FK Jiskra!',
            mood: 'proud',
            choices: [
              {
                label: 'Díky, trenére!',
                action: { type: 'completeQuest', questId: 'q_jiskra' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }

    if (has('mic_jiskra')) {
      return {
        startId: 'has_ball',
        nodes: {
          has_ball: {
            id: 'has_ball',
            speaker: 'npc',
            text: 'Neskutečný! Fakt jsi přivezl/a naši merunu až od řopíku ve Valtířově! A když už jsi tady — ukaž, jak proměníš rozhodující penaltu!',
            mood: 'happy',
            choices: [
              {
                label: 'Postavím to na puntík!',
                action: { type: 'startMiniGame', miniGame: 'penalty', questId: 'q_jiskra' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }

    if (q.status === 'active') {
      return {
        startId: 'need_ball',
        nodes: {
          need_ball: {
            id: 'need_ball',
            speaker: 'npc',
            text: 'Bez míče můžeme trénovat leda taktiku na prstech! Zajeď na západ po Labské stezce do Valtířova za Honzou — prý spadl přímo k bunkru Řopík vz. 37.',
            mood: 'funny',
            choices: [{ label: 'Svištím do Valtířova!', action: { type: 'close' }, variant: 'primary' }],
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
          text: 'Katastrofa, ale taky trošku respekt! Náš obránce na tréninku trefil merunu tak šíleně, že přeletěla půl údolí až k bunkru Řopík vz. 37 ve Valtířově!',
          mood: 'funny',
          choices: [
            {
              label: 'Přivezu ji od Honzy a pak kopnu penaltu!',
              action: { type: 'startQuest', questId: 'q_jiskra' },
              variant: 'primary',
            },
            {
              label: 'To byl asi slušnej vítr od Kozího vrchu…',
              action: { type: 'startQuest', questId: 'q_jiskra' },
              variant: 'funny',
            },
          ],
        },
      },
    };
  }

  // 8) PRŮVODCE HONZA (ropik — holds mic_jiskra)
  if (npcId === 'tomas') {
    if (!has('mic_jiskra') && state.quests.q_jiskra.status !== 'completed') {
      return {
        startId: 'ball',
        nodes: {
          ball: {
            id: 'ball',
            speaker: 'npc',
            text: 'Hele, vítám tě u valtířovského Řopíku vz. 37! Jestli jdeš pro tu kulatou věc… napřed jsem myslel, že jde o tajnou munici z roku 1938, ale pak jsem uviděl nápis FK Jiskra.',
            mood: 'funny',
            choices: [
              {
                label: 'Jo! Přesně tu merunu potřebuje trenér Mirek!',
                nextId: 'give',
                variant: 'primary',
              },
              {
                label: 'Obrana z roku 1938 je prostě neprůstřelná.',
                nextId: 'give_funny',
                variant: 'funny',
              },
            ],
          },
          give_funny: {
            id: 'give_funny',
            speaker: 'npc',
            text: 'Přesně! Tenhle beton zastavil i bombu ze šestnáctky! Vezmi si ji, ať může Jiskra v neděli nastoupit.',
            mood: 'funny',
            choices: [
              {
                label: 'Vzít zápasovou merunu FK Jiskra',
                action: { type: 'giveItem', itemId: 'mic_jiskra' },
                variant: 'primary',
              },
            ],
          },
          give: {
            id: 'give',
            speaker: 'npc',
            text: 'Tak tady je, trochu od písku z místní pískovny, ale pořád dobře nafouknutá. Pozdravuj trenéra Mirka — ať příště míří spíš mezi tyče!',
            mood: 'happy',
            choices: [
              {
                label: 'Vzít zápasovou merunu FK Jiskra',
                action: { type: 'giveItem', itemId: 'mic_jiskra' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }

    return {
      startId: 'after',
      nodes: {
        after: {
          id: 'after',
          speaker: 'npc',
          text:
            afterRadio ||
            'Klid u pískovny, poctivý beton z roku 1938 a výhled po Labské stezce. Lepší sobotu bych nevymyslel!',
          mood: 'happy',
          choices: [
            { label: 'Máš to tu parádní, Honzo!', action: { type: 'close' }, variant: 'primary' },
            { label: 'Proč se tomu vlastně říká řopík?', nextId: 'fact', variant: 'funny' },
          ],
        },
        fact: makeCloseNode(
          'fact',
          'Podle Ředitelství opevňovacích prací — zkratka ŘOP. Naši vojáci jich před válkou postavili tisíce a tenhle valtířovský drží stráž dodnes!',
          'proud',
        ),
      },
    };
  }

  // 9) ŘEDITEL STANDA (skola1 — q_skola1)
  if (npcId === 'karel') {
    const q = state.quests.q_skola1;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text:
              afterRadio ||
              'Zvonek zase poslouchá jak hodinky! Díky tobě mají učitelé nervy v klidu a děti přestávky přesně na vteřinu.',
            mood: 'proud',
            choices: [
              { label: 'Rádo se stalo, pane řediteli!', action: { type: 'close' }, variant: 'primary' },
              {
                label: 'A šlo by nastavit přestávku na půl hodiny?',
                nextId: 'break_joke',
                variant: 'funny',
              },
            ],
          },
          break_joke: makeCloseNode(
            'break_joke',
            'Pšt, to neříkej nahlas! Tuhle prosbu už na mě zkoušela půlka páté třídy… i já v roce osmdesát pět.',
            'funny',
          ),
        },
      };
    }

    if (q.status === 'ready' || (q.status === 'active' && q.miniGameWon)) {
      return {
        startId: 'won',
        nodes: {
          won: {
            id: 'won',
            speaker: 'npc',
            text: 'Krása! Zvonek cinká jako za zlatých časů a ústředna už ani nepípá v morseovce. Tady máš památeční přívěsek s klíčem!',
            mood: 'proud',
            choices: [
              {
                label: 'Díky za klíč a pohlednici školy!',
                action: { type: 'completeQuest', questId: 'q_skola1' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }

    if (q.status === 'active') {
      return {
        startId: 'retry',
        nodes: {
          retry: {
            id: 'retry',
            speaker: 'npc',
            text: 'Ta mrcha školní zase řinčí každou minutu! Koukneš na ovládací pult ústředny?',
            mood: 'surprised',
            choices: [
              {
                label: 'Jasně, zkrotím školní zvonek!',
                action: { type: 'startMiniGame', miniGame: 'schoolbell', questId: 'q_skola1' },
                variant: 'primary',
              },
              { label: 'Stavím se za chvilku', action: { type: 'close' }, variant: 'neutral' },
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
          text: 'No nazdar, pojď blíž! Školní zvonek se nám úplně zbláznil — ráno zazvonil na velkou přestávku uprostřed hymny a teď si hraje vlastní disko.',
          mood: 'surprised',
          choices: [
            {
              label: 'Pustím se do toho! Ukažte ústřednu.',
              action: { type: 'startMiniGame', miniGame: 'schoolbell', questId: 'q_skola1' },
              variant: 'primary',
            },
            {
              label: 'Děti by to asi nechaly tak, že?',
              nextId: 'kids_joke',
              variant: 'funny',
            },
          ],
        },
        kids_joke: {
          id: 'kids_joke',
          speaker: 'npc',
          text: 'Ty už by nejradši zvolily zvonek starostou! Ale my to potřebujem srovnat do rytmu, než se otevřou dveře.',
          mood: 'funny',
          choices: [
            {
              label: 'Jdu srovnat zvonění!',
              action: { type: 'startMiniGame', miniGame: 'schoolbell', questId: 'q_skola1' },
              variant: 'primary',
            },
            {
              label: 'Beru úkol, hned jsem zpátky.',
              action: { type: 'startQuest', questId: 'q_skola1' },
              variant: 'neutral',
            },
          ],
        },
      },
    };
  }

  // 10) PANÍ DOMINIKA (jidelna — q_jidelna)
  if (npcId === 'jarka') {
    const q = state.quests.q_jidelna;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text:
              afterRadio ||
              'Všechny talíře vylízaný, ani kapka šodó na podlaze! Kdykoli půjdeš kolem jídelny u Školní 87, dej si pozor, ať nezmizíš v naší frontě na buchtičky.',
            mood: 'proud',
            choices: [
              { label: 'Děkuju za buchtičky, paní Dominiko!', action: { type: 'close' }, variant: 'primary' },
              {
                label: 'Tajemství toho šodó?',
                nextId: 'secret_sodo',
                variant: 'funny',
              },
            ],
          },
          secret_sodo: makeCloseNode(
            'secret_sodo',
            'Poctivá vanilka, nula spěchu a vždycky jedna naběračka navíc pro toho, kdo pěkně pozdraví!',
            'happy',
          ),
        },
      };
    }

    if (q.status === 'ready' || (q.status === 'active' && q.miniGameWon)) {
      return {
        startId: 'won',
        nodes: {
          won: {
            id: 'won',
            speaker: 'npc',
            text: 'No to byl fofr! Výdejní okénko frčelo jak dobře namazaný motor. Tady máš krabičku teplých buchtiček se šodó — zaslouženě!',
            mood: 'proud',
            choices: [
              {
                label: 'Mňam, díky za buchtičky!',
                action: { type: 'completeQuest', questId: 'q_jidelna' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }

    if (q.status === 'active') {
      return {
        startId: 'retry',
        nodes: {
          retry: {
            id: 'retry',
            speaker: 'npc',
            text: 'Fronta u okénka už ťuká lžícemi do táců! Půjdete se mnou vydávat buchtičky?',
            mood: 'happy',
            choices: [
              {
                label: 'Jdu za výdejní okénko!',
                action: { type: 'startMiniGame', miniGame: 'canteen', questId: 'q_jidelna' },
                variant: 'primary',
              },
              { label: 'Za moment jsem tady', action: { type: 'close' }, variant: 'neutral' },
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
          text: 'Jé, zlatý ruce navíc! Dneska jsou buchtičky se šodó — to znamená jediné: od hlavní budovy vedle se k okénku řítí celá škola už dvacet minut před polednem.',
          mood: 'happy',
          choices: [
            {
              label: 'Navlíknu zástěru! Jdu vydávat.',
              action: { type: 'startMiniGame', miniGame: 'canteen', questId: 'q_jidelna' },
              variant: 'primary',
            },
            {
              label: 'Doufám, že na mě taky zbyde…',
              nextId: 'promise',
              variant: 'funny',
            },
          ],
        },
        promise: {
          id: 'promise',
          speaker: 'npc',
          text: 'Neboj, schovala jsem jednu poctivou porci stranou! Stačí mi na chvilku pomoct udržet tempo u výdejního okénka.',
          mood: 'funny',
          choices: [
            {
              label: 'Domluveno, jdem na buchtičky!',
              action: { type: 'startMiniGame', miniGame: 'canteen', questId: 'q_jidelna' },
              variant: 'primary',
            },
            {
              label: 'Beru úkol, jen si umyju ruce.',
              action: { type: 'startQuest', questId: 'q_jidelna' },
              variant: 'neutral',
            },
          ],
        },
      },
    };
  }

  // 11) PANÍ UČITELKA IVANA (skola2 — q_skola2, Stará národní škola)
  if (npcId === 'jana') {
    const q = state.quests.q_skola2;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text:
              afterRadio ||
              'Tabule září jako čerstvě umytá a celá 1. až 5. třída posílá jedničku s hvězdičkou! A nezapomeň: měkké i po ž, š, č, ř, c, j, ď, ť, ň!',
            mood: 'proud',
            choices: [
              { label: 'Díky za křídy, paní učitelko!', action: { type: 'close' }, variant: 'primary' },
              {
                label: 'A byl bych tady i bez diktátu?',
                nextId: 'dictation_joke',
                variant: 'funny',
              },
            ],
          },
          dictation_joke: makeCloseNode(
            'dictation_joke',
            'Na Staré národní se bez aspoň malé větičky neodejde — ale dneska tě omlouvám pro zásluhy o celou obec!',
            'funny',
          ),
        },
      };
    }

    if (q.status === 'ready' || (q.status === 'active' && q.miniGameWon)) {
      return {
        startId: 'won',
        nodes: {
          won: {
            id: 'won',
            speaker: 'npc',
            text: 'Výborně! Ani jedna hrubka, žádná záludná násobilka nespadla pod lavici. Za odměnu si odnášíš krabičku barevných kříd přímo ze Staré národní!',
            mood: 'proud',
            choices: [
              {
                label: 'Přijmout barevné křídy 🖍️',
                action: { type: 'completeQuest', questId: 'q_skola2' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }

    if (q.status === 'active') {
      return {
        startId: 'retry',
        nodes: {
          retry: {
            id: 'retry',
            speaker: 'npc',
            text: 'Zelená tabule pořád čeká na opravu! Křída je připravená — dáme se do toho?',
            mood: 'happy',
            choices: [
              {
                label: 'Jdu k tabuli!',
                action: { type: 'startMiniGame', miniGame: 'chalkboard', questId: 'q_skola2' },
                variant: 'primary',
              },
              { label: 'Vrátím se za chvilku', action: { type: 'close' }, variant: 'neutral' },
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
          text: 'Á, vítám tě před Starou národní školou! Tady na Školní 228 se učí prvňáčci až páťáci — jenže někdo o přestávce promíchal zadání na naší zelené tabuli!',
          mood: 'surprised',
          choices: [
            {
              label: 'Půjdu k tabuli, zachráním hodinu!',
              action: { type: 'startMiniGame', miniGame: 'chalkboard', questId: 'q_skola2' },
              variant: 'primary',
            },
            {
              label: 'Hlavně že mě nezkoušíte z vyjmenovaných slov…',
              nextId: 'words_joke',
              variant: 'funny',
            },
          ],
        },
        words_joke: {
          id: 'words_joke',
          speaker: 'npc',
          text: 'Neboj, známky do žákovské dneska nepíšu! Jen mi pomoz srovnat příklady a pár chytáků z češtiny, než zazvoní na další hodinu.',
          mood: 'funny',
          choices: [
            {
              label: 'Tak jo, křídu do ruky!',
              action: { type: 'startMiniGame', miniGame: 'chalkboard', questId: 'q_skola2' },
              variant: 'primary',
            },
            {
              label: 'Beru úkol, jen si zopakuju násobilku.',
              action: { type: 'startQuest', questId: 'q_skola2' },
              variant: 'neutral',
            },
          ],
        },
      },
    };
  }

  // 12) PANÍ ŘEDITELKA PAVLA (skolka — q_skolka)
  if (npcId === 'lucka') {
    const q = state.quests.q_skolka;
    if (q.status === 'completed') {
      return {
        startId: 'done',
        nodes: {
          done: {
            id: 'done',
            speaker: 'npc',
            text:
              afterRadio ||
              'Třída Berušek se leskne jako nová a děti z tebe měly obří radost! Sluníčkové razítko je teď tvoje tajná superschopnost.',
            mood: 'proud',
            choices: [
              { label: 'Díky, paní ředitelko!', action: { type: 'close' }, variant: 'primary' },
              {
                label: 'Kolik kostek skončilo pod skříní?',
                nextId: 'blocks_joke',
                variant: 'funny',
              },
            ],
          },
          blocks_joke: makeCloseNode(
            'blocks_joke',
            'Přesně dvanáct kostek, jedna plastová jahoda a podezřele unavený plyšový hroch!',
            'funny',
          ),
        },
      };
    }

    if (q.status === 'ready' || (q.status === 'active' && q.miniGameWon)) {
      return {
        startId: 'won',
        nodes: {
          won: {
            id: 'won',
            speaker: 'npc',
            text: 'Wau, tak rychle ještě nikdo neuklidil ani před focením! Celá třída Berušek tleská — tady máš naše slavnostní sluníčkové razítko!',
            mood: 'proud',
            choices: [
              {
                label: 'Přijmout sluníčkové razítko 🌞',
                action: { type: 'completeQuest', questId: 'q_skolka' },
                variant: 'primary',
              },
            ],
          },
        },
      };
    }

    if (q.status === 'active') {
      return {
        startId: 'retry',
        nodes: {
          retry: {
            id: 'retry',
            speaker: 'npc',
            text: 'Kostky a plyšáci jsou pořád v jednom kole! Pomůžeš mi je u Berušek roztřídit?',
            mood: 'surprised',
            choices: [
              {
                label: 'Jasně, jdu uklidit hernu!',
                action: { type: 'startMiniGame', miniGame: 'kindergarten', questId: 'q_skolka' },
                variant: 'primary',
              },
              { label: 'Vrátím se za chviličku', action: { type: 'close' }, variant: 'neutral' },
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
          text: 'Ahoj! Zachraň nás! Děti ze třídy Berušek si ráno hrály na velkou expedici, pak vyběhly na zahrádku a tady to vypadá jak po malým zemětřesení.',
          mood: 'surprised',
          choices: [
            {
              label: 'Berušky nezůstanou ve štychu! Uklidím to.',
              action: { type: 'startMiniGame', miniGame: 'kindergarten', questId: 'q_skolka' },
              variant: 'primary',
            },
            {
              label: 'To je asi moderní instalace z kostek, ne?',
              nextId: 'art_joke',
              variant: 'funny',
            },
          ],
        },
        art_joke: {
          id: 'art_joke',
          speaker: 'npc',
          text: 'Umění by to bylo krásný, kdyby se přes něj dalo projít na oběd! Skočíš na rychlé třídění hraček?',
          mood: 'funny',
          choices: [
            {
              label: 'Jdem na to, zachráním koberec!',
              action: { type: 'startMiniGame', miniGame: 'kindergarten', questId: 'q_skolka' },
              variant: 'primary',
            },
            {
              label: 'Beru úkol, za chvíli pomůžu.',
              action: { type: 'startQuest', questId: 'q_skolka' },
              variant: 'neutral',
            },
          ],
        },
      },
    };
  }

  // 13) STAROSTKA ZUZANA (urad — q_slavnost)
  const q = state.quests.q_slavnost;
  if (q.status === 'completed') {
    return {
      startId: 'done',
      nodes: {
        done: {
          id: 'done',
          speaker: 'npc',
          text:
            afterRadio ||
            'Obecní rozhlas se zapíše do dějin! Děčínská 211 děkuje za mimořádné služby pro Velké Březno.',
          mood: 'proud',
          choices: [{ label: 'Byla to čest!', action: { type: 'close' }, variant: 'primary' }],
        },
      },
    };
  }

  if (has('kronika')) {
    return {
      startId: 'deliver',
      nodes: {
        deliver: {
          id: 'deliver',
          speaker: 'npc',
          text: 'Rozhlas zněl až na Kozí vrch! Teď už jen co nejrychleji doruč obecní kroniku kastelánovi panu Milošovi na Státní zámek!',
          mood: 'proud',
          choices: [{ label: 'Šlapu na zámek!', action: { type: 'close' }, variant: 'primary' }],
        },
      },
    };
  }

  if (state.radioVariant || q.miniGameWon) {
    const react = state.radioVariant ? RADIO_VARIANTS[state.radioVariant].reaction : 'Vynikající projev!';
    return {
      startId: 'hand_kronika',
      nodes: {
        hand_kronika: {
          id: 'hand_kronika',
          speaker: 'npc',
          text: `${react} Teď ti svěřuji tu nejcennější věc na úřadě — Březenskou kroniku slavnosti. Zavez ji prosím panu Milošovi na zámek!`,
          mood: 'proud',
          choices: [
            {
              label: 'Převzít kroniku pro pana Miloše',
              action: { type: 'giveItem', itemId: 'kronika' },
              variant: 'primary',
            },
          ],
        },
      },
    };
  }

  if (q.status === 'locked' && completedSide < 6) {
    return {
      startId: 'locked',
      nodes: {
        locked: {
          id: 'locked',
          speaker: 'npc',
          text: `Už brousím mikrofon obecního rozhlasu! Ale než spustíme hlášení o Zámecké slavnosti, potřebujeme dát dohromady aspoň 6 z 10 úkolů po vsi. Zatím máš ${completedSide}/6.`,
          mood: 'neutral',
          choices: [
            { label: 'Dobře, oběhnu ještě sousedy!', action: { type: 'close' }, variant: 'primary' },
            { label: 'Nemůžu jen rychle zkusit mikrofon?', nextId: 'nope', variant: 'funny' },
          ],
        },
        nope: makeCloseNode(
          'nope',
          'Ani náhodou! Bez páva, Hurvínka a míče by mě celé Březno ukamenovalo smíchem. Utíkej pomáhat!',
          'funny',
        ),
      },
    };
  }

  // Unlocked and ready to broadcast!
  return {
    startId: 'ready_radio',
    nodes: {
      ready_radio: {
        id: 'ready_radio',
        speaker: 'npc',
        text: 'Celá obec je na nohou, tolik úkolů už je hotových! Přistup k pultíku obecního rozhlasu na Děčínské 211 a vyber, jak celé Velké Březno svoláš na Zámeckou slavnost!',
        mood: 'proud',
        choices: [
          {
            label: 'Zapnout obecní rozhlas! 📢',
            action: { type: 'startMiniGame', miniGame: 'radio', questId: 'q_slavnost' },
            variant: 'primary',
          },
          {
            label: 'Beru úkol, jen si odkašlu',
            action: { type: 'startQuest', questId: 'q_slavnost' },
            variant: 'neutral',
          },
        ],
      },
    },
  };
}

export function createInitialGameState(heroId: HeroId): GameState {
  const spawn = mapData.anchors.babicka!.interactPos;
  return {
    phase: 'playing',
    heroId,
    currentZone: 'velke_brezno',
    visitedZones: ['velke_brezno'],
    playerPos: { x: spawn.x, y: spawn.y },
    playerDir: { x: 0, y: -1 },
    onBike: false,
    bikeUnlocked: false,
    timeOfDay: 'rano',
    quests: {
      q_babicka: { status: 'available', stage: 0, miniGameWon: false },
      q_pav: { status: 'available', stage: 0, miniGameWon: false },
      q_hurvinek: { status: 'available', stage: 0, miniGameWon: false },
      q_privoz: { status: 'available', stage: 0, miniGameWon: false },
      q_cibich: { status: 'available', stage: 0, miniGameWon: false },
      q_jiskra: { status: 'available', stage: 0, miniGameWon: false },
      q_skola1: { status: 'available', stage: 0, miniGameWon: false },
      q_jidelna: { status: 'available', stage: 0, miniGameWon: false },
      q_skola2: { status: 'available', stage: 0, miniGameWon: false },
      q_skolka: { status: 'available', stage: 0, miniGameWon: false },
      q_piskovna: { status: 'available', stage: 0, miniGameWon: false },
      q_valtirov: { status: 'available', stage: 0, miniGameWon: false },
      q_kozivrch: { status: 'available', stage: 0, miniGameWon: false },
      q_povrly: { status: 'available', stage: 0, miniGameWon: false },
      q_zubrnice: { status: 'available', stage: 0, miniGameWon: false },
      q_slavnost: { status: 'locked', stage: 0, miniGameWon: false },
    },
    activeQuestId: 'q_babicka',
    inventory: [],
    collectiblesFound: [],
    discoveredLandmarks: ['babicka'],
    unlockedPostcards: [],
    flags: {},
    radioVariant: null,
    bellRings: 0,
    records: { bestInlineMs: null, bestPenaltyScore: 0, ferryZeroSplash: false },
    coins: 5,
    fame: 0,
    ownedShopItems: [],
    equippedHat: 'none',
    equippedGlasses: false,
    achievements: [],
    stats: {
      ducksFed: 0,
      dogsPetted: 0,
      streetGoals: 0,
      eventsWon: 0,
      photosTaken: 0,
    },
    photos: [],
    startedAt: Date.now(),
    finishedAt: null,
  };
}
