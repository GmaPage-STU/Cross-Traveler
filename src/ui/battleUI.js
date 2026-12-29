import * as THREE from 'three';
import { BESTIARY_CATALOG, GAME_DATA, ITEM_CATALOG, STATUS_META } from '../data/gameData.js';
import { GAME_RULES, PIXEL_ICONS, buildSyntheticSkillMeta, calcCaptureRate, ensureStatuses, formatCrystalLabel, formatHpDisplay, formatMpDisplay, formatStatDisplay, getActionPriority, getHpBarStateClass, getPixelIcon, getSkillIconKey, getUnitBasicAttack, hasAnyStatus, isAllyGuardSkill, isBuffSkill, isHealSkill, isNonAttackSkill, isProtectionSkill, isSelfDefendSkill, soundFX } from '../data/rules.js';
import { hooks } from '../core/hooks.js';
import { customSpriteRegistry, gameState, rt, syncActivePetToBag } from '../core/state.js';
import { CommandDispatcher } from '../core/dispatcher.js';
import { SpriteSheetAnimator, createAnimatedBillboardUnit, createUnitDefaultSheetCanvas, createVillagerSprite } from '../scene/sprites.js';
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
  const walletDetailsHTML = isBattleMode ? '' : `
      <span class="wallet-detail-items">🃏 ${gameState.sealCards}</span>
      <span class="wallet-detail-items" title="生命藥水 / 旅人麵包 / 萬能淨化草">🧪${gameState.inventory.potion} 🥖${gameState.inventory.bread} 🌿${gameState.inventory.herb}</span>`;
  const walletBarHTML = `
    <div class="party-wallet-bar">
      <span>💰 $${gameState.gold}</span>${walletDetailsHTML}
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
    const isRowActing = Boolean(isBattleMode && rt.isExecuting && rt.activeActingRowIdx === idx);
    const isRowActive = Boolean(isBattleMode && !rt.isExecuting && activeItem && activeItem.rowIdx === idx);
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
    let isThinkingCmd = false;
    if (isBattleMode) {
      const boostTag = p.boostLevel > 0 ? `<strong style="color:#00e5ff">[BP+${p.boostLevel}]</strong> ` : '';
      const actPrefix = isRowActing ? '<span class="cmd-acting-dot">▶</span>' : '';
      const pSt = ensureStatuses(p);
      const act0 = p.plannedActions?.[0];
      const act1 = p.plannedActions?.[1];
      const petAct = p.pet?.plannedAction;
      const fmtSlot = (a) => (!p.isAI && !rt.isExecuting && a && a.userConfirmed === false) ? '思考中…' : formatActionPreview(a);
      const pCmdMain = pSt.petrify > 0 ? '🪨 石化無法行動' : fmtSlot(act0);
      const petSt = p.pet ? ensureStatuses(p.pet) : {};
      const petCmdMain = petSt.petrify > 0 ? '🪨 石化' : fmtSlot(petAct);
      if (p.hasPet) {
        const bothThinking = !p.isAI && !rt.isExecuting && pSt.petrify <= 0 && petSt.petrify <= 0 &&
          act0?.userConfirmed === false && (!p.pet || p.pet.hp <= 0 || petAct?.userConfirmed === false);
        isThinkingCmd = bothThinking;
        cmdText = bothThinking
          ? `${actPrefix}${boostTag}思考中…`
          : `${actPrefix}${boostTag}${pCmdMain} ｜ ${petCmdMain}`;
      } else {
        const bothThinking = !p.isAI && !rt.isExecuting && pSt.petrify <= 0 &&
          act0?.userConfirmed === false && act1?.userConfirmed === false;
        isThinkingCmd = bothThinking;
        cmdText = bothThinking
          ? `${actPrefix}${boostTag}思考中…`
          : `${actPrefix}${boostTag}${pCmdMain} ＋ ${pSt.petrify > 0 ? '無法行動' : fmtSlot(act1)}`;
      }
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
    const playerSlots = (!p.isAI && isBattleMode && !rt.isExecuting)
      ? (rt.selectableQueue || []).filter(q => q && q.rowIdx === idx)
      : [];
    const isPlayerAllConfirmed = Boolean(
      !p.isAI && isBattleMode && !rt.isExecuting &&
      playerSlots.length > 0 &&
      playerSlots.every(q => q.actionRef && q.actionRef.userConfirmed === true)
    );
    const okBadgeHTML = isPlayerAllConfirmed ? '<span class="player-ok-badge" title="全部指令已確認">OK!</span>' : '';
    const petHpBarMobileHTML = (p.hasPet && p.pet)
      ? `<div class="mobile-pet-hp-bar" title="寵物 ${p.pet.name} HP ${formatHpDisplay(p.pet.hp)}/${formatStatDisplay(p.pet.maxHp)}"><span class="mobile-pet-mini-label">${p.pet.name} ${formatHpDisplay(p.pet.hp)}/${formatStatDisplay(p.pet.maxHp)}</span><div class="mobile-pet-hp-track"><div class="mobile-pet-hp-fill ${getHpBarStateClass(p.pet.hp, p.pet.maxHp)}" style="width:${Math.max(0, Math.min(100, (p.pet.hp / Math.max(1, p.pet.maxHp)) * 100))}%"></div></div></div>`
      : '';
    return `
      <div class="party-row ${isRowActive ? 'selecting' : ''} ${isRowActing ? 'acting' : ''} ${isPlayerAllConfirmed ? 'is-confirmed' : ''} ${isMobileExpanded ? 'mobile-expanded' : ''}" data-action="selectRowUnit" data-arg="${idx}" data-arg-type="number">
        <div class="unit-card">
          <div class="unit-header">
            <span class="unit-name">${p.name}</span>
            <span class="unit-header-right">${okBadgeHTML}<span class="lv-badge">Lv.${p.lv || 1}</span></span>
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
        <div class="cmd-preview ${isThinkingCmd ? 'is-thinking' : ''} ${isRowActing ? 'is-acting' : ''}">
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
  const matchingIdxs = rt.selectableQueue
    .map((item, qIdx) => (item.rowIdx === rowIdx ? qIdx : -1))
    .filter(qIdx => qIdx !== -1);
  if (matchingIdxs.length > 0) {
    const allRowConfirmed = matchingIdxs.every(qIdx => rt.selectableQueue[qIdx]?.actionRef?.userConfirmed === true);
    if (allRowConfirmed) {
      // 完成狀態點擊玩家卡：明確引導至右側分頁膠囊選擇修改對象，絕不暗中取消已確認指令
      if (typeof closeCommandPopovers === 'function') closeCommandPopovers();
      renderPartyPanel();
      renderCommandDrawer();
      const panel = typeof document !== 'undefined' ? document.getElementById('cmd-complete-panel') : null;
      if (panel) {
        panel.classList.remove('nudge-highlight');
        void panel.offsetWidth;
        panel.classList.add('nudge-highlight');
        const firstPill = panel.querySelector('.cmd-edit-pill');
        if (firstPill) firstPill.focus({ preventScroll: true });
      }
      syncBattleDescBar();
      return;
    }
    const unconfirmedIdxs = matchingIdxs.filter(qIdx => rt.selectableQueue[qIdx]?.actionRef?.userConfirmed !== true);
    const pool = unconfirmedIdxs.length > 0 ? unconfirmedIdxs : matchingIdxs;
    const curPos = pool.indexOf(rt.currentSelectIdx);
    rt.currentSelectIdx = (curPos !== -1 && pool.length > 1) ? pool[(curPos + 1) % pool.length] : pool[0];
    rt.attackTargetMode = 'enemy';
    if (typeof closeCommandPopovers === 'function') closeCommandPopovers();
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
  const stage = (gameState.ui && Number(gameState.ui.cmdPopoverStage)) || 0;
  const pending = gameState.ui ? gameState.ui.cmdPendingAction : null;
  if (stage === 2 && pending && (pending.kind === 'attack_enemy' || pending.kind === 'attack_ally')) {
    const nextKind = mode === 'ally' ? 'attack_ally' : 'attack_enemy';
    gameState.ui.cmdPendingAction = { kind: nextKind };
    rt.previewTargetId = mode === 'ally' ? rt.attackAllyTargetId : rt.currentTargetId;
    renderCommandStage2Targets();
    syncCommandPopoverUI();
    syncBattleTargetMarker(0);
    if (rt.previewTargetId) syncBattleDescBar('target', rt.previewTargetId);
    return true;
  }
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

export function areAllPlayerCommandsConfirmed() {
  if (gameState.mode !== 'BATTLE' || rt.isExecuting) return false;
  const q = rt.selectableQueue;
  return Array.isArray(q) && q.length > 0 && q.every(it => it?.actionRef?.userConfirmed === true);
}

export function getCommandSlotShortLabel(item, qIdx) {
  if (!item) return `槽位${qIdx + 1}`;
  if (item.actionRef?.isPet) return item.unit?.name || '寵物';
  const sameOwnerNonPet = (rt.selectableQueue || []).filter(q => q && q.rowIdx === item.rowIdx && !q.actionRef?.isPet);
  if (sameOwnerNonPet.length > 1) {
    const ord = sameOwnerNonPet.indexOf(item) + 1;
    return `第${ord}動`;
  }
  return item.unit?.name || '玩家';
}

export function syncStartTurnButtonReadyState() {
  if (typeof document === 'undefined') return false;
  const ready = areAllPlayerCommandsConfirmed();
  const btn = document.getElementById('start-turn-btn');
  if (btn) btn.classList.toggle('is-ready', ready);
  if (document.body) {
    document.body.classList.toggle('reduced-motion', Boolean(gameState.settings?.reducedMotion));
  }
  return ready;
}

export function advanceToNextUnconfirmedSlot() {
  const q = rt.selectableQueue || [];
  const len = q.length;
  let nextIdx = -1;
  if (len > 0) {
    for (let step = 1; step <= len; step++) {
      const cand = (rt.currentSelectIdx + step) % len;
      if (q[cand]?.actionRef?.userConfirmed !== true) {
        nextIdx = cand;
        break;
      }
    }
  }
  rt.attackTargetMode = 'enemy';
  if (nextIdx !== -1) {
    rt.currentSelectIdx = nextIdx;
  } else if (typeof closeCommandPopovers === 'function') {
    closeCommandPopovers();
  }
  syncStartTurnButtonReadyState();
  renderPartyPanel();
  renderCommandDrawer();
  syncBattleDescBar();
  renderTurnOrderTrack();
  return nextIdx;
}

export function editCommandSlot(slotIdx) {
  if (rt.isExecuting || gameState.mode !== 'BATTLE') return false;
  const idx = Number(slotIdx);
  const item = rt.selectableQueue?.[idx];
  if (!item || !item.actionRef) return false;
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  rt.currentSelectIdx = idx;
  rt.attackTargetMode = 'enemy';
  item.actionRef.userConfirmed = false;
  if (typeof closeCommandPopovers === 'function') closeCommandPopovers();
  syncStartTurnButtonReadyState();
  renderPartyPanel();
  renderCommandDrawer();
  syncBattleDescBar();
  return true;
}

export function chooseBasicAttackAction() {
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item) return false;
  const pOwner = rt.partyState[item.rowIdx];
  const isPetTurn = Boolean(item.actionRef.isPet);
  const boostLv = isPetTurn ? 0 : (pOwner?.boostLevel || 0);
  const baseSk = getUnitBasicAttack(item.unit);
  if (!baseSk) return false;

  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');

  if (rt.attackTargetMode === 'ally') {
    const aliveAllies = getPartyTargetOptions().filter(o => o.unit && o.unit.hp > 0);
    if (!aliveAllies.some(o => o.id === rt.attackAllyTargetId)) {
      rt.attackAllyTargetId = getSmartAttackAllyTargetId();
    }
    const targetObj = findPartyUnitById(rt.attackAllyTargetId);
    submitPlayerCommand(pOwner?.id || 'p1', item.actionRef, {
      skill: buildSyntheticSkillMeta('ally_tap', {
        name: `輕擊友軍(${targetObj?.name?.slice(0, 3) || '隊友'})`,
        type: baseSk.type && baseSk.type !== 'none' ? baseSk.type : 'sword',
        weaknessType: baseSk.type && baseSk.type !== 'none' ? baseSk.type : 'sword'
      }),
      targetId: rt.attackAllyTargetId,
      allyTargetId: rt.attackAllyTargetId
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

  advanceToNextUnconfirmedSlot();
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
    skill: buildSyntheticSkillMeta('guard', {
      desc: isPetTurn
        ? '本回合承受傷害減為 2/3'
        : '本回合承受傷害減為 2/3，並額外回復 +1 BP'
    }),
    targetId: item.unit?.id || pOwner?.id || 'p1'
  });

  if (typeof closeCommandPopovers === 'function') closeCommandPopovers();
  advanceToNextUnconfirmedSlot();
  return true;
}


export function getActiveSkillEntries(unit) {
  const skills = Array.isArray(unit?.skills) ? unit.skills : [];
  const indexed = skills.map((skill, idx) => ({ skill, idx }));
  const filtered = indexed.filter(({ skill }) => skill.id !== 's_atk' && !skill.isGuard);
  return filtered.length > 0 ? filtered : indexed;
}
export function getCommandTab() {
  return rt.currentCommandTab;
}

export const CMD_STAGE1_TITLES = {
  attack: '選擇攻擊方式',
  skill: '選擇技能',
  item: '選擇道具',
  guard: '防禦姿態'
};

export function syncCommandPopoverUI() {
  const stack = typeof document !== 'undefined' ? document.getElementById('cmd-popover-stack') : null;
  const stage = (gameState.ui && Number(gameState.ui.cmdPopoverStage)) || 0;
  if (stack) {
    stack.classList.toggle('stage-1', stage === 1);
    stack.classList.toggle('stage-2', stage === 2);
  }
  syncBattleDescBar();
  const titleEl = typeof document !== 'undefined' ? document.getElementById('cmd-stage1-title') : null;
  if (titleEl) {
    titleEl.textContent = CMD_STAGE1_TITLES[rt.currentCommandTab] || '戰鬥指令';
  }
}

export function setPreviewTarget(targetId) {
  rt.previewTargetId = targetId || null;
  syncBattleTargetMarker(0);
  return rt.previewTargetId;
}

function _restoreBattleUnitOpacitiesNow() {
  const restore = (mesh) => {
    if (!mesh || !mesh.material) return;
    const mat = mesh.material;
    if (mat.transparent || mat.opacity < 1 || (mesh.userData._origAlphaTest !== undefined && mat.alphaTest !== mesh.userData._origAlphaTest)) {
      mat.opacity = 1.0;
      mat.transparent = false;
      mat.alphaTest = mesh.userData._origAlphaTest ?? 0.5;
      mat.depthWrite = true;
      mat.needsUpdate = true;
    }
    if (mesh.userData._origCastShadow !== undefined) {
      mesh.castShadow = mesh.userData._origCastShadow;
    }
  };
  if (Array.isArray(rt.enemyState)) rt.enemyState.forEach(e => restore(e?.mesh));
  if (Array.isArray(rt.partyState)) rt.partyState.forEach(p => { restore(p?.mesh); restore(p?.pet?.mesh); });
}

export function closeCommandPopovers() {
  rt.previewTargetId = null;
  _restoreBattleUnitOpacitiesNow();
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
  const pendingKind = gameState.ui?.cmdPendingAction?.kind;
  if (pendingKind === 'attack_enemy' || pendingKind === 'attack_ally') {
    return closeCommandPopovers();
  }
  rt.previewTargetId = null;
  _restoreBattleUnitOpacitiesNow();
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
  const pOwner = rt.partyState[item.rowIdx];
  if (pendingAction.kind === 'attack_ally') {
    rt.attackAllyTargetId = getSmartAttackAllyTargetId();
    rt.previewTargetId = rt.attackAllyTargetId;
  } else if (pendingAction.kind === 'item') {
    rt.previewTargetId = getSmartItemTargetId(pendingAction.itemId) || gameState.itemTargetId || rt.partyState[0]?.id || 'p1';
  } else if (pendingAction.kind === 'skill') {
    const sk = item.unit?.skills?.[pendingAction.skillIdx];
    if (isAllyGuardSkill(sk)) {
      const aliveGuardAllies = getPartyTargetOptions().filter(o => o.unit && o.unit.hp > 0 && o.id !== item.unit.id);
      const ownerOpt = aliveGuardAllies.find(o => o.id === pOwner?.id);
      rt.previewTargetId = ownerOpt?.id || aliveGuardAllies[0]?.id || pOwner?.id || 'p1';
    } else if (isSelfDefendSkill(sk)) {
      rt.previewTargetId = item.unit?.id || pOwner?.id || 'p1';
    } else if (isHealSkill(sk) || isBuffSkill(sk)) {
      rt.previewTargetId = pOwner?.id || 'p1';
    } else {
      rt.previewTargetId = rt.currentTargetId;
    }
  } else {
    rt.previewTargetId = rt.currentTargetId;
  }
  renderCommandStage2Targets();
  syncCommandPopoverUI();
  syncBattleTargetMarker(0);
  if (rt.previewTargetId) syncBattleDescBar('target', rt.previewTargetId);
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

    if (sk.aoe || sk.target === 'all_enemies' || sk.targetScope === 'all') {
      const isAllyAoe = (sk.targetSide === 'ally' || isHealSkill(sk) || isBuffSkill(sk));
      const label = isAllyAoe ? '全體我方' : `全體敵方（${aliveEnemies.length} 名）`;
      const targetId = isAllyAoe ? (pOwner?.id || 'p1') : (aliveEnemies[0]?.id || rt.currentTargetId);
      bodyEl.innerHTML = `
        <button type="button" class="cmd-target-btn active" data-desc-kind="target" data-desc-arg="${targetId}" data-action="confirmCommandTarget" data-arg="${targetId}">
          <div class="cmd-target-row-top"><span>${label}</span><span style="color:#80deea;">確認施放</span></div>
          <div class="cmd-target-row-sub"><span>${sk.desc || ''}</span></div>
        </button>
      `;
      return;
    }

    if (isAllyGuardSkill(sk)) {
      const guardAllies = partyOpts.filter(o => o.unit && o.unit.hp > 0 && o.id !== item.unit.id);
      const defaultGuardId = (pOwner && pOwner.hp > 0 && pOwner.id !== item.unit.id)
        ? pOwner.id
        : (guardAllies[0]?.id || null);
      const activeGuardId = guardAllies.some(o => o.id === rt.previewTargetId) ? rt.previewTargetId : defaultGuardId;
      bodyEl.innerHTML = guardAllies.map(o => {
        const isOwner = o.id === pOwner?.id;
        return `
          <button type="button" class="cmd-target-btn ${o.id === activeGuardId ? 'active' : ''}" data-desc-kind="target" data-desc-arg="${o.id}" data-action="confirmCommandTarget" data-arg="${o.id}">
            <div class="cmd-target-row-top"><span>${o.label}</span><span style="color:#80deea;">${isOwner ? '主人 · 護衛' : '護衛'}</span></div>
          </button>
        `;
      }).join('');
      return;
    }

    if (isSelfDefendSkill(sk)) {
      const selfId = item.unit?.id || pOwner?.id || 'p1';
      bodyEl.innerHTML = `
        <button type="button" class="cmd-target-btn active" data-desc-kind="target" data-desc-arg="${selfId}" data-action="confirmCommandTarget" data-arg="${selfId}">
          <div class="cmd-target-row-top"><span>${item.unit?.name || '自身'}</span><span style="color:#80deea;">確認施放</span></div>
        </button>
      `;
      return;
    }

    if (isHealSkill(sk) || isBuffSkill(sk)) {
      const aliveAllies = partyOpts.filter(o => o.unit && o.unit.hp > 0);
      bodyEl.innerHTML = aliveAllies.map((o, idx) => `
          <button type="button" class="cmd-target-btn ${idx === 0 ? 'active' : ''}" data-desc-kind="target" data-desc-arg="${o.id}" data-action="confirmCommandTarget" data-arg="${o.id}">
            <div class="cmd-target-row-top"><span>${o.label}</span><span style="color:#80deea;">確認</span></div>
          </button>
        `).join('');
      return;
    }

    bodyEl.innerHTML = aliveEnemies.map(e => {
      const prev = getSkillPreviewMeta(sk, e, boostLv);
      const badges = `${prev.isWeak ? '<span class="skill-weak-pill">弱點</span>' : ''}${prev.canBreak ? '<span class="skill-break-pill">可破盾</span>' : ''}`;
      return `
        <button type="button" class="cmd-target-btn ${e.id === rt.currentTargetId ? 'active' : ''}" data-desc-kind="target" data-desc-arg="${e.id}" data-action="confirmCommandTarget" data-arg="${e.id}">
          <div class="cmd-target-row-top"><span>${e.name}${badges}</span><span style="color:#ffd54f;">盾 ${e.shield} · ${prev.totalHits}段</span></div>
        </button>
      `;
    }).join('');
    return;
  }

  if (pending.kind === 'attack_enemy' || pending.kind === 'attack_ally') {
    const isEnemySide = pending.kind === 'attack_enemy';
    const baseSk = getUnitBasicAttack(item.unit);
    if (titleEl) titleEl.textContent = isEnemySide ? '攻擊目標（敵方）' : '攻擊目標（我方）';
    const sideToggleHTML = `
      <div class="atk-mode-bar atk-stage2-toggle">
        <button type="button" class="atk-mode-btn ${isEnemySide ? 'active' : ''}" data-action="setAttackTargetMode" data-arg="enemy">🎯 敵方</button>
        <button type="button" class="atk-mode-btn ${!isEnemySide ? 'active' : ''}" data-action="setAttackTargetMode" data-arg="ally">🤝 我方</button>
      </div>
    `;
    if (isEnemySide) {
      const activeEnemyId = aliveEnemies.some(e => e.id === rt.previewTargetId)
        ? rt.previewTargetId
        : (aliveEnemies.some(e => e.id === rt.currentTargetId) ? rt.currentTargetId : aliveEnemies[0]?.id);
      bodyEl.innerHTML = sideToggleHTML + aliveEnemies.map(e => {
        const prev = baseSk ? getSkillPreviewMeta(baseSk, e, boostLv) : { isWeak: false, canBreak: false, totalHits: 1 + boostLv };
        const badges = `${prev.isWeak ? '<span class="skill-weak-pill">弱點</span>' : ''}${prev.canBreak ? '<span class="skill-break-pill">可破盾</span>' : ''}`;
        return `
          <button type="button" class="cmd-target-btn ${e.id === activeEnemyId ? 'active' : ''}" data-desc-kind="target" data-desc-arg="${e.id}" data-action="confirmCommandTarget" data-arg="${e.id}">
            <div class="cmd-target-row-top"><span>${e.name}${badges}</span><span style="color:#ffd54f;">盾 ${e.shield} · ${prev.totalHits}段</span></div>
          </button>
        `;
      }).join('');
    } else {
      const aliveAllies = partyOpts.filter(o => o.unit && o.unit.hp > 0);
      const defaultAllyId = getSmartAttackAllyTargetId();
      const activeAllyId = aliveAllies.some(o => o.id === rt.previewTargetId) ? rt.previewTargetId : defaultAllyId;
      bodyEl.innerHTML = sideToggleHTML + aliveAllies.map(o => {
        const isConf = ensureStatuses(o.unit).confuse > 0;
        const cleanName = o.unit.id === pOwner?.pet?.id || o.label.startsWith('🐾 ') ? `🐾 ${o.unit.name}` : o.unit.name;
        return `
          <button type="button" class="cmd-target-btn ${o.id === activeAllyId ? 'active' : ''}" data-desc-kind="target" data-desc-arg="${o.id}" data-action="confirmCommandTarget" data-arg="${o.id}">
            <div class="cmd-target-row-top"><span>${cleanName}</span><span style="color:${isConf ? '#ff8a80' : '#90a4ae'};">${isConf ? '混亂（可打醒）' : ''}</span></div>
          </button>
        `;
      }).join('');
    }
    return;
  }

  if (pending.kind === 'item') {
    const def = ITEM_CATALOG[pending.itemId];
    if (titleEl) titleEl.textContent = `使用目標：${def ? def.name : '道具'}`;
    const smartId = getSmartItemTargetId(pending.itemId);
    bodyEl.innerHTML = partyOpts.map(o => {
      const isRec = o.id === smartId;
      return `
        <button type="button" class="cmd-target-btn ${isRec ? 'active' : ''}" data-desc-kind="target" data-desc-arg="${o.id}" data-action="confirmCommandTarget" data-arg="${o.id}">
          <div class="cmd-target-row-top"><span>${o.label}</span><span style="color:#80deea;">${isRec ? '建議目標' : ''}</span></div>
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
        <button type="button" class="cmd-target-btn ${!e.isBoss && e.id === rt.currentTargetId ? 'active' : ''}" ${disabled} data-desc-kind="target" data-desc-arg="${e.id}" data-action="confirmCommandTarget" data-arg="${e.id}">
          <div class="cmd-target-row-top"><span>${e.name}</span><span style="color:${e.isBoss ? '#ff8a80' : '#ffd54f'};">${e.isBoss ? 'BOSS 不可封印' : `盾 ${e.shield} · ${rate}%`}</span></div>
        </button>
      `;
    }).join('');
  }
}

export function confirmCommandTarget(targetId) {
  const pending = gameState.ui ? gameState.ui.cmdPendingAction : null;
  if (!pending) return { ok: false, reason: 'no_pending_action' };

  if (pending.kind === 'skill') {
    const item = rt.selectableQueue[rt.currentSelectIdx];
    const sk = item?.unit?.skills?.[pending.skillIdx];
    if (isAllyGuardSkill(sk)) {
      chooseSkill(pending.skillIdx, targetId);
    } else {
      if (rt.enemyState.some(e => e.id === targetId && e.hp > 0)) {
        rt.currentTargetId = targetId;
        if (typeof syncBattleTargetMarker === 'function') syncBattleTargetMarker(0);
      }
      chooseSkill(pending.skillIdx);
    }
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

  // 防禦：點擊主鈕即直接確認防禦姿態（免二段浮窗）
  if (tab === 'guard') {
    rt.currentCommandTab = 'guard';
    chooseGuardAction();
    return true;
  }

  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  const curStage = (gameState.ui && Number(gameState.ui.cmdPopoverStage)) || 0;
  if (curStage > 0 && rt.currentCommandTab === tab) {
    closeCommandPopovers();
    return true;
  }

  // 若正在修改已確認槽位，暫時撤下 OK! 直到重新確認
  if (item?.actionRef && item.actionRef.userConfirmed === true) {
    item.actionRef.userConfirmed = false;
    renderPartyPanel();
  }

  rt.currentCommandTab = tab;
  // 攻擊：略過 Stage 1，直接進入 Stage 2 敵方／我方目標選擇（預設敵方）
  if (tab === 'attack') {
    rt.attackTargetMode = 'enemy';
    renderCommandDrawer();
    openCommandTargetPicker({ kind: 'attack_enemy' });
    return true;
  }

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
  const totalHits = (skill.hits || 1) + ((skill.id === 's_atk' || skill.id === 'basic_attack' || skill.isBasicAttack) ? boostLv : 0);
  const isWeak = Boolean(targetEnemy && Array.isArray(targetEnemy.weaknesses) && targetEnemy.weaknesses.includes(skill.type));
  const canBreak = Boolean(isWeak && targetEnemy && !targetEnemy.broken && (targetEnemy.shield || 0) > 0 && totalHits >= targetEnemy.shield);
  return { totalHits, isWeak, canBreak };
}
export function renderCommandDrawer() {
  const allConfirmed = areAllPlayerCommandsConfirmed();
  syncStartTurnButtonReadyState();
  const drawerEl = typeof document !== 'undefined' ? document.getElementById('command-drawer') : null;
  const completePanel = typeof document !== 'undefined' ? document.getElementById('cmd-complete-panel') : null;
  const headerEl = drawerEl?.querySelector('.drawer-header');
  const tabsEl = typeof document !== 'undefined' ? document.getElementById('cmd-tabs') : null;
  const miniEl = drawerEl?.querySelector('.cmd-target-mini');

  if (allConfirmed && completePanel) {
    const slots = rt.selectableQueue || [];
    const summaryRowsHTML = slots.map((qItem, qIdx) => {
      const slotName = getCommandSlotShortLabel(qItem, qIdx);
      const preview = formatActionPreview(qItem.actionRef);
      return `<div class="cmd-complete-row"><span class="cmd-complete-who">${slotName}：</span><span class="cmd-complete-act">${preview}</span></div>`;
    }).join('');
    const pillsHTML = slots.map((qItem, qIdx) => {
      const slotName = getCommandSlotShortLabel(qItem, qIdx);
      return `<button type="button" class="cmd-edit-pill ${qIdx === 0 ? 'active' : ''}" data-action="editCommandSlot" data-arg="${qIdx}" data-arg-type="number" data-desc-kind="edit_slot" data-desc-arg="${qIdx}">${slotName}</button>`;
    }).join('');
    completePanel.innerHTML = `
      <div class="cmd-complete-head">
        <span class="cmd-complete-title">✅ 指令完成</span>
        <span class="player-ok-badge">OK!</span>
      </div>
      <div class="cmd-complete-list">${summaryRowsHTML}</div>
      <div class="cmd-complete-hint">指令完成，可按「攻擊開始」；如要修改，請點選下方名稱。</div>
      <div class="cmd-edit-pills" id="cmd-edit-pills">${pillsHTML}</div>
    `;
    completePanel.style.display = 'flex';
    if (headerEl) headerEl.style.display = 'none';
    if (tabsEl) tabsEl.style.display = 'none';
    if (miniEl) miniEl.style.display = 'none';
    if (drawerEl) drawerEl.classList.add('is-complete');
    syncCommandPopoverUI();
    return;
  }

  if (completePanel) completePanel.style.display = 'none';
  if (headerEl) headerEl.style.display = '';
  if (tabsEl) tabsEl.style.display = '';
  if (miniEl) miniEl.style.display = '';
  if (drawerEl) drawerEl.classList.remove('is-complete');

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
    const hitsBadge = !isNonAttackSkill(sk) ? `<span class="skill-hits-pill">${prev.totalHits}段</span>` : '';
    const boostHint = (!isPetTurn && boostLv > 0 && !isProtectionSkill(sk) && !isBuffSkill(sk)) ? `<span class="skill-boost-pill">⚡×${boostMultVal}</span>` : '';
    const costColor = lowMp ? 'style="color:#ff8a80;"' : '';
    const costLabel = sk.mp > 0 ? `${formatStatDisplay(sk.mp)} MP${lowMp ? '(不足)' : ''}` : '0 MP';
    return `
      <button class="skill-btn ${isSelected ? 'active' : ''}" data-desc-kind="skill" data-desc-arg="${sIdx}" data-action="openCommandTargetPickerSkill" data-arg="${sIdx}" data-arg-type="number">
        <div class="skill-btn-top">
          <span class="skill-title-flex">${getPixelIcon(getSkillIconKey(sk))} ${sk.name}${hitsBadge}${weakBadge}${breakBadge}${boostHint}</span>
          <span class="skill-cost" ${costColor}>${costLabel}</span>
        </div>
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
            <button class="skill-btn ${isEnemySelected ? 'active' : ''}" data-desc-kind="attack_enemy" data-action="openCommandTargetPickerAttackEnemy">
              <div class="skill-btn-top">
                <span class="skill-title-flex">${getPixelIcon(baseSk.type || 'sword')} ${baseSk.name}${(() => {
                  const bp = getSkillPreviewMeta(baseSk, targetEnemy, isPetTurn ? 0 : boostLv);
                  return (bp.isWeak ? '<span class="skill-weak-pill">弱點</span>' : '') + (bp.canBreak ? '<span class="skill-break-pill">可破盾</span>' : '');
                })()}</span>
                <span class="skill-cost" style="color:#80deea;">${atkHits}段 · 0 MP</span>
              </div>
            </button>
          ` : '')
        : `
            <button class="skill-btn ${isAllySelected ? 'active' : ''}" data-desc-kind="attack_ally" data-action="openCommandTargetPickerAttackAlly">
              <div class="skill-btn-top">
                <span class="skill-title-flex">${getPixelIcon('sword')} 輕擊友軍（打醒混亂）</span>
                <span class="skill-cost" style="color:#ffd54f;">0 MP</span>
              </div>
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
      const isGuardSel = Boolean(item.actionRef.skill?.isGuard);
      const guardRewardTag = isPetTurn ? '承受傷害 2/3 · 0 MP' : '承受傷害 2/3 · 額外 +1 BP';
      const guardDesc = isPetTurn
        ? '立刻擺出防禦架勢，本回合敵方攻擊傷害降為原本的 2/3。'
        : '立刻擺出防禦架勢，本回合敵方攻擊傷害降為原本的 2/3，行動時額外回復 +1 BP。';
      guardPane.innerHTML = `
        <button class="skill-btn ${isGuardSel ? 'active' : ''}" data-desc-kind="guard" data-action="chooseGuardAction">
          <div class="skill-btn-top">
            <span class="skill-title-flex">${getPixelIcon('guard')} 防禦姿態</span>
            <span class="skill-cost" style="color:#ffd54f;">${guardRewardTag}</span>
          </div>
        </button>
      `;
    }
  }

  // 技能系統第 3 輪：單一扁平道具清單（消耗品＋封印卡並列，無分類標題、無對象下拉選單）
  const itemRow = document.getElementById('item-action-row');
  const sealRow = document.getElementById('seal-action-row');
  if (sealRow) sealRow.style.display = 'none';
  if (!isPetTurn && rt.currentCommandTab === 'item') {
    itemRow.style.display = 'flex';
    const activeItemId = item.actionRef.skill.isItem ? item.actionRef.skill.itemId : null;
    const hasCatchable = rt.enemyState.some(e => e.hp > 0 && !e.isBoss);
    const isSealSelected = Boolean(item.actionRef.skill.isSeal);
    const sealQty = gameState.sealCards || 0;
    const sealDisabled = sealQty <= 0 || !hasCatchable;
    const sealMeta = sealQty <= 0
      ? '持有 0'
      : (!hasCatchable
        ? `不可封印 · 持有 ${sealQty}`
        : `${targetEnemy && !targetEnemy.isBoss ? `${calcCaptureRate(targetEnemy)}% · ` : ''}持有 ${sealQty}`);

    const flatConsumableBtns = Object.values(ITEM_CATALOG).map(it => {
      const qty = gameState.inventory[it.id] || 0;
      return `
        <button type="button" class="skill-btn flat-item-btn ${activeItemId === it.id ? 'active' : ''}" data-desc-kind="item" data-desc-arg="${it.id}" data-action="openCommandTargetPickerItem" data-arg="${it.id}" ${qty <= 0 ? 'disabled' : ''}>
          <div class="skill-btn-top">
            <span class="skill-title-flex">${getPixelIcon(it.icon)} ${it.name}</span>
            <span class="skill-cost">持有 ${qty}</span>
          </div>
        </button>
      `;
    }).join('');

    const flatSealBtn = `
      <button type="button" class="skill-btn flat-item-btn seal-card-btn ${isSealSelected ? 'active' : ''}" data-desc-kind="seal" data-action="openCommandTargetPickerSeal" ${sealDisabled ? 'disabled' : ''}>
        <div class="skill-btn-top">
          <span class="skill-title-flex">${getPixelIcon('seal')} 精靈盟約封印卡</span>
          <span class="skill-cost" style="color:${sealDisabled ? '#90a4ae' : '#ffd54f'};">${sealMeta}</span>
        </div>
      </button>
    `;

    itemRow.innerHTML = `<div class="flat-item-list">${flatConsumableBtns}${flatSealBtn}</div>`;
  } else {
    itemRow.style.display = 'none';
  }
}

// 任務 4D：統一玩家指令提交入口，委派至 CommandDispatcher（方便未來接入 WebSocket 真人封包）
export function submitPlayerCommand(playerId, actionRef, payload) {
  CommandDispatcher.submit(playerId, actionRef, payload, 'local');
  if (actionRef) actionRef.userConfirmed = true;
  if (playerId === 'p1' && !actionRef?.isPet) {
    syncAIPlansForCaptainSeal(true);
  }
}

export function chooseSkill(skillIdx, explicitTargetId = null) {
  const item = rt.selectableQueue[rt.currentSelectIdx];
  if (!item) return;
  const pOwner = rt.partyState[item.rowIdx];
  const sk = item.unit.skills[skillIdx];
  if (!sk) return;
  soundFX.play('ui');
  if (isAllyGuardSkill(sk)) {
    const guardAllies = getPartyTargetOptions().filter(o => o.unit && o.unit.hp > 0 && o.id !== item.unit.id);
    const fallbackAllyId = (pOwner && pOwner.hp > 0 && pOwner.id !== item.unit.id) ? pOwner.id : (guardAllies[0]?.id || pOwner?.id || 'p1');
    const chosenAllyId = (explicitTargetId && guardAllies.some(o => o.id === explicitTargetId)) ? explicitTargetId : fallbackAllyId;
    submitPlayerCommand(pOwner?.id || 'p1', item.actionRef, {
      skill: sk,
      targetId: chosenAllyId,
      allyTargetId: chosenAllyId
    });
  } else {
    submitPlayerCommand(pOwner?.id || 'p1', item.actionRef, {
      skill: sk,
      targetId: explicitTargetId || rt.currentTargetId
    });
  }

  advanceToNextUnconfirmedSlot();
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
    skill: buildSyntheticSkillMeta('seal'),
    targetId: targetEnemy.id
  });

  advanceToNextUnconfirmedSlot();
}

// Sprint 4 (Step 1): 隊友道具目標清單與智慧預選
export function getPartyTargetOptions() {
  const opts = [];
  rt.partyState.forEach(p => {
    const tag = p.hp <= 0 ? ' [💀倒地]' : (hasAnyStatus(p) ? ' [⚠️異常]' : '');
    opts.push({ id: p.id, unit: p, label: `${p.name}${tag}` });
    if (p.hasPet && p.pet) {
      const pTag = p.pet.hp <= 0 ? ' [💀倒地]' : (hasAnyStatus(p.pet) ? ' [⚠️異常]' : '');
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
    skill: buildSyntheticSkillMeta('item', {
      id: `item_${itemId}`,
      name: `道具:${def.name}`,
      itemId,
      icon: def.icon,
      desc: def.desc
    }),
    allyTargetId: gameState.itemTargetId
  });
  showBanner(`🎒 已指定對【${chosenAlly ? chosenAlly.name : '隊友'}】使用【${def.name}】！`);

  advanceToNextUnconfirmedSlot();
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
  const allyPlate = typeof document !== 'undefined' ? document.getElementById('battle-target-nameplate') : null;
  if (!isBattle || !Array.isArray(rt.enemyState)) {
    if (rt.targetGroundRing) rt.targetGroundRing.visible = false;
    if (rt.targetArrowMesh) rt.targetArrowMesh.visible = false;
    if (allyPlate) allyPlate.classList.remove('visible');
    return null;
  }
  const effectiveId = rt.previewTargetId || rt.currentTargetId;
  let target = rt.enemyState.find((e) => e && e.id === effectiveId && e.hp > 0 && !e.captured);
  let isAllyTarget = false;
  if (!target && rt.previewTargetId && Array.isArray(rt.partyState)) {
    for (const p of rt.partyState) {
      if (p && p.id === rt.previewTargetId) { target = p; isAllyTarget = true; break; }
      if (p && p.hasPet && p.pet && p.pet.id === rt.previewTargetId) { target = p.pet; isAllyTarget = true; break; }
    }
  }
  if (!target) {
    target = rt.enemyState.find((e) => e && e.id === rt.currentTargetId && e.hp > 0 && !e.captured)
      || rt.enemyState.find((e) => e && e.hp > 0 && !e.captured)
      || null;
    if (target) rt.currentTargetId = target.id;
  }
  if (!target) {
    if (rt.targetGroundRing) rt.targetGroundRing.visible = false;
    if (rt.targetArrowMesh) rt.targetArrowMesh.visible = false;
    if (allyPlate) allyPlate.classList.remove('visible');
    return null;
  }
  const pos = (target.mesh && target.mesh.position) ? target.mesh.position : target.basePos;
  if (pos) {
    if (rt.targetGroundRing) {
      rt.targetGroundRing.visible = true;
      rt.targetGroundRing.position.set(pos.x, 0.055, pos.z);
      const baseS = target.isBoss ? 1.34 : (isAllyTarget ? 0.92 : 0.96);
      const pulse = baseS * (1 + Math.sin(t * 4.2) * 0.055);
      rt.targetGroundRing.scale.set(pulse, pulse, 1);
      rt.targetGroundRing.rotation.z = -t * 0.9;
    }
    if (rt.targetArrowMesh) {
      const isEnemyCloseup = !isAllyTarget && !rt.isExecuting && Number(gameState.ui?.cmdPopoverStage) === 2;
      rt.targetArrowMesh.visible = !isEnemyCloseup;
      if (!isEnemyCloseup) {
        const h = target.renderScale || target.scale || (isAllyTarget ? 1.56 : 1.65);
        const bob = Math.sin(t * 5.2) * 0.11;
        rt.targetArrowMesh.position.set(pos.x, h + 0.36 + bob, pos.z);
      }
    }
    if (allyPlate) {
      if (isAllyTarget && !rt.isExecuting && (!rt.battleEntrance || !rt.battleEntrance.active)) {
        const sp = projectToScreen(new THREE.Vector3(pos.x, -0.15, pos.z));
        allyPlate.textContent = target.name || '';
        allyPlate.style.left = `${sp.x}px`;
        allyPlate.style.top = `${sp.y}px`;
        allyPlate.classList.add('visible');
      } else {
        allyPlate.classList.remove('visible');
      }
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
    if (p.hp > 0) {
      const act0 = p.plannedActions?.[0];
      const prio = (!p.isAI && !rt.isExecuting && act0 && act0.userConfirmed === false) ? 0 : getActionPriority(act0?.skill);
      units.push({ id: p.id, name: p.name.slice(0, 2), agi: p.agi + prio, isEnemy: false });
    }
    if (p.hasPet && p.pet.hp > 0) {
      const pAct = p.pet.plannedAction;
      const pPrio = (!p.isAI && !rt.isExecuting && pAct && pAct.userConfirmed === false) ? 0 : getActionPriority(pAct?.skill);
      units.push({ id: p.pet.id, name: p.pet.name.slice(0, 2), agi: p.pet.agi + pPrio, isEnemy: false });
    }
  });
  rt.enemyState.forEach(e => {
    if (e.hp > 0) {
      const ePrio = getActionPriority(e, { isEnemy: true, actor: e, charging: Boolean(e.charging) });
      units.push({ id: e.id, name: e.broken ? '暈眩' : e.name.slice(0, 2), agi: e.agi + ePrio, isEnemy: true });
    }
  });
  units.sort((a, b) => b.agi - a.agi);

  const trackEl = typeof document !== 'undefined' ? document.getElementById('order-track') : null;
  if (!trackEl) return;
  trackEl.innerHTML = units.map(u => `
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

// 【圖鑑同步規範（強制）】冒險圖鑑 4 分頁（旅伴 / NPC / 敵人 / BOSS）全程由 GAME_DATA 數據驅動渲染，不寫死角色清單
export function renderBestiaryModal() {
  const body = document.getElementById('bestiary-body');
  if (!body) return;

  if (!hooks.CODEX_TABS.some((t) => t.key === rt.activeCodexTab)) rt.activeCodexTab = 'companion';
  const tabBarHtml = `
    <div class="codex-tab-bar" id="codex-tab-bar" role="tablist" aria-label="圖鑑分類">
      ${hooks.CODEX_TABS.map((t) => {
        const count = hooks.getCodexEntriesByTab(t.key).length;
        const isActive = t.key === rt.activeCodexTab;
        return `<button type="button" class="codex-tab-btn ${isActive ? 'active' : ''}" data-codex-tab="${t.key}" role="tab" aria-selected="${isActive}" data-action="switchCodexTab" data-arg="${t.key}">${t.label} (${count})</button>`;
      }).join('')}
    </div>
    <div class="codex-session-note" id="codex-session-note">※ 圖鑑解鎖狀態僅於本次 Session 內保存（存檔系統尚未實裝，重新整理頁面將重置）。</div>
  `;

  const entries = hooks.getCodexEntriesByTab(rt.activeCodexTab);

  // 輔助：繪製角色／怪物／NPC 像素縮圖（未解鎖時自動套用純黑剪影）
  const drawSpriteThumb = (canvasId, opts = {}) => {
    const cv = document.getElementById(canvasId);
    if (!cv) return;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cv.width, cv.height);

    let sheet = null;
    let cols = 4;
    let rows = 2;
    if (opts.spriteType) {
      const sp = createVillagerSprite(opts.spriteType, opts.palette || {});
      sheet = sp?.canvas || null;
      cols = sp?.cols || 4;
      rows = sp?.rows || 1;
    } else {
      const key = opts.spriteId || 'p1';
      const reg = customSpriteRegistry[key];
      sheet = reg?.imageElement || reg?.canvas || createUnitDefaultSheetCanvas(key);
      cols = reg?.cols || 4;
      rows = reg?.rows || 2;
    }
    if (!sheet) return;
    const fw = sheet.width / cols;
    const fh = sheet.height / rows;
    ctx.drawImage(sheet, 0, 0, fw, fh, 0, 0, cv.width, cv.height);

    if (opts.silhouette) {
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#111622';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.globalCompositeOperation = 'source-over';
    }
  };

  if (rt.activeCodexTab === 'monster' || rt.activeCodexTab === 'boss') {
    const isBossTab = rt.activeCodexTab === 'boss';
    const seenCount = BESTIARY_CATALOG.filter(m => (gameState.bestiary[m.id]?.seen || 0) > 0).length;
    const catchableTotal = BESTIARY_CATALOG.filter(m => m.catchable).length;
    const capCount = BESTIARY_CATALOG.filter(m => m.catchable && (gameState.bestiary[m.id]?.captured || 0) > 0).length;
    const pct = Math.round(((seenCount + capCount) / Math.max(1, BESTIARY_CATALOG.length + catchableTotal)) * 100);
    const eliteNote = GAME_DATA.encounters?.elite?.codexNote || '';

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
      ${(!isBossTab && eliteNote) ? `<div class="codex-elite-note">${eliteNote}</div>` : ''}
      <div class="bestiary-grid">
        ${entries.map(m => {
          const rec = gameState.bestiary[m.id] || { seen: 0, defeated: 0, captured: 0 };
          const isSeen = rec.seen > 0;
          const isDefeated = rec.defeated > 0 || Boolean(gameState.defeatedBosses && gameState.defeatedBosses[m.id]);
          const isUnlocked = isBossTab ? isDefeated : isSeen;
          const isCap = rec.captured > 0;
          const statusTag = isBossTab
            ? (isDefeated ? `<span style="color:#69f0ae;font-size:10px;">已討伐</span>` : `<span style="color:#ff8a80;font-size:10px;">未討伐 BOSS</span>`)
            : (isCap ? `<span style="color:#69f0ae;font-size:10px;">已收服 (${rec.captured})</span>` : (isSeen ? `<span style="color:#ffe082;font-size:10px;">已遭遇 · 可封印</span>` : `<span style="color:#90a4ae;font-size:10px;">未遭遇</span>`));

          if (!isUnlocked) {
            return `
              <div class="bestiary-card unseen" data-codex-id="${m.id}" data-unlocked="false">
                <canvas class="bestiary-thumb" id="bestiary-cv-${m.id}" width="48" height="48"></canvas>
                <div class="bestiary-info">
                  <div class="bestiary-head">
                    <span>？？？</span>
                    ${statusTag}
                  </div>
                  <div style="font-size:10px;color:#90a4ae;">${isBossTab ? '所在地：？？？ · 弱點／蓄力技：？？？' : '出現地區：？？？ · 弱點：？？？'}</div>
                  <div style="font-size:10px;color:#b0bec5;">${isBossTab ? '討伐此區域 BOSS 後解鎖完整弱點、蓄力技與生態情報。' : '遭遇此魔物後解鎖弱點、出現地區與精英變色版情報。'}</div>
                </div>
              </div>
            `;
          }

          return `
            <div class="bestiary-card ${isCap || isDefeated ? 'captured' : ''}" data-codex-id="${m.id}" data-unlocked="true">
              <canvas class="bestiary-thumb" id="bestiary-cv-${m.id}" width="48" height="48"></canvas>
              <div class="bestiary-info">
                <div class="bestiary-head">
                  <span>${m.name}</span>
                  ${statusTag}
                </div>
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <span class="crystal-pill">水晶 ${formatCrystalLabel(m.crystal)}</span>
                  <span style="font-size:10px;color:#90caf9;">${isBossTab ? '所在地' : '出現地區'}：${m.habitat}</span>
                </div>
                <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                  <span>弱點：</span>
                  ${(m.weaknesses || []).map(w => `<span class="weak-icon" style="width:16px;height:16px;">${PIXEL_ICONS[w] || ''}</span>`).join('')}
                  <span style="margin-left:4px;color:#f48fb1;">異常：${m.ailment}</span>
                </div>
                ${isBossTab && m.chargeSkill ? `<div style="font-size:10px;color:#ffab91;">蓄力技：${m.chargeSkill}</div>` : ''}
                ${!isBossTab ? `<div style="font-size:9.5px;color:#ffe082;">精英變色版：同造型異色個體（大地圖金色光圈）</div>` : ''}
                <div style="font-size:10px;color:#b0bec5;">${m.desc}</div>
                <div style="font-size:9.5px;color:#80deea;">遭遇 ${rec.seen} 次 · 擊敗 ${rec.defeated} 次${m.catchable ? ` · 放生價值 $${m.releaseGold}+` : ''}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    entries.forEach(m => {
      const rec = gameState.bestiary[m.id] || { seen: 0, defeated: 0 };
      const isDefeated = rec.defeated > 0 || Boolean(gameState.defeatedBosses && gameState.defeatedBosses[m.id]);
      const isUnlocked = isBossTab ? isDefeated : (rec.seen > 0);
      drawSpriteThumb(`bestiary-cv-${m.id}`, { spriteId: m.id, silhouette: !isUnlocked });
    });
    return;
  }

  if (rt.activeCodexTab === 'npc') {
    body.innerHTML = `
      ${tabBarHtml}
      <div class="bestiary-grid">
        ${entries.map((npc) => {
          const servicesHtml = (npc.services || []).map((svc) => `<span class="codex-tag">${svc}</span>`).join('');
          return `
            <div class="bestiary-card" data-codex-id="${npc.id}">
              <canvas class="bestiary-thumb" id="bestiary-cv-${npc.id}" width="48" height="48"></canvas>
              <div class="bestiary-info">
                <div class="bestiary-head">
                  <span>${npc.name}</span>
                  <span style="color:#ffe082;font-size:10px;">${npc.role}</span>
                </div>
                <div style="font-size:10px;color:#90caf9;">所在地：${npc.location}</div>
                <div style="font-size:10px;color:#b0bec5;">${npc.desc}</div>
                ${servicesHtml ? `<div class="codex-tag-row">${servicesHtml}</div>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    entries.forEach((npc) => {
      drawSpriteThumb(`bestiary-cv-${npc.id}`, {
        spriteType: npc.spriteType,
        palette: npc.palette,
        spriteId: npc.spriteId || 'p3',
        silhouette: false
      });
    });
    return;
  }

  // 旅伴分頁：玩家＋三位 AI 旅伴＋寵物（顯示造型、職業、簡介、技能）
  body.innerHTML = `
    ${tabBarHtml}
    <div class="bestiary-grid">
      ${entries.map((c) => {
        const skillsHtml = (c.skills || []).map((sk) => `<span class="codex-tag">${sk.name}</span>`).join('');
        const badgeColor = c.entryKind === 'player' ? '#ffca28' : (c.entryKind === 'pet' ? '#80deea' : '#69f0ae');
        return `
          <div class="bestiary-card ${c.inParty ? 'captured' : ''}" data-codex-id="${c.id}" data-entry-kind="${c.entryKind}">
            <canvas class="bestiary-thumb" id="bestiary-cv-${c.id}" width="48" height="48"></canvas>
            <div class="bestiary-info">
              <div class="bestiary-head">
                <span>${c.name}</span>
                <span style="color:${badgeColor};font-size:10px;">${c.jobName}</span>
              </div>
              <div style="font-size:10px;color:#90caf9;">${c.roleTag}${c.petName ? ` · 寵物：${c.petName}` : ''}</div>
              <div style="font-size:10px;color:#b0bec5;">${c.desc}</div>
              ${skillsHtml ? `<div class="codex-tag-row">${skillsHtml}</div>` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  entries.forEach((c) => {
    drawSpriteThumb(`bestiary-cv-${c.id}`, { spriteId: c.spriteId || c.id, silhouette: false });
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

let _bannerFadeTimer = null;
let _bannerHideTimer = null;
let _bannerSeq = 0;
let _bannerLastDurationMs = 2200;

export function getBannerState() {
  const b = typeof document !== 'undefined' ? document.getElementById('battle-banner') : null;
  return {
    seq: _bannerSeq,
    hasFadeTimer: Boolean(_bannerFadeTimer),
    hasHideTimer: Boolean(_bannerHideTimer),
    durationMs: _bannerLastDurationMs,
    text: b ? b.innerText : '',
    opacity: b ? b.style.opacity : '',
    visibility: b ? b.style.visibility : ''
  };
}

export function showBanner(msg, opts = {}) {
  const b = typeof document !== 'undefined' ? document.getElementById('battle-banner') : null;
  if (!b) return;
  if (_bannerFadeTimer) { clearTimeout(_bannerFadeTimer); _bannerFadeTimer = null; }
  if (_bannerHideTimer) { clearTimeout(_bannerHideTimer); _bannerHideTimer = null; }

  const seq = ++_bannerSeq;
  const durationMs = typeof opts === 'number'
    ? Math.max(200, opts)
    : Math.max(200, Number(opts?.durationMs ?? opts?.duration ?? 2200) || 2200);
  _bannerLastDurationMs = durationMs;
  const reducedMotion = Boolean(gameState.settings && gameState.settings.reducedMotion);
  const fadeMs = reducedMotion ? 60 : 450;

  b.innerText = msg;
  b.style.pointerEvents = 'none';
  b.style.visibility = 'visible';
  b.style.transition = `opacity ${fadeMs}ms ease`;
  b.classList.remove('is-fading', 'is-hidden');
  b.style.opacity = '1';

  _bannerFadeTimer = setTimeout(() => {
    _bannerFadeTimer = null;
    if (seq !== _bannerSeq) return;
    b.style.opacity = '0';
    b.classList.add('is-fading');
    _bannerHideTimer = setTimeout(() => {
      _bannerHideTimer = null;
      if (seq !== _bannerSeq) return;
      b.style.visibility = 'hidden';
      b.classList.add('is-hidden');
    }, fadeMs);
  }, durationMs);
}


// ============================================================================
// 戰鬥打磨 2/6: 指令階段底部單行說明行（跟隨滑鼠 hover / 觸控 / 鍵盤游標）
// ============================================================================
const DESC_ATTR_LABELS = {
  sword: '劍擊',
  axe: '戰斧',
  bow: '弓矢',
  staff: '法杖',
  fire: '火屬',
  water: '水屬',
  ice: '冰屬',
  wind: '風屬',
  earth: '地屬',
  heal: '回復',
  buff: '增益',
  guard: '防禦',
  seal: '封印',
  item: '道具'
};

function _getCurrentActorContext() {
  const item = rt.selectableQueue?.[rt.currentSelectIdx] || null;
  const pOwner = item ? rt.partyState?.[item.rowIdx] : null;
  const isPetTurn = Boolean(item?.actionRef?.isPet);
  const boostLv = isPetTurn ? 0 : (pOwner?.boostLevel || 0);
  const targetEnemy = rt.enemyState.find(e => e.id === rt.currentTargetId && e.hp > 0) || rt.enemyState.find(e => e.hp > 0) || null;
  return { item, pOwner, isPetTurn, boostLv, targetEnemy };
}

export function getDefaultBattleDesc() {
  if (areAllPlayerCommandsConfirmed()) {
    const names = (rt.selectableQueue || []).map((q, i) => getCommandSlotShortLabel(q, i)).join('／');
    return { badge: '完成', text: `指令完成：按「攻擊開始」執行本回合，或點選${names || '角色'}修改。` };
  }
  const { item, isPetTurn } = _getCurrentActorContext();
  const stage = (gameState.ui && Number(gameState.ui.cmdPopoverStage)) || 0;
  if (stage === 2) {
    return { badge: '目標', text: '揀選目標：點擊目標或按方向鍵選擇，按 [ESC] 返回' };
  }
  if (isPetTurn && item?.unit) {
    return { badge: '寵物', text: `揀選寵物指令：為【${item.unit.name}】揀選本回合行動` };
  }
  if (item?.unit) {
    return { badge: '指令', text: `揀選玩家指令：為【${item.unit.name}】揀選攻擊、技能、道具或防禦` };
  }
  return { badge: '指令', text: '揀選玩家指令' };
}

export function formatBattleDesc(kind, arg = '') {
  const { item, isPetTurn, boostLv, targetEnemy } = _getCurrentActorContext();

  if (kind === 'edit_slot') {
    const qIdx = Number(arg);
    const qItem = rt.selectableQueue?.[qIdx];
    const slotName = getCommandSlotShortLabel(qItem, qIdx);
    return { badge: '修改', text: `點選修改【${slotName}】的本回合指令（保留其他已確認指令）`, meta: '' };
  }

  if (kind === 'tab') {
    if (arg === 'attack') {
      const baseSk = getUnitBasicAttack(item?.unit);
      const attr = DESC_ATTR_LABELS[baseSk?.type] || '物理';
      const hits = (baseSk?.hits || 1) + (isPetTurn ? 0 : boostLv);
      return { badge: '攻擊', text: `攻擊・${attr}・${hits}段（單體${!isPetTurn ? '，Boost 增加段數' : ''}）`, meta: `${hits}段 · MP 0` };
    }
    if (arg === 'skill') {
      return { badge: '技能', text: '技能・消耗 MP 施放職業或魔物專屬招式', meta: '' };
    }
    if (arg === 'item') {
      return { badge: '道具', text: '道具與封印・使用補給品回復或投擲封印卡', meta: `封印卡 ${gameState.sealCards}` };
    }
    if (arg === 'guard') {
      return {
        badge: '防禦',
        text: isPetTurn
          ? '防禦姿態・本回合承受傷害減為 2/3'
          : '防禦姿態・本回合承受傷害減為 2/3，並額外回復 +1 BP',
        meta: isPetTurn ? 'MP 0' : '+1 BP · MP 0'
      };
    }
  }

  if (kind === 'attack_enemy') {
    const baseSk = getUnitBasicAttack(item?.unit);
    const attr = DESC_ATTR_LABELS[baseSk?.type] || '物理';
    const hits = (baseSk?.hits || 1) + (isPetTurn ? 0 : boostLv);
    return {
      badge: '攻擊',
      text: `攻擊・${attr}・${hits}段（對 ${targetEnemy?.name || '敵方'} 發動攻擊）`,
      meta: `${hits}段 · MP 0`
    };
  }

  if (kind === 'attack_ally') {
    return {
      badge: '攻擊',
      text: '輕擊友軍・我方單體（輕微傷害保底留 1 HP，可解除混亂狀態）',
      meta: 'MP 0'
    };
  }

  if (kind === 'skill') {
    const sk = item?.unit?.skills?.[Number(arg)];
    if (sk) {
      if (isAllyGuardSkill(sk)) {
        return {
          badge: '護衛',
          text: `${sk.name}：護衛・我方單體（攔截單體物理近戰，魔法／遠程／範圍攻擊不可攔截，持續 1 回合）`,
          meta: `MP ${sk.mp || 0}`
        };
      }
      const iconKey = getSkillIconKey(sk);
      const attr = DESC_ATTR_LABELS[iconKey] || '物理';
      const isAoe = Boolean(sk.aoe || sk.target === 'all_enemies' || sk.targetScope === 'all');
      const isSupport = isNonAttackSkill(sk);
      const scope = isAoe ? (isSupport ? '我方全體' : '全體') : (isSelfDefendSkill(sk) ? '自身' : (isSupport ? '我方單體' : '單體'));
      const effectTag = isSupport ? attr : `${attr}傷害`;
      const hitsPart = (!isSupport && (sk.hits || 1) > 1) ? `・${sk.hits}段` : '';
      const descPart = sk.desc ? `（${sk.desc}）` : '';
      return {
        badge: '技能',
        text: `${sk.name}：${effectTag}・${scope}${hitsPart}${descPart}`,
        meta: `MP ${sk.mp || 0}`
      };
    }
  }

  if (kind === 'item') {
    const it = ITEM_CATALOG[arg];
    if (it) {
      const qty = gameState.inventory?.[it.id] || 0;
      return { badge: '道具', text: `${it.name}：${it.desc}`, meta: `持有 ${qty}` };
    }
  }

  if (kind === 'seal') {
    const cards = gameState.sealCards || 0;
    if (targetEnemy && !targetEnemy.isBoss) {
      const rate = calcCaptureRate(targetEnemy);
      return {
        badge: '封印',
        text: `精靈盟約封印卡：對 ${targetEnemy.name} 投擲・目前封印率 ${rate}%`,
        meta: `持有 ${cards}`
      };
    }
    const hasCatchable = rt.enemyState.some(e => e.hp > 0 && !e.isBoss);
    return {
      badge: '封印',
      text: hasCatchable
        ? '精靈盟約封印卡：BOSS 不可封印（點擊自動鎖定可捕獲小怪）'
        : '精靈盟約封印卡：場上已無可封印目標',
      meta: `持有 ${cards}`
    };
  }

  if (kind === 'guard') {
    return {
      badge: '防禦',
      text: isPetTurn
        ? '防禦姿態：本回合承受傷害減為 2/3'
        : '防禦姿態：本回合承受傷害減為 2/3，行動時額外回復 +1 BP',
      meta: isPetTurn ? 'MP 0' : '+1 BP · MP 0'
    };
  }

  if (kind === 'boost') {
    const lv = Number(arg) || 0;
    const mult = (1 + lv * (GAME_RULES.combat?.boostStepMult || 0.35)).toFixed(2);
    return {
      badge: 'BP',
      text: lv === 0
        ? 'Boost Lv.0：不消耗 BP，標準威力與段數'
        : `Boost Lv.${lv}：消耗 ${lv} BP，普攻 +${lv} 段、技能威力 ×${mult}`,
      meta: `BP ${lv}`
    };
  }

  if (kind === 'order') {
    const orderMap = {
      focusWeakest: ['號令', '全員集火破盾：指令 AI 隊友集中攻擊護盾最低的目標', ''],
      rerollAI: ['號令', 'AI 重新思考：依目前戰況重新規劃 AI 隊友本回合行動', ''],
      toggleSpeed: ['號令', `演出速度：切換戰鬥動畫播放倍速`, `${rt.speedMult || 1}x`],
      maxBoost: ['號令', '全員 BOOST：將可強化隊員的 Boost 拉至目前可用上限', ''],
      escape: ['撤退', '撤退回地圖：立即脫離戰鬥返回大地圖（保留血魔與已捕獲寵物）', '必定成功'],
      retry: ['號令', '重試本戰：重新開始本場戰鬥並重置回合狀態', '']
    };
    const hit = orderMap[arg];
    if (hit) return { badge: hit[0], text: hit[1], meta: hit[2] };
  }

  if (kind === 'start_turn') {
    return { badge: '開戰', text: '攻擊開始：確認本回合所有指令並依敏捷順序執行行動', meta: '' };
  }

  if (kind === 'target') {
    const pending = gameState.ui?.cmdPendingAction;
    const enemy = rt.enemyState.find(e => e.id === arg && e.hp > 0);
    if (enemy) {
      const hpPct = Math.round((enemy.hp / Math.max(1, enemy.maxHp)) * 100);
      const weakLabels = (enemy.weaknesses || []).map(w => DESC_ATTR_LABELS[w] || w);
      const weakTxt = weakLabels.length > 0 ? `弱點：${weakLabels.join('／')}` : '弱點：無';
      if (pending?.kind === 'seal') {
        const rateTxt = enemy.isBoss ? 'BOSS 不可封印' : `封印率 ${calcCaptureRate(enemy)}%`;
        return { badge: '目標', text: `${enemy.name}・${weakTxt}・護盾 ${enemy.shield}`, meta: rateTxt };
      }
      return { badge: '目標', text: `${enemy.name}・${weakTxt}・HP ${hpPct}%`, meta: `盾 ${enemy.shield}` };
    }
    const ally = getPartyTargetOptions().find(o => o.id === arg);
    if (ally?.unit) {
      if (pending?.kind === 'item') {
        const it = ITEM_CATALOG[pending.itemId];
        const qty = gameState.inventory?.[pending.itemId] || 0;
        const itemDesc = it ? `使用【${it.name}】${it.desc ? `（${it.desc}）` : ''}` : '使用道具';
        return { badge: '目標', text: `對象：${ally.label}・${itemDesc}`, meta: `持有 ${qty}` };
      }
      if (pending?.kind === 'attack_ally') {
        return { badge: '目標', text: `對象：${ally.label}・輕擊喚醒（解除混亂狀態）`, meta: '' };
      }
      if (pending?.kind === 'skill') {
        const sk = item?.unit?.skills?.[pending.skillIdx];
        if (isAllyGuardSkill(sk)) {
          return {
            badge: '護衛',
            text: `保護【${ally.unit.name}】：攔截單體物理近戰，魔法／遠程／範圍攻擊不可攔截，持續 1 回合。`,
            meta: `MP ${sk.mp || 0}`
          };
        }
        const skPart = sk ? `施放【${sk.name}】${sk.desc ? `（${sk.desc}）` : ''}` : '施放支援技能';
        return { badge: '目標', text: `對象：${ally.label}・${skPart}`, meta: '' };
      }
      return { badge: '目標', text: `對象：${ally.label}`, meta: '' };
    }
  }

  return { ...getDefaultBattleDesc(), meta: '' };
}

// 戰鬥打磨 5d：底部說明行超寬自動跑馬燈（停留 1s → 勻速捲動至尾 → 停留 1s → 回開頭循環；不超寬靜止）
const _descMarquee = {
  rafId: null,
  lastText: '',
  lastMeta: '',
  startTime: 0,
  overflowPx: 0,
  offsetX: 0,
  active: false,
  phase: 'idle',
  resizeBound: false
};

export function stopBattleDescMarquee() {
  if (_descMarquee.rafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(_descMarquee.rafId);
  }
  _descMarquee.rafId = null;
  _descMarquee.active = false;
  _descMarquee.overflowPx = 0;
  _descMarquee.offsetX = 0;
  _descMarquee.phase = 'idle';
  if (typeof document !== 'undefined') {
    const textEl = document.getElementById('battle-desc-text');
    if (textEl) textEl.style.transform = 'translateX(0px)';
  }
}

export function refreshBattleDescMarquee(forceReset = false) {
  if (typeof document === 'undefined') return _descMarquee;
  const bar = document.getElementById('battle-desc-bar');
  const viewportEl = document.getElementById('battle-desc-viewport');
  const textEl = document.getElementById('battle-desc-text');
  if (!bar || !viewportEl || !textEl || !bar.classList.contains('visible')) {
    stopBattleDescMarquee();
    return _descMarquee;
  }

  if (forceReset) stopBattleDescMarquee();

  const overflow = Math.ceil(textEl.scrollWidth - viewportEl.clientWidth);
  if (overflow <= 2) {
    stopBattleDescMarquee();
    return _descMarquee;
  }

  const cfg = (GAME_RULES && GAME_RULES.battleDescMarquee) || {};
  const speed = Math.max(20, Number(cfg.speedPxPerSec) || 50);
  const pauseStart = Math.max(200, Number(cfg.pauseStartMs) || 1000);
  const pauseEnd = Math.max(200, Number(cfg.pauseEndMs) || 1000);
  const scrollMs = (overflow / speed) * 1000;
  const totalMs = pauseStart + scrollMs + pauseEnd;

  _descMarquee.overflowPx = overflow;
  _descMarquee.active = true;
  _descMarquee.startTime = performance.now();
  _descMarquee.phase = 'pause_start';
  _descMarquee.offsetX = 0;
  textEl.style.transform = 'translateX(0px)';

  if (_descMarquee.rafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(_descMarquee.rafId);
  }

  const step = (now) => {
    if (!_descMarquee.active || !bar.classList.contains('visible')) {
      stopBattleDescMarquee();
      return;
    }
    const elapsed = (now - _descMarquee.startTime) % totalMs;
    let x = 0;
    if (elapsed < pauseStart) {
      _descMarquee.phase = 'pause_start';
      x = 0;
    } else if (elapsed < pauseStart + scrollMs) {
      _descMarquee.phase = 'scroll';
      x = -overflow * ((elapsed - pauseStart) / scrollMs);
    } else {
      _descMarquee.phase = 'pause_end';
      x = -overflow;
    }
    _descMarquee.offsetX = x;
    textEl.style.transform = `translateX(${x.toFixed(1)}px)`;
    _descMarquee.rafId = requestAnimationFrame(step);
  };

  if (typeof requestAnimationFrame === 'function') {
    _descMarquee.rafId = requestAnimationFrame(step);
  }
  return _descMarquee;
}

export function getBattleDescMarqueeState() {
  return {
    active: _descMarquee.active,
    phase: _descMarquee.phase,
    overflowPx: _descMarquee.overflowPx,
    offsetX: Number(_descMarquee.offsetX.toFixed(1))
  };
}

export function setBattleDescBar(descObj) {
  if (typeof document === 'undefined') return '';
  const bar = document.getElementById('battle-desc-bar');
  const badgeEl = document.getElementById('battle-desc-badge');
  const textEl = document.getElementById('battle-desc-text');
  const metaEl = document.getElementById('battle-desc-meta');
  if (!bar || !textEl) return '';

  const inBattle = gameState.mode === 'BATTLE';
  const entranceActive = Boolean(rt.battleEntrance && rt.battleEntrance.active);
  const settlementActive = Boolean(rt.battleSettlement && rt.battleSettlement.active);
  const shouldShow = inBattle && !rt.isExecuting && !entranceActive && !settlementActive;

  const wasVisible = bar.classList.contains('visible');
  bar.classList.toggle('visible', shouldShow);
  bar.classList.toggle('is-executing', Boolean(rt.isExecuting));

  const resolved = descObj || getDefaultBattleDesc();
  const nextText = resolved.text || '';
  const nextMeta = resolved.meta || '';
  const changed = (nextText !== _descMarquee.lastText) || (nextMeta !== _descMarquee.lastMeta) || (shouldShow && !wasVisible);

  if (badgeEl) badgeEl.textContent = resolved.badge || '說明';
  textEl.textContent = nextText;
  if (metaEl) {
    metaEl.textContent = nextMeta;
    metaEl.style.display = nextMeta ? 'inline-flex' : 'none';
  }
  _descMarquee.lastText = nextText;
  _descMarquee.lastMeta = nextMeta;

  if (!shouldShow) {
    stopBattleDescMarquee();
  } else if (changed) {
    refreshBattleDescMarquee(true);
  }
  if (!_descMarquee.resizeBound && typeof window !== 'undefined') {
    _descMarquee.resizeBound = true;
    window.addEventListener('resize', () => {
      if (bar.classList.contains('visible')) refreshBattleDescMarquee(true);
    });
  }
  return textEl.textContent;
}

export function syncBattleDescBar(kind = null, arg = '') {
  if (kind) {
    return setBattleDescBar(formatBattleDesc(kind, arg));
  }
  return setBattleDescBar(getDefaultBattleDesc());
}

export function getBattleDescText() {
  if (typeof document === 'undefined') return '';
  return document.getElementById('battle-desc-text')?.textContent || '';
}

let _battleDescBound = false;
export function initBattleDescBar() {
  if (_battleDescBound || typeof document === 'undefined') return;
  _battleDescBound = true;

  const updateFromEl = (el) => {
    if (gameState.mode !== 'BATTLE' || rt.isExecuting) return;
    const target = el && typeof el.closest === 'function' ? el.closest('[data-desc-kind]') : null;
    if (target) {
      syncBattleDescBar(target.dataset.descKind, target.dataset.descArg || '');
      if (target.dataset.descKind === 'target' && target.dataset.descArg) {
        setPreviewTarget(target.dataset.descArg);
      }
    }
  };

  // 滑鼠 hover、觸控按下、鍵盤 focus 同步更新說明行
  document.addEventListener('mouseover', (ev) => updateFromEl(ev.target));
  document.addEventListener('pointerdown', (ev) => updateFromEl(ev.target), true);
  document.addEventListener('focusin', (ev) => updateFromEl(ev.target));

  document.addEventListener('mouseout', (ev) => {
    if (gameState.mode !== 'BATTLE' || rt.isExecuting) return;
    const fromBtn = ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('[data-desc-kind]') : null;
    const toBtn = ev.relatedTarget && typeof ev.relatedTarget.closest === 'function' ? ev.relatedTarget.closest('[data-desc-kind]') : null;
    if (fromBtn && !toBtn) {
      syncBattleDescBar();
    }
  });

  // 戰鬥打磨 5b：戰鬥鍵盤控制（W/S 上下選、A/D 左右切分頁或目標、E 切 Boost、Space/Enter 確認；僅於戰鬥生效且避開輸入法/表單）
  window.addEventListener('keydown', (ev) => {
    if (gameState.mode !== 'BATTLE' || rt.isExecuting) return;
    if (rt.battleEntrance?.active || rt.battleSettlement?.active) return;
    if (ev.isComposing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;

    const code = ev.code || '';
    const key = ev.key || '';
    const isUp = code === 'KeyW' || key === 'ArrowUp';
    const isDown = code === 'KeyS' || key === 'ArrowDown';
    const isLeft = code === 'KeyA' || key === 'ArrowLeft';
    const isRight = code === 'KeyD' || key === 'ArrowRight';
    const isConfirm = code === 'Space' || key === ' ' || key === 'Enter';
    const isBoost = code === 'KeyE';

    if (!isUp && !isDown && !isLeft && !isRight && !isConfirm && !isBoost) return;

    const stage = (gameState.ui && Number(gameState.ui.cmdPopoverStage)) || 0;
    const ordersOpen = Boolean(gameState.ui && gameState.ui.battleOrdersOpen);

    // 完成狀態：A/D 切換修改對象分頁、Space/Enter 進入該槽位修改（不執行回合、不取消全部）
    if (!ordersOpen && areAllPlayerCommandsConfirmed()) {
      const pills = Array.from(document.querySelectorAll('#cmd-edit-pills .cmd-edit-pill:not(:disabled)')).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      if (pills.length === 0) return;
      if (isLeft || isRight || isUp || isDown) {
        ev.preventDefault();
        let curIdx = pills.indexOf(document.activeElement);
        if (curIdx === -1) curIdx = pills.findIndex(p => p.classList.contains('active'));
        const delta = (isRight || isDown) ? 1 : -1;
        const nextIdx = curIdx === -1 ? 0 : (curIdx + delta + pills.length) % pills.length;
        pills.forEach(p => p.classList.remove('active'));
        pills[nextIdx].classList.add('active');
        pills[nextIdx].focus({ preventScroll: true });
        updateFromEl(pills[nextIdx]);
        return;
      }
      if (isConfirm) {
        ev.preventDefault();
        const focused = pills.includes(document.activeElement)
          ? document.activeElement
          : (pills.find(p => p.classList.contains('active')) || pills[0]);
        if (focused) focused.click();
        return;
      }
      return;
    }

    // E 鍵：循環切換 BP Boost 檔位 (0 -> 1 -> 2 -> 3 -> 0)
    if (isBoost) {
      const item = rt.selectableQueue?.[rt.currentSelectIdx];
      if (!item || item.actionRef?.isPet) return;
      const p = rt.partyState[item.rowIdx];
      if (!p) return;
      const maxLv = Math.min(p.bp || 0, GAME_RULES.combat?.maxBoostLevel || 3);
      if (maxLv <= 0) return;
      ev.preventDefault();
      const nextLv = ((p.boostLevel || 0) + 1) % (maxLv + 1);
      setBoostLevel(nextLv);
      syncBattleDescBar('boost', String(nextLv));
      return;
    }

    // A / D：於 Stage 0 或 Stage 1 左右切換指令分頁（攻擊/技能/道具/防禦）
    if ((isLeft || isRight) && !ordersOpen && stage !== 2) {
      const tabBtns = Array.from(document.querySelectorAll('#cmd-tabs .cmd-tab-btn:not(:disabled)')).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      if (tabBtns.length === 0) return;
      ev.preventDefault();
      const activeIdx = tabBtns.findIndex(b => b === document.activeElement || b.dataset.arg === rt.currentCommandTab);
      const delta = isRight ? 1 : -1;
      const nextIdx = activeIdx === -1 ? 0 : (activeIdx + delta + tabBtns.length) % tabBtns.length;
      const nextTab = tabBtns[nextIdx];
      if (stage === 1 && nextTab.dataset.arg && nextTab.dataset.arg !== 'guard') {
        switchCommandTab(nextTab.dataset.arg);
      }
      nextTab.focus({ preventScroll: true });
      updateFromEl(nextTab);
      return;
    }

    // Stage 2 攻擊目標選擇：A / D 切換敵方／我方
    const pendingKind = gameState.ui?.cmdPendingAction?.kind;
    if ((isLeft || isRight) && !ordersOpen && stage === 2 && (pendingKind === 'attack_enemy' || pendingKind === 'attack_ally')) {
      ev.preventDefault();
      setAttackTargetMode(pendingKind === 'attack_enemy' ? 'ally' : 'enemy');
      return;
    }

    let scopeSel = '#cmd-tabs [data-desc-kind]:not(:disabled)';
    if (ordersOpen) {
      scopeSel = '#battle-orders-menu [data-desc-kind]:not(:disabled)';
    } else if (stage === 2) {
      scopeSel = '#cmd-stage2-body [data-desc-kind]:not(:disabled)';
    } else if (stage === 1) {
      scopeSel = '#cmd-stage1-popover [data-desc-kind]:not(:disabled)';
    }

    const candidates = Array.from(document.querySelectorAll(scopeSel)).filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    if (candidates.length === 0) return;

    // Space / Enter：確認當前游標按鈕
    if (isConfirm) {
      ev.preventDefault();
      const focused = candidates.includes(document.activeElement)
        ? document.activeElement
        : (candidates.find(c => c.classList.contains('active')) || candidates[0]);
      if (focused) focused.click();
      return;
    }

    // W / S（以及 Stage 2 的 A / D）：上下移動游標並即時同步說明行與目標光圈名牌
    ev.preventDefault();
    let curIdx = candidates.indexOf(document.activeElement);
    if (curIdx === -1) curIdx = candidates.findIndex(c => c.classList.contains('active'));
    const delta = (isDown || isRight) ? 1 : -1;
    const nextIdx = curIdx === -1 ? 0 : (curIdx + delta + candidates.length) % candidates.length;
    const nextEl = candidates[nextIdx];
    if (stage === 2) {
      candidates.forEach(c => c.classList.remove('active'));
      nextEl.classList.add('active');
    }
    nextEl.focus({ preventScroll: true });
    updateFromEl(nextEl);
  });
}
