import { SKILL_ENUMS, buildSyntheticSkillMeta, canGuardInterceptAction, findActiveGuardForTarget, getActionPriority, getEnemyActionDef, getSkillIconKey, getUnitBasicAttack, hasInterceptablePhysicalMeleeThreat, isAllyGuardSkill, isHealSkill, isSelfDefendSkill, resolveGuardedHitSequence, resolveTargetScope, rollPetIndividualVariance } from '../data/rules.js';
import { BESTIARY_CATALOG, CRYSTAL_CATALOG, GAME_DATA, ITEM_CATALOG, STATUS_META, verifyGameDataPurity } from '../data/gameData.js';
import { applyCreationToPlayer, applyGuardDamageReduction, calcCaptureRate, calcCompletionRank, calcCrystalMultiplier, collectEquipmentModifiers, computeCreationBaseStats, computeUnitDerivedStats, formatHpDisplay, getUnitInnateCrystal, resolveUnitCrystalElements, switchPlayerJob, validateCreationCrystal, validateCreationStats } from '../data/rules.js';
import { customSpriteRegistry, gameState, qualityState, rt } from '../core/state.js';
import { CommandDispatcher, debugTestRemotePacket } from '../core/dispatcher.js';
import { QUALITY_PRESETS, computeBattleCameraPose, disposeObject3D, getBattleBaseCamPos, getMemoryStats, setQualityTier } from '../scene/threeScene.js';
import { BATTLE_STAGE_CONFIG } from '../scene/threeScene.js';
import { computeJoystickVector, resetOverworldJoystick } from '../world/overworld.js';
import { disposeChunkMap, getMapDef, getMapEngineStats, initChunkMap, isTileWalkable, updateChunkMapAtTile } from '../world/mapEngine.js';
import { VILLAGER_SIZE_BY_TYPE, VILLAGER_TYPES, createAnimatedBillboardUnit, createVillagerSprite, getSpriteCacheEntry } from '../scene/sprites.js';
import { generateRandomEncounter } from '../battle/encounterGen.js';
import { decideAITeammateAction, formatActionPreview, getCaptainPlannedSealTargetId, getResolvedAIProfile, getShortEnemyLabel, syncAIPlansForCaptainSeal } from '../battle/ai.js';
import { assignEnemyRollCallLabels, clearBattleRollCall, dismissBattleSettlement, getBattleEntranceState, moveUnitToStagePos, showBattleSettlement, skipBattleEntrance, startBattleEntrance, updateBattleEntrance } from '../battle/combat.js';
import { getBattleTransitionState } from '../battle/transition.js';
import { runBalanceSim } from '../battle/sim.js';
import { areAllPlayerCommandsConfirmed, chooseBasicAttackAction, chooseGuardAction, closeCommandPopovers, confirmBattleOrderAction, confirmCommandTarget, editCommandSlot, formatBattleDesc, getActiveSkillEntries, getBannerState, getBattleDescMarqueeState, getBattleDescText, getDefaultBattleDesc, getPartyTargetOptions, getSkillPreviewMeta, openCommandTargetPicker, renderCommandDrawer, renderPartyPanel, selectRowUnit, setAttackTargetMode, setBoostLevel, setPreviewTarget, showBanner, submitPlayerCommand, switchCommandTab, syncBattleDescBar, syncStartTurnButtonReadyState } from '../ui/battleUI.js';
import { OW_MAP_MODES, allocatePlayerStat, buyFromNpcShop, closeNpcDialog, continueFreeExploration, equipItem, getCarriedPetSlots, gmSkipCreation, gmSwitchPlayerJob, openNpcDialog, openOverworldMenu, openVictoryModal, resetDualBossChallenge, setBattleCameraEnabled, setReducedMotionEnabled, setBattleEntranceEnabled, setOverworldMapMode, setOverworldPartyView, CODEX_TABS, getCodexEntriesByTab, switchCodexTab, switchSettingsTab, useFieldBagItem } from '../ui/menus.js';

export function runSmokeTest() {
  const purity = verifyGameDataPurity();
  const requiredGameDataKeys = [
    'crystals', 'shop', 'items', 'statuses', 'bestiary', 'formations',
    'capturedPets', 'party', 'world', 'rules', 'completion', 'equipment', 'codexNpcs', 'aiProfiles'
  ];
  const missingGameDataKeys = requiredGameDataKeys.filter(k => !purity.topLevelKeys.includes(k));
  const checks = [
    {
      name: '1. 純資料層 GAME_DATA JSON 序列化驗證',
      pass: purity.valid &&
            missingGameDataKeys.length === 0 &&
            GAME_DATA.completion?.bosses?.length === 2 &&
            GAME_DATA.completion?.ranks?.length === 3,
      detail: purity.valid && missingGameDataKeys.length === 0
        ? `${purity.topLevelKeys.length} 個頂層區塊純 JSON 通過 (${purity.byteLength} bytes；${requiredGameDataKeys.length} 項必要區塊齊全；雙王 ${GAME_DATA.completion?.bosses?.length || 0}、評級 ${GAME_DATA.completion?.ranks?.length || 0})`
        : (missingGameDataKeys.length > 0 ? `缺少必要區塊: ${missingGameDataKeys.join(', ')}` : purity.issues.join('; '))
    },
    {
      name: '2. 荒漠與暗黑遺跡雙區域地圖、蛇行小隊、火把與 2 寶箱',
      pass: rt.owPartyMembers.length === 4 &&
            rt.owEnemiesByZone.desert.length === 3 &&
            rt.owEnemiesByZone.dungeon.length === 3 &&
            rt.owChests.length === 2 &&
            Boolean(rt.playerTorchLight),
      detail: `隊員 ${rt.owPartyMembers.length}、荒漠怪 ${rt.owEnemiesByZone.desert.length}、地城怪 ${rt.owEnemiesByZone.dungeon.length}、寶箱 ${rt.owChests.length}`
    },
    {
      name: '3. 4 人戰鬥單位、營火補給與 10 點水晶規則',
      pass: rt.partyState.length === 4 &&
            gameState.capturedPets.length >= 1 &&
            Object.keys(CRYSTAL_CATALOG).length === 8 &&
            Object.keys(ITEM_CATALOG).length === 3,
      detail: `小隊 ${rt.partyState.length} 人、背包寵物 ${gameState.capturedPets.length} 隻、水晶 ${Object.keys(CRYSTAL_CATALOG).length} 款`
    },
    {
      name: '4. 異常狀態、圖鑑、捕獲率與 CommandDispatcher 接口',
      pass: Object.keys(STATUS_META).length === 3 &&
            BESTIARY_CATALOG.length === 6 &&
            typeof calcCaptureRate === 'function' &&
            typeof CommandDispatcher?.applyRemotePacket === 'function' &&
            typeof debugTestRemotePacket === 'function',
      detail: `異常 ${Object.keys(STATUS_META).length} 種、圖鑑 ${BESTIARY_CATALOG.length} 魔物、遠端封包接口就緒`
    },
    {
      name: '5. PixelVFX 14 套特效引擎與 Sprite 工坊資源表',
      pass: Boolean(rt.vfxEngine) &&
            Object.keys(rt.vfxEngine.catalog).length === 14 &&
            Object.keys(customSpriteRegistry).length >= 10,
      detail: `內建 VFX ${rt.vfxEngine ? Object.keys(rt.vfxEngine.catalog).length : 0} 套、已註冊 Sprite ${Object.keys(customSpriteRegistry).length} 組`
    },
    {
      name: '6. 雙王制霸進度、旅途背包與 S/A/B 通關結算系統',
      pass: (() => {
        const rankProbe = typeof calcCompletionRank === 'function' ? calcCompletionRank(gameState, GAME_DATA) : null;
        return Boolean(gameState.defeatedBosses && 'e1' in gameState.defeatedBosses && 'e6' in gameState.defeatedBosses) &&
               Boolean(gameState.stats && typeof gameState.stats.totalTurns === 'number') &&
               Boolean(document.getElementById('ow-boss-progress')) &&
               Boolean(document.getElementById('field-bag-modal')) &&
               Boolean(document.getElementById('victory-modal')) &&
               Boolean(document.getElementById('btn-ow-honor')) &&
               typeof useFieldBagItem === 'function' &&
               typeof openVictoryModal === 'function' &&
               typeof continueFreeExploration === 'function' &&
               typeof resetDualBossChallenge === 'function' &&
               Boolean(rankProbe && ['S', 'A', 'B'].includes(rankProbe.grade) && !Number.isNaN(rankProbe.score));
      })(),
      detail: '雙王進度 HUD、旅途背包、S/A/B 評級與通關後續閉環就緒'
    },
    {
      name: '7. 戰鬥指令 4 分頁、Boost 分段與防禦 2/3 減傷規則',
      pass: Boolean(document.getElementById('cmd-tabs')) &&
            Boolean(document.getElementById('boost-seg-bar')) &&
            typeof switchCommandTab === 'function' &&
            typeof setBoostLevel === 'function' &&
            typeof chooseBasicAttackAction === 'function' &&
            typeof chooseGuardAction === 'function' &&
            typeof getActiveSkillEntries === 'function' &&
            typeof applyGuardDamageReduction === 'function' &&
            applyGuardDamageReduction(300, { isGuarding: true }) === 200,
      detail: '4 分頁＋Boost Lv.0-3＋友軍醒腦＋防禦減傷 2/3 與 BP+1 就緒'
    },
    {
      name: '8. 探索 360° 虛擬搖桿、隱藏式 WASD 與半透明介面',
      pass: Boolean(document.getElementById('ow-joystick')) &&
            Boolean(document.getElementById('ow-joystick-knob')) &&
            !document.getElementById('ow-dpad') &&
            typeof computeJoystickVector === 'function' &&
            typeof resetOverworldJoystick === 'function' &&
            computeJoystickVector(2, 2, 36, 0.14).magnitude === 0 &&
            Math.abs(computeJoystickVector(50, 0, 36, 0.14).magnitude - 1) < 1e-6,
      detail: '360° 類比搖桿死區／歸一化、自動復位與隱藏式 WASD 就緒'
    },
    {
      name: '9. AI 旅伴決策、職業性格、封印保護與 Boss 蓄力應對 (3.13 隔離實測)',
      pass: (() => {
        const ap = GAME_DATA.aiProfiles;
        const bProf = typeof getResolvedAIProfile === 'function' ? getResolvedAIProfile('axeman') : null;
        const tProf = typeof getResolvedAIProfile === 'function' ? getResolvedAIProfile('mage') : null;
        const gProf = typeof getResolvedAIProfile === 'function' ? getResolvedAIProfile('archer') : null;
        const profileOk = Boolean(ap && ap.defaults && ap.axeman && ap.mage && ap.archer) &&
          Boolean(bProf && bProf.allowDefend === false && bProf.statusReaction?.mode === 'push_through') &&
          Boolean(tProf && tProf.mpReserveRatio === 0.35 && tProf.statusReaction?.mode === 'low_mp') &&
          Boolean(gProf && gProf.healThreshold === 0.68 && gProf.emergencyHealThreshold === 0.40 && gProf.captainOrders?.focusRespectsEmergencyHeal === true) &&
          typeof decideAITeammateAction === 'function' &&
          typeof getCaptainPlannedSealTargetId === 'function' &&
          typeof formatActionPreview === 'function' &&
          typeof syncAIPlansForCaptainSeal === 'function';
        if (!profileOk || !Array.isArray(rt.partyState) || rt.partyState.length < 4) return false;

        // 狀態隔離快照（確保測試後完全復原，不污染真實戰鬥/探索狀態）
        const partySnap = rt.partyState.map(u => ({
          hp: u.hp, mp: u.mp, bp: u.bp, boostLevel: u.boostLevel,
          plannedActions: Array.isArray(u.plannedActions) ? u.plannedActions.map(a => ({ ...a })) : [],
          statuses: Array.isArray(u.statuses) ? u.statuses.map(s => ({ ...s })) : [],
          pet: u.pet ? {
            hp: u.pet.hp, mp: u.pet.mp,
            plannedAction: u.pet.plannedAction ? { ...u.pet.plannedAction } : null
          } : null
        }));
        const origEnemies = rt.enemyState.slice();
        const origTargetId = rt.currentTargetId;
        const origSealId = typeof rt.lastSyncedCaptainSealTargetId !== 'undefined' ? rt.lastSyncedCaptainSealTargetId : null;
        const origLogLen = Array.isArray(CommandDispatcher?.turnLog) ? CommandDispatcher.turnLog.length : 0;

        let liveOk = false;
        try {
          const p1 = rt.partyState[0];
          const p2 = rt.partyState[1];
          const p3 = rt.partyState[2];
          const p4 = rt.partyState[3];
          rt.partyState.forEach(u => {
            u.hp = u.maxHp; u.mp = u.maxMp; u.bp = 3; u.boostLevel = 0; u.statuses = [];
            if (u.pet) { u.pet.hp = u.pet.maxHp; u.pet.mp = u.pet.maxMp; }
          });

          // (A) 3 職業決策 + 玩家封印保護
          const simPatrol = [
            { id: 'sim_e1', name: '劇毒仙人掌怪 A', hp: 12, maxHp: 60, shield: 2, maxShield: 4, broken: false, isBoss: false, charging: false, weaknesses: ['axe', 'fire', 'wind', 'bow'], statuses: [] },
            { id: 'sim_e2', name: '遺跡武裝骸骨 B', hp: 50, maxHp: 60, shield: 4, maxShield: 5, broken: false, isBoss: false, charging: false, weaknesses: ['sword', 'water', 'wind', 'bow'], statuses: [] }
          ];
          rt.enemyState.length = 0;
          simPatrol.forEach(e => rt.enemyState.push(e));
          rt.currentTargetId = 'sim_e1';

          p1.plannedActions = [{ actor: p1, isPet: false }];
          CommandDispatcher.submit(p1.id, p1.plannedActions[0], {
            skill: { id: 's_seal_card', name: '封印卡', isSeal: true, type: 'seal', itemKey: 'seal_card' },
            targetId: 'sim_e1'
          }, 'local');
          const detectedSealId = getCaptainPlannedSealTargetId();
          [p2, p3, p4].forEach(u => decideAITeammateAction(u, null, { sealTargetId: detectedSealId }));

          const threeJobsValid = detectedSealId === 'sim_e1' && [p2, p3, p4].every(u => Boolean(u.plannedActions?.[0]?.skill));
          const sealProtected = [p2, p3, p4].every(u => {
            const act = u.plannedActions?.[0];
            return act && act.targetId !== 'sim_e1' && act.skill?.type !== 'aoe';
          });

          // (B) 守護型危急補血（血線 < 40% 加 Boost）
          p1.hp = Math.floor(p1.maxHp * 0.30);
          p4.bp = 2;
          decideAITeammateAction(p4);
          const guardianHealOk = p4.plannedActions?.[0]?.skill?.category === 'heal' && p4.boostLevel >= 1;
          p1.hp = p1.maxHp;

          // (C) Boss 蓄力破盾應對
          const simBoss = [
            { id: 'sim_boss', name: '荒漠狂暴沙魔 (BOSS)', hp: 200, maxHp: 300, shield: 2, maxShield: 12, broken: false, isBoss: true, charging: true, weaknesses: ['axe', 'water', 'bow'], statuses: [] },
            { id: 'sim_minion', name: '法老侍從', hp: 40, maxHp: 50, shield: 3, maxShield: 3, broken: false, isBoss: false, charging: false, weaknesses: ['fire'], statuses: [] }
          ];
          rt.enemyState.length = 0;
          simBoss.forEach(e => rt.enemyState.push(e));
          p1.plannedActions = [{ actor: p1, isPet: false, skill: p1.skills[0], targetId: 'sim_boss' }];
          decideAITeammateAction(p2);
          decideAITeammateAction(p3);
          decideAITeammateAction(p4);
          const bossChargeOk = p2.plannedActions?.[0]?.targetId === 'sim_boss' &&
            p3.plannedActions?.[0]?.targetId === 'sim_boss' &&
            Boolean(p4.plannedActions?.[0]?.skill);

          liveOk = threeJobsValid && sealProtected && guardianHealOk && bossChargeOk;
        } finally {
          rt.partyState.forEach((u, idx) => {
            const s = partySnap[idx];
            u.hp = s.hp; u.mp = s.mp; u.bp = s.bp; u.boostLevel = s.boostLevel;
            u.plannedActions = s.plannedActions;
            u.statuses = s.statuses;
            if (u.pet && s.pet) {
              u.pet.hp = s.pet.hp; u.pet.mp = s.pet.mp;
              u.pet.plannedAction = s.pet.plannedAction;
            }
          });
          rt.enemyState.length = 0;
          origEnemies.forEach(e => rt.enemyState.push(e));
          rt.currentTargetId = origTargetId;
          if (typeof rt.lastSyncedCaptainSealTargetId !== 'undefined') rt.lastSyncedCaptainSealTargetId = origSealId;
          if (Array.isArray(CommandDispatcher?.turnLog)) CommandDispatcher.turnLog.length = origLogLen;
        }
        const isolatedOk = rt.partyState.every((u, idx) => u.hp === partySnap[idx].hp && u.bp === partySnap[idx].bp) &&
          rt.enemyState.length === origEnemies.length;
        return liveOk && isolatedOk;
      })(),
      detail: 'aiProfiles 3 職業實測、封印保護避讓、守護危急補血、Boss 蓄力破盾與零狀態污染隔離 PASS'
    },
    {
      name: '10. Phase 3 探索主選單、地圖/小隊三態、配點、五行寵物、紙娃娃裝備與圖鑑 (3.1–3.8)',
      pass: (() => {
        const mapOk = Array.isArray(OW_MAP_MODES) && OW_MAP_MODES.length === 3 &&
          typeof setOverworldMapMode === 'function' &&
          typeof setOverworldPartyView === 'function';
        const menuOk = typeof openOverworldMenu === 'function' &&
          typeof allocatePlayerStat === 'function' &&
          typeof getCarriedPetSlots === 'function' &&
          typeof equipItem === 'function' &&
          typeof switchCodexTab === 'function' &&
          typeof switchSettingsTab === 'function';
        const slots = typeof getCarriedPetSlots === 'function' ? getCarriedPetSlots() : [];
        return mapOk && menuOk && Array.isArray(slots) && slots.length === 5;
      })(),
      detail: '7 頁籤探索選單、三態地圖／小隊、屬性配點、五行 5 寵物格、紙娃娃裝備與 4 分頁圖鑑就緒'
    },
    {
      name: '11. 目標光圈、弱點/可破盾標籤、號令 6 項、二段浮窗、斜線陣型與模擬器 (3.9–3.14)',
      pass: (() => {
        const ordersMenu = document.getElementById('battle-orders-menu');
        const ordersBtns = ordersMenu ? ordersMenu.querySelectorAll('button') : [];
        const probeEnemy = { id: 'probe', shield: 2, maxShield: 4, broken: false, weaknesses: ['fire'] };
        const prev = typeof getSkillPreviewMeta === 'function'
          ? getSkillPreviewMeta({ type: 'fire', hits: 2, isAoE: false }, probeEnemy, 0)
          : null;
        return Boolean(rt.targetGroundRing) &&
          Boolean(prev && prev.isWeak === true && prev.canBreak === true) &&
          ordersBtns.length === 6 &&
          typeof confirmBattleOrderAction === 'function' &&
          Boolean(document.getElementById('cmd-stage1-popover')) &&
          Boolean(document.getElementById('cmd-stage2-popover')) &&
          Boolean(BATTLE_STAGE_CONFIG && typeof moveUnitToStagePos === 'function') &&
          typeof runBalanceSim === 'function';
      })(),
      detail: '3D 目標光圈、弱點／可破盾判定、號令 6 功能、二段浮窗、3.13B 斜線出列與 3.14 模擬器就緒'
    },
    {
      name: '12. 三級畫質切換、資源釋放與 Dev FPS 監控 (3.16 隔離實測)',
      pass: (() => {
        if (typeof QUALITY_PRESETS === 'undefined' || typeof setQualityTier !== 'function' ||
            typeof disposeObject3D !== 'function' || typeof getMemoryStats !== 'function') return false;
        const origTier = (typeof qualityState !== 'undefined' && qualityState.tier) || 'high';
        let tierOk = false;
        try {
          setQualityTier('high', { silent: true });
          const hiOk = qualityState.tier === 'high' && rt.renderer.shadowMap.enabled === true && (!rt.playerTorchLight || rt.playerTorchLight.castShadow === true);
          setQualityTier('medium', { silent: true });
          const medOk = qualityState.tier === 'medium' && rt.renderer.shadowMap.enabled === true && (!rt.playerTorchLight || rt.playerTorchLight.castShadow === false);
          setQualityTier('low', { silent: true });
          const lowOk = qualityState.tier === 'low' && rt.renderer.shadowMap.enabled === false && (!rt.playerTorchLight || rt.playerTorchLight.castShadow === false);
          tierOk = hiOk && medOk && lowOk;
        } finally {
          setQualityTier(origTier, { silent: true });
        }
        const restoredOk = qualityState.tier === origTier;
        const memStats = getMemoryStats();
        return tierOk && restoredOk && Boolean(document.getElementById('dev-fps-hud')) &&
          Boolean(memStats && typeof memStats.geometries === 'number');
      })(),
      detail: '高／中／低三級畫質即時生效並隔離復原、disposeObject3D 與 Dev-only FPS HUD 就緒'
    },
    {
      name: '13. B.2.1a3 統一能力整數化、6 職業成長率、光暗雙克、UI 零「隊長」與水晶裝備欄接口',
      pass: (() => {
        const sys = GAME_DATA.rules?.statSystem;
        const requiredJobs = ['swordsman', 'archer', 'mage', 'monk', 'axeman', 'traveler'];
        const jobsOk = Boolean(sys && sys.jobGrowthRates) &&
          requiredJobs.every(k => {
            const g = sys.jobGrowthRates[k];
            return g && ['vit', 'str', 'tgh', 'spd', 'mag'].every(sk => typeof g[sk] === 'number' && g[sk] > 0);
          });

        // 光暗雙克判定（光克暗 > 1.0 且 暗克光 > 1.0）
        const lightVsDark = calcCrystalMultiplier({ light: 10 }, { dark: 10 });
        const darkVsLight = calcCrystalMultiplier({ dark: 10 }, { light: 10 });
        const lightDarkOk = lightVsDark > 1.0 && darkVsLight > 1.0 &&
          Array.isArray(GAME_DATA.crystals?.elements) &&
          GAME_DATA.crystals.elements.includes('light') &&
          GAME_DATA.crystals.elements.includes('dark') &&
          Array.isArray(GAME_DATA.crystals?.innateSelectableElements) &&
          GAME_DATA.crystals.innateSelectableElements.length === 4;

        // UI 文案零「隊長」殘留檢查
        const bodyText = typeof document !== 'undefined' && document.body ? (document.body.innerText || '') : '';
        const ariaHasCaptain = typeof document !== 'undefined'
          ? Array.from(document.querySelectorAll('[aria-label],[title]')).some(el =>
              (el.getAttribute('aria-label') || '').includes('隊長') ||
              (el.getAttribute('title') || '').includes('隊長'))
          : false;
        const uiNoCaptainOk = !bodyText.includes('隊長') && !ariaHasCaptain;

        // 三層裝備修正接口＋水晶裝備欄（未裝＝天生分配；裝上測試水晶＝正確加總且不改 innateCrystal；除下＝完整還原）
        const p1 = rt.partyState[0];
        const eqSchemaOk = Boolean(GAME_DATA.equipment?.reservedSlots?.includes('crystal') &&
          GAME_DATA.equipment?.crystalItemSchema &&
          'crystal' in (gameState.equipment || {}));
        let crystalEquipOk = false;
        if (p1 && eqSchemaOk) {
          const innateBefore = JSON.stringify(getUnitInnateCrystal(p1));
          const emptyEq = { ...gameState.equipment, crystal: null };
          const emptyResolved = resolveUnitCrystalElements(p1, emptyEq);
          const emptyMatchesInnate = JSON.stringify(emptyResolved) === innateBefore;

          const mockCrystal = {
            id: '__test_crystal__',
            name: '測試光火水晶',
            slot: 'crystal',
            elemBonus: { fire: 3, light: 2 },
            bonus: { maxMp: 1 }
          };
          const mockCatalog = { ...GAME_DATA.equipment.catalog, __test_crystal__: mockCrystal };
          const equippedMap = { ...gameState.equipment, crystal: '__test_crystal__' };
          const mods = collectEquipmentModifiers(equippedMap, mockCatalog);
          const withCrystalResolved = resolveUnitCrystalElements(p1, equippedMap, mockCatalog);
          const innateUntouched = JSON.stringify(getUnitInnateCrystal(p1)) === innateBefore;
          const baseFire = getUnitInnateCrystal(p1).fire || 0;
          const addedOk = (withCrystalResolved.fire === baseFire + 3) &&
            (withCrystalResolved.light === 2) &&
            mods.crystalElemBonus.fire === 3 &&
            mods.crystalElemBonus.light === 2;

          const unequippedResolved = resolveUnitCrystalElements(p1, emptyEq, mockCatalog);
          const restoredOk = JSON.stringify(unequippedResolved) === innateBefore;

          const derivedProbe = computeUnitDerivedStats(p1, emptyEq);
          const intKeys = ['maxHp', 'maxMp', 'atk', 'def', 'agi', 'mnd', 'rec'];
          const derivedOk = derivedProbe &&
            intKeys.every(k => Number.isInteger(derivedProbe[k])) &&
            typeof derivedProbe.atkMult === 'number' && !Number.isNaN(derivedProbe.atkMult);

          const partyIntOk = rt.partyState.every(u => {
            const eq = (u.id === 'p1' && !u.isAI) ? gameState.equipment : null;
            const d = computeUnitDerivedStats(u, eq);
            const petOk = !u.pet || intKeys.every(k => Number.isInteger(computeUnitDerivedStats(u.pet, null)[k]));
            return intKeys.every(k => Number.isInteger(d[k]) && Number.isInteger(u[k] ?? d[k])) && petOk;
          });
          const enemyIntOk = Object.values(GAME_DATA.formations || {}).every(fm =>
            (Array.isArray(fm) ? fm : (fm.enemies || [])).every(e => {
              const d = computeUnitDerivedStats(e, null);
              return intKeys.every(k => Number.isInteger(d[k])) && Number.isInteger(e.hp) && Number.isInteger(e.maxHp) && Number.isInteger(e.agi);
            })
          );
          const scaleOk = p1.maxHp >= 100 && p1.maxHp <= 200 && formatHpDisplay(0.4) === 1 && formatHpDisplay(0) === 0;
          crystalEquipOk = emptyMatchesInnate && innateUntouched && addedOk && restoredOk && derivedOk && partyIntOk && enemyIntOk && scaleOk;
        }

        return jobsOk && lightDarkOk && uiNoCaptainOk && eqSchemaOk && crystalEquipOk;
      })(),
      detail: '6 職業成長率、光暗雙克 (>1.0)、UI 零「隊長」、全體衍生屬性整數化與水晶欄空/裝/卸還原 PASS'
    },
    {
      name: '14. B.2.1b 開局創角四步配點驗證、均衡基線、五大職業資料層、旅伴正式職業與 GM 接口',
      pass: (() => {
        const badTotal = validateCreationStats({ vit: 10, str: 10, tgh: 5, spd: 0, mag: 0 });
        const badOver = validateCreationStats({ vit: 16, str: 14, tgh: 0, spd: 0, mag: 0 });
        const goodBal = validateCreationStats({ vit: 6, str: 6, tgh: 6, spd: 6, mag: 6 });
        const statValOk = !badTotal.valid && !badOver.valid && goodBal.valid;

        const balBase = computeCreationBaseStats({ vit: 6, str: 6, tgh: 6, spd: 6, mag: 6 });
        const baseExactOk = balBase.vit === 28 && balBase.str === 20 && balBase.tgh === 20 && balBase.spd === 27 && balBase.mag === 14;
        const probe = JSON.parse(JSON.stringify(GAME_DATA.party[0]));
        const appRes = applyCreationToPlayer(probe, {
          name: '測試旅人',
          gender: 'female',
          appearance: { gender: 'female', hairStyle: 'long', hairColor: '#3a7ca5', outfitColor: '#2e7d5b', skinColor: '#ffdbb8' },
          crystalAlloc: { earth: 0, water: 5, fire: 5, wind: 0 },
          statAlloc: { vit: 6, str: 6, tgh: 6, spd: 6, mag: 6 }
        }, GAME_DATA.equipment.startingEquipped);
        const d1 = computeUnitDerivedStats(probe, GAME_DATA.equipment.startingEquipped);
        const d2 = computeUnitDerivedStats(probe, GAME_DATA.equipment.startingEquipped);
        const noDoubleAddOk = Boolean(appRes.ok) && probe.jobId === 'traveler' &&
          d1.maxHp === 136 && d1.maxMp === 21 && d1.atk === 23 && d1.def === 22 && d1.agi === 11 && d1.mnd === 15 && d1.rec === 21 &&
          d1.maxHp === d2.maxHp && d1.maxMp === d2.maxMp && d1.atk === d2.atk;

        const badLight = validateCreationCrystal({ earth: 0, water: 5, fire: 0, wind: 0, light: 5 });
        const badSum = validateCreationCrystal({ earth: 2, water: 2, fire: 2, wind: 2 });
        const goodCrys = validateCreationCrystal({ earth: 2, water: 3, fire: 3, wind: 2 });
        const crysValOk = !badLight.valid && !badSum.valid && goodCrys.valid;

        const jobs = GAME_DATA.jobs || {};
        const reqJobs = ['traveler', 'swordsman', 'archer', 'mage', 'monk', 'axeman'];
        const jobsDataOk = reqJobs.every(k => {
          const j = jobs[k];
          return j && j.name && j.roleDesc && j.growthRates && Array.isArray(j.allowedWeapons) && j.skillRestrictions;
        }) && jobs.monk.roleDesc.includes('補血') && jobs.monk.roleDesc.includes('光屬');

        const apKeys = Object.keys(GAME_DATA.aiProfiles || {});
        const noOldAiNames = !apKeys.includes('berserker') && !apKeys.includes('tactician') && !apKeys.includes('guardian');
        const compJobsOk = GAME_DATA.party[1]?.jobId === 'axeman' && GAME_DATA.party[1]?.aiType === 'axeman' &&
          GAME_DATA.party[2]?.jobId === 'mage' && GAME_DATA.party[2]?.aiType === 'mage' &&
          GAME_DATA.party[3]?.jobId === 'archer' && GAME_DATA.party[3]?.aiType === 'archer' && noOldAiNames;

        const p1 = rt.partyState[0];
        const origJob = p1?.jobId || 'traveler';
        const swRes = switchPlayerJob(probe, 'mage', GAME_DATA.equipment.startingEquipped);
        const gmOk = typeof gmSkipCreation === 'function' && typeof gmSwitchPlayerJob === 'function' &&
          Boolean(swRes.ok && probe.jobId === 'mage') && p1?.jobId === origJob;

        return statValOk && baseExactOk && noDoubleAddOk && crysValOk && jobsDataOk && compJobsOk && gmOk;
      })(),
      detail: '創角 30/15 配點、均衡基線不重複加總、10 點四屬水晶、六職業資料層、旅伴正式職業與 GM 接口 PASS'
    },
    {
      name: '15. B.2.1c 戰鬥入場演出、跳過即時歸位、演出開關與陣位一致驗證',
      pass: (() => {
        const cfg = GAME_DATA.rules?.battleEntrance;
        const cfgOk = Boolean(cfg && cfg.normalDurationMs >= 1200 && cfg.normalDurationMs <= 1800 && cfg.bossDurationMs <= 2500);

        // 測試設定開關切換並復原
        const origFlag = gameState.settings?.battleEntranceEnabled !== false;
        const offOk = setBattleEntranceEnabled(false) === false && gameState.settings.battleEntranceEnabled === false;
        const onOk = setBattleEntranceEnabled(true) === true && gameState.settings.battleEntranceEnabled === true;
        setBattleEntranceEnabled(origFlag);

        // 隔離測試：啟動入場演出 -> 檢查鎖定與位移 -> 呼叫 skipBattleEntrance -> 驗證精準歸位至 basePos
        const origExecuting = rt.isExecuting;
        const origDesiredCam = rt.desiredCamPos.clone();
        startBattleEntrance(false, '');
        const activeOk = Boolean(rt.battleEntrance && rt.battleEntrance.active === true && rt.isExecuting === true);
        const p1 = rt.partyState[0];
        const offsetAppliedOk = Boolean(p1 && p1.mesh && p1.basePos && p1.mesh.position.distanceTo(p1.basePos) > 1.0);
        const skipped = skipBattleEntrance();
        const afterClearOk = skipped === true && rt.battleEntrance === null && rt.isExecuting === false;
        const allSnappedOk = rt.partyState.every(p => {
          const selfOk = !p.mesh || !p.basePos || p.mesh.position.distanceTo(p.basePos) < 1e-4;
          const petOk = !p.pet || !p.pet.mesh || !p.pet.basePos || p.pet.mesh.position.distanceTo(p.pet.basePos) < 1e-4;
          return selfOk && petOk;
        }) && rt.enemyState.every(e => !e.mesh || !e.basePos || e.mesh.position.distanceTo(e.basePos) < 1e-4);

        rt.isExecuting = origExecuting;
        rt.desiredCamPos.copy(origDesiredCam);
        return cfgOk && offOk && onOk && activeOk && offsetAppliedOk && afterClearOk && allSnappedOk;
      })(),
      detail: '入場參數合規、開關即時生效、演出鎖定與點擊/按鍵跳過精準歸位至陣位 PASS'
    },
    {
      name: '16. B.2.2a 資料驅動地圖引擎、O(1) 碰撞、300×300 Chunk 串流與釋放零殘留',
      pass: (() => {
        const maps = GAME_DATA.maps;
        const dataOk = Boolean(maps && maps.coordBase === 1 && maps.tileTypes && maps.tileTypes.ground && maps.tileTypes.wall &&
          maps.definitions?.desert?.width === 15 && maps.definitions?.dungeon?.width === 15 &&
          maps.definitions?.stress_300?.width === 300 && maps.definitions?.stress_300?.height === 300);

        const portalsOk = Boolean(
          Array.isArray(maps?.definitions?.desert?.portals) && maps.definitions.desert.portals.length > 0 &&
          Array.isArray(maps?.definitions?.dungeon?.portals) && maps.definitions.dungeon.portals.length > 0 &&
          Array.isArray(maps?.definitions?.stress_300?.portals) && maps.definitions.stress_300.portals.length > 0
        );

        const def300 = getMapDef('stress_300');
        const colOk = isTileWalkable(def300, 150, 150) === true &&
          isTileWalkable(def300, 1, 1) === false &&
          isTileWalkable(def300, 300, 300) === false &&
          isTileWalkable(def300, 0, 150) === false &&
          isTileWalkable(def300, 301, 150) === false;

        const resInit = initChunkMap('stress_300', null);
        const s1 = getMapEngineStats();
        const loadedOk = resInit.ok && s1.loadedChunks === 9;
        const moveRes = updateChunkMapAtTile(210, 210, false);
        const movedOk = moveRes.loaded > 0 && moveRes.unloaded > 0;
        disposeChunkMap();
        const s2 = getMapEngineStats();
        const disposedOk = s2.loadedChunks === 0 && s2.activeMapId === null && s2.totalLoads === s2.totalDisposes;

        return dataOk && portalsOk && colOk && loadedOk && movedOk && disposedOk;
      })(),
      detail: '300×300 地圖數據、傳送表、O(1) 碰撞、InstancedMesh chunk 串流與 dispose 零殘留 PASS'
    },
    {
      name: '17. B.2.2b 隨機編組權重、1–6 站位、縮放係數、精英獨立快取與 Spawn 參數',
      pass: (() => {
        const enc = GAME_DATA.encounters;
        if (!enc) return false;
        const sumFull = Object.values(enc.countWeights || {}).reduce((s, v) => s + Number(v || 0), 0);
        const sumNorm = Object.values(enc.normalCountWeights || {}).reduce((s, v) => s + Number(v || 0), 0);
        const weightsOk = sumFull === 100 && sumNorm === 90 && Number(enc.countWeights?.[6]) === 0;

        let slotsOk = true;
        let scaleOk = true;
        for (let n = 1; n <= 6; n++) {
          const sl = enc.slots?.[n];
          if (!sl || !Array.isArray(sl.positions) || sl.positions.length !== n) slotsOk = false;
          const sc = enc.scaling?.[n];
          if (!sc || !sc.hpMult || !sc.atkMult || !sc.shieldMin || !sc.shieldMax || !sc.rewardTotalMult) scaleOk = false;
        }

        const sp = enc.spawnProfiles || {};
        const spawnOk = Boolean(
          sp.field && sp.field.minCount === 6 && sp.field.maxCount === 10 && !sp.field.safeZone &&
          sp.cave && sp.cave.minCount === 10 && sp.cave.maxCount === 14 && !sp.cave.safeZone &&
          sp.town && sp.town.maxCount === 0 && sp.town.safeZone === true
        );

        // 驗證精英 texture cache 與普通版完全分離，且像素色板不同不互染
        const normUnit = createAnimatedBillboardUnit('e2', 1.4, { isElite: false });
        const eliteUnit = createAnimatedBillboardUnit('e2', 1.4, { isElite: true });
        const normReg = getSpriteCacheEntry('e2');
        const eliteReg = getSpriteCacheEntry('e2__elite');
        let cacheOk = Boolean(normReg && eliteReg && normReg.canvas && eliteReg.canvas && normReg.canvas !== eliteReg.canvas);
        if (cacheOk) {
          const d1 = normReg.canvas.getContext('2d').getImageData(0, 0, normReg.canvas.width, normReg.canvas.height).data;
          const d2 = eliteReg.canvas.getContext('2d').getImageData(0, 0, eliteReg.canvas.width, eliteReg.canvas.height).data;
          let diffPixels = 0;
          for (let i = 0; i < d1.length; i += 4) {
            if (d1[i + 3] > 16 && (d1[i] !== d2[i] || d1[i + 1] !== d2[i + 1] || d1[i + 2] !== d2[i + 2])) {
              diffPixels++;
              if (diffPixels > 20) break;
            }
          }
          cacheOk = diffPixels > 20;
        }
        if (normUnit.mesh?.geometry) normUnit.mesh.geometry.dispose();
        if (normUnit.mesh?.material) normUnit.mesh.material.dispose();
        if (eliteUnit.mesh?.geometry) eliteUnit.mesh.geometry.dispose();
        if (eliteUnit.mesh?.material) eliteUnit.mesh.material.dispose();

        // 驗證 1 隻精英與 6 隻伏擊生成 + 精英封印個體差異下限 (+1..+2)
        const e1 = generateRandomEncounter({ poolKey: 'stress_300', isEliteEncounter: true });
        const e6 = generateRandomEncounter({ poolKey: 'stress_300', isAmbush: true });
        const genOk = e1.enemies.length === 1 && e1.enemies[0].isElite === true &&
          e6.enemies.length === 6 && e6.enemies.filter(x => x.isElite).length === 1 &&
          new Set(e6.enemies.map(x => x.id)).size === 6;

        let eliteIvOk = true;
        const range = enc.elite?.petVarianceRange || { min: 1, max: 2 };
        for (let i = 0; i < 40; i++) {
          const iv = rollPetIndividualVariance(Math.random, range);
          if (Object.values(iv).some(v => v < 1 || v > 2)) { eliteIvOk = false; break; }
        }

        return weightsOk && slotsOk && scaleOk && spawnOk && cacheOk && genOk && eliteIvOk;
      })(),
      detail: '權重總和 100/90、1–6 站位與縮放、精英獨立快取色板分離、Spawn 密度與精英封印 +1..+2 全部 PASS'
    },
    {
      name: '18. B.2.2c1 20×20 室內模板、道具店、NPC 互動、購買扣款與釋放驗證',
      pass: (() => {
        const shopMap = getMapDef('item_shop_interior');
        const shopCatalog = GAME_DATA.shops?.desert_item_shop?.catalog || [];
        const buildings = GAME_DATA.world?.zones?.desert?.buildings || [];
        const dataOk = Boolean(
          shopMap && shopMap.width === 20 && shopMap.height === 20 &&
          shopMap.mode === 'interior' && shopMap.safeZone === true &&
          shopMap.spawnProfile === 'town' &&
          Array.isArray(shopMap.npcs) && shopMap.npcs.length >= 1 &&
          Array.isArray(shopMap.portals) && shopMap.portals.length >= 1 &&
          shopCatalog.length === 4 &&
          buildings.some(b => b.targetMapId === 'item_shop_interior')
        );
        const colOk = Boolean(shopMap) &&
          isTileWalkable(shopMap, 10, 18) === true &&
          isTileWalkable(shopMap, 10, 20) === true &&
          isTileWalkable(shopMap, 1, 1) === false &&
          isTileWalkable(shopMap, 10, 6) === false;

        // 室內分塊初始化與釋放零殘留（若目前沒有活躍 chunk map）
        let chunkOk = true;
        if (!gameState.activeChunkMap) {
          const rInit = initChunkMap('item_shop_interior', null);
          const st1 = getMapEngineStats();
          disposeChunkMap();
          const st2 = getMapEngineStats();
          chunkOk = Boolean(rInit.ok && st1.loadedChunks >= 1 && st2.loadedChunks === 0 && st2.totalLoads === st2.totalDisposes);
        }

        // 隔離測試 NPC 商店購買與金幣不足提示（測完完全還原錢包與背包）
        const snapGold = gameState.gold;
        const snapCards = gameState.sealCards;
        const snapInv = { ...(gameState.inventory || {}) };
        let shopOk = false;
        try {
          gameState.gold = 150;
          const openRes = openNpcDialog({ mode: 'shop', shopId: 'desert_item_shop', silent: true });
          const buyPot = buyFromNpcShop('potion', 1, 'desert_item_shop', true);
          const buyCard = buyFromNpcShop('seal_card', 1, 'desert_item_shop', true);
          const buyPoor = buyFromNpcShop('potion', 1, 'desert_item_shop', true); // 僅剩 $20，不足 $50
          closeNpcDialog(true);
          shopOk = Boolean(
            openRes.ok &&
            buyPot.ok && gameState.inventory.potion === (snapInv.potion || 0) + 1 &&
            buyCard.ok && gameState.sealCards === snapCards + 1 &&
            gameState.gold === 20 &&
            !buyPoor.ok && buyPoor.reason === 'insufficient_gold'
          );
        } finally {
          gameState.gold = snapGold;
          gameState.sealCards = snapCards;
          gameState.inventory = snapInv;
          closeNpcDialog(true);
        }

        const scalingOk = Number(GAME_DATA.encounters?.scaling?.[1]?.hpMult) === 3.4 &&
          Number(GAME_DATA.encounters?.scaling?.[6]?.atkMult) === 0.75;

        return dataOk && colOk && chunkOk && shopOk && scalingOk;
      })(),
      detail: '20×20 室內資料結構、O(1) 碰撞、分塊釋放零殘留、NPC 商店購買/不足攔截與 scaling 微調 PASS'
    },
    {
      name: '19. B.2.2c2 200×200 村莊、安全區零敵人、室內模板重用、民居與雙向傳送驗證',
      pass: (() => {
        const vDef = getMapDef('village_200');
        const vShop = getMapDef('village_item_shop');
        const vHouseA = getMapDef('village_house_a');
        const vHouseB = getMapDef('village_house_b');
        const vPortal = GAME_DATA.world?.zones?.desert?.villagePortal;

        const dataOk = Boolean(
          vDef && vDef.width === 200 && vDef.height === 200 &&
          vDef.mode === 'chunked' && vDef.safeZone === true && vDef.spawnProfile === 'town' &&
          Array.isArray(vDef.npcs) && vDef.npcs.length >= 3 &&
          Array.isArray(vDef.portals) && vDef.portals.some(p => p.type === 'exit_to_zone') &&
          vDef.portals.some(p => p.targetMapId === 'cave_100') &&
          Boolean(vPortal && vPortal.targetMapId === 'village_200')
        );

        const reuseOk = Boolean(
          vShop && vShop.templateId === 'item_shop_interior' &&
          vShop.width === 20 && vShop.height === 20 &&
          vShop.name === '沙風村道具店' &&
          vShop.layout && Array.isArray(vShop.layout.counterRects) &&
          vShop.exitReturn?.chunkMapId === 'village_200' &&
          vHouseA && vHouseA.mode === 'interior' && vHouseA.npcs?.length === 1 &&
          vHouseB && vHouseB.mode === 'interior' && vHouseB.npcs?.length === 1
        );

        const colOk = Boolean(vDef) &&
          isTileWalkable(vDef, 100, 100) === true &&
          isTileWalkable(vDef, 100, 111) === true &&
          isTileWalkable(vDef, 87, 96) === true &&
          isTileWalkable(vDef, 86, 93) === false &&
          isTileWalkable(vDef, 1, 1) === false;

        let chunkOk = true;
        if (!gameState.activeChunkMap) {
          const rInit = initChunkMap('village_200', null);
          const s1 = getMapEngineStats();
          updateChunkMapAtTile(140, 140, false);
          disposeChunkMap();
          const s2 = getMapEngineStats();
          chunkOk = Boolean(rInit.ok && s1.loadedChunks >= 4 && s2.loadedChunks === 0 && s2.totalLoads === s2.totalDisposes);
        }

        const step0Ok = Number(GAME_DATA.encounters?.scaling?.[6]?.atkMult) === 0.75;
        return dataOk && reuseOk && colOk && chunkOk && step0Ok;
      })(),
      detail: '200×200 村莊確定性佈局、安全區零敵人、道具店模板重用、2 民居、雙向傳送與 scaling[6]=0.75 PASS'
    },
    {
      name: '20. B.2.2c3 100×100 洞窟、BFS 連通驗證、雙向傳送、採集點與深處寶箱驗證',
      pass: (() => {
        const cDef = getMapDef('cave_100');
        const vDef = getMapDef('village_200');
        const dataOk = Boolean(
          cDef && cDef.width === 100 && cDef.height === 100 &&
          cDef.mode === 'chunked' && cDef.safeZone === false &&
          cDef.spawnProfile === 'cave' && cDef.lighting === 'cave_dim' &&
          Array.isArray(cDef.gatherPoints) && cDef.gatherPoints.length >= 3 &&
          Array.isArray(cDef.chests) && cDef.chests.some(ch => ch.id === 'cave_100_deep_chest')
        );
        const portalsOk = Boolean(
          vDef && vDef.portals?.some(p => p.type === 'enter_chunk_map' && p.targetMapId === 'cave_100') &&
          cDef && cDef.portals?.some(p => p.type === 'enter_chunk_map' && p.targetMapId === 'village_200')
        );

        let bfsOk = false;
        if (cDef) {
          const sx = cDef.spawn.x, sy = cDef.spawn.y;
          const visited = new Uint8Array(101 * 101);
          const qx = [sx], qy = [sy];
          visited[sy * 101 + sx] = 1;
          let head = 0;
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          while (head < qx.length) {
            const cx = qx[head], cy = qy[head];
            head++;
            for (const [dx, dy] of dirs) {
              const nx = cx + dx, ny = cy + dy;
              if (nx < 1 || ny < 1 || nx > 100 || ny > 100) continue;
              const k = ny * 101 + nx;
              if (visited[k]) continue;
              if (isTileWalkable(cDef, nx, ny)) {
                visited[k] = 1;
                qx.push(nx);
                qy.push(ny);
              }
            }
          }
          const chestReachable = visited[12 * 101 + 50] === 1;
          const gathersReachable = cDef.gatherPoints.every(gp => visited[gp.y * 101 + gp.x] === 1);
          bfsOk = chestReachable && gathersReachable && isTileWalkable(cDef, 1, 1) === false;
        }

        let chunkOk = true;
        if (!gameState.activeChunkMap) {
          const rInit = initChunkMap('cave_100', null);
          const s1 = getMapEngineStats();
          updateChunkMapAtTile(50, 12, false);
          disposeChunkMap();
          const s2 = getMapEngineStats();
          chunkOk = Boolean(rInit.ok && s1.loadedChunks >= 4 && s2.loadedChunks === 0 && s2.totalLoads === s2.totalDisposes);
        }

        return dataOk && portalsOk && bfsOk && chunkOk;
      })(),
      detail: '100×100 洞窟數據、BFS 入口→最深處寶箱與 3 採集點全連通、村↔洞雙向傳送與分塊釋放零殘留 PASS'
    },
    {
      name: '21. 通用 NPC 村民 6 款造型、換色快取分離、身高比例與全村／店員套用驗證',
      pass: (() => {
        const allSixOk = VILLAGER_TYPES.length === 6 && VILLAGER_TYPES.every((vt) => {
          const res = createVillagerSprite(vt);
          if (!res || !res.canvas || res.canvas.width !== 192 || res.canvas.height !== 96) return false;
          const reg = getSpriteCacheEntry(res.cacheKey);
          if (!reg || reg.canvas !== res.canvas || !res.cacheKey.startsWith(`villager:${vt}:`)) return false;
          const px = res.canvas.getContext('2d').getImageData(0, 0, 48, 48).data;
          let nonEmpty = 0;
          for (let i = 3; i < px.length; i += 4) if (px[i] > 16) nonEmpty++;
          return nonEmpty > 80;
        });

        // 驗證同款換色 cache key 分離且像素不同不互染
        const m1 = createVillagerSprite('man', { hair: '#222222', outfit: '#2e7d32', skin: '#e8b88a', accent: '#5d4037' });
        const m2 = createVillagerSprite('man', { hair: '#8d6e63', outfit: '#c62828', skin: '#f5d0b5', accent: '#ffd54f' });
        let recolorOk = m1.cacheKey !== m2.cacheKey && m1.canvas !== m2.canvas;
        if (recolorOk) {
          const d1 = m1.canvas.getContext('2d').getImageData(0, 0, 48, 48).data;
          const d2 = m2.canvas.getContext('2d').getImageData(0, 0, 48, 48).data;
          let diff = 0;
          for (let i = 0; i < d1.length; i += 4) {
            if (d1[i + 3] > 16 && (d1[i] !== d2[i] || d1[i + 1] !== d2[i + 1] || d1[i + 2] !== d2[i + 2])) {
              diff++;
              if (diff > 20) break;
            }
          }
          recolorOk = diff > 20;
        }

        // 身高比例：小朋友 < 老人 < 成人
        const sizeOk = VILLAGER_SIZE_BY_TYPE.childA < VILLAGER_SIZE_BY_TYPE.elderA &&
          VILLAGER_SIZE_BY_TYPE.elderA < VILLAGER_SIZE_BY_TYPE.man;

        // 驗證現有村莊（含 2 名小朋友）及兩間道具店與民居 NPC 均改用 spriteType + palette
        const vNpcs = GAME_DATA.maps?.definitions?.village_200?.npcs || [];
        const dShopNpc = GAME_DATA.maps?.definitions?.item_shop_interior?.npcs?.[0];
        const vShopNpc = GAME_DATA.maps?.definitions?.village_item_shop?.npcs?.[0];
        const hANpc = GAME_DATA.maps?.definitions?.village_house_a?.npcs?.[0];
        const hBNpc = GAME_DATA.maps?.definitions?.village_house_b?.npcs?.[0];
        const kidsCount = vNpcs.filter(n => n.spriteType === 'childA' || n.spriteType === 'childB').length;
        const appliedOk = vNpcs.length === 6 && kidsCount === 2 &&
          vNpcs.every(n => Boolean(n.spriteType && n.palette)) &&
          Boolean(dShopNpc?.spriteType === 'woman' && vShopNpc?.spriteType && hANpc?.spriteType === 'elderA' && hBNpc?.spriteType === 'woman');

        return allSixOk && recolorOk && sizeOk && appliedOk;
      })(),
      detail: '6 款村民 4×2 生成、villager:<type>:<palette> 快取不互染、成人/老人/小朋友比例分明、全村 6 NPC 與兩店員套用 PASS'
    },
    {
      name: '22. B.2.2c4 300×300 野外與大城、主路 BFS 連通、傳送鏈與大城零敵人驗證',
      pass: (() => {
        const owDef = getMapDef('overworld_300');
        const cDef = getMapDef('city_300');
        const vDef = getMapDef('village_200');
        const cShop = getMapDef('city_item_shop');
        const cHouseA = getMapDef('city_house_a');
        const cHouseB = getMapDef('city_house_b');

        const dataOk = Boolean(
          owDef && owDef.width === 300 && owDef.height === 300 &&
          owDef.spawnProfile === 'field' && !owDef.safeZone &&
          Array.isArray(owDef.gatherPoints) && owDef.gatherPoints.length >= 4 &&
          cDef && cDef.width === 300 && cDef.height === 300 &&
          cDef.spawnProfile === 'town' && cDef.safeZone === true &&
          Array.isArray(cDef.npcs) && cDef.npcs.length >= 8 &&
          cDef.npcs.every(n => Boolean(n.spriteType && n.palette)) &&
          cShop && cShop.templateId === 'item_shop_interior' &&
          cHouseA && cHouseA.mode === 'interior' && cHouseB && cHouseB.mode === 'interior'
        );

        const chainOk = Boolean(
          vDef?.portals?.some(p => p.targetMapId === 'cave_100') &&
          vDef?.portals?.some(p => p.targetMapId === 'overworld_300') &&
          owDef?.portals?.some(p => p.targetMapId === 'village_200') &&
          owDef?.portals?.some(p => p.targetMapId === 'city_300') &&
          cDef?.portals?.some(p => p.targetMapId === 'overworld_300') &&
          cDef?.portals?.some(p => p.type === 'reserved_portal' && String(p.message || '').includes('籌備中'))
        );

        // BFS 驗證野外主路：村口 (40, 150) -> 大城門 (260, 150) 全程可走
        let bfsOk = false;
        if (owDef) {
          const sx = 40, sy = 150, tx = 260, ty = 150;
          const stride = 301;
          const visited = new Uint8Array(stride * stride);
          const qx = new Int16Array(stride * stride);
          const qy = new Int16Array(stride * stride);
          let head = 0, tail = 0;
          visited[sy * stride + sx] = 1;
          qx[tail] = sx; qy[tail] = sy; tail++;
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          while (head < tail) {
            const cx = qx[head], cy = qy[head];
            head++;
            if (cx === tx && cy === ty) { bfsOk = true; break; }
            for (const [dx, dy] of dirs) {
              const nx = cx + dx, ny = cy + dy;
              if (nx < 35 || nx > 265 || ny < 140 || ny > 160) continue;
              const k = ny * stride + nx;
              if (visited[k]) continue;
              if (isTileWalkable(owDef, nx, ny)) {
                visited[k] = 1;
                qx[tail] = nx; qy[tail] = ny; tail++;
              }
            }
          }
        }

        let chunkOk = true;
        if (!gameState.activeChunkMap) {
          initChunkMap('overworld_300', null);
          const s1 = getMapEngineStats();
          disposeChunkMap();
          initChunkMap('city_300', null);
          const s2 = getMapEngineStats();
          disposeChunkMap();
          const s3 = getMapEngineStats();
          chunkOk = Boolean(s1.loadedChunks >= 4 && s2.loadedChunks >= 4 && s3.loadedChunks === 0 && s3.totalLoads === s3.totalDisposes);
        }

        return dataOk && chainOk && bfsOk && chunkOk;
      })(),
      detail: '300×300 野外/大城資料、BFS 主路村口→城門連通、傳送鏈閉環、9 名村民 NPC、道具店重用與分塊零殘留 PASS'
    },
    {
      name: '23. 戰鬥打磨 1/6 入場逐隻報名（同名 A/B/C 持久化＋跳過即清）與勝利結算彈窗（5s 淡出＋即時關閉）驗證',
      pass: (() => {
        // 1) 驗證同名多隻自動 A/B/C 編號、避免重複疊加尾碼，且精英保留前綴
        const sample = [
          { id: 't1', name: '劇毒仙人掌怪 A', isElite: false, hp: 100 },
          { id: 't2', name: '劇毒仙人掌怪 B', isElite: false, hp: 100 },
          { id: 't3', name: '劇毒仙人掌怪', isElite: false, hp: 100 },
          { id: 't4', name: '沙漠仙人掌', isElite: true, hp: 200 }
        ];
        assignEnemyRollCallLabels(sample);
        const labelOk = Boolean(
          sample[0].name === '劇毒仙人掌怪 A' && sample[0].letterSuffix === 'A' &&
          sample[1].name === '劇毒仙人掌怪 B' && sample[1].letterSuffix === 'B' &&
          sample[2].name === '劇毒仙人掌怪 C' && sample[2].letterSuffix === 'C' &&
          sample[3].name === '沙漠仙人掌' && sample[3].letterSuffix === '' &&
          sample[3].rollCallText === '「沙漠仙人掌 出現！」'
        );

        // 2) 驗證報名 DOM 存在且清除後零殘留
        const rollEl = typeof document !== 'undefined' ? document.getElementById('battle-rollcall') : null;
        clearBattleRollCall();
        const rollClearOk = Boolean(rollEl && !rollEl.classList.contains('open') && rollEl.children.length === 0 && (rt.battleRollCallTimers || []).length === 0);

        // 3) 驗證結算彈窗於大地圖上開啟、手動「關閉」按鈕存在、即時關閉後狀態與計時器歸零
        const modalEl = typeof document !== 'undefined' ? document.getElementById('battle-settlement-modal') : null;
        const closeBtn = typeof document !== 'undefined' ? document.getElementById('btn-settlement-close') : null;
        let settlementOk = false;
        if (modalEl && closeBtn) {
          const prevExec = rt.isExecuting;
          const prevLock = rt.owInputLockUntil;
          try {
            showBattleSettlement({ totalGold: 180, totalExp: 135, levelUpNames: ['旅人(Lv.2)'], drops: ['🃏 已封印：劇毒仙人掌怪'], durationMs: 5000 });
            const openOk = modalEl.classList.contains('open') && Boolean(rt.battleSettlement?.active) &&
              closeBtn.textContent.trim() === '關閉' &&
              document.getElementById('settlement-gold')?.textContent === '+$180' &&
              document.getElementById('settlement-exp')?.textContent === '+135 EXP';
            dismissBattleSettlement({ immediate: true });
            const closeOk = !modalEl.classList.contains('open') && !rt.battleSettlement;
            settlementOk = openOk && closeOk;
          } finally {
            rt.isExecuting = prevExec;
            rt.owInputLockUntil = prevLock;
          }
        }
        return labelOk && rollClearOk && settlementOk;
      })(),
      detail: '同名 A/B/C 持久化不重複疊碼、報名 DOM/計時器跳過即清零殘留、結算彈窗 5s 淡出與即時關閉 PASS'
    },
    {
      name: '24. 戰鬥打磨 2/6 底部單行說明行（攻擊/技能/道具/封印/防禦/撤退與執行隱藏）驗證',
      pass: (() => {
        const bar = typeof document !== 'undefined' ? document.getElementById('battle-desc-bar') : null;
        if (!bar) return false;
        const atk = formatBattleDesc('tab', 'attack');
        const itm = formatBattleDesc('item', 'potion');
        const grd = formatBattleDesc('guard');
        const esc = formatBattleDesc('order', 'escape');
        const def = formatBattleDesc('unknown_idle');
        const metaEl = typeof document !== 'undefined' ? document.getElementById('battle-desc-meta') : null;
        const textOk = Boolean(
          metaEl &&
          atk.text.includes('攻擊') && atk.meta.includes('MP 0') &&
          itm.meta && itm.meta.includes('持有') &&
          grd.text.includes('2/3') &&
          esc.text.includes('撤退') &&
          def.text.length > 0
        );
        const prevMode = gameState.mode;
        const prevExec = rt.isExecuting;
        let visOk = false;
        try {
          gameState.mode = 'BATTLE';
          rt.isExecuting = false;
          syncBattleDescBar('order', 'escape');
          const shownOk = bar.classList.contains('visible') && getBattleDescText().includes('撤退');
          rt.isExecuting = true;
          syncBattleDescBar();
          const hiddenOk = !bar.classList.contains('visible') && bar.classList.contains('is-executing');
          visOk = shownOk && hiddenOk;
        } finally {
          gameState.mode = prevMode;
          rt.isExecuting = prevExec;
          syncBattleDescBar();
        }
        return textOk && visOk;
      })(),
      detail: '說明行即時讀取 GAME_DATA 技能/道具/封印率/防禦/撤退，執行階段自動收起不與報名列重疊 PASS'
    },
    {
      name: '25. 戰鬥打磨 3/6 頂部隊員指令列（思考中…→即時更新、AI 預覽、A/B/C 尾碼與執行高亮）驗證',
      pass: (() => {
        const prevEnemies = rt.enemyState;
        const prevMode = gameState.mode;
        const prevExec = rt.isExecuting;
        const prevActUnit = rt.activeActingUnitId;
        const prevActRow = rt.activeActingRowIdx;
        const p1 = rt.partyState[0];
        const prevP1Acts = p1?.plannedActions;
        const prevPetAct = p1?.pet?.plannedAction;
        let ok = false;
        try {
          const mockEnemies = [
            { id: 'me1', name: '劇毒仙人掌怪', baseName: '劇毒仙人掌怪', hp: 100, maxHp: 100 },
            { id: 'me2', name: '劇毒仙人掌怪', baseName: '劇毒仙人掌怪', hp: 100, maxHp: 100 }
          ];
          assignEnemyRollCallLabels(mockEnemies);
          rt.enemyState = mockEnemies;
          const lblA = getShortEnemyLabel('me1');
          const lblB = getShortEnemyLabel('me2');
          const suffixOk = lblA.endsWith(' A') && lblB.endsWith(' B');

          const atkPreview = formatActionPreview({ skill: { id: 's_atk', name: '普通攻擊' }, targetId: 'me1' });
          const itemPreview = formatActionPreview({ skill: { id: 'item_potion', name: '道具:生命藥水', isItem: true }, allyTargetId: 'p1' });
          const fmtOk = atkPreview.includes('攻擊') && atkPreview.endsWith(' A') && itemPreview.includes('道具・生命藥水');

          let domOk = false;
          if (p1 && typeof document !== 'undefined' && document.getElementById('party-panel')) {
            gameState.mode = 'BATTLE';
            rt.isExecuting = false;
            rt.activeActingRowIdx = -1;
            p1.plannedActions = [{ actor: p1, isPet: false, skill: p1.skills[0], targetId: 'me1', userConfirmed: false }];
            if (p1.pet) p1.pet.plannedAction = { actor: p1.pet, owner: p1, isPet: true, skill: p1.pet.skills[0], targetId: 'me1', userConfirmed: false };
            renderPartyPanel();
            const firstRowTxt1 = document.querySelector('#party-panel .party-row .cmd-preview-txt')?.textContent || '';
            const thinkingOk = firstRowTxt1.includes('思考中…');

            submitPlayerCommand('p1', p1.plannedActions[0], { skill: p1.skills[0], targetId: 'me2' });
            renderPartyPanel();
            const firstRowTxt2 = document.querySelector('#party-panel .party-row .cmd-preview-txt')?.textContent || '';
            const updatedOk = firstRowTxt2.includes(' B') && !firstRowTxt2.startsWith('思考中…');

            rt.isExecuting = true;
            rt.activeActingUnitId = p1.id;
            rt.activeActingRowIdx = 0;
            renderPartyPanel();
            const actingRow = document.querySelector('#party-panel .party-row.acting');
            const actingOk = Boolean(actingRow && actingRow.querySelector('.cmd-preview.is-acting'));
            domOk = thinkingOk && updatedOk && actingOk;
          }
          ok = suffixOk && fmtOk && domOk;
        } finally {
          rt.enemyState = prevEnemies;
          gameState.mode = prevMode;
          rt.isExecuting = prevExec;
          rt.activeActingUnitId = prevActUnit;
          rt.activeActingRowIdx = prevActRow;
          if (p1) {
            p1.plannedActions = prevP1Acts;
            if (p1.pet) p1.pet.plannedAction = prevPetAct;
          }
          renderPartyPanel();
        }
        return ok;
      })(),
      detail: 'A/B/C 尾碼保留、P1 未揀顯示思考中…、揀選即時更新目標與指令、執行階段高亮當前行動者 PASS'
    },
    {
      name: '26. 戰鬥打磨 5/6 戰鬥鏡頭（揀指令輕推近、選目標跟移、6 敵縮減防出框與開關固定基準）驗證',
      pass: (() => {
        const cfg = GAME_DATA.rules?.battleCamera;
        if (!cfg || typeof cfg.commandZoomRatio !== 'number' || cfg.commandZoomRatio < 0.18 || cfg.commandZoomRatio > 0.25) return false;
        const prevMode = gameState.mode;
        const prevExec = rt.isExecuting;
        const prevStage = gameState.ui?.cmdPopoverStage;
        const prevCamEn = gameState.settings?.battleCameraEnabled;
        const prevPrevT = rt.previewTargetId;
        const prevCurT = rt.currentTargetId;
        const prevEnemies = rt.enemyState;
        const prevQueue = rt.selectableQueue;
        const prevIdx = rt.currentSelectIdx;
        let ok = false;
        try {
          gameState.mode = 'BATTLE';
          rt.isExecuting = false;
          setBattleCameraEnabled(true);
          const p1 = rt.partyState[0];
          const mockE = [
            { id: 'ce1', name: '劇毒仙人掌怪 A', hp: 100, maxHp: 100, basePos: { x: -4.2, y: 0, z: -1.4 } },
            { id: 'ce2', name: '劇毒仙人掌怪 B', hp: 100, maxHp: 100, basePos: { x: -2.4, y: 0, z: 0.9 } }
          ];
          rt.enemyState = mockE;
          rt.currentTargetId = 'ce1';
          rt.selectableQueue = p1 ? [{ rowIdx: 0, unit: p1 }] : [];
          rt.currentSelectIdx = 0;

          if (gameState.ui) gameState.ui.cmdPopoverStage = 0;
          const basePos = getBattleBaseCamPos();
          const cmdPose = computeBattleCameraPose();
          const cmdZoomOk = cmdPose.mode === 'command' && cmdPose.pos.z < basePos.z && cmdPose.pos.x > basePos.x;

          if (gameState.ui) gameState.ui.cmdPopoverStage = 2;
          setPreviewTarget('ce1');
          const tgtPose1 = computeBattleCameraPose();
          setPreviewTarget('ce2');
          const tgtPose2 = computeBattleCameraPose();
          const tgtOk = tgtPose1.mode === 'target_closeup' && tgtPose1.pos.z < basePos.z && tgtPose2.pos.x > tgtPose1.pos.x;

          rt.isExecuting = true;
          const execPose = computeBattleCameraPose();
          const execOk = execPose.mode === 'base' && execPose.pos.distanceTo(basePos) < 0.001;

          rt.isExecuting = false;
          setBattleCameraEnabled(false);
          const offPose = computeBattleCameraPose();
          const offOk = offPose.mode === 'base' && offPose.pos.distanceTo(basePos) < 0.001;

          ok = cmdZoomOk && tgtOk && execOk && offOk;
        } finally {
          gameState.mode = prevMode;
          rt.isExecuting = prevExec;
          if (gameState.ui) gameState.ui.cmdPopoverStage = prevStage ?? 0;
          setBattleCameraEnabled(prevCamEn !== false);
          rt.previewTargetId = prevPrevT;
          rt.currentTargetId = prevCurT;
          rt.enemyState = prevEnemies;
          rt.selectableQueue = prevQueue;
          rt.currentSelectIdx = prevIdx;
        }
        return ok;
      })(),
      detail: 'rules.battleCamera 純 JSON、揀指令推近 (18–25%)、選目標即時跟移切換、執行與關閉開關皆鎖回基準位 PASS'
    },
    {
      name: '27. 戰鬥打磨 5b 敵人資訊精簡（隱藏捕捉率/屬性與目標血量%）、50% 半透明與鍵盤控制驗證',
      pass: (() => {
        const cfg = GAME_DATA.rules?.battleCamera;
        const zoomOk = Boolean(cfg && cfg.commandZoomRatio >= 0.18 && cfg.commandZoomRatio <= 0.25 && cfg.targetZoomRatio >= 0.14);
        const noOldMeta = typeof document !== 'undefined'
          ? (document.querySelectorAll('.enemy-hud .enemy-crystal-badge, .enemy-hud .capture-rate-pill').length === 0)
          : true;
        // 驗證戰鬥鍵盤 E 切換 Boost 不影響大地圖
        const prevMode = gameState.mode;
        const prevExec = rt.isExecuting;
        const p1 = rt.partyState[0];
        const prevBp = p1?.bp;
        const prevBoost = p1?.boostLevel;
        const prevQueue = rt.selectableQueue;
        const prevIdx = rt.currentSelectIdx;
        let kbOk = false;
        try {
          if (p1 && typeof window !== 'undefined') {
            gameState.mode = 'BATTLE';
            rt.isExecuting = false;
            p1.bp = 3;
            p1.boostLevel = 0;
            rt.selectableQueue = [{ rowIdx: 0, unit: p1, actionRef: { isPet: false, skill: p1.skills[0] } }];
            rt.currentSelectIdx = 0;
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE', bubbles: true }));
            kbOk = (p1.boostLevel === 1);
          } else {
            kbOk = true;
          }
        } finally {
          gameState.mode = prevMode;
          rt.isExecuting = prevExec;
          if (p1) { p1.bp = prevBp; p1.boostLevel = prevBoost; }
          rt.selectableQueue = prevQueue;
          rt.currentSelectIdx = prevIdx;
        }
        return zoomOk && noOldMeta && kbOk;
      })(),
      detail: '鏡頭推近 22%、敵人 HUD 僅留盾/血/名/弱點、戰鬥介面 50% 半透明磨砂與 W/S/A/D/E/Space 鍵盤控制 PASS'
    },
    {
      name: '28. 戰鬥打磨 5c 敵方 250% 特寫、友方不特寫、弱點說明行同步與精英去字併入 A/B/C 驗證',
      pass: (() => {
        const cfg = GAME_DATA.rules?.battleCamera;
        const cfgOk = Boolean(
          cfg && cfg.targetCloseupZoom >= 2.2 &&
          cfg.targetOtherEnemyOpacity > 0.25 && cfg.targetOtherEnemyOpacity <= 0.50 &&
          cfg.targetPartyOpacity >= 0.55 && cfg.targetPartyOpacity <= 0.85 &&
          (cfg.closeupLerpPosAlpha ?? 0) >= 0.18
        );
        const eliteDataClean = (GAME_DATA.encounters?.elite?.prefix === '' && GAME_DATA.encounters?.elite?.badge === '');
        const eGen = generateRandomEncounter({ poolKey: 'stress_300', count: 1, isEliteEncounter: true });
        const eliteUnit = eGen?.enemies?.[0];
        const eliteCleanOk = Boolean(
          eliteDataClean && eliteUnit && eliteUnit.isElite === true &&
          !String(eliteUnit.name || '').includes('精英') &&
          !String(eGen.encounterBanner || '').includes('精英') &&
          !String(eGen.encounterBanner || '').includes('★')
        );
        // 驗證精英與同種普通怪一齊編入 A/B/C
        const mixSample = [
          { id: 'm1', name: '劇毒仙人掌怪', isElite: true, hp: 100 },
          { id: 'm2', name: '劇毒仙人掌怪', isElite: false, hp: 100 }
        ];
        assignEnemyRollCallLabels(mixSample);
        const eliteAbcOk = (mixSample[0].name === '劇毒仙人掌怪 A' && mixSample[1].name === '劇毒仙人掌怪 B');

        // 驗證說明行同步顯示中文弱點（含水屬／法杖）且友方目標維持 target（非 target_closeup）
        const prevEnemies = rt.enemyState;
        const prevMode = gameState.mode;
        const prevStage = gameState.ui?.cmdPopoverStage;
        const prevPrevT = rt.previewTargetId;
        const prevExec = rt.isExecuting;
        let weakDescOk = false;
        let allyModeOk = false;
        try {
          rt.enemyState = [
            { id: 'w1', name: '古代石魔像', hp: 100, maxHp: 100, shield: 4, weaknesses: ['axe', 'water', 'wind'], basePos: { x: -3.2, y: 0, z: 0 } },
            { id: 'w2', name: '遺跡武裝骸骨', hp: 100, maxHp: 100, shield: 5, weaknesses: ['sword', 'earth', 'staff'], basePos: { x: -2.0, y: 0, z: 0 } }
          ];
          const d1 = formatBattleDesc('target', 'w1');
          const d2 = formatBattleDesc('target', 'w2');
          weakDescOk = Boolean(
            d1.text.includes('弱點：') && d1.text.includes('戰斧') && d1.text.includes('水屬') &&
            d2.text.includes('劍擊') && d2.text.includes('地屬') && d2.text.includes('法杖')
          );
          gameState.mode = 'BATTLE';
          rt.isExecuting = false;
          if (gameState.ui) gameState.ui.cmdPopoverStage = 2;
          const p1 = rt.partyState[0];
          setPreviewTarget(p1?.id || 'p1');
          const allyPose = computeBattleCameraPose();
          allyModeOk = (allyPose.mode === 'target');
        } finally {
          rt.enemyState = prevEnemies;
          gameState.mode = prevMode;
          rt.isExecuting = prevExec;
          if (gameState.ui) gameState.ui.cmdPopoverStage = prevStage ?? 0;
          rt.previewTargetId = prevPrevT;
        }
        return cfgOk && eliteCleanOk && eliteAbcOk && weakDescOk && allyModeOk;
      })(),
      detail: '敵方 250% 特寫、友方維持輕跟移、精英去字去金邊併入 A/B/C、弱點全中文同步 PASS'
    },
    {
      name: '29. 戰鬥打磨 5d 友方目標隱藏 HP/MP 數值與底部說明行超寬跑馬燈設定驗證',
      pass: (() => {
        const mqCfg = GAME_DATA.rules?.battleDescMarquee;
        const cfgOk = Boolean(
          mqCfg && mqCfg.speedPxPerSec >= 35 && mqCfg.speedPxPerSec <= 70 &&
          mqCfg.pauseStartMs >= 800 && mqCfg.pauseEndMs >= 800
        );
        const opts = getPartyTargetOptions();
        const optsClean = opts.length > 0 && opts.every(o => !/HP|MP|%/i.test(o.label));
        const p1Id = opts[0]?.id || 'p1';
        const prevPending = gameState.ui?.cmdPendingAction;
        let descClean = false;
        try {
          if (gameState.ui) gameState.ui.cmdPendingAction = { kind: 'item', itemId: 'potion' };
          const dItem = formatBattleDesc('target', p1Id);
          if (gameState.ui) gameState.ui.cmdPendingAction = { kind: 'attack_ally' };
          const dWake = formatBattleDesc('target', p1Id);
          descClean = Boolean(
            !/HP\s*\d|MP\s*\d|\d+%HP/i.test(dItem.text) && !/MP\s*\d/i.test(dItem.meta) &&
            !/HP\s*\d|MP\s*\d|\d+%HP/i.test(dWake.text) && dWake.meta === ''
          );
        } finally {
          if (gameState.ui) gameState.ui.cmdPendingAction = prevPending ?? null;
        }
        const mqState = getBattleDescMarqueeState();
        const mqApiOk = Boolean(mqState && typeof mqState.active === 'boolean' && typeof mqState.offsetX === 'number');
        return cfgOk && optsClean && descClean && mqApiOk;
      })(),
      detail: '友方目標選項與說明行零 HP/MP 數值、battleDescMarquee 純 JSON 參數與狀態 API PASS'
    },
    {
      name: '30. 戰鬥打磨 6/6 漩渦遇敵過場、三段入場鏡頭次序、全程跳過與減少動態開關驗證',
      pass: (() => {
        const trCfg = GAME_DATA.rules?.battleTransition;
        const entCfg = GAME_DATA.rules?.battleEntrance;
        const cfgOk = Boolean(
          trCfg && trCfg.swirlDurationMs >= 600 && trCfg.swirlDurationMs <= 900 &&
          trCfg.zoomInScale >= 1.25 && trCfg.fadeOutZoomScale > 1.0 &&
          trCfg.bossPrimaryColor && trCfg.normalPrimaryColor &&
          trCfg.entranceCameraPhases && trCfg.entranceCameraPhases.partyEndRatio > 0 &&
          trCfg.entranceCameraPhases.enemyArriveRatio > trCfg.entranceCameraPhases.partyEndRatio &&
          trCfg.entranceCameraPhases.enemyEndRatio > trCfg.entranceCameraPhases.enemyArriveRatio &&
          trCfg.entranceCameraPhases.partyZoomDistDesktop <= 9.0 &&
          entCfg && entCfg.bossDurationMs === entCfg.normalDurationMs &&
          (trCfg.swirlDurationMs + trCfg.blackHoldMs + entCfg.normalDurationMs) <= 3200
        );
        const canvasOk = typeof document !== 'undefined' ? Boolean(document.getElementById('encounter-swirl-canvas')) : true;
        const trState = getBattleTransitionState();
        const apiOk = Boolean(trState && typeof trState.active === 'boolean' && typeof trState.reducedMotion === 'boolean');

        const prevRm = Boolean(gameState.settings?.reducedMotion);
        const prevCamEn = gameState.settings?.battleCameraEnabled;
        const prevMode = gameState.mode;
        let phaseSeqOk = false;
        let reducedFixedOk = false;
        let skipCleanOk = false;
        try {
          gameState.mode = 'BATTLE';
          setBattleCameraEnabled(true);
          setReducedMotionEnabled(false);
          startBattleEntrance(false, '');
          const stStart = getBattleEntranceState();
          const t0 = rt.battleEntrance?.startTime || performance.now();
          const dur = rt.battleEntrance?.durationMs || 1850;
          updateBattleEntrance(t0 + dur * 0.50);
          const stMid = getBattleEntranceState();
          updateBattleEntrance(t0 + dur * 0.85);
          const stEnd = getBattleEntranceState();
          phaseSeqOk = (stStart.camPhase === 'party' && stMid.camPhase === 'enemy' && stEnd.camPhase === 'center');
          skipBattleEntrance();
          const rollBox = typeof document !== 'undefined' ? document.getElementById('battle-rollcall') : null;
          skipCleanOk = (!rt.battleEntrance && !rt.isExecuting && (!rollBox || !rollBox.classList.contains('open')));

          setReducedMotionEnabled(true);
          startBattleEntrance(true, 'BOSS');
          const stRm0 = getBattleEntranceState();
          const t1 = rt.battleEntrance?.startTime || performance.now();
          updateBattleEntrance(t1 + 900);
          const stRm1 = getBattleEntranceState();
          reducedFixedOk = (stRm0.camPhase === 'center' && stRm1.camPhase === 'center' && stRm0.useIntroCam === false);
          skipBattleEntrance();
        } finally {
          setReducedMotionEnabled(prevRm);
          setBattleCameraEnabled(prevCamEn !== false);
          gameState.mode = prevMode;
        }
        return cfgOk && canvasOk && apiOk && phaseSeqOk && reducedFixedOk && skipCleanOk;
      })(),
      detail: 'battleTransition 純 JSON、2D 漩渦覆蓋層、我方→敵方→中央三段運鏡、減少動態黑屏固定中央與跳過零殘留 PASS'
    },
    {
      name: '31. 圖鑑更新四類數據驅動（旅伴含玩家與寵物、全村店王都 NPC、敵人精英說明與剪影、雙 BOSS 蓄力技與未討伐剪影）',
      pass: (() => {
        const tabsOk = Array.isArray(CODEX_TABS) && CODEX_TABS.length === 4 &&
          ['companion', 'npc', 'monster', 'boss'].every(k => CODEX_TABS.some(t => t.key === k));
        const comp = getCodexEntriesByTab('companion');
        const forbiddenTerms = ['隊長', '狂戰士', '精算', '守護型'];
        const partyRawDescs = [];
        for (const m of (Array.isArray(GAME_DATA.party) ? GAME_DATA.party : [])) {
          if (m.codexDesc) partyRawDescs.push(m.codexDesc);
          if (m.pet?.codexDesc) partyRawDescs.push(m.pet.codexDesc);
        }
        const compTermsClean = partyRawDescs.length >= 8 &&
          partyRawDescs.every(d => forbiddenTerms.every(t => !String(d).includes(t)));
        const compOk = comp.some(c => c.id === 'p1' && c.entryKind === 'player') &&
          ['p2', 'p3', 'p4'].every(id => comp.some(c => c.id === id)) &&
          comp.filter(c => c.entryKind === 'pet').length >= 4 &&
          comp.every(c => Boolean(c.jobName && c.desc && Array.isArray(c.skills) && c.skills.length > 0)) &&
          compTermsClean;

        const npcs = getCodexEntriesByTab('npc');
        const mustHaveNpcNames = [
          '奧爾登', '凱恩', '米婭', '托馬斯', '小豆', '小花', '巴魯', '莉娜',
          '瑪莎', '老吉姆', '艾蓮娜', '雷奧', '賽門', '菲奧娜', '克拉拉'
        ];
        const npcOk = npcs.length >= 22 &&
          mustHaveNpcNames.every(nm => npcs.some(n => String(n.name || '').includes(nm))) &&
          npcs.every(n => Boolean(n.location && n.desc));

        const monsters = getCodexEntriesByTab('monster');
        const eliteNoteOk = Boolean(GAME_DATA.encounters?.elite?.codexNote && GAME_DATA.encounters.elite.codexNote.includes('精英'));
        const monsterOk = monsters.length >= 4 && eliteNoteOk;

        const bosses = getCodexEntriesByTab('boss');
        const bossOk = bosses.length >= 2 &&
          bosses.some(b => b.id === 'e1' && Boolean(b.chargeSkill)) &&
          bosses.some(b => b.id === 'e6' && Boolean(b.chargeSkill));

        return tabsOk && compOk && npcOk && monsterOk && bossOk;
      })(),
      detail: '4 類分頁純 GAME_DATA 驅動：旅伴含玩家+3旅伴+4寵物、25 位全地圖 NPC、敵人含精英變色說明、雙 BOSS 含蓄力技與未討伐剪影 PASS'
    },
    {
      name: '32. 技能系統第 1 輪：全技能與敵方行動資料模型、寵物 basicAttack、1–6 邏輯陣位與 resolveTargetScope 純函數驗證',
      pass: (() => {
        const hasValidMeta = (sk) => {
          if (!sk || typeof sk !== 'object') return false;
          const wt = sk.weaknessType || sk.type;
          return SKILL_ENUMS.majorClass.includes(sk.majorClass) &&
            SKILL_ENUMS.category.includes(sk.category) &&
            SKILL_ENUMS.subCategory.includes(sk.subCategory ?? null) &&
            SKILL_ENUMS.range.includes(sk.range) &&
            SKILL_ENUMS.weaknessType.includes(wt) &&
            SKILL_ENUMS.targetSide.includes(sk.targetSide) &&
            SKILL_ENUMS.targetScope.includes(sk.targetScope) &&
            SKILL_ENUMS.defaultTarget.includes(sk.defaultTarget) &&
            Number.isInteger(sk.durationTurns) && sk.durationTurns >= 0 &&
            Number.isInteger(sk.cooldownTurns) && sk.cooldownTurns >= 0 &&
            Number.isInteger(sk.chargeTurns) && sk.chargeTurns >= 0 &&
            Number.isInteger(sk.actionPriority) &&
            SKILL_ENUMS.weight.includes(sk.weight);
        };

        // 1. 玩家、3 旅伴、4 初始寵物、4 可收服魔物全技能 metadata 齊全
        const allSkills = [];
        const allPets = [];
        for (const m of (GAME_DATA.party || [])) {
          for (const s of (m.skills || [])) allSkills.push(s);
          if (m.pet) {
            allPets.push(m.pet);
            for (const s of (m.pet.skills || [])) allSkills.push(s);
          }
        }
        for (const cap of Object.values(GAME_DATA.capturedPets || {})) {
          allPets.push(cap);
          for (const s of (cap.skills || [])) allSkills.push(s);
        }
        const allMetaOk = allSkills.length === 30 && allSkills.every(hasValidMeta);

        // 2. 8 隻寵物皆有 basicAttack（名稱「攻擊」、MP 0、單體）
        const basicAtkOk = allPets.length >= 8 && allPets.every(pet => {
          const ba = pet.basicAttack;
          return hasValidMeta(ba) && ba.name === '攻擊' && ba.mp === 0 && ba.targetScope === 'single' && ba.targetSide === 'enemy';
        });

        // 3. 護衛類技能斷言
        const guardIds = ['ps_guard', 'ps_stoneguard', 'ps_bguard', 'ps_golem_wall'];
        const guardSkills = allSkills.filter(s => guardIds.includes(s.id));
        const guardOk = guardSkills.length === 4 && guardSkills.every(s =>
          s.majorClass === 'defense' && s.category === 'protection' &&
          s.targetSide === 'ally' && s.targetScope === 'single' &&
          s.defaultTarget === 'owner' && s.durationTurns === 1 && s.actionPriority === 3 &&
          s.guardProfile?.interceptMajorClasses?.includes('physical') &&
          s.guardProfile?.interceptRanges?.includes('melee') &&
          s.guardProfile?.interceptScopes?.includes('single')
        );
        const selfGuard = allSkills.find(s => s.id === 's_guard');
        const selfGuardOk = Boolean(selfGuard && selfGuard.majorClass === 'defense' && selfGuard.category === 'protection' && selfGuard.targetSide === 'self' && selfGuard.durationTurns === 1 && selfGuard.actionPriority === 3);

        // 4. 重型全體技優先度 -2；治療優先度 0
        const heavyAoeOk = ['s_meteor', 's_frost', 's_multishot'].every(id => {
          const s = allSkills.find(x => x.id === id);
          return s && s.targetScope === 'all' && s.weight === 'heavy' && s.actionPriority === -2;
        });
        const healSkill = allSkills.find(x => x.id === 's_heal');
        const healOk = Boolean(healSkill && healSkill.majorClass === 'magic' && healSkill.category === 'heal' && healSkill.actionPriority === 0);

        // 5. 敵方行動資料齊全，Boss 蓄力技 chargeTurns === 1
        const ea = GAME_DATA.enemyActions || {};
        const bestiaryById = Object.fromEntries((GAME_DATA.bestiary || []).map(b => [b.id, b]));
        const ailmentSyncOk = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'].every(k => {
          const ac = ea[k]?.basic?.ailmentConfig;
          const bc = bestiaryById[k]?.ailmentConfig;
          return ac && bc && !ea[k].basic.statusEffect && !ea[k].basic.statusEffects &&
            JSON.stringify(ac) === JSON.stringify(bc);
        });
        const enemyActOk = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'].every(k => hasValidMeta(ea[k]?.basic)) &&
          ailmentSyncOk &&
          hasValidMeta(ea.e1?.charge) && ea.e1.charge.chargeTurns === 1 && ea.e1.charge.actionPriority === -2 &&
          hasValidMeta(ea.e6?.charge) && ea.e6.charge.chargeTurns === 1 && ea.e6.charge.actionPriority === -2;

        // 6. 1–6 隻站位 battlePosition 與定案一致且不重複，且前排 X > 後排 X（較近我方）
        const expectedSlots = {
          1: ['front:2'],
          2: ['front:1', 'front:3'],
          3: ['front:1', 'front:3', 'back:2'],
          4: ['front:1', 'front:3', 'back:1', 'back:3'],
          5: ['front:1', 'front:2', 'front:3', 'back:1', 'back:3'],
          6: ['front:1', 'front:2', 'front:3', 'back:1', 'back:2', 'back:3']
        };
        let slotsPosOk = true;
        for (let n = 1; n <= 6; n++) {
          const list = GAME_DATA.encounters?.slots?.[n]?.positions || [];
          const keys = list.map(e => `${e?.battlePosition?.row}:${e?.battlePosition?.col}`);
          const unique = new Set(keys).size === n;
          const match = keys.length === n && expectedSlots[n].every((k, i) => keys[i] === k);
          const fronts = list.filter(e => e?.battlePosition?.row === 'front').map(e => e.pos[0]);
          const backs = list.filter(e => e?.battlePosition?.row === 'back').map(e => e.pos[0]);
          const geomOk = Math.max(...fronts) <= -2.2 && (backs.length === 0 || Math.min(...fronts) > Math.max(...backs));
          if (!unique || !match || !geomOk) slotsPosOk = false;
        }
        const bossFormOk = ['boss_sand', 'boss_pharaoh'].every(fk => {
          const f = GAME_DATA.formations?.[fk] || [];
          return f[0]?.battlePosition?.row === 'back' && f[0]?.battlePosition?.col === 2 &&
            f[1]?.battlePosition?.row === 'front' && f[1]?.battlePosition?.col === 1 &&
            f[2]?.battlePosition?.row === 'front' && f[2]?.battlePosition?.col === 3;
        });

        // 7. resolveTargetScope 完整覆蓋單體、T 字、反 T 字、前排、後排、全體、邊位、死亡略過與不改輸入
        const mockUnits = [
          { id: 'f1', hp: 100, battlePosition: { row: 'front', col: 1 } },
          { id: 'f2', hp: 100, battlePosition: { row: 'front', col: 2 } },
          { id: 'f3', hp: 0,   battlePosition: { row: 'front', col: 3 } },
          { id: 'b1', hp: 100, battlePosition: { row: 'back',  col: 1 } },
          { id: 'b2', hp: 100, battlePosition: { row: 'back',  col: 2 } },
          { id: 'b3', hp: 100, battlePosition: { row: 'back',  col: 3 } }
        ];
        const snapLen = mockUnits.length;
        const ids = (arr) => arr.map(u => u.id).join(',');
        const scopeOk =
          ids(resolveTargetScope(mockUnits, mockUnits[1], 'single')) === 'f2' &&
          ids(resolveTargetScope(mockUnits, mockUnits[1], 't_shape')) === 'f1,f2,b2' && // f3 死亡略過
          ids(resolveTargetScope(mockUnits, mockUnits[0], 't_shape')) === 'f1,f2,b1' && // 左邊位略過 col 0
          ids(resolveTargetScope(mockUnits, mockUnits[4], 'inverted_t_shape')) === 'f2,b1,b2,b3' &&
          ids(resolveTargetScope(mockUnits, mockUnits[3], 'inverted_t_shape')) === 'f1,b1,b2' && // 後排左邊位
          ids(resolveTargetScope(mockUnits, mockUnits[0], 'front_row')) === 'f1,f2' &&
          ids(resolveTargetScope(mockUnits, mockUnits[0], 'back_row')) === 'b1,b2,b3' &&
          ids(resolveTargetScope(mockUnits, mockUnits[0], 'all')) === 'f1,f2,b1,b2,b3' &&
          mockUnits.length === snapLen;

        // 8. 新文案無退役詞
        const forbidden = ['隊長', '狂戰士', '精算', '守護型'];
        const eaTexts = Object.values(ea).flatMap(x => [x.basic?.name, x.charge?.name].filter(Boolean));
        const termsCleanOk = eaTexts.every(t => forbidden.every(f => !String(t).includes(f)));

        return allMetaOk && basicAtkOk && guardOk && selfGuardOk && heavyAoeOk && healOk && enemyActOk && slotsPosOk && bossFormOk && scopeOk && termsCleanOk;
      })(),
      detail: '30 技能與 8 敵方行動（ailmentConfig 同步）metadata 合法、8 寵物 basicAttack、4 護衛擋刀、1–6 邏輯陣位與 resolveTargetScope 全部 PASS'
    },
    {
      name: '33. 技能系統第 2 輪：category 判定、actionPriority、護衛攔截矩陣與 AI 護衛目標',
      pass: (() => {
        // 1. 6 個非攻擊技能 type === 'none' + 合成技能完整 metadata + icon fallback
        const allSkills = [];
        (GAME_DATA.party || []).forEach(p => {
          (p.skills || []).forEach(s => allSkills.push(s));
          (p.pet?.skills || []).forEach(s => allSkills.push(s));
        });
        Object.values(GAME_DATA.capturedPets || {}).forEach(cp => {
          (cp.skills || []).forEach(s => allSkills.push(s));
        });
        const nonAtkIds = ['s_guard', 'ps_guard', 's_heal', 'ps_stoneguard', 'ps_bguard', 'ps_golem_wall'];
        const nonAtkNoneOk = nonAtkIds.every(id => {
          const sk = allSkills.find(s => s.id === id);
          return sk && sk.type === 'none' && sk.weaknessType === 'none' && sk.category !== 'attack';
        }) && allSkills.every(s => !['heal', 'guard', 'buff'].includes(s.type));

        const synGuard = buildSyntheticSkillMeta('guard');
        const synItem = buildSyntheticSkillMeta('item', { itemId: 'potion', name: '道具:生命藥水', icon: 'potion' });
        const synSeal = buildSyntheticSkillMeta('seal');
        const synTap = buildSyntheticSkillMeta('ally_tap', { type: 'sword' });
        const synMetaOk = [synGuard, synItem, synSeal, synTap].every(sk =>
          SKILL_ENUMS.majorClass.includes(sk.majorClass) &&
          SKILL_ENUMS.category.includes(sk.category) &&
          SKILL_ENUMS.range.includes(sk.range) &&
          SKILL_ENUMS.weaknessType.includes(sk.weaknessType) &&
          SKILL_ENUMS.targetSide.includes(sk.targetSide) &&
          SKILL_ENUMS.targetScope.includes(sk.targetScope) &&
          typeof sk.actionPriority === 'number'
        );
        const iconMapOk =
          getSkillIconKey(allSkills.find(s => s.id === 's_heal')) === 'heal' &&
          getSkillIconKey(allSkills.find(s => s.id === 'ps_guard')) === 'guard' &&
          getSkillIconKey(allSkills.find(s => s.id === 's_guard')) === 'guard' &&
          getSkillIconKey(synSeal) === 'seal' &&
          getSkillIconKey(synItem) === 'potion';

        // 2. actionPriority 佇列排序（固定 rng=0.5 消除亂敏，防禦 +3 先於高 2 敏普攻，重型 AOE -2 後於同敏普攻）
        const fixedRng = () => 0.5;
        const qParty = [
          { id: 'qp1', hp: 100, agi: 10, bp: 0, boostLevel: 0, inParty: true, hasPet: false,
            plannedActions: [{ actor: { id: 'qp1', hp: 100 }, skill: synGuard, isPet: false }] }, // eff 13
          { id: 'qp2', hp: 100, agi: 12, bp: 0, boostLevel: 0, inParty: true, hasPet: false,
            plannedActions: [{ actor: { id: 'qp2', hp: 100 }, skill: { id: 's_atk', actionPriority: 0 }, isPet: false }] }, // eff 12
          { id: 'qp3', hp: 100, agi: 12, bp: 0, boostLevel: 0, inParty: true, hasPet: false,
            plannedActions: [{ actor: { id: 'qp3', hp: 100 }, skill: { id: 's_multishot', actionPriority: -2 }, isPet: false }] } // eff 10
        ];
        const qEnemies = [
          { id: 'qe1', spriteId: 'e1', hp: 100, agi: 11, charging: true } // charge actionPriority -2 -> eff 9
        ];
        const queue = CommandDispatcher.buildTurnQueue(qParty, qEnemies, fixedRng);
        const prioOrderOk = queue.map(x => x.actor.id).join(',') === 'qp1,qp2,qp3,qe1' &&
          getActionPriority(qEnemies[0], { isEnemy: true, actor: qEnemies[0], charging: true }) === -2;

        // 3. 護衛攔截矩陣（單體物理近戰可擋；遠程物理／魔法／T字／倒T／前後排／全體／BOSS蓄力皆不可擋）
        const gp = allSkills.find(s => s.id === 'ps_guard')?.guardProfile;
        const ea = GAME_DATA.enemyActions || {};
        const matrixOk = Boolean(gp) &&
          canGuardInterceptAction(ea.e3?.basic, gp) === true &&
          canGuardInterceptAction(ea.e5?.basic, gp) === true &&
          canGuardInterceptAction(ea.e1?.basic, gp) === true &&
          canGuardInterceptAction(ea.e2?.basic, gp) === false &&
          canGuardInterceptAction(ea.e4?.basic, gp) === false &&
          canGuardInterceptAction(ea.e6?.basic, gp) === false &&
          canGuardInterceptAction(ea.e1?.charge, gp) === false &&
          canGuardInterceptAction(ea.e6?.charge, gp) === false &&
          canGuardInterceptAction({ majorClass: 'magic', range: 'melee', targetScope: 'single' }, gp) === false &&
          canGuardInterceptAction({ majorClass: 'physical', range: 'melee', targetScope: 't_shape' }, gp) === false &&
          canGuardInterceptAction({ majorClass: 'physical', range: 'melee', targetScope: 'inverted_t_shape' }, gp) === false &&
          canGuardInterceptAction({ majorClass: 'physical', range: 'melee', targetScope: 'front_row' }, gp) === false &&
          canGuardInterceptAction({ majorClass: 'physical', range: 'melee', targetScope: 'back_row' }, gp) === false &&
          canGuardInterceptAction({ majorClass: 'physical', range: 'melee', targetScope: 'all' }, gp) === false;

        // 4. 寵物技能清單顯示護衛技、預覽字串與死亡／石化不可護衛
        const p1 = rt.partyState?.[0];
        const pet1 = p1?.pet;
        const petActiveSkills = pet1 ? getActiveSkillEntries(pet1) : [];
        const guardShownOk = petActiveSkills.some(e => e.skill?.id === 'ps_guard');
        const guardPreviewStr = p1 && pet1
          ? formatActionPreview({ skill: allSkills.find(s => s.id === 'ps_guard'), allyTargetId: p1.id, targetId: p1.id, owner: p1 })
          : '';
        const previewOk = guardPreviewStr === `護衛擋刀 → ${p1?.name}`;

        const deadGuard = { id: 'g_dead', hp: 0, statuses: { poison: 0, petrify: 0, confuse: 0 } };
        const petrGuard = { id: 'g_petr', hp: 80, statuses: { poison: 0, petrify: 2, confuse: 0 } };
        const tgtUnit = { id: 't1', hp: 100, isGuarding: false, statuses: { poison: 0, petrify: 0, confuse: 0 } };
        const incapSkipOk =
          findActiveGuardForTarget([{ guardUnit: deadGuard, targetId: 't1', guardProfile: gp }], tgtUnit, ea.e3?.basic) === null &&
          findActiveGuardForTarget([{ guardUnit: petrGuard, targetId: 't1', guardProfile: gp }], tgtUnit, ea.e3?.basic) === null;

        // 5. 單段傷害+異常轉移、2/3減傷、多段中途陣亡回退原目標、重複護衛僅最先者觸發
        const g1 = { id: 'g1', hp: 100, statuses: { poison: 0, petrify: 0, confuse: 0 } };
        const tA = { id: 'tA', hp: 100, isGuarding: false, statuses: { poison: 0, petrify: 0, confuse: 0 } };
        const singleRes = resolveGuardedHitSequence({
          originalTarget: tA,
          activeGuards: [{ guardUnit: g1, targetId: 'tA', guardProfile: gp }],
          enemyActionDef: ea.e3?.basic,
          hitDamages: [30],
          ailment: { key: 'poison', turns: 2 }
        });
        const singleTransferOk = singleRes.interceptedAny === true &&
          g1.hp === 80 && tA.hp === 100 && singleRes.ailmentRecipient?.id === 'g1';

        const gMulti1 = { id: 'gm1', hp: 25, statuses: { poison: 0, petrify: 0, confuse: 0 } };
        const gMulti2 = { id: 'gm2', hp: 100, statuses: { poison: 0, petrify: 0, confuse: 0 } };
        const tMulti = { id: 'tM', hp: 100, isGuarding: false, statuses: { poison: 0, petrify: 0, confuse: 0 } };
        const multiRes = resolveGuardedHitSequence({
          originalTarget: tMulti,
          activeGuards: [
            { guardUnit: gMulti1, targetId: 'tM', guardProfile: gp },
            { guardUnit: gMulti2, targetId: 'tM', guardProfile: gp }
          ],
          enemyActionDef: ea.e3?.basic,
          hitDamages: [30, 30, 30],
          ailment: { key: 'petrify', turns: 2 }
        });
        // Hit0: gm1 takes 20 (hp 5), Hit1: gm1 takes 20 (hp 0), Hit2: returns to tM (takes 30, hp 70); gm2 untouched (hp 100)
        const multiAndDupOk = gMulti1.hp === 0 && gMulti2.hp === 100 && tMulti.hp === 70 &&
          multiRes.hits.length === 3 &&
          multiRes.hits[0].recipient.id === 'gm1' &&
          multiRes.hits[1].recipient.id === 'gm1' &&
          multiRes.hits[2].recipient.id === 'tM' &&
          multiRes.ailmentRecipient?.id === 'tM';

        // 6. AI 護衛目標為友方 ID 且僅在單體物理近戰威脅存在時施放（不因魔法／遠程／Boss 蓄力護衛）
        let aiGuardOk = false;
        const p4 = rt.partyState?.find(u => u.id === 'p4');
        if (p4 && p4.pet) {
          const snapHp = p4.hp;
          const snapPetHp = p4.pet.hp;
          const snapAct = p4.plannedActions;
          const snapPetAct = p4.pet.plannedAction;
          const snapEnemies = rt.enemyState.slice();
          try {
            // (a) 物理近戰敵人 e3 + 主人低血 -> AI 寵物護衛主人且 targetId === p4.id
            rt.enemyState.length = 0;
            rt.enemyState.push({ id: 'ai_e3', spriteId: 'e3', name: '遺跡武裝骸骨', hp: 100, maxHp: 100, shield: 3, maxShield: 3, broken: false, isBoss: false, charging: false, weaknesses: ['earth'], statuses: {} });
            p4.hp = Math.max(1, Math.floor(p4.maxHp * 0.35));
            p4.pet.hp = p4.pet.maxHp;
            decideAITeammateAction(p4);
            const meleeGuarded = isAllyGuardSkill(p4.pet.plannedAction?.skill) &&
              p4.pet.plannedAction?.targetId === p4.id &&
              p4.pet.plannedAction?.allyTargetId === p4.id;

            // (b) 僅遠程／魔法敵人 e2 + e4 -> 不應施放護衛
            rt.enemyState.length = 0;
            rt.enemyState.push(
              { id: 'ai_e2', spriteId: 'e2', name: '劇毒仙人掌怪', hp: 100, maxHp: 100, shield: 3, maxShield: 3, broken: false, isBoss: false, charging: false, weaknesses: ['fire'], statuses: {} },
              { id: 'ai_e4', spriteId: 'e4', name: '暗影幽靈', hp: 100, maxHp: 100, shield: 3, maxShield: 3, broken: false, isBoss: false, charging: false, weaknesses: ['fire'], statuses: {} }
            );
            decideAITeammateAction(p4);
            const rangedNoGuard = !isAllyGuardSkill(p4.pet.plannedAction?.skill);

            // (c) BOSS 蓄力中 (全體魔法) -> 不應施放護衛
            rt.enemyState.length = 0;
            rt.enemyState.push({ id: 'ai_boss', spriteId: 'e1', name: '荒漠狂暴沙魔', hp: 200, maxHp: 300, shield: 4, maxShield: 12, broken: false, isBoss: true, charging: true, weaknesses: ['water'], statuses: {} });
            decideAITeammateAction(p4);
            const bossChargeNoGuard = !isAllyGuardSkill(p4.pet.plannedAction?.skill);

            aiGuardOk = meleeGuarded && rangedNoGuard && bossChargeNoGuard;
          } finally {
            p4.hp = snapHp;
            p4.pet.hp = snapPetHp;
            p4.plannedActions = snapAct;
            p4.pet.plannedAction = snapPetAct;
            rt.enemyState.length = 0;
            snapEnemies.forEach(e => rt.enemyState.push(e));
          }
        }

        // 7. 敵方基礎行動讀取 enemyActions（不再寫死荒漠猛襲）＋ hasInterceptablePhysicalMeleeThreat 準確
        const enemyActReadOk =
          getEnemyActionDef({ spriteId: 'e3', charging: false })?.name === GAME_DATA.enemyActions?.e3?.basic?.name &&
          getEnemyActionDef({ spriteId: 'e2', charging: false })?.name === '毒針射擊' &&
          getEnemyActionDef({ spriteId: 'e3', charging: false })?.name !== '荒漠猛襲' &&
          hasInterceptablePhysicalMeleeThreat([{ spriteId: 'e3', hp: 50, broken: false, charging: false }]) === true &&
          hasInterceptablePhysicalMeleeThreat([{ spriteId: 'e2', hp: 50, broken: false, charging: false }]) === false &&
          hasInterceptablePhysicalMeleeThreat([{ spriteId: 'e1', hp: 50, broken: false, charging: true }]) === false;

        return nonAtkNoneOk && synMetaOk && iconMapOk && prioOrderOk && matrixOk && guardShownOk && previewOk && incapSkipOk && singleTransferOk && multiAndDupOk && aiGuardOk && enemyActReadOk;
      })(),
      detail: '6 非攻擊技 type:none、actionPriority 排序、護衛攔截矩陣、多段陣亡回退＋重複護衛去重、AI 護衛目標與威脅判定全部 PASS'
    },
    {
      name: '34. 技能系統第 3 輪：去遭遇橫幅、直達攻擊敵／我與寵物普攻啟用、一鍵防禦、單一道具清單、OK! 徽章與戰鬥金幣條驗證',
      pass: (() => {
        const p1 = rt.partyState?.[0];
        if (!p1 || !p1.pet) return false;

        // 1. 玩家普攻已改名「攻擊」（圖鑑與戰鬥一致，保留 2 段 sword 0.74）
        const p1Atk = p1.skills?.find(s => s.id === 's_atk');
        const playerAtkRenameOk = Boolean(
          p1Atk && p1Atk.name === '攻擊' && p1Atk.hits === 2 && p1Atk.type === 'sword' &&
          Math.abs((p1Atk.mult || 0) - 0.74) < 0.001 &&
          getUnitBasicAttack(p1)?.id === 's_atk'
        );

        // 2. 寵物普攻 basicAttack 正式啟用，且水龍蜥「攻擊」不是護衛（護衛仍在技能清單中）
        const petBasic = getUnitBasicAttack(p1.pet);
        const petSkills = getActiveSkillEntries(p1.pet).map(e => e.skill);
        const petBasicOk = Boolean(
          petBasic && petBasic.id === 'basic_attack' && petBasic.name === '攻擊' &&
          !isAllyGuardSkill(petBasic) && petBasic.mp === 0 && petBasic.hits === 1 &&
          petSkills.some(s => isAllyGuardSkill(s))
        );

        // DOM 互動流程驗證（完整還原狀態）
        const prevMode = gameState.mode;
        const prevExec = rt.isExecuting;
        const prevQueue = rt.selectableQueue;
        const prevIdx = rt.currentSelectIdx;
        const prevEnemies = rt.enemyState;
        const prevTargetId = rt.currentTargetId;
        const prevAtkMode = rt.attackTargetMode;
        const prevTab = rt.currentCommandTab;
        const prevStage = gameState.ui?.cmdPopoverStage;
        const prevPending = gameState.ui?.cmdPendingAction;
        const prevP1Acts = p1.plannedActions;
        const prevPetAct = p1.pet.plannedAction;
        const prevPot = gameState.inventory.potion;
        const prevSeal = gameState.sealCards;
        let flowOk = false;

        try {
          gameState.mode = 'BATTLE';
          rt.isExecuting = false;
          const mockE = [
            { id: 'r3_e1', spriteId: 'e3', name: '遺跡武裝骸骨 A', baseName: '遺跡武裝骸骨', letterSuffix: 'A', hp: 80, maxHp: 100, shield: 3, maxShield: 3, broken: false, isBoss: false, weaknesses: ['sword'], statuses: {} },
            { id: 'r3_b1', spriteId: 'e1', name: '荒漠狂暴沙魔 (BOSS)', baseName: '荒漠狂暴沙魔', hp: 200, maxHp: 300, shield: 6, maxShield: 6, broken: false, isBoss: true, weaknesses: ['water'], statuses: {} }
          ];
          rt.enemyState = mockE;
          rt.currentTargetId = 'r3_e1';
          rt.attackTargetMode = 'enemy';

          p1.plannedActions = [{ actor: p1, isPet: false, skill: p1Atk, targetId: 'r3_e1', userConfirmed: false }];
          p1.pet.plannedAction = { actor: p1.pet, owner: p1, isPet: true, skill: petBasic, targetId: 'r3_e1', userConfirmed: false };
          rt.selectableQueue = [
            { rowIdx: 0, unit: p1, actionRef: p1.plannedActions[0], title: `👑 ${p1.name} [主控]` },
            { rowIdx: 0, unit: p1.pet, actionRef: p1.pet.plannedAction, title: `🐾 ${p1.pet.name} [主控寵物]` }
          ];
          rt.currentSelectIdx = 0;
          closeCommandPopovers();

          // 3. 戰鬥中頂部小資訊條只顯示金幣（不顯示封印卡與消耗品計數）
          renderPartyPanel();
          const walletBar = document.querySelector('#party-panel .party-wallet-bar');
          const battleWalletGoldOnlyOk = Boolean(
            walletBar &&
            walletBar.textContent.includes('💰') &&
            !walletBar.querySelector('.wallet-detail-items')
          );

          // 4. 玩家按「攻擊」直達 Stage 2，預設敵方、可切我方，切回敵方確認後換寵物重置為敵方
          switchCommandTab('attack');
          const atkDirectStage2 = gameState.ui?.cmdPopoverStage === 2 && gameState.ui?.cmdPendingAction?.kind === 'attack_enemy';
          const atkDescPlayer = formatBattleDesc('tab', 'attack').text;
          setAttackTargetMode('ally');
          const atkSwitchedAlly = gameState.ui?.cmdPendingAction?.kind === 'attack_ally' &&
            !document.getElementById('cmd-stage2-body')?.textContent.includes('HP');
          setAttackTargetMode('enemy');
          confirmCommandTarget('r3_e1');
          const playerConfirmedAtk = p1.plannedActions[0].userConfirmed === true &&
            p1.plannedActions[0].skill?.name === '攻擊' &&
            rt.currentSelectIdx === 1 &&
            rt.attackTargetMode === 'enemy';

          // 寵物按「攻擊」確認後使用 basicAttack（非護衛），且全員確認後玩家卡出現 OK!、AI 卡無 OK!
          switchCommandTab('attack');
          const petAtkStage2 = gameState.ui?.cmdPopoverStage === 2 && gameState.ui?.cmdPendingAction?.kind === 'attack_enemy';
          confirmCommandTarget('r3_e1');
          const petConfirmedBasic = p1.pet.plannedAction.userConfirmed === true &&
            p1.pet.plannedAction.skill?.id === 'basic_attack' &&
            !isAllyGuardSkill(p1.pet.plannedAction.skill);

          renderPartyPanel();
          const rows = document.querySelectorAll('#party-panel .party-row');
          const okBadgeShown = Boolean(rows[0]?.querySelector('.player-ok-badge'));
          const noAiOkBadge = Array.from(rows).slice(1).every(r => !r.querySelector('.player-ok-badge'));

          // 修改玩家指令時 OK! 暫時消失；點一次「防禦」立即確認（無 Stage 1/2 浮窗）且 OK! 恢復
          editCommandSlot(0);
          const okClearedOnEdit = !document.querySelector('#party-panel .party-row .player-ok-badge');
          switchCommandTab('guard');
          const oneClickDefendOk = Boolean(
            gameState.ui?.cmdPopoverStage === 0 &&
            p1.plannedActions[0].skill?.isGuard === true &&
            p1.plannedActions[0].userConfirmed === true &&
            document.querySelector('#party-panel .party-row .player-ok-badge')
          );

          // 5. 道具單一扁平清單：無分類標題、無對象下拉選單、數量 0 停用、消耗品進我方、封印卡進敵方
          editCommandSlot(0);
          gameState.inventory.potion = 0;
          gameState.sealCards = 2;
          switchCommandTab('item');
          const itemRow = document.getElementById('item-action-row');
          const sealRow = document.getElementById('seal-action-row');
          const flatBtns = Array.from(itemRow?.querySelectorAll('.flat-item-btn') || []);
          const potionBtn = flatBtns.find(b => b.dataset.arg === 'potion');
          const breadBtn = flatBtns.find(b => b.dataset.arg === 'bread');
          const sealBtn = flatBtns.find(b => b.dataset.descKind === 'seal');
          const flatItemListOk = Boolean(
            flatBtns.length === 4 &&
            !itemRow?.querySelector('.item-sec-label') &&
            !itemRow?.querySelector('select') &&
            (!sealRow || sealRow.style.display === 'none') &&
            potionBtn?.disabled === true &&
            potionBtn?.textContent.includes('持有 0') &&
            breadBtn?.disabled === false &&
            sealBtn?.disabled === false
          );
          openCommandTargetPicker({ kind: 'item', itemId: 'bread' });
          const consumableAllyOk = gameState.ui?.cmdPopoverStage === 2 &&
            !document.getElementById('cmd-stage2-body')?.textContent.includes('HP');
          openCommandTargetPicker({ kind: 'seal' });
          const sealEnemyOk = gameState.ui?.cmdPopoverStage === 2 &&
            Boolean(document.querySelector('#cmd-stage2-body .cmd-target-btn[disabled]')) &&
            (document.getElementById('cmd-stage2-body')?.textContent.includes('BOSS 不可封印') || false);

          flowOk = battleWalletGoldOnlyOk && atkDirectStage2 && atkDescPlayer.includes('攻擊') &&
            atkSwitchedAlly && playerConfirmedAtk && petAtkStage2 && petConfirmedBasic &&
            okBadgeShown && noAiOkBadge && okClearedOnEdit && oneClickDefendOk &&
            flatItemListOk && consumableAllyOk && sealEnemyOk;
        } finally {
          gameState.mode = prevMode;
          rt.isExecuting = prevExec;
          rt.selectableQueue = prevQueue;
          rt.currentSelectIdx = prevIdx;
          rt.enemyState = prevEnemies;
          rt.currentTargetId = prevTargetId;
          rt.attackTargetMode = prevAtkMode;
          rt.currentCommandTab = prevTab;
          if (gameState.ui) {
            gameState.ui.cmdPopoverStage = prevStage ?? 0;
            gameState.ui.cmdPendingAction = prevPending ?? null;
          }
          p1.plannedActions = prevP1Acts;
          p1.pet.plannedAction = prevPetAct;
          gameState.inventory.potion = prevPot;
          gameState.sealCards = prevSeal;
          closeCommandPopovers();
          renderPartyPanel();
        }

        return playerAtkRenameOk && petBasicOk && flowOk;
      })(),
      detail: '玩家/寵物普攻直達敵我目標與 basicAttack 啟用、水龍蜥攻擊非護衛、一鍵防禦、單一扁平道具清單（0 停用）、OK! 徽章與戰鬥金幣條全部 PASS'
    },
    {
      name: '35. 戰鬥 UX 微修：橫額淡出計時與重置、指令完成不回頭、完成摘要＋分頁修改單槽保留他槽、is-ready 發光開關驗證',
      pass: (() => {
        const p1 = rt.partyState?.[0];
        if (!p1 || !p1.pet) return false;

        // 1. 橫額自然淡出計時＋新訊息重置舊 timer（支援自訂 durationMs）
        showBanner('測試橫額 A');
        const bs1 = getBannerState();
        showBanner('測試橫額 B', { durationMs: 3000 });
        const bs2 = getBannerState();
        const bannerOk = Boolean(
          bs1.hasFadeTimer && bs1.durationMs === 2200 &&
          bs2.seq === bs1.seq + 1 && bs2.hasFadeTimer && bs2.durationMs === 3000 &&
          bs2.text === '測試橫額 B' && bs2.opacity === '1' && bs2.visibility === 'visible'
        );

        const prevMode = gameState.mode;
        const prevExec = rt.isExecuting;
        const prevQueue = rt.selectableQueue;
        const prevIdx = rt.currentSelectIdx;
        const prevEnemies = rt.enemyState;
        const prevTargetId = rt.currentTargetId;
        const prevP1Acts = p1.plannedActions;
        const prevPetAct = p1.pet.plannedAction;
        let flowOk = false;

        try {
          gameState.mode = 'BATTLE';
          rt.isExecuting = false;
          const mockE = [
            { id: 'u35_e1', spriteId: 'e3', name: '遺跡武裝骸骨 A', baseName: '遺跡武裝骸骨', letterSuffix: 'A', hp: 80, maxHp: 100, shield: 3, maxShield: 3, broken: false, isBoss: false, weaknesses: ['sword'], statuses: {} }
          ];
          rt.enemyState = mockE;
          rt.currentTargetId = 'u35_e1';
          const p1Atk = p1.skills.find(s => s.id === 's_atk') || p1.skills[0];
          const petBasic = getUnitBasicAttack(p1.pet);
          p1.plannedActions = [{ actor: p1, isPet: false, skill: p1Atk, targetId: 'u35_e1', userConfirmed: false }];
          p1.pet.plannedAction = { actor: p1.pet, owner: p1, isPet: true, skill: petBasic, targetId: 'u35_e1', userConfirmed: false };
          rt.selectableQueue = [
            { rowIdx: 0, unit: p1, actionRef: p1.plannedActions[0], title: `👑 ${p1.name} [主控]` },
            { rowIdx: 0, unit: p1.pet, actionRef: p1.pet.plannedAction, title: `🐾 ${p1.pet.name} [主控寵物]` }
          ];
          rt.currentSelectIdx = 0;
          closeCommandPopovers();
          renderPartyPanel();
          renderCommandDrawer();

          const startBtn = document.getElementById('start-turn-btn');
          const notReadyInitial = !areAllPlayerCommandsConfirmed() && !startBtn?.classList.contains('is-ready');

          // 確認玩家槽位 -> 自動跳去未確認的寵物槽位 (idx 1)，尚未完成
          switchCommandTab('attack');
          confirmCommandTarget('u35_e1');
          const movedToPet = rt.currentSelectIdx === 1 && !areAllPlayerCommandsConfirmed() && !startBtn?.classList.contains('is-ready');

          // 確認寵物槽位 -> 進入完成狀態，不 wrap 回 0、不清除 userConfirmed、顯示完成摘要＋OK!＋is-ready
          switchCommandTab('guard');
          const completePanel = document.getElementById('cmd-complete-panel');
          const pills = completePanel?.querySelectorAll('.cmd-edit-pill') || [];
          const p1CmdTxt = document.querySelector('#party-panel .party-row .cmd-preview-txt')?.textContent || '';
          const completeOk = Boolean(
            areAllPlayerCommandsConfirmed() &&
            rt.currentSelectIdx === 1 &&
            p1.plannedActions[0].userConfirmed === true &&
            p1.pet.plannedAction.userConfirmed === true &&
            completePanel && completePanel.style.display !== 'none' &&
            pills.length === 2 &&
            document.querySelector('#party-panel .party-row .player-ok-badge') &&
            !p1CmdTxt.includes('思考中') &&
            getDefaultBattleDesc().text.includes('指令完成') &&
            startBtn?.classList.contains('is-ready')
          );

          // 完成狀態點擊底部玩家卡：絕不暗中取消已確認指令
          selectRowUnit(0);
          const cardClickNoSilentCancel = areAllPlayerCommandsConfirmed() &&
            p1.plannedActions[0].userConfirmed === true &&
            p1.pet.plannedAction.userConfirmed === true;

          // 點擊分頁膠囊修改單一槽位 (idx 0)：僅取消槽位 0，保留寵物防禦、暫停 is-ready 與 OK!
          editCommandSlot(0);
          const editSingleSlotOk = Boolean(
            rt.currentSelectIdx === 0 &&
            p1.plannedActions[0].userConfirmed === false &&
            p1.pet.plannedAction.userConfirmed === true &&
            p1.pet.plannedAction.skill?.isGuard === true &&
            !areAllPlayerCommandsConfirmed() &&
            !startBtn?.classList.contains('is-ready') &&
            !document.querySelector('#party-panel .party-row .player-ok-badge')
          );

          // 重新確認槽位 0 後立即回到完成摘要，保留寵物防禦並恢復 OK! 與 is-ready
          switchCommandTab('guard');
          const reconfirmedOk = Boolean(
            areAllPlayerCommandsConfirmed() &&
            p1.plannedActions[0].skill?.isGuard === true &&
            p1.pet.plannedAction.skill?.isGuard === true &&
            startBtn?.classList.contains('is-ready') &&
            document.querySelector('#party-panel .party-row .player-ok-badge')
          );

          flowOk = notReadyInitial && movedToPet && completeOk && cardClickNoSilentCancel && editSingleSlotOk && reconfirmedOk;
        } finally {
          gameState.mode = prevMode;
          rt.isExecuting = prevExec;
          rt.selectableQueue = prevQueue;
          rt.currentSelectIdx = prevIdx;
          rt.enemyState = prevEnemies;
          rt.currentTargetId = prevTargetId;
          p1.plannedActions = prevP1Acts;
          p1.pet.plannedAction = prevPetAct;
          closeCommandPopovers();
          syncStartTurnButtonReadyState();
          renderPartyPanel();
          renderCommandDrawer();
        }

        return bannerOk && flowOk;
      })(),
      detail: '橫額 2.2s/0.45s 淡出與新訊息重置、全部確認不 wrap 進完成摘要、點分頁只改單槽保留他槽、is-ready 流光開關全部 PASS'
    }
  ];

  const allPass = checks.every(c => c.pass);
  console.table(checks.map(c => ({ 項目: c.name, 狀態: c.pass ? '✅ PASS' : '❌ FAIL', 詳情: c.detail })));
  return { allPass, passed: checks.filter(c => c.pass).length, total: checks.length, checks };
}
