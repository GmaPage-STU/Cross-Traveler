import { GAME_DATA } from '../data/gameData.js';

// B.2.2b: 戰鬥隨機編組生成器（1–6 隻站位表、總預算縮放、精英標記）

function _pickWeightedKey(weightMap, rng = Math.random) {
  const entries = Object.entries(weightMap || {})
    .map(([k, w]) => [Number(k), Number(w) || 0])
    .filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  if (total <= 0) return 3;
  let roll = rng() * total;
  for (const [k, w] of entries) {
    roll -= w;
    if (roll < 0) return k;
  }
  return entries[entries.length - 1][0];
}

export function rollNormalEncounterCount(rng = Math.random) {
  const weights = GAME_DATA.encounters?.normalCountWeights || { 2: 25, 3: 40, 4: 20, 5: 5 };
  return _pickWeightedKey(weights, rng);
}

export function rollFullEncounterCount(rng = Math.random) {
  const weights = GAME_DATA.encounters?.countWeights || { 1: 10, 2: 25, 3: 40, 4: 20, 5: 5, 6: 0 };
  return _pickWeightedKey(weights, rng);
}

export function generateRandomEncounter(options = {}) {
  const {
    poolKey = 'stress_300',
    count: requestedCount = null,
    isEliteEncounter = false,
    isAmbush = false,
    leadSpriteId = null,
    rng = Math.random
  } = options;

  const encCfg = GAME_DATA.encounters || {};
  const pools = encCfg.pools || {};
  const templates = encCfg.enemyTemplates || {};
  const slotsTable = encCfg.slots || {};
  const scalingTable = encCfg.scaling || {};
  const eliteCfg = encCfg.elite || { prefix: '', badge: '', cacheSuffix: '__elite' };

  const pool = (Array.isArray(pools[poolKey]) && pools[poolKey].length > 0)
    ? pools[poolKey]
    : ['e2', 'e3'];

  // 決定敵人數量與精英配置（遵守 Muse 補充：精英單隻固定 1 隻、伏擊固定 6 隻含 1 隻精英、日常普通怪從 2–5 抽）
  let count;
  if (isAmbush) {
    count = Number(encCfg.ambushCount) || 6;
  } else if (isEliteEncounter) {
    count = 1;
  } else if (Number.isInteger(requestedCount) && requestedCount >= 1 && requestedCount <= 6) {
    count = requestedCount;
  } else {
    count = rollNormalEncounterCount(rng);
  }

  const slotDef = slotsTable[count] || slotsTable[3];
  const positions = slotDef?.positions || [[-5.1, 0, -2.1], [-2.3, 0, -1.7], [-3.9, 0, 1.0]];
  const slotScaleMult = Number(slotDef?.scaleMult || 1.0);
  const scaleCfg = scalingTable[count] || scalingTable[3] || {
    hpMult: 1.0, shieldMin: 5, shieldMax: 6, atkMult: 1.0, rewardTotalMult: 1.0
  };

  // 決定哪個 index 為精英：1 隻必精英；6 隻伏擊含 1 隻精英（index 0 後排中位或前排主位）；2–5 隻全普通
  const eliteIndices = new Set();
  if (count === 1) {
    eliteIndices.add(0);
  } else if (isAmbush || count === 6) {
    const eliteCount = Math.min(count, Number(encCfg.ambushEliteCount ?? 1));
    for (let i = 0; i < eliteCount; i++) eliteIndices.add(i);
  }

  // 挑選成員模板（保留 leadSpriteId 在 index 0，讓地圖怪與戰鬥首領外觀一致）
  const pickedKeys = [];
  for (let i = 0; i < count; i++) {
    if (i === 0 && leadSpriteId && templates[leadSpriteId]) {
      pickedKeys.push(leadSpriteId);
    } else {
      const k = pool[Math.floor(rng() * pool.length)] || 'e2';
      pickedKeys.push(templates[k] ? k : 'e2');
    }
  }

  // 同種怪物超過 1 隻時加上 A/B/C 尾碼方便辨識
  const speciesTotal = {};
  pickedKeys.forEach((k) => { speciesTotal[k] = (speciesTotal[k] || 0) + 1; });
  const speciesSeen = {};
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  const shieldSpan = Math.max(0, (scaleCfg.shieldMax || 5) - (scaleCfg.shieldMin || 5));

  const enemies = pickedKeys.map((tplKey, idx) => {
    const tpl = JSON.parse(JSON.stringify(templates[tplKey]));
    const isElite = eliteIndices.has(idx);
    speciesSeen[tplKey] = (speciesSeen[tplKey] || 0) + 1;

    const suffix = (speciesTotal[tplKey] > 1) ? ` ${letters[(speciesSeen[tplKey] - 1) % letters.length]}` : '';
    const displayName = `${tpl.name}${suffix}`;

    const shieldVal = (scaleCfg.shieldMin || 5) + (shieldSpan > 0 ? Math.floor(rng() * (shieldSpan + 1)) : 0);
    const scaledHpScale = Number(((tpl.hpScale || 2.5) * (scaleCfg.hpMult || 1.0)).toFixed(4));
    const perGold = Math.max(1, Math.round(((tpl.goldReward || 75) * 3 * (scaleCfg.rewardTotalMult || 1.0)) / count));
    const perExp = Math.max(1, Math.round(((tpl.expReward || 55) * 3 * (scaleCfg.rewardTotalMult || 1.0)) / count));
    const slotEntry = positions[idx] || { pos: [-2.8, 0, -0.2], battlePosition: { row: 'front', col: 2 } };
    const pos = Array.isArray(slotEntry) ? slotEntry : (slotEntry.pos || [-2.8, 0, -0.2]);
    const battlePosition = Array.isArray(slotEntry)
      ? { row: 'front', col: Math.min(3, idx + 1) }
      : {
          row: slotEntry.battlePosition?.row === 'back' ? 'back' : 'front',
          col: Number(slotEntry.battlePosition?.col) || Math.min(3, idx + 1)
        };

    return {
      ...tpl,
      id: `enc_${idx + 1}`,
      name: displayName,
      isElite,
      isBoss: false,
      hpScale: scaledHpScale,
      shield: shieldVal,
      maxShield: shieldVal,
      encounterAtkMult: Number(scaleCfg.atkMult || 1.0),
      slotScaleMult,
      pos: [pos[0], pos[1], pos[2]],
      battlePosition,
      goldReward: perGold,
      expReward: perExp,
      broken: false,
      charging: false
    };
  });

  const label = isAmbush
    ? `⚠️ 伏擊警報！遭遇 ${count} 隻魔物包圍！`
    : (count === 1 && enemies[0]?.isElite
      ? `遭遇強敵【${enemies[0].name}】！`
      : `⚔️ 遭遇 ${count} 隻野生魔物編組！`);

  return {
    formationKey: isAmbush ? 'random_ambush_6' : `random_${poolKey}_${count}`,
    poolKey,
    count,
    isRandomEncounter: true,
    isAmbush: Boolean(isAmbush || count === 6),
    isEliteEncounter: Boolean(count === 1 && enemies[0]?.isElite),
    label,
    enemies
  };
}
