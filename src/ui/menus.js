import { BESTIARY_CATALOG, CRYSTAL_CATALOG, GAME_DATA, ITEM_CATALOG } from '../data/gameData.js';
import { GAME_RULES, applyCreationToPlayer, applyDerivedStatsToUnit, calcCompletionRank, clearUnitStatuses, collectEquipmentModifiers, computeCreationBaseStats, computeUnitDerivedStats, formatCrystalLabel, formatHpDisplay, formatMpDisplay, formatStatDisplay, getPixelIcon, hasAnyStatus, resolveUnitCrystalElements, sanitizeCreationName, soundFX, switchPlayerJob, validateCreationCrystal, validateCreationStats } from '../data/rules.js';
import { refreshPlayerSpriteSheet, renderPlayerPreviewCanvas } from '../scene/sprites.js';
import { actions } from '../core/hooks.js';
import { gameState, owKeys, qualityState, rt, syncActivePetToBag } from '../core/state.js';
import { getQualitySummaryText, updateDevFpsHud } from '../scene/threeScene.js';
import { enterChunkMapZone, enterZone, exitChunkMapZone, quickChallengeBoss, renderBossProgressHUD, renderHonorButtonHUD, resetOverworldJoystick, respawnOverworldEnemies, returnToCampAndRest, toggleZoneShortcut } from '../world/overworld.js';
import { renderBestiaryModal, renderPartyPanel, showBanner, spawnDamagePopup, switchPlayerPet, toggleModal } from './battleUI.js';

export const OW_MAP_MODES = ['collapsed', 'simple', 'detail'];
export const OW_MAP_MODE_LABELS = {
  collapsed: '收起',
  simple: '簡易',
  detail: '詳細'
};

export function applyOverworldUIPrefs() {
  if (!gameState.ui) {
    gameState.ui = { mapMode: 'simple', partyView: 'hidden', devToolsVisible: false, activeMenuTab: null };
  }
  if (!OW_MAP_MODES.includes(gameState.ui.mapMode)) {
    gameState.ui.mapMode = 'simple';
  }
  const body = document.body;
  if (body && body.classList) {
    const hideParty = gameState.ui.partyView === 'hidden';
    body.classList.toggle('ow-party-hidden', hideParty);
    body.classList.toggle('ow-party-simple', gameState.ui.partyView === 'simple');
    body.classList.toggle('ow-party-detail', gameState.ui.partyView === 'detail');

    const mapMode = gameState.ui.mapMode;
    body.classList.toggle('ow-map-collapsed', mapMode === 'collapsed');
    body.classList.toggle('ow-map-simple', mapMode === 'simple');
    body.classList.toggle('ow-map-detail', mapMode === 'detail');
  }
  const mapBtn = document.getElementById('btn-nav-map');
  if (mapBtn) {
    mapBtn.textContent = `🗺️ 地圖·${OW_MAP_MODE_LABELS[gameState.ui.mapMode]}`;
  }
  const modeBar = document.getElementById('ow-map-mode-bar');
  if (modeBar) {
    modeBar.querySelectorAll('.ow-map-mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-map-mode') === gameState.ui.mapMode);
    });
  }
  if (typeof renderOverworldMapDetail === 'function') {
    renderOverworldMapDetail();
  }
  const showDev = Boolean(gameState.ui.devToolsVisible);
  ['btn-open-vfx', 'btn-open-sprite', 'dev-fps-hud'].forEach((id) => {
    const el = document.getElementById(id);
    if (el && el.classList) {
      el.classList.toggle('dev-tool-hidden', !showDev);
    }
  });
  if (showDev && typeof updateDevFpsHud === 'function') updateDevFpsHud();
}
// 任務 3.2.1：設定或輪切大地圖三態（收起 / 放出簡易 / 放出詳細）
export function setOverworldMapMode(mode) {
  if (!OW_MAP_MODES.includes(mode)) return { ok: false, mode };
  if (!gameState.ui) {
    gameState.ui = { mapMode: 'simple', partyView: 'hidden', devToolsVisible: false, activeMenuTab: null };
  }
  gameState.ui.mapMode = mode;
  applyOverworldUIPrefs();
  return { ok: true, mode, label: OW_MAP_MODE_LABELS[mode] };
}

export function cycleOverworldMapMode() {
  const cur = gameState.ui?.mapMode || 'simple';
  const idx = OW_MAP_MODES.indexOf(cur);
  const next = OW_MAP_MODES[(idx + 1) % OW_MAP_MODES.length];
  return setOverworldMapMode(next);
}
// 任務 3.2.2：彙整當前區域詳細情報（巡邏魔物、BOSS 狀態、地標／寶箱）
export function getOverworldMapDetailData() {
  const zoneKey = gameState.zone === 'dungeon' ? 'dungeon' : 'desert';
  const zoneCfg = GAME_DATA?.world?.zones?.[zoneKey] || {};
  const list = (typeof rt.owEnemiesByZone !== 'undefined' && Array.isArray(rt.owEnemiesByZone[zoneKey]))
    ? rt.owEnemiesByZone[zoneKey]
    : [];
  const patrols = list.filter((e) => !e.isBoss);
  const alivePatrols = patrols.filter((e) => !e.defeated).length;
  const bossObj = list.find((e) => e.isBoss);
  const bossFlagId = zoneKey === 'dungeon' ? 'e6' : 'e1';
  const bossDefeated = Boolean(bossObj ? bossObj.defeated : gameState.defeatedBosses?.[bossFlagId]);
  const bossCoord = Array.isArray(zoneCfg.bossGrid) ? `(${zoneCfg.bossGrid[0]}, ${zoneCfg.bossGrid[1]})` : '(7, 2)';

  let landmarkLabel = '營火 (7, 10) · 石門 (7, 1)';
  if (zoneKey === 'dungeon') {
    const chests = (typeof rt.owChests !== 'undefined' && Array.isArray(rt.owChests)) ? rt.owChests : [];
    const opened = chests.filter((c) => c.opened).length;
    landmarkLabel = `返回門 (7, 13) · 寶箱 ${opened}/${chests.length}`;
  }

  return {
    zoneKey,
    zoneName: zoneCfg.name || (zoneKey === 'dungeon' ? '幽暗地下遺跡' : '荒漠前哨營地'),
    alivePatrols,
    totalPatrols: patrols.length,
    bossDefeated,
    bossCoord,
    landmarkLabel
  };
}

export function renderOverworldMapDetail() {
  const el = document.getElementById('ow-map-detail-info');
  if (!el) return;
  const d = getOverworldMapDetailData();
  const bossStatus = d.bossDefeated ? '已討伐 ✅' : `駐守中 ${d.bossCoord}`;
  el.innerHTML = `
    <div class="ow-detail-row"><span>👾 巡邏魔物</span><strong>${d.alivePatrols} / ${d.totalPatrols} 活躍</strong></div>
    <div class="ow-detail-row"><span>👑 區域 BOSS</span><strong>${bossStatus}</strong></div>
    <div class="ow-detail-row"><span>🧭 區域地標</span><strong>${d.landmarkLabel}</strong></div>
  `;
}
// 任務 3.1.2：大地圖 7 大分類主選單統一路由（地圖 / 玩家 / 寵物 / 背包 / 隊伍 / 圖鑑 / 設定）
export const OW_MENU_TABS = ['map', 'player', 'pet', 'bag', 'party', 'codex', 'settings'];
export const OW_MENU_PLACEHOLDER_MSG = {
  map: '🗺️ 地圖三態切換（收起／簡易／詳細）將於 3.2 接通',
  player: '🧑 玩家能力值與升級點數面板將於 3.3 接通',
  pet: '🐾 五行寵物位（最多 5 隻出戰／休息）將於 3.4 接通',
  party: '👥 隊伍顯示切換與旅伴系統將於 3.6 接通',
  settings: '⚙️ 設定與 GM 系統（回最近營地／音效／特效）將於 3.8 接通'
};

export function syncOverworldMenuHighlight(activeTab) {
  const nav = document.getElementById('ow-main-nav');
  if (!nav) return;
  const btns = nav.querySelectorAll('.ow-nav-btn');
  btns.forEach((btn) => {
    const tab = btn.getAttribute('data-ow-tab');
    btn.classList.toggle('active', Boolean(activeTab) && tab === activeTab);
  });
}

export function openOverworldMenu(tab) {
  if (!OW_MENU_TABS.includes(tab)) {
    return { ok: false, tab, status: 'invalid' };
  }
  if (!gameState.ui) {
    gameState.ui = { mapMode: 'simple', partyView: 'hidden', devToolsVisible: false, activeMenuTab: null };
  }
  gameState.ui.activeMenuTab = tab;
  syncOverworldMenuHighlight(tab);

  if (tab === 'map') {
    const res = cycleOverworldMapMode();
    const labelMap = {
      collapsed: '🗺️ 地圖已收起（僅保留區域名稱與座標）',
      simple: '🗺️ 地圖已切換為：放出（簡易）',
      detail: '🗺️ 地圖已切換為：放出（詳細）'
    };
    if (typeof showBanner === 'function') showBanner(labelMap[res.mode]);
    return { ok: true, tab, status: 'toggled', mapMode: res.mode };
  }
  if (tab === 'player') {
    if (typeof resetOverworldJoystick === 'function') resetOverworldJoystick();
    if (typeof openPlayerModal === 'function') openPlayerModal();
    return { ok: true, tab, status: 'opened' };
  }
  if (tab === 'pet') {
    if (typeof resetOverworldJoystick === 'function') resetOverworldJoystick();
    if (typeof openPetModal === 'function') openPetModal();
    return { ok: true, tab, status: 'opened' };
  }
  if (tab === 'bag') {
    if (typeof resetOverworldJoystick === 'function') resetOverworldJoystick();
    if (typeof openFieldBagModal === 'function') openFieldBagModal();
    return { ok: true, tab, status: 'opened' };
  }
  if (tab === 'party') {
    if (typeof resetOverworldJoystick === 'function') resetOverworldJoystick();
    if (typeof openPartyModal === 'function') openPartyModal();
    return { ok: true, tab, status: 'opened' };
  }
  if (tab === 'codex') {
    if (typeof resetOverworldJoystick === 'function') resetOverworldJoystick();
    if (typeof toggleModal === 'function') toggleModal('bestiary-modal');
    return { ok: true, tab, status: 'opened' };
  }
  if (tab === 'settings') {
    if (typeof resetOverworldJoystick === 'function') resetOverworldJoystick();
    if (typeof openSettingsModal === 'function') openSettingsModal();
    return { ok: true, tab, status: 'opened' };
  }

  const msg = OW_MENU_PLACEHOLDER_MSG[tab] || `📌 ${tab} 模組建置中`;
  if (typeof showBanner === 'function') showBanner(msg);
  return { ok: true, tab, status: 'placeholder', message: msg };
}
// 任務 3.3.1：玩家能力點數系統（升級 +1 能力點，可自由分配至體力／力量／魔力／敏捷）
export const PLAYER_STAT_CONFIG = {
  vit: { label: '體力', short: 'HP +6', desc: '提升最大生命值並立即回補 +6 HP', apply: (u) => { u.maxHp += 60; u.hp = Math.min(u.maxHp, u.hp + 60); } },
  str: { label: '力量', short: '攻擊 +5%', desc: '提升物理與技能輸出倍率 +0.05', apply: (u) => { u.atkMult = Number(((u.atkMult || 1.0) + 0.05).toFixed(2)); } },
  int: { label: '魔力', short: 'MP +2', desc: '提升最大魔力值並立即回補 +2 MP', apply: (u) => { u.maxMp += 20; u.mp = Math.min(u.maxMp, u.mp + 20); } },
  agi: { label: '敏捷', short: '速度 +2', desc: '提升戰鬥行動順序與出手速度', apply: (u) => { u.agi = (u.agi || 9) + 2; } }
};

export function getPlayerUnit() {
  if (typeof rt.partyState !== 'undefined' && Array.isArray(rt.partyState) && rt.partyState.length > 0) {
    return rt.partyState.find((u) => u.id === 'p1' || !u.isAI) || rt.partyState[0];
  }
  return null;
}

export function ensurePlayerStatState(unit) {
  if (!unit) return null;
  if (typeof unit.statPoints !== 'number' || Number.isNaN(unit.statPoints)) unit.statPoints = 0;
  if (!unit.allocatedStats || typeof unit.allocatedStats !== 'object') {
    unit.allocatedStats = { vit: 0, str: 0, int: 0, agi: 0 };
  }
  ['vit', 'str', 'int', 'agi'].forEach((k) => {
    if (typeof unit.allocatedStats[k] !== 'number') unit.allocatedStats[k] = 0;
  });
  return unit;
}

export function allocatePlayerStat(statKey, targetUnit) {
  const cfg = PLAYER_STAT_CONFIG[statKey];
  if (!cfg) return { ok: false, reason: 'invalid_stat' };
  const player = ensurePlayerStatState(targetUnit || getPlayerUnit());
  if (!player) return { ok: false, reason: 'no_player' };
  if (player.statPoints <= 0) return { ok: false, reason: 'no_points', remaining: 0 };

  player.allocatedStats[statKey] += 1;
  player.statPoints -= 1;
  applyDerivedStatsToUnit(player, { preserveDelta: true, equippedMap: gameState.equipment });

  if (typeof renderPartyPanel === 'function') renderPartyPanel();
  if (typeof renderPlayerModal === 'function') renderPlayerModal();
  if (typeof syncPlayerStatBadge === 'function') syncPlayerStatBadge();
  return {
    ok: true,
    statKey,
    label: cfg.label,
    remaining: player.statPoints,
    allocated: player.allocatedStats[statKey]
  };
}
// 任務 3.3.2：玩家單點介面開關、渲染與配點互動
export function isPlayerModalOpen() {
  const el = document.getElementById('player-modal');
  return Boolean(el && el.classList.contains('open'));
}

export function syncPlayerStatBadge() {
  const btn = document.getElementById('btn-nav-player');
  const player = ensurePlayerStatState(getPlayerUnit());
  if (!btn || !player) return;
  const pts = player.statPoints || 0;
  btn.textContent = pts > 0 ? `🧑 玩家 +${pts}` : '🧑 玩家';
  if (btn.classList) btn.classList.toggle('has-points', pts > 0);
}

export function onClickAllocatePlayerStat(statKey) {
  const res = allocatePlayerStat(statKey);
  if (!res.ok) {
    if (typeof showBanner === 'function') showBanner('⚠️ 目前沒有可分配的能力點數（升級可獲得 +1 點）');
    return res;
  }
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('heal');
  if (typeof showBanner === 'function') {
    const cfg = PLAYER_STAT_CONFIG[statKey];
    showBanner(`✨ 主角【${cfg.label}】提升（${cfg.short}）！剩餘能力點：${res.remaining}`);
  }
  return res;
}

export function renderPlayerModal() {
  const bodyEl = document.getElementById('player-modal-body');
  const pillEl = document.getElementById('player-points-pill');
  const player = ensurePlayerStatState(getPlayerUnit());
  if (!bodyEl || !player) return;

  const pts = player.statPoints || 0;
  if (pillEl) {
    pillEl.textContent = `✨ 可分配點數：${pts}`;
    pillEl.style.color = pts > 0 ? '#69f0ae' : '#b0bec5';
  }

  const expPct = Math.min(100, Math.round(((player.exp || 0) / Math.max(1, player.nextExp || 100)) * 100));
  const crystalName = (typeof CRYSTAL_MAP !== 'undefined' && CRYSTAL_MAP[player.crystalId]?.name)
    ? CRYSTAL_MAP[player.crystalId].name
    : (player.crystalId || '標準水晶');

  const statRows = [
    { key: 'vit', val: `${formatHpDisplay(player.hp)} / ${formatStatDisplay(player.maxHp)}`, unit: 'HP' },
    { key: 'str', val: `${Math.round((player.atkMult || 1) * 100)}%`, unit: '輸出倍率' },
    { key: 'int', val: `${formatMpDisplay(player.mp)} / ${formatStatDisplay(player.maxMp)}`, unit: 'MP' },
    { key: 'agi', val: `${formatStatDisplay(player.agi)}`, unit: '行動速度' }
  ];

  const cardsHtml = statRows.map((row) => {
    const cfg = PLAYER_STAT_CONFIG[row.key];
    const alloc = player.allocatedStats?.[row.key] || 0;
    const disabledAttr = pts <= 0 ? 'disabled' : '';
    return `
      <div class="player-stat-card">
        <div>
          <div class="stat-title">${cfg.label} <span style="font-size:10px;color:#ffd54f;">(+${alloc})</span></div>
          <div class="stat-val">${row.val}</div>
          <div class="stat-sub">${cfg.short}</div>
        </div>
        <button class="player-plus-btn" type="button" ${disabledAttr} data-action="onClickAllocatePlayerStat" data-arg="${row.key}">+1</button>
      </div>
    `;
  }).join('');

  const skillsHtml = (player.skills || []).map((sk) => `
    <div class="player-skill-chip">
      <strong style="color:#ffe082;">${sk.name}</strong>
      <span style="color:#80deea;float:right;">${sk.mp > 0 ? formatStatDisplay(sk.mp) + ' MP' : '0 MP'}</span>
      <div style="font-size:9.5px;color:#90a4ae;margin-top:2px;">${sk.desc || ''}</div>
    </div>
  `).join('');

  bodyEl.innerHTML = `
    <div class="player-hero-banner">
      <div style="flex:1;">
        <div style="font-size:14px;font-weight:900;color:#fff8e1;">${player.name} <span class="lv-badge">Lv.${player.lv || 1}</span></div>
        <div style="font-size:10.5px;color:#b0bec5;margin-top:3px;">💎 水晶：${crystalName} ｜ EXP ${player.exp || 0} / ${player.nextExp || 100}</div>
        <div class="player-exp-track"><div class="player-exp-fill" style="width:${expPct}%;"></div></div>
      </div>
    </div>
    <div class="player-stat-grid">${cardsHtml}</div>
    <div style="font-size:11px;font-weight:800;color:#ffd54f;margin:4px 0 6px;">⚔️ 主角技能清單</div>
    <div class="player-skills-list">${skillsHtml}</div>
  `;
  syncPlayerStatBadge();
}

export function openPlayerModal() {
  if ((typeof rt.isTransitioning !== 'undefined' && rt.isTransitioning) || gameState.mode !== 'OVERWORLD') return;
  if (typeof isCampfireModalOpen === 'function' && isCampfireModalOpen()) closeCampfireModal();
  if (typeof isFieldBagModalOpen === 'function' && isFieldBagModalOpen()) closeFieldBagModal(true);
  if (typeof isPetModalOpen === 'function' && isPetModalOpen()) closePetModal(true);
  if (typeof isPartyModalOpen === 'function' && isPartyModalOpen()) closePartyModal(true);
  if (typeof isVictoryModalOpen === 'function' && isVictoryModalOpen()) closeVictoryModal(true);
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  if (typeof owKeys !== 'undefined') owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  const el = document.getElementById('player-modal');
  if (el) el.classList.add('open');
  renderPlayerModal();
}

export function closePlayerModal(silent = false) {
  const el = document.getElementById('player-modal');
  const wasOpen = Boolean(el && el.classList.contains('open'));
  if (el) el.classList.remove('open');
  if (!silent && wasOpen && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
}
// 任務 3.4.1：五行寵物位（身上最多 5 隻）資料契約與出戰／休息控制邏輯
export const MAX_CARRIED_PETS = 5;
export const WUXING_PET_SLOTS = [
  { index: 0, key: 'metal', label: '金', icon: '🪙', color: '#ffd54f' },
  { index: 1, key: 'wood',  label: '木', icon: '🌿', color: '#81c784' },
  { index: 2, key: 'water', label: '水', icon: '💧', color: '#4fc3f7' },
  { index: 3, key: 'fire',  label: '火', icon: '🔥', color: '#ff8a65' },
  { index: 4, key: 'earth', label: '土', icon: '🪨', color: '#bcaaa4' }
];

export function canCarryMorePets() {
  const list = Array.isArray(gameState.capturedPets) ? gameState.capturedPets : [];
  return list.length < MAX_CARRIED_PETS;
}

export function getCarriedPetSlots() {
  const list = Array.isArray(gameState.capturedPets) ? gameState.capturedPets : [];
  const p1 = getPlayerUnit();
  const activeId = (p1 && p1.hasPet) ? (gameState.activePetId || p1.pet?.id || null) : null;
  return WUXING_PET_SLOTS.map((slot, idx) => {
    const pet = list[idx] || null;
    const isActive = Boolean(pet && activeId && pet.id === activeId);
    return { ...slot, pet, isActive };
  });
}

export function setPetRestMode() {
  const p1 = getPlayerUnit();
  if (!p1) return { ok: false, reason: 'no_player' };
  if (!p1.hasPet || !gameState.activePetId) {
    return { ok: true, state: 'resting', alreadyResting: true };
  }
  if (typeof syncActivePetToBag === 'function') syncActivePetToBag();
  const restedName = p1.pet?.name || '寵物';
  p1.hasPet = false;
  gameState.activePetId = null;
  if (p1.pet && p1.pet.mesh) {
    p1.pet.mesh.visible = false;
  }
  if (typeof renderPartyPanel === 'function') renderPartyPanel();
  if (typeof renderPetModal === 'function') renderPetModal();
  if (typeof showBanner === 'function') showBanner(`💤 【${restedName}】已設為休息，不參與下場戰鬥`);
  return { ok: true, state: 'resting', petName: restedName };
}

export function togglePetDeployState(petId) {
  const p1 = getPlayerUnit();
  const list = Array.isArray(gameState.capturedPets) ? gameState.capturedPets : [];
  const target = list.find((cp) => cp.id === petId);
  if (!p1 || !target) return { ok: false, reason: 'not_found' };

  const isCurrentlyActive = Boolean(p1.hasPet && gameState.activePetId === petId);
  if (isCurrentlyActive) {
    return setPetRestMode();
  }

  if (typeof switchPlayerPet === 'function') {
    switchPlayerPet(petId);
  } else {
    gameState.activePetId = target.id;
    p1.pet = JSON.parse(JSON.stringify(target));
    p1.hasPet = true;
  }
  if (typeof renderPetModal === 'function') renderPetModal();
  return { ok: true, state: 'active', petId: target.id, petName: target.name };
}
// 任務 3.4.2：五行寵物位面板開關、單點選擇與出戰／休息渲染

export function isPetModalOpen() {
  const el = document.getElementById('pet-modal');
  return Boolean(el && el.classList.contains('open'));
}

export function selectPetModalSlot(petId) {
  rt.selectedPetModalId = petId;
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  renderPetModal();
}

export function onClickTogglePetDeploy(petId) {
  rt.selectedPetModalId = petId;
  const res = togglePetDeployState(petId);
  if (res.ok && typeof soundFX !== 'undefined' && soundFX.play) {
    soundFX.play(res.state === 'active' ? 'boost' : 'ui');
  }
  return res;
}

export function formatPetCrystalText(crystal) {
  if (!crystal || typeof crystal !== 'object') return '無元素';
  const labels = { earth: '地', water: '水', fire: '火', wind: '風' };
  const parts = Object.entries(crystal)
    .filter(([, v]) => Number(v) > 0)
    .map(([k, v]) => `${labels[k] || k}${v}`);
  return parts.length ? parts.join(' · ') : '無元素';
}

export function renderPetModal() {
  const bodyEl = document.getElementById('pet-modal-body');
  const countEl = document.getElementById('pet-count-pill');
  if (!bodyEl) return;

  if (typeof syncActivePetToBag === 'function') syncActivePetToBag();
  const slots = getCarriedPetSlots();
  const occupied = slots.filter((s) => s.pet);
  if (countEl) {
    countEl.textContent = `${occupied.length} / ${MAX_CARRIED_PETS} 隻`;
  }

  if (!occupied.some((s) => s.pet.id === rt.selectedPetModalId)) {
    const activeSlot = occupied.find((s) => s.isActive);
    rt.selectedPetModalId = activeSlot ? activeSlot.pet.id : (occupied[0]?.pet?.id || null);
  }

  const slotsHtml = slots.map((slot) => {
    if (!slot.pet) {
      return `
        <button class="wuxing-slot-card empty" type="button" disabled>
          <div class="wuxing-elem-tag" style="color:${slot.color};"><span>${slot.icon} ${slot.label}位</span></div>
          <div class="wuxing-pet-name" style="color:#78909c;">空位</div>
          <span class="wuxing-status-pill rest">可收服</span>
        </button>
      `;
    }
    const isSel = slot.pet.id === rt.selectedPetModalId;
    const statusCls = slot.isActive ? 'active' : 'rest';
    const statusTxt = slot.isActive ? '⚔️ 出戰' : '💤 休息';
    return `
      <button class="wuxing-slot-card ${isSel ? 'selected' : ''}" type="button" data-action="selectPetModalSlot" data-arg="${slot.pet.id}">
        <div class="wuxing-elem-tag" style="color:${slot.color};">
          <span>${slot.icon} ${slot.label}位</span>
          <span style="color:#ffe082;">Lv.${slot.pet.lv || 1}</span>
        </div>
        <div class="wuxing-pet-name">${slot.pet.name}</div>
        <span class="wuxing-status-pill ${statusCls}">${statusTxt}</span>
      </button>
    `;
  }).join('');

  const selSlot = slots.find((s) => s.pet && s.pet.id === rt.selectedPetModalId) || null;
  let detailHtml = '<div class="pet-detail-panel" style="color:#90a4ae;font-size:12px;">目前身上尚未攜帶寵物，可在戰鬥中使用封印卡收服魔物。</div>';

  if (selSlot && selSlot.pet) {
    const pet = selSlot.pet;
    const isActive = selSlot.isActive;
    const expPct = Math.min(100, Math.round(((pet.exp || 0) / Math.max(1, pet.nextExp || 100)) * 100));
    const btnCls = isActive ? 'rest' : 'deploy';
    const btnTxt = isActive ? '💤 設為休息' : '⚔️ 派駐出戰';
    const skillsHtml = (pet.skills || []).map((sk) => `
      <div class="player-skill-chip">
        <strong style="color:#ffe082;">${sk.name}</strong>
        <span style="color:#80deea;float:right;">${sk.mp > 0 ? formatStatDisplay(sk.mp) + ' MP' : '0 MP'}</span>
        <div style="font-size:9.5px;color:#90a4ae;margin-top:2px;">${sk.desc || ''}</div>
      </div>
    `).join('');

    detailHtml = `
      <div class="pet-detail-panel">
        <div class="pet-detail-head">
          <div>
            <div style="font-size:14px;font-weight:900;color:#fff8e1;">
              ${selSlot.icon} ${pet.name} <span class="lv-badge">Lv.${pet.lv || 1}</span>
              <span class="wuxing-status-pill ${isActive ? 'active' : 'rest'}" style="margin-left:6px;display:inline-block;">${isActive ? '⚔️ 出戰中' : '💤 休息中'}</span>
            </div>
            <div style="font-size:10.5px;color:#b0bec5;margin-top:3px;">
              五行：${selSlot.label}位 ｜ 元素：${formatPetCrystalText(pet.crystal)} ｜ EXP ${pet.exp || 0}/${pet.nextExp || 100}
            </div>
          </div>
          <button class="pet-deploy-btn ${btnCls}" type="button" data-action="onClickTogglePetDeploy" data-arg="${pet.id}">${btnTxt}</button>
        </div>
        <div class="player-exp-track" style="margin-bottom:9px;"><div class="player-exp-fill" style="width:${expPct}%;"></div></div>
        <div class="pet-stat-pills">
          <div class="pet-stat-pill">❤️ 生命值<strong>${formatHpDisplay(pet.hp)} / ${formatStatDisplay(pet.maxHp)}</strong></div>
          <div class="pet-stat-pill">💧 魔力值<strong>${formatMpDisplay(pet.mp)} / ${formatStatDisplay(pet.maxMp)}</strong></div>
          <div class="pet-stat-pill">⚔️ 攻擊倍率<strong>${Math.round((pet.atkMult || 1) * 100)}%</strong></div>
          <div class="pet-stat-pill">⚡ 敏捷速度<strong>${formatStatDisplay(pet.agi || 9)}</strong></div>
          <div class="pet-stat-pill">💖 忠誠度<strong>${pet.loyalty ?? 100} / 100</strong></div>
          <div class="pet-stat-pill">💎 屬性分配<strong>${formatPetCrystalText(pet.crystal)}</strong></div>
        </div>
        <div style="font-size:11px;font-weight:800;color:#ffd54f;margin:4px 0 6px;">✨ 寵物技能</div>
        <div class="player-skills-list">${skillsHtml || '<div style="font-size:10.5px;color:#90a4ae;">無額外技能</div>'}</div>
      </div>
    `;
  }

  bodyEl.innerHTML = `<div class="wuxing-slot-grid">${slotsHtml}</div>${detailHtml}`;
}

export function openPetModal() {
  if ((typeof rt.isTransitioning !== 'undefined' && rt.isTransitioning) || gameState.mode !== 'OVERWORLD') return;
  if (typeof isCampfireModalOpen === 'function' && isCampfireModalOpen()) closeCampfireModal();
  if (typeof isFieldBagModalOpen === 'function' && isFieldBagModalOpen()) closeFieldBagModal(true);
  if (typeof isPlayerModalOpen === 'function' && isPlayerModalOpen()) closePlayerModal(true);
  if (typeof isPartyModalOpen === 'function' && isPartyModalOpen()) closePartyModal(true);
  if (typeof isVictoryModalOpen === 'function' && isVictoryModalOpen()) closeVictoryModal(true);
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  if (typeof owKeys !== 'undefined') owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  const el = document.getElementById('pet-modal');
  if (el) el.classList.add('open');
  renderPetModal();
}

export function closePetModal(silent = false) {
  const el = document.getElementById('pet-modal');
  const wasOpen = Boolean(el && el.classList.contains('open'));
  if (el) el.classList.remove('open');
  if (!silent && wasOpen && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
}
// 任務 3.5.1：紙娃娃裝備穿脫與背包道具捨棄引擎（差量套算，零漂移）
export const PAPERDOLL_SLOTS = [
  { key: 'head', label: '頭盔', icon: '🪖' },
  { key: 'weapon', label: '武器', icon: '⚔️' },
  { key: 'armor', label: '鎧甲', icon: '🛡️' },
  { key: 'accessory', label: '飾品', icon: '🧿' }
];

export function getEquipmentCatalogItem(equipId) {
  if (!equipId) return null;
  return GAME_DATA?.equipment?.catalog?.[equipId] || null;
}

export function computeTotalEquipmentBonus(equippedMap = gameState.equipment) {
  const { statBonus } = collectEquipmentModifiers(equippedMap, GAME_DATA.equipment?.catalog);
  return {
    maxHp: statBonus.maxHp,
    maxMp: statBonus.maxMp,
    atkMult: Number(statBonus.atkMult.toFixed(2)),
    agi: statBonus.agi,
    atk: statBonus.atk,
    def: statBonus.def,
    mnd: statBonus.mnd,
    rec: statBonus.rec
  };
}

export function syncPlayerEquipmentStats(targetUnit) {
  const player = targetUnit || getPlayerUnit();
  if (!player) return null;
  const next = computeTotalEquipmentBonus(gameState.equipment);
  applyDerivedStatsToUnit(player, { preserveDelta: true, equippedMap: gameState.equipment });
  gameState.appliedEquipBonus = { ...next };
  if (typeof renderPartyPanel === 'function') renderPartyPanel();
  if (typeof renderPlayerModal === 'function') renderPlayerModal();
  return next;
}

export function equipItem(equipId) {
  const item = getEquipmentCatalogItem(equipId);
  if (!item) return { ok: false, reason: 'invalid_item' };
  if (!Array.isArray(gameState.equipBag)) gameState.equipBag = [];
  const bagIdx = gameState.equipBag.indexOf(equipId);
  if (bagIdx === -1) return { ok: false, reason: 'not_in_bag' };

  if (!gameState.equipment) gameState.equipment = { head: null, weapon: null, armor: null, accessory: null };
  const prevEquipId = gameState.equipment[item.slot] || null;
  gameState.equipBag.splice(bagIdx, 1);
  if (prevEquipId) {
    gameState.equipBag.push(prevEquipId);
  }
  gameState.equipment[item.slot] = equipId;

  const totalBonus = syncPlayerEquipmentStats();
  if (typeof renderFieldBagModal === 'function') renderFieldBagModal();
  if (typeof showBanner === 'function') showBanner(`🛡️ 已裝備【${item.name}】（${PAPERDOLL_SLOTS.find(s => s.key === item.slot)?.label || item.slot}）`);
  return { ok: true, equipped: equipId, swappedOut: prevEquipId, slot: item.slot, totalBonus };
}

export function unequipSlot(slotKey) {
  if (!PAPERDOLL_SLOTS.some((s) => s.key === slotKey)) return { ok: false, reason: 'invalid_slot' };
  const curId = gameState.equipment?.[slotKey] || null;
  if (!curId) return { ok: false, reason: 'slot_empty' };

  const item = getEquipmentCatalogItem(curId);
  if (!Array.isArray(gameState.equipBag)) gameState.equipBag = [];
  gameState.equipBag.push(curId);
  gameState.equipment[slotKey] = null;

  const totalBonus = syncPlayerEquipmentStats();
  if (typeof renderFieldBagModal === 'function') renderFieldBagModal();
  if (typeof showBanner === 'function') showBanner(`📦 已卸下【${item?.name || curId}】並放回背包`);
  return { ok: true, unequipped: curId, slot: slotKey, totalBonus };
}

export function discardBagItem(kind, itemId) {
  if (kind === 'consumable') {
    const curQty = Number(gameState.inventory?.[itemId] || 0);
    if (curQty <= 0) return { ok: false, reason: 'empty_qty' };
    gameState.inventory[itemId] = curQty - 1;
    if (typeof renderFieldBagModal === 'function') renderFieldBagModal();
    if (typeof showBanner === 'function') showBanner(`🗑️ 已捨棄 1 個消耗品（剩餘 ${gameState.inventory[itemId]}）`);
    return { ok: true, kind, itemId, remaining: gameState.inventory[itemId] };
  }
  if (kind === 'equipment') {
    if (!Array.isArray(gameState.equipBag)) return { ok: false, reason: 'not_in_bag' };
    const idx = gameState.equipBag.indexOf(itemId);
    if (idx === -1) return { ok: false, reason: 'not_in_bag' };
    const item = getEquipmentCatalogItem(itemId);
    gameState.equipBag.splice(idx, 1);
    if (typeof renderFieldBagModal === 'function') renderFieldBagModal();
    if (typeof showBanner === 'function') showBanner(`🗑️ 已捨棄裝備【${item?.name || itemId}】`);
    return { ok: true, kind, itemId, remainingBagCount: gameState.equipBag.length };
  }
  return { ok: false, reason: 'invalid_kind' };
}
// 任務 3.6.1：隊伍顯示三態（隱藏／簡易／詳細）＋旅伴／真人切換與單人解散引擎
export const OW_PARTY_VIEWS = ['hidden', 'simple', 'detail'];
export const OW_PARTY_VIEW_LABELS = { hidden: '隱藏', simple: '簡易', detail: '詳細' };

export function setOverworldPartyView(mode) {
  if (!OW_PARTY_VIEWS.includes(mode)) return { ok: false, mode };
  if (!gameState.ui) {
    gameState.ui = { mapMode: 'simple', partyView: 'hidden', devToolsVisible: false, activeMenuTab: null };
  }
  gameState.ui.partyView = mode;
  applyOverworldUIPrefs();
  if (typeof renderPartyModal === 'function') renderPartyModal();
  return { ok: true, mode, label: OW_PARTY_VIEW_LABELS[mode] };
}

export function getActivePartyMembers() {
  if (typeof rt.partyState === 'undefined' || !Array.isArray(rt.partyState)) return [];
  return rt.partyState.filter((p) => p && p.inParty !== false);
}

export function syncPartyPresence() {
  const activeIds = new Set(getActivePartyMembers().map((p) => p.id));
  activeIds.add('p1');

  if (typeof rt.owPartyMembers !== 'undefined' && Array.isArray(rt.owPartyMembers)) {
    rt.owPartyMembers.forEach((m) => {
      if (m && m.mesh) m.mesh.visible = activeIds.has(m.id);
    });
  }
  if (typeof rt.partyState !== 'undefined' && Array.isArray(rt.partyState)) {
    rt.partyState.forEach((p) => {
      const present = activeIds.has(p.id);
      if (p.mesh) p.mesh.visible = present && p.hp > 0;
      if (p.pet && p.pet.mesh) p.pet.mesh.visible = present && p.hasPet && p.pet.hp > 0;
    });
  }
  if (typeof renderPartyPanel === 'function') renderPartyPanel();
  if (typeof renderPartyModal === 'function') renderPartyModal();
}

export function removePartyMember(memberId) {
  if (!memberId || memberId === 'p1') return { ok: false, reason: 'leader_protected' };
  const member = (typeof rt.partyState !== 'undefined' && Array.isArray(rt.partyState))
    ? rt.partyState.find((p) => p.id === memberId)
    : null;
  if (!member) return { ok: false, reason: 'not_found' };
  if (member.inParty === false) return { ok: false, reason: 'already_out' };

  member.inParty = false;
  syncPartyPresence();
  if (typeof showBanner === 'function') showBanner(`👋 【${member.name}】已脫離隊伍（目前隊伍 ${getActivePartyMembers().length} 人）`);
  return { ok: true, removedId: memberId, activeCount: getActivePartyMembers().length };
}

export function disbandParty() {
  if (typeof rt.partyState === 'undefined' || !Array.isArray(rt.partyState)) return { ok: false, reason: 'no_party' };
  let removed = 0;
  rt.partyState.forEach((p) => {
    if (p && p.id !== 'p1' && p.inParty !== false) {
      p.inParty = false;
      removed++;
    }
  });
  syncPartyPresence();
  if (typeof showBanner === 'function') {
    showBanner(removed > 0 ? '🚶 已解散隊伍，切換為單人探索模式！' : '🚶 目前已是單人隊伍狀態');
  }
  return { ok: true, removedCount: removed, activeCount: getActivePartyMembers().length };
}

export function recruitCompanion(memberId) {
  if (!memberId || memberId === 'p1') return { ok: false, reason: 'invalid_member' };
  const member = (typeof rt.partyState !== 'undefined' && Array.isArray(rt.partyState))
    ? rt.partyState.find((p) => p.id === memberId)
    : null;
  if (!member) return { ok: false, reason: 'not_found' };
  if (member.inParty !== false) return { ok: false, reason: 'already_in_party' };
  if (getActivePartyMembers().length >= 4) return { ok: false, reason: 'party_full' };

  member.inParty = true;
  syncPartyPresence();
  if (typeof showBanner === 'function') showBanner(`🤝 【${member.name}】已重新加入隊伍！（目前 ${getActivePartyMembers().length} 人）`);
  return { ok: true, recruitedId: memberId, activeCount: getActivePartyMembers().length };
}

export function setPartyMemberType(memberId, type) {
  if (type !== 'ai' && type !== 'human') return { ok: false, reason: 'invalid_type' };
  if (memberId === 'p1') return { ok: false, reason: 'leader_fixed_human' };
  const member = (typeof rt.partyState !== 'undefined' && Array.isArray(rt.partyState))
    ? rt.partyState.find((p) => p.id === memberId)
    : null;
  if (!member) return { ok: false, reason: 'not_found' };
  member.memberType = type;
  if (typeof renderPartyModal === 'function') renderPartyModal();
  return { ok: true, memberId, memberType: type };
}
// 任務 3.6.2：半透明隊伍與旅伴管理主面板互動


export function isPartyModalOpen() {
  const el = document.getElementById('party-modal');
  return Boolean(el && el.classList.contains('open'));
}

export function onClickSetPartyView(mode) {
  rt.pendingDisbandConfirm = false;
  const res = setOverworldPartyView(mode);
  if (res.ok && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  return res;
}

export function onClickRemovePartyMember(memberId) {
  rt.pendingDisbandConfirm = false;
  const res = removePartyMember(memberId);
  if (res.ok && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  return res;
}

export function onClickRecruitCompanion(memberId) {
  rt.pendingDisbandConfirm = false;
  const res = recruitCompanion(memberId);
  if (res.ok && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('boost');
  return res;
}

export function onClickToggleMemberType(memberId) {
  rt.pendingDisbandConfirm = false;
  const member = (typeof rt.partyState !== 'undefined' && Array.isArray(rt.partyState))
    ? rt.partyState.find((p) => p.id === memberId)
    : null;
  if (!member || memberId === 'p1') return { ok: false };
  const nextType = member.memberType === 'human' ? 'ai' : 'human';
  const res = setPartyMemberType(memberId, nextType);
  if (res.ok && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  return res;
}

export function onClickDisbandParty() {
  if (getActivePartyMembers().length <= 1) return { ok: false, reason: 'already_solo' };
  if (!rt.pendingDisbandConfirm) {
    rt.pendingDisbandConfirm = true;
    if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
    renderPartyModal();
    return { ok: false, pendingConfirm: true };
  }
  rt.pendingDisbandConfirm = false;
  const res = disbandParty();
  if (res.ok && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  return res;
}

export function renderPartyModal() {
  const bodyEl = document.getElementById('party-modal-body');
  const countEl = document.getElementById('party-count-pill');
  if (!bodyEl) return;

  const active = getActivePartyMembers();
  const standby = (typeof rt.partyState !== 'undefined' && Array.isArray(rt.partyState))
    ? rt.partyState.filter((p) => p && p.inParty === false)
    : [];
  const curView = gameState.ui?.partyView || 'hidden';
  if (countEl) {
    countEl.textContent = active.length === 1 ? '1 / 4 人（單人）' : `${active.length} / 4 人`;
  }

  const segHTML = `
    <div style="font-size:11px;font-weight:800;color:#ffe082;margin-bottom:5px;">🖥️ 大地圖隊伍資訊顯示模式</div>
    <div class="party-view-seg" role="group" aria-label="隊伍顯示模式">
      <button type="button" class="party-view-btn ${curView === 'hidden' ? 'active' : ''}" data-action="onClickSetPartyView" data-arg="hidden">🙈 隱藏</button>
      <button type="button" class="party-view-btn ${curView === 'simple' ? 'active' : ''}" data-action="onClickSetPartyView" data-arg="simple">📋 顯示（簡易）</button>
      <button type="button" class="party-view-btn ${curView === 'detail' ? 'active' : ''}" data-action="onClickSetPartyView" data-arg="detail">📑 顯示（詳細）</button>
    </div>
  `;

  const slotCards = [];
  for (let i = 0; i < 4; i++) {
    const m = active[i];
    if (!m) {
      slotCards.push(`
        <div class="party-member-card empty-slot">
          <div>➕ 空席位（第 ${i + 1} 位）</div>
          <div style="font-size:9.5px;color:#78909c;">可由下方邀請 AI 旅伴或留作真人連線位</div>
        </div>
      `);
      continue;
    }
    const isLeader = m.id === 'p1';
    const mType = isLeader ? 'human' : (m.memberType || 'ai');
    const typeLabel = mType === 'human' ? '🧑 真人' : '🤖 旅伴(AI)';
    const hpPct = Math.max(0, Math.min(100, Math.round((m.hp / Math.max(1, m.maxHp)) * 100)));
    const mpPct = Math.max(0, Math.min(100, Math.round((m.mp / Math.max(1, m.maxMp)) * 100)));
    const lbStage = m.limitBreak ? `突破 ${m.limitBreak.stage}/${m.limitBreak.maxStage}` : '';
    const affLv = m.affinity ? `親密 Lv.${m.affinity.lv}` : '';

    const actionsHTML = isLeader
      ? `<span style="font-size:10px;color:#ffd54f;">👑 玩家（主控）</span>`
      : `
        <button type="button" class="mini-action-btn gold" data-action="openCompanionDetail" data-arg="${m.id}">🔍 旅伴詳情</button>
        <button type="button" class="mini-action-btn" data-action="onClickToggleMemberType" data-arg="${m.id}">${mType === 'ai' ? '切真人位' : '切AI旅伴'}</button>
        <button type="button" class="mini-action-btn danger" data-action="onClickRemovePartyMember" data-arg="${m.id}">脫離</button>
      `;

    slotCards.push(`
      <div class="party-member-card ${isLeader ? 'leader' : ''}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <div style="font-size:12px;font-weight:900;color:#fff8e1;">${m.name} <span class="lv-badge">Lv.${m.lv || 1}</span></div>
          <span class="member-type-pill ${mType}">${typeLabel}</span>
        </div>
        <div class="stat-line"><span class="stat-label">HP</span><span class="hp-val">${formatHpDisplay(m.hp)}/${formatStatDisplay(m.maxHp)}</span></div>
        <div class="bar-bg"><div class="hp-fill" style="width:${hpPct}%"></div></div>
        <div class="stat-line"><span class="stat-label">MP</span><span class="mp-val">${formatMpDisplay(m.mp)}/${formatStatDisplay(m.maxMp)}</span></div>
        <div class="bar-bg"><div class="mp-fill" style="width:${mpPct}%"></div></div>
        ${!isLeader ? `<div style="font-size:9.5px;color:#b0bec5;">✨ ${lbStage} · 💖 ${affLv} · 🐾 ${m.pet ? m.pet.name : '無寵物'}</div>` : ''}
        <div class="party-card-actions">${actionsHTML}</div>
      </div>
    `);
  }

  const standbyHTML = standby.length > 0 ? `
    <div class="party-standby-bar">
      <div style="font-size:11px;font-weight:800;color:#80deea;">⛺ 待機旅伴名冊（單點重新邀請歸隊）</div>
      <div class="party-standby-list">
        ${standby.map((s) => `
          <button type="button" class="mini-action-btn green" data-action="onClickRecruitCompanion" data-arg="${s.id}">🤝 邀請 ${s.name} (Lv.${s.lv || 1})</button>
        `).join('')}
      </div>
    </div>
  ` : '';

  const disbandDisabled = active.length <= 1 ? 'disabled' : '';
  const disbandLabel = active.length <= 1 ? '🚶 目前為單人模式' : (rt.pendingDisbandConfirm ? '⚠️ 再點確認解散（變單人）' : '🚪 解散隊伍（變成單人）');

  bodyEl.innerHTML = `
    ${segHTML}
    <div class="party-roster-grid">${slotCards.join('')}</div>
    ${standbyHTML}
    <div style="display:flex;justify-content:flex-end;margin-top:8px;">
      <button type="button" class="mini-action-btn danger" ${disbandDisabled} data-action="onClickDisbandParty">${disbandLabel}</button>
    </div>
  `;
}

export function openPartyModal() {
  if ((typeof rt.isTransitioning !== 'undefined' && rt.isTransitioning) || gameState.mode !== 'OVERWORLD') return;
  if (typeof isCampfireModalOpen === 'function' && isCampfireModalOpen()) closeCampfireModal();
  if (typeof isFieldBagModalOpen === 'function' && isFieldBagModalOpen()) closeFieldBagModal(true);
  if (typeof isPlayerModalOpen === 'function' && isPlayerModalOpen()) closePlayerModal(true);
  if (typeof isPetModalOpen === 'function' && isPetModalOpen()) closePetModal(true);
  if (typeof isVictoryModalOpen === 'function' && isVictoryModalOpen()) closeVictoryModal(true);
  if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) closeSettingsModal(true);
  rt.pendingDisbandConfirm = false;
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  if (typeof owKeys !== 'undefined') owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  const el = document.getElementById('party-modal');
  if (el) el.classList.add('open');
  renderPartyModal();
}

export function closePartyModal(silent = false) {
  rt.pendingDisbandConfirm = false;
  if (typeof closeCompanionDetail === 'function') closeCompanionDetail(true);
  const el = document.getElementById('party-modal');
  const wasOpen = Boolean(el && el.classList.contains('open'));
  if (el) el.classList.remove('open');
  if (!silent && wasOpen && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
}
// 任務 3.6.3：旅伴單點詳情浮窗（技能／能力值／限界突破／親密度＋旅伴寵物）


export function isCompanionDetailOpen() {
  const bd = document.getElementById('companion-detail-backdrop');
  return Boolean(bd && bd.classList.contains('open'));
}

export function openCompanionDetail(memberId, tab = 'stats') {
  const member = (typeof rt.partyState !== 'undefined' && Array.isArray(rt.partyState))
    ? rt.partyState.find((p) => p.id === memberId)
    : null;
  if (!member) return { ok: false, reason: 'not_found' };
  rt.companionDetailState = { memberId, tab };
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  renderCompanionDetail();
  return { ok: true, memberId, tab };
}

export function switchCompanionDetailTab(tab) {
  if (!rt.companionDetailState) return;
  if (!['stats', 'skills', 'growth', 'pet'].includes(tab)) return;
  rt.companionDetailState.tab = tab;
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  renderCompanionDetail();
}

export function closeCompanionDetail(silent = false) {
  rt.companionDetailState = null;
  const bd = document.getElementById('companion-detail-backdrop');
  if (bd) bd.classList.remove('open');
  if (!silent && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
}

export function renderCompanionDetail() {
  const bd = document.getElementById('companion-detail-backdrop');
  const box = document.getElementById('companion-detail-popover');
  if (!bd || !box) return;
  if (!rt.companionDetailState) {
    bd.classList.remove('open');
    return;
  }

  const m = (typeof rt.partyState !== 'undefined' && Array.isArray(rt.partyState))
    ? rt.partyState.find((p) => p.id === rt.companionDetailState.memberId)
    : null;
  if (!m) { closeCompanionDetail(true); return; }

  const tab = rt.companionDetailState.tab || 'stats';
  const mType = m.memberType || (m.isAI ? 'ai' : 'human');
  const crystalName = (typeof CRYSTAL_MAP !== 'undefined' && CRYSTAL_MAP[m.crystalId]?.name)
    ? CRYSTAL_MAP[m.crystalId].name
    : (m.crystalId || '標準水晶');

  let contentHTML = '';
  if (tab === 'stats') {
    const expPct = Math.min(100, Math.round(((m.exp || 0) / Math.max(1, m.nextExp || 100)) * 100));
    contentHTML = `
      <div style="font-size:10.5px;color:#b0bec5;margin-bottom:5px;">
        💎 水晶：${crystalName} ｜ 戰術：${m.aiTag || '標準'} ｜ EXP ${m.exp || 0}/${m.nextExp || 100}
      </div>
      <div class="player-exp-track" style="margin-bottom:9px;"><div class="player-exp-fill" style="width:${expPct}%;"></div></div>
      <div class="pet-stat-pills">
        <div class="pet-stat-pill">❤️ 生命值<strong>${formatHpDisplay(m.hp)} / ${formatStatDisplay(m.maxHp)}</strong></div>
        <div class="pet-stat-pill">💧 魔力值<strong>${formatMpDisplay(m.mp)} / ${formatStatDisplay(m.maxMp)}</strong></div>
        <div class="pet-stat-pill">⚔️ 攻擊倍率<strong>${Math.round((m.atkMult || 1) * 100)}%</strong></div>
        <div class="pet-stat-pill">⚡ 敏捷速度<strong>${formatStatDisplay(m.agi || 9)}</strong></div>
        <div class="pet-stat-pill">🔥 初始 BP<strong>${m.bp ?? 1}</strong></div>
        <div class="pet-stat-pill">🎭 席位身分<strong>${mType === 'human' ? '真人預留' : 'AI 旅伴'}</strong></div>
      </div>
    `;
  } else if (tab === 'skills') {
    const skills = Array.isArray(m.skills) ? m.skills : [];
    contentHTML = `
      <div class="player-skills-list" style="grid-template-columns:1fr;">
        ${skills.map((sk) => `
          <div class="player-skill-chip">
            <strong style="color:#ffe082;">${sk.name}</strong>
            <span style="color:#80deea;float:right;">${sk.mp > 0 ? formatStatDisplay(sk.mp) + ' MP' : '0 MP'}</span>
            <div style="font-size:10px;color:#b0bec5;margin-top:2px;">${sk.desc || ''}</div>
          </div>
        `).join('') || '<div style="font-size:11px;color:#90a4ae;">無主動技能</div>'}
      </div>
    `;
  } else if (tab === 'growth') {
    const lb = m.limitBreak || { stage: 0, maxStage: 5, bonusText: '全屬性強化' };
    const stars = '★'.repeat(lb.stage) + '☆'.repeat(Math.max(0, (lb.maxStage || 5) - lb.stage));
    const aff = m.affinity || { lv: 1, exp: 0, nextExp: 100, maxLv: 10, title: '同行旅伴' };
    const affPct = Math.min(100, Math.round(((aff.exp || 0) / Math.max(1, aff.nextExp || 100)) * 100));
    contentHTML = `
      <div class="comp-growth-box">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:12px;color:#ffe082;">🌟 限界突破</strong>
          <span class="lv-badge">${lb.stage} / ${lb.maxStage || 5} 階</span>
        </div>
        <div class="comp-stars">${stars}</div>
        <div style="font-size:10.5px;color:#b9f6ca;">目前突破效果：${lb.bonusText || '全屬性微幅強化'}</div>
      </div>
      <div class="comp-growth-box" style="margin-bottom:0;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:12px;color:#f48fb1;">💖 旅伴親密度</strong>
          <span class="lv-badge">Lv.${aff.lv} / ${aff.maxLv || 10} · ${aff.title || '同行旅伴'}</span>
        </div>
        <div style="font-size:10px;color:#cfd8dc;margin-top:5px;">好感進度：${aff.exp || 0} / ${aff.nextExp || 100}</div>
        <div class="player-exp-track"><div class="player-exp-fill" style="width:${affPct}%;background:linear-gradient(90deg,#f06292,#ffd54f);"></div></div>
      </div>
    `;
  } else if (tab === 'pet') {
    const pet = m.pet;
    if (!pet) {
      contentHTML = `<div style="font-size:11.5px;color:#90a4ae;padding:12px 0;">此旅伴目前沒有專屬寵物。</div>`;
    } else {
      const petCrystal = typeof formatPetCrystalText === 'function' ? formatPetCrystalText(pet.crystal) : '無元素';
      const petSkills = (pet.skills || []).map((sk) => `
        <div class="player-skill-chip">
          <strong style="color:#ffe082;">${sk.name}</strong>
          <span style="color:#80deea;float:right;">${sk.mp > 0 ? formatStatDisplay(sk.mp) + ' MP' : '0 MP'}</span>
          <div style="font-size:9.5px;color:#90a4ae;margin-top:2px;">${sk.desc || ''}</div>
        </div>
      `).join('');
      contentHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;">
          <div style="font-size:13px;font-weight:900;color:#fff8e1;">🐾 ${pet.name} <span class="lv-badge">Lv.${pet.lv || 1}</span></div>
          <span class="wuxing-status-pill ${m.hasPet ? 'active' : 'rest'}">${m.hasPet ? '⚔️ 隨行出戰' : '💤 待機中'}</span>
        </div>
        <div class="pet-stat-pills">
          <div class="pet-stat-pill">❤️ 生命值<strong>${formatHpDisplay(pet.hp)} / ${formatStatDisplay(pet.maxHp)}</strong></div>
          <div class="pet-stat-pill">💧 魔力值<strong>${formatMpDisplay(pet.mp)} / ${formatStatDisplay(pet.maxMp)}</strong></div>
          <div class="pet-stat-pill">⚔️ 攻擊倍率<strong>${Math.round((pet.atkMult || 1) * 100)}%</strong></div>
          <div class="pet-stat-pill">⚡ 敏捷速度<strong>${formatStatDisplay(pet.agi || 9)}</strong></div>
          <div class="pet-stat-pill">💖 忠誠度<strong>${pet.loyalty ?? 100}/100</strong></div>
          <div class="pet-stat-pill">💎 元素比例<strong>${petCrystal}</strong></div>
        </div>
        <div style="font-size:10.5px;font-weight:800;color:#ffd54f;margin:4px 0 5px;">✨ 旅伴寵物技能</div>
        <div class="player-skills-list" style="grid-template-columns:1fr;">${petSkills || '<div style="font-size:10px;color:#90a4ae;">無額外技能</div>'}</div>
      `;
    }
  }

  box.innerHTML = `
    <div class="bag-popover-head">
      <div style="font-size:13.5px;font-weight:900;color:#fff8e1;">
        ${m.name} <span class="lv-badge">Lv.${m.lv || 1}</span>
      </div>
      <button type="button" class="close-btn" data-action="closeCompanionDetail">✕</button>
    </div>
    <div class="comp-detail-tabs">
      <button type="button" class="comp-tab-btn ${tab === 'stats' ? 'active' : ''}" data-action="switchCompanionDetailTab" data-arg="stats">📊 能力值</button>
      <button type="button" class="comp-tab-btn ${tab === 'skills' ? 'active' : ''}" data-action="switchCompanionDetailTab" data-arg="skills">✨ 技能</button>
      <button type="button" class="comp-tab-btn ${tab === 'growth' ? 'active' : ''}" data-action="switchCompanionDetailTab" data-arg="growth">🌟 突破/親密</button>
      <button type="button" class="comp-tab-btn ${tab === 'pet' ? 'active' : ''}" data-action="switchCompanionDetailTab" data-arg="pet">🐾 旅伴寵物</button>
    </div>
    <div>${contentHTML}</div>
  `;
  bd.classList.add('open');
}
// 任務 3.7.1：圖鑑 4 分頁（BOSS / 怪物 / NPC / 旅伴）資料查詢層
// 【圖鑑同步規範（強制）】圖鑑四類分頁全程由 GAME_DATA 動態讀取；新增 NPC／旅伴／寵物／敵人／Boss 時只需更新 GAME_DATA 即自動入圖鑑。
export const CODEX_TABS = [
  { key: 'companion', label: '旅伴' },
  { key: 'npc', label: 'NPC' },
  { key: 'monster', label: '敵人' },
  { key: 'boss', label: 'BOSS' }
];

export function switchCodexTab(tab) {
  if (!CODEX_TABS.some((t) => t.key === tab)) return;
  rt.activeCodexTab = tab;
  if (typeof renderBestiaryModal === 'function') renderBestiaryModal();
}

export function getCodexEntriesByTab(tab) {
  if (tab === 'boss') {
    const list = typeof BESTIARY_CATALOG !== 'undefined' ? BESTIARY_CATALOG : (GAME_DATA?.bestiary || []);
    return list.filter((m) => !m.catchable);
  }
  if (tab === 'monster') {
    const list = typeof BESTIARY_CATALOG !== 'undefined' ? BESTIARY_CATALOG : (GAME_DATA?.bestiary || []);
    return list.filter((m) => Boolean(m.catchable));
  }
  if (tab === 'npc') {
    const result = [];
    const seenIds = new Set();
    const cleanMapName = (name) => String(name || '').replace(/（\d+×\d+）/g, '').trim();

    // 1. 先收錄 GAME_DATA.codexNpcs（營火／傳送門常駐 NPC）
    if (Array.isArray(GAME_DATA?.codexNpcs)) {
      GAME_DATA.codexNpcs.forEach((npc) => {
        if (!npc || !npc.id || seenIds.has(npc.id)) return;
        seenIds.add(npc.id);
        result.push({
          ...npc,
          location: npc.location || '荒漠前哨營地',
          role: npc.role || '在地居民',
          desc: npc.codexDesc || npc.desc || ''
        });
      });
    }

    // 2. 自動掃描所有 GAME_DATA.maps.definitions[*].npcs（沙風村、各處店舖、王都及未來所有新地圖 NPC）
    const mapDefs = GAME_DATA?.maps?.definitions || {};
    Object.values(mapDefs).forEach((mDef) => {
      if (!mDef || !Array.isArray(mDef.npcs)) return;
      const locLabel = cleanMapName(mDef.name) || mDef.id;
      mDef.npcs.forEach((npc) => {
        if (!npc || !npc.id || seenIds.has(npc.id)) return;
        seenIds.add(npc.id);
        const firstLine = (Array.isArray(npc.dialog) && npc.dialog[0]) ? String(npc.dialog[0]) : '';
        result.push({
          id: npc.id,
          name: npc.name || npc.id,
          role: npc.role || (npc.interactionType === 'shop' ? '道具店舖' : (mDef.mode === 'interior' ? '室內居民' : '城鎮居民')),
          location: npc.location || locLabel,
          desc: npc.codexDesc || npc.desc || firstLine || '駐守於此地的旅途見證者。',
          spriteType: npc.spriteType || null,
          palette: npc.palette || null,
          spriteId: npc.spriteId || null,
          services: npc.services || (npc.interactionType === 'shop' ? ['販售道具與封印卡'] : [])
        });
      });
    });
    return result;
  }
  if (tab === 'companion') {
    const source = (typeof rt.partyState !== 'undefined' && Array.isArray(rt.partyState) && rt.partyState.length > 0)
      ? rt.partyState
      : (GAME_DATA?.party || []);
    const templateMap = {};
    (GAME_DATA?.party || []).forEach((tp) => { if (tp && tp.id) templateMap[tp.id] = tp; });
    const jobsMap = GAME_DATA?.jobs || {};
    const entries = [];

    // 玩家＋全部旅伴
    source.forEach((p) => {
      if (!p) return;
      const tpl = templateMap[p.id] || {};
      const jobDef = jobsMap[p.jobId] || jobsMap[tpl.jobId] || null;
      const jobName = jobDef?.name || p.role || (p.isAI ? 'AI 旅伴' : '旅人');
      entries.push({
        id: p.id,
        spriteId: p.id,
        entryKind: p.isAI ? 'companion' : 'player',
        name: p.name,
        lv: p.lv || 1,
        inParty: p.inParty !== false,
        jobName,
        roleTag: p.isAI ? 'AI 旅伴' : '玩家主角',
        desc: p.codexDesc || tpl.codexDesc || jobDef?.desc || '與你並肩作戰的冒險夥伴。',
        skills: Array.isArray(p.skills) ? p.skills : (tpl.skills || []),
        petName: p.pet ? p.pet.name : ''
      });
    });

    // 全部同行寵物（由隊伍與預設模板自動讀取）
    const seenPetIds = new Set();
    source.forEach((p) => {
      const tpl = templateMap[p?.id] || {};
      const pet = p?.pet || tpl.pet;
      if (!pet || !pet.id || seenPetIds.has(pet.id)) return;
      seenPetIds.add(pet.id);
      const tplPet = tpl.pet || {};
      entries.push({
        id: pet.id,
        spriteId: pet.sourceUnitId || pet.id,
        entryKind: 'pet',
        name: pet.name,
        lv: pet.lv || 1,
        inParty: p.inParty !== false && p.hasPet !== false,
        jobName: '同行寵物',
        roleTag: `${p.name} 的夥伴`,
        desc: pet.codexDesc || tplPet.codexDesc || '忠誠跟隨旅伴作戰的魔物夥伴。',
        skills: Array.isArray(pet.skills) ? pet.skills : (tplPet.skills || [])
      });
    });

    return entries;
  }
  return [];
}
// 任務 3.8.1：設定狀態層與音效／畫面特效開關引擎
export function ensureGameSettings() {
  if (!gameState.settings || typeof gameState.settings !== 'object') {
    gameState.settings = { soundEnabled: true, vfxEnabled: true };
  }
  if (typeof gameState.settings.soundEnabled !== 'boolean') gameState.settings.soundEnabled = true;
  if (typeof gameState.settings.vfxEnabled !== 'boolean') gameState.settings.vfxEnabled = true;
  if (typeof gameState.settings.battleCameraEnabled !== 'boolean') gameState.settings.battleCameraEnabled = true;
  if (typeof gameState.settings.reducedMotion !== 'boolean') gameState.settings.reducedMotion = false;
  return gameState.settings;
}

export function getGameSettings() {
  const s = ensureGameSettings();
  return { soundEnabled: s.soundEnabled, vfxEnabled: s.vfxEnabled };
}

export function setSoundEnabled(enabled) {
  const s = ensureGameSettings();
  const next = Boolean(enabled);
  s.soundEnabled = next;
  if (typeof soundFX !== 'undefined' && soundFX) {
    soundFX.enabled = next;
    try {
      if (!next && soundFX.ctx && soundFX.ctx.state === 'running' && soundFX.ctx.suspend) {
        soundFX.ctx.suspend().catch(() => {});
      } else if (next && soundFX.ctx && soundFX.ctx.state === 'suspended' && soundFX.ctx.resume) {
        soundFX.ctx.resume().catch(() => {});
      }
    } catch (e) {}
  }
  if (typeof renderSettingsModal === 'function') renderSettingsModal();
  return { ok: true, soundEnabled: next };
}

export function toggleSoundEnabled() {
  return setSoundEnabled(!ensureGameSettings().soundEnabled);
}

export function setVfxEnabled(enabled) {
  const s = ensureGameSettings();
  const next = Boolean(enabled);
  s.vfxEnabled = next;
  if (typeof rt.vfxEngine !== 'undefined' && rt.vfxEngine) {
    rt.vfxEngine.enabled = next;
  }
  if (!next) {
    if (typeof rt.camShakeTime !== 'undefined') rt.camShakeTime = 0;
    if (typeof rt.camShakeIntensity !== 'undefined') rt.camShakeIntensity = 0;
    if (typeof rt.targetLightScale !== 'undefined') rt.targetLightScale = 1.0;
    const vig = typeof document !== 'undefined' ? document.getElementById('vignette-overlay') : null;
    if (vig && vig.classList) vig.classList.remove('dark-cast');
  }
  if (typeof renderSettingsModal === 'function') renderSettingsModal();
  return { ok: true, vfxEnabled: next };
}

export function toggleVfxEnabled() {
  return setVfxEnabled(!ensureGameSettings().vfxEnabled);
}
// 任務 3.8.2：設定彈窗（一般設定 / GM 系統，分類分頁不使用 emoji）
export const SETTINGS_TABS = [
  { key: 'general', label: '一般設定' },
  { key: 'gm', label: 'GM 系統' }
];


export function isSettingsModalOpen() {
  const el = document.getElementById('settings-modal');
  return Boolean(el && el.classList.contains('open'));
}

export function switchSettingsTab(tab) {
  if (!SETTINGS_TABS.some((t) => t.key === tab)) return;
  rt.activeSettingsTab = tab;
  renderSettingsModal();
}

export function openSettingsModal(tab) {
  if ((typeof rt.isTransitioning !== 'undefined' && rt.isTransitioning) || gameState.mode !== 'OVERWORLD') return;
  if (tab && SETTINGS_TABS.some((t) => t.key === tab)) rt.activeSettingsTab = tab;
  if (typeof isCampfireModalOpen === 'function' && isCampfireModalOpen()) closeCampfireModal();
  if (typeof isFieldBagModalOpen === 'function' && isFieldBagModalOpen()) closeFieldBagModal(true);
  if (typeof isPlayerModalOpen === 'function' && isPlayerModalOpen()) closePlayerModal(true);
  if (typeof isPetModalOpen === 'function' && isPetModalOpen()) closePetModal(true);
  if (typeof isPartyModalOpen === 'function' && isPartyModalOpen()) closePartyModal(true);
  if (typeof isVictoryModalOpen === 'function' && isVictoryModalOpen()) closeVictoryModal(true);
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  if (typeof owKeys !== 'undefined') owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  const el = document.getElementById('settings-modal');
  if (el) el.classList.add('open');
  renderSettingsModal();
}

export function closeSettingsModal(silent = false) {
  const el = document.getElementById('settings-modal');
  if (el) el.classList.remove('open');
  if (gameState.ui && gameState.ui.activeMenuTab === 'settings') {
    gameState.ui.activeMenuTab = null;
    if (typeof syncOverworldMenuHighlight === 'function') syncOverworldMenuHighlight(null);
  }
  if (!silent && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
}

export function returnToNearestCampFromSettings() {
  closeSettingsModal(true);
  if (gameState.zone !== 'desert' && typeof enterZone === 'function') {
    const desertSpawn = GAME_DATA.world.zones.desert.spawnGrid;
    enterZone('desert', desertSpawn[0], desertSpawn[1]);
    if (typeof openCampfireModal === 'function') openCampfireModal('rest');
    return;
  }
  if (typeof returnToCampAndRest === 'function') returnToCampAndRest();
}

export function gmWarpZone() {
  closeSettingsModal(true);
  if (typeof toggleZoneShortcut === 'function') toggleZoneShortcut();
}

export function gmRespawnEnemies() {
  if (typeof respawnOverworldEnemies === 'function') respawnOverworldEnemies();
  renderSettingsModal();
}

export function gmQuickChallengeBoss() {
  closeSettingsModal(true);
  if (typeof quickChallengeBoss === 'function') quickChallengeBoss();
}

export function toggleDevToolsFromSettings() {
  if (!gameState.ui) gameState.ui = { mapMode: 'simple', partyView: 'hidden', devToolsVisible: false, activeMenuTab: null };
  gameState.ui.devToolsVisible = !gameState.ui.devToolsVisible;
  if (typeof applyOverworldUIPrefs === 'function') applyOverworldUIPrefs();
  renderSettingsModal();
}

export function renderSettingsModal() {
  const body = document.getElementById('settings-modal-body');
  if (!body) return;
  const s = ensureGameSettings();
  if (!SETTINGS_TABS.some((t) => t.key === rt.activeSettingsTab)) rt.activeSettingsTab = 'general';

  const tabBarHtml = `
    <div class="settings-tab-bar" id="settings-tab-bar" role="tablist" aria-label="設定分類">
      ${SETTINGS_TABS.map((t) => {
        const isActive = t.key === rt.activeSettingsTab;
        return `<button type="button" class="settings-tab-btn ${isActive ? 'active' : ''}" data-settings-tab="${t.key}" role="tab" aria-selected="${isActive}" data-action="switchSettingsTab" data-arg="${t.key}">${t.label}</button>`;
      }).join('')}
    </div>
  `;

  if (rt.activeSettingsTab === 'general') {
    body.innerHTML = `
      ${tabBarHtml}
      <div class="settings-list">
        <div class="settings-row">
          <div class="settings-row-info">
            <span class="settings-row-title">回到最近的營地</span>
            <span class="settings-row-desc">立即返回荒漠前哨營火安全區並開啟休整介面（可脫離卡點）</span>
          </div>
          <button type="button" class="settings-toggle-btn action" id="btn-settings-camp" data-action="returnToNearestCampFromSettings">立即返回</button>
        </div>
        <div class="settings-row">
          <div class="settings-row-info">
            <span class="settings-row-title">音效開關</span>
            <span class="settings-row-desc">控制探索互動、戰鬥命中、治療與按鈕提示音效</span>
          </div>
          <button type="button" class="settings-toggle-btn ${s.soundEnabled ? 'on' : 'off'}" id="btn-settings-sound" data-action="toggleSoundEnabled">${s.soundEnabled ? '已開啟' : '已關閉'}</button>
        </div>
        <div class="settings-row">
          <div class="settings-row-info">
            <span class="settings-row-title">畫面特效開關</span>
            <span class="settings-row-desc">控制 3D 像素技能粒子、鏡頭震動與必殺技暗場演出</span>
          </div>
          <button type="button" class="settings-toggle-btn ${s.vfxEnabled ? 'on' : 'off'}" id="btn-settings-vfx" data-action="toggleVfxEnabled">${s.vfxEnabled ? '已開啟' : '已關閉'}</button>
        </div>
        <div class="settings-row">
          <div class="settings-row-info">
            <span class="settings-row-title">入場演出</span>
            <span class="settings-row-desc">開戰時敵我步入戰鬥舞台演出（關閉可直接入陣；演出中點擊或按鍵可跳過）</span>
          </div>
          <button type="button" class="settings-toggle-btn ${s.battleEntranceEnabled !== false ? 'on' : 'off'}" id="btn-settings-entrance" data-action="toggleBattleEntranceEnabled">${s.battleEntranceEnabled !== false ? '已開啟' : '已關閉'}</button>
        </div>
        <div class="settings-row">
          <div class="settings-row-info">
            <span class="settings-row-title">戰鬥鏡頭效果</span>
            <span class="settings-row-desc">揀指令輕推近角色與選目標跟移（關閉則固定基準鏡頭，保留光圈與名牌）</span>
          </div>
          <button type="button" class="settings-toggle-btn ${s.battleCameraEnabled !== false ? 'on' : 'off'}" id="btn-settings-battle-cam" data-action="toggleBattleCameraEnabled">${s.battleCameraEnabled !== false ? '已開啟' : '已關閉'}</button>
        </div>
        <div class="settings-row">
          <div class="settings-row-info">
            <span class="settings-row-title">減少動態效果</span>
            <span class="settings-row-desc">遇敵改為直接黑屏切入（關閉漩渦），入場鏡頭固定中央，保留敵人報名</span>
          </div>
          <button type="button" class="settings-toggle-btn ${s.reducedMotion ? 'on' : 'off'}" id="btn-settings-reduced-motion" data-action="toggleReducedMotionEnabled">${s.reducedMotion ? '已開啟' : '已關閉'}</button>
        </div>
        <div class="settings-row">
          <div class="settings-row-info">
            <span class="settings-row-title">畫質分級（本次會話）</span>
            <span class="settings-row-desc">${typeof getQualitySummaryText === 'function' ? getQualitySummaryText() : '高 / 中 / 低三級即時切換'}</span>
          </div>
          <div class="quality-tier-group" role="group" aria-label="畫質分級">
            ${['high', 'medium', 'low'].map((tKey) => {
              const curTier = (typeof qualityState !== 'undefined' && qualityState.tier) ? qualityState.tier : 'high';
              const tLabel = tKey === 'high' ? '高' : (tKey === 'medium' ? '中' : '低');
              return `<button type="button" class="quality-tier-btn ${curTier === tKey ? 'active' : ''}" id="btn-quality-${tKey}" data-action="setQualityTierManual" data-arg="${tKey}">${tLabel}</button>`;
            }).join('')}
          </div>
        </div>
      </div>
    `;
    return;
  }

  const warpLabel = gameState.zone === 'desert' ? '傳送至暗黑遺跡' : '傳送回荒漠前哨';
  const bossLabel = gameState.zone === 'desert' ? '直衝沙魔 BOSS 戰' : '直衝暗黑法老戰';
  const devOn = Boolean(gameState.ui && gameState.ui.devToolsVisible);

  body.innerHTML = `
    ${tabBarHtml}
    <div class="settings-gm-note">GM 測試快捷功能已統一收斂於此，避免干擾大地圖探索畫面。</div>
    <div class="settings-list">
      <div class="settings-row">
        <div class="settings-row-info">
          <span class="settings-row-title">區域傳送</span>
          <span class="settings-row-desc">目前區域：${gameState.zone === 'desert' ? '荒漠前哨' : '幽暗地下遺跡'}</span>
        </div>
        <button type="button" class="settings-toggle-btn action" id="btn-gm-warp" data-action="gmWarpZone">${warpLabel}</button>
      </div>
      <div class="settings-row">
        <div class="settings-row-info">
          <span class="settings-row-title">重置本區魔物</span>
          <span class="settings-row-desc">重新生成目前地圖內所有巡邏魔物與區域 BOSS</span>
        </div>
        <button type="button" class="settings-toggle-btn action" id="btn-gm-respawn" data-action="gmRespawnEnemies">重置魔物</button>
      </div>
      <div class="settings-row">
        <div class="settings-row-info">
          <span class="settings-row-title">直衝本區 BOSS</span>
          <span class="settings-row-desc">略過跑圖直接觸發本區 BOSS 戰鬥測試</span>
        </div>
        <button type="button" class="settings-toggle-btn danger" id="btn-gm-boss" data-action="gmQuickChallengeBoss">${bossLabel}</button>
      </div>
      <div class="settings-row">
        <div class="settings-row-info">
          <span class="settings-row-title">GM 測試切換職業</span>
          <span class="settings-row-desc">目前職業：${GAME_DATA.jobs?.[rt.partyState[0]?.jobId || 'traveler']?.name || '旅人'}（六職業任切，成長率即時生效）</span>
        </div>
        <div class="gm-job-grid" id="gm-job-switcher">
          ${Object.values(GAME_DATA.jobs || {}).map((jb) => {
            const active = (rt.partyState[0]?.jobId || 'traveler') === jb.id;
            return `<button type="button" class="gm-job-btn ${active ? 'active' : ''}" id="btn-gm-job-${jb.id}" data-action="gmSwitchPlayerJob" data-arg="${jb.id}">${jb.name}</button>`;
          }).join('')}
        </div>
      </div>
      <div class="settings-row">
        <div class="settings-row-info">
          <span class="settings-row-title">壓力測試地圖 (300×300)</span>
          <span class="settings-row-desc">${gameState.activeChunkMap ? '目前位於 300×300 分塊壓力圖（InstancedMesh）' : '進入 300×300 空地圖驗證 chunk 串流與 FPS'}</span>
        </div>
        <button type="button" class="settings-toggle-btn action" id="btn-gm-stress-map" data-action="gmToggleStressMap">${gameState.activeChunkMap ? '返回營地' : '進入壓力圖'}</button>
      </div>
      <div class="settings-row">
        <div class="settings-row-info">
          <span class="settings-row-title">隨機編組與精英測試</span>
          <span class="settings-row-desc">${(() => { const st = typeof window !== 'undefined' && window.getSpawnManagerStats ? window.getSpawnManagerStats() : null; return st && st.active ? `目前存活敵人 ${st.aliveCount} 隻（精英 ${st.eliteCount}）· 目標 ${st.minCount}-${st.maxCount}` : '直接觸發 1 隻精英戰或 6 隻伏擊戰驗收'; })()}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:nowrap;">
          <button type="button" class="settings-toggle-btn action" id="btn-gm-elite-test" data-action="gmTriggerEliteBattle" style="white-space:nowrap;">★ 精英單體</button>
          <button type="button" class="settings-toggle-btn action" id="btn-gm-ambush-test" data-action="gmTriggerAmbushBattle" style="white-space:nowrap;">⚠️ 6隻伏擊</button>
        </div>
      </div>
      <div class="settings-row">
        <div class="settings-row-info">
          <span class="settings-row-title">開發工坊快捷鈕</span>
          <span class="settings-row-desc">顯示或隱藏頂部 VFX 特效工坊與 Sprite 工坊入口</span>
        </div>
        <button type="button" class="settings-toggle-btn ${devOn ? 'on' : 'off'}" id="btn-gm-devtools" data-action="toggleDevToolsFromSettings">${devOn ? '顯示中' : '已隱藏'}</button>
      </div>
    </div>
  `;
}

export function isCampfireModalOpen() {
  const el = document.getElementById('campfire-modal');
  return Boolean(el && el.classList.contains('open'));
}

export function openCampfireModal(tab = 'rest') {
  if (rt.isTransitioning || gameState.mode !== 'OVERWORLD') return;
  if (isVictoryModalOpen()) closeVictoryModal(true);
  soundFX.play('ui');
  owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  rt.currentCampTab = tab;
  document.getElementById('campfire-modal').classList.add('open');
  renderCampfireModal();
}

export function closeCampfireModal() {
  const el = document.getElementById('campfire-modal');
  if (el) el.classList.remove('open');
  soundFX.play('ui');
}

// 任務 2.3.1: 探索地圖「🎒 旅途背包」彈窗開關控制
export function isFieldBagModalOpen() {
  const el = document.getElementById('field-bag-modal');
  return Boolean(el && el.classList.contains('open'));
}

export function openFieldBagModal() {
  if (rt.isTransitioning || gameState.mode !== 'OVERWORLD') return;
  if (isCampfireModalOpen()) closeCampfireModal();
  if (isVictoryModalOpen()) closeVictoryModal(true);
  if (isPlayerModalOpen()) closePlayerModal(true);
  if (isPetModalOpen()) closePetModal(true);
  if (isPartyModalOpen()) closePartyModal(true);
  if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) closeSettingsModal(true);
  soundFX.play('ui');
  owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  const el = document.getElementById('field-bag-modal');
  if (el) el.classList.add('open');
  const sumEl = document.getElementById('field-bag-summary');
  if (sumEl) {
    sumEl.innerText = `🧪 ${gameState.inventory.potion || 0} · 🥖 ${gameState.inventory.bread || 0} · 🌿 ${gameState.inventory.herb || 0}`;
  }
  if (typeof renderFieldBagModal === 'function') {
    renderFieldBagModal();
  }
}

export function closeFieldBagModal(silent = false) {
  if (typeof closeBagItemPopover === 'function') closeBagItemPopover(true);
  const el = document.getElementById('field-bag-modal');
  const wasOpen = Boolean(el && el.classList.contains('open'));
  if (el) el.classList.remove('open');
  if (!silent && wasOpen) soundFX.play('ui');
}

// 任務 2.3.2: 旅途背包隊員對象選擇與補給品清單渲染

export function getFieldBagTargets() {
  const list = [];
  rt.partyState.forEach(p => {
    list.push({ id: p.id, name: p.name.slice(0, 6), isPet: false, unit: p });
    if (p.hasPet && p.pet) {
      list.push({ id: p.pet.id, name: `🐾 ${p.pet.name}`, isPet: true, unit: p.pet });
    }
  });
  return list;
}

export function selectFieldBagTarget(uid) {
  soundFX.play('ui');
  rt.fieldBagTargetId = uid;
  renderFieldBagModal();
}

export const BAG_GRID_TOTAL_SLOTS = 20; // 5×4 格仔包

export function switchFieldBagTab(tab) {
  if (tab !== 'consumables' && tab !== 'equipment') return;
  rt.fieldBagTab = tab;
  closeBagItemPopover(true);
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  renderFieldBagModal();
}

export function formatEquipBonusShort(bonus) {
  if (!bonus) return '無加成';
  const parts = [];
  if (bonus.maxHp) parts.push(`HP ${bonus.maxHp > 0 ? '+' : ''}${bonus.maxHp}`);
  if (bonus.maxMp) parts.push(`MP ${bonus.maxMp > 0 ? '+' : ''}${bonus.maxMp}`);
  if (bonus.atkMult) parts.push(`攻 ${bonus.atkMult > 0 ? '+' : ''}${Math.round(bonus.atkMult * 100)}%`);
  if (bonus.agi) parts.push(`敏 ${bonus.agi > 0 ? '+' : ''}${bonus.agi}`);
  return parts.length ? parts.join(' · ') : '無加成';
}

export function openBagItemPopover(kind, id, equipped = false, slotKey = null) {
  rt.bagPopoverState = { kind, id, equipped: Boolean(equipped), slotKey: slotKey || null };
  rt.pendingDiscardKey = null;
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  renderBagItemPopover();
}

export function closeBagItemPopover(silent = false) {
  rt.bagPopoverState = null;
  rt.pendingDiscardKey = null;
  const bd = document.getElementById('bag-item-popover-backdrop');
  if (bd) bd.classList.remove('open');
  if (!silent && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
}

export function onClickEquipItem(equipId) {
  const res = equipItem(equipId);
  if (res.ok) {
    if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('boost');
    // 裝備後浮窗保留並立即將按鈕翻轉為「卸下」
    if (rt.bagPopoverState && rt.bagPopoverState.kind === 'equipment' && rt.bagPopoverState.id === equipId) {
      rt.bagPopoverState = { kind: 'equipment', id: equipId, equipped: true, slotKey: res.slot };
      rt.pendingDiscardKey = null;
      renderBagItemPopover();
    }
  }
  return res;
}

export function onClickUnequipSlot(slotKey) {
  const res = unequipSlot(slotKey);
  if (res.ok) {
    if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
    // 卸下後浮窗保留並立即將按鈕翻轉回「裝備」
    if (rt.bagPopoverState && rt.bagPopoverState.kind === 'equipment' && rt.bagPopoverState.id === res.unequipped) {
      rt.bagPopoverState = { kind: 'equipment', id: res.unequipped, equipped: false, slotKey: null };
      rt.pendingDiscardKey = null;
      renderBagItemPopover();
    }
  }
  return res;
}

export function openBagTargetPicker(itemId) {
  const qty = Number(gameState.inventory?.[itemId] || 0);
  if (qty <= 0) return false;
  rt.bagPopoverState = { kind: 'consumable', id: itemId, pickingTarget: true };
  rt.pendingDiscardKey = null;
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  renderBagItemPopover();
  return true;
}

export function confirmUseConsumableOnTarget(itemId, targetId) {
  rt.fieldBagTargetId = targetId;
  const ok = typeof useFieldBagItem === 'function' ? useFieldBagItem(itemId, targetId) : false;
  if (ok) {
    const qty = Number(gameState.inventory?.[itemId] || 0);
    if (qty <= 0) closeBagItemPopover(true);
    else renderBagItemPopover();
  }
  return ok;
}

export function onClickUseConsumableFromPopover(itemId) {
  return openBagTargetPicker(itemId);
}

export function onClickDiscardBagItem(kind, itemId) {
  const key = `${kind}:${itemId}`;
  if (rt.pendingDiscardKey !== key) {
    rt.pendingDiscardKey = key;
    if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
    renderBagItemPopover();
    return { ok: false, pendingConfirm: true };
  }
  rt.pendingDiscardKey = null;
  const res = discardBagItem(kind, itemId);
  if (res.ok) {
    if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
    if (kind === 'consumable' && (gameState.inventory?.[itemId] || 0) > 0) {
      renderBagItemPopover();
    } else {
      closeBagItemPopover(true);
    }
  }
  return res;
}

export function renderBagItemPopover() {
  const bd = document.getElementById('bag-item-popover-backdrop');
  const box = document.getElementById('bag-item-popover');
  if (!bd || !box) return;
  if (!rt.bagPopoverState) {
    bd.classList.remove('open');
    return;
  }

  const { kind, id, equipped, slotKey } = rt.bagPopoverState;
  const confirmKey = `${kind}:${id}`;
  const isConfirming = rt.pendingDiscardKey === confirmKey;

  if (kind === 'consumable') {
    const it = ITEM_CATALOG?.[id];
    const qty = Number(gameState.inventory?.[id] || 0);
    if (!it) { closeBagItemPopover(true); return; }

    if (rt.bagPopoverState.pickingTarget) {
      const targets = typeof getFieldBagTargets === 'function' ? getFieldBagTargets() : [];
      const rowsHTML = targets.map((t) => {
        const tu = t.unit;
        const hpPct = Math.max(0, Math.min(100, Math.round((tu.hp / Math.max(1, tu.maxHp)) * 100)));
        const mpPct = Math.max(0, Math.min(100, Math.round((tu.mp / Math.max(1, tu.maxMp)) * 100)));
        let reason = '';
        if (qty <= 0) reason = '庫存不足';
        else if (it.id === 'potion' && tu.hp >= tu.maxHp) reason = 'HP 已滿';
        else if (it.id === 'bread' && (tu.hp <= 0 || tu.mp >= tu.maxMp)) reason = tu.hp <= 0 ? '需先復活' : 'MP 已滿';
        else if (it.id === 'herb' && (tu.hp <= 0 || (tu.hp >= tu.maxHp && !hasAnyStatus(tu)))) reason = tu.hp <= 0 ? '需先復活' : '狀態完好';
        const dis = Boolean(reason);
        return `
          <button type="button" class="bag-target-pick-btn" ${dis ? 'disabled' : ''} data-action="confirmUseConsumableOnTarget" data-arg="${it.id}" data-arg2="${t.id}">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:800;">
              <span>${t.name} <span class="lv-badge">Lv.${tu.lv || 1}</span></span>
              <span style="font-size:10px;color:${dis ? '#90a4ae' : '#69f0ae'};">${dis ? reason : '點此使用'}</span>
            </div>
            <div class="stat-line" style="margin-top:3px;"><span class="stat-label">HP</span><span class="hp-val">${formatHpDisplay(tu.hp)}/${formatStatDisplay(tu.maxHp)}</span></div>
            <div class="bar-bg"><div class="hp-fill" style="width:${hpPct}%"></div></div>
            <div class="stat-line"><span class="stat-label">MP</span><span class="mp-val">${formatMpDisplay(tu.mp)}/${formatStatDisplay(tu.maxMp)}</span></div>
            <div class="bar-bg"><div class="mp-fill" style="width:${mpPct}%"></div></div>
          </button>
        `;
      }).join('');

      box.innerHTML = `
        <div class="bag-popover-head">
          <div style="font-size:13px;font-weight:900;color:#ffe082;">🎯 使用目標 · ${it.name} <span class="lv-badge">×${qty}</span></div>
          <button type="button" class="close-btn" data-action="closeBagItemPopover">✕</button>
        </div>
        <div class="bag-target-picker-list">${rowsHTML}</div>
        <div class="bag-popover-actions">
          <button type="button" class="mini-action-btn" data-action="openBagItemPopover" data-arg="consumable" data-arg2="${it.id}">← 返回詳情</button>
          <button type="button" class="mini-action-btn gold" data-action="closeBagItemPopover">關閉</button>
        </div>
      `;
      bd.classList.add('open');
      return;
    }

    const disabledUse = qty <= 0;
    box.innerHTML = `
      <div class="bag-popover-head">
        <div style="display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:900;color:#fff8e1;">
          ${getPixelIcon(it.icon)} <span>${it.name}</span>
          <span class="lv-badge">×${qty}</span>
        </div>
        <button type="button" class="close-btn" data-action="closeBagItemPopover">✕</button>
      </div>
      <div style="font-size:11.5px;color:#cfd8dc;line-height:1.5;">${it.desc}</div>
      <div class="bag-popover-actions">
        <button type="button" class="mini-action-btn ${disabledUse ? '' : 'green'}" ${disabledUse ? 'disabled' : ''} data-action="onClickUseConsumableFromPopover" data-arg="${it.id}">${disabledUse ? '庫存不足' : '使用'}</button>
        <button type="button" class="mini-action-btn danger" ${qty <= 0 ? 'disabled' : ''} data-action="onClickDiscardBagItem" data-arg="consumable" data-arg2="${it.id}">${isConfirming ? '再點確認捨棄' : '捨棄'}</button>
      </div>
    `;
    bd.classList.add('open');
    return;
  }

  if (kind === 'equipment') {
    const it = getEquipmentCatalogItem(id);
    if (!it) { closeBagItemPopover(true); return; }
    const slotMeta = PAPERDOLL_SLOTS.find((s) => s.key === it.slot);
    const isNowEquipped = Boolean(equipped && gameState.equipment?.[slotKey || it.slot] === id);
    const actionBtn = isNowEquipped
      ? `<button type="button" class="mini-action-btn gold" data-action="onClickUnequipSlot" data-arg="${slotKey || it.slot}">卸下</button>`
      : `<button type="button" class="mini-action-btn green" data-action="onClickEquipItem" data-arg="${it.id}">裝備</button>`;
    const discardBtn = isNowEquipped
      ? `<button type="button" class="mini-action-btn danger" disabled title="請先卸下裝備再捨棄">裝備中</button>`
      : `<button type="button" class="mini-action-btn danger" data-action="onClickDiscardBagItem" data-arg="equipment" data-arg2="${it.id}">${isConfirming ? '再點確認捨棄' : '捨棄'}</button>`;

    box.innerHTML = `
      <div class="bag-popover-head">
        <div style="font-size:13.5px;font-weight:900;color:#fff8e1;">
          ${it.icon} ${it.name}
          <span class="lv-badge" style="margin-left:4px;">${slotMeta?.label || it.slot}</span>
        </div>
        <button type="button" class="close-btn" data-action="closeBagItemPopover">✕</button>
      </div>
      <div style="font-size:11.5px;color:#b9f6ca;font-weight:700;margin-bottom:5px;">✨ ${formatEquipBonusShort(it.bonus)}</div>
      <div style="font-size:11px;color:#cfd8dc;line-height:1.5;">${it.desc}</div>
      <div style="font-size:10px;color:${isNowEquipped ? '#69f0ae' : '#90a4ae'};margin-top:6px;">
        狀態：${isNowEquipped ? '✅ 目前穿戴中（點擊「卸下」放回背包）' : '📦 位於背包中'}
      </div>
      <div class="bag-popover-actions">
        ${actionBtn}
        ${discardBtn}
      </div>
    `;
    bd.classList.add('open');
  }
}

export function renderFieldBagModal() {
  const body = document.getElementById('field-bag-body');
  if (!body) return;

  const equippedEntries = PAPERDOLL_SLOTS
    .map((s) => ({ slotKey: s.key, id: gameState.equipment?.[s.key] || null }))
    .filter((x) => x.id && getEquipmentCatalogItem(x.id));
  const bagList = Array.isArray(gameState.equipBag) ? gameState.equipBag : [];
  const totalEquipCount = equippedEntries.length + bagList.length;

  const sumEl = document.getElementById('field-bag-summary');
  if (sumEl) {
    sumEl.innerText = `🧪 ${gameState.inventory.potion || 0} · 🥖 ${gameState.inventory.bread || 0} · 🌿 ${gameState.inventory.herb || 0} · 🛡️ ${totalEquipCount} 件裝備`;
  }

  // 左欄：紙娃娃裝備視圖（4 槽位＋總加成，單點已裝槽位彈出詳情浮窗）
  const totalBonus = computeTotalEquipmentBonus(gameState.equipment);
  const player = typeof getPlayerUnit === 'function' ? getPlayerUnit() : null;
  const paperdollSlotsHTML = PAPERDOLL_SLOTS.map((slot) => {
    const eqId = gameState.equipment?.[slot.key] || null;
    const item = getEquipmentCatalogItem(eqId);
    if (!item) {
      return `
        <button type="button" class="paperdoll-slot-btn empty" disabled>
          <div style="font-size:9.5px;color:#90a4ae;">${slot.icon} ${slot.label}</div>
          <div style="font-size:11px;font-weight:700;color:#78909c;margin-top:2px;">未裝備</div>
        </button>
      `;
    }
    return `
      <button type="button" class="paperdoll-slot-btn" title="單點檢視／卸下" data-action="openBagItemPopoverEquipped" data-arg="${item.id}" data-arg2="${slot.key}">
        <div style="font-size:9.5px;color:#80deea;">${slot.icon} ${slot.label} · 已裝備</div>
        <div style="font-size:11px;font-weight:800;color:#fff8e1;margin-top:2px;">${item.icon} ${item.name}</div>
        <div style="font-size:9px;color:#b9f6ca;margin-top:1px;">${formatEquipBonusShort(item.bonus)}</div>
      </button>
    `;
  }).join('');

  const leftPaneHTML = `
    <div class="paperdoll-pane">
      <div style="font-size:11.5px;font-weight:800;color:#ffd54f;">🧍 主角紙娃娃裝備</div>
      <div class="paperdoll-stage">
        <div class="paperdoll-hero-badge">⚔️ ${player ? player.name : '辛 (紅髮劍士)'} <span class="lv-badge">Lv.${player?.lv || 1}</span></div>
        ${paperdollSlotsHTML}
      </div>
      <div class="paperdoll-bonus-box">
        <strong style="color:#fff8e1;">✨ 裝備總加成：</strong><br>
        ${formatEquipBonusShort(totalBonus)}
      </div>
    </div>
  `;

  // 右欄：5×4 格仔包（20 格，單點彈出浮窗）
  let rightContentHTML = '';
  if (rt.fieldBagTab === 'consumables') {
    const filledConsumables = Object.values(ITEM_CATALOG).filter((it) => (gameState.inventory[it.id] || 0) > 0);
    const cells = [];
    for (let i = 0; i < BAG_GRID_TOTAL_SLOTS; i++) {
      const it = filledConsumables[i];
      if (it) {
        const qty = gameState.inventory[it.id] || 0;
        const isSel = rt.bagPopoverState && rt.bagPopoverState.kind === 'consumable' && rt.bagPopoverState.id === it.id;
        cells.push(`
          <button type="button" class="bag-grid-cell ${isSel ? 'selected' : ''}" data-action="openBagItemPopover" data-arg="consumable" data-arg2="${it.id}">
            <div class="bag-grid-icon">${getPixelIcon(it.icon)}</div>
            <div class="bag-grid-name">${it.name}</div>
            <span class="bag-cell-qty">×${qty}</span>
          </button>
        `);
      } else {
        cells.push(`<button type="button" class="bag-grid-cell empty" disabled></button>`);
      }
    }

    rightContentHTML = `
      <div class="camp-card" style="padding:8px;">
        <div style="font-size:10.5px;color:#80deea;font-weight:700;">🧪 藥水格仔包（5×4 · 單點檢視詳情與使用／捨棄）</div>
        <div class="bag-grid-5x4">${cells.join('')}</div>
      </div>
    `;
  } else {
    const gridEntries = [
      ...equippedEntries.map((e) => ({ id: e.id, equipped: true, slotKey: e.slotKey })),
      ...bagList.map((id) => ({ id, equipped: false, slotKey: null }))
    ];
    const cells = [];
    for (let i = 0; i < BAG_GRID_TOTAL_SLOTS; i++) {
      const entry = gridEntries[i];
      const it = entry ? getEquipmentCatalogItem(entry.id) : null;
      if (it) {
        const isSel = rt.bagPopoverState && rt.bagPopoverState.kind === 'equipment' && rt.bagPopoverState.id === it.id && rt.bagPopoverState.equipped === entry.equipped;
        cells.push(`
          <button type="button" class="bag-grid-cell ${isSel ? 'selected' : ''}" data-action="openBagItemPopoverEquipEntry" data-arg="${it.id}" data-arg2="${entry.equipped ? 'true' : 'false'}" data-arg3="${entry.slotKey || ''}">
            ${entry.equipped ? '<span class="bag-cell-eq-badge">已裝</span>' : ''}
            <div class="bag-grid-icon">${it.icon}</div>
            <div class="bag-grid-name">${it.name}</div>
          </button>
        `);
      } else {
        cells.push(`<button type="button" class="bag-grid-cell empty" disabled></button>`);
      }
    }

    rightContentHTML = `
      <div class="camp-card" style="padding:8px;">
        <div style="font-size:10.5px;color:#80deea;font-weight:700;">🛡️ 裝備格仔包（5×4 · 單點檢視詳情與裝備／卸下／捨棄）</div>
        <div class="bag-grid-5x4">${cells.join('')}</div>
      </div>
    `;
  }

  body.innerHTML = `
    <div class="bag-split-layout">
      ${leftPaneHTML}
      <div class="bag-items-pane">
        <div class="bag-tab-bar">
          <button type="button" class="bag-tab-btn ${rt.fieldBagTab === 'consumables' ? 'active' : ''}" data-action="switchFieldBagTab" data-arg="consumables">🧪 藥水</button>
          <button type="button" class="bag-tab-btn ${rt.fieldBagTab === 'equipment' ? 'active' : ''}" data-action="switchFieldBagTab" data-arg="equipment">🛡️ 裝備 (${totalEquipCount})</button>
        </div>
        ${rightContentHTML}
      </div>
    </div>
  `;
  if (rt.bagPopoverState) renderBagItemPopover();
}
// 任務 2.3.3: 探索地圖戰鬥外吃藥續航 (扣庫存、計入戰績、同步寵物背包、3D 治療光柱與音效)
export function useFieldBagItem(itemId, overrideTargetId = null) {
  if (gameState.mode !== 'OVERWORLD' || rt.isTransitioning) return false;
  const def = ITEM_CATALOG[itemId];
  if (!def || (gameState.inventory[itemId] || 0) <= 0) {
    soundFX.play('seal_fail');
    showBanner(`🎒 【${def ? def.name : '道具'}】庫存不足，請回營火商店補充！`);
    return false;
  }

  const targets = getFieldBagTargets();
  const targetId = overrideTargetId || rt.fieldBagTargetId;
  const entry = targets.find(t => t.id === targetId);
  if (!entry || !entry.unit) return false;
  const target = entry.unit;

  if (itemId === 'potion' && target.hp >= target.maxHp) {
    showBanner(`💚 【${entry.name}】HP 已經全滿！`);
    return false;
  }
  if (itemId === 'bread' && (target.hp <= 0 || target.mp >= target.maxMp)) {
    showBanner(target.hp <= 0 ? `💀 【${entry.name}】已倒地，請先使用生命藥水復活！` : `💧 【${entry.name}】MP 已經全滿！`);
    return false;
  }
  if (itemId === 'herb' && (target.hp <= 0 || (target.hp >= target.maxHp && !hasAnyStatus(target)))) {
    showBanner(target.hp <= 0 ? `💀 【${entry.name}】已倒地，請先使用生命藥水復活！` : `🌿 【${entry.name}】目前狀態完好！`);
    return false;
  }

  gameState.inventory[itemId] -= 1;
  gameState.stats.itemsUsed += 1;

  const fxPos = rt.owPartyMembers[0]?.mesh?.position;
  if (itemId === 'potion') {
    soundFX.play('item_use');
    if (target.hp <= 0) {
      const revHp = Math.round(target.maxHp * 0.30);
      target.hp = revHp;
      clearUnitStatuses(target);
      if (fxPos) {
        rt.vfxEngine.spawn('heal', fxPos, { scale: 2.6, lightColor: '#ff8a80', silent: true, yOffset: 1.0 });
        spawnDamagePopup(fxPos, `✨ 復活 +${revHp}`, 'heal');
      }
      showBanner(`🧪 於旅途中使用【生命藥水】復活了 ${entry.name}（+${revHp} HP）！`);
    } else {
      const before = target.hp;
      target.hp = Math.min(target.maxHp, Math.round(target.hp + 60));
      const gained = Math.round(target.hp - before);
      if (fxPos) {
        rt.vfxEngine.spawn('heal', fxPos, { scale: 2.4, lightColor: '#69f0ae', silent: true, yOffset: 1.0 });
        spawnDamagePopup(fxPos, `+${gained} HP`, 'heal');
      }
      showBanner(`🧪 於旅途中使用【生命藥水】，為 ${entry.name} 恢復 ${gained} HP！`);
    }
  } else if (itemId === 'bread') {
    soundFX.play('item_use');
    const before = target.mp;
    target.mp = Math.min(target.maxMp, Math.round(target.mp + 12));
    const gained = Math.round(target.mp - before);
    if (fxPos) {
      rt.vfxEngine.spawn('heal', fxPos, { scale: 2.3, lightColor: '#4fc3f7', silent: true, yOffset: 1.0 });
      spawnDamagePopup(fxPos, `+${gained} MP`, 'crystal-up');
    }
    showBanner(`🥖 於旅途中使用【旅人麵包】，為 ${entry.name} 恢復 ${gained} MP！`);
  } else if (itemId === 'herb') {
    soundFX.play('status_cure');
    clearUnitStatuses(target);
    const before = target.hp;
    target.hp = Math.min(target.maxHp, Math.round(target.hp + 12));
    const gained = Math.round(target.hp - before);
    if (fxPos) {
      rt.vfxEngine.spawn('heal', fxPos, { scale: 2.3, lightColor: '#b9f6ca', silent: true, yOffset: 1.0 });
      spawnDamagePopup(fxPos, `🌿 +${gained} HP`, 'heal');
    }
    showBanner(`🌿 於旅途中使用【萬能淨化草】，為 ${entry.name} 恢復 ${gained} HP 並淨化狀態！`);
  }

  syncActivePetToBag();
  renderPartyPanel();
  renderFieldBagModal();
  return true;
}
// 任務 2.4.2: 雙 BOSS 制霸「🏆 通關榮譽結算」彈窗開關與內容渲染
export function isVictoryModalOpen() {
  const el = document.getElementById('victory-modal');
  return Boolean(el && el.classList.contains('open'));
}

export function renderVictoryModal(rankResult = null) {
  const body = document.getElementById('victory-modal-body');
  if (!body) return null;

  const result = rankResult || calcCompletionRank(gameState, GAME_DATA);
  const st = result.stats;
  const bd = result.breakdown;

  const scorePill = document.getElementById('victory-score-pill');
  if (scorePill) {
    scorePill.innerText = `${result.badge} 評級 ${result.grade} · ${result.score} pt`;
  }

  const rosterUnits = getFieldBagTargets();
  const rosterHTML = rosterUnits.map(entry => {
    const u = entry.unit;
    const hpPct = Math.max(0, Math.min(100, Math.round((u.hp / Math.max(1, u.maxHp)) * 100)));
    const mpPct = Math.max(0, Math.min(100, Math.round((u.mp / Math.max(1, u.maxMp)) * 100)));
    const tag = entry.isPet ? '出戰夥伴' : (u.role || '冒險者');
    return `
      <div class="victory-roster-card ${entry.isPet ? 'is-pet' : ''}">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:800;">
          <span>${entry.name} <span style="font-size:10px;color:#90a4ae;font-weight:600;">${tag}</span></span>
          <span class="lv-badge">Lv.${u.lv || 1}</span>
        </div>
        <div class="stat-line"><span class="stat-label">HP</span><span class="hp-val">${formatHpDisplay(u.hp)}/${formatStatDisplay(u.maxHp)}</span></div>
        <div class="bar-bg"><div class="hp-fill" style="width:${hpPct}%"></div></div>
        <div class="stat-line"><span class="stat-label">MP</span><span class="mp-val">${formatMpDisplay(u.mp)}/${formatStatDisplay(u.maxMp)}</span></div>
        <div class="bar-bg"><div class="mp-fill" style="width:${mpPct}%"></div></div>
      </div>
    `;
  }).join('');

  body.innerHTML = `
    <div class="victory-hero-banner">
      <div class="victory-rank-crest grade-${result.grade}">
        <span class="rank-letter">${result.grade}</span>
        <span class="rank-label">RANK</span>
      </div>
      <div class="victory-title-block">
        <div class="victory-title-row">
          <span>${result.badge}</span>
          <span>${result.title}</span>
        </div>
        <div style="font-size:12px;font-weight:800;color:#ffe082;">總評價分數：${result.score} pt</div>
        <div class="victory-comment">${result.comment}</div>
      </div>
    </div>

    <div class="camp-card">
      <div style="font-size:11.5px;font-weight:800;color:#ffe082;">📊 冒險戰績統計</div>
      <div class="victory-stats-grid">
        <div class="victory-stat-tile"><span class="vst-label">⚔️ 戰鬥勝場</span><span class="vst-val">${st.wins} 勝</span></div>
        <div class="victory-stat-tile"><span class="vst-label">⏱️ 累積回合</span><span class="vst-val">${st.totalTurns} 回合</span></div>
        <div class="victory-stat-tile"><span class="vst-label">🎒 道具消耗</span><span class="vst-val">${st.itemsUsed} 次</span></div>
        <div class="victory-stat-tile"><span class="vst-label">📖 圖鑑遭遇 / 收服</span><span class="vst-val">${st.bestiarySeen}/${st.bestiaryTotal} · ${st.bestiaryCaptured}/${st.bestiaryCatchableTotal}</span></div>
        <div class="victory-stat-tile"><span class="vst-label">📦 遺跡寶箱</span><span class="vst-val">${st.chestsOpened} / ${st.chestsTotal}</span></div>
        <div class="victory-stat-tile"><span class="vst-label">🐾 收服夥伴</span><span class="vst-val">${st.petsCount} 隻</span></div>
      </div>
      <div class="victory-breakdown-bar">
        <span>明細：</span>
        <span>通關 +${bd.baseClearScore}</span>
        <span>· 回合效率 +${bd.turnScore}</span>
        <span>· 圖鑑 +${bd.bestiaryScore}</span>
        <span>· 寶箱 +${bd.chestScore}</span>
        <span>· 寵物 +${bd.petScore}</span>
      </div>
    </div>

    <div class="camp-card">
      <div style="font-size:11.5px;font-weight:800;color:#80deea;">🛡️ 制霸出戰陣容</div>
      <div class="victory-roster-grid">${rosterHTML}</div>
    </div>
  `;
  return result;
}

export function openVictoryModal(options = {}) {
  if (rt.isTransitioning || gameState.mode !== 'OVERWORLD') return null;
  if (isCampfireModalOpen()) closeCampfireModal();
  if (isFieldBagModalOpen()) closeFieldBagModal(true);
  owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  const el = document.getElementById('victory-modal');
  if (el) el.classList.add('open');
  const result = renderVictoryModal(options.rankResult || null);
  if (!options.silent && typeof soundFX !== 'undefined' && soundFX.play) {
    soundFX.play(options.fanfare ? 'victory' : 'ui');
  }
  return result;
}

export function closeVictoryModal(silent = false) {
  const el = document.getElementById('victory-modal');
  const wasOpen = Boolean(el && el.classList.contains('open'));
  if (el) el.classList.remove('open');
  if (!silent && wasOpen && typeof soundFX !== 'undefined' && soundFX.play) {
    soundFX.play('ui');
  }
}
// 任務 2.4.3: 雙 BOSS 制霸首次自動觸發通關慶祝特效與結算彈窗
export function checkAndTriggerVictoryCelebration(options = {}) {
  const bosses = Array.isArray(GAME_DATA?.completion?.bosses) ? GAME_DATA.completion.bosses : [];
  if (bosses.length === 0) return false;
  const allDefeated = bosses.every(b => Boolean(gameState.defeatedBosses?.[b.id]));
  if (!allDefeated || gameState.victoryShown) return false;

  gameState.victoryShown = true;
  if (typeof renderHonorButtonHUD === 'function') renderHonorButtonHUD();
  const fxPos = rt.owPartyMembers[0]?.mesh?.position?.clone?.() || null;
  if (fxPos && typeof rt.vfxEngine !== 'undefined' && rt.vfxEngine.spawn) {
    rt.vfxEngine.spawn('heal', fxPos, { scale: 3.1, lightColor: '#ffd54f', silent: true, yOffset: 1.2 });
  }
  if (fxPos && typeof spawnDamagePopup === 'function') {
    spawnDamagePopup(fxPos, '👑 雙王制霸！', 'crystal-up');
  }
  if (typeof showBanner === 'function') {
    showBanner('🏆 雙王制霸達成！荒漠狂暴沙魔與遺跡暗黑法老全數討伐！');
  }

  const delayMs = typeof options.delayMs === 'number' ? options.delayMs : 450;
  const triggerOpen = () => {
    if (gameState.mode === 'OVERWORLD' && !rt.isTransitioning) {
      openVictoryModal({ fanfare: true });
    }
  };
  if (delayMs <= 0) {
    triggerOpen();
  } else {
    setTimeout(triggerOpen, delayMs);
  }
  return true;
}
// 任務 2.5.2: 通關後續閉環 — 「🗺️ 繼續自由探索」與「🔄 重置雙王挑戰」
export function continueFreeExploration() {
  closeVictoryModal();
  if (typeof renderHonorButtonHUD === 'function') renderHonorButtonHUD();
  if (typeof showBanner === 'function') {
    showBanner('🗺️ 繼續自由探索！可隨時點擊底部「🏆 榮譽紀錄」重溫通關結算。');
  }
}

export function resetDualBossChallenge() {
  if (rt.isTransitioning || gameState.mode !== 'OVERWORLD') return false;

  // 復活荒漠與地下遺跡雙區域所有巡邏魔物與 BOSS（保留隊伍等級、金幣、背包與所有已收服寵物）
  ['desert', 'dungeon'].forEach(zoneKey => {
    const list = rt.owEnemiesByZone?.[zoneKey] || [];
    list.forEach(en => {
      en.defeated = false;
      if (en.pos && en.waypoints?.[0] && typeof en.pos.copy === 'function') {
        en.pos.copy(en.waypoints[0]);
      }
      if (en.mesh) {
        if (en.pos && en.mesh.position && typeof en.mesh.position.copy === 'function') {
          en.mesh.position.copy(en.pos);
        }
        en.mesh.visible = true;
      }
    });
  });

  if (typeof rt.owBossAuraRing !== 'undefined' && rt.owBossAuraRing) rt.owBossAuraRing.visible = true;
  if (typeof rt.owPharaohAuraRing !== 'undefined' && rt.owPharaohAuraRing) rt.owPharaohAuraRing.visible = true;

  const bosses = Array.isArray(GAME_DATA?.completion?.bosses) ? GAME_DATA.completion.bosses : [];
  if (!gameState.defeatedBosses) gameState.defeatedBosses = {};
  bosses.forEach(b => { gameState.defeatedBosses[b.id] = false; });
  gameState.victoryShown = false;
  gameState.stats = { wins: 0, totalTurns: 0, itemsUsed: 0 };
  rt.owInvulnTimer = 2.0;

  closeVictoryModal(true);
  if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('portal');
  if (typeof renderBossProgressHUD === 'function') renderBossProgressHUD();
  if (typeof showBanner === 'function') {
    showBanner('🔄 雙王挑戰已重置！荒漠沙魔與遺跡法老重新現身，隊伍等級、金幣與收服寵物完整保留！');
  }
  return true;
}
export function switchCampfireTab(tab) {
  soundFX.play('ui');
  rt.currentCampTab = tab;
  renderCampfireModal();
}

export function getPartyMissingHpAndMp() {
  let missingHp = 0, missingMp = 0;
  rt.partyState.forEach(p => {
    missingHp += Math.max(0, p.maxHp - p.hp);
    missingMp += Math.max(0, p.maxMp - p.mp);
    if (p.pet) {
      missingHp += Math.max(0, p.pet.maxHp - p.pet.hp);
      missingMp += Math.max(0, p.pet.maxMp - p.pet.mp);
    }
  });
  gameState.capturedPets.forEach(cp => {
    if (rt.partyState[0]?.pet?.id !== cp.id) {
      missingHp += Math.max(0, cp.maxHp - cp.hp);
      missingMp += Math.max(0, cp.maxMp - cp.mp);
    }
  });
  return { missingHp, missingMp };
}

export function campfireHealHpFree() {
  const { missingHp } = getPartyMissingHpAndMp();
  if (missingHp <= 0) {
    showBanner('💚 全隊人寵 HP 已經是全滿狀態！');
    return;
  }
  soundFX.play('camp_rest');
  rt.partyState.forEach(p => {
    p.hp = p.maxHp;
    if (p.pet) p.pet.hp = p.pet.maxHp;
  });
  gameState.capturedPets.forEach(cp => { cp.hp = cp.maxHp; });
  rt.vfxEngine.spawn('heal', rt.owCampfirePos, { scale: 3.2, silent: true, yOffset: 1.0 });
  renderPartyPanel();
  renderCampfireModal();
  showBanner(`🔥 營火免費休整完成！已恢復全隊人寵共 ${missingHp} 點 HP！`);
}

export function campfireBuyMp() {
  const { missingMp } = getPartyMissingHpAndMp();
  if (missingMp <= 0) {
    showBanner('💧 全隊人寵 MP 已經是全滿狀態！');
    return;
  }
  if (gameState.gold <= 0) {
    soundFX.play('seal_fail');
    showBanner('💸 金幣不足！請先擊敗荒漠魔物賺取金幣（補魔每點 $1）。');
    return;
  }

  let budget = Math.min(gameState.gold, missingMp);
  const spent = budget;
  gameState.gold -= spent;

  // 優先依序補滿主角 -> 隊友 -> 寵物 MP (每 $1 回 1 MP)
  const units = [];
  rt.partyState.forEach(p => {
    units.push(p);
    if (p.pet) units.push(p.pet);
  });
  gameState.capturedPets.forEach(cp => {
    if (rt.partyState[0]?.pet?.id !== cp.id) units.push(cp);
  });

  for (const u of units) {
    if (budget <= 0) break;
    const need = Math.max(0, u.maxMp - u.mp);
    const add = Math.min(need, budget);
    u.mp += add;
    budget -= add;
  }

  // 同步玩家出戰寵物 MP 至背包
  syncActivePetToBag();

  soundFX.play('heal');
  rt.vfxEngine.spawn('heal', rt.owCampfirePos, { scale: 3.0, lightColor: '#4fc3f7', silent: true, yOffset: 1.0 });
  renderPartyPanel();
  renderCampfireModal();
  showBanner(`💧 花費 $${spent}（$1/MP）為小隊恢復了 ${spent} 點 MP！`);
}

export function campfireSelectPlayerCrystal(crystalId) {
  if (!CRYSTAL_CATALOG[crystalId] || !rt.partyState[0]) return;
  soundFX.play('boost');
  rt.partyState[0].crystalId = crystalId;
  rt.partyState[0].innateCrystal = { ...(CRYSTAL_CATALOG[crystalId].elem || {}) };
  rt.partyState[0].resolvedElements = resolveUnitCrystalElements(rt.partyState[0], gameState.equipment);
  renderPartyPanel();
  renderCampfireModal();
  showBanner(`💎 玩家「辛」已換裝【${CRYSTAL_CATALOG[crystalId].name}】！`);
}

export function campfireBuySealCard(qty = 1) {
  const unitPrice = GAME_DATA.shop.sealCardPrice;
  const totalCost = unitPrice * qty;
  if (gameState.gold < totalCost) {
    soundFX.play('seal_fail');
    showBanner(`💸 金幣不足！購買 ${qty} 張封印卡需要 $${totalCost}（目前 $${gameState.gold}）。`);
    return;
  }
  gameState.gold -= totalCost;
  gameState.sealCards += qty;
  soundFX.play('ui');
  renderPartyPanel();
  renderCampfireModal();
  showBanner(`🃏 花費 $${totalCost} 購入 ${qty} 張【精靈盟約封印卡】（目前持有 ${gameState.sealCards} 張）！`);
}

export function campfireBuyItem(itemId, qty = 1) {
  const item = ITEM_CATALOG[itemId];
  if (!item) return;
  const totalCost = item.price * qty;
  if (gameState.gold < totalCost) {
    soundFX.play('seal_fail');
    showBanner(`💸 金幣不足！購買 ${qty} 個【${item.name}】需要 $${totalCost}（目前 $${gameState.gold}）。`);
    return;
  }
  gameState.gold -= totalCost;
  gameState.inventory[itemId] = (gameState.inventory[itemId] || 0) + qty;
  soundFX.play('ui');
  renderPartyPanel();
  renderCampfireModal();
  showBanner(`🎒 花費 $${totalCost} 購入 ${qty} 個【${item.name}】（目前持有 ${gameState.inventory[itemId]} 個）！`);
}

// Sprint 4 (Step 3): 營火餵食寵物肉乾提升忠誠度，降低叛逆暴走機率
export function campfireFeedPet(petId) {
  const cost = GAME_DATA.shop.petFeedPrice;
  const p1 = rt.partyState[0];
  const bagPet = gameState.capturedPets.find(cp => cp.id === petId);
  if (!bagPet) return;
  const isActive = p1?.pet?.id === petId;
  const livePet = isActive ? p1.pet : bagPet;
  const maxLoyalty = GAME_RULES.loyalty.max;
  const curLoyalty = livePet.loyalty ?? maxLoyalty;

  if (curLoyalty >= maxLoyalty) {
    showBanner(`💖 【${livePet.name}】的忠誠度已經滿值 (${maxLoyalty}) 了！`);
    return;
  }
  if (gameState.gold < cost) {
    soundFX.play('seal_fail');
    showBanner(`💸 金幣不足！餵食寵物肉乾需要 $${cost}。`);
    return;
  }

  gameState.gold -= cost;
  const nextLoyalty = Math.min(maxLoyalty, curLoyalty + GAME_DATA.shop.petFeedLoyaltyGain);
  livePet.loyalty = nextLoyalty;
  livePet.hp = Math.min(livePet.maxHp, livePet.hp + 350);
  bagPet.loyalty = nextLoyalty;
  bagPet.hp = livePet.hp;

  soundFX.play('item_use');
  rt.vfxEngine.spawn('heal', rt.owCampfirePos, { scale: 2.3, lightColor: '#f48fb1', silent: true, yOffset: 0.9 });
  renderPartyPanel();
  renderCampfireModal();
  showBanner(`🍖 花費 $${cost} 餵食【${livePet.name}】！忠誠度提升至 💖 ${nextLoyalty}/${maxLoyalty}！`);
}

// Sprint 4 (Step 3): 營火放生閒置寵物換金幣 (安全雙擊確認，不使用 confirm())
export function campfireReleasePet(petId) {
  const p1 = rt.partyState[0];
  if (p1?.pet?.id === petId) {
    soundFX.play('seal_fail');
    showBanner('🐾 出戰中的寵物不可放生，請先切換其他寵物出戰！');
    return;
  }
  const idx = gameState.capturedPets.findIndex(cp => cp.id === petId);
  if (idx === -1 || gameState.capturedPets.length <= 1) return;

  if (gameState.pendingReleasePetId !== petId) {
    gameState.pendingReleasePetId = petId;
    soundFX.play('ui');
    renderCampfireModal();
    return;
  }

  const pet = gameState.capturedPets[idx];
  const refund = calcPetReleaseGold(pet);
  gameState.capturedPets.splice(idx, 1);
  gameState.pendingReleasePetId = null;
  gameState.gold += refund;

  soundFX.play('chest');
  renderPartyPanel();
  renderCampfireModal();
  showBanner(`🕊️ 已放生【${pet.name}】，獲得旅人公會回饋金幣 💰 $${refund}！`);
}

export function calcPetReleaseGold(pet) {
  const base = pet.releaseGold ?? 60;
  const lvBonus = Math.max(0, (pet.lv || 1) - 1) * GAME_RULES.exp.releaseLvBonusGold;
  return base + lvBonus;
}

export function renderCampfireModal() {
  const walletEl = document.getElementById('camp-wallet-label');
  if (walletEl) walletEl.innerText = `💰 $${gameState.gold} · 🃏 ${gameState.sealCards} 張`;

  ['rest', 'crystal', 'shop', 'pets'].forEach(tab => {
    const btn = document.getElementById(`ctab-${tab}`);
    if (btn) btn.classList.toggle('active', tab === rt.currentCampTab);
  });

  const body = document.getElementById('campfire-tab-body');
  if (!body || !rt.partyState[0]) return;

  if (rt.currentCampTab === 'rest') {
    const { missingHp, missingMp } = getPartyMissingHpAndMp();
    const mpCost = Math.min(gameState.gold, missingMp);
    body.innerHTML = `
      <div class="camp-card">
        <div class="camp-row">
          <div>
            <strong style="color:#69f0ae;">💚 營火免費休整（回復 HP）</strong>
            <div style="font-size:11px;color:#b0bec5;">全隊與背包寵物累計損失：<strong>${missingHp}</strong> HP（完全免費）</div>
          </div>
          <button class="mini-action-btn green" data-action="campfireHealHpFree" ${missingHp <= 0 ? 'disabled' : ''}>
            ${missingHp <= 0 ? 'HP 已滿' : '免費回滿 HP'}
          </button>
        </div>
        <div class="camp-row" style="border-top:1px dashed rgba(255,255,255,0.1);padding-top:8px;">
          <div>
            <strong style="color:#4fc3f7;">💧 魔力補給（每點 MP 收費 $${GAME_DATA.shop.mpUnitPrice}）</strong>
            <div style="font-size:11px;color:#b0bec5;">全隊人寵累計缺損：<strong>${missingMp}</strong> MP（可補 ${mpCost} MP，花費 $${mpCost}）</div>
          </div>
          <button class="mini-action-btn" data-action="campfireBuyMp" ${missingMp <= 0 || gameState.gold <= 0 ? 'disabled' : ''}>
            ${missingMp <= 0 ? 'MP 已滿' : `補魔 ($${mpCost})`}
          </button>
        </div>
      </div>
      <div class="camp-card" style="font-size:11px;color:#cfd8dc;">
        <strong style="color:#ffe082;">📊 小隊目前等級與經驗值概況</strong>
        ${rt.partyState.map(p => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:2px 0;border-bottom:1px dashed rgba(255,255,255,0.08);">
            <span>${p.name} <span class="lv-badge">Lv.${p.lv}</span></span>
            <span style="color:#90a4ae;">EXP ${p.exp}/${p.nextExp} · 傷害倍率 ${(p.atkMult * 100).toFixed(0)}%</span>
          </div>
        `).join('')}
      </div>
    `;
  } else if (rt.currentCampTab === 'crystal') {
    const p1 = rt.partyState[0];
    const aiMembers = rt.partyState.filter(p => p.isAI);
    body.innerHTML = `
      <div class="camp-card">
        <div style="font-size:12px;color:#ffe082;font-weight:700;">👑 玩家「辛」可自由更換 10 點屬性水晶（目前：${CRYSTAL_CATALOG[p1.crystalId].name}）</div>
        <div class="crystal-grid">
          ${Object.values(CRYSTAL_CATALOG).map(c => `
            <button class="crystal-opt-btn ${p1.crystalId === c.id ? 'active' : ''}" data-action="campfireSelectPlayerCrystal" data-arg="${c.id}">
              <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;">
                <span>${c.name}</span>
                <span>${c.short}</span>
              </div>
              <div style="font-size:10px;color:#b0bec5;">${c.desc}</div>
            </button>
          `).join('')}
        </div>
      </div>
      <div class="camp-card">
        <div style="font-size:11.5px;color:#90caf9;font-weight:700;">🔒 AI 隊友固定屬性與編制（不可修改）</div>
        ${aiMembers.map(ai => `
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;padding:3px 0;border-bottom:1px dashed rgba(255,255,255,0.08);">
            <span>${ai.name}（${ai.hasPet ? `固定寵物：${ai.pet.name}` : '固定單人二動'}）</span>
            <span class="crystal-pill">${CRYSTAL_CATALOG[ai.crystalId].name}</span>
          </div>
        `).join('')}
      </div>
    `;
  } else if (rt.currentCampTab === 'shop') {
    const sealPrice = GAME_DATA.shop.sealCardPrice;
    body.innerHTML = `
      <div class="camp-card">
        <div class="camp-row">
          <div>
            <strong style="color:#ffd54f;">🃏 精靈盟約封印卡（單張 $${sealPrice}）</strong>
            <div style="font-size:11px;color:#b0bec5;">封印卡必須以金幣購買。對殘血且 Break 破防小怪投擲可達 90%+ 收服率！</div>
            <div style="font-size:11px;color:#80deea;margin-top:3px;">目前持有：<strong>${gameState.sealCards}</strong> 張</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;flex-shrink:0;">
            <button class="mini-action-btn gold" data-action="campfireBuySealCard" data-arg="1" data-arg-type="number">買 1 張 ($${sealPrice})</button>
            <button class="mini-action-btn green" data-action="campfireBuySealCard" data-arg="3" data-arg-type="number">買 3 張 ($${sealPrice * 3})</button>
          </div>
        </div>
      </div>
      <div class="camp-card">
        <div style="font-size:12px;color:#80deea;font-weight:700;">🎒 戰鬥補給道具（戰鬥中由玩家使用）</div>
        ${Object.values(ITEM_CATALOG).map(it => `
          <div class="camp-row" style="padding:5px 0;border-bottom:1px dashed rgba(255,255,255,0.08);">
            <div>
              <div style="display:flex;align-items:center;gap:5px;font-weight:800;color:#fff;">
                ${getPixelIcon(it.icon)} <span>${it.name}（$${it.price}）</span>
                <span style="font-size:10px;color:#ffe082;">持有：${gameState.inventory[it.id] || 0}</span>
              </div>
              <div style="font-size:10.5px;color:#b0bec5;margin-top:2px;">${it.desc}</div>
            </div>
            <button class="mini-action-btn" data-action="campfireBuyItem" data-arg="${it.id}" data-arg2="1" style="flex-shrink:0;">購買 ($${it.price})</button>
          </div>
        `).join('')}
      </div>
      <div class="camp-card" style="font-size:11px;color:#b0bec5;line-height:1.5;">
        <strong style="color:#ffe082;">💡 荒漠經濟與異常防範提示</strong>
        <div>• 仙人掌怪會附加 <strong>🟣 劇毒</strong>、武裝骸骨會施放 <strong>🪨 石化</strong>、沙魔 BOSS 會觸發 <strong>😵 混亂</strong>，建議常備萬能淨化草！</div>
        <div>• 挑戰北方 BOSS「荒漠狂暴沙魔（🔥7🟢3）」前，建議將玩家換裝為 <strong>💧10 純水水晶</strong>，攻防兩端皆可大幅受益！</div>
      </div>
    `;
  } else if (rt.currentCampTab === 'pets') {
    const p1 = rt.partyState[0];
    const rLoyalty = GAME_RULES.loyalty;
    const nonoBonusPct = Math.round((rLoyalty.nonoDamageMult - 1) * 100);
    body.innerHTML = `
      <div class="camp-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;color:#ffe082;font-weight:700;">🐾 玩家「辛」已收服寵物一覽（共 ${gameState.capturedPets.length} 隻）</span>
          <button class="mini-action-btn" data-action="closeCampfireAndToggleModal" data-arg="bestiary-modal">📖 檢視魔物圖鑑</button>
        </div>
        <div style="font-size:10.5px;color:#b0bec5;">
          💡 忠誠度低於 <strong>${rLoyalty.nonoThreshold}</strong> 時戰鬥中會偶發「💢 叛逆暴走（無視指令但附帶 +${nonoBonusPct}% 破盾重擊）」，可透過勝戰或餵食肉乾培養。
        </div>
        ${gameState.capturedPets.map(cp => {
          const isActive = p1.pet && p1.pet.id === cp.id;
          const livePet = isActive ? p1.pet : cp;
          const loyalty = livePet.loyalty ?? rLoyalty.max;
          const isLowLoyalty = loyalty < rLoyalty.nonoThreshold;
          const refundGold = calcPetReleaseGold(livePet);
          const isConfirming = gameState.pendingReleasePetId === cp.id;
          const canRelease = !isActive && cp.id !== 'pet1' && gameState.capturedPets.length > 1;
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 8px;background:rgba(12,15,22,0.85);border:1px solid ${isActive ? '#ffd54f' : '#37474f'};border-radius:5px;">
              <div>
                <div style="font-size:12px;font-weight:800;color:#fff;display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                  <span>${livePet.name}</span>
                  <span class="lv-badge">Lv.${livePet.lv || 1}</span>
                  <span class="crystal-pill">${formatCrystalLabel(livePet.crystal)}</span>
                  <span class="loyalty-pill ${isLowLoyalty ? 'low' : ''}">💖 忠誠 ${loyalty}</span>
                </div>
                <div style="font-size:10px;color:#b0bec5;margin-top:2px;">
                  HP ${formatHpDisplay(livePet.hp)}/${formatStatDisplay(livePet.maxHp)} · MP ${formatMpDisplay(livePet.mp)}/${formatStatDisplay(livePet.maxMp)} · EXP ${livePet.exp || 0}/${livePet.nextExp || 100}
                </div>
                <div style="font-size:10px;color:#80deea;margin-top:1px;">
                  技能：${livePet.skills.map(s => s.name).join(' / ')}
                </div>
              </div>
              <div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0;align-items:stretch;">
                <button class="mini-action-btn ${isActive ? 'gold' : ''}" data-action="switchPlayerPetAndRenderCampfire" data-arg="${cp.id}" ${isActive ? 'disabled' : ''}>
                  ${isActive ? '出戰中' : '設為出戰'}
                </button>
                ${loyalty < rLoyalty.max ? `<button class="mini-action-btn green" data-action="campfireFeedPet" data-arg="${cp.id}">🍖 餵肉乾 ($${GAME_DATA.shop.petFeedPrice})</button>` : ''}
                ${canRelease ? `<button class="release-btn ${isConfirming ? 'confirming' : ''}" data-action="campfireReleasePet" data-arg="${cp.id}">${isConfirming ? `確認放生 +$${refundGold}?` : `🕊️ 放生 (+$${refundGold})`}</button>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }
}


export function debugTestVictoryModal(gradePreset = 'S') {
  if (gameState.mode !== 'OVERWORLD') {
    console.warn('[debugTestVictoryModal] 請先切回探索地圖（OVERWORLD）再預覽通關結算彈窗。');
    return null;
  }
  const preset = String(gradePreset || 'S').toUpperCase();
  const ids = (GAME_DATA.bestiary || []).map(m => m.id);
  let mockState;
  if (preset === 'B') {
    mockState = {
      stats: { wins: 3, totalTurns: 46, itemsUsed: 6 },
      bestiary: ids[0] ? { [ids[0]]: { seen: 1, captured: 0 } } : {},
      openedChests: {},
      capturedPets: [{ id: 'mock_pet_1' }]
    };
  } else if (preset === 'A') {
    mockState = {
      stats: { wins: 6, totalTurns: 20, itemsUsed: 3 },
      bestiary: Object.fromEntries(ids.slice(0, 3).map((id, i) => [id, { seen: 2, captured: i === 0 ? 1 : 0 }])),
      openedChests: { chest_west: true },
      capturedPets: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }]
    };
  } else {
    mockState = {
      stats: { wins: 9, totalTurns: 12, itemsUsed: 1 },
      bestiary: Object.fromEntries((GAME_DATA.bestiary || []).map(m => [m.id, { seen: 3, captured: m.catchable ? 1 : 0 }])),
      openedChests: { chest_west: true, chest_east: true },
      capturedPets: Array.from({ length: 6 }, (_, i) => ({ id: `mock_pet_${i + 1}` }))
    };
  }
  const rankResult = calcCompletionRank(mockState, GAME_DATA);
  openVictoryModal({ rankResult, fanfare: true });
  return rankResult;
}


// =========================================================================
// B.2.1b: GM 職業切換與開局四步創角流程
// =========================================================================

export function gmSwitchPlayerJob(jobId) {
  const p1 = rt.partyState[0];
  if (!p1) return { ok: false, reason: '找不到玩家' };
  const res = switchPlayerJob(p1, jobId, gameState.equipment);
  if (!res.ok) return res;
  soundFX.play('ui');
  renderPartyPanel();
  if (typeof renderPlayerModal === 'function') renderPlayerModal();
  if (typeof renderSettingsModal === 'function') renderSettingsModal();
  showBanner(`🛠️ [GM] 已切換玩家職業為【${res.job.name}】，成長率即時生效！`);
  return res;
}

const CREATION_ELEM_META = {
  earth: { label: '地', icon: '🪨', beats: '水', weakTo: '風' },
  water: { label: '水', icon: '💧', beats: '火', weakTo: '地' },
  fire:  { label: '火', icon: '🔥', beats: '風', weakTo: '水' },
  wind:  { label: '風', icon: '🌪️', beats: '地', weakTo: '火' }
};

function _defaultCreationDraft() {
  const cfg = GAME_DATA.creation || {};
  return {
    step: 1,
    name: cfg.defaultName || '辛',
    gender: cfg.defaultAppearance?.gender || 'male',
    appearance: { ...(cfg.defaultAppearance || { gender: 'male', hairStyle: 'spiky', hairColor: '#e06938', outfitColor: '#39748a', skinColor: '#ffdbb8' }) },
    crystalAlloc: { earth: 0, water: 5, fire: 5, wind: 0 },
    statAlloc: { vit: 6, str: 6, tgh: 6, spd: 6, mag: 6 }
  };
}

let _creationDraft = _defaultCreationDraft();
let _creationPreviewTimer = null;
let _creationPreviewFrame = 0;

function _stopCreationPreviewAnim() {
  if (_creationPreviewTimer) {
    clearInterval(_creationPreviewTimer);
    _creationPreviewTimer = null;
  }
}

function _startCreationPreviewAnim() {
  _stopCreationPreviewAnim();
  const draw = () => {
    const cv = document.getElementById('creation-preview-canvas');
    if (!cv) { _stopCreationPreviewAnim(); return; }
    renderPlayerPreviewCanvas(cv, _creationDraft.appearance, _creationPreviewFrame);
    _creationPreviewFrame = (_creationPreviewFrame + 1) % 4;
  };
  draw();
  _creationPreviewTimer = setInterval(draw, 220);
}

export function openCharacterCreation() {
  _creationDraft = _defaultCreationDraft();
  const el = document.getElementById('creation-modal');
  if (!el) return;
  resetOverworldJoystick();
  el.classList.add('open');
  renderCreationModal();
}

export function closeCharacterCreation() {
  _stopCreationPreviewAnim();
  const el = document.getElementById('creation-modal');
  if (el) el.classList.remove('open');
}

function _buildCrystalCounterHint(alloc) {
  const active = Object.entries(alloc).filter(([, v]) => v > 0);
  if (active.length === 0) return '相剋循環：地 ➔ 水 ➔ 火 ➔ 風 ➔ 地（請分配滿 10 點）';
  const beatsSet = new Set();
  const weakSet = new Set();
  active.forEach(([k]) => {
    const m = CREATION_ELEM_META[k];
    if (m) { beatsSet.add(m.beats); weakSet.add(m.weakTo); }
  });
  return `循環：地➔水➔火➔風➔地 ｜ 克制：【${Array.from(beatsSet).join('、')}】 ｜ 被克：【${Array.from(weakSet).join('、')}】`;
}

export function renderCreationModal() {
  const cfg = GAME_DATA.creation || {};
  const body = document.getElementById('creation-body');
  const footer = document.getElementById('creation-footer');
  const stepper = document.getElementById('creation-stepper');
  const badge = document.getElementById('creation-step-badge');
  if (!body || !footer || !stepper) return;

  const step = _creationDraft.step;
  if (badge) badge.textContent = `步驟 ${step} / 4`;

  const stepLabels = ['1. 名稱', '2. 外觀', '3. 水晶', '4. 屬性'];
  stepper.innerHTML = stepLabels.map((lbl, idx) => {
    const n = idx + 1;
    const cls = n === step ? 'active' : (n < step ? 'done' : '');
    return `<div class="creation-step-pill ${cls}">${lbl}</div>`;
  }).join('');

  _stopCreationPreviewAnim();

  if (step === 1) {
    const genders = cfg.appearanceOptions?.genders || [{ id: 'male', label: '男性' }, { id: 'female', label: '女性' }];
    const maxLen = cfg.maxNameLength || 10;
    body.innerHTML = `
      <div class="creation-notice">⚠️ ${cfg.noSaveNotice || '無存檔期間重新整理頁面需重新創角。'}</div>
      <div>
        <div class="creation-section-label">選擇性別</div>
        <div class="creation-btn-row">
          ${genders.map(g => `<button type="button" class="creation-choice-btn ${_creationDraft.gender === g.id ? 'active' : ''}" data-action="creationSelectGender" data-arg="${g.id}">${g.label}</button>`).join('')}
        </div>
      </div>
      <div>
        <div class="creation-section-label">角色名稱（最多 ${maxLen} 字，留白將套用預設名「${cfg.defaultName || '辛'}」）</div>
        <input type="text" id="creation-name-input" class="creation-name-input" maxlength="${maxLen}" value="${String(_creationDraft.name || '').replace(/"/g, '&quot;')}" placeholder="輸入旅人名稱..." data-input="creationInputName" />
      </div>
      <div class="creation-hint-box">初始身分為<strong>旅人（無職）</strong>，未來可透過酒館轉介信前往職業公會就職五大正式職業。</div>
    `;
    footer.innerHTML = `
      <span style="font-size:11px;color:#90a4ae;">步驟 1/4</span>
      <button type="button" class="creation-nav-btn primary" id="btn-creation-next" data-action="creationNextStep">下一步</button>
    `;
  } else if (step === 2) {
    const opt = cfg.appearanceOptions || {};
    const app = _creationDraft.appearance;
    body.innerHTML = `
      <div class="creation-appearance-layout">
        <div class="creation-preview-box">
          <canvas id="creation-preview-canvas" class="creation-preview-canvas" width="96" height="96"></canvas>
          <div style="font-size:11px;color:#ffd54f;font-weight:700;">${sanitizeCreationName(_creationDraft.name)}</div>
          <div style="font-size:10px;color:#90a4ae;">探索／戰鬥同步</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div>
            <div class="creation-section-label">髮型</div>
            <div class="creation-btn-row">
              ${(opt.hairStyles || []).map(h => `<button type="button" class="creation-choice-btn ${app.hairStyle === h.id ? 'active' : ''}" data-action="creationSelectAppearance" data-arg="hairStyle" data-arg2="${h.id}">${h.label}</button>`).join('')}
            </div>
          </div>
          <div>
            <div class="creation-section-label">髮色</div>
            <div class="creation-swatch-row">
              ${(opt.hairColors || []).map(c => `<button type="button" class="creation-swatch-btn ${app.hairColor === c.hex ? 'active' : ''}" style="background:${c.hex};" title="${c.label}" aria-label="${c.label}" data-action="creationSelectAppearance" data-arg="hairColor" data-arg2="${c.hex}"></button>`).join('')}
            </div>
          </div>
          <div>
            <div class="creation-section-label">服裝主色</div>
            <div class="creation-swatch-row">
              ${(opt.outfitColors || []).map(c => `<button type="button" class="creation-swatch-btn ${app.outfitColor === c.hex ? 'active' : ''}" style="background:${c.hex};" title="${c.label}" aria-label="${c.label}" data-action="creationSelectAppearance" data-arg="outfitColor" data-arg2="${c.hex}"></button>`).join('')}
            </div>
          </div>
          <div>
            <div class="creation-section-label">膚色</div>
            <div class="creation-swatch-row">
              ${(opt.skinColors || []).map(c => `<button type="button" class="creation-swatch-btn ${app.skinColor === c.hex ? 'active' : ''}" style="background:${c.hex};" title="${c.label}" aria-label="${c.label}" data-action="creationSelectAppearance" data-arg="skinColor" data-arg2="${c.hex}"></button>`).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
    footer.innerHTML = `
      <button type="button" class="creation-nav-btn" id="btn-creation-prev" data-action="creationPrevStep">上一步</button>
      <button type="button" class="creation-nav-btn primary" id="btn-creation-next" data-action="creationNextStep">下一步</button>
    `;
    _startCreationPreviewAnim();
  } else if (step === 3) {
    const cCheck = validateCreationCrystal(_creationDraft.crystalAlloc);
    const total = cCheck.total;
    const targetTotal = cfg.crystalPointsTotal || 10;
    const presets = cfg.crystalPresets || [];
    const elems = cfg.crystalElements || ['earth', 'water', 'fire', 'wind'];
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
        <span class="creation-section-label" style="margin:0;">天生水晶（地／水／火／風）</span>
        <span style="font-size:12px;font-weight:800;color:${cCheck.valid ? '#69f0ae' : '#ffab91'};">已分配 ${total} / ${targetTotal}</span>
      </div>
      <div class="creation-btn-row">
        ${presets.map(p => `<button type="button" class="creation-choice-btn" data-action="creationApplyCrystalPreset" data-arg="${p.id}">${p.name}</button>`).join('')}
      </div>
      <div class="creation-alloc-list">
        ${elems.map(el => {
          const m = CREATION_ELEM_META[el];
          const val = Number(_creationDraft.crystalAlloc[el] || 0);
          return `
            <div class="creation-alloc-row">
              <strong style="font-size:12px;">${m.icon} ${m.label}屬</strong>
              <span style="font-size:11px;color:#90a4ae;">克${m.beats}・怕${m.weakTo}</span>
              <div class="creation-alloc-controls">
                <button type="button" class="creation-step-btn" data-action="creationStepCrystal" data-arg="${el}" data-arg2="-1" data-arg2-type="number" ${val <= 0 ? 'disabled' : ''}>-</button>
                <span class="creation-alloc-val">${val}</span>
                <button type="button" class="creation-step-btn" data-action="creationStepCrystal" data-arg="${el}" data-arg2="1" data-arg2-type="number" ${total >= targetTotal ? 'disabled' : ''}>+</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      <div class="creation-hint-box">${_buildCrystalCounterHint(_creationDraft.crystalAlloc)}</div>
    `;
    footer.innerHTML = `
      <button type="button" class="creation-nav-btn" id="btn-creation-prev" data-action="creationPrevStep">上一步</button>
      <button type="button" class="creation-nav-btn primary" id="btn-creation-next" data-action="creationNextStep" ${cCheck.valid ? '' : 'disabled'}>下一步</button>
    `;
  } else {
    const sCheck = validateCreationStats(_creationDraft.statAlloc);
    const total = sCheck.total;
    const targetTotal = cfg.statPointsTotal || 30;
    const maxPer = cfg.statMaxPerAttr ?? 15;
    const base = cfg.creationBaseStats || { vit: 22, str: 14, tgh: 14, spd: 21, mag: 8 };
    const labels = cfg.statLabels || { vit: '體力', str: '力量', tgh: '強度', spd: '速度', mag: '魔法' };
    const presets = cfg.statPresets || [];
    const previewUnit = {
      id: 'p1',
      lv: 1,
      jobId: 'traveler',
      baseStats: computeCreationBaseStats(_creationDraft.statAlloc),
      allocatedStats: { vit: 0, str: 0, tgh: 0, spd: 0, mag: 0 },
      innateCrystal: { ..._creationDraft.crystalAlloc }
    };
    const d = computeUnitDerivedStats(previewUnit, gameState.equipment);
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
        <span class="creation-section-label" style="margin:0;">初始屬性配點（單項上限 ${maxPer}）</span>
        <span style="font-size:12px;font-weight:800;color:${sCheck.valid ? '#69f0ae' : '#ffab91'};">已分配 ${total} / ${targetTotal}</span>
      </div>
      <div class="creation-btn-row">
        ${presets.map(p => `<button type="button" class="creation-choice-btn" id="btn-stat-preset-${p.id}" data-action="creationApplyStatPreset" data-arg="${p.id}">${p.name}</button>`).join('')}
      </div>
      <div class="creation-alloc-list">
        ${['vit', 'str', 'tgh', 'spd', 'mag'].map(k => {
          const val = Number(_creationDraft.statAlloc[k] || 0);
          const sumVal = base[k] + val;
          return `
            <div class="creation-alloc-row">
              <strong style="font-size:12px;">${labels[k]}</strong>
              <span style="font-size:11px;color:#90a4ae;">底 ${base[k]} + ${val} = <strong style="color:#fff;">${sumVal}</strong></span>
              <div class="creation-alloc-controls">
                <button type="button" class="creation-step-btn" data-action="creationStepStat" data-arg="${k}" data-arg2="-1" data-arg2-type="number" ${val <= 0 ? 'disabled' : ''}>-</button>
                <span class="creation-alloc-val">${val}</span>
                <button type="button" class="creation-step-btn" data-action="creationStepStat" data-arg="${k}" data-arg2="1" data-arg2-type="number" ${(val >= maxPer || total >= targetTotal) ? 'disabled' : ''}>+</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      <div class="creation-derived-grid" id="creation-derived-preview">
        <div class="creation-derived-pill">HP<strong>${d.maxHp}</strong></div>
        <div class="creation-derived-pill">MP<strong>${d.maxMp}</strong></div>
        <div class="creation-derived-pill">攻擊<strong>${d.atk}</strong></div>
        <div class="creation-derived-pill">防禦<strong>${d.def}</strong></div>
        <div class="creation-derived-pill">敏捷<strong>${d.agi}</strong></div>
        <div class="creation-derived-pill">精神<strong>${d.mnd}</strong></div>
        <div class="creation-derived-pill">回復<strong>${d.rec}</strong></div>
        <div class="creation-derived-pill">職業<strong>旅人</strong></div>
      </div>
    `;
    footer.innerHTML = `
      <button type="button" class="creation-nav-btn" id="btn-creation-prev" data-action="creationPrevStep">上一步</button>
      <button type="button" class="creation-nav-btn primary" id="btn-creation-complete" data-action="completeCharacterCreation" ${sCheck.valid ? '' : 'disabled'}>完成創角</button>
    `;
  }
}

export function creationSelectGender(gender) {
  _creationDraft.gender = gender === 'female' ? 'female' : 'male';
  _creationDraft.appearance.gender = _creationDraft.gender;
  soundFX.play('ui');
  renderCreationModal();
}

export function creationInputName(event, inputEl) {
  const el = inputEl || event?.target;
  if (!el) return;
  _creationDraft.name = el.value;
}

export function creationSelectAppearance(field, value) {
  if (!field) return;
  _creationDraft.appearance[field] = value;
  soundFX.play('ui');
  renderCreationModal();
}

export function creationApplyCrystalPreset(presetId) {
  const p = (GAME_DATA.creation?.crystalPresets || []).find(it => it.id === presetId);
  if (!p) return;
  _creationDraft.crystalAlloc = { earth: 0, water: 0, fire: 0, wind: 0, ...p.alloc };
  soundFX.play('ui');
  renderCreationModal();
}

export function creationStepCrystal(elem, delta) {
  const cfg = GAME_DATA.creation || {};
  const targetTotal = cfg.crystalPointsTotal || 10;
  const cur = Number(_creationDraft.crystalAlloc[elem] || 0);
  const total = Object.values(_creationDraft.crystalAlloc).reduce((s, v) => s + Number(v || 0), 0);
  const next = cur + Number(delta || 0);
  if (next < 0 || next > targetTotal) return;
  if (delta > 0 && total >= targetTotal) return;
  _creationDraft.crystalAlloc[elem] = next;
  soundFX.play('ui');
  renderCreationModal();
}

export function creationApplyStatPreset(presetId) {
  const p = (GAME_DATA.creation?.statPresets || []).find(it => it.id === presetId);
  if (!p) return;
  _creationDraft.statAlloc = { vit: 0, str: 0, tgh: 0, spd: 0, mag: 0, ...p.alloc };
  soundFX.play('ui');
  renderCreationModal();
}

export function creationStepStat(statKey, delta) {
  const cfg = GAME_DATA.creation || {};
  const targetTotal = cfg.statPointsTotal || 30;
  const maxPer = cfg.statMaxPerAttr ?? 15;
  const cur = Number(_creationDraft.statAlloc[statKey] || 0);
  const total = Object.values(_creationDraft.statAlloc).reduce((s, v) => s + Number(v || 0), 0);
  const next = cur + Number(delta || 0);
  if (next < 0 || next > maxPer) return;
  if (delta > 0 && total >= targetTotal) return;
  _creationDraft.statAlloc[statKey] = next;
  soundFX.play('ui');
  renderCreationModal();
}

export function creationPrevStep() {
  if (_creationDraft.step > 1) {
    _creationDraft.step -= 1;
    soundFX.play('ui');
    renderCreationModal();
  }
}

export function creationNextStep() {
  if (_creationDraft.step === 1) {
    _creationDraft.name = sanitizeCreationName(_creationDraft.name);
  } else if (_creationDraft.step === 3) {
    if (!validateCreationCrystal(_creationDraft.crystalAlloc).valid) return;
  }
  if (_creationDraft.step < 4) {
    _creationDraft.step += 1;
    soundFX.play('ui');
    renderCreationModal();
  }
}

export function completeCharacterCreation() {
  const p1 = rt.partyState[0];
  if (!p1) return { ok: false, reason: '找不到玩家單位' };
  const payload = {
    name: sanitizeCreationName(_creationDraft.name),
    gender: _creationDraft.gender,
    appearance: { ..._creationDraft.appearance, gender: _creationDraft.gender },
    crystalAlloc: { ..._creationDraft.crystalAlloc },
    statAlloc: { ..._creationDraft.statAlloc }
  };
  const res = applyCreationToPlayer(p1, payload, gameState.equipment);
  if (!res.ok) return res;

  // 同步探索與戰鬥玩家 Sprite 外觀
  const meshes = [rt.owPartyMembers?.[0]?.mesh, p1.mesh].filter(Boolean);
  refreshPlayerSpriteSheet(p1.appearance, meshes);

  gameState.creationCompleted = true;
  closeCharacterCreation();
  soundFX.play('camp_rest');
  renderPartyPanel();
  showBanner(`✨ 歡迎旅人【${p1.name}】踏上旅程！用 WASD 或左下方向鍵探索荒漠營地與幽暗遺跡！`);
  return res;
}

export function gmSkipCreation() {
  _creationDraft = _defaultCreationDraft();
  return completeCharacterCreation();
}


export function setBattleEntranceEnabled(flag) {
  const s = ensureGameSettings();
  s.battleEntranceEnabled = Boolean(flag);
  if (typeof renderSettingsModal === 'function') renderSettingsModal();
  return s.battleEntranceEnabled;
}

export function toggleBattleEntranceEnabled() {
  const s = ensureGameSettings();
  const next = s.battleEntranceEnabled === false;
  setBattleEntranceEnabled(next);
  soundFX.play('ui');
  showBanner(next ? '🎬 已開啟戰鬥入場演出（開戰時可點擊或按鍵跳過）' : '⚡ 已關閉戰鬥入場演出（開戰立即入陣）');
  return next;
}

export function setBattleCameraEnabled(flag) {
  const s = ensureGameSettings();
  s.battleCameraEnabled = Boolean(flag);
  if (typeof renderSettingsModal === 'function') renderSettingsModal();
  return s.battleCameraEnabled;
}

export function toggleBattleCameraEnabled() {
  const s = ensureGameSettings();
  const next = s.battleCameraEnabled === false;
  setBattleCameraEnabled(next);
  soundFX.play('ui');
  showBanner(next ? '🎥 已開啟戰鬥鏡頭效果（揀指令推近與選目標跟移）' : '🎥 已關閉戰鬥鏡頭效果（固定基準鏡頭）');
  return next;
}

export function setReducedMotionEnabled(flag) {
  const s = ensureGameSettings();
  s.reducedMotion = Boolean(flag);
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.toggle('reduced-motion', s.reducedMotion);
  }
  if (typeof renderSettingsModal === 'function') renderSettingsModal();
  return s.reducedMotion;
}

export function toggleReducedMotionEnabled() {
  const s = ensureGameSettings();
  const next = !s.reducedMotion;
  setReducedMotionEnabled(next);
  soundFX.play('ui');
  showBanner(next ? '🫧 已開啟減少動態效果（遇敵黑屏直入、入場鏡頭固定中央）' : '🌀 已關閉減少動態效果（恢復漩渦過場與入場運鏡）');
  return next;
}

export async function gmToggleStressMap() {
  if (typeof closeSettingsModal === 'function') closeSettingsModal();
  if (gameState.activeChunkMap) {
    await exitChunkMapZone();
  } else {
    if (gameState.ui) gameState.ui.devToolsVisible = true;
    await enterChunkMapZone('stress_300');
  }
  if (typeof renderSettingsModal === 'function') renderSettingsModal();
}

export async function gmTriggerEliteBattle() {
  closeFieldBagModal(true);
  if (typeof window !== 'undefined' && typeof window.triggerRandomEncounter === 'function') {
    return await window.triggerRandomEncounter({ count: 1, isElite: true });
  }
  return { ok: false };
}

export async function gmTriggerAmbushBattle() {
  closeFieldBagModal(true);
  if (typeof window !== 'undefined' && typeof window.triggerRandomEncounter === 'function') {
    return await window.triggerRandomEncounter({ count: 6, isAmbush: true });
  }
  return { ok: false };
}

// =========================================================================
// B.2.2c1: 基礎 NPC 對話與店舖購買系統（獨立於營火商店，零原生彈窗）
// =========================================================================
let _npcDialogState = {
  open: false,
  npc: null,
  mode: 'talk',
  shopId: null,
  lineIdx: 0,
  feedback: '',
  feedbackWarn: false
};

export function isNpcDialogOpen() {
  const el = document.getElementById('npc-dialog-modal');
  return Boolean(_npcDialogState.open && el && el.classList.contains('open'));
}

export function openNpcDialog(opts = {}) {
  if ((typeof rt.isTransitioning !== 'undefined' && rt.isTransitioning) || gameState.mode !== 'OVERWORLD') {
    return { ok: false, reason: 'not_overworld' };
  }
  if (typeof isCampfireModalOpen === 'function' && isCampfireModalOpen()) closeCampfireModal();
  if (typeof isFieldBagModalOpen === 'function' && isFieldBagModalOpen()) closeFieldBagModal(true);
  if (typeof isPlayerModalOpen === 'function' && isPlayerModalOpen()) closePlayerModal(true);
  if (typeof isPetModalOpen === 'function' && isPetModalOpen()) closePetModal(true);
  if (typeof isPartyModalOpen === 'function' && isPartyModalOpen()) closePartyModal(true);
  if (typeof isVictoryModalOpen === 'function' && isVictoryModalOpen()) closeVictoryModal(true);
  if (typeof isSettingsModalOpen === 'function' && isSettingsModalOpen()) closeSettingsModal(true);

  if (typeof owKeys !== 'undefined') owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  if (typeof resetOverworldJoystick === 'function') resetOverworldJoystick();

  const shopId = opts.shopId || opts.npc?.shopId || null;
  const shopCfg = shopId ? GAME_DATA.shops?.[shopId] : null;
  const mode = (opts.mode === 'shop' && shopCfg) ? 'shop' : 'talk';
  const npc = opts.npc || {
    id: shopId || 'npc',
    name: shopCfg?.keeperName || '旅人',
    dialog: shopCfg ? [shopCfg.greeting] : ['願風指引你的旅程。']
  };

  _npcDialogState = {
    open: true,
    npc,
    mode,
    shopId: shopCfg ? shopCfg.id : null,
    lineIdx: 0,
    feedback: '',
    feedbackWarn: false
  };

  const el = document.getElementById('npc-dialog-modal');
  if (el) el.classList.add('open');
  if (!opts.silent && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  renderNpcDialog();
  return { ok: true, mode, npcId: npc.id, shopId: _npcDialogState.shopId };
}

export function closeNpcDialog(silent = false) {
  const el = document.getElementById('npc-dialog-modal');
  const wasOpen = Boolean(_npcDialogState.open || (el && el.classList.contains('open')));
  _npcDialogState.open = false;
  if (el) el.classList.remove('open');
  if (!silent && wasOpen && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
  return { ok: true, wasOpen };
}

export function nextNpcDialogLine() {
  if (!_npcDialogState.open || !_npcDialogState.npc) return;
  const lines = Array.isArray(_npcDialogState.npc.dialog) && _npcDialogState.npc.dialog.length > 0
    ? _npcDialogState.npc.dialog
    : ['……'];
  if (_npcDialogState.lineIdx + 1 < lines.length) {
    _npcDialogState.lineIdx += 1;
    if (typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('ui');
    renderNpcDialog();
  } else {
    closeNpcDialog();
  }
}

export function buyFromNpcShop(itemId, qty = 1, shopIdOverride = null, silent = false) {
  const shopId = shopIdOverride || _npcDialogState.shopId || 'desert_item_shop';
  const shopCfg = GAME_DATA.shops?.[shopId];
  if (!shopCfg || !Array.isArray(shopCfg.catalog)) {
    return { ok: false, reason: 'shop_not_found' };
  }
  const entry = shopCfg.catalog.find((c) => c.id === itemId);
  if (!entry) {
    return { ok: false, reason: 'item_not_found' };
  }
  const count = Math.max(1, Math.floor(Number(qty || 1)));
  const totalCost = entry.price * count;

  if (gameState.gold < totalCost) {
    const warnMsg = `💰 金幣不足！購買【${entry.name}】需要 $${totalCost}，目前僅有 $${gameState.gold}。`;
    _npcDialogState.feedback = warnMsg;
    _npcDialogState.feedbackWarn = true;
    if (!silent && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('error');
    if (!silent && typeof showBanner === 'function') showBanner(warnMsg);
    if (_npcDialogState.open) renderNpcDialog();
    return { ok: false, reason: 'insufficient_gold', needed: totalCost, gold: gameState.gold };
  }

  gameState.gold -= totalCost;
  let newStock = 0;
  if (entry.kind === 'seal_card') {
    gameState.sealCards = (gameState.sealCards || 0) + count;
    newStock = gameState.sealCards;
  } else {
    if (!gameState.inventory) gameState.inventory = {};
    const key = entry.itemId || entry.id;
    gameState.inventory[key] = (gameState.inventory[key] || 0) + count;
    newStock = gameState.inventory[key];
  }

  const okMsg = `✅ 已購買【${entry.name}】×${count}（花費 $${totalCost}，目前持有 ${newStock}）`;
  _npcDialogState.feedback = okMsg;
  _npcDialogState.feedbackWarn = false;

  const goldEl = document.getElementById('ow-gold-count');
  if (goldEl) goldEl.innerText = `$${gameState.gold}`;
  const cardEl = document.getElementById('ow-card-count');
  if (cardEl) cardEl.innerText = gameState.sealCards;
  if (typeof renderPartyPanel === 'function') renderPartyPanel();
  if (!silent && typeof soundFX !== 'undefined' && soundFX.play) soundFX.play('heal');
  if (!silent && typeof showBanner === 'function') showBanner(okMsg);
  if (_npcDialogState.open) renderNpcDialog();

  return { ok: true, itemId: entry.id, qty: count, cost: totalCost, gold: gameState.gold, stock: newStock };
}

export function renderNpcDialog() {
  const titleEl = document.getElementById('npc-dialog-title');
  const walletEl = document.getElementById('npc-wallet-label');
  const bodyEl = document.getElementById('npc-dialog-body');
  const hintEl = document.getElementById('npc-dialog-hint');
  if (!bodyEl || !_npcDialogState.npc) return;

  const npc = _npcDialogState.npc;
  const shopCfg = _npcDialogState.shopId ? GAME_DATA.shops?.[_npcDialogState.shopId] : null;
  const isShop = _npcDialogState.mode === 'shop' && Boolean(shopCfg);

  if (titleEl) {
    titleEl.textContent = isShop ? `🛍️ ${shopCfg.name}` : `💬 ${npc.name}`;
  }
  if (walletEl) {
    walletEl.textContent = `💰 $${gameState.gold} · 🃏 ${gameState.sealCards} 張`;
  }
  if (hintEl) {
    hintEl.textContent = isShop ? '點擊購買即可即時入袋 · 按 [ESC] 關閉' : '點擊下一句或按 [ESC] 關閉';
  }

  const lines = Array.isArray(npc.dialog) && npc.dialog.length > 0 ? npc.dialog : [shopCfg?.greeting || '歡迎光臨！'];
  const curIdx = Math.min(_npcDialogState.lineIdx, lines.length - 1);
  const curText = lines[curIdx];

  let dialogHtml = `
    <div class="npc-dialog-bubble">
      <div class="npc-speaker-name">${npc.name}</div>
      <div class="npc-dialog-text">${curText}</div>
      ${!isShop && lines.length > 1 ? `
        <div class="npc-dialog-pager">
          <span style="font-size:10.5px;color:#90a4ae;">${curIdx + 1} / ${lines.length}</span>
          <button type="button" class="mini-action-btn gold" data-action="nextNpcDialogLine">${curIdx + 1 < lines.length ? '下一句 ▸' : '結束對話'}</button>
        </div>
      ` : ''}
    </div>
  `;

  if (isShop && shopCfg) {
    const fbHtml = _npcDialogState.feedback
      ? `<div class="npc-shop-feedback ${_npcDialogState.feedbackWarn ? 'warn' : ''}">${_npcDialogState.feedback}</div>`
      : '';
    const rowsHtml = shopCfg.catalog.map((entry) => {
      const owned = entry.kind === 'seal_card'
        ? (gameState.sealCards || 0)
        : (gameState.inventory?.[entry.itemId || entry.id] || 0);
      const canAfford = gameState.gold >= entry.price;
      return `
        <div class="npc-shop-row">
          <div class="npc-shop-info">
            <div class="npc-shop-name-line">
              <span>${entry.name}</span>
              <span class="npc-shop-stock">持有 ${owned}</span>
            </div>
            <div class="npc-shop-desc">${entry.desc}</div>
          </div>
          <button type="button" class="npc-buy-btn ${canAfford ? '' : 'poor'}" data-action="buyFromNpcShop" data-arg="${entry.id}">買入 $${entry.price}</button>
        </div>
      `;
    }).join('');
    bodyEl.innerHTML = `${dialogHtml}${fbHtml}<div class="npc-shop-list">${rowsHtml}</div>`;
  } else {
    bodyEl.innerHTML = dialogHtml;
  }
}
