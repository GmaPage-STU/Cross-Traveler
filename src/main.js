import './ui/styles.css';
import * as THREE from 'three';

import { GAME_DATA, verifyGameDataPurity } from './data/gameData.js';
import { GAME_RULES, soundFX, toggleSound, ensureStatuses, calcCaptureRate } from './data/rules.js';
import { gameState, rt, qualityState } from './core/state.js';
import { registerHooks, registerActions, bindDelegatedEvents } from './core/hooks.js';
import { CommandDispatcher, debugTestRemotePacket } from './core/dispatcher.js';
import * as sceneMod from './scene/threeScene.js';
import * as spritesMod from './scene/sprites.js';
import * as overworldMod from './world/overworld.js';
import { disposeChunkMap, getMapEngineStats, initChunkMap, isTileWalkable, updateChunkMapAtTile } from './world/mapEngine.js';
import * as spawnManagerMod from './world/spawnManager.js';
import * as interiorManagerMod from './world/interiorManager.js';
import * as encounterGenMod from './battle/encounterGen.js';
import * as aiMod from './battle/ai.js';
import * as combatMod from './battle/combat.js';
import { runBalanceSim, runRandomEncounterSim } from './battle/sim.js';
import * as battleUIMod from './ui/battleUI.js';
import * as menusMod from './ui/menus.js';
import { runSmokeTest } from './dev/smokeTest.js';

// 1. Register cross-module hooks (guarantees zero circular imports)
registerHooks({
  ...sceneMod,
  ...overworldMod,
  ...aiMod,
  ...combatMod,
  ...battleUIMod,
  ...menusMod,
});

// 2. Register all delegated DOM actions (zero inline onclick / onchange)
registerActions({
  // Overworld map & 7-tab menu
  setOverworldMapMode: (mode) => menusMod.setOverworldMapMode(mode),
  openOverworldMenu: (tab) => menusMod.openOverworldMenu(tab),
  triggerCurrentInteraction: () => overworldMod.triggerCurrentInteraction(),
  returnToCampAndRest: () => overworldMod.returnToCampAndRest(),
  openFieldBagModal: () => menusMod.openFieldBagModal(),
  closeFieldBagModal: () => menusMod.closeFieldBagModal(),
  openVictoryModal: () => menusMod.openVictoryModal(),
  closeVictoryModal: () => menusMod.closeVictoryModal(),
  continueFreeExploration: () => menusMod.continueFreeExploration(),
  resetDualBossChallenge: () => menusMod.resetDualBossChallenge(),
  toggleZoneShortcut: () => overworldMod.toggleZoneShortcut(),
  respawnOverworldEnemies: () => overworldMod.respawnOverworldEnemies(),
  quickChallengeBoss: () => overworldMod.quickChallengeBoss(),

  // Campfire / Shop / Crystal / Pets
  closeCampfireModal: () => menusMod.closeCampfireModal(),
  switchCampfireTab: (tab) => menusMod.switchCampfireTab(tab),
  campfireHealHpFree: () => menusMod.campfireHealHpFree(),
  campfireBuyMp: () => menusMod.campfireBuyMp(),
  campfireSelectPlayerCrystal: (id) => menusMod.campfireSelectPlayerCrystal(id),
  campfireBuySealCard: (n) => menusMod.campfireBuySealCard(n),
  campfireBuyItem: (id, qty) => menusMod.campfireBuyItem(id, Number(qty || 1)),
  campfireFeedPet: (id) => menusMod.campfireFeedPet(id),
  campfireReleasePet: (id) => menusMod.campfireReleasePet(id),
  closeCampfireAndToggleModal: (modalId) => { menusMod.closeCampfireModal(); battleUIMod.toggleModal(modalId); },
  switchPlayerPetAndRenderCampfire: (petId) => { gameState.pendingReleasePetId = null; battleUIMod.switchPlayerPet(petId); menusMod.renderCampfireModal(); },

  // Field Bag & Paperdoll Equipment
  switchFieldBagTab: (tab) => menusMod.switchFieldBagTab(tab),
  openBagItemPopover: (kind, id) => menusMod.openBagItemPopover(kind, id),
  openBagItemPopoverEquipped: (id, slotKey) => menusMod.openBagItemPopover('equipment', id, true, slotKey),
  openBagItemPopoverEquipEntry: (id, equippedStr, slotKey) => menusMod.openBagItemPopover('equipment', id, equippedStr === 'true', slotKey || null),
  closeBagItemPopover: () => menusMod.closeBagItemPopover(),
  onClickEquipItem: (id) => menusMod.onClickEquipItem(id),
  onClickUnequipSlot: (slotKey) => menusMod.onClickUnequipSlot(slotKey),
  openBagTargetPicker: (itemId) => menusMod.openBagTargetPicker(itemId),
  confirmUseConsumableOnTarget: (itemId, targetId) => menusMod.confirmUseConsumableOnTarget(itemId, targetId),
  onClickUseConsumableFromPopover: (itemId) => menusMod.onClickUseConsumableFromPopover(itemId),
  onClickDiscardBagItem: (kind, id) => menusMod.onClickDiscardBagItem(kind, id),

  // Player / Pet / Party / Companion Detail / Codex / Settings
  closePlayerModal: () => menusMod.closePlayerModal(),
  onClickAllocatePlayerStat: (statKey) => menusMod.onClickAllocatePlayerStat(statKey),
  closePetModal: () => menusMod.closePetModal(),
  selectPetModalSlot: (petId) => menusMod.selectPetModalSlot(petId),
  onClickTogglePetDeploy: (petId) => menusMod.onClickTogglePetDeploy(petId),
  closePartyModal: () => menusMod.closePartyModal(),
  onClickSetPartyView: (view) => menusMod.onClickSetPartyView(view),
  onClickToggleMemberType: (id) => menusMod.onClickToggleMemberType(id),
  onClickRemovePartyMember: (id) => menusMod.onClickRemovePartyMember(id),
  onClickRecruitCompanion: (id) => menusMod.onClickRecruitCompanion(id),
  onClickDisbandParty: () => menusMod.onClickDisbandParty(),
  openCompanionDetail: (id) => menusMod.openCompanionDetail(id),
  closeCompanionDetail: () => menusMod.closeCompanionDetail(),
  switchCompanionDetailTab: (tab) => menusMod.switchCompanionDetailTab(tab),
  switchCodexTab: (tab) => menusMod.switchCodexTab(tab),
  closeSettingsModal: () => menusMod.closeSettingsModal(),
  switchSettingsTab: (tab) => menusMod.switchSettingsTab(tab),
  toggleSoundEnabled: () => menusMod.toggleSoundEnabled(),
  toggleVfxEnabled: () => menusMod.toggleVfxEnabled(),
  setQualityTierManual: (tier) => sceneMod.setQualityTier(tier, { manual: true }),
  returnToNearestCampFromSettings: () => menusMod.returnToNearestCampFromSettings(),
  gmWarpZone: () => menusMod.gmWarpZone(),
  gmRespawnEnemies: () => menusMod.gmRespawnEnemies(),
  gmQuickChallengeBoss: () => menusMod.gmQuickChallengeBoss(),
  toggleDevToolsFromSettings: () => menusMod.toggleDevToolsFromSettings(),
  gmSwitchPlayerJob: (jobId) => menusMod.gmSwitchPlayerJob(jobId),
  gmToggleStressMap: () => menusMod.gmToggleStressMap(),
  gmTriggerEliteBattle: () => menusMod.gmTriggerEliteBattle(),
  gmTriggerAmbushBattle: () => menusMod.gmTriggerAmbushBattle(),
  closeNpcDialog: () => menusMod.closeNpcDialog(),
  nextNpcDialogLine: () => menusMod.nextNpcDialogLine(),
  buyFromNpcShop: (id) => menusMod.buyFromNpcShop(id, 1),
  enterInteriorMap: (mapId) => overworldMod.enterInteriorMap(mapId),
  exitInteriorMap: () => overworldMod.exitInteriorMap(),
  toggleBattleEntranceEnabled: () => menusMod.toggleBattleEntranceEnabled(),
  skipBattleEntrance: () => combatMod.skipBattleEntrance(),
  gmSkipCreation: () => menusMod.gmSkipCreation(),
  creationSelectGender: (g) => menusMod.creationSelectGender(g),
  creationInputName: (ev, el) => menusMod.creationInputName(ev, el),
  creationSelectAppearance: (field, val) => menusMod.creationSelectAppearance(field, val),
  creationApplyCrystalPreset: (id) => menusMod.creationApplyCrystalPreset(id),
  creationStepCrystal: (el, d) => menusMod.creationStepCrystal(el, d),
  creationApplyStatPreset: (id) => menusMod.creationApplyStatPreset(id),
  creationStepStat: (k, d) => menusMod.creationStepStat(k, d),
  creationPrevStep: () => menusMod.creationPrevStep(),
  creationNextStep: () => menusMod.creationNextStep(),
  completeCharacterCreation: () => menusMod.completeCharacterCreation(),

  // Battle UI, 2-stage popover & Orders menu
  toggleSound: () => toggleSound(),
  toggleSpeed: () => battleUIMod.toggleSpeed(),
  toggleModal: (id) => battleUIMod.toggleModal(id),
  toggleBattleOrdersMenu: () => battleUIMod.toggleBattleOrdersMenu(),
  confirmBattleOrderAction: (act) => battleUIMod.confirmBattleOrderAction(act),
  focusWeakestAndClose: () => { aiMod.focusWeakestEnemy(); battleUIMod.closeBattleOrdersMenu(); },
  rerollAIAndClose: () => { aiMod.rerollAllAIPlans(); battleUIMod.closeBattleOrdersMenu(); },
  maxBoostAndClose: () => { aiMod.maxBoostAll(); battleUIMod.closeBattleOrdersMenu(); },
  executeTurn: () => combatMod.executeTurn(),
  setBoostLevel: (lv) => battleUIMod.setBoostLevel(lv),
  switchCommandTab: (tab) => battleUIMod.switchCommandTab(tab),
  backToCommandStage1: () => battleUIMod.backToCommandStage1(),
  closeCommandPopovers: () => battleUIMod.closeCommandPopovers(),
  openCommandTargetPickerSkill: (skillIdx) => battleUIMod.openCommandTargetPicker({ kind: 'skill', skillIdx }),
  openCommandTargetPickerAttackEnemy: () => battleUIMod.openCommandTargetPicker({ kind: 'attack_enemy' }),
  openCommandTargetPickerAttackAlly: () => battleUIMod.openCommandTargetPicker({ kind: 'attack_ally' }),
  openCommandTargetPickerSeal: () => battleUIMod.openCommandTargetPicker({ kind: 'seal' }),
  openCommandTargetPickerItem: (itemId) => battleUIMod.openCommandTargetPicker({ kind: 'item', itemId }),
  confirmCommandTarget: (targetId) => battleUIMod.confirmCommandTarget(targetId),
  chooseGuardAction: () => battleUIMod.chooseGuardAction(),
  setAttackTargetMode: (mode) => battleUIMod.setAttackTargetMode(mode),
  toggleBattlePartyCollapse: () => battleUIMod.toggleBattlePartyCollapse(),
  togglePetMode: (idx) => battleUIMod.togglePetMode(idx),
  selectRowUnit: (idx) => battleUIMod.selectRowUnit(idx),
  closeMobilePartyCard: () => battleUIMod.closeMobilePartyCard(),
  onAttackAllyTargetChange: (ev, el) => battleUIMod.onAttackAllyTargetChange(el.value),
  onItemTargetChange: (ev, el) => battleUIMod.onItemTargetChange(el.value),
  switchPlayerPet: (ev, el) => battleUIMod.switchPlayerPet(el ? el.value : ev),

  // Dev VFX & Sprite Studio
  selectAndFireVFX: (key) => battleUIMod.selectAndFireVFX(key),
  fireSelectedVFXOnStage: () => battleUIMod.fireSelectedVFXOnStage(),
  downloadSelectedVFXSheet: () => battleUIMod.downloadSelectedVFXSheet(),
  resetCustomVFXSlot: () => battleUIMod.resetCustomVFXSlot(),
  syncVFXCustomFields: () => battleUIMod.syncVFXCustomFields(),
  handleVFXUpload: (ev) => battleUIMod.handleVFXUpload(ev),
  updateSpritePreviewCanvas: () => battleUIMod.updateSpritePreviewCanvas(),
  onSpriteGridChange: () => battleUIMod.onSpriteGridChange(),
  handleSpriteFileUpload: (ev) => battleUIMod.handleSpriteFileUpload(ev),
  downloadCurrentSpriteSheet: () => battleUIMod.downloadCurrentSpriteSheet(),
  downloadAll4HeroSheets: () => battleUIMod.downloadAll4HeroSheets(),
  testSelectedSpriteAttack: () => battleUIMod.testSelectedSpriteAttack(),
});

// 3. Main Render Loop
const { recordPerfFrame, projectToScreen } = sceneMod;
const { updateOverworld } = overworldMod;
const { syncBattleTargetMarker, updateLiveVFXPreview } = battleUIMod;

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const rawDt = Math.min(0.05, (now - rt.lastFrameTime) / 1000);
  rt.lastFrameTime = now;
  recordPerfFrame(rawDt);
  const dt = rawDt * rt.speedMult;
  const t = now * 0.004;

  // 平滑更新大招暗場環境光與區域光照基準 (地城幽暗冷調 vs 荒漠暖黃昏)
  rt.currentLightScale += (rt.targetLightScale - rt.currentLightScale) * 0.12;
  const activeChunkMeta = gameState.activeChunkMap ? GAME_DATA.maps?.definitions?.[gameState.activeChunkMap] : null;
  const isInteriorMode = gameState.mode === 'OVERWORLD' && Boolean(activeChunkMeta && activeChunkMeta.mode === 'interior');
  const isCaveMode = Boolean(activeChunkMeta && activeChunkMeta.lighting === 'cave_dim');
  const isDunMode = !isInteriorMode && !isCaveMode && gameState.zone === 'dungeon';
  const baseHemi = isInteriorMode ? 0.92 : (isCaveMode ? (gameState.mode === 'OVERWORLD' ? 0.45 : 0.56) : (isDunMode ? (gameState.mode === 'OVERWORLD' ? 0.18 : 0.34) : 0.72));
  const baseDir = isInteriorMode ? 1.25 : (isCaveMode ? (gameState.mode === 'OVERWORLD' ? 0.72 : 0.95) : (isDunMode ? (gameState.mode === 'OVERWORLD' ? 0.28 : 0.62) : 1.48));
  const lc = sceneMod.LIGHT_CALIBRATION;
  if (rt.hemiLight) rt.hemiLight.intensity = baseHemi * lc.hemiMult * rt.currentLightScale;
  if (rt.dirLight) rt.dirLight.intensity = baseDir * lc.dirMult * rt.currentLightScale;
  if (rt.campLight) {
    rt.campLight.color.setHex(isDunMode ? 0xb388ff : 0xff9800);
    rt.campLight.intensity = (1.65 + Math.sin(t * 3.1) * 0.28) * lc.pointMult * rt.currentLightScale;
  }

  // 飄浮荒漠金色塵埃粒子（低畫質隱藏時跳過每幀計算）
  rt.dustParticles.forEach(d => {
    if (!d.mesh || !d.mesh.visible) return;
    d.mesh.position.x += d.vx;
    d.mesh.position.y += Math.sin(t + d.phase) * 0.003 + d.vy;
    if (d.mesh.position.x > 11) d.mesh.position.x = -11;
    if (d.mesh.position.y > 5.2) d.mesh.position.y = 0.4;
    if (d.mesh.position.y < 0.3) d.mesh.position.y = 4.8;
  });

  if (gameState.mode === 'OVERWORLD') {
    updateOverworld(dt, rawDt, t);
  } else {
    // 更新戰鬥模式我方與寵物的 4x2 動畫、異常色調與 Y-Billboard
    const applyStatusVisual = (unit) => {
      if (!unit || !unit.mesh) return false;
      const st = ensureStatuses(unit);
      if (st.petrify > 0) {
        unit.mesh.material.color.setHex(0x88929b); // 石化灰岩色並定格動畫
        return true;
      } else if (st.poison > 0) {
        unit.mesh.material.color.setHex(0xd9a8ff); // 劇毒紫暈
      } else if (st.confuse > 0) {
        unit.mesh.material.color.setHex(0xffc1d6); // 混亂粉暈
      } else {
        unit.mesh.material.color.setHex(0xffffff);
      }
      return false;
    };

    rt.partyState.forEach(p => {
      const isInParty = p.inParty !== false;
      if (p.mesh) {
        p.mesh.visible = isInParty && p.hp > 0;
        if (p.mesh.visible) {
          const frozen = applyStatusVisual(p);
          if (p.animator && !frozen) p.animator.update(dt);
          p.mesh.lookAt(rt.camera.position.x, p.mesh.position.y, rt.camera.position.z);
        }
      }
      if (p.pet && p.pet.mesh) {
        p.pet.mesh.visible = isInParty && p.hasPet && p.pet.hp > 0;
        if (p.pet.mesh.visible) {
          const petFrozen = applyStatusVisual(p.pet);
          if (p.pet.animator && !petFrozen) p.pet.animator.update(dt);
          p.pet.mesh.lookAt(rt.camera.position.x, p.pet.mesh.position.y, rt.camera.position.z);
        }
      }
    });

    // B.2.1c: 更新戰鬥入場演出（角色步入陣位＋步行浮動）
    combatMod.updateBattleEntrance(performance.now());

    // 更新敵方動畫與 3D 腳下血條／頭頂弱點框投影
    rt.enemyState.forEach(e => {
      const hud = document.getElementById(`hud-${e.id}`);
      const hudTop = document.getElementById(`hud-top-${e.id}`);
      if (!hud) return;
      if (e.hp <= 0) {
        e.mesh.visible = false;
        hud.style.opacity = 0;
        hud.style.pointerEvents = 'none';
        if (hudTop) {
          hudTop.style.opacity = 0;
          hudTop.style.pointerEvents = 'none';
        }
        return;
      }
      e.mesh.visible = true;
      if (e.animator && !e.broken) e.animator.update(dt);
      e.mesh.lookAt(rt.camera.position.x, e.mesh.position.y, rt.camera.position.z);

      const isTargeted = (e.id === rt.currentTargetId);
      const screenFeet = projectToScreen(e.mesh.position.clone().add(new THREE.Vector3(0, -0.18, 0)));
      hud.style.left = `${screenFeet.x}px`;
      hud.style.top = `${screenFeet.y}px`;
      hud.style.opacity = 1;
      hud.style.pointerEvents = 'auto';
      hud.classList.toggle('targeted', isTargeted);

      if (hudTop) {
        const headY = (e.renderScale || e.scale || 1.65) + (e.isBoss ? 0.16 : 0.12);
        const screenTop = projectToScreen(e.mesh.position.clone().add(new THREE.Vector3(0, headY, 0)));
        hudTop.style.left = `${screenTop.x}px`;
        hudTop.style.top = `${screenTop.y}px`;
        hudTop.style.opacity = 1;
        hudTop.style.pointerEvents = 'auto';
        hudTop.classList.toggle('targeted', isTargeted);
      }

      document.getElementById(`ehp-${e.id}`).style.width = `${(e.hp / e.maxHp) * 100}%`;
      const badge = document.getElementById(`eshield-${e.id}`);
      badge.innerText = e.broken ? '!' : e.shield;
      badge.classList.toggle('broken', e.broken);

      const chargeEl = document.getElementById(`echarge-${e.id}`);
      if (chargeEl) chargeEl.classList.toggle('active', Boolean(e.charging && !e.broken));

      const capEl = document.getElementById(`ecap-${e.id}`);
      if (capEl) {
        if (e.isBoss) {
          capEl.innerText = '🚫 BOSS 不可封印';
        } else {
          const rate = calcCaptureRate(e);
          capEl.innerText = `🃏 捕獲率 ${rate}%${e.broken ? ` (破防+${GAME_RULES.capture.brokenBonus}%)` : ''}`;
          capEl.classList.toggle('high-chance', rate >= GAME_RULES.capture.highChanceThreshold);
        }
      }
    });

    const bossObj = rt.enemyState.find(e => e.isBoss);
    if (rt.bossChargeRing && bossObj) {
      const showRing = bossObj.hp > 0 && bossObj.charging && !bossObj.broken;
      rt.bossChargeRing.visible = showRing;
      if (showRing) {
        const s = 1 + Math.sin(t * 4.5) * 0.14;
        rt.bossChargeRing.scale.set(s, s, 1);
        rt.bossChargeRing.rotation.z = t * 1.6;
      }
    }
    if (rt.bossGlowSprite) {
      const showGlow = Boolean(bossObj && bossObj.hp > 0 && (!gameState.settings || gameState.settings.vfxEnabled !== false));
      rt.bossGlowSprite.visible = showGlow;
      if (showGlow) {
        const bp = (bossObj.mesh && bossObj.mesh.position) ? bossObj.mesh.position : bossObj.basePos;
        const bh = (bossObj.renderScale || bossObj.scale || 2.1) * 0.52;
        rt.bossGlowSprite.position.set(bp.x, bh, bp.z);
        const gs = (bossObj.charging ? 4.5 : 3.6) + Math.sin(t * 3.4) * 0.28;
        rt.bossGlowSprite.scale.set(gs, gs, 1);
        rt.bossGlowSprite.material.opacity = bossObj.charging ? 0.48 : 0.28;
      }
    }
    if (rt.sealGroundRing && rt.sealGroundRing.visible) {
      rt.sealGroundRing.rotation.z = -t * 3.2;
      const ss = 1 + Math.sin(t * 6) * 0.08;
      rt.sealGroundRing.scale.set(ss, ss, 1);
    }
    if (typeof syncBattleTargetMarker === 'function') syncBattleTargetMarker(t);
  }

  // 攝影機平滑推軌 ＋ 微震
  rt.camera.position.lerp(rt.desiredCamPos, 0.09);
  const lookTarget = rt.desiredCamLook.clone();
  if (rt.camShakeTime > 0) {
    rt.camShakeTime -= rawDt;
    const shakeAmp = rt.camShakeIntensity * Math.max(0, rt.camShakeTime * 3);
    rt.camera.position.x += (Math.random() - 0.5) * shakeAmp;
    rt.camera.position.y += (Math.random() - 0.5) * shakeAmp;
  } else {
    rt.camShakeIntensity = 0;
  }
  rt.camera.lookAt(lookTarget);

  // 更新 3D PixelVFX 與測試台即時預覽
  rt.vfxEngine.update(dt);
  updateLiveVFXPreview(rawDt);

  rt.renderer.render(rt.scene, rt.camera);
}



// 4. Explicit, minimal global console/QA API (all other symbols stay module-scoped)
window.GAME_DATA = GAME_DATA;
window.GAME_RULES = GAME_RULES;
window.BATTLE_STAGE_CONFIG = sceneMod.BATTLE_STAGE_CONFIG;
window.CommandDispatcher = CommandDispatcher;
window.runSmokeTest = runSmokeTest;
window.runBalanceSim = runBalanceSim;
window.setQualityTier = sceneMod.setQualityTier;
window.getMemoryStats = sceneMod.getMemoryStats;
window.debugTestRemotePacket = debugTestRemotePacket;
window.gmSkipCreation = menusMod.gmSkipCreation;
window.gmSwitchPlayerJob = menusMod.gmSwitchPlayerJob;
window.openCharacterCreation = menusMod.openCharacterCreation;
window.skipBattleEntrance = combatMod.skipBattleEntrance;
window.setBattleEntranceEnabled = menusMod.setBattleEntranceEnabled;
window.startBattleEncounter = combatMod.startBattleEncounter;
window.getMapEngineStats = getMapEngineStats;
window.enterChunkMapZone = overworldMod.enterChunkMapZone;
window.exitChunkMapZone = overworldMod.exitChunkMapZone;
window.enterVillage = (spawnOverride) => overworldMod.enterChunkMapZone('village_200', spawnOverride);
window.enterCave = (spawnOverride) => overworldMod.enterChunkMapZone('cave_100', spawnOverride);
window.enterOverworld300 = (spawnOverride) => overworldMod.enterChunkMapZone('overworld_300', spawnOverride);
window.enterCity300 = (spawnOverride) => overworldMod.enterChunkMapZone('city_300', spawnOverride);
window.triggerCaveGather = interiorManagerMod.triggerCaveGather;
window.triggerCaveChest = interiorManagerMod.triggerCaveChest;
window.triggerRandomEncounter = overworldMod.triggerRandomEncounter;
window.ensureDebugEliteOnChunkMap = overworldMod.ensureDebugEliteOnChunkMap;
window.getSpawnManagerStats = spawnManagerMod.getSpawnManagerStats;
window.getSpawnedEnemies = spawnManagerMod.getSpawnedEnemies;
window.generateRandomEncounter = encounterGenMod.generateRandomEncounter;
window.runRandomEncounterSim = runRandomEncounterSim;
window.returnToOverworld = overworldMod.returnToOverworld;
window.escapeToOverworld = overworldMod.escapeToOverworld;
window.enterInteriorMap = overworldMod.enterInteriorMap;
window.exitInteriorMap = overworldMod.exitInteriorMap;
window.openNpcDialog = menusMod.openNpcDialog;
window.closeNpcDialog = menusMod.closeNpcDialog;
window.buyFromNpcShop = menusMod.buyFromNpcShop;
window.getInteriorStats = interiorManagerMod.getInteriorStats;
window.createVillagerSprite = spritesMod.createVillagerSprite;
window.createVillagerBillboardUnit = spritesMod.createVillagerBillboardUnit;
window.VILLAGER_TYPES = spritesMod.VILLAGER_TYPES;
window.VILLAGER_SIZE_BY_TYPE = spritesMod.VILLAGER_SIZE_BY_TYPE;
window.__devState = { gameState, rt };

// 5. Boot
function bootGame() {
  try {
    bindDelegatedEvents();
    const dataAudit = verifyGameDataPurity();
    if (!dataAudit.valid) {
      console.warn('GAME_DATA 純資料驗證警告:', dataAudit.issues);
    }
    sceneMod.initThreeHD2D();
    combatMod.initPartyBattleUnits();
    rt.battleGroup.visible = false;
    rt.overworldGroup.visible = true;
    overworldMod.applyZoneLighting();
    overworldMod.updateOverworldZoneHUD();
    overworldMod.renderBossProgressHUD();
    battleUIMod.renderPartyPanel();
    menusMod.applyOverworldUIPrefs();

    const spawnGrid = GAME_DATA.world.zones.desert.spawnGrid;
    const coordEl = document.getElementById('ow-coord-label');
    if (coordEl) coordEl.innerText = `(${spawnGrid[0]}, ${spawnGrid[1]})`;

    const leaderPos = rt.owPartyMembers[0]?.mesh?.position;
    if (leaderPos) {
      rt.desiredCamPos.set(leaderPos.x, 8.8, leaderPos.z + 12.6);
      rt.desiredCamLook.set(leaderPos.x, 0.55, leaderPos.z - 0.35);
      rt.camera.position.copy(rt.desiredCamPos);
      rt.camera.lookAt(rt.desiredCamLook);
    }

    battleUIMod.showBanner('🏜️ 歡迎來到 Cross-Traveler！請先完成旅人創角！');
    menusMod.openCharacterCreation();
    animate();
  } catch (err) {
    console.error('遊戲啟動失敗:', err);
    battleUIMod.showBanner(`⚠️ 遊戲初始化異常：${err.message}`);
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootGame, { once: true });
} else {
  bootGame();
}
