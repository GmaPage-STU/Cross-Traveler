import { GAME_RULES } from '../data/rules.js';
import { hooks } from './hooks.js';
import * as THREE from 'three';
import { GAME_DATA } from '../data/gameData.js';

export const customSpriteRegistry = {};

export const gameState = {
  mode: 'OVERWORLD',
  zone: 'desert',
  activeChunkMap: null,
  partyInitialized: false,
  playerOverworldPos: { x: 0, z: 0 },
  activeOverworldEnemyId: null,
  activeFormationKey: 'boss_sand',
  gold: GAME_DATA.shop.startingGold,
  sealCards: GAME_DATA.shop.startingSealCards,
  inventory: { ...GAME_DATA.shop.startingInventory },
  // 任務 3.5.1：主角紙娃娃裝備狀態與裝備背包
  equipment: { ...GAME_DATA.equipment.startingEquipped },
  equipBag: [...GAME_DATA.equipment.startingBag],
  appliedEquipBonus: { maxHp: 0, maxMp: 0, atkMult: 0, agi: 0 },
  itemTargetId: 'p1',
  openedChests: {},
  bestiary: {},
  bestiaryMilestones: { allSeen: false, allCatchable: false },
  petUidCounter: 1,
  pendingReleasePetId: null,
  bossFirstEnrageDone: false,
  capturedPets: [],
  activePetId: 'pet1',
  // 任務 3.8.1：系統設定（音效／畫面特效開關）
  settings: { soundEnabled: true, vfxEnabled: true,
    battleEntranceEnabled: true, battleCameraEnabled: true, reducedMotion: false },
  // 任務 2.2.2：雙 BOSS 討伐進度與戰績追蹤
  defeatedBosses: { e1: false, e6: false },
  victoryShown: false,
  stats: { wins: 0, totalTurns: 0, itemsUsed: 0 },
  // 任務 3.1.1：大地圖介面顯示偏好（預設隱藏 4 人全隊資訊，收起開發工坊）
  ui: {
    mapMode: 'simple',
    partyView: 'hidden',
    battlePartyCollapsed: false,
    battleOrdersOpen: false,
    mobilePartyExpandedIdx: null,
    cmdPopoverStage: 0,
    cmdPendingAction: null,
    devToolsVisible: false,
    activeMenuTab: null
  }
};
// 任務 3.1.1：同步大地圖 UI 顯示狀態（隊伍列開關＋開發工具收起）


export const owKeys = { up: false, down: false, left: false, right: false };
export const owJoystick = { active: false, pointerId: null, dx: 0, dy: 0, magnitude: 0 };

export const qualityState = {
  tier: 'high',
  autoDetectedTier: 'high',
  manualOverride: false,
  pendingDowngrade: null,
  lastChangeTimeMs: 0,
  cooldownMs: 8000,
  fpsAccumTime: 0,
  fpsAccumFrames: 0,
  fpsWindow5s: [],
  currentFps: 60,
  avgFps5s: 60,
  zoneSwitchCount: 0,
  lastDisposeStats: { geometries: 0, materials: 0, textures: 0 }
};

// 記錄共用貼圖（例如戰鬥舞台共用貼圖）以避免切區 dispose 時誤釋放
export const SHARED_PERSISTENT_TEXTURES = new Set();


// Centralized mutable runtime state (eliminates read-only ES module let-binding issues)
export const rt = {
  scene: null,
  camera: null,
  renderer: null,
  hemiLight: null,
  dirLight: null,
  campLight: null,
  vfxEngine: null,
  battleGroup: null,
  overworldGroup: null,
  desertZoneGroup: null,
  dungeonZoneGroup: null,
  chunkMapGroup: null,
  bossChargeRing: null,
  sealGroundRing: null,
  targetGroundRing: null,
  targetArrowMesh: null,
  bossGlowSprite: null,
  dustParticles: [],
  partyState: [],
  enemyState: [],
  turnNumber: 1,
  speedMult: 1,
  isExecuting: false,
  activeActingUnitId: null,
  activeActingRowIdx: -1,
  battleTransition: null,
  battleEntrance: null,
  battleRollCallTimers: [],
  battleSettlement: null,
  owInputLockUntil: 0,
  currentTargetId: 'e1',
  previewTargetId: null,
  battleCamActionOverride: false,
  currentCamLook: new THREE.Vector3(-0.35, 0.85, 0.35),
  selectableQueue: [],
  currentSelectIdx: 0,
  owPartyMembers: [],
  owTrailHistory: [],
  owEnemiesByZone: { desert: [], dungeon: [] },
  owEnemies: [],
  owChests: [],
  owPortalRings: [],
  owWaterMesh: null,
  owCampfireMesh: null,
  owCampLight: null,
  owCampfirePos: new THREE.Vector3(),
  owDesertPortalPos: new THREE.Vector3(),
  owDungeonPortalPos: new THREE.Vector3(),
  owBossAuraRing: null,
  owPharaohAuraRing: null,
  playerTorchLight: null,
  playerTorchFlame: null,
  owInvulnTimer: 0,
  owStepSfxTimer: 0,
  isTransitioning: false,
  isNearCampfire: false,
  activeInteraction: null,
  desiredCamPos: new THREE.Vector3(-0.3, 4.9, 10.6),
  desiredCamLook: new THREE.Vector3(0.0, 0.9, -0.4),
  camShakeTime: 0,
  camShakeIntensity: 0,
  darkStageTimer: null,
  targetLightScale: 1.0,
  currentLightScale: 1.0,
  cachedSandCanvasForZones: null,
  owZoneBuilt: { desert: false, dungeon: false },
  lastSyncedCaptainSealTargetId: null,
  currentCommandTab: 'skill',
  attackTargetMode: 'enemy',
  attackAllyTargetId: 'p1',
  selectedVFXKey: 'qiankun',
  vfxPreviewFrameTimer: 0,
  vfxPreviewFrameIdx: 0,
  selectedPetModalId: null,
  pendingDisbandConfirm: false,
  companionDetailState: null,
  activeCodexTab: 'boss',
  activeSettingsTab: 'general',
  currentCampTab: 'rest',
  fieldBagTargetId: 'p1',
  fieldBagTab: 'consumables',
  bagPopoverState: null,
  pendingDiscardKey: null,
  lastFrameTime: typeof performance !== 'undefined' ? performance.now() : Date.now(),
};

export function syncActivePetToBag() {
  const p1 = rt.partyState[0];
  if (!p1 || !p1.pet) return null;
  const inBag = gameState.capturedPets.find(cp => cp.id === p1.pet.id);
  if (!inBag) return null;
  inBag.hp = p1.pet.hp;
  inBag.mp = p1.pet.mp;
  inBag.lv = p1.pet.lv;
  inBag.exp = p1.pet.exp;
  inBag.nextExp = p1.pet.nextExp;
  inBag.maxHp = p1.pet.maxHp;
  inBag.maxMp = p1.pet.maxMp;
  inBag.atk = p1.pet.atk;
  inBag.def = p1.pet.def;
  inBag.mnd = p1.pet.mnd;
  inBag.rec = p1.pet.rec;
  inBag.atkMult = p1.pet.atkMult;
  inBag.agi = p1.pet.agi;
  if (p1.pet.baseStats) inBag.baseStats = { ...p1.pet.baseStats };
  if (p1.pet.individualVariance) inBag.individualVariance = { ...p1.pet.individualVariance };
  inBag.loyalty = p1.pet.loyalty ?? GAME_RULES.loyalty.max;
  return inBag;
}



hooks.gameState = gameState;
