import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActiveDialogue,
  CollectibleId,
  DialogueChoice,
  GameState,
  HeroId,
  InventoryItemId,
  LandmarkId,
  MiniGameId,
  NpcId,
  QuestId,
  RadioVariantId,
  TimeOfDay,
  ToastMessage,
  Vec2,
  WorldMapData,
} from './types/game';
import rawMapData from './data/velkeBreznoMap.json';
import {
  COLLECTIBLES,
  ITEMS,
  LANDMARKS,
  NPCS,
  POSTCARDS,
  QUESTS,
  QUEST_ORDER,
  RADIO_VARIANTS,
  buildDialogueForNpc,
  createInitialGameState,
} from './data/worldContent';
import { soundEngine } from './audio/soundEngine';
import { GameCanvas } from './components/GameCanvas';
import { TitleScreen } from './components/TitleScreen';
import { Hud } from './components/Hud';
import { DialogueModal } from './components/DialogueModal';
import { MapAndJournalModal, type JournalTab } from './components/MapAndJournalModal';
import { MiniGameHost } from './components/minigames/MiniGameHost';
import { EndingModal } from './components/EndingModal';

const SAVE_KEY = 'velke-brezno-save-v1';
const CURRENT_MAP_VERSION = 8;
type SavedGamePayload = GameState & { mapVersion?: number };
const SIDE_QUESTS: QuestId[] = [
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

const mapData = rawMapData as unknown as WorldMapData;

function computeTimeOfDay(quests: GameState['quests']): TimeOfDay {
  const done = QUEST_ORDER.filter((id) => quests[id]?.status === 'completed').length;
  if (done <= 0) return 'rano';
  if (done <= 2) return 'dopoledne';
  if (done <= 4) return 'poledne';
  if (done <= 7) return 'odpoledne';
  return 'zlata';
}

function loadSavedGame(): GameState | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedGamePayload;
    if (!parsed || !parsed.heroId || !parsed.quests || !parsed.playerPos) return null;

    const mergedQuests: GameState['quests'] = { ...parsed.quests };
    const migratedFromBeforeV5 = (parsed.mapVersion ?? 0) < 5;
    for (const qId of QUEST_ORDER) {
      if (!mergedQuests[qId]) {
        mergedQuests[qId] = {
          status: qId === 'q_slavnost' ? 'locked' : 'available',
          stage: 0,
          miniGameWon: false,
        };
      }
    }
    if (migratedFromBeforeV5) {
      // v4 -> v5: canteen moved to q_jidelna; q_skola2 is now chalkboard
      mergedQuests.q_jidelna = {
        status: 'available',
        stage: 0,
        miniGameWon: false,
      };
      mergedQuests.q_skola2 = {
        status: 'available',
        stage: 0,
        miniGameWon: false,
      };
    }

    const outOfBounds =
      parsed.playerPos.x < 0 ||
      parsed.playerPos.y < 0 ||
      parsed.playerPos.x > mapData.width ||
      parsed.playerPos.y > mapData.height;

    if (parsed.mapVersion !== CURRENT_MAP_VERSION || outOfBounds) {
      return {
        ...parsed,
        quests: mergedQuests,
        playerPos: { ...mapData.anchors.babicka.interactPos },
        playerDir: { x: 0, y: 1 },
      };
    }

    return {
      ...parsed,
      quests: mergedQuests,
    };
  } catch {
    return null;
  }
}

function addUnique<T>(arr: T[], item: T): T[] {
  return arr.includes(item) ? arr : [...arr, item];
}

function pickNextActiveQuest(quests: GameState['quests']): QuestId | null {
  const priorityOrder: QuestId[] = [
    'q_slavnost',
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
  for (const id of priorityOrder) {
    if (quests[id].status === 'ready') return id;
  }
  for (const id of priorityOrder) {
    if (quests[id].status === 'active') return id;
  }
  for (const id of QUEST_ORDER) {
    if (quests[id].status === 'available') return id;
  }
  return null;
}

export default function App() {
  const [selectedHero, setSelectedHero] = useState<HeroId>('matej');
  const [savedSnapshot, setSavedSnapshot] = useState<GameState | null>(() => loadSavedGame());
  const [gameState, setGameState] = useState<GameState>(() => ({
    ...createInitialGameState('matej'),
    phase: 'title',
  }));
  const [dialogue, setDialogue] = useState<ActiveDialogue | null>(null);
  const [journalTab, setJournalTab] = useState<JournalTab | null>(null);
  const [activeMiniGame, setActiveMiniGame] = useState<{
    miniGame: MiniGameId;
    questId: QuestId;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [muted, setMuted] = useState(false);
  const [teleportTarget, setTeleportTarget] = useState<{ pos: Vec2; nonce: number } | null>(
    null,
  );
  const [bellTriggerNonce, setBellTriggerNonce] = useState(0);
  const [bubbleEvent, setBubbleEvent] = useState<{
    npcId: NpcId;
    text: string;
    nonce: number;
  } | null>(null);

  const toastCounter = useRef(0);
  const lastToastRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const bellNonceRef = useRef(0);
  const teleportNonceRef = useRef(0);
  const bubbleNonceRef = useRef(0);

  const pushToast = useCallback(
    (title: string, body: string | undefined, icon: string, kind: ToastMessage['kind'] = 'info') => {
      const key = `${title}|${body ?? ''}`;
      const now = Date.now();
      if (lastToastRef.current.key === key && now - lastToastRef.current.at < 700) {
        return;
      }
      lastToastRef.current = { key, at: now };
      toastCounter.current += 1;
      const id = `toast-${toastCounter.current}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, body, icon, kind }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  // Autosave when playing or ending
  useEffect(() => {
    if (gameState.phase === 'title') return;
    try {
      const payload: SavedGamePayload = { ...gameState, mapVersion: CURRENT_MAP_VERSION };
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      setSavedSnapshot(gameState);
    } catch {
      // ignore storage errors
    }
  }, [gameState]);

  const startNewDay = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    soundEngine.startAmbience();
    const fresh = createInitialGameState(selectedHero);
    setGameState(fresh);
    setDialogue(null);
    setJournalTab(null);
    setActiveMiniGame(null);
    teleportNonceRef.current += 1;
    setTeleportTarget({
      pos: { x: fresh.playerPos.x, y: fresh.playerPos.y },
      nonce: teleportNonceRef.current,
    });
    pushToast(
      'Krásné ráno ve Velkém Březně!',
      'Zajděte za babičkou Květou — čeká u Zahradnictví Kolev v Klášterní 55.',
      '🌻',
      'quest',
    );
  }, [selectedHero, pushToast]);

  const continueSaved = useCallback(() => {
    const loaded = loadSavedGame();
    if (!loaded) return;
    soundEngine.unlock();
    soundEngine.playClick();
    soundEngine.startAmbience();
    setSelectedHero(loaded.heroId);
    setGameState({ ...loaded, phase: 'playing' });
    setDialogue(null);
    setJournalTab(null);
    setActiveMiniGame(null);
    teleportNonceRef.current += 1;
    setTeleportTarget({
      pos: { x: loaded.playerPos.x, y: loaded.playerPos.y },
      nonce: teleportNonceRef.current,
    });
    pushToast('Vítejte zpátky!', 'Pokračujete přesně tam, kde jste skončili.', '📖', 'info');
  }, [pushToast]);

  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
    if (!next && gameState.phase === 'playing') {
      soundEngine.startAmbience();
    }
  }, [muted, gameState.phase]);

  const handlePlayerMove = useCallback((pos: Vec2, dir: Vec2) => {
    setGameState((prev) => ({
      ...prev,
      playerPos: pos,
      playerDir: dir,
    }));
  }, []);

  const handleToggleBike = useCallback(() => {
    soundEngine.unlock();
    setGameState((prev) => {
      if (!prev.bikeUnlocked) {
        pushToast('Kolo je zatím zamčené', 'Nejdřív pomozte babičce Květě s nákupem!', '🔒', 'info');
        return prev;
      }
      soundEngine.playClick();
      const nextBike = !prev.onBike;
      pushToast(
        nextBike ? 'Nasedli jste na kolo!' : 'Sesedli jste z kola',
        nextBike ? 'Cinkněte si na kolemjdoucí klávesou F.' : 'Jdete pěšky.',
        nextBike ? '🚲' : '🥾',
        'info',
      );
      return { ...prev, onBike: nextBike };
    });
  }, [pushToast]);

  const handleRingBell = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playBell();
    bellNonceRef.current += 1;
    setBellTriggerNonce(bellNonceRef.current);

    setGameState((prev) => {
      const rings = prev.bellRings + 1;
      // Find closest NPC within generous radius
      let closestNpc: NpcId | null = null;
      let bestDist = 280;
      for (const id of Object.keys(NPCS) as NpcId[]) {
        const anchor = mapData.anchors[NPCS[id].landmarkId];
        if (!anchor) continue;
        const dist = Math.hypot(prev.playerPos.x - anchor.interactPos.x, prev.playerPos.y - anchor.interactPos.y);
        if (dist < bestDist) {
          bestDist = dist;
          closestNpc = id;
        }
      }

      if (closestNpc) {
        const npcDef = NPCS[closestNpc];
        const line = npcDef.bellReactions[rings % npcDef.bellReactions.length];
        bubbleNonceRef.current += 1;
        setBubbleEvent({ npcId: closestNpc, text: line, nonce: bubbleNonceRef.current });
        pushToast(`${npcDef.name}:`, line, '🔔', 'funny');
      } else if (rings % 4 === 1) {
        pushToast('Cink-cink!', 'Zámečtí holubi se vzlétli podívat, kdo jede.', '🔔', 'funny');
      }
      return { ...prev, bellRings: rings };
    });
  }, [pushToast]);

  const handleDiscoverLandmark = useCallback(
    (landmarkId: LandmarkId) => {
      setGameState((prev) => {
        if (prev.discoveredLandmarks.includes(landmarkId)) return prev;
        const lm = LANDMARKS[landmarkId];
        soundEngine.playCollect();
        pushToast(`Objeveno: ${lm.shortName}`, lm.address, lm.icon, 'info');
        return {
          ...prev,
          discoveredLandmarks: [...prev.discoveredLandmarks, landmarkId],
        };
      });
    },
    [pushToast],
  );

  const handleCollectItem = useCallback(
    (collectibleId: CollectibleId) => {
      setGameState((prev) => {
        if (prev.collectiblesFound.includes(collectibleId)) return prev;
        const col = COLLECTIBLES.find((c) => c.id === collectibleId);
        if (!col) return prev;
        soundEngine.playCollect();
        pushToast(`Tajný poklad: ${col.name}!`, col.description, col.icon, 'postcard');
        return {
          ...prev,
          collectiblesFound: [...prev.collectiblesFound, collectibleId],
          inventory: addUnique(prev.inventory, col.itemId),
        };
      });
    },
    [pushToast],
  );

  const handleInteractNpc = useCallback(
    (npcId: NpcId) => {
      soundEngine.unlock();
      soundEngine.playClick();
      const built = buildDialogueForNpc(npcId, gameState);
      setDialogue({
        npcId,
        nodes: built.nodes,
        currentNodeId: built.startId,
      });
    },
    [gameState],
  );

  const handleFastTravel = useCallback(
    (landmarkId: LandmarkId) => {
      const anchor = mapData.anchors[landmarkId];
      if (!anchor) return;
      soundEngine.unlock();
      soundEngine.playClick();
      teleportNonceRef.current += 1;
      setTeleportTarget({
        pos: { x: anchor.interactPos.x, y: anchor.interactPos.y + 24 },
        nonce: teleportNonceRef.current,
      });
      setGameState((prev) => ({
        ...prev,
        playerPos: { x: anchor.interactPos.x, y: anchor.interactPos.y + 24 },
      }));
      setJournalTab(null);
      pushToast(
        `Rychlý přesun: ${LANDMARKS[landmarkId].shortName}`,
        'Jste na místě!',
        LANDMARKS[landmarkId].icon,
        'info',
      );
    },
    [pushToast],
  );

  const handlePinQuest = useCallback(
    (questId: QuestId) => {
      soundEngine.playClick();
      setGameState((prev) => ({
        ...prev,
        activeQuestId: questId,
      }));
      pushToast('Sledovaný úkol změněn', QUESTS[questId].title, '🧭', 'quest');
    },
    [pushToast],
  );

  const completeQuestState = useCallback(
    (prev: GameState, questId: QuestId): GameState => {
      const qDef = QUESTS[questId];
      const nextQuests: GameState['quests'] = {
        ...prev.quests,
        [questId]: {
          ...prev.quests[questId],
          status: 'completed',
          stage: qDef.steps.length,
        },
      };

      let nextInventory = [...prev.inventory];
      for (const rewardItem of qDef.rewardItems) {
        nextInventory = addUnique(nextInventory, rewardItem);
      }

      const nextPostcards = addUnique(prev.unlockedPostcards, qDef.unlocksPostcard);
      const nextBikeUnlocked = prev.bikeUnlocked || questId === 'q_babicka';
      const nextOnBike = questId === 'q_babicka' ? true : prev.onBike;

      // Unlock q_slavnost when >= 6 of the 9 side quests are completed
      const sideDone = SIDE_QUESTS.filter((id) => nextQuests[id]?.status === 'completed').length;
      let slavnostJustUnlocked = false;
      if (sideDone >= 6 && nextQuests.q_slavnost.status === 'locked') {
        nextQuests.q_slavnost = { ...nextQuests.q_slavnost, status: 'available' };
        slavnostJustUnlocked = true;
      }

      const nextTime = computeTimeOfDay(nextQuests);
      const nextActive = pickNextActiveQuest(nextQuests);

      soundEngine.playQuestDone();
      pushToast(`Úkol splněn: ${qDef.shortTitle}!`, qDef.rewardText, '🎉', 'quest');

      const postcard = POSTCARDS[qDef.unlocksPostcard];
      if (postcard && !prev.unlockedPostcards.includes(qDef.unlocksPostcard)) {
        window.setTimeout(() => {
          pushToast(`Nová pohlednice: ${postcard.title}`, postcard.subtitle, postcard.icon, 'postcard');
        }, 600);
      }

      if (questId === 'q_babicka' && !prev.bikeUnlocked) {
        window.setTimeout(() => {
          pushToast('Babiččino kolo odemčeno!', 'Přepínejte pěšky / na kole klávesou B.', '🚲', 'item');
        }, 1200);
      }

      if (slavnostJustUnlocked) {
        window.setTimeout(() => {
          pushToast(
            'Finále odemčeno: Obecní rozhlas!',
            'Splnili jste 6 úkolů — zajeďte na Obecní úřad (Děčínská 211) za starostkou Zuzanou.',
            '🎙️',
            'quest',
          );
        }, 1400);
      }

      return {
        ...prev,
        quests: nextQuests,
        inventory: nextInventory,
        unlockedPostcards: nextPostcards,
        bikeUnlocked: nextBikeUnlocked,
        onBike: nextOnBike,
        timeOfDay: nextTime,
        activeQuestId: nextActive,
      };
    },
    [pushToast],
  );

  const handleDialogueChoice = useCallback(
    (choice: DialogueChoice) => {
      soundEngine.playClick();
      const action = choice.action;

      if (!action) {
        if (choice.nextId) {
          setDialogue((prev) => (prev ? { ...prev, currentNodeId: choice.nextId! } : null));
        }
        return;
      }

      if (action.type === 'close') {
        setDialogue(null);
        return;
      }

      if (action.type === 'startQuest') {
        const qId = action.questId;
        setGameState((prev) => {
          const nextQuests = {
            ...prev.quests,
            [qId]: { ...prev.quests[qId], status: 'active' as const },
          };
          let nextInv = [...prev.inventory];
          if (qId === 'q_babicka') {
            nextInv = addUnique(nextInv, 'ubrousek');
          }
          pushToast('Nový úkol!', QUESTS[qId].title, '🧭', 'quest');
          return {
            ...prev,
            quests: nextQuests,
            inventory: nextInv,
            activeQuestId: qId,
          };
        });
        setDialogue(null);
        return;
      }

      if (action.type === 'completeQuest') {
        setGameState((prev) => completeQuestState(prev, action.questId));
        setDialogue(null);
        return;
      }

      if (action.type === 'startMiniGame') {
        setDialogue(null);
        setActiveMiniGame({ miniGame: action.miniGame, questId: action.questId });
        return;
      }

      if (action.type === 'giveItem') {
        const itemId: InventoryItemId = action.itemId;
        setGameState((prev) => {
          const nextInv = addUnique(prev.inventory, itemId);
          const nextQuests = { ...prev.quests };
          if (itemId === 'tvaroh') {
            if (nextQuests.q_babicka.status === 'available') {
              nextQuests.q_babicka = { ...nextQuests.q_babicka, status: 'active', stage: 1 };
            } else if (nextQuests.q_babicka.status === 'active') {
              nextQuests.q_babicka = {
                ...nextQuests.q_babicka,
                stage: Math.max(nextQuests.q_babicka.stage, 1),
                status: nextInv.includes('valecek') ? 'ready' : 'active',
              };
            }
          }
          if (itemId === 'mic_jiskra') {
            nextQuests.q_jiskra = {
              ...nextQuests.q_jiskra,
              status: 'active',
              stage: 2,
            };
          }
          const itemDef = ITEMS[itemId];
          soundEngine.playCollect();
          pushToast(`Získáno: ${itemDef.name}`, itemDef.description, itemDef.icon, 'item');
          return {
            ...prev,
            inventory: nextInv,
            quests: nextQuests,
          };
        });
        if (choice.nextId) {
          setDialogue((prev) => (prev ? { ...prev, currentNodeId: choice.nextId! } : null));
        } else {
          setDialogue(null);
        }
        return;
      }

      if (action.type === 'setFlag') {
        setGameState((prev) => ({
          ...prev,
          flags: { ...prev.flags, [action.flag]: action.value },
        }));
        if (choice.nextId) {
          setDialogue((prev) => (prev ? { ...prev, currentNodeId: choice.nextId! } : null));
        } else {
          setDialogue(null);
        }
        return;
      }

      if (action.type === 'advanceQuestStage') {
        setGameState((prev) => ({
          ...prev,
          quests: {
            ...prev.quests,
            [action.questId]: {
              ...prev.quests[action.questId],
              stage: Math.max(prev.quests[action.questId].stage, action.stage),
            },
          },
        }));
        if (choice.nextId) {
          setDialogue((prev) => (prev ? { ...prev, currentNodeId: choice.nextId! } : null));
        } else {
          setDialogue(null);
        }
        return;
      }

      if (action.type === 'finishGame') {
        soundEngine.playQuestDone();
        setDialogue(null);
        setGameState((prev) => {
          const completed = completeQuestState(prev, 'q_slavnost');
          return {
            ...completed,
            phase: 'ending',
            timeOfDay: 'zlata',
            finishedAt: Date.now(),
          };
        });
      }
    },
    [completeQuestState, pushToast],
  );

  const handleMiniGameComplete = useCallback(
    (payload?: { radioVariant?: RadioVariantId }) => {
      if (!activeMiniGame) return;
      const { miniGame, questId } = activeMiniGame;
      setActiveMiniGame(null);

      setGameState((prev) => {
        const nextQuests = { ...prev.quests };
        let nextInv = [...prev.inventory];
        let nextRadio = prev.radioVariant;
        let nextActive: QuestId | null = questId;

        if (miniGame === 'alzabox') {
          nextInv = addUnique(nextInv, 'valecek');
          const hasBoth = nextInv.includes('tvaroh') && nextInv.includes('valecek');
          nextQuests.q_babicka = {
            ...nextQuests.q_babicka,
            miniGameWon: true,
            status: hasBoth ? 'ready' : 'active',
            stage: hasBoth ? 2 : Math.max(nextQuests.q_babicka.stage, 1),
          };
          pushToast(
            'AlzaBox otevřen!',
            hasBoth
              ? 'Máte tvaroh i váleček — zpět za babičkou Květou!'
              : 'Teď ještě skočte za paní Zdenou pro tvaroh!',
            '📦',
            'item',
          );
        } else if (miniGame === 'radio') {
          const chosen = payload?.radioVariant ?? 'slavnostni';
          nextRadio = chosen;
          nextInv = addUnique(nextInv, 'kronika');
          nextQuests.q_slavnost = {
            ...nextQuests.q_slavnost,
            miniGameWon: true,
            status: 'ready',
            stage: 2,
          };
          nextActive = 'q_slavnost';
          pushToast(
            `Odvysíláno: ${RADIO_VARIANTS[chosen].title}`,
            'Doručte březenskou kroniku kastelánovi Milošovi na zámek!',
            '🎙️',
            'quest',
          );
        } else if (miniGame === 'schoolbell') {
          nextQuests.q_skola1 = {
            ...nextQuests.q_skola1,
            miniGameWon: true,
            status: 'ready',
            stage: Math.max(nextQuests.q_skola1.stage, 2),
          };
          nextActive = 'q_skola1';
          pushToast(
            'Školní zvonek seřízen!',
            'Vraťte se za ředitelem Standou na ZŠ Školní 87.',
            '🔔',
            'quest',
          );
        } else if (miniGame === 'canteen') {
          nextQuests.q_jidelna = {
            ...nextQuests.q_jidelna,
            miniGameWon: true,
            status: 'ready',
            stage: Math.max(nextQuests.q_jidelna.stage, 2),
          };
          nextActive = 'q_jidelna';
          pushToast(
            'Všichni žáci obslouženi!',
            'Vraťte se za paní Dominikou u Školní jídelny.',
            '🍲',
            'quest',
          );
        } else if (miniGame === 'chalkboard') {
          nextQuests.q_skola2 = {
            ...nextQuests.q_skola2,
            miniGameWon: true,
            status: 'ready',
            stage: Math.max(nextQuests.q_skola2.stage, 2),
          };
          nextActive = 'q_skola2';
          pushToast(
            'Tabule bez jediné chyby!',
            'Vraťte se za paní učitelkou Ivanou na Starou národní školu.',
            '🧑‍🏫',
            'quest',
          );
        } else if (miniGame === 'kindergarten') {
          nextQuests.q_skolka = {
            ...nextQuests.q_skolka,
            miniGameWon: true,
            status: 'ready',
            stage: Math.max(nextQuests.q_skolka.stage, 2),
          };
          nextActive = 'q_skolka';
          pushToast(
            'Třída Berušek uklizena!',
            'Vraťte se za paní ředitelkou Pavlou do MŠ Alej sportovců 286.',
            '🐞',
            'quest',
          );
        } else {
          nextQuests[questId] = {
            ...nextQuests[questId],
            miniGameWon: true,
            status: 'ready',
            stage: Math.max(nextQuests[questId].stage, 2),
          };
          const qDef = QUESTS[questId];
          pushToast(
            'Minihra splněna!',
            `Promluvte si s: ${NPCS[qDef.giver].name} pro odměnu!`,
            '⭐',
            'quest',
          );
        }

        return {
          ...prev,
          inventory: nextInv,
          quests: nextQuests,
          radioVariant: nextRadio,
          activeQuestId: nextActive,
        };
      });
    },
    [activeMiniGame, pushToast],
  );

  // Global keyboard shortcuts (M, J, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState.phase !== 'playing') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'Escape') {
        if (activeMiniGame) {
          setActiveMiniGame(null);
          return;
        }
        if (dialogue) {
          setDialogue(null);
          return;
        }
        if (journalTab) {
          setJournalTab(null);
        }
        return;
      }

      if (activeMiniGame || dialogue) return;

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        soundEngine.playClick();
        setJournalTab((prev) => (prev === 'map' ? null : 'map'));
      } else if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        soundEngine.playClick();
        setJournalTab((prev) => (prev === 'quests' ? null : 'quests'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState.phase, activeMiniGame, dialogue, journalTab]);

  if (gameState.phase === 'title') {
    const savedDone = savedSnapshot
      ? QUEST_ORDER.filter((q) => savedSnapshot.quests[q]?.status === 'completed').length
      : 0;
    return (
      <TitleScreen
        selectedHero={selectedHero}
        onSelectHero={setSelectedHero}
        onStartNew={startNewDay}
        hasSave={Boolean(savedSnapshot)}
        savedSummary={savedSnapshot ? `${savedDone}/${QUEST_ORDER.length} úkolů` : undefined}
        onContinue={continueSaved}
      />
    );
  }

  const isPaused = Boolean(dialogue || journalTab || activeMiniGame || gameState.phase === 'ending');

  return (
    <div className="game-root">
      <div className="game-canvas-layer">
        <GameCanvas
          mapData={mapData}
          gameState={gameState}
          onPlayerMove={handlePlayerMove}
          onInteractNpc={handleInteractNpc}
          onCollectItem={handleCollectItem}
          onDiscoverLandmark={handleDiscoverLandmark}
          onRingBell={handleRingBell}
          onToggleBike={handleToggleBike}
          onPinQuest={handlePinQuest}
          paused={isPaused}
          teleportTarget={teleportTarget}
          bellTriggerNonce={bellTriggerNonce}
          bubbleEvent={bubbleEvent}
        />
      </div>

      <Hud
        mapData={mapData}
        gameState={gameState}
        muted={muted}
        toasts={toasts}
        onToggleMute={handleToggleMute}
        onOpenMap={() => setJournalTab('map')}
        onOpenJournal={() => setJournalTab('quests')}
        onToggleBike={handleToggleBike}
        onRingBell={handleRingBell}
        onFocusActiveQuest={() => setJournalTab('quests')}
      />

      {dialogue && (
        <DialogueModal
          dialogue={dialogue}
          heroId={gameState.heroId}
          onChoose={handleDialogueChoice}
          onClose={() => setDialogue(null)}
        />
      )}

      {journalTab && (
        <MapAndJournalModal
          mapData={mapData}
          gameState={gameState}
          initialTab={journalTab}
          onClose={() => setJournalTab(null)}
          onFastTravel={handleFastTravel}
          onPinQuest={handlePinQuest}
        />
      )}

      {activeMiniGame && (
        <MiniGameHost
          miniGame={activeMiniGame.miniGame}
          onComplete={handleMiniGameComplete}
          onCancel={() => setActiveMiniGame(null)}
        />
      )}

      {gameState.phase === 'ending' && (
        <EndingModal
          gameState={gameState}
          onContinueRoam={() => setGameState((prev) => ({ ...prev, phase: 'playing' }))}
          onRestart={() => {
            window.localStorage.removeItem(SAVE_KEY);
            setSavedSnapshot(null);
            setGameState({ ...createInitialGameState(gameState.heroId), phase: 'title' });
          }}
        />
      )}
    </div>
  );
}
