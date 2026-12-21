import { BESTIARY_CATALOG, CRYSTAL_CATALOG, GAME_DATA, ITEM_CATALOG, STATUS_META, verifyGameDataPurity } from '../data/gameData.js';
import { applyCreationToPlayer, applyGuardDamageReduction, calcCaptureRate, calcCompletionRank, calcCrystalMultiplier, collectEquipmentModifiers, computeCreationBaseStats, computeUnitDerivedStats, formatHpDisplay, getUnitInnateCrystal, resolveUnitCrystalElements, switchPlayerJob, validateCreationCrystal, validateCreationStats } from '../data/rules.js';
import { customSpriteRegistry, gameState, qualityState, rt } from '../core/state.js';
import { CommandDispatcher, debugTestRemotePacket } from '../core/dispatcher.js';
import { QUALITY_PRESETS, disposeObject3D, getMemoryStats, setQualityTier } from '../scene/threeScene.js';
import { BATTLE_STAGE_CONFIG } from '../scene/threeScene.js';
import { computeJoystickVector, resetOverworldJoystick } from '../world/overworld.js';
import { disposeChunkMap, getMapDef, getMapEngineStats, initChunkMap, isTileWalkable, updateChunkMapAtTile } from '../world/mapEngine.js';
import { decideAITeammateAction, formatActionPreview, getCaptainPlannedSealTargetId, getResolvedAIProfile, syncAIPlansForCaptainSeal } from '../battle/ai.js';
import { moveUnitToStagePos, skipBattleEntrance, startBattleEntrance } from '../battle/combat.js';
import { runBalanceSim } from '../battle/sim.js';
import { chooseBasicAttackAction, chooseGuardAction, confirmBattleOrderAction, getActiveSkillEntries, getSkillPreviewMeta, setBoostLevel, switchCommandTab } from '../ui/battleUI.js';
import { OW_MAP_MODES, allocatePlayerStat, continueFreeExploration, equipItem, getCarriedPetSlots, gmSkipCreation, gmSwitchPlayerJob, openOverworldMenu, openVictoryModal, resetDualBossChallenge, setBattleEntranceEnabled, setOverworldMapMode, setOverworldPartyView, switchCodexTab, switchSettingsTab, useFieldBagItem } from '../ui/menus.js';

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
          const guardianHealOk = p4.plannedActions?.[0]?.skill?.type === 'heal' && p4.boostLevel >= 1;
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
    }
  ];

  const allPass = checks.every(c => c.pass);
  console.table(checks.map(c => ({ 項目: c.name, 狀態: c.pass ? '✅ PASS' : '❌ FAIL', 詳情: c.detail })));
  return { allPass, passed: checks.filter(c => c.pass).length, total: checks.length, checks };
}
