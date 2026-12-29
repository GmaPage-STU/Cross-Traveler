import { generateRandomEncounter } from './encounterGen.js';
import { GAME_DATA } from '../data/gameData.js';
import { applyDerivedStatsToUnit, calcCrystalMultiplier, findActiveGuardForTarget, getActionPriority, getEnemyActionDef, getUnitBasicAttack, hasInterceptablePhysicalMeleeThreat, isAllyGuardSkill, isHealSkill, isNonAttackSkill, isSelfDefendSkill, resolveGuardedHitSequence, resolveUnitCrystalElements } from '../data/rules.js';
import { rt } from '../core/state.js';
import { CommandDispatcher } from '../core/dispatcher.js';
import { decideAITeammateAction } from './ai.js';

export function createSeededRng(seed = 20261216) {
  let a = (Number(seed) >>> 0) || 20261216;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function decideSimCaptainAction(p1, simEnemies, rng) {
  const alive = simEnemies.filter(e => e.hp > 0);
  if (alive.length === 0) return;
  const chargingBoss = alive.find(e => e.isBoss && e.charging && !e.broken);
  const broken = alive.find(e => e.broken);
  const target = chargingBoss || broken || [...alive].sort((a, b) => a.shield - b.shield || a.hp - b.hp)[0];

  const sAtk = p1.skills.find(s => s.id === 's_atk') || p1.skills[0];
  const sFlame = p1.skills.find(s => s.id === 's_flame');
  const sEarth = p1.skills.find(s => s.id === 's_earth');

  let skill = sAtk;
  let boost = 0;
  const weak = Array.isArray(target.weaknesses) ? target.weaknesses : [];

  if (chargingBoss) {
    if (weak.includes('sword')) {
      skill = sAtk;
      boost = Math.min(2, p1.bp || 0);
    } else if (weak.includes('earth') && sEarth && p1.mp >= sEarth.mp) {
      skill = sEarth;
      boost = Math.min(2, p1.bp || 0);
    } else if (weak.includes('fire') && sFlame && p1.mp >= sFlame.mp) {
      skill = sFlame;
      boost = Math.min(2, p1.bp || 0);
    }
  } else if (target.broken) {
    if (weak.includes('earth') && sEarth && p1.mp >= sEarth.mp) skill = sEarth;
    else if (weak.includes('fire') && sFlame && p1.mp >= sFlame.mp) skill = sFlame;
    else skill = sAtk;
    boost = Math.min(2, p1.bp || 0);
  } else {
    if (weak.includes('earth') && sEarth && p1.mp >= sEarth.mp + 2) skill = sEarth;
    else if (weak.includes('fire') && sFlame && p1.mp >= sFlame.mp + 2) skill = sFlame;
    else skill = sAtk;
    if ((p1.bp || 0) >= 3) boost = 1;
  }

  CommandDispatcher.setBoost(p1, boost, 'local');
  p1.plannedActions = [{ actor: p1, isPet: false }];
  CommandDispatcher.submit(p1.id, p1.plannedActions[0], { skill, targetId: target.id }, 'local');

  if (p1.hasPet && p1.pet && p1.pet.hp > 0) {
    const petGuard = p1.pet.skills.find(s => isAllyGuardSkill(s));
    const petBasic = getUnitBasicAttack(p1.pet);
    const petAttackSkills = p1.pet.skills.filter(s => s && !isNonAttackSkill(s) && (s.mp || 0) <= p1.pet.mp);
    const allPetAtks = petBasic ? [petBasic, ...petAttackSkills] : petAttackSkills;
    const petWeakAtk = allPetAtks.find(s => weak.includes(s.type));
    const petAtk = petWeakAtk || petAttackSkills[0] || petBasic || p1.pet.skills[0];
    const hasMeleeThreat = hasInterceptablePhysicalMeleeThreat(simEnemies);
    const useGuard = Boolean(hasMeleeThreat && (p1.hp / p1.maxHp) < 0.55 && petGuard);
    p1.pet.plannedAction = { actor: p1.pet, owner: p1, isPet: true };
    CommandDispatcher.submit(p1.id, p1.pet.plannedAction, {
      skill: useGuard ? petGuard : petAtk,
      targetId: useGuard ? p1.id : target.id,
      allyTargetId: useGuard ? p1.id : undefined
    }, 'local');
  }
}

export function runBalanceSim(runsPerFormation = 1000, seed = 20261216, opts = {}) {
  const formationKeys = (Array.isArray(opts.formationKeys) && opts.formationKeys.length > 0)
    ? opts.formationKeys
    : [
      'patrol_cactus', 'patrol_skeleton', 'boss_sand',
      'patrol_wraith', 'patrol_golem', 'boss_pharaoh'
    ];
  const formationGenerator = typeof opts.formationGenerator === 'function' ? opts.formationGenerator : null;
  const rCombat = GAME_DATA.rules.combat;
  const rLoyalty = GAME_DATA.rules.loyalty;
  const rng = createSeededRng(seed);

  // 保存真實運行期狀態，確保零污染
  const savedParty = rt.partyState;
  const savedEnemies = rt.enemyState;
  const savedTurnLog = CommandDispatcher.turnLog;
  const savedTargetId = rt.currentTargetId;

  const rollAilmentSim = (enemy) => {
    const srcId = enemy.spriteId || enemy.templateKey || enemy.id;
    const actionDef = getEnemyActionDef(enemy, { charging: false });
    const entry = (GAME_DATA.bestiary || []).find(m => m.id === srcId);
    const cfg = enemy.ailmentConfig || actionDef?.ailmentConfig || entry?.ailmentConfig;
    if (!cfg || !cfg.chance || !Array.isArray(cfg.pool) || cfg.pool.length === 0) return null;
    if (rng() >= cfg.chance) return null;
    const totalW = cfg.pool.reduce((s, it) => s + (it.weight || 1), 0);
    let r = rng() * totalW;
    let picked = cfg.pool[0].key;
    for (const it of cfg.pool) {
      r -= (it.weight || 1);
      if (r <= 0) { picked = it.key; break; }
    }
    return { key: picked, turns: cfg.turns || 2 };
  };

  const applyUnifiedSimStats = (simParty, simEnemies) => {
    const startEq = GAME_DATA.equipment?.startingEquipped || null;
    simParty.forEach((p, idx) => {
      applyDerivedStatsToUnit(p, { fullRestore: true, equippedMap: idx === 0 ? startEq : null });
      if (p.pet) applyDerivedStatsToUnit(p.pet, { fullRestore: true });
    });
    simEnemies.forEach(e => applyDerivedStatsToUnit(e, { fullRestore: true }));
  };

  const results = [];
  try {
    for (const fKey of formationKeys) {
      const templateFormation = formationGenerator ? formationGenerator(fKey, 0, rng) : GAME_DATA.formations[fKey];
      if (!Array.isArray(templateFormation)) continue;

      let wins = 0;
      let totalTurns = 0;
      let winHpPctSum = 0;
      let winMpPctSum = 0;
      let totalFallenUnits = 0;
      let bossUltTriggers = 0;
      let bossChargeStarts = 0;
      let bossInterrupts = 0;
      let captureWindowRuns = 0;

      for (let run = 0; run < runsPerFormation; run++) {
        const simParty = JSON.parse(JSON.stringify(GAME_DATA.party));
        if (opts && opts.playerCreationAlloc && simParty[0]) {
          const base = GAME_DATA.creation?.creationBaseStats || { vit: 22, str: 14, tgh: 14, spd: 21, mag: 8 };
          const a = opts.playerCreationAlloc;
          simParty[0].creationAlloc = { ...a };
          simParty[0].baseStats = {
            vit: base.vit + Number(a.vit || 0),
            str: base.str + Number(a.str || 0),
            tgh: base.tgh + Number(a.tgh || 0),
            spd: base.spd + Number(a.spd || 0),
            mag: base.mag + Number(a.mag || 0)
          };
        }
        const activeTpl = formationGenerator ? formationGenerator(fKey, run, rng) : templateFormation;
        const simEnemies = JSON.parse(JSON.stringify(activeTpl));
        applyUnifiedSimStats(simParty, simEnemies);
        simParty.forEach(p => {
          p.statuses = { poison: 0, petrify: 0, confuse: 0 };
          p.isGuarding = false;
          if (p.pet) {
            p.pet.statuses = { poison: 0, petrify: 0, confuse: 0 };
            p.pet.isGuarding = false;
          }
        });

        rt.partyState = simParty;
        rt.enemyState = simEnemies;

        let turn = 1;
        let bossFirstEnrageDone = false;
        let sawCaptureWindow = false;
        const maxTurns = 30;

        while (turn <= maxTurns) {
          CommandDispatcher.resetTurn(turn);

          // 1. 指令階段：玩家與 3 位 AI 旅伴決策
          if (simParty[0].hp > 0) decideSimCaptainAction(simParty[0], simEnemies, rng);
          for (let i = 1; i < simParty.length; i++) {
            const p = simParty[i];
            if (p.inParty !== false && p.hp > 0) {
              decideAITeammateAction(p, null, { rng, sealTargetId: null });
            }
          }

          // 2. 組裝行動佇列（使用 seeded rng 亂敏＋actionPriority；並依佇列順序登錄護衛）
          const queue = [];
          simParty.forEach(p => {
            if (p.inParty === false || p.hp <= 0) return;
            const boostLv = p.boostLevel || 0;
            p.bp = Math.max(0, p.bp - boostLv);
            p.isGuarding = Boolean(p.plannedActions?.some(a => a.skill?.isGuard));
            (p.plannedActions || []).forEach((act, idx) => {
              const prio = getActionPriority(act.skill);
              queue.push({
                ...act,
                boostLv: idx === 0 ? boostLv : Math.max(0, boostLv - 1),
                actionPriority: prio,
                sortAgi: p.agi + prio + (Math.floor(rng() * 3) - 1) - idx
              });
            });
            if (p.hasPet && p.pet && p.pet.hp > 0 && p.pet.plannedAction) {
              p.pet.isGuarding = Boolean(p.pet.plannedAction.skill?.isGuard);
              const petPrio = getActionPriority(p.pet.plannedAction.skill);
              queue.push({
                ...p.pet.plannedAction,
                boostLv: 0,
                actionPriority: petPrio,
                sortAgi: p.pet.agi + petPrio + (Math.floor(rng() * 3) - 1)
              });
            }
          });
          simEnemies.forEach(e => {
            if (e.hp > 0) {
              const ePrio = getActionPriority(e, { isEnemy: true, actor: e, charging: Boolean(e.charging) });
              queue.push({
                actor: e,
                isEnemy: true,
                actionPriority: ePrio,
                sortAgi: e.agi + ePrio + (Math.floor(rng() * 3) - 1)
              });
            }
          });
          queue.sort((a, b) => b.sortAgi - a.sortAgi);

          const activeGuards = [];
          for (const qAct of queue) {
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

          // 3. 依序結算行動
          for (const act of queue) {
            if (act.actor.hp <= 0) continue;
            if (simEnemies.every(e => e.hp <= 0)) break;
            if (simParty.every(p => p.hp <= 0)) break;

            if (act.isEnemy) {
              const enemy = act.actor;
              if (enemy.broken) continue;
              if (enemy.charging) {
                enemy.charging = false;
                bossUltTriggers++;
                simParty.forEach(p => {
                  if (p.inParty === false || p.hp <= 0) return;
                  const hasBuffDef = p.plannedActions?.some(a => isSelfDefendSkill(a.skill) && !a.skill?.isGuard);
                  const mult = hasBuffDef ? rCombat.bossUltDefendMult : (p.isGuarding ? (2 / 3) : 1.0);
                  const defC = calcCrystalMultiplier(resolveUnitCrystalElements(enemy), resolveUnitCrystalElements(p, p.id === 'p1' ? GAME_DATA.equipment?.startingEquipped : null));
                  const dmg = Math.max(1, Math.round((rCombat.bossUltBaseDmgMin + rng() * rCombat.bossUltBaseDmgRand) * mult * defC));
                  p.hp = Math.max(1, Math.round(p.hp - dmg));
                  if (p.hasPet && p.pet.hp > 0) {
                    const petG = Boolean(p.pet.isGuarding);
                    const petC = calcCrystalMultiplier(resolveUnitCrystalElements(enemy), resolveUnitCrystalElements(p.pet));
                    const pDmg = Math.max(1, Math.round((rCombat.bossUltPetBaseDmgMin + rng() * rCombat.bossUltPetBaseDmgRand) * (petG ? (2 / 3) : 1.0) * petC));
                    p.pet.hp = Math.max(1, Math.round(p.pet.hp - pDmg));
                  }
                });
                continue;
              }
              const aliveParty = simParty.filter(p => p.inParty !== false && p.hp > 0);
              if (aliveParty.length === 0) break;
              const victimPlayer = aliveParty[Math.floor(rng() * aliveParty.length)];
              const enemyActionDef = getEnemyActionDef(enemy, { charging: false }) || {
                name: '猛襲',
                majorClass: 'physical',
                range: 'melee',
                targetScope: 'single'
              };
              const activeGuard = findActiveGuardForTarget(activeGuards, victimPlayer, enemyActionDef);
              const guarded = Boolean(activeGuard);
              const actualVictim = guarded ? activeGuard.guardUnit : victimPlayer;
              const defC = guarded
                ? resolveUnitCrystalElements(actualVictim)
                : resolveUnitCrystalElements(actualVictim, actualVictim.id === 'p1' ? GAME_DATA.equipment?.startingEquipped : null);
              const eMult = calcCrystalMultiplier(enemy.crystal, defC);
              const vSt = actualVictim.statuses;
              const petrifyDef = vSt.petrify > 0 ? rCombat.petrifyPhysDefMult : 1.0;
              const rawEDmg = Math.max(1, Math.round((rCombat.enemyBaseDmgMin + rng() * rCombat.enemyBaseDmgRand) * (enemy.encounterAtkMult ?? 1.0) * eMult * petrifyDef));
              const inf = rollAilmentSim(enemy);
              const seqRes = resolveGuardedHitSequence({
                originalTarget: victimPlayer,
                activeGuards,
                enemyActionDef,
                hitDamages: [rawEDmg],
                ailment: inf
              });
              if (seqRes.ailmentRecipient && inf && seqRes.ailmentRecipient.statuses?.[inf.key] !== undefined) {
                seqRes.ailmentRecipient.statuses[inf.key] = inf.turns;
              }
            } else {
              const actor = act.actor;
              const skill = act.skill;
              const boost = act.boostLv || 0;
              const st = actor.statuses;
              if (st.petrify > 0) continue;
              if (st.confuse > 0 && rng() < rCombat.confuseSelfActChance) {
                const pool = [
                  ...simEnemies.filter(e => e.hp > 0),
                  ...simParty.filter(p => p.inParty !== false && p.hp > 0 && p.id !== actor.id)
                ];
                if (pool.length > 0) {
                  const pick = pool[Math.floor(rng() * pool.length)];
                  const cDmg = Math.max(1, Math.round((rCombat.confuseBaseDmgMin + rng() * rCombat.confuseBaseDmgRand) * (actor.atkMult || 1.0)));
                  pick.hp = Math.max(0, Math.round(pick.hp - cDmg));
                }
                continue;
              }
              if (act.isPet && (actor.loyalty ?? rLoyalty.max) < rLoyalty.nonoThreshold && rng() < rLoyalty.nonoTriggerChance) {
                const aliveE = simEnemies.filter(e => e.hp > 0);
                if (aliveE.length > 0) {
                  const rt = aliveE[Math.floor(rng() * aliveE.length)];
                  const cMult = calcCrystalMultiplier(resolveUnitCrystalElements(actor), resolveUnitCrystalElements(rt));
                  const bMult = rt.broken ? rCombat.breakMult : 1.0;
                  const nDmg = Math.max(1, Math.round((rLoyalty.nonoBaseDmgMin + rng() * rLoyalty.nonoBaseDmgRand) * rLoyalty.nonoDamageMult * (actor.atkMult || 1.0) * cMult * bMult));
                  rt.hp = Math.max(0, Math.round(rt.hp - nDmg));
                  if (!rt.broken) {
                    rt.shield = Math.max(0, rt.shield - 1);
                    if (rt.shield === 0) { rt.broken = true; if (rt.charging) { rt.charging = false; bossInterrupts++; } }
                  }
                }
                continue;
              }

              if (actor.mp >= (skill.mp || 0)) actor.mp -= (skill.mp || 0);

              if (isHealSkill(skill)) {
                simParty.forEach(p => {
                  if (p.inParty !== false && p.hp > 0) {
                    const hAmt = Math.max(1, Math.round(rCombat.healBase * (1 + boost * rCombat.healBoostStep)));
                    p.hp = Math.min(p.maxHp, Math.round(p.hp + hAmt));
                    if (p.hasPet && p.pet.hp > 0) {
                      p.pet.hp = Math.min(p.pet.maxHp, Math.round(p.pet.hp + Math.max(1, Math.round(hAmt * rCombat.healPetRatio))));
                    }
                  }
                });
                continue;
              }
              if (isAllyGuardSkill(skill)) continue;
              if (skill.isGuard) {
                actor.isGuarding = true;
                if (!act.isPet) actor.bp = Math.min(rCombat.maxBp, (actor.bp || 0) + 1);
                continue;
              }
              if (isSelfDefendSkill(skill)) continue;

              const targets = skill.aoe
                ? simEnemies.filter(e => e.hp > 0)
                : [simEnemies.find(e => e.id === act.targetId && e.hp > 0) || simEnemies.find(e => e.hp > 0)].filter(Boolean);
              if (targets.length === 0) continue;

              const isCombo = act.isPet && act.owner && act.owner.plannedActions?.[0]?.targetId === targets[0].id;
              const totalHits = (skill.hits || 1) + ((skill.id === 's_atk' || skill.id === 'basic_attack' || skill.isBasicAttack) ? boost : 0);

              for (let h = 0; h < totalHits; h++) {
                for (let tIdx = 0; tIdx < targets.length; tIdx++) {
                  const t = targets[tIdx];
                  if (t.hp <= 0) continue;
                  const isWeak = Array.isArray(t.weaknesses) && t.weaknesses.includes(skill.type);
                  const bMult = t.broken ? rCombat.breakMult : 1.0;
                  const boMult = 1 + boost * rCombat.boostStepMult;
                  const coMult = isCombo ? rCombat.comboMult : 1.0;
                  const atkC = act.isPet ? resolveUnitCrystalElements(actor) : resolveUnitCrystalElements(actor, actor.id === 'p1' ? GAME_DATA.equipment?.startingEquipped : null);
                  const cMult = calcCrystalMultiplier(atkC, t.crystal);
                  const rawDmg = Math.max(1, Math.round(
                    (rCombat.baseDmgMin + rng() * rCombat.baseDmgRand) *
                    (skill.mult || 1.0) * (actor.atkMult || 1.0) * cMult * boMult * bMult * coMult *
                    (isWeak ? rCombat.weakMult : 1.0)));
                  t.hp = Math.max(0, Math.round(t.hp - rawDmg));

                  if (!t.broken && (isWeak || isCombo)) {
                    const sRed = (isWeak ? 1 : 0) + (isCombo ? 1 : 0);
                    t.shield = Math.max(0, t.shield - sRed);
                    if (t.shield === 0) {
                      t.broken = true;
                      if (t.charging) {
                        t.charging = false;
                        bossInterrupts++;
                        simParty.forEach(m => { if (m.hp > 0) m.bp = Math.min(rCombat.maxBp, m.bp + 1); });
                      }
                    }
                  }
                  if (!t.isBoss && t.hp > 0 && t.broken && (t.hp / t.maxHp) <= 0.45) {
                    sawCaptureWindow = true;
                  }
                }
              }
            }
          }

          if (simEnemies.every(e => e.hp <= 0) || simParty.every(p => p.hp <= 0)) break;

          // 4. 回合末結算：破防復原、BP 回復、劇毒扣血、異常遞減、BOSS 蓄力
          simEnemies.forEach(e => {
            if (e.hp > 0 && e.broken) { e.broken = false; e.shield = e.maxShield; }
          });
          simParty.forEach(p => {
            p.isGuarding = false;
            if (p.pet) p.pet.isGuarding = false;
            if (p.inParty !== false && p.hp > 0) {
              p.bp = Math.min(rCombat.maxBp, p.bp + (p.hasPet ? rCombat.bpGainWithPet : rCombat.bpGainSolo));
            }
            const units = p.hasPet && p.pet ? [p, p.pet] : [p];
            units.forEach(u => {
              if (!u || u.hp <= 0) return;
              if (u.statuses.poison > 0) {
                u.hp = Math.max(1, Math.round(u.hp - Math.max(1, Math.round(u.maxHp * rCombat.poisonMaxHpRatio))));
                u.statuses.poison--;
              }
              if (u.statuses.petrify > 0) u.statuses.petrify--;
              if (u.statuses.confuse > 0) u.statuses.confuse--;
            });
          });

          const boss = simEnemies.find(e => e.isBoss && e.hp > 0);
          if (boss && !boss.broken && !boss.charging) {
            const hpTrig = !bossFirstEnrageDone && (boss.hp / boss.maxHp <= rCombat.bossChargeHpRatio);
            const turnTrig = (turn % rCombat.bossChargeTurnInterval === 0);
            if (hpTrig || turnTrig) {
              boss.charging = true;
              bossChargeStarts++;
              if (hpTrig) bossFirstEnrageDone = true;
              boss.shield = Math.max(1, Math.min(boss.shield, rCombat.bossChargeShieldCap));
              if (boss.spriteId === 'e6') {
                const fallen = simEnemies.find(e => !e.isBoss && e.hp <= 0);
                if (fallen) {
                  fallen.hp = Math.max(1, Math.round(fallen.maxHp * 0.55));
                  fallen.shield = fallen.maxShield;
                  fallen.broken = false;
                }
              }
            }
          }

          turn++;
        }

        const won = simEnemies.every(e => e.hp <= 0);
        if (won) {
          wins++;
          const hpNow = simParty.reduce((s, p) => s + p.hp, 0);
          const hpMax = simParty.reduce((s, p) => s + p.maxHp, 0);
          const mpNow = simParty.reduce((s, p) => s + p.mp, 0);
          const mpMax = simParty.reduce((s, p) => s + p.maxMp, 0);
          winHpPctSum += (hpNow / Math.max(1, hpMax)) * 100;
          winMpPctSum += (mpNow / Math.max(1, mpMax)) * 100;
        }
        totalTurns += Math.min(turn, maxTurns);
        let fallenCount = 0;
        simParty.forEach(p => {
          if (p.hp <= 0) fallenCount++;
          if (p.hasPet && p.pet && p.pet.hp <= 0) fallenCount++;
        });
        totalFallenUnits += fallenCount;
        if (sawCaptureWindow) captureWindowRuns++;
      }

      results.push({
        formation: fKey,
        isBoss: templateFormation.some(e => e.isBoss),
        runs: runsPerFormation,
        winRatePct: Number(((wins / runsPerFormation) * 100).toFixed(1)),
        avgTurns: Number((totalTurns / runsPerFormation).toFixed(2)),
        avgPartyHpPct: wins > 0 ? Number((winHpPctSum / wins).toFixed(1)) : 0,
        avgPartyMpPct: wins > 0 ? Number((winMpPctSum / wins).toFixed(1)) : 0,
        avgFallenUnits: Number((totalFallenUnits / runsPerFormation).toFixed(2)),
        bossChargeStarts,
        bossUltTriggers,
        bossInterruptRatePct: bossChargeStarts > 0 ? Number(((bossInterrupts / bossChargeStarts) * 100).toFixed(1)) : 0,
        captureWindowPct: Number(((captureWindowRuns / runsPerFormation) * 100).toFixed(1))
      });
    }
  } finally {
    rt.partyState = savedParty;
    rt.enemyState = savedEnemies;
    CommandDispatcher.turnLog = savedTurnLog;
    rt.currentTargetId = savedTargetId;
  }

  if (typeof console !== 'undefined' && console.table) {
    console.table(results.map(r => ({
      編組: r.formation,
      類型: r.isBoss ? 'BOSS' : '普通',
      '勝率%': r.winRatePct,
      平均回合: r.avgTurns,
      '剩餘HP%': r.avgPartyHpPct,
      '剩餘MP%': r.avgPartyMpPct,
      平均倒下: r.avgFallenUnits,
      蓄力次數: r.bossChargeStarts,
      大招發動: r.bossUltTriggers,
      '打斷率%': r.bossInterruptRatePct,
      '封印窗口%': r.captureWindowPct
    })));
  }
  return { seed, runsPerFormation, results };
}

// B.2.2b: 1–6 隻隨機編組平衡模擬（各 1000 場，均衡配點，檢查勝率／回合／剩餘 HP%／封印窗口護欄）
export function runRandomEncounterSim(runsPerCount = 1000, seed = 20261221, opts = {}) {
  const poolKey = opts.poolKey || 'stress_300';
  const keys = ['count_1_elite', 'count_2', 'count_3', 'count_4', 'count_5', 'count_6_ambush'];
  const countMap = {
    count_1_elite: { count: 1, isEliteEncounter: true, isAmbush: false },
    count_2: { count: 2, isEliteEncounter: false, isAmbush: false },
    count_3: { count: 3, isEliteEncounter: false, isAmbush: false },
    count_4: { count: 4, isEliteEncounter: false, isAmbush: false },
    count_5: { count: 5, isEliteEncounter: false, isAmbush: false },
    count_6_ambush: { count: 6, isEliteEncounter: false, isAmbush: true }
  };

  const simOut = runBalanceSim(runsPerCount, seed, {
    playerCreationAlloc: { vit: 6, str: 6, tgh: 6, spd: 6, mag: 6 },
    ...opts,
    formationKeys: keys,
    formationGenerator: (fKey, _runIdx, rng) => {
      const cfg = countMap[fKey] || { count: 3 };
      return generateRandomEncounter({
        poolKey,
        count: cfg.count,
        isEliteEncounter: cfg.isEliteEncounter,
        isAmbush: cfg.isAmbush,
        rng
      }).enemies;
    }
  });

  const rows = (simOut.results || []).map((row) => {
    const isAmbush = row.formation === 'count_6_ambush';
    const isElite = row.formation === 'count_1_elite';
    const winOk = row.winRatePct >= 95;
    const turnsOk = row.avgTurns >= 3.0 && row.avgTurns <= 5.0;
    const hpOk = row.avgPartyHpPct >= 55 && row.avgPartyHpPct <= 80;
    return {
      ...row,
      isElite,
      isAmbush,
      guardrails: {
        winOk,
        turnsOk,
        hpOk,
        allOk: winOk && turnsOk && hpOk
      }
    };
  });

  return {
    ...simOut,
    poolKey,
    results: rows
  };
}
