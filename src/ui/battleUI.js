import * as THREE from 'three';
import { BESTIARY_CATALOG, ITEM_CATALOG, STATUS_META } from '../data/gameData.js';
import { GAME_RULES, PIXEL_ICONS, calcCaptureRate, ensureStatuses, formatCrystalLabel, formatHpDisplay, formatMpDisplay, formatStatDisplay, getHpBarStateClass, getPixelIcon, hasAnyStatus, soundFX } from '../data/rules.js';
import { hooks } from '../core/hooks.js';
import { customSpriteRegistry, gameState, rt, syncActivePetToBag } from '../core/state.js';
import { CommandDispatcher } from '../core/dispatcher.js';
import { SpriteSheetAnimator, createAnimatedBillboardUnit, createUnitDefaultSheetCanvas } from '../scene/sprites.js';
import { BATTLE_PET_SCALE, disposeObject3D, projectToScreen } from '../scene/threeScene.js';
import { escapeToOverworld } from '../world/overworld.js';
import { decideAITeammateAction, formatActionPreview, spawnSpeechBubble, syncAIPlansForCaptainSeal } from '../battle/ai.js';
import { prepareCommandPhase, resetBattle, sleep } from '../battle/combat.js';

export function togglePetMode(rowIdx) {
  if (rt.isExecuting) return;
  const p = rt.partyState[rowIdx];
  // Sprint 3: AI 隊伍的角色、寵物、技能與屬性皆固定不可改動
  if (!p || p.isAI) return;
  soundFX.play('ui');
  p.hasPet = !p.hasPet;
  p.pet.mesh.visible = p.hasPet && p.pet.hp > 0;
  showBanner(p.hasPet ? `${p.name} 喚出【${p.pet.name}】前排協戰！` : `${p.name} 進入【單人二動＋每回合回 2 BP】模式！`);
  if (gameState.mode === 'BATTLE') {
    prepareCommandPhase();
  } else {
    renderPartyPanel();
  }
}

// 任務 3.10.1：戰鬥隊伍面板摺疊狀態與 HP 危機警示樣式

export function setBattlePartyCollapsed(collapsed) {
  if (!gameState.ui) {
    gameState.ui = { mapMode: 'simple', partyView: 'hidden', battlePartyCollapsed: false, devToolsVisible: false, activeMenuTab: null };
  }
  gameState.ui.battlePartyCollapsed = Boolean(collapsed);
  if (typeof renderPartyPanel === 'function') renderPartyPanel();
  return { ok: true, battlePartyCollapsed: gameState.ui.battlePartyCollapsed };
}

export function toggleBattlePartyCollapse() {
  const cur = Boolean(gameState.ui && gameState.ui.battlePartyCollapsed);
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  return setBattlePartyCollapsed(!cur);
}
// 任務 3.11.1：手機戰鬥單 DOM 隊伍小卡展開／收合輔助
export function isMobileBattleViewport() {
  if (typeof window === 'undefined' || gameState.mode !== 'BATTLE') return false;
  return window.innerWidth <= 760 || (window.innerHeight <= 500 && window.innerWidth > window.innerHeight);
}

export function setMobilePartyExpandedIdx(idx) {
  if (!gameState.ui) {
    gameState.ui = { mapMode: 'simple', partyView: 'hidden', battlePartyCollapsed: false, battleOrdersOpen: false, mobilePartyExpandedIdx: null, devToolsVisible: false, activeMenuTab: null };
  }
  gameState.ui.mobilePartyExpandedIdx = (idx === null || idx === undefined) ? null : Number(idx);
  renderPartyPanel();
  return { ok: true, mobilePartyExpandedIdx: gameState.ui.mobilePartyExpandedIdx };
}

export function toggleMobilePartyCard(idx) {
  const cur = gameState.ui ? gameState.ui.mobilePartyExpandedIdx : null;
  const next = cur === idx ? null : idx;
  return setMobilePartyExpandedIdx(next);
}

export function closeMobilePartyCard() {
  if (gameState.ui && gameState.ui.mobilePartyExpandedIdx !== null && gameState.ui.mobilePartyExpandedIdx !== undefined) {
    return setMobilePartyExpandedIdx(null);
  }
  return { ok: true, mobilePartyExpandedIdx: null };
}
export function renderPartyPanel() {
  const container = document.getElementById('party-panel');
  if (!container) return;
  const isBattleMode = gameState.mode === 'BATTLE';
  const isBattleCollapsed = Boolean(isBattleMode && gameState.ui && gameState.ui.battlePartyCollapsed);
  if (container.classList) container.classList.toggle('battle-collapsed', isBattleCollapsed);
  const activeItem = isBattleMode ? rt.selectableQueue[rt.currentSelectIdx] : null;
  const collapseBtnHTML = isBattleMode
    ? `<button type="button" class="battle-party-collapse-btn" id="btn-battle-party-collapse" data-action="toggleBattlePartyCollapse" title="摺疊或展開隊伍詳情">${isBattleCollapsed ? '展開' : '摺疊'}</button>`
    : '';
  const walletBarHTML = `
    <div class="party-wallet-bar">
      <span>💰 $${gameState.gold}</span>
      <span class="wallet-detail-items">🃏 ${gameState.sealCards}</span>
      <span class="wallet-detail-items" title="生命藥水 / 旅人麵包 / 萬能淨化草">🧪${gameState.inventory.potion} 🥖${gameState.inventory.bread} 🌿${gameState.inventory.herb}</span>
      ${collapseBtnHTML}
    </div>
  `;

  const renderStatusBadges = (unit) => {
    if (!unit) return '';
    if (unit.hp <= 0) {
      return `<div class="status-strip"><span class="status-pill st-dead">💀 倒地</span></div>`;
    }
    const st = ensureStatuses(unit);
    const pills = Object.keys(STATUS_META)
      .filter(k => st[k] > 0)
      .map(k => `<span class="status-pill ${STATUS_META[k].cls}">${PIXEL_ICONS[STATUS_META[k].icon]}${STATUS_META[k].label}(${st[k]})</span>`);
    return pills.length > 0 ? `<div class="status-strip">${pills.join('')}</div>` : '';
  };

  container.innerHTML = walletBarHTML + rt.partyState.map((p, idx) => {
    if (p.inParty === false) return '';
    const isRowActive = isBattleMode && activeItem && activeItem.rowIdx === idx;
    const bpDots = [0, 1, 2, 3, 4].map(i => {
      let cls = 'bp-dot';
      if (i < p.bp) cls += ' filled';
      if (i < (p.boostLevel || 0)) cls += ' boosted';
      return `<div class="${cls}"></div>`;
    }).join('');

    const crystalTag = `<span class="crystal-pill ${!p.isAI ? 'player-crystal' : ''}" title="10點屬性水晶">${formatCrystalLabel(p.crystalId)}</span>`;
    const expPct = Math.min(100, Math.round(((p.exp || 0) / (p.nextExp || 100)) * 100));

    // Sprint 1B: 玩家擁有 2 隻以上寵物時顯示即時換寵下拉選單
    const petSwitcherHTML = (!p.isAI && gameState.capturedPets.length > 1)
      ? `<select class="pet-select" data-stop-prop="1" data-change="switchPlayerPet" title="切換出戰寵物">
          ${gameState.capturedPets.map(cp => `<option value="${cp.id}" ${cp.id === p.pet.id ? 'selected' : ''}>🐾 ${cp.name}</option>`).join('')}
         </select>`
      : `<span class="unit-name">🐾 ${p.pet.name}</span>`;

    const petExpPct = Math.min(100, Math.round((((p.pet?.exp) || 0) / ((p.pet?.nextExp) || 100)) * 100));

    const rightCol = p.hasPet ? `
      <div class="unit-card sub-unit">
        <div class="unit-header">
          ${petSwitcherHTML}
          <span class="lv-badge">Lv.${p.pet.lv || 1}</span>
        </div>
        ${renderStatusBadges(p.pet)}
        <div class="stat-line"><span class="stat-label">HP</span><span class="hp-val">${formatHpDisplay(p.pet.hp)}</span></div>
        <div class="bar-bg hp-bar-bg"><div class="hp-fill ${getHpBarStateClass(p.pet.hp, p.pet.maxHp)}" style="width:${(p.pet.hp / p.pet.maxHp) * 100}%"></div></div>
        <div class="stat-line"><span class="stat-label">MP</span><span class="mp-val">${formatMpDisplay(p.pet.mp)}</span></div>
        <div class="bar-bg"><div class="mp-fill" style="width:${(p.pet.mp / p.pet.maxMp) * 100}%"></div></div>
        <div class="exp-bar-bg" title="寵物 EXP ${p.pet.exp || 0}/${p.pet.nextExp || 100}"><div class="exp-fill" style="width:${petExpPct}%"></div></div>
      </div>
    ` : `
      <div class="unit-card sub-unit" style="display:flex;flex-direction:column;justify-content:center;gap:2px;">
        <div style="font-size:10.5px;font-weight:800;color:#ffe082;">⚔️ 單人二動模式</div>
        <div style="font-size:9.5px;color:#b0bec5;line-height:1.3;">每回合行動 2 次<br>回合末回復 +2 BP</div>
      </div>
    `;

    let cmdText = '';
    if (isBattleMode) {
      const boostTag = p.boostLevel > 0 ? `<strong style="color:#00e5ff">[BP+${p.boostLevel}]</strong> ` : '';
      const pSt = ensureStatuses(p);
      const pCmdMain = pSt.petrify > 0 ? '🪨 石化無法行動' : formatActionPreview(p.plannedActions?.[0]);
      const petSt = p.pet ? ensureStatuses(p.pet) : {};
      const petCmdMain = petSt.petrify > 0 ? '🪨 石化' : formatActionPreview(p.pet?.plannedAction);
      cmdText = p.hasPet
        ? `${boostTag}${pCmdMain} ｜ ${petCmdMain}`
        : `${boostTag}${pCmdMain} ＋ ${pSt.petrify > 0 ? '無法行動' : formatActionPreview(p.plannedActions?.[1])}`;
    } else if (p.hasPet && p.pet) {
      const loyaltyTag = !p.isAI ? ` (💖${p.pet.loyalty ?? GAME_RULES.loyalty.max})` : '';
      cmdText = `🗺️ 探索跟隨 · 🐾 ${p.pet.name}${loyaltyTag}`;
    } else {
      cmdText = '🗺️ 探索跟隨 · ⚔️ 單人二動待命';
    }

    // Sprint 3: AI 隊員固定寵物與編制，僅玩家玩家可切換收寵/喚寵
    const rightActionBtn = !p.isAI
      ? `<button class="toggle-pet-btn" data-stop-prop="1" data-action="togglePetMode" data-arg="${idx}" data-arg-type="number">${p.hasPet ? '收寵(二動)' : '喚出寵物'}</button>`
      : `<span class="ai-lock-tag">🔒 AI 固定</span>`;

    const isMobileExpanded = isBattleMode && gameState.ui && gameState.ui.mobilePartyExpandedIdx === idx;
    const petHpBarMobileHTML = (p.hasPet && p.pet)
      ? `<div class="mobile-pet-hp-bar" title="寵物 ${p.pet.name} HP ${formatHpDisplay(p.pet.hp)}/${formatStatDisplay(p.pet.maxHp)}"><span class="mobile-pet-mini-label">${p.pet.name} ${formatHpDisplay(p.pet.hp)}/${formatStatDisplay(p.pet.maxHp)}</span><div class="mobile-pet-hp-track"><div class="mobile-pet-hp-fill ${getHpBarStateClass(p.pet.hp, p.pet.maxHp)}" style="width:${Math.max(0, Math.min(100, (p.pet.hp / Math.max(1, p.pet.maxHp)) * 100))}%"></div></div></div>`
      : '';
    return `
      <div class="party-row ${isRowActive ? 'selecting' : ''} ${isMobileExpanded ? 'mobile-expanded' : ''}" data-action="selectRowUnit" data-arg="${idx}" data-arg-type="number">
        <div class="unit-card">
          <div class="unit-header">
            <span class="unit-name">${p.name}</span>
            <span class="lv-badge">Lv.${p.lv || 1}</span>
          </div>
          <div class="party-meta-row" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;gap:3px;">
            <span class="ai-badge ${p.aiStyle}">${p.aiTag}</span>
            ${crystalTag}
          </div>
          ${renderStatusBadges(p)}
          <div class="bp-dots">${bpDots}</div>
          <div class="stat-line"><span class="stat-label">HP</span><span class="hp-val">${formatHpDisplay(p.hp)}</span></div>
          <div class="bar-bg hp-bar-bg"><div class="hp-fill ${getHpBarStateClass(p.hp, p.maxHp)}" style="width:${(p.hp / p.maxHp) * 100}%"></div></div>
          <div class="mp-stat-block">
            <div class="stat-line"><span class="stat-label">MP</span><span class="mp-val">${formatMpDisplay(p.mp)}</span></div>
            <div class="bar-bg"><div class="mp-fill" style="width:${(p.mp / p.maxMp) * 100}%"></div></div>
          </div>
          ${petHpBarMobileHTML}
          <div class="exp-bar-bg" title="EXP ${p.exp || 0}/${p.nextExp || 100}"><div class="exp-fill" style="width:${expPct}%"></div></div>
        </div>
        ${rightCol}
        <div class="cmd-preview">
          <span class="cmd-preview-txt" title="${cmdText.replace(/<[^>]+>/g, '')}">${cmdText}</span>
          ${rightActionBtn}
        </div>
        <button type="button" class="mobile-card-close-btn" data-stop-prop="1" data-action="closeMobilePartyCard">收合隊員詳情</button>
      </div>
    `;
  }).join('');
}

// Sprint 1B + Sprint 3: 玩家即時替換出戰寵物 (同步切換 3D 外觀並保留各自等級、EXP 與血魔)
export function switchPlayerPet(petId) {
  if (rt.isExecuting) return;
  const p = rt.partyState[0];
  const targetTemplate = gameState.capturedPets.find(cp => cp.id === petId);
  if (!p || !targetTemplate) return;

  // 先將目前出戰寵物的剩餘血魔、等級經驗與忠誠度回存進背包
  syncActivePetToBag();

  // 移除舊 3D 寵物網格並釋放 GPU 資源，建立新寵物 3D 精靈
  const oldBasePos = p.pet.basePos.clone();
  if (p.pet.mesh) {
    rt.battleGroup.remove(p.pet.mesh);
    disposeObject3D(p.pet.mesh);
    p.pet.mesh = null;
  }

  gameState.activePetId = targetTemplate.id;
  p.pet = JSON.parse(JSON.stringify(targetTemplate));
  p.pet.basePos = oldBasePos;

  const spriteId = p.pet.sourceUnitId || p.pet.id;
  const petObj = createAnimatedBillboardUnit(spriteId, BATTLE_PET_SCALE);
  p.pet.mesh = petObj.mesh;
  p.pet.animator = petObj.animator;
  p.pet.mesh.position.copy(oldBasePos);
  if (p.pet.mirrorForParty) p.pet.mesh.scale.x = -1;
  p.hasPet = true;
  p.pet.mesh.visible = p.pet.hp > 0;
  rt.battleGroup.add(p.pet.mesh);

  soundFX.play('boost');
  const fxTarget = gameState.mode === 'BATTLE' ? p.pet.mesh.position : rt.owPartyMembers[0].mesh.position;
  rt.vfxEngine.spawn('seal_card', fxTarget, { scale: 2.1, silent: true, yOffset: 0.85 });
  showBanner(`🐾 玩家已切換【${p.pet.name}】為出戰寵物！`);
  if (gameState.mode === 'BATTLE') {
    prepareCommandPhase();
  } else {
    renderPartyPanel();
  }
}

export function selectRowUnit(rowIdx) {
  if (rt.isExecuting || gameState.mode !== 'BATTLE') return;
  soundFX.play('ui');
  if (gameState.mode === 'BATTLE' && gameState.ui) {
    gameState.ui.mobilePartyExpandedIdx = (gameState.ui.mobilePartyExpandedIdx === rowIdx) ? null : rowIdx;
  }
  const p = rt.partyState[rowIdx];
  if (p && p.isAI) {
    decideAITeammateAction(p);
    if (p.aiQuote && p.mesh) spawnSpeechBubble(p.mesh.position, p.aiQuote);
    showBanner(`🤖 【${p.aiTag}】${p.name}：${p.aiQuote}`);
    renderPartyPanel();
    return;
  }
  const foundIdx = rt.selectableQueue.findIndex(item => item.rowIdx === rowIdx);
  if (foundIdx !== -1) {
    rt.currentSelectIdx = foundIdx;
    renderPartyPanel();
    renderCommandDrawer();
  }
}

// 任務 2.6.1: 戰鬥指令 4 分頁狀態與 Boost Lv.0-3 分段控制

export function setAttackTargetMode(mode) {
  if (mode !== 'enemy' && mode !== 'ally') return false;
  rt.attackTargetMode = mode;
  if (mode === 'ally') {
    rt.attackAllyTargetId = getSmartAttackAllyTargetId();
  }
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  renderCommandDrawer();
  return true;
}

export function onAttackAllyTargetChange(uid) {
  rt.attackAllyTargetId = uid;
  renderCommandDrawer();
}

export function getSmartAttackAllyTargetId() {
  const opts = getPartyTargetOptions().filter(o => o.unit && o.unit.hp > 0);
  if (opts.length === 0) return 'p1';
  const confused = opts.find(o => ensureStatuses(o.unit).confuse > 0);
  if (confused) return confused.id;
  const currentActor = rt.selectableQueue[rt.currentSelectIdx]?.unit;
  const other = opts.find(o => !currentActor || o.id !== currentActor.id);
  return (other || opts[0]).id;
}

export function chooseBasicAttackAction() {
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item) return false;
  const pOwner = rt.partyState[item.rowIdx];
  const isPetTurn = Boolean(item.actionRef.isPet);
  const boostLv = isPetTurn ? 0 : (pOwner?.boostLevel || 0);
  const baseSk = item.unit.skills.find(s => s.id === 's_atk') || item.unit.skills[0];
  if (!baseSk) return false;

  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');

  if (rt.attackTargetMode === 'ally') {
    const aliveAllies = getPartyTargetOptions().filter(o => o.unit && o.unit.hp > 0);
    if (!aliveAllies.some(o => o.id === rt.attackAllyTargetId)) {
      rt.attackAllyTargetId = getSmartAttackAllyTargetId();
    }
    const targetObj = findPartyUnitById(rt.attackAllyTargetId);
    submitPlayerCommand(pOwner?.id || 'p1', item.actionRef, {
      skill: {
        id: 's_ally_tap',
        name: `輕擊友軍(${targetObj?.name?.slice(0, 3) || '隊友'})`,
        mp: 0,
        type: baseSk.type || 'sword',
        hits: 1,
        mult: 0.25,
        isAllyAttack: true,
        desc: '輕擊友軍，可解除混亂狀態'
      },
      targetId: rt.attackAllyTargetId
    });
  } else {
    submitPlayerCommand(pOwner?.id || 'p1', item.actionRef, {
      skill: {
        ...baseSk,
        isBasicAttack: true
      },
      targetId: rt.currentTargetId
    });
  }

  rt.currentSelectIdx = (rt.currentSelectIdx + 1) % rt.selectableQueue.length;
  renderPartyPanel();
  renderCommandDrawer();
  return true;
}
// 任務 2.6.3: 通用「🛡️ 防禦姿態」指令與 2/3 減傷計算
export function chooseGuardAction() {
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item) return false;
  const pOwner = rt.partyState[item.rowIdx];
  const isPetTurn = Boolean(item.actionRef.isPet);
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');

  submitPlayerCommand(pOwner?.id || 'p1', item.actionRef, {
    skill: {
      id: 's_guard',
      name: '防禦姿態',
      mp: 0,
      type: 'guard',
      isGuard: true,
      desc: isPetTurn
        ? '本回合承受傷害減為 2/3'
        : '本回合承受傷害減為 2/3，並額外回復 +1 BP'
    },
    targetId: rt.currentTargetId
  });

  rt.currentSelectIdx = (rt.currentSelectIdx + 1) % rt.selectableQueue.length;
  if (typeof closeCommandPopovers === 'function') closeCommandPopovers();
  renderPartyPanel();
  renderCommandDrawer();
  return true;
}


export function getActiveSkillEntries(unit) {
  const skills = Array.isArray(unit?.skills) ? unit.skills : [];
  const indexed = skills.map((skill, idx) => ({ skill, idx }));
  const filtered = indexed.filter(({ skill }) => skill.id !== 's_atk' && skill.type !== 'guard' && !skill.isGuard);
  return filtered.length > 0 ? filtered : indexed;
}
export function getCommandTab() {
  return rt.currentCommandTab;
}

export const CMD_STAGE1_TITLES = {
  attack: '選擇攻擊方式',
  skill: '選擇技能',
  item: '選擇道具與封印卡',
  guard: '防禦姿態'
};

export function syncCommandPopoverUI() {
  const stack = typeof document !== 'undefined' ? document.getElementById('cmd-popover-stack') : null;
  const stage = (gameState.ui && Number(gameState.ui.cmdPopoverStage)) || 0;
  if (stack) {
    stack.classList.toggle('stage-1', stage === 1);
    stack.classList.toggle('stage-2', stage === 2);
  }
  const titleEl = typeof document !== 'undefined' ? document.getElementById('cmd-stage1-title') : null;
  if (titleEl) {
    titleEl.textContent = CMD_STAGE1_TITLES[rt.currentCommandTab] || '戰鬥指令';
  }
}

export function closeCommandPopovers() {
  if (gameState.ui) {
    gameState.ui.cmdPopoverStage = 0;
    gameState.ui.cmdPendingAction = null;
  }
  syncCommandPopoverUI();
  if (typeof document !== 'undefined') {
    document.querySelectorAll('#cmd-tabs .cmd-tab-btn').forEach(btn => btn.classList.remove('active'));
  }
  return { ok: true, stage: 0 };
}

export function backToCommandStage1() {
  if (gameState.ui) {
    gameState.ui.cmdPopoverStage = 1;
    gameState.ui.cmdPendingAction = null;
  }
  syncCommandPopoverUI();
  return { ok: true, stage: 1 };
}

// ============================================================================
// 任務 3.12.2：第二層「選擇目標（敵方或友方）」浮窗邏輯
// ============================================================================
export function openCommandTargetPicker(pendingAction) {
  if (rt.isExecuting || !pendingAction) return { ok: false };
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item) return { ok: false };
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  if (gameState.ui) {
    gameState.ui.cmdPendingAction = pendingAction;
    gameState.ui.cmdPopoverStage = 2;
  }
  renderCommandStage2Targets();
  syncCommandPopoverUI();
  return { ok: true, stage: 2, pendingAction };
}

export function renderCommandStage2Targets() {
  const bodyEl = typeof document !== 'undefined' ? document.getElementById('cmd-stage2-body') : null;
  const titleEl = typeof document !== 'undefined' ? document.getElementById('cmd-stage2-title') : null;
  const pending = gameState.ui ? gameState.ui.cmdPendingAction : null;
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!bodyEl || !pending || !item) return;

  const pOwner = rt.partyState[item.rowIdx];
  const isPetTurn = Boolean(item.actionRef.isPet);
  const boostLv = isPetTurn ? 0 : (pOwner?.boostLevel || 0);
  const aliveEnemies = rt.enemyState.filter(e => e.hp > 0);
  const partyOpts = getPartyTargetOptions();

  if (pending.kind === 'skill') {
    const sk = item.unit.skills[pending.skillIdx];
    if (!sk) return;
    if (titleEl) titleEl.textContent = `目標：${sk.name}`;

    if (sk.aoe || sk.target === 'all_enemies') {
      const isAllyAoe = (sk.type === 'heal' || sk.type === 'buff');
      const label = isAllyAoe ? '全體我方' : `全體敵方（${aliveEnemies.length} 名）`;
      const targetId = isAllyAoe ? (pOwner?.id || 'p1') : (aliveEnemies[0]?.id || rt.currentTargetId);
      bodyEl.innerHTML = `
        <button type="button" class="cmd-target-btn active" data-action="confirmCommandTarget" data-arg="${targetId}">
          <div class="cmd-target-row-top"><span>${label}</span><span style="color:#80deea;">確認施放</span></div>
          <div class="cmd-target-row-sub"><span>${sk.desc || ''}</span></div>
        </button>
      `;
      return;
    }

    if (sk.type === 'heal' || sk.type === 'buff') {
      bodyEl.innerHTML = partyOpts.map(o => {
        const hpPct = Math.round((o.unit.hp / Math.max(1, o.unit.maxHp)) * 100);
        return `
          <button type="button" class="cmd-target-btn" data-action="confirmCommandTarget" data-arg="${o.id}">
            <div class="cmd-target-row-top"><span>${o.label}</span><span style="color:#66bb6a;">HP ${formatHpDisplay(o.unit.hp)}/${formatStatDisplay(o.unit.maxHp)}</span></div>
            <div class="cmd-target-row-sub"><span>HP ${hpPct}% · MP ${formatMpDisplay(o.unit.mp)}/${formatStatDisplay(o.unit.maxMp)}</span><span>確認</span></div>
          </button>
        `;
      }).join('');
      return;
    }

    bodyEl.innerHTML = aliveEnemies.map(e => {
      const prev = getSkillPreviewMeta(sk, e, boostLv);
      const hpPct = Math.round((e.hp / Math.max(1, e.maxHp)) * 100);
      const badges = `${prev.isWeak ? '<span class="skill-weak-pill">弱點</span>' : ''}${prev.canBreak ? '<span class="skill-break-pill">可破盾</span>' : ''}`;
      return `
        <button type="button" class="cmd-target-btn ${e.id === rt.currentTargetId ? 'active' : ''}" data-action="confirmCommandTarget" data-arg="${e.id}">
          <div class="cmd-target-row-top"><span>${e.name}${badges}</span><span style="color:#ffd54f;">盾 ${e.shield}</span></div>
          <div class="cmd-target-row-sub"><span>HP ${hpPct}%</span><span>${prev.totalHits}段</span></div>
        </button>
      `;
    }).join('');
    return;
  }

  if (pending.kind === 'attack_enemy') {
    const baseSk = item.unit.skills.find(s => s.id === 's_atk') || item.unit.skills[0];
    if (titleEl) titleEl.textContent = '選擇攻擊敵方目標';
    bodyEl.innerHTML = aliveEnemies.map(e => {
      const prev = baseSk ? getSkillPreviewMeta(baseSk, e, boostLv) : { isWeak: false, canBreak: false, totalHits: 1 + boostLv };
      const hpPct = Math.round((e.hp / Math.max(1, e.maxHp)) * 100);
      const badges = `${prev.isWeak ? '<span class="skill-weak-pill">弱點</span>' : ''}${prev.canBreak ? '<span class="skill-break-pill">可破盾</span>' : ''}`;
      return `
        <button type="button" class="cmd-target-btn ${e.id === rt.currentTargetId ? 'active' : ''}" data-action="confirmCommandTarget" data-arg="${e.id}">
          <div class="cmd-target-row-top"><span>${e.name}${badges}</span><span style="color:#ffd54f;">盾 ${e.shield}</span></div>
          <div class="cmd-target-row-sub"><span>HP ${hpPct}%</span><span>${1 + boostLv}段普攻</span></div>
        </button>
      `;
    }).join('');
    return;
  }

  if (pending.kind === 'attack_ally') {
    if (titleEl) titleEl.textContent = '選擇輕擊友方（醒腦）';
    const aliveAllies = partyOpts.filter(o => o.unit && o.unit.hp > 0);
    bodyEl.innerHTML = aliveAllies.map(o => {
      const isConf = ensureStatuses(o.unit).confuse > 0;
      return `
        <button type="button" class="cmd-target-btn ${isConf ? 'active' : ''}" data-action="confirmCommandTarget" data-arg="${o.id}">
          <div class="cmd-target-row-top"><span>${o.label}</span><span style="color:${isConf ? '#ff8a80' : '#cfd8dc'};">${isConf ? '混亂（可打醒）' : '正常'}</span></div>
          <div class="cmd-target-row-sub"><span>HP ${formatHpDisplay(o.unit.hp)}/${formatStatDisplay(o.unit.maxHp)}</span><span>保底留 1 HP</span></div>
        </button>
      `;
    }).join('');
    return;
  }

  if (pending.kind === 'item') {
    const def = ITEM_CATALOG[pending.itemId];
    if (titleEl) titleEl.textContent = `使用目標：${def ? def.name : '道具'}`;
    const smartId = getSmartItemTargetId(pending.itemId);
    bodyEl.innerHTML = partyOpts.map(o => {
      const isRec = o.id === smartId;
      return `
        <button type="button" class="cmd-target-btn ${isRec ? 'active' : ''}" data-action="confirmCommandTarget" data-arg="${o.id}">
          <div class="cmd-target-row-top"><span>${o.label}</span><span style="color:#80deea;">${isRec ? '建議目標' : ''}</span></div>
          <div class="cmd-target-row-sub"><span>HP ${formatHpDisplay(o.unit.hp)}/${formatStatDisplay(o.unit.maxHp)}</span><span>MP ${formatMpDisplay(o.unit.mp)}/${formatStatDisplay(o.unit.maxMp)}</span></div>
        </button>
      `;
    }).join('');
    return;
  }

  if (pending.kind === 'seal') {
    if (titleEl) titleEl.textContent = '選擇封印目標';
    bodyEl.innerHTML = aliveEnemies.map(e => {
      const rate = calcCaptureRate(e);
      const disabled = e.isBoss ? 'disabled' : '';
      return `
        <button type="button" class="cmd-target-btn ${!e.isBoss && e.id === rt.currentTargetId ? 'active' : ''}" ${disabled} data-action="confirmCommandTarget" data-arg="${e.id}">
          <div class="cmd-target-row-top"><span>${e.name}</span><span style="color:${e.isBoss ? '#ff8a80' : '#ffd54f'};">${e.isBoss ? 'BOSS 不可封印' : `捕獲率 ${rate}%`}</span></div>
          <div class="cmd-target-row-sub"><span>HP ${Math.round((e.hp / Math.max(1, e.maxHp)) * 100)}%</span><span>盾 ${e.shield}</span></div>
        </button>
      `;
    }).join('');
  }
}

export function confirmCommandTarget(targetId) {
  const pending = gameState.ui ? gameState.ui.cmdPendingAction : null;
  if (!pending) return { ok: false, reason: 'no_pending_action' };

  if (pending.kind === 'skill') {
    if (rt.enemyState.some(e => e.id === targetId && e.hp > 0)) {
      rt.currentTargetId = targetId;
      if (typeof syncBattleTargetMarker === 'function') syncBattleTargetMarker(0);
    }
    chooseSkill(pending.skillIdx);
  } else if (pending.kind === 'attack_enemy') {
    rt.attackTargetMode = 'enemy';
    rt.currentTargetId = targetId;
    if (typeof syncBattleTargetMarker === 'function') syncBattleTargetMarker(0);
    chooseBasicAttackAction();
  } else if (pending.kind === 'attack_ally') {
    rt.attackTargetMode = 'ally';
    rt.attackAllyTargetId = targetId;
    chooseBasicAttackAction();
  } else if (pending.kind === 'item') {
    gameState.itemTargetId = targetId;
    chooseBattleItemAction(pending.itemId, true);
  } else if (pending.kind === 'seal') {
    rt.currentTargetId = targetId;
    if (typeof syncBattleTargetMarker === 'function') syncBattleTargetMarker(0);
    chooseSealCardAction();
  }

  closeCommandPopovers();
  return { ok: true, kind: pending.kind, targetId };
}
export function switchCommandTab(tab) {
  const validTabs = ['attack', 'skill', 'item', 'guard'];
  if (!validTabs.includes(tab)) return false;
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (tab === 'item' && item?.actionRef?.isPet) return false;
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  const curStage = (gameState.ui && Number(gameState.ui.cmdPopoverStage)) || 0;
  if (curStage > 0 && rt.currentCommandTab === tab) {
    closeCommandPopovers();
    return true;
  }
  rt.currentCommandTab = tab;
  if (gameState.ui) {
    gameState.ui.cmdPopoverStage = 1;
    gameState.ui.cmdPendingAction = null;
  }
  renderCommandDrawer();
  return true;
}

export function setBoostLevel(level) {
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item || item.actionRef.isPet) return false;
  const p = rt.partyState[item.rowIdx];
  if (!p) return false;
  const maxAllowed = Math.min(GAME_RULES.combat.maxBoostLevel, p.bp || 0);
  const clamped = Math.max(0, Math.min(maxAllowed, Number(level) || 0));
  const prev = p.boostLevel || 0;
  CommandDispatcher.setBoost(p, clamped, 'local');
  if (typeof soundFX !== 'undefined' && soundFX.play) {
    soundFX.play(clamped > prev ? 'boost' : 'ui');
  }
  if (clamped > prev && p.mesh && typeof rt.vfxEngine !== 'undefined' && rt.vfxEngine.spawn) {
    rt.vfxEngine.spawn('heal', p.mesh.position, { scale: 1.7, lightColor: '#00e5ff', silent: true, noDarkCast: true, yOffset: 0.7 });
  }
  renderPartyPanel();
  renderCommandDrawer();
  return true;
}
// 任務 3.9.3：技能弱點與破盾預覽判斷（直接沿用既有弱點與段數護盾邏輯，不複製傷害公式）
export function getSkillPreviewMeta(skill, targetEnemy, boostLv = 0) {
  if (!skill) return { totalHits: 1, isWeak: false, canBreak: false };
  const totalHits = (skill.hits || 1) + ((skill.id === 's_atk' || skill.isBasicAttack) ? boostLv : 0);
  const isWeak = Boolean(targetEnemy && Array.isArray(targetEnemy.weaknesses) && targetEnemy.weaknesses.includes(skill.type));
  const canBreak = Boolean(isWeak && targetEnemy && !targetEnemy.broken && (targetEnemy.shield || 0) > 0 && totalHits >= targetEnemy.shield);
  return { totalHits, isWeak, canBreak };
}
export function renderCommandDrawer() {
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item) return;

  const pOwner = rt.partyState[item.rowIdx];
  const isPetTurn = Boolean(item.actionRef.isPet);
  if (isPetTurn && rt.currentCommandTab === 'item') {
    rt.currentCommandTab = 'skill';
  }

  const boostLv = isPetTurn ? 0 : (pOwner.boostLevel || 0);
  const boostText = (!isPetTurn && boostLv > 0) ? ` (Boost Lv.${boostLv})` : '';
  document.getElementById('drawer-actor-name').innerText = `${item.title}${boostText}`;
  document.getElementById('boost-ctrl').style.visibility = isPetTurn ? 'hidden' : 'visible';

  // 更新 Boost Lv.0-3 分段按鈕狀態
  const maxBoost = Math.min(GAME_RULES.combat.maxBoostLevel, pOwner.bp || 0);
  document.querySelectorAll('#boost-seg-bar .boost-seg-btn').forEach(btn => {
    const lv = Number(btn.dataset.boost) || 0;
    btn.classList.toggle('active', lv === boostLv);
    btn.disabled = lv > maxBoost;
  });

  // 更新 4 主按鈕狀態（寵物回合停用道具分頁；浮窗開啟時高亮對應主按鈕）
  const popoverStage = (gameState.ui && Number(gameState.ui.cmdPopoverStage)) || 0;
  document.querySelectorAll('#cmd-tabs .cmd-tab-btn').forEach(btn => {
    const tabKey = btn.dataset.cmdTab;
    btn.disabled = (tabKey === 'item' && isPetTurn);
    btn.classList.toggle('active', popoverStage > 0 && tabKey === rt.currentCommandTab);
  });
  const plannedSumEl = document.getElementById('cmd-planned-summary');
  if (plannedSumEl) {
    plannedSumEl.textContent = item.actionRef?.skill?.name ? `已選：${item.actionRef.skill.name}` : '';
  }
  syncCommandPopoverUI();

  const targetEnemy = rt.enemyState.find(e => e.id === rt.currentTargetId && e.hp > 0) || rt.enemyState.find(e => e.hp > 0);
  if (targetEnemy) {
    rt.currentTargetId = targetEnemy.id;
    document.getElementById('target-name-label').innerText = targetEnemy.name;
  }

  const grid = document.getElementById('skill-grid');
  const activeSkills = getActiveSkillEntries(item.unit);
  const boostMultVal = (1 + boostLv * (GAME_RULES.combat?.boostStepMult || 0.35)).toFixed(1);
  grid.innerHTML = activeSkills.map(({ skill: sk, idx: sIdx }) => {
    const isSelected = !item.actionRef.skill.isSeal && !item.actionRef.skill.isItem && !item.actionRef.skill.isAllyAttack && !item.actionRef.skill.isGuard && item.actionRef.skill.id === sk.id;
    const prev = getSkillPreviewMeta(sk, targetEnemy, isPetTurn ? 0 : boostLv);
    const lowMp = (sk.mp || 0) > (item.unit.mp || 0);
    const weakBadge = prev.isWeak ? '<span class="skill-weak-pill">弱點</span>' : '';
    const breakBadge = prev.canBreak ? '<span class="skill-break-pill">可破盾</span>' : '';
    const hitsBadge = (sk.type !== 'heal' && sk.type !== 'buff') ? `<span class="skill-hits-pill">${prev.totalHits}段</span>` : '';
    const boostHint = (!isPetTurn && boostLv > 0 && sk.type !== 'buff') ? `<span class="skill-boost-pill">⚡×${boostMultVal}</span>` : '';
    const costColor = lowMp ? 'style="color:#ff8a80;"' : '';
    const costLabel = sk.mp > 0 ? `${formatStatDisplay(sk.mp)} MP${lowMp ? '(不足)' : ''}` : '0 MP';
    return `
      <button class="skill-btn ${isSelected ? 'active' : ''}" data-action="openCommandTargetPickerSkill" data-arg="${sIdx}" data-arg-type="number">
        <div class="skill-btn-top">
          <span class="skill-title-flex">${getPixelIcon(sk.type)} ${sk.name}${hitsBadge}${weakBadge}${breakBadge}${boostHint}</span>
          <span class="skill-cost" ${costColor}>${costLabel}</span>
        </div>
        <div class="skill-desc">${sk.desc}</div>
      </button>
    `;
  }).join('');

  // 任務 2.6.1: 依 4 分頁控制顯示區域（封印卡整併至「🎒 道具」分頁）
  const attackPane = document.getElementById('cmd-pane-attack');
  const guardPane = document.getElementById('cmd-pane-guard');
  grid.style.display = (rt.currentCommandTab === 'skill') ? 'grid' : 'none';

  if (attackPane) {
    attackPane.style.display = (rt.currentCommandTab === 'attack') ? 'flex' : 'none';
    if (rt.currentCommandTab === 'attack') {
      const atkHits = 1 + boostLv;
      const baseSk = item.unit.skills.find(s => s.id === 's_atk') || item.unit.skills[0];
      const isEnemyMode = (rt.attackTargetMode === 'enemy');
      const aliveAllies = getPartyTargetOptions().filter(o => o.unit && o.unit.hp > 0);
      if (!aliveAllies.some(o => o.id === rt.attackAllyTargetId)) {
        rt.attackAllyTargetId = getSmartAttackAllyTargetId();
      }
      const isEnemySelected = isEnemyMode && baseSk && !item.actionRef.skill.isSeal && !item.actionRef.skill.isItem && !item.actionRef.skill.isAllyAttack && item.actionRef.skill.id === baseSk.id;
      const isAllySelected = !isEnemyMode && Boolean(item.actionRef.skill.isAllyAttack);

      const allySelectHTML = !isEnemyMode ? `
        <div class="item-target-bar">
          <span>🤝 友軍目標：</span>
          <select class="ally-target-select" data-change="onAttackAllyTargetChange">
            ${aliveAllies.map(o => {
              const isConf = ensureStatuses(o.unit).confuse > 0;
              return `<option value="${o.id}" ${o.id === rt.attackAllyTargetId ? 'selected' : ''}>${isConf ? '🌀 ' : ''}${o.label}</option>`;
            }).join('')}
          </select>
        </div>
      ` : '';

      const actionBtnHTML = isEnemyMode
        ? (baseSk ? `
            <button class="skill-btn ${isEnemySelected ? 'active' : ''}" data-action="openCommandTargetPickerAttackEnemy">
              <div class="skill-btn-top">
                <span class="skill-title-flex">${getPixelIcon(baseSk.type || 'sword')} ${baseSk.name}${(() => {
                  const bp = getSkillPreviewMeta(baseSk, targetEnemy, isPetTurn ? 0 : boostLv);
                  return (bp.isWeak ? '<span class="skill-weak-pill">弱點</span>' : '') + (bp.canBreak ? '<span class="skill-break-pill">可破盾</span>' : '');
                })()}</span>
                <span class="skill-cost" style="color:#80deea;">${atkHits} 段連擊 · 0 MP</span>
              </div>
              <div class="skill-desc">對【${targetEnemy ? targetEnemy.name : '敵方目標'}】發動 ${atkHits} 段物理普攻（隨 Boost Lv.${boostLv} 提升段數）</div>
            </button>
          ` : '')
        : `
            <button class="skill-btn ${isAllySelected ? 'active' : ''}" data-action="openCommandTargetPickerAttackAlly">
              <div class="skill-btn-top">
                <span class="skill-title-flex">${getPixelIcon('sword')} 輕擊友軍（打醒混亂）</span>
                <span class="skill-cost" style="color:#ffd54f;">安全輕擊 · 0 MP</span>
              </div>
              <div class="skill-desc">造成輕微傷害（保底留 1 HP），若目標處於混亂則立即解除！</div>
            </button>
          `;

      attackPane.innerHTML = `
        <div class="atk-mode-bar">
          <button type="button" class="atk-mode-btn ${isEnemyMode ? 'active' : ''}" data-action="setAttackTargetMode" data-arg="enemy">🎯 攻擊敵方</button>
          <button type="button" class="atk-mode-btn ${!isEnemyMode ? 'active' : ''}" data-action="setAttackTargetMode" data-arg="ally">🤝 攻擊友方（醒腦）</button>
        </div>
        ${allySelectHTML}
        ${actionBtnHTML}
      `;
    }
  }

  if (guardPane) {
    guardPane.style.display = (rt.currentCommandTab === 'guard') ? 'flex' : 'none';
    if (rt.currentCommandTab === 'guard') {
      const isGuardSel = Boolean(item.actionRef.skill?.isGuard || item.actionRef.skill?.type === 'guard');
      const guardRewardTag = isPetTurn ? '承受傷害 2/3 · 0 MP' : '承受傷害 2/3 · 額外 +1 BP';
      const guardDesc = isPetTurn
        ? '立刻擺出防禦架勢，本回合敵方攻擊傷害降為原本的 2/3。'
        : '立刻擺出防禦架勢，本回合敵方攻擊傷害降為原本的 2/3，行動時額外回復 +1 BP。';
      guardPane.innerHTML = `
        <button class="skill-btn ${isGuardSel ? 'active' : ''}" data-action="chooseGuardAction">
          <div class="skill-btn-top">
            <span class="skill-title-flex">${getPixelIcon('guard')} 防禦姿態</span>
            <span class="skill-cost" style="color:#ffd54f;">${guardRewardTag}</span>
          </div>
          <div class="skill-desc">${guardDesc}</div>
        </button>
      `;
    }
  }

  // Sprint 4 (Step 1): 玩家本體操作且切至「🎒 道具」分頁時顯示消耗品與封印卡
  const itemRow = document.getElementById('item-action-row');
  const sealRow = document.getElementById('seal-action-row');
  if (!isPetTurn && rt.currentCommandTab === 'item') {
    itemRow.style.display = 'flex';
    const allyOptions = getPartyTargetOptions();
    if (!allyOptions.some(o => o.id === gameState.itemTargetId)) {
      gameState.itemTargetId = getSmartItemTargetId('potion');
    }
    const activeItemId = item.actionRef.skill.isItem ? item.actionRef.skill.itemId : null;
    itemRow.innerHTML = `
      <div class="item-sec-label">🧪 戰鬥補給品</div>
      <div class="item-target-bar">
        <span>對象：</span>
        <select class="ally-target-select" data-change="onItemTargetChange">
          ${allyOptions.map(o => `<option value="${o.id}" ${o.id === gameState.itemTargetId ? 'selected' : ''}>${o.label}</option>`).join('')}
        </select>
      </div>
      <div class="item-btn-grid">
        ${Object.values(ITEM_CATALOG).map(it => {
          const qty = gameState.inventory[it.id] || 0;
          return `
            <button class="item-btn ${activeItemId === it.id ? 'active' : ''}" data-action="openCommandTargetPickerItem" data-arg="${it.id}" ${qty <= 0 ? 'disabled' : ''} title="${it.desc}">
              <span class="skill-title-flex">${getPixelIcon(it.icon)} ${it.name}</span>
              <span class="item-btn-qty">剩餘 ×${qty}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    // Sprint 1B: 玩家專屬封印卡快捷按鈕
    sealRow.style.display = 'flex';
    const hasCatchable = rt.enemyState.some(e => e.hp > 0 && !e.isBoss);
    const isSealSelected = Boolean(item.actionRef.skill.isSeal);
    const sealRateDesc = targetEnemy && !targetEnemy.isBoss
      ? `對【${targetEnemy.name}】投擲（目前捕獲率 ${calcCaptureRate(targetEnemy)}%）`
      : (hasCatchable ? 'BOSS 不可封印（點擊將自動鎖定可捕獲小怪）' : '場上已無可封印的小怪');

    sealRow.innerHTML = `
      <div class="item-sec-label" style="width:100%;">🃏 魔物封印卡</div>
      <button class="skill-btn seal-card-btn ${isSealSelected ? 'active' : ''}" data-action="openCommandTargetPickerSeal" ${gameState.sealCards <= 0 || !hasCatchable ? 'disabled' : ''}>
        <div class="skill-btn-top">
          <span class="skill-title-flex">${getPixelIcon('seal')} 投擲精靈盟約封印卡</span>
          <span class="skill-cost" style="color:#ffd54f;">剩餘 ${gameState.sealCards} 張</span>
        </div>
        <div class="skill-desc">${sealRateDesc}</div>
      </button>
    `;
  } else {
    itemRow.style.display = 'none';
    sealRow.style.display = 'none';
  }
}

// 任務 4D：統一玩家指令提交入口，委派至 CommandDispatcher（方便未來接入 WebSocket 真人封包）
export function submitPlayerCommand(playerId, actionRef, payload) {
  CommandDispatcher.submit(playerId, actionRef, payload, 'local');
  if (playerId === 'p1' && !actionRef?.isPet) {
    syncAIPlansForCaptainSeal(true);
  }
}

export function chooseSkill(skillIdx) {
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item) return;
  soundFX.play('ui');
  submitPlayerCommand(rt.partyState[item.rowIdx]?.id || 'p1', item.actionRef, {
    skill: item.unit.skills[skillIdx],
    targetId: rt.currentTargetId
  });

  rt.currentSelectIdx = (rt.currentSelectIdx + 1) % rt.selectableQueue.length;
  renderPartyPanel();
  renderCommandDrawer();
}

export function chooseSealCardAction() {
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item || item.actionRef.isPet) return;
  if (gameState.sealCards <= 0) {
    showBanner('🃏 封印卡已用盡！');
    return;
  }

  let targetEnemy = rt.enemyState.find(e => e.id === rt.currentTargetId && e.hp > 0);
  if (!targetEnemy || targetEnemy.isBoss) {
    // 自動貼心切換至存活的可抓小怪，方便玩家立即體驗抓寵
    const catchable = rt.enemyState.find(e => e.hp > 0 && !e.isBoss);
    if (!catchable) {
      soundFX.play('seal_fail');
      showBanner('🚫 場上僅剩 BOSS，BOSS 無法使用封印卡收服！');
      return;
    }
    rt.currentTargetId = catchable.id;
    targetEnemy = catchable;
    showBanner(`🃏 BOSS 不可封印，已自動將封印目標切換為【${catchable.name}】（捕獲率 ${calcCaptureRate(catchable)}%）！`);
  }

  soundFX.play('ui');
  submitPlayerCommand(rt.partyState[item.rowIdx]?.id || 'p1', item.actionRef, {
    skill: {
      id: 's_seal_card',
      name: '投擲封印卡',
      mp: 0,
      type: 'seal',
      isSeal: true,
      desc: '對殘血或破防魔物投擲封印卡'
    },
    targetId: targetEnemy.id
  });

  rt.currentSelectIdx = (rt.currentSelectIdx + 1) % rt.selectableQueue.length;
  renderPartyPanel();
  renderCommandDrawer();
}

// Sprint 4 (Step 1): 隊友道具目標清單與智慧預選
export function getPartyTargetOptions() {
  const opts = [];
  rt.partyState.forEach(p => {
    const tag = p.hp <= 0 ? ' [💀倒地]' : (hasAnyStatus(p) ? ' [⚠️異常]' : ` (${Math.round((p.hp / p.maxHp) * 100)}%HP)`);
    opts.push({ id: p.id, unit: p, label: `${p.name.slice(0, 4)}${tag}` });
    if (p.hasPet && p.pet) {
      const pTag = p.pet.hp <= 0 ? ' [💀倒地]' : (hasAnyStatus(p.pet) ? ' [⚠️異常]' : ` (${Math.round((p.pet.hp / p.pet.maxHp) * 100)}%HP)`);
      opts.push({ id: p.pet.id, unit: p.pet, label: `🐾 ${p.pet.name}${pTag}` });
    }
  });
  return opts;
}

export function findPartyUnitById(uid) {
  for (const p of rt.partyState) {
    if (p.id === uid) return p;
    if (p.hasPet && p.pet && p.pet.id === uid) return p.pet;
  }
  return rt.partyState[0];
}

export function getSmartItemTargetId(itemId) {
  const opts = getPartyTargetOptions();
  if (opts.length === 0) return 'p1';
  if (itemId === 'potion') {
    const dead = opts.find(o => o.unit.hp <= 0);
    if (dead) return dead.id;
    return [...opts].sort((a, b) => (a.unit.hp / a.unit.maxHp) - (b.unit.hp / b.unit.maxHp))[0].id;
  }
  if (itemId === 'bread') {
    const alive = opts.filter(o => o.unit.hp > 0);
    if (alive.length > 0) {
      return [...alive].sort((a, b) => (a.unit.mp / a.unit.maxMp) - (b.unit.mp / b.unit.maxMp))[0].id;
    }
  }
  if (itemId === 'herb') {
    const afflicted = opts.find(o => o.unit.hp > 0 && hasAnyStatus(o.unit));
    if (afflicted) return afflicted.id;
  }
  return gameState.itemTargetId || opts[0].id;
}

export function onItemTargetChange(uid) {
  soundFX.play('ui');
  gameState.itemTargetId = uid;
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (item && item.actionRef?.skill?.isItem) {
    CommandDispatcher.updateTarget(rt.partyState[item.rowIdx]?.id || 'p1', item.actionRef, { allyTargetId: uid }, 'local');
  }
}

export function chooseBattleItemAction(itemId, explicitTarget = false) {
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item || item.actionRef.isPet) return;
  const def = ITEM_CATALOG[itemId];
  if (!def || (gameState.inventory[itemId] || 0) <= 0) {
    soundFX.play('seal_fail');
    showBanner(`🎒 【${def ? def.name : '道具'}】已用完，請回營火商店補充！`);
    return;
  }

  // 若目前選取的對象不需要該道具，貼心自動建議最需要救場的隊友
  const smartId = getSmartItemTargetId(itemId);
  const currentTarget = findPartyUnitById(gameState.itemTargetId);
  if (
    !explicitTarget && (
      (itemId === 'potion' && currentTarget && currentTarget.hp >= currentTarget.maxHp) ||
      (itemId === 'herb' && currentTarget && !hasAnyStatus(currentTarget)) ||
      (itemId === 'bread' && currentTarget && currentTarget.mp >= currentTarget.maxMp)
    )
  ) {
    gameState.itemTargetId = smartId;
  }

  soundFX.play('ui');
  const chosenAlly = findPartyUnitById(gameState.itemTargetId);
  submitPlayerCommand(rt.partyState[item.rowIdx]?.id || 'p1', item.actionRef, {
    skill: {
      id: `item_${itemId}`,
      name: `道具:${def.name}`,
      mp: 0,
      type: def.icon,
      isItem: true,
      itemId,
      desc: def.desc
    },
    allyTargetId: gameState.itemTargetId
  });
  showBanner(`🎒 已指定對【${chosenAlly ? chosenAlly.name : '隊友'}】使用【${def.name}】！`);

  rt.currentSelectIdx = (rt.currentSelectIdx + 1) % rt.selectableQueue.length;
  renderPartyPanel();
  renderCommandDrawer();
}

export function addBoost() {
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item || item.actionRef.isPet) return;
  const p = rt.partyState[item.rowIdx];
  if ((p.boostLevel || 0) < p.bp && (p.boostLevel || 0) < GAME_RULES.combat.maxBoostLevel) {
    CommandDispatcher.setBoost(p, (p.boostLevel || 0) + 1, 'local');
    soundFX.play('boost');
    rt.vfxEngine.spawn('heal', p.mesh.position, { scale: 1.7, lightColor: '#00e5ff', silent: true, noDarkCast: true, yOffset: 0.7 });
    renderPartyPanel();
    renderCommandDrawer();
  }
}

export function clearBoost() {
  soundFX.play('ui');
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item) return;
  CommandDispatcher.setBoost(rt.partyState[item.rowIdx], 0, 'local');
  renderPartyPanel();
  renderCommandDrawer();
}


export function syncBattleTargetMarker(t = 0) {
  const isBattle = typeof gameState !== 'undefined' && gameState.mode === 'BATTLE';
  if (!isBattle || !Array.isArray(rt.enemyState)) {
    if (rt.targetGroundRing) rt.targetGroundRing.visible = false;
    if (rt.targetArrowMesh) rt.targetArrowMesh.visible = false;
    return null;
  }
  let target = rt.enemyState.find((e) => e && e.id === rt.currentTargetId && e.hp > 0 && !e.captured);
  if (!target) {
    target = rt.enemyState.find((e) => e && e.hp > 0 && !e.captured) || null;
    if (target) rt.currentTargetId = target.id;
  }
  if (!target) {
    if (rt.targetGroundRing) rt.targetGroundRing.visible = false;
    if (rt.targetArrowMesh) rt.targetArrowMesh.visible = false;
    return null;
  }
  const pos = (target.mesh && target.mesh.position) ? target.mesh.position : target.basePos;
  if (pos) {
    if (rt.targetGroundRing) {
      rt.targetGroundRing.visible = true;
      rt.targetGroundRing.position.set(pos.x, 0.055, pos.z);
      const baseS = target.isBoss ? 1.34 : 0.96;
      const pulse = baseS * (1 + Math.sin(t * 4.2) * 0.055);
      rt.targetGroundRing.scale.set(pulse, pulse, 1);
      rt.targetGroundRing.rotation.z = -t * 0.9;
    }
    if (rt.targetArrowMesh) {
      rt.targetArrowMesh.visible = true;
      const h = target.renderScale || target.scale || 1.65;
      const bob = Math.sin(t * 5.2) * 0.11;
      rt.targetArrowMesh.position.set(pos.x, h + 0.36 + bob, pos.z);
    }
  }
  return target;
}
export function selectTarget(enemyId) {
  const e = rt.enemyState.find(en => en.id === enemyId && en.hp > 0 && !en.captured);
  if (!e) return;
  soundFX.play('ui');
  rt.currentTargetId = enemyId;
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (item) {
    CommandDispatcher.updateTarget(rt.partyState[item.rowIdx]?.id || 'p1', item.actionRef, { targetId: enemyId }, 'local');
    if (item.actionRef?.skill?.isSeal) {
      syncAIPlansForCaptainSeal(true);
      renderPartyPanel();
    }
  }
  syncBattleTargetMarker(0);
  renderCommandDrawer();
}


export function toggleSpeed() {
  soundFX.play('ui');
  rt.speedMult = rt.speedMult === 1 ? 1.8 : 1;
  const speedBtn = document.getElementById('speed-btn');
  if (speedBtn) speedBtn.innerText = `演出速度: ${rt.speedMult}x`;
}

// ============================================================================
// 任務 3.10.2：底部「號令」向上彈出選單＋撤退／重試 3 秒雙擊確認
// ============================================================================
export const battleOrderConfirmState = {
  action: null,
  timerId: null
};

export const BATTLE_ORDER_CONFIRM_CONFIG = {
  escape: {
    btnId: 'btn-battle-escape',
    defaultLabel: '撤退回地圖',
    armedLabel: '確定撤退？'
  },
  retry: {
    btnId: 'btn-battle-retry',
    defaultLabel: '重試本戰',
    armedLabel: '確定重試？'
  }
};

export function resetBattleOrderConfirm() {
  if (battleOrderConfirmState.timerId) {
    clearTimeout(battleOrderConfirmState.timerId);
    battleOrderConfirmState.timerId = null;
  }
  battleOrderConfirmState.action = null;
  Object.values(BATTLE_ORDER_CONFIRM_CONFIG).forEach(cfg => {
    const btn = typeof document !== 'undefined' ? document.getElementById(cfg.btnId) : null;
    if (btn) {
      btn.textContent = cfg.defaultLabel;
      btn.classList.remove('confirm-armed');
    }
  });
}

export function setBattleOrdersMenuOpen(open) {
  const nextOpen = Boolean(open);
  if (!gameState.ui) {
    gameState.ui = { mapMode: 'simple', partyView: 'hidden', battlePartyCollapsed: false, battleOrdersOpen: false, devToolsVisible: false, activeMenuTab: null };
  }
  gameState.ui.battleOrdersOpen = nextOpen;
  if (!nextOpen) {
    resetBattleOrderConfirm();
  }
  if (typeof document !== 'undefined') {
    const menu = document.getElementById('battle-orders-menu');
    const trigger = document.getElementById('btn-battle-orders-toggle');
    if (menu) menu.classList.toggle('open', nextOpen);
    if (trigger) {
      trigger.classList.toggle('active', nextOpen);
      trigger.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    }
  }
  return { ok: true, battleOrdersOpen: nextOpen };
}

export function toggleBattleOrdersMenu() {
  if (typeof soundFX !== 'undefined' && soundFX && typeof soundFX.play === 'function') {
    soundFX.play('ui');
  }
  const cur = Boolean(gameState.ui && gameState.ui.battleOrdersOpen);
  return setBattleOrdersMenuOpen(!cur);
}

export function closeBattleOrdersMenu() {
  return setBattleOrdersMenuOpen(false);
}

export function confirmBattleOrderAction(action) {
  const cfg = BATTLE_ORDER_CONFIRM_CONFIG[action];
  if (!cfg) return { ok: false, reason: 'unknown_action' };
  if (battleOrderConfirmState.action === action) {
    resetBattleOrderConfirm();
    closeBattleOrdersMenu();
    if (action === 'escape') {
      escapeToOverworld();
    } else if (action === 'retry') {
      resetBattle();
    }
    return { ok: true, executed: true, action };
  }
  resetBattleOrderConfirm();
  if (typeof soundFX !== 'undefined' && soundFX && typeof soundFX.play === 'function') {
    soundFX.play('ui');
  }
  battleOrderConfirmState.action = action;
  const btn = typeof document !== 'undefined' ? document.getElementById(cfg.btnId) : null;
  if (btn) {
    btn.textContent = cfg.armedLabel;
    btn.classList.add('confirm-armed');
  }
  battleOrderConfirmState.timerId = setTimeout(() => {
    resetBattleOrderConfirm();
  }, 3000);
  return { ok: true, armed: true, action };
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    if (gameState.ui && gameState.ui.battleOrdersOpen) {
      const anchor = document.getElementById('battle-orders-anchor');
      if (anchor && !anchor.contains(e.target)) {
        closeBattleOrdersMenu();
      }
    }
    if (gameState.ui && gameState.ui.mobilePartyExpandedIdx !== null && gameState.ui.mobilePartyExpandedIdx !== undefined) {
      const panel = document.getElementById('party-panel');
      if (panel && !panel.contains(e.target)) {
        closeMobilePartyCard();
      }
    }
    if (gameState.ui && gameState.ui.cmdPopoverStage > 0) {
      const drawer = document.getElementById('command-drawer');
      if (drawer && !drawer.contains(e.target)) {
        closeCommandPopovers();
      }
    }
  });
}
export function renderTurnOrderTrack(activeId = null) {
  const units = [];
  rt.partyState.forEach(p => {
    if (p.inParty === false) return;
    if (p.hp > 0) units.push({ id: p.id, name: p.name.slice(0, 2), agi: p.agi, isEnemy: false });
    if (p.hasPet && p.pet.hp > 0) units.push({ id: p.pet.id, name: p.pet.name.slice(0, 2), agi: p.pet.agi, isEnemy: false });
  });
  rt.enemyState.forEach(e => {
    if (e.hp > 0) units.push({ id: e.id, name: e.broken ? '暈眩' : e.name.slice(0, 2), agi: e.agi, isEnemy: true });
  });
  units.sort((a, b) => b.agi - a.agi);

  document.getElementById('order-track').innerHTML = units.map(u => `
    <div class="order-icon ${u.isEnemy ? 'enemy' : ''} ${u.id === activeId ? 'active' : ''}">
      <span>${u.name}</span>
    </div>
  `).join('');
}


export function toggleModal(modalId) {
  soundFX.play('ui');
  const ids = ['vfx-modal', 'sprite-modal', 'bestiary-modal'];
  const btnMap = {
    'vfx-modal': 'btn-open-vfx',
    'sprite-modal': 'btn-open-sprite',
    'bestiary-modal': 'btn-open-bestiary'
  };
  ids.forEach(id => {
    const el = document.getElementById(id);
    const btn = document.getElementById(btnMap[id]);
    if (!el) return;
    if (id === modalId) {
      const opening = !el.classList.contains('open');
      el.classList.toggle('open', opening);
      if (btn) btn.classList.toggle('active', opening);
      if (opening && id === 'vfx-modal') initVFXStudioUI();
      if (opening && id === 'sprite-modal') updateSpritePreviewCanvas();
      if (opening && id === 'bestiary-modal') renderBestiaryModal();
    } else {
      el.classList.remove('open');
      if (btn) btn.classList.remove('active');
    }
  });
}

// 任務 3.7.2: 冒險圖鑑 4 分頁渲染（BOSS / 怪物 / NPC / 旅伴，分類分頁不使用 emoji）
export function renderBestiaryModal() {
  const body = document.getElementById('bestiary-body');
  if (!body) return;

  if (!hooks.CODEX_TABS.some((t) => t.key === rt.activeCodexTab)) rt.activeCodexTab = 'boss';
  const tabBarHtml = `
    <div class="codex-tab-bar" id="codex-tab-bar" role="tablist" aria-label="圖鑑分類">
      ${hooks.CODEX_TABS.map((t) => {
        const count = hooks.getCodexEntriesByTab(t.key).length;
        const isActive = t.key === rt.activeCodexTab;
        return `<button type="button" class="codex-tab-btn ${isActive ? 'active' : ''}" data-codex-tab="${t.key}" role="tab" aria-selected="${isActive}" data-action="switchCodexTab" data-arg="${t.key}">${t.label} (${count})</button>`;
      }).join('')}
    </div>
  `;

  const entries = hooks.getCodexEntriesByTab(rt.activeCodexTab);

  if (rt.activeCodexTab === 'boss' || rt.activeCodexTab === 'monster') {
    const seenCount = BESTIARY_CATALOG.filter(m => (gameState.bestiary[m.id]?.seen || 0) > 0).length;
    const catchableTotal = BESTIARY_CATALOG.filter(m => m.catchable).length;
    const capCount = BESTIARY_CATALOG.filter(m => m.catchable && (gameState.bestiary[m.id]?.captured || 0) > 0).length;
    const pct = Math.round(((seenCount + capCount) / (BESTIARY_CATALOG.length + catchableTotal)) * 100);

    body.innerHTML = `
      ${tabBarHtml}
      <div class="bestiary-progress">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong>圖鑑探索完成度：${pct}%</strong>
          <span style="color:#ffe082;">遭遇 ${seenCount}/${BESTIARY_CATALOG.length} · 收服 ${capCount}/${catchableTotal}</span>
        </div>
        <div class="bestiary-bar-bg"><div class="bestiary-bar-fill" style="width:${pct}%"></div></div>
        <div style="font-size:10px;color:#b0bec5;display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;">
          <span>${gameState.bestiaryMilestones.allSeen ? '[已完成]' : '[未達成]'} 全魔物遭遇獎 ($200)</span>
          <span>${gameState.bestiaryMilestones.allCatchable ? '[已完成]' : '[未達成]'} 全種族收服獎 ($350 + 2張封印卡)</span>
        </div>
      </div>
      <div class="bestiary-grid">
        ${entries.map(m => {
          const rec = gameState.bestiary[m.id] || { seen: 0, defeated: 0, captured: 0 };
          const isSeen = rec.seen > 0;
          const isCap = rec.captured > 0;
          const statusTag = m.catchable
            ? (isCap ? `<span style="color:#69f0ae;font-size:10px;">已收服 (${rec.captured})</span>` : `<span style="color:#ffe082;font-size:10px;">可封印</span>`)
            : `<span style="color:#ff8a80;font-size:10px;">區域 BOSS</span>`;
          return `
            <div class="bestiary-card ${isCap ? 'captured' : ''} ${!isSeen ? 'unseen' : ''}">
              <canvas class="bestiary-thumb" id="bestiary-cv-${m.id}" width="48" height="48"></canvas>
              <div class="bestiary-info">
                <div class="bestiary-head">
                  <span>${isSeen ? m.name : '？？？ (尚未遭遇)'}</span>
                  ${statusTag}
                </div>
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <span class="crystal-pill">水晶 ${formatCrystalLabel(m.crystal)}</span>
                  <span style="font-size:10px;color:#90caf9;">出沒：${m.habitat}</span>
                </div>
                <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                  <span>弱點：</span>
                  ${m.weaknesses.map(w => `<span class="weak-icon" style="width:16px;height:16px;">${PIXEL_ICONS[w] || ''}</span>`).join('')}
                  <span style="margin-left:4px;color:#f48fb1;">異常：${m.ailment}</span>
                </div>
                <div style="font-size:10px;color:#b0bec5;">${isSeen ? m.desc : '前往對應區域遭遇此魔物即可解鎖詳細生態與戰術情報。'}</div>
                <div style="font-size:9.5px;color:#80deea;">遭遇 ${rec.seen} 次 · 擊敗 ${rec.defeated} 次${m.catchable ? ` · 放生價值 $${m.releaseGold}+` : ''}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    entries.forEach(m => {
      const cv = document.getElementById(`bestiary-cv-${m.id}`);
      if (!cv) return;
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const reg = customSpriteRegistry[m.id];
      const sheet = reg?.imageElement || reg?.canvas || createUnitDefaultSheetCanvas(m.id);
      const cols = reg?.cols || 4;
      const rows = reg?.rows || 2;
      const fw = sheet.width / cols;
      const fh = sheet.height / rows;
      ctx.clearRect(0, 0, 48, 48);
      ctx.drawImage(sheet, 0, 0, fw, fh, 0, 0, 48, 48);

      const isSeen = (gameState.bestiary[m.id]?.seen || 0) > 0;
      if (!isSeen) {
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = '#111622';
        ctx.fillRect(0, 0, 48, 48);
        ctx.globalCompositeOperation = 'source-over';
      }
    });
    return;
  }

  if (rt.activeCodexTab === 'npc') {
    body.innerHTML = `
      ${tabBarHtml}
      <div class="bestiary-grid">
        ${entries.map((npc) => {
          const shortMark = (npc.name || 'N').slice(0, 1);
          const servicesHtml = (npc.services || []).map((svc) => `<span class="codex-tag">${svc}</span>`).join('');
          return `
            <div class="bestiary-card">
              <div class="codex-npc-avatar" aria-hidden="true">${shortMark}</div>
              <div class="bestiary-info">
                <div class="bestiary-head">
                  <span>${npc.name}</span>
                  <span style="color:#ffe082;font-size:10px;">${npc.role}</span>
                </div>
                <div style="font-size:10px;color:#90caf9;">位置：${npc.location}</div>
                <div style="font-size:10px;color:#b0bec5;">${npc.desc}</div>
                <div class="codex-tag-row">${servicesHtml}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    return;
  }

  // companion tab
  body.innerHTML = `
    ${tabBarHtml}
    <div class="bestiary-grid">
      ${entries.map((c) => {
        const isInParty = c.inParty !== false;
        const statusBadge = isInParty
          ? '<span style="color:#69f0ae;font-size:10px;">隊伍中</span>'
          : '<span style="color:#ffb74d;font-size:10px;">營地待命</span>';
        const lb = Number.isFinite(c.limitBreak) ? c.limitBreak : 0;
        const aff = Number.isFinite(c.affinity) ? c.affinity : 50;
        const petText = c.pet ? `${c.pet.name} Lv.${c.pet.lv || 1}` : '無同行寵物';
        const roleLabel = c.memberType === 'human' ? '真人玩家席位' : 'AI 旅伴';
        return `
          <div class="bestiary-card ${isInParty ? 'captured' : ''}">
            <canvas class="bestiary-thumb" id="bestiary-cv-${c.id}" width="48" height="48"></canvas>
            <div class="bestiary-info">
              <div class="bestiary-head">
                <span>${c.name} · Lv.${c.lv || 1}</span>
                ${statusBadge}
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:10px;color:#90caf9;">
                <span>${c.role || '冒險旅伴'}</span>
                <span style="color:#b0bec5;">(${roleLabel})</span>
              </div>
              <div style="font-size:10px;color:#cfd8dc;">HP ${formatHpDisplay(c.hp)}/${formatStatDisplay(c.maxHp)} · MP ${formatMpDisplay(c.mp)}/${formatStatDisplay(c.maxMp)} · 敏捷 ${formatStatDisplay(c.agi)}</div>
              <div class="codex-tag-row">
                <span class="codex-tag">限界突破 Lv.${lb}</span>
                <span class="codex-tag">親密度 ${aff}/100</span>
                <span class="codex-tag">旅伴寵物：${petText}</span>
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  entries.forEach((c) => {
    const cv = document.getElementById(`bestiary-cv-${c.id}`);
    if (!cv) return;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const reg = customSpriteRegistry[c.id];
    const sheet = reg?.imageElement || reg?.canvas || createUnitDefaultSheetCanvas(c.id);
    const cols = reg?.cols || 4;
    const rows = reg?.rows || 2;
    const fw = sheet.width / cols;
    const fh = sheet.height / rows;
    ctx.clearRect(0, 0, 48, 48);
    ctx.drawImage(sheet, 0, 0, fw, fh, 0, 0, 48, 48);
  });
}

export function initVFXStudioUI() {
  const grid = document.getElementById('vfx-preset-grid');
  grid.innerHTML = Object.keys(rt.vfxEngine.catalog).map(key => {
    const item = rt.vfxEngine.catalog[key];
    const isCustom = !!rt.vfxEngine.customRegistry[key];
    return `
      <button class="vfx-preset-btn ${key === rt.selectedVFXKey ? 'selected' : ''}" data-action="selectAndFireVFX" data-arg="${key}">
        ${isCustom ? '★ ' : ''}${item.label}
      </button>
    `;
  }).join('');
  updateVFXMetaUI();
}

export function selectAndFireVFX(key) {
  rt.selectedVFXKey = key;
  document.getElementById('vfx-bind-slot').value = key;
  syncVFXCustomFields();
  initVFXStudioUI();
  fireSelectedVFXOnStage();
}

export function syncVFXCustomFields() {
  const key = document.getElementById('vfx-bind-slot').value;
  rt.selectedVFXKey = key;
  const src = rt.vfxEngine.getVFXSource(key);
  document.getElementById('vfx-cols').value = src.cols;
  document.getElementById('vfx-rows').value = src.rows;
  document.getElementById('vfx-fps').value = src.fps;
  document.getElementById('vfx-scale').value = src.scale;
  document.getElementById('vfx-light-color').value = src.lightColor || '#ff8f00';
  document.getElementById('vfx-additive').checked = src.additive;
  updateVFXMetaUI();
}

export function updateVFXMetaUI() {
  const def = rt.vfxEngine.catalog[rt.selectedVFXKey];
  const src = rt.vfxEngine.getVFXSource(rt.selectedVFXKey);
  const customFlag = rt.vfxEngine.customRegistry[rt.selectedVFXKey] ? ' [外部自訂圖集]' : ' [程序生成]';
  document.getElementById('vfx-selected-title').innerText = `${def.label} (${rt.selectedVFXKey})${customFlag}`;
  document.getElementById('vfx-selected-meta').innerText =
    `${src.cols * src.rows} 幀 (${src.cols}×${src.rows}) · ${src.fps} FPS · ${src.additive ? 'Additive 發光' : '一般混合'}`;
}

export function fireSelectedVFXOnStage() {
  const key = rt.selectedVFXKey;
  if (gameState.mode === 'OVERWORLD') {
    const lp = rt.owPartyMembers[0].mesh.position;
    rt.vfxEngine.spawn(key, lp, { yOffset: 1.0 });
    showBanner(`✨ 探索地圖測試播放：【${rt.vfxEngine.catalog[key].label}】`);
    return;
  }
  if (key === 'heal') {
    rt.partyState.forEach((p, idx) => {
      if (p.mesh) rt.vfxEngine.spawn('heal', p.mesh.position, { silent: idx > 0, yOffset: 1.0 });
    });
    showBanner(`✨ 測試播放：【超強補血】全體像素聖光柱`);
    return;
  }
  const boss = rt.enemyState.find(e => e.hp > 0) || rt.enemyState[0];
  const opts = { yOffset: boss.scale * 0.52 };
  if (key === 'multishot' && rt.partyState[3]?.mesh) opts.startPos = rt.partyState[3].mesh.position;
  if (key === 'meteor') opts.startPos = boss.mesh.position.clone().add(new THREE.Vector3(2.8, 4.6, 0));
  rt.vfxEngine.spawn(key, boss.mesh.position, opts);
  showBanner(`✨ 測試播放：【${rt.vfxEngine.catalog[key].label}】動態光影與 3D 粒子演出`);
}

export function downloadSelectedVFXSheet() {
  const src = rt.vfxEngine.getVFXSource(rt.selectedVFXKey);
  const canvas = src.canvas || rt.vfxEngine.builtInSheets[rt.selectedVFXKey];
  if (!canvas) return;
  const link = document.createElement('a');
  link.download = `pixelfx_${rt.selectedVFXKey}_${src.cols}x${src.rows}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showBanner(`⬇️ 已匯出透明背景 VFX 圖集：pixelfx_${rt.selectedVFXKey}.png`);
}

export function handleVFXUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const slot = document.getElementById('vfx-bind-slot').value;
  const cols = Math.max(1, parseInt(document.getElementById('vfx-cols').value) || 1);
  const rows = Math.max(1, parseInt(document.getElementById('vfx-rows').value) || 1);
  const fps = Math.max(2, parseInt(document.getElementById('vfx-fps').value) || 14);
  const scale = Math.max(0.5, parseFloat(document.getElementById('vfx-scale').value) || 2.8);
  const lightColor = document.getElementById('vfx-light-color').value || '#ff9100';
  const additive = document.getElementById('vfx-additive').checked;

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const def = rt.vfxEngine.catalog[slot];
      rt.vfxEngine.customRegistry[slot] = {
        imageElement: img,
        cols, rows, fps, scale, lightColor,
        lightPower: def.lightPower,
        additive,
        darkCast: def.darkCast,
        shake: def.shake,
        sfx: def.sfx
      };
      rt.selectedVFXKey = slot;
      initVFXStudioUI();
      fireSelectedVFXOnStage();
      showBanner(`✅ 已將外部 VFX 圖集綁定至【${def.label}】並立即試放！`);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
  event.target.value = '';
}

export function resetCustomVFXSlot() {
  const slot = document.getElementById('vfx-bind-slot').value;
  delete rt.vfxEngine.customRegistry[slot];
  syncVFXCustomFields();
  initVFXStudioUI();
  showBanner(`🔄 已將【${rt.vfxEngine.catalog[slot].label}】還原為內建程序像素 VFX`);
}

export function updateLiveVFXPreview(dt) {
  const modal = document.getElementById('vfx-modal');
  if (!modal || !modal.classList.contains('open') || !rt.vfxEngine) return;
  const src = rt.vfxEngine.getVFXSource(rt.selectedVFXKey);
  const total = src.cols * src.rows;
  rt.vfxPreviewFrameTimer += dt;
  if (rt.vfxPreviewFrameTimer >= 1 / src.fps) {
    rt.vfxPreviewFrameTimer = 0;
    rt.vfxPreviewFrameIdx = (rt.vfxPreviewFrameIdx + 1) % total;
  }

  const previewCanvas = document.getElementById('vfx-live-canvas');
  const ctx = previewCanvas.getContext('2d');
  ctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
  ctx.imageSmoothingEnabled = false;

  const imgSrc = src.imageElement || src.canvas;
  if (!imgSrc) return;
  const fw = imgSrc.width / src.cols;
  const fh = imgSrc.height / src.rows;
  const c = rt.vfxPreviewFrameIdx % src.cols;
  const r = Math.floor(rt.vfxPreviewFrameIdx / src.cols);
  ctx.drawImage(imgSrc, c * fw, r * fh, fw, fh, 0, 0, previewCanvas.width, previewCanvas.height);
}

// 角色 Sprite Sheet 工坊函式
export function findUnitById(unitId) {
  for (const p of rt.partyState) {
    if (p.id === unitId) return p;
    if (p.pet && (p.pet.id === unitId || p.pet.sourceUnitId === unitId)) return p.pet;
  }
  return rt.enemyState.find(e => e.id === unitId || e.spriteId === unitId);
}

export function updateSpritePreviewCanvas() {
  const unitId = document.getElementById('sprite-unit-select').value;
  const reg = customSpriteRegistry[unitId];
  if (!reg) return;
  document.getElementById('sheet-cols').value = reg.cols;
  document.getElementById('sheet-rows').value = reg.rows;

  const prev = document.getElementById('sheet-preview-canvas');
  const ctx = prev.getContext('2d');
  ctx.clearRect(0, 0, prev.width, prev.height);
  ctx.imageSmoothingEnabled = false;
  const imgSrc = reg.imageElement || reg.canvas || reg.texture?.image;
  if (imgSrc) ctx.drawImage(imgSrc, 0, 0, prev.width, prev.height);
}

export function onSpriteGridChange() {
  const unitId = document.getElementById('sprite-unit-select').value;
  const cols = Math.max(1, parseInt(document.getElementById('sheet-cols').value) || 1);
  const rows = Math.max(1, parseInt(document.getElementById('sheet-rows').value) || 1);
  if (customSpriteRegistry[unitId]) {
    customSpriteRegistry[unitId].cols = cols;
    customSpriteRegistry[unitId].rows = rows;
  }
  const unit = findUnitById(unitId);
  if (unit && unit.animator) {
    unit.animator.cols = cols;
    unit.animator.rows = rows;
    unit.animator.texture.repeat.set(1 / cols, 1 / rows);
    unit.animator.updateUV();
  }
}

export function applySpriteTextureToUnit(targetUnit, img, cols, rows) {
  if (!targetUnit || !targetUnit.mesh) return null;
  const tex = new THREE.Texture(img);
  tex.needsUpdate = true;
  targetUnit.animator = new SpriteSheetAnimator(tex, cols, rows, 5.5);
  targetUnit.mesh.material.map = tex;
  targetUnit.mesh.material.needsUpdate = true;
  targetUnit.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: tex,
    alphaTest: 0.5
  });
  return tex;
}

export function handleSpriteFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const unitId = document.getElementById('sprite-unit-select').value;
  const cols = Math.max(1, parseInt(document.getElementById('sheet-cols').value) || 1);
  const rows = Math.max(1, parseInt(document.getElementById('sheet-rows').value) || 1);

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const unit = findUnitById(unitId);
      const regTex = applySpriteTextureToUnit(unit, img, cols, rows) || (() => {
        const t = new THREE.Texture(img);
        t.needsUpdate = true;
        return t;
      })();
      customSpriteRegistry[unitId] = { texture: regTex, cols, rows, imageElement: img };

      // 同步更新探索地圖上的 4 人跟隨精靈與雙區域地圖魔物貼圖
      rt.owPartyMembers.forEach(m => {
        if (m.id === unitId) applySpriteTextureToUnit(m, img, cols, rows);
      });
      [...rt.owEnemiesByZone.desert, ...rt.owEnemiesByZone.dungeon].forEach(en => {
        if (en.spriteId === unitId && en.mesh) applySpriteTextureToUnit(en, img, cols, rows);
      });

      updateSpritePreviewCanvas();
      showBanner(`✅ 已替換【${unit ? unit.name : unitId}】的 Sprite Sheet（戰鬥與探索陰影已同步）！`);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
  event.target.value = '';
}

export function downloadCurrentSpriteSheet() {
  const unitId = document.getElementById('sprite-unit-select').value;
  const reg = customSpriteRegistry[unitId];
  if (!reg) return;
  const src = reg.canvas || document.getElementById('sheet-preview-canvas');
  const link = document.createElement('a');
  link.download = `${unitId}_spritesheet_${reg.cols}x${reg.rows}.png`;
  link.href = src.toDataURL('image/png');
  link.click();
}

export function downloadAll4HeroSheets() {
  ['p1', 'p2', 'p3', 'pet3', 'p4'].forEach((id, idx) => {
    setTimeout(() => {
      const reg = customSpriteRegistry[id];
      if (reg && reg.canvas) {
        const link = document.createElement('a');
        link.download = `${id}_spritesheet_4x2.png`;
        link.href = reg.canvas.toDataURL('image/png');
        link.click();
      }
    }, idx * 240);
  });
  showBanner('📦 正在依序下載 4 位主角與綠翼使魔的 4×2 透明 PNG Sprite Sheet！');
}

// 任務 2.1.2：支援探索模式 (OVERWORLD) 直接測試地圖角色與存活魔物的攻擊動作幀
export async function testSelectedSpriteAttack() {
  const selectEl = document.getElementById('sprite-unit-select');
  const unitId = selectEl.value;
  const unitLabel = selectEl.options[selectEl.selectedIndex]?.text || unitId;
  let unit = null;

  if (gameState.mode === 'OVERWORLD') {
    unit = rt.owPartyMembers.find(m => m.id === unitId)
      || rt.owEnemies.find(e => e.spriteId === unitId && !e.defeated);

    if (!unit || !unit.animator) {
      soundFX.play('ui');
      if (unitId.startsWith('pet')) {
        showBanner(`🐾 寵物僅於戰鬥舞台登場，請進入任意戰鬥後再測試【${unitLabel}】攻擊幀！`);
      } else {
        showBanner(`🗺️ 【${unitLabel}】目前不在本區探索地圖上（或已被擊敗），請切換區域、重置魔物或進戰後再測試！`);
      }
      return;
    }
  } else {
    unit = findUnitById(unitId);
    if (!unit || !unit.animator || (unit.mesh && !unit.mesh.visible)) {
      soundFX.play('ui');
      showBanner(`⚔️ 【${unitLabel}】目前未在本場戰鬥中登場，無法測試攻擊幀！`);
      return;
    }
  }

  const yOffset = unit.scale ? Math.max(0.9, unit.scale * 0.5) : 0.9;
  unit.animator.playState('attack');
  rt.vfxEngine.spawn('slash_combo', unit.mesh.position, { scale: 1.9, yOffset });
  showBanner(`⚔️ 正在測試【${unitLabel}】攻擊動作幀（Row 1）！`);
  await sleep(750);
  unit.animator.playState('idle');
}


export function spawnDamagePopup(pos3D, text, extraClass = '') {
  const screen = projectToScreen(pos3D.clone().add(new THREE.Vector3(0, 1.45, 0)));
  const el = document.createElement('div');
  el.className = `dmg-popup ${extraClass}`;
  el.style.left = `${screen.x}px`;
  el.style.top = `${screen.y}px`;
  el.innerText = text;
  document.getElementById('game-container').appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

export function showBanner(msg) {
  const b = document.getElementById('battle-banner');
  b.innerText = msg;
  b.style.opacity = 1;
}

