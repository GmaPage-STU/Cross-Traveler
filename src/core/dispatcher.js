import { ITEM_CATALOG } from '../data/gameData.js';
import { GAME_RULES, buildSyntheticSkillMeta, getActionPriority, soundFX } from '../data/rules.js';
import { actions, hooks } from './hooks.js';
import { gameState, rt } from './state.js';

export const CommandDispatcher = {
  turnLog: { turn: 1, commands: {} },

  resetTurn(turn) {
    this.turnLog = { turn, commands: {} };
  },

  ensurePlayerEntry(playerId, source = 'local') {
    if (!this.turnLog.commands) this.turnLog.commands = {};
    if (!this.turnLog.commands[playerId]) {
      this.turnLog.commands[playerId] = { boost: 0, actions: [], source };
    }
    return this.turnLog.commands[playerId];
  },

  resolveSlotMeta(playerId, actionRef) {
    if (actionRef.isPet) return { slot: 'pet', index: 0 };
    const unit = rt.partyState.find(p => p.id === playerId);
    const idx = unit && Array.isArray(unit.plannedActions) ? unit.plannedActions.indexOf(actionRef) : 0;
    return { slot: 'unit', index: idx >= 0 ? idx : 0 };
  },

  buildSpecialSkill(actData) {
    if (actData.type === 'item' || (actData.itemId && ITEM_CATALOG[actData.itemId])) {
      const def = ITEM_CATALOG[actData.itemId];
      if (!def) return null;
      return buildSyntheticSkillMeta('item', {
        id: `item_${def.id}`,
        name: `道具:${def.name}`,
        itemId: def.id,
        icon: def.icon,
        desc: def.desc
      });
    }
    if (actData.type === 'seal' || actData.skillId === 's_seal_card') {
      return buildSyntheticSkillMeta('seal');
    }
    if (actData.type === 'guard' || actData.skillId === 's_guard_stance') {
      return buildSyntheticSkillMeta('guard');
    }
    return null;
  },

  submit(playerId, actionRef, payload, source = 'local') {
    if (!actionRef || !payload || !payload.skill) return false;
    actionRef.submittedBy = playerId;
    actionRef.source = source;
    actionRef.skill = payload.skill;
    if (payload.targetId !== undefined) actionRef.targetId = payload.targetId;
    if (payload.allyTargetId !== undefined) actionRef.allyTargetId = payload.allyTargetId;

    const entry = this.ensurePlayerEntry(playerId, source);
    entry.source = source;
    const { slot, index } = this.resolveSlotMeta(playerId, actionRef);
    const record = {
      slot,
      index,
      type: payload.skill.isItem ? 'item' : (payload.skill.isSeal ? 'seal' : 'skill'),
      skillId: payload.skill.id || null,
      itemId: payload.skill.isItem ? payload.skill.itemId : null,
      targetId: actionRef.targetId || null,
      allyTargetId: actionRef.allyTargetId || null,
      source
    };

    const existingIdx = entry.actions.findIndex(a => a.slot === slot && a.index === index);
    if (existingIdx >= 0) {
      entry.actions[existingIdx] = record;
    } else {
      entry.actions.push(record);
    }
    return true;
  },

  updateTarget(playerId, actionRef, targetPatch, source = 'local') {
    if (!actionRef || !targetPatch) return false;
    if (targetPatch.targetId !== undefined) actionRef.targetId = targetPatch.targetId;
    if (targetPatch.allyTargetId !== undefined) actionRef.allyTargetId = targetPatch.allyTargetId;

    const entry = this.ensurePlayerEntry(playerId, source);
    const { slot, index } = this.resolveSlotMeta(playerId, actionRef);
    const existing = entry.actions.find(a => a.slot === slot && a.index === index);
    if (existing) {
      if (targetPatch.targetId !== undefined) existing.targetId = targetPatch.targetId;
      if (targetPatch.allyTargetId !== undefined) existing.allyTargetId = targetPatch.allyTargetId;
      existing.source = source;
    } else if (actionRef.skill) {
      this.submit(playerId, actionRef, {
        skill: actionRef.skill,
        targetId: actionRef.targetId,
        allyTargetId: actionRef.allyTargetId
      }, source);
    }
    return true;
  },

  setBoost(playerUnit, boostLevel, source = 'local') {
    if (!playerUnit) return 0;
    const clamped = Math.max(0, Math.min(GAME_RULES.combat.maxBoostLevel, Math.min(playerUnit.bp || 0, boostLevel)));
    playerUnit.boostLevel = clamped;
    const entry = this.ensurePlayerEntry(playerUnit.id, source);
    entry.boost = clamped;
    entry.source = source;
    return clamped;
  },

  // Sprint 5 多人連線封包接口：完整支援技能、道具、封印卡、寵物指令與 BP 增幅
  applyRemotePacket(packet) {
    if (!packet || !packet.playerId || rt.isExecuting) return false;
    const unit = rt.partyState.find(p => p.id === packet.playerId && p.hp > 0);
    if (!unit) return false;

    if (typeof packet.boost === 'number') {
      this.setBoost(unit, packet.boost, 'remote');
    }

    if (Array.isArray(packet.actions)) {
      let unitActionCursor = 0;
      packet.actions.forEach((actData) => {
        if (!actData) return;
        if (actData.slot === 'pet') {
          if (unit.hasPet && unit.pet && unit.pet.hp > 0) {
            if (!unit.pet.plannedAction) {
              unit.pet.plannedAction = { actor: unit.pet, owner: unit, isPet: true };
            }
            const petSk = unit.pet.skills.find(s => s.id === actData.skillId) || unit.pet.skills[0];
            this.submit(unit.id, unit.pet.plannedAction, {
              skill: petSk,
              targetId: actData.targetId || rt.currentTargetId,
              allyTargetId: actData.allyTargetId
            }, 'remote');
          }
          return;
        }

        const slotIdx = typeof actData.index === 'number' ? actData.index : unitActionCursor;
        unitActionCursor++;
        if (!unit.plannedActions) unit.plannedActions = [];
        if (!unit.plannedActions[slotIdx]) {
          unit.plannedActions[slotIdx] = { actor: unit, isPet: false };
        }

        const specialSk = this.buildSpecialSkill(actData);
        const resolvedSkill = specialSk || unit.skills.find(s => s.id === actData.skillId) || unit.skills[0];
        this.submit(unit.id, unit.plannedActions[slotIdx], {
          skill: resolvedSkill,
          targetId: actData.targetId || rt.currentTargetId,
          allyTargetId: actData.allyTargetId
        }, 'remote');
      });
    }

    if (gameState.mode === 'BATTLE') {
      hooks.renderPartyPanel();
      hooks.renderCommandDrawer();
    }
    return true;
  },

  // 將本回合所有已提交指令彙整為依敏捷＋行動優先度排序的執行佇列 (含微幅亂敏)
  buildTurnQueue(partyList, enemyList, rngFn = Math.random) {
    const queue = [];
    partyList.forEach(p => {
      if (p.inParty === false || p.hp <= 0) return;
      const boostLv = p.boostLevel || 0;
      p.bp = Math.max(0, p.bp - boostLv);

      (p.plannedActions || []).forEach((act, idx) => {
        const prio = getActionPriority(act.skill);
        queue.push({
          ...act,
          boostLv: idx === 0 ? boostLv : Math.max(0, boostLv - 1),
          actionPriority: prio,
          sortAgi: p.agi + prio + (Math.floor(rngFn() * 3) - 1) - idx
        });
      });
      if (p.hasPet && p.pet && p.pet.hp > 0 && p.pet.plannedAction) {
        const petPrio = getActionPriority(p.pet.plannedAction.skill);
        queue.push({
          ...p.pet.plannedAction,
          boostLv: 0,
          actionPriority: petPrio,
          sortAgi: p.pet.agi + petPrio + (Math.floor(rngFn() * 3) - 1)
        });
      }
    });

    enemyList.forEach(e => {
      if (e.hp > 0) {
        const ePrio = getActionPriority(e, { isEnemy: true, actor: e, charging: Boolean(e.charging) });
        queue.push({
          actor: e,
          isEnemy: true,
          actionPriority: ePrio,
          sortAgi: e.agi + ePrio + (Math.floor(rngFn() * 3) - 1)
        });
      }
    });

    queue.sort((a, b) => b.sortAgi - a.sortAgi);
    return queue;
  },

  getTurnSnapshot() {
    return JSON.parse(JSON.stringify(this.turnLog));
  }
};

// 掛載至全域，方便於瀏覽器 Console 執行 CommandDispatcher.getTurnSnapshot() 與連線模擬測試
// 任務 1.4 開發測試接口：模擬遠端玩家發送 JSON 指令封包 (預設幫 P2 烏嚕灌入 BP 並施放乾坤一擲)
export function debugTestRemotePacket(customPacket = null) {
  if (gameState.mode !== 'BATTLE') {
    const hint = { ok: false, reason: '請先進入任意戰鬥 (可點擊「⚔️ 直衝本區 BOSS 戰」) 再呼叫 debugTestRemotePacket()' };
    console.warn('[RemotePacketTest]', hint.reason);
    return hint;
  }
  if (rt.isExecuting) {
    const hint = { ok: false, reason: '目前正在演出回合動畫，請等待下個指令階段再測試' };
    console.warn('[RemotePacketTest]', hint.reason);
    return hint;
  }

  const target = rt.enemyState.find(e => e.hp > 0);
  const p2 = rt.partyState.find(p => p.id === 'p2');
  if (p2 && p2.bp < 2) p2.bp = 2; // 確保測試時有足夠 BP 驗證 Boost 寫入

  const packet = customPacket || {
    playerId: 'p2',
    boost: 2,
    actions: [
      { slot: 'unit', index: 0, type: 'skill', skillId: 's_qiankun', targetId: target?.id || rt.currentTargetId },
      { slot: 'unit', index: 1, type: 'skill', skillId: 's_earth', targetId: target?.id || rt.currentTargetId }
    ]
  };

  const ok = CommandDispatcher.applyRemotePacket(packet);
  const unit = rt.partyState.find(p => p.id === packet.playerId);
  if (ok && unit?.mesh) {
    soundFX.play('boost');
    hooks.spawnSpeechBubble(unit.mesh.position, '「🌐 遠端指令封包已同步！」', 0);
    hooks.showBanner(`🌐 遠端連線封包測試成功：已覆寫【${unit.name}】BP+${unit.boostLevel} 行動！可按「攻擊開始」驗證執行！`);
  }

  const snapshot = CommandDispatcher.getTurnSnapshot();
  console.log('[RemotePacketTest] 套用結果:', { ok, packet, snapshot });
  return { ok, appliedPacket: packet, snapshot };
}
