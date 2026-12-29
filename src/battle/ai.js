import * as THREE from 'three';
import { GAME_DATA } from '../data/gameData.js';
import { GAME_RULES, buildSyntheticSkillMeta, ensureStatuses, getUnitBasicAttack, hasInterceptablePhysicalMeleeThreat, isAllyGuardSkill, isBuffSkill, isHealSkill, isNonAttackSkill, isSelfDefendSkill, soundFX } from '../data/rules.js';
import { hooks } from '../core/hooks.js';
import { gameState, rt } from '../core/state.js';
import { CommandDispatcher } from '../core/dispatcher.js';
import { projectToScreen } from '../scene/threeScene.js';

export function getResolvedAIProfile(aiType) {
  const root = GAME_DATA.aiProfiles || {};
  const def = root.defaults || {};
  const job = (aiType && root[aiType]) ? root[aiType] : {};
  return {
    ...def,
    ...job,
    sealProtection: { ...(def.sealProtection || {}), ...(job.sealProtection || {}) },
    statusReaction: { ...(def.statusReaction || {}), ...(job.statusReaction || {}) },
    boostRules: { ...(def.boostRules || {}), ...(job.boostRules || {}) },
    captainOrders: { ...(def.captainOrders || {}), ...(job.captainOrders || {}) },
    petSynergy: { ...(def.petSynergy || {}), ...(job.petSynergy || {}) },
    barks: { ...(job.barks || {}) }
  };
}
export function buildAIGuardSkill(isPet = false) {
  return buildSyntheticSkillMeta('guard', {
    desc: isPet
      ? '本回合承受傷害減為 2/3'
      : '本回合承受傷害減為 2/3，並額外回復 +1 BP'
  });
}

export function getCaptainPlannedSealTargetId() {
  const captain = Array.isArray(rt.partyState) ? rt.partyState.find(u => u && !u.isAI && u.inParty !== false && u.hp > 0) : null;
  if (!captain || !Array.isArray(captain.plannedActions)) return null;
  const sealAct = captain.plannedActions.find(a => a && a.skill && (a.skill.isSeal || a.skill.id === 's_seal_card'));
  return sealAct ? (sealAct.targetId || null) : null;
}
export function getShortEnemyLabel(targetId) {
  if (!targetId || !Array.isArray(rt.enemyState)) return '';
  const e = rt.enemyState.find(en => en && en.id === targetId);
  if (!e || !e.name) return '';
  const trailingMatch = e.name.match(/\s+([A-Z])$/);
  const suffix = e.letterSuffix || (trailingMatch ? trailingMatch[1] : '');
  const rawBase = (e.baseName || e.name)
    .replace(/\s+[A-Z]$/, '')
    .replace(/\s*\(BOSS\)/g, '')
    .replace(/法老侍從・|法老護衛・|荒漠狂暴|遺跡暗黑|遺跡武裝|劇毒|古代|暗影/g, '')
    .trim();
  const shortBase = rawBase.slice(0, 5) || e.name.replace(/\s+[A-Z]$/, '').slice(0, 4);
  return suffix ? `${shortBase} ${suffix}` : shortBase;
}

export function formatActionPreview(act) {
  if (!act || !act.skill) return '-';
  const sk = act.skill;
  if (isAllyGuardSkill(sk)) {
    const allyId = act.allyTargetId || act.targetId || act.owner?.id;
    const ally = typeof hooks.findPartyUnitById === 'function' ? hooks.findPartyUnitById(allyId) : null;
    const allyLabel = ally && ally.name ? ally.name : '隊友';
    return `${sk.name} → ${allyLabel}`;
  }
  if (isSelfDefendSkill(sk) || isBuffSkill(sk)) return sk.name;
  if (isHealSkill(sk)) return `${sk.name} → 全隊`;
  if (sk.isItem) {
    const itemName = String(sk.name || '').replace(/^道具[:：]\s*/, '');
    const ally = typeof hooks.findPartyUnitById === 'function' ? hooks.findPartyUnitById(act.allyTargetId) : null;
    const allyLabel = ally && ally.name ? ally.name.slice(0, 3) : '隊友';
    return `道具・${itemName} → ${allyLabel}`;
  }
  if (sk.isSeal) {
    const enLabel = getShortEnemyLabel(act.targetId);
    return enLabel ? `封印卡 → ${enLabel}` : sk.name;
  }
  if (sk.isAllyAttack) {
    const ally = typeof hooks.findPartyUnitById === 'function' ? hooks.findPartyUnitById(act.allyTargetId) : null;
    const allyLabel = ally && ally.name ? ally.name.slice(0, 3) : '隊友';
    return `攻擊 → ${allyLabel}`;
  }
  if (sk.aoe) return `${sk.name} → 全體`;
  const enLabel = getShortEnemyLabel(act.targetId);
  const isBasicAtk = sk.id === 's_atk' || sk.id === 'basic_attack' || sk.isBasicAttack || sk.name === '普通攻擊' || sk.name === '攻擊';
  const label = isBasicAtk ? '攻擊' : sk.name;
  return enLabel ? `${label} → ${enLabel}` : label;
}
export function formatAIBark(profile, key, vars = {}) {
  const barks = (profile && profile.barks) || {};
  let tpl = barks[key] || barks.normal || '「鎖定目標，準備行動！」';
  Object.keys(vars).forEach(k => {
    tpl = tpl.replace(new RegExp(`\\{${k}\\}`, 'g'), String(vars[k] ?? ''));
  });
  return tpl;
}

export function getUnitUsableSkills(unit, mpFloor = 0, opts = {}) {
  const all = Array.isArray(unit?.skills) ? unit.skills : [];
  const allowAoe = opts.allowAoe !== false;
  const maxMpCost = typeof opts.maxMpCost === 'number' ? opts.maxMpCost : Infinity;
  return all.filter(s => {
    if (!s || isNonAttackSkill(s)) return false;
    if (!allowAoe && s.aoe) return false;
    if ((s.mp || 0) > (unit.mp || 0)) return false;
    if ((s.mp || 0) > 0 && ((unit.mp || 0) - (s.mp || 0)) < mpFloor) return false;
    if ((s.mp || 0) > maxMpCost) return false;
    return true;
  });
}

export function findBasicZeroMpAttack(unit) {
  const basic = getUnitBasicAttack(unit);
  if (basic && !isNonAttackSkill(basic)) return basic;
  const all = Array.isArray(unit?.skills) ? unit.skills : [];
  return all.find(s => s && (s.mp || 0) === 0 && !isNonAttackSkill(s))
    || all.find(s => s && !isNonAttackSkill(s))
    || all[0];
}

export function pickBestTargetByProfile(profile, candidates, unit, forcedTargetId, mpFloor, allowAoe, rngFn) {
  if (!candidates || candidates.length === 0) return null;
  const usable = getUnitUsableSkills(unit, mpFloor, { allowAoe });
  const forcedEnemy = forcedTargetId ? candidates.find(e => e.id === forcedTargetId) : null;

  for (const criterion of (profile.targetPriority || [])) {
    if (criterion === 'chargingBoss') {
      const cb = candidates.find(e => e.isBoss && e.charging && !e.broken);
      if (cb) return cb;
    } else if (criterion === 'focusOrder') {
      if (forcedEnemy) return forcedEnemy;
    } else if (criterion === 'broken') {
      const br = candidates.find(e => e.broken);
      if (br) return br;
    } else if (criterion === 'weakness') {
      const weakHits = candidates.filter(e =>
        !e.broken && usable.some(s => Array.isArray(e.weaknesses) && e.weaknesses.includes(s.type))
      );
      if (weakHits.length > 0) {
        weakHits.sort((a, b) => a.shield - b.shield || a.hp - b.hp);
        return weakHits[0];
      }
    } else if (criterion === 'lowestShield') {
      const sorted = [...candidates].sort((a, b) => a.shield - b.shield || a.hp - b.hp);
      if (sorted.length > 1 && profile.personalityVariance > 0 && rngFn() < profile.personalityVariance * 0.5 && sorted[1].shield === sorted[0].shield) {
        return sorted[1];
      }
      return sorted[0];
    } else if (criterion === 'lowestHp') {
      const sorted = [...candidates].sort((a, b) => a.hp - b.hp);
      return sorted[0];
    }
  }
  return candidates[0];
}

export function pickSkillForTarget(unit, target, candidates, mpFloor, opts = {}) {
  const allowAoe = opts.allowAoe !== false;
  const maxMpCost = typeof opts.maxMpCost === 'number' ? opts.maxMpCost : Infinity;
  const preferBreak = Boolean(opts.preferBreak);
  const preferBurst = Boolean(opts.preferBurst);
  const preferAoe = Boolean(opts.preferAoe);
  const rngFn = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const variance = opts.variance || 0;

  const usable = getUnitUsableSkills(unit, mpFloor, { allowAoe, maxMpCost });
  const basic = findBasicZeroMpAttack(unit);
  if (usable.length === 0) return basic;

  const weaknesses = Array.isArray(target?.weaknesses) ? target.weaknesses : [];
  const scored = usable.map(s => {
    const hits = s.hits || 1;
    const isWeak = weaknesses.includes(s.type);
    const aoeCount = s.aoe ? candidates.length : 1;
    let score = (s.mult || 1.0) * hits * (s.aoe ? (1 + (aoeCount - 1) * 0.45) : 1.0);
    if (isWeak && !target?.broken) score += 2.2 + hits * 0.8;
    if (preferBreak && isWeak) score += 3.5 + hits * 1.1;
    if (preferBurst && target?.broken) score += (s.mult || 1.0) * hits * 1.4;
    if (preferAoe && s.aoe && candidates.length >= 2) score += 2.6;
    if (s.aoe && candidates.length === 1 && !isWeak) score -= 0.8;
    if (variance > 0) score += (rngFn() - 0.5) * variance * 1.2;
    return { skill: s, score, isWeak };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].skill || basic;
}

export function decideAIPetAction(p, profile, masterActionType, masterTarget, safeCandidates, chargingBoss, sealActive) {
  if (!p.hasPet || !p.pet || p.pet.hp <= 0) return;
  const pet = p.pet;
  const syn = profile.petSynergy || {};
  const guardSkill = pet.skills.find(s => isAllyGuardSkill(s));
  const basicAtk = getUnitBasicAttack(pet);
  const rawAttackSkills = pet.skills.filter(s => s && !isNonAttackSkill(s) && (s.mp || 0) <= (pet.mp || 0));
  const attackSkills = basicAtk ? [basicAtk, ...rawAttackSkills] : rawAttackSkills;
  const fallbackAtk = basicAtk || rawAttackSkills[0] || pet.skills[0];

  let chosenSkill = fallbackAtk;
  let chosenTarget = masterTarget || safeCandidates[0] || rt.enemyState.find(e => e.hp > 0);

  // 檢查是否已有其他我方寵物護衛同一主人，避免重複浪費護衛
  const ownerAlreadyGuarded = Array.isArray(rt.partyState) && rt.partyState.some(m =>
    m && m.inParty !== false && m.hasPet && m.pet && m.pet.hp > 0 && m.pet.id !== pet.id &&
    m.pet.plannedAction && isAllyGuardSkill(m.pet.plannedAction.skill) &&
    (m.pet.plannedAction.allyTargetId === p.id || m.pet.plannedAction.targetId === p.id)
  );
  // 僅當場上存在可攔截的單體物理近戰敵人（非蓄力、非破防）時才啟用護衛擋刀
  const hasPhysicalMeleeThreat = hasInterceptablePhysicalMeleeThreat(rt.enemyState || []);
  const canGuardOwner = Boolean(guardSkill && hasPhysicalMeleeThreat && !ownerAlreadyGuarded);

  const submitPetGuard = (skillObj, allyId) => {
    pet.plannedAction = { actor: pet, owner: p, isPet: true };
    CommandDispatcher.submit(p.id, pet.plannedAction, {
      skill: skillObj,
      targetId: allyId,
      allyTargetId: allyId
    }, 'ai');
  };

  // 1. 封印保護：無其他安全目標時，避免誤殺封印目標（有物理近戰威脅則護衛主人，否則改自保防禦姿態）
  if (sealActive && safeCandidates.length === 0) {
    if (canGuardOwner) {
      submitPetGuard(guardSkill, p.id);
    } else {
      submitPetGuard(buildAIGuardSkill(true), pet.id);
    }
    return;
  }

  // 2. 主人低血線或支援回合時，僅在存在單體物理近戰威脅且無人重複護衛時才施放護衛（不因 BOSS 蓄力全體魔法而護衛）
  const ownerHpRatio = p.hp / Math.max(1, p.maxHp);
  const needOwnerGuard = canGuardOwner && (syn.guardOwnerHpRatio > 0 && ownerHpRatio < syn.guardOwnerHpRatio);

  if (masterActionType === 'heal' || masterActionType === 'defend') {
    if (syn.onMasterSupport === 'guard' && canGuardOwner) {
      chosenSkill = guardSkill;
    } else if (syn.onMasterSupport === 'finish' && safeCandidates.length > 0) {
      const lowTarget = [...safeCandidates].sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
      if (lowTarget && (lowTarget.hp / lowTarget.maxHp) <= (syn.finishHpRatio || 0.38)) {
        chosenTarget = lowTarget;
        const weakSk = attackSkills.find(s => Array.isArray(lowTarget.weaknesses) && lowTarget.weaknesses.includes(s.type));
        chosenSkill = weakSk || attackSkills.sort((a, b) => (b.mult || 1) * (b.hits || 1) - (a.mult || 1) * (a.hits || 1))[0] || fallbackAtk;
      } else if (canGuardOwner) {
        chosenSkill = guardSkill;
      }
    } else if (needOwnerGuard) {
      chosenSkill = guardSkill;
    }
  } else if (needOwnerGuard) {
    chosenSkill = guardSkill;
  } else {
    // 3. 主人進攻時，鎖定同目標觸發合擊（優先挑弱點屬性技能）
    if (syn.matchMasterTarget && masterTarget && (!sealActive || safeCandidates.some(e => e.id === masterTarget.id))) {
      chosenTarget = masterTarget;
    } else if (safeCandidates.length > 0) {
      chosenTarget = safeCandidates[0];
    }
    if (syn.preferWeaknessSkill && chosenTarget && Array.isArray(chosenTarget.weaknesses)) {
      const weakSk = attackSkills.find(s => chosenTarget.weaknesses.includes(s.type));
      if (weakSk) chosenSkill = weakSk;
    }
  }

  if (isAllyGuardSkill(chosenSkill)) {
    submitPetGuard(chosenSkill, p.id);
    return;
  }

  pet.plannedAction = { actor: pet, owner: p, isPet: true };
  CommandDispatcher.submit(p.id, pet.plannedAction, { skill: chosenSkill, targetId: chosenTarget?.id || null }, 'ai');
}

export function decideAITeammateAction(p, forcedTargetId = null, options = {}) {
  const aliveEnemies = rt.enemyState.filter(e => e.hp > 0);
  if (aliveEnemies.length === 0) return null;

  const profile = getResolvedAIProfile(p.aiType);
  const rngFn = typeof options.rng === 'function' ? options.rng : Math.random;
  const isBossBattle = aliveEnemies.some(e => e.isBoss);
  const mpReserveRatio = isBossBattle ? (profile.bossMpReserveRatio ?? 0.05) : (profile.mpReserveRatio ?? 0.20);
  const mpFloor = Math.round((p.maxMp || 10) * mpReserveRatio);

  const sealTargetId = options.sealTargetId !== undefined ? options.sealTargetId : getCaptainPlannedSealTargetId();
  const sealActive = Boolean(profile.sealProtection?.enabled && sealTargetId && aliveEnemies.some(e => e.id === sealTargetId));
  const safeCandidates = sealActive ? aliveEnemies.filter(e => e.id !== sealTargetId) : aliveEnemies;
  const allowAoe = !(sealActive && profile.sealProtection?.avoidAoeOnSealedTarget);

  const chargingBoss = safeCandidates.find(e => e.isBoss && e.charging && !e.broken)
    || aliveEnemies.find(e => e.isBoss && e.charging && !e.broken);

  const pStatus = typeof ensureStatuses === 'function' ? ensureStatuses(p) : { poison: 0, petrify: 0, confuse: 0 };
  const hasAilment = (pStatus.poison > 0 || pStatus.confuse > 0 || pStatus.petrify > 0);

  const activeParty = rt.partyState.filter(m => m && m.inParty !== false && m.hp > 0);
  const lowestAlly = [...activeParty].sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0] || p;
  const lowestAllyRatio = lowestAlly ? (lowestAlly.hp / Math.max(1, lowestAlly.maxHp)) : 1;
  const healSkill = (p.skills || []).find(s => isHealSkill(s));
  const canHeal = Boolean(healSkill && p.mp >= healSkill.mp);

  CommandDispatcher.setBoost(p, 0, 'ai');

  const submitSingleOrDual = (firstSkill, secondSkill, targetId, boostLv, actionType, barkKey, barkVars) => {
    if (boostLv > 0 && p.bp >= 1) {
      CommandDispatcher.setBoost(p, Math.min(boostLv, p.bp, GAME_RULES.combat.maxBoostLevel), 'ai');
    }
    if (!p.hasPet) {
      p.plannedActions = [{ actor: p, isPet: false }, { actor: p, isPet: false }];
      CommandDispatcher.submit(p.id, p.plannedActions[0], { skill: firstSkill, targetId }, 'ai');
      CommandDispatcher.submit(p.id, p.plannedActions[1], { skill: secondSkill || firstSkill, targetId }, 'ai');
    } else {
      p.plannedActions = [{ actor: p, isPet: false }];
      CommandDispatcher.submit(p.id, p.plannedActions[0], { skill: firstSkill, targetId }, 'ai');
    }
    const targetObj = aliveEnemies.find(e => e.id === targetId) || safeCandidates[0] || aliveEnemies[0];
    decideAIPetAction(p, profile, actionType, targetObj, safeCandidates, chargingBoss, sealActive);
    p.aiQuote = formatAIBark(profile, barkKey, {
      target: getShortEnemyLabel(targetId) || targetObj?.name?.slice(0, 4) || '敵人',
      skill: firstSkill?.name || '',
      ally: lowestAlly?.name?.slice(0, 2) || '隊友',
      ...barkVars
    });
    return {
      unitId: p.id,
      aiType: p.aiType,
      actionType,
      skillId: firstSkill?.id,
      secondSkillId: !p.hasPet ? (secondSkill || firstSkill)?.id : null,
      targetId,
      boostLevel: p.boostLevel || 0,
      barkKey,
      aiQuote: p.aiQuote
    };
  };

  // --- 決策優先序 1：緊急補血（弓箭手在集火號令下仍保留危急救場個性） ---
  const isEmergencyHeal = canHeal && profile.emergencyHealThreshold > 0 && lowestAllyRatio < profile.emergencyHealThreshold;
  const isNormalHeal = canHeal && profile.healThreshold > 0 && lowestAllyRatio < profile.healThreshold;
  if (isEmergencyHeal && (!forcedTargetId || profile.captainOrders?.focusRespectsEmergencyHeal)) {
    const boostLv = (p.bp >= 1 && profile.emergencyHealBoost > 0) ? profile.emergencyHealBoost : 0;
    return submitSingleOrDual(healSkill, healSkill, (safeCandidates[0] || aliveEnemies[0]).id, boostLv, 'heal', 'emergencyHeal');
  }

  // --- 決策優先序 2：封印保護且場上無其他安全目標（避免誤殺玩家要收服的魔物） ---
  if (sealActive && safeCandidates.length === 0) {
    if (profile.sealProtection?.fallbackAction === 'heal' && canHeal && lowestAllyRatio < 0.92) {
      return submitSingleOrDual(healSkill, healSkill, sealTargetId, 0, 'heal', 'heal');
    }
    const guardSk = buildAIGuardSkill(false);
    return submitSingleOrDual(guardSk, guardSk, sealTargetId, 0, 'defend', 'sealProtectHold');
  }

  // --- 決策優先序 3：弓箭手在非集火號令下的一般補血 ---
  if (isNormalHeal && !forcedTargetId) {
    return submitSingleOrDual(healSkill, healSkill, (safeCandidates[0] || aliveEnemies[0]).id, 0, 'heal', 'heal');
  }

  // --- 決策優先序 4：異常狀態性格反應（弓箭手優先自保＋求援台詞） ---
  if (hasAilment && profile.statusReaction?.mode === 'self_preserve') {
    const selfRatio = p.hp / Math.max(1, p.maxHp);
    if (canHeal && selfRatio < (profile.statusReaction.selfPreserveHpRatio || 0.72)) {
      return submitSingleOrDual(healSkill, healSkill, (safeCandidates[0] || aliveEnemies[0]).id, 0, 'heal', 'statusDistress');
    }
    if (profile.allowDefend) {
      const guardSk = buildAIGuardSkill(false);
      return submitSingleOrDual(guardSk, guardSk, (safeCandidates[0] || aliveEnemies[0]).id, 0, 'defend', 'statusDistress');
    }
  }

  // --- 決策優先序 5：BOSS 蓄力應對（有破盾弱點優先破盾；無手段則防禦或補血） ---
  if (chargingBoss && safeCandidates.some(e => e.id === chargingBoss.id)) {
    const bossWeaknesses = Array.isArray(chargingBoss.weaknesses) ? chargingBoss.weaknesses : [];
    const breakSkills = getUnitUsableSkills(p, 0, { allowAoe }).filter(s => bossWeaknesses.includes(s.type));
    if (breakSkills.length > 0) {
      breakSkills.sort((a, b) => (b.hits || 1) - (a.hits || 1) || (b.mult || 1) - (a.mult || 1));
      const firstSk = breakSkills[0];
      let secondSk = null;
      if (!p.hasPet) {
        const remMp = (p.mp || 0) - (firstSk.mp || 0);
        secondSk = breakSkills.find(s => s.id !== firstSk.id && (s.mp || 0) <= remMp)
          || breakSkills.find(s => (s.mp || 0) <= remMp)
          || findBasicZeroMpAttack(p);
      }
      const boostLv = profile.boostRules?.onChargingBoss || 1;
      return submitSingleOrDual(firstSk, secondSk, chargingBoss.id, boostLv, 'break_boss', 'breakBoss');
    }
    if (profile.defendOnChargingBossNoBreak) {
      if (canHeal && lowestAllyRatio < 0.85) {
        return submitSingleOrDual(healSkill, healSkill, chargingBoss.id, 0, 'heal', 'heal');
      }
      if (profile.allowDefend) {
        const guardSk = buildAIGuardSkill(false);
        return submitSingleOrDual(guardSk, guardSk, chargingBoss.id, 0, 'defend', 'defendBoss');
      }
    }
  }

  // --- 決策優先序 6：低血量自保防禦（僅允許防禦的職業，戰斧 allowDefend=false 永不防禦） ---
  const selfHpRatio = p.hp / Math.max(1, p.maxHp);
  if (profile.allowDefend && profile.defendLowHpRatio > 0 && selfHpRatio < profile.defendLowHpRatio && !forcedTargetId) {
    const guardSk = buildAIGuardSkill(false);
    return submitSingleOrDual(guardSk, guardSk, (safeCandidates[0] || aliveEnemies[0]).id, 0, 'defend', 'defendBoss');
  }

  // --- 決策優先序 7：依職業 Profile 選目標與技能（套用 MP 經濟、異常反應與性格微調） ---
  const effectiveForced = (forcedTargetId && safeCandidates.some(e => e.id === forcedTargetId)) ? forcedTargetId : null;
  const target = pickBestTargetByProfile(profile, safeCandidates, p, effectiveForced, mpFloor, allowAoe, rngFn) || safeCandidates[0];

  const statusLowMpCap = (hasAilment && profile.statusReaction?.mode === 'low_mp')
    ? (profile.statusReaction.lowMpSkillMaxCost || 24)
    : Infinity;

  const preferAoe = allowAoe && safeCandidates.length >= 2 && (profile.role === 'healer_support' || profile.role === 'weakness_breaker');
  const firstSkill = pickSkillForTarget(p, target, safeCandidates, mpFloor, {
    allowAoe,
    maxMpCost: statusLowMpCap,
    preferBreak: !target.broken && profile.role === 'weakness_breaker',
    preferBurst: Boolean(target.broken) || profile.role === 'burst_dps',
    preferAoe,
    rng: rngFn,
    variance: profile.personalityVariance || 0
  });

  let secondSkill = null;
  if (!p.hasPet) {
    const remMp = Math.max(0, (p.mp || 0) - (firstSkill?.mp || 0));
    const basic = findBasicZeroMpAttack(p);
    const secondPool = (p.skills || []).filter(s =>
      s && s.id !== firstSkill?.id && !isNonAttackSkill(s) &&
      (!s.aoe || allowAoe) && (s.mp || 0) <= remMp && ((remMp - (s.mp || 0)) >= mpFloor || (s.mp || 0) === 0)
    );
    secondSkill = secondPool.sort((a, b) => (b.mult || 1) * (b.hits || 1) - (a.mult || 1) * (a.hits || 1))[0] || basic;
  }

  // --- Boost 決策 ---
  let boostLv = 0;
  const br = profile.boostRules || {};
  if (target.broken && p.bp >= 1 && (br.onBroken || 0) > 0) {
    boostLv = Math.min(br.onBroken, p.bp);
  } else if (p.bp >= (br.minBpForMaxSpend || 4) && (br.onMaxBp || 0) > 0) {
    boostLv = Math.min(br.onMaxBp, p.bp);
  } else if (firstSkill?.aoe && safeCandidates.length >= (br.onAoeMinEnemies || 3) && (br.aoeBoost || 0) > 0 && p.bp >= 2) {
    boostLv = Math.min(br.aoeBoost, p.bp);
  }

  // --- 決定與實際行動 100% 一致的台詞 key ---
  let barkKey = 'normal';
  const hitWeak = Array.isArray(target.weaknesses) && target.weaknesses.includes(firstSkill?.type);
  if (sealActive) {
    barkKey = 'sealProtectSwitch';
  } else if (effectiveForced) {
    barkKey = 'focusOrder';
  } else if (hasAilment && profile.statusReaction?.mode === 'push_through') {
    barkKey = 'statusPersist';
  } else if (hasAilment && profile.statusReaction?.mode === 'low_mp') {
    barkKey = 'statusLowMp';
  } else if (target.broken && boostLv > 0 && profile.barks?.boostBroken) {
    barkKey = 'boostBroken';
  } else if (boostLv >= 2 && profile.barks?.boostMax) {
    barkKey = 'boostMax';
  } else if ((firstSkill?.mp || 0) === 0 && p.skills?.some(s => (s.mp || 0) > 0 && !isHealSkill(s))) {
    barkKey = profile.barks?.mpReserve ? 'mpReserve' : 'mpFallback';
  } else if (firstSkill?.aoe && profile.barks?.aoeShred) {
    barkKey = 'aoeShred';
  } else if (firstSkill?.aoe && profile.barks?.aoeCover) {
    barkKey = 'aoeCover';
  } else if (hitWeak && profile.barks?.weaknessHit) {
    barkKey = 'weaknessHit';
  }

  return submitSingleOrDual(firstSkill, secondSkill, target.id, boostLv, 'attack', barkKey);
}


export function syncAIPlansForCaptainSeal(showBubbles = true) {
  if (rt.isExecuting || gameState.mode !== 'BATTLE') return;
  const curSealId = getCaptainPlannedSealTargetId();
  if (curSealId === rt.lastSyncedCaptainSealTargetId) return;
  rt.lastSyncedCaptainSealTargetId = curSealId;
  rt.partyState.forEach((p, idx) => {
    if (p && p.inParty !== false && p.isAI && p.hp > 0) {
      decideAITeammateAction(p, null, { sealTargetId: curSealId });
      if (showBubbles && p.aiQuote && p.mesh) {
        spawnSpeechBubble(p.mesh.position, p.aiQuote, idx * 120);
      }
    }
  });
  if (curSealId) {
    const shortName = getShortEnemyLabel(curSealId) || '目標';
    hooks.showBanner(`🃏 封印保護啟動：AI 旅伴已自動避開【${shortName}】，避免誤殺！`);
  }
}
export function spawnSpeechBubble(pos3D, text, delayMs = 0) {
  setTimeout(() => {
    if (!pos3D) return;
    const screen = projectToScreen(pos3D.clone().add(new THREE.Vector3(0, 1.65, 0)));
    const el = document.createElement('div');
    el.className = 'speech-bubble';
    el.style.left = `${Math.max(110, Math.min(window.innerWidth - 320, screen.x))}px`;
    el.style.top = `${Math.max(95, screen.y)}px`;
    el.innerText = text;
    document.getElementById('game-container').appendChild(el);
    setTimeout(() => el.remove(), 2300);
  }, delayMs);
}

export function rerollAllAIPlans(forcedTargetId = null) {
  if (rt.isExecuting) return;
  soundFX.play('ui');
  rt.partyState.forEach((p, idx) => {
    if (p.inParty !== false && p.isAI && p.hp > 0) {
      decideAITeammateAction(p, forcedTargetId, { isReroll: true });
      if (p.aiQuote && p.mesh) spawnSpeechBubble(p.mesh.position, p.aiQuote, idx * 140);
    }
  });
  hooks.renderPartyPanel();
}


export function maxBoostAll() {
  if (rt.isExecuting) return;
  soundFX.play('boost');
  rt.partyState.forEach((p, idx) => {
    if (p.inParty !== false && p.hp > 0) {
      const profile = p.isAI ? getResolvedAIProfile(p.aiType) : null;
      if (p.isAI && profile && profile.captainOrders?.respectMaxBoostOrder === false) return;
      CommandDispatcher.setBoost(p, Math.min(GAME_RULES.combat.maxBoostLevel, p.bp), p.isAI ? 'ai' : 'local');
      if (p.boostLevel > 0 && p.mesh) {
        rt.vfxEngine.spawn('heal', p.mesh.position, { scale: 1.7, lightColor: '#00e5ff', silent: true, noDarkCast: true, yOffset: 0.7 });
      }
      if (p.isAI) {
        const mainAct = p.plannedActions?.[0];
        const preview = formatActionPreview(mainAct);
        p.aiQuote = p.boostLevel > 0
          ? `「收到！BP+${p.boostLevel} 增幅【${preview}】！」`
          : `「BP 不足，維持【${preview}】！」`;
        if (p.mesh) spawnSpeechBubble(p.mesh.position, p.aiQuote, idx * 140);
      }
    }
  });
  hooks.showBanner('🔥 玩家號令：全員 BP 最大增幅，準備一波爆發！');
  hooks.renderPartyPanel();
  hooks.renderCommandDrawer();
}

// 任務 3.9.2：同步鎖定目標腳下金色光圈與頭頂浮動箭咀（目標陣亡／封印後自動切換下一個存活敵人）

export function focusWeakestEnemy() {
  const alive = rt.enemyState.filter(e => e.hp > 0).sort((a, b) => a.shield - b.shield);
  if (alive.length > 0) {
    rt.currentTargetId = alive[0].id;
    rt.selectableQueue.forEach(item => {
      CommandDispatcher.updateTarget(rt.partyState[item.rowIdx]?.id || 'p1', item.actionRef, { targetId: rt.currentTargetId }, 'local');
    });
    rerollAllAIPlans(rt.currentTargetId);
    hooks.syncBattleTargetMarker(0);
    hooks.showBanner(`📣 玩家號令：全隊集火破盾【${alive[0].name}】！`);
    hooks.renderCommandDrawer();
  }
}

