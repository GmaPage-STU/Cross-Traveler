import * as THREE from 'three';
import { BESTIARY_CATALOG, CAPTURED_MONSTER_TEMPLATES, ENEMY_FORMATIONS, GAME_DATA, ITEM_CATALOG, PARTY_TEMPLATE, STATUS_META } from '../data/gameData.js';
import { GAME_RULES, PIXEL_ICONS, applyDerivedStatsToUnit, applyGuardDamageReduction, calcCaptureRate, calcCrystalMultiplier, clearUnitStatuses, ensureStatuses, findActiveGuardForTarget, formatCrystalLabel, getEnemyActionDef, getUnitBasicAttack, isAllyGuardSkill, isHealSkill, isSelfDefendSkill, recordBestiary, resolveGuardedHitSequence, resolveUnitCrystalElements, rollPetIndividualVariance, soundFX } from '../data/rules.js';
import { hooks } from '../core/hooks.js';
import { gameState, owKeys, rt, syncActivePetToBag } from '../core/state.js';
import { CommandDispatcher } from '../core/dispatcher.js';
import { createAnimatedBillboardUnit } from '../scene/sprites.js';
import { BATTLE_BOSS_SCALE_MULT, BATTLE_CENTER_STAGE_POS, BATTLE_ENEMY_SCALE_MULT, BATTLE_HERO_SCALE, BATTLE_HERO_X, BATTLE_HERO_Z, BATTLE_PET_SCALE, BATTLE_PET_X, BATTLE_PET_Z, TARGET_CAM_LOOK, computeBattleEntranceCameraPose, disposeObject3D, flushPendingQualityDowngrade, getBattleBaseCamPos, triggerDarkStageCast } from '../scene/threeScene.js';
import { resetOverworldJoystick, returnToOverworld } from '../world/overworld.js';
import { decideAITeammateAction, spawnSpeechBubble } from './ai.js';

export function initPartyBattleUnits() {
  if (gameState.partyInitialized && rt.partyState.length > 0) return;

  rt.partyState = JSON.parse(JSON.stringify(PARTY_TEMPLATE));
  rt.partyState.forEach((p) => {
    const eqMap = (p.id === 'p1' && !p.isAI) ? gameState.equipment : null;
    applyDerivedStatsToUnit(p, { fullRestore: true, equippedMap: eqMap });
    if (p.pet) applyDerivedStatsToUnit(p.pet, { fullRestore: true });
  });

  // 初始化玩家寵物背包 (放入初始水龍蜥，後續封印收服的新魔物皆會加入此陣列)
  if (gameState.capturedPets.length === 0 && rt.partyState[0]?.pet) {
    gameState.capturedPets.push(JSON.parse(JSON.stringify(rt.partyState[0].pet)));
    gameState.activePetId = rt.partyState[0].pet.id;
  }

  // 任務 3.13B：《大陸的霸者》4 組斜向雙排階梯站位（前排寵物＋後排主人，由左上向右下平行展開）
  const heroX = BATTLE_HERO_X;
  const heroZ = BATTLE_HERO_Z;
  const petX = BATTLE_PET_X;
  const petZ = BATTLE_PET_Z;

  rt.partyState.forEach((p, idx) => {
    ensureStatuses(p);
    p.boostLevel = 0;
    p.basePos = new THREE.Vector3(heroX[idx], 0, heroZ[idx]);
    p.battlePosition = { row: 'back', col: idx + 1 };
    const heroObj = createAnimatedBillboardUnit(p.id, BATTLE_HERO_SCALE);
    p.mesh = heroObj.mesh;
    p.animator = heroObj.animator;
    p.mesh.position.copy(p.basePos);
    rt.battleGroup.add(p.mesh);

    if (p.pet) {
      ensureStatuses(p.pet);
      p.pet.basePos = new THREE.Vector3(petX[idx], 0, petZ[idx]);
      p.pet.battlePosition = { row: 'front', col: idx + 1 };
      const petSpriteId = p.pet.sourceUnitId || p.pet.id;
      const petObj = createAnimatedBillboardUnit(petSpriteId, BATTLE_PET_SCALE, { isElite: Boolean(p.pet.isElite) });
      p.pet.mesh = petObj.mesh;
      p.pet.animator = petObj.animator;
      p.pet.mesh.position.copy(p.pet.basePos);
      if (p.pet.mirrorForParty) p.pet.mesh.scale.x = -1;
      p.pet.mesh.visible = p.hasPet && p.pet.hp > 0;
      rt.battleGroup.add(p.pet.mesh);
    }
  });

  if (typeof hooks.syncPlayerEquipmentStats === 'function') {
    hooks.syncPlayerEquipmentStats(rt.partyState[0]);
  }
  gameState.partyInitialized = true;
}


export function startBattleEncounter(formationOrPayload = 'boss_sand', keepPartyStatus = true, opts = {}) {
  const isPayloadObj = Boolean(formationOrPayload && typeof formationOrPayload === 'object' && Array.isArray(formationOrPayload.enemies));
  const formationKey = isPayloadObj ? (formationOrPayload.formationKey || 'random_encounter') : (formationOrPayload || 'boss_sand');
  gameState.activeFormationKey = formationKey;
  rt.activeEncounterPayload = isPayloadObj ? JSON.parse(JSON.stringify(formationOrPayload)) : null;
  if (!gameState.partyInitialized) initPartyBattleUnits();

  // 清除前一場戰鬥的敵方 3D 精靈並完整釋放幾何／材質／貼圖
  rt.enemyState.forEach(e => {
    if (e.mesh) {
      rt.battleGroup.remove(e.mesh);
      disposeObject3D(e.mesh);
      e.mesh = null;
    }
  });

  rt.turnNumber = 1;
  gameState.bossFirstEnrageDone = false;
  gameState.activeFormationKey = formationKey;

  // 重置或沿用 4 人小隊狀態，並歸位 3D 模型與清除殘留異常
  rt.partyState.forEach(p => {
    clearUnitStatuses(p);
    p.boostLevel = 0;
    if (!keepPartyStatus) {
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      p.bp = 1;
    } else {
      p.bp = Math.max(1, p.bp || 1);
    }
    const isInParty = p.inParty !== false;
    if (p.mesh) {
      p.mesh.position.copy(p.basePos);
      p.mesh.material.color.setHex(0xffffff);
      p.mesh.visible = isInParty && p.hp > 0;
      if (p.animator) p.animator.playState('idle');
    }
    if (p.pet) {
      clearUnitStatuses(p.pet);
      if (!keepPartyStatus) {
        p.pet.hp = p.pet.maxHp;
        p.pet.mp = p.pet.maxMp;
      }
      if (p.pet.mesh) {
        p.pet.mesh.position.copy(p.pet.basePos);
        p.pet.mesh.material.color.setHex(0xffffff);
        p.pet.mesh.visible = isInParty && p.hasPet && p.pet.hp > 0;
        if (p.pet.animator) p.pet.animator.playState('idle');
      }
    }
  });

  // 依動態編組或 GAME_DATA.formations 生成本場敵方魔物與 3D 投影弱點 HUD
  const formation = isPayloadObj
    ? formationOrPayload.enemies
    : (ENEMY_FORMATIONS[formationKey] || ENEMY_FORMATIONS.boss_sand);
  rt.enemyState = JSON.parse(JSON.stringify(formation));
  assignEnemyRollCallLabels(rt.enemyState);
  rt.enemyState.forEach((e) => applyDerivedStatsToUnit(e, { fullRestore: true }));

  const overlayEl = document.getElementById('enemy-overlays');
  if (overlayEl) overlayEl.innerHTML = '';

  rt.enemyState.forEach((e, eIdx) => {
    const spriteKey = e.spriteId || e.templateKey || e.id;
    if (!e.battlePosition || !e.battlePosition.row || !Number.isFinite(Number(e.battlePosition.col))) {
      e.battlePosition = { row: e.isBoss ? 'back' : 'front', col: e.isBoss ? 2 : Math.min(3, eIdx + 1) };
    }
    recordBestiary(spriteKey, 'seen');

    e.basePos = new THREE.Vector3(e.pos[0], e.pos[1], e.pos[2]);
    e.captured = false;
    e.broken = false;
    e.charging = false;

    const scaleFactor = (e.isBoss ? BATTLE_BOSS_SCALE_MULT : BATTLE_ENEMY_SCALE_MULT) * (e.slotScaleMult || 1.0);
    e.renderScale = Number(((e.scale || 1.65) * scaleFactor).toFixed(2));
    const enObj = createAnimatedBillboardUnit(spriteKey, e.renderScale, { isElite: Boolean(e.isElite) });
    e.mesh = enObj.mesh;
    e.animator = enObj.animator;
    e.mesh.position.copy(e.basePos);
    rt.battleGroup.add(e.mesh);

    if (overlayEl) {
      const chargeLabel = spriteKey === 'e6'
        ? '⚠️ 蓄力中：暗黑法老滅世咒！請破盾打斷！'
        : '⚠️ 蓄力中：荒漠毀滅沙暴！請破盾打斷！';
      const weakIcons = (e.weaknesses || []).map(w => `<div class="weak-icon">${PIXEL_ICONS[w] || ''}</div>`).join('');
      // 腳下 HUD：固定顯示護盾數字＋血條；名稱／水晶／捕獲率僅在被選中為目標時顯示
      const hud = document.createElement('div');
      hud.className = `enemy-hud${e.isElite ? ' is-elite' : ''}${rt.enemyState.length >= 5 ? ' is-crowd' : ''}`;
      hud.id = `hud-${e.id}`;
      hud.addEventListener('click', () => hooks.selectTarget(e.id));
      hud.innerHTML = `
        <div class="enemy-underfoot-row">
          <div class="shield-badge" id="eshield-${e.id}">${e.shield}</div>
          <div class="enemy-hp-mini"><div class="enemy-hp-mini-fill" id="ehp-${e.id}" style="width:100%"></div></div>
        </div>
        <div class="enemy-target-meta">
          <div class="enemy-name-tag">${e.name}</div>
        </div>
      `;
      overlayEl.appendChild(hud);

      // 頭頂 HUD：僅留弱點圖示一排與 Boss 蓄力警告（絕不遮住敵人本體）
      const hudTop = document.createElement('div');
      hudTop.className = `enemy-hud-top${e.isElite ? ' is-elite' : ''}${rt.enemyState.length >= 5 ? ' is-crowd' : ''}`;
      hudTop.id = `hud-top-${e.id}`;
      hudTop.addEventListener('click', () => hooks.selectTarget(e.id));
      hudTop.innerHTML = `
        <div class="boss-charge-badge" id="echarge-${e.id}">${chargeLabel}</div>
        <div class="weakness-strip">${weakIcons}</div>
      `;
      overlayEl.appendChild(hudTop);
    }
  });

  rt.currentTargetId = rt.enemyState[0]?.id || 'e1';

  const boss = rt.enemyState.find(e => e.isBoss);
  if (rt.bossChargeRing) {
    if (boss) {
      rt.bossChargeRing.position.set(boss.basePos.x, 0.04, boss.basePos.z);
      rt.bossChargeRing.scale.set(1.38, 1.38, 1);
    }
    rt.bossChargeRing.visible = false;
  }
  if (rt.sealGroundRing) rt.sealGroundRing.visible = false;
  if (typeof hooks.syncBattleTargetMarker === 'function') hooks.syncBattleTargetMarker(0);

  const entranceEnabled = (!opts || !opts.skipEntrance) && (!gameState.settings || gameState.settings.battleEntranceEnabled !== false);
  if (entranceEnabled) {
    startBattleEntrance(Boolean(boss), boss?.name || '');
  } else {
    finishBattleEntrance(true);
  }
}

const ROLLCALL_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

// 戰鬥打磨 1/6：為同名多隻敵人加上 A/B/C 編號並持久化於敵人實例（供入場報名與後續目標名牌共用）
export function assignEnemyRollCallLabels(enemies = []) {
  if (!Array.isArray(enemies) || enemies.length === 0) return enemies;
  const elitePrefix = GAME_DATA.encounters?.elite?.prefix || '';
  const suffixRe = /\s+[A-Z]$/;

  // 先標準化每隻敵人的基底顯示名（去除 A/B/C 尾碼與舊精英前綴，精英僅以顏色區分）
  const normalizedBases = enemies.map((e) => {
    let raw = String(e.baseName || e.name || '魔物').replace(suffixRe, '').trim();
    if (elitePrefix && raw.startsWith(elitePrefix)) raw = raw.slice(elitePrefix.length).trim();
    return raw;
  });

  const totals = {};
  normalizedBases.forEach((base) => {
    totals[base] = (totals[base] || 0) + 1;
  });

  const seen = {};
  enemies.forEach((e, idx) => {
    const fullBase = normalizedBases[idx];
    seen[fullBase] = (seen[fullBase] || 0) + 1;
    const suffix = totals[fullBase] > 1
      ? ROLLCALL_LETTERS[(seen[fullBase] - 1) % ROLLCALL_LETTERS.length]
      : '';
    e.baseName = fullBase;
    e.letterSuffix = suffix;
    e.name = suffix ? `${fullBase} ${suffix}` : fullBase;
    e.rollCallText = `「${e.name} 出現！」`;
  });
  return enemies;
}

export function clearBattleRollCall() {
  if (Array.isArray(rt.battleRollCallTimers)) {
    rt.battleRollCallTimers.forEach((tid) => clearTimeout(tid));
    rt.battleRollCallTimers = [];
  }
  if (typeof document !== 'undefined') {
    const box = document.getElementById('battle-rollcall');
    if (box) {
      box.classList.remove('open');
      box.innerHTML = '';
    }
  }
}

function _startBattleRollCall(enemies = [], intervalMs = 250) {
  clearBattleRollCall();
  if (typeof document === 'undefined') return;
  const box = document.getElementById('battle-rollcall');
  if (!box) return;
  const list = enemies.filter((e) => e && e.hp > 0);
  if (list.length === 0) return;

  box.classList.add('open');
  list.forEach((e, idx) => {
    const tid = setTimeout(() => {
      if (!rt.battleEntrance || !rt.battleEntrance.active) return;
      const line = document.createElement('div');
      line.className = `battle-rollcall-line${e.isBoss ? ' is-boss' : (e.isElite ? ' is-elite' : '')}`;
      line.dataset.enemyId = e.id || '';
      const dot = e.isBoss ? '🔥' : '▸';
      const text = e.rollCallText || `「${e.name} 出現！」`;
      line.innerHTML = `<span class="battle-rollcall-dot">${dot}</span><span>${text}</span>`;
      box.appendChild(line);
    }, idx * intervalMs);
    rt.battleRollCallTimers.push(tid);
  });
}

let _settlementListenersBound = false;
function _clearOverworldMovementInputs() {
  owKeys.up = false;
  owKeys.down = false;
  owKeys.left = false;
  owKeys.right = false;
  if (typeof resetOverworldJoystick === 'function') resetOverworldJoystick();
}
function _onSettlementDismissKey(ev) {
  if (!rt.battleSettlement || !rt.battleSettlement.active) return;
  ev.preventDefault();
  ev.stopPropagation();
  ev.stopImmediatePropagation();
  if (rt.battleSettlement.fading) return;
  if (performance.now() - rt.battleSettlement.openedAt < 180) return;
  dismissBattleSettlement();
}
function _onSettlementDismissPointer(ev) {
  if (!rt.battleSettlement || !rt.battleSettlement.active) return;
  ev.preventDefault();
  ev.stopPropagation();
  ev.stopImmediatePropagation();
  if (rt.battleSettlement.fading) return;
  const isCloseBtn = Boolean(ev.target && typeof ev.target.closest === 'function' && ev.target.closest('#btn-settlement-close'));
  if (!isCloseBtn && performance.now() - rt.battleSettlement.openedAt < 180) return;
  dismissBattleSettlement();
}
function _bindSettlementDismissListeners() {
  if (_settlementListenersBound || typeof window === 'undefined') return;
  _settlementListenersBound = true;
  window.addEventListener('keydown', _onSettlementDismissKey, true);
  window.addEventListener('pointerdown', _onSettlementDismissPointer, true);
}
function _unbindSettlementDismissListeners() {
  if (!_settlementListenersBound || typeof window === 'undefined') return;
  _settlementListenersBound = false;
  window.removeEventListener('keydown', _onSettlementDismissKey, true);
  window.removeEventListener('pointerdown', _onSettlementDismissPointer, true);
}

// 戰鬥打磨 1/6：勝利結算彈窗（5 秒自動淡出返地圖，期間點擊/按鍵即時關閉，淡出中不誤觸地圖移動）
export function showBattleSettlement(summary = {}) {
  const {
    totalGold = 0,
    totalExp = 0,
    levelUpNames = [],
    drops = [],
    durationMs = 5000,
    onClosed = null
  } = summary;

  // 若已有殘留狀態先清理計時器
  if (rt.battleSettlement) {
    if (rt.battleSettlement.autoTimer) clearTimeout(rt.battleSettlement.autoTimer);
    if (rt.battleSettlement.fadeTimer) clearTimeout(rt.battleSettlement.fadeTimer);
  }
  _clearOverworldMovementInputs();
  rt.isExecuting = true;

  const modal = typeof document !== 'undefined' ? document.getElementById('battle-settlement-modal') : null;
  if (modal) {
    const expEl = document.getElementById('settlement-exp');
    const goldEl = document.getElementById('settlement-gold');
    const dropsEl = document.getElementById('settlement-drops');
    const lvEl = document.getElementById('settlement-levelup');
    const hintEl = document.getElementById('settlement-hint');
    const fillEl = document.getElementById('settlement-progress-fill');

    if (expEl) expEl.textContent = `+${totalExp} EXP`;
    if (goldEl) goldEl.textContent = `+$${totalGold}`;
    if (dropsEl) {
      dropsEl.textContent = Array.isArray(drops) && drops.length > 0
        ? drops.join('、')
        : '無額外掉落';
    }
    if (lvEl) {
      if (Array.isArray(levelUpNames) && levelUpNames.length > 0) {
        lvEl.style.display = 'block';
        lvEl.textContent = `⬆️ 等級提升：${levelUpNames.join('、')}！`;
      } else {
        lvEl.style.display = 'none';
        lvEl.textContent = '';
      }
    }
    if (hintEl) {
      const secs = Math.max(1, Math.round(durationMs / 1000));
      hintEl.textContent = `${secs} 秒後自動淡出 · 點擊畫面或按任意鍵立即關閉`;
    }
    modal.classList.remove('fading');
    modal.classList.add('open');

    if (fillEl) {
      fillEl.style.transition = 'none';
      fillEl.style.transform = 'scaleX(1)';
      // 強制 reflow 後啟動 5 秒倒數進度條動畫
      void fillEl.offsetWidth;
      fillEl.style.transition = `transform ${durationMs}ms linear`;
      fillEl.style.transform = 'scaleX(0)';
    }
  }

  const autoTimer = setTimeout(() => {
    dismissBattleSettlement();
  }, durationMs);

  rt.battleSettlement = {
    active: true,
    fading: false,
    openedAt: performance.now(),
    durationMs,
    onClosed: typeof onClosed === 'function' ? onClosed : null,
    autoTimer,
    fadeTimer: null
  };
  _bindSettlementDismissListeners();
  return { ok: true, totalGold, totalExp, levelUpNames, drops, durationMs };
}

export function dismissBattleSettlement(options = {}) {
  const st = rt.battleSettlement;
  if (!st || !st.active) return false;
  const immediate = Boolean(options.immediate);
  const onClosed = st.onClosed;

  if (st.fading && !immediate) return false;
  if (st.autoTimer) {
    clearTimeout(st.autoTimer);
    st.autoTimer = null;
  }
  if (st.fadeTimer) {
    clearTimeout(st.fadeTimer);
    st.fadeTimer = null;
  }

  st.fading = true;
  _clearOverworldMovementInputs();
  // 淡出期間鎖定大世界輸入，避免誤觸移動或互動
  rt.owInputLockUntil = performance.now() + 700;

  const modal = typeof document !== 'undefined' ? document.getElementById('battle-settlement-modal') : null;
  const finalize = () => {
    if (modal) {
      modal.classList.remove('open');
      modal.classList.remove('fading');
    }
    _unbindSettlementDismissListeners();
    rt.battleSettlement = null;
    rt.isExecuting = false;
    _clearOverworldMovementInputs();
    rt.owInputLockUntil = performance.now() + 280;
    if (typeof onClosed === 'function') {
      onClosed();
    }
  };

  if (immediate || !modal) {
    finalize();
  } else {
    modal.classList.add('fading');
    st.fadeTimer = setTimeout(finalize, 340);
  }
  return true;
}

let _entranceSkipBound = false;
function _onEntranceSkipKey(ev) {
  if (!rt.battleEntrance || !rt.battleEntrance.active) return;
  if (ev.key === ' ' || ev.key === 'Enter' || ev.key === 'Escape') {
    ev.preventDefault();
    skipBattleEntrance();
  }
}
function _onEntranceSkipPointer() {
  if (!rt.battleEntrance || !rt.battleEntrance.active) return;
  // 稍微防呆：避免與觸發遇敵的同一次點擊重疊
  if (performance.now() - rt.battleEntrance.startTime < 120) return;
  skipBattleEntrance();
}
function _bindEntranceSkipListeners() {
  if (_entranceSkipBound || typeof window === 'undefined') return;
  _entranceSkipBound = true;
  window.addEventListener('keydown', _onEntranceSkipKey, true);
  window.addEventListener('pointerdown', _onEntranceSkipPointer, true);
}
function _unbindEntranceSkipListeners() {
  if (!_entranceSkipBound || typeof window === 'undefined') return;
  _entranceSkipBound = false;
  window.removeEventListener('keydown', _onEntranceSkipKey, true);
  window.removeEventListener('pointerdown', _onEntranceSkipPointer, true);
}

export function getBattleEntranceState() {
  const ent = rt.battleEntrance;
  if (!ent || !ent.active) {
    return { active: false, camPhase: 'idle', progress: 0, isBoss: false, useIntroCam: false };
  }
  const elapsed = Math.max(0, performance.now() - ent.startTime);
  return {
    active: true,
    camPhase: ent.camPhase || 'center',
    progress: Number(Math.min(1, elapsed / Math.max(1, ent.durationMs)).toFixed(3)),
    isBoss: Boolean(ent.isBoss),
    useIntroCam: Boolean(ent.useIntroCam),
    durationMs: ent.durationMs
  };
}

export function startBattleEntrance(isBoss = false, bossName = '') {
  const cfg = GAME_RULES.battleEntrance || {};
  const trCfg = GAME_RULES.battleTransition || {};
  const phaseCfg = trCfg.entranceCameraPhases || {};
  // Boss 版與普通版採用相同節奏唔加長，總時長控制在約 2–3 秒內（含漩渦 0.74s + 黑屏 0.14s + 入場 1.85s ≈ 2.73s）
  const baseDurationMs = isBoss ? Number(cfg.bossDurationMs || 1750) : Number(cfg.normalDurationMs || 1750);
  const aliveEnemies = rt.enemyState.filter((e) => e && e.hp > 0);
  const rollCallIntervalMs = aliveEnemies.length >= 5 ? 190 : 240;
  const durationMs = Math.max(baseDurationMs, Math.max(0, aliveEnemies.length - 1) * rollCallIntervalMs + 580);
  const pOffX = Number(cfg.partyOffsetX ?? 5.4);
  const pOffZ = Number(cfg.partyOffsetZ ?? 1.35);
  const eOffX = Number(cfg.enemyOffsetX ?? -5.4);
  const eOffZ = Number(cfg.enemyOffsetZ ?? 0.45);
  const staggerMs = Number(cfg.staggerMs ?? 75);
  const walkBobAmp = Number(cfg.walkBobAmp ?? 0.14);

  const actors = [];
  let pIdx = 0;
  let pSumX = 0, pSumZ = 0, pCount = 0;
  rt.partyState.forEach((p) => {
    const isInParty = p.inParty !== false;
    if (p.mesh && isInParty && p.hp > 0) {
      const startPos = p.basePos.clone().add(new THREE.Vector3(pOffX, 0, pOffZ));
      p.mesh.position.copy(startPos);
      actors.push({ unit: p, startPos, endPos: p.basePos.clone(), delay: pIdx * staggerMs });
      pSumX += p.basePos.x; pSumZ += p.basePos.z; pCount++;
      pIdx++;
    }
    if (p.pet && p.pet.mesh && isInParty && p.hasPet && p.pet.hp > 0) {
      const startPos = p.pet.basePos.clone().add(new THREE.Vector3(pOffX, 0, pOffZ));
      p.pet.mesh.position.copy(startPos);
      actors.push({ unit: p.pet, startPos, endPos: p.pet.basePos.clone(), delay: pIdx * staggerMs });
      pSumX += p.pet.basePos.x; pSumZ += p.pet.basePos.z; pCount++;
      pIdx++;
    }
  });

  let eSumX = 0, eSumZ = 0, eCount = 0, bossRenderScale = 3.4;
  rt.enemyState.forEach((e, eIdx) => {
    if (e.mesh && e.hp > 0) {
      const startPos = e.basePos.clone().add(new THREE.Vector3(eOffX, 0, eOffZ));
      e.mesh.position.copy(startPos);
      actors.push({ unit: e, startPos, endPos: e.basePos.clone(), delay: eIdx * staggerMs });
      eSumX += e.basePos.x; eSumZ += e.basePos.z; eCount++;
      if (e.isBoss && e.renderScale) bossRenderScale = e.renderScale;
    }
  });

  const partyCenter = pCount > 0 ? { x: pSumX / pCount, y: 1.0, z: pSumZ / pCount } : { x: 3.6, y: 1.0, z: -0.75 };
  const enemyCenter = eCount > 0 ? { x: eSumX / eCount, y: 1.05, z: eSumZ / eCount } : { x: -3.2, y: 1.05, z: -0.4 };

  const reducedMotion = Boolean(gameState.settings && gameState.settings.reducedMotion);
  const battleCamOn = !gameState.settings || gameState.settings.battleCameraEnabled !== false;
  const useIntroCam = !reducedMotion && battleCamOn;
  const initialPhase = useIntroCam ? 'party' : 'center';

  const savedCamPos = getBattleBaseCamPos();
  const entObj = {
    active: true,
    isBoss,
    isCrowd: aliveEnemies.length >= 5,
    bossRenderScale,
    partyCenter,
    enemyCenter,
    useIntroCam,
    camPhase: initialPhase,
    partyEndRatio: Number(phaseCfg.partyEndRatio ?? 0.35),
    enemyEndRatio: Number(phaseCfg.enemyEndRatio ?? 0.72),
    startTime: performance.now(),
    durationMs,
    walkBobAmp,
    savedCamPos,
    actors
  };
  rt.battleEntrance = entObj;

  // 在黑屏淡出前直接將鏡頭對齊初始入場視角（正常模式：我方特寫；減少動態：固定中央）
  const initPose = computeBattleEntranceCameraPose(initialPhase, entObj);
  rt.desiredCamPos.copy(initPose.pos);
  rt.desiredCamLook.copy(initPose.look);
  if (rt.camera) rt.camera.position.copy(initPose.pos);
  if (rt.currentCamLook) rt.currentCamLook.copy(initPose.look);

  if (isBoss && !reducedMotion && (!gameState.settings || gameState.settings.vfxEnabled !== false)) {
    rt.camShakeTime = 0.22;
    rt.camShakeIntensity = 0.06;
  }

  rt.isExecuting = true;
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.add('battle-entrance-active');
    const drawer = document.getElementById('command-drawer');
    if (drawer) drawer.style.display = 'none';
    const startBtn = document.getElementById('start-turn-btn');
    if (startBtn) startBtn.disabled = true;

    const banner = document.getElementById('battle-entrance-banner');
    const titleEl = document.getElementById('battle-entrance-title');
    if (banner && titleEl) {
      titleEl.textContent = isBoss
        ? (bossName ? `🔥 強敵現身！【${bossName}】` : (cfg.bossBannerText || '🔥 強敵現身！BOSS 戰開始！'))
        : (cfg.normalBannerText || '⚔️ 遭遇敵群！全員就位！');
      banner.classList.toggle('boss', isBoss);
      banner.classList.add('open');
    }
  }

  _startBattleRollCall(aliveEnemies, rollCallIntervalMs);
  _bindEntranceSkipListeners();
}

export function updateBattleEntrance(nowMs = performance.now()) {
  const ent = rt.battleEntrance;
  if (!ent || !ent.active) return;

  const elapsed = Math.max(0, nowMs - ent.startTime);
  const progress = Math.min(1, elapsed / Math.max(1, ent.durationMs));
  const moveSpan = Math.max(320, ent.durationMs - 240);

  ent.actors.forEach(({ unit, startPos, endPos, delay }) => {
    if (!unit.mesh) return;
    const raw = (elapsed - delay) / Math.max(260, moveSpan - delay * 0.45);
    const u = Math.max(0, Math.min(1, raw));
    if (u >= 1) {
      unit.mesh.position.copy(endPos);
    } else {
      const ease = 1 - Math.pow(1 - u, 3);
      const bob = Math.abs(Math.sin(u * Math.PI * 3.5)) * ent.walkBobAmp * (1 - u * 0.25);
      unit.mesh.position.set(
        startPos.x + (endPos.x - startPos.x) * ease,
        endPos.y + bob,
        startPos.z + (endPos.z - startPos.z) * ease
      );
    }
  });

  // 戰鬥打磨 6b：非線性誇張三段入場 Pan（我方大特寫微 Zoom-out → 高速橫掃敵方 → 拉遠緩停回中央）
  const pose = ent.useIntroCam
    ? computeBattleEntranceCameraPose(progress, ent)
    : computeBattleEntranceCameraPose('center', ent);
  ent.camPhase = pose.phase;
  rt.desiredCamPos.copy(pose.pos);
  rt.desiredCamLook.copy(pose.look);

  if (elapsed >= ent.durationMs) {
    finishBattleEntrance(false);
  }
}

export function finishBattleEntrance(immediate = false) {
  const ent = rt.battleEntrance;
  _unbindEntranceSkipListeners();
  clearBattleRollCall();

  // 確保敵我全體與寵物精準歸位至陣位 basePos 並回復待機動畫
  rt.partyState.forEach((p) => {
    if (p.mesh && p.basePos) p.mesh.position.copy(p.basePos);
    if (p.animator) p.animator.playState('idle');
    if (p.pet && p.pet.mesh && p.pet.basePos) p.pet.mesh.position.copy(p.pet.basePos);
    if (p.pet && p.pet.animator) p.pet.animator.playState('idle');
  });
  rt.enemyState.forEach((e) => {
    if (e.mesh && e.basePos) e.mesh.position.copy(e.basePos);
    if (e.animator) e.animator.playState('idle');
  });

  const basePos = getBattleBaseCamPos();
  rt.desiredCamPos.copy(basePos);
  rt.desiredCamLook.copy(TARGET_CAM_LOOK);
  if (immediate) {
    if (rt.camera) rt.camera.position.copy(basePos);
    if (rt.currentCamLook) rt.currentCamLook.copy(TARGET_CAM_LOOK);
  }
  rt.battleEntrance = null;

  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.remove('battle-entrance-active');
    const banner = document.getElementById('battle-entrance-banner');
    if (banner) {
      banner.classList.remove('open');
      banner.classList.remove('boss');
    }
  }

  prepareCommandPhase();
}

export function skipBattleEntrance() {
  if (!rt.battleEntrance || !rt.battleEntrance.active) return false;
  finishBattleEntrance(true);
  return true;
}

// 任務 1.4 / 4D: 統一戰鬥指令派發層 — 收攏本地操作、AI 決策與未來 WebSocket 遠端封包

export function prepareCommandPhase() {
  rt.isExecuting = false;
  rt.activeActingUnitId = null;
  rt.activeActingRowIdx = -1;
  rt.previewTargetId = null;
  rt.battleCamActionOverride = false;
  if (typeof document !== 'undefined' && document.body) document.body.classList.remove('battle-executing');
  flushPendingQualityDowngrade();
  const startBtn = document.getElementById('start-turn-btn');
  if (startBtn) { startBtn.disabled = false; startBtn.classList.remove('is-ready'); }
  document.getElementById('command-drawer').style.display = 'block';
  document.getElementById('turn-num').innerText = rt.turnNumber;
  CommandDispatcher.resetTurn(rt.turnNumber);
  rt.lastSyncedCaptainSealTargetId = null;

  // 任務 2.1.1：組裝回合預設指令前先校正 currentTargetId，避免殘留上一回合已陣亡敵人 ID 導致人寵合擊漏判
  const validTarget = rt.enemyState.find(e => e.id === rt.currentTargetId && e.hp > 0) || rt.enemyState.find(e => e.hp > 0);
  if (validTarget) {
    rt.currentTargetId = validTarget.id;
  }

  rt.attackTargetMode = 'enemy';
  rt.selectableQueue = [];
  rt.partyState.forEach((p, idx) => {
    if (p.inParty === false || p.hp <= 0) return;
    if (!p.isAI) {
      CommandDispatcher.setBoost(p, 0, 'local');
      const defaultSkill = getUnitBasicAttack(p) || p.skills[0];
      if (p.hasPet && p.pet && p.pet.hp > 0) {
        const petDefaultSkill = getUnitBasicAttack(p.pet) || p.pet.skills[0];
        const petPetrified = ensureStatuses(p.pet).petrify > 0;
        p.plannedActions = [{ actor: p, isPet: false }];
        p.pet.plannedAction = { actor: p.pet, owner: p, isPet: true };
        CommandDispatcher.submit(p.id, p.plannedActions[0], { skill: defaultSkill, targetId: rt.currentTargetId }, 'local');
        CommandDispatcher.submit(p.id, p.pet.plannedAction, { skill: petDefaultSkill, targetId: rt.currentTargetId }, 'local');
        p.plannedActions[0].userConfirmed = false;
        p.pet.plannedAction.userConfirmed = petPetrified;
        rt.selectableQueue.push({ rowIdx: idx, unit: p, actionRef: p.plannedActions[0], title: `👑 ${p.name} [主控]` });
        if (!petPetrified) {
          rt.selectableQueue.push({ rowIdx: idx, unit: p.pet, actionRef: p.pet.plannedAction, title: `🐾 ${p.pet.name} [主控寵物]` });
        }
      } else {
        p.plannedActions = [{ actor: p, isPet: false }, { actor: p, isPet: false }];
        CommandDispatcher.submit(p.id, p.plannedActions[0], { skill: defaultSkill, targetId: rt.currentTargetId }, 'local');
        CommandDispatcher.submit(p.id, p.plannedActions[1], { skill: p.skills[1], targetId: rt.currentTargetId }, 'local');
        p.plannedActions[0].userConfirmed = false;
        p.plannedActions[1].userConfirmed = false;
        rt.selectableQueue.push({ rowIdx: idx, unit: p, actionRef: p.plannedActions[0], title: `👑 ${p.name} [第 1 動]` });
        rt.selectableQueue.push({ rowIdx: idx, unit: p, actionRef: p.plannedActions[1], title: `👑 ${p.name} [第 2 動・收寵]` });
      }
    } else {
      decideAITeammateAction(p);
      if (p.aiQuote && p.mesh) spawnSpeechBubble(p.mesh.position, p.aiQuote, idx * 200);
    }
  });

  rt.currentSelectIdx = 0;
  hooks.renderPartyPanel();
  hooks.renderCommandDrawer();
  if (typeof hooks.syncBattleDescBar === 'function') hooks.syncBattleDescBar();
  hooks.renderTurnOrderTrack();
}


export const sleep = (ms) => new Promise(r => setTimeout(r, ms / rt.speedMult));

export async function executeTurn() {
  if (rt.isExecuting || rt.battleEntrance?.active) return;
  if (typeof hooks.closeBattleOrdersMenu === 'function') hooks.closeBattleOrdersMenu();
  if (typeof hooks.closeMobilePartyCard === 'function') hooks.closeMobilePartyCard();
  if (typeof hooks.closeCommandPopovers === 'function') hooks.closeCommandPopovers();
  if (typeof document !== 'undefined' && document.body) document.body.classList.add('battle-executing');
  if (typeof hooks.syncBattleDescBar === 'function') hooks.syncBattleDescBar();
  soundFX.play('ui');
  rt.isExecuting = true;
  rt.previewTargetId = null;
  rt.battleCamActionOverride = false;
  gameState.stats.totalTurns += 1;
  const startBtnExec = document.getElementById('start-turn-btn');
  if (startBtnExec) { startBtnExec.disabled = true; startBtnExec.classList.remove('is-ready'); }
  document.getElementById('command-drawer').style.display = 'none';

  // 透過 CommandDispatcher 統一組裝並依敏捷排序本回合行動佇列
  const actionQueue = CommandDispatcher.buildTurnQueue(rt.partyState, rt.enemyState);

  // 任務 2.6.3 + 技能系統第 2 輪：回合確認後即刻生效自保防禦姿態與護衛擋刀（依行動佇列順序登錄，持續 1 回合）
  rt.partyState.forEach(p => {
    if (p.inParty === false) { p.isGuarding = false; if (p.pet) p.pet.isGuarding = false; return; }
    p.isGuarding = Boolean(p.hp > 0 && p.plannedActions?.some(a => a.skill?.isGuard));
    if (p.hasPet && p.pet) {
      p.pet.isGuarding = Boolean(p.pet.hp > 0 && p.pet.plannedAction?.skill?.isGuard);
    }
  });
  const activeGuards = [];
  for (const qAct of actionQueue) {
    if (qAct.isEnemy || !qAct.actor || qAct.actor.hp <= 0) continue;
    if (isAllyGuardSkill(qAct.skill)) {
      const targetAllyId = qAct.allyTargetId || qAct.targetId || qAct.owner?.id || null;
      if (targetAllyId && targetAllyId !== qAct.actor.id) {
        activeGuards.push({
          guardUnit: qAct.actor,
          targetId: targetAllyId,
          skill: qAct.skill,
          guardProfile: qAct.skill.guardProfile
        });
      }
    }
  }
  rt.activeGuards = activeGuards;

  rt.activeActingUnitId = null;
  rt.activeActingRowIdx = -1;
  hooks.renderPartyPanel();

  for (const act of actionQueue) {
    if (act.actor.hp <= 0) continue;
    if (rt.enemyState.every(e => e.hp <= 0)) break;

    const actingRowIdx = act.isEnemy
      ? -1
      : rt.partyState.findIndex(p => p && (p.id === act.actor.id || (p.pet && p.pet.id === act.actor.id)));
    rt.activeActingUnitId = act.actor.id;
    rt.activeActingRowIdx = actingRowIdx;
    hooks.renderPartyPanel();
    hooks.renderTurnOrderTrack(act.actor.id);
    if (act.isEnemy) {
      await runEnemyAction(act.actor);
    } else {
      await runPlayerOrPetAction(act);
    }
    hooks.renderPartyPanel();
    await sleep(280);
  }

  rt.activeActingUnitId = null;
  rt.activeActingRowIdx = -1;
  hooks.renderPartyPanel();

  // 回合結束：破防復原、BP 恢復 (單人二動回 2 BP，帶寵回 1 BP)
  const rCombat = GAME_RULES.combat;
  rt.enemyState.forEach(e => {
    if (e.hp > 0 && e.broken) {
      e.broken = false;
      e.shield = e.maxShield;
    }
  });
  rt.activeGuards = [];
  rt.partyState.forEach(p => {
    p.isGuarding = false;
    if (p.pet) p.pet.isGuarding = false;
    if (p.inParty !== false && p.hp > 0) {
      p.bp = Math.min(rCombat.maxBp, p.bp + (p.hasPet ? rCombat.bpGainWithPet : rCombat.bpGainSolo));
    }
  });

  // Sprint 4 (Step 1): 回合末異常狀態結算（劇毒扣最大 HP 比例 ＋ 倒數遞減）
  const partyAllUnits = [];
  rt.partyState.forEach(p => {
    if (p.inParty === false) return;
    partyAllUnits.push(p);
    if (p.hasPet && p.pet) partyAllUnits.push(p.pet);
  });
  for (const unit of partyAllUnits) {
    if (!unit || unit.hp <= 0) continue;
    const st = ensureStatuses(unit);
    if (st.poison > 0) {
      const poisonDmg = Math.max(1, Math.round(unit.maxHp * rCombat.poisonMaxHpRatio));
      unit.hp = Math.max(1, Math.round(unit.hp - poisonDmg));
      if (unit.mesh) {
        rt.vfxEngine.spawn('status_poison', unit.mesh.position, { scale: 1.8, silent: true, yOffset: 0.9 });
        hooks.spawnDamagePopup(unit.mesh.position, `🟣 劇毒 -${poisonDmg}`, 'poison-txt');
      }
      st.poison = Math.max(0, st.poison - 1);
      await sleep(220);
    }
    if (st.petrify > 0) st.petrify = Math.max(0, st.petrify - 1);
    if (st.confuse > 0) st.confuse = Math.max(0, st.confuse - 1);
  }
  hooks.renderPartyPanel();

  // Sprint 1A + Sprint 4(Step 2): BOSS 蓄力狂暴判定 (沙魔 BOSS 與暗黑法老 BOSS 支援兩段蓄力與召喚侍從)
  const boss = rt.enemyState.find(e => e.isBoss && e.hp > 0);
  if (boss && !boss.broken && !boss.charging) {
    const hpTrigger = !gameState.bossFirstEnrageDone && (boss.hp / boss.maxHp <= rCombat.bossChargeHpRatio);
    const turnTrigger = (rt.turnNumber % rCombat.bossChargeTurnInterval === 0);
    if (hpTrigger || turnTrigger) {
      boss.charging = true;
      if (hpTrigger) gameState.bossFirstEnrageDone = true;
      // 蓄力期間調整護盾上限，確保 4 人小隊能在 1 回合內集火破防打斷
      boss.shield = Math.max(1, Math.min(boss.shield, rCombat.bossChargeShieldCap));
      // 若為地下遺跡暗黑法老 (e6)，進入蓄力時額外復甦 1 名倒下的護衛幽靈／石魔像
      let summonMsg = '';
      if (boss.spriteId === 'e6') {
        const fallenMinion = rt.enemyState.find(e => !e.isBoss && e.hp <= 0 && !e.captured);
        if (fallenMinion) {
          fallenMinion.hp = Math.max(1, Math.round(fallenMinion.maxHp * 0.55));
          fallenMinion.shield = fallenMinion.maxShield;
          fallenMinion.broken = false;
          if (fallenMinion.mesh) fallenMinion.mesh.visible = true;
          rt.vfxEngine.spawn('seal_card', fallenMinion.mesh.position, { scale: 2.4, lightColor: '#e040fb', silent: true, yOffset: 1.0 });
          hooks.spawnDamagePopup(fallenMinion.mesh.position, '👻 亡靈復甦！', 'confuse-txt');
          summonMsg = ` 並復甦了【${fallenMinion.name}】！`;
        }
      }

      const ultName = boss.spriteId === 'e6' ? '【暗黑法老滅世咒】' : '【毀滅沙暴】';
      rt.vfxEngine.spawn('flame_slash', boss.mesh.position, {
        scale: 3.1,
        lightColor: boss.spriteId === 'e6' ? '#e040fb' : '#ff1744',
        silent: true,
        yOffset: 1.2
      });
      hooks.spawnDamagePopup(boss.mesh.position, boss.spriteId === 'e6' ? '⚠️ 法老滅世蓄力！' : '⚠️ 沙塵毀滅蓄力！', 'break-txt');
      hooks.showBanner(`⚠️ 警告！${boss.name} 開始蓄力${ultName}${summonMsg}請於本回合內破盾打斷！`);
      await sleep(750);
    }
  }

  rt.desiredCamPos.copy(getBattleBaseCamPos());
  rt.desiredCamLook.copy(TARGET_CAM_LOOK);

  if (rt.enemyState.every(e => e.hp <= 0)) {
    // 任務 2.2.3 + Sprint 3/4: 戰後結算戰績、雙 BOSS 討伐紀錄、金幣、EXP、圖鑑與忠誠度
    gameState.stats.wins += 1;
    rt.enemyState.forEach(e => {
      if (!e.captured) recordBestiary(e.spriteId || e.templateKey || e.id, 'defeated');
      const bossKey = e.spriteId || e.templateKey || e.id;
      if (e.isBoss && Object.prototype.hasOwnProperty.call(gameState.defeatedBosses, bossKey)) {
        gameState.defeatedBosses[bossKey] = true;
      }
    });
    const p1 = rt.partyState[0];
    if (p1 && p1.hasPet && p1.pet && p1.pet.hp > 0) {
      p1.pet.loyalty = Math.min(
        GAME_RULES.loyalty.max,
        (p1.pet.loyalty ?? GAME_RULES.loyalty.max) + GAME_RULES.loyalty.victoryGain
      );
    }

    const totalGold = rt.enemyState.reduce((sum, e) => sum + (e.goldReward || 50), 0);
    const totalExp = rt.enemyState.reduce((sum, e) => sum + (e.expReward || 40), 0);
    gameState.gold += totalGold;
    const levelUpNames = grantBattleExpToParty(totalExp);
    hooks.renderPartyPanel();

    const capturedDrops = rt.enemyState
      .filter(e => e.captured)
      .map(e => `🃏 已封印：${e.baseName || e.name}`);
    const itemDrops = rt.enemyState
      .flatMap(e => Array.isArray(e.dropItems) ? e.dropItems : [])
      .filter(Boolean);
    const drops = [...capturedDrops, ...itemDrops];

    soundFX.play(levelUpNames.length > 0 ? 'camp_rest' : 'heal');
    const lvText = levelUpNames.length > 0 ? ` ｜ ⬆️ 升級：${levelUpNames.join('、')}！` : '';
    hooks.showBanner(`🎉 戰鬥勝利！獲得 💰 $${totalGold}、⭐ ${totalExp} EXP${lvText}`);
    returnToOverworld(true, false, { totalGold, totalExp, levelUpNames, drops, durationMs: 5000 });
    return;
  }

  if (rt.partyState.every(p => p.hp <= 0)) {
    hooks.showBanner('💫 小隊全滅！即將傳送回沙漠營火免費恢復 HP...');
    setTimeout(() => returnToOverworld(false, true), 1500);
    return;
  }

  rt.turnNumber++;
  prepareCommandPhase();
}
// Sprint 3: 簡化等級／EXP 系統結算函式 (統一讀取 GAME_RULES.exp 升級曲線參數)
export function applyExpToUnit(unit, expGain) {
  if (!unit) return false;
  const rExp = GAME_RULES.exp;
  unit.lv = unit.lv || 1;
  unit.exp = (unit.exp || 0) + expGain;
  unit.nextExp = unit.nextExp || 100;
  unit.atkMult = unit.atkMult || 1.0;

  let leveledUp = false;
  while (unit.lv < rExp.maxLevel && unit.exp >= unit.nextExp) {
    unit.exp -= unit.nextExp;
    unit.lv += 1;
    unit.nextExp = Math.round(unit.nextExp * rExp.nextExpGrowth);
    // 任務 3.3.1：主角升級時獲得 +1 可分配能力點數
    if (unit.id === 'p1' && !unit.isAI) {
      hooks.ensurePlayerStatState(unit);
      unit.statPoints += 1;
    }
    const eqMap = (unit.id === 'p1' && !unit.isAI) ? gameState.equipment : null;
    applyDerivedStatsToUnit(unit, { fullRestore: true, equippedMap: eqMap });
    leveledUp = true;
  }
  return leveledUp;
}

export function grantBattleExpToParty(expGain) {
  const leveled = [];
  rt.partyState.forEach(p => {
    if (p.inParty === false) return;
    if (p.hp > 0 && applyExpToUnit(p, expGain)) {
      leveled.push(`${p.name.slice(0, 2)}(Lv.${p.lv})`);
      if (p.mesh) hooks.spawnDamagePopup(p.mesh.position, `⬆️ LEVEL UP! Lv.${p.lv}`, 'seal-txt');
    }
    if (p.hasPet && p.pet && p.pet.hp > 0 && applyExpToUnit(p.pet, expGain)) {
      leveled.push(`${p.pet.name}(Lv.${p.pet.lv})`);
      if (p.pet.mesh) hooks.spawnDamagePopup(p.pet.mesh.position, `⬆️ 寵物升級 Lv.${p.pet.lv}`, 'seal-txt');
    }
  });
  // 同步玩家出戰寵物最新等級、血魔與忠誠度回背包
  syncActivePetToBag();
  if (typeof hooks.syncPlayerStatBadge === 'function') hooks.syncPlayerStatBadge();
  return leveled;
}

// Sprint 1B: 精靈盟約封印卡投擲與收服演出
// ============================================================================
// 任務 3.13B：行動單位平滑出列至舞台中央與技能橫幅演出
// ============================================================================
export function showBattleSkillBanner(text) {
  const el = typeof document !== 'undefined' ? document.getElementById('battle-skill-banner') : null;
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('visible', Boolean(text));
}

export function hideBattleSkillBanner() {
  const el = typeof document !== 'undefined' ? document.getElementById('battle-skill-banner') : null;
  if (!el) return;
  el.classList.remove('visible');
}

export function getCenterStageCastPos(targetUnit = null) {
  const pos = BATTLE_CENTER_STAGE_POS.clone();
  if (targetUnit && targetUnit.basePos) {
    pos.z = Math.max(-0.65, Math.min(0.55, targetUnit.basePos.z * 0.32));
  }
  return pos;
}

export function moveUnitToStagePos(unit, targetPos, durationMs = 210) {
  return new Promise((resolve) => {
    if (!unit || !unit.mesh || !targetPos) {
      resolve();
      return;
    }
    const startPos = unit.mesh.position.clone();
    const scaledMs = Math.max(60, durationMs / Math.max(0.5, typeof rt.speedMult === 'number' ? rt.speedMult : 1));
    const startTime = performance.now();
    if (unit.animator && typeof unit.animator.playState === 'function') {
      unit.animator.playState('walk');
    }
    const step = (now) => {
      const t = Math.min(1, (now - startTime) / scaledMs);
      const ease = 1 - Math.pow(1 - t, 3);
      unit.mesh.position.lerpVectors(startPos, targetPos, ease);
      unit.mesh.position.y = Math.sin(t * Math.PI) * 0.14;
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        unit.mesh.position.copy(targetPos);
        unit.mesh.position.y = targetPos.y || 0;
        resolve();
      }
    };
    requestAnimationFrame(step);
  });
}
export async function runSealCardAction(act) {
  const actor = act.actor;
  if (gameState.sealCards <= 0) {
    hooks.showBanner('🃏 封印卡數量不足！');
    await sleep(400);
    return;
  }
  if (!hooks.canCarryMorePets()) {
    soundFX.play('seal_fail');
    hooks.showBanner(`🐾 五行寵物位已滿（${hooks.MAX_CARRIED_PETS}/${hooks.MAX_CARRIED_PETS}），請先到營火放生閒置寵物再收服！`);
    await sleep(450);
    return;
  }

  let target = rt.enemyState.find(e => e.id === act.targetId && e.hp > 0);
  if (!target || target.isBoss) {
    target = rt.enemyState.find(e => e.hp > 0 && !e.isBoss);
  }
  if (!target) {
    soundFX.play('seal_fail');
    hooks.showBanner('🚫 場上沒有可封印的目標魔物！');
    await sleep(450);
    return;
  }

  gameState.sealCards--;
  const rate = calcCaptureRate(target);
  const origPos = actor.basePos.clone();
  const centerPos = getCenterStageCastPos(target);
  await moveUnitToStagePos(actor, centerPos, 200);
  showBattleSkillBanner('投擲封印卡');
  if (actor.animator) actor.animator.playState('attack');
  hooks.showBanner(`🃏 ${actor.name} 投出【精靈盟約封印卡】！（捕獲成功率 ${rate}%）`);

  if (!gameState.settings || gameState.settings.battleCameraEnabled !== false) {
    rt.battleCamActionOverride = true;
    rt.desiredCamPos.set(target.basePos.x + 2.5, 4.0, target.basePos.z + 8.0);
    rt.desiredCamLook.copy(target.basePos).add(new THREE.Vector3(0, 0.9, 0));
  }

  if (rt.sealGroundRing) {
    rt.sealGroundRing.position.set(target.basePos.x, 0.05, target.basePos.z);
    rt.sealGroundRing.visible = true;
  }
  rt.vfxEngine.spawn('seal_card', target.mesh.position, {
    startPos: actor.mesh.position,
    yOffset: target.scale * 0.5
  });
  await sleep(460);

  // 經典封印 3 次跳動判定
  for (let i = 1; i <= 3; i++) {
    soundFX.play('seal_tick');
    target.mesh.scale.setScalar(0.85);
    await sleep(160);
    target.mesh.scale.setScalar(1.0);
    await sleep(180);
  }

  const success = (Math.random() * 100) < rate;
  if (success) {
    soundFX.play('seal_success');
    const key = target.templateKey || target.spriteId || 'e2';
    const tpl = CAPTURED_MONSTER_TEMPLATES[key] || CAPTURED_MONSTER_TEMPLATES.e2;
    const newPet = JSON.parse(JSON.stringify(tpl));

    // Sprint 4 (Step 3): 允許保留同種魔物多隻獨立個體 (可於營火放生換金幣)
    const sameSpeciesCount = gameState.capturedPets.filter(cp => cp.sourceUnitId === key).length;
    newPet.id = `cap_${key}_${++gameState.petUidCounter}`;
    if (sameSpeciesCount > 0) {
      newPet.name = `${tpl.name} #${sameSpeciesCount + 1}`;
    }
    newPet.loyalty = tpl.loyalty ?? 72;
    const isEliteTarget = Boolean(target.isElite);
    if (isEliteTarget) {
      newPet.isElite = true;
    }
    const eliteVarRange = isEliteTarget
      ? (GAME_DATA.encounters?.elite?.petVarianceRange || { min: 1, max: 2 })
      : null;
    newPet.individualVariance = rollPetIndividualVariance(Math.random, eliteVarRange);
    applyDerivedStatsToUnit(newPet, { fullRestore: true });
    gameState.capturedPets.push(newPet);
    recordBestiary(key, 'captured');

    target.hp = 0;
    target.captured = true;
    rt.vfxEngine.spawn('heal', target.mesh.position, { scale: 3.0, lightColor: '#ffd54f', silent: true, yOffset: 1.0 });
    hooks.spawnDamagePopup(target.mesh.position, '✨ 收服成功！', 'seal-txt');
    hooks.showBanner(`🎉 成功收服【${newPet.name}】（初始忠誠度 ${newPet.loyalty}）！已寫入魔物圖鑑與寵物背包！`);
    await sleep(720);
  } else {
    soundFX.play('seal_fail');
    hooks.spawnDamagePopup(target.mesh.position, '💨 掙脫封印！', 'break-txt');
    hooks.showBanner(`💨 ${target.name} 掙脫了封印卡！試著削低血量並 Break 破防再抓！`);
    await sleep(560);
  }

  hideBattleSkillBanner();
  if (rt.sealGroundRing) rt.sealGroundRing.visible = false;
  await moveUnitToStagePos(actor, origPos, 190);
  if (actor.animator) actor.animator.playState('idle');
  actor.mesh.position.copy(origPos);
  rt.battleCamActionOverride = false;
  rt.desiredCamPos.copy(getBattleBaseCamPos());
  rt.desiredCamLook.copy(TARGET_CAM_LOOK);
}

// 任務 2.6.2: 攻擊友軍行動（安全輕擊，可立即打醒混亂狀態）
export async function runAllyAttackAction(act) {
  const actor = act.unit;
  const ally = hooks.findPartyUnitById(act.targetId);
  if (!ally || ally.hp <= 0) {
    hooks.showBanner(`⚔️ ${actor.name} 的友軍目標已無法選取，行動取消。`);
    return;
  }

  const origPos = actor.basePos ? actor.basePos.clone() : null;
  if (actor.mesh) actor.mesh.position.x -= 0.6;
  if (actor.animator) actor.animator.playState('attack');
  await sleep(160);

  const rCombat = GAME_RULES.combat;
  const rawTap = Math.max(1, Math.round(rCombat.baseDmgMin * 0.25));
  const dmg = ally.hp > 1 ? Math.min(ally.hp - 1, rawTap) : 0;
  ally.hp = Math.max(1, Math.round(ally.hp - dmg));

  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('hit');
  if (ally.mesh && typeof rt.vfxEngine !== 'undefined' && rt.vfxEngine.spawn) {
    rt.vfxEngine.spawn('slash_combo', ally.mesh.position, { scale: 1.4, silent: true, noDarkCast: true, yOffset: 0.7 });
  }

  const allySt = ensureStatuses(ally);
  if (allySt.confuse > 0) {
    allySt.confuse = 0;
    if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('status_cure');
    if (ally.mesh && typeof hooks.spawnDamagePopup === 'function') {
      hooks.spawnDamagePopup(ally.mesh.position, `💡 打醒混亂! (-${dmg})`, 'heal');
    }
    hooks.showBanner(`⚔️ ${actor.name} 輕擊【${ally.name}】(-${dmg} HP)，成功打醒混亂狀態！`);
  } else {
    if (ally.mesh && typeof hooks.spawnDamagePopup === 'function') {
      hooks.spawnDamagePopup(ally.mesh.position, `-${dmg}`, 'normal');
    }
    hooks.showBanner(`⚔️ ${actor.name} 輕擊友軍【${ally.name}】，造成 ${dmg} 點輕微傷害！`);
  }

  hooks.renderPartyPanel();
  await sleep(320);
  if (actor.animator) actor.animator.playState('idle');
  if (actor.mesh && origPos) actor.mesh.position.copy(origPos);
}

export async function runBattleItemAction(act) {
  const actor = act.actor;
  const itemId = act.skill.itemId;
  const def = ITEM_CATALOG[itemId];
  if (!def || (gameState.inventory[itemId] || 0) <= 0) {
    hooks.showBanner(`🎒 【${def ? def.name : '道具'}】庫存不足，行動取消！`);
    await sleep(420);
    return;
  }

  const target = hooks.findPartyUnitById(act.allyTargetId || gameState.itemTargetId);
  if (!target) return;

  gameState.inventory[itemId]--;
  gameState.stats.itemsUsed += 1;
  const origPos = actor.basePos.clone();
  const centerPos = getCenterStageCastPos(null);
  await moveUnitToStagePos(actor, centerPos, 190);
  showBattleSkillBanner(def.name);
  if (actor.animator) actor.animator.playState('attack');

  if (itemId === 'potion') {
    soundFX.play('item_use');
    if (target.hp <= 0) {
      const revHp = Math.max(1, Math.round(target.maxHp * 0.30));
      target.hp = revHp;
      clearUnitStatuses(target);
      if (target.mesh) target.mesh.visible = true;
      rt.vfxEngine.spawn('heal', target.mesh.position, { scale: 2.6, lightColor: '#ff8a80', silent: true, yOffset: 1.0 });
      hooks.spawnDamagePopup(target.mesh.position, `✨ 復活 +${Math.max(1, Math.round(revHp))}`, 'heal');
      hooks.showBanner(`🧪 ${actor.name} 使用【生命藥水】成功復活倒地的 ${target.name}（+${revHp} HP）！`);
    } else {
      const healAmt = Math.round(Math.min(60, target.maxHp - target.hp));
      target.hp = Math.min(target.maxHp, Math.round(target.hp + 60));
      rt.vfxEngine.spawn('heal', target.mesh.position, { scale: 2.3, silent: true, yOffset: 1.0 });
      hooks.spawnDamagePopup(target.mesh.position, `+${Math.round(healAmt) || 60} HP`, 'heal');
      hooks.showBanner(`🧪 ${actor.name} 對 ${target.name} 使用【生命藥水】恢復 60 HP！`);
    }
  } else if (itemId === 'bread') {
    soundFX.play('item_use');
    if (target.hp <= 0) {
      hooks.showBanner(`🥖 ${target.name} 已倒地，無法食用【旅人麵包】！`);
    } else {
      const mpGain = Math.round(Math.min(12, target.maxMp - target.mp));
      target.mp = Math.min(target.maxMp, Math.round(target.mp + 12));
      rt.vfxEngine.spawn('heal', target.mesh.position, { scale: 2.2, lightColor: '#4fc3f7', silent: true, yOffset: 1.0 });
      hooks.spawnDamagePopup(target.mesh.position, `+${Math.round(mpGain) || 12} MP`, 'crystal-up');
      hooks.showBanner(`🥖 ${actor.name} 遞出【旅人麵包】，為 ${target.name} 恢復 12 MP！`);
    }
  } else if (itemId === 'herb') {
    soundFX.play('status_cure');
    clearUnitStatuses(target);
    if (target.hp > 0) {
      target.hp = Math.min(target.maxHp, Math.round(target.hp + 12));
    }
    rt.vfxEngine.spawn('heal', target.mesh.position, { scale: 2.3, lightColor: '#b9f6ca', silent: true, yOffset: 1.0 });
    hooks.spawnDamagePopup(target.mesh.position, '🌿 異常淨化 +12', 'heal');
    hooks.showBanner(`🌿 ${actor.name} 使用【萬能淨化草】解除 ${target.name} 所有異常狀態！`);
  }

  await sleep(520);
  hideBattleSkillBanner();
  await moveUnitToStagePos(actor, origPos, 180);
  if (actor.animator) actor.animator.playState('idle');
  actor.mesh.position.copy(origPos);
}

export async function runPlayerOrPetAction(act) {
  const actor = act.actor;
  const skill = act.skill;
  const boost = act.boostLv || 0;
  const rCombat = GAME_RULES.combat;
  const rLoyalty = GAME_RULES.loyalty;

  // Sprint 4 (Step 1): 行動前檢查石化與混亂異常狀態
  const st = ensureStatuses(actor);
  if (st.petrify > 0) {
    hooks.showBanner(`🪨 ${actor.name} 處於石化狀態，本回合無法行動！`);
    if (actor.mesh) hooks.spawnDamagePopup(actor.mesh.position, '🪨 石化定身', 'petrify-txt');
    await sleep(450);
    return;
  }

  if (st.confuse > 0 && Math.random() < rCombat.confuseSelfActChance) {
    const pool = [
      ...rt.enemyState.filter(e => e.hp > 0).map(e => ({ unit: e, isEnemy: true })),
      ...rt.partyState.filter(p => p.inParty !== false && p.hp > 0 && p.id !== actor.id).map(p => ({ unit: p, isEnemy: false }))
    ];
    if (pool.length > 0) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      hooks.showBanner(`😵 ${actor.name} 陷入混亂失控，胡亂揮擊【${pick.unit.name}】！`);
      const origPos = actor.basePos.clone();
      actor.mesh.position.x -= 0.85;
      if (actor.animator) actor.animator.playState('attack');
      await sleep(160);
      const dmg = Math.max(1, Math.round((rCombat.confuseBaseDmgMin + Math.random() * rCombat.confuseBaseDmgRand) * (actor.atkMult || 1.0)));
      pick.unit.hp = Math.max(0, Math.round(pick.unit.hp - dmg));
      rt.vfxEngine.spawn('status_confuse', pick.unit.mesh.position, { scale: 2.0, yOffset: 0.9 });
      hooks.spawnDamagePopup(pick.unit.mesh.position, `😵 -${dmg}`, 'confuse-txt');
      await sleep(360);
      if (actor.animator) actor.animator.playState('idle');
      actor.mesh.position.copy(origPos);
      return;
    }
  }

  // Sprint 4 (Step 3): 寵物「叛逆暴走 (低忠誠度不聽指令)」機制
  if (act.isPet && (actor.loyalty ?? rLoyalty.max) < rLoyalty.nonoThreshold && Math.random() < rLoyalty.nonoTriggerChance) {
    const aliveEnemies = rt.enemyState.filter(e => e.hp > 0);
    if (aliveEnemies.length > 0) {
      const randTarget = aliveEnemies[Math.floor(Math.random() * aliveEnemies.length)];
      if (actor.mesh) spawnSpeechBubble(actor.mesh.position, '「💢 叛逆暴走！才不聽指令！」', 0);
      hooks.showBanner(`💢 【叛逆暴走！】${actor.name} 不理會指令，狂暴衝向【${randTarget.name}】！`);
      const origPos = actor.basePos.clone();
      actor.mesh.position.x -= 1.45;
      if (actor.animator) actor.animator.playState('attack');
      await sleep(170);

      const atkCrystal = resolveUnitCrystalElements(actor, null);
      const crystalMult = calcCrystalMultiplier(atkCrystal, randTarget.crystal);
      const breakMult = randTarget.broken ? rCombat.breakMult : 1.0;
      const rawDmg = Math.max(1, Math.round(
        (rLoyalty.nonoBaseDmgMin + Math.random() * rLoyalty.nonoBaseDmgRand) *
        rLoyalty.nonoDamageMult * (actor.atkMult || 1.0) * crystalMult * breakMult
      ));
      randTarget.hp = Math.max(0, Math.round(randTarget.hp - rawDmg));

      rt.vfxEngine.spawn('qiankun', randTarget.mesh.position, { scale: 2.5, noDarkCast: true, yOffset: randTarget.scale * 0.5 });
      hooks.spawnDamagePopup(randTarget.mesh.position, `💢 叛逆暴走! ${rawDmg}`, 'nono-txt');

      if (!randTarget.broken) {
        randTarget.shield = Math.max(0, randTarget.shield - 1);
        if (randTarget.shield === 0) {
          randTarget.broken = true;
          if (randTarget.charging) randTarget.charging = false;
          rt.vfxEngine.spawn('break_shatter', randTarget.mesh.position, { yOffset: randTarget.scale * 0.55 });
          hooks.spawnDamagePopup(randTarget.mesh.position, '💥 叛逆暴走 破防!', 'break-txt');
        }
      }
      await sleep(460);
      if (actor.animator) actor.animator.playState('idle');
      actor.mesh.position.copy(origPos);
      return;
    }
  }

  if (skill.isItem) {
    await runBattleItemAction(act);
    return;
  }

  if (skill.isSeal) {
    await runSealCardAction(act);
    return;
  }

  if (skill.isAllyAttack) {
    await runAllyAttackAction(act);
    return;
  }

  if (actor.mp < skill.mp) {
    hooks.showBanner(`${actor.name} MP 不足，改為基礎攻擊！`);
  } else {
    actor.mp -= skill.mp;
  }

  // 補血魔法演出（任務 3.13B：出列至舞台中央詠唱，全隊升起像素光柱後歸位）
  if (isHealSkill(skill)) {
    const origHealPos = actor.basePos.clone();
    try {
      await moveUnitToStagePos(actor, getCenterStageCastPos(null), 200);
      showBattleSkillBanner(skill.name);
      hooks.showBanner(`✨ ${actor.name} 詠唱【${skill.name}】！`);
      if (actor.animator) actor.animator.playState('attack');
      rt.partyState.forEach((p, idx) => {
        if (p.inParty !== false && p.hp > 0) {
          const healAmt = Math.max(1, Math.round(rCombat.healBase * (1 + boost * rCombat.healBoostStep)));
          p.hp = Math.min(p.maxHp, Math.round(p.hp + healAmt));
          rt.vfxEngine.spawn('heal', p.mesh.position, { silent: idx > 0, yOffset: 1.0 });
          hooks.spawnDamagePopup(p.mesh.position, `+${Math.max(1, Math.round(healAmt))}`, 'heal');
          if (p.hasPet && p.pet.hp > 0) {
            p.pet.hp = Math.min(p.pet.maxHp, Math.round(p.pet.hp + Math.max(1, Math.round(healAmt * rCombat.healPetRatio))));
            rt.vfxEngine.spawn('heal', p.pet.mesh.position, { silent: true, scale: 1.9, yOffset: 0.9 });
          }
        }
      });
      await sleep(620);
    } finally {
      hideBattleSkillBanner();
      await moveUnitToStagePos(actor, origHealPos, 190);
      if (actor.animator) actor.animator.playState('idle');
      actor.mesh.position.copy(origHealPos);
    }
    return;
  }

  if (isAllyGuardSkill(skill)) {
    const allyId = act.allyTargetId || act.targetId || act.owner?.id;
    const protectedAlly = typeof hooks.findPartyUnitById === 'function' ? hooks.findPartyUnitById(allyId) : act.owner;
    const allyName = protectedAlly?.name || '隊友';
    if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('boost');
    if (actor.mesh) {
      rt.vfxEngine.spawn('heal', actor.mesh.position, { lightColor: '#80deea', scale: 1.9, silent: true, yOffset: 0.85 });
      hooks.spawnDamagePopup(actor.mesh.position, '🛡️ 護衛', 'crystal-up');
    }
    hooks.showBanner(`🛡️ ${actor.name} 展開【${skill.name}】，本回合守衛【${allyName}】！`);
    await sleep(380);
    return;
  }

  if (skill.isGuard) {
    actor.isGuarding = true;
    let bpMsg = '';
    if (!act.isPet) {
      const beforeBp = actor.bp || 0;
      actor.bp = Math.min(rCombat.maxBp, beforeBp + 1);
      const gainedBp = actor.bp - beforeBp;
      bpMsg = gainedBp > 0 ? ` 並額外回復 +${gainedBp} BP！` : '（BP 已滿）！';
    }
    if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('boost');
    if (actor.mesh) {
      rt.vfxEngine.spawn('heal', actor.mesh.position, { lightColor: '#80deea', scale: 1.9, silent: true, yOffset: 0.85 });
      hooks.spawnDamagePopup(actor.mesh.position, act.isPet ? '🛡️ 防禦 2/3' : '🛡️ 防禦 +1 BP', 'crystal-up');
    }
    hooks.showBanner(`🛡️ ${actor.name} 進入【${skill.name}】，本回合承受傷害減為 2/3${bpMsg}`);
    await sleep(420);
    return;
  }

  if (isSelfDefendSkill(skill)) {
    hooks.showBanner(`🛡️ ${actor.name} 施展【${skill.name}】強化防禦架勢！`);
    rt.vfxEngine.spawn('heal', actor.mesh.position, { lightColor: '#80deea', scale: 1.9, yOffset: 0.85 });
    await sleep(450);
    return;
  }

  const targets = skill.aoe
    ? rt.enemyState.filter(e => e.hp > 0)
    : [rt.enemyState.find(e => e.id === act.targetId && e.hp > 0) || rt.enemyState.find(e => e.hp > 0)].filter(Boolean);
  if (targets.length === 0) return;

  const isCombo = act.isPet && act.owner && act.owner.plannedActions?.[0]?.targetId === targets[0].id;
  const boostTag = boost > 0 ? ` [BOOST Lv.${boost}]` : '';
  const comboTag = isCombo ? ' 🔥【人寵合擊 COMBO!】' : '';
  hooks.showBanner(`${actor.name} 施展【${skill.name}】${boostTag}${comboTag}`);

  const origPos = actor.basePos.clone();
  const centerPos = getCenterStageCastPos(targets.length === 1 ? targets[0] : null);
  try {
    await moveUnitToStagePos(actor, centerPos, 210);
    showBattleSkillBanner(skill.name + (boost > 0 ? ` Lv.${boost}` : ''));
    if (actor.animator) actor.animator.playState('attack');
    await sleep(130);

  const totalHits = (skill.hits || 1) + ((skill.id === 's_atk' || skill.id === 'basic_attack' || skill.isBasicAttack) ? boost : 0);
  const vfxKey = skill.vfx || 'slash_combo';

  for (let h = 0; h < totalHits; h++) {
    for (let tIdx = 0; tIdx < targets.length; tIdx++) {
      const target = targets[tIdx];
      if (target.hp <= 0) continue;

      const isWeak = target.weaknesses.includes(skill.type);
      const breakMult = target.broken ? rCombat.breakMult : 1.0;
      const boostMult = 1 + boost * rCombat.boostStepMult;
      const comboMult = isCombo ? rCombat.comboMult : 1.0;
      const lvAtkMult = actor.atkMult || 1.0;

      // Sprint 3: 套用 10 點屬性水晶相剋倍率
      const atkCrystal = act.isPet ? resolveUnitCrystalElements(actor, null) : resolveUnitCrystalElements(actor, (actor.id === 'p1' && !actor.isAI) ? gameState.equipment : null);
      const crystalMult = calcCrystalMultiplier(atkCrystal, target.crystal);

      const rawDmg = Math.max(1, Math.round(
        (rCombat.baseDmgMin + Math.random() * rCombat.baseDmgRand) *
        skill.mult * lvAtkMult * crystalMult * boostMult * breakMult * comboMult *
        (isWeak ? rCombat.weakMult : 1.0)
      ));
      target.hp = Math.max(0, Math.round(target.hp - rawDmg));

      // 呼叫 PixelVFXEngine 渲染對應像素特效＋點光源＋暗場演出，並彈出傷害數字
      const fxOpts = {
        silent: tIdx > 0,
        noDarkCast: tIdx > 0 || h > 0,
        yOffset: (target.renderScale || target.scale || 1.65) * 0.5
      };
      if (vfxKey === 'multishot') fxOpts.startPos = actor.mesh.position;
      if (vfxKey === 'meteor') fxOpts.startPos = target.mesh.position.clone().add(new THREE.Vector3(2.8, 4.6, 0));
      rt.vfxEngine.spawn(vfxKey, target.mesh.position, fxOpts);
      const crystalPct = Math.round((crystalMult - 1) * 100);
      const hintTh = GAME_RULES.crystal.hintThresholdPct;
      const crystalHint = crystalPct >= hintTh ? ` 💎+${crystalPct}%` : (crystalPct <= -hintTh ? ` (${crystalPct}%)` : '');
      hooks.spawnDamagePopup(target.mesh.position, rawDmg + (isWeak ? ' WEAK!' : '') + crystalHint, isWeak ? 'weak' : (crystalPct >= hintTh ? 'crystal-up' : ''));

      // 削減護盾與觸發 Break 破防慢動作推鏡 (Sprint 1A 整合蓄力打斷)
      if (!target.broken && (isWeak || isCombo)) {
        const shieldReduce = (isWeak ? 1 : 0) + (isCombo ? 1 : 0);
        target.shield = Math.max(0, target.shield - shieldReduce);

        if (target.shield === 0) {
          target.broken = true;
          const wasCharging = target.charging === true;
          if (wasCharging) target.charging = false;

          if (!gameState.settings || gameState.settings.battleCameraEnabled !== false) {
            rt.battleCamActionOverride = true;
            rt.desiredCamPos.set(target.basePos.x + 2.6, 4.1, target.basePos.z + 8.6);
            rt.desiredCamLook.copy(target.basePos).add(new THREE.Vector3(0, 0.9, 0));
          }
          rt.vfxEngine.spawn('break_shatter', target.mesh.position, { yOffset: (target.renderScale || target.scale || 1.65) * 0.55 });

          if (wasCharging) {
            soundFX.play('interrupt');
            rt.partyState.forEach(m => {
              if (m.hp > 0) m.bp = Math.min(rCombat.maxBp, m.bp + 1);
            });
            hooks.spawnDamagePopup(target.mesh.position, '⚡ 蓄力打斷! 全隊+1BP', 'interrupt-txt');
            hooks.showBanner(`⚡ 完美打斷！${target.name} 的蓄力大招被強制取消，全隊額外獲得 +1 BP！`);
            await sleep(560);
          } else {
            hooks.spawnDamagePopup(target.mesh.position, '💥 BREAK!', 'break-txt');
            hooks.showBanner(`💥 BREAK 破防！${target.name} 陷入暈眩，承受傷害翻倍！`);
            await sleep(420);
          }
          rt.battleCamActionOverride = false;
          rt.desiredCamPos.copy(getBattleBaseCamPos());
          rt.desiredCamLook.copy(TARGET_CAM_LOOK);
        }
      }

      if (targets.length === 1) await sleep(165);
    }
    if (targets.length > 1) await sleep(220);
  }

    await sleep(220);
  } finally {
    hideBattleSkillBanner();
    await moveUnitToStagePos(actor, origPos, 190);
    if (actor.animator) actor.animator.playState('idle');
    actor.mesh.position.copy(origPos);
  }
}

// 任務 1.2 第 3 步：依據 GAME_DATA.bestiary (或編組覆寫) 的純資料機率表擲骰敵方異常狀態
export function rollEnemyAilment(enemy) {
  const srcId = enemy.spriteId || enemy.templateKey || enemy.id;
  const actionDef = getEnemyActionDef(enemy, { charging: false });
  const bestiaryEntry = BESTIARY_CATALOG.find(m => m.id === srcId);
  const cfg = enemy.ailmentConfig || actionDef?.ailmentConfig || bestiaryEntry?.ailmentConfig;
  if (!cfg || !cfg.chance || !Array.isArray(cfg.pool) || cfg.pool.length === 0) return null;
  if (Math.random() >= cfg.chance) return null;

  const totalWeight = cfg.pool.reduce((sum, item) => sum + (item.weight || 1), 0);
  let roll = Math.random() * totalWeight;
  let pickedKey = cfg.pool[0].key;
  for (const item of cfg.pool) {
    roll -= (item.weight || 1);
    if (roll <= 0) {
      pickedKey = item.key;
      break;
    }
  }
  return { key: pickedKey, turns: cfg.turns || 2 };
}

export async function runEnemyAction(enemy) {
  const rCombat = GAME_RULES.combat;
  if (enemy.broken) {
    hooks.showBanner(`💫 ${enemy.name} 處於破防暈眩狀態，本回合無法行動！`);
    hooks.spawnDamagePopup(enemy.mesh.position, 'BREAK 暈眩', 'break-txt');
    await sleep(420);
    return;
  }

  // Sprint 1A + 任務 2.1.3: 若 BOSS 蓄力未被及時打斷，區分暗黑法老與荒漠沙魔的全體大招文案與點光源色彩
  if (enemy.charging) {
    enemy.charging = false;
    const isPharaoh = enemy.spriteId === 'e6';
    const ultIcon = isPharaoh ? '🔮' : '🌪️';
    const ultTitle = isPharaoh ? '【暗黑法老滅世咒】' : '【荒漠毀滅沙暴】';
    const ultVfxOpts = isPharaoh ? { yOffset: 1.4, lightColor: '#e040fb' } : { yOffset: 1.4 };
    hooks.showBanner(`${ultIcon} 打斷失敗！${enemy.name} 釋放全體毀滅技${ultTitle}！！`);
    const origPos = enemy.basePos.clone();
    enemy.mesh.position.x += 1.5;
    if (enemy.animator) enemy.animator.playState('attack');
    triggerDarkStageCast(1350);
    rt.vfxEngine.spawn('sandstorm_ult', new THREE.Vector3(1.4, 0, 0), ultVfxOpts);
    await sleep(380);

    rt.partyState.forEach(p => {
      if (p.inParty === false || p.hp <= 0) return;
      const hasBuffDef = p.plannedActions?.some(a => isSelfDefendSkill(a.skill) && !a.skill?.isGuard);
      const isGuarding = Boolean(p.isGuarding);
      const mult = hasBuffDef ? rCombat.bossUltDefendMult : (isGuarding ? (2 / 3) : 1.0);
      const defCrystalMult = calcCrystalMultiplier(resolveUnitCrystalElements(enemy), resolveUnitCrystalElements(p, (p.id === 'p1' && !p.isAI) ? gameState.equipment : null));
      const dmg = Math.max(1, Math.round((rCombat.bossUltBaseDmgMin + Math.random() * rCombat.bossUltBaseDmgRand) * mult * defCrystalMult));
      p.hp = Math.max(1, Math.round(p.hp - dmg)); // 保留至少 1 HP 方便體驗搶救與補血迴圈
      hooks.spawnDamagePopup(p.mesh.position, `-${dmg}${isGuarding ? ' (🛡️防禦2/3)' : (hasBuffDef ? ' (減傷)' : '')}`, 'break-txt');

      if (p.hasPet && p.pet.hp > 0) {
        const petGuarding = Boolean(p.pet.isGuarding);
        const petCrystalMult = calcCrystalMultiplier(resolveUnitCrystalElements(enemy), resolveUnitCrystalElements(p.pet));
        const petDmg = Math.max(1, Math.round(
          (rCombat.bossUltPetBaseDmgMin + Math.random() * rCombat.bossUltPetBaseDmgRand) *
          (petGuarding ? (2 / 3) : 1.0) * petCrystalMult
        ));
        p.pet.hp = Math.max(1, Math.round(p.pet.hp - petDmg));
        hooks.spawnDamagePopup(p.pet.mesh.position, `-${petDmg}${petGuarding ? ' (🛡️2/3)' : ''}`, '');
      }
    });

    await sleep(620);
    if (enemy.animator) enemy.animator.playState('idle');
    enemy.mesh.position.copy(origPos);
    return;
  }

  const aliveParty = rt.partyState.filter(p => p.inParty !== false && p.hp > 0);
  if (aliveParty.length === 0) return;
  const victimPlayer = aliveParty[Math.floor(Math.random() * aliveParty.length)];

  // 技能系統第 2 輪：讀取 GAME_DATA.enemyActions[species].basic 並以正式護衛機制取代隨機 petGuardChance
  const enemyActionDef = getEnemyActionDef(enemy, { charging: false }) || {
    name: '猛襲',
    majorClass: 'physical',
    range: 'melee',
    targetScope: 'single'
  };
  const activeGuard = findActiveGuardForTarget(rt.activeGuards || [], victimPlayer, enemyActionDef);
  const guarded = Boolean(activeGuard);
  const actualVictim = guarded ? activeGuard.guardUnit : victimPlayer;

  hooks.showBanner(`👾 ${enemy.name} 發動【${enemyActionDef.name}】！${guarded ? `（🛡️ ${actualVictim.name} 挺身護衛，替 ${victimPlayer.name} 擋下攻擊！）` : ''}`);
  const origPos = enemy.basePos.clone();
  enemy.mesh.position.x += 1.35;
  if (enemy.animator) enemy.animator.playState('attack');
  await sleep(220);

  const defCrystal = guarded
    ? resolveUnitCrystalElements(actualVictim)
    : resolveUnitCrystalElements(actualVictim, (actualVictim.id === 'p1' && !actualVictim.isAI) ? gameState.equipment : null);
  const enemyCrystalMult = calcCrystalMultiplier(enemy.crystal, defCrystal);
  const victimSt = ensureStatuses(actualVictim);
  const petrifyDefMult = victimSt.petrify > 0 ? rCombat.petrifyPhysDefMult : 1.0;
  const rawEnemyDmg = Math.max(1, Math.round((rCombat.enemyBaseDmgMin + Math.random() * rCombat.enemyBaseDmgRand) * (enemy.encounterAtkMult ?? 1.0) * enemyCrystalMult * petrifyDefMult));

  const inflict = rollEnemyAilment(enemy);
  const seqRes = resolveGuardedHitSequence({
    originalTarget: victimPlayer,
    activeGuards: rt.activeGuards || [],
    enemyActionDef,
    hitDamages: [rawEnemyDmg],
    ailment: inflict
  });
  const firstHit = seqRes.hits[0];
  const dmg = firstHit ? firstHit.damage : applyGuardDamageReduction(rawEnemyDmg, actualVictim);
  const hitUnit = firstHit ? firstHit.recipient : actualVictim;
  const guardTag = (firstHit && firstHit.intercepted)
    ? ' (🛡️護衛2/3)'
    : (hitUnit.isGuarding ? ' (🛡️防禦2/3)' : '');
  if (hitUnit.mesh) {
    hooks.spawnDamagePopup(hitUnit.mesh.position, `-${dmg}${guardTag}${petrifyDefMult < 1 ? ' (石化減傷)' : ''}`, '');
  }

  // 異常狀態隨受擊目標轉移：被護衛攔截時原目標不吃異常，由護衛者承擔
  if (seqRes.ailmentRecipient && inflict && STATUS_META[inflict.key]) {
    const ailTarget = seqRes.ailmentRecipient;
    const ailSt = ensureStatuses(ailTarget);
    ailSt[inflict.key] = inflict.turns;
    const meta = STATUS_META[inflict.key];
    if (ailTarget.mesh) {
      rt.vfxEngine.spawn(meta.vfx, ailTarget.mesh.position, { scale: 2.1, yOffset: 0.95 });
      hooks.spawnDamagePopup(ailTarget.mesh.position, `⚠️ ${meta.label}!`, `${inflict.key}-txt`);
    }
    hooks.showBanner(`⚠️ ${ailTarget.name} 陷入了【${meta.label}（${inflict.turns} 回合）】異常狀態！`);
    await sleep(340);
  }

  await sleep(290);
  if (enemy.animator) enemy.animator.playState('idle');
  enemy.mesh.position.copy(origPos);
}


export function resetBattle() {
  rt.turnNumber = 1;
  gameState.bossFirstEnrageDone = false;
  rt.desiredCamPos.copy(getBattleBaseCamPos());
  rt.desiredCamLook.copy(TARGET_CAM_LOOK);
  startBattleEncounter(rt.activeEncounterPayload || gameState.activeFormationKey || 'boss_sand', false);
  hooks.showBanner('戰鬥已重置！留意敵我 10 點屬性水晶相剋與 BOSS 蓄力破盾打斷！');
}

// 任務 1.5：項目 1 自動化回歸檢查工具 (Smoke Test — 可於 Console 呼叫 runSmokeTest())
